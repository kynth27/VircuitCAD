import { create } from "zustand";
import { useCircuitStore } from "./circuitStore.js";
import { useSketchStore } from "./sketchStore.js";
import { useViewportStore } from "./viewportStore.js";
import { useNotificationStore } from "./notificationStore.js";
import { serializeProject, parseProjectText, type CircuitDocument } from "../../shared/index.js";

interface RecentEntry { id: string; path: string; label: string; }

interface ProjectState {
  currentProjectPath: string | null;
  currentProjectName: string | null;
  isDirty: boolean;
  recentFiles: RecentEntry[];

  newProject: () => void;
  openProject: (path: string, project: CircuitDocument) => void;
  saveProject: (path?: string) => Promise<string | null>;
  saveProjectAs: () => Promise<string | null>;
  markClean: () => void;
  markDirty: () => void;
  loadRecent: () => Promise<void>;
  openRecent: (id: string) => Promise<void>;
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
  currentProjectName: "untitled",
  isDirty: false,
  recentFiles: [],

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
    const doc = (project as any).circuit ?? project;
    useCircuitStore.getState().replaceDocument(doc);
    if (typeof (project as any).sketch === "string") {
      useSketchStore.getState().setSource((project as any).sketch);
    }
    if ((project as any).viewport) {
      try { useViewportStore.getState().setViewport((project as any).viewport); } catch {}
    } else {
      useViewportStore.getState().reset();
    }
    set({ currentProjectPath: path, currentProjectName: (project as any).name ?? (project as any)?.metadata?.name ?? "untitled", isDirty: false });
    reportWindowState();
    void get().loadRecent();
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
      void get().loadRecent();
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
        set({ currentProjectPath: result.path, currentProjectName: (project as any).name ?? get().currentProjectName ?? "untitled", isDirty: false });
        reportWindowState();
        void get().loadRecent();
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

  async loadRecent() {
    const api = (window as any).api;
    if (typeof api?.recentList !== "function") return;
    try {
      const entries = await api.recentList();
      if (Array.isArray(entries)) set({ recentFiles: entries });
    } catch {}
  },

  async openRecent(id: string) {
    const api = (window as any).api;
    if (typeof api?.recentOpen !== "function") return;
    try {
      const opened = await api.recentOpen({ id });
      if (opened && opened.kind === "project" && opened.project) {
        get().openProject(opened.path, opened.project);
        if (opened.project.sketch) useSketchStore.getState().setSource(opened.project.sketch);
      } else if (opened && opened.kind === "sketch" && typeof opened.text === "string") {
        useSketchStore.getState().setSource(opened.text);
      }
      await get().loadRecent();
    } catch (error) {
      useNotificationStore.getState().add({ type: "error", message: `Failed to open recent file: ${error}` });
    }
  },
}));

if (typeof window !== "undefined") {
  (window as any).__LCD_PROJECT_STORE__ = useProjectStore;
}