import type { PartType, Point } from "../../shared/circuit.js";

export interface Pin {
  id: string;
  label: string;
  position: Point;
  kind: "passive" | "digital" | "analog" | "power" | "ground";
}

export interface PropField {
  kind: "number" | "select";
  key: string;
  label: string;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  options?: string[];
}

export interface PartDefinition {
  type: PartType;
  label: string;
  category: string;
  size: { width: number; height: number };
  pinLabelCharWidthFactor?: number;
  pinLabelForceOutside?: boolean;
  /** Extra inset (world units) applied when labels are placed inside the body. */
  pinLabelInset?: number;
  defaultProps: Record<string, unknown>;
  pins: Pin[];
  internalNets?: string[][];
  propFields: PropField[];
}

function pin(id: string, label: string, position: Point, kind: Pin["kind"] = "passive"): Pin {
  return { id, label, position, kind };
}

/** LED */
export const ledDefinition: PartDefinition = {
  type: "led",
  label: "LED",
  category: "outputs",
  size: { width: 20, height: 30 },
  pinLabelForceOutside: true,
  defaultProps: { color: "red" },
  pins: [
    pin("anode", "A", { x: 10, y: 40 }),
    pin("cathode", "K", { x: 20, y: 40 }),
  ],
  propFields: [
    {
      kind: "select",
      key: "color",
      label: "Color",
      options: ["red", "green", "blue", "yellow", "white"],
    },
  ],
};

/** Resistor constants */
export const RESISTOR_PITCH = 10;
export const BREADBOARD_COLUMN_PITCH = RESISTOR_PITCH;
export const BREADBOARD_ROW_PITCH = RESISTOR_PITCH;
export const RESISTOR_SPAN_PITCHES = 4;
export const RESISTOR_BODY_LENGTH_PITCHES = 2.4;
export const RESISTOR_BODY_DIAMETER_PITCHES = 0.85;
export const RESISTOR_END_CAP_DIAMETER_PITCHES = 1;
export const RESISTOR_END_CAP_LENGTH_PITCHES = 0.35;
export const RESISTOR_LEAD_WIDTH_PITCHES = 0.12;
export const RESISTOR_BAND_WIDTH_PITCHES = 0.16;
export const RESISTOR_BAND_SPACING_PITCHES = 0.3;
export const RESISTOR_FIRST_BAND_INSET_PITCHES = 0.3;
export const RESISTOR_TOLERANCE_GAP_PITCHES = 0.25;

export const RESISTOR_COLORS = {
  bodyTop: "#D8C69C",
  bodyBottom: "#C7B07F",
  bodyEdge: "#8F7A50",
  highlight: "#FFFFFF",
  lead: "#B8BDC2",
  leadCenter: "#F2F4F6",
  tolerance: "gold",
};

export const resistorDefinition: PartDefinition = {
  type: "resistor",
  label: "Resistor",
  category: "passives",
  size: {
    width: RESISTOR_SPAN_PITCHES * BREADBOARD_COLUMN_PITCH,
    height: 2 * BREADBOARD_ROW_PITCH,
  },
  defaultProps: { resistanceOhms: 220 },
  pins: [
    pin("lead1", "1", { x: 0, y: BREADBOARD_ROW_PITCH }),
    pin("lead2", "2", { x: RESISTOR_SPAN_PITCHES * BREADBOARD_COLUMN_PITCH, y: BREADBOARD_ROW_PITCH }),
  ],
  propFields: [
    {
      kind: "number",
      key: "resistanceOhms",
      label: "Resistance",
      min: 1,
      max: 1e6,
      step: 1,
      unit: "Ω",
    },
  ],
};

/** Jumper Wire */
export const jumperWireDefinition: PartDefinition = {
  type: "jumper-wire",
  label: "Jumper Wire",
  category: "passives",
  size: { width: 60, height: 24 },
  defaultProps: {},
  pins: [
    pin("a", "A", { x: 0, y: 12 }),
    pin("b", "B", { x: 60, y: 12 }),
  ],
  internalNets: [["a", "b"]],
  propFields: [],
};

/** Push Button */
export const pushButtonDefinition: PartDefinition = {
  type: "push-button",
  label: "Push Button",
  category: "inputs",
  size: { width: 40, height: 40 },
  defaultProps: {},
  pins: [
    pin("1A", "1A", { x: 0, y: 0 }),
    pin("1B", "1B", { x: 0, y: 40 }),
    pin("2A", "2A", { x: 40, y: 0 }),
    pin("2B", "2B", { x: 40, y: 40 }),
  ],
  internalNets: [
    ["1A", "1B"],
    ["2A", "2B"],
  ],
  propFields: [],
};

/** Potentiometer */
export const potentiometerDefinition: PartDefinition = {
  type: "potentiometer",
  label: "Potentiometer",
  category: "inputs",
  size: { width: 60, height: 90 },
  defaultProps: { resistanceOhms: 1e4 },
  pins: [
    pin("1", "1", { x: 20, y: 90 }),
    pin("2", "W", { x: 30, y: 90 }),
    pin("3", "3", { x: 40, y: 90 }),
  ],
  propFields: [
    {
      kind: "number",
      key: "resistanceOhms",
      label: "Resistance",
      min: 1,
      max: 1e6,
      step: 1,
      unit: "Ω",
    },
  ],
};

/** Buzzer */
export const buzzerDefinition: PartDefinition = {
  type: "buzzer",
  label: "Buzzer",
  category: "outputs",
  size: { width: 40, height: 40 },
  defaultProps: {},
  pins: [
    pin("plus", "+", { x: 10, y: 40 }),
    pin("minus", "-", { x: 30, y: 40 }),
  ],
  propFields: [],
};

/** Capacitor */
export const capacitorDefinition: PartDefinition = {
  type: "capacitor",
  label: "Capacitor",
  category: "passives",
  size: { width: 40, height: 40 },
  defaultProps: { capacitanceMicroFarads: 100 },
  pins: [
    pin("1", "+", { x: 10, y: 40 }),
    pin("2", "−", { x: 30, y: 40 }),
  ],
  propFields: [
    {
      kind: "number",
      key: "capacitanceMicroFarads",
      label: "Capacitance",
      min: 1,
      max: 1e6,
      step: 1,
      unit: "µF",
    },
  ],
};

/** Diode */
export const diodeDefinition: PartDefinition = {
  type: "diode",
  label: "Diode",
  category: "passives",
  size: { width: 30, height: 24 },
  defaultProps: {},
  pins: [
    pin("anode", "A", { x: 0, y: 12 }),
    pin("cathode", "K", { x: 30, y: 12 }),
  ],
  propFields: [],
};

/** Inductor */
export const inductorDefinition: PartDefinition = {
  type: "inductor",
  label: "Inductor",
  category: "passives",
  size: { width: 40, height: 26 },
  defaultProps: { inductanceMilliHenries: 10 },
  pins: [
    pin("1", "1", { x: 0, y: 13 }),
    pin("2", "2", { x: 40, y: 13 }),
  ],
  propFields: [
    {
      kind: "number",
      key: "inductanceMilliHenries",
      label: "Inductance",
      min: 1,
      max: 1e6,
      step: 1,
      unit: "mH",
    },
  ],
};

/** Slide Switch */
export const slideSwitchDefinition: PartDefinition = {
  type: "slide-switch",
  label: "Slide Switch",
  category: "inputs",
  size: { width: 56, height: 30 },
  defaultProps: {},
  pins: [
    pin("1", "1", { x: 0, y: 15 }),
    pin("2", "2", { x: 28, y: 15 }),
    pin("3", "3", { x: 56, y: 15 }),
  ],
  internalNets: [
    ["1", "2"],
    ["2", "3"],
  ],
  propFields: [],
};

