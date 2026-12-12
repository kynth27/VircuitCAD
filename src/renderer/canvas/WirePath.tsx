import { Group, Line, Circle, Rect } from "react-konva";
import { pinWorldPosition } from "./geometry.js";

export interface WirePathProps {
  wire: {
    id: string;
    from: { partId: string; pinId: string };
    to: { partId: string; pinId: string };
    color: string;
    waypoints: { x: number; y: number }[];
  };
  scale: number;
  parts: any[];
  selected: boolean;
  onDragWaypoints: (waypoints: { x: number; y: number }[]) => void;
  onSetEndpoint: (end: "from" | "to", ref: { partId: string; pinId: string }) => void;
}

function wirePoints(wire: any, parts: any[]): { x: number; y: number }[] {
  const fromPart = parts.find((p) => p.id === wire.from.partId);
  const toPart = parts.find((p) => p.id === wire.to.partId);
  if (!fromPart || !toPart) return [];
  const from = pinWorldPosition(fromPart, wire.from.pinId);
  const to = pinWorldPosition(toPart, wire.to.pinId);
  return [from, ...wire.waypoints, to];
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

export function WirePath({
  wire,
  scale,
  parts,
  selected,
  onDragWaypoints,
  onSetEndpoint,
}: WirePathProps) {
  const points = wirePoints(wire, parts);
  if (points.length < 2) return null;

  const strokeWidth = selected ? 3 / scale : 2 / scale;
  const hitStrokeWidth = 12 / scale;

  // Build line segments
  const segments: Array<{ from: { x: number; y: number }; to: { x: number; y: number } }> = [];
  for (let i = 1; i < points.length; i++) {
    segments.push({ from: points[i - 1], to: points[i] });
  }

  const handleWaypointDrag = (index: number, event: any) => {
    const newPoints = [...wire.waypoints];
    newPoints[index] = { x: event.target.x(), y: event.target.y() };
    onDragWaypoints(newPoints);
  };

  return (
    <Group>
      {/* Wire segments */}
      {segments.map((segment, index) => (
        <Line
          key={index}
          points={[segment.from.x, segment.from.y, segment.to.x, segment.to.y]}
          stroke={wire.color}
          strokeWidth={strokeWidth}
          hitStrokeWidth={hitStrokeWidth}
          strokeLineCap="round"
          strokeLineJoin="round"
          listening={false}
        />
      ))}

      {/* Waypoint handles */}
      {wire.waypoints.map((wp, index) => (
        <Circle
          key={index}
          x={wp.x}
          y={wp.y}
          radius={6 / scale}
          fill="#ffc928"
          stroke="#fff"
          strokeWidth={1.5 / scale}
          hitStrokeWidth={12 / scale}
          draggable
          onDragMove={(event) => handleWaypointDrag(index, event)}
          onDragEnd={() => onDragWaypoints(wire.waypoints)}
        />
      ))}

      {/* Add bend handle (on longest segment) */}
      {(() => {
        const anchor = addBendAnchor(points);
        if (!anchor) return null;
        return (
          <Rect
            x={anchor.x - 6 / scale}
            y={anchor.y - 6 / scale}
            width={12 / scale}
            height={12 / scale}
            fill="#ffc928"
            stroke="#fff"
            strokeWidth={1.5 / scale}
            hitStrokeWidth={12 / scale}
            draggable
            onDragMove={(event) => {
              // Add new waypoint at this position
              const newPoints = [...wire.waypoints];
              // Find which segment this anchor belongs to and insert waypoint
              // Simplified: just add at the end for now
              newPoints.push({ x: event.target.x(), y: event.target.y() });
              onDragWaypoints(newPoints);
            }}
          />
        );
      })()}

      {/* Endpoint drop targets */}
      {points.length >= 2 && (
        <>
          <Circle
            x={points[0].x}
            y={points[0].y}
            radius={10 / scale}
            fill="transparent"
            stroke={wire.color}
            strokeWidth={3 / scale}
            opacity={0.3}
            listening={false}
          />
          <Circle
            x={points[points.length - 1].x}
            y={points[points.length - 1].y}
            radius={10 / scale}
            fill="transparent"
            stroke={wire.color}
            strokeWidth={3 / scale}
            opacity={0.3}
            listening={false}
          />
        </>
      )}
    </Group>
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

export default WirePath;