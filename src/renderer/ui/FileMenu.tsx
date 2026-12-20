import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon.tsx";
import { useProjectStore } from "../store/projectStore.js";

export interface FileMenuProps {
  onShowTour: () => void;
  onShowShortcuts: () => void;
  onShowSamples: () => void;
  onShowAbout: () => void;
  onExportPng?: () => void;
  onExportPdf?: () => void;
  onToggleSerial?: () => void;
  onToggleBuildOutput?: () => void;
}

export function FileMenu({ onShowTour, onShowShortcuts, onShowSamples, onShowAbout, onExportPng, onExportPdf, onToggleSerial, onToggleBuildOutput }: FileMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const api = (window as any).api;
  const { newProject, saveProject, saveProjectAs, recentFiles, loadRecent, openRecent, currentProjectPath, isDirty } = useProjectStore();

  useEffect(() => {
    if (!open) return;
    void loadRecent();
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current !== null && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const run = (action: () => void) => {
    setOpen(false);
    action();
  };

  return (
    <div className="cb-menu-root" ref={rootRef}>
      <button
        type="button"
        className="cb-button"
        data-testid="file-menu-toggle"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        File <Icon name="chevron" />
      </button>
      {open && (
        <div className="cb-menu" role="menu">
          <button
            type="button"
            role="menuitem"
            data-testid="file-new"
            onClick={() => run(newProject)}
          >
            New circuit
          </button>
          <button
            type="button"
            role="menuitem"
            data-testid="file-open"
            onClick={() => run(async () => {
              if (!api.openFile) return;
              const opened = await api.openFile();
              if (opened && opened.kind === "project" && opened.project) {
                useProjectStore.getState().openProject(opened.path, opened.project);
              } else if (opened && opened.kind === "sketch" && typeof opened.text === "string") {
                const { useSketchStore } = await import("../store/sketchStore.js");
                useSketchStore.getState().setSource(opened.text);
                useProjectStore.setState({ currentProjectPath: opened.path ?? null, currentProjectName: (opened.path ?? "sketch").split("/").pop() ?? "sketch", isDirty: false });
              }
            })}
          >
            Open…
          </button>
          <button
            type="button"
            role="menuitem"
            data-testid="file-samples"
            onClick={() => run(onShowSamples)}
          >
            Sample circuit library
          </button>
          <div className="cb-menu-separator" />
          <button
            type="button"
            role="menuitem"
            data-testid="file-save"
            onClick={() => run(saveProject)}
          >
            Save
          </button>
          <button
            type="button"
            role="menuitem"
            data-testid="file-save-as"
            onClick={() => run(saveProjectAs)}
          >
            Save As… (Ctrl+Shift+S)
          </button>
          <button
            type="button"
            role="menuitem"
            data-testid="file-revert"
            disabled={currentProjectPath === null || !isDirty}
            title={currentProjectPath === null ? "This project has never been saved" : "Load the file from disk again"}
            onClick={() => run(async () => {
              const { currentProjectPath } = useProjectStore.getState();
              if (!currentProjectPath) return;
              const api = (window as any).api;
              const opened = await api.openPath?.({ path: currentProjectPath });
              if (opened && opened.kind === "project" && opened.project) {
                useProjectStore.getState().openProject(opened.path, opened.project);
              }
            })}
          >
            Revert to saved
          </button>
          {recentFiles.length > 0 && (
            <div className="cb-menu-submenu" role="group" aria-label="Recent files">
              {recentFiles.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  role="menuitem"
                  className="cb-menu-submenu-item"
                  data-testid={`file-recent-${entry.id}`}
                  title={entry.path}
                  onClick={() => run(() => void openRecent(entry.id))}
                >
                  {entry.label}
                </button>
              ))}
            </div>
          )}
          <div className="cb-menu-separator" />
          <button
            type="button"
            role="menuitem"
            data-testid="export-sketch"
            onClick={() => run(async () => {
              const api = (window as any).api;
              const { useSketchStore } = await import("../store/sketchStore.js");
              await api?.exportSketch?.({ sketch: useSketchStore.getState().source, path: null });
            })}
          >
            Export sketch (.ino)
          </button>
          <button
            type="button"
            role="menuitem"
            data-testid="export-hex"
            onClick={() => run(async () => {
              const api = (window as any).api;
              const { useSketchStore } = await import("../store/sketchStore.js");
              const hex = useSketchStore.getState().hex;
              if (!hex) return;
              await api?.exportHex?.({ hex, path: null });
            })}
          >
            Export program (.hex)
          </button>
          <div className="cb-menu-separator" />
          <button
            type="button"
            role="menuitem"
            data-testid="export-png"
            onClick={() => run(() => onExportPng?.())}
          >
            Export view as PNG…
          </button>
          <button
            type="button"
            role="menuitem"
            data-testid="export-pdf"
            onClick={() => run(() => onExportPdf?.())}
          >
            Save schematic as PDF…
          </button>
          <div className="cb-menu-separator" />
          <button type="button" role="menuitem" data-testid="toggle-serial" onClick={() => run(() => onToggleSerial?.())}>
            Serial monitor
          </button>
          <button type="button" role="menuitem" data-testid="toggle-build-output" onClick={() => run(() => onToggleBuildOutput?.())}>
            Build output
          </button>
          <div className="cb-menu-separator" />
          <button
            type="button"
            role="menuitem"
            data-testid="show-tour"
            onClick={() => run(onShowTour)}
          >
            Show tour
          </button>
          <button
            type="button"
            role="menuitem"
            data-testid="menu-shortcuts"
            onClick={() => run(onShowShortcuts)}
          >
            Keyboard shortcuts
          </button>
          <button
            type="button"
            role="menuitem"
            data-testid="menu-about"
            onClick={() => run(onShowAbout)}
          >
            About VircuitCAD
          </button>
        </div>
      )}
    </div>
  );
}
