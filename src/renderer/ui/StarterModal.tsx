import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "./Icon.tsx";

export interface StarterModalProps {
  onClose: () => void;
  onLoadSample: (fileName: string) => void;
  onAppendSample: (fileName: string) => void;
}

const STARTER_CATEGORIES = [
  { id: "uno", label: "Arduino Uno", blurb: "Starter circuits for the Arduino Uno board." },
  { id: "inputs", label: "Inputs", blurb: "Buttons, sensors, and other inputs." },
  { id: "outputs", label: "Outputs", blurb: "LEDs, motors, and other outputs." },
  { id: "passives", label: "Passives", blurb: "Resistors, capacitors, and more." },
];

const STARTERS = [
  {
    id: "uno-blink",
    category: "uno",
    title: "Blink",
    description: "Flash the built-in LED on and off.",
    fileName: "blink-led.vcc",
  },
  {
    id: "uno-traffic-light",
    category: "uno",
    title: "Traffic Light",
    description: "A three-light traffic signal with timed states.",
    fileName: "traffic-light.vcc",
  },
  {
    id: "uno-potentiometer",
    category: "inputs",
    title: "Potentiometer",
    description: "Read an analog input from a potentiometer.",
    fileName: "potentiometer.vcc",
  },
  {
    id: "uno-seven-segment",
    category: "outputs",
    title: "Seven Segment Counter",
    description: "Count up on a seven-segment display.",
    fileName: "seven-segment-counter.vcc",
  },
  {
    id: "uno-rgb-lamp",
    category: "outputs",
    title: "RGB Color Lamp (LDR + Pot)",
    description: "RGB LED + LDR as main parts.",
    fileName: "rgb-color-lamp-ldr-pot.vcc",
  },
];

export function StarterModal({ onClose, onLoadSample, onAppendSample }: StarterModalProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const needle = query.trim().toLowerCase();
  const groups = useMemo(() => {
    const result: Array<{ id: string; label: string; blurb: string; items: typeof STARTERS }> = STARTER_CATEGORIES.map((category) => ({
      ...category,
      items: STARTERS.filter((s: typeof STARTERS[number]) => s.category === category.id),
    })).filter((group) => group.items.length > 0);
    if (needle !== "") {
      return result.map((group) => ({
        ...group,
        items: group.items.filter(
          (s) =>
            s.title.toLowerCase().includes(needle) ||
            s.description.toLowerCase().includes(needle),
        ),
      })).filter((group) => group.items.length > 0);
    }
    return result;
  }, [query]);

  return (
    <div
      className="cb-modal-backdrop"
      data-testid="starter-modal"
      ref={rootRef}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="cb-starters"
        role="dialog"
        aria-modal="true"
        aria-labelledby="starters-title"
      >
        <header className="cb-starters-header">
          <div>
            <span className="cb-eyebrow">Sample circuits</span>
            <h2 id="starters-title">Starters</h2>
            <p>Open a bundled starter circuit to explore VircuitCAD.</p>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="cb-icon-button"
            aria-label="Close starters"
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </header>
        <div style={{ padding: "0 24px" }}>
          <input
            type="search"
            placeholder="Search starters"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            style={searchStyle}
          />
        </div>
        <div style={{ padding: "12px 24px 20px", overflowY: "auto", maxHeight: "40vh" }}>
          {groups.length === 0 ? (
            <p className="cb-placeholder">No starters match the search.</p>
          ) : (
            groups.map((group) => (
              <section key={group.id}>
                <h3 className="cb-starter-group-title">{group.label}</h3>
                <p className="cb-starter-group-blurb">{group.blurb}</p>
                <div className="cb-starters-grid">
                  {group.items.map((starter) => (
                    <div key={starter.id} className="cb-starter" style={{ display: "flex", flexDirection: "column", gap: 8, textAlign: "left" }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: "#edf5ff" }}>
                        {starter.title}
                      </div>
                      <div style={{ fontSize: 11, color: "#a8c0db", flex: 1 }}>
                        {starter.description}
                      </div>
                      <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                        <button
                          type="button"
                          className="cb-toolbar-button"
                          onClick={() => {
                            onClose();
                            onAppendSample(starter.fileName);
                          }}
                          title="Add this sample to the current canvas"
                        >
                          ADD
                        </button>
                        <button
                          type="button"
                          className="cb-toolbar-button"
                          onClick={() => {
                            onClose();
                            onLoadSample(starter.fileName);
                          }}
                          title="Replace the current canvas with this sample"
                        >
                          REPLACE
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

const searchStyle: React.CSSProperties = {
  width: "100%",
  padding: "7px 9px",
  fontSize: 13,
  color: "#edf5ff",
  background: "#071120",
  border: "1px solid #203551",
  borderRadius: 8,
  marginBottom: 12,
};
