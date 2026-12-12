# VircuitCAD — Reconstructed Source Code

This is a reconstructed version of the VircuitCAD source code, reverse-engineered from the compiled Electron application using REA (Reverse Engineer Anything).

## Project Overview

Offline-first Arduino circuit simulator (Electron + React 19 + TypeScript). Bundles a vendored AVR toolchain for compiling sketches to Arduino Uno. Project files (`.vcc`) store circuit + sketch together.

## Architecture

- **Main process** (`src/main/index.ts`): Electron main, IPC handlers, AVR compilation pipeline, library manager, project I/O
- **Preload** (`src/preload/index.ts`): Context bridge exposing `window.api` to renderer
- **Renderer** (`src/renderer/`): React 19 + Konva canvas, schematic engine (standalone IIFE modules), CodeMirror editor
- **Schematic engine** (`src/renderer/assets/schematic-engine.js`): Auto-layout + SVG rendering for circuit diagrams (no React deps)

## Key Technologies

- Electron 30+, React 19.3, TypeScript (bundled via electron-vite)
- `avr8js` for simulation, `zod` for validation, `zustand` for state
- Vendored toolchain in `resources/toolchain/<platform>/` (avr-gcc, Arduino core, libraries)
- Project format: JSON with `format: "vircuit-project"`, version 2

## Developer Commands

```bash
# Install dependencies
npm install

# Development (Vite dev server + Electron)
npm run dev

# Production build (asar + electron-builder)
npm run build

# Lint
npm run lint

# Type check
npm run typecheck

# Download AVR toolchain (run before build)
npm run fetch-toolchain
```

## IPC Channels (shared `src/shared/ipc.ts`)

- `app:ping`, `build:compile`, `build:toolchain-status`
- `file:open`, `file:take-launch`, `file:save-project`, `file:export-*`
- `library:list`, `library:install`, `library:remove`, `library:reveal`
- `library:online-index`, `library:online-search`, `library:online-install`

## Compile Pipeline (main process only)

1. `collectPrototypes()` — extracts forward declarations from sketch
2. `buildTranslationUnit()` — wraps with `#include <Arduino.h>` + prototypes + `#line`
3. `resolveLibraries()` — scans `#include <X.h>`, finds libs in user/toolchain roots
4. `compileWithToolchain()` — invokes vendored `avr-g++`, links with `core.a`, runs `avr-objcopy` + `avr-size`
5. Returns `{ ok, hex, diagnostics[], memory, durationMs, libraries[] }`

## Board Profile (Uno only)

```ts
{ mcu: "atmega328p", variant: "standard", flashCapacity: 32256, ramCapacity: 2048 }
```

## Library Resolution

Search order: project libraries → user libraries → toolchain libraries. Recursive dependency resolution via `library.properties` `depends` field.

## Project Structure

```
src/
├── shared/           # Shared types (ipc, schemas, compile, project)
├── main/
│   ├── index.ts      # Electron main entry point
│   ├── startup.ts    # Launch file handling
│   ├── ipc/          # IPC handlers
│   └── services/     # Business logic (toolchain, compiler, files, libraries)
├── preload/
│   └── index.ts      # Preload script (context bridge)
└── renderer/
    ├── index.html    # HTML entry point
    ├── main.tsx      # React entry point
    ├── App.tsx       # Main app component
    ├── index.css     # Global styles
    └── assets/
        ├── schematic-engine.js  # Standalone schematic engine
        ├── damage-core.js       # Damage calculation
        └── damage-ratings.js    # Damage ratings
```

## Toolchain Setup

Before building, download the AVR toolchain for your platform:

```bash
npm run fetch-toolchain
```

This downloads a pre-built toolchain (avr-gcc, Arduino core, standard libraries) to `resources/toolchain/<platform>/`.

## Notes

- The original renderer was heavily bundled. The React components, circuit editor, CodeMirror integration, and simulation logic would need further reconstruction from the bundle.
- The schematic engine is preserved as-is from the original app (standalone UMD bundle).
- All main process logic has been reconstructed from the bundled `out/main/index.js`.
- Zod schemas provide strict validation for all IPC boundaries and file formats.

## License

MIT — Copyright (c) 2026 Kheil27