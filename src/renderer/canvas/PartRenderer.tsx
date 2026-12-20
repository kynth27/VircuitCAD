import { useRef } from "react";
import { Group, Rect, Circle, Line, Text, RegularPolygon, Star, Ring, Path, Shape } from "react-konva";
import { definitionOf, allDefinitions, type PartDefinition } from "../parts/definitions.js";
import { LED_COLORS, LED_DRAWING, mixRgbGlow, PART_BODY_FILL, PART_BODY_STROKE } from "../parts/partColors.js";
import { resistorBands, resistorBandSpec } from "../parts/resistorBands.js";
import {
  RESISTOR_PITCH,
  BREADBOARD_COLUMN_PITCH,
  BREADBOARD_ROW_PITCH,
  RESISTOR_SPAN_PITCHES,
  RESISTOR_BODY_LENGTH_PITCHES,
  RESISTOR_BODY_DIAMETER_PITCHES,
  RESISTOR_LEAD_WIDTH_PITCHES,
  RESISTOR_BAND_WIDTH_PITCHES,
  RESISTOR_BAND_SPACING_PITCHES,
  RESISTOR_FIRST_BAND_INSET_PITCHES,
  RESISTOR_TOLERANCE_GAP_PITCHES,
} from "../parts/definitions.js";
import { pinWorldPosition, effectivePin } from "./geometry.js";
import { useCircuitStore } from "../store/circuitStore.js";
import { SEVEN_SEGMENT_PITCH, SEVEN_SEGMENT_IDLE_RING_PITCHES, SEVEN_SEGMENT_ACTIVE_RING_PITCHES, LCD_FONT_CHARSET } from "../sim/unoPins.js";

/**
 * Konva's `Context` mirrors the Canvas2D API, so the painters below can be
 * written against the familiar `CanvasRenderingContext2D` surface.
 */
type PartContext = CanvasRenderingContext2D;

interface PartRendererProps {
  part: any;
  scale: number;
  viewport: { scale: number; offsetX: number; offsetY: number };
  selected: boolean;
  brightness: number;
  motorSpeed: number;
  failed: boolean;
  lcdDisplay?: any;
  pressed: boolean;
  switchOn: boolean;
}

function drawBreadboard(ctx: CanvasRenderingContext2D, part: any, definition: PartDefinition, scale: number) {
  const { width, height } = definition.size;
  const cols = Math.floor(width / BREADBOARD_COLUMN_PITCH);
  const rows = Math.floor(height / BREADBOARD_ROW_PITCH);

  ctx.fillStyle = "#f5f5dc";
  ctx.fillRect(0, 0, width, height);

  // Draw holes
  ctx.fillStyle = "#d4c4a8";
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = col * BREADBOARD_COLUMN_PITCH + BREADBOARD_COLUMN_PITCH / 2;
      const y = row * BREADBOARD_ROW_PITCH + BREADBOARD_ROW_PITCH / 2;
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Draw power rails
  ctx.strokeStyle = "#8b7355";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(width, 0);
  ctx.moveTo(0, height);
  ctx.lineTo(width, height);
  ctx.stroke();
}

