import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "./Icon.tsx";

export interface StarterModalProps {
  onClose: () => void;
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
    fileName: "uno-blink.vcc",
  },
  {
    id: "uno-button-led",
    category: "uno",
    title: "Button LED",
    description: "Turn an LED on when a button is pressed.",
    fileName: "uno-button-led.vcc",
  },
  {
    id: "uno-traffic-light",
    category: "uno",
    title: "Traffic Light",
    description: "A three-light traffic signal with timed states.",
    fileName: "uno-traffic-light.vcc",
  },
  {
    id: "uno-servo",
    category: "uno",
    title: "Servo Sweep",
    description: "Sweep a servo motor back and forth.",
    fileName: "uno-servo.vcc",
  },
  {
    id: "uno-millis-timer",
    category: "uno",
    title: "Millis Timer",
    description: "Non-blocking timer using millis().",
    fileName: "uno-millis-timer.vcc",
  },
  {
    id: "uno-ultrasonic",
    category: "uno",
    title: "Ultrasonic Distance",
    description: "Measure distance with an HC-SR04 sensor.",
    fileName: "uno-ultrasonic.vcc",
  },
  {
    id: "uno-ldr",
    category: "uno",
    title: "LDR Night Light",
    description: "Turn on an LED when it gets dark.",
    fileName: "uno-ldr.vcc",
  },
  {
    id: "uno-lcd-hello",
    category: "uno",
    title: "LCD Hello World",
    description: "Display text on a 16x2 LCD.",
    fileName: "uno-lcd-hello.vcc",
  },
];

export function StarterModal({ onClose }: StarterModalProps) {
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
                    <button
                      key={starter.id}
                      type="button"
                      className="cb-starter"
                      onClick={() => {
                        onClose();
                      }}
                    >
                      <div style={{ fontSize: 13, fontWeight: 600, color: "#edf5ff" }}>
                        {starter.title}
                      </div>
                      <div style={{ fontSize: 11, color: "#a8c0db" }}>
                        {starter.description}
                      </div>
                    </button>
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