/** LDR */
export const ldrDefinition: PartDefinition = {
  type: "ldr",
  label: "LDR",
  category: "inputs",
  size: { width: 30, height: 30 },
  defaultProps: {},
  pins: [
    pin("1", "1", { x: 0, y: 15 }),
    pin("2", "2", { x: 30, y: 15 }),
  ],
  propFields: [],
};

/** RGB LED */
export const rgbLedDefinition: PartDefinition = {
  type: "rgb-led",
  label: "RGB LED",
  category: "outputs",
  size: { width: 40, height: 40 },
  defaultProps: {},
  pins: [
    pin("r", "R", { x: 10, y: 0 }),
    pin("g", "G", { x: 30, y: 0 }),
    pin("b", "B", { x: 10, y: 40 }),
    pin("common", "C", { x: 30, y: 40 }),
  ],
  propFields: [],
};

/** RGB LED 4-pin */
export const rgbLed4Definition: PartDefinition = {
  type: "rgb-led-4",
  label: "RGB LED (4-pin)",
  category: "outputs",
  size: { width: 40, height: 40 },
  defaultProps: { pixelCount: 1, color: "red" },
  pins: [
    pin("r", "R", { x: 10, y: 0 }),
    pin("g", "G", { x: 30, y: 0 }),
    pin("b", "B", { x: 10, y: 40 }),
    pin("common", "C", { x: 30, y: 40 }),
  ],
  propFields: [
    {
      kind: "select",
      key: "color",
      label: "Color",
      options: ["red", "green", "blue", "yellow", "white"],
    },
  ],
};

/** Seven Segment Display */
export const sevenSegmentDefinition: PartDefinition = {
  type: "seven-segment",
  label: "Seven Segment",
  category: "outputs",
  size: { width: 50, height: 80 },
  pinLabelCharWidthFactor: 0.6,
  defaultProps: { color: "red" },
  pins: [
    pin("a", "A", { x: 0, y: 10 }),
    pin("b", "B", { x: 10, y: 0 }),
    pin("c", "C", { x: 20, y: 0 }),
    pin("dp", "DP", { x: 30, y: 0 }),
    pin("e", "E", { x: 0, y: 40 }),
    pin("d", "D", { x: 10, y: 80 }),
    pin("g", "G", { x: 20, y: 40 }),
    pin("f", "F", { x: 30, y: 40 }),
    pin("com", "COM", { x: 40, y: 20 }),
    pin("com2", "COM", { x: 40, y: 60 }),
  ],
  propFields: [
    {
      kind: "select",
      key: "color",
      label: "Color",
      options: ["red", "green", "blue", "yellow", "white"],
    },
  ],
};

/** DC Motor */
export const dcMotorDefinition: PartDefinition = {
  type: "dc-motor",
  label: "DC Motor",
  category: "outputs",
  size: { width: 40, height: 40 },
  defaultProps: {},
  pins: [
    pin("plus", "+", { x: 10, y: 0 }),
    pin("minus", "-", { x: 30, y: 0 }),
  ],
  propFields: [],
};

/** Batteries and Power */
export const batteryAaDefinition: PartDefinition = {
  type: "battery-aa",
  label: "AA Battery",
  category: "power",
  size: { width: 30, height: 60 },
  defaultProps: {},
  pins: [
    pin("plus", "+", { x: 15, y: 0 }),
    pin("minus", "-", { x: 15, y: 60 }),
  ],
  propFields: [],
};

export const battery9vDefinition: PartDefinition = {
  type: "battery-9v",
  label: "9V Battery",
  category: "power",
  size: { width: 48, height: 30 },
  defaultProps: {},
  pins: [
    pin("minus", "-", { x: 12, y: 0 }),
    pin("plus", "+", { x: 36, y: 0 }),
  ],
  propFields: [],
};

export const powerSupplyDefinition: PartDefinition = {
  type: "power-supply",
  label: "Power Supply",
  category: "power",
  size: { width: 60, height: 40 },
  defaultProps: {},
  pins: [
    pin("gnd", "GND", { x: 0, y: 20 }),
    pin("5v", "5V", { x: 30, y: 0 }),
    pin("3v3", "3V3", { x: 30, y: 40 }),
  ],
  propFields: [],
};

/** Electrolytic Capacitor */
export const electrolyticCapacitorDefinition: PartDefinition = {
  type: "electrolytic-capacitor",
  label: "Electrolytic Capacitor",
  category: "passives",
  size: { width: 30, height: 50 },
  defaultProps: { capacitanceMicroFarads: 100 },
  pins: [
    pin("plus", "+", { x: 15, y: 0 }),
    pin("minus", "-", { x: 15, y: 50 }),
  ],
  propFields: [
    {
      kind: "number",
      key: "capacitanceMicroFarads",
      label: "Capacitance",
      min: 1,
      max: 1e6,
      step: 1,
      unit: "µF",
    },
  ],
};

/** Zener Diode */
export const zenerDiodeDefinition: PartDefinition = {
  type: "zener-diode",
  label: "Zener Diode",
  category: "passives",
  size: { width: 30, height: 24 },
  defaultProps: { zenerVoltage: 5.1 },
  pins: [
    pin("anode", "A", { x: 0, y: 12 }),
    pin("cathode", "K", { x: 30, y: 12 }),
  ],
  propFields: [
    {
      kind: "number",
      key: "zenerVoltage",
      label: "Zener Voltage",
      min: 2,
      max: 30,
      step: 0.1,
      unit: "V",
    },
  ],
};

/** Light Bulb */
export const lightBulbDefinition: PartDefinition = {
  type: "light-bulb",
  label: "Light Bulb",
  category: "outputs",
  size: { width: 40, height: 60 },
  defaultProps: { ratedVolts: 6, resistanceOhms: 50 },
  pins: [
    pin("1", "1", { x: 20, y: 0 }),
    pin("2", "2", { x: 20, y: 60 }),
  ],
  propFields: [
    {
      kind: "number",
      key: "ratedVolts",
      label: "Rated Volts",
      min: 1,
      max: 24,
      step: 0.5,
      unit: "V",
    },
    {
      kind: "number",
      key: "resistanceOhms",
      label: "Resistance",
      min: 1,
      max: 1e5,
      step: 1,
      unit: "Ω",
    },
  ],
};

/** Vibration Motor */
export const vibrationMotorDefinition: PartDefinition = {
  type: "vibration-motor",
  label: "Vibration Motor",
  category: "outputs",
  size: { width: 30, height: 30 },
  defaultProps: {},
  pins: [
    pin("plus", "+", { x: 10, y: 15 }),
    pin("minus", "-", { x: 20, y: 15 }),
  ],
  propFields: [],
};

/** Gear Motor */
export const gearMotorDefinition: PartDefinition = {
  type: "gear-motor",
  label: "Gear Motor",
  category: "outputs",
  size: { width: 50, height: 50 },
  defaultProps: {},
  pins: [
    pin("plus", "+", { x: 0, y: 15 }),
    pin("minus", "-", { x: 0, y: 35 }),
  ],
  propFields: [],
};

/** Thermistor */
export const thermistorDefinition: PartDefinition = {
  type: "thermistor",
  label: "Thermistor",
  category: "inputs",
  size: { width: 30, height: 30 },
  defaultProps: {},
  pins: [
    pin("1", "1", { x: 0, y: 15 }),
    pin("2", "2", { x: 30, y: 15 }),
  ],
  propFields: [],
};

/** Flex Sensor */
export const flexSensorDefinition: PartDefinition = {
  type: "flex-sensor",
  label: "Flex Sensor",
  category: "inputs",
  size: { width: 80, height: 20 },
  defaultProps: {},
  pins: [
    pin("1", "1", { x: 0, y: 10 }),
    pin("2", "2", { x: 80, y: 10 }),
  ],
  propFields: [],
};

/** Force Sensor */
export const forceSensorDefinition: PartDefinition = {
  type: "force-sensor",
  label: "Force Sensor",
  category: "inputs",
  size: { width: 30, height: 30 },
  defaultProps: {},
  pins: [
    pin("1", "1", { x: 0, y: 15 }),
    pin("2", "2", { x: 30, y: 15 }),
  ],
  propFields: [],
};

