import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon.tsx";

export interface FileMenuProps {
  onShowTour: () => void;
  onShowShortcuts: () => void;
  onShowSamples: () => void;
}

export function FileMenu({ onShowTour, onShowShortcuts, onShowSamples }: FileMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const api = (window as any).api;

  useEffect(() => {
    if (!open) return;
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
            onClick={() => run(() => api.newProject ? api.newProject() : null)}
          >
            New circuit
          </button>
          <button
            type="button"
            role="menuitem"
            data-testid="file-open"
            onClick={() => run(() => api.openFile ? api.openFile() : null)}
          >
            Open…
          </button>
          <button
            type="button"
            role="menuitem"
            data-testid="file-samples"
            onClick={() => run(onShowSamples)}
          >
            Sample circuits…
          </button>
          <div className="cb-menu-separator" />
          <button
            type="button"
            role="menuitem"
            data-testid="file-save"
            onClick={() => run(() => api.saveProject ? api.saveProject({ project: null, path: null }) : null)}
          >
            Save
          </button>
          <button
            type="button"
            role="menuitem"
            data-testid="file-save-as"
            onClick={() => run(() => api.saveProject ? api.saveProject({ project: null, path: null }) : null)}
          >
            Save As… (Ctrl+Shift+S)
          </button>
          <button
            type="button"
            role="menuitem"
            data-testid="file-revert"
            disabled
          >
            Revert
          </button>
          <div className="cb-menu-separator" />
          <button
            type="button"
            role="menuitem"
            data-testid="file-menu-tour"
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
            onClick={() => run(() => {})}
          >
            About VircuitCAD
          </button>
        </div>
      )}
    </div>
  );
}
