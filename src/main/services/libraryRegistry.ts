import { join } from "node:path";
import { mkdir, readFile, writeFile, rm, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { pipeline } from "node:stream/promises";
import { Readable, Transform } from "node:stream";
import { createWriteStream } from "node:fs";
import { resolveToolchain } from "./toolchain.js";

const ONLINE_INDEX_URL = "https://downloads.arduino.cc/libraries/library_index.json";
const ONLINE_INDEX_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_ONLINE_INDEX_BYTES = 128 * 1024 * 1024;
const MAX_ONLINE_ARCHIVE_BYTES = 64 * 1024 * 1024;
const MAX_ONLINE_ENTRIES = 60000;
const MAX_ONLINE_RESULTS = 50;
const ONLINE_REQUEST_TIMEOUT_MS = 60000;

/** The index the app reads; the environment variable is a mirror for tests. */
function onlineIndexUrl(): string {
  const override = process.env.VIRCUITCAD_LIBRARY_INDEX_URL;
  if (typeof override === "string" && override !== "") return override;
  return ONLINE_INDEX_URL;
}

/** Folder the downloaded index and its trimmed copy live in. */
export function registryFolder(app: Electron.App): string {
  return join(app.getPath("userData"), "library-index");
}

function cataloguePath(app: Electron.App): string {
  return join(registryFolder(app), "catalog.json");
}

function catalogueMetaPath(app: Electron.App): string {
  return join(registryFolder(app), "catalog-meta.json");
}

async function readJsonSafe<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(file, "utf8")) as T;
  } catch {
    return null;
  }
}

async function sha256File(file: string): Promise<string> {
  const hash = createHash("sha256");
  hash.update(await readFile(file));
  return hash.digest("hex");
}

/** Compares two dotted versions; the larger one wins. */
function compareVersions(left: string, right: string): number {
  const leftParts = left.split(".").map((part) => Number.parseInt(part, 10) || 0);
  const rightParts = right.split(".").map((part) => Number.parseInt(part, 10) || 0);
  const length = Math.max(leftParts.length, rightParts.length);
  for (let index = 0; index < length; index += 1) {
    const difference = (leftParts[index] ?? 0) - (rightParts[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/**
 * Reads the entries of the index one at a time. The document is large, so it
 * is never parsed as a whole.
 */
function parseIndexEntries(text: string): Array<Record<string, unknown>> {
  const entries: Array<Record<string, unknown>> = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  let escaped = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === '"') inString = false;
      continue;
    }
    if (character === '"') {
      inString = true;
      continue;
    }
    if (character === "{") {
      depth += 1;
      if (depth === 2 && start === -1) start = index;
      continue;
    }
    if (character === "}") {
      depth -= 1;
      if (depth === 1 && start !== -1) {
        const chunk = text.slice(start, index + 1);
        start = -1;
        if (entries.length < MAX_ONLINE_ENTRIES) {
          try {
            entries.push(JSON.parse(chunk));
          } catch {}
        }
      }
    }
  }
  return entries;
}

/** Downloads have to use HTTPS; a loopback mirror is allowed. */
function isAllowedDownloadUrl(url: string): boolean {
  if (typeof url !== "string" || url === "") return false;
  if (url.startsWith("https://")) return true;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "http:" &&
      ["127.0.0.1", "localhost", "::1"].includes(parsed.hostname)
    );
  } catch {
    return false;
  }
}

/** Keeps the fields the app shows and needs. */
function compactEntry(entry: Record<string, unknown>): {
  name: string;
  version: string;
  author: string | null;
  sentence: string | null;
  category: string | null;
  architectures: string[];
  url: string;
  size: number | null;
  checksum: string | null;
  license: string | null;
} | null {
  if (typeof entry.name !== "string" || entry.name === "") return null;
  if (typeof entry.version !== "string" || entry.version === "") return null;
  if (!isAllowedDownloadUrl(String(entry.url ?? ""))) return null;
  const architectures = Array.isArray(entry.architectures)
    ? entry.architectures.filter((value) => typeof value === "string") as string[]
    : [];
  return {
    name: entry.name,
    version: entry.version,
    author: typeof entry.author === "string" ? entry.author : null,
    sentence: typeof entry.sentence === "string" ? entry.sentence : null,
    category: typeof entry.category === "string" ? entry.category : null,
    architectures,
    url: String(entry.url),
    size: typeof entry.size === "number" ? entry.size : null,
    checksum: typeof entry.checksum === "string" ? entry.checksum : null,
    license: typeof entry.license === "string" ? entry.license : null,
  };
}

