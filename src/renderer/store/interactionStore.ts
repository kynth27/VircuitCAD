import { create } from "zustand";

interface InteractionState {
  pressed: Record<string, boolean>;
  switches: Record<string, boolean>;
  pots: Record<string, number>;
  sensors: Record<string, number>;
  dipBits: Record<string, boolean[]>;
  keypadKeys: Record<string, string | null>;
  irKeys: Record<string, string | null>;

  press: (partId: string) => void;
  release: (partId: string) => void;
  releaseAll: () => void;
  setSwitch: (partId: string, on: boolean) => void;
  toggleSwitch: (partId: string) => void;
  setPot: (partId: string, value: number) => void;
  setSensor: (partId: string, value: number) => void;
  setDipBit: (partId: string, bit: number, on: boolean) => void;
  toggleDipBit: (partId: string, bit: number) => void;
  setKeypadKey: (partId: string, key: string | null) => void;
  setIrKey: (partId: string, key: string | null) => void;
  reset: () => void;
}

export const useInteractionStore = create<InteractionState>()((set, get) => ({
  pressed: {},
  switches: {},
  pots: {},
  sensors: {},
  dipBits: {},
  keypadKeys: {},
  irKeys: {},

  press(partId) {
    if (get().pressed[partId] === true) return;
    set((state) => ({
      pressed: {
        ...state.pressed,
        [partId]: true,
      },
    }));
  },

  release(partId) {
    if (get().pressed[partId] !== true) return;
    set((state) => {
      const next = { ...state.pressed };
      delete next[partId];
      return { pressed: next };
    });
  },

  releaseAll() {
    if (Object.keys(get().pressed).length === 0) return;
    set({ pressed: {} });
  },

  setSwitch(partId, on) {
    set((state) => ({
      switches: {
        ...state.switches,
        [partId]: on,
      },
    }));
  },

  toggleSwitch(partId) {
    const current = get().switches[partId] ?? false;
    get().setSwitch(partId, !current);
  },

  setPot(partId, value) {
    set((state) => ({
      pots: {
        ...state.pots,
        [partId]: Math.min(1, Math.max(0, value)),
      },
    }));
  },

  setSensor(partId, value) {
    set((state) => ({
      sensors: {
        ...state.sensors,
        [partId]: Math.min(1, Math.max(0, value)),
      },
    }));
  },

  setDipBit(partId, bit, on) {
    set((state) => {
      const next = [...(state.dipBits[partId] ?? [])];
      next[bit] = on;
      return {
        dipBits: {
          ...state.dipBits,
          [partId]: next,
        },
      };
    });
  },

  toggleDipBit(partId, bit) {
    const bits = get().dipBits[partId] ?? [];
    get().setDipBit(partId, bit, bits[bit] !== true);
  },

  setKeypadKey(partId, key) {
    set((state) => {
      const next = { ...state.keypadKeys };
      if (key === null) delete next[partId];
      else next[partId] = key;
      return { keypadKeys: next };
    });
  },

  setIrKey(partId, key) {
    set((state) => {
      const next = { ...state.irKeys };
      if (key === null) delete next[partId];
      else next[partId] = key;
      return { irKeys: next };
    });
  },

  reset() {
    set({
      pressed: {},
      switches: {},
      pots: {},
      sensors: {},
      dipBits: {},
      keypadKeys: {},
      irKeys: {},
    });
  },
}));

/** Snapshot in the shape the solver expects; cheap enough to build per frame. */
export function currentSolveOptions(): {
  pressedParts: Set<string>;
  potPositions: Map<string, number>;
  switchStates: Map<string, boolean>;
  sensorLevels: Map<string, number>;
  dipBits: Map<string, boolean[]>;
  keypadKeys: Map<string, string>;
  irKeys: Map<string, string>;
} {
  const { pressed, pots, switches, sensors, dipBits, keypadKeys, irKeys } =
    useInteractionStore.getState();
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

// Make store available globally for debugging
if (typeof window !== "undefined") {
  (window as any).__LCD_INTERACTION_STORE__ = useInteractionStore;
}