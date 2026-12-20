import { contextBridge, ipcRenderer, webUtils } from "electron";
import { IpcChannels } from "../shared/ipc.js";

contextBridge.exposeInMainWorld("api", {
  ping(request: { sentAt: number }) {
    return ipcRenderer.invoke(IpcChannels.ping, request);
  },
  compile(request: { sketch: string }) {
    return ipcRenderer.invoke(IpcChannels.compile, request);
  },
  toolchainStatus() {
    return ipcRenderer.invoke(IpcChannels.toolchainStatus);
  },
  openFile() {
    return ipcRenderer.invoke(IpcChannels.openFile);
  },
  takeLaunchFile() {
    return ipcRenderer.invoke(IpcChannels.takeLaunchFile);
  },
  onFileOpened(listener: (opened: unknown) => void) {
    const handler = (_event: unknown, opened: unknown) => listener(opened);
    ipcRenderer.on(IpcChannels.fileOpened, handler);
    return () => ipcRenderer.removeListener(IpcChannels.fileOpened, handler);
  },
  onFileOpenError(listener: (message: string) => void) {
    const handler = (_event: unknown, message: string) => listener(message);
    ipcRenderer.on(IpcChannels.fileOpenError, handler);
    return () => ipcRenderer.removeListener(IpcChannels.fileOpenError, handler);
  },
  saveProject(request: { project: unknown; path: string | null }) {
    return ipcRenderer.invoke(IpcChannels.saveProject, request);
  },
  exportSketch(request: { sketch: string; path: string | null }) {
    return ipcRenderer.invoke(IpcChannels.exportSketch, request);
  },
  exportHex(request: { hex: string; path: string | null }) {
    return ipcRenderer.invoke(IpcChannels.exportHex, request);
  },
  exportPng(request: { dataUrl: string; name: string; path: string | null }) {
    return ipcRenderer.invoke(IpcChannels.exportPng, request);
  },
  exportPdf(request: { data: string; name: string; path: string | null }) {
    return ipcRenderer.invoke(IpcChannels.exportPdf, request);
  },
  listSamples() {
    return ipcRenderer.invoke(IpcChannels.listSamples);
  },
  openSample(request: { name: string }) {
    return ipcRenderer.invoke(IpcChannels.openSample, request);
  },
  /** VC-FILEOP-V2 api */
  reportWindowState(request: { dirty: boolean; name: string }) {
    return ipcRenderer.invoke(IpcChannels.reportWindowState, request);
  },
  saveResult(request: { ok: boolean }) {
    return ipcRenderer.invoke(IpcChannels.saveResult, request);
  },
  confirmDiscard(request: { name: string }) {
    return ipcRenderer.invoke(IpcChannels.confirmDiscard, request);
  },
  autosave(request: { originalPath: string | null; project: unknown }) {
    return ipcRenderer.invoke(IpcChannels.autosave, request);
  },
  takeRecovery() {
    return ipcRenderer.invoke(IpcChannels.takeRecovery);
  },
  recentList() {
    return ipcRenderer.invoke(IpcChannels.recentList);
  },
  recentOpen(request: { id: string }) {
    return ipcRenderer.invoke(IpcChannels.recentOpen, request);
  },
  openPath(request: { path: string }) {
    return ipcRenderer.invoke(IpcChannels.openPath, request);
  },
  onSaveRequested(listener: (payload?: unknown) => void) {
    const handler = (_event: unknown, payload: unknown) => listener(payload);
    ipcRenderer.on(IpcChannels.requestSave, handler);
    return () => ipcRenderer.removeListener(IpcChannels.requestSave, handler);
  },
  getPathForFile(file: File): string | null {
    if (typeof webUtils?.getPathForFile !== "function") return null;
    return webUtils.getPathForFile(file);
  },
  listLibraries() {
    return ipcRenderer.invoke(IpcChannels.listLibraries);
  },
  installLibrary(request: { target: "user" | "project" }) {
    return ipcRenderer.invoke(IpcChannels.installLibrary, request);
  },
  removeLibrary(request: { name: string; target: "user" | "project" }) {
    return ipcRenderer.invoke(IpcChannels.removeLibrary, request);
  },
  revealLibraries(request: { target: "user" | "project" }) {
    return ipcRenderer.invoke(IpcChannels.revealLibraries, request);
  },
  onlineIndex(request: { refresh?: boolean }) {
    return ipcRenderer.invoke(IpcChannels.onlineIndex, request);
  },
  onlineSearch(request: { query: string; limit?: number }) {
    return ipcRenderer.invoke(IpcChannels.onlineSearch, request);
  },
  onlineInstall(request: { name: string; version: string; target: "user" | "project"; licenseAccepted: boolean }) {
    return ipcRenderer.invoke(IpcChannels.onlineInstall, request);
  },
  electronVersion() {
    return process.versions.electron;
  },
});