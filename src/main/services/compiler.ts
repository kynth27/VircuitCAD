import { join, delimiter, relative, isAbsolute, resolve, basename } from "node:path";
import { spawn } from "node:child_process";
import { openSync, closeSync, readFileSync, rmSync, existsSync } from "node:fs";
import { mkdtemp, writeFile, rm, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { app } from "electron";
import { BOARD, COMPILE_TIMEOUT_MS, toolchainFromDir, type Toolchain } from "./toolchain.js";
import { buildTranslationUnit, parseCompilerOutput, parseSizeOutput } from "../../shared/compile.js";
import { dedupeDiagnostics } from "./diagnostics.js";

/** How many includes and libraries one sketch may pull in. */
const MAX_LIBRARY_HEADERS = 40;
const MAX_LIBRARIES_PER_SKETCH = 24;
const MAX_LIBRARY_SOURCE_FILES = 160;

/**
 * Parsed `library.properties`, the metadata file every Arduino library ships.
 * Unknown keys are ignored; only the ones the app reads are kept.
 */
export function parseLibraryProperties(text: string): Record<string, string> {
  const properties: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator <= 0) continue;
    properties[trimmed.slice(0, separator).trim().toLowerCase()] = trimmed
      .slice(separator + 1)
      .trim();
  }
  return properties;
}

/** Header names a source file pulls in with angle brackets. */
export function includedHeaders(text: string): Set<string> {
  const headers = new Set<string>();
  for (const match of text.matchAll(/^\s*#\s*include\s*<([^>]+)>/gm)) {
    const header = match[1];
    if (header !== void 0) headers.add(header.trim());
  }
  return headers;
}

/** True when `file` stays inside `root`; a library cannot reach outside itself. */
export function isInside(rootDir: string, file: string): boolean {
  const relativePath = relative(rootDir, file);
  return (
    relativePath !== "" &&
    !relativePath.startsWith("..") &&
    !isAbsolute(relativePath)
  );
}

async function readTextSafe(file: string): Promise<string> {
  try {
    return await readFile(file, "utf8");
  } catch {
    return "";
  }
}

export async function readLibraryProperties(libraryRoot: string): Promise<Record<string, string>> {
  const text = await readTextSafe(join(libraryRoot, "library.properties"));
  return text === "" ? {} : parseLibraryProperties(text);
}

/**
 * Finds the library that provides `header` under one search root. The header
 * may sit at the top of the library folder or in `src/`, and its file name
 * does not have to match the folder name.
 */
export async function findLibraryInRoot(
  rootDir: string,
  header: string,
): Promise<{ libraryRoot: string; includeDir: string } | null> {
  let entries;
  try {
    entries = await readdir(rootDir, { withFileTypes: true });
  } catch {
    return null;
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const libraryRoot = join(rootDir, entry.name);
    for (const candidate of [libraryRoot, join(libraryRoot, "src")]) {
      if (!existsSync(join(candidate, header))) continue;
      return { libraryRoot, includeDir: candidate };
    }
  }
  return null;
}

/**
 * Source files of a library, confined to the library folder. `examples/`,
 * `test/`, `docs/` and `extras/` never belong to a build.
 */
export async function librarySources(libraryRoot: string): Promise<string[]> {
  const sources: string[] = [];
  const seen = new Set<string>();
  const stack = [libraryRoot];
  while (stack.length > 0) {
    const dir = stack.pop()!;
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (/^(examples?|tests?|docs?|extras?)$/i.test(entry.name)) continue;
        stack.push(full);
        continue;
      }
      if (!/\.(c|cpp|S)$/.test(entry.name)) continue;
      if (!isInside(libraryRoot, full)) continue;
      const key = resolve(full);
      if (seen.has(key)) continue;
      seen.add(key);
      sources.push(full);
      if (sources.length >= MAX_LIBRARY_SOURCE_FILES) return sources;
    }
  }
  return sources;
}

/** Precompiled archives a library ships (`avr/lib<Name>.a`), when it has any. */
export async function libraryArchives(libraryRoot: string): Promise<Array<{ dir: string; name: string }>> {
  const archives: Array<{ dir: string; name: string }> = [];
  for (const subdir of ["avr", "lib"]) {
    const dir = join(libraryRoot, subdir);
    let entries;
    try {
      entries = await readdir(dir);
    } catch {
      continue;
    }
    for (const file of entries) {
      if (!file.endsWith(".a")) continue;
      const full = join(dir, file);
      if (!isInside(libraryRoot, full)) continue;
      archives.push({
        dir,
        name: file.replace(/^lib/, "").replace(/\.a$/, ""),
      });
    }
  }
  return archives;
}