/** Photodiode */
export const photodiodeDefinition: PartDefinition = {
  type: "photodiode",
  label: "Photodiode",
  category: "inputs",
  size: { width: 30, height: 30 },
  defaultProps: {},
  pins: [
    pin("anode", "A", { x: 10, y: 30 }),
    pin("cathode", "K", { x: 20, y: 0 }),
  ],
  propFields: [],
};

/** Phototransistor */
export const phototransistorDefinition: PartDefinition = {
  type: "phototransistor",
  label: "Phototransistor",
  category: "inputs",
  size: { width: 30, height: 30 },
  defaultProps: {},
  pins: [
    pin("collector", "C", { x: 10, y: 0 }),
    pin("emitter", "E", { x: 20, y: 30 }),
  ],
  propFields: [],
};

/** Tilt Sensor */
export const tiltSensorDefinition: PartDefinition = {
  type: "tilt-sensor",
  label: "Tilt Sensor",
  category: "inputs",
  size: { width: 30, height: 30 },
  defaultProps: {},
  pins: [
    pin("1", "1", { x: 0, y: 15 }),
    pin("2", "2", { x: 30, y: 15 }),
  ],
  propFields: [],
};

/** Soil Moisture */
export const soilMoistureDefinition: PartDefinition = {
  type: "soil-moisture",
  label: "Soil Moisture",
  category: "inputs",
  size: { width: 40, height: 60 },
  defaultProps: {},
  pins: [
    pin("vcc", "VCC", { x: 10, y: 0 }),
    pin("gnd", "GND", { x: 10, y: 60 }),
    pin("aout", "AOUT", { x: 30, y: 20 }),
    pin("dout", "DOUT", { x: 30, y: 40 }),
  ],
  propFields: [],
};

/** Gas Sensor */
export const gasSensorDefinition: PartDefinition = {
  type: "gas-sensor",
  label: "Gas Sensor",
  category: "inputs",
  size: { width: 40, height: 40 },
  defaultProps: {},
  pins: [
    pin("vcc", "VCC", { x: 10, y: 0 }),
    pin("gnd", "GND", { x: 10, y: 40 }),
    pin("aout", "AOUT", { x: 30, y: 15 }),
    pin("dout", "DOUT", { x: 30, y: 25 }),
  ],
  propFields: [],
};

/** TMP36 */
export const tmp36Definition: PartDefinition = {
  type: "tmp36",
  label: "TMP36",
  category: "inputs",
  size: { width: 30, height: 40 },
  defaultProps: {},
  pins: [
    pin("vcc", "VCC", { x: 5, y: 0 }),
    pin("out", "OUT", { x: 15, y: 0 }),
    pin("gnd", "GND", { x: 25, y: 0 }),
  ],
  propFields: [],
};

/** Coin Cell */
export const coinCellDefinition: PartDefinition = {
  type: "coin-cell",
  label: "Coin Cell",
  category: "power",
  size: { width: 30, height: 30 },
  defaultProps: {},
  pins: [
    pin("plus", "+", { x: 15, y: 0 }),
    pin("minus", "-", { x: 15, y: 30 }),
  ],
  propFields: [],
};

/** Solar Cell */
export const solarCellDefinition: PartDefinition = {
  type: "solar-cell",
  label: "Solar Cell",
  category: "power",
  size: { width: 60, height: 40 },
  defaultProps: {},
  pins: [
    pin("plus", "+", { x: 15, y: 40 }),
    pin("minus", "-", { x: 45, y: 40 }),
  ],
  propFields: [],
};

/** Potato Battery */
export const potatoBatteryDefinition: PartDefinition = {
  type: "potato-battery",
  label: "Potato Battery",
  category: "power",
  size: { width: 50, height: 40 },
  defaultProps: {},
  pins: [
    pin("plus", "+", { x: 10, y: 20 }),
    pin("minus", "-", { x: 40, y: 20 }),
  ],
  propFields: [],
};

/** DIP Switch 4 */
export const dipSwitch4Definition: PartDefinition = {
  type: "dip-switch-4",
  label: "DIP Switch (4)",
  category: "inputs",
  size: { width: 60, height: 30 },
  defaultProps: {},
  pins: [
    pin("1", "1", { x: 7.5, y: 30 }),
    pin("2", "2", { x: 22.5, y: 30 }),
    pin("3", "3", { x: 37.5, y: 30 }),
    pin("4", "4", { x: 52.5, y: 30 }),
  ],
  propFields: [],
};

/** DIP Switch 6 */
export const dipSwitch6Definition: PartDefinition = {
  type: "dip-switch-6",
  label: "DIP Switch (6)",
  category: "inputs",
  size: { width: 90, height: 30 },
  defaultProps: {},
  pins: [
    pin("1", "1", { x: 7.5, y: 30 }),
    pin("2", "2", { x: 22.5, y: 30 }),
    pin("3", "3", { x: 37.5, y: 30 }),
    pin("4", "4", { x: 52.5, y: 30 }),
    pin("5", "5", { x: 67.5, y: 30 }),
    pin("6", "6", { x: 82.5, y: 30 }),
  ],
  propFields: [],
};

/** LM7805 */
export const lm7805Definition: PartDefinition = {
  type: "lm7805",
  label: "LM7805",
  category: "power",
  size: { width: 40, height: 30 },
  defaultProps: {},
  pins: [
    pin("in", "IN", { x: 0, y: 15 }),
    pin("gnd", "GND", { x: 20, y: 15 }),
    pin("out", "OUT", { x: 40, y: 15 }),
  ],
  propFields: [],
};

/** LD1117V33 */
export const ld1117v33Definition: PartDefinition = {
  type: "ld1117v33",
  label: "LD1117V33",
  category: "power",
  size: { width: 40, height: 30 },
  defaultProps: {},
  pins: [
    pin("in", "IN", { x: 0, y: 15 }),
    pin("gnd", "GND", { x: 20, y: 15 }),
    pin("out", "OUT", { x: 40, y: 15 }),
  ],
  propFields: [],
};

/** IR Receiver */
export const irReceiverDefinition: PartDefinition = {
  type: "ir-receiver",
  label: "IR Receiver",
  category: "inputs",
  size: { width: 30, height: 30 },
  defaultProps: {},
  pins: [
    pin("out", "OUT", { x: 10, y: 0 }),
    pin("gnd", "GND", { x: 15, y: 30 }),
    pin("vcc", "VCC", { x: 20, y: 0 }),
  ],
  propFields: [],
};

/** Ultrasonic 3-pin */
export const ultrasonic3pinDefinition: PartDefinition = {
  type: "ultrasonic-3pin",
  label: "Ultrasonic (3-pin)",
  category: "inputs",
  size: { width: 50, height: 40 },
  defaultProps: {},
  pins: [
    pin("vcc", "VCC", { x: 10, y: 0 }),
    pin("gnd", "GND", { x: 40, y: 0 }),
    pin("sig", "SIG", { x: 25, y: 40 }),
  ],
  propFields: [],
};

/** HC-SR04 */
export const hcsr04Definition: PartDefinition = {
  type: "ultrasonic-hcsr04",
  label: "HC-SR04",
  category: "inputs",
  size: { width: 60, height: 30 },
  defaultProps: {},
  pins: [
    pin("vcc", "VCC", { x: 10, y: 0 }),
    pin("trig", "TRIG", { x: 25, y: 0 }),
    pin("echo", "ECHO", { x: 35, y: 0 }),
    pin("gnd", "GND", { x: 50, y: 0 }),
  ],
  propFields: [],
};

