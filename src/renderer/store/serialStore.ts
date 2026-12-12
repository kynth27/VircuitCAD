import { create } from "zustand";

interface SerialLine {
  text: string;
  timestamp: number;
  direction: "in" | "out";
}

interface SerialBuffer {
  lines: SerialLine[];
  maxLines: number;
}

function createSerialBuffer(): SerialBuffer {
  return { lines: [], maxLines: 10000 };
}

function appendSerialText(buffer: SerialBuffer, text: string, direction: "in" | "out" = "out"): SerialBuffer {
  const newLines = text.split("\n").map((line) => ({
    text: line,
    timestamp: Date.now(),
    direction,
  }));
  const allLines = [...buffer.lines, ...newLines];
  if (allLines.length > buffer.maxLines) {
    allLines.splice(0, allLines.length - buffer.maxLines);
  }
  return { ...buffer, lines: allLines };
}

interface SerialState {
  buffer: SerialBuffer;
  baudRate: number;
  appendText: (text: string) => void;
  appendBytes: (bytes: Uint8Array) => void;
  setBaudRate: (baudRate: number) => void;
  clear: () => void;
}

const decoder = new TextDecoder();

export const useSerialStore = create<SerialState>()((set, get) => ({
  buffer: createSerialBuffer(),
  baudRate: 9600,
  appendText(text) {
    set({ buffer: appendSerialText(get().buffer, text, "out") });
  },
  appendBytes(bytes) {
    set({ buffer: appendSerialText(get().buffer, decoder.decode(bytes), "in") });
  },
  setBaudRate(baudRate) {
    set({ baudRate });
  },
  clear() {
    set({ buffer: createSerialBuffer() });
  },
}));

if (typeof window !== "undefined") {
  (window as any).__LCD_SERIAL_STORE__ = useSerialStore;
}