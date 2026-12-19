import { join } from "node:path";
import { readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { openFile } from "./projectFiles.js";
import { SAMPLE_NAME_PATTERN, sampleLabel } from "../../shared/index.js";

/**
 * Shipped example projects. They live outside the app bundle so the installer
 * can ship them as plain, user-inspectable files.
 */
export async function listSamples(directory: string): Promise<Array<{ name: string; label: string }>> {
  let names: string[];
  try {
    names = await readdir(directory);
  } catch {
    return [];
  }
  return names
    .filter((name) => SAMPLE_NAME_PATTERN.test(name))
    .sort()
    .map((name) => ({
      name,
      label: sampleLabel(name),
    }));
}

export async function readSample(
  directory: string,
  name: string,
): Promise<{ kind: "project"; path: string; project: ReturnType<typeof import("../../shared/index.js").parseProjectText> }> {
  if (!SAMPLE_NAME_PATTERN.test(name))
    throw new (await import("../../shared/index.js")).ProjectFileError("Unknown sample.");
  const opened = await openFile(join(directory, name));
  if (opened.kind !== "project") throw new (await import("../../shared/index.js")).ProjectFileError("Unknown sample.");
  return opened as { kind: "project"; path: string; project: ReturnType<typeof import("../../shared/index.js").parseProjectText> };
}