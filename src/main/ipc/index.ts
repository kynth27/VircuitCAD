import { ipcMain, dialog, shell, BrowserWindow, app, session } from "electron";
import { join, dirname } from "node:path";
import { existsSync } from "node:fs";
import { IpcChannels } from "../../shared/ipc.js";
import {
  compileRequestSchema,
  pingRequestSchema,
  saveProjectRequestSchema,
  exportSketchRequestSchema,
  exportHexRequestSchema,
  exportPngRequestSchema,
  exportPdfRequestSchema,
  openSampleRequestSchema,
  installLibraryRequestSchema,
  removeLibraryRequestSchema,
  revealLibrariesRequestSchema,
  onlineIndexRequestSchema,
  onlineLibrarySearchSchema,
  onlineLibraryInstallSchema,
  reportWindowStateSchema,
  saveResultSchema,
  confirmDiscardSchema,
  autosaveRequestSchema,
  recentOpenRequestSchema,
  openPathRequestSchema,
  projectFileSchema,
  withExtension,
  openKindForPath,
} from "../../shared/index.js";
import {
  compileSketch,
  readToolchainStatus,
  resolveToolchain,
  libraryRoots,
} from "../services/compiler.js";
import {
  openFile,
  writeProjectFile,
  writeSketchFile,
  writePngFile,
  writePdfFile,
  writeHexFile,
} from "../services/projectFiles.js";
import { listSamples, readSample } from "../services/sampleFiles.js";
import {
  listInstalledLibraries,
  installLibraryArchive,
  removeInstalledLibrary,
  revealLibrariesFolder,
  libraryRootFor,
  userLibrariesFolder,
  projectLibrariesFolder,
} from "../services/libraryManager.js";
import {
  refreshOnlineIndex,
  searchOnlineLibraries,
  installOnlineLibrary,
  readCatalogueMeta,
} from "../services/libraryRegistry.js";

/** Example projects ship beside the app resources, not inside the asar. */
function samplesDirectory(): string {
  const candidates = [
    join(process.resourcesPath, "samples"),
    join(app.getAppPath(), "resources", "samples"),
    join(process.cwd(), "resources", "samples"),
  ];
  return candidates.find((candidate) => existsSync(candidate)) ?? candidates[1];
}

/** File paths handed to the app before a renderer was ready to receive them. */
export const pendingLaunchPaths: string[] = [];

/** Launch paths for windows that are still starting up. */
export const windowLaunchPaths = new WeakMap<Electron.WebContents, string>();

/** Queues a launch path for the next available window. */
export function queueLaunchPath(path: string): void {
  pendingLaunchPaths.push(path);
}

/** Queues a launch path for a specific window. */
export function queueWindowLaunchPath(window: Electron.BrowserWindow, path: string): void {
  windowLaunchPaths.set(window.webContents, path);
}

/** Routes a file opened by the OS to a window. */
export function acceptOpenedFile(mainWindow: Electron.BrowserWindow | null, createWindow: (path: string) => Electron.BrowserWindow, focusWindow: (window: Electron.BrowserWindow) => void, path: string): Electron.BrowserWindow | null {
  const window = mainWindow;
  if (window === null) {
    queueLaunchPath(path);
    return null;
  }
  if (window.webContents.isLoadingMainFrame()) {
    queueLaunchPath(path);
    focusWindow(window);
    return window;
  }
  const opened = createWindow(path);
  focusWindow(opened);
  return opened;
}

/** Recovery directory. */
export function userDataDirectory(): string {
  return app.getPath("userData");
}

export function recoveryDirectory(): string {
  return join(userDataDirectory(), "recovery");
}

export function recoveryMarkerFile(): string {
  return join(recoveryDirectory(), "session.json");
}

export async function ensureRecoveryDirectory(): Promise<void> {
  const { mkdir } = await import("node:fs/promises");
  await mkdir(recoveryDirectory(), { recursive: true });
}

