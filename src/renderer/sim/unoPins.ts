/** ATmega328P pin and timer configuration for avr8js */

import {
  portBConfig,
  portCConfig,
  portDConfig,
  timer0Config,
  timer1Config,
  timer2Config,
  adcConfig,
  usart0Config,
} from "avr8js";
import { BREADBOARD_COLUMN_PITCH } from "../parts/definitions.js";

export const CLOCK_HZ = 16e6;

/** A0-A5 are ADC channels 0-5 on the ATmega328P (port C). */
export const ANALOG_PIN_IDS = ["A0", "A1", "A2", "A3", "A4", "A5"];

/** TTL-ish threshold: anything above this reads as a digital 1. */
export const DIGITAL_INPUT_HIGH_VOLTS = 2.5;

/** Nominal current for a fully lit LED; 20 mA is the usual "bright" LED. */
export const LED_FULL_BRIGHTNESS_AMPS = 0.02;

/** 5 V across a 20 Ω motor draws 250 mA; treat that as full speed. */
export const MOTOR_FULL_CURRENT_AMPS = 0.25;

export const LED_FORWARD_VOLTAGE = {
  red: 1.8,
  green: 2.1,
  blue: 3,
  yellow: 2,
  white: 3,
};

/** Dynamic resistance past the LED knee. A higher value than SPICE's near-zero
 * slope keeps parallel dice on the same supply from clamping the rail to the
 * lowest forward voltage, so an RGB package with R, G and B powered can mix
 * white even when its anodes share one terminal.
 */
export const LED_SERIES_RESISTANCE_OHMS = 6;

export const RGB_LED_4_FORWARD_VOLTS = {
  red: 2,
  green: 3,
  blue: 3.1,
};

/**
 * avr8js owns the register-level layout of the ATmega328P peripherals. Its
 * configs carry the PIN/DDR/PORT addresses, the interrupt vectors and the
 * compare-output pin routing that `AVRIOPort`, `AVRTimer`, `AVRADC` and
 * `AVRUSART` expect, so they are used verbatim rather than re-derived here.
 */
export {
  portBConfig,
  portCConfig,
  portDConfig,
  timer0Config,
  timer1Config,
  timer2Config,
  adcConfig,
  usart0Config,
};

export const PWM_TIMER_CONFIGS = [timer0Config, timer1Config, timer2Config];

/**
 * Reads the timer's output compare registers and returns the pin's duty cycle,
 * or null when the pin is not currently driven by a PWM waveform. Arduino's
 * core puts timer 0 in fast PWM and timers 1 and 2 in 8-bit phase-correct PWM,
 * all with TOP = 0xFF, so OCR maps directly onto 0..255.
 */
export function pwmDutyOf(config: any, channel: "A" | "B", data: Uint8Array): number | null {
  const tccra = data[config.TCCRA] ?? 0;
  const tccrb = data[config.TCCRB] ?? 0;
  const com = channel === "A" ? (tccra >> 6) & 3 : (tccra >> 4) & 3;
  if (com < 2) return null;
  const wgm =
    config.bits === 16 ? (tccra & 3) | ((tccrb & 24) >> 1) : (tccra & 3) | ((tccrb & 8) >> 1);
  const phaseCorrect = wgm === 1;
  if (!phaseCorrect && !(wgm === 3)) return null;
  const ocrAddress = channel === "A" ? config.OCRA : config.OCRB;
  const ocr =
    config.bits === 16
      ? (data[ocrAddress] ?? 0) | ((data[ocrAddress + 1] ?? 0) << 8)
      : (data[ocrAddress] ?? 0);
  const raw = phaseCorrect ? ocr / 255 : ocr / 256;
  const duty = com === 2 ? raw : 1 - raw;
  return Math.min(1, Math.max(0, duty));
}

/**
 * Arduino pin to ATmega328P port/bit map. The simulator needs it to turn a
 * board pin into the port bit it drives.
 */
export const UNO_PORT_PINS = {
  B: [
    { bit: 0, arduino: 8 },
    { bit: 1, arduino: 9 },
    { bit: 2, arduino: 10 },
    { bit: 3, arduino: 11 },
    { bit: 4, arduino: 12 },
    { bit: 5, arduino: 13 },
  ],
  C: [
    { bit: 0, arduino: "A0" },
    { bit: 1, arduino: "A1" },
    { bit: 2, arduino: "A2" },
    { bit: 3, arduino: "A3" },
    { bit: 4, arduino: "A4" },
    { bit: 5, arduino: "A5" },
  ],
  D: [
    { bit: 0, arduino: 0 },
    { bit: 1, arduino: 1 },
    { bit: 2, arduino: 2 },
    { bit: 3, arduino: 3 },
    { bit: 4, arduino: 4 },
    { bit: 5, arduino: 5 },
    { bit: 6, arduino: 6 },
    { bit: 7, arduino: 7 },
  ],
} as const;

