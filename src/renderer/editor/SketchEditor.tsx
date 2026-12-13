import { useSketchStore } from "../store/sketchStore.js";
import { Icon } from "../ui/Icon.tsx";
import { useRef } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { cpp } from "@codemirror/lang-cpp";
import { keymap } from "@codemirror/view";
import { lineNumbers, highlightActiveLine } from "@codemirror/view";
import { closeBracketsKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";

export function SketchEditor() {
  const { source, setSource, build, phase, refreshToolchain, toolchain } = useSketchStore();
  const editorRef = useRef<HTMLDivElement>(null);

  const extensions = [
    lineNumbers(),
    highlightActiveLine(),
    cpp(),
    history(),
    keymap.of([
      ...closeBracketsKeymap,
      ...defaultKeymap,
      ...historyKeymap,
      indentWithTab,
    ]),
  ];

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        background: "#0d1a2e",
        borderLeft: "1px solid #1a3b5d",
      }}
      ref={editorRef}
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

      <CodeMirror
        value={source}
        onChange={(value) => setSource(value)}
        extensions={extensions}
        theme="dark"
        style={{
          flex: 1,
          fontSize: 13,
          lineHeight: 1.6,
          background: "#050d1a",
          color: "#e8e8e8",
          border: "none",
          outline: "none",
          fontFamily: '"JetBrains Mono", "Fira Code", "Consolas", monospace',
        }}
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