export async function writeRecoveryMarker(): Promise<void> {
  const { writeFileAtomic } = await import("../services/projectFiles.js");
  await ensureRecoveryDirectory();
  await writeFileAtomic(
    recoveryMarkerFile(),
    JSON.stringify({ startedAt: new Date().toISOString() }, null, 2) + "\n",
  );
}

export async function clearRecoveryMarker(): Promise<void> {
  const { rm } = await import("node:fs/promises");
  await rm(recoveryMarkerFile(), { force: true }).catch(() => {});
}

export async function startRecoverySession(window: Electron.BrowserWindow): Promise<void> {
  const marker = recoveryMarkerFile();
  const previousUnclean = existsSync(marker);
  await writeRecoveryMarker();
  if (!previousUnclean) return;
  // Simplified - full implementation would read recovery files
}

/** Paths the user picked in a dialog during this session, per window. */
const approvedPathsByWindow = new Map<number, Set<string>>();

function approvedPathsFor(sender: Electron.WebContents): Set<string> {
  let set = approvedPathsByWindow.get(sender.id);
  if (set === void 0) {
    set = new Set();
    approvedPathsByWindow.set(sender.id, set);
  }
  return set;
}

/** The project folder each window has open. */
const windowProjectFolders = new Map<number, string | null>();

function rememberProjectFolder(webContents: Electron.WebContents, folder: string | null): void {
  windowProjectFolders.set(webContents.id, folder);
}

/** What each window last told main about its unsaved changes. */
const windowStates = new Map<number, { dirty: boolean; name: string }>();

/** Windows the user already agreed to close. */
export const closeApprovedWindows = new Set<number>();

/** Saves main asked a renderer to perform. */
export const pendingSaveRequests = new Map<
  number,
  { resolve: (value: { ok: boolean; reason?: string; answered?: boolean }) => void; timer: NodeJS.Timeout }
>();

/** Recovery copies waiting to be offered to a renderer. */
const pendingRecoveries = new Map<number, unknown>();

/** Recently opened documents, most recent first. */
let recentEntries: Array<{ id: string; path: string; label: string }> = [];

export const SAVE_REQUEST_TIMEOUT_MS = 30000;
export const SAVE_REQUEST_FALLBACK_MS = 10000;
const RECENT_MAX = 10;
const RECENT_FILE_NAME = "recent.json";
const RECOVERY_DIR_NAME = "recovery";

export function windowStateFor(sender: Electron.WebContents): { dirty: boolean; name: string } {
  return windowStates.get(sender.id) ?? { dirty: false, name: "" };
}

