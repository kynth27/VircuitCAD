import { z } from "zod";

/**
 * Product identity. Every user-visible mention of the application name comes
 * from here so a rename is a single-line change; `package.json` metadata is the
 * only other place the name appears.
 */
export const APP_NAME = "VircuitCAD";

/** Point on the canvas. */
export const pointSchema = z.strictObject({
  x: z.number(),
  y: z.number(),
});

/** Rotation in degrees. */
export const rotationSchema = z.union([
  z.literal(0),
  z.literal(90),
  z.literal(180),
  z.literal(270),
]);

/** LED color options. */
export const ledColorSchema = z.enum(["red", "green", "blue", "yellow", "white"]);

/** All supported part types. */
export const partTypeSchema = z.enum([
  "arduino-uno",
  "raspberry-pi",
  "breadboard",
  "led",
  "resistor",
  "push-button",
  "potentiometer",
  "buzzer",
  "capacitor",
  "diode",
  "inductor",
  "slide-switch",
  "ldr",
  "rgb-led",
  "rgb-led-4",
  "seven-segment",
  "dc-motor",
  "battery-aa",
  "battery-9v",
  "power-supply",
  "electrolytic-capacitor",
  "zener-diode",
  "light-bulb",
  "vibration-motor",
  "gear-motor",
  "thermistor",
  "flex-sensor",
  "force-sensor",
  "photodiode",
  "phototransistor",
  "tilt-sensor",
  "soil-moisture",
  "gas-sensor",
  "tmp36",
  "coin-cell",
  "solar-cell",
  "potato-battery",
  "dip-switch-4",
  "dip-switch-6",
  "lm7805",
  "ld1117v33",
  "ir-receiver",
  "ultrasonic-3pin",
  "ultrasonic-hcsr04",
  "pir-sensor",
  "keypad-4x4",
  "neopixel-strip",
  "neopixel-ring",
  "ir-remote",
  "encoder-motor",
  "servo",
  "lcd-16x2",
  "lcd-16x2-i2c",
  "seven-segment-clock",
  "microbit",
  "attiny85",
  "multimeter",
  "function-generator",
  "oscilloscope",
  "ic-555",
  "ic-556",
  "opamp-741",
  "comparator-lm393",
  "comparator-lm339",
  "optocoupler-4n35",
  "transistor-npn",
  "transistor-pnp",
  "tip120",
  "mosfet-n",
  "mosfet-p",
  "relay-spdt",
  "relay-dpdt",
  "l293d",
  "header-8",
  "usb-a",
  "breadboard-small",
  "breadboard-mini",
  "74hc00",
  "74hc02",
  "74hc08",
  "74hc32",
  "74hc86",
  "74hc04",
  "74hc14",
  "74hc131",
  "74hc132",
  "74hc10",
  "74hc11",
  "74hc27",
  "74hc20",
  "74hc21",
  "74hc73",
  "74hc74",
  "74hc75",
  "74hc93",
  "74hc283",
  "74hc595",
  "74hc4017",
  "cd4511",
  "jumper-wire",
]);

