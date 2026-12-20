import { create } from "zustand";
import { partSchema, circuitDocumentSchema, noteSchema, type CircuitDocument, type Part, type Note, type Wire, type Point } from "../../shared/circuit.js";
import { definitionOf, allDefinitions, type PartDefinition } from "../parts/definitions.js";
import { createHistory } from "./history.js";
import { colorForWire, wireKindFor, wireColorFor, POWER_WIRE_COLOR, GROUND_WIRE_COLOR, DEFAULT_WIRE_COLOR } from "../../shared/wireColors.js";
import { refsEqual, hasWireBetween, pinHasWire, snapPoint, effectivePin, pinWorldPosition } from "../canvas/geometry.js";
import { createId, duplicatePart } from "./circuitUtils.js";

const BREADBOARD_TYPES = new Set(["breadboard", "breadboard-small", "breadboard-mini"]);

/* VC-WIREFIX-V2 board exemption */
/** Boards are wired to a breadboard with jumper cables, never plugged into it,
 * so moving a board must not unplug the wires that leave it. */
const BREADBOARD_UNPLUG_EXEMPT_TYPES = new Set([
  "arduino-uno",
  "raspberry-pi",
]);

const MIN_SCALE = 0.1;
const MAX_SCALE = 4;

function emptyCircuitDocument(): CircuitDocument {
  return { version: 1, parts: [], wires: [], notes: [] };
}

interface CircuitState {
  document: CircuitDocument;
  selectedPartIds: string[];
  selectedWireId: string | null;
  selectedNoteId: string | null;
  wireColor: string;
  canUndo: boolean;
  canRedo: boolean;

  addPart: (type: string, position: Point) => string;
  movePart: (id: string, position: Point) => void;
  moveParts: (updates: { id: string; position: Point }[]) => void;
  beginTransientEdit: () => void;
  commitTransientEdit: () => void;
  removeSelected: () => void;
  duplicateSelected: () => void;
  copySelected: () => void;
  pasteClipboard: () => void;
  selectAll: () => void;
  rotateSelected: () => void;
  flipSelected: (axis: "horizontal" | "vertical") => void;
  addNote: (text: string, position: Point) => string;
  updateNote: (id: string, text: string) => void;
  moveNote: (id: string, position: Point) => void;
  selectNote: (id: string) => void;
  setPartProp: (id: string, key: string, value: string | number) => void;
  selectParts: (ids: string[], additive?: boolean) => void;
  selectWire: (id: string) => void;
  setWireColor: (color: string) => void;
  addWire: (from: { partId: string; pinId: string }, to: { partId: string; pinId: string }, waypoints?: Point[]) => string | null;
  setWireEndpoint: (id: string, end: "from" | "to", ref: { partId: string; pinId: string }) => boolean;
  setWireWaypoints: (id: string, waypoints: Point[]) => void;
  dragWireWaypoints: (id: string, waypoints: Point[]) => void;
  cleanupBreadboardWires: (partId: string) => void;
  undo: () => void;
  redo: () => void;
  replaceDocument: (document: CircuitDocument) => void;
  appendDocument: (source: CircuitDocument) => void;
}

let clipboardParts: Part[] = [];
let clipboardWires: Wire[] = [];
let pasteGeneration = 0;
let transientBase: CircuitDocument | null = null;

