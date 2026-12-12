/**
 * Circuit solver using Modified Nodal Analysis (MNA).
 *
 * Ported from the shipped app bundle (src/renderer/sim/solver.ts).
 * Solves for net voltages given a set of voltage drivers (Arduino pins,
 * VCC, GND) and passive components (resistors, LEDs, motors, etc.).
 */

import { buildNetlist, pinKey } from "../store/circuitStore.js";
import { definitionOf } from "../parts/definitions.js";
import { UNO_PIN_SPECS, isPwmPin, UNO_PWM_ROUTES, pwmDutyOf, PIN_PULLUP_RESISTANCE_OHMS, VCC_5V_RESISTANCE_OHMS, GROUND_RESISTANCE_OHMS } from "./unoPins.js";

const LED_FORWARD_VOLTAGE: Record<string, number> = {
  red: 1.8,
  green: 2.1,
  blue: 3.0,
  yellow: 2.0,
  white: 3.0,
};

const LED_SERIES_RESISTANCE_OHMS = 6;

const RGB_LED_4_FORWARD_VOLTS: Record<string, number> = {
  red: 2.0,
  green: 3.0,
  blue: 3.1,
};

const RGB_LED_4_SERIES_RESISTANCE_OHMS = 6;

const DIODE_FORWARD_VOLTS = 0.65;
const DIODE_SERIES_RESISTANCE_OHMS = 1.5;
const INDUCTOR_RESISTANCE_OHMS = 0.05;
const MOTOR_RESISTANCE_OHMS = 20;
const BUZZER_RESISTANCE_OHMS = 100;
const CLOSED_SWITCH_RESISTANCE_OHMS = 0.5;

const NODE_LEAK_CONDUCTANCE = 1e-9;

/** LED brightness: 20 mA is "full bright". */
const LED_FULL_BRIGHTNESS_AMPS = 0.02;
/** 5 V across a 20 Ω motor draws 250 mA; treat that as full speed. */
const MOTOR_FULL_CURRENT_AMPS = 0.25;

/** Digital input threshold: anything above this reads as a digital 1. */
const DIGITAL_INPUT_HIGH_VOLTS = 2.5;

function brightnessFor(amps: number): number {
  const linear = Math.min(1, Math.max(0, amps / LED_FULL_BRIGHTNESS_AMPS));
  return Math.pow(linear, 0.7);
}

function formatResistance(ohms: number): string {
  if (ohms >= 1e6) return `${(ohms / 1e6).toFixed(1)} MΩ`;
  if (ohms >= 1e3) return `${(ohms / 1e3).toFixed(1)} kΩ`;
  return `${ohms.toFixed(0)} Ω`;
}

function sensorResistance(type: string, rawLevel: number): number {
  const level = Math.min(1, Math.max(0, rawLevel));
  switch (type) {
    case "thermistor":
      return 1e4 * Math.pow(10, (0.5 - level) * 2);
    case "flex-sensor":
      return 1e4 + 2e4 * level;
    case "force-sensor":
      return 1e3 + 999e3 * (1 - level);
    case "photodiode":
      return 1e4 + 99e4 * (1 - level);
    case "phototransistor":
      return 1e3 + 999e3 * (1 - level);
    case "soil-moisture":
      return 1e3 * Math.pow(1e3, 1 - level);
    case "gas-sensor":
      return 1e3 * Math.pow(100, 1 - level);
    case "ldr":
      return 1e3 * Math.pow(1e3, 1 - level);
    default:
      return 1e6;
  }
}

function sourceVoltage(type: string, level: number): number | null {
  switch (type) {
    case "coin-cell":
      return 3;
    case "potato-battery":
      return 0.9;
    case "solar-cell":
      return 0.6 * level;
    case "lm7805":
      return 5;
    case "ld1117v33":
      return 3.3;
    case "tmp36":
      return 0.5 + (-40 + level * 165) * 0.01;
    case "soil-moisture":
    case "ultrasonic-3pin":
    case "ultrasonic-hcsr04":
      return 5 * level;
    case "pir-sensor":
      return level > 0.5 ? 5 : 0;
    default:
      return null;
  }
}

