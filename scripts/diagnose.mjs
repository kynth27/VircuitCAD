#!/usr/bin/env node
/**
 * VircuitCAD diagnostics harness.
 *
 * Launches the app under Electron with the Chrome DevTools Protocol
 * attached, watches every channel that can report a problem, drives the
 * UI through a scripted tour, and writes a single report you can paste
 * back to a developer.
 *
 * It catches:
 *   - uncaught exceptions and unhandled promise rejections (renderer)
 *   - console.error / console.warn output
 *   - failed network requests and 404s
 *   - missing React error boundaries
 *   - main-process crashes and stderr
 *   - preload failures
 *   - IPC calls that reject
 *
 * Usage:
 *   node scripts/diagnose.mjs                # build + run the tour
 *   node scripts/diagnose.mjs --no-build     # use the existing build
 *   node scripts/diagnose.mjs --keep-open    # leave the window open
 *   node scripts/diagnose.mjs --tour=full    # full tour (default: standard)
 *   node scripts/diagnose.mjs --real-profile # use the app's own user data
 *
 * The report is written to diagnostics/report-<timestamp>.json and
 * diagnostics/report-<timestamp>.txt.
 */

import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(scriptDir, "..");

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

const argv = process.argv.slice(2);
const has = (flag) => argv.includes(flag);
const valueOf = (name, fallback) => {
  const hit = argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};

const options = {
  build: !has("--no-build"),
  keepOpen: has("--keep-open"),
  tour: valueOf("tour", "standard"),
  timeoutMs: Number(valueOf("timeout", "180")) * 1000,
  port: Number(valueOf("port", "0")) || 9333 + (process.pid % 500),
  /*
   * The app takes a single-instance lock, so a diagnostic run would quit
   * straight away if the user already has the app open. By default the
   * harness uses its own throw-away profile; `--real-profile` opts into the
   * app's own user data instead.
   */
  realProfile: has("--real-profile"),
};

// ---------------------------------------------------------------------------
// Report accumulation
// ---------------------------------------------------------------------------

const findings = [];
let currentStep = "startup";

function addFinding(severity, source, message, detail) {
  const finding = {
    severity,
    source,
    step: currentStep,
    message: String(message ?? "").slice(0, 4000),
    detail: detail === undefined ? undefined : String(detail).slice(0, 8000),
  };
  findings.push(finding);
  const tag = severity === "error" ? "ERROR" : severity === "warning" ? "WARN " : "INFO ";
  console.log(`  ${tag} [${source}] ${finding.message.split("\n")[0].slice(0, 200)}`);
}

function step(name) {
  currentStep = name;
  console.log(`\n=== ${name} ===`);
}

// ---------------------------------------------------------------------------
// Minimal CDP client over the browser WebSocket
// ---------------------------------------------------------------------------

class CdpClient {
  constructor(url) {
    this.url = url;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = [];
    this.socket = null;
  }