export const useCircuitStore = create<CircuitState>()((set, get) => {
  const history = createHistory();

  function syncHistoryFlags() {
    set({
      canUndo: history.canUndo(),
      canRedo: history.canRedo(),
    });
  }

  /** Records the current document and then applies `next`. */
  function commit(next: CircuitDocument) {
    history.push(get().document);
    transientBase = null;
    set({ document: next });
    syncHistoryFlags();
  }

  return {
    document: emptyCircuitDocument(),
    selectedPartIds: [],
    selectedWireId: null,
    selectedNoteId: null,
    wireColor: DEFAULT_WIRE_COLOR,
    canUndo: false,
    canRedo: false,

    addPart(type, position) {
      const definition = definitionOf(type as any);
      const part = partSchema.parse({
        id: createId(type),
        type,
        position: snapPoint(position),
        rotation: 0,
        props: structuredClone(definition.defaultProps),
      });
      const document = get().document;
      commit({
        ...document,
        parts: [...document.parts, part],
      });
      set({
        selectedPartIds: [part.id],
        selectedWireId: null,
        selectedNoteId: null,
      });
      return part.id;
    },

    movePart(id, position) {
      const document = get().document;
      const parts = document.parts.map((part) =>
        part.id === id
          ? partSchema.parse({
              ...part,
              position,
            })
          : part,
      );
      set({
        document: {
          ...document,
          parts,
        },
      });
    },

    moveParts(updates) {
      const positions = new Map(updates.map((entry) => [entry.id, entry.position]));
      if (positions.size === 0) return;
      const document = get().document;
      const parts = document.parts.map((part) => {
        const position = positions.get(part.id);
        return position === void 0
          ? part
          : partSchema.parse({
              ...part,
              position,
            });
      });
      set({
        document: {
          ...document,
          parts,
        },
      });
    },

    beginTransientEdit() {
      if (transientBase === null) transientBase = get().document;
    },

    commitTransientEdit() {
      const base = transientBase;
      transientBase = null;
      if (base === null || base === get().document) return;
      history.push(base);
      syncHistoryFlags();
    },

    removeSelected() {
      const { document, selectedPartIds, selectedWireId, selectedNoteId } = get();
      const doomedParts = new Set(selectedPartIds);
      if (doomedParts.size === 0 && selectedWireId === null && selectedNoteId === null) return;
      if (selectedNoteId !== null) {
        const notes = (document.notes ?? []).filter((note) => note.id !== selectedNoteId);
        commit({
          ...document,
          notes,
        });
        set({
          selectedPartIds: [],
          selectedWireId: null,
          selectedNoteId: null,
        });
        return;
      }
      const parts = document.parts.filter((part) => !doomedParts.has(part.id));
      const wires = document.wires.filter(
        (wire) =>
          wire.id !== selectedWireId &&
          !doomedParts.has(wire.from.partId) &&
          !doomedParts.has(wire.to.partId),
      );
      commit({
        ...document,
        parts,
        wires,
      });
      set({
        selectedPartIds: [],
        selectedWireId: null,
        selectedNoteId: null,
      });
    },

    duplicateSelected() {
      const { document, selectedPartIds } = get();
      if (selectedPartIds.length === 0) return;
      const selected = new Set(selectedPartIds);
      const offset = { x: 20, y: 20 };
      const idMap = new Map<string, string>();
      const clones: Part[] = [];
      for (const part of document.parts) {
        if (!selected.has(part.id)) continue;
        const clone = duplicatePart(part, offset);
        idMap.set(part.id, clone.id);
        clones.push(clone);
      }
      const clonedWires: Wire[] = [];
      for (const wire of document.wires) {
        const from = idMap.get(wire.from.partId);
        const to = idMap.get(wire.to.partId);
        if (from === void 0 || to === void 0) continue;
        clonedWires.push({
          ...wire,
          id: createId("wire"),
          from: { partId: from, pinId: wire.from.pinId },
          to: { partId: to, pinId: wire.to.pinId },
        });
      }
      commit({
        ...document,
        parts: [...document.parts, ...clones],
        wires: [...document.wires, ...clonedWires],
      });
      set({
        selectedPartIds: clones.map((clone) => clone.id),
        selectedWireId: null,
        selectedNoteId: null,
      });
    },

    copySelected() {
      const { document, selectedPartIds } = get();
      if (selectedPartIds.length === 0) return;
      const selected = new Set(selectedPartIds);
      clipboardParts = document.parts
        .filter((part) => selected.has(part.id))
        .map((part) => structuredClone(part));
      clipboardWires = document.wires
        .filter((wire) => selected.has(wire.from.partId) && selected.has(wire.to.partId))
        .map((wire) => structuredClone(wire));
      pasteGeneration = 0;
    },

    pasteClipboard() {
      if (clipboardParts.length === 0) return;
      const { document } = get();
      pasteGeneration += 1;
      const offset = { x: 20 * pasteGeneration, y: 20 * pasteGeneration };
      const idMap = new Map<string, string>();
      const clones = clipboardParts.map((part) => {
        const clone = partSchema.parse({
          ...structuredClone(part),
          id: createId(part.type),
          position: { x: part.position.x + offset.x, y: part.position.y + offset.y },
        });
        idMap.set(part.id, clone.id);
        return clone;
      });
      const wires: Wire[] = [];
      for (const wire of clipboardWires) {
        const from = idMap.get(wire.from.partId);
        const to = idMap.get(wire.to.partId);
        if (from === void 0 || to === void 0) continue;
        wires.push({
          ...structuredClone(wire),
          id: createId("wire"),
          from: { partId: from, pinId: wire.from.pinId },
          to: { partId: to, pinId: wire.to.pinId },
        });
      }
      commit({
        ...document,
        parts: [...document.parts, ...clones],
        wires: [...document.wires, ...wires],
      });
      set({
        selectedPartIds: clones.map((clone) => clone.id),
        selectedWireId: null,
        selectedNoteId: null,
      });
    },

    selectAll() {
      set({
        selectedPartIds: get().document.parts.map((part) => part.id),
        selectedWireId: null,
        selectedNoteId: null,
      });
    },

    rotateSelected() {
      const { document, selectedPartIds } = get();
      if (selectedPartIds.length === 0) return;
      const selected = new Set(selectedPartIds);
      const parts = document.parts.map((part) => {
        if (!selected.has(part.id)) return part;
        const rotation = (part.rotation + 90) % 360;
        return partSchema.parse({ ...part, rotation });
      });
      commit({ ...document, parts });
      set({ selectedNoteId: null });
    },

    flipSelected(axis: "horizontal" | "vertical") {
      const { document, selectedPartIds } = get();
      if (selectedPartIds.length === 0) return;
      const selected = new Set(selectedPartIds);
      const parts = document.parts.map((part) => {
        if (!selected.has(part.id)) return part;
        const flag = axis === "horizontal" ? "flipX" : "flipY";
        return partSchema.parse({ ...part, [flag]: part[flag] !== true });
      });
      commit({ ...document, parts });
      set({ selectedNoteId: null });
    },

    addNote(text, position) {
      const { document } = get();
      const note = noteSchema.parse({
        id: createId("note"),
        text: text.slice(0, 4000),
        position: snapPoint(position),
      });
      commit({
        ...document,
        notes: [...(document.notes ?? []), note],
      });
      set({
        selectedPartIds: [],
        selectedWireId: null,
        selectedNoteId: note.id,
      });
      return note.id;
    },

    updateNote(id, text) {
      const { document } = get();
      const notes = (document.notes ?? []).map((note) =>
        note.id === id
          ? noteSchema.parse({ ...note, text: text.slice(0, 4000) })
          : note,
      );
      commit({ ...document, notes });
    },

    moveNote(id, position) {
      const { document } = get();
      const notes = (document.notes ?? []).map((note) =>
        note.id === id ? noteSchema.parse({ ...note, position }) : note,
      );
      set({ document: { ...document, notes } });
    },

    selectNote(id) {
      set({ selectedNoteId: id, selectedPartIds: [], selectedWireId: null });
    },

    setPartProp(id, key, value) {
      const { document } = get();
      const part = document.parts.find((candidate) => candidate.id === id);
      if (part === void 0) return;
      const field = definitionOf(part.type).propFields.find((candidate) => candidate.key === key);
      if (field === void 0) return;
      let parsedValue: string | number;
      if (field.kind === "number") {
        if (value === "") return;
        const numeric = typeof value === "number" ? value : Number(value);
        if (!Number.isFinite(numeric)) return;
        parsedValue = Math.min(field.max ?? Infinity, Math.max(field.min ?? -Infinity, numeric));
      } else {
        const text = String(value);
        if (!field.options?.includes(text)) return;
        parsedValue = text;
      }
      const candidate = partSchema.safeParse({
        ...part,
        props: { ...part.props, [key]: parsedValue },
      });
      if (!candidate.success) return;
      const parts = document.parts.map((existing) => (existing.id === id ? candidate.data : existing));
      commit({ ...document, parts });
    },

    selectParts(ids, additive = false) {
      set({
        selectedPartIds: additive
          ? Array.from(new Set([...get().selectedPartIds, ...ids]))
          : [...ids],
        selectedWireId: null,
        selectedNoteId: null,
      });
    },

    selectWire(id) {
      set({ selectedWireId: id, selectedPartIds: [], selectedNoteId: null });
    },

    setWireColor(color) {
      const { document, selectedWireId } = get();
      set({ wireColor: color });
      if (selectedWireId === null) return;
      const wires = document.wires.map((wire) =>
        wire.id === selectedWireId ? { ...wire, color } : wire,
      );
      commit({ ...document, wires });
    },

    addWire(from, to, waypoints = []) {
      const { document, wireColor } = get();
      if (from.partId === to.partId && from.pinId === to.pinId) return null;
      if (hasWireBetween(document, from, to)) return null;
      if (pinHasWire(document.wires, from) || pinHasWire(document.wires, to)) return null;
      const wire: Wire = {
        id: createId("wire"),
        from,
        to,
        color: colorForWire(document, from, to, wireColor),
        waypoints: [...waypoints],
      };
      commit({ ...document, wires: [...document.wires, wire] });
      return wire.id;
    },

    setWireEndpoint(id, end, ref) {
      const { document } = get();
      const wire = document.wires.find((candidate) => candidate.id === id);
      if (wire === void 0) return false;
      if (refsEqual(ref, end === "from" ? wire.from : wire.to)) return true;
      const other = end === "from" ? wire.to : wire.from;
      if (refsEqual(ref, other)) return false;
      if (hasWireBetween(document, ref, other, id)) return false;
      if (pinHasWire(document.wires, ref, id)) return false;
      const wires = document.wires.map((candidate) =>
        candidate.id === id ? { ...candidate, [end]: ref } : candidate,
      );
      commit({ ...document, wires });
      return true;
    },

    setWireWaypoints(id, waypoints) {
      const { document } = get();
      const wires = document.wires.map((wire) =>
        wire.id === id ? { ...wire, waypoints: [...waypoints] } : wire,
      );
      commit({ ...document, wires });
    },

    dragWireWaypoints(id, waypoints) {
      const { document } = get();
      const wires = document.wires.map((wire) =>
        wire.id === id ? { ...wire, waypoints: [...waypoints] } : wire,
      );
      set({ document: { ...document, wires } });
    },

    /** Remove wires connecting the given part to breadboard pins if the part is no longer near the breadboard. */
    cleanupBreadboardWires(partId) {
      const { document } = get();
      const part = document.parts.find((p) => p.id === partId);
      if (!part) return;
      /* VC-WIREFIX-V2 keep board wires */
      if (BREADBOARD_UNPLUG_EXEMPT_TYPES.has(part.type)) return;
      const definition = definitionOf(part.type);
      if (definition.pins.length === 0) return;
      if (document.parts.filter((p) => BREADBOARD_TYPES.has(p.type)).length === 0) return;
      const wiresToKeep = document.wires.filter((wire) => {
        const fromPart = document.parts.find((p) => p.id === wire.from.partId);
        const toPart = document.parts.find((p) => p.id === wire.to.partId);
        const fromIsBreadboard = fromPart && BREADBOARD_TYPES.has(fromPart.type);
        const toIsBreadboard = toPart && BREADBOARD_TYPES.has(toPart.type);
        if (!(wire.from.partId === partId || wire.to.partId === partId)) return true;
        if (!fromIsBreadboard && !toIsBreadboard) return true;
        const breadboardPart = fromIsBreadboard ? fromPart : toPart;
        if (!breadboardPart) return true;
        const boardDefinition = definitionOf(breadboardPart.type);
        const partLeft = part.position.x;
        const partRight = partLeft + definition.size.width;
        const partTop = part.position.y;
        const partBottom = partTop + definition.size.height;
        const boardLeft = breadboardPart.position.x;
        const boardRight = boardLeft + boardDefinition.size.width;
        const boardTop = breadboardPart.position.y;
        const boardBottom = boardTop + boardDefinition.size.height;
        return !(
          partRight <= boardLeft ||
          partLeft >= boardRight ||
          partBottom <= boardTop ||
          partTop >= boardBottom
        );
      });
      if (wiresToKeep.length !== document.wires.length)
        commit({ ...document, wires: wiresToKeep });
    },

    undo() {
      const previous = history.undo(get().document);
      if (previous === null) return;
      transientBase = null;
      set({
        document: previous,
        selectedPartIds: [],
        selectedWireId: null,
        selectedNoteId: null,
      });
      syncHistoryFlags();
    },

    redo() {
      const next = history.redo(get().document);
      if (next === null) return;
      transientBase = null;
      set({
        document: next,
        selectedPartIds: [],
        selectedWireId: null,
        selectedNoteId: null,
      });
      syncHistoryFlags();
    },

    replaceDocument(document) {
      const parsed = circuitDocumentSchema.parse(document);
      history.clear();
      transientBase = null;
      set({
        document: parsed,
        selectedPartIds: [],
        selectedWireId: null,
        selectedNoteId: null,
        canUndo: false,
        canRedo: false,
      });
    },

    appendDocument(source: CircuitDocument) {
      const parsed = circuitDocumentSchema.parse(source);
      const document = get().document;
      const boundsOf = (parts: Part[]) => {
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const part of parts) {
          const def = definitionOf(part.type);
          const w = def?.size?.width ?? 0;
          const h = def?.size?.height ?? 0;
          minX = Math.min(minX, part.position.x);
          minY = Math.min(minY, part.position.y);
          maxX = Math.max(maxX, part.position.x + w);
          maxY = Math.max(maxY, part.position.y + h);
        }
        if (!Number.isFinite(minX)) return null;
        return { minX, minY, maxX, maxY };
      };
      const incoming = boundsOf(parsed.parts);
      const current = boundsOf(document.parts);
      const offset =
        incoming === null || current === null
          ? { x: 0, y: 0 }
          : { x: current.maxX + 140 - incoming.minX, y: 0 };
      const partMap: Record<string, string> = {};
      const incomingParts = parsed.parts.map((part) => {
        const newId = createId(part.type);
        partMap[part.id] = newId;
        return { ...part, id: newId, position: {
          x: part.position.x + offset.x,
          y: part.position.y + offset.y,
        } };
      });
      const incomingWires = parsed.wires.map((wire) => {
        const newFrom = partMap[wire.from.partId] ?? wire.from.partId;
        const newTo = partMap[wire.to.partId] ?? wire.to.partId;
        return {
          ...wire,
          id: createId("wire"),
          from: { partId: newFrom, pinId: wire.from.pinId },
          to: { partId: newTo, pinId: wire.to.pinId },
          waypoints: (wire.waypoints ?? []).map((p) => ({ x: p.x + offset.x, y: p.y + offset.y })),
        };
      });
      const incomingNotes = (parsed.notes ?? []).map((note) => ({
        ...note,
        id: createId("note"),
        position: { x: note.position.x + offset.x, y: note.position.y + offset.y },
      }));
      history.push(document);
      set({
        document: {
          ...document,
          parts: [...document.parts, ...incomingParts],
          wires: [...document.wires, ...incomingWires],
          notes: [...(document.notes ?? []), ...incomingNotes],
        },
        selectedPartIds: [],
        selectedWireId: null,
        selectedNoteId: null,
        canUndo: history.canUndo(),
        canRedo: history.canRedo(),
      });
    },
  };
});

