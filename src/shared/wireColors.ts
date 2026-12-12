/** Supply defaults use the VircuitCAD yellow/blue identity. */
export const POWER_WIRE_COLOR = "#ffc928";
export const GROUND_WIRE_COLOR = "#2f7df6";
/** Signal wires use a lighter blue so power and ground remain obvious. */
export const DEFAULT_WIRE_COLOR = "#6fb3ff";
/** Ground wins when a net somehow reaches both supply kinds. */
export function wireKindFor(kinds: string[]): "ground" | "power" | "signal" {
  if (kinds.includes("ground")) return "ground";
  if (kinds.includes("power")) return "power";
  return "signal";
}

import { definitionOf } from "../renderer/parts/definitions.js";

/** VCC and GND get conventional colours; everything else honours the palette. */
export function colorForWire(
  document: { parts: any[]; wires: any[] },
  from: { partId: string; pinId: string },
  to: { partId: string; pinId: string },
  fallback: string,
): string {
  const kindOf = (ref: { partId: string; pinId: string }): string | undefined => {
    const part = document.parts.find((candidate) => candidate.id === ref.partId);
    if (part === void 0) return void 0;
    const definition = definitionOf(part.type);
    const pin = definition.pins.find((p: any) => p.id === ref.pinId);
    return pin?.kind;
  };
  const kind = wireKindFor([kindOf(from), kindOf(to)].filter((kind) => kind !== void 0));
  return kind === "signal" ? fallback : wireColorFor(kind);
}
export function wireColorFor(kind: "ground" | "power" | "signal"): string {
  if (kind === "ground") return GROUND_WIRE_COLOR;
  if (kind === "power") return POWER_WIRE_COLOR;
  return DEFAULT_WIRE_COLOR;
}
export function cssThemeColor(name: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value === "" ? fallback : value;
}
export function themedWireColor(color: string, dark: boolean): string {
  if (dark) return color;
  const key = String(color).toLowerCase();
  const lightColors: Record<string, string> = {
    "#ffc928": cssThemeColor("--cb-wire-positive", "#8a5a00"),
    "#2f7df6": cssThemeColor("--cb-wire-ground", "#1d4ed8"),
    "#6fb3ff": cssThemeColor("--cb-wire-signal", "#0e7490"),
    "#2e78c7": cssThemeColor("--cb-wire-signal-blue", "#4338ca"),
    "#b9d9ff": cssThemeColor("--cb-wire-signal-ice", "#1e5a88"),
    "#101a27": cssThemeColor("--cb-wire-ink", "#111827"),
    "#6fa9ff": cssThemeColor("--cb-wire-signal", "#0e7490"),
    "#7da4c9": cssThemeColor("--cb-wire-waypoint", "#ffffff"),
  };
  return lightColors[key] ?? color;
}
export function themedSelectedStroke(): string {
  const dark = typeof document === "undefined" || document.documentElement.dataset.theme !== "light";
  return themedWireColor("#ffc928", dark);
}
export function cssThemeNumber(name: string, fallback: number): number {
  const value = Number(cssThemeColor(name, String(fallback)));
  return Number.isFinite(value) ? value : fallback;
}