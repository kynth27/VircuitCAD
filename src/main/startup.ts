import { join, extname } from "node:path";
import { existsSync } from "node:fs";

const PROJECT_EXTENSIONS = [".vcc", ".vircuit", ".vcircuit", ".circuit", ".json"] as const;
const SKETCH_EXTENSIONS = [".ino"] as const;

/**
 * File types the OS may hand to VircuitCAD through argv or macOS `open-file`.
 * Keep this in step with the file association in electron-builder.yml.
 */
export const LAUNCH_EXTENSIONS = new Set([
  ...PROJECT_EXTENSIONS,
  ...SKETCH_EXTENSIONS,
]);

/**
 * Finds the project/sketch path in a process argument list. Windows and Linux
 * pass file associations as ordinary argv entries; electron/vite flags and the
 * application path are ignored.
 */
export function filePathFromArgs(args: string[], exists = existsSync): string | null {
  for (const arg of args) {
    if (arg === "" || arg.startsWith("-")) continue;
    if (!LAUNCH_EXTENSIONS.has(extname(arg).toLowerCase() as ".vcc" | ".vircuit" | ".vcircuit" | ".circuit" | ".json" | ".ino")) continue;
    if (exists(arg)) return arg;
  }
  return null;
}