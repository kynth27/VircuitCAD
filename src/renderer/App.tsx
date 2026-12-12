import React, { useEffect, useState, useRef } from "react";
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
import { allDefinitions, categories } from "./parts/definitions";

function App() {
  const [layout, setLayout] = useState<{ leftWidth: number; rightWidth: number; bottomHeight: number }>({
    leftWidth: 280,
    rightWidth: 320,
    bottomHeight: 200,
  });
  const [activeRightTab, setActiveRightTab] = useState<"inspect" | "library" | "serial">("inspect");
  const [showLibrary, setShowLibrary] = useState(false);
  const [librariesOpen, setLibrariesOpen] = useState(false);

  const { theme, toggle } = useThemeStore();
  const { start, stop, status, error: simError, errorStack: simErrorStack } = useSimStore();
  const { build, phase } = useSketchStore();
  const { newProject, saveProject, currentProjectName } = useProjectStore();
  const { addPart } = useCircuitStore();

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
    <div style={{ height: "100vh", width: "100vw", display: "flex", flexDirection: "column", background: "#050d1a" }}>
      {/* Top Bar */}
      <header
        style={{
          height: 44,
          background: "#0d1a2e",
          borderBottom: "1px solid #1a3b5d",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 16px",
          zIndex: 100,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <Icon name="wave" style={{ color: "#ffc928" }} />
          <span style={{ fontWeight: 600, fontSize: 16 }}>VircuitCAD</span>
          {currentProjectName && (
            <span style={{ fontSize: 12, color: "#8b95a5", background: "rgba(255,201,40,0.1)", padding: "2px 8px", borderRadius: 4 }}>
              {currentProjectName}
            </span>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button onClick={handleNewProject} title="New Project (Ctrl+N)" data-testid="file-new" style={iconButtonStyle}>
            <Icon name="file" />
          </button>
          <button onClick={handleSaveProject} title="Save (Ctrl+S)" data-testid="file-save" style={iconButtonStyle}>
            <Icon name="save" />
          </button>
          <button onClick={handleSaveProjectAs} title="Save As" data-testid="file-save-as" style={iconButtonStyle}>
            <Icon name="export" />
          </button>
          <div style={{ width: 1, height: 20, background: "#1a3b5d" }} />
          <button onClick={() => toggle()} title="Toggle Theme" data-testid="theme-toggle" style={iconButtonStyle}>
            <Icon name={theme === "dark" ? "sun" : "moon"} />
          </button>
          <button onClick={() => {}} title="Settings" style={iconButtonStyle}>
            <Icon name="settings" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
        {/* Top split: Canvas (left) | Code/Inspector (right) */}
        <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>
          {/* Left: Canvas + Parts Panel */}
          <div
            data-testid="part-drawer"
            style={{
              width: layout.leftWidth,
              minWidth: 240,
              maxWidth: 400,
              display: "flex",
              flexDirection: "column",
              background: "#0d1a2e",
              borderRight: "1px solid #1a3b5d",
            }}
          >
            {/* Parts Panel Tabs */}
            <div style={{ display: "flex", borderBottom: "1px solid #1a3b5d" }}>
              <button
                onClick={() => setShowLibrary(false)}
                style={{
                  ...tabStyle,
                  background: showLibrary ? "transparent" : "rgba(255,201,40,0.1)",
                  color: showLibrary ? "#8b95a5" : "#ffc928",
                  borderBottom: showLibrary ? "none" : "2px solid #ffc928",
                }}
              >
                Parts
              </button>
              <button
                onClick={() => setShowLibrary(true)}
                style={{
                  ...tabStyle,
                  background: showLibrary ? "rgba(255,201,40,0.1)" : "transparent",
                  color: showLibrary ? "#ffc928" : "#8b95a5",
                  borderBottom: showLibrary ? "2px solid #ffc928" : "none",
                }}
              >
                Library
              </button>
            </div>

            {/* Parts Panel Content */}
            <div style={{ flex: 1, overflow: "auto", padding: 8 }}>
              {showLibrary ? (
                <LibraryPanel onAddPart={handleAddPart} onDragStart={handleDragStart} />
              ) : (
                <PartsPanel onAddPart={handleAddPart} onDragStart={handleDragStart} />
              )}
            </div>
          </div>

          {/* Canvas */}
          <div style={{ flex: 1, position: "relative", minWidth: 0 }}>
            <div style={{ height: "100%", width: "100%" }}>
              <CircuitCanvas />
              <CanvasToolbar />
            </div>
          </div>

          {/* Right Panel: Inspector / Serial / Library */}
          <div
            data-testid="serial-drawer"
            style={{
              width: layout.rightWidth,
              minWidth: 280,
              maxWidth: 450,
              display: "flex",
              flexDirection: "column",
              background: "#0d1a2e",
              borderLeft: "1px solid #1a3b5d",
            }}
          >
            <div style={{ display: "flex", borderBottom: "1px solid #1a3b5d" }}>
              {["inspect", "library", "serial"].map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveRightTab(tab as any)}
                  style={{
                    ...tabStyle,
                    background: activeRightTab === tab ? "rgba(255,201,40,0.1)" : "transparent",
                    color: activeRightTab === tab ? "#ffc928" : "#8b95a5",
                    borderBottom: activeRightTab === tab ? "2px solid #ffc928" : "none",
                  }}
                >
                  {tab === "inspect" && <> <Icon name="note" style={{ marginRight: 4 }} /> Inspect </>}
                  {tab === "library" && <> <Icon name="library" style={{ marginRight: 4 }} /> Library </>}
                  {tab === "serial" && <> <Icon name="terminal" style={{ marginRight: 4 }} /> Serial </>}
                </button>
              ))}
            </div>
            <div style={{ flex: 1, overflow: "auto" }}>
              {activeRightTab === "inspect" && <InspectorPanel />}
              {activeRightTab === "library" && <LibraryPanel onAddPart={handleAddPart} onDragStart={handleDragStart} />}
              {activeRightTab === "serial" && <SerialPanel />}
            </div>
          </div>
        </div>

        {/* Bottom: Code Panel */}
        <div
          data-testid="code-panel"
          style={{
            height: layout.bottomHeight,
            minHeight: 120,
            maxHeight: "60%",
            background: "#0d1a2e",
            borderTop: "1px solid #1a3b5d",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 12px", borderBottom: "1px solid #1a3b5d" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontWeight: 600, fontSize: 13 }}>Sketch</span>
              <span
                data-testid="build-status"
                style={{
                  fontSize: 11,
                  padding: "2px 6px",
                  borderRadius: 3,
                  background: phase === "building" ? "rgba(255,201,40,0.2)" : phase === "succeeded" ? "rgba(70,167,88,0.2)" : phase === "failed" ? "rgba(229,72,77,0.2)" : "transparent",
                  color: phase === "building" ? "#ffc928" : phase === "succeeded" ? "#46a758" : phase === "failed" ? "#e5484d" : "#8b95a5",
                }}
              >
                {phase === "building" ? "Building..." : phase === "succeeded" ? "Success" : phase === "failed" ? "Failed" : "Ready"}
              </span>
            </div>
            <div style={{ display: "flex", gap: 4 }}>
              <button onClick={build} disabled={phase === "building"} data-testid="build-button" style={primaryButtonStyle}>
                <Icon name={phase === "building" ? "pause" : "play"} /> Build
              </button>
              <button
                onClick={status === "running" ? stop : start}
                disabled={phase !== "succeeded"}
                data-testid="sim-button"
                data-sim-status={status}
                data-sim-error={simError ?? ""}
                data-sim-stack={simErrorStack ?? ""}
                style={primaryButtonStyle}
              >
                <Icon name={status === "running" ? "stop" : "play"} /> {status === "running" ? "Stop" : "Simulate"}
              </button>
              <button
                onClick={() => setLibrariesOpen(true)}
                title="Install and remove code libraries"
                data-testid="library-manager-open"
                style={primaryButtonStyle}
              >
                <Icon name="library" /> Libraries
              </button>
            </div>
          </div>
          <CodePanel />
        </div>
      </div>

      {/* Resize Handles */}
      <ResizeHandle
        direction="vertical"
        position={layout.leftWidth}
        onChange={(pos) => setLayout((l) => ({ ...l, leftWidth: pos }))}
      />
      <ResizeHandle
        direction="vertical"
        position={layout.rightWidth}
        right={true}
        onChange={(pos) => setLayout((l) => ({ ...l, rightWidth: pos }))}
      />
      <ResizeHandle
        direction="horizontal"
        position={layout.bottomHeight}
        bottom={true}
        onChange={(pos) => setLayout((l) => ({ ...l, bottomHeight: pos }))}
      />

      {/* Overlays */}
      <NotificationCenter />
      <OnboardingTour />
      <LibraryManagerDialog
        open={librariesOpen}
        onClose={() => setLibrariesOpen(false)}
      />
    </div>
  );
}

// Parts Panel
function PartsPanel({ onAddPart, onDragStart }: { onAddPart: (type: string) => void; onDragStart: (e: React.DragEvent, type: string) => void }) {
  const [search, setSearch] = useState("");

  const filteredDefinitions = allDefinitions.filter((def) =>
    def.label.toLowerCase().includes(search.toLowerCase()) ||
    def.type.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div>
      <input
        type="text"
        placeholder="Search parts..."
        data-testid="parts-search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        style={{
          width: "100%",
          padding: "8px 12px",
          marginBottom: 8,
          background: "#050d1a",
          border: "1px solid #1a3b5d",
          borderRadius: 4,
          color: "#e8e8e8",
          fontSize: 13,
        }}
      />
      {categories.map((cat) => {
        const parts = filteredDefinitions.filter((d) => d.category === cat.id);
        if (parts.length === 0) return null;
        return (
          <div key={cat.id} style={{ marginBottom: 16 }}>
            <h4 style={{ margin: "0 0 8px", fontSize: 11, fontWeight: 600, color: "#8b95a5", textTransform: "uppercase" }}>
              {cat.label}
            </h4>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {parts.map((def) => (
                <button
                  key={def.type}
                  onClick={() => onAddPart(def.type)}
                  onDragStart={(e) => onDragStart(e, def.type)}
                  draggable
                  style={{
                    ...partButtonStyle,
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "8px 10px",
                    justifyContent: "flex-start",
                  }}
                >
                  <span style={{ fontSize: 13, color: "#e8e8e8" }}>{def.label}</span>
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Library Panel
function LibraryPanel({ onAddPart, onDragStart }: { onAddPart: (type: string) => void; onDragStart: (e: React.DragEvent, type: string) => void }) {
  const [search, setSearch] = useState("");

  const filteredDefinitions = allDefinitions.filter((def) =>
    def.label.toLowerCase().includes(search.toLowerCase()) ||
    def.type.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div>
      <input
        type="text"
        placeholder="Search library..."
        data-testid="library-search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        style={{
          width: "100%",
          padding: "8px 12px",
          marginBottom: 8,
          background: "#050d1a",
          border: "1px solid #1a3b5d",
          borderRadius: 4,
          color: "#e8e8e8",
          fontSize: 13,
        }}
      />
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {filteredDefinitions.map((def) => (
          <button
            key={def.type}
            onClick={() => onAddPart(def.type)}
            onDragStart={(e) => onDragStart(e, def.type)}
            draggable
            style={{
              ...partButtonStyle,
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "8px 10px",
              justifyContent: "flex-start",
            }}
          >
            <span style={{ fontSize: 13, color: "#e8e8e8" }}>{def.label}</span>
            <span style={{ fontSize: 10, color: "#8b95a5", textTransform: "uppercase" }}>{def.category}</span>
          </button>
        ))}
      </div>
    </div>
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