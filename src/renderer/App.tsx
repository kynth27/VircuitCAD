import React, { useEffect, useState, useRef } from "react";
import "./index.css";
import { applyStoredTheme } from "./store/themeStore";
import { CircuitCanvas } from "./canvas/CircuitCanvas";
import { CanvasToolbar } from "./ui/CanvasToolbar";
import { CodePanel } from "./ui/CodePanel";
import { LibraryManagerDialog } from "./ui/LibraryManagerDialog";
import { InspectorPanel } from "./ui/InspectorPanel";
import { NotificationCenter } from "./ui/NotificationCenter";
import { OnboardingTour } from "./ui/OnboardingTour";
import { Icon } from "./ui/Icon";
import { useThemeStore } from "./store/themeStore";
import { useViewportStore } from "./store/viewportStore";
import { useSimStore } from "./store/simStore";
import { useSketchStore } from "./store/sketchStore";
import { useProjectStore } from "./store/projectStore";
import { useCircuitStore } from "./store/circuitStore";
import { allDefinitions } from "./parts/definitions";

function App() {
  const [view, setView] = useState<"circuit" | "schematic">("circuit");
  const [codeOpen, setCodeOpen] = useState(false);
  const [showLibrary, setShowLibrary] = useState(false);
  const [librariesOpen, setLibrariesOpen] = useState(false);

  const { theme, toggle } = useThemeStore();
  const { start, stop, status, error: simError, errorStack: simErrorStack } = useSimStore();
  const { build, phase } = useSketchStore();
  const { newProject, saveProject, currentProjectName, isDirty } = useProjectStore();
  const { addPart } = useCircuitStore();

  const simulating = status === "running" || status === "preparing";
  const simLabel =
    status === "running"
      ? `simulating · ${useSimStore.getState().elapsedMs / 1e3}s`
      : status === "preparing"
        ? "building sketch…"
        : status === "error"
          ? "simulation error"
          : "not simulating";

  const doc = useCircuitStore.getState().document;
  const sceneCounts = `${doc.parts.length} part${doc.parts.length === 1 ? "" : "s"} · ${doc.wires.length} wire${doc.wires.length === 1 ? "" : "s"}`;

  useEffect(() => {
    applyStoredTheme();
  }, []);

  /**
   * VC-FILEOP-V2: the main process holds the window open while the user
   * decides what to do with unsaved work. It asks the renderer to save and
   * waits for the answer.
   */
  useEffect(() => {
    const api = (window as any).api;
    const stopSaveRequested =
      typeof api?.onSaveRequested === "function"
        ? api.onSaveRequested(async () => {
            try {
              const saved = await useProjectStore.getState().saveProject();
              await api.saveResult({ ok: saved !== null });
            } catch (error) {
              await api.saveResult({ ok: false });
            }
          })
        : () => {};
    return () => {
      if (typeof stopSaveRequested === "function") stopSaveRequested();
    };
  }, []);

  const handleNewProject = () => {
    newProject();
  };

  const handleSaveProject = async () => {
    await saveProject();
  };

  const handleSaveProjectAs = async () => {
    await saveProject();
  };

  const handleAddPart = (type: string) => {
    addPart(type, { x: 100, y: 100 });
  };

  const handleDragStart = (e: React.DragEvent, type: string) => {
    e.dataTransfer.setData("application/x-vircuitcad-part", type);
    e.dataTransfer.effectAllowed = "copy";
  };

  return (
    <div className="cb-shell" data-testid="app-shell">
      {/* Top bar */}
      <header className="cb-topbar">
        <div className="cb-topbar-section cb-topbar-brand">
          <button
            type="button"
            className="cb-brand-button"
            title="About VircuitCAD"
            onClick={() => {}}
          >
            <span className="cb-brand-mark">
              <span className="cb-brand-pin" />
            </span>
            <span className="cb-brand-name">VircuitCAD</span>
            <span className="cb-beta-badge">Beta</span>
          </button>
        </div>

        <label className="cb-title">
          <span className="cb-visually-hidden">Circuit name</span>
          <input
            className="cb-title-input"
            data-testid="project-title"
            value={currentProjectName ?? "untitled"}
            readOnly
            spellCheck={false}
          />
          {isDirty && (
            <span className="cb-dirty-dot" title="Unsaved changes" aria-hidden="true" />
          )}
        </label>

        <div className="cb-view-tabs" role="tablist" aria-label="Workspace view">
          <button
            type="button"
            role="tab"
            aria-selected={view === "circuit"}
            className={view === "circuit" ? "cb-tab is-active" : "cb-tab"}
            onClick={() => setView("circuit")}
            data-testid="view-circuit"
          >
            Circuit
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "schematic"}
            className={view === "schematic" ? "cb-tab is-active" : "cb-tab"}
            onClick={() => setView("schematic")}
            data-testid="view-schematic"
          >
            Schematic
          </button>
        </div>

        <span className="cb-topbar-spacer" />

        <div className="cb-topbar-actions">
          <button
            type="button"
            className="cb-button"
            data-testid="samples-toggle"
            title="Browse sample circuits"
            onClick={() => {}}
          >
            Samples
          </button>
          <button
            type="button"
            className="cb-button"
            data-testid="build-button"
            disabled={phase === "building"}
            title="Compile the sketch (Ctrl+B)"
            onClick={() => void build()}
          >
            {phase === "building" ? "Building…" : "Build"}
          </button>
          <button
            type="button"
            className={`cb-button ${codeOpen ? "is-pressed" : ""}`}
            data-testid="code-toggle"
            aria-pressed={codeOpen}
            title="Show or hide the code panel"
            onClick={() => setCodeOpen((current) => !current)}
          >
            Code
          </button>
          <button
            type="button"
            className="cb-icon-button"
            data-testid="shortcuts-toggle"
            aria-label="Keyboard shortcuts"
            title="Keyboard shortcuts (?)"
            onClick={() => {}}
          >
            <Icon name="keyboard" />
          </button>
          <button
            type="button"
            className="cb-icon-button"
            data-testid="theme-toggle"
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            onClick={() => toggle()}
          >
            <Icon name={theme === "dark" ? "sun" : "moon"} />
          </button>
          <div className="cb-sim-cluster">
            <button
              type="button"
              className={`cb-run-button ${simulating ? "is-running" : ""}`}
              data-testid="sim-button"
              disabled={status === "preparing" || phase !== "succeeded"}
              title={simulating ? "Stop the simulation" : "Compile (if needed) and run the circuit"}
              onClick={() => (status === "running" ? stop() : start())}
            >
              <span className="cb-run-icon" aria-hidden="true" />
              {simulating ? "Stop" : "Start simulation"}
            </button>
            <span className="cb-sim-status" data-testid="sim-status">
              {simLabel}
            </span>
          </div>
          <button
            type="button"
            className="cb-button"
            title="Install and remove code libraries"
            data-testid="library-manager-open"
            onClick={() => setLibrariesOpen(true)}
          >
            <Icon name="library" /> Libraries
          </button>
        </div>
      </header>

      {/* Workspace */}
      <div className="cb-workspace" data-testid="workspace">
        <div className="cb-stage" data-testid="circuit-stage">
          {view === "circuit" ? (
            <>
              <CircuitCanvas />
              <CanvasToolbar />
              <InspectorPanel />
            </>
          ) : (
            <div className="cb-schematic">
              <div className="cb-schematic-header">
                <span className="cb-schematic-title">Schematic</span>
                <span className="cb-schematic-hint">Auto-layout coming in the next update.</span>
              </div>
              <div className="cb-schematic-canvas" />
            </div>
          )}
        </div>
        <PartsPanel onAddPart={handleAddPart} onDragStart={handleDragStart} />
      </div>

      {/* Status bar */}
      <footer className="cb-statusbar" data-testid="statusbar">
        <span className="cb-status-item" data-testid="project-status">
          {currentProjectName ?? "untitled"}{isDirty ? " · unsaved changes" : ""}
        </span>
        <span className="cb-status-item" data-testid="scene-counts">
          {sceneCounts}
        </span>
        <span className="cb-status-item" data-testid="sim-readout">
          Sim: {status === "running" ? `running · ${useSimStore.getState().elapsedMs / 1e3}s` : status === "idle" ? "stopped" : "idle"}
        </span>
        <span className="cb-status-spacer" />
        <span className="cb-status-item" data-testid="toolchain-status">
          Toolchain: ready
        </span>
      </footer>

      {/* Code panel overlay */}
      {codeOpen && (
        <div className="cb-code-panel" data-testid="code-panel">
          <div className="cb-code-header">
            <h2 className="cb-panel-title">Sketch</h2>
            <div className="cb-segmented">
              <button className="cb-segment is-active">Editor</button>
              <button className="cb-segment">Build</button>
            </div>
          </div>
          <div className="cb-code-actions">
            <button
              className="cb-button"
              disabled={phase === "building"}
              data-testid="build-button"
              onClick={() => void build()}
            >
              {phase === "building" ? "Building…" : "Build"}
            </button>
            <button
              className="cb-button"
              disabled={phase !== "succeeded"}
              data-testid="sim-button"
              onClick={() => (status === "running" ? stop() : start())}
            >
              {status === "running" ? "Stop" : "Simulate"}
            </button>
            <button
              className="cb-button"
              data-testid="library-manager-open"
              onClick={() => setLibrariesOpen(true)}
            >
              Libraries
            </button>
          </div>
          <div className="cb-code-body">
            <CodePanel />
          </div>
        </div>
      )}

      {/* Overlays */}
      <NotificationCenter />
      <OnboardingTour />
      <LibraryManagerDialog open={librariesOpen} onClose={() => setLibrariesOpen(false)} />
    </div>
  );
}

