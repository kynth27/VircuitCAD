import type { CircuitDocument, PinRef } from "../../shared/circuit.js";
import { definitionOf } from "../parts/definitions.js";

function pinKey(pin: PinRef): string {
  return `${pin.partId}:${pin.pinId}`;
}

function find(parent: Map<string, string>, key: string): string {
  let root = key;
  let cursor = parent.get(root);
  while (cursor !== void 0 && cursor !== root) {
    root = cursor;
    cursor = parent.get(root);
  }
  let walk = key;
  let next = parent.get(walk);
  while (next !== void 0 && next !== walk) {
    parent.set(walk, root);
    walk = next;
    next = parent.get(walk);
  }
  return root;
}

function union(parent: Map<string, string>, a: string, b: string): void {
  const rootA = find(parent, a);
  const rootB = find(parent, b);
  if (rootA !== rootB) parent.set(rootB, rootA);
}

/** Builds a netlist from the circuit document. */
export function buildNetlist(
  document: CircuitDocument,
  lookup = definitionOf,
): {
  netCount: number;
  netIdByPin: Map<string, number>;
  pinsByNet: Map<number, string[]>;
  netIdOf: (pin: PinRef) => number | undefined;
  areConnected: (a: PinRef, b: PinRef) => boolean;
} {
  const parent = new Map<string, string>();
  for (const part of document.parts)
    for (const partPin of lookup(part.type).pins) {
      const key = pinKey({ partId: part.id, pinId: partPin.id });
      parent.set(key, key);
    }
  for (const part of document.parts) {
    const internalNets = lookup(part.type).internalNets;
    if (internalNets === void 0) continue;
    for (const group of internalNets) {
      const [first, ...rest] = group;
      if (first === void 0) continue;
      const firstKey = pinKey({ partId: part.id, pinId: first });
      if (!parent.has(firstKey)) continue;
      for (const other of rest) {
        const otherKey = pinKey({ partId: part.id, pinId: other });
        if (parent.has(otherKey)) union(parent, firstKey, otherKey);
      }
    }
  }
  for (const wire of document.wires) {
    const fromKey = pinKey(wire.from);
    const toKey = pinKey(wire.to);
    if (parent.has(fromKey) && parent.has(toKey)) union(parent, fromKey, toKey);
  }
  const netIdByRoot = new Map<string, number>();
  const netIdByPin = new Map<string, number>();
  const pinsByNet = new Map<number, string[]>();
  for (const key of parent.keys()) {
    const root = find(parent, key);
    let netId = netIdByRoot.get(root);
    if (netId === void 0) {
      netId = netIdByRoot.size;
      netIdByRoot.set(root, netId);
      pinsByNet.set(netId, []);
    }
    netIdByPin.set(key, netId);
    pinsByNet.get(netId)?.push(key);
  }
  return {
    netCount: netIdByRoot.size,
    netIdByPin,
    pinsByNet,
    netIdOf(pin) {
      return netIdByPin.get(pinKey(pin));
    },
    areConnected(a, b) {
      const netA = netIdByPin.get(pinKey(a));
      const netB = netIdByPin.get(pinKey(b));
      return netA !== void 0 && netA === netB;
    },
  };
}