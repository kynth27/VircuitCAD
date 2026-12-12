(function (root, factory) {
  var mod = { exports: {} };
  factory(mod, mod.exports);
  root.SchematicNew = mod.exports;
  if (typeof module !== 'undefined' && module.exports) module.exports = mod.exports;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (module, exports) {
"use strict";
var __schematicModules = {};
var __schematicCache = {};
function __schematicRequire(name) {
  if (__schematicCache[name]) return __schematicCache[name].exports;
  var factory = __schematicModules[name];
  if (!factory) return require(name);
  var mod = { exports: {} };
  __schematicCache[name] = mod;
  factory(mod, mod.exports, __schematicRequire);
  return mod.exports;
}
__schematicModules["./bridge"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildEngineInput = buildEngineInput;
exports.buildEngineTheme = buildEngineTheme;
exports.parseEngineSvg = parseEngineSvg;
const schematicSpec_1 = require("./schematicSpec");
const SKIPPED_TYPES = new Set([
    "breadboard",
    "breadboard-small",
    "breadboard-mini",
    "jumper-wire",
]);
const PREFERRED_NET_NAMES = ["GND", "5V", "3V3", "VIN", "VCC", "+5V", "+3V3"];
const PIN_KINDS = new Set(["passive", "digital", "analog", "power", "ground"]);
function normalizeKind(kind) {
    if (kind !== undefined && PIN_KINDS.has(kind)) {
        return kind;
    }
    return "passive";
}
function safeDefinition(helpers, type) {
    try {
        return helpers.definitionOf(type);
    }
    catch {
        return null;
    }
}
/**
 * Converts the app's circuit document into the engine's netlist input. Breadboards
 * and jumper wires are prototyping hardware rather than schematic symbols, so they
 * never become parts; a net that only exists on a breadboard strip disappears and
 * a net that also reaches a real component is drawn between those components.
 */
function buildEngineInput(document, helpers) {
    const netlist = helpers.buildNetlist(document);
    const parts = Array.isArray(document?.parts) ? document.parts : [];
    const typeById = new Map();
    for (const part of parts)
        typeById.set(part.id, part.type);
    const summaries = new Map();
    for (const [netId, pinKeys] of netlist.pinsByNet) {
        const summary = { partIds: new Set(), labels: new Set(), kinds: new Set(), pinCount: 0 };
        for (const key of pinKeys) {
            const separator = key.indexOf(":");
            if (separator < 0)
                continue;
            const partId = key.slice(0, separator);
            const pinId = key.slice(separator + 1);
            const type = typeById.get(partId);
            if (type === undefined)
                continue;
            const definition = safeDefinition(helpers, type);
            if (definition === null)
                continue;
            const pin = definition.pins.find((candidate) => candidate.id === pinId);
            if (pin === undefined)
                continue;
            summary.labels.add(pin.label);
            summary.kinds.add(normalizeKind(pin.kind));
            summary.pinCount += 1;
            if (!SKIPPED_TYPES.has(type))
                summary.partIds.add(partId);
        }
        summaries.set(netId, summary);
    }
    const drawable = parts.filter((part) => !SKIPPED_TYPES.has(part.type));
    const designators = helpers.referenceDesignators(drawable);
    const engineParts = [];
    for (const part of drawable) {
        const definition = safeDefinition(helpers, part.type);
        if (definition === null)
            continue;
        const enginePins = definition.pins.map((pin) => {
            const netId = netlist.netIdByPin.get(`${part.id}:${pin.id}`);
            const summary = netId === undefined ? undefined : summaries.get(netId);
            const drawn = summary !== undefined && summary.partIds.size >= 2;
            // A pin is connected in the model as soon as it shares a net with any
            // other pin, even when that net never reaches a second schematic part.
            const connected = summary !== undefined && summary.pinCount >= 2;
            return {
                id: pin.id,
                name: pin.label,
                kind: normalizeKind(pin.kind),
                net: drawn ? String(netId) : null,
                connected,
            };
        });
        let value = null;
        try {
            value = helpers.partValue(part);
        }
        catch {
            value = null;
        }
        engineParts.push({
            id: part.id,
            type: part.type,
            designator: designators.get(part.id) ?? "",
            value: value ?? "",
            label: definition.label ?? part.type,
            pins: enginePins,
        });
    }
    const nets = [];
    for (const [netId, summary] of summaries) {
        if (summary.partIds.size < 2)
            continue;
        const preferred = PREFERRED_NET_NAMES.find((candidate) => summary.labels.has(candidate));
        let name;
        if (preferred !== undefined)
            name = preferred;
        else if (summary.labels.size === 1)
            name = [...summary.labels][0];
        else
            name = null;
        let kind = "signal";
        if (summary.kinds.has("ground") && !summary.kinds.has("power")) {
            kind = "ground";
            name = preferred ?? "GND";
        }
        else if (summary.kinds.has("power")) {
            kind = "power";
            name = preferred ?? "5V";
        }
        nets.push({ id: String(netId), name, kind });
    }
    nets.sort((a, b) => Number(a.id) - Number(b.id));
    // Stable, compact names for unnamed nets: N1..Nk in sorted net order. The
    // same text is used at every end of a net so the drawing reads back exactly.
    const usedNames = new Map();
    let unnamed = 0;
    for (const net of nets) {
        if (net.name === null) {
            unnamed += 1;
            net.name = `N${unnamed}`;
        }
        const seen = usedNames.get(net.name) ?? 0;
        usedNames.set(net.name, seen + 1);
        if (seen > 0) {
            let suffix = 2;
            while (usedNames.has(`${net.name}#${suffix}`)) suffix += 1;
            net.name = `${net.name}#${suffix}`;
            usedNames.set(net.name, 1);
        }
    }
    return { parts: engineParts, nets };
}
/**
 * Builds the engine theme from the app's design tokens so the schematic follows
 * the active light or dark theme instead of shipping its own palette.
 */
function buildEngineTheme(dark, readToken) {
    const fallback = dark ? schematicSpec_1.DARK_THEME : schematicSpec_1.LIGHT_THEME;
    const read = (name, fallbackValue) => {
        try {
            const value = readToken(name);
            if (typeof value === "string" && value.trim() !== "")
                return value.trim();
        }
        catch {
            /* fall through to the built-in palette */
        }
        return fallbackValue;
    };
    return {
        name: dark ? "dark" : "light",
        canvas: read("--cb-canvas", fallback.canvas),
        symbol: read("--cb-text", fallback.symbol),
        symbolFill: read("--cb-surface", fallback.symbolFill),
        symbolText: read("--cb-text", fallback.symbolText),
        mutedText: read("--cb-text-muted", fallback.mutedText),
        wire: read("--cb-wire-signal", fallback.wire),
        wirePower: read("--cb-wire-positive", fallback.wirePower),
        wireGround: read("--cb-wire-ground", fallback.wireGround),
        junction: read("--cb-text", fallback.junction),
        labelText: read("--cb-text", fallback.labelText),
        labelBackground: read("--cb-surface", fallback.labelBackground),
        accent: read("--cb-primary", fallback.accent),
    };
}
/**
 * Splits the engine's standalone SVG document into the markup and view box the
 * app needs to embed it in its own schematic canvas.
 */
function parseEngineSvg(svg) {
    const openEnd = svg.indexOf(">");
    const closeStart = svg.lastIndexOf("</svg>");
    if (openEnd < 0 || closeStart < 0 || closeStart < openEnd) {
        throw new Error("schematic engine produced an unexpected SVG document");
    }
    const openTag = svg.slice(0, openEnd);
    const viewBoxMatch = /viewBox="([^"]+)"/.exec(openTag);
    const widthMatch = /\swidth="([0-9.]+)"/.exec(openTag);
    const heightMatch = /\sheight="([0-9.]+)"/.exec(openTag);
    const viewBox = viewBoxMatch === null ? "0 0 1 1" : viewBoxMatch[1];
    const box = viewBox.split(/\s+/).map((value) => Number(value));
    const width = widthMatch === null ? box[2] ?? 1 : Number(widthMatch[1]);
    const height = heightMatch === null ? box[3] ?? 1 : Number(heightMatch[1]);
    return {
        inner: svg.slice(openEnd + 1, closeStart),
        viewBox,
        width: width > 0 ? width : 1,
        height: height > 0 ? height : 1,
    };
}

};
__schematicModules["./geometry"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LINE_HEIGHT_RATIO = exports.CHAR_WIDTH_RATIO = void 0;
exports.textBox = textBox;
exports.boxesOverlap = boxesOverlap;
exports.boxContains = boxContains;
exports.segmentIntersectsBox = segmentIntersectsBox;
exports.segmentsCross = segmentsCross;
exports.cross = cross;
exports.collinearOverlapLength = collinearOverlapLength;
exports.clampToGrid = clampToGrid;
exports.CHAR_WIDTH_RATIO = 0.6;
exports.LINE_HEIGHT_RATIO = 1.2;
function textBox(text, x, y, size, anchor) {
    const width = Math.max(text.length, 1) * size * exports.CHAR_WIDTH_RATIO;
    const height = size * exports.LINE_HEIGHT_RATIO;
    let minX = x;
    if (anchor === "middle")
        minX = x - width / 2;
    if (anchor === "end")
        minX = x - width;
    return {
        minX,
        minY: y - height / 2,
        maxX: minX + width,
        maxY: y + height / 2,
    };
}
function boxesOverlap(a, b) {
    return a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY;
}
function boxContains(box, x, y) {
    return x >= box.minX && x <= box.maxX && y >= box.minY && y <= box.maxY;
}
function segmentIntersectsBox(x1, y1, x2, y2, box) {
    if (boxContains(box, x1, y1) || boxContains(box, x2, y2))
        return true;
    const edges = [
        [box.minX, box.minY, box.maxX, box.minY],
        [box.maxX, box.minY, box.maxX, box.maxY],
        [box.maxX, box.maxY, box.minX, box.maxY],
        [box.minX, box.maxY, box.minX, box.minY],
    ];
    for (const edge of edges) {
        if (segmentsCross(x1, y1, x2, y2, edge[0], edge[1], edge[2], edge[3]))
            return true;
    }
    return false;
}
function segmentsCross(ax1, ay1, ax2, ay2, bx1, by1, bx2, by2) {
    const d1 = cross(ax1, ay1, ax2, ay2, bx1, by1);
    const d2 = cross(ax1, ay1, ax2, ay2, bx2, by2);
    const d3 = cross(bx1, by1, bx2, by2, ax1, ay1);
    const d4 = cross(bx1, by1, bx2, by2, ax2, ay2);
    return d1 * d2 < 0 && d3 * d4 < 0;
}
function cross(ax, ay, bx, by, cx, cy) {
    return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}
function collinearOverlapLength(ax1, ay1, ax2, ay2, bx1, by1, bx2, by2) {
    const aHorizontal = ay1 === ay2;
    const bHorizontal = by1 === by2;
    if (aHorizontal !== bHorizontal)
        return 0;
    if (aHorizontal) {
        if (ay1 !== by1)
            return 0;
        const start = Math.max(Math.min(ax1, ax2), Math.min(bx1, bx2));
        const end = Math.min(Math.max(ax1, ax2), Math.max(bx1, bx2));
        return Math.max(0, end - start);
    }
    if (ax1 !== bx1)
        return 0;
    const start = Math.max(Math.min(ay1, ay2), Math.min(by1, by2));
    const end = Math.min(Math.max(ay1, ay2), Math.max(by1, by2));
    return Math.max(0, end - start);
}
function clampToGrid(value, grid) {
    return Math.round(value / grid) * grid;
}

};
__schematicModules["./placement"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.classifyNet = classifyNet;
exports.placeParts = placeParts;
const symbols_1 = require("./symbols");
function classifyNet(net, id, powerNames, groundNames) {
    if (net?.kind)
        return net.kind;
    const name = (net?.name ?? id).toUpperCase();
    if (groundNames.some((candidate) => name === candidate.toUpperCase()))
        return "ground";
    if (powerNames.some((candidate) => name === candidate.toUpperCase()))
        return "power";
    return "signal";
}
function designatorFor(part, index, counters) {
    if (part.designator)
        return part.designator;
    const prefix = part.type
        .split("-")
        .map((chunk) => chunk[0])
        .join("")
        .toUpperCase()
        .slice(0, 2);
    const next = (counters.get(prefix) ?? 0) + 1;
    counters.set(prefix, next);
    return `${prefix}${next || index + 1}`;
}
function valueFor(part) {
    if (part.value)
        return part.value;
    const props = part.props;
    if (props) {
        if (typeof props.resistanceOhms === "number")
            return `${props.resistanceOhms}Ω`;
        if (typeof props.capacitanceMicroFarads === "number")
            return `${props.capacitanceMicroFarads}µF`;
        if (typeof props.color === "string")
            return String(props.color);
    }
    return "";
}
function sideMap(symbol) {
    const map = new Map();
    for (const pin of symbol.pins)
        map.set(pin.id, pin.side);
    return map;
}
function countCrossings(edges, order, layers) {
    const buckets = Array.from({ length: Math.max(layers - 1, 0) }, () => []);
    for (const edge of edges) {
        const upper = order.get(edge.from);
        const lower = order.get(edge.to);
        if (upper === undefined || lower === undefined)
            continue;
        const layer = Math.max(upper, lower);
        const bucket = buckets[layer - 1];
        if (!bucket)
            continue;
        if (upper < lower)
            bucket.push({ upper, lower });
        else
            bucket.push({ upper: lower, lower: upper });
    }
    let crossings = 0;
    for (const bucket of buckets) {
        for (let i = 0; i < bucket.length; i += 1) {
            for (let j = i + 1; j < bucket.length; j += 1) {
                const a = bucket[i];
                const b = bucket[j];
                if ((a.upper < b.upper && a.lower > b.lower) || (b.upper < a.upper && b.lower > a.lower)) {
                    crossings += 1;
                }
            }
        }
    }
    return crossings;
}
function placeParts(input, spec, powerNames, groundNames) {
    const counters = new Map();
    const built = new Map();
    const parts = [];
    const unplaced = [];
    const isolatedIds = new Set();
    input.parts.forEach((part, index) => {
        const symbol = (0, symbols_1.buildSymbol)(part, spec);
        built.set(part.id, symbol);
        const connected = symbol.pins.some((pin) => pin.net !== null);
        if (!connected && spec.collapseUnconnectedPins)
            isolatedIds.add(part.id);
        parts.push({
            part,
            symbol,
            designator: designatorFor(part, index, counters),
            value: valueFor(part),
            column: 0,
            order: 0,
            x: 0,
            y: 0,
        });
    });
    const netKind = new Map();
    for (const net of input.nets) {
        netKind.set(net.id, classifyNet(net, net.id, powerNames, groundNames));
    }
    const netPins = new Map();
    for (const part of input.parts) {
        for (const pin of part.pins) {
            if (!pin.net)
                continue;
            const list = netPins.get(pin.net) ?? [];
            list.push({ partId: part.id, pinId: pin.id });
            netPins.set(pin.net, list);
        }
    }
    const sides = new Map();
    for (const part of parts)
        sides.set(part.part.id, sideMap(part.symbol));
    const edges = [];
    const edgeKeys = new Set();
    const addEdge = (from, to, netId, fromPin, toPin, reversed = false) => {
        if (from === to)
            return;
        const key = `${from}->${to}`;
        if (edgeKeys.has(key))
            return;
        edgeKeys.add(key);
        edges.push({ from, to, netId, reversed, fromPin, toPin });
    };
    const netIds = Array.from(netPins.keys()).sort();
    for (const netId of netIds) {
        if (netKind.get(netId) !== "signal")
            continue;
        const members = netPins.get(netId) ?? [];
        const sources = [];
        const sinks = [];
        const others = [];
        for (const member of members) {
            const part = parts.find((candidate) => candidate.part.id === member.partId);
            if (!part)
                continue;
            const side = sides.get(member.partId)?.get(member.pinId);
            if (side === "right")
                sources.push(member);
            else if (side === "left")
                sinks.push(member);
            else
                others.push(member);
        }
        const uniqueSources = Array.from(new Set(sources.map((member) => member.partId))).sort();
        const uniqueSinks = Array.from(new Set(sinks.map((member) => member.partId))).sort();
        if (uniqueSources.length > 0 && uniqueSinks.length > 0) {
            for (const from of uniqueSources) {
                for (const to of uniqueSinks) {
                    const fromPin = sources
                        .filter((member) => member.partId === from)
                        .sort((a, b) => (a.pinId < b.pinId ? -1 : 1))[0];
                    const toPin = sinks
                        .filter((member) => member.partId === to)
                        .sort((a, b) => (a.pinId < b.pinId ? -1 : 1))[0];
                    addEdge(from, to, netId, fromPin?.pinId, toPin?.pinId);
                }
            }
        }
        else {
            const chain = Array.from(new Set([...uniqueSources, ...uniqueSinks, ...others.map((member) => member.partId)])).sort();
            for (let index = 0; index + 1 < chain.length; index += 1) {
                const from = chain[index];
                const to = chain[index + 1];
                const fromPin = [...sources, ...sinks, ...others]
                    .filter((member) => member.partId === from)
                    .sort((a, b) => (a.pinId < b.pinId ? -1 : 1))[0];
                const toPin = [...sources, ...sinks, ...others]
                    .filter((member) => member.partId === to)
                    .sort((a, b) => (a.pinId < b.pinId ? -1 : 1))[0];
                addEdge(from, to, netId, fromPin?.pinId, toPin?.pinId);
            }
        }
    }
    // The layer walk has to be independent of the order the parts arrive in,
    // otherwise the same drawing would be laid out differently every time.
    const partIds = parts.map((part) => part.part.id).sort();
    const adjacency = new Map();
    for (const id of partIds)
        adjacency.set(id, []);
    for (const edge of edges)
        adjacency.get(edge.from)?.push(edge.to);
    const acyclicEdges = [];
    const color = new Map();
    const stack = [];
    const visit = (id) => {
        color.set(id, 1);
        stack.push(id);
        for (const next of [...(adjacency.get(id) ?? [])].sort()) {
            const state = color.get(next) ?? 0;
            if (state === 1) {
                const edge = edges.find((candidate) => candidate.from === id && candidate.to === next);
                if (edge)
                    edge.reversed = true;
            }
            else if (state === 0) {
                visit(next);
            }
        }
        stack.pop();
        color.set(id, 2);
    };
    for (const id of partIds) {
        if ((color.get(id) ?? 0) === 0)
            visit(id);
    }
    for (const edge of edges)
        if (!edge.reversed)
            acyclicEdges.push(edge);
    const layerOf = new Map();
    const incoming = new Map();
    for (const id of partIds)
        incoming.set(id, []);
    for (const edge of acyclicEdges)
        incoming.get(edge.to)?.push(edge.from);
    const queue = partIds.filter((id) => (incoming.get(id) ?? []).length === 0).sort();
    for (const id of queue)
        layerOf.set(id, 0);
    const pending = new Map();
    for (const id of partIds)
        pending.set(id, (incoming.get(id) ?? []).length);
    const layerQueue = [...queue];
    while (layerQueue.length > 0) {
        const id = layerQueue.shift();
        const layer = layerOf.get(id) ?? 0;
        for (const edge of acyclicEdges) {
            if (edge.from !== id)
                continue;
            const next = edge.to;
            layerOf.set(next, Math.max(layerOf.get(next) ?? 0, layer + 1));
            const left = (pending.get(next) ?? 0) - 1;
            pending.set(next, left);
            if (left === 0)
                layerQueue.push(next);
        }
    }
    for (const id of partIds)
        if (!layerOf.has(id))
            layerOf.set(id, 0);
    const promotionLimit = 3;
    for (let pass = 0; pass < promotionLimit; pass += 1) {
        for (const id of partIds) {
            const layer = layerOf.get(id) ?? 0;
            if (layer === 0)
                continue;
            let best = layer;
            for (const edge of acyclicEdges) {
                if (edge.to !== id)
                    continue;
                const fromLayer = layerOf.get(edge.from) ?? 0;
                if (layer - fromLayer > 2 && fromLayer + 1 < best)
                    best = fromLayer + 1;
            }
            if (best < layer) {
                const conflicts = acyclicEdges.some((edge) => edge.from === id && (layerOf.get(edge.to) ?? 0) >= best);
                if (!conflicts)
                    layerOf.set(id, best);
            }
        }
    }
    const baseLayerCount = Math.max(...Array.from(layerOf.values()), 0) + 1;
    for (const id of isolatedIds)
        layerOf.set(id, baseLayerCount);
    const layerCount = Math.max(...Array.from(layerOf.values()), 0) + 1;
    const layers = Array.from({ length: layerCount }, () => []);
    for (const id of [...partIds].sort())
        layers[layerOf.get(id) ?? 0].push(id);
    const order = new Map();
    const applyOrder = () => {
        layers.forEach((layer) => {
            layer.forEach((id, index) => order.set(id, index));
        });
    };
    applyOrder();
    let bestCrossings = countCrossings(acyclicEdges, order, layerCount);
    let bestLayers = layers.map((layer) => [...layer]);
    let stale = 0;
    for (let sweep = 0; sweep < spec.maxCrossingSweeps; sweep += 1) {
        const downward = sweep % 2 === 0;
        if (downward) {
            for (let layerIndex = 1; layerIndex < layerCount; layerIndex += 1) {
                layers[layerIndex] = sortByBarycenter(layers[layerIndex], acyclicEdges, order, layerIndex, -1);
            }
        }
        else {
            for (let layerIndex = layerCount - 2; layerIndex >= 0; layerIndex -= 1) {
                layers[layerIndex] = sortByBarycenter(layers[layerIndex], acyclicEdges, order, layerIndex, 1);
            }
        }
        applyOrder();
        const crossings = countCrossings(acyclicEdges, order, layerCount);
        if (crossings < bestCrossings) {
            bestCrossings = crossings;
            bestLayers = layers.map((layer) => [...layer]);
            stale = 0;
        }
        else {
            stale += 1;
            if (stale >= 2)
                break;
        }
    }
    for (let layerIndex = 0; layerIndex < layerCount; layerIndex += 1) {
        layers[layerIndex] = bestLayers[layerIndex];
    }
    applyOrder();
    const columnOf = new Map();
    layers.forEach((layer, layerIndex) => {
        layer.forEach((id, index) => columnOf.set(id, layerIndex));
    });
    for (const part of parts) {
        part.column = columnOf.get(part.part.id) ?? 0;
        part.order = order.get(part.part.id) ?? 0;
    }
    const partById = new Map(parts.map((part) => [part.part.id, part]));
    for (const part of parts) {
        let rightCount = 0;
        let leftCount = 0;
        for (const edge of acyclicEdges) {
            if (edge.from === part.part.id) {
                const other = partById.get(edge.to);
                if (!other)
                    continue;
                if (other.column > part.column)
                    rightCount += 1;
                if (other.column < part.column)
                    leftCount += 1;
            }
            if (edge.to === part.part.id) {
                const other = partById.get(edge.from);
                if (!other)
                    continue;
                if (other.column > part.column)
                    rightCount += 1;
                if (other.column < part.column)
                    leftCount += 1;
            }
        }
        if (rightCount === 0 && leftCount === 0)
            continue;
        const hasRight = part.symbol.pins.some((pin) => pin.side === "right" && pin.net !== null);
        const hasLeft = part.symbol.pins.some((pin) => pin.side === "left" && pin.net !== null);
        if (hasRight && hasLeft)
            continue;
        const wantsRight = rightCount >= leftCount;
        if (wantsRight && !hasRight && hasLeft) {
            part.symbol = (0, symbols_1.flipSymbolHorizontally)(part.symbol);
        }
        else if (!wantsRight && !hasLeft && hasRight) {
            part.symbol = (0, symbols_1.flipSymbolHorizontally)(part.symbol);
        }
    }
    const columnHeights = new Map();
    for (const part of parts) {
        const current = columnHeights.get(part.column) ?? 0;
        columnHeights.set(part.column, current + part.symbol.height + gridOf(spec));
    }
    const maxColumnHeight = Math.max(...Array.from(columnHeights.values()), 0);
    const yOf = new Map();
    for (let layerIndex = 0; layerIndex < layerCount; layerIndex += 1) {
        const layer = layers[layerIndex];
        let cursor = 0;
        for (const id of layer) {
            const part = parts.find((candidate) => candidate.part.id === id);
            if (!part)
                continue;
            yOf.set(id, cursor);
            cursor += part.symbol.height + gridOf(spec);
        }
    }
    const columnOffsets = new Map();
    for (let layerIndex = 0; layerIndex < layerCount; layerIndex += 1) {
        const layer = layers[layerIndex];
        let total = 0;
        for (const id of layer) {
            const part = parts.find((candidate) => candidate.part.id === id);
            if (!part)
                continue;
            total += part.symbol.height + gridOf(spec);
        }
        total = Math.max(total - gridOf(spec), 0);
        columnOffsets.set(layerIndex, Math.max((maxColumnHeight - total) / 2, 0));
    }
    for (const part of parts) {
        const offset = columnOffsets.get(part.column) ?? 0;
        part.y = offset + (yOf.get(part.part.id) ?? 0);
    }
    straighten(parts, acyclicEdges, maxColumnHeight, spec);
    return {
        parts,
        unplaced,
        isolated: parts.filter((part) => isolatedIds.has(part.part.id)).map((part) => part.part.id),
        columns: layerCount,
        edges: acyclicEdges,
    };
}
function gridOf(spec) {
    return spec.grid * spec.rowGap;
}
function sortByBarycenter(layer, edges, order, layerIndex, direction) {
    const barycenter = new Map();
    for (const id of layer) {
        const neighbors = [];
        for (const edge of edges) {
            if (direction < 0 && edge.to === id && order.has(edge.from))
                neighbors.push(order.get(edge.from));
            if (direction > 0 && edge.from === id && order.has(edge.to))
                neighbors.push(order.get(edge.to));
        }
        if (neighbors.length === 0) {
            barycenter.set(id, order.get(id) ?? 0);
            continue;
        }
        neighbors.sort((a, b) => a - b);
        const middle = Math.floor(neighbors.length / 2);
        const value = neighbors.length % 2 === 1
            ? neighbors[middle]
            : (neighbors[middle - 1] + neighbors[middle]) / 2;
        barycenter.set(id, value);
    }
    return [...layer].sort((a, b) => {
        const delta = (barycenter.get(a) ?? 0) - (barycenter.get(b) ?? 0);
        if (delta !== 0)
            return delta;
        return (order.get(a) ?? 0) - (order.get(b) ?? 0);
    });
}
function straighten(parts, edges, maxColumnHeight, spec) {
    const byId = new Map(parts.map((part) => [part.part.id, part]));
    const columns = new Map();
    for (const part of parts) {
        const list = columns.get(part.column) ?? [];
        list.push(part);
        columns.set(part.column, list);
    }
    for (const list of columns.values())
        list.sort((a, b) => a.order - b.order);
    const pinOffset = (part, pinId) => {
        if (!pinId)
            return part.symbol.height / 2;
        const pin = part.symbol.pins.find((candidate) => candidate.id === pinId);
        return pin ? pin.y : part.symbol.height / 2;
    };
    for (let pass = 0; pass < 4; pass += 1) {
        for (const [columnIndex, list] of Array.from(columns.entries()).sort((a, b) => a[0] - b[0])) {
            const priorities = list.map((part) => {
                const candidates = [];
                for (const edge of edges) {
                    if (edge.from === part.part.id) {
                        const other = byId.get(edge.to);
                        if (other && other.column === columnIndex + 1) {
                            candidates.push(other.y + pinOffset(other, edge.toPin) - pinOffset(part, edge.fromPin));
                        }
                    }
                    if (edge.to === part.part.id) {
                        const other = byId.get(edge.from);
                        if (other && other.column === columnIndex - 1) {
                            candidates.push(other.y + pinOffset(other, edge.fromPin) - pinOffset(part, edge.toPin));
                        }
                    }
                }
                if (candidates.length === 0)
                    return part.y + part.symbol.height / 2;
                candidates.sort((a, b) => a - b);
                return candidates[Math.floor(candidates.length / 2)];
            });
            let cursor = 0;
            list.forEach((part, index) => {
                const desired = priorities[index] - part.symbol.height / 2;
                const minimum = cursor;
                part.y = Math.max(minimum, Math.round(desired / spec.grid) * spec.grid);
                cursor = part.y + part.symbol.height + gridOf(spec);
            });
            const overflow = cursor - gridOf(spec) - maxColumnHeight;
            if (overflow > 0) {
                for (const part of list)
                    part.y -= overflow;
            }
        }
    }
}

};
__schematicModules["./render"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.renderSchematicSvg = renderSchematicSvg;
const schematicSpec_1 = require("./schematicSpec");
function escapeXml(value) {
    const amp = String.fromCharCode(38);
    return value
        .replace(/&/g, `${amp}amp;`)
        .replace(/</g, `${amp}lt;`)
        .replace(/>/g, `${amp}gt;`)
        .replace(/"/g, `${amp}quot;`);
}
function format(value) {
    return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100);
}
function primitiveToSvg(primitive, theme, strokeWidth) {
    switch (primitive.kind) {
        case "rect":
            return `<rect x="${format(primitive.x)}" y="${format(primitive.y)}" width="${format(primitive.w)}" height="${format(primitive.h)}"${primitive.rx ? ` rx="${format(primitive.rx)}"` : ""} fill="${theme.symbolFill}" stroke="${theme.symbol}" stroke-width="${format(strokeWidth)}"/>`;
        case "line":
            return `<line x1="${format(primitive.x1)}" y1="${format(primitive.y1)}" x2="${format(primitive.x2)}" y2="${format(primitive.y2)}" stroke="${theme.symbol}" stroke-width="${format(strokeWidth)}"/>`;
        case "polyline": {
            const points = primitive.points.map((point) => `${format(point[0])},${format(point[1])}`).join(" ");
            return `<polyline points="${points}"${primitive.closed ? "" : " fill=\"none\""} stroke="${theme.symbol}" stroke-width="${format(strokeWidth)}" stroke-linejoin="round"/>`;
        }
        case "circle":
            return `<circle cx="${format(primitive.cx)}" cy="${format(primitive.cy)}" r="${format(primitive.r)}" fill="${theme.symbolFill}" stroke="${theme.symbol}" stroke-width="${format(strokeWidth)}"/>`;
        case "text":
            return `<text x="${format(primitive.x)}" y="${format(primitive.y)}" font-size="${format(primitive.size)}" fill="${primitive.color ?? theme.symbolText}" text-anchor="${primitive.anchor}" dominant-baseline="central">${escapeXml(primitive.text)}</text>`;
        case "arrow": {
            const size = primitive.size;
            const transform = ` transform="rotate(${format(primitive.rotation)} ${format(primitive.x)} ${format(primitive.y)})"`;
            return `<g class="power-arrow"${transform}><line x1="${format(primitive.x)}" y1="${format(primitive.y)}" x2="${format(primitive.x)}" y2="${format(primitive.y - size)}" stroke="${theme.wirePower}" stroke-width="${format(strokeWidth)}"/><polyline points="${format(primitive.x - size / 2)},${format(primitive.y - size / 2)} ${format(primitive.x)},${format(primitive.y - size)} ${format(primitive.x + size / 2)},${format(primitive.y - size / 2)}" fill="none" stroke="${theme.wirePower}" stroke-width="${format(strokeWidth)}" stroke-linejoin="round"/></g>`;
        }
        case "ground": {
            const size = primitive.size;
            const transform = ` transform="rotate(${format(primitive.rotation)} ${format(primitive.x)} ${format(primitive.y)})"`;
            const bars = [0, size / 3, (size * 2) / 3]
                .map((offset, index) => {
                const width = size - index * (size / 3);
                return `<line x1="${format(primitive.x - width / 2)}" y1="${format(primitive.y + offset)}" x2="${format(primitive.x + width / 2)}" y2="${format(primitive.y + offset)}" stroke="${theme.wireGround}" stroke-width="${format(strokeWidth)}"/>`;
            })
                .join("");
            return `<g class="ground-symbol"${transform}><line x1="${format(primitive.x)}" y1="${format(primitive.y)}" x2="${format(primitive.x)}" y2="${format(primitive.y + size)}" stroke="${theme.wireGround}" stroke-width="${format(strokeWidth)}"/>${bars}</g>`;
        }
        default:
            return "";
    }
}
function symbolToSvg(symbol, theme, strokeWidth) {
    const body = symbol.primitives.map((primitive) => primitiveToSvg(primitive, theme, strokeWidth)).join("");
    return `<g class="symbol" data-part-id="${escapeXml(symbol.partId)}" data-part-type="${escapeXml(symbol.type)}"><rect class="symbol-box" x="${format(symbol.x)}" y="${format(symbol.y)}" width="${format(symbol.width)}" height="${format(symbol.height)}" fill="none" stroke="none"/>${body}</g>`;
}
function renderSchematicSvg(layout, options = {}) {
    const theme = options.theme ?? schematicSpec_1.DARK_THEME;
    const scale = options.scale ?? 1;
    const fontFamily = options.fontFamily ?? "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    const strokeWidth = 1.5;
    const wireWidth = 1.5;
    const minX = Math.min(layout.bbox.minX, 0);
    const minY = Math.min(layout.bbox.minY, 0);
    const width = Math.max(layout.bbox.maxX - layout.bbox.minX, 1);
    const height = Math.max(layout.bbox.maxY - layout.bbox.minY, 1);
    const pad = 20;
    const translateX = pad - layout.bbox.minX;
    const translateY = pad - layout.bbox.minY;
    const viewWidth = width + pad * 2;
    const viewHeight = height + pad * 2;
    const symbols = layout.symbols
        .map((symbol) => symbolToSvg(symbol, theme, strokeWidth))
        .join("");
    const wires = layout.wires
        .map((wire) => {
        const points = wire.points.map((point) => `${format(point[0])},${format(point[1])}`).join(" ");
        const color = wire.kind === "power" ? theme.wirePower : wire.kind === "ground" ? theme.wireGround : theme.wire;
        return `<polyline class="wire" data-net-id="${escapeXml(wire.netId)}" points="${points}" fill="none" stroke="${color}" stroke-width="${format(wireWidth)}" stroke-linejoin="round"/>`;
    })
        .join("");
    const junctions = layout.junctions
        .map((junction) => `<circle class="junction" data-net-id="${escapeXml(junction.netId)}" cx="${format(junction.x)}" cy="${format(junction.y)}" r="3" fill="${theme.junction}"/>`)
        .join("");
    const powerSymbols = layout.powerSymbols
        .map((symbol) => {
        const primitive = symbol.kind === "ground"
            ? { kind: "ground", x: symbol.x, y: symbol.y, size: 10, rotation: symbol.rotation }
            : { kind: "arrow", x: symbol.x, y: symbol.y, size: 10, rotation: symbol.rotation };
        return `<g class="power-symbol" data-net-id="${escapeXml(symbol.netId)}">${primitiveToSvg(primitive, theme, strokeWidth)}<text x="${format(symbol.textX)}" y="${format(symbol.textY)}" font-size="11" fill="${symbol.kind === "ground" ? theme.wireGround : theme.wirePower}" text-anchor="${symbol.textAnchor}" dominant-baseline="central">${escapeXml(symbol.text)}</text></g>`;
    })
        .join("");
    const labels = layout.labels
        .map((label) => `<text class="label" data-label-kind="${label.kind}"${label.netId ? ` data-net-id="${escapeXml(label.netId)}"` : ""} x="${format(label.x)}" y="${format(label.y)}" font-size="${format(label.size)}" fill="${theme.labelText}" text-anchor="${label.anchor}" dominant-baseline="central">${escapeXml(label.text)}</text>`)
        .join("");
    const unplaced = layout.unplaced
        .map((entry) => `<text class="unplaced" data-part-id="${escapeXml(entry.partId)}" x="${format(entry.x)}" y="${format(entry.y)}" font-size="11" fill="${theme.mutedText}" text-anchor="start" dominant-baseline="central">${escapeXml(entry.text)}</text>`)
        .join("");
    const background = options.background === false ? "" : `<rect class="canvas" x="0" y="0" width="${format(viewWidth)}" height="${format(viewHeight)}" fill="${theme.canvas}"/>`;
    return [
        `<svg xmlns="http://www.w3.org/2000/svg" width="${format(viewWidth * scale)}" height="${format(viewHeight * scale)}" viewBox="0 0 ${format(viewWidth)} ${format(viewHeight)}" data-theme="${theme.name}" font-family="${fontFamily}">`,
        background,
        `<g class="content" font-family="${fontFamily}" transform="translate(${format(translateX)} ${format(translateY)})">`,
        `<g class="symbols">${symbols}</g>`,
        `<g class="wires">${wires}</g>`,
        `<g class="junctions">${junctions}</g>`,
        `<g class="power-symbols">${powerSymbols}</g>`,
        `<g class="labels">${labels}</g>`,
        `<g class="unplaced">${unplaced}</g>`,
        `</g>`,
        `</svg>`,
    ].join("\n");
}

};
__schematicModules["./routing"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.countChannelUsage = countChannelUsage;
exports.layoutColumns = layoutColumns;
exports.countCrossings = countCrossings;
exports.routeSchematic = routeSchematic;
/** A stable key for a net that does not depend on the numbering of the document. */
function netKey(net) {
    return net.pins
        .map((pin) => `${pin.partId}:${pin.pinId}`)
        .sort()
        .join("|");
}
const directionFor = (side) => {
    if (side === "left")
        return { dx: -1, dy: 0, rotation: 270 };
    if (side === "right")
        return { dx: 1, dy: 0, rotation: 90 };
    if (side === "top")
        return { dx: 0, dy: -1, rotation: 0 };
    return { dx: 0, dy: 1, rotation: 180 };
};
function pinWorld(parts, pin) {
    const part = parts.get(pin.partId);
    if (!part)
        return { x: pin.x, y: pin.y };
    const symbolPin = part.symbol.pins.find((candidate) => candidate.id === pin.pinId);
    if (!symbolPin)
        return { x: pin.x, y: pin.y };
    return { x: part.x + symbolPin.x, y: part.y + symbolPin.y };
}
function countChannelUsage(parts, nets, columnCount) {
    const columnOf = new Map();
    for (const part of parts)
        columnOf.set(part.part.id, part.column);
    const buses = new Array(Math.max(columnCount - 1, 0)).fill(0);
    const seen = new Set();
    for (const net of nets) {
        if (net.kind !== "signal" || net.pins.length < 2)
            continue;
        const channels = new Set();
        for (const pin of net.pins) {
            const column = columnOf.get(pin.partId);
            if (column === undefined)
                continue;
            const channel = pin.side === "right" ? column : column - 1;
            if (channel < 0 || channel > columnCount - 2)
                continue;
            channels.add(channel);
        }
        if (channels.size !== 1)
            continue;
        const channel = Array.from(channels)[0];
        const key = `${channel}:${net.id}`;
        if (seen.has(key))
            continue;
        seen.add(key);
        buses[channel] += 1;
    }
    return { buses };
}
function layoutColumns(parts, columnCount, buses, spec) {
    const widths = new Array(Math.max(columnCount, 0)).fill(0);
    for (const part of parts) {
        widths[part.column] = Math.max(widths[part.column] ?? 0, part.symbol.width);
    }
    const channelWidths = [];
    for (let index = 0; index + 1 < columnCount; index += 1) {
        const busCount = buses[index] ?? 0;
        const needed = 2 * spec.channelMargin * spec.grid + busCount * spec.channelBusSpacing * spec.grid;
        channelWidths.push(Math.max(spec.columnGap * spec.grid, needed));
    }
    const columns = [];
    let cursor = 0;
    for (let index = 0; index < columnCount; index += 1) {
        columns.push({ index, x: cursor, width: widths[index] ?? 0 });
        cursor += (widths[index] ?? 0) + (channelWidths[index] ?? 0);
    }
    return { columns, channelWidths };
}
function segmentLength(points) {
    let total = 0;
    for (let index = 0; index + 1 < points.length; index += 1) {
        total += Math.abs(points[index + 1][0] - points[index][0]) + Math.abs(points[index + 1][1] - points[index][1]);
    }
    return total;
}
function countBends(points) {
    let bends = 0;
    for (let index = 1; index + 1 < points.length; index += 1) {
        const dx1 = points[index][0] - points[index - 1][0];
        const dy1 = points[index][1] - points[index - 1][1];
        const dx2 = points[index + 1][0] - points[index][0];
        const dy2 = points[index + 1][1] - points[index][1];
        if (dx1 !== 0 && dy1 !== 0)
            continue;
        if (dx2 !== 0 && dy2 !== 0)
            continue;
        if (dx1 * dx2 + dy1 * dy2 === 0)
            bends += 1;
    }
    return bends;
}
function cross(ax, ay, bx, by, cx, cy) {
    return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}
function properCrossing(a, b) {
    for (let i = 0; i + 1 < a.length; i += 1) {
        for (let j = 0; j + 1 < b.length; j += 1) {
            const p = a[i];
            const q = a[i + 1];
            const r = b[j];
            const s = b[j + 1];
            const cross1 = cross(p[0], p[1], q[0], q[1], r[0], r[1]);
            const cross2 = cross(p[0], p[1], q[0], q[1], s[0], s[1]);
            const cross3 = cross(r[0], r[1], s[0], s[1], p[0], p[1]);
            const cross4 = cross(r[0], r[1], s[0], s[1], q[0], q[1]);
            if (cross1 * cross2 < 0 && cross3 * cross4 < 0)
                return true;
        }
    }
    return false;
}
function segmentCrossPoint(a, b) {
    const [p, q] = a;
    const [r, t] = b;
    const cross1 = cross(p[0], p[1], q[0], q[1], r[0], r[1]);
    const cross2 = cross(p[0], p[1], q[0], q[1], t[0], t[1]);
    const cross3 = cross(r[0], r[1], t[0], t[1], p[0], p[1]);
    const cross4 = cross(r[0], r[1], t[0], t[1], q[0], q[1]);
    if (!(cross1 * cross2 < 0 && cross3 * cross4 < 0))
        return null;
    return [r[0] + ((t[0] - r[0]) * cross1) / (cross1 - cross2), r[1] + ((t[1] - r[1]) * cross1) / (cross1 - cross2)];
}
/** Counts the places where two different nets really cross each other. */
function countCrossings(wires) {
    const points = new Map();
    for (let i = 0; i < wires.length; i += 1) {
        for (let j = i + 1; j < wires.length; j += 1) {
            if (wires[i].netId === wires[j].netId)
                continue;
            for (let a = 0; a + 1 < wires[i].points.length; a += 1) {
                for (let b = 0; b + 1 < wires[j].points.length; b += 1) {
                    const point = segmentCrossPoint(
                        [wires[i].points[a], wires[i].points[a + 1]],
                        [wires[j].points[b], wires[j].points[b + 1]],
                    );
                    if (!point)
                        continue;
                    const key = `${Math.round(point[0] * 100) / 100},${Math.round(point[1] * 100) / 100}`;
                    const entry = points.get(key) ?? { nets: new Set() };
                    entry.nets.add(wires[i].netId);
                    entry.nets.add(wires[j].netId);
                    points.set(key, entry);
                }
            }
        }
    }
    const byNet = new Map();
    for (const entry of points.values()) {
        for (const netId of entry.nets)
            byNet.set(netId, (byNet.get(netId) ?? 0) + 1);
    }
    return { total: points.size, byNet };
}
function collinearOverlap(a, b) {
    const aHorizontal = a.y1 === a.y2;
    const bHorizontal = b.y1 === b.y2;
    if (aHorizontal !== bHorizontal)
        return 0;
    if (aHorizontal) {
        if (a.y1 !== b.y1)
            return 0;
        const start = Math.max(Math.min(a.x1, a.x2), Math.min(b.x1, b.x2));
        const end = Math.min(Math.max(a.x1, a.x2), Math.max(b.x1, b.x2));
        return Math.max(0, end - start);
    }
    if (a.x1 !== b.x1)
        return 0;
    const start = Math.max(Math.min(a.y1, a.y2), Math.min(b.y1, b.y2));
    const end = Math.min(Math.max(a.y1, a.y2), Math.max(b.y1, b.y2));
    return Math.max(0, end - start);
}
function endpointOnSegment(host, x, y) {
    if (host.y1 === host.y2) {
        return y === host.y1 && x > Math.min(host.x1, host.x2) && x < Math.max(host.x1, host.x2);
    }
    return x === host.x1 && y > Math.min(host.y1, host.y2) && y < Math.max(host.y1, host.y2);
}
function touches(a, b) {
    const shared = (a.x1 === b.x1 && a.y1 === b.y1) ||
        (a.x1 === b.x2 && a.y1 === b.y2) ||
        (a.x2 === b.x1 && a.y2 === b.y1) ||
        (a.x2 === b.x2 && a.y2 === b.y2);
    if (shared)
        return true;
    return (endpointOnSegment(a, b.x1, b.y1) ||
        endpointOnSegment(a, b.x2, b.y2) ||
        endpointOnSegment(b, a.x1, a.y1) ||
        endpointOnSegment(b, a.x2, a.y2));
}
function netSegments(net, trunkX) {
    const segments = [];
    const ys = [...net.leftPins, ...net.rightPins].map((pin) => pin.y);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    if (maxY > minY) {
        segments.push({ netId: net.netId, x1: trunkX, y1: minY, x2: trunkX, y2: maxY });
    }
    for (const pin of net.leftPins) {
        segments.push({ netId: net.netId, x1: pin.x, y1: pin.y, x2: trunkX, y2: pin.y });
    }
    for (const pin of net.rightPins) {
        segments.push({ netId: net.netId, x1: trunkX, y1: pin.y, x2: pin.x, y2: pin.y });
    }
    return segments;
}
function compareScore(a, b) {
    if (a.hard !== b.hard)
        return a.hard - b.hard;
    return a.crossings - b.crossings;
}
/** Scores a candidate trunk ordering by the geometry it would actually produce. */
function evaluateOrder(order, geometry) {
    const perNet = [];
    order.forEach((net, index) => {
        const trunkX = geometry.trunkStart + index * geometry.trunkSpacing;
        perNet.push({ net, segments: netSegments(net, trunkX) });
    });
    let hard = 0;
    let crossings = 0;
    const byNet = new Map();
    for (let i = 0; i < perNet.length; i += 1) {
        for (let j = i + 1; j < perNet.length; j += 1) {
            const first = perNet[i];
            const second = perNet[j];
            for (const a of first.segments) {
                for (const b of second.segments) {
                    if (collinearOverlap(a, b) > 0) {
                        hard += 1;
                        continue;
                    }
                    if (touches(a, b)) {
                        hard += 1;
                        continue;
                    }
                    if (properCrossing([[a.x1, a.y1], [a.x2, a.y2]], [[b.x1, b.y1], [b.x2, b.y2]])) {
                        crossings += 1;
                        byNet.set(first.net.netId, (byNet.get(first.net.netId) ?? 0) + 1);
                        byNet.set(second.net.netId, (byNet.get(second.net.netId) ?? 0) + 1);
                    }
                }
            }
        }
    }
    return { hard, crossings, byNet };
}
function permutations(items) {
    if (items.length <= 1)
        return [items.slice()];
    const result = [];
    for (let index = 0; index < items.length; index += 1) {
        const rest = items.slice(0, index).concat(items.slice(index + 1));
        for (const tail of permutations(rest))
            result.push([items[index], ...tail]);
    }
    return result;
}
function chooseOrder(nets, geometry) {
    const keyOf = (net) => net.key ?? netKey(net);
    const byMinY = nets.slice().sort((a, b) => a.minY - b.minY || (keyOf(a) < keyOf(b) ? -1 : 1));
    const byMaxY = nets.slice().sort((a, b) => a.maxY - b.maxY || (keyOf(a) < keyOf(b) ? -1 : 1));
    const bySpan = nets
        .slice()
        .sort((a, b) => a.maxY - a.minY - (b.maxY - b.minY) || (keyOf(a) < keyOf(b) ? -1 : 1));
    const byId = nets.slice().sort((a, b) => (keyOf(a) < keyOf(b) ? -1 : 1));
    let best = null;
    const consider = (candidate) => {
        const score = evaluateOrder(candidate, geometry);
        if (!best || compareScore(score, best.score) < 0) {
            best = { order: candidate.slice(), score };
        }
    };
    for (const candidate of [byMinY, byMaxY, bySpan, byId])
        consider(candidate);
    if (nets.length <= 7) {
        for (const candidate of permutations(nets)) {
            consider(candidate);
            if (best && best.score.hard === 0 && best.score.crossings === 0)
                break;
        }
    }
    else {
        let current = best.order.slice();
        let currentScore = best.score;
        let improved = true;
        let rounds = 0;
        while (improved && rounds < 40) {
            improved = false;
            rounds += 1;
            for (let from = 0; from < current.length; from += 1) {
                for (let to = 0; to < current.length; to += 1) {
                    if (from === to)
                        continue;
                    const candidate = current.slice();
                    const [moved] = candidate.splice(from, 1);
                    candidate.splice(to, 0, moved);
                    const score = evaluateOrder(candidate, geometry);
                    if (compareScore(score, currentScore) < 0) {
                        current = candidate;
                        currentScore = score;
                        improved = true;
                    }
                }
            }
        }
        best = { order: current, score: currentScore };
    }
    return best;
}
function heapBefore(a, b) {
    if (a.f !== b.f)
        return a.f < b.f;
    return a.g > b.g;
}
function heapPush(heap, item) {
    heap.push(item);
    let index = heap.length - 1;
    while (index > 0) {
        const parent = (index - 1) >> 1;
        if (heapBefore(heap[parent], heap[index]))
            break;
        const swap = heap[parent];
        heap[parent] = heap[index];
        heap[index] = swap;
        index = parent;
    }
}
function heapPop(heap) {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length > 0) {
        heap[0] = last;
        let index = 0;
        for (;;) {
            const left = index * 2 + 1;
            const right = left + 1;
            let smallest = index;
            if (left < heap.length && heapBefore(heap[left], heap[smallest]))
                smallest = left;
            if (right < heap.length && heapBefore(heap[right], heap[smallest]))
                smallest = right;
            if (smallest === index)
                break;
            const swap = heap[smallest];
            heap[smallest] = heap[index];
            heap[index] = swap;
            index = smallest;
        }
    }
    return top;
}
function segmentBoxBlocked(x1, y1, x2, y2, box) {
    // Both the segment and the box are axis aligned, so the overlap can be
    // decided with a couple of comparisons.
    if (y1 === y2) {
        const minX = Math.min(x1, x2);
        const maxX = Math.max(x1, x2);
        return y1 >= box.minY && y1 <= box.maxY && minX <= box.maxX && maxX >= box.minX;
    }
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);
    return x1 >= box.minX && x1 <= box.maxX && minY <= box.maxY && maxY >= box.minY;
}
function simplifyPath(points) {
    const result = [];
    for (const point of points) {
        const last = result[result.length - 1];
        if (last && last[0] === point[0] && last[1] === point[1])
            continue;
        result.push(point);
    }
    for (let index = result.length - 2; index > 0; index -= 1) {
        const a = result[index - 1];
        const b = result[index];
        const c = result[index + 1];
        const collinear = (a[0] === b[0] && b[0] === c[0]) || (a[1] === b[1] && b[1] === c[1]);
        if (collinear)
            result.splice(index, 1);
    }
    return result;
}
function indexSegments(segments, cellSize) {
    const index = new Map();
    for (const segment of segments) {
        const minX = Math.min(segment.x1, segment.x2);
        const maxX = Math.max(segment.x1, segment.x2);
        const minY = Math.min(segment.y1, segment.y2);
        const maxY = Math.max(segment.y1, segment.y2);
        for (let cx = Math.floor(minX / cellSize); cx <= Math.floor(maxX / cellSize); cx += 1) {
            for (let cy = Math.floor(minY / cellSize); cy <= Math.floor(maxY / cellSize); cy += 1) {
                const key = `${cx},${cy}`;
                const list = index.get(key) ?? [];
                list.push(segment);
                index.set(key, list);
            }
        }
    }
    return index;
}
function nearbySegments(index, x1, y1, x2, y2, cellSize) {
    const minX = Math.floor(Math.min(x1, x2) / cellSize);
    const maxX = Math.floor(Math.max(x1, x2) / cellSize);
    const minY = Math.floor(Math.min(y1, y2) / cellSize);
    const maxY = Math.floor(Math.max(y1, y2) / cellSize);
    const found = new Set();
    for (let cx = minX; cx <= maxX; cx += 1) {
        for (let cy = minY; cy <= maxY; cy += 1) {
            for (const segment of index.get(`${cx},${cy}`) ?? [])
                found.add(segment);
        }
    }
    return found;
}
/**
 * Collects the lattice nodes that sit on the wires of the other nets. A node on
 * a wire may only be crossed straight through, a node on a wire end may never
 * be used at all because that would connect two nets.
 */