/** Per-part property shapes. Empty objects still parse strictly, so unknown keys fail. */
export const partPropsSchemas = {
  "arduino-uno": z.strictObject({}),
  "raspberry-pi": z.strictObject({}),
  breadboard: z.strictObject({}),
  led: z.strictObject({ color: ledColorSchema }),
  resistor: z.strictObject({
    resistanceOhms: z.number().positive().max(1e6),
  }),
  "push-button": z.strictObject({}),
  potentiometer: z.strictObject({
    resistanceOhms: z.number().positive().max(1e6),
  }),
  buzzer: z.strictObject({}),
  capacitor: z.strictObject({
    capacitanceMicroFarads: z.number().positive().max(1e6),
  }),
  diode: z.strictObject({}),
  inductor: z.strictObject({
    inductanceMilliHenries: z.number().positive().max(1e6),
  }),
  "slide-switch": z.strictObject({}),
  ldr: z.strictObject({}),
  "rgb-led": z.strictObject({}),
  "rgb-led-4": z.strictObject({}),
  "seven-segment": z.strictObject({ color: ledColorSchema }),
  "dc-motor": z.strictObject({}),
  "battery-aa": z.strictObject({}),
  "battery-9v": z.strictObject({}),
  "power-supply": z.strictObject({}),
  "electrolytic-capacitor": z.strictObject({
    capacitanceMicroFarads: z.number().positive().max(1e6),
  }),
  "zener-diode": z.strictObject({
    zenerVoltage: z.number().min(2).max(30),
  }),
  "light-bulb": z.strictObject({
    ratedVolts: z.number().positive().max(24),
    resistanceOhms: z.number().positive().max(1e5),
  }),
  "vibration-motor": z.strictObject({}),
  "gear-motor": z.strictObject({}),
  thermistor: z.strictObject({}),
  "flex-sensor": z.strictObject({}),
  "force-sensor": z.strictObject({}),
  photodiode: z.strictObject({}),
  phototransistor: z.strictObject({}),
  "tilt-sensor": z.strictObject({}),
  "soil-moisture": z.strictObject({}),
  "gas-sensor": z.strictObject({}),
  tmp36: z.strictObject({}),
  "coin-cell": z.strictObject({}),
  "solar-cell": z.strictObject({}),
  "potato-battery": z.strictObject({}),
  "dip-switch-4": z.strictObject({}),
  "dip-switch-6": z.strictObject({}),
  lm7805: z.strictObject({}),
  ld1117v33: z.strictObject({}),
  "ir-receiver": z.strictObject({}),
  "ultrasonic-3pin": z.strictObject({}),
  "ultrasonic-hcsr04": z.strictObject({}),
  "pir-sensor": z.strictObject({}),
  "keypad-4x4": z.strictObject({}),
  "neopixel-strip": z.strictObject({
    pixelCount: z.number().int().min(4).max(24),
    color: ledColorSchema,
  }),
  "neopixel-ring": z.strictObject({
    pixelCount: z.number().int().min(12).max(24),
    color: ledColorSchema,
  }),
  "ir-remote": z.strictObject({}),
  "encoder-motor": z.strictObject({}),
  servo: z.strictObject({}),
  "lcd-16x2": z.strictObject({
    theme: z.enum(["blue", "green"]).optional(),
    lines: z.array(z.string()).optional(),
    backlight: z.boolean().optional(),
    contrast: z.number().min(0).max(1).optional(),
  }),
  "lcd-16x2-i2c": z.strictObject({
    theme: z.enum(["blue", "green"]).optional(),
    lines: z.array(z.string()).optional(),
    backlight: z.boolean().optional(),
    contrast: z.number().min(0).max(1).optional(),
  }),
  "seven-segment-clock": z.strictObject({}),
  microbit: z.strictObject({}),
  attiny85: z.strictObject({}),
  multimeter: z.strictObject({
    mode: z.enum(["volts", "amps", "ohms"]),
  }),
  "function-generator": z.strictObject({
    waveform: z.enum(["sine", "square", "triangle"]),
    frequencyHz: z.number().positive().max(1e5),
    amplitudeVolts: z.number().min(0).max(12),
    offsetVolts: z.number().min(-12).max(12),
  }),
  oscilloscope: z.strictObject({}),
  "ic-555": z.strictObject({}),
  "ic-556": z.strictObject({}),
  "opamp-741": z.strictObject({}),
  "comparator-lm393": z.strictObject({}),
  "comparator-lm339": z.strictObject({}),
  "optocoupler-4n35": z.strictObject({}),
  "transistor-npn": z.strictObject({}),
  "transistor-pnp": z.strictObject({}),
  tip120: z.strictObject({}),
  "mosfet-n": z.strictObject({}),
  "mosfet-p": z.strictObject({}),
  "relay-spdt": z.strictObject({}),
  "relay-dpdt": z.strictObject({}),
  l293d: z.strictObject({}),
  "header-8": z.strictObject({}),
  "usb-a": z.strictObject({}),
  "breadboard-small": z.strictObject({}),
  "breadboard-mini": z.strictObject({}),
  "74hc00": z.strictObject({}),
  "74hc02": z.strictObject({}),
  "74hc08": z.strictObject({}),
  "74hc32": z.strictObject({}),
  "74hc86": z.strictObject({}),
  "74hc04": z.strictObject({}),
  "74hc14": z.strictObject({}),
  "74hc131": z.strictObject({}),
  "74hc132": z.strictObject({}),
  "74hc10": z.strictObject({}),
  "74hc11": z.strictObject({}),
  "74hc27": z.strictObject({}),
  "74hc20": z.strictObject({}),
  "74hc21": z.strictObject({}),
  "74hc73": z.strictObject({}),
  "74hc74": z.strictObject({}),
  "74hc75": z.strictObject({}),
  "74hc93": z.strictObject({}),
  "74hc283": z.strictObject({}),
  "74hc595": z.strictObject({}),
  "74hc4017": z.strictObject({}),
  cd4511: z.strictObject({}),
  "jumper-wire": z.strictObject({}),
} as const;

