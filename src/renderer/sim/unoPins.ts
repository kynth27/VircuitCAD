/** ATmega328P pin and timer configuration for avr8js */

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

/** Timer 0 configuration (8-bit, used for delay/millis and PWM on pins 5,6) */
export const timer0Config = {
  name: "timer0",
  bits: 8,
  TCCRA: 0x44,
  TCCRB: 0x45,
  TCNT: 0x46,
  OCRA: 0x47,
  OCRB: 0x48,
  TIMSK: 0x6E,
  TIFR: 0x35,
  TOIE: 0,
  OCIEA: 1,
  OCIEB: 2,
  TOV: 0,
  OCFB: 2,
  OCFA: 1,
};

/** Timer 1 configuration (16-bit, used for PWM on pins 9,10 and servo) */
export const timer1Config = {
  name: "timer1",
  bits: 16,
  TCCRA: 0x80,
  TCCRB: 0x81,
  TCNT: 0x84,
  OCRA: 0x88,
  OCRB: 0x8A,
  TIMSK: 0x6F,
  TIFR: 0x36,
  TOIE: 0,
  OCIEA: 1,
  OCIEB: 2,
  TOV: 0,
  OCFB: 2,
  OCFA: 1,
};

/** Timer 2 configuration (8-bit, used for PWM on pins 3,11 and tone()) */
export const timer2Config = {
  name: "timer2",
  bits: 8,
  TCCRA: 0xB0,
  TCCRB: 0xB1,
  TCNT: 0xB2,
  OCRA: 0xB3,
  OCRB: 0xB4,
  TIMSK: 0x70,
  TIFR: 0x37,
  TOIE: 0,
  OCIEA: 1,
  OCIEB: 2,
  TOV: 0,
  OCFB: 2,
  OCFA: 1,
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

/** Port B configuration (digital pins 8-13) */
export const portBConfig = {
  name: "B",
  pins: [
    { bit: 0, name: "PB0", arduino: 8, capabilities: { digital: true, pcint: true } },
    { bit: 1, name: "PB1", arduino: 9, capabilities: { digital: true, pwm: "timer1A", pcint: true } },
    { bit: 2, name: "PB2", arduino: 10, capabilities: { digital: true, pwm: "timer1B", pcint: true } },
    { bit: 3, name: "PB3", arduino: 11, capabilities: { digital: true, pwm: "timer2A", pcint: true, spi: "MOSI" } },
    { bit: 4, name: "PB4", arduino: 12, capabilities: { digital: true, pcint: true, spi: "MISO" } },
    { bit: 5, name: "PB5", arduino: 13, capabilities: { digital: true, pcint: true, spi: "SCK" } },
    { bit: 6, name: "PB6", arduino: null, capabilities: { xtal: true } },
    { bit: 7, name: "PB7", arduino: null, capabilities: { xtal: true } },
  ],
  registers: {
    PORT: 0x25,
    DDR: 0x24,
    PIN: 0x23,
    PCICR: 0x68,
    PCMSK: 0x69,
  },
};

/** Port C configuration (analog pins A0-A5, digital pins 14-19) */
export const portCConfig = {
  name: "C",
  pins: [
    { bit: 0, name: "PC0", arduino: "A0", capabilities: { digital: true, analog: 0, pcint: true } },
    { bit: 1, name: "PC1", arduino: "A1", capabilities: { digital: true, analog: 1, pcint: true } },
    { bit: 2, name: "PC2", arduino: "A2", capabilities: { digital: true, analog: 2, pcint: true } },
    { bit: 3, name: "PC3", arduino: "A3", capabilities: { digital: true, analog: 3, pcint: true } },
    { bit: 4, name: "PC4", arduino: "A4", capabilities: { digital: true, analog: 4, pcint: true, i2c: "SDA" } },
    { bit: 5, name: "PC5", arduino: "A5", capabilities: { digital: true, analog: 5, pcint: true, i2c: "SCL" } },
    { bit: 6, name: "PC6", arduino: "RST", capabilities: { reset: true } },
  ],
  registers: {
    PORT: 0x28,
    DDR: 0x27,
    PIN: 0x26,
    PCICR: 0x68,
    PCMSK: 0x6A,
  },
};

/** Port D configuration (digital pins 0-7) */
export const portDConfig = {
  name: "D",
  pins: [
    { bit: 0, name: "PD0", arduino: 0, capabilities: { digital: true, uart: "RX" } },
    { bit: 1, name: "PD1", arduino: 1, capabilities: { digital: true, uart: "TX" } },
    { bit: 2, name: "PD2", arduino: 2, capabilities: { digital: true, extint: 0 } },
    { bit: 3, name: "PD3", arduino: 3, capabilities: { digital: true, pwm: "timer2B", extint: 1 } },
    { bit: 4, name: "PD4", arduino: 4, capabilities: { digital: true } },
    { bit: 5, name: "PD5", arduino: 5, capabilities: { digital: true, pwm: "timer0B" } },
    { bit: 6, name: "PD6", arduino: 6, capabilities: { digital: true, pwm: "timer0A" } },
    { bit: 7, name: "PD7", arduino: 7, capabilities: { digital: true } },
  ],
  registers: {
    PORT: 0x2B,
    DDR: 0x2A,
    PIN: 0x29,
    PCICR: 0x68,
    PCMSK: 0x6B,
  },
};

/** ADC configuration */
export const adcConfig = {
  ADMUX: 0x7C,
  ADCSRA: 0x7A,
  ADCSRB: 0x7B,
  ADCH: 0x79,
  ADCL: 0x78,
  channels: 6,
  vref: 5,
};

/** USART0 configuration */
export const usart0Config = {
  UDR: 0xC6,
  UCSRA: 0xC0,
  UCSRB: 0xC1,
  UCSRC: 0xC2,
  UBRR: 0xC4,
  baud: 9600,
};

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
export const BREADBOARD_COLUMN_PITCH = 10;
export const SEVEN_SEGMENT_PITCH = (SEVEN_SEGMENT_PITCH_MM / PUSH_BUTTON_PITCH_MM) * BREADBOARD_COLUMN_PITCH;
export const SEVEN_SEGMENT_IDLE_RING_PITCHES = 0.28;
export const SEVEN_SEGMENT_ACTIVE_RING_PITCHES = 0.55;