function wireNodeMaps(wireSegments, netId, step) {
    const endpoints = new Set();
    const crossings = new Map();
    for (const segment of wireSegments) {
        if (segment.netId === netId)
            continue;
        endpoints.add(`${segment.x1},${segment.y1}`);
        endpoints.add(`${segment.x2},${segment.y2}`);
        const horizontal = segment.y1 === segment.y2;
        const min = horizontal ? Math.min(segment.x1, segment.x2) : Math.min(segment.y1, segment.y2);
        const max = horizontal ? Math.max(segment.x1, segment.x2) : Math.max(segment.y1, segment.y2);
        const orientation = horizontal ? "h" : "v";
        for (let value = min + step; value < max; value += step) {
            const key = horizontal ? `${value},${segment.y1}` : `${segment.x1},${value}`;
            crossings.set(key, orientation);
        }
    }
    return { endpoints, crossings };
}
/**
 * Routes a path on the grid lattice with A*. Symbol bodies are hard obstacles,
 * overlapping another net is forbidden and crossing one is expensive.
 */
function astarPath(start, goal, context) {
    const { obstacles, wireSegments, spec, bounds, netId } = context;
    const step = spec.grid;
    const bendCost = spec.bendPenalty * step;
    const crossingCost = spec.crossingPenalty * step;
    const { endpoints, crossings } = wireNodeMaps(wireSegments, netId, step);
    const cellSize = Math.max(step * 10, 100);
    const segmentIndex = indexSegments(wireSegments.filter((segment) => segment.netId !== netId), cellSize);
    const blockedCell = (x, y) => {
        for (const box of obstacles) {
            if (x > box.minX && x < box.maxX && y > box.minY && y < box.maxY)
                return true;
        }
        return false;
    };
    // A breadth first walk from the goal gives a much tighter and still
    // admissible distance estimate than the plain Manhattan distance.
    const distance = new Map();
    const queue = [[goal.x, goal.y]];
    distance.set(`${goal.x},${goal.y}`, 0);
    for (let head = 0; head < queue.length; head += 1) {
        const [x, y] = queue[head];
        const depth = distance.get(`${x},${y}`) ?? 0;
        for (const move of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
            const nx = x + move[0];
            const ny = y + move[1];
            if (nx < bounds.minX || nx > bounds.maxX || ny < bounds.minY || ny > bounds.maxY)
                continue;
            const key = `${nx},${ny}`;
            if (distance.has(key))
                continue;
            if (endpoints.has(key))
                continue;
            if (blockedCell(nx, ny))
                continue;
            distance.set(key, depth + 1);
            queue.push([nx, ny]);
        }
    }
    const heuristic = (x, y) => {
        const steps = distance.get(`${x},${y}`);
        if (steps === undefined)
            return Math.abs(x - goal.x) + Math.abs(y - goal.y) + step * 10;
        return steps * step;
    };
    const open = [];
    const best = new Map();
    const cameFrom = new Map();
    const startKey = `${start.x},${start.y},4`;
    best.set(startKey, 0);
    heapPush(open, { f: heuristic(start.x, start.y), g: 0, x: start.x, y: start.y, dir: 4 });
    const moves = [[step, 0, 0], [-step, 0, 1], [0, step, 2], [0, -step, 3]];
    const vertical = (dir) => dir === 2 || dir === 3;
    while (open.length > 0) {
        const current = heapPop(open);
        const currentKey = `${current.x},${current.y},${current.dir}`;
        if (best.get(currentKey) !== current.g)
            continue;
        if (current.x === goal.x && current.y === goal.y) {
            const path = [];
            let key = currentKey;
            while (key) {
                const parts = key.split(",");
                path.push([Number(parts[0]), Number(parts[1])]);
                key = cameFrom.get(key);
            }
            path.reverse();
            return simplifyPath(path);
        }
        const crossing = crossings.get(`${current.x},${current.y}`);
        for (const move of moves) {
            if (crossing && move[2] !== current.dir)
                continue;
            const nx = current.x + move[0];
            const ny = current.y + move[1];
            if (nx < bounds.minX || nx > bounds.maxX || ny < bounds.minY || ny > bounds.maxY)
                continue;
            if (blockedCell(nx, ny))
                continue;
            let blocked = false;
            for (const box of obstacles) {
                if (segmentBoxBlocked(current.x, current.y, nx, ny, box)) {
                    blocked = true;
                    break;
                }
            }
            if (blocked)
                continue;
            const nextKey = `${nx},${ny}`;
            if (endpoints.has(nextKey))
                continue;
            const nextCrossing = crossings.get(nextKey);
            if (nextCrossing) {
                // The path may only cross a wire straight through.
                if (nextCrossing === "h" ? !vertical(move[2]) : vertical(move[2]))
                    continue;
            }
            let extra = 0;
            for (const segment of nearbySegments(segmentIndex, current.x, current.y, nx, ny, cellSize)) {
                const probe = { x1: current.x, y1: current.y, x2: nx, y2: ny };
                if (collinearOverlap(probe, segment) > 0) {
                    blocked = true;
                    break;
                }
                if (properCrossing([[current.x, current.y], [nx, ny]], [[segment.x1, segment.y1], [segment.x2, segment.y2]]))
                    extra += crossingCost;
            }
            if (blocked)
                continue;
            const bend = current.dir !== 4 && Math.abs(current.dir % 2 - move[2] % 2) === 1 ? bendCost : 0;
            const g = current.g + step + bend + extra + (nextCrossing ? crossingCost : 0);
            const key = `${nx},${ny},${move[2]}`;
            if (best.has(key) && best.get(key) <= g)
                continue;
            best.set(key, g);
            cameFrom.set(key, currentKey);
            heapPush(open, { f: g + heuristic(nx, ny), g, x: nx, y: ny, dir: move[2] });
        }
    }
    return null;
}
function blockedByObstacle(point, obstacles) {
    for (const box of obstacles) {
        if (point.x > box.minX && point.x < box.maxX && point.y > box.minY && point.y < box.maxY)
            return true;
    }
    return false;
}
/**
 * Picks the point where a pin leaves its symbol. The escape point has to be
 * free of other wires, otherwise the wire would look connected to them.
 */
