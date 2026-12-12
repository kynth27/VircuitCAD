import { toProgramWords, parseIntelHex, type IntelHexError } from "../../shared/intelhex.js";
import { buildNetlist } from "../wiring/netlist.js";
import { definitionOf } from "../parts/definitions.js";
import { currentSolveOptions } from "../store/interactionStore.js";
import { CLOCK_HZ } from "./unoPins.js";
import { solveCircuit } from "./solver.js";
import {
  LED_FORWARD_VOLTAGE,
  LED_SERIES_RESISTANCE_OHMS,
  RGB_LED_4_FORWARD_VOLTS,
  RGB_LED_4_SERIES_RESISTANCE_OHMS,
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
  UNO_PIN_PORT_BITS,
  UNO_PWM_ROUTES,
  isPwmPin,
  UNO_PIN_SPECS,
  PIN_PULLUP_RESISTANCE_OHMS,
  VCC_5V_RESISTANCE_OHMS,
  GROUND_RESISTANCE_OHMS,
  unoPinSpec,
  UNO_IO_PIN_IDS,
  UNO_PWM_PIN_IDS,
  ANALOG_PIN_IDS,
  DIGITAL_INPUT_HIGH_VOLTS,
  LED_FULL_BRIGHTNESS_AMPS,
  pinKey,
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
} from "./unoPins.js";