/** The six digital pins wired to an ATmega328P timer output compare channel. */
export const UNO_PWM_PIN_IDS = ["3", "5", "6", "9", "10", "11"];

/**
 * Physical PWM routing of the Uno R3. Pins 3 and 11 are timer 2, 5/6 are
 * timer 0, and 9/10 are the two channels of 16-bit timer 1.
 */
export const UNO_PWM_ROUTES: Record<string, { timer: number; channel: "A" | "B" }> = {
  "3": { timer: 2, channel: "B" },
  "5": { timer: 0, channel: "B" },
  "6": { timer: 0, channel: "A" },
  "9": { timer: 1, channel: "A" },
  "10": { timer: 1, channel: "B" },
  "11": { timer: 2, channel: "A" },
};

export function isPwmPin(pinId: string): boolean {
  return UNO_PWM_PIN_IDS.includes(pinId);
}

/**
 * Board pin id to ATmega328P port and bit. Only the pins the simulator can
 * read back are listed; the power and programming pins have no port bit.
 */
export const UNO_PIN_PORT_BITS: Record<string, { port: "B" | "C" | "D"; bit: number }> = {
  "0": { port: "D", bit: 0 },
  "1": { port: "D", bit: 1 },
  "2": { port: "D", bit: 2 },
  "3": { port: "D", bit: 3 },
  "4": { port: "D", bit: 4 },
  "5": { port: "D", bit: 5 },
  "6": { port: "D", bit: 6 },
  "7": { port: "D", bit: 7 },
  "8": { port: "B", bit: 0 },
  "9": { port: "B", bit: 1 },
  "10": { port: "B", bit: 2 },
  "11": { port: "B", bit: 3 },
  "12": { port: "B", bit: 4 },
  "13": { port: "B", bit: 5 },
  a0: { port: "C", bit: 0 },
  a1: { port: "C", bit: 1 },
  a2: { port: "C", bit: 2 },
  a3: { port: "C", bit: 3 },
  a4: { port: "C", bit: 4 },
  a5: { port: "C", bit: 5 },
  sda: { port: "C", bit: 4 },
  scl: { port: "C", bit: 5 },
};

/** Internal pull-up, active when a pin is an input with PORTx bit set. */
export const PIN_PULLUP_RESISTANCE_OHMS = 3e4;

/** The Uno's 5 V rail comes from USB through a polyfuse; model a little sag. */
export const VCC_5V_RESISTANCE_OHMS = 0.5;
export const GROUND_RESISTANCE_OHMS = 0.1;

/** TWI (I2C) registers */
export const TWI_TWBR = 184;
export const TWI_TWSR = 185;
export const TWI_TWDR = 187;
export const TWI_TWCR = 188;
export const TWI_INT_FLAG = 128;
export const TWI_START = 32;
export const TWI_STOP = 16;
export const TWI_ENABLE = 4;
export const TWI_INTERRUPT_VECTOR = 48;

/** LCD I2C addresses */
export const LCD_I2C_ADDRESSES = new Set([39, 63]);

/** LCD CGRAM constants */
export const LCD_CGRAM_PATCH_V1 = true;
export const LCD_CGRAM_SLOT_COUNT = 8;
export const LCD_CGRAM_ROW_COUNT = 8;
export const LCD_CUSTOM_CHAR_BASE = 0xe000;

/** LCD font charset for 5x7 characters */
export const LCD_FONT_CHARSET = [
  " ", "!", '"', "#", "$", "%", "&", "'", "(", ")", "*", "+", ",", "-", ".", "/",
  "0", "1", "2", "3", "4", "5", "6", "7", "8", "9", ":", ";", "<", "=", ">", "?",
  "@", "A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O",
  "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z", "[", "\\", "]", "^", "_",
  "`", "a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l", "m", "n", "o",
  "p", "q", "r", "s", "t", "u", "v", "w", "x", "y", "z", "{", "|", "}", "~", " ",
  "¡", "¢", "£", "¤", "¥", "¦", "§", "¨", "©", "ª", "«", "¬", "", "®", "¯", "°",
  "±", "²", "³", "´", "µ", "¶", "·", "¸", "¹", "º", "»", "¼", "½", "¾", "¿", "À",
  "Á", "Â", "Ã", "Ä", "Å", "Æ", "Ç", "È", "É", "Ê", "Ë", "Ì", "Í", "Î", "Ï", "Ð",
  "Ñ", "Ò", "Ó", "Ô", "Õ", "Ö", "×", "Ø", "Ù", "Ú", "Û", "Ü", "Ý", "Þ", "ß", "à",
  "á", "â", "ã", "ä", "å", "æ", "ç", "è", "é", "ê", "ë", "ì", "í", "î", "ï", "ð",
  "ñ", "ò", "ó", "ô", "õ", "ö", "÷", "ø", "ù", "ú", "û", "ü", "ý", "þ", "ÿ",
];