/** PIR Sensor */
export const pirSensorDefinition: PartDefinition = {
  type: "pir-sensor",
  label: "PIR Sensor",
  category: "inputs",
  size: { width: 40, height: 40 },
  defaultProps: {},
  pins: [
    pin("vcc", "VCC", { x: 10, y: 0 }),
    pin("out", "OUT", { x: 20, y: 0 }),
    pin("gnd", "GND", { x: 30, y: 0 }),
  ],
  propFields: [],
};

/** Keypad 4x4 */
export const keypad4x4Definition: PartDefinition = {
  type: "keypad-4x4",
  label: "Keypad 4×4",
  category: "inputs",
  size: { width: 80, height: 100 },
  defaultProps: {},
  pins: [
    pin("r1", "R1", { x: 0, y: 20 }),
    pin("r2", "R2", { x: 0, y: 40 }),
    pin("r3", "R3", { x: 0, y: 60 }),
    pin("r4", "R4", { x: 0, y: 80 }),
    pin("c1", "C1", { x: 80, y: 10 }),
    pin("c2", "C2", { x: 80, y: 30 }),
    pin("c3", "C3", { x: 80, y: 50 }),
    pin("c4", "C4", { x: 80, y: 70 }),
  ],
  propFields: [],
};

/** Neopixel Strip */
export const neopixelStripDefinition: PartDefinition = {
  type: "neopixel-strip",
  label: "NeoPixel Strip",
  category: "outputs",
  size: { width: 120, height: 20 },
  pinLabelCharWidthFactor: 0.6,
  defaultProps: { pixelCount: 8, color: "red" },
  pins: [
    pin("din", "DIN", { x: 0, y: 10 }),
    pin("vcc", "5V", { x: 120, y: 0 }),
    pin("gnd", "GND", { x: 120, y: 20 }),
  ],
  propFields: [
    {
      kind: "number",
      key: "pixelCount",
      label: "Pixel Count",
      min: 4,
      max: 24,
      step: 1,
    },
    {
      kind: "select",
      key: "color",
      label: "Color",
      options: ["red", "green", "blue", "yellow", "white"],
    },
  ],
};

/** Neopixel Ring */
export const neopixelRingDefinition: PartDefinition = {
  type: "neopixel-ring",
  label: "NeoPixel Ring",
  category: "outputs",
  size: { width: 80, height: 80 },
  pinLabelCharWidthFactor: 0.6,
  defaultProps: { pixelCount: 12, color: "red" },
  pins: [
    pin("din", "DIN", { x: 0, y: 40 }),
    pin("vcc", "5V", { x: 80, y: 10 }),
    pin("gnd", "GND", { x: 80, y: 70 }),
  ],
  propFields: [
    {
      kind: "number",
      key: "pixelCount",
      label: "Pixel Count",
      min: 12,
      max: 24,
      step: 1,
    },
    {
      kind: "select",
      key: "color",
      label: "Color",
      options: ["red", "green", "blue", "yellow", "white"],
    },
  ],
};

/** IR Remote */
export const irRemoteDefinition: PartDefinition = {
  type: "ir-remote",
  label: "IR Remote",
  category: "inputs",
  size: { width: 60, height: 100 },
  defaultProps: {},
  pins: [
    pin("vcc", "VCC", { x: 15, y: 0 }),
    pin("gnd", "GND", { x: 15, y: 100 }),
    pin("sig", "SIG", { x: 45, y: 50 }),
  ],
  propFields: [],
};

/** Encoder Motor */
export const encoderMotorDefinition: PartDefinition = {
  type: "encoder-motor",
  label: "Encoder Motor",
  category: "outputs",
  size: { width: 50, height: 50 },
  defaultProps: {},
  pins: [
    pin("a", "A", { x: 0, y: 15 }),
    pin("b", "B", { x: 0, y: 35 }),
    pin("m+", "M+", { x: 50, y: 15 }),
    pin("m-", "M-", { x: 50, y: 35 }),
  ],
  propFields: [],
};

/** Servo */
export const servoDefinition: PartDefinition = {
  type: "servo",
  label: "Servo",
  category: "outputs",
  size: { width: 40, height: 50 },
  defaultProps: {},
  pins: [
    pin("sig", "SIG", { x: 10, y: 0 }),
    pin("vcc", "VCC", { x: 20, y: 0 }),
    pin("gnd", "GND", { x: 30, y: 0 }),
  ],
  propFields: [],
};

/** LCD 16x2 */
export const lcd16x2Definition: PartDefinition = {
  type: "lcd-16x2",
  label: "LCD 16×2",
  category: "outputs",
  size: { width: 100, height: 50 },
  pinLabelCharWidthFactor: 0.5,
  defaultProps: { theme: "blue" },
  pins: [
    pin("vss", "VSS", { x: 5, y: 50 }),
    pin("vdd", "VDD", { x: 15, y: 50 }),
    pin("vo", "VO", { x: 25, y: 50 }),
    pin("rs", "RS", { x: 35, y: 50 }),
    pin("rw", "RW", { x: 45, y: 50 }),
    pin("e", "E", { x: 55, y: 50 }),
    pin("d0", "D0", { x: 65, y: 50 }),
    pin("d1", "D1", { x: 75, y: 50 }),
    pin("d2", "D2", { x: 85, y: 50 }),
    pin("d3", "D3", { x: 95, y: 50 }),
    pin("d4", "D4", { x: 5, y: 0 }),
    pin("d5", "D5", { x: 15, y: 0 }),
    pin("d6", "D6", { x: 25, y: 0 }),
    pin("d7", "D7", { x: 35, y: 0 }),
    pin("a", "A", { x: 45, y: 0 }),
    pin("k", "K", { x: 55, y: 0 }),
  ],
  propFields: [
    {
      kind: "select",
      key: "theme",
      label: "Theme",
      options: ["blue", "green"],
    },
  ],
};

/** LCD 16x2 I2C */
export const lcd16x2I2cDefinition: PartDefinition = {
  type: "lcd-16x2-i2c",
  label: "LCD 16×2 (I2C)",
  category: "outputs",
  size: { width: 100, height: 50 },
  pinLabelCharWidthFactor: 0.5,
  defaultProps: { theme: "blue" },
  pins: [
    pin("gnd", "GND", { x: 0, y: 25 }),
    pin("vcc", "VCC", { x: 100, y: 25 }),
    pin("sda", "SDA", { x: 50, y: 0 }),
    pin("scl", "SCL", { x: 50, y: 50 }),
  ],
  propFields: [
    {
      kind: "select",
      key: "theme",
      label: "Theme",
      options: ["blue", "green"],
    },
  ],
};

/** Seven Segment Clock */
export const sevenSegmentClockDefinition: PartDefinition = {
  type: "seven-segment-clock",
  label: "Seven Segment Clock",
  category: "outputs",
  size: { width: 100, height: 40 },
  defaultProps: {},
  pins: [
    pin("vcc", "VCC", { x: 10, y: 0 }),
    pin("gnd", "GND", { x: 30, y: 0 }),
    pin("sda", "SDA", { x: 50, y: 0 }),
    pin("scl", "SCL", { x: 70, y: 0 }),
  ],
  propFields: [],
};

/** Micro:bit */
export const microbitDefinition: PartDefinition = {
  type: "microbit",
  label: "micro:bit",
  category: "boards",
  size: { width: 100, height: 120 },
  defaultProps: {},
  pins: [
    pin("0", "0", { x: 10, y: 120 }),
    pin("1", "1", { x: 25, y: 120 }),
    pin("2", "2", { x: 40, y: 120 }),
    pin("3v", "3V", { x: 55, y: 120 }),
    pin("gnd", "GND", { x: 70, y: 120 }),
    pin("3", "3", { x: 85, y: 120 }),
    pin("4", "4", { x: 10, y: 0 }),
    pin("5", "5", { x: 25, y: 0 }),
    pin("6", "6", { x: 40, y: 0 }),
    pin("7", "7", { x: 55, y: 0 }),
    pin("8", "8", { x: 70, y: 0 }),
    pin("9", "9", { x: 85, y: 0 }),
    pin("10", "10", { x: 0, y: 30 }),
    pin("11", "11", { x: 0, y: 45 }),
    pin("12", "12", { x: 0, y: 60 }),
    pin("13", "13", { x: 0, y: 75 }),
    pin("14", "14", { x: 0, y: 90 }),
    pin("15", "15", { x: 100, y: 30 }),
    pin("16", "16", { x: 100, y: 45 }),
    pin("19", "19", { x: 100, y: 60 }),
    pin("20", "20", { x: 100, y: 75 }),
  ],
  propFields: [],
};