const LED_FULL_BRIGHTNESS_AMPS_LOCAL = 0.02;
const MOTOR_FULL_CURRENT_AMPS = 0.25;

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
  lcdDisplays: Map<string, any> = new Map();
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
  /** Pulled every frame so UI input (buttons, pots) reaches the solver. */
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
   * Reads the pin registers and builds a map of voltage drivers:
   * each Arduino pin that is High/Low/PWM becomes a voltage source.
   */
  drivers(): {
    drivers: Map<string, { volts: number; resistanceOhms: number; duty?: number }>;
    pinVoltages: Map<string, number>;
  } {
    const drivers = new Map<string, { volts: number; resistanceOhms: number; duty?: number }>();
    const pinVoltages = new Map<string, number>();
    for (const part of this.document.parts) {
      if (part.type !== "arduino-uno") continue;
      for (const pinId of UNO_IO_PIN_IDS) {
        const spec = unoPinSpec(pinId);
        if (!spec || spec.kind !== "io") continue;
        const state = this.ports[spec.port!].pinState(spec.bit!);
        const key = pinKey({ partId: part.id, pinId });
        if (isPwmPin(pinId) && (state === PinState.High || state === PinState.Low)) {
          const route = UNO_PWM_ROUTES[pinId];
          const duty = pwmDutyOf(PWM_TIMER_CONFIGS[route.timer], route.channel, this.cpu.data);
          if (duty !== null) {
            drivers.set(key, {
              volts: duty > 0 ? 5 : 0,
              resistanceOhms: 25,
              duty,
            });
            pinVoltages.set(key, duty > 0 ? 5 : 0);
            continue;
          }
        }
        switch (state) {
          case PinState.High:
            drivers.set(key, { volts: 5, resistanceOhms: 25 });
            pinVoltages.set(key, 5);
            break;
          case PinState.Low:
            drivers.set(key, { volts: 0, resistanceOhms: 25 });
            pinVoltages.set(key, 0);
            break;
          case PinState.InputPullUp:
            drivers.set(key, { volts: 5, resistanceOhms: PIN_PULLUP_RESISTANCE_OHMS });
            pinVoltages.set(key, 5);
            break;
          default:
            break;
        }
      }
      // VCC and GND pins are fixed voltage sources
      for (const [pinId, spec] of Object.entries(UNO_PIN_SPECS)) {
        const key = pinKey({ partId: part.id, pinId });
        if (spec.kind === "vcc")
          drivers.set(key, {
            volts: spec.volts ?? 0,
            resistanceOhms: spec.volts === 5 ? VCC_5V_RESISTANCE_OHMS : 1,
          });
        else if (spec.kind === "gnd")
          drivers.set(key, {
            volts: 0,
            resistanceOhms: GROUND_RESISTANCE_OHMS,
          });
      }
    }
    return { drivers, pinVoltages };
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

  /** Feeds the solved net voltages back into the CPU: analog channels drive
   *  analogRead(), and input pins read the level the external circuit imposes. */
  syncInputs(): void {
    const uno = this.document.parts.find((part: { type: string }) => part.type === "arduino-uno");
    if (uno === void 0 || !this.lastSolve) return;
    for (const [channel, pinId] of ANALOG_PIN_IDS.entries()) {
      const net = this.netlist.netIdOf({ partId: uno.id, pinId });
      const volts = net === void 0 ? 0 : (this.lastSolve.netVoltages.get(net) ?? 0);
      this.adc.channelValues[channel] = Math.min(5, Math.max(0, volts));
    }
    for (const pinId of UNO_IO_PIN_IDS) {
      const spec = unoPinSpec(pinId);
      if (!spec || spec.kind !== "io") continue;
      const port = this.ports[spec.port!];
      const state = port.pinState(spec.bit!);
      if (state === PinState.High || state === PinState.Low) continue;
      const net = this.netlist.netIdOf({ partId: uno.id, pinId });
      const volts = net === void 0 ? 0 : (this.lastSolve.netVoltages.get(net) ?? 0);
      port.setPin(spec.bit, volts > DIGITAL_INPUT_HIGH_VOLTS);
    }
  }

  /** Solves without advancing the CPU, so the first analogRead has real data. */
  prime(): void {
    this.frame();
  }

  /** Hot-swaps the circuit while the CPU keeps running. */
  updateDocument(document: any): void {
    this.document = document;
    this.netlist = buildNetlist(document);
    this.ultrasonicChannels.length = 0;
    this.buildUltrasonicChannels();
    this.servoChannels.length = 0;
    this.buildServoChannels();
    this.irReceiverChannels.length = 0;
    this.buildIrReceiverChannels();
    this.lastDriversSignature = "";
    this.lastSolve = null;
    this.prime();
  }

  /** Reads the pin registers, solves the circuit and reports the visible state. */
  frame(): SimFrame {
    const elapsedMs = this.cpu.cycles / (CLOCK_HZ / 1000);
    const { drivers, pinVoltages: driverPinVoltages } = this.drivers();

    // Build a signature to detect when the circuit has changed
    let signature = "";
    for (const [key, driver] of drivers)
      signature += `${key}=${driver.volts}:${driver.duty ?? "steady"};`;

    const inputs = this.readInputs?.() ?? currentSolveOptions();
    const pressed = [...(inputs.pressedParts ?? [])].sort().join(",");
    const pots = [...(inputs.potPositions ?? [])]
      .map(([partId, value]) => `${partId}=${value.toFixed(3)}`)
      .sort()
      .join(",");
    const switches = [...(inputs.switchStates ?? [])]
      .map(([partId, value]) => `${partId}=${value ? 1 : 0}`)
      .sort()
      .join(",");
    const sensors = [...(inputs.sensorLevels ?? [])]
      .map(([partId, value]) => `${partId}=${value.toFixed(3)}`)
      .sort()
      .join(",");
    const dipBits = [...(inputs.dipBits ?? [])]
      .map(([partId, bits]) => `${partId}=${bits.map((bit: boolean) => (bit ? 1 : 0)).join("")}`)
      .sort()
      .join(",");
    const keypadKeys = [...(inputs.keypadKeys ?? [])]
      .map(([partId, key]) => `${partId}=${key}`)
      .sort()
      .join(",");
    signature += `|pressed:${pressed}|pots:${pots}|switches:${switches}|sensors:${sensors}|dip:${dipBits}|keys:${keypadKeys}`;

    // Only re-solve when something changed
    if (signature !== this.lastDriversSignature) {
      this.lastSolve = solveCircuit(this.document, this.netlist, drivers, {
        ...inputs,
        failedParts: this.failedParts,
      });
      this.lastDriversSignature = signature;
      this.syncInputs();
    }

    const ledBrightness = new Map<string, number>();
    for (const [partId, amps] of this.lastSolve?.ledCurrents ?? [])
      ledBrightness.set(partId, brightnessFor(amps));

    const motorSpeed = new Map<string, number>();
    for (const [partId, amps] of this.lastSolve?.motorCurrents ?? [])
      motorSpeed.set(partId, Math.min(1, amps / MOTOR_FULL_CURRENT_AMPS));

    const servoAngles = new Map<string, number>();
    for (const servo of this.servoChannels)
      if (servo.angle !== null) servoAngles.set(servo.servoId, servo.angle);

    const buzzerCurrents = new Map<string, number>(this.lastSolve?.buzzerCurrents ?? []);

    return {
      elapsedMs,
      ledBrightness,
      motorSpeed,
      servoAngles,
      pinVoltages: this.lastSolve?.netVoltages ?? driverPinVoltages,
      lcdDisplays: this.lcdFrame(),
      failedParts: this.failedParts,
      buzzerCurrents,
    };
  }

  lcdFrame(): Map<string, any> {
    const result = new Map<string, any>();
    for (const [partId, display] of this.lcdDisplays)
      result.set(partId, {
        lines: [...display.lines],
        backlight: display.backlight,
        customChars: lcdCgramGlyphs(display),
      });
    return result;
  }

  get elapsedMs(): number {
    return (this.cpu.cycles / CLOCK_HZ) * 1e3;
  }

  get cycles(): number {
    return this.cpu.cycles;
  }
}

function brightnessFor(amps: number): number {
  const linear = Math.min(1, Math.max(0, amps / LED_FULL_BRIGHTNESS_AMPS_LOCAL));
  return Math.pow(linear, 0.7);
}
