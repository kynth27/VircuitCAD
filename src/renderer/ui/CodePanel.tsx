import { SketchEditor } from "../editor/SketchEditor.tsx";
import { BuildOutput } from "../editor/BuildOutput.tsx";

export function CodePanel() {
  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <SketchEditor />
      <BuildOutput />
    </div>
  );
}

export default CodePanel;