/** Reference to a pin on a part. */
export const pinRefSchema = z.strictObject({
  partId: z.string().min(1),
  pinId: z.string().min(1),
});

/** Wire connecting two pins. */
export const wireSchema = z.strictObject({
  id: z.string().min(1),
  from: pinRefSchema,
  to: pinRefSchema,
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  waypoints: z.array(pointSchema),
});

/** Creates a part variant schema for a specific type. */
function partVariant(type: string) {
  return {
    id: z.string().min(1),
    type: z.literal(type),
    position: pointSchema,
    rotation: rotationSchema,
    flipX: z.boolean().optional(),
    flipY: z.boolean().optional(),
    props: partPropsSchemas[type as keyof typeof partPropsSchemas],
  };
}

/** Discriminated union of all part types. */
export const partSchema = z.discriminatedUnion("type", [
  z.strictObject(partVariant("arduino-uno")),
  z.strictObject(partVariant("raspberry-pi")),
  z.strictObject(partVariant("breadboard")),
  z.strictObject(partVariant("led")),
  z.strictObject(partVariant("resistor")),
  z.strictObject(partVariant("push-button")),
  z.strictObject(partVariant("potentiometer")),
  z.strictObject(partVariant("buzzer")),
  z.strictObject(partVariant("capacitor")),
  z.strictObject(partVariant("diode")),
  z.strictObject(partVariant("inductor")),
  z.strictObject(partVariant("slide-switch")),
  z.strictObject(partVariant("ldr")),
  z.strictObject(partVariant("rgb-led")),
  z.strictObject(partVariant("rgb-led-4")),
  z.strictObject(partVariant("seven-segment")),
  z.strictObject(partVariant("dc-motor")),
  z.strictObject(partVariant("battery-aa")),
  z.strictObject(partVariant("battery-9v")),
  z.strictObject(partVariant("power-supply")),
  z.strictObject(partVariant("electrolytic-capacitor")),
  z.strictObject(partVariant("zener-diode")),
  z.strictObject(partVariant("light-bulb")),
  z.strictObject(partVariant("vibration-motor")),
  z.strictObject(partVariant("gear-motor")),
  z.strictObject(partVariant("thermistor")),
  z.strictObject(partVariant("flex-sensor")),
  z.strictObject(partVariant("force-sensor")),
  z.strictObject(partVariant("photodiode")),
  z.strictObject(partVariant("phototransistor")),
  z.strictObject(partVariant("tilt-sensor")),
  z.strictObject(partVariant("soil-moisture")),
  z.strictObject(partVariant("gas-sensor")),
  z.strictObject(partVariant("tmp36")),
  z.strictObject(partVariant("coin-cell")),
  z.strictObject(partVariant("solar-cell")),
  z.strictObject(partVariant("potato-battery")),
  z.strictObject(partVariant("dip-switch-4")),
  z.strictObject(partVariant("dip-switch-6")),
  z.strictObject(partVariant("lm7805")),
  z.strictObject(partVariant("ld1117v33")),
  z.strictObject(partVariant("ir-receiver")),
  z.strictObject(partVariant("ultrasonic-3pin")),
  z.strictObject(partVariant("ultrasonic-hcsr04")),
  z.strictObject(partVariant("pir-sensor")),
  z.strictObject(partVariant("keypad-4x4")),
  z.strictObject(partVariant("neopixel-strip")),
  z.strictObject(partVariant("neopixel-ring")),
  z.strictObject(partVariant("ir-remote")),
  z.strictObject(partVariant("encoder-motor")),
  z.strictObject(partVariant("servo")),
  z.strictObject(partVariant("lcd-16x2")),
  z.strictObject(partVariant("lcd-16x2-i2c")),
  z.strictObject(partVariant("seven-segment-clock")),
  z.strictObject(partVariant("microbit")),
  z.strictObject(partVariant("attiny85")),
  z.strictObject(partVariant("multimeter")),
  z.strictObject(partVariant("function-generator")),
  z.strictObject(partVariant("oscilloscope")),
  z.strictObject(partVariant("ic-555")),
  z.strictObject(partVariant("ic-556")),
  z.strictObject(partVariant("opamp-741")),
  z.strictObject(partVariant("comparator-lm393")),
  z.strictObject(partVariant("comparator-lm339")),
  z.strictObject(partVariant("optocoupler-4n35")),
  z.strictObject(partVariant("transistor-npn")),
  z.strictObject(partVariant("transistor-pnp")),
  z.strictObject(partVariant("tip120")),
  z.strictObject(partVariant("mosfet-n")),
  z.strictObject(partVariant("mosfet-p")),
  z.strictObject(partVariant("relay-spdt")),
  z.strictObject(partVariant("relay-dpdt")),
  z.strictObject(partVariant("l293d")),
  z.strictObject(partVariant("header-8")),
  z.strictObject(partVariant("usb-a")),
  z.strictObject(partVariant("breadboard-small")),
  z.strictObject(partVariant("breadboard-mini")),
  z.strictObject(partVariant("74hc00")),
  z.strictObject(partVariant("74hc02")),
  z.strictObject(partVariant("74hc08")),
  z.strictObject(partVariant("74hc32")),
  z.strictObject(partVariant("74hc86")),
  z.strictObject(partVariant("74hc04")),
  z.strictObject(partVariant("74hc14")),
  z.strictObject(partVariant("74hc131")),
  z.strictObject(partVariant("74hc132")),
  z.strictObject(partVariant("74hc10")),
  z.strictObject(partVariant("74hc11")),
  z.strictObject(partVariant("74hc27")),
  z.strictObject(partVariant("74hc20")),
  z.strictObject(partVariant("74hc21")),
  z.strictObject(partVariant("74hc73")),
  z.strictObject(partVariant("74hc74")),
  z.strictObject(partVariant("74hc75")),
  z.strictObject(partVariant("74hc93")),
  z.strictObject(partVariant("74hc283")),
  z.strictObject(partVariant("74hc595")),
  z.strictObject(partVariant("74hc4017")),
  z.strictObject(partVariant("cd4511")),
  z.strictObject(partVariant("jumper-wire")),
]);