function drawResistor(ctx: CanvasRenderingContext2D, part: any, definition: PartDefinition, scale: number) {
  const ohms = part.props?.resistanceOhms ?? 220;
  const spec = resistorBandSpec(ohms);
  const colors = spec.colors;

  const bodyWidth = RESISTOR_BODY_LENGTH_PITCHES * BREADBOARD_COLUMN_PITCH;
  const bodyHeight = RESISTOR_BODY_DIAMETER_PITCHES * BREADBOARD_ROW_PITCH;
  const leadLength = (RESISTOR_SPAN_PITCHES - RESISTOR_BODY_LENGTH_PITCHES) / 2 * BREADBOARD_COLUMN_PITCH;
  const startX = leadLength;
  const endX = startX + bodyWidth;

  // Leads
  ctx.strokeStyle = "#B8BDC2";
  ctx.lineWidth = RESISTOR_LEAD_WIDTH_PITCHES * BREADBOARD_COLUMN_PITCH;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, BREADBOARD_ROW_PITCH);
  ctx.lineTo(startX, BREADBOARD_ROW_PITCH);
  ctx.moveTo(endX, BREADBOARD_ROW_PITCH);
  ctx.lineTo(definition.size.width, BREADBOARD_ROW_PITCH);
  ctx.stroke();

  // Body
  const gradient = ctx.createLinearGradient(startX, 0, startX, bodyHeight);
  gradient.addColorStop(0, "#D8C69C");
  gradient.addColorStop(0.5, "#C7B07F");
  gradient.addColorStop(1, "#8F7A50");
  ctx.fillStyle = gradient;
  ctx.fillRect(startX, (BREADBOARD_ROW_PITCH - bodyHeight) / 2, bodyWidth, bodyHeight);

  // Bands
  const bandWidth = RESISTOR_BAND_WIDTH_PITCHES * BREADBOARD_COLUMN_PITCH;
  const bandSpacing = RESISTOR_BAND_SPACING_PITCHES * BREADBOARD_COLUMN_PITCH;
  const firstBandInset = RESISTOR_FIRST_BAND_INSET_PITCHES * BREADBOARD_COLUMN_PITCH;
  const toleranceGap = RESISTOR_TOLERANCE_GAP_PITCHES * BREADBOARD_COLUMN_PITCH;

  let x = startX + firstBandInset;
  for (let i = 0; i < colors.length - 1; i++) {
    ctx.fillStyle = colors[i];
    ctx.fillRect(x, (BREADBOARD_ROW_PITCH - bodyHeight) / 2, bandWidth, bodyHeight);
    x += bandWidth + bandSpacing;
  }
  // Tolerance band
  x += toleranceGap;
  ctx.fillStyle = colors[colors.length - 1];
  ctx.fillRect(x, (BREADBOARD_ROW_PITCH - bodyHeight) / 2, bandWidth, bodyHeight);
}

function drawLED(ctx: CanvasRenderingContext2D, part: any, definition: PartDefinition, scale: number, brightness: number) {
  const color = part.props?.color ?? "red";
  const led = LED_COLORS[color as keyof typeof LED_COLORS] ?? LED_COLORS.red;

  const { domeRadius, flangeRadius, legThickness, darkHaloRadius, lightHaloRadius, lightRingRadius, flatCut } = LED_DRAWING;
  const cx = definition.size.width / 2;
  const cy = definition.size.height - domeRadius - flatCut;

  // Glow
  if (brightness > 0) {
    const glow = mixRgbGlow({ [color]: brightness });
    const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, lightHaloRadius);
    gradient.addColorStop(0, glow.color);
    gradient.addColorStop(1, "transparent");
    ctx.fillStyle = gradient;
    ctx.globalAlpha = glow.strength * 0.9;
    ctx.beginPath();
    ctx.arc(cx, cy, lightHaloRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Body
  ctx.fillStyle = led.body;
  ctx.beginPath();
  ctx.arc(cx, cy, domeRadius, Math.PI, 0);
  ctx.lineTo(cx + domeRadius, cy + flatCut);
  ctx.lineTo(cx - domeRadius, cy + flatCut);
  ctx.closePath();
  ctx.fill();

  // Flange
  ctx.fillStyle = "#8a94a0";
  ctx.beginPath();
  ctx.arc(cx, cy + flatCut, flangeRadius, Math.PI, 0);
  ctx.lineTo(cx + flangeRadius, cy + flatCut + 2);
  ctx.lineTo(cx - flangeRadius, cy + flatCut + 2);
  ctx.closePath();
  ctx.fill();

  // Legs
  ctx.strokeStyle = "#8a9ba8";
  ctx.lineWidth = legThickness;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx - 5, cy + flatCut);
  ctx.lineTo(cx - 5, definition.size.height);
  ctx.moveTo(cx + 5, cy + flatCut);
  ctx.lineTo(cx + 5, definition.size.height);
  ctx.stroke();
}

