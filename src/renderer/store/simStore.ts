import { create } from "zustand";
import { useSketchStore } from "./sketchStore.js";
import { useCircuitStore } from "./circuitStore.js";
import { useSerialStore } from "./serialStore.js";

const CLOCK_HZ = 16e6;
const MAX_FRAME_SECONDS = 0.012;
const PUBLISH_INTERVAL_MS = 66;

type SimStatus = "idle" | "preparing" | "running" | "error";

interface SimFrame {
  elapsedMs: number;
  ledBrightness: Map<string, number>;
  motorSpeed: Map<string, number>;
  servoAngles: Map<string, number>;
  pinVoltages: Map<string, number>;
  lcdDisplays: Map<string, any>;
  failedParts: Set<string>;
  buzzerCurrents: Map<string, number>;
}

interface SimState {
  status: SimStatus;
  error: string | null;
  errorStack: string | null;
  elapsedMs: number;
  ledBrightness: Record<string, number>;
  motorSpeed: Record<string, number>;
  servoAngles: Record<string, number>;
  pinVoltages: Record<string, number>;
  lcdDisplays: Record<string, { lines: string[]; backlight: boolean; customChars: any[] }>;
  failedParts: Record<string, boolean>;

  start: () => Promise<void>;
  stop: () => void;
  step: () => void;
  reset: () => void;
}

let engine: any = null;
let frameHandle: number | null = null;
let lastFrameTime = 0;
let lastPublishTime = 0;
let lastBrightnessSignature = "";

function cancelLoop() {
  if (frameHandle !== null) {
    cancelAnimationFrame(frameHandle);
    frameHandle = null;
  }
}

function brightnessRecord(frame: SimFrame): Record<string, number> {
  return Object.fromEntries(frame.ledBrightness);
}

// Audio context for piezo buzzers
let audioContext: AudioContext | null = null;
const buzzers = new Map<string, { oscillator: OscillatorNode; gain: GainNode }>();

function ensureAudio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (audioContext === null) audioContext = new AudioContext();
  if (audioContext.state === "suspended") audioContext.resume();
  return audioContext;
}

function updatePiezoAudio(currents: Map<string, number>) {
  const context = audioContext;
  if (context === null) return;
  for (const partId of new Set([...buzzers.keys(), ...currents.keys()])) {
    const current = currents.get(partId) ?? 0;
    if (current > 5e-4) {
      let entry = buzzers.get(partId);
      if (entry === void 0) {
        const oscillator = context.createOscillator();
        oscillator.type = "square";
        oscillator.frequency.value = 1e3;
        const gain = context.createGain();
        gain.gain.value = 0;
        oscillator.connect(gain).connect(context.destination);
        oscillator.start();
        entry = { oscillator, gain };
        buzzers.set(partId, entry);
      }
      entry.gain.gain.setTargetAtTime(Math.min(0.12, current * 2.4), context.currentTime, 0.02);
    } else {
      const entry = buzzers.get(partId);
      if (entry !== void 0) entry.gain.gain.setTargetAtTime(0, context.currentTime, 0.04);
    }
  }
}

function stopPiezoAudio() {
  if (audioContext !== null)
    for (const entry of buzzers.values())
      entry.gain.gain.setTargetAtTime(0, audioContext.currentTime, 0.04);
}

function lcdCgramGlyphs(display: any): any[] {
  if (!Array.isArray(display?.customChars) && !Array.isArray(display?.cgram)) return [];
  const source = display.customChars ?? display.cgram;
  return Array.from({ length: 8 }, (_, slot) => {
    const glyph = source[slot];
    return Array.isArray(glyph) ? glyph.map((value) => value & 31) : null;
  });
}

function lcdCgramSignature(display: any): string {
  return lcdCgramGlyphs(display)
    .map((glyph) => (glyph === null ? "-" : glyph.join(".")))
    .join(",");
}