function projectFolderFor(event: Electron.IpcMainInvokeEvent): string | null {
  return windowProjectFolders.get(event.sender.id) ?? null;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function windowKeyFor(sender: Electron.WebContents): string {
  return "window-" + sender.id;
}

async function recoveryFileFor(sender: Electron.WebContents): Promise<string> {
  return join(recoveryDirectory(), windowKeyFor(sender) + ".json");
}

async function writeRecoveryFile(sender: Electron.WebContents, record: unknown): Promise<void> {
  const { writeFileAtomic } = await import("../services/projectFiles.js");
  await ensureRecoveryDirectory();
  await writeFileAtomic(
    await recoveryFileFor(sender),
    JSON.stringify(record, null, 2) + "\n",
  );
}

export async function deleteRecoveryFile(sender: Electron.WebContents): Promise<void> {
  const { rm } = await import("node:fs/promises");
  await rm(await recoveryFileFor(sender), { force: true }).catch(() => {});
}

async function listRecoveryFiles(): Promise<string[]> {
  const { readdir } = await import("node:fs/promises");
  try {
    const names = await readdir(recoveryDirectory());
    return names.filter((name) => /^window-[0-9]+\.json$/.test(name));
  } catch {
    return [];
  }
}

async function readRecoveryFile(file: string): Promise<{
  originalPath: string | null;
  savedAt: string;
  project: unknown;
} | null> {
  try {
    const { readFile } = await import("node:fs/promises");
    const text = await readFile(file, "utf8");
    const parsed = JSON.parse(text);
    const { projectFileSchema } = await import("../../shared/index.js");
    const schema = projectFileSchema;
    const result = schema.safeParse(parsed.project);
    return result.success ? { ...parsed, project: result.data } : null;
  } catch {
    return null;
  }
}

function recentFilePath(): string {
  return join(userDataDirectory(), RECENT_FILE_NAME);
}

function recentEntryId(path: string): string {
  const key = process.platform === "win32" ? path.toLowerCase() : path;
  let hash = 0;
  for (let index = 0; index < key.length; index += 1)
    hash = (hash * 31 + key.charCodeAt(index)) | 0;
  return "recent-" + (hash >>> 0).toString(36);
}

async function loadRecentEntries(): Promise<void> {
  const { readFile } = await import("node:fs/promises");
  try {
    const text = await readFile(recentFilePath(), "utf8");
    const parsed = JSON.parse(text);
    if (!Array.isArray(parsed)) return;
    recentEntries = parsed
      .filter(
        (entry) =>
          entry !== null &&
          typeof entry === "object" &&
          typeof entry.id === "string" &&
          typeof entry.path === "string",
      )
      .slice(0, RECENT_MAX)
      .map((entry) => ({
        id: entry.id,
        path: entry.path,
        label: typeof entry.label === "string" ? entry.label : entry.path,
      }));
  } catch {
    recentEntries = [];
  }
}

async function saveRecentEntries(): Promise<void> {
  const { writeFileAtomic } = await import("../services/projectFiles.js");
  await writeFileAtomic(
    recentFilePath(),
    JSON.stringify(recentEntries.slice(0, RECENT_MAX), null, 2) + "\n",
  );
}

async function removeRecentEntry(id: string): Promise<void> {
  recentEntries = recentEntries.filter((entry) => entry.id !== id);
  await saveRecentEntries();
}

async function rememberRecentFile(path: string): Promise<void> {
  const id = recentEntryId(path);
  recentEntries = [
    { id, path, label: join(path).split("/").pop()! },
    ...recentEntries.filter((entry) => entry.id !== id),
  ].slice(0, RECENT_MAX);
  await saveRecentEntries();
}

/** The shared Save / Don't Save / Cancel question. */
export async function showDiscardDialog(
  window: BrowserWindow | null,
  name: string,
): Promise<"save" | "discard" | "cancel"> {
  const options = {
    type: "question" as const,
    buttons: ["Save", "Don't Save", "Cancel"],
    defaultId: 2,
    cancelId: 2,
    title: "Unsaved changes",
    message: "Save changes to " + name + "?",
    detail: name + " has unsaved changes.",
    noLink: true,
  };
  const result = window
    ? await dialog.showMessageBox(window, options)
    : await dialog.showMessageBox(options);
  if (result.response === 0) return "save";
  if (result.response === 1) return "discard";
  return "cancel";
}

export async function showMessageBox(window: BrowserWindow | null, message: string): Promise<void> {
  const options = {
    type: "error" as const,
    buttons: ["OK"],
    defaultId: 0,
    title: "VircuitCAD",
    message,
  };
  if (window) await dialog.showMessageBox(window, options);
  else await dialog.showMessageBox(options);
}

/* VC-FILEOP-V2 close request */
/**
 * Asks the renderer to save, waits for the answer and reports whether the
 * window may close. A renderer that stays silent falls back to the native
 * question so the work is never lost silently.
 */
function requestRendererSave(
  window: BrowserWindow,
  state: { dirty: boolean; name: string },
): Promise<{ ok: boolean; reason?: string }> {
  return new Promise((resolve) => {
    const id = window.webContents.id;
    let settled = false;
    const timers: { timeout?: NodeJS.Timeout; fallback?: NodeJS.Timeout } = {};
    const finish = (result: { ok: boolean; reason?: string }) => {
      if (settled) return;
      settled = true;
      if (timers.timeout !== undefined) clearTimeout(timers.timeout);
      if (timers.fallback !== undefined) clearTimeout(timers.fallback);
      pendingSaveRequests.delete(id);
      resolve(result);
    };
    timers.timeout = setTimeout(
      () => finish({ ok: false, reason: "timeout" }),
      SAVE_REQUEST_TIMEOUT_MS,
    );
    timers.fallback = setTimeout(() => {
      void (async () => {
        const choice = await showDiscardDialog(window, state.name);
        if (choice === "discard") {
          finish({ ok: true, reason: "fallback-discard" });
          return;
        }
        if (choice === "save") {
          await showMessageBox(
            window,
            "VircuitCAD could not save this project automatically. Save it from the File menu before closing.",
          );
        }
        finish({ ok: false, reason: "fallback-" + choice });
      })();
    }, SAVE_REQUEST_FALLBACK_MS);
    pendingSaveRequests.set(id, { resolve: finish, timer: timers.timeout! });
    window.webContents.send(IpcChannels.requestSave, {});
  });
}

/**
 * Holds the window open while the user decides what to do with unsaved work,
 * then lets it close once the answer is known.
 */
export async function handleWindowCloseRequest(
  window: BrowserWindow,
  state: { dirty: boolean; name: string },
): Promise<void> {
  const choice = await showDiscardDialog(window, state.name);
  if (choice === "cancel") return;
  if (choice === "save") {
    const result = await requestRendererSave(window, state);
    if (!result.ok) return;
  } else {
    await deleteRecoveryFile(window.webContents);
  }
  closeApprovedWindows.add(window.webContents.id);
  window.close();
}

/** Reads an OS-supplied path in main, then hands the parsed result to the renderer. */
async function deliverOpenFile(window: BrowserWindow, path: string): Promise<void> {
  try {
    const opened = await openFile(path);
    approvedPathsFor(window.webContents).add(path);
    rememberProjectFolder(
      window.webContents,
      opened.kind === "project" ? dirname(path) : null,
    );
    if (!window.isDestroyed())
      window.webContents.send(IpcChannels.fileOpened, opened);
  } catch (error) {
    if (!window.isDestroyed())
      window.webContents.send(IpcChannels.fileOpenError, messageOf(error));
  }
}

/** Windows refuses these names whatever the extension is. */
const WINDOWS_RESERVED_NAMES = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;

function safeBaseName(name: string, fallback: string): string {
  let cleaned = String(name)
    .replace(/[<>:"/\\|?*]/g, "-")
    // Control characters are not allowed in a file name on any platform.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, "-")
    .replace(/[. ]+$/g, "")
    .trim()
    .slice(0, 80);
  if (WINDOWS_RESERVED_NAMES.test(cleaned)) cleaned = cleaned + "_";
  return cleaned === "" ? fallback : cleaned;
}

function ownerWindow(event: Electron.IpcMainInvokeEvent): BrowserWindow | null {
  return BrowserWindow.fromWebContents(event.sender);
}

async function showOpenDialog(event: Electron.IpcMainInvokeEvent, options: Electron.OpenDialogOptions): Promise<string | null> {
  const window = ownerWindow(event);
  const result = window
    ? await dialog.showOpenDialog(window, options)
    : await dialog.showOpenDialog(options);
  if (result.canceled) return null;
  return result.filePaths[0] ?? null;
}

async function showSaveDialog(event: Electron.IpcMainInvokeEvent, options: Electron.SaveDialogOptions): Promise<string | null> {
  const window = ownerWindow(event);
  const result = window
    ? await dialog.showSaveDialog(window, options)
    : await dialog.showSaveDialog(options);
  if (result.canceled) return null;
  return result.filePath ?? null;
}

async function resolveSavePath(
  event: Electron.IpcMainInvokeEvent,
  requested: string | null,
  extension: string,
  options: Electron.SaveDialogOptions,
): Promise<string | null> {
  if (requested !== null && approvedPathsFor(event.sender).has(requested))
    return withExtension(requested, extension);
  const picked = await showSaveDialog(event, {
    ...options,
    defaultPath:
      requested === null
        ? options.defaultPath
        : withExtension(requested, extension),
  });
  return picked === null ? null : withExtension(picked, extension);
}

/**
 * Registers every renderer-callable handler. Payloads arrive as `unknown` and are
 * validated here, so a compromised renderer cannot push unexpected shapes into
 * the main process.
 */
export function registerIpcHandlers(): void {
  ipcMain.handle(IpcChannels.ping, (_event, payload) => {
    const request = pingRequestSchema.parse(payload);
    return {
      receivedAt: Date.now(),
      echo: request.sentAt,
      versions: {
        electron: process.versions.electron,
        chrome: process.versions.chrome,
        node: process.versions.node,
      },
    };
  });

  ipcMain.handle(IpcChannels.compile, async (event, payload) => {
    const request = compileRequestSchema.parse(payload);
    return compileSketch(request.sketch, projectFolderFor(event));
  });

  ipcMain.handle(IpcChannels.toolchainStatus, () => {
    return readToolchainStatus();
  });

  ipcMain.handle(IpcChannels.takeLaunchFile, async (event) => {
    const windowPath = windowLaunchPaths.get(event.sender) ?? null;
    if (windowPath !== null) {
      windowLaunchPaths.delete(event.sender);
      const opened = await openFile(windowPath);
      approvedPathsFor(event.sender).add(windowPath);
      await rememberRecentFile(windowPath);
      rememberProjectFolder(
        event.sender,
        opened.kind === "project" ? dirname(windowPath) : null,
      );
      return opened;
    }
    if (pendingLaunchPaths.length === 0) return null;
    const path = pendingLaunchPaths.shift()!;
    const opened = await openFile(path);
    approvedPathsFor(event.sender).add(path);
    await rememberRecentFile(path);
    rememberProjectFolder(
      event.sender,
      opened.kind === "project" ? dirname(path) : null,
    );
    return opened;
  });

  ipcMain.handle(IpcChannels.openFile, async (event) => {
    const path = await showOpenDialog(event, {
      title: "Open project or sketch",
      properties: ["openFile"],
      filters: [
        {
          name: "VircuitCAD project",
          extensions: ["vcc", "vircuit", "vcircuit", "circuit", "json"],
        },
        {
          name: "Arduino sketch",
          extensions: ["ino"],
        },
      ],
    });
    if (path === null) return null;
    const opened = await openFile(path);
    approvedPathsFor(event.sender).add(path);
    rememberProjectFolder(
      event.sender,
      opened.kind === "project" ? dirname(path) : null,
    );
    await rememberRecentFile(path);
    return opened;
  });

  ipcMain.handle(IpcChannels.saveProject, async (event, payload) => {
    const request = saveProjectRequestSchema.parse(payload);
    const path = await resolveSavePath(event, request.path, "vcc", {
      title: "Save project",
      defaultPath: `${safeBaseName(request.project.name ?? "untitled", "untitled")}.vcc`,
      filters: [
        {
          name: "VircuitCAD project",
          extensions: ["vcc", "vircuit"],
        },
      ],
    });
    if (path === null) return null;
    const warning = await writeProjectFile(path, request.project);
    approvedPathsFor(event.sender).add(path);
    rememberProjectFolder(event.sender, dirname(path));
    await deleteRecoveryFile(event.sender);
    return { path, warning };
  });

  ipcMain.handle(IpcChannels.exportSketch, async (event, payload) => {
    const request = exportSketchRequestSchema.parse(payload);
    const path = await resolveSavePath(event, request.path, "ino", {
      title: "Export sketch",
      defaultPath: "sketch.ino",
      filters: [
        {
          name: "Arduino sketch",
          extensions: ["ino"],
        },
      ],
    });
    if (path === null) return null;
    await writeSketchFile(path, request.sketch);
    approvedPathsFor(event.sender).add(path);
    return { path };
  });

  ipcMain.handle(IpcChannels.exportPng, async (event, payload) => {
    const request = exportPngRequestSchema.parse(payload);
    const path = await resolveSavePath(event, request.path, "png", {
      title: "Export PNG",
      defaultPath: `${safeBaseName(request.name, "circuit")}.png`,
      filters: [
        {
          name: "PNG image",
          extensions: ["png"],
        },
      ],
    });
    if (path === null) return null;
    await writePngFile(path, request.dataUrl);
    approvedPathsFor(event.sender).add(path);
    return { path };
  });

  ipcMain.handle(IpcChannels.exportPdf, async (event, payload) => {
    const request = exportPdfRequestSchema.parse(payload);
    const path = await resolveSavePath(event, request.path, "pdf", {
      title: "Save schematic as PDF",
      defaultPath: `${safeBaseName(request.name, "schematic")}.pdf`,
      filters: [
        {
          name: "PDF document",
          extensions: ["pdf"],
        },
      ],
    });
    if (path === null) return null;
    await writePdfFile(path, request.data);
    approvedPathsFor(event.sender).add(path);
    return { path };
  });

  ipcMain.handle(IpcChannels.listSamples, () => {
    return listSamples(samplesDirectory());
  });

  ipcMain.handle(IpcChannels.openSample, async (_event, payload) => {
    const request = openSampleRequestSchema.parse(payload);
    return readSample(samplesDirectory(), request.name);
  });

  ipcMain.handle(IpcChannels.exportHex, async (event, payload) => {
    const request = exportHexRequestSchema.parse(payload);
    const path = await resolveSavePath(event, request.path, "hex", {
      title: "Export HEX",
      defaultPath: "sketch.hex",
      filters: [
        {
          name: "Intel HEX",
          extensions: ["hex"],
        },
      ],
    });
    if (path === null) return null;
    await writeHexFile(path, request.hex);
    approvedPathsFor(event.sender).add(path);
    return { path };
  });

  ipcMain.handle(IpcChannels.listLibraries, async (event) => {
    const projectFolder = projectFolderFor(event);
    return {
      libraries: await listInstalledLibraries(app, projectFolder),
      folder: userLibrariesFolder(app),
      projectFolder:
        projectFolder === null ? null : projectLibrariesFolder(projectFolder),
    };
  });

  ipcMain.handle(IpcChannels.installLibrary, async (event, payload) => {
    const request = installLibraryRequestSchema.parse(payload);
    if (request.target === "online")
      throw new Error("Cannot install a .zip archive to the online target.");
    const root = libraryRootFor(request.target, projectFolderFor(event), app);
    const path = await showOpenDialog(event, {
      title: "Install library",
      properties: ["openFile"],
      filters: [
        {
          name: "Library archive",
          extensions: ["zip"],
        },
      ],
    });
    if (path === null) return null;
    return installLibraryArchive(path, root.folder, root.origin);
  });

  ipcMain.handle(IpcChannels.removeLibrary, async (event, payload) => {
    const request = removeLibraryRequestSchema.parse(payload);
    if (request.target === "online")
      throw new Error("Cannot remove a library from the online target.");
    const root = libraryRootFor(request.target, projectFolderFor(event), app);
    return removeInstalledLibrary(request.name, root.folder);
  });

  ipcMain.handle(IpcChannels.revealLibraries, async (event, payload) => {
    const request = revealLibrariesRequestSchema.parse(payload);
    if (request.target === "online")
      throw new Error("Cannot reveal libraries from the online target.");
    const root = libraryRootFor(request.target, projectFolderFor(event), app);
    return revealLibrariesFolder(shell, root.folder);
  });

  ipcMain.handle(IpcChannels.onlineIndex, async (_event, payload) => {
    const request = onlineIndexRequestSchema.parse(payload);
    return refreshOnlineIndex(app, request.refresh === true);
  });

  ipcMain.handle(IpcChannels.onlineSearch, async (_event, payload) => {
    const request = onlineLibrarySearchSchema.parse(payload);
    const libraries = await searchOnlineLibraries(app, request.query, request.limit ?? 30);
    const meta = await readCatalogueMeta(app);
    return {
      libraries,
      fetchedAt: meta !== null && typeof meta.fetchedAt === "number" ? meta.fetchedAt : null,
      count: meta !== null && typeof meta.count === "number" ? meta.count : 0,
    };
  });

  ipcMain.handle(IpcChannels.onlineInstall, async (event, payload) => {
    const request = onlineLibraryInstallSchema.parse(payload);
    return installOnlineLibrary(app, request, projectFolderFor(event));
  });

  /** VC-FILEOP-V2 handlers */
  ipcMain.handle(IpcChannels.reportWindowState, (event, payload) => {
    const request = reportWindowStateSchema.parse(payload);
    windowStates.set(event.sender.id, { dirty: request.dirty, name: request.name });
    return { ok: true };
  });

  ipcMain.handle(IpcChannels.saveResult, (event, payload) => {
    const request = saveResultSchema.parse(payload);
    const pending = pendingSaveRequests.get(event.sender.id);
    if (pending !== undefined) {
      pendingSaveRequests.delete(event.sender.id);
      clearTimeout(pending.timer);
      pending.resolve({ answered: true, ok: request.ok });
    }
    return { ok: true };
  });

  ipcMain.handle(IpcChannels.confirmDiscard, async (event, payload) => {
    const request = confirmDiscardSchema.parse(payload);
    const choice = await showDiscardDialog(ownerWindow(event), request.name);
    return { action: choice };
  });

  ipcMain.handle(IpcChannels.autosave, async (event, payload) => {
    const request = autosaveRequestSchema.parse(payload);
    await writeRecoveryFile(event.sender, {
      originalPath: request.originalPath,
      savedAt: new Date().toISOString(),
      project: request.project,
    });
    return { ok: true };
  });

  ipcMain.handle(IpcChannels.takeRecovery, async (event) => {
    const pending = pendingRecoveries.get(event.sender.id);
    if (pending === undefined) return null;
    pendingRecoveries.delete(event.sender.id);
    return pending;
  });

  ipcMain.handle(IpcChannels.recentList, async () => {
    await loadRecentEntries();
    return recentEntries.map((entry) => ({ id: entry.id, label: entry.label }));
  });

  ipcMain.handle(IpcChannels.recentOpen, async (event, payload) => {
    const request = recentOpenRequestSchema.parse(payload);
    await loadRecentEntries();
    const entry = recentEntries.find((item) => item.id === request.id);
    if (entry === undefined)
      throw new (await import("../../shared/index.js")).ProjectFileError("That recent file is no longer available.");
    if (!existsSync(entry.path)) {
      await removeRecentEntry(entry.id);
      throw new (await import("../../shared/index.js")).ProjectFileError(
        entry.label + " no longer exists and was removed from the recent list.",
      );
    }
    if (openKindForPath(entry.path) === null) {
      await removeRecentEntry(entry.id);
      throw new (await import("../../shared/index.js")).ProjectFileError(
        entry.label + " is not a VircuitCAD project or sketch and was removed from the recent list.",
      );
    }
    const opened = await openFile(entry.path);
    approvedPathsFor(event.sender).add(entry.path);
    rememberProjectFolder(
      event.sender,
      opened.kind === "project" ? dirname(entry.path) : null,
    );
    await rememberRecentFile(entry.path);
    return opened;
  });

  ipcMain.handle(IpcChannels.openPath, async (event, payload) => {
    const request = openPathRequestSchema.parse(payload);
    const path = request.path;
    if (!path || (!path.startsWith("/") && !/^[A-Za-z]:[\\/]/.test(path)))
      throw new (await import("../../shared/index.js")).ProjectFileError("That file path is not valid.");
    if (openKindForPath(path) === null)
      throw new (await import("../../shared/index.js")).ProjectFileError(
        "Open a VircuitCAD project or an .ino sketch.",
      );
    if (!existsSync(path))
      throw new (await import("../../shared/index.js")).ProjectFileError("That file no longer exists.");
    const opened = await openFile(path);
    approvedPathsFor(event.sender).add(path);
    rememberProjectFolder(
      event.sender,
      opened.kind === "project" ? dirname(path) : null,
    );
    await rememberRecentFile(path);
    return opened;
  });
}// TEST MARKER