function drawSevenSegment(ctx: CanvasRenderingContext2D, part: any, definition: PartDefinition, scale: number, brightness: number) {
  const color = part.props?.color ?? "red";
  const pitch = SEVEN_SEGMENT_PITCH;
  const segWidth = pitch * 0.16;
  const segLength = pitch * 0.7;
  const gap = pitch * 0.08;

  const segments = [
    { x: pitch, y: 0, w: segLength, h: segWidth }, // a
    { x: pitch * 2 - gap, y: pitch, w: segWidth, h: segLength }, // b
    { x: pitch * 2 - gap, y: pitch * 3 + gap, w: segWidth, h: segLength }, // c
    { x: pitch, y: pitch * 4 + gap * 2, w: segLength, h: segWidth }, // d
    { x: 0, y: pitch * 3 + gap, w: segWidth, h: segLength }, // e
    { x: 0, y: pitch, w: segWidth, h: segLength }, // f
    { x: pitch, y: pitch * 2, w: segLength, h: segWidth }, // g
  ];

  const led = LED_COLORS[color as keyof typeof LED_COLORS] ?? LED_COLORS.red;
  const activeColor = brightness > 0 ? mixRgbGlow({ [color]: brightness }).color : led.body;

  ctx.fillStyle = "#11131a";
  ctx.fillRect(0, 0, definition.size.width, definition.size.height);

  // Draw decimal point
  ctx.fillStyle = led.body;
  ctx.beginPath();
  ctx.arc(definition.size.width - pitch * 0.5, definition.size.height - pitch * 0.5, pitch * 0.12, 0, Math.PI * 2);
  ctx.fill();

  // For simplicity, just draw the segments as rectangles
  segments.forEach((seg, index) => {
    const isActive = brightness > 0.1; // Simplified
    ctx.fillStyle = isActive ? activeColor : "#333";
    ctx.fillRect(seg.x, seg.y, seg.w, seg.h);
  });
}

function drawLCD(ctx: CanvasRenderingContext2D, part: any, definition: PartDefinition, lcdDisplay?: any) {
  const theme = part.props?.theme ?? "blue";
  const backlight = lcdDisplay?.backlight ?? true;
  const lines = lcdDisplay?.lines ?? ["", ""];

  if (theme === "blue") {
    ctx.fillStyle = backlight ? "#0a1f3a" : "#05101a";
    ctx.strokeStyle = "#2a5a8a";
  } else {
    ctx.fillStyle = backlight ? "#0a2a0a" : "#051505";
    ctx.strokeStyle = "#2a6a2a";
  }

  ctx.fillRect(0, 0, definition.size.width, definition.size.height);
  ctx.strokeRect(0, 0, definition.size.width, definition.size.height);

  // Draw text
  ctx.fillStyle = backlight ? (theme === "blue" ? "#88ccff" : "#88ff88") : "#444";
  ctx.font = "12px monospace";
  ctx.textBaseline = "top";
  const charWidth = 6;
  const charHeight = 12;
  const startX = 5;
  const startY = 5;

  lines.forEach((line: string, row: number) => {
    ctx.fillText(line.padEnd(16, " "), startX, startY + row * (charHeight + 2));
  });

  // Custom characters
  const customChars = lcdDisplay?.customChars;
  if (customChars) {
    // Draw custom characters if needed
  }
}

