/**
 * Every IPC channel the renderer may reach, in one place. Main and preload both
 * import from here so a channel name can never drift between the two sides.
 */
export const IpcChannels = {
  ping: "app:ping",
  compile: "build:compile",
  toolchainStatus: "build:toolchain-status",
  openFile: "file:open",
  takeLaunchFile: "file:take-launch",
  fileOpened: "file:opened",
  fileOpenError: "file:open-error",
  saveProject: "file:save-project",
  exportSketch: "file:export-sketch",
  exportHex: "file:export-hex",
  exportPng: "file:export-png",
  exportPdf: "file:export-pdf",
  listSamples: "file:list-samples",
  openSample: "file:open-sample",
  listLibraries: "library:list",
  installLibrary: "library:install",
  removeLibrary: "library:remove",
  revealLibraries: "library:reveal",
  onlineIndex: "library:online-index",
  onlineSearch: "library:online-search",
  onlineInstall: "library:online-install",
  /* VC-FILEOP-V2 channels */
  reportWindowState: "file:report-state",
  requestSave: "file:request-save",
  saveResult: "file:save-result",
  confirmDiscard: "file:confirm-discard",
  autosave: "file:autosave",
  takeRecovery: "file:take-recovery",
  recentList: "file:recent-list",
  recentOpen: "file:recent-open",
  openPath: "file:open-path",
} as const;

export type IpcChannel = (typeof IpcChannels)[keyof typeof IpcChannels];