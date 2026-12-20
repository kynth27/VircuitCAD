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
import { SchematicView } from "./canvas/SchematicView";
import { useThemeStore } from "./store/themeStore";
import { useViewportStore } from "./store/viewportStore";
import { useSimStore } from "./store/simStore";
import { useSketchStore } from "./store/sketchStore";
import { useProjectStore } from "./store/projectStore";
import { useCircuitStore, buildNetlist } from "./store/circuitStore";
import { useSerialStore } from "./store/serialStore";
import { allDefinitions } from "./parts/definitions";
import { AboutDialog } from "./ui/AboutDialog";
import { ShortcutHelp } from "./ui/ShortcutHelp";
import { StarterModal } from "./ui/StarterModal";
import { FileMenu } from "./ui/FileMenu";
import { DamageControls } from "./ui/DamageControls";

function BuildOutputPanel() {
  const { phase, diagnostics, durationMs, buildError } = useSketchStore();
  return (
    <div style={{ fontSize: 12, fontFamily: "var(--cb-font-mono, monospace)" }}>
      <div style={{ marginBottom: 8 }}>Status: {phase}{durationMs != null ? ` (${durationMs} ms)` : ""}</div>
      {buildError && <div style={{ color: "#e5484d", marginBottom: 8 }}>{buildError}</div>}
      {diagnostics.length === 0 ? <div style={{ opacity: 0.7 }}>No diagnostics.</div> : diagnostics.map((d, i) => (
        <div key={i} style={{ color: d.severity === "error" ? "#e5484d" : d.severity === "warning" ? "#e2b93b" : "#8b95a5", marginBottom: 4 }}>
          [{d.severity}] {d.line != null ? `line ${d.line}: ` : ""}{d.message}
        </div>
      ))}
    </div>
  );
}

function SerialPanel() {
  const { buffer, clear } = useSerialStore();
  return (
    <div>
      <div style={{ padding: 8, maxHeight: 180, overflow: "auto", fontSize: 12, fontFamily: "var(--cb-font-mono, monospace)", whiteSpace: "pre-wrap" }}>
        {buffer.lines.length === 0 ? <span style={{ opacity: 0.7 }}>No serial output yet.</span> : buffer.lines.map((l, i) => <div key={i}>{l.text}</div>)}
      </div>
      <div style={{ padding: 8, borderTop: "1px solid var(--cb-border,#2a3a52)", display:"flex", justifyContent:"flex-end" }}>
        <button className="cb-button" onClick={clear}>Clear</button>
      </div>
    </div>
  );
}

async function exportCanvasPng() {
  const api = (window as any).api;
  const stage = (window as any).__VIRCUIT_STAGE__;
  const dataUrl = typeof stage?.toDataURL === "function"
    ? stage.toDataURL({ pixelRatio: 2, mimeType: "image/png" })
    : null;
  if (!dataUrl) {
    // fallback: capture schematic svg if present
    const svg = document.querySelector('[data-testid="schematic-svg"]') as SVGSVGElement | null;
    if (!svg) return;
    const xml = new XMLSerializer().serializeToString(svg);
    const svgUrl = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
    const img = new Image();
    await new Promise<void>((resolve, reject) => { img.onload = () => resolve(); img.onerror = () => reject(); img.src = svgUrl; });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.ceil(img.width || 1200));
    canvas.height = Math.max(1, Math.ceil(img.height || 800));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(img,0,0);
    await api?.exportPng?.({ name: (useProjectStore.getState().currentProjectName ?? "circuit"), dataUrl: canvas.toDataURL("image/png"), path: null });
    return;
  }
  await api?.exportPng?.({ name: (useProjectStore.getState().currentProjectName ?? "circuit"), dataUrl, path: null });
}

async function exportSchematicPdf() {
  const api = (window as any).api;
  const svg = document.querySelector('[data-testid="schematic-svg"]') as SVGSVGElement | null;
  if (!svg) return;
  const xml = new XMLSerializer().serializeToString(svg);
  const svgUrl = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
  const img = new Image();
  await new Promise<void>((resolve, reject) => { img.onload = () => resolve(); img.onerror = () => reject(); img.src = svgUrl; });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(img.width || 1200));
  canvas.height = Math.max(1, Math.ceil(img.height || 800));
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(img,0,0);
  const pngDataUrl = canvas.toDataURL("image/png");
  // simple PDF via browser print-like jsPDF isn't bundled; save PNG fallback if no pdf API expects bytes differently
  // main expects base64 pdf data
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ orientation: canvas.width >= canvas.height ? "landscape" : "portrait", unit: "px", format: [canvas.width, canvas.height] });
  pdf.addImage(pngDataUrl, "PNG", 0, 0, canvas.width, canvas.height);
  const dataUri = pdf.output("datauristring");
  const base64 = dataUri.split(",")[1] ?? "";
  await api?.exportPdf?.({ name: (useProjectStore.getState().currentProjectName ?? "schematic"), data: base64, path: null });
}

