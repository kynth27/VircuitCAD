import { create } from "zustand";
import { useCircuitStore } from "./circuitStore.js";
import { useSketchStore } from "./sketchStore.js";
import { useViewportStore } from "./viewportStore.js";
import { useNotificationStore } from "./notificationStore.js";
import { serializeProject, parseProjectText, type CircuitDocument } from "../../shared/index.js";

interface ProjectState {
  currentProjectPath: string | null;
  currentProjectName: string | null;
  isDirty: boolean;

  newProject: () => void;
  openProject: (path: string, project: CircuitDocument) => void;
  saveProject: (path?: string) => Promise<string | null>;
  saveProjectAs: () => Promise<string | null>;
  markClean: () => void;
  markDirty: () => void;
}

/**
 * Tells the main process whether this window holds unsaved work, so the
 * close guard can ask before the window disappears.
 */
export function reportWindowState(): void {
  const api = (window as any).api;
  if (typeof api?.reportWindowState !== "function") return;
  const state = useProjectStore.getState();
  void api.reportWindowState({
    dirty: state.isDirty,
    name: state.currentProjectName ?? "untitled",
  });
}

export const useProjectStore = create<ProjectState>()((set, get) => ({
  currentProjectPath: null,
  currentProjectName: null,
  isDirty: false,

  newProject() {
    useCircuitStore.getState().replaceDocument({ version: 1, parts: [], wires: [], notes: [] });
    useSketchStore.getState().setSource(`// VircuitCAD — Arduino sketch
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
`);
    useViewportStore.getState().reset();
    set({ currentProjectPath: null, currentProjectName: "untitled", isDirty: false });
    reportWindowState();
  },

  openProject(path: string, project: CircuitDocument) {
    useCircuitStore.getState().replaceDocument(project);
    useViewportStore.getState().reset();
    set({ currentProjectPath: path, currentProjectName: (project as any).name ?? "untitled", isDirty: false });
    reportWindowState();
  },

  async saveProject(path?: string) {
    const targetPath = path ?? get().currentProjectPath;
    if (!targetPath) return get().saveProjectAs();
    const project = {
      format: "vircuit-project",
      version: 2,
      metadata: {
        created_at: new Date().toISOString(),
        app_version: "0.5.0-beta.3",
      },
      viewport: useViewportStore.getState().viewport,
      name: get().currentProjectName ?? "untitled",
      circuit: useCircuitStore.getState().document,
      sketch: useSketchStore.getState().source,
    };
    const serialized = serializeProject(project as any);
    try {
      await (window as any).api.saveProject({ project, path: targetPath });
      set({ currentProjectPath: targetPath, isDirty: false });
      reportWindowState();
      useNotificationStore.getState().add({ type: "success", message: "Project saved" });
      return targetPath;
    } catch (error) {
      useNotificationStore.getState().add({ type: "error", message: `Failed to save: ${error}` });
      return null;
    }
  },

  async saveProjectAs() {
    const project = {
      format: "vircuit-project",
      version: 2,
      metadata: {
        created_at: new Date().toISOString(),
        app_version: "0.5.0-beta.3",
      },
      viewport: useViewportStore.getState().viewport,
      name: get().currentProjectName ?? "untitled",
      circuit: useCircuitStore.getState().document,
      sketch: useSketchStore.getState().source,
    };
    try {
      const result = await (window as any).api.saveProject({ project, path: null });
      if (result?.path) {
        set({ currentProjectPath: result.path, isDirty: false });
        reportWindowState();
        useNotificationStore.getState().add({ type: "success", message: "Project saved" });
        return result.path;
      }
      return null;
    } catch (error) {
      useNotificationStore.getState().add({ type: "error", message: `Failed to save: ${error}` });
      return null;
    }
  },

  markClean() {
    set({ isDirty: false });
    reportWindowState();
  },

  markDirty() {
    set({ isDirty: true });
    reportWindowState();
  },
}));

if (typeof window !== "undefined") {
  (window as any).__LCD_PROJECT_STORE__ = useProjectStore;
}