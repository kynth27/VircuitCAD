import { join, basename, resolve } from "node:path";
import { readdir, mkdir, stat, readFile, writeFile, rename, rm, copyFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { inflateRawSync } from "node:zlib";
import { delimiter } from "node:path";
import { resolveToolchain } from "./toolchain.js";
import { parseLibraryProperties, isInside, readLibraryProperties, librarySources, libraryArchives } from "./compiler.js";

const MAX_LIBRARY_ARCHIVE_BYTES = 64 * 1024 * 1024;
const MAX_LIBRARY_ENTRIES = 4096;
const MAX_LIBRARY_FILE_BYTES = 16 * 1024 * 1024;
const MAX_LIBRARY_TOTAL_BYTES = 128 * 1024 * 1024;

const ZIP_EOCD_SIGNATURE = 0x06054b50;
const ZIP_CENTRAL_SIGNATURE = 0x02014b50;
const ZIP_LOCAL_SIGNATURE = 0x04034b50;

/** Folder the user-installed libraries live in. */
export function userLibrariesFolder(app: Electron.App): string {
  return join(app.getPath("userData"), "libraries");
}

/** Folder the libraries of one project live in. */
export function projectLibrariesFolder(projectFolder: string): string {
  return join(projectFolder, "libraries");
}

/**
 * The folder a library operation acts on. The project folder is only available
 * when the window has a saved project open.
 */
export function libraryRootFor(
  target: "user" | "project" | "online",
  projectFolder: string | null,
  app: Electron.App,
): { folder: string; origin: "user" | "project" } {
  if (target === "project") {
    if (projectFolder === null)
      throw new Error("Save the project before using project libraries.");
    return {
      folder: projectLibrariesFolder(projectFolder),
      origin: "project",
    };
  }
  return { folder: userLibrariesFolder(app), origin: "user" };
}

/** Folder-safe name; the same rule the samples and project names use. */
export function libraryFolderName(name: string): string {
  const cleaned = name
    .replace(/[^a-z0-9._-]+/gi, "-")
    .replace(/^[.-]+|-+$/g, "")
    .slice(0, 80);
  return cleaned === "" ? "" : cleaned;
}

/** Reads the metadata of one installed library folder. */
export async function readLibraryFolder(
  folder: string,
  origin: "user" | "project" | "toolchain",
  builtIn: boolean,
): Promise<{
  name: string;
  version: string | null;
  author: string | null;
  description: string | null;
  folder: string;
  origin: "user" | "project" | "toolchain";
  builtIn: boolean;
}> {
  const properties = await readLibraryProperties(folder);
  const name = properties.name ?? basename(folder);
  return {
    name,
    version: properties.version ?? null,
    author: properties.author ?? null,
    description: properties.summary ?? null,
    folder: basename(folder),
    origin,
    builtIn,
  };
}

/** Every library folder in one search root. */
export async function listLibraryFolders(
  rootDir: string,
  origin: "user" | "project" | "toolchain",
  builtIn: boolean,
): Promise<Array<{
  name: string;
  version: string | null;
  author: string | null;
  description: string | null;
  folder: string;
  origin: "user" | "project" | "toolchain";
  builtIn: boolean;
}>> {
  let entries;
  try {
    entries = await readdir(rootDir, { withFileTypes: true });
  } catch {
    return [];
  }
  const libraries: Array<{
    name: string;
    version: string | null;
    author: string | null;
    description: string | null;
    folder: string;
    origin: "user" | "project" | "toolchain";
    builtIn: boolean;
  }> = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (entry.name.startsWith(".")) continue;
    libraries.push(
      await readLibraryFolder(join(rootDir, entry.name), origin, builtIn),
    );
  }
  return libraries;
}

