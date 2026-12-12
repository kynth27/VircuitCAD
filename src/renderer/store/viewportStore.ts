import { create } from "zustand";
import { useCircuitStore } from "./circuitStore.js";
import { definitionOf } from "../parts/definitions.js";
import { pinWorldPosition } from "../canvas/geometry.js";

const INITIAL_VIEWPORT = { scale: 1, offsetX: 60, offsetY: 60 };
const MIN_SCALE = 0.1;
const MAX_SCALE = 4;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Axis-aligned world bounds of every part and wire anchor, or null when empty. */
function circuitContentBounds(): { min: { x: number; y: number }; max: { x: number; y: number } } | null {
  const { parts, notes = [] } = useCircuitStore.getState().document;
  if (parts.length === 0 && notes.length === 0) return null;
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  const include = (point: { x: number; y: number }) => {
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
  };
  for (const part of parts) {
    const { width, height } = definitionOf(part.type).size;
    include(part.position);
    include({ x: part.position.x + width, y: part.position.y + height });
    for (const pin of definitionOf(part.type).pins) include(pinWorldPosition(part, pin.id));
  }
  for (const note of notes) {
    include(note.position);
    include({ x: note.position.x + 220, y: note.position.y + noteHeight(note.text) });
  }
  if (!Number.isFinite(minX)) return null;
  return { min: { x: minX, y: minY }, max: { x: maxX, y: maxY } };
}

function noteHeight(text: string): number {
  const lines = text.split("\n").length;
  return 40 + lines * 20;
}

/** Centre-fit a world bounds rectangle inside a viewport of the given size. */
function fitViewport(
  size: { width: number; height: number },
  bounds: { min: { x: number; y: number }; max: { x: number; y: number } },
) {
  const width = Math.max(1, bounds.max.x - bounds.min.x);
  const height = Math.max(1, bounds.max.y - bounds.min.y);
  const usableWidth = Math.max(1, size.width - 128);
  const usableHeight = Math.max(1, size.height - 128);
  const scale = clamp(Math.min(usableWidth / width, usableHeight / height), MIN_SCALE, 4);
  return {
    scale,
    offsetX: (size.width - width * scale) / 2 - bounds.min.x * scale,
    offsetY: (size.height - height * scale) / 2 - bounds.min.y * scale,
  };
}

const pendingPan = { x: 0, y: 0 };
let pendingPanFrame: number | null = null;

interface ViewportState {
  viewport: { scale: number; offsetX: number; offsetY: number };
  size: { width: number; height: number };
  setViewport: (viewport: { scale: number; offsetX: number; offsetY: number }) => void;
  setSize: (size: { width: number; height: number }) => void;
  zoomBy: (factor: number, anchor?: { x: number; y: number }) => void;
  zoomTo: (scale: number) => void;
  panBy: (dx: number, dy: number) => void;
  fitToContent: () => void;
  reset: () => void;
}

export const useViewportStore = create<ViewportState>()((set, get) => {
  function anchoredZoom(nextScale: number, anchor?: { x: number; y: number }) {
    const { viewport, size } = get();
    const scale = clamp(nextScale, MIN_SCALE, MAX_SCALE);
    const point = anchor ?? { x: size.width / 2, y: size.height / 2 };
    const worldX = (point.x - viewport.offsetX) / viewport.scale;
    const worldY = (point.y - viewport.offsetY) / viewport.scale;
    set({
      viewport: {
        scale,
        offsetX: point.x - worldX * scale,
        offsetY: point.y - worldY * scale,
      },
    });
  }

  return {
    viewport: INITIAL_VIEWPORT,
    size: { width: 800, height: 600 },
    setViewport(viewport) {
      set({ viewport });
    },
    setSize(size) {
      const previous = get().size;
      if (previous.width === size.width && previous.height === size.height) return;
      set({ size });
    },
    zoomBy(factor, anchor) {
      anchoredZoom(get().viewport.scale * factor, anchor);
    },
    zoomTo(scale) {
      anchoredZoom(scale);
    },
    panBy(dx, dy) {
      pendingPan.x += dx;
      pendingPan.y += dy;
      if (pendingPanFrame === null) {
        pendingPanFrame = requestAnimationFrame(() => {
          pendingPanFrame = null;
          const deltaX = pendingPan.x;
          const deltaY = pendingPan.y;
          pendingPan.x = 0;
          pendingPan.y = 0;
          if (deltaX === 0 && deltaY === 0) return;
          const { viewport } = get();
          set({
            viewport: {
              ...viewport,
              offsetX: viewport.offsetX + deltaX,
              offsetY: viewport.offsetY + deltaY,
            },
          });
        });
      }
    },
    fitToContent() {
      const { size } = get();
      const bounds = circuitContentBounds();
      if (bounds === null) {
        set({ viewport: INITIAL_VIEWPORT });
        return;
      }
      set({ viewport: fitViewport(size, bounds) });
    },
    reset() {
      set({ viewport: INITIAL_VIEWPORT });
    },
  };
});

if (typeof window !== "undefined") {
  (window as any).__LCD_VIEWPORT_STORE__ = useViewportStore;
}