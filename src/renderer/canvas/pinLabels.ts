import type { Part } from "../../shared/circuit.js";
import { definitionOf } from "../parts/definitions.js";
import { effectivePin, pinWorldPosition } from "./geometry.js";

/** On-screen sizes, divided by the canvas scale so labels stay readable. */
const LABEL_FONT_SIZE = 10;
const LABEL_HEIGHT_FACTOR = 1.15;
const LABEL_CHAR_WIDTH_FACTOR = 0.72;
const LABEL_GAP = 2;
const LABEL_ROW_GAP = 2;
const LABEL_LANE_GAP = 0.5;
const PIN_RADIUS = 4;

type Edge = "top" | "bottom" | "left" | "right";

const EDGE_DIRECTIONS: Record<Edge, { x: number; y: number }> = {
  top: { x: 0, y: -1 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const EDGE_TANGENTS: Record<Edge, { x: number; y: number }> = {
  top: { x: 1, y: 0 },
  bottom: { x: 1, y: 0 },
  left: { x: 0, y: 1 },
  right: { x: 0, y: 1 },
};

/** A laid-out pin label, in world coordinates. */
export interface PinLabelBox {
  pinId: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  edge: Edge;
  row: number;
  inside: boolean;
}

function edgeDistance(pin: { position: { x: number; y: number } }, size: { width: number; height: number }): number {
  return Math.min(
    pin.position.x,
    pin.position.y,
    size.width - pin.position.x,
    size.height - pin.position.y,
  );
}

function nearestEdge(pin: { position: { x: number; y: number } }, size: { width: number; height: number }): Edge {
  return [
    ["top", Math.abs(pin.position.y)],
    ["bottom", Math.abs(pin.position.y - size.height)],
    ["left", Math.abs(pin.position.x)],
    ["right", Math.abs(pin.position.x - size.width)],
  ].reduce((best, entry) => (entry[1] < best[1] ? entry : best))[0] as Edge;
}

function overlaps(a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }): boolean {
  const epsilon = 0.01;
  return (
    a.x < b.x + b.width - epsilon &&
    a.x + a.width > b.x + epsilon &&
    a.y < b.y + b.height - epsilon &&
    a.y + a.height > b.y + epsilon
  );
}

/** True when a layout is too dense for its labels to stay readable. */
export function pinLabelsOverlap(
  boxes: Iterable<{ x: number; y: number; width: number; height: number }>,
): boolean {
  const list = [...boxes];
  for (let a = 0; a < list.length; a += 1)
    for (let b = a + 1; b < list.length; b += 1) {
      const first = list[a];
      const second = list[b];
      if (first !== void 0 && second !== void 0 && overlaps(first, second)) return true;
    }
  return false;
}

function rotateDirection(direction: { x: number; y: number }, rotation: number): { x: number; y: number } {
  switch (rotation) {
    case 0:
      return direction;
    case 90:
      return { x: -direction.y, y: direction.x };
    case 180:
      return { x: -direction.x, y: -direction.y };
    case 270:
      return { x: direction.y, y: -direction.x };
    default:
      return direction;
  }
}

/** Greedy lane packing keeps labels on adjacent pins from overlapping. */
function assignRows(
  entries: Array<{ centerAlongEdge: number; extentAlongEdge: number; pin: { id: string } }>,
  gap: number,
): Map<string, number> {
  const ends: number[] = [];
  const rows = new Map<string, number>();
  for (const entry of [...entries].sort((a, b) => a.centerAlongEdge - b.centerAlongEdge)) {
    const start = entry.centerAlongEdge - entry.extentAlongEdge / 2;
    const end = entry.centerAlongEdge + entry.extentAlongEdge / 2;
    let row = ends.findIndex((laneEnd) => start >= laneEnd + gap);
    if (row === -1) {
      row = ends.length;
      ends.push(end);
    } else ends[row] = end;
    rows.set(entry.pin.id, row);
  }
  return rows;
}

/**
 * Places every pin label next to its pin, centered on the pin. Dense edges such
 * as the Uno headers or an LCD data bus use multiple inward lanes, which keeps
 * long labels off the wires and readable. Labels stay upright when the part is
 * rotated.
 */
export function pinLabelBoxes(part: Part, scale: number): Map<string, PinLabelBox> {
  const definition = definitionOf(part.type);
  const charWidthFactor = definition.pinLabelCharWidthFactor ?? LABEL_CHAR_WIDTH_FACTOR;
  const fontSize = LABEL_FONT_SIZE / scale;
  const height = fontSize * LABEL_HEIGHT_FACTOR;
  const gap = LABEL_GAP / scale;
  const rowGap = LABEL_ROW_GAP / scale;
  const radius = PIN_RADIUS / scale;

  const edgeGroups = new Map<
    Edge,
    Array<{
      pin: { id: string; label: string; position: { x: number; y: number } };
      centerAlongEdge: number;
      extentAlongEdge: number;
      width: number;
      height: number;
      halfNormal: number;
    }>
  >();
  const interiorPins: Array<{ id: string; label: string; position: { x: number; y: number } }> = [];

  for (const pin of definition.pins) {
    const mirrored = effectivePin(part, pin);
    if (edgeDistance(mirrored, definition.size) > 0.01) {
      interiorPins.push(mirrored);
      continue;
    }
    const edge = nearestEdge(mirrored, definition.size);
    const normal = rotateDirection(EDGE_DIRECTIONS[edge], part.rotation);
    const tangent = rotateDirection(EDGE_TANGENTS[edge], part.rotation);
    const world = pinWorldPosition(part, pin.id);
    const width = Math.max(fontSize * 0.9, pin.label.length * fontSize * charWidthFactor + gap);
    const halfNormal = Math.abs(normal.x) > 0.5 ? width / 2 : height / 2;
    const horizontal = Math.abs(tangent.x) > 0.5;
    const entries = edgeGroups.get(edge) ?? [];
    entries.push({
      pin: mirrored,
      centerAlongEdge: horizontal ? world.x : world.y,
      extentAlongEdge: horizontal ? width : height,
      width,
      height,
      halfNormal,
    });
    edgeGroups.set(edge, entries);
  }

  const boxes = new Map<string, PinLabelBox>();
  const layout = new Map<
    Edge,
    { rows: Map<string, number>; normal: { x: number; y: number }; laneStep: number; inside: boolean }
  >();

  for (const [edge, entries] of edgeGroups) {
    const rows = assignRows(entries, LABEL_LANE_GAP / scale);
    const maxRow = Math.max(...rows.values());
    const normal = rotateDirection(EDGE_DIRECTIONS[edge], part.rotation);
    const normalHorizontal = Math.abs(normal.x) > 0.5;
    const maxHalfNormal = Math.max(...entries.map((entry) => entry.halfNormal));
    const maxWidth = Math.max(...entries.map((entry) => entry.width));
    const laneStep = (normalHorizontal ? maxWidth : height) + rowGap;
    const bodyDepth =
      edge === "top" || edge === "bottom" ? definition.size.height : definition.size.width;
    const requiredDepth = radius + gap + maxHalfNormal * 2 + maxRow * laneStep;
    const inside =
      definition.pinLabelForceOutside !== true && entries.length >= 3 && requiredDepth <= bodyDepth;
    layout.set(edge, { rows, normal, laneStep, inside });
  }

  const maxWidthOf = (edge: Edge): number =>
    Math.max(0, ...(edgeGroups.get(edge) ?? []).map((entry) => entry.width));
  const clearance = (radius + gap) * 2;
  for (const [first, second] of [
    ["left", "right"],
    ["top", "bottom"],
  ] as Array<[Edge, Edge]>) {
    const firstLayout = layout.get(first);
    const secondLayout = layout.get(second);
    if (firstLayout?.inside !== true || secondLayout?.inside !== true) continue;
    const bodyDepth = first === "left" ? definition.size.width : definition.size.height;
    if (maxWidthOf(first) + maxWidthOf(second) + clearance > bodyDepth) {
      layout.set(first, { ...firstLayout, inside: false });
      layout.set(second, { ...secondLayout, inside: false });
    }
  }

  for (const [edge, entries] of edgeGroups) {
    const edgeLayout = layout.get(edge);
    if (edgeLayout === void 0) continue;
    const { rows, normal, laneStep, inside } = edgeLayout;
    for (const entry of entries) {
      const row = rows.get(entry.pin.id) ?? 0;
      const pinPosition = pinWorldPosition(part, entry.pin.id);
      const inset = inside ? (definition.pinLabelInset ?? 0) : 0;
      const distance = radius + gap + entry.halfNormal + row * laneStep + inset;
      const side = inside ? -1 : 1;
      const centerX = pinPosition.x + normal.x * side * distance;
      const centerY = pinPosition.y + normal.y * side * distance;
      boxes.set(entry.pin.id, {
        pinId: entry.pin.id,
        label: entry.pin.label,
        x: centerX - entry.width / 2,
        y: centerY - entry.height / 2,
        width: entry.width,
        height: entry.height,
        fontSize,
        edge,
        row,
        inside,
      });
    }
  }

  const directions = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 },
  ];
  for (const pin of interiorPins) {
    const width = Math.max(fontSize * 0.9, pin.label.length * fontSize * charWidthFactor + gap);
    const world = pinWorldPosition(part, pin.id);
    let placed: PinLabelBox | null = null;
    for (let step = 0; step < 4 && placed === null; step += 1)
      for (const direction of directions) {
        const distance =
          radius + gap + (direction.x === 0 ? height / 2 : width / 2) + step * (height + rowGap);
        const centerX = world.x + direction.x * distance;
        const centerY = world.y + direction.y * distance;
        const candidate: PinLabelBox = {
          pinId: pin.id,
          label: pin.label,
          x: centerX - width / 2,
          y: centerY - height / 2,
          width,
          height,
          fontSize,
          edge: nearestEdge(pin, definition.size),
          row: step,
          inside: false,
        };
        if (![...boxes.values()].some((box) => overlaps(candidate, box))) {
          placed = candidate;
          break;
        }
      }
    if (placed !== null) boxes.set(pin.id, placed);
  }

  return boxes;
}