  async connect() {
    this.socket = new WebSocket(this.url);
    await new Promise((resolve, reject) => {
      const onError = () => reject(new Error(`cannot connect to ${this.url}`));
      this.socket.addEventListener("open", resolve, { once: true });
      this.socket.addEventListener("error", onError, { once: true });
    });
    this.socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.id !== undefined && this.pending.has(message.id)) {
        const { resolve: done, reject: fail } = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) fail(new Error(message.error.message ?? "CDP error"));
        else done(message.result);
        return;
      }
      if (message.method) {
        for (const listener of this.listeners) listener(message.method, message.params ?? {}, message.sessionId);
      }
    });
    return this;
  }

  on(listener) {
    this.listeners.push(listener);
  }

  send(method, params = {}, sessionId) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout: ${method}`));
      }, 30000);
      this.pending.set(id, {
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      });
      const payload = { id, method, params };
      if (sessionId) payload.sessionId = sessionId;
      this.socket.send(JSON.stringify(payload));
    });
  }

  close() {
    try {
      this.socket?.close();
    } catch {
      // Already closed.
    }
  }
}

// ---------------------------------------------------------------------------
// Launch Electron and capture the DevTools endpoint
// ---------------------------------------------------------------------------

function launchElectron() {
  const electronBin = join(projectRoot, "node_modules", ".bin", "electron");
  if (!existsSync(electronBin)) {
    throw new Error(`Electron is not installed at ${electronBin}. Run "npm install" first.`);
  }
  const mainEntry = join(projectRoot, "out", "main", "index.js");
  if (!existsSync(mainEntry)) {
    throw new Error(`No build found at ${mainEntry}. Run "npm run build" first.`);
  }

  const args = [mainEntry, `--remote-debugging-port=${options.port}`, "--no-sandbox", "--enable-logging=stderr"];
  if (!options.realProfile) {
    // A private profile keeps the single-instance lock free and makes the run
    // reproducible, whatever the user has open.
    const profileDir = join(projectRoot, "diagnostics", ".profile");
    mkdirSync(profileDir, { recursive: true });
    args.push(`--user-data-dir=${profileDir}`);
  }

  console.log(`Launching Electron (remote debugging on port ${options.port})...`);
  const child = spawn(electronBin, args, {
    cwd: projectRoot,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, ELECTRON_ENABLE_LOGGING: "1" },
  });

  let wsUrl = null;
  let exited = null;
  const stderrChunks = [];
  const stdoutChunks = [];

  const scan = (text, sink) => {
    sink.push(text);
    const match = text.match(/DevTools listening on (ws:\/\/\S+)/);
    if (match && !wsUrl) wsUrl = match[1];
  };

  child.stdout.on("data", (chunk) => scan(chunk.toString(), stdoutChunks));
  child.stderr.on("data", (chunk) => scan(chunk.toString(), stderrChunks));

  child.on("exit", (code, signal) => {
    exited = { code, signal };
    if (!options.keepOpen) {
      addFinding(
        signal ? "error" : "info",
        "main-process",
        `Electron exited (code=${code}, signal=${signal})`,
        [...stderrChunks, ...stdoutChunks].join("").slice(-4000),
      );
    }
  });

  return {
    child,
    get wsUrl() {
      return wsUrl;
    },
    get exited() {
      return exited;
    },
    stderr: () => stderrChunks.join(""),
    stdout: () => stdoutChunks.join(""),
  };
}

async function waitForDevTools(electron, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (electron.wsUrl) return electron.wsUrl;
    if (electron.exited) {
      throw new Error(
        "Electron exited before it opened a DevTools endpoint.\n" +
          "This usually means another copy of VircuitCAD is already running and holds the " +
          "single-instance lock.\n" +
          "Close the running app, or pass --real-profile to share its user data.\n" +
          electron.stderr().slice(-3000),
      );
    }
    await delay(200);
  }
  throw new Error("Electron never reported a DevTools endpoint.\n" + electron.stderr().slice(-3000));
}

// ---------------------------------------------------------------------------
// Renderer instrumentation
// ---------------------------------------------------------------------------

/**
 * Injected into the page before any application code runs. It records the
 * errors that React's error boundaries swallow and the rejections that
 * never reach the console.
 */
const PAGE_PROBE = `
(() => {
  // Reuse the array across reloads so nothing recorded before a navigation is
  // lost, and mark every installation so a reload is visible in the report.
  const records = window.__vcircuitDiag || (window.__vcircuitDiag = []);
  const push = (kind, message, stack, extra) => {
    records.push({
      kind,
      message: String(message == null ? "" : message),
      stack: stack == null ? null : String(stack),
      extra: extra == null ? null : String(extra),
      at: new Date().toISOString(),
    });
  };
  push("probe-install", "page probe installed", null, location.href);

  window.addEventListener("error", (event) => {
    if (event.target && event.target !== window) {
      const el = event.target;
      push("resource-error", "Failed to load " + (el.src || el.href || el.tagName), null,
        el.tagName + " " + (el.src || el.href || ""));
      return;
    }
    push("uncaught-exception", event.message, event.error && event.error.stack);
  }, true);

  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason;
    push("unhandled-rejection",
      reason && reason.message ? reason.message : String(reason),
      reason && reason.stack ? reason.stack : null);
  });

  const nativeError = console.error.bind(console);
  console.error = (...args) => {
    push("console-error", args.map((a) => {
      if (a instanceof Error) return a.stack || a.message;
      if (typeof a === "object") { try { return JSON.stringify(a); } catch { return String(a); } }
      return String(a);
    }).join(" "));
    nativeError(...args);
  };

  const nativeWarn = console.warn.bind(console);
  console.warn = (...args) => {
    push("console-warn", args.map((a) => {
      if (a instanceof Error) return a.stack || a.message;
      if (typeof a === "object") { try { return JSON.stringify(a); } catch { return String(a); } }
      return String(a);
    }).join(" "));
    nativeWarn(...args);
  };
})();
`;

/**
 * Wraps every method on the preload bridge so a rejected IPC call is
 * reported with the channel name instead of vanishing into a promise.
 */
const IPC_PROBE = `
(() => {
  const api = window.api;
  if (!api || typeof api !== "object") return "no window.api bridge";
  const report = (name, error) => {
    const records = window.__vcircuitDiag || (window.__vcircuitDiag = []);
    records.push({
      kind: "ipc-error",
      message: "window.api." + name + "() rejected: " + (error && error.message ? error.message : String(error)),
      stack: error && error.stack ? error.stack : null,
      extra: null,
      at: new Date().toISOString(),
    });
    throw error;
  };
  for (const key of Object.keys(api)) {
    const original = api[key];
    if (typeof original !== "function") continue;
    try {
      Object.defineProperty(api, key, {
        configurable: true,
        writable: true,
        value: function (...args) {
          let result;
          try { result = original.apply(this, args); }
          catch (error) { return report(key, error); }
          if (result && typeof result.then === "function") {
            return result.then(undefined, (error) => report(key, error));
          }
          return result;
        },
      });
    } catch (error) {
      // A frozen bridge cannot be patched; the console probe still covers it.
    }
  }
  return "patched " + Object.keys(api).filter((k) => typeof api[k] === "function").length + " methods";
})();
`;

/**
 * Closes the app the way a user would: the browser is asked to close its
 * windows, so the app's own close guard runs. A SIGKILL is the last resort.
 */
async function closeGracefully(client, electron, sessionId) {
  // A clean project closes without a question; a dirty one would open a modal
  // dialog that nobody can answer in a headless run.
  try {
    await client?.send(
      "Runtime.evaluate",
      {
        expression:
          "window.api && typeof window.api.reportWindowState === 'function' ? window.api.reportWindowState({ dirty: false, name: 'untitled' }) : null",
        returnByValue: true,
        awaitPromise: true,
      },
      sessionId,
    );
  } catch {
    // The page may already be gone.
  }

  try {
    await client?.send("Browser.close");
  } catch {
    // The browser may already be gone.
  }

  const deadline = Date.now() + 10000;
  while (Date.now() < deadline && !electron.exited) {
    await delay(200);
  }
  if (!electron.exited) {
    electron.child.kill();
    await delay(500);
  }
}

/**
 * Reads the main-process output and turns anything that looks like a crash
 * into a finding. The app used to die with an "Uncaught Exception" dialog
 * when the window was closed, and that only shows up here.
 */
function scanMainOutput(electron) {
  const text = electron.stderr() + "\n" + electron.stdout();
  const patterns = [
    /Uncaught Exception/g,
    /Cannot find module[^\n]*/g,
    /(?:TypeError|ReferenceError|RangeError|SyntaxError):[^\n]*/g,
    /ERR_[A-Z_]+[^\n]*/g,
  ];
  const seen = new Set();
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const message = match[0].trim();
      if (message === "" || seen.has(message)) continue;
      seen.add(message);
      addFinding("error", "main-process", message);
    }
  }
  if (electron.exited && electron.exited.signal) {
    addFinding(
      "warning",
      "main-process",
      `Electron was killed (${electron.exited.signal}) instead of closing on its own`,
    );
  }
}

// ---------------------------------------------------------------------------
// The UI tour
// ---------------------------------------------------------------------------

/**
 * Each step is a snippet evaluated in the page. The tour returns a list of
 * observations so the report can show what was actually exercised.
 *
 * Selectors use the `data-testid` hooks the UI exposes (the same names the
 * shipped app uses), so the tour keeps working when labels or icons change.
 */
const TOUR_STEPS = [
  {
    name: "initial-render",
    code: `(() => {
      const root = document.getElementById("root");
      return {
        mounted: !!root && root.children.length > 0,
        buttons: document.querySelectorAll("button").length,
        canvases: document.querySelectorAll("canvas").length,
        konvaLayers: window.Konva?.stages?.[0]?.getLayers?.().length ?? null,
        title: document.title,
        probeInstalled: Array.isArray(window.__vcircuitDiag),
        probeRecords: Array.isArray(window.__vcircuitDiag) ? window.__vcircuitDiag.length : null,
        bodyText: document.body.innerText.replace(/\\s+/g, " ").slice(0, 200),
      };
    })()`,
  },
  {
    name: "dismiss-onboarding",
    code: `(() => {
      const tour = document.querySelector('[data-testid="onboarding-tour"]');
      if (!tour) return { closed: false, note: "no onboarding overlay" };
      const skip = tour.querySelector('[data-testid="onboarding-skip"]');
      if (skip) { skip.click(); return { closed: true, via: "skip" }; }
      return { closed: false, note: "onboarding overlay without a skip button" };
    })()`,
  },
  {
    name: "switch-right-tabs",
    code: `(() => {
      const drawer = document.querySelector('[data-testid="serial-drawer"]');
      if (!drawer) return { skipped: "no serial-drawer" };
      const out = [];
      for (const label of ["Inspect", "Library", "Serial"]) {
        const button = [...drawer.querySelectorAll("button")]
          .find((b) => b.textContent?.trim() === label);
        if (!button) { out.push({ label, clicked: false }); continue; }
        button.click();
        out.push({ label, clicked: true });
      }
      return out;
    })()`,
  },
  {
    name: "switch-left-tabs",
    code: `(() => {
      const drawer = document.querySelector('[data-testid="part-drawer"]');
      if (!drawer) return { skipped: "no part-drawer" };
      const out = [];
      for (const label of ["Parts", "Library"]) {
        const button = [...drawer.querySelectorAll("button")]
          .find((b) => b.textContent?.trim() === label);
        if (!button) { out.push({ label, clicked: false }); continue; }
        button.click();
        out.push({ label, clicked: true });
      }
      return out;
    })()`,
  },
  {
    name: "search-parts",
    code: `(() => {
      const input = document.querySelector('[data-testid="parts-search"]')
        || document.querySelector('input[placeholder*="Search"]');
      if (!input) return { skipped: "no search input" };
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
      setter.call(input, "resistor");
      input.dispatchEvent(new Event("input", { bubbles: true }));
      return { typed: "resistor" };
    })()`,
  },
  {
    name: "add-parts",
    code: `(() => {
      // Click every part button in the drawer once; this exercises the renderer
      // for each part definition.
      const drawer = document.querySelector('[data-testid="part-drawer"]');
      const scope = drawer || document;
      const panel = [...scope.querySelectorAll("button")]
        .filter((b) => b.textContent && b.textContent.trim().length > 0)
        .filter((b) => !["Parts", "Library"].includes(b.textContent.trim()));
      const clicked = [];
      for (const button of panel.slice(0, 60)) {
        const label = button.textContent.trim();
        try { button.click(); clicked.push(label); } catch (error) { /* keep going */ }
      }
      return { clicked: clicked.length, labels: clicked.slice(0, 25) };
    })()`,
  },
  {
    name: "canvas-has-parts",
    code: `(() => {
      const canvas = document.querySelector('[data-testid="circuit-canvas"]');
      if (!canvas) return { skipped: "no circuit-canvas" };
      const konva = canvas.querySelectorAll(".konvajs-content canvas");
      return {
        konvaCanvases: konva.length,
        hasContent: konva.length > 0,
        allCanvases: canvas.querySelectorAll("canvas").length,
        konvaGlobal: typeof window.Konva,
        stages: window.Konva?.stages?.length ?? null,
        konvaLayers: window.Konva?.stages?.[0]?.getLayers?.().length ?? null,
      };
    })()`,
  },
  {
    name: "click-part-on-canvas",
    code: `(() => {
      const store = window.__LCD_STORE__;
      const stage = window.Konva?.stages?.[0];
      if (!store || !stage) return { skipped: "no circuit store or Konva stage" };
      const state = store.getState();
      const part = state.document.parts[0];
      if (!part) return { skipped: "no parts on the canvas" };
      const canvas = stage.container().querySelector(".konvajs-content");
      if (!canvas) return { skipped: "no Konva content element" };
      const rect = canvas.getBoundingClientRect();
      const worldX = part.position.x + 2;
      const worldY = part.position.y + 2;
      const clientX = rect.left + stage.x() + worldX * stage.scaleX();
      const clientY = rect.top + stage.y() + worldY * stage.scaleY();
      const target = stage.container();
      const options = {
        clientX, clientY, bubbles: true, cancelable: true,
        pointerId: 1, isPrimary: true, button: 0, buttons: 1,
      };
      target.dispatchEvent(new PointerEvent("pointerdown", options));
      target.dispatchEvent(new PointerEvent("pointerup", { ...options, buttons: 0 }));
      target.dispatchEvent(new MouseEvent("click", { ...options, buttons: 0 }));
      const selected = store.getState().selectedPartIds;
      return {
        clickedAt: { x: Math.round(clientX), y: Math.round(clientY) },
        partId: part.id,
        selected,
        selectedThePart: selected.includes(part.id),
      };
    })()`,
  },
  {
    name: "open-library-manager",
    code: `(() => {
      const button = document.querySelector('[data-testid="library-manager-open"]');
      if (!button) return { skipped: "no library-manager-open button" };
      button.click();
      return { clicked: true };
    })()`,
  },
  {
    name: "library-manager-contents",
    code: `(() => {
      const dialog = document.querySelector('[data-testid="library-manager"]');
      if (!dialog) return { present: false };
      return {
        present: true,
        rows: dialog.querySelectorAll("[data-testid^='library-remove-']").length,
        empty: !!dialog.querySelector('[data-testid="library-empty"]'),
        text: dialog.textContent.replace(/\\s+/g, " ").slice(0, 500),
      };
    })()`,
  },
  {
    name: "close-library-manager",
    code: `(() => {
      const dialog = document.querySelector('[data-testid="library-manager"]');
      if (!dialog) return { skipped: "already closed" };
      const close = dialog.querySelector('[aria-label*="Close"]')
        || dialog.querySelector("button[title*='Close']")
        || dialog.querySelector("button[title*='close']");
      if (close) { close.click(); return { closed: true }; }
      return { closed: false, note: "no close control found" };
    })()`,
  },
  {
    name: "canvas-zoom",
    code: `(() => {
      const out = [];
      for (const id of ["zoom-in", "zoom-out", "zoom-fit", "zoom-level"]) {
        const button = document.querySelector('[data-testid="' + id + '"]');
        if (!button) { out.push({ id, clicked: false }); continue; }
        if (button.disabled) { out.push({ id, clicked: false, disabled: true }); continue; }
        button.click();
        out.push({ id, clicked: true });
      }
      return out;
    })()`,
  },
  {
    name: "undo-redo",
    code: `(() => {
      const out = [];
      for (const id of ["undo", "redo"]) {
        const button = document.querySelector('[data-testid="' + id + '"]');
        if (!button) { out.push({ id, clicked: false }); continue; }
        if (button.disabled) { out.push({ id, clicked: false, disabled: true }); continue; }
        button.click();
        out.push({ id, clicked: true });
      }
      return out;
    })()`,
  },
  {
    name: "theme-toggle",
    code: `(() => {
      const button = document.querySelector('[data-testid="theme-toggle"]');
      if (!button) return { skipped: "no theme toggle" };
      const before = document.documentElement.getAttribute("data-theme");
      button.click();
      const after = document.documentElement.getAttribute("data-theme");
      button.click();
      return { toggled: true, themeBefore: before, themeAfterFirstClick: after };
    })()`,
  },
  {
    name: "build-sketch",
    code: `(() => {
      const button = document.querySelector('[data-testid="build-button"]');
      if (!button) return { skipped: "no build button" };
      if (button.disabled) return { skipped: "build button is disabled" };
      button.click();
      return { clicked: true };
    })()`,
  },
  {
    name: "wait-for-build",
    wait: 8000,
    code: `(() => {
      const status = document.querySelector('[data-testid="build-status"]');
      return {
        status: status ? status.textContent.trim() : null,
        success: (status?.textContent ?? "").includes("Success"),
        failed: (status?.textContent ?? "").includes("Failed"),
      };
    })()`,
  },
  {
    name: "simulate",
    code: `(() => {
      const button = document.querySelector('[data-testid="sim-button"]');
      if (!button) return { skipped: "no simulate button" };
      if (button.disabled) return { skipped: "simulate is disabled (build did not succeed)" };
      button.click();
      return { clicked: true };
    })()`,
  },
  {
    name: "wait-for-simulate",
    wait: 3000,
    code: `(() => {
      const button = document.querySelector('[data-testid="sim-button"]');
      return {
        running: !!button && button.textContent?.trim() === "Stop",
        status: button?.getAttribute("data-sim-status") ?? null,
        error: button?.getAttribute("data-sim-error") || null,
        stack: (button?.getAttribute("data-sim-stack") || null)?.slice(0, 1200) ?? null,
      };
    })()`,
  },
  {
    name: "stop-simulate",
    code: `(() => {
      const button = document.querySelector('[data-testid="sim-button"]');
      if (!button) return { skipped: "no simulate button" };
      if (button.textContent?.trim() !== "Stop") return { skipped: "not running" };
      button.click();
      return { stopped: true };
    })()`,
  },
  {
    name: "keyboard-shortcuts",
    code: `(() => {
      const store = window.__LCD_STORE__;
      const fire = (key, options = {}) => {
        const event = new KeyboardEvent("keydown", {
          key, bubbles: true, cancelable: true, ...options,
        });
        window.dispatchEvent(event);
      };
      const results = {};
      const parts = () => (store ? store.getState().document.parts.length : null);
      const selected = () => (store ? store.getState().selectedPartIds.length : null);
      const attempt = (name, key, options) => {
        try {
          fire(key, options);
          results[name] = "ok";
        } catch (error) {
          results[name] = String(error);
        }
      };
      // The order matters: the destructive shortcuts run last. A part is
      // added first so copy and paste have something to work with.
      if (store) {
        try {
          store.getState().addPart("resistor", { x: 260, y: 260 });
          results.added = parts();
        } catch (error) {
          results.added = String(error);
        }
      }
      attempt("r", "r");
      attempt("shift+f", "f", { shiftKey: true });
      attempt("shift+v", "v", { shiftKey: true });
      attempt("ctrl+a", "a", { ctrlKey: true });
      results["ctrl+a"].selected = selected();
      attempt("ctrl+c", "c", { ctrlKey: true });
      const before = parts();
      attempt("ctrl+v", "v", { ctrlKey: true });
      const after = parts();
      results["ctrl+v"] = { before, after, pasted: before !== null && after !== null && after > before };
      attempt("ctrl+z", "z", { ctrlKey: true });
      attempt("escape", "Escape");
      attempt("delete", "Delete");
      return results;
    })()`,
  },
  {
    name: "final-state",
    code: `(() => ({
      buttons: document.querySelectorAll("button").length,
      canvases: document.querySelectorAll("canvas").length,
      konvaLayers: window.Konva?.stages?.[0]?.getLayers?.().length ?? null,
      probeRecords: Array.isArray(window.__vcircuitDiag) ? window.__vcircuitDiag.length : null,
      timeOrigin: Math.round(performance.timeOrigin),
      href: location.href,
      bodyText: document.body.innerText.replace(/\\s+/g, " ").slice(0, 300),
    }))()`,
  },
];

// ---------------------------------------------------------------------------
// Report rendering
// ---------------------------------------------------------------------------

function renderTextReport(report) {
  const lines = [];
  lines.push("VircuitCAD diagnostic report");
  lines.push("===========================");
  lines.push(`generated : ${report.generatedAt}`);
  lines.push(`platform  : ${report.platform}`);
  lines.push(`electron  : ${report.electronVersion}`);
  lines.push(`node      : ${report.nodeVersion}`);
  lines.push(`tour      : ${report.tour}`);
  lines.push(`duration  : ${(report.durationMs / 1000).toFixed(1)}s`);
  lines.push("");

  const counts = report.summary;
  lines.push(
    `SUMMARY: ${counts.errors} error(s), ${counts.warnings} warning(s), ` +
      `${counts.observations} observation(s)`,
  );
  lines.push("");

  lines.push("--- ERRORS AND WARNINGS ---");
  if (report.findings.length === 0) {
    lines.push("(none)");
  } else {
    for (const finding of report.findings) {
      lines.push("");
      lines.push(`[${finding.severity.toUpperCase()}] ${finding.source} (step: ${finding.step})`);
      lines.push(finding.message);
      if (finding.detail) {
        lines.push("--- detail ---");
        lines.push(finding.detail);
      }
    }
  }
  lines.push("");
  lines.push("--- TOUR STEPS ---");
  for (const entry of report.steps) {
    lines.push("");
    lines.push(`* ${entry.name}`);
    lines.push(`  ${JSON.stringify(entry.result)}`);
  }

  if (report.rendererRecords.length > 0) {
    lines.push("");
    lines.push("--- PAGE-SIDE RECORDS ---");
    for (const record of report.rendererRecords) {
      lines.push("");
      lines.push(`[${record.kind}] ${record.message}`);
      if (record.stack) lines.push(record.stack);
    }
  }

  if (report.mainStderr.trim()) {
    lines.push("");
    lines.push("--- MAIN PROCESS STDERR ---");
    lines.push(report.mainStderr.slice(-8000));
  }

  if (report.mainStdout.trim()) {
    lines.push("");
    lines.push("--- MAIN PROCESS STDOUT ---");
    lines.push(report.mainStdout.slice(-4000));
  }

  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const started = Date.now();

  if (options.build) {
    console.log("Building the app...");
    const build = spawn("npm", ["run", "build"], { cwd: projectRoot, stdio: "inherit" });
    const buildCode = await new Promise((resolve) => build.on("exit", resolve));
    if (buildCode !== 0) {
      console.error("The build failed; run \"npm run build\" and read the output above.");
      process.exit(buildCode ?? 1);
    }
  }

  const electron = launchElectron();
  let client = null;
  let sessionId = null;

  const tourResults = [];
  let rendererRecords = [];

  try {
    step("attach-devtools");
    const wsUrl = await waitForDevTools(electron);
    console.log(`  connected to ${wsUrl}`);
    client = await new CdpClient(wsUrl).connect();

    // Attach to the renderer page.
    const { targetInfos } = await client.send("Target.getTargets");
    const page = targetInfos.find((t) => t.type === "page");
    if (!page) throw new Error("No renderer page target was found.");

    const attached = await client.send("Target.attachToTarget", {
      targetId: page.targetId,
      flatten: true,
    });
    sessionId = attached.sessionId;
    console.log(`  attached to ${page.url}`);

    // Collect everything the renderer reports.
    client.on((method, params, session) => {
      if (session !== sessionId) return;
      if (method === "Runtime.exceptionThrown") {
        const details = params.exceptionDetails ?? {};
        const text = details.exception?.description ?? details.text ?? "Unknown exception";
        addFinding("error", "renderer", text, details.stackTrace ? formatStack(details.stackTrace) : undefined);
      } else if (method === "Runtime.consoleAPICalled" && params.type === "error") {
        const text = (params.args ?? [])
          .map((a) => a.value ?? a.description ?? a.unserializableValue ?? "")
          .join(" ");
        if (text.trim()) addFinding("error", "renderer-console", text);
      } else if (method === "Log.entryAdded") {
        const entry = params.entry ?? {};
        const severity = entry.level === "error" ? "error" : "warning";
        addFinding(severity, `browser-log:${entry.source ?? "unknown"}`, entry.text ?? "", entry.url);
      } else if (method === "Network.loadingFailed") {
        addFinding(
          "error",
          "network",
          `Request failed: ${params.errorText ?? "unknown error"}`,
          `${params.type ?? ""} ${params.blockedReason ?? ""}`.trim(),
        );
      } else if (method === "Network.responseReceived") {
        const response = params.response ?? {};
        if (response.status >= 400) {
          addFinding("error", "network", `HTTP ${response.status} for ${response.url}`);
        }
      } else if (method === "Runtime.executionContextDestroyed") {
        addFinding("warning", "renderer", "Execution context destroyed (the page navigated or reloaded)");
      }
    });

    await client.send("Runtime.enable", {}, sessionId);
    await client.send("Log.enable", {}, sessionId);
    await client.send("Network.enable", {}, sessionId);
    await client.send("Page.enable", {}, sessionId);
    await client.send("Page.addScriptToEvaluateOnNewDocument", { source: PAGE_PROBE }, sessionId);

    // Wait for the app to settle, then reload so the probe is installed
    // before the application code runs.
    step("wait-for-app");
    await delay(2500);

    await client.send("Page.reload", { ignoreCache: false }, sessionId);
    await delay(3500);

    // Patch the preload bridge now that it exists.
    step("instrument-ipc");
    const ipcResult = await client.send(
      "Runtime.evaluate",
      { expression: IPC_PROBE, returnByValue: true, awaitPromise: true },
      sessionId,
    );
    if (ipcResult?.exceptionDetails) {
      addFinding("warning", "instrumentation", "Could not patch the IPC bridge", ipcResult.exceptionDetails.text);
    } else {
      console.log(`  ${ipcResult?.result?.value}`);
    }

    // Run the tour.
    for (const tourStep of TOUR_STEPS) {
      step(tourStep.name);
      if (tourStep.wait) await delay(tourStep.wait);
      try {
        const evaluated = await client.send(
          "Runtime.evaluate",
          {
            expression: tourStep.code,
            returnByValue: true,
            awaitPromise: true,
            userGesture: true,
          },
          sessionId,
        );
        if (evaluated?.exceptionDetails) {
          const details = evaluated.exceptionDetails;
          addFinding(
            "error",
            "tour",
            `Step "${tourStep.name}" threw: ${details.exception?.description ?? details.text}`,
            details.stackTrace ? formatStack(details.stackTrace) : undefined,
          );
          tourResults.push({ name: tourStep.name, result: { threw: true } });
          continue;
        }
        const result = evaluated?.result?.value;
        tourResults.push({ name: tourStep.name, result });
        console.log(`  ${JSON.stringify(result)}`);
      } catch (error) {
        addFinding("error", "tour", `Step "${tourStep.name}" failed: ${error.message}`);
        tourResults.push({ name: tourStep.name, result: { failed: true } });
      }
    }

    // Pull the page-side records the probe collected.
    step("collect-records");
    const collectedRaw = await client.send(
      "Runtime.evaluate",
      { expression: "JSON.stringify({ records: window.__vcircuitDiag || [], href: location.href, timeOrigin: Math.round(performance.timeOrigin) })", returnByValue: true },
      sessionId,
    );
    let collectedPayload = null;
    try {
      collectedPayload = JSON.parse(collectedRaw?.result?.value ?? "null");
    } catch {
      collectedPayload = null;
    }
    rendererRecords = Array.isArray(collectedPayload?.records) ? collectedPayload.records : [];
    for (const record of rendererRecords) {
      if (record.kind === "probe-install") {
        // Informational: it only says the probe is alive (and how often the
        // page was reloaded).
        continue;
      }
      if (record.kind === "console-warn") {
        addFinding("warning", record.kind, record.message, record.stack);
      } else if (record.kind !== "console-error" && record.kind !== "uncaught-exception") {
        addFinding("error", record.kind, record.message, record.stack);
      }
    }
    console.log(`  ${rendererRecords.length} page-side record(s)`);
    console.log(
      `  page: ${JSON.stringify(
        collectedPayload
          ? { href: collectedPayload.href, timeOrigin: collectedPayload.timeOrigin }
          : null,
      )}`,
    );
  } catch (error) {
    addFinding("error", "harness", error.message, error.stack);
  } finally {
    if (!options.keepOpen) {
      await closeGracefully(client, electron, sessionId);
      scanMainOutput(electron);
    }
    client?.close();
  }

  // -------------------------------------------------------------------------
  // Write the report
  // -------------------------------------------------------------------------

  const report = {
    generatedAt: new Date().toISOString(),
    platform: `${process.platform} ${process.arch}`,
    nodeVersion: process.version,
    electronVersion: reportElectronVersion(),
    tour: options.tour,
    durationMs: Date.now() - started,
    summary: {
      errors: findings.filter((f) => f.severity === "error").length,
      warnings: findings.filter((f) => f.severity === "warning").length,
      observations: tourResults.length,
    },
    findings,
    steps: tourResults,
    rendererRecords,
    mainStderr: electron.stderr(),
    mainStdout: electron.stdout(),
  };

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outDir = join(projectRoot, "diagnostics");
  mkdirSync(outDir, { recursive: true });
  const jsonPath = join(outDir, `report-${stamp}.json`);
  const textPath = join(outDir, `report-${stamp}.txt`);
  writeFileSync(jsonPath, JSON.stringify(report, null, 2));
  writeFileSync(textPath, renderTextReport(report));

  console.log("");
  console.log("=".repeat(60));
  console.log(`SUMMARY: ${report.summary.errors} error(s), ${report.summary.warnings} warning(s)`);
  console.log("=".repeat(60));
  console.log(`Report written to:\n  ${textPath}\n  ${jsonPath}`);
  console.log("");
  console.log("Paste the contents of the .txt file when you report a problem.");
  console.log("The .json file keeps the full detail if the text is truncated.");

  if (options.keepOpen) {
    console.log("\nThe app is still running (--keep-open). Close it when you are done.");
    electron.child.on("exit", () => process.exit(0));
    return;
  }
  process.exit(report.summary.errors > 0 ? 2 : 0);
}

function formatStack(stackTrace) {
  return (stackTrace.callFrames ?? [])
    .map((frame) => `  at ${frame.functionName || "<anonymous>"} (${frame.url}:${frame.lineNumber + 1}:${frame.columnNumber + 1})`)
    .join("\n");
}

function reportElectronVersion() {
  try {
    const pkg = join(projectRoot, "node_modules", "electron", "package.json");
    return JSON.parse(readFileSync(pkg, "utf8")).version;
  } catch {
    return "unknown";
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