function sourceResistance(type: string): number {
  switch (type) {
    case "coin-cell":
      return 20;
    case "potato-battery":
      return 1e3;
    case "solar-cell":
      return 10;
    case "lm7805":
    case "ld1117v33":
      return 0.2;
    case "tmp36":
      return 10;
    case "soil-moisture":
      return 1e3;
    default:
      return 1;
  }
}

/**
 * Modified nodal analysis over netlist nets. Index 0 is the reference node;
 * every other net and every internal source node gets a row.
 */
class Mna {
  capacity: number;
  rows: number[][];
  rhs: number[];
  netIndices: Map<string, number>;
  groundNets: Set<string>;
  netNodes: Set<number>;
  nextIndex: number;

  constructor(capacity: number) {
    this.capacity = capacity;
    this.rows = [];
    this.rhs = [];
    this.netIndices = new Map();
    this.groundNets = new Set();
    this.netNodes = new Set();
    this.nextIndex = 1;
  }

  setGround(netId: string | number): void {
    this.groundNets.add(String(netId));
  }

  /** Ground nets collapse to the reference node, so parallel grounds are never singular. */
  indexOfNet(netId: string | number): number {
    const key = String(netId);
    if (key === "undefined" || this.groundNets.has(key)) return 0;
    const existing = this.netIndices.get(key);
    if (existing !== void 0) return existing;
    const index = this.allocate();
    this.netIndices.set(key, index);
    this.netNodes.add(index);
    return index;
  }

  newNode(): number {
    return this.allocate();
  }

  allocate(): number {
    if (this.nextIndex >= this.capacity) throw new Error("circuit matrix exceeded its capacity");
    const index = this.nextIndex;
    this.nextIndex += 1;
    return index;
  }

  ensureRow(index: number): void {
    while (this.rows.length <= index) {
      this.rows.push(new Array(this.capacity).fill(0));
      this.rhs.push(0);
    }
  }

  addConductance(a: number, b: number, conductance: number): void {
    if (a === b) return;
    this.ensureRow(Math.max(a, b));
    if (a !== 0) this.rows[a][a] += conductance;
    if (b !== 0) this.rows[b][b] += conductance;
    if (a !== 0 && b !== 0) {
      this.rows[a][b] -= conductance;
      this.rows[b][a] -= conductance;
    }
  }

  /** Ideal source with + at `positive` relative to `negative`. */
  addVoltageSource(positive: number, negative: number, volts: number): void {
    const branch = this.allocate();
    this.ensureRow(branch);
    if (positive !== 0) {
      this.rows[positive][branch] += 1;
      this.rows[branch][positive] += 1;
    }
    if (negative !== 0) {
      this.rows[negative][branch] -= 1;
      this.rows[branch][negative] -= 1;
    }
    this.rhs[branch] = volts;
  }