/** Canvas annotation note. */
export const noteSchema = z.strictObject({
  id: z.string().min(1),
  text: z.string().max(4000),
  position: pointSchema,
});

/** Complete circuit document (version 1 - legacy). */
export const circuitDocumentSchema = z.strictObject({
  version: z.literal(1),
  parts: z.array(partSchema),
  wires: z.array(wireSchema),
  /** Canvas annotations; omitted in projects saved before notes existed. */
  notes: z.array(noteSchema).optional(),
});

/** Inferred runtime types for the schemas above. */
export type Point = z.infer<typeof pointSchema>;
export type Rotation = z.infer<typeof rotationSchema>;
export type LedColor = z.infer<typeof ledColorSchema>;
export type PartType = z.infer<typeof partTypeSchema>;
export type PinRef = z.infer<typeof pinRefSchema>;
export type Wire = z.infer<typeof wireSchema>;
/**
 * A placed part. The props bag differs per part type, so it stays wide here:
 * callers narrow it through the discriminated `type` field.
 */
type WithLooseProps<T> = T extends { props: infer Props }
  ? Omit<T, "props"> & { props: Props & Record<string, unknown> }
  : T;
export type Part = WithLooseProps<z.infer<typeof partSchema>>;
export type Note = z.infer<typeof noteSchema>;
export type CircuitDocument = z.infer<typeof circuitDocumentSchema>;

/** Runtime versions reported by the Electron main process. */
export const runtimeVersionsSchema = z.strictObject({
  electron: z.string().min(1),
  chrome: z.string().min(1),
  node: z.string().min(1),
});

/** Ping request payload. */
export const pingRequestSchema = z.strictObject({
  sentAt: z.number().int().nonnegative(),
});

/** Ping response payload. */
export const pingResponseSchema = z.strictObject({
  receivedAt: z.number().int().nonnegative(),
  echo: z.number().int().nonnegative(),
  versions: runtimeVersionsSchema,
});

/** Largest sketch we accept, so a runaway paste cannot stall the compiler. */
export const MAX_SKETCH_LENGTH = 200_000;