// Parts Panel
const CATEGORY_ORDER = ["boards", "outputs", "inputs", "passives"];
const CATEGORY_LABELS: Record<string, string> = {
  boards: "Boards",
  outputs: "Outputs",
  inputs: "Inputs",
  passives: "Passives",
};

function PartsPanel({ onAddPart, onDragStart }: { onAddPart: (type: string, position: { x: number; y: number }) => void; onDragStart: (e: React.DragEvent, type: string) => void }) {
  const [section, setSection] = useState("all");
  const [query, setQuery] = useState("");

  const search = query.trim().toLowerCase();
  const visible = allDefinitions.filter((definition) => {
    if (search !== "") {
      return (
        definition.label.toLowerCase().includes(search) ||
        definition.type.toLowerCase().includes(search)
      );
    }
    return section === "all" || definition.category === section;
  });

  const handleClick = (definition: any) => {
    const { viewport, size } = useViewportStore.getState();
    const centre = {
      x: (size.width / 2 - viewport.offsetX) / viewport.scale,
      y: (size.height / 2 - viewport.offsetY) / viewport.scale,
    };
    const start = {
      x: centre.x - (definition.size?.width ?? 100) / 2,
      y: centre.y - (definition.size?.height ?? 100) / 2,
    };
    onAddPart(definition.type, start);
  };

  return (
    <aside className="cb-parts-panel" data-testid="part-drawer" aria-label="Parts">
      <header className="cb-parts-header">
        <select
          className="cb-section-select"
          aria-label="Part library"
          data-testid="parts-section"
          value={section}
          onChange={(event) => setSection(event.target.value)}
        >
          {["all", ...CATEGORY_ORDER].map((key) => (
            <option key={key} value={key}>
              {key === "all" ? "All parts" : CATEGORY_LABELS[key] ?? key}
            </option>
          ))}
        </select>
        <input
          className="cb-search"
          type="search"
          value={query}
          placeholder="Search parts"
          aria-label="Search parts"
          data-testid="parts-search"
          onChange={(event) => setQuery(event.target.value)}
        />
      </header>
      <div className="cb-parts-scroll">
        {CATEGORY_ORDER.map((category) => {
          const items = visible.filter((definition) => definition.category === category);
          if (items.length === 0) return null;
          return (
            <section key={category} className="cb-part-group">
              <h3 className="cb-part-group-title">{CATEGORY_LABELS[category] ?? category}</h3>
              <div className="cb-part-grid">
                {items.map((definition) => (
                  <button
                    key={definition.type}
                    type="button"
                    className="cb-part-card"
                    draggable
                    data-part-type={definition.type}
                    data-testid={`part-${definition.type}`}
                    title={`Drag onto the canvas, or click to place ${definition.label}`}
                    onDragStart={(event) => onDragStart(event, definition.type)}
                    onClick={() => handleClick(definition)}
                  >
                    <span className="cb-part-thumb" aria-hidden="true">
                      <span className="cb-part-art" />
                    </span>
                    <span className="cb-part-card-label">{definition.label}</span>
                  </button>
                ))}
              </div>
            </section>
          );
        })}
        {visible.length === 0 && (
          <p className="cb-placeholder">No parts match “{query}”.</p>
        )}
      </div>
    </aside>
  );
}