/** The newest version of every library in the index. */
function buildCatalogue(text: string): Array<{
  name: string;
  version: string;
  author: string | null;
  sentence: string | null;
  category: string | null;
  architectures: string[];
  url: string;
  size: number | null;
  checksum: string | null;
  license: string | null;
}> {
  const byName = new Map<
    string,
    {
      name: string;
      version: string;
      author: string | null;
      sentence: string | null;
      category: string | null;
      architectures: string[];
      url: string;
      size: number | null;
      checksum: string | null;
      license: string | null;
    }
  >();
  for (const entry of parseIndexEntries(text)) {
    const compact = compactEntry(entry);
    if (compact === null) continue;
    const current = byName.get(compact.name);
    if (current === undefined || compareVersions(compact.version, current.version) > 0)
      byName.set(compact.name, compact);
  }
  return [...byName.values()];
}

/** Downloads a file, refusing anything larger than the cap. */
async function downloadToFile(url: string, target: string, maxBytes: number): Promise<number> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ONLINE_REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok)
      throw new Error(`The server answered ${response.status}.`);
    const declared = Number(response.headers.get("content-length") ?? "0");
    if (Number.isFinite(declared) && declared > maxBytes)
      throw new Error("That file is too large.");
    let written = 0;
    const limiter = new Transform({
      transform(chunk: Buffer, _encoding: string, callback: (error?: Error | null, data?: Buffer) => void) {
        written += chunk.length;
        if (written > maxBytes) {
          callback(new Error("That file is too large."));
          return;
        }
        callback(null, chunk);
      },
    });
    const source = Readable.fromWeb(response.body as any);
    await pipeline(source, limiter, createWriteStream(target));
    return written;
  } finally {
    clearTimeout(timer);
  }
}

/** The trimmed catalogue on disk. */
export async function readCatalogue(app: Electron.App): Promise<Array<{
  name: string;
  version: string;
  author: string | null;
  sentence: string | null;
  category: string | null;
  architectures: string[];
  url: string;
  size: number | null;
  checksum: string | null;
  license: string | null;
}>> {
  const catalogue = await readJsonSafe<Array<{
    name: string;
    version: string;
    author: string | null;
    sentence: string | null;
    category: string | null;
    architectures: string[];
    url: string;
    size: number | null;
    checksum: string | null;
    license: string | null;
  }>>(cataloguePath(app));
  return Array.isArray(catalogue) ? catalogue : [];
}

export async function readCatalogueMeta(app: Electron.App): Promise<{
  fetchedAt: number;
  source: string;
  count: number;
} | null> {
  return await readJsonSafe(catalogueMetaPath(app));
}

/** Downloads the index when the cached copy is missing or stale. */
export async function refreshOnlineIndex(
  app: Electron.App,
  force = false,
): Promise<{
  updated: boolean;
  count: number;
  fetchedAt: number;
  source: string;
}> {
  const folder = registryFolder(app);
  await mkdir(folder, { recursive: true });
  const meta = await readCatalogueMeta(app);
  const catalogue = await readCatalogue(app);
  const fresh =
    meta !== null &&
    typeof meta.fetchedAt === "number" &&
    Date.now() - meta.fetchedAt < ONLINE_INDEX_TTL_MS &&
    catalogue.length > 0;
  if (!force && fresh)
    return {
      updated: false,
      count: catalogue.length,
      fetchedAt: meta.fetchedAt,
      source: typeof meta.source === "string" ? meta.source : onlineIndexUrl(),
    };
  const target = join(folder, `index-${Date.now()}.json`);
  try {
    await downloadToFile(onlineIndexUrl(), target, MAX_ONLINE_INDEX_BYTES);
    const text = await readFile(target, "utf8");
    const entries = buildCatalogue(text);
    if (entries.length === 0)
      throw new Error("The library index could not be read.");
    const fetchedAt = Date.now();
    await writeFile(cataloguePath(app), JSON.stringify(entries), "utf8");
    await writeFile(
      catalogueMetaPath(app),
      JSON.stringify({
        fetchedAt,
        source: onlineIndexUrl(),
        count: entries.length,
      }),
      "utf8",
    );
    return {
      updated: true,
      count: entries.length,
      fetchedAt,
      source: onlineIndexUrl(),
    };
  } finally {
    await rm(target, { force: true });
  }
}

