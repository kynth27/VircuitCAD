import { useSketchStore } from "../store/sketchStore.js";
import { Icon } from "../ui/Icon.tsx";

export function SketchEditor() {
  const { source, setSource, build, phase, refreshToolchain, toolchain } = useSketchStore();

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setSource(e.target.value);
  };

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        background: "#0d1a2e",
        borderLeft: "1px solid #1a3b5d",
      }}
    >
      <div style={{ padding: "8px 12px", borderBottom: "1px solid #1a3b5d", display: "flex", alignItems: "center", gap: 8 }}>
        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Sketch</h3>
        <div style={{ flex: 1 }} />
        {toolchain && (
          <span
            style={{
              display: "flex",
              alignItems: "center",
              gap: 4,
              fontSize: 11,
              color: toolchain.available ? "#46a758" : "#e5484d",
            }}
          >
            {toolchain.available ? <Icon name="play" /> : <Icon name="bug" />}
            {toolchain.available ? toolchain.detail : toolchain.detail}
          </span>
        )}
        <button onClick={refreshToolchain} title="Refresh toolchain" style={iconButtonStyle}>
          <Icon name="rotate" />
        </button>
        <button onClick={build} disabled={phase === "building"} style={primaryButtonStyle}>
          <Icon name={phase === "building" ? "pause" : "play"} />
          {phase === "building" ? "Building..." : "Build"}
        </button>
      </div>

      <textarea
        value={source}
        onChange={handleChange}
        style={{
          flex: 1,
          background: "#050d1a",
          border: "none",
          color: "#e8e8e8",
          fontFamily: '"JetBrains Mono", "Fira Code", "Consolas", monospace',
          fontSize: 13,
          lineHeight: 1.6,
          padding: 12,
          resize: "none",
          outline: "none",
        }}
        spellCheck={false}
        placeholder="// Write your Arduino sketch here..."
      />
    </div>
  );
}

const iconButtonStyle: React.CSSProperties = {
  background: "transparent",
  border: "1px solid #1a3b5d",
  color: "#e8e8e8",
  padding: "4px 8px",
  borderRadius: 4,
  cursor: "pointer",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};

const primaryButtonStyle: React.CSSProperties = {
  background: "#007bff",
  border: "none",
  color: "white",
  padding: "6px 12px",
  borderRadius: 4,
  cursor: "pointer",
  fontSize: 12,
  fontWeight: 500,
  display: "flex",
  alignItems: "center",
  gap: 4,
};

export default SketchEditor;