function chooseEscape(partMap, pin, spec, obstacles, existing, netId) {
    const part = partMap.get(pin.partId);
    const position = pinWorld(partMap, pin);
    const symbolPin = part ? part.symbol.pins.find((candidate) => candidate.id === pin.pinId) : undefined;
    if (!part || !symbolPin)
        return { x: position.x, y: position.y };
    const { endpoints, crossings } = wireNodeMaps(existing, netId, spec.grid);
    let dx = 0;
    let dy = 0;
    if (symbolPin.side === "left")
        dx = -1;
    else if (symbolPin.side === "right")
        dx = 1;
    else if (symbolPin.side === "top")
        dy = -1;
    else
        dy = 1;
    for (let distance = 2; distance <= 6; distance += 1) {
        const escape = {
            x: position.x + dx * distance * spec.grid,
            y: position.y + dy * distance * spec.grid,
        };
        const key = `${escape.x},${escape.y}`;
        if (endpoints.has(key) || crossings.has(key))
            continue;
        if (blockedByObstacle(escape, obstacles))
            continue;
        const stub = { x1: position.x, y1: position.y, x2: escape.x, y2: escape.y };
        let overlap = false;
        for (const segment of existing) {
            if (segment.netId === netId)
                continue;
            if (collinearOverlap(stub, segment) > 0) {
                overlap = true;
                break;
            }
        }
        if (overlap)
            continue;
        return { x: escape.x, y: escape.y };
    }
    return { x: position.x, y: position.y };
}
function splitWireAtPoints(wire, points) {
    const result = [];
    let current = [wire.points[0]];
    for (let index = 0; index + 1 < wire.points.length; index += 1) {
        const a = wire.points[index];
        const b = wire.points[index + 1];
        const mids = [];
        for (const point of points) {
            if (a[0] === b[0] && point.x === a[0] && point.y > Math.min(a[1], b[1]) && point.y < Math.max(a[1], b[1]))
                mids.push({ x: point.x, y: point.y, t: point.y });
            else if (a[1] === b[1] && point.y === a[1] && point.x > Math.min(a[0], b[0]) && point.x < Math.max(a[0], b[0]))
                mids.push({ x: point.x, y: point.y, t: point.x });
        }
        mids.sort((a2, b2) => a2.t - b2.t);
        for (const mid of mids) {
            current.push([mid.x, mid.y]);
            result.push({ ...wire, points: current });
            current = [[mid.x, mid.y]];
        }
        current.push(b);
    }
    result.push({ ...wire, points: current });
    return result;
}
/**
 * Rebuilds the junction dots of a drawing. A junction is only a valid dot when
 * exactly three wire ends meet on it, so every branch point is split into its
 * own segments first.
 */