/** Compile request payload. */
export const compileRequestSchema = z.strictObject({
  sketch: z.string().max(MAX_SKETCH_LENGTH),
  /**
   * Folder that holds the project's `libraries/` directory. The renderer
   * sends it when the project is known; otherwise the main process falls back
   * to the folder remembered for the requesting window.
   */
  projectDir: z.string().min(1).optional(),
});

/** Diagnostic severity. */
export const diagnosticSeveritySchema = z.enum(["error", "warning", "note"]);

/** Compiler diagnostic. */
export const diagnosticSchema = z.strictObject({
  severity: diagnosticSeveritySchema,
  line: z.number().int().positive().nullable(),
  column: z.number().int().positive().nullable(),
  message: z.string(),
});

/** Flash/RAM usage reported by `avr-size`, in bytes. */
export const memoryUsageSchema = z.strictObject({
  flashBytes: z.number().int().nonnegative(),
  flashCapacity: z.number().int().positive(),
  ramBytes: z.number().int().nonnegative(),
  ramCapacity: z.number().int().positive(),
});

/** Library metadata from a build. */
export const libraryMetadataSchema = z.strictObject({
  name: z.string(),
  version: z.string().nullable(),
  author: z.string().nullable(),
  origin: z.enum(["toolchain", "user", "project"]),
});

/** Compile response payload. */
export const compileResponseSchema = z.strictObject({
  ok: z.boolean(),
  hex: z.string().nullable(),
  diagnostics: z.array(diagnosticSchema),
  memory: memoryUsageSchema.nullable(),
  durationMs: z.number().int().nonnegative(),
  libraries: z.array(libraryMetadataSchema).optional(),
});

/** Toolchain status response. */
export const toolchainStatusSchema = z.strictObject({
  available: z.boolean(),
  detail: z.string(),
  avrGcc: z.string().nullable(),
  arduinoCore: z.string().nullable(),
});

/** Where a library operation should act. */
export const libraryTargetSchema = z.enum(["user", "project"]);

/** Remove library request. */
export const removeLibraryRequestSchema = z.strictObject({
  name: z.string().min(1).max(120),
  target: libraryTargetSchema,
});

/** Install library request. */
export const installLibraryRequestSchema = z.strictObject({
  target: libraryTargetSchema,
});

/** Reveal libraries request. */
export const revealLibrariesRequestSchema = z.strictObject({
  target: libraryTargetSchema,
});

/** Online index request. */
export const onlineIndexRequestSchema = z.strictObject({
  refresh: z.boolean().optional(),
});

/** Online library search request. */
export const onlineLibrarySearchSchema = z.strictObject({
  query: z.string().max(120),
  limit: z.number().int().positive().max(50).optional(),
});

/** Online library install request. */
export const onlineLibraryInstallSchema = z.strictObject({
  name: z.string().min(1).max(120),
  version: z.string().min(1).max(40),
  target: libraryTargetSchema,
  licenseAccepted: z.boolean(),
});

/** Window state report. */
export const reportWindowStateSchema = z.strictObject({
  dirty: z.boolean(),
  name: z.string().min(1).max(120),
});

/** Save result. */
export const saveResultSchema = z.strictObject({
  ok: z.boolean(),
});

/** Confirm discard request. */
export const confirmDiscardSchema = z.strictObject({
  name: z.string().min(1).max(120),
});

/** Autosave request. */
export const autosaveRequestSchema = z.strictObject({
  originalPath: z.string().min(1).max(4096).nullable(),
  project: z.any(), // projectFileSchema - circular reference avoided
});

/** Recent open request. */
export const recentOpenRequestSchema = z.strictObject({
  id: z.string().min(1).max(64),
});

/** Open path request. */
export const openPathRequestSchema = z.strictObject({
  path: z.string().min(1).max(4096),
});

/** Project format marker. */
export const PROJECT_FORMAT = "vircuit-project";

/** Legacy project extension. */
export const LEGACY_PROJECT_EXTENSION = "vircuit";

/** Alternate legacy project extension. */
export const LEGACY_PROJECT_EXTENSION_ALT = "vcircuit";

/** Every extension that is opened as a project document. */
export const PROJECT_EXTENSIONS = [
  ".vcc",
  `.${LEGACY_PROJECT_EXTENSION}`,
  `.${LEGACY_PROJECT_EXTENSION_ALT}`,
  ".circuit",
  ".json",
] as const;

