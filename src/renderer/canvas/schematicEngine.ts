import { useCircuitStore } from "../store/circuitStore.js";
import { useThemeStore } from "../store/themeStore.js";
import { buildNetlist, pinKey, referenceDesignators, partValue } from "../store/circuitStore.js";
import { definitionOf } from "../parts/definitions.js";

/** Helpers the schematic engine needs from the app. */
export function schematicEngineHelpers() {
  return {
    buildNetlist: (document: any) => buildNetlist(document),
    definitionOf: (type: string) => definitionOf(type),
    referenceDesignators: (document: any) => referenceDesignators(document),
    partValue: (part: any) => partValue(part),
  };
}

/** Build the schematic engine theme from CSS custom properties. */
export function schematicEngineTheme(dark: boolean): any {
  const engine = (globalThis as any).SchematicNew;
  if (!engine) return null;
  return engine.buildEngineTheme(dark, (name: string) => {
    try {
      return globalThis.document.documentElement
        .getComputedStyle(globalThis.document.documentElement)
        .getPropertyValue(name);
    } catch {
      return null;
    }
  });
}

/** Convert a circuit document into a schematic engine view. */
export function schematicEngineView(document: any, dark: boolean): any {
  const engine = (globalThis as any).SchematicNew;
  if (!engine) return null;
  const input = engine.buildEngineInput(document, schematicEngineHelpers());
  const layout = engine.layoutSchematic(input);
  const svg = engine.renderSchematicSvg(layout, { theme: schematicEngineTheme(dark) });
  const view = engine.parseEngineSvg(svg);
  const netIds = new Set<string>();
  for (const symbol of layout.symbols) {
    for (const pin of symbol.pins) {
      const pinNet = (pin as any).net;
      if (pinNet === null || pinNet === void 0) continue;
      netIds.add(String(pinNet));
    }
  }
  const labelledNets = (layout.metrics as any)?.labelModeNets ?? [];
  return {
    inner: view.inner,
    viewBox: view.viewBox,
    width: view.width,
    height: view.height,
    parts: layout.symbols.length,
    wires: layout.wires.length,
    labels: layout.labels.length,
    crossings: (layout.metrics as any)?.crossings ?? 0,
    nets: netIds.size,
    wired: Math.max(netIds.size - labelledNets.length, 0),
    labelled: labelledNets.length,
  };
}
