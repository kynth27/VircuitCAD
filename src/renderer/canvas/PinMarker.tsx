import { Group, Circle, Rect } from "react-konva";

const PIN_TARGET_FILL = "#ffc928";
const PIN_TARGET_RING = "#ffe27a";
const HEADER_PIN_FILL = "#d9b24a";

export interface PinMarkerProps {
  partId: string;
  pinId: string;
  partType: string;
  position: { x: number; y: number };
  scale: number;
  state: "idle" | "hovered" | "target" | "active" | "error" | "focused" | "connected";
  connectedColor: string | null;
  partColor: string;
  pinStyle?: "normal" | "header";
  onHover: (ref: { partId: string; pinId: string } | null) => void;
  onPointerDown: (ref: { partId: string; pinId: string }, event: any) => void;
  labelBox?: { x: number; y: number; width: number; height: number } | null;
}

export function PinMarker({
  partId,
  pinId,
  partType,
  position,
  scale,
  state,
  connectedColor,
  partColor,
  pinStyle = "normal",
  onHover,
  onPointerDown,
  labelBox,
}: PinMarkerProps) {
  const ref = { partId, pinId };
  const header = pinStyle === "header";
  const breadboard = partType?.startsWith("breadboard") === true;
  const sevenSegment = partType === "seven-segment";
  const ledPin = partType === "led";
  const rgbLedPin = partType === "rgb-led-4";

  const connected = breadboard && connectedColor !== null;
  const error = state === "error";
  const focused = state === "focused";
  const stateRingColor = error
    ? "#e5484d"
    : focused
      ? "#6fb3ff"
      : connected
        ? "#1d4ed8"
        : state === "active"
          ? "#FFC928"
          : state === "target" || state === "hovered"
            ? "#6fb3ff"
            : null;
  const stateRingWidth = error ? 4 : focused ? 3.5 : connected ? 3 : 2.2;

  const connectedFill = !breadboard && !ledPin && connectedColor ? connectedColor : null;
  const fill =
    connectedFill ??
    (ledPin
      ? "#ff8a8f"
      : state === "active"
        ? "#ffc928"
        : state === "target"
          ? PIN_TARGET_FILL
          : state === "hovered"
            ? "#6fb3ff"
            : header
              ? HEADER_PIN_FILL
              : breadboard
                ? "transparent"
                : "#b7d2ef");

  const padRingStroke = error
    ? "#e5484d"
    : focused
      ? "#6fb3ff"
      : connectedColor
        ? connectedColor
        : state === "active"
          ? "#ffc928"
          : state === "target"
            ? PIN_TARGET_RING
            : state === "hovered"
              ? "#6fb3ff"
              : "#8b95a5";

  const ledPinStroke = ledPin
    ? error
      ? "#e5484d"
      : focused || state === "hovered"
        ? "#ffc928"
        : connected || connectedColor
          ? "#1d4ed8"
          : state === "active" || state === "target"
            ? "#ffc928"
            : "#0a1627"
    : undefined;

  const sevenSegmentRingRadius = 0; // Simplified

  const radius = sevenSegment ? 0 : Math.max(1.5, 4 / scale);
  const pinSize = Math.max(3, 8 / scale);
  const ringSize = pinSize * (state === "target" ? 3.2 : 2.4);
  const ringStroke = state === "active" ? "#ffc928" : state === "target" ? PIN_TARGET_RING : "#6fb3ff";
  const pinStroke = ledPin ? ledPinStroke : breadboard ? "rgba(0, 0, 0, 0.01)" : void 0;

  return (
    <Group>
      {sevenSegment && stateRingColor !== null && (
        <Circle
          x={position.x}
          y={position.y}
          radius={sevenSegmentRingRadius}
          fill="#0b0d12"
          stroke={padRingStroke}
          strokeWidth={1.2 / scale}
          shadowColor={stateRingColor}
          shadowBlur={stateRingColor === null ? 0 : 6 / scale}
          shadowOpacity={stateRingColor === null ? 0 : 0.7}
          listening={false}
        />
      )}
      {breadboard && stateRingColor !== null && (
        <Circle
          x={position.x}
          y={position.y}
          radius={5.5 / scale}
          fill="transparent"
          stroke={stateRingColor}
          strokeWidth={stateRingWidth / scale}
          shadowColor={state === "hovered" || focused ? stateRingColor : void 0}
          shadowBlur={state === "hovered" || focused ? 10 / scale : 0}
          shadowOpacity={state === "hovered" || focused ? 0.8 : 0}
          listening={false}
        />
      )}
      {state !== "idle" && !breadboard && !sevenSegment && (
        header
          ? (
            <Rect
              x={position.x - ringSize / 2}
              y={position.y - ringSize / 2}
              width={ringSize}
              height={ringSize}
              cornerRadius={0}
              fill={state === "target" ? PIN_TARGET_RING : "transparent"}
              opacity={state === "target" ? 0.18 : 1}
              stroke={ringStroke}
              strokeWidth={(state === "target" ? 2.5 : 1.5) / scale}
              listening={false}
            />
          )
          : (
            <Circle
              x={position.x}
              y={position.y}
              radius={radius * (state === "target" ? 3.4 : 2.6)}
              fill={state === "target" ? PIN_TARGET_RING : "transparent"}
              opacity={state === "target" ? 0.18 : 1}
              stroke={ringStroke}
              strokeWidth={(state === "target" ? 2.5 : 1.5) / scale}
              listening={false}
            />
          )
      )}
      {header
        ? (
          <Rect
            x={position.x - pinSize / 2}
            y={position.y - pinSize / 2}
            width={pinSize}
            height={pinSize}
            cornerRadius={0}
            fill={fill}
            stroke="#6f5418"
            strokeWidth={0.6 / scale}
            hitStrokeWidth={10 / scale}
            onMouseEnter={() => onHover(ref)}
            onMouseLeave={() => onHover(null)}
            onMouseDown={(event) => {
              event.cancelBubble = true;
              onPointerDown(ref, event);
            }}
          />
        )
        : (
          <Circle
            x={position.x}
            y={position.y}
            radius={radius}
            fill={fill}
            stroke={pinStroke}
            strokeWidth={breadboard && !ledPin ? 0.01 / scale : ledPin ? 1.5 / scale : void 0}
            hitStrokeWidth={8 / scale}
            onMouseEnter={() => onHover(ref)}
            onMouseLeave={() => onHover(null)}
            onMouseDown={(event) => {
              event.cancelBubble = true;
              onPointerDown(ref, event);
            }}
          />
        )}
      {breadboard &&
        (state === "hovered" || focused) && (
          <>
            <Circle
              x={position.x}
              y={position.y}
              radius={4 / scale}
              fill={state === "hovered" ? "#6fb3ff" : "#ffc928"}
              opacity={0.2}
              listening={false}
            />
          </>
        )}
    </Group>
  );
}