/** ATtiny85 */
export const attiny85Definition: PartDefinition = {
  type: "attiny85",
  label: "ATtiny85",
  category: "boards",
  size: { width: 40, height: 60 },
  defaultProps: {},
  pins: [
    pin("1", "PB5", { x: 0, y: 10 }),
    pin("2", "PB3", { x: 0, y: 25 }),
    pin("3", "PB4", { x: 0, y: 40 }),
    pin("4", "GND", { x: 20, y: 60 }),
    pin("5", "PB0", { x: 40, y: 40 }),
    pin("6", "PB1", { x: 40, y: 25 }),
    pin("7", "PB2", { x: 40, y: 10 }),
    pin("8", "VCC", { x: 20, y: 0 }),
  ],
  propFields: [],
};

/** Multimeter */
export const multimeterDefinition: PartDefinition = {
  type: "multimeter",
  label: "Multimeter",
  category: "tools",
  size: { width: 80, height: 60 },
  pinLabelCharWidthFactor: 0.6,
  defaultProps: { mode: "volts" },
  pins: [
    pin("com", "COM", { x: 0, y: 30 }),
    pin("v", "V/Ω", { x: 40, y: 0 }),
    pin("a", "A", { x: 80, y: 30 }),
  ],
  propFields: [
    {
      kind: "select",
      key: "mode",
      label: "Mode",
      options: ["volts", "amps", "ohms"],
    },
  ],
};

/** Function Generator */
export const functionGeneratorDefinition: PartDefinition = {
  type: "function-generator",
  label: "Function Generator",
  category: "tools",
  size: { width: 120, height: 80 },
  pinLabelCharWidthFactor: 0.6,
  defaultProps: { waveform: "sine", frequencyHz: 1000, amplitudeVolts: 5, offsetVolts: 0 },
  pins: [
    pin("out", "OUT", { x: 60, y: 0 }),
    pin("gnd", "GND", { x: 60, y: 80 }),
  ],
  propFields: [
    {
      kind: "select",
      key: "waveform",
      label: "Waveform",
      options: ["sine", "square", "triangle"],
    },
    {
      kind: "number",
      key: "frequencyHz",
      label: "Frequency",
      min: 1,
      max: 1e5,
      step: 1,
      unit: "Hz",
    },
    {
      kind: "number",
      key: "amplitudeVolts",
      label: "Amplitude",
      min: 0,
      max: 12,
      step: 0.1,
      unit: "V",
    },
    {
      kind: "number",
      key: "offsetVolts",
      label: "Offset",
      min: -12,
      max: 12,
      step: 0.1,
      unit: "V",
    },
  ],
};

/** Oscilloscope */
export const oscilloscopeDefinition: PartDefinition = {
  type: "oscilloscope",
  label: "Oscilloscope",
  category: "tools",
  size: { width: 160, height: 100 },
  pinLabelCharWidthFactor: 0.6,
  defaultProps: {},
  pins: [
    pin("ch1", "CH1", { x: 20, y: 0 }),
    pin("ch2", "CH2", { x: 60, y: 0 }),
    pin("gnd", "GND", { x: 100, y: 0 }),
    pin("ext", "EXT", { x: 140, y: 0 }),
  ],
  propFields: [],
};

/** IC 555 */
export const ic555Definition: PartDefinition = {
  type: "ic-555",
  label: "555 Timer",
  category: "ics",
  size: { width: 50, height: 40 },
  defaultProps: {},
  pins: [
    pin("1", "GND", { x: 0, y: 30 }),
    pin("2", "TRIG", { x: 0, y: 10 }),
    pin("3", "OUT", { x: 0, y: 0 }),
    pin("4", "RESET", { x: 50, y: 10 }),
    pin("5", "CTRL", { x: 50, y: 20 }),
    pin("6", "THRESH", { x: 50, y: 30 }),
    pin("7", "DISCH", { x: 50, y: 40 }),
    pin("8", "VCC", { x: 50, y: 0 }),
  ],
  propFields: [],
};

/** IC 556 */
export const ic556Definition: PartDefinition = {
  type: "ic-556",
  label: "556 Timer (Dual)",
  category: "ics",
  size: { width: 50, height: 60 },
  defaultProps: {},
  pins: [
    pin("1", "DISCH1", { x: 0, y: 5 }),
    pin("2", "THRESH1", { x: 0, y: 15 }),
    pin("3", "CTRL1", { x: 0, y: 25 }),
    pin("4", "RESET1", { x: 0, y: 35 }),
    pin("5", "OUT1", { x: 0, y: 45 }),
    pin("6", "TRIG1", { x: 0, y: 55 }),
    pin("7", "GND", { x: 50, y: 55 }),
    pin("8", "TRIG2", { x: 50, y: 45 }),
    pin("9", "OUT2", { x: 50, y: 35 }),
    pin("10", "RESET2", { x: 50, y: 25 }),
    pin("11", "CTRL2", { x: 50, y: 15 }),
    pin("12", "THRESH2", { x: 50, y: 5 }),
    pin("13", "DISCH2", { x: 50, y: 0 }),
    pin("14", "VCC", { x: 50, y: 0 }),
  ],
  propFields: [],
};

/** Opamp 741 */
export const opamp741Definition: PartDefinition = {
  type: "opamp-741",
  label: "741 Op-Amp",
  category: "ics",
  size: { width: 40, height: 50 },
  defaultProps: {},
  pins: [
    pin("1", "OFFSET NULL", { x: 0, y: 10 }),
    pin("2", "INVERTING", { x: 0, y: 25 }),
    pin("3", "NON-INVERTING", { x: 0, y: 40 }),
    pin("4", "V-", { x: 20, y: 50 }),
    pin("5", "OFFSET NULL", { x: 40, y: 40 }),
    pin("6", "OUTPUT", { x: 40, y: 25 }),
    pin("7", "V+", { x: 40, y: 10 }),
    pin("8", "NC", { x: 40, y: 0 }),
  ],
  propFields: [],
};

/** Comparator LM393 */
export const comparatorLm393Definition: PartDefinition = {
  type: "comparator-lm393",
  label: "LM393 Comparator",
  category: "ics",
  size: { width: 40, height: 50 },
  defaultProps: {},
  pins: [
    pin("1", "OUT A", { x: 0, y: 10 }),
    pin("2", "IN- A", { x: 0, y: 25 }),
    pin("3", "IN+ A", { x: 0, y: 40 }),
    pin("4", "GND", { x: 20, y: 50 }),
    pin("5", "IN+ B", { x: 40, y: 40 }),
    pin("6", "IN- B", { x: 40, y: 25 }),
    pin("7", "OUT B", { x: 40, y: 10 }),
    pin("8", "VCC", { x: 40, y: 0 }),
  ],
  propFields: [],
};

