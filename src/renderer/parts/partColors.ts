/** Bulb colour per LED option; the glow is a lighter tint over the top. */
export const LED_COLORS = {
  red: {
    body: "#e5484d",
    glow: "#ff8a8f",
  },
  green: {
    body: "#46a758",
    glow: "#8ce099",
  },
  blue: {
    body: "#3b82f6",
    glow: "#93c5fd",
  },
  yellow: {
    body: "#e2b93b",
    glow: "#fbe38a",
  },
  white: {
    body: "#d7dbe3",
    glow: "#ffffff",
  },
};

export const LED_DRAWING = {
  domeRadius: 10,
  flangeRadius: 11.5,
  legThickness: 1.2,
  darkHaloRadius: 20,
  lightHaloRadius: 18,
  lightRingRadius: 16,
  flatCut: 2,
};

function ledRgba(hex: string, alpha: number): string {
  const [r, g, b] = parseHex(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Saturated primaries used when adding the dies together as light. */
const RGB_MIX_COLORS: Record<string, string> = {
  red: "#ff0000",
  green: "#00ff00",
  blue: "#0000ff",
};

function parseHex(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/**
 * Mixes the RGB LED dice the way light adds: red + blue gives violet, all three
 * gives white. The colour is normalised and the intensity is returned
 * separately so dim colours keep their hue instead of turning muddy.
 */
export function mixRgbGlow(channels: { red?: number; green?: number; blue?: number }): {
  color: string;
  strength: number;
} {
  const levels: Record<string, number> = {
    red: Math.min(1, Math.max(0, channels.red ?? 0)),
    green: Math.min(1, Math.max(0, channels.green ?? 0)),
    blue: Math.min(1, Math.max(0, channels.blue ?? 0)),
  };
  const strength = Math.min(1, levels.red + levels.green + levels.blue);
  if (strength <= 0.001)
    return {
      color: "#ffffff",
      strength: 0,
    };
  const activeChannels = ["red", "green", "blue"].filter(c => (levels[c] ?? 0) > 0.02);
  if (activeChannels.length === 1) {
    const [r, g, b] = parseHex(RGB_MIX_COLORS[activeChannels[0]]);
    const level = levels[activeChannels[0]] ?? 1;
    const clamp = (v: number) => Math.min(255, Math.max(0, Math.round(v)));
    return {
      color: `rgb(${clamp(r * level)}, ${clamp(g * level)}, ${clamp(b * level)})`,
      strength,
    };
  }
  let red = 0;
  let green = 0;
  let blue = 0;
  for (const channel of ["red", "green", "blue"]) {
    let level = levels[channel] ?? 0;
    if (level <= 0.02) {
      if (activeChannels.length > 1) continue;
      level = Math.max(level, 0.15);
    }
    const [r, g, b] = parseHex(RGB_MIX_COLORS[channel]);
    red += r * level;
    green += g * level;
    blue += b * level;
  }
  const clamp = (v: number) => Math.min(255, Math.max(0, Math.round(v)));
  return {
    color: `rgb(${clamp(red)}, ${clamp(green)}, ${clamp(blue)})`,
    strength,
  };
}

export const PART_BODY_FILL = "#223b5a";
export const PART_BODY_STROKE = "#5f86ad";
export const PART_SELECTED_STROKE = "#ffc928";

/** Breadboard theme colors */
export const BREADBOARD_THEME = {
  body: "#f5f5dc",
  hole: "#d4c4a8",
  rail: "#8b7355",
  railHighlight: "#a08a6f",
  railNumber: "#6b5b4a",
  connected: "#1d4ed8",
  hover: "#6fb3ff",
  error: "#e5484d",
  selected: "#ffc928",
  wire: "#6fb3ff",
  wirePower: "#ffc928",
  wireGround: "#2f7df6",
} as const;

/** Seven segment constants */
export const SEVEN_SEGMENT_PITCH = 10;
export const SEVEN_SEGMENT_IDLE_RING_PITCHES = 1.8;
export const SEVEN_SEGMENT_ACTIVE_RING_PITCHES = 2.2;

/** LCD font charset */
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

export const LCD_FONT_5X7: string[] = [
  "      ",
  "  █   ",
  " █ █  ",
  " █ █  ",
  " █ █  ",
  " █ █  ",
  "      ",
];