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

/** Computes the effective pin position accounting for flip. */
export function effectivePin(part: Part, pinDef: { id: string; position: Point }): { position: Point } {
  const { flipX, flipY, rotation, position: partPos } = part;
  const size = definitionOf(part.type).size;
  let { x, y } = pinDef.position;

  if (flipX) x = size.width - x;
  if (flipY) y = size.height - y;

  // Apply rotation
  for (let i = 0; i < rotation / 90; i++) {
    const newX = y;
    const newY = size.width - x;
    x = newX;
    y = newY;
  }

  return { position: { x: partPos.x + x, y: partPos.y + y } };
}

/** Computes the world position of a pin. */
export function pinWorldPosition(part: Part, pinId: string): Point {
  const pinDef = definitionOf(part.type).pins.find((p) => p.id === pinId);
  if (!pinDef) return { x: part.position.x, y: part.position.y };
  const effective = effectivePin(part, pinDef);
  return effective.position;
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