  solve(): { volts: Float64Array; netIndices: Map<string, number> } {
    for (const node of this.netNodes) this.addConductance(node, 0, NODE_LEAK_CONDUCTANCE);
    const netIndices = new Map(this.netIndices);
    const variables = this.nextIndex - 1;
    if (variables <= 0)
      return { volts: new Float64Array(1), netIndices };

    this.ensureRow(this.nextIndex - 1);
    const size = variables;
    const matrix = new Float64Array(size * (size + 1));
    for (let row = 0; row < size; row += 1) {
      for (let column = 0; column < size; column += 1)
        matrix[row * (size + 1) + column] = this.rows[row + 1]?.[column + 1] ?? 0;
      matrix[row * (size + 1) + size] = this.rhs[row + 1] ?? 0;
    }

    // Gaussian elimination with partial pivoting
    for (let column = 0; column < size; column += 1) {
      let pivot = column;
      let best = Math.abs(matrix[column * (size + 1) + column] ?? 0);
      for (let row = column + 1; row < size; row += 1) {
        const value = Math.abs(matrix[row * (size + 1) + column] ?? 0);
        if (value > best) {
          best = value;
          pivot = row;
        }
      }
      if (best < 1e-12) continue;
      if (pivot !== column) {
        for (let c = column; c <= size; c += 1) {
          const tmp = matrix[pivot * (size + 1) + c];
          matrix[pivot * (size + 1) + c] = matrix[column * (size + 1) + c];
          matrix[column * (size + 1) + c] = tmp;
        }
      }
      const invPivot = 1 / matrix[column * (size + 1) + column];
      for (let row = column + 1; row < size; row += 1) {
        const factor = matrix[row * (size + 1) + column] * invPivot;
        if (factor === 0) continue;
        for (let c = column; c <= size; c += 1)
          matrix[row * (size + 1) + c] -= factor * matrix[column * (size + 1) + c];
      }
    }

    const volts = new Float64Array(size);
    for (let row = size - 1; row >= 0; row -= 1) {
      let sum = matrix[row * (size + 1) + size];
      for (let col = row + 1; col < size; col += 1)
        sum -= matrix[row * (size + 1) + col] * volts[col];
      const diag = matrix[row * (size + 1) + row];
      volts[row] = Math.abs(diag) > 1e-12 ? sum / diag : 0;
    }

    return { volts, netIndices };
  }
}

/**
 * Solve the circuit for the given drivers and return net voltages plus
 * per-component currents.
 *
 * @param document - The circuit document
 * @param netlist - The pre-built netlist
 * @param drivers - Map of pin key -> { volts, resistanceOhms, duty? }
 * @param options - Solver options (pressed parts, pots, switches, sensors, etc.)
 */