/** Help dropdown: links to keyboard shortcuts and About / toolchain info. */
function HelpMenu({ onShowShortcuts, onShowAbout }: { onShowShortcuts: () => void; onShowAbout: () => void }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const run = (action: () => void) => {
    setOpen(false);
    action();
  };

  return (
    <div className="cb-menu-root" ref={rootRef}>
      <button
        type="button"
        className="cb-button"
        data-testid="help-menu-toggle"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        Help <Icon name="chevron" />
      </button>
      {open && (
        <div className="cb-menu" role="menu">
          <button
            type="button"
            role="menuitem"
            data-testid="help-shortcuts"
            onClick={() => run(onShowShortcuts)}
          >
            Keyboard shortcuts
          </button>
          <button
            type="button"
            role="menuitem"
            data-testid="help-about"
            onClick={() => run(onShowAbout)}
          >
            About VircuitCAD
          </button>
        </div>
      )}
    </div>
  );
}

function App() {
  const [view, setView] = useState<"circuit" | "schematic">("circuit");
  const [codeOpen, setCodeOpen] = useState(false);
  const [showLibrary, setShowLibrary] = useState(false);
  const [librariesOpen, setLibrariesOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [startersOpen, setStartersOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [showSerial, setShowSerial] = useState(false);
  const [showBuildOutput, setShowBuildOutput] = useState(false);

  const { theme, toggle } = useThemeStore();
  const { start, stop, status, error: simError, errorStack: simErrorStack } = useSimStore();
  const { build, phase } = useSketchStore();
  const toolchain = useSketchStore((state) => state.toolchain);
  const [electronVersion, setElectronVersion] = useState<string | null>(null);
  const { newProject, saveProject, saveProjectAs, openProject, currentProjectName, isDirty } = useProjectStore();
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
  const netCount = buildNetlist(doc).netCount;
  const sceneCounts = `${doc.parts.length} part${doc.parts.length === 1 ? "" : "s"} · ${doc.wires.length} wire${doc.wires.length === 1 ? "" : "s"} · ${netCount} net${netCount === 1 ? "" : "s"}`;

  useEffect(() => {
    applyStoredTheme();
  }, []);

  // Load startup file / OS-opened file / recovery prompt
  useEffect(() => {
    const api = (window as any).api;
    let cancelled = false;
    const applyOpened = async (opened: any) => {
      if (!opened || cancelled) return;
      if (opened.kind === "project" && opened.project) {
        openProject(opened.path, opened.project);
      } else if (opened.kind === "sketch" && typeof opened.text === "string") {
        useSketchStore.getState().setSource(opened.text);
      }
    };
    (async () => {
      try {
        const launch = await api?.takeLaunchFile?.();
        await applyOpened(launch);
      } catch {}
      try {
        const rec = await api?.takeRecovery?.();
        if (rec && rec.project && !cancelled) {
          // restore silently as unsaved recovered project
          useCircuitStore.getState().replaceDocument(rec.project.circuit ?? rec.project);
          if (rec.project.sketch) useSketchStore.getState().setSource(rec.project.sketch);
          useProjectStore.setState({ currentProjectPath: rec.originalPath ?? null, currentProjectName: rec.project?.name ?? "Recovered project", isDirty: true });
        }
      } catch {}
    })();
    const offOpened = typeof api?.onFileOpened === "function" ? api.onFileOpened((opened: any) => { void applyOpened(opened); }) : () => {};
    const offErr = typeof api?.onFileOpenError === "function" ? api.onFileOpenError((msg: string) => { console.error(msg); }) : () => {};
    return () => { cancelled = true; offOpened?.(); offErr?.(); };
  }, [openProject]);

  // Refresh toolchain status so the status bar readout is available.
  useEffect(() => {
    const api = (window as any).api;
    void useSketchStore.getState().refreshToolchain();
    if (typeof api?.electronVersion === "function") {
      const version = api.electronVersion();
      if (version) setElectronVersion(version);
    }
  }, []);

  // Keep the OS title bar in sync with the open project.
  useEffect(() => {
    document.title = `${currentProjectName ?? "untitled"} — CircuitCAD`;
  }, [currentProjectName]);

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
    await saveProjectAs();
  };

  const handleAddPart = (type: string) => {
    addPart(type, { x: 100, y: 100 });
  };

  const handleDragStart = (e: React.DragEvent, type: string) => {
    e.dataTransfer.setData("application/x-vircuitcad-part", type);
    e.dataTransfer.effectAllowed = "copy";
  };

  const handleLoadSample = async (fileName: string) => {
    const api = (window as any).api;
    const opened = await api.openSample({ name: fileName });
    if (opened && opened.kind === "project" && opened.project) {
      openProject(opened.path, opened.project);
    }
  };

  const handleAppendSample = async (fileName: string) => {
    const api = (window as any).api;
    const opened = await api.openSample({ name: fileName });
    if (opened && opened.kind === "project" && opened.project) {
      useCircuitStore.getState().appendDocument(opened.project);
    }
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
            onClick={() => setAboutOpen(true)}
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
          <FileMenu
            onShowTour={() => setTourOpen(true)}
            onShowShortcuts={() => setShortcutsOpen(true)}
            onShowSamples={() => setStartersOpen(true)}
            onShowAbout={() => setAboutOpen(true)}
            onExportPng={() => { void exportCanvasPng(); }}
            onExportPdf={() => { void exportSchematicPdf(); }}
            onToggleSerial={() => setShowSerial((v) => !v)}
            onToggleBuildOutput={() => setShowBuildOutput((v) => !v)}
          />
          <HelpMenu onShowShortcuts={() => setShortcutsOpen(true)} onShowAbout={() => setAboutOpen(true)} />
          <button
            type="button"
            className="cb-button"
            data-testid="samples-toggle"
            title="Browse sample circuits"
            onClick={() => setStartersOpen(true)}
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
            onClick={() => setShortcutsOpen(true)}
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
          <DamageControls />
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
            <SchematicView />
          )}
        </div>
        <PartsPanel onAddPart={handleAddPart} onDragStart={handleDragStart} />
      </div>

      {showBuildOutput && (
        <div style={{ position: "absolute", left: 12, right: 12, bottom: 44, zIndex: 50 }}>
          <div style={{ background: "var(--cb-surface,#111827)", border: "1px solid var(--cb-border,#2a3a52)", borderRadius: 8, maxHeight: 260, overflow: "auto" }}>
            <div style={{ padding: "8px 10px", display:"flex", justifyContent:"space-between", alignItems:"center", borderBottom:"1px solid var(--cb-border,#2a3a52)" }}>
              <strong style={{fontSize:12}}>Build output</strong>
              <button className="cb-button" onClick={() => setShowBuildOutput(false)}>Hide</button>
            </div>
            <div style={{ padding: 10 }}>
              <BuildOutputPanel />
            </div>
          </div>
        </div>
      )}
      {showSerial && (
        <div style={{ position: "absolute", right: 12, bottom: 44, width: 420, zIndex: 50 }}>
          <div style={{ background: "var(--cb-surface,#111827)", border: "1px solid var(--cb-border,#2a3a52)", borderRadius: 8, maxHeight: 260, overflow: "hidden" }}>
            <div style={{ padding: "8px 10px", display:"flex", justifyContent:"space-between", alignItems:"center", borderBottom:"1px solid var(--cb-border,#2a3a52)" }}>
              <strong style={{fontSize:12}}>Serial monitor</strong>
              <button className="cb-button" onClick={() => setShowSerial(false)}>Hide</button>
            </div>
            <SerialPanel />
          </div>
        </div>
      )}
      {/* Status bar */}
      <footer className="cb-statusbar" data-testid="statusbar">
        <span className="cb-status-item" data-testid="project-status">
          {currentProjectName ?? "untitled"}{isDirty ? " · unsaved changes" : ""}
        </span>
        <span className="cb-status-item" data-testid="scene-counts">
          {sceneCounts}
        </span>
        <span className="cb-status-item" data-testid="sim-readout">
          Sim: {status === "running" ? `running · ${useSimStore.getState().elapsedMs / 1e3}s` : "idle"}
        </span>
        <span className="cb-status-spacer" />
        <span className="cb-status-item" data-testid="toolchain-status">
          {toolchain?.available && toolchain.avrGcc && toolchain.arduinoCore
            ? `avr-g++.exe (GCC) ${toolchain.avrGcc} · Arduino core ${toolchain.arduinoCore}`
            : "Toolchain: not available"}
        </span>
        <span className="cb-status-item" data-testid="ipc-status">
          IPC ok · Electron {electronVersion ?? "—"}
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
      <OnboardingTour forceOpen={tourOpen} onClose={() => setTourOpen(false)} />
      <LibraryManagerDialog open={librariesOpen} onClose={() => setLibrariesOpen(false)} />
      {aboutOpen && <AboutDialog open={aboutOpen} onClose={() => setAboutOpen(false)} />}
      {shortcutsOpen && <ShortcutHelp onClose={() => setShortcutsOpen(false)} />}
      {startersOpen && (
        <StarterModal
          onClose={() => setStartersOpen(false)}
          onLoadSample={handleLoadSample}
          onAppendSample={handleAppendSample}
        />
      )}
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

export default App;
