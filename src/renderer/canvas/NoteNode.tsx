import { Group, Rect, Text } from "react-konva";
import { useCircuitStore } from "../store/circuitStore.js";

/** Computes the height of a note based on its text content. */
function noteHeight(text: string): number {
  const lines = text.split("\n").length;
  return 40 + lines * 20;
}

/** A sticky note that lives in world space and is edited from the inspector. */
export function NoteNode({ note, selected, routing, scale }: {
  note: { id: string; text: string; position: { x: number; y: number } };
  selected: boolean;
  routing: boolean;
  scale: number;
}) {
  const moveNote = useCircuitStore((state) => state.moveNote);
  const beginTransientEdit = useCircuitStore((state) => state.beginTransientEdit);
  const commitTransientEdit = useCircuitStore((state) => state.commitTransientEdit);
  const selectNote = useCircuitStore((state) => state.selectNote);
  const height = noteHeight(note.text);

  const select = (event: any) => {
    event.cancelBubble = true;
    selectNote(note.id);
  };

  return (
    <Group
      x={note.position.x}
      y={note.position.y}
      name="circuit-note"
      draggable={!routing}
      onDragStart={() => {
        beginTransientEdit();
      }}
      onDragMove={(event) => {
        moveNote(note.id, {
          x: event.target.x(),
          y: event.target.y(),
        });
      }}
      onDragEnd={() => {
        commitTransientEdit();
      }}
      onClick={select}
    >
      <Rect
        x={0}
        y={0}
        width={220}
        height={height}
        fill="#fffbcc"
        stroke={selected ? "#ffc928" : "#e5d68a"}
        strokeWidth={selected ? 2 / scale : 1 / scale}
        shadowColor="rgba(0,0,0,0.3)"
        shadowBlur={4 / scale}
        shadowOffset={{ x: 1 / scale, y: 1 / scale }}
        shadowOpacity={0.3}
        cornerRadius={4}
        listening={!routing}
      />
      <Text
        x={8}
        y={8}
        width={204}
        height={height - 16}
        text={note.text}
        fontSize={12 / scale}
        fontFamily="system-ui, sans-serif"
        fill="#2d2d2d"
        lineHeight={1.3}
        listening={false}
      />
      {selected && (
        <Rect
          x={-4 / scale}
          y={-4 / scale}
          width={220 + 8 / scale}
          height={height + 8 / scale}
          stroke="#ffc928"
          strokeWidth={2 / scale}
          dash={[4 / scale, 4 / scale]}
          listening={false}
        />
      )}
    </Group>
  );
}