// Debug helpers
if (typeof window !== "undefined") {
  (window as any).__LCD_STORE__ = useCircuitStore;
  (window as any).__LCD_PIN_DEBUG__ = () => {
    const parts = useCircuitStore
      .getState()
      .document.parts.filter((part) => part.type === "lcd-16x2" || part.type === "lcd-16x2-i2c");
    return parts.map((part) => ({
      partId: part.id,
      type: part.type,
      position: { ...part.position },
      rotation: part.rotation,
      flipX: part.flipX === true,
      flipY: part.flipY === true,
      pins: definitionOf(part.type).pins.map((pinDefinition) => ({
        pinId: pinDefinition.id,
        label: pinDefinition.label,
        ...pinWorldPosition(part, pinDefinition.id),
      })),
    }));
  };
}

/** Pin key: "partId:pinId". */
export function pinKey(ref: { partId: string; pinId: string }): string {
  return `${ref.partId}:${ref.pinId}`;
}

/** Reference designator prefixes per part type. */
const PREFIX: Record<string, string> = {
  "arduino-uno": "U",
  "raspberry-pi": "U",
  breadboard: "BB",
  "jumper-wire": "W",
  led: "D",
  resistor: "R",
  "push-button": "SW",
  potentiometer: "RV",
  buzzer: "BZ",
  capacitor: "C",
  diode: "D",
  inductor: "L",
  "slide-switch": "SW",
  ldr: "LDR",
  "rgb-led": "D",
  "rgb-led-4": "D",
  "seven-segment": "DS",
  "dc-motor": "M",
  "battery-aa": "BT",
  "battery-9v": "BT",
  "power-supply": "PS",
  "electrolytic-capacitor": "C",
  "zener-diode": "D",
  "light-bulb": "LP",
  "vibration-motor": "M",
  "gear-motor": "M",
  thermistor: "TH",
  "flex-sensor": "FS",
  "force-sensor": "FSR",
  photodiode: "PD",
  phototransistor: "PT",
  "tilt-sensor": "TS",
  "soil-moisture": "MS",
  "gas-sensor": "GS",
  tmp36: "U",
  "coin-cell": "BT",
  "solar-cell": "SC",
  "potato-battery": "BT",
  "dip-switch-4": "SW",
  "dip-switch-6": "SW",
  lm7805: "U",
  ld1117v33: "U",
  "ir-receiver": "IR",
  "ultrasonic-3pin": "US",
  "ultrasonic-hcsr04": "US",
  "pir-sensor": "PIR",
  "keypad-4x4": "KP",
  "neopixel-strip": "DS",
  "neopixel-ring": "DS",
  "ir-remote": "IR",
  "encoder-motor": "M",
  servo: "M",
  "lcd-16x2": "DS",
  "lcd-16x2-i2c": "DS",
  "seven-segment-clock": "DS",
};

