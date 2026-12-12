import { create } from "zustand";
import { useProjectStore } from "./projectStore.js";

const DEFAULT_SKETCH = `// VircuitCAD — Arduino sketch
int ledPin = 13;

void setup() {
  pinMode(ledPin, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  digitalWrite(ledPin, HIGH);
  Serial.println("LED on");
  delay(500);
  digitalWrite(ledPin, LOW);
  Serial.println("LED off");
  delay(500);
}
`;

interface Diagnostic {
  severity: "error" | "warning" | "note";
  line: number | null;
  column: number | null;
  message: string;
}

interface LibraryInfo {
  name: string;
  version: string | null;
  author: string | null;
  origin: "toolchain" | "user" | "project";
}

interface MemoryUsage {
  flashBytes: number;
  flashCapacity: number;
  ramBytes: number;
  ramCapacity: number;
}

interface ToolchainStatus {
  available: boolean;
  detail: string;
  avrGcc: string | null;
  arduinoCore: string | null;
}

interface SketchState {
  source: string;
  phase: "idle" | "building" | "succeeded" | "failed";
  diagnostics: Diagnostic[];
  libraries: LibraryInfo[];
  memory: MemoryUsage | null;
  hex: string | null;
  durationMs: number | null;
  lastBuiltSource: string | null;
  toolchain: ToolchainStatus | null;
  buildError: string | null;

  setSource: (source: string) => void;
  build: () => Promise<void>;
  refreshToolchain: () => Promise<void>;
  clearBuild: () => void;
}

export const useSketchStore = create<SketchState>()((set, get) => ({
  source: DEFAULT_SKETCH,
  phase: "idle",
  diagnostics: [],
  libraries: [],
  memory: null,
  hex: null,
  durationMs: null,
  lastBuiltSource: null,
  toolchain: null,
  buildError: null,

  setSource(source) {
    set({ source });
  },

  async build() {
    if (get().phase === "building") return;
    set({ phase: "building", buildError: null });
    const source = get().source;
    let result;
    try {
      /* The project folder lets the compiler see `<project>/libraries/`. */
      const projectPath = useProjectStore.getState().currentProjectPath;
      const separator = Math.max(
        projectPath === null ? -1 : projectPath.lastIndexOf("/"),
        projectPath === null ? -1 : projectPath.lastIndexOf("\\"),
      );
      result = await (window as any).api.compile({
        sketch: source,
        projectDir:
          separator <= 0 ? undefined : projectPath!.slice(0, separator),
      });
    } catch (error) {
      set({
        phase: "failed",
        diagnostics: [],
        libraries: [],
        memory: null,
        hex: null,
        durationMs: null,
        buildError: error instanceof Error ? error.message : String(error),
      });
      return;
    }
    set({
      phase: result.ok ? "succeeded" : "failed",
      diagnostics: [...result.diagnostics],
      libraries: result.libraries ?? [],
      memory: result.memory,
      hex: result.hex,
      durationMs: result.durationMs,
      lastBuiltSource: result.ok ? source : get().lastBuiltSource,
      buildError: null,
    });
  },

  async refreshToolchain() {
    try {
      set({ toolchain: await (window as any).api.toolchainStatus() });
    } catch (error) {
      set({
        toolchain: {
          available: false,
          detail: error instanceof Error ? error.message : String(error),
          avrGcc: null,
          arduinoCore: null,
        },
      });
    }
  },

  clearBuild() {
    set({
      phase: "idle",
      diagnostics: [],
      libraries: [],
      memory: null,
      hex: null,
      durationMs: null,
      buildError: null,
    });
  },
}));