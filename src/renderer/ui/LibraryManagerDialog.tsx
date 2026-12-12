import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNotificationStore } from "../store/notificationStore.js";
import { Icon } from "./Icon.tsx";

export interface ManagedLibrary {
  name: string;
  version: string | null;
  author: string | null;
  description: string | null;
  folder: string;
  origin: "user" | "project" | "toolchain";
  builtIn: boolean;
}

export interface LibraryManagerDialogProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Library manager. Lists the installed libraries and lets the user add or
 * remove them; the file system work happens in the main process.
 */
export function LibraryManagerDialog({ open, onClose }: LibraryManagerDialogProps) {
  const [libraries, setLibraries] = useState<ManagedLibrary[]>([]);
  const [busy, setBusy] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  const notify = useCallback(
    (tone: "success" | "error", title: string, message: string) => {
      useNotificationStore.getState().add({ type: tone, message: `${title} — ${message}` });
    },
    [],
  );

  const refresh = useCallback(async () => {
    try {
      const listed = await (window as any).api.listLibraries();
      setLibraries(listed.libraries ?? []);
    } catch (error) {
      notify(
        "error",
        "Could not read the libraries",
        error instanceof Error ? error.message : String(error),
      );
    }
  }, [notify]);

  useEffect(() => {
    if (!open) return;
    void refresh();
  }, [open, refresh]);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
  }, [open]);

  const install = async () => {
    setBusy(true);
    try {
      const installed = await (window as any).api.installLibrary({ target: "user" });
      if (installed === null) return;
      notify("success", "Library installed", installed.name);
      await refresh();
    } catch (error) {
      notify(
        "error",
        "Could not install the library",
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      setBusy(false);
    }
  };

  const remove = async (library: ManagedLibrary) => {
    setBusy(true);
    try {
      await (window as any).api.removeLibrary({
        name: library.folder,
        target: library.origin === "project" ? "project" : "user",
      });
      notify("success", "Library removed", library.name);
      await refresh();
    } catch (error) {
      notify(
        "error",
        "Could not remove the library",
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      setBusy(false);
    }
  };

  const reveal = async () => {
    try {
      await (window as any).api.revealLibraries({ target: "user" });
    } catch (error) {
      notify(
        "error",
        "Could not open the library folder",
        error instanceof Error ? error.message : String(error),
      );
    }
  };

  if (!open) return null;

  return createPortal(
    <div
      style={backdropStyle}
      data-testid="library-manager"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        style={panelStyle}
        role="dialog"
        aria-modal="true"
        aria-label="Libraries"
      >
        <header style={headerStyle}>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={eyebrowStyle}>Code libraries</span>
            <h2 style={{ margin: 0, fontSize: 18, color: "#e8e8e8" }}>Libraries</h2>
            <p style={{ margin: 0, fontSize: 12.5, color: "#8b95a5" }}>
              Install a .zip archive to use a library in every sketch.
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close the library manager"
            style={iconButtonStyle}
          >
            <Icon name="close" />
          </button>
        </header>

        <div style={{ display: "flex", gap: 8, padding: "16px 24px 0" }}>
          <button
            type="button"
            style={primaryButtonStyle}
            data-testid="library-install"
            disabled={busy}
            onClick={() => void install()}
          >
            Install from .zip
          </button>
          <button
            type="button"
            style={buttonStyle}
            data-testid="library-reveal"
            disabled={busy}
            onClick={() => void reveal()}
          >
            Open folder
          </button>
        </div>

        <div style={{ padding: "12px 24px 20px", overflowY: "auto", maxHeight: "50vh" }}>
          {libraries.length === 0 ? (
            <p style={emptyStyle} data-testid="library-empty">
              No libraries installed yet.
            </p>
          ) : (
            libraries.map((library) => (
              <div key={`${library.origin}:${library.folder}`} style={rowStyle}>
                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <span style={{ color: "#e8e8e8", fontWeight: 650 }}>{library.name}</span>
                  <span style={{ color: "#8b95a5", fontSize: 11.5 }}>
                    {[
                      library.version ?? "no version",
                      library.author === null ? "" : ` · ${library.author}`,
                    ].join("")}
                  </span>
                </div>
                {library.builtIn ? (
                  <span style={badgeStyle}>bundled</span>
                ) : (
                  <button
                    type="button"
                    style={buttonStyle}
                    data-testid={`library-remove-${library.folder}`}
                    disabled={busy}
                    onClick={() => void remove(library)}
                  >
                    Remove
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </section>
    </div>,
    document.body,
  );
}

const backdropStyle: React.CSSProperties = {
  position: "fixed",
  inset: 0,
  background: "rgba(3, 8, 18, 0.72)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  zIndex: 900,
};

const panelStyle: React.CSSProperties = {
  width: "min(620px, calc(100vw - 48px))",
  maxHeight: "calc(100vh - 96px)",
  display: "flex",
  flexDirection: "column",
  background: "#0d1a2e",
  border: "1px solid #1a3b5d",
  borderRadius: 10,
  boxShadow: "0 18px 60px rgba(0,0,0,0.55)",
  overflow: "hidden",
};

const headerStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "flex-start",
  justifyContent: "space-between",
  gap: 16,
  padding: "20px 24px 12px",
};

const eyebrowStyle: React.CSSProperties = {
  color: "#ffc928",
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: "0.09em",
  textTransform: "uppercase",
};

const iconButtonStyle: React.CSSProperties = {
  background: "transparent",
  border: "none",
  color: "#8b95a5",
  padding: 4,
  cursor: "pointer",
  borderRadius: 4,
  flexShrink: 0,
};

const buttonStyle: React.CSSProperties = {
  background: "transparent",
  border: "1px solid #1a3b5d",
  color: "#e8e8e8",
  padding: "6px 12px",
  borderRadius: 6,
  cursor: "pointer",
  fontSize: 12.5,
};

const primaryButtonStyle: React.CSSProperties = {
  ...buttonStyle,
  background: "#ffc928",
  borderColor: "#ffc928",
  color: "#0d1a2e",
  fontWeight: 650,
};

const emptyStyle: React.CSSProperties = {
  color: "#8b95a5",
  fontSize: 13,
  textAlign: "center",
  padding: "20px 0",
  margin: 0,
};

const badgeStyle: React.CSSProperties = {
  color: "#8b95a5",
  fontSize: 10.5,
  fontWeight: 700,
  letterSpacing: "0.07em",
  textTransform: "uppercase",
  border: "1px solid #1a3b5d",
  borderRadius: 999,
  padding: "2px 8px",
  flexShrink: 0,
};

const rowStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 16,
  padding: "10px 0",
  borderBottom: "1px solid rgba(26, 59, 93, 0.6)",
};

export default LibraryManagerDialog;