/** How well a library matches the search terms. */
function scoreLibrary(
  library: {
    name: string;
    author: string | null;
    sentence: string | null;
    category: string | null;
  },
  needle: string,
): number {
  if (needle === "") return 1;
  const name = library.name.toLowerCase();
  if (name === needle) return 100;
  if (name.startsWith(needle)) return 80;
  if (name.includes(needle)) return 60;
  if ((library.author ?? "").toLowerCase().includes(needle)) return 40;
  if ((library.sentence ?? "").toLowerCase().includes(needle)) return 20;
  if ((library.category ?? "").toLowerCase().includes(needle)) return 10;
  return 0;
}

/** The libraries that match the search terms, best match first. */
export async function searchOnlineLibraries(
  app: Electron.App,
  query: string,
  limit = 30,
): Promise<Array<{
  name: string;
  version: string;
  author: string | null;
  sentence: string | null;
  category: string | null;
  architectures: string[];
  url: string;
  size: number | null;
  checksum: string | null;
  license: string | null;
}>> {
  const catalogue = await readCatalogue(app);
  const needle = query.trim().toLowerCase();
  const scored: Array<{
    score: number;
    library: {
      name: string;
      version: string;
      author: string | null;
      sentence: string | null;
      category: string | null;
      architectures: string[];
      url: string;
      size: number | null;
      checksum: string | null;
      license: string | null;
    };
  }> = [];
  for (const library of catalogue) {
    const score = scoreLibrary(library, needle);
    if (score > 0) scored.push({ score, library });
  }
  scored.sort(
    (left, right) =>
      right.score - left.score ||
      left.library.name.localeCompare(right.library.name),
  );
  return scored
    .slice(0, Math.min(limit, MAX_ONLINE_RESULTS))
    .map((entry) => entry.library);
}

/**
 * Downloads a library and installs it. The archive is checked against the
 * checksum in the index before it is unpacked, and the licence has to be
 * accepted by the user.
 */
export async function installOnlineLibrary(
  app: Electron.App,
  request: {
    name: string;
    version: string;
    target: "user" | "project" | "online";
    licenseAccepted: boolean;
  },
  projectFolder: string | null,
): Promise<{
  name: string;
  version: string | null;
  author: string | null;
  description: string | null;
  folder: string;
  origin: "user" | "project" | "toolchain";
  builtIn: boolean;
}> {
  const catalogue = await readCatalogue(app);
  const entry = catalogue.find(
    (library) =>
      library.name === request.name && library.version === request.version,
  );
  if (entry === undefined)
    throw new Error("That library is no longer in the index.");
  if (!request.licenseAccepted)
    throw new Error("Accept the licence before installing this library.");
  if (typeof entry.checksum !== "string" || entry.checksum === "")
    throw new Error("That library cannot be verified and will not be installed.");
  const { libraryRootFor } = await import("./libraryManager.js");
  const root = libraryRootFor(request.target, projectFolder, app);
  const folder = registryFolder(app);
  await mkdir(folder, { recursive: true });
  const archive = join(folder, `download-${Date.now()}.zip`);
  try {
    await downloadToFile(entry.url, archive, MAX_ONLINE_ARCHIVE_BYTES);
    const digest = await sha256File(archive);
    const expected = entry.checksum.replace(/^sha-256:/i, "").trim().toLowerCase();
    if (digest !== expected)
      throw new Error("That download did not match the checksum in the index.");
    const { installLibraryArchive } = await import("./libraryManager.js");
    return await installLibraryArchive(archive, root.folder, root.origin);
  } finally {
    await rm(archive, { force: true });
  }
}