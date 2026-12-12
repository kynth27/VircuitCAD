import { app, BrowserWindow, session, shell, dialog, ipcMain } from "electron";
import { join, dirname } from "node:path";
import { existsSync } from "node:fs";
import { APP_NAME } from "../shared/index.js";
import { IpcChannels } from "../shared/ipc.js";
import { registerIpcHandlers } from "./ipc/index.js";
import { filePathFromArgs, LAUNCH_EXTENSIONS } from "./startup.js";
import {
  queueLaunchPath,
  acceptOpenedFile,
  startRecoverySession,
  clearRecoveryMarker,
  queueWindowLaunchPath,
  windowStateFor,
  closeApprovedWindows,
  handleWindowCloseRequest,
} from "./ipc/index.js";

const rendererUrl = process.env["ELECTRON_RENDERER_URL"];

/** True only when electron-vite's dev server is driving the renderer. */
const isDevServer = !app.isPackaged && rendererUrl !== void 0;

let mainWindow: BrowserWindow | null = null;
const launchFile = filePathFromArgs(process.argv);
if (launchFile !== null) queueLaunchPath(launchFile);

/**
 * Strict, offline-only policy: no remote scripts, styles, fonts or connections.
 * Development additionally needs the Vite dev server origin for HMR.
 */
function buildContentSecurityPolicy(): string {
  const connectSources = ["'self'"];
  const scriptSources = ["'self'"];
  if (isDevServer) {
    connectSources.push("ws://localhost:5173", "http://localhost:5173");
    scriptSources.push("'unsafe-inline'");
  }
  return [
    "default-src 'self'",
    `script-src ${scriptSources.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src ${connectSources.join(" ")}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join("; ");
}

function hardenSession(): void {
  const defaultSession = session.defaultSession;
  defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        "Content-Security-Policy": [buildContentSecurityPolicy()],
      },
    });
  });
  defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  defaultSession.setPermissionCheckHandler(() => false);
}

function createWindow(launchPath: string | null = null): BrowserWindow {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    backgroundColor: "#050d1a",
    title: APP_NAME,
    webPreferences: {
      preload: join(__dirname, "../preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
    },
  });
  if (launchPath !== null) {
    queueWindowLaunchPath(window, launchPath);
  }
  window.once("ready-to-show", () => {
    window.show();
  });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event) => {
    event.preventDefault();
  });
  if (isDevServer)
    window.webContents.on(
      "console-message",
      (_event: Electron.ConsoleMessageEvent, details: Electron.ConsoleMessageEvent) => {
        console.log(`[renderer:${details.level}] ${details.message}`);
      },
    );
  if (isDevServer && rendererUrl !== void 0) window.loadURL(rendererUrl);
  else window.loadFile(join(__dirname, "../renderer/index.html"));

  /** VC-FILEOP-V2 close guard */
  window.on("close", (event) => {
    const state = windowStateFor(window.webContents);
    if (!state.dirty) return;
    if (closeApprovedWindows.has(window.webContents.id)) return;
    event.preventDefault();
    void handleWindowCloseRequest(window, state);
  });

  window.on("closed", () => {
    if (mainWindow !== window) return;
    const remaining = BrowserWindow.getAllWindows();
    mainWindow = remaining.length > 0 ? remaining[remaining.length - 1] : null;
  });

  return window;
}

function focusWindow(window: BrowserWindow): void {
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
}

app.on("web-contents-created", (_event, contents) => {
  contents.setWindowOpenHandler(() => ({ action: "deny" }));
  contents.on("will-navigate", (event) => {
    event.preventDefault();
  });
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", (_event, argv) => {
    const path = filePathFromArgs(argv);
    if (path !== null) {
      const newWindow = acceptOpenedFile(mainWindow, createWindow, focusWindow, path);
      if (newWindow) mainWindow = newWindow;
    } else if (mainWindow !== null) {
      focusWindow(mainWindow);
    }
  });

  app.on("open-file", (event, path) => {
    event.preventDefault();
    const newWindow = acceptOpenedFile(mainWindow, createWindow, focusWindow, path);
    if (newWindow) mainWindow = newWindow;
  });

  app.whenReady().then(() => {
    hardenSession();
    registerIpcHandlers();
    mainWindow = createWindow();
    void startRecoverySession(mainWindow);
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) mainWindow = createWindow();
    });
  });

  /** VC-FILEOP-V2 clean exit */
  app.on("window-all-closed", () => {
    void clearRecoveryMarker();
    if (process.platform !== "darwin") app.quit();
  });
}