/** Reference designators for all parts in a document. */
export function referenceDesignators(document: { parts: Array<{ id: string; type: string }> }): Map<string, string> {
  const counts = new Map<string, number>();
  const designators = new Map<string, string>();
  for (const part of document.parts) {
    const prefix = PREFIX[part.type] ?? "?";
    const next = (counts.get(prefix) ?? 0) + 1;
    counts.set(prefix, next);
    designators.set(part.id, `${prefix}${next}`);
  }
  return designators;
}

/** Human-readable part value for schematic labels. */
export function partValue(part: { type: string; props: Record<string, unknown> }): string {
  switch (part.type) {
    case "resistor":
    case "potentiometer":
      return `${Number(part.props.resistanceOhms ?? 0)} Ω`;
    case "capacitor":
    case "electrolytic-capacitor":
      return `${Number(part.props.capacitanceMicroFarads ?? 0)} µF`;
    case "inductor":
      return `${Number(part.props.inductanceMilliHenries ?? 0)} mH`;
    case "led":
      return String(part.props.color ?? "LED").toUpperCase();
    case "rgb-led":
    case "rgb-led-4":
      return "RGB";
    case "zener-diode":
      return `${Number(part.props.zenerVoltage ?? 0)} V`;
    case "light-bulb":
      return `${Number(part.props.ratedVolts ?? 0)} V`;
    case "coin-cell":
      return "3 V";
    default:
      return part.type;
  }
}

