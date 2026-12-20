import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "./Icon.tsx";

export interface StarterModalProps {
  onClose: () => void;
  onLoadSample: (fileName: string) => void;
  onAppendSample: (fileName: string) => void;
}

const STARTER_CATEGORIES = [
  { id: "basics", label: "Basics", blurb: "Simple starter circuits to learn the basics." },
  { id: "inputs", label: "Inputs", blurb: "Circuits that read sensors and inputs." },
  { id: "outputs", label: "Outputs", blurb: "Circuits that drive lights and displays." },
];

const STARTERS = [
  {
    id: "blink-led",
    category: "basics",
    title: "Blink LED",
    description: "Flash the built-in LED on and off.",
    fileName: "blink-led.vcc",
  },
  {
    id: "traffic-light",
    category: "basics",
    title: "Traffic Light",
    description: "A three-light traffic signal with timed states.",
    fileName: "traffic-light.vcc",
  },
  {
    id: "potentiometer",
    category: "inputs",
    title: "Potentiometer",
    description: "Read an analog input from a potentiometer.",
    fileName: "potentiometer.vcc",
  },
  {
    id: "seven-segment-counter",
    category: "outputs",
    title: "7-Segment Counter",
    description: "Count up on a seven-segment display.",
    fileName: "seven-segment-counter.vcc",
  },
  {
    id: "rgb-color-lamp-ldr-pot",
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
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(STARTER_CATEGORIES.map((c) => [c.id, true])),
  );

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
    return STARTER_CATEGORIES.map((category) => ({
      ...category,
      items: STARTERS.filter((s) => s.category === category.id).filter((s) => {
        if (needle === "") return true;
        return (
          s.title.toLowerCase().includes(needle) ||
          s.description.toLowerCase().includes(needle)
        );
      }),
    })).filter((group) => group.items.length > 0);
  }, [needle]);

  const allExpanded = groups.length > 0 && groups.every((g) => expanded[g.id]);
  const toggleGroup = (id: string) => setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  const toggleAll = () => {
    const next = !allExpanded;
    setExpanded(Object.fromEntries(STARTER_CATEGORIES.map((c) => [c.id, next])));
  };

  const total = groups.reduce((sum, g) => sum + g.items.length, 0);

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
            <h2 id="starters-title" className="cb-starter-title">Sample circuits</h2>
            <p>Open a bundled starter circuit to explore VircuitCAD.</p>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="cb-icon-button"
            aria-label="Close sample circuit library"
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </header>

        <div className="cb-samples-toolbar">
          <input
            className="cb-samples-search"
            data-testid="samples-search"
            type="search"
            placeholder="Search sample circuits…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <div className="cb-samples-actions">
            <span className="cb-samples-count">{total} circuits</span>
            <button
              type="button"
              className="cb-samples-link-button"
              data-testid="samples-toggle-all"
              onClick={toggleAll}
            >
              {allExpanded ? "Collapse all" : "Expand all"}
            </button>
          </div>
        </div>

        <div className="cb-starter-scroll" data-testid="samples-list">
          {groups.length === 0 && (
            <p className="cb-placeholder">No sample circuits match that search.</p>
          )}
          {groups.map((group) => (
            <section
              key={group.id}
              className="cb-sample-group"
              data-testid={`sample-group-${group.id}`}
            >
              <button
                type="button"
                className="cb-sample-group-header"
                data-testid={`sample-category-${group.id}`}
                aria-expanded={Boolean(expanded[group.id])}
                onClick={() => toggleGroup(group.id)}
              >
                <span className={expanded[group.id] ? "cb-chevron is-open" : "cb-chevron"} aria-hidden="true">
                  <Icon name="chevron" />
                </span>
                <span className="cb-sample-group-label">{group.label}</span>
                <span className="cb-sample-group-count">{group.items.length}</span>
              </button>
              <div className="cb-sample-group-body" hidden={!expanded[group.id]}>
                <p className="cb-starter-category-blurb">{group.blurb}</p>
                <div className="cb-starter-grid">
                  {group.items.map((starter) => (
                    <div key={starter.id} className="cb-starter-card">
                      <div className="cb-starter-card-title">{starter.title}</div>
                      <div className="cb-starter-card-blurb">{starter.description}</div>
                      <div className="cb-starter-actions">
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
              </div>
            </section>
          ))}
        </div>
      </section>
    </div>
  );
}