/** Every extension that is opened as a plain sketch. */
export const SKETCH_EXTENSIONS = [".ino"] as const;

/** Largest file the app will read. */
export const MAX_OPEN_BYTES = 52_428_800;

/** How often the renderer asks main to store a recovery copy. */
export const AUTOSAVE_INTERVAL_MS = 60_000;

/** How many recent files are remembered. */
export const RECENT_MAX = 10;

/** Windows can refuse a rename while a virus scanner holds the file. */
export const RENAME_RETRY_DELAYS_MS = [100, 250, 500];

/** How long main waits for the renderer to finish a requested save. */
export const SAVE_REQUEST_TIMEOUT_MS = 30_000;

/** After this silence main falls back to asking the user directly. */
export const SAVE_REQUEST_FALLBACK_MS = 10_000;

/** Longest default file name the app offers. */
export const MAX_NAME_LENGTH = 80;

/** Folder (inside userData) that holds recovery copies. */
export const RECOVERY_DIR_NAME = "recovery";

/** File (inside userData) that lists the recently opened documents. */
export const RECENT_FILE_NAME = "recent.json";

/** Project metadata. */
export const projectMetadataSchema = z.strictObject({
  created_at: z.string().min(1).max(64),
  app_version: z.string().min(1).max(64),
});

/** Project viewport. */
export const projectViewportSchema = z.strictObject({
  scale: z.number().positive(),
  offsetX: z.number(),
  offsetY: z.number(),
});

/** Current project file (version 2). */
export const currentProjectFileSchema = z.strictObject({
  format: z.literal(PROJECT_FORMAT),
  version: z.literal(2),
  metadata: projectMetadataSchema,
  viewport: projectViewportSchema,
  name: z.string().trim().min(1).max(120).optional(),
  circuit: circuitDocumentSchema,
  sketch: z.string().max(MAX_SKETCH_LENGTH),
});

/** Legacy project file (version 1). */
export const legacyProjectFileSchema = z.strictObject({
  format: z.literal(PROJECT_FORMAT),
  version: z.literal(1),
  name: z.string().trim().min(1).max(120).optional(),
  circuit: circuitDocumentSchema,
  sketch: z.string().max(MAX_SKETCH_LENGTH),
});

/** Union of all project file versions. */
export const projectFileSchema = z.union([
  currentProjectFileSchema,
  legacyProjectFileSchema,
]);

/** Serializes a project to JSON with trailing newline. */
export function serializeProject(project: z.infer<typeof projectFileSchema>): string {
  return `${JSON.stringify(project, null, 2)}\n`;
}

/** Error class for project file issues. */
export class ProjectFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProjectFileError";
  }
}

/** Formats a validation issue as a JSON path. */
export function projectIssuePath(issue: z.ZodIssue): string {
  return issue.path
    .map((segment, index) => {
      if (typeof segment === "number") return `[${segment}]`;
      return index === 0 ? String(segment) : `.${String(segment)}`;
    })
    .join("");
}

/** Reads the value the issue refers to. */
export function projectIssueValue(root: unknown, issue: z.ZodIssue): unknown {
  let current: unknown = root;
  for (const segment of issue.path) {
    if (current === null || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[String(segment)];
  }
  return current;
}

/** One readable line per validation problem. */
export function describeProjectIssue(root: unknown, issue: z.ZodIssue): string {
  const where = projectIssuePath(issue);
  const value = projectIssueValue(root, issue);
  const last = issue.path.length > 0 ? issue.path[issue.path.length - 1] : null;
  let detail: string;
  if (last === "type" && typeof value === "string") {
    detail = `unknown part type ${JSON.stringify(value)}`;
  } else {
    detail = issue.message ?? "invalid value";
  }
  return `${where === "" ? "document" : where}: ${detail}`;
}

/** Parses project text (JSON). */
export function parseProjectText(text: string, fileName?: string): z.infer<typeof projectFileSchema> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new ProjectFileError("The file is not valid JSON.");
  }
  if (
    parsed === null ||
    typeof parsed !== "object" ||
    Array.isArray(parsed) ||
    (parsed as Record<string, unknown>).format !== PROJECT_FORMAT
  ) {
    throw new ProjectFileError(
      'This is not a VircuitCAD project: the "vircuit-project" format marker is missing.',
    );
  }
  if (typeof (parsed as Record<string, unknown>).version === "number" && (parsed as Record<string, unknown>).version > 2) {
    throw new ProjectFileError(
      `This project was saved by a newer version of VircuitCAD (file version ${(parsed as Record<string, unknown>).version}; this app supports up to 2). Update the app to open it.`,
    );
  }
  const current = currentProjectFileSchema.safeParse(parsed);
  if (current.success) return current.data;
  const legacy = legacyProjectFileSchema.safeParse(parsed);
  if (legacy.success) return legacy.data;
  const issues =
    current.error.issues.length > 0 ? current.error.issues : legacy.error.issues;
  const label =
    typeof fileName === "string" && fileName !== "" ? fileName : "This project";
  let details = issues
    .slice(0, 5)
    .map((issue) => describeProjectIssue(parsed, issue))
    .join("; ");
  if (issues.length > 5) details += `; (+${issues.length - 5} more problems)`;
  throw new ProjectFileError(`${label} could not be opened: ${details}`);
}

