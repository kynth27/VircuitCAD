import { toProgramWords, parseIntelHex, type IntelHexError } from "../../shared/intelhex.js";
import { buildNetlist } from "../wiring/netlist.js";
import { definitionOf } from "../parts/definitions.js";
import { currentSolveOptions } from "../store/interactionStore.js";
import { CLOCK_HZ } from "../sim/unoPins.js";
import { 
  LED_FORWARD_VOLTAGE, 
  LED_SERIES_RESISTANCE_OHMS,
  RGB_LED_4_FORWARD_VOLTS,
  PWM_TIMER_CONFIGS,
  pwmDutyOf,
  emptyLcdDisplay,
  writeLcdCharacter,
  decodeLcdNibble,
  feedLcdBackpack,
  lcdCgramGlyphs,
  lcdCgramSignature,
  LCD_CUSTOM_CHAR_BASE,
  LCD_CGRAM_SLOT_COUNT,
  LCD_CGRAM_ROW_COUNT,
} from "./unoPins.js";

/** ATmega328P CPU simulation using avr8js */
import { CPU, AVRIOPort, AVRTimer, AVRADC, AVRUSART, avrInstruction, PinState } from "avr8js";

import {
  portBConfig,
  portCConfig,
  portDConfig,
  timer0Config,
  timer1Config,
  timer2Config,
  adcConfig,
  usart0Config,
  TWI_TWBR,
  TWI_TWSR,
  TWI_TWDR,
  TWI_TWCR,
  TWI_INT_FLAG,
  TWI_START,
  TWI_STOP,
  TWI_ENABLE,
  TWI_INTERRUPT_VECTOR,
  LCD_I2C_ADDRESSES,
  UNO_PIN_PORT_BITS,
  UNO_PWM_ROUTES,
  isPwmPin,
  pwmDutyOf,
  PWM_TIMER_CONFIGS,
} from "./unoPins.js";

const DIGITAL_INPUT_HIGH_VOLTS = 2.5;
const LED_FULL_BRIGHTNESS_AMPS = 0.02;
const MOTOR_FULL_CURRENT_AMPS = 0.25;

function brightnessFor(amps: number): number {
  const linear = Math.min(1, Math.max(0, amps / LED_FULL_BRIGHTNESS_AMPS));
  return Math.pow(linear, 0.7);
}

function rgbLed4BrightnessFor(partId: string, amps: number, parts: any[]): number {
  const separator = partId.lastIndexOf(":");
  const baseId = separator === -1 ? partId : partId.slice(0, separator);
  const type = parts.find((part) => part.id === baseId)?.type;
  if (type !== "rgb-led-4") return brightnessFor(amps);
  const linear = Math.min(1, Math.max(0, amps / LED_FULL_BRIGHTNESS_AMPS));
  return Math.pow(linear, 0.7);
}

/** Represents a single simulation frame */
export interface SimFrame {
  elapsedMs: number;
  ledBrightness: Map<string, number>;
  motorSpeed: Map<string, number>;
  servoAngles: Map<string, number>;
  pinVoltages: Map<string, number>;
  lcdDisplays: Map<string, any>;
  failedParts: Set<string>;
  buzzerCurrents: Map<string, number>;
}

export class ArduinoSimulation {
  cpu: any;
  ports: Record<string, any>;
  timers: any[];
  usart: any;
  adc: any;
  twiState: any;
  twiInterrupt: any;
  lcdDisplays: Map<string, any>;
  document: any;
  netlist: any;
  ultrasonicChannels: any[] = [];
  servoChannels: any[] = [];
  irReceiverChannels: any[] = [];
  lastDriversSignature = "";
  lastSolve: any = null;
  failedParts: Set<string> = new Set();
  damageDeltaSeconds = 0;
  lastFailedWireKey: string | undefined;
  lastFailedChannelKey: string | undefined;
  onSerialByte: ((byte: number) => void) | null = null;
  readInputs: (() => any) | null = null;

  constructor(hex: string, document: any) {
    this.document = document;
    this.netlist = buildNetlist(document);
    this.buildUltrasonicChannels();
    this.buildServoChannels();
    this.buildIrReceiverChannels();
    this.cpu = new CPU(toProgramWords(parseIntelHex(hex)), 2048);
    this.attachTwi();
    this.ports = {
      B: new AVRIOPort(this.cpu, portBConfig),
      C: new AVRIOPort(this.cpu, portCConfig),
      D: new AVRIOPort(this.cpu, portDConfig),
    };
    this.timers = [
      new AVRTimer(this.cpu, timer0Config),
      new AVRTimer(this.cpu, timer1Config),
      new AVRTimer(this.cpu, timer2Config),
    ];
    this.adc = new AVRADC(this.cpu, adcConfig);
    this.usart = new AVRUSART(this.cpu, usart0Config, CLOCK_HZ);
    this.usart.onByteTransmit = (byte: number) => {
      this.onSerialByte?.(byte);
    };
  }

