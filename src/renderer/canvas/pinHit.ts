import type { Part, PinRef, Point } from "../../shared/circuit.js";
import { definitionOf } from "../parts/definitions.js";
import { pinWorldPosition } from "./geometry.js";

/**
 * Finds the closest pin within `radius` world units. Used for snap targets and
 * endpoint drops: hit-testing geometry keeps every socket clickable even when a
 * wire or a handle is drawn above it.
 */
export function findPinNear(parts: Part[], point: Point, radius: number): {
  ref: PinRef;
  point: Point;
  distance: number;
} | null {
  let best: { ref: PinRef; point: Point; distance: number } | null = null;
  for (const part of parts)
    for (const pin of definitionOf(part.type).pins) {
      const world = pinWorldPosition(part, pin.id);
      const distance = Math.hypot(world.x - point.x, world.y - point.y);
      if (distance > radius) continue;
      if (best === null || distance < best.distance)
        best = {
          ref: { partId: part.id, pinId: pin.id },
          point: world,
          distance,
        };
    }
  return best;
}