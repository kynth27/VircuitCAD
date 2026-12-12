import { partSchema, type Part, type Wire, type Point } from "../../shared/circuit.js";
import { definitionOf } from "../parts/definitions.js";
import { refsEqual, hasWireBetween, pinHasWire, snapPoint, effectivePin, pinWorldPosition } from "../canvas/geometry.js";

/** Creates a unique ID with a prefix. */
export function createId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

/** Duplicates a part with an offset. */
export function duplicatePart(part: Part, offset: Point): Part {
  return partSchema.parse({
    ...part,
    id: createId(part.type),
    position: {
      x: part.position.x + offset.x,
      y: part.position.y + offset.y,
    },
  });
}

/** Deep clones a value. */
export function structuredClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}