/** 5x7 font bitmap for standard ASCII */
export const LCD_FONT_5X7: string[] = [
  "      ",
  "  █   ",
  " █ █  ",
  " █ █  ",
  " █ █  ",
  " █ █  ",
  "      ",
];

/** Empty LCD display state */
export function emptyLcdDisplay() {
  return {
    lines: ["", ""],
    row: 0,
    column: 0,
    nibble: null,
    initPhase: 0,
    lastEnable: false,
    pendingEnable: null,
    backlight: true,
    cgram: new Array(LCD_CGRAM_SLOT_COUNT).fill(null),
    cgramAddress: 0,
    cgramMode: false,
  };
}

/** Write a character to the LCD display */
export function writeLcdCharacter(display: any, code: number) {
  const slot = code >= 0 && code < LCD_CGRAM_SLOT_COUNT ? code : -1;
  const custom = slot >= 0 ? display.cgram?.[slot] : null;
  const character = Array.isArray(custom)
    ? String.fromCharCode(LCD_CUSTOM_CHAR_BASE + slot)
    : code >= 32 && code <= 126
      ? String.fromCharCode(code)
      : code === 0
        ? " "
        : "?";
  if (display.row < 2 && display.column < 16) {
    const line = display.lines[display.row];
    display.lines[display.row] =
      line.slice(0, display.column).padEnd(display.column, " ") +
      character +
      line.slice(display.column + 1);
  }
  display.column += 1;
  if (display.column >= 16) {
    display.column = 0;
    display.row = (display.row + 1) % 2;
  }
}

/** Decode LCD nibble (4-bit mode) */
export function decodeLcdNibble(display: any, nibble: number, isData: boolean) {
  if (!isData && display.nibble === null && display.initPhase < 4) {
    if (nibble === 3) {
      display.initPhase = Math.min(3, display.initPhase + 1);
      return;
    }
    if (nibble === 2) {
      display.initPhase = 4;
      return;
    }
  }
  if (display.nibble === null) {
    display.nibble = nibble;
    return;
  }
  const value = (display.nibble << 4) | nibble;
  display.nibble = null;
  if (isData) {
    if (display.cgramMode) {
      lcdWriteCgramByte(display, value);
      return;
    }
    writeLcdCharacter(display, value);
    return;
  }
  if (value === 1 || value === 2) {
    display.lines = ["", ""];
    display.row = 0;
    display.column = 0;
    display.cgramMode = false;
    display.cgramAddress = 0;
    return;
  }
  if ((value & 192) === 64) {
    display.cgramAddress = value & 63;
    display.cgramMode = true;
    return;
  }
  if ((value & 128) === 128) {
    const address = value & 127;
    display.row = address >= 64 ? 1 : 0;
    display.column = Math.min(15, address % 64);
    display.cgramMode = false;
  }
}

/** Write a byte to CGRAM */
export function lcdWriteCgramByte(display: any, value: number) {
  if (!Array.isArray(display.cgram)) {
    display.cgram = new Array(LCD_CGRAM_SLOT_COUNT).fill(null);
  }
  const slot = (display.cgramAddress >> 3) & (LCD_CGRAM_SLOT_COUNT - 1);
  const row = display.cgramAddress & (LCD_CGRAM_ROW_COUNT - 1);
  if (!Array.isArray(display.cgram[slot])) {
    display.cgram[slot] = new Array(LCD_CGRAM_ROW_COUNT).fill(0);
  }
  display.cgram[slot][row] = value & 31;
  display.cgramAddress = (display.cgramAddress + 1) & 63;
}

/** Get glyph for custom character */
export function lcdGlyphFor(customChars: any[][], charCode: number): string {
  const slot = lcdCustomCharSlot(charCode);
  if (slot >= 0) {
    const glyph = customChars?.[slot];
    if (Array.isArray(glyph)) {
      return glyph
        .slice(0, LCD_CGRAM_ROW_COUNT)
        .map((value) => LCD_FONT_CHARSET[value & 31])
        .join("");
    }
  }
  return charCode >= 32 && charCode <= 126 ? LCD_FONT_5X7[charCode - 32] : LCD_FONT_5X7[0];
}

/** Get custom character slot from code */
export function lcdCustomCharSlot(code: number): number {
  if (!Number.isInteger(code)) return -1;
  if (code < LCD_CUSTOM_CHAR_BASE) return -1;
  const slot = code - LCD_CUSTOM_CHAR_BASE;
  return slot < LCD_CGRAM_SLOT_COUNT ? slot : -1;
}

