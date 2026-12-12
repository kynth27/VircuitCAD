export const RESISTOR_BAND_NAMES = [
  "black",
  "brown",
  "red",
  "orange",
  "yellow",
  "green",
  "blue",
  "violet",
  "gray",
  "white",
  "gold",
  "silver",
];

export const DIGIT_COLORS = [
  "#11131a",
  "#6b4a2f",
  "#c0392b",
  "#d97706",
  "#eab308",
  "#16a34a",
  "#2563eb",
  "#7c3aed",
  "#6b7280",
  "#e5e7eb",
  "#d4a017",
  "#c8cdd2",
];

export const TOLERANCE_COLORS = {
  brown: DIGIT_COLORS[1],
  red: DIGIT_COLORS[2],
  gold: DIGIT_COLORS[10],
  silver: DIGIT_COLORS[11],
};

export interface ResistorBandSpec {
  value: number;
  digitCount: number;
  names: string[];
  colors: string[];
  multiplier: number;
  tolerance: string;
}

export function resistorBandSpec(ohms: number): ResistorBandSpec {
  const value = Math.round(Number.isFinite(ohms) && ohms > 0 ? ohms : 220);
  let scaled = value;
  let multiplier = 0;
  while (scaled >= 100) {
    scaled /= 10;
    multiplier += 1;
  }
  const twoDigit = Math.round(scaled);
  const twoDigitError = Math.abs(twoDigit * 10 ** multiplier - value);
  const useThreeDigits = twoDigit >= 100 || twoDigitError > Math.max(value * 0.01, 0.5);
  if (useThreeDigits) {
    scaled *= 10;
    multiplier -= 1;
  }
  const significant = Math.round(scaled);
  const digitCount = useThreeDigits ? 3 : 2;
  const digits = String(significant)
    .padStart(digitCount, "0")
    .split("")
    .map((digit) => Number(digit));
  const multiplierIndex = Math.min(Math.max(multiplier, 0), 11);
  const toleranceName =
    "gold" in TOLERANCE_COLORS ? "gold" : "gold";
  const names = [...digits, multiplierIndex, toleranceName].map((entry) =>
    typeof entry === "number" ? RESISTOR_BAND_NAMES[Math.min(entry, 11)] : entry,
  );
  return {
    value,
    digitCount,
    names,
    colors: names.map((name) =>
      name in TOLERANCE_COLORS
        ? TOLERANCE_COLORS[name as keyof typeof TOLERANCE_COLORS]
        : DIGIT_COLORS[Math.max(0, RESISTOR_BAND_NAMES.indexOf(name))],
    ),
    multiplier: multiplierIndex,
    tolerance: toleranceName,
  };
}

export function resistorBands(ohms: number): string[] {
  return resistorBandSpec(ohms).colors;
}

export function resistanceLabel(ohms: number): string {
  const value = Math.round(Number.isFinite(ohms) && ohms > 0 ? ohms : 220);
  if (value % 1000000 === 0) return `${value / 1000000} Mohm`;
  if (value >= 1000 && value % 1000 === 0) return `${value / 1000} kohm`;
  if (value >= 1000) return `${value / 1000} kohm`;
  return `${value} ohm`;
}