/**
 * Libraries the sketch pulls in with `#include <X.h>`.
 *
 * Roots are searched in order (the user's own folders first, then the
 * toolchain's), and the sources of every matched library are scanned for
 * further includes, so a library that depends on another one still builds.
 */
export async function resolveLibraries(
  toolchain: Toolchain,
  sketch: string,
  extraRoots: Array<{ dir: string; origin: "user" | "project" | "toolchain" }> = [],
): Promise<Array<{
  name: string;
  version: string | null;
  author: string | null;
  origin: "toolchain" | "user" | "project";
  libraryRoot: string;
  includeDirs: string[];
  sources: string[];
  archives: Array<{ dir: string; name: string }>;
  depends: string;
}>> {
  const roots = [
    ...extraRoots,
    {
      dir: join(toolchain.arduino, "libraries"),
      origin: "toolchain" as const,
    },
  ].filter((entry) => existsSync(entry.dir));
  const pending = [...includedHeaders(sketch)];
  if (pending.length === 0) return [];
  const resolved: Array<{
    name: string;
    version: string | null;
    author: string | null;
    origin: "toolchain" | "user" | "project";
    libraryRoot: string;
    includeDirs: string[];
    sources: string[];
    archives: Array<{ dir: string; name: string }>;
    depends: string;
  }> = [];
  const seenHeaders = new Set<string>();
  const seenLibraries = new Set<string>();
  while (pending.length > 0 && resolved.length < MAX_LIBRARIES_PER_SKETCH) {
    const header = pending.shift();
    if (header === void 0 || seenHeaders.has(header)) continue;
    seenHeaders.add(header);
    if (seenHeaders.size > MAX_LIBRARY_HEADERS) break;
    let found: { libraryRoot: string; includeDir: string; origin: "toolchain" | "user" | "project" } | null = null;
    for (const root of roots) {
      const match = await findLibraryInRoot(root.dir, header);
      if (match === null) continue;
      found = { ...match, origin: root.origin };
      break;
    }
    if (found === null) continue;
    const key = resolve(found.libraryRoot);
    if (seenLibraries.has(key)) continue;
    seenLibraries.add(key);
    const properties = await readLibraryProperties(found.libraryRoot);
    const sources = await librarySources(found.libraryRoot);
    const archives = await libraryArchives(found.libraryRoot);
    const library = {
      name: properties.name ?? basename(found.libraryRoot),
      version: properties.version ?? null,
      author: properties.author ?? null,
      origin: found.origin,
      libraryRoot: found.libraryRoot,
      includeDirs: [
        ...new Set([
          found.libraryRoot,
          found.includeDir,
          join(found.libraryRoot, "src"),
        ]),
      ],
      sources: archives.length > 0 ? [] : sources,
      archives,
      depends: properties.depends ?? "",
    };
    resolved.push(library);
    for (const source of sources) {
      const text = await readTextSafe(source);
      for (const nested of includedHeaders(text)) {
        if (!seenHeaders.has(nested)) pending.push(nested);
      }
    }
    for (const dependency of library.depends
      .split(",")
      .map((value) => value.trim())
      .filter((value) => value !== "")) {
      const dependencyHeader = dependency.endsWith(".h")
        ? dependency
        : `${dependency}.h`;
      if (!seenHeaders.has(dependencyHeader)) pending.push(dependencyHeader);
    }
  }
  return resolved;
}