/** Comparator LM339 */
export const comparatorLm339Definition: PartDefinition = {
  type: "comparator-lm339",
  label: "LM339 Comparator (Quad)",
  category: "ics",
  size: { width: 40, height: 70 },
  defaultProps: {},
  pins: [
    pin("1", "OUT 2", { x: 0, y: 5 }),
    pin("2", "OUT 1", { x: 0, y: 15 }),
    pin("3", "VCC", { x: 0, y: 25 }),
    pin("4", "IN- 1", { x: 0, y: 35 }),
    pin("5", "IN+ 1", { x: 0, y: 45 }),
    pin("6", "IN- 2", { x: 0, y: 55 }),
    pin("7", "IN+ 2", { x: 0, y: 65 }),
    pin("8", "IN- 3", { x: 40, y: 65 }),
    pin("9", "IN+ 3", { x: 40, y: 55 }),
    pin("10", "IN- 4", { x: 40, y: 45 }),
    pin("11", "IN+ 4", { x: 40, y: 35 }),
    pin("12", "GND", { x: 40, y: 25 }),
    pin("13", "OUT 4", { x: 40, y: 15 }),
    pin("14", "OUT 3", { x: 40, y: 5 }),
  ],
  propFields: [],
};

/** Optocoupler 4N35 */
export const optocoupler4n35Definition: PartDefinition = {
  type: "optocoupler-4n35",
  label: "4N35 Optocoupler",
  category: "ics",
  size: { width: 40, height: 30 },
  defaultProps: {},
  pins: [
    pin("1", "ANODE", { x: 0, y: 7.5 }),
    pin("2", "CATHODE", { x: 0, y: 22.5 }),
    pin("3", "NC", { x: 0, y: 15 }),
    pin("4", "EMITTER", { x: 40, y: 22.5 }),
    pin("5", "COLLECTOR", { x: 40, y: 15 }),
    pin("6", "BASE", { x: 40, y: 7.5 }),
  ],
  propFields: [],
};

/** Transistor NPN */
export const transistorNpnDefinition: PartDefinition = {
  type: "transistor-npn",
  label: "NPN Transistor",
  category: "semiconductors",
  size: { width: 40, height: 40 },
  defaultProps: {},
  pins: [
    pin("c", "C", { x: 10, y: 0 }),
    pin("b", "B", { x: 20, y: 20 }),
    pin("e", "E", { x: 30, y: 0 }),
  ],
  propFields: [],
};

/** Transistor PNP */
export const transistorPnpDefinition: PartDefinition = {
  type: "transistor-pnp",
  label: "PNP Transistor",
  category: "semiconductors",
  size: { width: 40, height: 40 },
  defaultProps: {},
  pins: [
    pin("e", "E", { x: 10, y: 0 }),
    pin("b", "B", { x: 20, y: 20 }),
    pin("c", "C", { x: 30, y: 0 }),
  ],
  propFields: [],
};

/** TIP120 */
export const tip120Definition: PartDefinition = {
  type: "tip120",
  label: "TIP120 Darlington",
  category: "semiconductors",
  size: { width: 40, height: 40 },
  defaultProps: {},
  pins: [
    pin("b", "B", { x: 20, y: 0 }),
    pin("c", "C", { x: 10, y: 40 }),
    pin("e", "E", { x: 30, y: 40 }),
  ],
  propFields: [],
};

/** MOSFET N-channel */
export const mosfetNDefinition: PartDefinition = {
  type: "mosfet-n",
  label: "N-MOSFET",
  category: "semiconductors",
  size: { width: 40, height: 40 },
  defaultProps: {},
  pins: [
    pin("g", "G", { x: 0, y: 15 }),
    pin("d", "D", { x: 20, y: 0 }),
    pin("s", "S", { x: 20, y: 30 }),
  ],
  propFields: [],
};

/** MOSFET P-channel */
export const mosfetPDefinition: PartDefinition = {
  type: "mosfet-p",
  label: "P-MOSFET",
  category: "semiconductors",
  size: { width: 40, height: 40 },
  defaultProps: {},
  pins: [
    pin("g", "G", { x: 0, y: 15 }),
    pin("s", "S", { x: 20, y: 0 }),
    pin("d", "D", { x: 20, y: 30 }),
  ],
  propFields: [],
};

/** Relay SPDT */
export const relaySpdtDefinition: PartDefinition = {
  type: "relay-spdt",
  label: "SPDT Relay",
  category: "outputs",
  size: { width: 60, height: 40 },
  defaultProps: {},
  pins: [
    pin("coil1", "COIL1", { x: 0, y: 10 }),
    pin("coil2", "COIL2", { x: 0, y: 30 }),
    pin("com", "COM", { x: 60, y: 5 }),
    pin("no", "NO", { x: 60, y: 20 }),
    pin("nc", "NC", { x: 60, y: 35 }),
  ],
  propFields: [],
};

/** Relay DPDT */
export const relayDpdtDefinition: PartDefinition = {
  type: "relay-dpdt",
  label: "DPDT Relay",
  category: "outputs",
  size: { width: 70, height: 50 },
  defaultProps: {},
  pins: [
    pin("coil1", "COIL1", { x: 0, y: 15 }),
    pin("coil2", "COIL2", { x: 0, y: 35 }),
    pin("com1", "COM1", { x: 70, y: 10 }),
    pin("no1", "NO1", { x: 70, y: 5 }),
    pin("nc1", "NC1", { x: 70, y: 15 }),
    pin("com2", "COM2", { x: 70, y: 35 }),
    pin("no2", "NO2", { x: 70, y: 45 }),
    pin("nc2", "NC2", { x: 70, y: 25 }),
  ],
  propFields: [],
};

/** L293D */
export const l293dDefinition: PartDefinition = {
  type: "l293d",
  label: "L293D Motor Driver",
  category: "ics",
  size: { width: 60, height: 80 },
  pinLabelCharWidthFactor: 0.6,
  defaultProps: {},
  pins: [
    pin("1", "1,2EN", { x: 0, y: 10 }),
    pin("2", "1A", { x: 0, y: 20 }),
    pin("3", "1Y", { x: 0, y: 30 }),
    pin("4", "GND", { x: 0, y: 40 }),
    pin("5", "GND", { x: 0, y: 50 }),
    pin("6", "2Y", { x: 0, y: 60 }),
    pin("7", "2A", { x: 0, y: 70 }),
    pin("8", "VCC2", { x: 0, y: 80 }),
    pin("16", "VCC1", { x: 60, y: 80 }),
    pin("15", "3,4EN", { x: 60, y: 70 }),
    pin("14", "3A", { x: 60, y: 60 }),
    pin("13", "3Y", { x: 60, y: 50 }),
    pin("12", "GND", { x: 60, y: 40 }),
    pin("11", "GND", { x: 60, y: 30 }),
    pin("10", "4Y", { x: 60, y: 20 }),
    pin("9", "4A", { x: 60, y: 10 }),
  ],
  propFields: [],
};

/** Header 8 */
export const header8Definition: PartDefinition = {
  type: "header-8",
  label: "8-Pin Header",
  category: "connectors",
  size: { width: 10, height: 80 },
  defaultProps: {},
  pins: [
    pin("1", "1", { x: 5, y: 5 }),
    pin("2", "2", { x: 5, y: 15 }),
    pin("3", "3", { x: 5, y: 25 }),
    pin("4", "4", { x: 5, y: 35 }),
    pin("5", "5", { x: 5, y: 45 }),
    pin("6", "6", { x: 5, y: 55 }),
    pin("7", "7", { x: 5, y: 65 }),
    pin("8", "8", { x: 5, y: 75 }),
  ],
  propFields: [],
};

/** USB-A */
export const usbADefinition: PartDefinition = {
  type: "usb-a",
  label: "USB-A",
  category: "connectors",
  size: { width: 30, height: 20 },
  defaultProps: {},
  pins: [
    pin("vbus", "VBUS", { x: 5, y: 0 }),
    pin("d-", "D-", { x: 10, y: 0 }),
    pin("d+", "D+", { x: 15, y: 0 }),
    pin("gnd", "GND", { x: 20, y: 0 }),
  ],
  propFields: [],
};

/** Breadboard Small */
export const breadboardSmallDefinition: PartDefinition = {
  type: "breadboard-small",
  label: "Breadboard (Small)",
  category: "prototyping",
  size: { width: 200, height: 160 },
  defaultProps: {},
  pins: [],
  propFields: [],
};