/** Extracts file extension from path. */
export function fileExtension(path: string): string {
  const base = path.slice(path.lastIndexOf("/") + 1);
  const dot = base.lastIndexOf(".");
  return dot <= 0 ? "" : base.slice(dot + 1).toLowerCase();
}

/** Chooses how an opened file is interpreted from its extension. */
export function openKindForPath(path: string): "project" | "sketch" | null {
  const extension = fileExtension(path);
  if (PROJECT_EXTENSIONS.includes(`.${extension}` as any)) return "project";
  if (SKETCH_EXTENSIONS.includes(`.${extension}` as any)) return "sketch";
  return null;
}

/** Parses sketch text. */
export function parseSketchText(text: string): string {
  if (text.length > MAX_SKETCH_LENGTH) {
    throw new ProjectFileError(`The sketch is larger than ${MAX_SKETCH_LENGTH} characters.`);
  }
  return text;
}

/** Adds the expected extension unless the user already typed one. */
export function withExtension(path: string, extension: string): string {
  return fileExtension(path) === extension ? path : `${path}.${extension}`;
}

/** Save project request. */
export const saveProjectRequestSchema = z.strictObject({
  project: projectFileSchema,
  path: z.string().min(1).nullable(),
});

/** Export sketch request. */
export const exportSketchRequestSchema = z.strictObject({
  sketch: z.string().max(MAX_SKETCH_LENGTH),
  path: z.string().min(1).nullable(),
});

/** Export hex request. */
export const exportHexRequestSchema = z.strictObject({
  hex: z.string().min(1).max(400_000),
  path: z.string().min(1).nullable(),
});

/** PNG data URL pattern. */
export const PNG_DATA_URL_PATTERN = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;
export const PNG_DATA_URL = PNG_DATA_URL_PATTERN;

/** PDF base64 pattern. */
export const PDF_BASE64_PATTERN = /^[A-Za-z0-9+/=]+$/;
export const PDF_BASE64 = PDF_BASE64_PATTERN;

/** PNG file signature bytes */
export const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
/** PDF file signature bytes */
export const PDF_SIGNATURE = new Uint8Array([37, 80, 68, 70, 45]); // "%PDF-"

export const MAX_FILE_BYTES = 4194304;
export const MAX_PNG_BYTES = 33554432;
export const MAX_PDF_BYTES = 50331648;

/** Export PNG request. */
export const exportPngRequestSchema = z.strictObject({
  dataUrl: z.string().min(32).max(32_000_000).regex(PNG_DATA_URL_PATTERN),
  name: z.string().min(1).max(120),
  path: z.string().min(1).nullable(),
});

/** Export PDF request. */
export const exportPdfRequestSchema = z.strictObject({
  data: z.string().min(32).max(48_000_000).regex(PDF_BASE64_PATTERN),
  name: z.string().min(1).max(120),
  path: z.string().min(1).nullable(),
});

/** Sample name pattern. */
export const SAMPLE_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*\.(?:vcc|vircuit)$/;

/** Open sample request. */
export const openSampleRequestSchema = z.strictObject({
  name: z.string().regex(SAMPLE_NAME_PATTERN),
});

/** Sample label formatter. */
export function sampleLabel(name: string): string {
  const base = name.replace(/\.(?:vcc|vircuit)$/, "").replace(/-/g, " ");
  return base.charAt(0).toUpperCase() + base.slice(1);
}