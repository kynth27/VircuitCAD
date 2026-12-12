import { useEffect, useRef } from "react";
import { Icon } from "./Icon.tsx";

export interface ShortcutHelpProps {
  onClose: () => void;
}

const GROUPS = [
  {
    title: "Canvas",
    items: [
      { label: "Zoom in", keys: ["Ctrl", "Scroll up"] },
      { label: "Zoom out", keys: ["Ctrl", "Scroll down"] },
      { label: "Reset zoom (100%)", keys: ["Ctrl", "0"] },
      { label: "Fit circuit to window", keys: ["F"] },
      { label: "Pan", keys: ["Space", "drag"] },
      { label: "Undo", keys: ["Ctrl", "Z"] },
      { label: "Redo", keys: ["Ctrl", "Y"] },
    ],
  },
  {
    title: "Selection",
    items: [
      { label: "Select all", keys: ["Ctrl", "A"] },
      { label: "Rotate 90°", keys: ["R"] },
      { label: "Flip horizontal", keys: ["Shift", "F"] },
      { label: "Flip vertical", keys: ["Shift", "V"] },
      { label: "Duplicate", keys: ["Ctrl", "D"] },
      { label: "Delete", keys: ["Delete"] },
    ],
  },
  {
    title: "Sketch",
    items: [
      { label: "New project", keys: ["Ctrl", "N"] },
      { label: "Save", keys: ["Ctrl", "S"] },
      { label: "Save as", keys: ["Ctrl", "Shift", "S"] },
      { label: "Build", keys: ["Ctrl", "B"] },
      { label: "Start simulation", keys: ["Ctrl", "R"] },
    ],
  },
  {
    title: "Parts",
    items: [
      { label: "Add note", keys: ["N"] },
      { label: "Wire", keys: ["click pin to pin"] },
      { label: "Bend wire", keys: ["double-click"] },
    ],
  },
];

export function ShortcutHelp({ onClose }: ShortcutHelpProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const modal = root.querySelector(".cb-shortcuts");
    if (modal) {
      const el = modal as HTMLElement;
      el.style.opacity = "0";
      el.style.transform = "translateY(16px) scale(0.98)";
      requestAnimationFrame(() => {
        el.style.transition = "opacity 0.24s ease-out, transform 0.24s ease-out";
        el.style.opacity = "1";
        el.style.transform = "translateY(0) scale(1)";
      });
    }
    root.querySelectorAll(".cb-shortcut-group").forEach((group, index) => {
      const el = group as HTMLElement;
      el.style.opacity = "0";
      el.style.transform = "translateY(10px)";
      requestAnimationFrame(() => {
        el.style.transition = `opacity 0.28s ease-out ${0.06 + index * 0.05}s, transform 0.28s ease-out ${0.06 + index * 0.05}s`;
        el.style.opacity = "1";
        el.style.transform = "translateY(0)";
      });
    });
  }, []);

  return (
    <div
      className="cb-modal-backdrop"
      data-testid="shortcut-help"
      ref={rootRef}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="cb-shortcuts" role="dialog" aria-modal="true" aria-labelledby="shortcuts-title">
        <header className="cb-shortcuts-header">
          <div>
            <span className="cb-eyebrow">Keyboard</span>
            <h2 id="shortcuts-title">Work faster</h2>
            <p>Use Ctrl on Windows and Linux, or Cmd on macOS.</p>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="cb-icon-button"
            aria-label="Close keyboard shortcuts"
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </header>
        <div className="cb-shortcut-groups">
          {GROUPS.map((group) => (
            <section key={group.title} className="cb-shortcut-group">
              <h3>{group.title}</h3>
              <dl>
                {group.items.map((item) => (
                  <div key={item.label} className="cb-shortcut-row">
                    <dt>{item.label}</dt>
                    <dd>
                      {item.keys.map((key) => (
                        <kbd key={key}>{key}</kbd>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
        <footer className="cb-shortcuts-footer">
          Press <kbd>?</kbd> at any time to reopen this guide.
        </footer>
      </section>
    </div>
  );
}
