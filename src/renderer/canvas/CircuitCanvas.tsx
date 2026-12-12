import { Stage, Layer, Group, Rect, Line, Circle, Text } from "react-konva";
import { useRef, useEffect, useCallback, useMemo, useState } from "react";
import { useCircuitStore } from "../store/circuitStore.js";
import { useViewportStore } from "../store/viewportStore.js";
import { useInteractionStore } from "../store/interactionStore.js";
import { useSimStore } from "../store/simStore.js";
import { useThemeStore } from "../store/themeStore.js";
import { definitionOf, allDefinitions } from "../parts/definitions.js";
import { pinWorldPosition, effectivePin, findPinNear, findPartAtPoint } from "./geometry.js";
import { pinLabelBoxes, pinLabelsOverlap } from "./pinLabels.js";
import { PART_DRAG_MIME } from "./dnd.js";
import { snapPoint, refsEqual } from "./geometry.js";
import { NoteNode } from "./NoteNode.tsx";
import { PinMarker } from "./PinMarker.tsx";
import { WirePath } from "./WirePath.tsx";
import { PartRenderer } from "./PartRenderer.tsx";

const GRID_COLOR = "#10233a";
const GRID_AXIS_COLOR = "#1a3b5d";

const BREADBOARD_TYPES = new Set(["breadboard", "breadboard-small", "breadboard-mini"]);

const BOARD_PART_TYPES = new Set([
  "arduino-uno",
  "raspberry-pi",
  "breadboard",
  "breadboard-small",
  "breadboard-mini",
]);

const CIRCUIT_LAYER_SPEC = {
  background: 0,
  boards: 1,
  underWireEffects: 2,
  wires: 3,
  components: 4,
  pins: 5,
  selection: 6,
  previews: 7,
  labels: 8,
  simulationEffects: 9,
};

function refsEqual(a: { partId: string; pinId: string } | null, b: { partId: string; pinId: string } | null): boolean {
  return (
    a !== null &&
    a !== undefined &&
    b !== null &&
    b !== undefined &&
    a.partId === b.partId &&
    a.pinId === b.pinId
  );
}

function addBendAnchor(points: { x: number; y: number }[]): { x: number; y: number } | null {
  let anchor = null;
  let longest = -1;
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1];
    const to = points[index];
    if (from === void 0 || to === void 0) continue;
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    if (length > longest) {
      longest = length;
      anchor = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
    }
  }
  return anchor;
}

function gridStepFor(scale: number): number {
  let step = 10;
  while (step * scale < 8) step *= 2;
  return step;
}

const PIN_TARGET_FILL = "#ffc928";
const PIN_TARGET_RING = "#ffe27a";
const HEADER_PIN_FILL = "#d9b24a";

