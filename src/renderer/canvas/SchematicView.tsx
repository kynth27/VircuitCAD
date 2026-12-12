import { useMemo, useRef, useEffect } from "react";
import { useCircuitStore } from "../store/circuitStore.js";
import { useThemeStore } from "../store/themeStore.js";
import { schematicEngineView } from "./schematicEngine.js";

export function SchematicView() {
  const document = useCircuitStore((state) => state.document);
  const dark = useThemeStore((state) => state.theme === "dark");
  const svgRef = useRef<SVGSVGElement | null>(null);
  const engineView = useMemo(() => schematicEngineView(document, dark), [document, dark]);
  const preparing = engineView === null;
  const empty = engineView !== null && engineView.parts === 0;
  const drawWidth = engineView ? engineView.width : 0;
  const drawHeight = engineView ? engineView.height : 0;

  const summary = engineView === null
    ? "Preparing schematic…"
    : `Read-only · ${engineView.parts} ${engineView.parts === 1 ? "part" : "parts"} · ${engineView.nets} ${engineView.nets === 1 ? "net" : "nets"} · ${engineView.wired} wired · ${engineView.labelled} by label · ${engineView.crossings} ${engineView.crossings === 1 ? "crossing" : "crossings"}`;

  return (
    <section className="cb-schematic" data-testid="schematic-view" aria-label="Schematic">
      <header className="cb-schematic-header">
        <span className="cb-schematic-title">Schematic</span>
        <span className="cb-schematic-hint" aria-live="polite">
          {summary}
        </span>
      </header>
      {empty ? (
        <div className="cb-schematic-empty">
          <div className="cb-placeholder-card">
            <h2>No schematic yet</h2>
            <p>
              Place a component next to the breadboard and its connections will
              be drawn here. The breadboard itself is left out, because it is not
              a schematic symbol.
            </p>
          </div>
        </div>
      ) : (
        <div className="cb-schematic-canvas" aria-busy={preparing}>
          {engineView !== null && (
            <svg
              ref={svgRef}
              key="netlist"
              className="cb-schematic-svg"
              viewBox={engineView.viewBox}
              role="img"
              aria-label="Schematic of the current circuit"
              data-testid="schematic-svg"
              data-schematic-mode="netlist"
              data-schematic-paper="none"
              preserveAspectRatio="xMidYMid meet"
              dangerouslySetInnerHTML={{ __html: engineView.inner }}
            />
          )}
          {preparing && (
            <div className="cb-sch-loading" role="status" aria-live="polite">
              <span className="cb-sch-spinner" aria-hidden="true" />
              <span>Preparing schematic…</span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