export const useSimStore = create<SimState>()((set, get) => {
  function publish(frame: SimFrame, force = false) {
    const now = performance.now();
    const brightness = brightnessRecord(frame);
    const failedParts = Object.fromEntries([...frame.failedParts].map((id) => [id, true]));
    const lcdDisplays = Object.fromEntries(
      Object.entries(frame.lcdDisplays ?? {}).map(([partId, display]) => [
        partId,
        {
          lines: [...display.lines],
          backlight: display.backlight,
          customChars: lcdCgramGlyphs(display),
        },
      ]),
    );
    const servoAngles = Object.fromEntries(frame.servoAngles ?? []);
    const servoSignature = Object.entries(servoAngles)
      .map(([partId, value]) => `servo:${partId}:${value}`)
      .join("|");
    const lcdSignature = Object.entries(lcdDisplays)
      .map(
        ([partId, display]) =>
          `lcd:${partId}:${display.lines.join("\u0000")}:${display.backlight}:${lcdCgramSignature(display)}`,
      )
      .join("|");
    const signature = [
      ...Object.entries(brightness).map(([partId, value]) => `${partId}:${value.toFixed(3)}`),
      ...Object.entries(frame.motorSpeed).map(([partId, value]) => `motor:${partId}:${value.toFixed(3)}`),
      servoSignature,
      lcdSignature,
    ].join("|");
    if (!force && now - lastPublishTime < PUBLISH_INTERVAL_MS && signature === lastBrightnessSignature) return;
    lastPublishTime = now;
    lastBrightnessSignature = signature;
    set({
      elapsedMs: Math.round(frame.elapsedMs),
      ledBrightness: brightness,
      motorSpeed: Object.fromEntries(frame.motorSpeed),
      servoAngles,
      pinVoltages: Object.fromEntries(frame.pinVoltages),
      lcdDisplays,
      failedParts,
    });
  }

  function tick(now: number) {
    const simulation = engine;
    if (simulation === null) return;
    const deltaSeconds = Math.min(MAX_FRAME_SECONDS, Math.max(0, (now - lastFrameTime) / 1e3));
    lastFrameTime = now;
    try {
      simulation.damageDeltaSeconds = deltaSeconds;
      simulation.runForCycles(Math.round(deltaSeconds * CLOCK_HZ));
      const frame = simulation.frame();
      updatePiezoAudio(frame.buzzerCurrents);
      publish(frame);
    } catch (error) {
      cancelLoop();
      engine = null;
      set({
        status: "error",
        error: error instanceof Error ? error.message : String(error),
        errorStack: error instanceof Error ? (error.stack ?? null) : null,
      });
      return;
    }
    frameHandle = requestAnimationFrame(tick);
  }

  function stopEngine() {
    cancelLoop();
    engine = null;
    lastBrightnessSignature = "";
    stopPiezoAudio();
  }

  return {
    status: "idle",
    error: null,
    errorStack: null,
    elapsedMs: 0,
    ledBrightness: {},
    motorSpeed: {},
    servoAngles: {},
    pinVoltages: {},
    lcdDisplays: {},
    failedParts: {},

    async start() {
      if (get().status === "running") return;
      stopEngine();
      set({
        status: "preparing",
        error: null,
        elapsedMs: 0,
        ledBrightness: {},
        motorSpeed: {},
        servoAngles: {},
        pinVoltages: {},
        lcdDisplays: {},
        failedParts: Object.fromEntries(
          (window as any).__LCD_DAMAGE_ENGINE__?.snapshot?.().failedParts ?? [],
        ),
      });
      const sketch = useSketchStore.getState();
      let hex = sketch.hex;
      if (hex === null || sketch.lastBuiltSource !== sketch.source) {
        await sketch.build();
        hex = useSketchStore.getState().hex;
      }
      if (hex === null) {
        const failure = useSketchStore.getState().buildError;
        set({
          status: "error",
          error: failure ?? "The sketch did not compile. Check the build output.",
        });
        return;
      }
      try {
        // Dynamic import to avoid circular dependency
        const { ArduinoSimulation } = await import("../sim/simulation.js");
        const simulation = new ArduinoSimulation(hex, useCircuitStore.getState().document);
        simulation.failedParts = new Set(
          (window as any).__LCD_DAMAGE_ENGINE__?.snapshot?.().failedParts ?? [],
        );
        simulation.onSerialByte = (byte: number) => {
          useSerialStore.getState().appendBytes(Uint8Array.of(byte));
        };
        simulation.readInputs = () => currentSolveOptions();
        engine = simulation;
        ;(window as any).__LCD_SIM_ENGINE__ = simulation;
        lastFrameTime = performance.now();
        lastPublishTime = 0;
        lastBrightnessSignature = "";
        set({ status: "running" });
        frameHandle = requestAnimationFrame(tick);
      } catch (error) {
        set({
          status: "error",
          error: error instanceof Error ? error.message : String(error),
          errorStack: error instanceof Error ? (error.stack ?? null) : null,
        });
      }
    },

    stop() {
      stopEngine();
      set({ status: "idle" });
    },

    step() {
      if (engine === null) return;
      engine.runForCycles(CLOCK_HZ / 60);
      const frame = engine.frame();
      updatePiezoAudio(frame.buzzerCurrents);
      publish(frame, true);
    },

    reset() {
      stopEngine();
      set({
        status: "idle",
        error: null,
        errorStack: null,
        elapsedMs: 0,
        ledBrightness: {},
        motorSpeed: {},
        servoAngles: {},
        pinVoltages: {},
        lcdDisplays: {},
        failedParts: {},
      });
    },
  };
});

if (typeof window !== "undefined") {
  (window as any).__LCD_SIM_STORE__ = useSimStore;
}

function currentSolveOptions() {
  const { pressed, pots, switches, sensors, dipBits, keypadKeys, irKeys } =
    (window as any).__LCD_INTERACTION_STORE__?.getState() ?? {
      pressed: {},
      pots: {},
      switches: {},
      sensors: {},
      dipBits: {},
      keypadKeys: {},
      irKeys: {},
    };
  return {
    pressedParts: new Set(
      Object.entries(pressed)
        .filter(([, held]) => held)
        .map(([partId]) => partId),
    ),
    potPositions: new Map(Object.entries(pots).map(([partId, value]) => [partId, value])),
    switchStates: new Map(Object.entries(switches).map(([partId, value]) => [partId, value])),
    sensorLevels: new Map(Object.entries(sensors).map(([partId, value]) => [partId, value])),
    dipBits: new Map(Object.entries(dipBits)),
    keypadKeys: new Map(Object.entries(keypadKeys).map(([k, v]) => [k, v ?? ""])),
    irKeys: new Map(Object.entries(irKeys).map(([k, v]) => [k, v ?? ""])),
  };
}