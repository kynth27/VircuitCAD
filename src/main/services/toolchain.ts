import { join } from "node:path";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import {
  compileWithToolchain,
  toolchainStatusOf,
  resolveToolchain,
  MISSING_TOOLCHAIN_STATUS,
  MISSING_TOOLCHAIN_RESULT,
} from "./compiler.js";

/**
 * Real avr-gcc integration, with no Electron dependency so it can be tested
 * directly. The toolchain is vendored into `resources/toolchain/<platform>/` by
 * `scripts/fetch-toolchain.mjs`, so every step here runs offline: no network, no
 * system packages, no shell.
 */

/** Uno profile; the only board milestone 3 supports. */
export const BOARD = {
  mcu: "atmega328p",
  variant: "standard",
  defines: [
    "-DF_CPU=16000000L",
    "-DARDUINO=10819",
    "-DARDUINO_AVR_UNO",
    "-DARDUINO_ARCH_AVR",
  ],
  flashCapacity: 32256,
  ramCapacity: 2048,
};

/** A runaway sketch must not hold the compiler hostage. */
export const COMPILE_TIMEOUT_MS = 60_000;

/**
 * Describes a toolchain directory, or null when it is not installed. Windows
 * toolchains use `.exe` executables and keep their runtime DLLs next to them,
 * so only the Linux build needs the extra library search path.
 */
export interface Toolchain {
  dir: string;
  bin: string;
  hostLibs: string;
  arduino: string;
  coreArchive: string;
  avrGcc: string;
  avrGxx: string;
  avrObjcopy: string;
  avrSize: string;
}

export function toolchainFromDir(dir: string, platform = process.platform): Toolchain | null {
  const bin = join(dir, "bin");
  const exe = platform === "win32" ? ".exe" : "";
  const avrGxx = join(bin, `avr-g++${exe}`);
  if (!existsSync(avrGxx)) return null;
  return {
    dir,
    bin,
    hostLibs:
      platform === "linux" ? join(dir, "lib", "x86_64-linux-gnu") : "",
    arduino: join(dir, "arduino"),
    coreArchive: join(dir, "core", "uno", "core.a"),
    avrGcc: join(bin, `avr-gcc${exe}`),
    avrGxx,
    avrObjcopy: join(bin, `avr-objcopy${exe}`),
    avrSize: join(bin, `avr-size${exe}`),
  };
}

/** Re-export the compiler functions */
export {
  compileWithToolchain,
  toolchainStatusOf,
  resolveToolchain,
  MISSING_TOOLCHAIN_STATUS,
  MISSING_TOOLCHAIN_RESULT,
};