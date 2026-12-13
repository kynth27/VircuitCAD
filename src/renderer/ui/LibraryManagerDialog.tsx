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

export interface OnlineLibrary {
  name: string;
  version: string;
  author: string | null;
  description: string | null;
  category: string | null;
  architectures: string[];
  url: string;
  size: number | null;
  checksum: string | null;
  license: string | null;
}

export interface LibraryManagerDialogProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Library manager. Lists the installed libraries and lets the user add or
 * remove them; the file system work happens in the main process.
 *
 * When a project is open the user can switch the target between their user
 * library root and the project's own `libraries/` folder, so a library can be
 * shared between sketches or kept private to one project.
 *
 * The Online tab browses the Arduino library index and installs libraries
 * from it; every install requires an explicit licence acceptance.
 */
export function LibraryManagerDialog({ open, onClose }: LibraryManagerDialogProps) {
  const [libraries, setLibraries] = useState<ManagedLibrary[]>([]);
  const [target, setTarget] = useState<"user" | "project" | "online">("user");
  const [projectFolder, setProjectFolder] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [onlineQuery, setOnlineQuery] = useState("");
  const [onlineLibraries, setOnlineLibraries] = useState<OnlineLibrary[]>([]);
  const [onlineLoading, setOnlineLoading] = useState(false);
  const [onlineRefreshing, setOnlineRefreshing] = useState(false);
  const [installingOnline, setInstallingOnline] = useState(false);
  const [licenseDialog, setLicenseDialog] = useState<OnlineLibrary | null>(null);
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
      setProjectFolder(listed.projectFolder ?? null);
    } catch (error) {
      notify(
        "error",
        "Could not read the libraries",
        error instanceof Error ? error.message : String(error),
      );
    }
  }, [notify]);

  const refreshOnline = useCallback(async () => {
    setOnlineRefreshing(true);
    try {
      await (window as any).api.onlineIndex({ refresh: true });
      await searchOnline();
    } catch (error) {
      notify(
        "error",
        "Could not refresh online index",
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      setOnlineRefreshing(false);
    }
  }, [notify]);

  const searchOnline = useCallback(async () => {
    const q = onlineQuery.trim();
    if (!q) {
      setOnlineLibraries([]);
      return;
    }
    setOnlineLoading(true);
    try {
      const listed = await (window as any).api.onlineSearch({ query: q, limit: 30 });
      setOnlineLibraries(listed.libraries ?? []);
    } catch (error) {
      notify(
        "error",
        "Could not search online libraries",
        error instanceof Error ? error.message : String(error),
      );
      setOnlineLibraries([]);
    } finally {
      setOnlineLoading(false);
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

  const visible = libraries.filter((library) => {
    if (target === "project" && library.origin !== "project") return false;
    if (target === "user" && library.origin === "project") return false;
    const q = query.trim().toLowerCase();
    if (q === "") return true;
    return library.name.toLowerCase().includes(q);
  });

  const install = async () => {
    setBusy(true);
    try {
      const installed = await (window as any).api.installLibrary({ target });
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
      await (window as any).api.revealLibraries({ target });
    } catch (error) {
      notify(
        "error",
        "Could not open the library folder",
        error instanceof Error ? error.message : String(error),
      );
    }
  };

  const installOnline = async (lib: OnlineLibrary) => {
    setLicenseDialog(lib);
  };

  const confirmInstallOnline = async () => {
    if (!licenseDialog) return;
    setInstallingOnline(true);
    try {
      await (window as any).api.onlineInstall({
        name: licenseDialog.name,
        version: licenseDialog.version,
        target: "user",
        licenseAccepted: true,
      });
      notify("success", "Library installed", licenseDialog.name);
      setLicenseDialog(null);
    } catch (error) {
      notify(
        "error",
        "Could not install library",
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      setInstallingOnline(false);
    }
  };

  const cancelInstallOnline = () => {
    setLicenseDialog(null);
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

        {/* Target selector */}
        <div style={{ display: "flex", gap: 8, padding: "12px 24px 0" }}>
          <label style={targetLabelStyle}>
            Target:
            <select
              data-testid="library-target"
              value={target}
              onChange={(event) =>
                setTarget((event.target as HTMLSelectElement).value as "user" | "project" | "online")}
              disabled={target === "project" && projectFolder === null}
              style={targetSelectStyle}
            >
              <option value="user">User libraries</option>
              <option value="project">
                Project libraries{projectFolder === null ? " (open a project)" : ""}
              </option>
              <option value="online">Online libraries</option>
            </select>
          </label>
          {target !== "online" && (
            <>
              <button
                type="button"
                style={primaryButtonStyle}
                data-testid="library-install"
                disabled={busy || (target === "project" && projectFolder === null)}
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
            </>
          )}
        </div>

        {/* Local libraries view */}
        {target !== "online" && (
          <>
            <div style={{ padding: "0 24px" }}>
              <input
                type="search"
                data-testid="library-search"
                placeholder="Search libraries"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                style={searchStyle}
              />
            </div>
            <div style={{ padding: "12px 24px 20px", overflowY: "auto", maxHeight: "50vh" }}>
              {visible.length === 0 ? (
                <p style={emptyStyle} data-testid="library-empty">
                  {query.trim() !== ""
                    ? `No library matches the search “${query}”.`
                    : target === "project" && projectFolder === null
                      ? "Open a project to use project libraries."
                      : "No libraries installed yet."}
                </p>
              ) : (
                visible.map((library) => (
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
          </>
        )}

        {/* Online libraries view */}
        {target === "online" && (
          <>
            <div style={{ padding: "12px 24px 0" }}>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  type="search"
                  placeholder="Search online libraries…"
                  value={onlineQuery}
                  onChange={(event) => setOnlineQuery(event.target.value)}
                  style={{ ...searchStyle, flex: 1 }}
                />
                <button
                  type="button"
                  style={primaryButtonStyle}
                  disabled={onlineRefreshing}
                  onClick={() => void refreshOnline()}
                >
                  {onlineRefreshing ? "Refreshing…" : "Refresh index"}
                </button>
              </div>
            </div>
            <div style={{ padding: "12px 24px 20px", overflowY: "auto", maxHeight: "50vh" }}>
              {onlineLoading || onlineRefreshing ? (
                <p style={emptyStyle} data-testid="library-loading">
                  {onlineRefreshing ? "Refreshing online index…" : "Searching…"}
                </p>
              ) : onlineLibraries.length === 0 ? (
                <p style={emptyStyle} data-testid="library-empty">
                  {onlineQuery.trim() !== ""
                    ? `No online library matches “${onlineQuery}”.`
                    : "Search for an Arduino library to install it."}
                </p>
              ) : (
                onlineLibraries.map((lib) => (
                  <div key={`${lib.name}@${lib.version}`} style={rowStyle}>
                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                      <span style={{ color: "#e8e8e8", fontWeight: 650 }}>{lib.name}</span>
                      <span style={{ color: "#8b95a5", fontSize: 11.5 }}>
                        {[
                          lib.version,
                          lib.author === null ? "" : ` by ${lib.author}`,
                          lib.category === null ? "" : ` · ${lib.category}`,
                        ]
                          .filter(Boolean)
                          .join("")}
                      </span>
                      {lib.description && (
                        <span
                          style={{
                            color: "#8b95a5",
                            fontSize: 11,
                            marginTop: 2,
                            display: "block",
                          }}
                        >
                          {lib.description}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      style={primaryButtonStyle}
                      disabled={installingOnline}
                      onClick={() => void installOnline(lib)}
                    >
                      Install
                    </button>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </section>

      {/* Online library install license dialog */}
      {licenseDialog && (
        <div
          style={backdropStyle}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) cancelInstallOnline();
          }}
        >
          <section style={panelStyle} role="dialog" aria-modal="true" aria-label="Install library">
            <header style={headerStyle}>
              <h2 style={{ margin: 0, fontSize: 18, color: "#e8e8e8" }}>
                Install {licenseDialog.name}
              </h2>
              <button
                ref={closeRef}
                type="button"
                onClick={cancelInstallOnline}
                aria-label="Close"
                style={iconButtonStyle}
              >
                <Icon name="close" />
              </button>
            </header>
            <div style={{ padding: "12px 24px" }}>
              <p style={{ margin: 0, fontSize: 13, color: "#e8e8e8", marginBottom: 12 }}>
                Installing <strong>{licenseDialog.name}</strong> version{" "}
                {licenseDialog.version}{" "}
                from the Arduino online library index.
              </p>
              {licenseDialog.license && (
                <div style={{ marginBottom: 12 }}>
                  <p style={{ margin: 0, fontSize: 12, color: "#8b95a5", marginBottom: 4 }}>
                    License:
                  </p>
                  <div
                    style={{
                      background: "#071120",
                      border: "1px solid #203551",
                      borderRadius: 6,
                      padding: 8,
                      fontSize: 11,
                      color: "#a8c0db",
                      whiteSpace: "pre-wrap",
                      maxHeight: 120,
                      overflow: "auto",
                    }}
                  >
                    {licenseDialog.license}
                  </div>
                </div>
              )}
              <p style={{ margin: 0, fontSize: 12, color: "#8b95a5", marginBottom: 16 }}>
                By installing, you accept the library's licence. The library will
                be installed to your user libraries folder.
              </p>
            </div>
            <div style={{ padding: "0 24px 20px", display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button
                type="button"
                style={buttonStyle}
                disabled={installingOnline}
                onClick={cancelInstallOnline}
              >
                Cancel
              </button>
              <button
                type="button"
                style={primaryButtonStyle}
                disabled={installingOnline}
                onClick={confirmInstallOnline}
              >
                {installingOnline ? "Installing…" : "Install"}
              </button>
            </div>
          </section>
        </div>
      )}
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

const targetLabelStyle: React.CSSProperties = {
  color: "#a8c0db",
  fontSize: 12,
  fontWeight: 600,
  marginRight: 8,
  whiteSpace: "nowrap",
};

const targetSelectStyle: React.CSSProperties = {
  background: "#071120",
  border: "1px solid #203551",
  color: "#edf5ff",
  padding: "6px 10px",
  borderRadius: 6,
  fontSize: 12.5,
  cursor: "pointer",
};

const searchStyle: React.CSSProperties = {
  width: "100%",
  padding: "7px 9px",
  fontSize: 13,
  color: "#edf5ff",
  background: "#071120",
  border: "1px solid #203551",
  borderRadius: 8,
};