export function solveCircuit(
  document: any,
  netlist: any,
  drivers: Map<string, { volts: number; resistanceOhms: number; duty?: number }>,
  options: {
    pressedParts?: Set<string>;
    potPositions?: Map<string, number>;
    switchStates?: Map<string, boolean>;
    sensorLevels?: Map<string, number>;
    dipBits?: Map<string, boolean[]>;
    failedParts?: Set<string>;
  } = {},
): {
  netVoltages: Map<string, number>;
  ledCurrents: [string, number][];
  motorCurrents: [string, number][];
  buzzerCurrents: [string, number][];
  failedParts: Set<string>;
} {
  const failedParts = new Set(options.failedParts ?? []);
  const pressedParts = options.pressedParts ?? new Set();
  const potPositions = options.potPositions ?? new Map();
  const switchStates = options.switchStates ?? new Map();
  const sensorLevels = options.sensorLevels ?? new Map();

  const mna = new Mna(netlist.netCount * 2 + 64);

  // Register every net as a node
  for (const netId of netlist.pinsByNet.keys()) {
    mna.indexOfNet(netId);
  }

  // Add all drivers as voltage sources
  for (const [key, driver] of drivers) {
    const netId = netlist.netIdOf({ partId: key.split(":")[0], pinId: key.split(":")[1] });
    if (netId === void 0) continue;
    const groundNet = 0;
    mna.addVoltageSource(mna.indexOfNet(netId), groundNet, driver.volts);
    // Add source resistance as a conductance from the net to ground
    if (driver.resistanceOhms > 0 && driver.resistanceOhms < 1e8) {
      mna.addConductance(mna.indexOfNet(netId), 0, 1 / driver.resistanceOhms);
    }
  }

  // Add components between nets
  for (const part of document.parts) {
    if (failedParts.has(part.id)) continue;

    const definition = definitionOf(part.type);
    const props = part.props ?? {};

    switch (part.type) {
      case "resistor": {
        const ohms = Number(props.resistanceOhms ?? 220);
        if (ohms <= 0) break;
        for (const pin of definition.pins) {
          const fromNet = netlist.netIdOf({ partId: part.id, pinId: pin.id });
          if (fromNet === void 0) continue;
          // Resistor connects its two pins; find the other pin
          const otherPin = definition.pins.find((p: any) => p.id !== pin.id);
          if (!otherPin) continue;
          const toNet = netlist.netIdOf({ partId: part.id, pinId: otherPin.id });
          if (toNet === void 0) continue;
          const g = 1 / ohms;
          mna.addConductance(mna.indexOfNet(fromNet), mna.indexOfNet(toNet), g);
        }
        break;
      }

      case "led": {
        const color = String(props.color ?? "red");
        const fv = LED_FORWARD_VOLTAGE[color] ?? LED_FORWARD_VOLTAGE.red;
        // Model LED as voltage source + series resistance
        const r = LED_SERIES_RESISTANCE_OHMS;
        // Find the two pins (anode, cathode)
        const anodePin = definition.pins.find((p: any) => p.id === "anode") || definition.pins[0];
        const cathodePin = definition.pins.find((p: any) => p.id === "cathode") || definition.pins[1];
        const anodeNet = netlist.netIdOf({ partId: part.id, pinId: anodePin.id });
        const cathodeNet = netlist.netIdOf({ partId: part.id, pinId: cathodePin.id });
        if (anodeNet === void 0 || cathodeNet === void 0) break;
        // Ideal voltage source (forward voltage) + series resistor
        mna.addVoltageSource(mna.indexOfNet(anodeNet), mna.indexOfNet(cathodeNet), fv);
        mna.addConductance(mna.indexOfNet(anodeNet), mna.indexOfNet(cathodeNet), 1 / r);
        break;
      }

      case "dc-motor": {
        const r = MOTOR_RESISTANCE_OHMS;
        const pins = definition.pins;
        if (pins.length < 2) break;
        const net1 = netlist.netIdOf({ partId: part.id, pinId: pins[0].id });
        const net2 = netlist.netIdOf({ partId: part.id, pinId: pins[1].id });
        if (net1 === void 0 || net2 === void 0) break;
        mna.addConductance(mna.indexOfNet(net1), mna.indexOfNet(net2), 1 / r);
        break;
      }

      case "buzzer": {
        const r = BUZZER_RESISTANCE_OHMS;
        const pins = definition.pins;
        if (pins.length < 2) break;
        const net1 = netlist.netIdOf({ partId: part.id, pinId: pins[0].id });
        const net2 = netlist.netIdOf({ partId: part.id, pinId: pins[1].id });
        if (net1 === void 0 || net2 === void 0) break;
        mna.addConductance(mna.indexOfNet(net1), mna.indexOfNet(net2), 1 / r);
        break;
      }

      case "push-button": {
        const pressed = pressedParts.has(part.id);
        const r = pressed ? CLOSED_SWITCH_RESISTANCE_OHMS : 1e9;
        const pins = definition.pins;
        if (pins.length < 2) break;
        const net1 = netlist.netIdOf({ partId: part.id, pinId: pins[0].id });
        const net2 = netlist.netIdOf({ partId: part.id, pinId: pins[1].id });
        if (net1 === void 0 || net2 === void 0) break;
        mna.addConductance(mna.indexOfNet(net1), mna.indexOfNet(net2), 1 / r);
        break;
      }

      case "slide-switch": {
        const on = switchStates.get(part.id) ?? false;
        const r = on ? CLOSED_SWITCH_RESISTANCE_OHMS : 1e9;
        const pins = definition.pins;
        if (pins.length < 2) break;
        const net1 = netlist.netIdOf({ partId: part.id, pinId: pins[0].id });
        const net2 = netlist.netIdOf({ partId: part.id, pinId: pins[1].id });
        if (net1 === void 0 || net2 === void 0) break;
        mna.addConductance(mna.indexOfNet(net1), mna.indexOfNet(net2), 1 / r);
        break;
      }

      case "potentiometer": {
        const pos = potPositions.get(part.id) ?? 0.5;
        const totalOhms = Number(props.resistanceOhms ?? 10000);
        const wiperNet = netlist.netIdOf({ partId: part.id, pinId: "wiper" }) ?? netlist.netIdOf({ partId: part.id, pinId: definition.pins[1].id });
        const endANet = netlist.netIdOf({ partId: part.id, pinId: definition.pins[0].id });
        const endBNet = netlist.netIdOf({ partId: part.id, pinId: definition.pins[definition.pins.length - 1].id });
        if (wiperNet === void 0 || endANet === void 0 || endBNet === void 0) break;
        const ra = totalOhms * pos;
        const rb = totalOhms * (1 - pos);
        mna.addConductance(mna.indexOfNet(endANet), mna.indexOfNet(wiperNet), 1 / ra);
        mna.addConductance(mna.indexOfNet(wiperNet), mna.indexOfNet(endBNet), 1 / rb);
        break;
      }

      case "ldr":
      case "photoresistor": {
        const level = sensorLevels.get(part.id) ?? 0.5;
        const r = sensorResistance("ldr", level);
        const pins = definition.pins;
        if (pins.length < 2) break;
        const net1 = netlist.netIdOf({ partId: part.id, pinId: pins[0].id });
        const net2 = netlist.netIdOf({ partId: part.id, pinId: pins[1].id });
        if (net1 === void 0 || net2 === void 0) break;
        mna.addConductance(mna.indexOfNet(net1), mna.indexOfNet(net2), 1 / r);
        break;
      }

      case "thermistor":
      case "flex-sensor":
      case "force-sensor":
      case "photodiode":
      case "phototransistor":
      case "soil-moisture":
      case "gas-sensor": {
        const sensorType = part.type === "thermistor" ? "thermistor" :
                          part.type === "flex-sensor" ? "flex-sensor" :
                          part.type === "force-sensor" ? "force-sensor" :
                          part.type === "photodiode" ? "photodiode" :
                          part.type === "phototransistor" ? "phototransistor" :
                          part.type === "soil-moisture" ? "soil-moisture" : "gas-sensor";
        const level = sensorLevels.get(part.id) ?? 0.5;
        const r = sensorResistance(sensorType, level);
        const pins = definition.pins;
        if (pins.length < 2) break;
        const net1 = netlist.netIdOf({ partId: part.id, pinId: pins[0].id });
        const net2 = netlist.netIdOf({ partId: part.id, pinId: pins[1].id });
        if (net1 === void 0 || net2 === void 0) break;
        mna.addConductance(mna.indexOfNet(net1), mna.indexOfNet(net2), 1 / r);
        break;
      }

      case "coin-cell":
      case "potato-battery":
      case "solar-cell":
      case "lm7805":
      case "ld1117v33":
      case "tmp36": {
        const level = sensorLevels.get(part.id) ?? 0.5;
        const volts = sourceVoltage(part.type, level);
        const r = sourceResistance(part.type);
        if (volts === null) break;
        const pins = definition.pins;
        if (pins.length < 2) break;
        const vccNet = netlist.netIdOf({ partId: part.id, pinId: pins[0].id });
        const gndNet = netlist.netIdOf({ partId: part.id, pinId: pins[1].id });
        if (vccNet === void 0 || gndNet === void 0) break;
        mna.addVoltageSource(mna.indexOfNet(vccNet), mna.indexOfNet(gndNet), volts);
        mna.addConductance(mna.indexOfNet(vccNet), mna.indexOfNet(gndNet), 1 / r);
        break;
      }

      case "rgb-led":
      case "rgb-led-4": {
        // RGB LED: common anode/cathode with three internal LEDs
        const color = String(props.color ?? "red");
        const fv = RGB_LED_4_FORWARD_VOLTS[color] ?? RGB_LED_4_FORWARD_VOLTS.red;
        const r = RGB_LED_4_SERIES_RESISTANCE_OHMS;
        // For simplicity, model as a single LED between first two pins
        const pins = definition.pins;
        if (pins.length < 2) break;
        const net1 = netlist.netIdOf({ partId: part.id, pinId: pins[0].id });
        const net2 = netlist.netIdOf({ partId: part.id, pinId: pins[1].id });
        if (net1 === void 0 || net2 === void 0) break;
        mna.addVoltageSource(mna.indexOfNet(net1), mna.indexOfNet(net2), fv);
        mna.addConductance(mna.indexOfNet(net1), mna.indexOfNet(net2), 1 / r);
        break;
      }

      default:
        // Passive component with no electrical model - skip
        break;
    }
  }

  const { volts, netIndices } = mna.solve();

  // Build net voltage map
  const netVoltages = new Map<string, number>();
  for (const [netId, index] of netIndices) {
    netVoltages.set(netId, volts[index] ?? 0);
  }

  // Compute LED currents
  const ledCurrents: [string, number][] = [];
  for (const part of document.parts) {
    if (failedParts.has(part.id)) continue;
    if (part.type !== "led" && part.type !== "rgb-led" && part.type !== "rgb-led-4") continue;
    const definition = definitionOf(part.type);
    const props = part.props ?? {};
    const pins = definition.pins;
    if (pins.length < 2) continue;
    const net1 = netlist.netIdOf({ partId: part.id, pinId: pins[0].id });
    const net2 = netlist.netIdOf({ partId: part.id, pinId: pins[1].id });
    if (net1 === void 0 || net2 === void 0) continue;
    const v1 = netVoltages.get(net1) ?? 0;
    const v2 = netVoltages.get(net2) ?? 0;
    const voltageDiff = v1 - v2;
    const color = String(props.color ?? "red");
    const fv = part.type === "rgb-led-4"
      ? (RGB_LED_4_FORWARD_VOLTS[color] ?? RGB_LED_4_FORWARD_VOLTS.red)
      : (LED_FORWARD_VOLTAGE[color] ?? LED_FORWARD_VOLTAGE.red);
    const r = part.type === "rgb-led-4" ? RGB_LED_4_SERIES_RESISTANCE_OHMS : LED_SERIES_RESISTANCE_OHMS;
    const amps = Math.max(0, (voltageDiff - fv) / r);
    ledCurrents.push([part.id, amps]);
  }

  // Compute motor currents
  const motorCurrents: [string, number][] = [];
  for (const part of document.parts) {
    if (failedParts.has(part.id)) continue;
    if (part.type !== "dc-motor") continue;
    const definition = definitionOf(part.type);
    const pins = definition.pins;
    if (pins.length < 2) continue;
    const net1 = netlist.netIdOf({ partId: part.id, pinId: pins[0].id });
    const net2 = netlist.netIdOf({ partId: part.id, pinId: pins[1].id });
    if (net1 === void 0 || net2 === void 0) continue;
    const v1 = netVoltages.get(net1) ?? 0;
    const v2 = netVoltages.get(net2) ?? 0;
    const amps = Math.abs(v1 - v2) / MOTOR_RESISTANCE_OHMS;
    motorCurrents.push([part.id, amps]);
  }

  // Compute buzzer currents
  const buzzerCurrents: [string, number][] = [];
  for (const part of document.parts) {
    if (failedParts.has(part.id)) continue;
    if (part.type !== "buzzer") continue;
    const definition = definitionOf(part.type);
    const pins = definition.pins;
    if (pins.length < 2) continue;
    const net1 = netlist.netIdOf({ partId: part.id, pinId: pins[0].id });
    const net2 = netlist.netIdOf({ partId: part.id, pinId: pins[1].id });
    if (net1 === void 0 || net2 === void 0) continue;
    const v1 = netVoltages.get(net1) ?? 0;
    const v2 = netVoltages.get(net2) ?? 0;
    const amps = Math.abs(v1 - v2) / BUZZER_RESISTANCE_OHMS;
    buzzerCurrents.push([part.id, amps]);
  }

  return { netVoltages, ledCurrents, motorCurrents, buzzerCurrents, failedParts };
}