/** Build a netlist from a circuit document. */
export function buildNetlist(document: {
  parts: Array<{ id: string; type: string }>;
  wires: Array<{ from: { partId: string; pinId: string }; to: { partId: string; pinId: string } }>;
}): {
  netCount: number;
  netIdOf: (pin: { partId: string; pinId: string }) => number | undefined;
  areConnected: (a: { partId: string; pinId: string }, b: { partId: string; pinId: string }) => boolean;
} {
  const parent = new Map<string, string>();
  for (const part of document.parts)
    for (const partPin of definitionOf(part.type).pins) {
      const key = pinKey({ partId: part.id, pinId: partPin.id });
      parent.set(key, key);
    }

  function find(key: string): string {
    let root = key;
    while (parent.get(root) !== root) root = parent.get(root) ?? root;
    let current = key;
    while (current !== root) {
      const next = parent.get(current) ?? root;
      parent.set(current, root);
      current = next;
    }
    return root;
  }

  function union(a: string, b: string): void {
    const rootA = find(a);
    const rootB = find(b);
    if (rootA !== rootB) parent.set(rootB, rootA);
  }

  for (const part of document.parts) {
    const internalNets = (definitionOf(part.type) as any).internalNets;
    if (internalNets === void 0) continue;
    for (const group of internalNets) {
      const [first, ...rest] = group;
      if (first === void 0) continue;
      const firstKey = pinKey({ partId: part.id, pinId: first });
      if (!parent.has(firstKey)) continue;
      for (const other of rest) {
        const otherKey = pinKey({ partId: part.id, pinId: other });
        if (parent.has(otherKey)) union(firstKey, otherKey);
      }
    }
  }

  for (const wire of document.wires) {
    const fromKey = pinKey(wire.from);
    const toKey = pinKey(wire.to);
    if (parent.has(fromKey) && parent.has(toKey)) union(fromKey, toKey);
  }

  const netIdByRoot = new Map<string, number>();
  const netIdByPin = new Map<string, number>();
  for (const key of parent.keys()) {
    const root = find(key);
    let netId = netIdByRoot.get(root);
    if (netId === void 0) {
      netId = netIdByRoot.size;
      netIdByRoot.set(root, netId);
    }
    netIdByPin.set(key, netId);
  }

  return {
    netCount: netIdByRoot.size,
    netIdOf: (pin) => netIdByPin.get(pinKey(pin)),
    areConnected: (a, b) => {
      const netA = netIdByPin.get(pinKey(a));
      const netB = netIdByPin.get(pinKey(b));
      return netA !== void 0 && netA === netB;
    },
  };
}