function computeJunctions(wireList) {
    const byNet = new Map();
    for (const wire of wireList) {
        const list = byNet.get(wire.netId) ?? [];
        list.push(wire);
        byNet.set(wire.netId, list);
    }
    const candidates = new Map();
    for (const [netId, netWires] of byNet) {
        const counts = new Map();
        const segments = [];
        for (const wire of netWires) {
            for (let index = 0; index + 1 < wire.points.length; index += 1) {
                const a = wire.points[index];
                const b = wire.points[index + 1];
                segments.push({ x1: a[0], y1: a[1], x2: b[0], y2: b[1] });
                for (const point of [a, b]) {
                    const key = `${point[0]},${point[1]}`;
                    counts.set(key, (counts.get(key) ?? 0) + 1);
                }
            }
        }
        const points = new Map();
        for (const [key, count] of counts) {
            if (count < 3)
                continue;
            const parts = key.split(",");
            points.set(key, { x: Number(parts[0]), y: Number(parts[1]) });
        }
        for (const segment of segments) {
            for (const other of segments) {
                if (segment === other)
                    continue;
                const insideVertical = other.x1 === other.x2 && segment.x1 === other.x1 &&
                    segment.y1 > Math.min(other.y1, other.y2) && segment.y1 < Math.max(other.y1, other.y2);
                const insideHorizontal = other.y1 === other.y2 && segment.y1 === other.y1 &&
                    segment.x1 > Math.min(other.x1, other.x2) && segment.x1 < Math.max(other.x1, other.x2);
                if (!insideVertical && !insideHorizontal)
                    continue;
                points.set(`${segment.x1},${segment.y1}`, { x: segment.x1, y: segment.y1 });
            }
        }
        candidates.set(netId, Array.from(points.values()));
    }
    const wires = [];
    for (const wire of wireList)
        wires.push(...splitWireAtPoints(wire, candidates.get(wire.netId) ?? []));
    const junctions = [];
    for (const [netId, points] of candidates) {
        for (const point of points) {
            let endpoints = 0;
            for (const wire of wires) {
                if (wire.netId !== netId)
                    continue;
                for (let index = 0; index + 1 < wire.points.length; index += 1) {
                    const a = wire.points[index];
                    const b = wire.points[index + 1];
                    const atA = Math.abs(a[0] - point.x) < 0.5 && Math.abs(a[1] - point.y) < 0.5;
                    const atB = Math.abs(b[0] - point.x) < 0.5 && Math.abs(b[1] - point.y) < 0.5;
                    if (atA || atB)
                        endpoints += 1;
                }
            }
            if (endpoints === 3)
                junctions.push({ netId, x: point.x, y: point.y });
        }
    }
    return { wires, junctions };
}
function routeSchematic(parts, nets, columns, channelWidths, spec) {
    const partMap = new Map(parts.map((part) => [part.part.id, part]));
    const columnOf = new Map();
    for (const part of parts)
        columnOf.set(part.part.id, part.column);
    const signalNets = nets.filter((net) => net.kind === "signal" && net.pins.length >= 2);
    const powerNets = nets.filter((net) => net.kind !== "signal");
    const wires = [];
    let junctions = [];
    const labels = [];
    const powerSymbols = [];
    const commit = (netId, kind, points) => {
        wires.push({ netId, kind, points });
    };
    const currentSegments = () => {
        const segments = [];
        for (const wire of wires) {
            for (let index = 0; index + 1 < wire.points.length; index += 1) {
                segments.push({
                    netId: wire.netId,
                    x1: wire.points[index][0],
                    y1: wire.points[index][1],
                    x2: wire.points[index + 1][0],
                    y2: wire.points[index + 1][1],
                });
            }
        }
        return segments;
    };
    const conflicts = (netId, points) => {
        const candidates = [];
        for (let index = 0; index + 1 < points.length; index += 1) {
            candidates.push({
                netId,
                x1: points[index][0],
                y1: points[index][1],
                x2: points[index + 1][0],
                y2: points[index + 1][1],
            });
        }
        const routedSegments = currentSegments();
        for (const candidate of candidates) {
            for (const existing of routedSegments) {
                if (existing.netId === netId)
                    continue;
                if (collinearOverlap(candidate, existing) > 0)
                    return true;
                if (touches(candidate, existing))
                    return true;
            }
        }
        return false;
    };
    // --- channel planning -------------------------------------------------
    // A signal net is routed by default. It only falls back to labels when the
    // routing itself cannot be done well: either its pins span more columns
    // than the engine allows, or the route it produced crosses more other
    // wires than the crossing budget allows.
    const labelModeNets = [];
    const labelModeReasons = new Map();
    const channelNets = new Map();
    const astarNets = [];
    for (const net of signalNets) {
        const netColumns = net.pins
            .map((pin) => columnOf.get(pin.partId))
            .filter((column) => column !== undefined);
        const minColumn = netColumns.length > 0 ? Math.min(...netColumns) : 0;
        const maxColumn = netColumns.length > 0 ? Math.max(...netColumns) : 0;
        const span = maxColumn - minColumn;
        if (span > spec.maxNetSpanColumns) {
            labelModeNets.push(net.id);
            labelModeReasons.set(net.id, `spans ${span} columns (limit ${spec.maxNetSpanColumns})`);
            continue;
        }
        const byChannel = new Map();
        let usable = true;
        for (const pin of net.pins) {
            const column = columnOf.get(pin.partId);
            if (column === undefined) {
                usable = false;
                break;
            }
            const channel = pin.side === "right" ? column : column - 1;
            if (channel < 0 || channel > columns.length - 2) {
                usable = false;
                break;
            }
            const list = byChannel.get(channel) ?? [];
            list.push(pin);
            byChannel.set(channel, list);
        }
        if (!usable || byChannel.size !== 1) {
            astarNets.push(net);
            continue;
        }
        const channel = Array.from(byChannel.keys())[0];
        const pins = byChannel.get(channel) ?? [];
        const entry = {
            netId: net.id,
            kind: net.kind,
            name: net.name,
            key: netKey(net),
            leftPins: [],
            rightPins: [],
            minY: Number.POSITIVE_INFINITY,
            maxY: Number.NEGATIVE_INFINITY,
        };
        for (const pin of pins) {
            const position = pinWorld(partMap, pin);
            if (pin.side === "right")
                entry.leftPins.push(position);
            else
                entry.rightPins.push(position);
            entry.minY = Math.min(entry.minY, position.y);
            entry.maxY = Math.max(entry.maxY, position.y);
        }
        const list = channelNets.get(channel) ?? [];
        list.push(entry);
        channelNets.set(channel, list);
    }
    // --- trunk ordering per channel ---------------------------------------
    const trunkX = new Map();
    const channelGeometry = new Map();
    for (const [channel, nets] of Array.from(channelNets.entries()).sort((a, b) => a[0] - b[0])) {
        const leftColumn = columns[channel];
        const rightColumn = columns[channel + 1];
        if (!leftColumn || !rightColumn)
            continue;
        const geometry = {
            trunkStart: leftColumn.x + leftColumn.width + spec.channelMargin * spec.grid,
            trunkSpacing: spec.channelBusSpacing * spec.grid,
        };
        channelGeometry.set(channel, geometry);
        const { order } = chooseOrder(nets, geometry);
        order.forEach((net, index) => {
            trunkX.set(`${channel}:${net.netId}`, geometry.trunkStart + index * geometry.trunkSpacing);
        });
    }
    // --- label mode helpers ------------------------------------------------
    // Label text must be unique per net, otherwise equal labels would merge
    // unrelated nets when the drawing is read back geometrically.
    const nameCounts = new Map();
    for (const net of nets) {
        nameCounts.set(net.name, (nameCounts.get(net.name) ?? 0) + 1);
    }
    const labelTextFor = (net) => (nameCounts.get(net.name) ?? 0) > 1 ? `${net.name} (${net.id})` : net.name;
    const applyLabelMode = (net) => {
        const keep = wires.filter((wire) => wire.netId !== net.id);
        wires.length = 0;
        wires.push(...keep);
        for (let index = junctions.length - 1; index >= 0; index -= 1) {
            if (junctions[index].netId === net.id)
                junctions.splice(index, 1);
        }
        const text = labelTextFor(net);
        for (const pin of net.pins) {
            const position = pinWorld(partMap, pin);
            const direction = directionFor(pin.side);
            const stub = spec.labelStubLength * spec.grid;
            const endX = position.x + direction.dx * stub;
            const endY = position.y + direction.dy * stub;
            wires.push({
                netId: net.id,
                kind: net.kind,
                points: [
                    [position.x, position.y],
                    [endX, endY],
                ],
            });
            labels.push({
                id: `net-${net.id}-${pin.partId}-${pin.pinId}`,
                kind: "net",
                text,
                x: endX + (direction.dx === 0 ? spec.labelGap * spec.grid : 0),
                y: endY + (direction.dy === 0 ? -spec.labelGap * spec.grid : 0),
                size: spec.textSize,
                anchor: direction.dx === 0 ? "start" : "middle",
                netId: net.id,
            });
        }
    };
    // --- build wires -------------------------------------------------------
    for (const [channel, nets] of Array.from(channelNets.entries()).sort((a, b) => a[0] - b[0])) {
        const geometry = channelGeometry.get(channel);
        if (!geometry)
            continue;
        for (const net of nets) {
            const x = trunkX.get(`${channel}:${net.netId}`);
            if (x === undefined)
                continue;
            const ys = [...net.leftPins, ...net.rightPins].map((pin) => pin.y);
            if (ys.length === 0)
                continue;
            const minY = Math.min(...ys);
            const maxY = Math.max(...ys);
            if (maxY > minY)
                commit(net.netId, net.kind, [[x, minY], [x, maxY]]);
            for (const pin of net.leftPins) {
                commit(net.netId, net.kind, [[pin.x, pin.y], [x, pin.y]]);
            }
            for (const pin of net.rightPins) {
                commit(net.netId, net.kind, [[x, pin.y], [pin.x, pin.y]]);
            }
        }
    }
    // --- A* routing for nets that span several channels ----------------------
    // Nets whose pins do not share a single channel cannot use the channel
    // buses. They are routed with A* on the grid lattice instead, and only
    // fall back to net labels when no path exists at all.
    const obstacles = parts.map((part) => ({
        partId: part.part.id,
        minX: part.x - spec.grid,
        minY: part.y - spec.grid,
        maxX: part.x + part.symbol.width + spec.grid,
        maxY: part.y + part.symbol.height + spec.grid,
    }));
    const crossesObstacle = (from, to, ownerPartId) => {
        for (const obstacle of obstacles) {
            if (obstacle.partId === ownerPartId)
                continue;
            if (segmentBoxBlocked(from[0], from[1], to[0], to[1], obstacle))
                return true;
        }
        return false;
    };
    const globalBounds = {
        minX: Math.min(...parts.map((part) => part.x)) - 8 * spec.grid,
        maxX: Math.max(...parts.map((part) => part.x + part.symbol.width)) + 8 * spec.grid,
        minY: Math.min(...parts.map((part) => part.y)) - 8 * spec.grid,
        maxY: Math.max(...parts.map((part) => part.y + part.symbol.height)) + 8 * spec.grid,
    };
    const orderedAstarNets = astarNets
        .slice()
        .sort((a, b) => (netKey(a) < netKey(b) ? -1 : netKey(a) > netKey(b) ? 1 : 0));
    for (const net of orderedAstarNets) {
        const ordered = net.pins
            .map((pin) => ({ pin, position: pinWorld(partMap, pin) }))
            .sort((a, b) => ((columnOf.get(a.pin.partId) ?? 0) - (columnOf.get(b.pin.partId) ?? 0)) ||
                (a.position.x - b.position.x) || (a.position.y - b.position.y) ||
                (a.pin.partId < b.pin.partId ? -1 : a.pin.partId > b.pin.partId ? 1 : 0) ||
                (a.pin.pinId < b.pin.pinId ? -1 : a.pin.pinId > b.pin.pinId ? 1 : 0));
        const existing = currentSegments();
        const escapes = ordered.map((entry) => chooseEscape(partMap, entry.pin, spec, obstacles, existing, net.id));
        let success = ordered.length >= 2;
        let failure = null;
        for (let index = 0; index + 1 < ordered.length; index += 1) {
            const from = escapes[index];
            const to = escapes[index + 1];
            const bounds = {
                minX: Math.max(globalBounds.minX, Math.min(from.x, to.x) - 24 * spec.grid),
                maxX: Math.min(globalBounds.maxX, Math.max(from.x, to.x) + 24 * spec.grid),
                minY: Math.max(globalBounds.minY, Math.min(from.y, to.y) - 24 * spec.grid),
                maxY: Math.min(globalBounds.maxY, Math.max(from.y, to.y) + 24 * spec.grid),
            };
            const path = astarPath(from, to, { obstacles, wireSegments: existing, spec, bounds, netId: net.id });
            if (!path) {
                success = false;
                failure = `${from.x},${from.y} -> ${to.x},${to.y}`;
                break;
            }
            commit(net.id, net.kind, path);
        }
        if (success) {
            for (let index = 0; index < ordered.length; index += 1) {
                const position = ordered[index].position;
                const escape = escapes[index];
                commit(net.id, net.kind, [[position.x, position.y], [escape.x, escape.y]]);
            }
        }
        else {
            const keep = wires.filter((wire) => wire.netId !== net.id);
            wires.length = 0;
            wires.push(...keep);
            labelModeNets.push(net.id);
            labelModeReasons.set(net.id, `no A* path found (${failure ?? "unknown"})`);
        }
    }
    // --- power / ground stubs ---------------------------------------------
    const orderedPowerNets = powerNets
        .slice()
        .sort((a, b) => (netKey(a) < netKey(b) ? -1 : netKey(a) > netKey(b) ? 1 : 0));
    const usedMarkerPoints = [];
    for (const net of orderedPowerNets) {
        for (const pin of net.pins) {
            const position = pinWorld(partMap, pin);
            const preferred = directionFor(pin.side);
            const alternatives = [preferred];
            if (pin.side === "left" || pin.side === "right") {
                alternatives.push({ dx: 0, dy: -1, rotation: 0 }, { dx: 0, dy: 1, rotation: 180 });
            }
            else {
                alternatives.push({ dx: -1, dy: 0, rotation: 270 }, { dx: 1, dy: 0, rotation: 90 });
            }
            let chosen = null;
            let endX = position.x;
            let endY = position.y;
            let stubRoute = null;
            const stubLength = spec.powerStubLength * spec.grid;
            // Two power markers must never end up on the same point, otherwise
            // their texts and graphics would overlap.
            const taken = new Set(usedMarkerPoints);
            // A stub may run straight out of the pin or take a small jog to
            // the side, which keeps two markers of neighbouring parts apart.
            const pick = (direction, route) => {
                const end = route[route.length - 1];
                const key = `${end[0]},${end[1]}`;
                if (taken.has(key))
                    return null;
                // A stub must not run through the body of another symbol,
                // otherwise the marker ends up on top of a part.
                for (let index = 0; index + 1 < route.length; index += 1) {
                    if (crossesObstacle(route[index], route[index + 1], pin.partId))
                        return null;
                }
                if (conflicts(net.id, route))
                    return null;
                return { direction, x: end[0], y: end[1], key, route };
            };
            const straight = (direction, length) => [
                [position.x, position.y],
                [position.x + direction.dx * length, position.y + direction.dy * length],
            ];
            const jogged = (direction, length, jog) => {
                const elbow = [position.x + direction.dx * length, position.y + direction.dy * length];
                const sideways = direction.dx === 0 ? { dx: 1, dy: 0 } : { dx: 0, dy: 1 };
                return [
                    [position.x, position.y],
                    elbow,
                    [elbow[0] + sideways.dx * jog, elbow[1] + sideways.dy * jog],
                ];
            };
            const search = (directions) => {
                for (const direction of directions) {
                    for (const multiplier of [1, 0.5, 2, 3]) {
                        const length = stubLength * multiplier;
                        const straightRoute = straight(direction, length);
                        const candidate = pick(direction, straightRoute);
                        if (candidate)
                            return candidate;
                        for (const jog of [spec.grid, -spec.grid, 2 * spec.grid, -2 * spec.grid]) {
                            const jogRoute = jogged(direction, length, jog);
                            const jogCandidate = pick(direction, jogRoute);
                            if (jogCandidate)
                                return jogCandidate;
                        }
                    }
                }
                return null;
            };
            const candidate = search(alternatives);
            if (candidate) {
                chosen = candidate.direction;
                endX = candidate.x;
                endY = candidate.y;
                usedMarkerPoints.push(candidate.key);
                stubRoute = candidate.route;
            }
            else {
                // Nothing is free, so the marker keeps the preferred direction
                // and the text placement below has to sort out the overlap.
                chosen = preferred;
                endX = position.x + preferred.dx * stubLength;
                endY = position.y + preferred.dy * stubLength;
            }
            commit(net.id, net.kind, stubRoute ?? [
                [position.x, position.y],
                [endX, endY],
            ]);
            const vertical = chosen.dx === 0;
            // The text of a power marker has to sit beside the marker, never on
            // top of it, so every direction gets a list of places to try.
            // The text of a power marker has to sit beside the marker, never on
            // top of it, so every direction gets a list of places to try.
            const side = spec.labelGap * spec.grid + 6;
            const offsets = [side, side + spec.grid, side + 2 * spec.grid];
            const textCandidates = [];
            if (vertical) {
                for (const offset of offsets) {
                    textCandidates.push({ x: endX + offset, y: endY, anchor: "start" });
                    textCandidates.push({ x: endX - offset, y: endY, anchor: "end" });
                }
                for (const offset of offsets) {
                    textCandidates.push({ x: endX, y: endY + offset, anchor: "middle" });
                    textCandidates.push({ x: endX, y: endY - offset, anchor: "middle" });
                }
            }
            else {
                for (const offset of offsets) {
                    textCandidates.push({ x: endX, y: endY - offset, anchor: "middle" });
                    textCandidates.push({ x: endX, y: endY + offset, anchor: "middle" });
                }
                for (const offset of offsets) {
                    textCandidates.push({ x: endX + offset, y: endY, anchor: "start" });
                    textCandidates.push({ x: endX - offset, y: endY, anchor: "end" });
                }
            }
            powerSymbols.push({
                netId: net.id,
                kind: net.kind === "ground" ? "ground" : "power",
                x: endX,
                y: endY,
                rotation: chosen.rotation,
                text: net.name,
                textX: textCandidates[0].x,
                textY: textCandidates[0].y,
                textAnchor: textCandidates[0].anchor,
                textCandidates,
            });
        }
    }
    // --- label mode --------------------------------------------------------
    const labelled = signalNets
        .filter((net) => labelModeNets.includes(net.id))
        .sort((a, b) => (netKey(a) < netKey(b) ? -1 : netKey(a) > netKey(b) ? 1 : 0));
    for (const net of labelled)
        applyLabelMode(net);
    // Nets whose channel routing exceeds the crossing budget fall back to
    // net labels, as specified by the engine design.
    for (let round = 0; round < 4; round += 1) {
        const current = countCrossings(wires);
        const offenders = signalNets.filter((net) => {
            if (labelModeNets.includes(net.id))
                return false;
            const count = current.byNet.get(net.id) ?? 0;
            return count > spec.maxCrossingsPerNet;
        });
        if (offenders.length === 0)
            break;
        offenders.sort((a, b) => (netKey(a) < netKey(b) ? -1 : netKey(a) > netKey(b) ? 1 : 0));
        for (const net of offenders) {
            labelModeNets.push(net.id);
            labelModeReasons.set(net.id, `crosses ${current.byNet.get(net.id) ?? 0} wires (budget ${spec.maxCrossingsPerNet})`);
            applyLabelMode(net);
        }
    }
    const crossings = countCrossings(wires);
    // Every branch point is rebuilt as a real T junction: the wire ends are
    // split so exactly three of them meet on the junction dot.
    const junctionResult = computeJunctions(wires);
    wires.length = 0;
    wires.push(...junctionResult.wires);
    junctions = junctionResult.junctions;
    let bends = 0;
    let totalWireLength = 0;
    for (const wire of wires) {
        bends += countBends(wire.points);
        totalWireLength += segmentLength(wire.points);
    }
    return {
        wires,
        junctions,
        labels,
        powerSymbols,
        crossings: crossings.total,
        crossingsByNet: Array.from(crossings.byNet.entries())
            .map(([netId, count]) => ({ netId, crossings: count }))
            .sort((a, b) => (a.netId < b.netId ? -1 : 1)),
        bends,
        totalWireLength,
        channelWidths,
        labelModeNets,
        labelModeReasons: Array.from(labelModeReasons.entries() || [])
            .map(([netId, reason]) => ({ netId, reason }))
            .sort((a, b) => (a.netId < b.netId ? -1 : 1)),
    };
}

};
__schematicModules["./schematicSpec"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GROUND_NET_NAMES = exports.POWER_NET_NAMES = exports.THEMES = exports.LIGHT_THEME = exports.DARK_THEME = exports.DEFAULT_SPEC = exports.GRID = void 0;
exports.GRID = 10;
exports.DEFAULT_SPEC = {
    grid: exports.GRID,
    columnGap: 8,
    channelMargin: 3,
    channelBusSpacing: 2,
    rowGap: 4,
    powerStubLength: 2,
    labelStubLength: 1,
    bendPenalty: 6,
    maxCrossingsPerNet: 3,
    maxNetSpanColumns: 3,
    crossingPenalty: 12,
    netLabelsForPower: true,
    maxCrossingSweeps: 24,
    labelGap: 1,
    symbolStrokeWidth: 1.5,
    wireStrokeWidth: 1.5,
    textSize: 11,
    junctionRadius: 3,
    pagePadding: 4,
    minPinSpacing: 2,
    collapseUnconnectedPins: true,
    aStarMaxNodes: 400000,
};
exports.DARK_THEME = {
    name: "dark",
    canvas: "#050A14",
    symbol: "#E6EDF7",
    symbolFill: "#0E1626",
    symbolText: "#E6EDF7",
    mutedText: "#A9BDD6",
    wire: "#7FB2FF",
    wirePower: "#FFC928",
    wireGround: "#4FA3FF",
    junction: "#E6EDF7",
    labelText: "#DCE7F5",
    labelBackground: "#0E1626",
    accent: "#7FB2FF",
};
exports.LIGHT_THEME = {
    name: "light",
    canvas: "#EEF2F7",
    symbol: "#1B2733",
    symbolFill: "#FFFFFF",
    symbolText: "#14202E",
    mutedText: "#4A5A6B",
    wire: "#1D4ED8",
    wirePower: "#8A5A00",
    wireGround: "#1D4ED8",
    junction: "#14202E",
    labelText: "#14202E",
    labelBackground: "#FFFFFF",
    accent: "#1D4ED8",
};
exports.THEMES = {
    dark: exports.DARK_THEME,
    light: exports.LIGHT_THEME,
};
exports.POWER_NET_NAMES = ["5V", "3V3", "VCC", "VIN", "+5V", "+3V3", "VDD", "3.3V"];
exports.GROUND_NET_NAMES = ["GND", "GND2", "EARTH", "AGND", "DGND"];

};
__schematicModules["./symbols"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GENERIC_SYMBOL = exports.SYMBOL_DEFS = void 0;
exports.symbolDefFor = symbolDefFor;
exports.flipSymbolHorizontally = flipSymbolHorizontally;
exports.buildSymbol = buildSymbol;
const grid = (spec, steps) => steps * spec.grid;
const PWM_PINS = new Set([3, 5, 6, 9, 10, 11]);
function pinText(x, y, text, size, anchor) {
    return { kind: "text", x, y, text, size, anchor };
}
exports.SYMBOL_DEFS = [
    {
        type: "resistor",
        label: "Resistor",
        baseWidth: 60,
        minHeight: 40,
        pinLayout: "center",
        pins: [
            { id: "lead1", name: "1", side: "left", kind: "passive", role: "in" },
            { id: "lead2", name: "2", side: "right", kind: "passive", role: "out" },
        ],
        draw: ({ width, pins }) => {
            const y = pins[0] ? pins[0].y : 20;
            const body = 20;
            return [
                { kind: "line", x1: 0, y1: y, x2: body - 10, y2: y },
                {
                    kind: "polyline",
                    points: [
                        [body - 10, y],
                        [body, y - 10],
                        [body + 10, y + 10],
                        [body + 20, y - 10],
                        [body + 30, y],
                    ],
                },
                { kind: "line", x1: body + 30, y1: y, x2: width, y2: y },
            ];
        },
    },
    {
        type: "led",
        label: "LED",
        baseWidth: 60,
        minHeight: 40,
        pinLayout: "center",
        pins: [
            { id: "anode", name: "A", side: "left", kind: "passive", role: "in" },
            { id: "cathode", name: "K", side: "right", kind: "passive", role: "out" },
        ],
        draw: ({ width, pins }) => {
            const y = pins[0] ? pins[0].y : 20;
            const arrow = (x) => [
                { kind: "line", x1: x, y1: y - 10, x2: x, y2: y - 20 },
                {
                    kind: "polyline",
                    points: [
                        [x - 5, y - 15],
                        [x, y - 20],
                        [x + 5, y - 15],
                    ],
                },
            ];
            return [
                { kind: "line", x1: 0, y1: y, x2: 20, y2: y },
                {
                    kind: "polyline",
                    points: [
                        [20, y - 10],
                        [20, y + 10],
                        [40, y],
                    ],
                    closed: true,
                },
                { kind: "line", x1: 45, y1: y - 10, x2: 45, y2: y + 10 },
                { kind: "line", x1: 40, y1: y, x2: width, y2: y },
                ...arrow(30),
                ...arrow(40),
            ];
        },
    },
    {
        type: "rgb-led-4",
        label: "RGB LED",
        baseWidth: 80,
        minHeight: 70,
        pinLayout: "distribute",
        pins: [
            { id: "r", name: "R", side: "left", kind: "passive", role: "in" },
            { id: "g", name: "G", side: "left", kind: "passive", role: "in" },
            { id: "b", name: "B", side: "left", kind: "passive", role: "in" },
            { id: "com", name: "COM", side: "right", kind: "passive", role: "out" },
        ],
        draw: ({ width, pins, spec }) => {
            const middle = pins.find((pin) => pin.id === "com");
            const y = middle ? middle.y : spec.grid * 2;
            const anodes = pins.filter((pin) => pin.id === "r" || pin.id === "g" || pin.id === "b");
            const bodyLeft = 34;
            const bodyRight = 54;
            const primitives = [];
            for (const anode of anodes) {
                primitives.push({ kind: "line", x1: 0, y1: anode.y, x2: bodyLeft, y2: y });
            }
            primitives.push({
                kind: "polyline",
                points: [
                    [bodyLeft, y - 12],
                    [bodyLeft, y + 12],
                    [bodyRight, y],
                ],
                closed: true,
            });
            primitives.push({ kind: "line", x1: bodyRight, y1: y - 14, x2: bodyRight, y2: y + 14 });
            primitives.push({ kind: "line", x1: bodyRight, y1: y, x2: width, y2: y });
            primitives.push({ kind: "arrow", x: bodyLeft + 8, y: y - 14, size: 8, rotation: 0 });
            primitives.push({ kind: "arrow", x: bodyRight - 6, y: y - 18, size: 8, rotation: 0 });
            primitives.push({
                kind: "text",
                x: bodyLeft - 4,
                y: y + 26,
                text: "RGB",
                size: spec.textSize,
                anchor: "middle",
            });
            return primitives;
        },
    },
    {
        type: "push-button",
        label: "Push Button",
        baseWidth: 60,
        minHeight: 40,
        pinLayout: "center",
        pins: [
            { id: "1A", aliases: ["1B"], name: "1A", side: "left", kind: "passive", role: "in" },
            { id: "2A", aliases: ["2B"], name: "2A", side: "right", kind: "passive", role: "out" },
        ],
        draw: ({ width, pins }) => {
            const y = pins[0] ? pins[0].y : 20;
            return [
                { kind: "line", x1: 0, y1: y, x2: 10, y2: y },
                { kind: "line", x1: width - 10, y1: y, x2: width, y2: y },
                { kind: "rect", x: 10, y: y - 10, w: width - 20, h: 20 },
                { kind: "line", x1: width / 2, y1: y - 10, x2: width / 2, y2: y - 20 },
                { kind: "line", x1: width / 2 - 10, y1: y - 20, x2: width / 2 + 10, y2: y - 20 },
            ];
        },
    },
    {
        type: "potentiometer",
        label: "Potentiometer",
        baseWidth: 60,
        minHeight: 40,
        pinLayout: "center",
        pins: [
            { id: "2", name: "W", side: "top", kind: "passive", role: "in" },
            { id: "1", name: "1", side: "left", kind: "passive", role: "in" },
            { id: "3", name: "3", side: "right", kind: "passive", role: "out" },
        ],
        draw: ({ width, pins }) => {
            const wiper = pins.find((pin) => pin.id === "2");
            const left = pins.find((pin) => pin.id === "1");
            const right = pins.find((pin) => pin.id === "3");
            const bodyY = 20;
            const bodyLeft = 12;
            const bodyRight = width - 12;
            return [
                { kind: "line", x1: 0, y1: left?.y ?? bodyY, x2: bodyLeft, y2: left?.y ?? bodyY },
                { kind: "line", x1: bodyRight, y1: right?.y ?? bodyY, x2: width, y2: right?.y ?? bodyY },
                {
                    kind: "polyline",
                    points: [
                        [bodyLeft, bodyY],
                        [bodyLeft + 6, bodyY - 8],
                        [bodyLeft + 12, bodyY + 8],
                        [bodyLeft + 18, bodyY - 8],
                        [bodyLeft + 24, bodyY + 8],
                        [bodyLeft + 30, bodyY],
                    ],
                },
                { kind: "line", x1: bodyLeft + 30, y1: bodyY, x2: bodyRight, y2: bodyY },
                {
                    kind: "line",
                    x1: wiper?.x ?? width / 2,
                    y1: wiper?.y ?? 0,
                    x2: bodyLeft + 18,
                    y2: bodyY,
                },
                {
                    kind: "polyline",
                    points: [
                        [bodyLeft + 13, bodyY - 5],
                        [bodyLeft + 18, bodyY],
                        [bodyLeft + 12, bodyY + 3],
                    ],
                },
            ];
        },
    },
    {
        type: "ldr",
        label: "Photoresistor",
        baseWidth: 60,
        minHeight: 40,
        pinLayout: "center",
        pins: [
            { id: "1", name: "1", side: "left", kind: "passive", role: "in" },
            { id: "2", name: "2", side: "right", kind: "passive", role: "out" },
        ],
        draw: ({ width, pins }) => {
            const y = pins[0] ? pins[0].y : 20;
            const centerX = width / 2;
            const radius = 14;
            return [
                { kind: "line", x1: 0, y1: y, x2: centerX - radius, y2: y },
                { kind: "line", x1: centerX + radius, y1: y, x2: width, y2: y },
                { kind: "circle", cx: centerX, cy: y, r: radius },
                {
                    kind: "polyline",
                    points: [
                        [centerX - 8, y],
                        [centerX - 4, y - 5],
                        [centerX, y + 5],
                        [centerX + 4, y - 5],
                        [centerX + 8, y],
                    ],
                },
                { kind: "line", x1: centerX - 12, y1: y - 10, x2: centerX - 4, y2: y - 14 },
                { kind: "line", x1: centerX - 12, y1: y + 10, x2: centerX - 4, y2: y + 14 },
                {
                    kind: "polyline",
                    points: [
                        [centerX - 4, y - 14],
                        [centerX - 1, y - 18],
                        [centerX + 2, y - 13],
                    ],
                },
                {
                    kind: "polyline",
                    points: [
                        [centerX - 4, y + 14],
                        [centerX - 1, y + 18],
                        [centerX + 2, y + 13],
                    ],
                },
            ];
        },
    },
    {
        type: "servo",
        label: "Micro Servo",
        title: "SERVO",
        baseWidth: 80,
        minHeight: 50,
        pinLayout: "center",
        pins: [
            { id: "signal", name: "SIG", side: "left", kind: "digital", role: "in" },
            { id: "vcc", name: "V+", side: "top", kind: "power", role: "power" },
            { id: "gnd", name: "G", side: "bottom", kind: "ground", role: "ground" },
        ],
        draw: ({ width, height }) => [
            { kind: "rect", x: 0, y: 0, w: width, h: height, rx: 4 },
            { kind: "circle", cx: width / 2, cy: height / 2, r: 9 },
            { kind: "line", x1: width / 2, y1: height / 2, x2: width / 2, y2: 8 },
        ],
    },
    {
        type: "ultrasonic-hcsr04",
        label: "Ultrasonic HC-SR04",
        title: "HC-SR04",
        baseWidth: 90,
        minHeight: 50,
        pinLayout: "center",
        pins: [
            { id: "trig", name: "TRIG", side: "left", kind: "digital", role: "in" },
            { id: "echo", name: "ECHO", side: "right", kind: "digital", role: "out" },
            { id: "vcc", name: "VCC", side: "top", kind: "power", role: "power" },
            { id: "gnd", name: "GND", side: "bottom", kind: "ground", role: "ground" },
        ],
        draw: ({ width, height }) => [
            { kind: "rect", x: 0, y: 0, w: width, h: height, rx: 4 },
            { kind: "circle", cx: 24, cy: height / 2 - 4, r: 10 },
            { kind: "circle", cx: width - 24, cy: height / 2 - 4, r: 10 },
            { kind: "circle", cx: 24, cy: height / 2 - 4, r: 5 },
            { kind: "circle", cx: width - 24, cy: height / 2 - 4, r: 5 },
        ],
    },
    {
        type: "rgb-led",
        label: "RGB LED",
        title: "RGB",
        baseWidth: 60,
        minHeight: 40,
        pinLayout: "center",
        pins: [
            { id: "red", name: "R", side: "left", kind: "passive", role: "in" },
            { id: "green", name: "G", side: "left", kind: "passive", role: "in" },
            { id: "blue", name: "B", side: "left", kind: "passive", role: "in" },
            { id: "cathode", name: "K", side: "right", kind: "passive", role: "out" },
        ],
        draw: ({ width, pins }) => {
            const y = pins[0] ? pins[0].y : 20;
            return [
                { kind: "line", x1: 0, y1: y, x2: 20, y2: y },
                { kind: "polyline", points: [[20, y - 10], [20, y + 10], [40, y]], closed: true },
                { kind: "line", x1: 45, y1: y - 10, x2: 45, y2: y + 10 },
                { kind: "line", x1: 40, y1: y, x2: width, y2: y },
            ];
        },
    },
    {
        type: "seven-segment",
        label: "7-Segment Display",
        title: "7-SEG",
        titlePos: ({ height }) => ({ x: 40, y: Math.min(100, height - 30) }),
        baseWidth: 80,
        minHeight: 100,
        pinLayout: "distribute",
        pins: [
            { id: "a", name: "A", side: "left", kind: "passive", role: "in" },
            { id: "b", name: "B", side: "left", kind: "passive", role: "in" },
            { id: "c", name: "C", side: "left", kind: "passive", role: "in" },
            { id: "d", name: "D", side: "left", kind: "passive", role: "in" },
            { id: "e", name: "E", side: "left", kind: "passive", role: "in" },
            { id: "f", name: "F", side: "left", kind: "passive", role: "in" },
            { id: "g", name: "G", side: "left", kind: "passive", role: "in" },
            { id: "dp", name: "DP", side: "left", kind: "passive", role: "in" },
            { id: "common", aliases: ["common2"], name: "CC", side: "bottom", kind: "passive", role: "ground" },
        ],
        draw: ({ height }) => [
            { kind: "rect", x: 0, y: 0, w: 80, h: height },
            { kind: "line", x1: 20, y1: 20, x2: 60, y2: 20 },
            { kind: "line", x1: 60, y1: 20, x2: 60, y2: 50 },
            { kind: "line", x1: 60, y1: 50, x2: 60, y2: 80 },
            { kind: "line", x1: 20, y1: 80, x2: 60, y2: 80 },
            { kind: "line", x1: 20, y1: 50, x2: 20, y2: 80 },
            { kind: "line", x1: 20, y1: 20, x2: 20, y2: 50 },
            { kind: "line", x1: 20, y1: 50, x2: 60, y2: 50 },
        ],
    },
    {
        type: "lcd-16x2",
        label: "LCD 16x2",
        title: "LCD 16x2",
        titlePos: ({ height }) => ({ x: 110, y: height - 90 }),
        baseWidth: 180,
        minHeight: 180,
        pinLayout: "distribute",
        pins: [
            { id: "v0", name: "V0", side: "left", kind: "analog", role: "in", showName: true },
            { id: "rs", name: "RS", side: "left", kind: "digital", role: "in", showName: true },
            { id: "rw", name: "RW", side: "left", kind: "digital", role: "in", showName: true },
            { id: "e", name: "E", side: "left", kind: "digital", role: "in", showName: true },
            { id: "d0", name: "D0", side: "left", kind: "digital", role: "in" },
            { id: "d1", name: "D1", side: "left", kind: "digital", role: "in" },
            { id: "d2", name: "D2", side: "left", kind: "digital", role: "in" },
            { id: "d3", name: "D3", side: "left", kind: "digital", role: "in" },
            { id: "d4", name: "D4", side: "left", kind: "digital", role: "in" },
            { id: "d5", name: "D5", side: "left", kind: "digital", role: "in" },
            { id: "d6", name: "D6", side: "left", kind: "digital", role: "in" },
            { id: "d7", name: "D7", side: "left", kind: "digital", role: "in" },
            { id: "vdd", name: "VDD", side: "top", kind: "power", role: "power", showName: true },
            { id: "ledPlus", name: "LED+", side: "top", kind: "power", role: "power", showName: true },
            { id: "vss", name: "VSS", side: "bottom", kind: "ground", role: "ground", showName: true },
            { id: "ledMinus", name: "LED-", side: "bottom", kind: "ground", role: "ground", showName: true },
        ],
        draw: ({ height }) => [
            { kind: "rect", x: 0, y: 0, w: 180, h: height },
            { kind: "rect", x: 50, y: 30, w: 120, h: 80 },
        ],
    },
    {
        type: "lcd-16x2-i2c",
        label: "LCD 16x2 I2C",
        title: "LCD I2C",
        baseWidth: 120,
        minHeight: 60,
        pinLayout: "center",
        pins: [
            { id: "sda", name: "SDA", side: "left", kind: "digital", role: "in", showName: true },
            { id: "scl", name: "SCL", side: "left", kind: "digital", role: "in", showName: true },
            { id: "vcc", name: "VCC", side: "top", kind: "power", role: "power", showName: true },
            { id: "gnd", name: "GND", side: "bottom", kind: "ground", role: "ground", showName: true },
        ],
        draw: ({ width, height }) => [
            { kind: "rect", x: 0, y: 0, w: width, h: height },
            { kind: "rect", x: 35, y: 15, w: width - 50, h: height - 30 },
        ],
    },
    {
        type: "arduino-uno",
        label: "Arduino Uno",
        title: "Arduino Uno",
        titlePos: ({ width, height }) => ({ x: width / 2, y: height / 2 }),
        baseWidth: 140,
        minHeight: 60,
        board: true,
        pinLayout: "distribute",
        pins: [
            ...Array.from({ length: 14 }, (_unused, index) => ({
                id: `D${index}`,
                name: `${PWM_PINS.has(index) ? "~" : ""}${index}`,
                side: "right",
                kind: "digital",
                role: "out",
                showName: true,
            })),
            ...Array.from({ length: 6 }, (_unused, index) => ({
                id: `A${index}`,
                name: `A${index}`,
                side: "left",
                kind: "analog",
                role: "in",
                showName: true,
            })),
            { id: "3V3", name: "3V3", side: "top", kind: "power", role: "power", showName: true },
            { id: "5V", name: "5V", side: "top", kind: "power", role: "power", showName: true },
            { id: "VIN", name: "VIN", side: "top", kind: "power", role: "power", showName: true },
            { id: "GND", name: "GND", side: "bottom", kind: "ground", role: "ground", showName: true },
            { id: "GND2", name: "GND", side: "bottom", kind: "ground", role: "ground", showName: true },
        ],
        draw: ({ width, height }) => [
            { kind: "rect", x: 0, y: 0, w: width, h: height, rx: 6 },
        ],
    },
];
exports.GENERIC_SYMBOL = {
    type: "*",
    label: "Part",
    title: (label) => (label && label.length > 0 ? label : "Part"),
    baseWidth: 100,
    minHeight: 40,
    pinLayout: "distribute",
    pins: [],
    draw: ({ width, height }) => [
        { kind: "rect", x: 0, y: 0, w: width, h: height },
    ],
};
const BY_TYPE = new Map(exports.SYMBOL_DEFS.map((def) => [def.type, def]));
function symbolDefFor(type) {
    return BY_TYPE.get(type) ?? exports.GENERIC_SYMBOL;
}
function genericPins(part) {
    const pins = [];
    const signal = [];
    for (const pin of part.pins) {
        if (pin.kind === "power") {
            pins.push({ id: pin.id, name: pin.name, side: "top", kind: "power", role: "power", showName: true });
        }
        else if (pin.kind === "ground") {
            pins.push({ id: pin.id, name: pin.name, side: "bottom", kind: "ground", role: "ground", showName: true });
        }
        else {
            signal.push(pin);
        }
    }
    signal.forEach((pin, index) => {
        const side = signal.length === 1 ? "left" : index % 2 === 0 ? "left" : "right";
        pins.push({
            id: pin.id,
            name: pin.name,
            side,
            kind: pin.kind ?? "passive",
            role: side === "left" ? "in" : "out",
            showName: true,
        });
    });
    return pins;
}
function labelWidth(text, spec) {
    return String(text ?? "").length * spec.textSize * 0.6;
}
function roundToGrid(value, spec) {
    return Math.round(value / spec.grid) * spec.grid;
}
function ceilToGrid(value, spec) {
    return Math.ceil(value / spec.grid) * spec.grid;
}
function flipSymbolHorizontally(built) {
    const width = built.width;
    const mirror = (x) => width - x;
    const primitives = built.primitives.map((primitive) => {
        switch (primitive.kind) {
            case "rect":
                return { ...primitive, x: width - primitive.x - primitive.w };
            case "line":
                return { ...primitive, x1: width - primitive.x1, x2: width - primitive.x2 };
            case "polyline":
                return { ...primitive, points: primitive.points.map((point) => [width - point[0], point[1]]) };
            case "circle":
                return { ...primitive, cx: width - primitive.cx };
            case "text": {
                const anchor = primitive.anchor === "start" ? "end" : primitive.anchor === "end" ? "start" : "middle";
                return { ...primitive, x: width - primitive.x, anchor };
            }
            default:
                return primitive;
        }
    });
    const pins = built.pins.map((pin) => ({
        ...pin,
        x: width - pin.x,
        side: pin.side === "left" ? "right" : pin.side === "right" ? "left" : pin.side,
    }));
    return { ...built, primitives, pins };
}
function buildSymbol(part, spec) {
    const def = symbolDefFor(part.type);
    const pinDefs = def.pins.length > 0 ? def.pins : genericPins(part);
    const netByPin = new Map(part.pins.map((pin) => [pin.id, pin.net ?? null]));
    const kindByPin = new Map(part.pins.map((pin) => [pin.id, pin.kind ?? "passive"]));
    const connectedByPin = new Map(part.pins.map((pin) => [pin.id, pin.connected === true]));
    const isConnected = (pinId) => {
        if (netByPin.get(pinId) !== null && netByPin.get(pinId) !== undefined)
            return true;
        return connectedByPin.get(pinId) === true;
    };
    const visibleDefs = pinDefs.filter((def) => {
        if (!spec.collapseUnconnectedPins)
            return true;
        if (isConnected(def.id))
            return true;
        return (def.aliases ?? []).some((alias) => isConnected(alias));
    });
    const visible = new Set(visibleDefs.map((def) => def.id));
    const leftDefs = visibleDefs.filter((def) => def.side === "left");
    const rightDefs = visibleDefs.filter((def) => def.side === "right");
    const topDefs = visibleDefs.filter((def) => def.side === "top");
    const bottomDefs = visibleDefs.filter((def) => def.side === "bottom");
    // Symbol boxes are laid out in bands: the left and right edges reserve room
    // for the pin name labels, the top and bottom edges reserve room for the
    // power and ground labels. Every band is sized from the real text metrics
    // so labels can never overlap each other or the symbol title.
    const pad = grid(spec, 1);
    const labelHeight = spec.textSize * 1.2;
    const gap = 4;
    const bandOf = (defs) => defs.reduce((max, pinDef) => Math.max(max, labelWidth(pinDef.name, spec)), 0);
    const leftBand = bandOf(leftDefs);
    const rightBand = bandOf(rightDefs);
    const slotOf = (pinDef) => Math.max(Math.ceil((labelWidth(pinDef.name, spec) + gap) / spec.grid) * spec.grid, grid(spec, spec.minPinSpacing));
    const spanOf = (defs) => defs.reduce((sum, pinDef) => sum + slotOf(pinDef), 0);
    const topSpan = spanOf(topDefs);
    const bottomSpan = spanOf(bottomDefs);
    const verticalStep = Math.max(grid(spec, spec.minPinSpacing), Math.ceil((labelHeight + gap) / spec.grid) * spec.grid);
    const sideRows = Math.max(leftDefs.length, rightDefs.length);
    const rowsSpan = sideRows > 0 ? (sideRows - 1) * verticalStep : 0;
    const label = part.label && part.label.length > 0 ? part.label : def.label;
    const titleText = typeof def.title === "function" ? def.title(label) : def.title ?? null;
    const titleWidth = titleText ? labelWidth(titleText, spec) : 0;
    const reserveTop = topDefs.length > 0 ? pad + 2 + labelHeight + gap : pad + 2;
    const reserveBottom = bottomDefs.length > 0 ? pad + 2 + labelHeight : pad + 2;
    let width = Math.max(def.baseWidth, 2 * pad + leftBand + rightBand + Math.max(titleWidth, topSpan, bottomSpan));
    let height = Math.max(def.minHeight, rowsSpan + 2 * pad, titleText ? reserveTop + labelHeight + reserveBottom : 0);
    width = ceilToGrid(width, spec);
    height = ceilToGrid(height, spec);
    const placeOnVerticalSide = (defs) => {
        const positions = new Map();
        const span = defs.length > 0 ? (defs.length - 1) * verticalStep : 0;
        const base = roundToGrid(height / 2 - span / 2, spec);
        defs.forEach((pinDef, index) => positions.set(pinDef.id, base + index * verticalStep));
        return positions;
    };
    const placeOnHorizontalSide = (defs, span) => {
        const positions = new Map();
        const regionStart = pad + leftBand;
        const regionEnd = width - pad - rightBand;
        const region = Math.max(regionEnd - regionStart, span);
        let cursor = regionStart + (region - span) / 2;
        for (const pinDef of defs) {
            const slot = slotOf(pinDef);
            positions.set(pinDef.id, roundToGrid(cursor + slot / 2, spec));
            cursor += slot;
        }
        return positions;
    };
    const leftPositions = placeOnVerticalSide(leftDefs);
    const rightPositions = placeOnVerticalSide(rightDefs);
    const topPositions = placeOnHorizontalSide(topDefs, topSpan);
    const bottomPositions = placeOnHorizontalSide(bottomDefs, bottomSpan);
    const pins = [];
    const groupNet = (pinDef) => {
        const own = netByPin.get(pinDef.id) ?? null;
        if (own !== null)
            return own;
        for (const alias of pinDef.aliases ?? []) {
            const value = netByPin.get(alias) ?? null;
            if (value !== null)
                return value;
        }
        return null;
    };
    for (const pinDef of pinDefs) {
        if (!visible.has(pinDef.id))
            continue;
        let x = 0;
        let y = 0;
        if (pinDef.side === "left") {
            x = 0;
            y = leftPositions.get(pinDef.id) ?? 0;
        }
        else if (pinDef.side === "right") {
            x = width;
            y = rightPositions.get(pinDef.id) ?? 0;
        }
        else if (pinDef.side === "top") {
            x = topPositions.get(pinDef.id) ?? 0;
            y = 0;
        }
        else {
            x = bottomPositions.get(pinDef.id) ?? 0;
            y = height;
        }
        pins.push({
            id: pinDef.id,
            name: pinDef.name,
            net: groupNet(pinDef),
            x,
            y,
            side: pinDef.side,
            kind: kindByPin.get(pinDef.id) ?? pinDef.kind,
            group: pinDef.id,
            showName: pinDef.showName,
        });
    }
    const primitives = def.draw({ width, height, pins, spec, label, part });
    if (titleText) {
        const override = typeof def.titlePos === "function" ? def.titlePos({ width, height, spec }) : def.titlePos ?? null;
        primitives.push({
            kind: "text",
            x: override?.x ?? (width + leftBand - rightBand) / 2,
            y: override?.y ?? reserveTop + labelHeight / 2,
            text: titleText,
            size: spec.textSize,
            anchor: "middle",
        });
    }
    const pinNets = [];
    for (const pinDef of pinDefs) {
        const net = groupNet(pinDef);
        pinNets.push({ id: pinDef.id, net });
        for (const alias of pinDef.aliases ?? []) {
            pinNets.push({ id: alias, net: netByPin.get(alias) ?? net });
        }
    }
    return { def, label, width, height, pins, primitives, pinNets };
}

};
__schematicModules["./types"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

};
__schematicModules["./index"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GRID = exports.THEMES = exports.LIGHT_THEME = exports.DARK_THEME = exports.DEFAULT_SPEC = exports.parseEngineSvg = exports.buildEngineTheme = exports.buildEngineInput = exports.renderSchematicSvg = void 0;
exports.layoutSchematic = layoutSchematic;
exports.layoutToJson = layoutToJson;
exports.partInput = partInput;
const schematicSpec_1 = require("./schematicSpec");
const placement_1 = require("./placement");
const routing_1 = require("./routing");
const geometry_1 = require("./geometry");
var render_1 = require("./render");
Object.defineProperty(exports, "renderSchematicSvg", { enumerable: true, get: function () { return render_1.renderSchematicSvg; } });
var bridge_1 = require("./bridge");
Object.defineProperty(exports, "buildEngineInput", { enumerable: true, get: function () { return bridge_1.buildEngineInput; } });
Object.defineProperty(exports, "buildEngineTheme", { enumerable: true, get: function () { return bridge_1.buildEngineTheme; } });
Object.defineProperty(exports, "parseEngineSvg", { enumerable: true, get: function () { return bridge_1.parseEngineSvg; } });
var schematicSpec_2 = require("./schematicSpec");
Object.defineProperty(exports, "DEFAULT_SPEC", { enumerable: true, get: function () { return schematicSpec_2.DEFAULT_SPEC; } });
Object.defineProperty(exports, "DARK_THEME", { enumerable: true, get: function () { return schematicSpec_2.DARK_THEME; } });
Object.defineProperty(exports, "LIGHT_THEME", { enumerable: true, get: function () { return schematicSpec_2.LIGHT_THEME; } });
Object.defineProperty(exports, "THEMES", { enumerable: true, get: function () { return schematicSpec_2.THEMES; } });
Object.defineProperty(exports, "GRID", { enumerable: true, get: function () { return schematicSpec_2.GRID; } });
function collectNets(input) {
    const byId = new Map();
    for (const net of input.nets) {
        const kind = (0, placement_1.classifyNet)(net, net.id, schematicSpec_1.POWER_NET_NAMES, schematicSpec_1.GROUND_NET_NAMES);
        byId.set(net.id, { id: net.id, name: net.name ?? defaultNetName(net.id, kind), kind });
    }
    for (const part of input.parts) {
        for (const pin of part.pins) {
            if (!pin.net)
                continue;
            if (byId.has(pin.net))
                continue;
            const kind = (0, placement_1.classifyNet)(undefined, pin.net, schematicSpec_1.POWER_NET_NAMES, schematicSpec_1.GROUND_NET_NAMES);
            byId.set(pin.net, { id: pin.net, name: defaultNetName(pin.net, kind), kind });
        }
    }
    return Array.from(byId.values()).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
function defaultNetName(id, kind) {
    if (kind === "ground")
        return "GND";
    if (kind === "power")
        return id.toUpperCase();
    return `N${id}`;
}
function symbolTextPrimitives(symbol, spec) {
    const texts = [];
    for (const pin of symbol.pins) {
        if (pin.side === "left") {
            texts.push({ kind: "text", x: spec.grid, y: pin.y, text: pin.name, size: spec.textSize, anchor: "start" });
        }
        else if (pin.side === "right") {
            texts.push({
                kind: "text",
                x: symbol.width - spec.grid,
                y: pin.y,
                text: pin.name,
                size: spec.textSize,
                anchor: "end",
            });
        }
        else if (pin.side === "top") {
            texts.push({ kind: "text", x: pin.x, y: spec.grid + 2, text: pin.name, size: spec.textSize, anchor: "middle" });
        }
        else {
            texts.push({
                kind: "text",
                x: pin.x,
                y: symbol.height - spec.grid - 2,
                text: pin.name,
                size: spec.textSize,
                anchor: "middle",
            });
        }
    }
    return texts;
}
function offsetPrimitive(primitive, dx, dy) {
    switch (primitive.kind) {
        case "rect":
            return { ...primitive, x: primitive.x + dx, y: primitive.y + dy };
        case "line":
            return {
                ...primitive,
                x1: primitive.x1 + dx,
                y1: primitive.y1 + dy,
                x2: primitive.x2 + dx,
                y2: primitive.y2 + dy,
            };
        case "polyline":
            return { ...primitive, points: primitive.points.map((point) => [point[0] + dx, point[1] + dy]) };
        case "circle":
            return { ...primitive, cx: primitive.cx + dx, cy: primitive.cy + dy };
        case "text":
            return { ...primitive, x: primitive.x + dx, y: primitive.y + dy };
        default:
            return primitive;
    }
}
function hashString(value) {
    let hash = 0x811c9dc5;
    for (let index = 0; index < value.length; index += 1) {
        hash ^= value.charCodeAt(index);
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash.toString(16).padStart(8, "0");
}
function layoutSchematic(input, options = {}) {
    const spec = { ...schematicSpec_1.DEFAULT_SPEC, ...(options.spec ?? {}) };
    const nets = collectNets(input);
    const placement = (0, placement_1.placeParts)(input, spec, schematicSpec_1.POWER_NET_NAMES, schematicSpec_1.GROUND_NET_NAMES);
    const netInfos = [];
    for (const net of nets) {
        const pins = [];
        for (const part of placement.parts) {
            for (const pin of part.symbol.pins) {
                if (pin.net !== net.id)
                    continue;
                pins.push({
                    partId: part.part.id,
                    pinId: pin.id,
                    x: part.x + pin.x,
                    y: part.y + pin.y,
                    side: pin.side,
                    kind: pin.kind,
                });
            }
        }
        netInfos.push({ id: net.id, name: net.name, kind: net.kind, pins });
    }
    const { buses } = (0, routing_1.countChannelUsage)(placement.parts, netInfos, placement.columns);
    const { columns, channelWidths } = (0, routing_1.layoutColumns)(placement.parts, placement.columns, buses, spec);
    for (const part of placement.parts) {
        const column = columns[part.column];
        part.x = column ? column.x : 0;
    }
    for (const netInfo of netInfos) {
        for (const pin of netInfo.pins) {
            const part = placement.parts.find((candidate) => candidate.part.id === pin.partId);
            if (!part)
                continue;
            const symbolPin = part.symbol.pins.find((candidate) => candidate.id === pin.pinId);
            if (!symbolPin)
                continue;
            pin.x = part.x + symbolPin.x;
            pin.y = part.y + symbolPin.y;
        }
    }
    const routed = (0, routing_1.routeSchematic)(placement.parts, netInfos, columns, channelWidths, spec);
    const symbols = placement.parts.map((part) => {
        const primitives = [...part.symbol.primitives, ...symbolTextPrimitives(part.symbol, spec)].map((primitive) => offsetPrimitive(primitive, part.x, part.y));
        return {
            partId: part.part.id,
            type: part.part.type,
            label: part.symbol.def.label,
            designator: part.designator,
            value: part.value,
            x: part.x,
            y: part.y,
            width: part.symbol.width,
            height: part.symbol.height,
            column: part.column,
            row: part.order,
            primitives,
            pins: part.symbol.pins.map((pin) => ({
                id: pin.id,
                name: pin.name,
                net: pin.net,
                x: part.x + pin.x,
                y: part.y + pin.y,
                side: pin.side,
                kind: pin.kind,
                group: pin.group,
            })),
            pinNets: part.symbol.pinNets,
        };
    });
    const obstacles = symbols.map((symbol) => ({
        minX: symbol.x,
        minY: symbol.y,
        maxX: symbol.x + symbol.width,
        maxY: symbol.y + symbol.height,
    }));
    const wireSegments = [];
    for (const wire of routed.wires) {
        for (let index = 0; index + 1 < wire.points.length; index += 1) {
            wireSegments.push([
                wire.points[index][0],
                wire.points[index][1],
                wire.points[index + 1][0],
                wire.points[index + 1][1],
            ]);
        }
    }
    const texts = [];
    for (const symbol of symbols) {
        for (const primitive of symbol.primitives) {
            if (primitive.kind !== "text")
                continue;
            texts.push({
                text: primitive.text,
                x: primitive.x,
                y: primitive.y,
                size: primitive.size,
                anchor: primitive.anchor,
            });
        }
    }
    const isFree = (box) => {
        for (const obstacle of obstacles) {
            if ((0, geometry_1.boxesOverlap)(box, obstacle))
                return false;
        }
        for (const segment of wireSegments) {
            if ((0, geometry_1.segmentIntersectsBox)(segment[0], segment[1], segment[2], segment[3], box))
                return false;
        }
        for (const existing of texts) {
            if ((0, geometry_1.boxesOverlap)(box, (0, geometry_1.textBox)(existing.text, existing.x, existing.y, existing.size, existing.anchor))) {
                return false;
            }
        }
        return true;
    };
    const labels = [];
    for (const symbol of symbols) {
        const text = symbol.value ? `${symbol.designator} ${symbol.value}` : symbol.designator;
        const gap = spec.labelGap * spec.grid;
        const centerX = symbol.x + symbol.width / 2;
        const centerY = symbol.y + symbol.height / 2;
        const candidates = [
            { x: centerX, y: symbol.y - gap, anchor: "middle" },
            { x: centerX, y: symbol.y + symbol.height + gap, anchor: "middle" },
            { x: symbol.x + symbol.width + gap, y: centerY, anchor: "start" },
            { x: symbol.x - gap, y: centerY, anchor: "end" },
        ];
        let placed = null;
        for (const candidate of candidates) {
            if (isFree((0, geometry_1.textBox)(text, candidate.x, candidate.y, spec.textSize, candidate.anchor))) {
                placed = candidate;
                break;
            }
        }
        if (!placed) {
            const base = candidates[0];
            for (let step = 1; step <= 6 && !placed; step += 1) {
                for (const delta of [-1, 1]) {
                    const candidate = {
                        x: base.x,
                        y: base.y + delta * step * spec.grid,
                        anchor: base.anchor,
                    };
                    if (isFree((0, geometry_1.textBox)(text, candidate.x, candidate.y, spec.textSize, candidate.anchor))) {
                        placed = candidate;
                        break;
                    }
                }
            }
        }
        if (!placed)
            placed = candidates[0];
        labels.push({
            id: `part-${symbol.partId}`,
            kind: "part",
            text,
            x: placed.x,
            y: placed.y,
            size: spec.textSize,
            anchor: placed.anchor,
            partId: symbol.partId,
        });
        texts.push({ text, x: placed.x, y: placed.y, size: spec.textSize, anchor: placed.anchor });
    }
    // Parts that are not wired to anything are marked, so it is clear that
    // they are on the sheet on purpose.
    const isolated = new Set(placement.isolated ?? []);
    for (const symbol of symbols) {
        if (!isolated.has(symbol.partId))
            continue;
        const gap = spec.labelGap * spec.grid;
        const text = "Not connected";
        const candidates = [
            { x: symbol.x + symbol.width / 2, y: symbol.y - 2 * gap, anchor: "middle" },
            { x: symbol.x + symbol.width / 2, y: symbol.y + symbol.height + 2 * gap, anchor: "middle" },
        ];
        let placed = null;
        for (const candidate of candidates) {
            if (isFree((0, geometry_1.textBox)(text, candidate.x, candidate.y, spec.textSize, candidate.anchor))) {
                placed = candidate;
                break;
            }
        }
        if (!placed)
            continue;
        labels.push({
            id: `note-${symbol.partId}`,
            kind: "note",
            text,
            x: placed.x,
            y: placed.y,
            size: spec.textSize,
            anchor: placed.anchor,
            partId: symbol.partId,
        });
        texts.push({ text, x: placed.x, y: placed.y, size: spec.textSize, anchor: placed.anchor });
    }
    const powerSymbols = routed.powerSymbols.map((symbol) => ({ ...symbol }));
    for (const symbol of powerSymbols) {
        const candidates = symbol.textCandidates ?? [
            { x: symbol.textX, y: symbol.textY, anchor: symbol.textAnchor },
        ];
        let placed = null;
        for (const candidate of candidates) {
            if (isFree((0, geometry_1.textBox)(symbol.text, candidate.x, candidate.y, spec.textSize, candidate.anchor))) {
                placed = candidate;
                break;
            }
        }
        if (!placed) {
            const base = candidates[0];
            for (let step = 1; step <= 6 && !placed; step += 1) {
                for (const delta of [-1, 1]) {
                    const candidate = { x: base.x, y: base.y + delta * step * spec.grid, anchor: base.anchor };
                    if (isFree((0, geometry_1.textBox)(symbol.text, candidate.x, candidate.y, spec.textSize, candidate.anchor))) {
                        placed = candidate;
                        break;
                    }
                }
            }
        }
        if (!placed)
            placed = candidates[0];
        symbol.textX = placed.x;
        symbol.textY = placed.y;
        symbol.textAnchor = placed.anchor;
        delete symbol.textCandidates;
        texts.push({
            text: symbol.text,
            x: symbol.textX,
            y: symbol.textY,
            size: spec.textSize,
            anchor: symbol.textAnchor,
        });
    }
    const netLabels = routed.labels.map((label) => ({ ...label }));
    for (const label of netLabels) {
        const box = (0, geometry_1.textBox)(label.text, label.x, label.y, label.size, label.anchor);
        if (!isFree(box)) {
            for (let step = 1; step <= 6; step += 1) {
                for (const delta of [-1, 1]) {
                    const candidate = { x: label.x, y: label.y + delta * step * spec.grid };
                    if (isFree((0, geometry_1.textBox)(label.text, candidate.x, candidate.y, label.size, label.anchor))) {
                        label.x = candidate.x;
                        label.y = candidate.y;
                        break;
                    }
                }
                if (isFree((0, geometry_1.textBox)(label.text, label.x, label.y, label.size, label.anchor)))
                    break;
            }
        }
        texts.push({ text: label.text, x: label.x, y: label.y, size: label.size, anchor: label.anchor });
    }
    labels.push(...netLabels);
    const unplaced = [];
    const lastColumn = columns[columns.length - 1];
    const unplacedX = (lastColumn ? lastColumn.x + lastColumn.width : 0) + (channelWidths[channelWidths.length - 1] ?? 0) + 4 * spec.grid;
    placement.unplaced.forEach((part, index) => {
        const text = `${part.type} (unconnected)`;
        unplaced.push({
            partId: part.id,
            text,
            x: unplacedX,
            y: index * 2 * spec.grid + spec.grid,
        });
        texts.push({ text, x: unplacedX, y: index * 2 * spec.grid + spec.grid, size: spec.textSize, anchor: "start" });
    });
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    const include = (x, y) => {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
    };
    for (const symbol of symbols) {
        include(symbol.x, symbol.y);
        include(symbol.x + symbol.width, symbol.y + symbol.height);
    }
    for (const wire of routed.wires) {
        for (const point of wire.points)
            include(point[0], point[1]);
    }
    for (const junction of routed.junctions)
        include(junction.x, junction.y);
    for (const text of texts)
        include(text.x, text.y);
    for (const entry of unplaced)
        include(entry.x, entry.y);
    if (!Number.isFinite(minX)) {
        minX = 0;
        minY = 0;
        maxX = 0;
        maxY = 0;
    }
    let gridViolations = 0;
    const checkGrid = (value) => {
        if (value % spec.grid !== 0)
            gridViolations += 1;
    };
    for (const symbol of symbols) {
        checkGrid(symbol.x);
        checkGrid(symbol.y);
        for (const pin of symbol.pins) {
            checkGrid(pin.x);
            checkGrid(pin.y);
        }
    }
    for (const wire of routed.wires) {
        for (const point of wire.points) {
            checkGrid(point[0]);
            checkGrid(point[1]);
        }
    }
    for (const junction of routed.junctions) {
        checkGrid(junction.x);
        checkGrid(junction.y);
    }
    const rowsByColumn = new Map();
    for (const part of placement.parts) {
        rowsByColumn.set(part.column, (rowsByColumn.get(part.column) ?? 0) + 1);
    }
    const metrics = {
        parts: input.parts.length,
        placedParts: placement.parts.length,
        unplacedParts: placement.unplaced.length,
        columns: placement.columns,
        rows: Math.max(...Array.from(rowsByColumn.values()), 0),
        wires: routed.wires.length,
        junctions: routed.junctions.length,
        labels: labels.length,
        powerSymbols: powerSymbols.length,
        crossings: routed.crossings,
        crossingsByNet: routed.crossingsByNet,
        bends: routed.bends,
        totalWireLength: routed.totalWireLength,
        maxColumnHeight: Math.max(...placement.parts.map((part) => part.y + part.symbol.height), 0),
        channelWidths,
        labelModeNets: routed.labelModeNets,
        labelModeReasons: routed.labelModeReasons ?? [],
        gridViolations,
        determinismHash: "",
    };
    const layout = {
        symbols,
        wires: routed.wires,
        junctions: routed.junctions,
        labels,
        powerSymbols,
        unplaced,
        texts,
        bbox: {
            minX,
            minY,
            maxX,
            maxY,
            width: maxX - minX,
            height: maxY - minY,
        },
        metrics,
    };
    layout.metrics.determinismHash = hashString(JSON.stringify({
        symbols: layout.symbols.map((symbol) => [symbol.partId, symbol.x, symbol.y, symbol.width, symbol.height]),
        wires: layout.wires.map((wire) => [wire.netId, wire.points]),
        junctions: layout.junctions.map((junction) => [junction.netId, junction.x, junction.y]),
        labels: layout.labels.map((label) => [label.id, label.x, label.y, label.text]),
    }));
    return layout;
}
function layoutToJson(layout) {
    return JSON.stringify(layout, null, 2);
}
function partInput(id, type, pins, extra = {}) {
    return { id, type, pins: pins, ...extra };
}

};
module.exports = __schematicRequire("./index");
});
