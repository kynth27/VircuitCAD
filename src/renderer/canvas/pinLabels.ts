import type { Part, PartDefinition } from "../../shared/circuit.js";
import { definitionOf } from "../parts/definitions.js";

/** On-screen sizes, divided by the canvas scale so labels stay readable. */
const LABEL_FONT_SIZE = 10;
const LABEL_HEIGHT_FACTOR = 1.15;
const LABEL_CHAR_WIDTH_FACTOR = 0.72;
const LABEL_GAP = 2;
const LABEL_ROW_GAP = 2;
const LABEL_LANE_GAP = 0.5;
const PIN_RADIUS = 4;

const EDGE_DIRECTIONS = {
  top: { x: 0, y: -1 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const EDGE_TANGENTS = {
  top: { x: 1, y: 0 },
  bottom: { x: 1, y: 0 },
  left: { x: 0, y: 1 },
  right: { x: 0, y: 1 },
};

function edgeDistance(pin: { position: { x: number; y: number } }, size: { width: number; height: number }): number {
  return Math.min(
    pin.position.x,
    pin.position.y,
    size.width - pin.position.x,
    size.height - pin.position.y,
  );
}

function nearestEdge(pin: { position: { x: number; y: number } }, size: { width: number; height: number }): keyof typeof EDGE_DIRECTIONS {
  return [
    ["top", Math.abs(pin.position.y)],
    ["bottom", Math.abs(pin.position.y - size.height)],
    ["left", Math.abs(pin.position.x)],
    ["right", Math.abs(pin.position.x - size.width)],
  ].reduce((best, entry) => (entry[1] < best[1] ? entry : best))[0] as keyof typeof EDGE_DIRECTIONS;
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

/** True when any two label boxes collide, in which case the whole set is hidden. */
export function pinLabelsOverlap(boxes: Array<{ x: number; y: number; width: number; height: number } | undefined>): boolean {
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
  }
}

/** Greedy lane packing keeps labels on adjacent pins from overlapping. */
function assignRows(entries: Array<{ centerAlongEdge: number; extentAlongEdge: number; pin: { id: string } }>, gap: number): Map<string, number> {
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

/** Computes the effective pin position accounting for flip. */
function effectivePin(part: Part, pinDef: { id: string; position: { x: number; y: number } }): { position: { x: number; y: number } } {
  const { flipX, flipY, rotation, position: partPos } = part;
  const size = definitionOf(part.type).size;
  let { x, y } = pinDef.position;

  if (flipX) x = size.width - x;
  if (flipY) y = size.height - y;

  for (let i = 0; i < rotation / 90; i++) {
    const newX = y;
    const newY = size.width - x;
    x = newX;
    y = newY;
  }

  return { position: { x: partPos.x + x, y: partPos.y + y } };
}

/**
 * Places every pin label next to its pin, centered on the pin. Dense edges such
 * as the Uno headers or an LCD data bus use multiple inward lanes, which keeps
 * long labels off the wires and readable. Labels stay upright when the part is
 * rotated.
 */
export function pinLabelBoxes(part: Part, scale: number): Array<{
  pin: { id: string; label: string; position: { x: number; y: number } };
  box: { x: number; y: number; width: number; height: number };
  angle: number;
  mirrored: boolean;
}> {
  const definition = definitionOf(part.type);
  const charWidthFactor = definition.pinLabelCharWidthFactor ?? LABEL_CHAR_WIDTH_FACTOR;
  const fontSize = LABEL_FONT_SIZE / scale;
  const height = fontSize * LABEL_HEIGHT_FACTOR;
  const gap = LABEL_GAP / scale;
  const rowGap = LABEL_ROW_GAP / scale;
  const radius = PIN_RADIUS / scale;

  const edgeGroups = new Map<string, Array<{ pin: any; mirrored: any; label: string; width: number; centerAlongEdge: number; extentAlongEdge: number }>>();
  const interiorPins: Array<{ pin: any; mirrored: any; label: string; width: number }> = [];

  for (const pin of definition.pins) {
    const mirrored = effectivePin(part, pin);
    if (edgeDistance(mirrored.position, definition.size) > 0.01) {
      interiorPins.push({ pin: mirrored, mirrored, label: pin.label, width: pin.label.length * fontSize * charWidthFactor });
      continue;
    }
    const edge = nearestEdge(mirrored.position, definition.size);
    if (!edgeGroups.has(edge)) edgeGroups.set(edge, []);
    const labelWidth = pin.label.length * fontSize * charWidthFactor;
    edgeGroups.get(edge)!.push({
      pin: mirrored,
      mirrored,
      label: pin.label,
      width: labelWidth,
      centerAlongEdge: edge === "top" || edge === "bottom" ? mirrored.position.x : mirrored.position.y,
      extentAlongEdge: labelWidth + 2 * gap,
    });
  }

  const boxes: Array<{
    pin: { id: string; label: string; position: { x: number; y: number } };
    box: { x: number; y: number; width: number; height: number };
    angle: number;
    mirrored: boolean;
  }> = [];

  for (const [edge, pins] of edgeGroups) {
    const rows = assignRows(pins, LABEL_LANE_GAP / scale);
    const direction = EDGE_DIRECTIONS[edge as keyof typeof EDGE_DIRECTIONS];
    const tangent = EDGE_TANGENTS[edge as keyof typeof EDGE_TANGENTS];
    const offset = radius + gap;

    for (const entry of pins) {
      const row = rows.get(entry.pin.id) ?? 0;
      const laneOffset = offset + row * (height + rowGap);
      const perpendicular = { x: -tangent.y * laneOffset, y: tangent.x * laneOffset };
      const along = tangent.x !== 0 ? entry.mirrored.position.x : entry.mirrored.position.y;
      const centerOffset = (entry.width / 2) * (entry.mirrored.position.x < along ? -1 : 1);
      const labelCenter = { x: along + tangent.x * centerOffset, y: along + tangent.y * centerOffset };
      const boxCenter = { x: labelCenter.x + perpendicular.x, y: labelCenter.y + perpendicular.y };

      let angle = 0;
      let mirrored = false;
      if (edge === "left") angle = -90;
      else if (edge === "right") angle = 90;
      else if (edge === "top") angle = 0;
      else if (edge === "bottom") { angle = 180; mirrored = true; }

      boxes.push({
        pin: { id: entry.pin.id, label: entry.label, position: entry.mirrored.position },
        box: {
          x: boxCenter.x - entry.width / 2,
          y: boxCenter.y - height / 2,
          width: entry.width,
          height,
        },
        angle,
        mirrored,
      });
    }
  }

  for (const entry of interiorPins) {
    const labelWidth = entry.label.length * fontSize * charWidthFactor;
    boxes.push({
      pin: { id: entry.pin.id, label: entry.label, position: entry.mirrored.position },
      box: {
        x: entry.mirrored.position.x - labelWidth / 2,
        y: entry.mirrored.position.y - height / 2,
        width: labelWidth,
        height,
      },
      angle: 0,
      mirrored: false,
    });
  }

  return boxes;
}