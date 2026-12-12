import type { CircuitDocument } from "../../shared/circuit.js";

export function createHistory(limit = 100) {
  const past: CircuitDocument[] = [];
  const future: CircuitDocument[] = [];
  return {
    get depth() {
      return past.length;
    },
    push(previous: CircuitDocument) {
      past.push(previous);
      if (past.length > limit) past.shift();
      future.length = 0;
    },
    undo(current: CircuitDocument): CircuitDocument | null {
      const previous = past.pop();
      if (previous === void 0) return null;
      future.push(current);
      return previous;
    },
    redo(current: CircuitDocument): CircuitDocument | null {
      const next = future.pop();
      if (next === void 0) return null;
      past.push(current);
      return next;
    },
    canUndo(): boolean {
      return past.length > 0;
    },
    canRedo(): boolean {
      return future.length > 0;
    },
    clear() {
      past.length = 0;
      future.length = 0;
    },
  };
}