function drawBattery(ctx: CanvasRenderingContext2D, part: any, definition: PartDefinition, scale: number) {
  const { width, height } = definition.size;
  ctx.fillStyle = "#333";
  ctx.fillRect(width * 0.1, 0, width * 0.8, height * 0.1); // Top cap
  ctx.fillRect(0, height * 0.1, width, height * 0.8); // Body
  ctx.strokeStyle = "#222";
  ctx.lineWidth = 1;
  ctx.strokeRect(0, height * 0.1, width, height * 0.8);

  // Plus/minus
  ctx.fillStyle = "#fff";
  ctx.font = "10px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("+", width / 2, height * 0.05);
  ctx.fillText("−", width / 2, height * 0.95);
}

function drawMotor(ctx: CanvasRenderingContext2D, part: any, definition: PartDefinition, scale: number, motorSpeed: number) {
  const { width, height } = definition.size;
  ctx.fillStyle = "#444";
  ctx.fillRect(0, 0, width, height);

  // Shaft
  ctx.fillStyle = "#888";
  ctx.fillRect(width / 2 - 2, height, 4, 10);

  // Speed indicator
  if (motorSpeed > 0) {
    ctx.fillStyle = `rgba(255, 201, 40, ${motorSpeed})`;
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, width / 2 - 2, 0, Math.PI * 2 * motorSpeed);
    ctx.lineTo(width / 2, height / 2);
    ctx.fill();
  }
}

function drawServo(ctx: CanvasRenderingContext2D, part: any, definition: PartDefinition, scale: number) {
  const { width, height } = definition.size;
  ctx.fillStyle = "#333";
  ctx.fillRect(0, 0, width, height);

  // Horn
  ctx.fillStyle = "#fff";
  ctx.fillRect(width / 2 - 1, height, 2, 15);
  ctx.fillRect(width / 2 - 8, height + 15, 16, 3);
}

