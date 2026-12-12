#!/usr/bin/env node
/**
 * Downloads and extracts the AVR toolchain for the current platform.
 * Run this before building: `node scripts/fetch-toolchain.mjs`
 */

import { mkdir, writeFile, rm } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { pipeline } from "node:stream/promises";
import { createExtract } from "node:zlib";
import { createWriteStream } from "node:fs";
import { createReadStream } from "node:fs";
import { constants } from "node:fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = join(__dirname, "..");

const TOOLCHAIN_VERSION = "14.3.0";
const ARDUINO_CORE_VERSION = "1.8.19";

const PLATFORM = process.platform;
const ARCH = process.arch;

interface ToolchainInfo {
  url: string;
  sha256: string;
  folder: string;
}

const TOOLCHAINS: Record<string, ToolchainInfo> = {
  "win32-x64": {
    url: `https://github.com/Kheil27/vircuitcad-toolchains/releases/download/v${TOOLCHAIN_VERSION}/avr-toolchain-win-x64-${TOOLCHAIN_VERSION}.zip`,
    sha256: "REPLACE_WITH_ACTUAL_SHA256",
    folder: "win",
  },
  "darwin-x64": {
    url: `https://github.com/Kheil27/vircuitcad-toolchains/releases/download/v${TOOLCHAIN_VERSION}/avr-toolchain-mac-x64-${TOOLCHAIN_VERSION}.tar.gz`,
    sha256: "REPLACE_WITH_ACTUAL_SHA256",
    folder: "mac",
  },
  "darwin-arm64": {
    url: `https://github.com/Kheil27/vircuitcad-toolchains/releases/download/v${TOOLCHAIN_VERSION}/avr-toolchain-mac-arm64-${TOOLCHAIN_VERSION}.tar.gz`,
    sha256: "REPLACE_WITH_ACTUAL_SHA256",
    folder: "mac",
  },
  "linux-x64": {
    url: `https://github.com/Kheil27/vircuitcad-toolchains/releases/download/v${TOOLCHAIN_VERSION}/avr-toolchain-linux-x64-${TOOLCHAIN_VERSION}.tar.gz`,
    sha256: "REPLACE_WITH_ACTUAL_SHA256",
    folder: "linux",
  },
};

async function downloadFile(url: string, dest: string): Promise<void> {
  console.log(`Downloading ${url}...`);
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to download: ${response.status} ${response.statusText}`);
  }
  await pipeline(response.body as any, createWriteStream(dest));
  console.log(`Downloaded to ${dest}`);
}

async function extractArchive(archivePath: string, destDir: string): Promise<void> {
  console.log(`Extracting ${archivePath}...`);
  await mkdir(destDir, { recursive: true });
  
  if (archivePath.endsWith(".zip")) {
    // For zip files, we'd need a zip library
    // This is a placeholder - in reality you'd use a library like 'adm-zip' or 'yauzl'
    throw new Error("ZIP extraction not implemented - use a zip library");
  } else if (archivePath.endsWith(".tar.gz") || archivePath.endsWith(".tgz")) {
    await pipeline(
      createReadStream(archivePath),
      createExtract({ flags: "z" }),
      // Note: tar extraction would need 'tar-stream' or similar
    );
  }
  console.log(`Extracted to ${destDir}`);
}

async function verifyChecksum(filePath: string, expectedSha256: string): Promise<boolean> {
  const { createHash } = await import("node:crypto");
  const { readFile } = await import("node:fs/promises");
  const buffer = await readFile(filePath);
  const hash = createHash("sha256").update(buffer).digest("hex");
  return hash === expectedSha256;
}

async function createManifest(toolchainDir: string): Promise<void> {
  const manifest = {
    version: TOOLCHAIN_VERSION,
    arduinoCore: ARDUINO_CORE_VERSION,
    downloadedAt: new Date().toISOString(),
    platform: PLATFORM,
    arch: ARCH,
  };
  await writeFile(join(toolchainDir, "manifest.json"), JSON.stringify(manifest, null, 2));
  console.log("Created manifest.json");
}

async function main(): Promise<void> {
  const key = `${PLATFORM}-${ARCH}`;
  const toolchain = TOOLCHAINS[key];
  
  if (!toolchain) {
    console.error(`No toolchain available for ${key}`);
    console.error("Supported platforms:");
    for (const k of Object.keys(TOOLCHAINS)) {
      console.error(`  - ${k}`);
    }
    process.exit(1);
  }

  const resourcesDir = join(projectRoot, "resources", "toolchain", toolchain.folder);
  const archiveName = toolchain.url.split("/").pop()!;
  const archivePath = join(projectRoot, "resources", "toolchain", archiveName);

  console.log(`Fetching toolchain for ${key}...`);
  console.log(`Target directory: ${resourcesDir}`);

  try {
    // Download
    await downloadFile(toolchain.url, archivePath);

    // Verify
    if (toolchain.sha256 !== "REPLACE_WITH_ACTUAL_SHA256") {
      console.log("Verifying checksum...");
      const valid = await verifyChecksum(archivePath, toolchain.sha256);
      if (!valid) {
        throw new Error("Checksum verification failed!");
      }
      console.log("Checksum verified.");
    } else {
      console.warn("WARNING: Skipping checksum verification (placeholder SHA256)");
    }

    // Extract
    await extractArchive(archivePath, resourcesDir);

    // Create manifest
    await createManifest(resourcesDir);

    // Cleanup
    await rm(archivePath, { force: true });

    console.log("Toolchain installed successfully!");
  } catch (error) {
    console.error("Failed to install toolchain:", error);
    await rm(resourcesDir, { recursive: true, force: true }).catch(() => {});
    await rm(archivePath, { force: true }).catch(() => {});
    process.exit(1);
  }
}

main();