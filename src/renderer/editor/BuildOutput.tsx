import { useSketchStore } from "../store/sketchStore.js";
import { Icon } from "../ui/Icon.tsx";

export function BuildOutput() {
  const { phase, diagnostics, libraries, memory, durationMs, hex, buildError, clearBuild } = useSketchStore();

  if (phase === "idle") return null;

  const hasErrors = diagnostics.some((d) => d.severity === "error");

  return (
    <div
      style={{
        position: "fixed",
        bottom: 0,
        left: 0,
        right: 0,
        background: "#0d1a2e",
        borderTop: "1px solid #1a3b5d",
        maxHeight: "40vh",
        display: "flex",
        flexDirection: "column",
        zIndex: 200,
        boxShadow: "0 -4px 20px rgba(0,0,0,0.3)",
      }}
    >
      <div style={{ padding: "8px 12px", display: "flex", alignItems: "center", gap: 12, borderBottom: "1px solid #1a3b5d" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {phase === "building" && <span style={{ color: "#ffc928" }}>⟳ Building...</span>}
          {phase === "succeeded" && <span style={{ color: "#46a758" }}>✓ Build succeeded</span>}
          {phase === "failed" && <span style={{ color: "#e5484d" }}>✗ Build failed</span>}
          {durationMs !== null && <span style={{ color: "#8b95a5", fontSize: 12 }}>{durationMs} ms</span>}
        </div>
        <div style={{ flex: 1 }} />
        {memory && (
          <div style={{ display: "flex", gap: 16, fontSize: 12, color: "#8b95a5" }}>
            <span>Flash: {memory.flashBytes} / {memory.flashCapacity} B</span>
            <span>RAM: {memory.ramBytes} / {memory.ramCapacity} B</span>
          </div>
        )}
        {libraries.length > 0 && (
          <div style={{ fontSize: 12, color: "#8b95a5" }}>
            Libraries: {libraries.map((l) => l.name).join(", ")}
          </div>
        )}
        <button onClick={clearBuild} style={closeButtonStyle} title="Close">
          <Icon name="close" />
        </button>
      </div>

      {buildError && (
        <div style={{ padding: "8px 12px", background: "rgba(229, 72, 77, 0.1)", color: "#e5484d", fontSize: 13 }}>
          {buildError}
        </div>
      )}

      <div style={{ flex: 1, overflow: "auto", padding: "8px 12px" }}>
        {diagnostics.length === 0 && phase !== "building" ? (
          <div style={{ color: "#8b95a5", textAlign: "center", padding: 20 }}>
            {phase === "succeeded" ? "No issues found." : "Build completed."}
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {diagnostics.map((diag, index) => (
              <div
                key={index}
                style={{
                  padding: "6px 10px",
                  background: diag.severity === "error" ? "rgba(229, 72, 77, 0.1)" : "rgba(226, 185, 59, 0.1)",
                  borderLeft: `3px solid ${diag.severity === "error" ? "#e5484d" : diag.severity === "warning" ? "#e2b93b" : "#3b82f6"}`,
                  borderRadius: 4,
                  fontSize: 13,
                }}
              >
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span
                    style={{
                      color: diag.severity === "error" ? "#e5484d" : diag.severity === "warning" ? "#e2b93b" : "#3b82f6",
                      fontWeight: 600,
                      textTransform: "uppercase",
                      fontSize: 11,
                    }}
                  >
                    {diag.severity}
                  </span>
                  {diag.line !== null && (
                    <span style={{ color: "#8b95a5", fontSize: 11 }}>Line {diag.line}</span>
                  )}
                </div>
                <div style={{ marginTop: 2, color: "#e8e8e8" }}>{diag.message}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {hex && (
        <div style={{ padding: "8px 12px", borderTop: "1px solid #1a3b5d" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <span style={{ fontWeight: 600, fontSize: 13 }}>HEX Output</span>
            <span style={{ flex: 1 }} />
            <button
              onClick={() => navigator.clipboard.writeText(hex)}
              style={secondaryButtonStyle}
            >
              <Icon name="duplicate" /> Copy HEX
            </button>
          </div>
          <pre
            style={{
              background: "#050d1a",
              border: "1px solid #1a3b5d",
              borderRadius: 4,
              padding: 8,
              maxHeight: 200,
              overflow: "auto",
              fontSize: 11,
              fontFamily: "monospace",
              color: "#8b95a5",
            }}
          >
            {hex}
          </pre>
        </div>
      )}
    </div>
  );
}

const closeButtonStyle: React.CSSProperties = {
  background: "transparent",
  border: "none",
  color: "#8b95a5",
  padding: 4,
  cursor: "pointer",
  borderRadius: 4,
};

const secondaryButtonStyle: React.CSSProperties = {
  background: "transparent",
  border: "1px solid #1a3b5d",
  color: "#e8e8e8",
  padding: "4px 8px",
  borderRadius: 4,
  cursor: "pointer",
  fontSize: 12,
  display: "flex",
  alignItems: "center",
  gap: 4,
};

export default BuildOutput;