/** Breadboard Mini */
export const breadboardMiniDefinition: PartDefinition = {
  type: "breadboard-mini",
  label: "Breadboard (Mini)",
  category: "prototyping",
  size: { width: 160, height: 120 },
  defaultProps: {},
  pins: [],
  propFields: [],
};

/** 74HC Series */
const create74hcDefinition = (type: PartType, label: string): PartDefinition => ({
  type,
  label,
  category: "ics",
  size: { width: 50, height: 40 },
  defaultProps: {},
  pins: [
    pin("1", "1", { x: 0, y: 5 }),
    pin("2", "2", { x: 0, y: 15 }),
    pin("3", "3", { x: 0, y: 25 }),
    pin("4", "4", { x: 0, y: 35 }),
    pin("5", "5", { x: 50, y: 35 }),
    pin("6", "6", { x: 50, y: 25 }),
    pin("7", "7", { x: 50, y: 15 }),
    pin("8", "8", { x: 50, y: 5 }),
    pin("9", "9", { x: 50, y: 0 }),
    pin("10", "10", { x: 50, y: 5 }),
    pin("11", "11", { x: 50, y: 15 }),
    pin("12", "12", { x: 50, y: 25 }),
    pin("13", "13", { x: 50, y: 35 }),
    pin("14", "14", { x: 0, y: 0 }),
  ],
  propFields: [],
});

export const hc00Definition = create74hcDefinition("74hc00", "74HC00 Quad NAND");
export const hc02Definition = create74hcDefinition("74hc02", "74HC02 Quad NOR");
export const hc04Definition = create74hcDefinition("74hc04", "74HC04 Hex Inverter");
export const hc08Definition = create74hcDefinition("74hc08", "74HC08 Quad AND");
export const hc10Definition = create74hcDefinition("74hc10", "74HC10 Triple NAND");
export const hc11Definition = create74hcDefinition("74hc11", "74HC11 Triple AND");
export const hc14Definition = create74hcDefinition("74hc14", "74HC14 Hex Schmitt");
export const hc20Definition = create74hcDefinition("74hc20", "74HC20 Dual NAND");
export const hc21Definition = create74hcDefinition("74hc21", "74HC21 Dual AND");
export const hc27Definition = create74hcDefinition("74hc27", "74HC27 Triple NOR");
export const hc32Definition = create74hcDefinition("74hc32", "74HC32 Quad OR");
export const hc73Definition = create74hcDefinition("74hc73", "74HC73 Dual JK");
export const hc74Definition = create74hcDefinition("74hc74", "74HC74 Dual D-FF");
export const hc75Definition = create74hcDefinition("74hc75", "74HC75 4-Bit Latch");
export const hc86Definition = create74hcDefinition("74hc86", "74HC86 Quad XOR");
export const hc93Definition = create74hcDefinition("74hc93", "74HC93 4-Bit Counter");
export const hc131Definition = create74hcDefinition("74hc131", "74HC131 3-to-8 Decoder");
export const hc132Definition = create74hcDefinition("74hc132", "74HC132 Quad NAND Schmitt");
export const hc283Definition = create74hcDefinition("74hc283", "74HC283 4-Bit Adder");
export const hc4017Definition = create74hcDefinition("74hc4017", "74HC4017 Decade Counter");
export const hc595Definition = create74hcDefinition("74hc595", "74HC595 Shift Register");

/** CD4511 */
export const cd4511Definition: PartDefinition = {
  type: "cd4511",
  label: "CD4511 BCD-to-7Seg",
  category: "ics",
  size: { width: 50, height: 60 },
  defaultProps: {},
  pins: [
    pin("1", "B", { x: 0, y: 5 }),
    pin("2", "C", { x: 0, y: 15 }),
    pin("3", "LT", { x: 0, y: 25 }),
    pin("4", "BI", { x: 0, y: 35 }),
    pin("5", "LE", { x: 0, y: 45 }),
    pin("6", "D", { x: 0, y: 55 }),
    pin("7", "A", { x: 50, y: 55 }),
    pin("8", "GND", { x: 50, y: 45 }),
    pin("9", "a", { x: 50, y: 35 }),
    pin("10", "b", { x: 50, y: 25 }),
    pin("11", "c", { x: 50, y: 15 }),
    pin("12", "d", { x: 50, y: 5 }),
    pin("13", "e", { x: 0, y: 0 }),
    pin("14", "f", { x: 50, y: 0 }),
    pin("15", "g", { x: 25, y: 0 }),
    pin("16", "VCC", { x: 25, y: 60 }),
  ],
  propFields: [],
};

/** Arduino Uno */
export const arduinoUnoDefinition: PartDefinition = {
  type: "arduino-uno",
  label: "Arduino Uno",
  category: "boards",
  size: { width: 200, height: 150 },
  pinLabelCharWidthFactor: 0.5,
  pinLabelInset: 9,
  defaultProps: {},
  pins: [
    pin("0", "D0/RX", { x: 0, y: 15 }),
    pin("1", "D1/TX", { x: 0, y: 25 }),
    pin("2", "D2", { x: 0, y: 35 }),
    pin("3", "D3~", { x: 0, y: 45 }),
    pin("4", "D4", { x: 0, y: 55 }),
    pin("5", "D5~", { x: 0, y: 65 }),
    pin("6", "D6~", { x: 0, y: 75 }),
    pin("7", "D7", { x: 0, y: 85 }),
    pin("8", "D8", { x: 0, y: 95 }),
    pin("9", "D9~", { x: 0, y: 105 }),
    pin("10", "D10~", { x: 0, y: 115 }),
    pin("11", "D11~", { x: 0, y: 125 }),
    pin("12", "D12", { x: 0, y: 135 }),
    pin("13", "D13", { x: 0, y: 145 }),
    pin("gnd1", "GND", { x: 200, y: 15 }),
    pin("gnd2", "GND", { x: 200, y: 25 }),
    pin("5v", "5V", { x: 200, y: 35 }),
    pin("3v3", "3V3", { x: 200, y: 45 }),
    pin("rst", "RST", { x: 200, y: 55 }),
    pin("io", "IOREF", { x: 200, y: 65 }),
    pin("vin", "VIN", { x: 200, y: 75 }),
    pin("a0", "A0", { x: 200, y: 85 }),
    pin("a1", "A1", { x: 200, y: 95 }),
    pin("a2", "A2", { x: 200, y: 105 }),
    pin("a3", "A3", { x: 200, y: 115 }),
    pin("a4", "A4", { x: 200, y: 125 }),
    pin("a5", "A5", { x: 200, y: 135 }),
    pin("scl", "SCL", { x: 200, y: 145 }),
    pin("sda", "SDA", { x: 200, y: 150 }),
    pin("gnd3", "GND", { x: 180, y: 0 }),
    pin("aref", "AREF", { x: 150, y: 0 }),
    pin("sck", "SCK", { x: 120, y: 0 }),
    pin("miso", "MISO", { x: 90, y: 0 }),
    pin("mosi", "MOSI", { x: 60, y: 0 }),
    pin("ss", "SS", { x: 30, y: 0 }),
  ],
  propFields: [],
};