/** Get CGRAM glyphs for display */
export function lcdCgramGlyphs(display: any): any[] {
  const source = Array.isArray(display?.customChars)
    ? display.customChars
    : Array.isArray(display?.cgram)
      ? display.cgram
      : [];
  return Array.from({ length: LCD_CGRAM_SLOT_COUNT }, (_, slot) => {
    const glyph = source[slot];
    return Array.isArray(glyph) ? glyph.map((value) => value & 31) : null;
  });
}

/** Get CGRAM signature for change detection */
export function lcdCgramSignature(display: any): string {
  return lcdCgramGlyphs(display)
    .map((glyph) => (glyph === null ? "-" : glyph.join(".")))
    .join(",");
}

/** Feed byte to I2C LCD backpack */
export function feedLcdBackpack(display: any, byte: number) {
  const enable = (byte & 4) !== 0;
  const isData = (byte & 1) !== 0;
  const nibble = (byte >> 4) & 15;
  if ((byte & 2) !== 0) {
    display.lastEnable = enable;
    return;
  }
  if (!display.lastEnable && enable) display.pendingEnable = { isData, nibble };
  else if (
    display.lastEnable &&
    !enable &&
    display.pendingEnable !== null &&
    display.pendingEnable.isData === isData
  ) {
    decodeLcdNibble(display, display.pendingEnable.nibble, isData);
    display.pendingEnable = null;
  }
  display.lastEnable = enable;
  display.backlight = (byte & 8) !== 0;
}

/** Seven-segment display pitch and geometry constants */
export const SEVEN_SEGMENT_PITCH_MM = 2.54;
export const PUSH_BUTTON_PITCH_MM = 2.54;
export const SEVEN_SEGMENT_PITCH = (SEVEN_SEGMENT_PITCH_MM / PUSH_BUTTON_PITCH_MM) * BREADBOARD_COLUMN_PITCH;
export const SEVEN_SEGMENT_IDLE_RING_PITCHES = 0.28;
export const SEVEN_SEGMENT_ACTIVE_RING_PITCHES = 0.55;
export const RGB_LED_4_SERIES_RESISTANCE_OHMS = 6;

/** Pin key: "partId:pinId". */
export function pinKey(ref: { partId: string; pinId: string }): string {
  return `${ref.partId}:${ref.pinId}`;
}

/** Board pin specs: maps the part's pin id to its port/bit and kind. */
export const UNO_PIN_SPECS: Record<string, { kind: "io" | "vcc" | "gnd"; port?: "B" | "C" | "D"; bit?: number; volts?: number }> = {
  "0": { kind: "io", port: "D", bit: 0 },
  "1": { kind: "io", port: "D", bit: 1 },
  "2": { kind: "io", port: "D", bit: 2 },
  "3": { kind: "io", port: "D", bit: 3 },
  "4": { kind: "io", port: "D", bit: 4 },
  "5": { kind: "io", port: "D", bit: 5 },
  "6": { kind: "io", port: "D", bit: 6 },
  "7": { kind: "io", port: "D", bit: 7 },
  "8": { kind: "io", port: "B", bit: 0 },
  "9": { kind: "io", port: "B", bit: 1 },
  "10": { kind: "io", port: "B", bit: 2 },
  "11": { kind: "io", port: "B", bit: 3 },
  "12": { kind: "io", port: "B", bit: 4 },
  "13": { kind: "io", port: "B", bit: 5 },
  a0: { kind: "io", port: "C", bit: 0 },
  a1: { kind: "io", port: "C", bit: 1 },
  a2: { kind: "io", port: "C", bit: 2 },
  a3: { kind: "io", port: "C", bit: 3 },
  a4: { kind: "io", port: "C", bit: 4 },
  a5: { kind: "io", port: "C", bit: 5 },
  sda: { kind: "io", port: "C", bit: 4 },
  scl: { kind: "io", port: "C", bit: 5 },
  gnd1: { kind: "gnd" },
  gnd2: { kind: "gnd" },
  "5v": { kind: "vcc", volts: 5 },
  "3v3": { kind: "vcc", volts: 3.3 },
  rst: { kind: "io", port: "D", bit: 0 },
  io: { kind: "io", port: "D", bit: 0 },
  vin: { kind: "vcc", volts: 5 },
};

/** Digital pins the simulator can drive high/low. */
export const UNO_IO_PIN_IDS = Object.keys(UNO_PIN_SPECS).filter((pid) => UNO_PIN_SPECS[pid].kind === "io");

/** Look up the spec for a board pin id. */
export function unoPinSpec(pinId: string): { kind: "io" | "vcc" | "gnd"; port?: "B" | "C" | "D"; bit?: number; volts?: number } | undefined {
  return UNO_PIN_SPECS[pinId];
}