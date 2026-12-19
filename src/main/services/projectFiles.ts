import { join, dirname, basename, extname, delimiter } from "node:path";
import { randomBytes } from "node:crypto";
import { stat, readFile, writeFile, rename, mkdir, rm, copyFile, open } from "node:fs/promises";
import { existsSync } from "node:fs";
import { z } from "zod";
import {
  ProjectFileError,
  MAX_OPEN_BYTES,
  RENAME_RETRY_DELAYS_MS,
  MAX_NAME_LENGTH,
  MAX_FILE_BYTES,
  MAX_PNG_BYTES,
  MAX_PDF_BYTES,
  PNG_SIGNATURE,
  PDF_SIGNATURE,
  PNG_DATA_URL,
  PDF_BASE64,
  parseProjectText,
  openKindForPath,
  parseSketchText,
  projectFileSchema,
  withExtension,
  serializeProject,
} from "../../shared/index.js";

const PNG_SIGNATURE_BUFFER = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const PDF_SIGNATURE_BUFFER = Buffer.from("%PDF-", "ascii");

/** Short random suffix used for temporary file names. */
function randomSuffix(length: number): string {
  let text = "";
  while (text.length < length) {
    text += randomBytes(Math.ceil((length - text.length) / 2)).toString("hex");
  }
  return text.slice(0, length);
}

function describeFsError(error: unknown): string {
  return error !== null && typeof error === "object" && typeof (error as { message?: unknown }).message === "string"
    ? (error as { message: string }).message
    : String(error);
}

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Flushes a directory entry where the platform supports it. */
async function fsyncDirectory(directory: string): Promise<void> {
  let handle;
  try {
    handle = await open(directory, "r");
    await handle.sync();
  } catch {
    // Not every platform can fsync a directory; the file itself is already safe.
  } finally {
    if (handle !== void 0) await handle.close().catch(() => {});
  }
}

/** Renames, retrying the codes Windows returns while a file is locked. */
async function renameWithRetry(from: string, to: string): Promise<void> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= RENAME_RETRY_DELAYS_MS.length; attempt += 1) {
    try {
      await rename(from, to);
      return;
    } catch (error) {
      lastError = error;
      const code = error && typeof error === "object" ? (error as { code?: unknown }).code : void 0;
      if (code !== "EPERM" && code !== "EBUSY" && code !== "EACCES") throw error;
      if (attempt === RENAME_RETRY_DELAYS_MS.length) break;
      await delayMs(RENAME_RETRY_DELAYS_MS[attempt]);
    }
  }
  throw lastError;
}

/**
 * Writes a file so that a reader never sees a half-written document: the data
 * goes to a temporary file in the same folder, is flushed, and then replaces
 * the target in one rename.
 */
export async function writeFileAtomic(path: string, data: string | Buffer): Promise<void> {
  const directory = dirname(path);
  const temporary = join(
    directory,
    "." + basename(path) + ".tmp-" + randomSuffix(8),
  );
  let handle;
  try {
    handle = await open(temporary, "w");
    await handle.writeFile(data);
    await handle.sync();
    await handle.close();
    handle = void 0;
  } catch (error) {
    if (handle !== void 0) await handle.close().catch(() => {});
    await rm(temporary, { force: true }).catch(() => {});
    throw new ProjectFileError(
      `Could not write ${basename(path)}: ${describeFsError(error)}`,
    );
  }
  try {
    await renameWithRetry(temporary, path);
  } catch (error) {
    await rm(temporary, { force: true }).catch(() => {});
    throw new ProjectFileError(
      `Could not save ${basename(path)}: ${describeFsError(error)}`,
    );
  }
  await fsyncDirectory(directory);
}

/** Keeps one generation of the previous file next to it. */
export async function backupExistingFile(path: string): Promise<string | null> {
  try {
    if (!existsSync(path)) return null;
    await copyFile(path, path + ".bak");
    return null;
  } catch (error) {
    return (
      `A backup of ${basename(path)} could not be written (${describeFsError(error)}).`
    );
  }
}

/** Writes a project file atomically with backup. */
export async function writeProjectFile(
  path: string,
  project: z.infer<typeof projectFileSchema>,
): Promise<string | null> {
  const warning = await backupExistingFile(path);
  await writeFileAtomic(path, serializeProject(project));
  return warning;
}

/** Reads either a project or a plain `.ino` sketch, based on the extension. */
export async function openFile(path: string): Promise<{
  kind: "project" | "sketch";
  path: string;
  project?: ReturnType<typeof parseProjectText>;
  sketch?: string;
}> {
  const kind = openKindForPath(path);
  if (kind === null)
    throw new ProjectFileError("Open a VircuitCAD project or an .ino sketch.");
  const text = await readText(path);
  if (kind === "sketch")
    return {
      kind,
      path,
      sketch: parseSketchText(text),
    };
  return {
    kind,
    path,
    project: parseProjectText(text, basename(path)),
  };
}

async function readText(path: string): Promise<string> {
  let stats;
  try {
    stats = await stat(path);
  } catch {
    throw new ProjectFileError("That file could not be opened.");
  }
  if (stats.size > MAX_OPEN_BYTES)
    throw new ProjectFileError(
      `The file is too large to open (limit ${Math.floor(MAX_OPEN_BYTES / 1048576)} MB).`,
    );
  const buffer = await readFile(path);
  if (buffer.byteLength > MAX_OPEN_BYTES)
    throw new ProjectFileError(
      `The file is too large to open (limit ${Math.floor(MAX_OPEN_BYTES / 1048576)} MB).`,
    );
  return buffer.toString("utf8");
}

/** Writes a sketch file atomically. */
export async function writeSketchFile(path: string, sketch: string): Promise<void> {
  await writeFileAtomic(path, parseSketchText(sketch));
}

/** Writes a PNG captured by the renderer. The data URL is validated here, not trusted. */
export async function writePngFile(path: string, dataUrl: string): Promise<void> {
  const payload = PNG_DATA_URL.exec(dataUrl)?.[1];
  if (payload === void 0)
    throw new ProjectFileError("The image data is not a PNG.");
  const buffer = Buffer.from(payload, "base64");
  if (buffer.byteLength > MAX_PNG_BYTES)
    throw new ProjectFileError("The image is too large to export.");
  if (
    buffer.byteLength < PNG_SIGNATURE_BUFFER.length ||
    !buffer.subarray(0, 8).equals(PNG_SIGNATURE_BUFFER)
  )
    throw new ProjectFileError("The image data is not a PNG.");
  await writeFileAtomic(path, buffer);
}

/** Writes a vector PDF generated by the renderer. */
export async function writePdfFile(path: string, base64: string): Promise<void> {
  if (!PDF_BASE64.test(base64))
    throw new ProjectFileError("The document data is not a PDF.");
  const buffer = Buffer.from(base64, "base64");
  if (buffer.byteLength > MAX_PDF_BYTES)
    throw new ProjectFileError("The document is too large to export.");
  if (
    buffer.byteLength < PDF_SIGNATURE_BUFFER.length ||
    !buffer.subarray(0, 5).equals(PDF_SIGNATURE_BUFFER)
  )
    throw new ProjectFileError("The document data is not a PDF.");
  await writeFileAtomic(path, buffer);
}

/** Writes a HEX file. */
export async function writeHexFile(path: string, hex: string): Promise<void> {
  if (hex.length > MAX_FILE_BYTES || !hex.startsWith(":"))
    throw new ProjectFileError("There is no compiled HEX to export.");
  await writeFileAtomic(path, hex.endsWith("\n") ? hex : hex + "\n");
}