/** Raspberry Pi */
export const raspberryPiDefinition: PartDefinition = {
  type: "raspberry-pi",
  label: "Raspberry Pi",
  category: "boards",
  size: { width: 200, height: 150 },
  pinLabelCharWidthFactor: 0.5,
  defaultProps: {},
  pins: [
    pin("1", "3V3", { x: 0, y: 15 }),
    pin("2", "5V", { x: 0, y: 25 }),
    pin("3", "GPIO2", { x: 0, y: 35 }),
    pin("4", "5V", { x: 0, y: 45 }),
    pin("5", "GPIO3", { x: 0, y: 55 }),
    pin("6", "GND", { x: 0, y: 65 }),
    pin("7", "GPIO4", { x: 0, y: 75 }),
    pin("8", "GPIO14", { x: 0, y: 85 }),
    pin("9", "GND", { x: 0, y: 95 }),
    pin("10", "GPIO15", { x: 0, y: 105 }),
    pin("11", "GPIO17", { x: 0, y: 115 }),
    pin("12", "GPIO18", { x: 0, y: 125 }),
    pin("13", "GPIO27", { x: 0, y: 135 }),
    pin("14", "GND", { x: 0, y: 145 }),
    pin("15", "GPIO22", { x: 0, y: 155 }),
    pin("16", "GPIO23", { x: 0, y: 165 }),
    pin("17", "3V3", { x: 0, y: 175 }),
    pin("18", "GPIO24", { x: 0, y: 185 }),
    pin("19", "GPIO10", { x: 0, y: 195 }),
    pin("20", "GND", { x: 0, y: 205 }),
    pin("21", "GPIO9", { x: 0, y: 215 }),
    pin("22", "GPIO25", { x: 0, y: 225 }),
    pin("23", "GPIO11", { x: 0, y: 235 }),
    pin("24", "GPIO8", { x: 0, y: 245 }),
    pin("25", "GND", { x: 0, y: 255 }),
    pin("26", "GPIO7", { x: 0, y: 265 }),
    pin("27", "ID_SD", { x: 0, y: 275 }),
    pin("28", "ID_SC", { x: 0, y: 285 }),
    pin("29", "GPIO5", { x: 0, y: 295 }),
    pin("30", "GND", { x: 0, y: 305 }),
    pin("31", "GPIO6", { x: 0, y: 315 }),
    pin("32", "GPIO12", { x: 0, y: 325 }),
    pin("33", "GPIO13", { x: 0, y: 335 }),
    pin("34", "GND", { x: 0, y: 345 }),
    pin("35", "GPIO19", { x: 0, y: 355 }),
    pin("36", "GPIO16", { x: 0, y: 365 }),
    pin("37", "GPIO26", { x: 0, y: 375 }),
    pin("38", "GPIO20", { x: 0, y: 385 }),
    pin("39", "GND", { x: 0, y: 395 }),
    pin("40", "GPIO21", { x: 0, y: 405 }),
  ],
  propFields: [],
};

/** Breadboard */
export const breadboardDefinition: PartDefinition = {
  type: "breadboard",
  label: "Breadboard",
  category: "prototyping",
  size: { width: 400, height: 300 },
  defaultProps: {},
  pins: [],
  propFields: [],
};

/** Registry of all definitions */
export const definitions: Record<PartType, PartDefinition> = {
  "arduino-uno": arduinoUnoDefinition,
  "raspberry-pi": raspberryPiDefinition,
  breadboard: breadboardDefinition,
  "jumper-wire": jumperWireDefinition,
  led: ledDefinition,
  resistor: resistorDefinition,
  "push-button": pushButtonDefinition,
  potentiometer: potentiometerDefinition,
  buzzer: buzzerDefinition,
  capacitor: capacitorDefinition,
  diode: diodeDefinition,
  inductor: inductorDefinition,
  "slide-switch": slideSwitchDefinition,
  ldr: ldrDefinition,
  "rgb-led": rgbLedDefinition,
  "rgb-led-4": rgbLed4Definition,
  "seven-segment": sevenSegmentDefinition,
  "dc-motor": dcMotorDefinition,
  "battery-aa": batteryAaDefinition,
  "battery-9v": battery9vDefinition,
  "power-supply": powerSupplyDefinition,
  "electrolytic-capacitor": electrolyticCapacitorDefinition,
  "zener-diode": zenerDiodeDefinition,
  "light-bulb": lightBulbDefinition,
  "vibration-motor": vibrationMotorDefinition,
  "gear-motor": gearMotorDefinition,
  thermistor: thermistorDefinition,
  "flex-sensor": flexSensorDefinition,
  "force-sensor": forceSensorDefinition,
  photodiode: photodiodeDefinition,
  phototransistor: phototransistorDefinition,
  "tilt-sensor": tiltSensorDefinition,
  "soil-moisture": soilMoistureDefinition,
  "gas-sensor": gasSensorDefinition,
  tmp36: tmp36Definition,
  "coin-cell": coinCellDefinition,
  "solar-cell": solarCellDefinition,
  "potato-battery": potatoBatteryDefinition,
  "dip-switch-4": dipSwitch4Definition,
  "dip-switch-6": dipSwitch6Definition,
  lm7805: lm7805Definition,
  ld1117v33: ld1117v33Definition,
  "ir-receiver": irReceiverDefinition,
  "ultrasonic-3pin": ultrasonic3pinDefinition,
  "ultrasonic-hcsr04": hcsr04Definition,
  "pir-sensor": pirSensorDefinition,
  "keypad-4x4": keypad4x4Definition,
  "neopixel-strip": neopixelStripDefinition,
  "neopixel-ring": neopixelRingDefinition,
  "ir-remote": irRemoteDefinition,
  "encoder-motor": encoderMotorDefinition,
  servo: servoDefinition,
  "lcd-16x2": lcd16x2Definition,
  "lcd-16x2-i2c": lcd16x2I2cDefinition,
  "seven-segment-clock": sevenSegmentClockDefinition,
  microbit: microbitDefinition,
  attiny85: attiny85Definition,
  multimeter: multimeterDefinition,
  "function-generator": functionGeneratorDefinition,
  oscilloscope: oscilloscopeDefinition,
  "ic-555": ic555Definition,
  "ic-556": ic556Definition,
  "opamp-741": opamp741Definition,
  "comparator-lm393": comparatorLm393Definition,
  "comparator-lm339": comparatorLm339Definition,
  "optocoupler-4n35": optocoupler4n35Definition,
  "transistor-npn": transistorNpnDefinition,
  "transistor-pnp": transistorPnpDefinition,
  tip120: tip120Definition,
  "mosfet-n": mosfetNDefinition,
  "mosfet-p": mosfetPDefinition,
  "relay-spdt": relaySpdtDefinition,
  "relay-dpdt": relayDpdtDefinition,
  l293d: l293dDefinition,
  "header-8": header8Definition,
  "usb-a": usbADefinition,
  "breadboard-small": breadboardSmallDefinition,
  "breadboard-mini": breadboardMiniDefinition,
  "74hc00": hc00Definition,
  "74hc02": hc02Definition,
  "74hc04": hc04Definition,
  "74hc08": hc08Definition,
  "74hc10": hc10Definition,
  "74hc11": hc11Definition,
  "74hc14": hc14Definition,
  "74hc20": hc20Definition,
  "74hc21": hc21Definition,
  "74hc27": hc27Definition,
  "74hc32": hc32Definition,
  "74hc73": hc73Definition,
  "74hc74": hc74Definition,
  "74hc75": hc75Definition,
  "74hc86": hc86Definition,
  "74hc93": hc93Definition,
  "74hc131": hc131Definition,
  "74hc132": hc132Definition,
  "74hc283": hc283Definition,
  "74hc4017": hc4017Definition,
  "74hc595": hc595Definition,
  cd4511: cd4511Definition,
} as const;

/** Gets the definition for a part type. */
export function definitionOf(type: string): PartDefinition {
  return definitions[type as PartType];
}

/** All definitions as an array for the parts panel. */
export const allDefinitions = Object.values(definitions);

/** Categories for grouping in the parts panel. */
export const categories = [
  { id: "boards", label: "Boards" },
  { id: "prototyping", label: "Prototyping" },
  { id: "power", label: "Power" },
  { id: "inputs", label: "Inputs" },
  { id: "outputs", label: "Outputs" },
  { id: "passives", label: "Passives" },
  { id: "semiconductors", label: "Semiconductors" },
  { id: "ics", label: "ICs" },
  { id: "connectors", label: "Connectors" },
  { id: "tools", label: "Tools" },
] as const;