/** Installed and bundled libraries, sorted by name. */
export async function listInstalledLibraries(
  app: Electron.App,
  projectFolder: string | null = null,
): Promise<Array<{
  name: string;
  version: string | null;
  author: string | null;
  description: string | null;
  folder: string;
  origin: "user" | "project" | "toolchain";
  builtIn: boolean;
}>> {
  const libraries = await listLibraryFolders(
    userLibrariesFolder(app),
    "user",
    false,
  );
  if (projectFolder !== null) {
    libraries.push(
      ...(await listLibraryFolders(
        projectLibrariesFolder(projectFolder),
        "project",
        false,
      )),
    );
  }
  const toolchain = resolveToolchain();
  if (toolchain !== null) {
    libraries.push(
      ...(await listLibraryFolders(
        join(toolchain.arduino, "libraries"),
        "toolchain",
        true,
      )),
    );
  }
  return libraries.sort((left, right) => left.name.localeCompare(right.name));
}

/** Reads the central directory of a ZIP archive. */
function readZipEntries(buffer: Buffer): Array<{
  name: string;
  method: number;
  compressedSize: number;
  uncompressedSize: number;
  localOffset: number;
  externalAttributes: number;
}> {
  let end = -1;
  const earliest = Math.max(0, buffer.length - 65557);
  for (let offset = buffer.length - 22; offset >= earliest; offset -= 1) {
    if (buffer.readUInt32LE(offset) === ZIP_EOCD_SIGNATURE) {
      end = offset;
      break;
    }
  }
  if (end === -1) throw new Error("That file is not a ZIP archive.");
  const entryCount = buffer.readUInt16LE(end + 10);
  const centralSize = buffer.readUInt32LE(end + 12);
  const centralOffset = buffer.readUInt32LE(end + 16);
  if (entryCount > MAX_LIBRARY_ENTRIES)
    throw new Error("That archive holds too many files.");
  const entries: Array<{
    name: string;
    method: number;
    compressedSize: number;
    uncompressedSize: number;
    localOffset: number;
    externalAttributes: number;
  }> = [];
  let offset = centralOffset;
  for (let index = 0; index < entryCount; index += 1) {
    if (offset + 46 > buffer.length)
      throw new Error("That archive is damaged.");
    if (buffer.readUInt32LE(offset) !== ZIP_CENTRAL_SIGNATURE)
      throw new Error("That archive is damaged.");
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const uncompressedSize = buffer.readUInt32LE(offset + 24);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const externalAttributes = buffer.readUInt32LE(offset + 38);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer
      .subarray(offset + 46, offset + 46 + nameLength)
      .toString("utf8");
    offset += 46 + nameLength + extraLength + commentLength;
    if (uncompressedSize > MAX_LIBRARY_FILE_BYTES)
      throw new Error("That archive holds a file that is too large.");
    entries.push({
      name,
      method,
      compressedSize,
      uncompressedSize,
      localOffset,
      externalAttributes,
    });
  }
  return entries;
}

/** The bytes of one archive entry. */
function readZipEntry(buffer: Buffer, entry: { name: string; method: number; compressedSize: number; localOffset: number }): Buffer {
  const offset = entry.localOffset;
  if (offset + 30 > buffer.length) throw new Error("That archive is damaged.");
  if (buffer.readUInt32LE(offset) !== ZIP_LOCAL_SIGNATURE)
    throw new Error("That archive is damaged.");
  const nameLength = buffer.readUInt16LE(offset + 26);
  const extraLength = buffer.readUInt16LE(offset + 28);
  const start = offset + 30 + nameLength + extraLength;
  const data = buffer.subarray(start, start + entry.compressedSize);
  if (entry.method === 0) return Buffer.from(data);
  if (entry.method === 8)
    return inflateRawSync(data, { maxOutputLength: MAX_LIBRARY_FILE_BYTES });
  throw new Error("That archive uses an unsupported compression method.");
}

/** Archive path that stays inside the library folder, or null when unsafe. */
function safeArchivePath(name: string): string | null {
  const normalized = name.replace(/\\/g, "/");
  if (normalized.startsWith("/") || /^[a-z]:/i.test(normalized)) return null;
  const parts: string[] = [];
  for (const part of normalized.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") return null;
    parts.push(part);
  }
  if (parts.length === 0) return null;
  return parts.join("/");
}