export function CircuitCanvas() {
  const canvasRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<any>(null);

  const { document, selectedPartIds, selectedWireId, selectedNoteId, addWire, setWireEndpoint, dragWireWaypoints } = useCircuitStore();
  const { viewport, size, setSize, panBy, zoomBy } = useViewportStore();
  const { pressed, switches } = useInteractionStore();
  const { ledBrightness, motorSpeed, failedParts, lcdDisplays } = useSimStore();
  const { theme } = useThemeStore();
  const dark = theme !== "light";
  /* VC-PIN-LABELS-V2 zoom threshold 50% hover */
  const [hoveredPartId, setHoveredPartId] = useState<string | null>(null);

  // Update canvas size
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      setSize({ width: rect.width, height: rect.height });
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [setSize]);

  // Handle mouse wheel zoom
  const handleWheel = useCallback((event: any) => {
    event.cancelBubble = true;
    event.evt.preventDefault();
    const stage = stageRef.current;
    if (!stage) return;
    const scaleBy = -event.evt.deltaY > 0 ? 1.1 : 1 / 1.1;
    const pointer = stage.getPointerPosition();
    if (pointer) {
      zoomBy(scaleBy, { x: pointer.x, y: pointer.y });
    }
  }, [zoomBy]);

  // Handle drag and drop from parts panel
  const handleDragOver = useCallback((event: any) => {
    event.cancelBubble = true;
    event.evt.preventDefault();
    event.evt.dataTransfer.dropEffect = "copy";
  }, []);

  const handleDrop = useCallback((event: any) => {
    event.cancelBubble = true;
    event.evt.preventDefault();
    const type = event.evt.dataTransfer.getData(PART_DRAG_MIME);
    if (!type) return;
    const stage = stageRef.current;
    if (!stage) return;
    const pointer = stage.getPointerPosition();
    if (!pointer) return;
    const { addPart } = useCircuitStore.getState();
    const worldX = (pointer.x - viewport.offsetX) / viewport.scale;
    const worldY = (pointer.y - viewport.offsetY) / viewport.scale;
    addPart(type, { x: worldX, y: worldY });
  }, [viewport]);

  /* VC-PIN-LABELS-V2 zoom threshold 50% hover */
  /**
   * Tracks the part under the cursor so its pin labels can be revealed on
   * hover. Parts are painted onto a custom canvas, so the hit test is done
   * against the part bounds rather than a Konva shape.
   */
  const handleMouseMove = useCallback(
    (event: any) => {
      const stage = stageRef.current;
      if (!stage) return;
      const pointer = stage.getPointerPosition();
      if (!pointer) return;
      const worldX = (pointer.x - viewport.offsetX) / viewport.scale;
      const worldY = (pointer.y - viewport.offsetY) / viewport.scale;
      const hit = findPartAtPoint(document.parts, { x: worldX, y: worldY });
      setHoveredPartId((current) => (current === (hit?.id ?? null) ? current : (hit?.id ?? null)));
    },
    [document.parts, viewport],
  );

  const handleMouseLeave = useCallback(() => {
    setHoveredPartId((current) => (current === null ? current : null));
  }, []);

  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      const {
        undo,
        redo,
        removeSelected,
        rotateSelected,
        flipSelected,
        copySelected,
        pasteClipboard,
        selectAll,
        duplicateSelected,
      } = useCircuitStore.getState();
      const modifier = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();
      // The modifier shortcuts come first, so Ctrl+V pastes instead of
      // flipping the selection vertically.
      if (modifier && key === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if (modifier && key === "y") {
        event.preventDefault();
        redo();
      } else if (modifier && key === "c") {
        event.preventDefault();
        copySelected();
      } else if (modifier && key === "v") {
        event.preventDefault();
        pasteClipboard();
      } else if (modifier && key === "a") {
        event.preventDefault();
        selectAll();
      } else if (modifier && key === "d") {
        event.preventDefault();
        duplicateSelected();
      } else if (key === "r") {
        rotateSelected();
      } else if (event.shiftKey && key === "f") {
        event.preventDefault();
        flipSelected("horizontal");
      } else if (event.shiftKey && key === "v") {
        event.preventDefault();
        flipSelected("vertical");
      } else if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        removeSelected();
      } else if (event.key === "Escape") {
        useCircuitStore.getState().selectParts([], false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Build render layers
  const layers = useMemo(() => {
    const layers: Array<{ key: string; zIndex: number; children: any[] }> = [];

    // Background grid
    const step = gridStepFor(viewport.scale);
    const gridColor = dark ? GRID_COLOR : "#1a3a5c";
    const axisColor = dark ? GRID_AXIS_COLOR : "#2a5a7c";
    const gridLines: any[] = [];
    const startX = Math.floor((-viewport.offsetX) / (step * viewport.scale)) * step;
    const endX = startX + size.width / viewport.scale + step;
    const startY = Math.floor((-viewport.offsetY) / (step * viewport.scale)) * step;
    const endY = startY + size.height / viewport.scale + step;

    for (let x = startX; x <= endX; x += step) {
      const color = x === 0 ? axisColor : gridColor;
      gridLines.push(
        <Line
          key={`v-${x}`}
          points={[x, startY, x, endY]}
          stroke={color}
          strokeWidth={1 / viewport.scale}
          listening={false}
        />
      );
    }
    for (let y = startY; y <= endY; y += step) {
      const color = y === 0 ? axisColor : gridColor;
      gridLines.push(
        <Line
          key={`h-${y}`}
          points={[startX, y, endX, y]}
          stroke={color}
          strokeWidth={1 / viewport.scale}
          listening={false}
        />
      );
    }

    // Background grid
    layers.push({
      key: "background",
      zIndex: CIRCUIT_LAYER_SPEC.background,
      children: [
        <Group key="grid">
          {gridLines}
        </Group>,
      ],
    });

    // Boards (breadboards, Arduino, etc.)
    const boardParts = document.parts.filter((part) => BOARD_PART_TYPES.has(part.type));
    if (boardParts.length > 0) {
      layers.push({
        key: "boards",
        zIndex: CIRCUIT_LAYER_SPEC.boards,
        children: boardParts.map((part) => (
          <PartRenderer
            key={part.id}
            part={part}
            scale={viewport.scale}
            viewport={viewport}
            selected={selectedPartIds.includes(part.id)}
            brightness={ledBrightness[part.id] ?? 0}
            motorSpeed={motorSpeed[part.id] ?? 0}
            failed={!!failedParts[part.id]}
            lcdDisplay={lcdDisplays[part.id]}
            pressed={!!pressed[part.id]}
            switchOn={!!switches[part.id]}
          />
        )),
      });
    }

    // Under-wire effects (wire glow, etc.)
    if (document.wires.length > 0) {
      layers.push({
        key: "underWireEffects",
        zIndex: CIRCUIT_LAYER_SPEC.underWireEffects,
        children: document.wires.map((wire) => (
          <WireGlow
            key={wire.id}
            wire={wire}
            scale={viewport.scale}
            parts={document.parts}
            selected={selectedWireId === wire.id}
            brightness={ledBrightness}
          />
        )),
      });
    }

    // Wires
    if (document.wires.length > 0) {
      layers.push({
        key: "wires",
        zIndex: CIRCUIT_LAYER_SPEC.wires,
        children: document.wires.map((wire) => (
          <WirePath
            key={wire.id}
            wire={wire}
            scale={viewport.scale}
            parts={document.parts}
            selected={selectedWireId === wire.id}
            onDragWaypoints={(waypoints) => dragWireWaypoints(wire.id, waypoints)}
            onSetEndpoint={(end, ref) => setWireEndpoint(wire.id, end, ref)}
          />
        )),
      });
    }

    // Components (non-board parts)
    const componentParts = document.parts.filter((part) => !BOARD_PART_TYPES.has(part.type));
    if (componentParts.length > 0) {
      layers.push({
        key: "components",
        zIndex: CIRCUIT_LAYER_SPEC.components,
        children: componentParts.map((part) => (
          <PartRenderer
            key={part.id}
            part={part}
            scale={viewport.scale}
            viewport={viewport}
            selected={selectedPartIds.includes(part.id)}
            brightness={ledBrightness[part.id] ?? 0}
            motorSpeed={motorSpeed[part.id] ?? 0}
            failed={!!failedParts[part.id]}
            lcdDisplay={lcdDisplays[part.id]}
            pressed={!!pressed[part.id]}
            switchOn={!!switches[part.id]}
          />
        )),
      });
    }

    // Pins
    const allPins: Array<{
      part: any;
      pin: any;
      state: "idle" | "hovered" | "target" | "active" | "error" | "focused";
      connectedColor: string | null;
      partColor: string;
    }> = [];

    for (const part of document.parts) {
      const definition = definitionOf(part.type);
      for (const pinDef of definition.pins) {
        let state: any = "idle";
        let connectedColor: string | null = null;
        const partColor = part.props?.color as string ?? "red";

        // Determine pin state based on selection and interaction
        if (selectedWireId) {
          const wire = document.wires.find((w) => w.id === selectedWireId);
          if (wire) {
            const isFrom = refsEqual(wire.from, { partId: part.id, pinId: pinDef.id });
            const isTo = refsEqual(wire.to, { partId: part.id, pinId: pinDef.id });
            if (isFrom || isTo) state = "active";
          }
        }

        const worldPos = pinWorldPosition(part, pinDef.id);
        const nearPin = findPinNear(document.parts, worldPos, 10 / viewport.scale);
        if (nearPin && refsEqual(nearPin.ref, { partId: part.id, pinId: pinDef.id })) {
          state = "hovered";
        }

        // Check if connected
        const connectedWire = document.wires.find(
          (w) =>
            refsEqual(w.from, { partId: part.id, pinId: pinDef.id }) ||
            refsEqual(w.to, { partId: part.id, pinId: pinDef.id }),
        );
        if (connectedWire) {
          connectedColor = connectedWire.color;
          if (state === "idle") state = "connected";
        }

        allPins.push({ part, pin: pinDef, state, connectedColor, partColor });
      }
    }

    if (allPins.length > 0) {
      layers.push({
        key: "pins",
        zIndex: CIRCUIT_LAYER_SPEC.pins,
        children: allPins.map((pinData) => (
          <PinMarker
            key={`${pinData.part.id}:${pinData.pin.id}`}
            partId={pinData.part.id}
            pinId={pinData.pin.id}
            partType={pinData.part.type}
            position={pinWorldPosition(pinData.part, pinData.pin.id)}
            scale={viewport.scale}
            state={pinData.state}
            connectedColor={pinData.connectedColor}
            partColor={pinData.partColor}
            pinStyle={
              pinData.part.type === "arduino-uno" ||
              pinData.part.type === "raspberry-pi" ||
              pinData.part.type.startsWith("74hc") ||
              pinData.part.type === "cd4511" ||
              pinData.part.type === "header-8"
                ? "header"
                : "normal"
            }
            onHover={(ref) => {
              // Handle hover
            }}
            onPointerDown={(ref, event) => {
              // Handle wire drawing
            }}
          />
        )),
      });
    }

    // Selection highlights
    if (selectedPartIds.length > 0) {
      layers.push({
        key: "selection",
        zIndex: CIRCUIT_LAYER_SPEC.selection,
        children: selectedPartIds.map((partId) => {
          const part = document.parts.find((p) => p.id === partId);
          if (!part) return null;
          const definition = definitionOf(part.type);
          const { width, height } = definition.size;
          const pos = part.position;
          const rot = part.rotation;
          return (
            <Group
              key={partId}
              x={pos.x + width / 2}
              y={pos.y + height / 2}
              offsetX={width / 2}
              offsetY={height / 2}
              rotation={rot}
            >
              <Rect
                x={-4 / viewport.scale}
                y={-4 / viewport.scale}
                width={width + 8 / viewport.scale}
                height={height + 8 / viewport.scale}
                stroke="#ffc928"
                strokeWidth={2 / viewport.scale}
                dash={[4 / viewport.scale, 4 / viewport.scale]}
                fill="transparent"
                listening={false}
              />
            </Group>
          );
        }),
      });
    }

    // Wire preview (when drawing a wire)
    // ... preview logic would go here

    // Pin labels
    if (document.parts.length > 0) {
      layers.push({
        key: "labels",
        zIndex: CIRCUIT_LAYER_SPEC.labels,
        children: document.parts.map((part) => (
          <PinLabels
            key={part.id}
            part={part}
            scale={viewport.scale}
            active={hoveredPartId === part.id}
          />
        )),
      });
    }

    // Notes
    if (document.notes && document.notes.length > 0) {
      layers.push({
        key: "notes",
        zIndex: CIRCUIT_LAYER_SPEC.components,
        children: document.notes.map((note) => (
          <NoteNode
            key={note.id}
            note={note}
            selected={selectedNoteId === note.id}
            routing={false}
            scale={viewport.scale}
          />
        )),
      });
    }

    // Simulation effects (LED glow, motor animation, etc.)
    if (document.parts.length > 0) {
      layers.push({
        key: "simulationEffects",
        zIndex: CIRCUIT_LAYER_SPEC.simulationEffects,
        children: document.parts.map((part) => {
          const brightness = ledBrightness[part.id] ?? 0;
          if (brightness <= 0) return null;
          const definition = definitionOf(part.type);
          const pos = part.position;
          return (
            <Group key={part.id} x={pos.x} y={pos.y} rotation={part.rotation}>
              {definition.pins.map((pin) => {
                const world = pinWorldPosition(part, pin.id);
                return (
                  <Circle
                    key={pin.id}
                    x={world.x - pos.x}
                    y={world.y - pos.y}
                    radius={8 / viewport.scale}
                    fill="transparent"
                    stroke={part.type === "led" ? "#ff8a8f" : "#ffc928"}
                    strokeWidth={2 / viewport.scale}
                    opacity={brightness * 0.6}
                    listening={false}
                  />
                );
              })}
            </Group>
          );
        }),
      });
    }

    return layers;
  }, [
    document,
    viewport,
    size,
    selectedPartIds,
    selectedWireId,
    selectedNoteId,
    ledBrightness,
    motorSpeed,
    failedParts,
    lcdDisplays,
    pressed,
    switches,
    dark,
    dragWireWaypoints,
    setWireEndpoint,
    hoveredPartId,
  ]);

  return (
    <div
      ref={canvasRef}
      data-testid="circuit-canvas"
      style={{ width: "100%", height: "100%", position: "relative" }}
      onWheel={handleWheel}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <Stage
        ref={stageRef}
        width={size.width}
        height={size.height}
        scaleX={viewport.scale}
        scaleY={viewport.scale}
        x={viewport.offsetX}
        y={viewport.offsetY}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        {layers.map((layer) => (
          <Layer key={layer.key}>
            {layer.children}
          </Layer>
        ))}
      </Stage>
    </div>
  );
}

// Wire glow effect component
function WireGlow({ wire, scale, parts, selected, brightness }: any) {
  // Simplified wire glow - in reality this would be more complex
  return null;
}

// Pin labels component
function PinLabels({ part, scale, active }: { part: any; scale: number; active: boolean }) {
  const boxes = pinLabelBoxes(part, scale);
  if (boxes.size === 0) return null;
  const overlapping = pinLabelsOverlap(boxes.values());
  /* VC-PIN-LABELS-V2 zoom threshold 50% hover */
  const showLabels = !overlapping && (active || scale <= 0.5);
  if (!showLabels) return null;
  return (
    <Group>
      {[...boxes.entries()].map(([pinId, box]) => (
        <Text
          key={pinId}
          x={box.x}
          y={box.y}
          width={box.width}
          height={box.height}
          text={box.label}
          fontSize={box.fontSize}
          fontFamily="system-ui, sans-serif"
          fontStyle="bold"
          fill="#eaf4ff"
          stroke="#040b16"
          strokeWidth={2.5 / scale}
          fillAfterStrokeEnabled
          align="center"
          verticalAlign="middle"
          wrap="none"
          listening={false}
        />
      ))}
    </Group>
  );
}

export default CircuitCanvas;