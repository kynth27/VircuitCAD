import { useEffect } from "react";
import { Icon } from "./Icon.tsx";

export interface AboutDialogProps {
  open: boolean;
  onClose: () => void;
}

const APP_NAME = "VircuitCAD";
const APP_TAGLINE = "Offline Arduino circuit simulator";
const APP_AUTHOR = "Kheil27";
const APP_VERSION = "0.5.0-beta.3";

export function AboutDialog({ open, onClose }: AboutDialogProps) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  if (!open) return null;

  return (
    <div
      className="cb-modal-backdrop"
      data-testid="about-dialog"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="cb-about" role="dialog" aria-modal="true" aria-labelledby="about-title">
        <button
          type="button"
          className="cb-icon-button cb-about-close"
          aria-label="Close About"
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
        <span className="cb-brand-mark cb-brand-mark-large" aria-hidden="true">
          <span className="cb-brand-pin" />
        </span>
        <h2 id="about-title" className="cb-about-title">
          {APP_NAME}
        </h2>
        <p className="cb-about-tagline">{APP_TAGLINE}</p>
        <p className="cb-about-version">
          Version {APP_VERSION} · Beta
        </p>
        <div className="cb-about-rule" />
        <p className="cb-about-meta">Designed and built by {APP_AUTHOR}</p>
        <p className="cb-about-meta">Copyright © 2026 {APP_AUTHOR}</p>
      </section>
    </div>
  );
}