// Serial Panel
function SerialPanel() {
  return (
    <div data-testid="serial-monitor" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8, height: "100%" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Serial Monitor</h3>
        <select
          style={{ flex: 1, padding: "4px 8px", background: "#050d1a", border: "1px solid #1a3b5d", borderRadius: 4, color: "#e8e8e8" }}
          defaultValue="9600"
        >
          <option value="9600">9600</option>
          <option value="19200">19200</option>
          <option value="38400">38400</option>
          <option value="57600">57600</option>
          <option value="115200">115200</option>
        </select>
      </div>
      <div style={{ flex: 1, background: "#050d1a", border: "1px solid #1a3b5d", borderRadius: 4, overflow: "auto", fontFamily: "monospace", fontSize: 12, padding: 8 }}>
        <div style={{ color: "#8b95a5", fontStyle: "italic" }}>Waiting for serial data...</div>
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <input type="text" placeholder="Send message..." style={{ flex: 1, padding: "8px 12px", background: "#050d1a", border: "1px solid #1a3b5d", borderRadius: 4, color: "#e8e8e8" }} />
        <button style={primaryButtonStyle}>Send</button>
      </div>
    </div>
  );
}

// Resize Handle
function ResizeHandle({
  direction,
  position,
  onChange,
  right = false,
  bottom = false,
}: {
  direction: "vertical" | "horizontal";
  position: number;
  onChange: (pos: number) => void;
  right?: boolean;
  bottom?: boolean;
}) {
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!dragging) return;
    const move = (e: MouseEvent) => {
      if (direction === "vertical") {
        if (right) onChange(window.innerWidth - e.clientX);
        else onChange(e.clientX);
      } else {
        if (bottom) onChange(window.innerHeight - e.clientY);
        else onChange(e.clientY);
      }
    };
    const up = () => setDragging(false);
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
    return () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
  }, [dragging, direction, right, bottom, onChange]);

  return (
    <div
      style={{
        position: "absolute",
        [direction === "vertical" ? (right ? "right" : "left") : "left"]: 0,
        [direction === "horizontal" ? (bottom ? "bottom" : "top") : "top"]: position,
        width: direction === "vertical" ? 4 : "100%",
        height: direction === "horizontal" ? 4 : "100%",
        background: "transparent",
        cursor: direction === "vertical" ? "ew-resize" : "ns-resize",
        zIndex: 50,
      }}
      onMouseDown={() => setDragging(true)}
    >
      <div
        style={{
          width: direction === "vertical" ? 4 : "100%",
          height: direction === "horizontal" ? 4 : "100%",
          background: "#1a3b5d",
          opacity: 0.5,
        }}
      />
    </div>
  );
}

const tabStyle: React.CSSProperties = {
  flex: 1,
  padding: "8px 12px",
  background: "transparent",
  border: "none",
  color: "#8b95a5",
  fontSize: 12,
  fontWeight: 500,
  cursor: "pointer",
  transition: "all 0.15s",
  borderBottom: "2px solid transparent",
};

const partButtonStyle: React.CSSProperties = {
  background: "transparent",
  border: "1px solid #1a3b5d",
  color: "#e8e8e8",
  padding: "8px 12px",
  borderRadius: 4,
  cursor: "pointer",
  fontSize: 12,
  textAlign: "left",
  width: "100%",
  transition: "all 0.15s",
};

const iconButtonStyle: React.CSSProperties = {
  background: "transparent",
  border: "1px solid #1a3b5d",
  color: "#e8e8e8",
  padding: "6px 10px",
  borderRadius: 4,
  cursor: "pointer",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  transition: "all 0.15s",
};

const primaryButtonStyle: React.CSSProperties = {
  background: "#007bff",
  border: "none",
  color: "white",
  padding: "6px 12px",
  borderRadius: 4,
  cursor: "pointer",
  fontSize: 12,
  fontWeight: 500,
  display: "flex",
  alignItems: "center",
  gap: 4,
};

export default App;