/** Runs a command and captures stdout/stderr to temp files. */
async function run(
  command: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  cwd: string,
): Promise<{ code: number | null; stdout: string; stderr: string; timedOut: boolean }> {
  return new Promise((resolve, reject) => {
    const token = `${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const stdoutPath = join(tmpdir(), `vircuitcad-${token}.stdout`);
    const stderrPath = join(tmpdir(), `vircuitcad-${token}.stderr`);
    let stdoutFd: number | null = null;
    let stderrFd: number | null = null;
    try {
      stdoutFd = openSync(stdoutPath, "w");
      stderrFd = openSync(stderrPath, "w");
    } catch (error) {
      if (stdoutFd !== null) closeSync(stdoutFd);
      if (stderrFd !== null) closeSync(stderrFd);
      reject(error);
      return;
    }
    const child = spawn(command, [...args], {
      cwd,
      env,
      timeout: COMPILE_TIMEOUT_MS,
      stdio: ["ignore", stdoutFd, stderrFd],
      windowsHide: true,
    });
    let spawnError: Error | null = null;
    let timedOut = false;
    child.on("error", (error) => {
      spawnError = error;
    });
    child.on("close", (code, signal) => {
      timedOut = signal === "SIGTERM" || signal === "SIGKILL";
      try {
        closeSync(stdoutFd);
        closeSync(stderrFd);
      } catch {}
      const stdout = readFileSync(stdoutPath, "utf8");
      const stderr = readFileSync(stderrPath, "utf8");
      rmSync(stdoutPath, { force: true });
      rmSync(stderrPath, { force: true });
      if (spawnError !== null) {
        reject(spawnError);
        return;
      }
      resolve({
        code,
        stdout,
        stderr,
        timedOut,
      });
    });
  });
}

function toolchainEnv(toolchain: Toolchain): NodeJS.ProcessEnv {
  const env = { ...process.env };
  if (toolchain.hostLibs !== "") env.LD_LIBRARY_PATH = toolchain.hostLibs;
  return env;
}

async function readVersion(command: string, env: NodeJS.ProcessEnv): Promise<string> {
  return (
    (await run(command, ["--version"], env, tmpdir())).stdout.split("\n")[0] ?? ""
  ).trim();
}

/** Compiles a sketch with the vendored toolchain. */
export async function compileWithToolchain(
  toolchain: Toolchain,
  sketch: string,
  extraRoots: Array<{ dir: string; origin: "user" | "project" | "toolchain" }> = [],
): Promise<{
  ok: boolean;
  hex: string | null;
  diagnostics: Array<{ severity: "error" | "warning" | "note"; line: number | null; column: number | null; message: string }>;
  memory: { flashBytes: number; flashCapacity: number; ramBytes: number; ramCapacity: number } | null;
  durationMs: number;
  libraries?: Array<{ name: string; version: string | null; author: string | null; origin: "toolchain" | "user" | "project" }>;
}> {
  const startedAt = Date.now();
  const env = toolchainEnv(toolchain);
  const buildDir = await mkdtemp(join(tmpdir(), "vircuitcad-build-"));
  const keepBuild = process.env.VIRCUITCAD_KEEP_BUILD === "1";
  const diagnostics: Array<{ severity: "error" | "warning" | "note"; line: number | null; column: number | null; message: string }> = [];
  try {
    const unit = buildTranslationUnit(sketch, "sketch.ino");
    const sourcePath = join(buildDir, `${unit.fileName}.cpp`);
    await writeFile(sourcePath, unit.source);
    const libraries = await resolveLibraries(toolchain, sketch, extraRoots);
    const includeArgs = [
      `-I${join(toolchain.arduino, "cores", "arduino")}`,
      `-I${join(toolchain.arduino, "variants", BOARD.variant)}`,
      ...libraries.flatMap((library) =>
        library.includeDirs.map((dir) => `-I${dir}`),
      ),
    ];
    const compileArgs = [
      `-mmcu=${BOARD.mcu}`,
      ...BOARD.defines,
      "-Os",
      "-g",
      "-ffunction-sections",
      "-fdata-sections",
      "-Wall",
      "-fno-exceptions",
      "-fno-threadsafe-statics",
      ...includeArgs,
    ];
    const sketchObject = join(buildDir, "sketch.ino.o");
    const sketchBuild = await run(
      toolchain.avrGxx,
      [...compileArgs, "-c", sourcePath, "-o", sketchObject],
      env,
      buildDir,
    );
    diagnostics.push(...parseCompilerOutput(sketchBuild.stderr));
    const objects = [sketchObject];
    for (const library of libraries)
      for (const source of library.sources) {
        const object = join(
          buildDir,
          `${source.replace(/[^\w.-]/g, "_")}.o`,
        );
        const outcome = await run(
          /\.(c|S)$/.test(source) ? toolchain.avrGcc : toolchain.avrGxx,
          [...compileArgs, "-c", source, "-o", object],
          env,
          buildDir,
        );
        diagnostics.push(...parseCompilerOutput(outcome.stderr));
        objects.push(object);
      }
    if (sketchBuild.timedOut)
      diagnostics.push({
        severity: "error",
        line: null,
        column: null,
        message: `Compilation timed out after ${COMPILE_TIMEOUT_MS / 1e3} seconds.`,
      });
    const elfPath = join(buildDir, "sketch.elf");
    const linkOutcome = await run(
      toolchain.avrGxx,
      [
        `-mmcu=${BOARD.mcu}`,
        "-Os",
        "-g",
        "-Wl,--gc-sections",
        "-Wl,--relax",
        "-o",
        elfPath,
        ...objects,
        ...libraries.flatMap((library) =>
          library.archives.flatMap((archive) => [
            `-L${archive.dir}`,
            `-l${archive.name}`,
          ]),
        ),
        toolchain.coreArchive,
        "-lm",
      ],
      env,
      buildDir,
    );
    diagnostics.push(...parseCompilerOutput(linkOutcome.stderr));
    const unique = dedupeDiagnostics(diagnostics);
    const hasErrors = unique.some(
      (diagnostic) => diagnostic.severity === "error",
    );
    if (!existsSync(elfPath) || hasErrors)
      return {
        ok: false,
        hex: null,
        diagnostics: unique,
        memory: null,
        durationMs: Date.now() - startedAt,
      };
    const hexPath = join(buildDir, "sketch.hex");
    const objcopyOutcome = await run(
      toolchain.avrObjcopy,
      ["-O", "ihex", "-R", ".eeprom", elfPath, hexPath],
      env,
      buildDir,
    );
    if (objcopyOutcome.code !== 0 || !existsSync(hexPath))
      return {
        ok: false,
        hex: null,
        diagnostics: dedupeDiagnostics([
          ...unique,
          {
            severity: "error",
            line: null,
            column: null,
            message: objcopyOutcome.stderr.trim() || "avr-objcopy failed.",
          },
        ]),
        memory: null,
        durationMs: Date.now() - startedAt,
      };
    const sizeOutcome = await run(
      toolchain.avrSize,
      ["--mcu", BOARD.mcu, "--format=avr", elfPath],
      env,
      buildDir,
    );
    return {
      ok: true,
      hex: await readFile(hexPath, "utf8"),
      diagnostics: unique,
      memory: parseSizeOutput(
        `${sizeOutcome.stdout}\n${sizeOutcome.stderr}`,
        BOARD.flashCapacity,
        BOARD.ramCapacity,
      ),
      durationMs: Date.now() - startedAt,
      libraries: libraries.map((library) => ({
        name: library.name,
        version: library.version,
        author: library.author,
        origin: library.origin,
      })),
    };
  } catch (error) {
    return {
      ok: false,
      hex: null,
      diagnostics: dedupeDiagnostics([
        ...diagnostics,
        {
          severity: "error",
          line: null,
          column: null,
          message: error instanceof Error ? error.message : String(error),
        },
      ]),
      memory: null,
      durationMs: Date.now() - startedAt,
    };
  } finally {
    if (!keepBuild)
      await rm(buildDir, { recursive: true, force: true }).catch(() => {});
  }
}

/** Reads the Arduino core version from the toolchain manifest. */
function readArduinoCoreVersion(manifest: string | null): string | null {
  if (manifest === null) return null;
  try {
    const parsed = JSON.parse(manifest);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "arduinoCore" in parsed
    ) {
      const value = parsed.arduinoCore;
      return typeof value === "string" ? value : null;
    }
  } catch {
    return null;
  }
  return null;
}

/** Reads the toolchain status (version, core availability). */
export async function toolchainStatusOf(toolchain: Toolchain): Promise<{
  available: boolean;
  detail: string;
  avrGcc: string | null;
  arduinoCore: string | null;
}> {
  try {
    const version = await readVersion(toolchain.avrGxx, toolchainEnv(toolchain));
    const hasCore = existsSync(toolchain.coreArchive);
    const manifest = await readFile(
      join(toolchain.dir, "manifest.json"),
      "utf8",
    ).catch(() => null);
    return {
      available: hasCore,
      detail: hasCore
        ? version
        : `${version} (the precompiled Arduino core is missing; re-run the toolchain script)`,
      avrGcc: version,
      arduinoCore: readArduinoCoreVersion(manifest),
    };
  } catch (error) {
    return {
      available: false,
      detail: error instanceof Error ? error.message : String(error),
      avrGcc: null,
      arduinoCore: null,
    };
  }
}

/** Missing toolchain status. */
export const MISSING_TOOLCHAIN_STATUS = {
  available: false,
  detail:
    'Not installed. Reinstall VircuitCAD, or run "node scripts/fetch-toolchain.mjs" in a source checkout.',
  avrGcc: null,
  arduinoCore: null,
};

/** Missing toolchain compile result. */
export const MISSING_TOOLCHAIN_RESULT = {
  ok: false,
  hex: null,
  diagnostics: [
    {
      severity: "error" as const,
      line: null,
      column: null,
      message:
        'The Arduino toolchain is missing from this installation. Reinstall VircuitCAD, or run "node scripts/fetch-toolchain.mjs" in a source checkout.',
    },
  ],
  memory: null,
  durationMs: 0,
};

/** Candidate toolchain roots, most specific first. */
function toolchainCandidates(): string[] {
  const platformDir =
    process.platform === "win32"
      ? "win"
      : process.platform === "darwin"
      ? "mac"
      : "linux";
  // The directory names match electron-builder's `${os}` macro (`win`, `mac`,
  // `linux`), not Node's `process.platform` values.
  const candidates: string[] = [];
  if (typeof process.resourcesPath === "string") {
    candidates.push(join(process.resourcesPath, "toolchain", platformDir));
  }
  try {
    candidates.push(
      join(app.getAppPath(), "resources", "toolchain", platformDir),
    );
  } catch {
    // `app` is not ready yet; the packaged and cwd candidates still apply.
  }
  candidates.push(join(process.cwd(), "resources", "toolchain", platformDir));
  return candidates;
}

/** Resolves the first available toolchain. */
export function resolveToolchain(): Toolchain | null {
  for (const dir of toolchainCandidates()) {
    const toolchain = toolchainFromDir(dir);
    if (toolchain !== null) return toolchain;
  }
  return null;
}

/**
 * Compiles are serialised: a classroom machine should not start a second
 * compiler while the first one is still running.
 */
let queue: Promise<unknown> = Promise.resolve();

/**
 * Where user-installed libraries live: the folders named by
 * `VIRCUITCAD_LIBRARY_PATH`, the project's own `libraries/` folder and the
 * app's user-data folder. The toolchain's own libraries come last, so a user
 * library of the same name wins, exactly like the Arduino IDE.
 */
export function libraryRoots(
  projectDir: string | null = null,
): Array<{ dir: string; origin: "user" | "project" | "toolchain" }> {
  const roots: Array<{ dir: string; origin: "user" | "project" | "toolchain" }> = [];
  const override = process.env.VIRCUITCAD_LIBRARY_PATH;
  if (typeof override === "string" && override !== "") {
    for (const entry of override.split(delimiter)) {
      const trimmed = entry.trim();
      if (trimmed !== "") roots.push({ dir: trimmed, origin: "user" });
    }
  }
  if (typeof projectDir === "string" && projectDir !== "") {
    roots.push({
      dir: join(projectDir, "libraries"),
      origin: "project",
    });
  }
  try {
    roots.push({
      dir: join(app.getPath("userData"), "libraries"),
      origin: "user",
    });
  } catch {
    // `app.getPath` throws before the app is ready; skip the user-data root.
  }
  return roots;
}

/** Compiles a sketch using the vendored toolchain. */
export async function compileSketch(
  sketch: string,
  projectDir: string | null = null,
): Promise<{
  ok: boolean;
  hex: string | null;
  diagnostics: Array<{ severity: "error" | "warning" | "note"; line: number | null; column: number | null; message: string }>;
  memory: { flashBytes: number; flashCapacity: number; ramBytes: number; ramCapacity: number } | null;
  durationMs: number;
  libraries?: Array<{ name: string; version: string | null; author: string | null; origin: "toolchain" | "user" | "project" }>;
}> {
  const task = queue.then(async () => {
    const toolchain = resolveToolchain();
    if (toolchain === null) return MISSING_TOOLCHAIN_RESULT;
    return compileWithToolchain(toolchain, sketch, libraryRoots(projectDir));
  });
  queue = task.catch(() => void 0);
  return task;
}

/** Reads the toolchain status. */
export async function readToolchainStatus(): Promise<{
  available: boolean;
  detail: string;
  avrGcc: string | null;
  arduinoCore: string | null;
}> {
  const toolchain = resolveToolchain();
  if (toolchain === null) return MISSING_TOOLCHAIN_STATUS;
  return toolchainStatusOf(toolchain);
}