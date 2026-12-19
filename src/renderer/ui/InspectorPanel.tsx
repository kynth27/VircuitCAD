import { useEffect, useState } from "react";
import { useCircuitStore } from "../store/circuitStore.js";
import { definitionOf, allDefinitions } from "../parts/definitions.js";

export function InspectorPanel() {
  const { selectedPartIds, document, setPartProp } = useCircuitStore();

  if (selectedPartIds.length === 0) {
    return (
      <div data-testid="inspector" style={{ padding: 16, color: "#8b95a5", textAlign: "center" }}>
        Select a part to inspect its properties
      </div>
    );
  }

  // Show first selected part
  const part = document.parts.find((p) => p.id === selectedPartIds[0]);
  if (!part) return null;

  const definition = definitionOf(part.type);
  const propFields = definition.propFields;

  return (
    <div data-testid="inspector" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 16 }}>
      <div>
        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{definition.label}</h3>
        <p style={{ margin: "4px 0 0", fontSize: 12, color: "#8b95a5" }}>{definition.type}</p>
      </div>

      {propFields.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {propFields.map((field) => (
            <div key={field.key} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <label style={{ fontSize: 12, fontWeight: 500, color: "#e8e8e8" }}>
                {field.label}
                {field.unit && <span style={{ fontWeight: 400, color: "#8b95a5" }}> ({field.unit})</span>}
              </label>
              {field.kind === "number" ? (
                <NumberField
                  part={part}
                  field={field}
                  setPartProp={setPartProp}
                />
              ) : (
                <select
                  value={(part.props as any)[field.key] ?? ""}
                  onChange={(e) => setPartProp(part.id, field.key, e.target.value)}
                  style={{
                    background: "#0d1a2e",
                    border: "1px solid #1a3b5d",
                    color: "#e8e8e8",
                    padding: "8px 12px",
                    borderRadius: 4,
                    fontSize: 13,
                    width: "100%",
                  }}
                >
                  {field.options?.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ))}
        </div>
      )}

      {propFields.length === 0 && (
        <p style={{ color: "#8b95a5", fontSize: 13, textAlign: "center", marginTop: 20 }}>
          This part has no configurable properties.
        </p>
      )}

      <div style={{ marginTop: "auto", paddingTop: 16, borderTop: "1px solid #1a3b5d" }}>
        <h4 style={{ margin: "0 0 8px", fontSize: 12, color: "#8b95a5" }}>Position & Rotation</h4>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
          <input
            type="number"
            value={part.position.x}
            onChange={(e) => {
              const x = Number(e.target.value);
              if (Number.isFinite(x)) {
                useCircuitStore.getState().movePart(part.id, { x, y: part.position.y });
              }
            }}
            placeholder="X"
            style={{ ...inputStyle, width: "100%" }}
          />
          <input
            type="number"
            value={part.position.y}
            onChange={(e) => {
              const y = Number(e.target.value);
              if (Number.isFinite(y)) {
                useCircuitStore.getState().movePart(part.id, { x: part.position.x, y });
              }
            }}
            placeholder="Y"
            style={{ ...inputStyle, width: "100%" }}
          />
          <select
            value={part.rotation}
            onChange={(e) => {
              const rotation = Number(e.target.value);
              const newPart = { ...part, rotation };
              useCircuitStore.getState().moveParts([{ id: part.id, position: part.position }]);
            }}
            style={{ ...inputStyle, width: "100%" }}
          >
            <option value={0}>0°</option>
            <option value={90}>90°</option>
            <option value={180}>180°</option>
            <option value={270}>270°</option>
          </select>
        </div>

        <div style={{ marginTop: 12, display: "flex", gap: 8 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12, color: "#e8e8e8" }}>
            <input
              type="checkbox"
              checked={part.flipX === true}
              onChange={(e) => {
                const newPart = { ...part, flipX: e.target.checked };
                useCircuitStore.getState().moveParts([{ id: part.id, position: part.position }]);
              }}
            />
            Flip X
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12, color: "#e8e8e8" }}>
            <input
              type="checkbox"
              checked={part.flipY === true}
              onChange={(e) => {
                const newPart = { ...part, flipY: e.target.checked };
                useCircuitStore.getState().moveParts([{ id: part.id, position: part.position }]);
              }}
            />
            Flip Y
          </label>
        </div>
      </div>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  background: "#0d1a2e",
  border: "1px solid #1a3b5d",
  color: "#e8e8e8",
  padding: "6px 10px",
  borderRadius: 4,
  fontSize: 12,
};

/** Numeric property field with a draft value so it can be emptied while typing. */
function NumberField({
  part,
  field,
  setPartProp,
}: {
  part: { id: string; props: Record<string, unknown> };
  field: { key: string; label: string; min?: number; max?: number; step?: number; unit?: string };
  setPartProp: (id: string, key: string, value: string | number) => void;
}) {
  const stored = (part.props as any)[field.key];
  const fallback = typeof field.min === "number" ? String(field.min) : "";
  const [draft, setDraft] = useState(
    typeof stored === "number" ? String(stored) : fallback,
  );
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (editing) return;
    setDraft(typeof stored === "number" ? String(stored) : fallback);
  }, [stored, editing, fallback]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <label style={{ fontSize: 12, fontWeight: 500, color: "#e8e8e8" }}>
        {field.label}
        {field.unit && <span style={{ fontWeight: 400, color: "#8b95a5" }}> ({field.unit})</span>}
      </label>
      <input
        type="text"
        value={draft}
        onFocus={() => setEditing(true)}
        onBlur={() => setEditing(false)}
        onChange={(event) => {
          const text = event.target.value;
          setDraft(text);
          if (text.trim() === "") return;
          const numeric = Number(text);
          if (!Number.isFinite(numeric)) return;
          setPartProp(part.id, field.key, numeric);
        }}
        min={String(field.min ?? "")}
        max={String(field.max ?? "")}
        step={String(field.step ?? "")}
        style={{
          background: "#0d1a2e",
          border: "1px solid #1a3b5d",
          color: "#e8e8e8",
          padding: "8px 12px",
          borderRadius: 4,
          fontSize: 13,
          width: "100%",
        }}
      />
    </div>
  );
}

export default InspectorPanel;