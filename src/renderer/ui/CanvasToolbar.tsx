import { useViewportStore } from "../store/viewportStore.js";
import { useCircuitStore } from "../store/circuitStore.js";
import { Icon } from "./Icon.tsx";

export function CanvasToolbar() {
  const viewport = useViewportStore((state) => state.viewport);
  const zoomBy = useViewportStore((state) => state.zoomBy);
  const zoomTo = useViewportStore((state) => state.zoomTo);
  const fitToContent = useViewportStore((state) => state.fitToContent);
  const canUndo = useCircuitStore((state) => state.canUndo);
  const canRedo = useCircuitStore((state) => state.canRedo);
  const undo = useCircuitStore((state) => state.undo);
  const redo = useCircuitStore((state) => state.redo);

  return (
    <div
      data-testid="canvas-toolbar"
      style={{
        position: "absolute",
        top: 12,
        left: 12,
        display: "flex",
        flexDirection: "column",
        gap: 4,
        background: "rgba(5, 13, 26, 0.9)",
        border: "1px solid #1a3b5d",
        borderRadius: 8,
        padding: 8,
        backdropFilter: "blur(8px)",
        zIndex: 100,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <button
          onClick={() => zoomBy(1.2)}
          disabled={viewport.scale >= 4}
          title="Zoom In (Ctrl+Scroll)"
          data-testid="zoom-in"
          style={toolbarButtonStyle}
        >
          <Icon name="zoom-in" />
        </button>
        <button
          onClick={() => zoomBy(1 / 1.2)}
          disabled={viewport.scale <= 0.1}
          title="Zoom Out (Ctrl+Scroll)"
          data-testid="zoom-out"
          style={toolbarButtonStyle}
        >
          <Icon name="zoom-out" />
        </button>
        <button
          onClick={fitToContent}
          title="Fit to Content (F)"
          data-testid="zoom-fit"
          style={toolbarButtonStyle}
        >
          <Icon name="fit" />
        </button>
        <button
          onClick={() => zoomTo(1)}
          title="Reset Zoom (100%)"
          data-testid="zoom-level"
          style={toolbarButtonStyle}
        >
          <Icon name="zoom-out" />
        </button>
      </div>

      <div style={{ borderTop: "1px solid #1a3b5d", marginTop: 4, paddingTop: 4, display: "flex", flexDirection: "column", gap: 2 }}>
        <button
          onClick={undo}
          disabled={!canUndo}
          title="Undo (Ctrl+Z)"
          data-testid="undo"
          style={toolbarButtonStyle}
        >
          <Icon name="undo" />
        </button>
        <button
          onClick={redo}
          disabled={!canRedo}
          title="Redo (Ctrl+Shift+Z)"
          data-testid="redo"
          style={toolbarButtonStyle}
        >
          <Icon name="redo" />
        </button>
      </div>
    </div>
  );
}

const toolbarButtonStyle: React.CSSProperties = {
  background: "transparent",
  border: "none",
  color: "#e8e8e8",
  padding: "6px 8px",
  borderRadius: 4,
  cursor: "pointer",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  transition: "background 0.15s, color 0.15s",
};

export default CanvasToolbar;