function drawIC(ctx: CanvasRenderingContext2D, part: any, definition: PartDefinition, scale: number) {
  const { width, height } = definition.size;
  const pinCount = definition.pins.length;
  const pinsPerSide = pinCount / 2;
  const pinSpacing = height / (pinsPerSide + 1);

  // Body
  ctx.fillStyle = "#1a1a1a";
  ctx.fillRect(0, 0, width, height);

  // Notch
  ctx.fillStyle = "#333";
  ctx.beginPath();
  ctx.arc(width / 2, 0, width * 0.15, Math.PI, 0);
  ctx.fill();

  // Pins
  ctx.strokeStyle = "#888";
  ctx.lineWidth = 0.5;
  for (let i = 0; i < pinsPerSide; i++) {
    const y = (i + 1) * pinSpacing;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(-5, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(width, y);
    ctx.lineTo(width + 5, y);
    ctx.stroke();
  }

  // Label
  ctx.fillStyle = "#888";
  ctx.font = "8px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(definition.label, width / 2, height / 2 + 3);
}

function drawTransistor(ctx: CanvasRenderingContext2D, part: any, definition: PartDefinition, scale: number) {
  const { width, height } = definition.size;
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 1.5;

  // Collector
  ctx.beginPath();
  ctx.moveTo(width / 2, 0);
  ctx.lineTo(0, height / 2);
  ctx.stroke();

  // Emitter
  ctx.beginPath();
  ctx.moveTo(width / 2, 0);
  ctx.lineTo(width, height / 2);
  ctx.stroke();

  // Base
  ctx.beginPath();
  ctx.moveTo(width / 2, height / 2);
  ctx.lineTo(width / 2, height);
  ctx.stroke();

  // Arrow
  const isNPN = part.type === "transistor-npn";
  ctx.beginPath();
  ctx.moveTo(width / 2, height / 2);
  if (isNPN) {
    ctx.lineTo(width / 2 - 5, height / 2 + 8);
    ctx.lineTo(width / 2 + 5, height / 2 + 8);
  } else {
    ctx.lineTo(width / 2 - 5, height / 2 - 8);
    ctx.lineTo(width / 2 + 5, height / 2 - 8);
  }
  ctx.closePath();
  ctx.fillStyle = "#fff";
  ctx.fill();
}

function drawMOSFET(ctx: CanvasRenderingContext2D, part: any, definition: PartDefinition, scale: number) {
  const { width, height } = definition.size;
  const isNChannel = part.type === "mosfet-n";

  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 1.5;

  // Source-Drain line
  ctx.beginPath();
  ctx.moveTo(5, height / 2);
  ctx.lineTo(width - 5, height / 2);
  ctx.stroke();

  // Gate
  ctx.beginPath();
  ctx.moveTo(width / 2, 0);
  ctx.lineTo(width / 2, height / 2 - 5);
  ctx.stroke();

  // Channel
  if (isNChannel) {
    ctx.strokeStyle = "#888";
    ctx.beginPath();
    ctx.moveTo(5, height / 2);
    ctx.lineTo(width - 5, height / 2);
    ctx.stroke();
    // Arrow
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.moveTo(width / 2, height / 2 - 5);
    ctx.lineTo(width / 2 - 5, height / 2);
    ctx.lineTo(width / 2 + 5, height / 2);
    ctx.closePath();
    ctx.fill();
  } else {
    // P-channel symbol
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(width / 2, height / 2 - 5, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRelay(ctx: CanvasRenderingContext2D, part: any, definition: PartDefinition, scale: number) {
  const { width, height } = definition.size;
  ctx.fillStyle = "#222";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "#444";
  ctx.strokeRect(0, 0, width, height);

  // Coil symbol
  ctx.strokeStyle = "#888";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const x = 5 + i * 12;
    ctx.moveTo(x, 5);
    ctx.lineTo(x, 15);
  }
  ctx.stroke();

  // Contacts
  ctx.fillStyle = "#fff";
  ctx.font = "8px sans-serif";
  ctx.fillText("COM", 5, 25);
  ctx.fillText("NO", 5, 35);
  ctx.fillText("NC", 5, 45);
}

function drawGeneric(ctx: CanvasRenderingContext2D, part: any, definition: PartDefinition, scale: number) {
  const { width, height } = definition.size;

  // Body
  ctx.fillStyle = PART_BODY_FILL;
  ctx.strokeStyle = PART_BODY_STROKE;
  ctx.lineWidth = 1;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeRect(0, 0, width, height);

  // Label
  ctx.fillStyle = "#888";
  ctx.font = "10px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(definition.label, width / 2, height / 2 + 3);
}

export function PartRenderer({
  part,
  scale,
  viewport,
  selected,
  brightness,
  motorSpeed,
  failed,
  lcdDisplay,
  pressed,
  switchOn,
}: PartRendererProps) {
  const definition = definitionOf(part.type);
  const pos = part.position;
  const rot = part.rotation;
  const flipX = part.flipX === true;
  const flipY = part.flipY === true;
  const { width, height } = definition.size;
  const dragOrigin = useRef<{ x: number; y: number } | null>(null);

  /**
   * Paints the part body. Konva hands us its own `Context` wrapper, which
   * implements the same Canvas2D surface the painters are written against.
   */
  const paint = (context: unknown): void => {
    const ctx = context as PartContext;
    ctx.save();
    ctx.scale(1, 1);

    // Draw based on part type
    switch (part.type) {
      case "breadboard":
      case "breadboard-small":
      case "breadboard-mini":
        drawBreadboard(ctx, part, definition, scale);
        break;
      case "resistor":
        drawResistor(ctx, part, definition, scale);
        break;
      case "led":
        drawLED(ctx, part, definition, scale, brightness);
        break;
      case "seven-segment":
        drawSevenSegment(ctx, part, definition, scale, brightness);
        break;
      case "lcd-16x2":
      case "lcd-16x2-i2c":
        drawLCD(ctx, part, definition, lcdDisplay);
        break;
      case "battery-aa":
      case "battery-9v":
      case "power-supply":
        drawBattery(ctx, part, definition, scale);
        break;
      case "dc-motor":
      case "gear-motor":
      case "vibration-motor":
        drawMotor(ctx, part, definition, scale, motorSpeed);
        break;
      case "servo":
        drawServo(ctx, part, definition, scale);
        break;
      case "ic-555":
      case "ic-556":
      case "opamp-741":
      case "comparator-lm393":
      case "comparator-lm339":
      case "optocoupler-4n35":
      case "l293d":
      case "74hc00":
      case "74hc02":
      case "74hc04":
      case "74hc08":
      case "74hc10":
      case "74hc11":
      case "74hc14":
      case "74hc20":
      case "74hc21":
      case "74hc27":
      case "74hc32":
      case "74hc73":
      case "74hc74":
      case "74hc75":
      case "74hc86":
      case "74hc93":
      case "74hc131":
      case "74hc132":
      case "74hc283":
      case "74hc4017":
      case "74hc595":
      case "cd4511":
        drawIC(ctx, part, definition, scale);
        break;
      case "transistor-npn":
      case "transistor-pnp":
        drawTransistor(ctx, part, definition, scale);
        break;
      case "mosfet-n":
      case "mosfet-p":
      case "tip120":
        drawMOSFET(ctx, part, definition, scale);
        break;
      case "relay-spdt":
      case "relay-dpdt":
        drawRelay(ctx, part, definition, scale);
        break;
      default:
        drawGeneric(ctx, part, definition, scale);
    }

    // Selection highlight
    if (selected) {
      ctx.strokeStyle = "#ffc928";
      ctx.lineWidth = 2 / scale;
      ctx.setLineDash([4 / scale, 4 / scale]);
      ctx.strokeRect(
        -4 / scale,
        -4 / scale,
        definition.size.width + 8 / scale,
        definition.size.height + 8 / scale,
      );
      ctx.setLineDash([]);
    }

    // Failed indicator
    if (failed) {
      ctx.fillStyle = "rgba(229, 72, 77, 0.5)";
      ctx.fillRect(0, 0, definition.size.width, definition.size.height);
    }

    ctx.restore();
  };

  return (
    <Group
      x={pos.x + width / 2}
      y={pos.y + height / 2}
      offsetX={width / 2}
      offsetY={height / 2}
      rotation={rot}
      scaleX={flipX ? -1 : 1}
      scaleY={flipY ? -1 : 1}
      draggable
      onClick={(event) => {
        event.cancelBubble = true;
        const additive = event.evt?.shiftKey === true;
        useCircuitStore.getState().selectParts([part.id], additive);
      }}
      onTap={(event) => {
        event.cancelBubble = true;
        useCircuitStore.getState().selectParts([part.id]);
      }}
      onDragStart={(event) => {
        event.cancelBubble = true;
        useCircuitStore.getState().beginTransientEdit();
        const state = useCircuitStore.getState();
        if (!state.selectedPartIds.includes(part.id)) state.selectParts([part.id]);
        dragOrigin.current = { x: pos.x, y: pos.y };
      }}
      onDragMove={(event) => {
        event.cancelBubble = true;
        // Konva reports the node's centre; the part's top-left follows it.
        const nextX = event.target.x() - width / 2;
        const nextY = event.target.y() - height / 2;
        useCircuitStore.getState().movePart(part.id, { x: nextX, y: nextY });
      }}
      onDragEnd={(event) => {
        event.cancelBubble = true;
        const nextX = event.target.x() - width / 2;
        const nextY = event.target.y() - height / 2;
        useCircuitStore.getState().movePart(part.id, { x: nextX, y: nextY });
      }}
    >
      <Shape sceneFunc={paint} listening={false} />
      {/* Transparent hit target so the part stays clickable on the canvas. */}
      <Rect
        x={0}
        y={0}
        width={width}
        height={height}
        fill="transparent"
      />
    </Group>
  );
}

export default PartRenderer;