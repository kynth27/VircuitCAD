import type { Part, Wire, Point, PinRef } from "../../shared/circuit.js";
import { definitionOf } from "../parts/definitions.js";

/** Snaps a point to the grid. */
export function snapPoint(point: Point): Point {
  const grid = 10;
  return {
    x: Math.round(point.x / grid) * grid,
    y: Math.round(point.y / grid) * grid,
  };
}

/** Checks if two pin references are equal. */
export function refsEqual(a: PinRef, b: PinRef): boolean {
  return a.partId === b.partId && a.pinId === b.pinId;
}

/** Checks if a wire already exists between two pins. */
export function hasWireBetween(
  document: { wires: Wire[]; parts: Part[] },
  from: PinRef,
  to: PinRef,
  ignoreId?: string,
): boolean {
  return document.wires.some(
    (wire) =>
      wire.id !== ignoreId &&
      ((refsEqual(wire.from, from) && refsEqual(wire.to, to)) ||
        (refsEqual(wire.from, to) && refsEqual(wire.to, from))),
  );
}

/** Checks if a pin already has a wire connected. */
export function pinHasWire(wires: Wire[], pin: PinRef, ignoreId?: string): boolean {
  return wires.some(
    (wire) =>
      wire.id !== ignoreId &&
      (refsEqual(wire.from, pin) || refsEqual(wire.to, pin)),
  );
}

/**
 * Rotates an offset that is expressed relative to a part's top-left origin,
 * about that part's centre. Quarter turns are done with exact integer maths so
 * pins land on exact grid coordinates rather than `Math.cos(Math.PI / 2)` noise.
 */
export function rotateOffset(
  offset: Point,
  rotation: number,
  size: { width: number; height: number },
): Point {
  const centerX = size.width / 2;
  const centerY = size.height / 2;
  const dx = offset.x - centerX;
  const dy = offset.y - centerY;
  switch (rotation) {
    case 0:
      return { x: offset.x, y: offset.y };
    case 90:
      return { x: centerX - dy, y: centerY + dx };
    case 180:
      return { x: centerX - dx, y: centerY - dy };
    case 270:
      return { x: centerX + dy, y: centerY - dx };
    default:
      return { x: offset.x, y: offset.y };
  }
}

/** Pin offset from the part's top-left after mirroring, before rotation. */
export function localPinPosition(part: Part, pinId: string): Point {
  const definition = definitionOf(part.type);
  const local = definition.pins.find((candidate) => candidate.id === pinId);
  if (local === undefined) return { x: 0, y: 0 };
  return {
    x: part.flipX === true ? definition.size.width - local.position.x : local.position.x,
    y: part.flipY === true ? definition.size.height - local.position.y : local.position.y,
  };
}

/**
 * The pin definition with its mirrored position, for edge and label layout.
 * The position is local to the part (not yet rotated, not yet in world space).
 */
export function effectivePin<T extends { id: string; position: Point }>(
  part: Part,
  pin: T,
): T & { position: Point } {
  return { ...pin, position: localPinPosition(part, pin.id) };
}

/** Absolute world position of a pin, accounting for flipping and rotation. */
export function pinWorldPosition(part: Part, pinId: string): Point {
  const definition = definitionOf(part.type);
  const rotated = rotateOffset(localPinPosition(part, pinId), part.rotation, definition.size);
  return {
    x: part.position.x + rotated.x,
    y: part.position.y + rotated.y,
  };
}

/**
 * Finds the topmost part whose bounding box contains the world point.
 * Used for hover tracking, so pin labels can appear on the part under the
 * cursor even though parts are painted onto a custom canvas.
 */
export function findPartAtPoint(parts: Part[], point: Point): Part | null {
  for (let index = parts.length - 1; index >= 0; index -= 1) {
    const part = parts[index];
    const { width, height } = definitionOf(part.type).size;
    if (
      point.x >= part.position.x &&
      point.x <= part.position.x + width &&
      point.y >= part.position.y &&
      point.y <= part.position.y + height
    ) {
      return part;
    }
  }
  return null;
}

/** Finds the closest pin within radius. */
export function findPinNear(parts: Part[], point: Point, radius: number): {
  ref: PinRef;
  point: Point;
  distance: number;
} | null {
  let best: { ref: PinRef; point: Point; distance: number } | null = null;
  for (const part of parts) {
    for (const pin of definitionOf(part.type).pins) {
      const world = pinWorldPosition(part, pin.id);
      const distance = Math.hypot(world.x - point.x, world.y - point.y);
      if (distance > radius) continue;
      if (best === null || distance < best.distance) {
        best = {
          ref: { partId: part.id, pinId: pin.id },
          point: world,
          distance,
        };
      }
    }
  }
  return best;
}