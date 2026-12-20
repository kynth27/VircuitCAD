import { useState, useEffect } from "react";
import { Icon } from "./Icon.tsx";

const STEPS = [
  {
    id: "welcome",
    title: "Welcome to VircuitCAD",
    content: "An offline-first Arduino circuit simulator. Build circuits, write sketches, and simulate them all in one place.",
    target: null,
  },
  {
    id: "parts",
    title: "Parts Panel",
    content: "Drag parts from the left panel onto the canvas. Search or browse categories to find what you need.",
    target: ".parts-panel",
  },
  {
    id: "canvas",
    title: "Canvas",
    content: "Click to place parts. Drag to move. Scroll to zoom. Right-click or use toolbar for more actions.",
    target: ".circuit-canvas",
  },
  {
    id: "wiring",
    title: "Wiring",
    content: "Click a pin to start a wire, click another pin to connect. Drag waypoints to route wires.",
    target: null,
  },
  {
    id: "sketch",
    title: "Code Editor",
    content: "Write your Arduino sketch in the bottom panel. Click Build to compile and check for errors.",
    target: ".code-panel",
  },
  {
    id: "simulate",
    title: "Simulation",
    content: "Click the Play button to run the simulation. Watch LEDs blink, motors spin, and LCDs display text.",
    target: ".sim-controls",
  },
  {
    id: "done",
    title: "You're Ready!",
    content: "Start by adding an Arduino Uno and an LED. Connect pin 13 through a resistor to the LED. Then build and simulate!",
    target: null,
  },
];

export function OnboardingTour({ forceOpen = false, onClose }: { forceOpen?: boolean; onClose?: () => void }) {
  const [show, setShow] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    const hasSeenTour = localStorage.getItem("vircuitcad.tour.seen");
    if (!hasSeenTour) {
      setShow(true);
    }
  }, []);

  useEffect(() => {
    if (forceOpen) {
      setStep(0);
      setShow(true);
    }
  }, [forceOpen]);

  const next = () => {
    if (step < STEPS.length - 1) setStep(step + 1);
    else {
      setShow(false);
      localStorage.setItem("vircuitcad.tour.seen", "true");
      onClose?.();
    }
  };

  const prev = () => {
    if (step > 0) setStep(step - 1);
  };

  const skip = () => {
    setShow(false);
    localStorage.setItem("vircuitcad.tour.seen", "true");
    onClose?.();
  };

  if (!show) return null;

  const currentStep = STEPS[step];

  return (
    <div
      data-testid="onboarding-tour"
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0, 0, 0, 0.7)",
        zIndex: 2000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          background: "#0d1a2e",
          border: "1px solid #1a3b5d",
          borderRadius: 12,
          padding: 24,
          maxWidth: 480,
          width: "90%",
          boxShadow: "0 20px 60px rgba(0,0,0,0.5)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>{currentStep.title}</h2>
          <button onClick={skip} data-testid="onboarding-skip" style={skipButtonStyle}>
            <Icon name="close" />
          </button>
        </div>

        <p style={{ margin: "0 0 24", color: "#b8c5d6", lineHeight: 1.6 }}>{currentStep.content}</p>

        <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
          <button onClick={prev} disabled={step === 0} style={step === 0 ? secondaryButtonStyleDisabled : secondaryButtonStyle}>
            <Icon name="chevron" style={{ transform: "rotate(180deg)" }} /> Back
          </button>
          <div style={{ flex: 1, textAlign: "center", color: "#8b95a5", fontSize: 13 }}>
            Step {step + 1} of {STEPS.length}
          </div>
          <button
            onClick={next}
            data-testid={step === STEPS.length - 1 ? "onboarding-start" : "onboarding-next"}
            style={step === STEPS.length - 1 ? primaryButtonStyleFinish : primaryButtonStyle}
          >
            {step === STEPS.length - 1 ? "Get Started" : "Next"} <Icon name="chevron" />
          </button>
        </div>
      </div>
    </div>
  );
}

const skipButtonStyle: React.CSSProperties = {
  background: "transparent",
  border: "none",
  color: "#8b95a5",
  padding: 4,
  cursor: "pointer",
};

const primaryButtonStyle: React.CSSProperties = {
  background: "#007bff",
  border: "none",
  color: "white",
  padding: "8px 16px",
  borderRadius: 6,
  cursor: "pointer",
  fontSize: 13,
  fontWeight: 500,
  display: "flex",
  alignItems: "center",
  gap: 6,
};

const primaryButtonStyleFinish: React.CSSProperties = {
  ...primaryButtonStyle,
  background: "#46a758",
};

const secondaryButtonStyle: React.CSSProperties = {
  background: "transparent",
  border: "1px solid #1a3b5d",
  color: "#e8e8e8",
  padding: "8px 16px",
  borderRadius: 6,
  cursor: "pointer",
  fontSize: 13,
  display: "flex",
  alignItems: "center",
  gap: 6,
};

const secondaryButtonStyleDisabled: React.CSSProperties = {
  ...secondaryButtonStyle,
  opacity: 0.5,
  cursor: "not-allowed",
};

export default OnboardingTour;