/**
 * Unpacks an Arduino library archive into the user-data folder. The archive is
 * staged first, so a broken archive never replaces a working library.
 */
export async function installLibraryArchive(
  archivePath: string,
  folder: string,
  origin: "user" | "project" = "user",
): Promise<{
  name: string;
  version: string | null;
  author: string | null;
  description: string | null;
  folder: string;
  origin: "user" | "project" | "toolchain";
  builtIn: boolean;
}> {
  const stats = await stat(archivePath);
  if (!stats.isFile()) throw new Error("That file is not a library archive.");
  if (stats.size > MAX_LIBRARY_ARCHIVE_BYTES)
    throw new Error("That archive is too large to install.");
  const buffer = await readFile(archivePath);
  const entries = readZipEntries(buffer);
  const files: Array<{ relative: string; data: Buffer }> = [];
  let total = 0;
  for (const entry of entries) {
    if (entry.name.endsWith("/")) continue;
    const mode = (entry.externalAttributes >>> 16) & 0xffff;
    if ((mode & 0xf000) === 0xa000)
      throw new Error("That archive contains a link, which is not allowed.");
    const relative = safeArchivePath(entry.name);
    if (relative === null)
      throw new Error("That archive contains an unsafe file name.");
    const data = readZipEntry(buffer, entry);
    total += data.byteLength;
    if (total > MAX_LIBRARY_TOTAL_BYTES)
      throw new Error("That archive is too large to install.");
    files.push({ relative, data });
  }
  const roots = new Set(files.map((file) => file.relative.split("/")[0]));
  if (roots.size !== 1)
    throw new Error("That archive must hold exactly one library folder.");
  const rootName = [...roots][0];
  const propertiesFile = files.find(
    (file) => file.relative === `${rootName}/library.properties`,
  );
  if (propertiesFile === undefined)
    throw new Error(
      "That archive is not an Arduino library: library.properties is missing.",
    );
  const properties = parseLibraryProperties(propertiesFile.data.toString("utf8"));
  const name = libraryFolderName(properties.name ?? rootName);
  if (name === "") throw new Error("That library has no usable name.");
  const libraries = folder;
  const destination = join(libraries, name);
  if (!isInside(libraries, destination))
    throw new Error("That library has no usable name.");
  await mkdir(libraries, { recursive: true });
  const staging = join(
    libraries,
    `.install-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  );
  await mkdir(staging, { recursive: true });
  try {
    for (const file of files) {
      const relative = file.relative.slice(rootName.length + 1);
      if (relative === "") continue;
      const target = join(staging, ...relative.split("/"));
      if (!isInside(staging, target))
        throw new Error("That archive contains an unsafe file name.");
      await mkdir(join(target, ".."), { recursive: true });
      await writeFile(target, file.data);
    }
    const backup = `${destination}.old-${Date.now()}`;
    let replaced = false;
    if (existsSync(destination)) {
      await rename(destination, backup);
      replaced = true;
    }
    try {
      await rename(staging, destination);
    } catch (error) {
      if (replaced) await rename(backup, destination);
      throw error;
    }
    if (replaced)
      await rm(backup, { recursive: true, force: true });
    return await readLibraryFolder(destination, origin, false);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

/** Deletes an installed library. Bundled libraries are not touched. */
export async function removeInstalledLibrary(
  name: string,
  root: string,
): Promise<{ name: string }> {
  const folder = libraryFolderName(name);
  if (folder === "") throw new Error("That library has no usable name.");
  const libraries = root;
  const target = join(libraries, folder);
  if (!isInside(libraries, target))
    throw new Error("That library cannot be removed.");
  if (!existsSync(target))
    throw new Error("That library is not installed.");
  await rm(target, { recursive: true, force: true });
  return { name: folder };
}

/** Opens the library folder in the file manager. */
export async function revealLibrariesFolder(
  shell: Electron.Shell,
  folder: string,
): Promise<{ path: string }> {
  await mkdir(folder, { recursive: true });
  const failure = await shell.openPath(folder);
  if (failure !== "") throw new Error(failure);
  return { path: folder };
}