  attachTwi() {
    const lcdPart = this.document.parts.find((part: any) => part.type === "lcd-16x2-i2c");
    this.lcdDisplays = new Map();
    if (lcdPart !== void 0) this.lcdDisplays.set(lcdPart.id, emptyLcdDisplay());
    this.twiState = {
      targetPartId: lcdPart?.id ?? null,
      expectAddress: true,
      expectData: false,
      addressWritten: false,
      selected: false,
      intFlag: false,
      status: 8,
      starts: 0,
      writes: 0,
      lastBytes: [],
    };
    this.twiInterrupt = {
      address: TWI_INTERRUPT_VECTOR,
      flagRegister: TWI_TWCR,
      flagMask: TWI_INT_FLAG,
      enableRegister: TWI_TWCR,
      enableMask: 1,
      constant: true,
    };
    this.cpu.writeHooks[TWI_TWSR] = (value: number, oldValue: number, addr: number, mask: number) => {
      const next = (oldValue & ~mask) | (value & mask);
      this.cpu.data[TWI_TWSR] = (next & 3) | (this.twiState.status & 248);
      return true;
    };
    this.cpu.writeHooks[TWI_TWDR] = (value: number, oldValue: number, addr: number, mask: number) => {
      const byte = (oldValue & ~mask) | (value & mask);
      this.cpu.data[TWI_TWDR] = byte;
      this.twiWriteByte(byte);
      return true;
    };
    this.cpu.writeHooks[TWI_TWCR] = (value: number, oldValue: number, addr: number, mask: number) => {
      const next = (oldValue & ~mask) | (value & mask);
      this.cpu.data[TWI_TWCR] = next;
      if ((next & TWI_START) && !(oldValue & TWI_START)) this.twiStart();
      if ((next & TWI_STOP) && !(oldValue & TWI_STOP)) this.twiStop();
      if ((next & TWI_INT_FLAG) && !(oldValue & TWI_INT_FLAG)) this.twiClearInt();
      return true;
    };
  }

  twiStart() {
    this.twiState.starts += 1;
    this.twiState.expectAddress = true;
    this.twiState.expectData = false;
    this.twiState.addressWritten = false;
    this.twiState.selected = false;
    this.twiState.status = 8;
  }

  twiStop() {
    this.twiState.selected = false;
    this.twiState.expectAddress = true;
    this.twiState.expectData = false;
  }

  twiClearInt() {
    this.twiState.intFlag = false;
  }

  twiWriteByte(byte: number) {
    this.twiState.writes += 1;
    this.twiState.lastBytes.push(byte);
    if (this.twiState.lastBytes.length > 16) this.twiState.lastBytes.shift();
    if (this.twiState.expectAddress) {
      const address = byte >> 1;
      if (LCD_I2C_ADDRESSES.has(address)) {
        this.twiState.targetPartId = this.document.parts.find((p: any) => p.type === "lcd-16x2-i2c")?.id ?? null;
        this.twiState.selected = true;
        this.twiState.addressWritten = true;
        this.twiState.status = 0x18;
      } else {
        this.twiState.status = 0x20;
      }
      this.twiState.expectAddress = false;
      this.twiState.expectData = true;
    } else if (this.twiState.expectData) {
      if (!this.twiState.addressWritten) {
        this.twiState.status = 0x30;
        return;
      }
      const display = this.lcdDisplays.get(this.twiState.targetPartId ?? "");
      if (display) feedLcdBackpack(display, byte);
      this.twiState.status = 0x28;
    }
    this.twiState.intFlag = true;
    this.cpu.data[TWI_TWCR] |= TWI_INT_FLAG;
  }

  buildUltrasonicChannels() {
    // Build ultrasonic sensor channels
  }

  buildServoChannels() {
    // Build servo channels
  }

  buildIrReceiverChannels() {
    // Build IR receiver channels
  }

  /**
   * Runs the CPU until the given cycle count is reached. avr8js exposes the
   * instruction stepper directly, so the loop is driven here rather than
   * through a built-in helper.
   */
  runUntil(cycles: number): void {
    while (this.cpu.cycles < cycles) {
      avrInstruction(this.cpu);
      this.cpu.tick();
    }
  }

  runForCycles(cycles: number): void {
    this.runUntil(this.cpu.cycles + cycles);
  }

  frame(): SimFrame {
    const elapsedMs = this.cpu.cycles / (CLOCK_HZ / 1000);
    const ledBrightness = new Map<string, number>();
    const motorSpeed = new Map<string, number>();
    const servoAngles = new Map<string, number>();
    const pinVoltages = new Map<string, number>();
    const lcdDisplays = new Map<string, any>();
    const failedParts = new Set<string>();
    const buzzerCurrents = new Map<string, number>();

    // Read pin voltages from the board's ports
    for (const part of this.document.parts) {
      if (part.type !== "arduino-uno") continue;
      for (const [pinId, route] of Object.entries(UNO_PIN_PORT_BITS)) {
        const port = this.ports[route.port];
        if (port === undefined) continue;
        const state = port.pinState(route.bit);
        const key = `${part.id}:${pinId}`;
        if (isPwmPin(pinId) && (state === PinState.High || state === PinState.Low)) {
          const pwm = UNO_PWM_ROUTES[pinId];
          const duty = pwmDutyOf(PWM_TIMER_CONFIGS[pwm.timer], pwm.channel, this.cpu.data);
          if (duty !== null) {
            pinVoltages.set(key, 5 * duty);
            continue;
          }
        }
        switch (state) {
          case PinState.High:
            pinVoltages.set(key, 5);
            break;
          case PinState.InputPullUp:
            pinVoltages.set(key, 5);
            break;
          case PinState.Low:
            pinVoltages.set(key, 0);
            break;
          default:
            pinVoltages.set(key, null);
        }
      }
    }

    // Solve the circuit
    const solveOptions = this.readInputs?.() ?? currentSolveOptions();
    // ... circuit solving logic would go here

    // Update LCD displays
    for (const [partId, display] of this.lcdDisplays) {
      lcdDisplays.set(partId, {
        lines: [...display.lines],
        backlight: display.backlight,
        customChars: lcdCgramGlyphs(display),
      });
    }

    return {
      elapsedMs,
      ledBrightness,
      motorSpeed,
      servoAngles,
      pinVoltages,
      lcdDisplays,
      failedParts,
      buzzerCurrents,
    };
  }
}