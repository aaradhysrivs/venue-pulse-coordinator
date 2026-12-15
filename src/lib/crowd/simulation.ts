export type NodeKind = "gate" | "food" | "support";
export type NodeStatus = "healthy" | "warning" | "critical";
export type LogLevel = "info" | "warn" | "critical" | "action";
export type TelemetrySource = "QR-GATE" | "UPI-POS" | "VOL-APP";
export type ChaosScenario = "gate_rush" | "lunch_surge" | "rain_shelter" | "upi_lag";

export interface VenueNode {
  id: string;
  name: string;
  kind: NodeKind;
  /** Active staff count (c). */
  staff: number;
  /** People one staff member serves per minute. */
  mu: number;
  /** Arrival rate set for the node, people per minute. */
  lambda: number;
  /** Live drift applied on top of lambda, as a fraction. */
  wobble: number;
  queue: number;
  /** Position on the venue map. */
  x: number;
  y: number;
}

export interface Diversion {
  id: number;
  fromId: string;
  toId: string;
  share: number;
  ticksLeft: number;
}

export interface Transfer {
  id: number;
  /** null when the staff came from the standby pool. */
  fromId: string | null;
  toId: string;
  staff: number;
  tick: number;
}

export interface LogEntry {
  id: number;
  tick: number;
  level: LogLevel;
  message: string;
}

export interface TelemetryPing {
  id: number;
  tick: number;
  source: TelemetrySource;
  nodeId: string;
  detail: string;
}

export interface OpsState {
  tick: number;
  nodes: VenueNode[];
  diversions: Diversion[];
  transfers: Transfer[];
  /** Node id -> tick until which recommendations for it stay hidden. */
  snoozed: Record<string, number>;
  /** Volunteers on standby. */
  pool: number;
  attendance: number;
  revenue: number;
  revenueLost: number;
  log: LogEntry[];
  telemetry: TelemetryPing[];
  nextId: number;
}

export interface Recommendation {
  nodeId: string;
  stress: number;
  staff: number;
  donorId: string | null;
  divertToId: string | null;
  message: string;
}

export const MAP_WIDTH = 1000;
export const MAP_HEIGHT = 580;
/** A recommendation is raised when a node's Stress Index is above this. */
export const SURGE_ABOVE = 70;
export const WARNING_FROM = 40;
export const LAMBDA_MAX = 24;
export const MIN_STAFF = 1;
export const MAX_STAFF = 12;
export const DIVERT_SHARE = 0.25;

const DONOR_MAX_STRESS = 50;
const TARGET_UTILISATION = 0.85;
const MAX_MOVE = 3;
const DIVERSION_TICKS = 24;
const APPROVE_SNOOZE = 8;
const DISMISS_SNOOZE = 16;
const MINUTES_PER_TICK = 0.5;
const START_SECONDS = 18 * 3600 + 30 * 60;
const AVG_ORDER_INR = 160;
const BALK_WAIT_THRESHOLD_MIN = 4.0;
const LOG_LIMIT = 50;
const TELEMETRY_LIMIT = 18;

export const VENUE_EDGES: ReadonlyArray<readonly [string, string]> = [
  ["gate1", "help"],
  ["gate2", "help"],
  ["gate1", "chai"],
  ["help", "chai"],
  ["help", "biryani"],
  ["help", "coffee"],
  ["help", "medical"],
  ["biryani", "coffee"],
  ["coffee", "medical"],
  ["gate2", "medical"],
];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function createInitialState(): OpsState {
  const node = (
    id: string,
    name: string,
    kind: NodeKind,
    staff: number,
    mu: number,
    lambda: number,
    queue: number,
    x: number,
    y: number,
  ): VenueNode => ({ id, name, kind, staff, mu, lambda, wobble: 0, queue, x, y });

  return {
    tick: 0,
    nodes: [
      node("gate1", "Gate 1 (Main North)", "gate", 5, 4, 14, 8, 500, 68),
      node("gate2", "Gate 2 (East VIP/QR)", "gate", 2, 5, 5, 2, 850, 235),
      node("chai", "Chai & Snacks Hub", "food", 3, 2.5, 6, 9, 175, 185),
      node("biryani", "Biryani & Rolls Express", "food", 4, 1.5, 9, 38, 200, 445),
      node("coffee", "Cold Coffee & Shakes", "food", 3, 2, 3, 2, 500, 475),
      node("help", "Central Help Desk", "support", 5, 1, 2, 1, 500, 275),
      node("medical", "Medical & Wristband Desk", "support", 3, 0.8, 1.5, 2, 800, 455),
    ],
    diversions: [],
    transfers: [],
    snoozed: {},
    pool: 4,
    attendance: 4280,
    revenue: 48500,
    revenueLost: 3200,
    log: [
      { id: 2, tick: 0, level: "critical", message: "Surge detected at Biryani & Rolls Express (Stress 81)." },
      { id: 1, tick: 0, level: "info", message: "Telemetry link up: QR gates, UPI terminals and volunteer app reporting." },
    ],
    telemetry: [
      { id: 102, tick: 0, source: "UPI-POS", nodeId: "biryani", detail: "Biryani Stall: 39 UPI orders queued (>6m wait)" },
      { id: 101, tick: 0, source: "QR-GATE", nodeId: "gate1", detail: "Gate 1: 28 QR passes scanned in last 120s" },
    ],
    nextId: 103,
  };
}

/** People per minute the node's staff can serve. */
export function capacity(node: VenueNode): number {
  return node.staff * node.mu;
}

/** People per minute arriving right now, after live drift and active diversions. */
export function arrivalRate(state: Pick<OpsState, "nodes" | "diversions">, node: VenueNode): number {
  let rate = node.lambda * (1 + node.wobble);
  let incoming = 0;
  let outgoing = 0;
  for (const diversion of state.diversions) {
    if (diversion.fromId === node.id) outgoing += diversion.share;
    if (diversion.toId === node.id) {
      const source = state.nodes.find((n) => n.id === diversion.fromId);
      if (source) incoming += source.lambda * (1 + source.wobble) * diversion.share;
    }
  }
  rate = rate * (1 - Math.min(outgoing, 1)) + incoming;
  return rate;
}

/** Minutes the last person in the queue waits. */
export function waitMinutes(node: VenueNode): number {
  const served = capacity(node);
  return served <= 0 ? 0 : node.queue / served;
}

/** Estimated INR per minute lost when a food stall wait exceeds attendee patience. */
export function lostRevenuePerMin(node: VenueNode): number {
  if (node.kind !== "food") return 0;
  const wait = waitMinutes(node);
  if (wait <= BALK_WAIT_THRESHOLD_MIN) return 0;
  const balkFactor = clamp((wait - BALK_WAIT_THRESHOLD_MIN) / 10, 0.05, 0.55);
  return Math.round(node.lambda * balkFactor * AVG_ORDER_INR);
}

/** 0-100: half from how loaded the staff are, half from how long the wait is. */
export function stressIndex(state: Pick<OpsState, "nodes" | "diversions">, node: VenueNode): number {
  const served = capacity(node);
  const utilisation = served <= 0 ? 1.2 : arrivalRate(state, node) / served;
  const load = Math.min(utilisation, 1.2) * 50;
  const wait = Math.min(waitMinutes(node) / 15, 1) * 50;
  return Math.round(clamp(load + wait, 0, 100));
}

export function statusFor(stress: number): NodeStatus {
  if (stress > SURGE_ABOVE) return "critical";
  if (stress >= WARNING_FROM) return "warning";
  return "healthy";
}

export function formatClock(tick: number): string {
  const total = (START_SECONDS + tick * MINUTES_PER_TICK * 60) % 86400;
  const pad = (n: number) => String(Math.floor(n)).padStart(2, "0");
  return `${pad(total / 3600)}:${pad((total % 3600) / 60)}:${pad(total % 60)}`;
}

export function formatInr(value: number): string {
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}

/** Small seeded generator so a feed can be replayed. */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function divertPhrase(kind: NodeKind, target: string): string {
  const share = Math.round(DIVERT_SHARE * 100);
  if (kind === "food") return `push ${share}% off flash-voucher at ${target}`;
  if (kind === "gate") return `redirect ${share}% of QR entries to ${target}`;
  return `route ${share}% of walk-ins to ${target}`;
}

export function recommend(state: OpsState): Recommendation[] {
  const stress = new Map(state.nodes.map((node) => [node.id, stressIndex(state, node)]));
  const promised = new Map<string, number>();
  let pool = state.pool;
  const result: Recommendation[] = [];

  const surging = state.nodes
    .filter((node) => (stress.get(node.id) ?? 0) > SURGE_ABOVE && (state.snoozed[node.id] ?? 0) <= state.tick)
    .sort((a, b) => (stress.get(b.id) ?? 0) - (stress.get(a.id) ?? 0));

  for (const node of surging) {
    const needed = clamp(
      Math.ceil(arrivalRate(state, node) / (node.mu * TARGET_UTILISATION)) - node.staff,
      1,
      MAX_MOVE,
    );

    let donor: VenueNode | undefined;
    let spare = 0;
    for (const other of state.nodes) {
      if (other.id === node.id || (stress.get(other.id) ?? 100) > DONOR_MAX_STRESS) continue;
      const keep = Math.max(MIN_STAFF, Math.ceil(arrivalRate(state, other) / (other.mu * TARGET_UTILISATION)));
      const free = other.staff - (promised.get(other.id) ?? 0) - keep;
      if (free < 1) continue;
      if (!donor || (stress.get(other.id) ?? 0) < (stress.get(donor.id) ?? 0)) {
        donor = other;
        spare = free;
      }
    }

    let staff = 0;
    if (donor) {
      staff = Math.min(needed, spare, MAX_STAFF - node.staff);
      promised.set(donor.id, (promised.get(donor.id) ?? 0) + staff);
    } else if (pool > 0 && node.staff < MAX_STAFF) {
      staff = 1;
      pool -= 1;
    }
    if (staff < 1) donor = undefined;

    let divertTo: VenueNode | undefined;
    if (!state.diversions.some((d) => d.fromId === node.id)) {
      for (const other of state.nodes) {
        if (other.id === node.id || other.kind !== node.kind) continue;
        if ((stress.get(other.id) ?? 100) > DONOR_MAX_STRESS) continue;
        if (!divertTo || (stress.get(other.id) ?? 0) < (stress.get(divertTo.id) ?? 0)) divertTo = other;
      }
    }

    if (staff < 1 && !divertTo) continue;

    const parts: string[] = [];
    if (staff > 0) {
      parts.push(
        donor
          ? `Move ${staff} staff from ${donor.name}`
          : `Call in ${staff} volunteer from the standby pool`,
      );
    }
    if (divertTo) {
      const phrase = divertPhrase(node.kind, divertTo.name);
      parts.push(parts.length ? phrase : phrase.charAt(0).toUpperCase() + phrase.slice(1));
    }

    const value = stress.get(node.id) ?? 0;
    result.push({
      nodeId: node.id,
      stress: value,
      staff,
      donorId: donor ? donor.id : null,
      divertToId: divertTo ? divertTo.id : null,
      message: `Surge at ${node.name} (Stress ${value}). ${parts.join(" + ")}.`,
    });
  }
  return result;
}

function withLog(state: OpsState, level: LogLevel, message: string): OpsState {
  return {
    ...state,
    log: [{ id: state.nextId, tick: state.tick, level, message }, ...state.log].slice(0, LOG_LIMIT),
    nextId: state.nextId + 1,
  };
}

function withTelemetry(state: OpsState, source: TelemetrySource, nodeId: string, detail: string): OpsState {
  return {
    ...state,
    telemetry: [{ id: state.nextId, tick: state.tick, source, nodeId, detail }, ...state.telemetry].slice(
      0,
      TELEMETRY_LIMIT,
    ),
    nextId: state.nextId + 1,
  };
}

/** Direct operator drag-and-drop or map transfer between two nodes (or from standby pool). */
export function transferStaff(state: OpsState, fromId: string | null, toId: string, count = 1): OpsState {
  if (fromId === toId || count < 1) return state;
  const target = state.nodes.find((n) => n.id === toId);
  if (!target || target.staff >= MAX_STAFF) return state;

  if (fromId === null) {
    const moved = Math.min(count, state.pool, MAX_STAFF - target.staff);
    if (moved < 1) return state;
    const next: OpsState = {
      ...state,
      pool: state.pool - moved,
      nodes: state.nodes.map((n) => (n.id === toId ? { ...n, staff: n.staff + moved } : n)),
      transfers: [...state.transfers, { id: state.nextId, fromId: null, toId, staff: moved, tick: state.tick }],
      nextId: state.nextId + 1,
    };
    return withLog(next, "action", `Deployed ${moved} standby volunteer to ${target.name}.`);
  }

  const donor = state.nodes.find((n) => n.id === fromId);
  if (!donor || donor.staff <= MIN_STAFF) return state;
  const moved = Math.min(count, donor.staff - MIN_STAFF, MAX_STAFF - target.staff);
  if (moved < 1) return state;

  const next: OpsState = {
    ...state,
    nodes: state.nodes.map((n) => {
      if (n.id === fromId) return { ...n, staff: n.staff - moved };
      if (n.id === toId) return { ...n, staff: n.staff + moved };
      return n;
    }),
    transfers: [...state.transfers, { id: state.nextId, fromId, toId, staff: moved, tick: state.tick }],
    nextId: state.nextId + 1,
  };
  return withLog(next, "action", `Reallocated ${moved} staff: ${donor.name} -> ${target.name}.`);
}

/** Applies the current recommendation for a node: staff move at once, diversion starts. */
export function approve(state: OpsState, nodeId: string): OpsState {
  const rec = recommend(state).find((r) => r.nodeId === nodeId);
  const target = state.nodes.find((n) => n.id === nodeId);
  if (!rec || !target) return state;

  let next: OpsState = {
    ...state,
    nodes: state.nodes.map((node) => {
      if (node.id === nodeId) return { ...node, staff: node.staff + rec.staff };
      if (node.id === rec.donorId) return { ...node, staff: node.staff - rec.staff };
      return node;
    }),
    snoozed: { ...state.snoozed, [nodeId]: state.tick + APPROVE_SNOOZE },
  };
  if (rec.staff > 0) {
    next = {
      ...next,
      pool: rec.donorId ? next.pool : next.pool - rec.staff,
      transfers: [
        ...next.transfers,
        { id: next.nextId, fromId: rec.donorId, toId: nodeId, staff: rec.staff, tick: state.tick },
      ],
      nextId: next.nextId + 1,
    };
  }
  if (rec.divertToId) {
    next = {
      ...next,
      diversions: [
        ...next.diversions,
        { id: next.nextId, fromId: nodeId, toId: rec.divertToId, share: DIVERT_SHARE, ticksLeft: DIVERSION_TICKS },
      ],
      nextId: next.nextId + 1,
    };
  }
  const updated = next.nodes.find((n) => n.id === nodeId) ?? target;
  return withLog(
    next,
    "action",
    `Dispatched: ${rec.message.replace(/^Surge at .*?\)\. /, "")} ${target.name} wait now ${waitMinutes(updated).toFixed(1)} min.`,
  );
}

export function dismiss(state: OpsState, nodeId: string): OpsState {
  const target = state.nodes.find((n) => n.id === nodeId);
  if (!target) return state;
  return withLog(
    { ...state, snoozed: { ...state.snoozed, [nodeId]: state.tick + DISMISS_SNOOZE } },
    "info",
    `Recommendation for ${target.name} dismissed by operator.`,
  );
}

/** Manual +1 / -1 staff override on a node. */
export function adjustStaff(state: OpsState, nodeId: string, delta: number): OpsState {
  const target = state.nodes.find((n) => n.id === nodeId);
  if (!target) return state;
  const staff = clamp(target.staff + delta, MIN_STAFF, MAX_STAFF);
  if (staff === target.staff) return state;
  return withLog(
    { ...state, nodes: state.nodes.map((n) => (n.id === nodeId ? { ...n, staff } : n)) },
    "action",
    `Manual override: ${delta > 0 ? "+" : "-"}${Math.abs(staff - target.staff)} staff at ${target.name} (c = ${staff}).`,
  );
}

export function setLambda(state: OpsState, nodeId: string, value: number): OpsState {
  const lambda = clamp(value, 0, LAMBDA_MAX);
  return { ...state, nodes: state.nodes.map((n) => (n.id === nodeId ? { ...n, lambda } : n)) };
}

/** Attendee claims a live flash voucher, immediately shifting crowd flow toward the target stall. */
export function claimAttendeeVoucher(state: OpsState, diversionId: number): OpsState {
  const div = state.diversions.find((d) => d.id === diversionId);
  if (!div) return state;
  const source = state.nodes.find((n) => n.id === div.fromId);
  const target = state.nodes.find((n) => n.id === div.toId);
  if (!source || !target) return state;

  const next: OpsState = {
    ...state,
    nodes: state.nodes.map((n) => {
      if (n.id === source.id) return { ...n, queue: Math.max(0, n.queue - 3) };
      if (n.id === target.id) return { ...n, queue: n.queue + 2 };
      return n;
    }),
    revenue: state.revenue + AVG_ORDER_INR * (1 - div.share),
  };
  return withTelemetry(
    withLog(next, "info", `Attendee claimed QR pass: shifted from ${source.name} to ${target.name}.`),
    "QR-GATE",
    target.id,
    `Flash QR redeemed at ${target.name} (+₹${Math.round(AVG_ORDER_INR * (1 - div.share))})`,
  );
}

/** Field volunteer submits a zero-hardware crowd report from their phone. */
export function reportVolunteerSignal(
  state: OpsState,
  nodeId: string,
  signal: "overflow" | "scanner_lag" | "clear",
): OpsState {
  const node = state.nodes.find((n) => n.id === nodeId);
  if (!node) return state;

  let next = state;
  if (signal === "overflow") {
    next = {
      ...state,
      nodes: state.nodes.map((n) =>
        n.id === nodeId ? { ...n, queue: n.queue + 16, lambda: clamp(n.lambda + 3, 0, LAMBDA_MAX) } : n,
      ),
    };
    next = withTelemetry(next, "VOL-APP", nodeId, `Volunteer alert: ${node.name} queue past 50m marker`);
    return withLog(next, "warn", `Volunteer field alert: Queue overflow reported at ${node.name}.`);
  }

  if (signal === "scanner_lag") {
    next = {
      ...state,
      nodes: state.nodes.map((n) => (n.id === nodeId ? { ...n, mu: Math.max(0.5, Number((n.mu * 0.75).toFixed(2))) } : n)),
    };
    next = withTelemetry(next, "VOL-APP", nodeId, `Volunteer alert: QR/UPI terminal lag at ${node.name}`);
    return withLog(next, "warn", `Volunteer alert: Service throughput dropped at ${node.name}.`);
  }

  next = {
    ...state,
    nodes: state.nodes.map((n) => (n.id === nodeId ? { ...n, queue: Math.max(0, n.queue - 8) } : n)),
  };
  next = withTelemetry(next, "VOL-APP", nodeId, `Volunteer cleared bottleneck at ${node.name}`);
  return withLog(next, "info", `Volunteer reported lane moving smoothly at ${node.name}.`);
}

/** Injects a live stress-test scenario from the Chaos Simulator dock. */
export function triggerChaosScenario(state: OpsState, scenario: ChaosScenario): OpsState {
  if (scenario === "gate_rush") {
    const next: OpsState = {
      ...state,
      nodes: state.nodes.map((n) => (n.id === "gate1" ? { ...n, lambda: 23, queue: n.queue + 42 } : n)),
    };
    return withTelemetry(
      withLog(next, "critical", "CHAOS SIM: Main North Gate arrival surge (+300 attendees incoming)."),
      "QR-GATE",
      "gate1",
      "Gate 1 burst: 68 QR scans/min detected",
    );
  }

  if (scenario === "lunch_surge") {
    const next: OpsState = {
      ...state,
      nodes: state.nodes.map((n) => {
        if (n.id === "biryani") return { ...n, lambda: 15, queue: n.queue + 28 };
        if (n.id === "chai") return { ...n, lambda: 13, queue: n.queue + 22 };
        return n;
      }),
    };
    return withTelemetry(
      withLog(next, "critical", "CHAOS SIM: Peak lunch rush across Biryani & Chai stalls."),
      "UPI-POS",
      "biryani",
      "Food Court UPI spike: 54 orders/min",
    );
  }

  if (scenario === "rain_shelter") {
    const next: OpsState = {
      ...state,
      nodes: state.nodes.map((n) => {
        if (n.id === "help") return { ...n, lambda: 9, queue: n.queue + 24 };
        if (n.id === "chai") return { ...n, lambda: 12, queue: n.queue + 18 };
        return n;
      }),
    };
    return withTelemetry(
      withLog(next, "critical", "CHAOS SIM: Sudden rain shower — crowd converging on covered Help Desk & Chai Hub."),
      "VOL-APP",
      "help",
      "Rain shelter surge at Central Help Desk",
    );
  }

  const next: OpsState = {
    ...state,
    nodes: state.nodes.map((n) =>
      n.kind === "food" ? { ...n, mu: Math.max(0.6, Number((n.mu * 0.65).toFixed(2))), queue: n.queue + 12 } : n,
    ),
  };
  return withTelemetry(
    withLog(next, "warn", "CHAOS SIM: UPI gateway latency — food stall checkout speed dropped by 35%."),
    "UPI-POS",
    "coffee",
    "UPI network lag: avg checkout +28s",
  );
}

/** Advances the feed by one reading (half a venue minute). */
export function step(state: OpsState, rng: () => number): OpsState {
  const tick = state.tick + 1;
  const drifted = state.nodes.map((node) => ({
    ...node,
    wobble: clamp(node.wobble + (rng() - 0.5) * 0.06, -0.15, 0.15),
  }));
  const flow = { nodes: drifted, diversions: state.diversions };

  let attendance = state.attendance;
  let stepLost = 0;
  const nodes = drifted.map((node) => {
    const rate = arrivalRate(flow, node);
    const arrivals = rate * MINUTES_PER_TICK * (1 + (rng() - 0.5) * 0.6);
    const served = Math.min(node.queue + arrivals, capacity(node) * MINUTES_PER_TICK);
    let queue = node.queue + arrivals - served;
    const utilisation = capacity(node) > 0 ? rate / capacity(node) : 1;
    if (utilisation < 1) {
      const resting = Math.min((utilisation * utilisation) / (1 - utilisation), 15);
      queue = Math.max(queue, resting * (0.5 + rng()));
    }
    if (node.kind === "gate") attendance += served;
    const updatedNode = { ...node, queue };
    stepLost += lostRevenuePerMin(updatedNode) * MINUTES_PER_TICK;
    return updatedNode;
  });

  let revenue = state.revenue;
  const diversions: Diversion[] = [];
  const ended: string[] = [];
  for (const diversion of state.diversions) {
    const source = nodes.find((n) => n.id === diversion.fromId);
    const target = nodes.find((n) => n.id === diversion.toId);
    if (source && source.kind === "food") {
      const diverted = source.lambda * (1 + source.wobble) * diversion.share * MINUTES_PER_TICK;
      revenue += diverted * AVG_ORDER_INR * (1 - DIVERT_SHARE);
    }
    if (diversion.ticksLeft > 1) {
      diversions.push({ ...diversion, ticksLeft: diversion.ticksLeft - 1 });
    } else if (source && target) {
      ended.push(
        source.kind === "food"
          ? `Flash voucher at ${target.name} ended.`
          : `Redirect from ${source.name} to ${target.name} ended.`,
      );
    }
  }

  let next: OpsState = {
    ...state,
    tick,
    nodes,
    diversions,
    attendance,
    revenue,
    revenueLost: state.revenueLost + stepLost,
  };
  for (const message of ended) next = withLog(next, "info", message);

  if (tick % 3 === 0) {
    const busiest = [...nodes].sort((a, b) => stressIndex(next, b) - stressIndex(next, a))[0];
    if (busiest) {
      const src: TelemetrySource =
        busiest.kind === "gate" ? "QR-GATE" : busiest.kind === "food" ? "UPI-POS" : "VOL-APP";
      const detail =
        src === "QR-GATE"
          ? `${busiest.name}: ${Math.round(arrivalRate(next, busiest))} QR scans/min`
          : src === "UPI-POS"
            ? `${busiest.name}: ${Math.round(capacity(busiest))} UPI checkouts/min`
            : `${busiest.name}: ${Math.round(busiest.queue)} people in queue`;
      next = withTelemetry(next, src, busiest.id, detail);
    }
  }

  for (const node of nodes) {
    const previous = state.nodes.find((n) => n.id === node.id);
    if (!previous) continue;
    const before = statusFor(stressIndex(state, previous));
    const value = stressIndex(next, node);
    const after = statusFor(value);
    if (after === before) continue;
    if (after === "critical") next = withLog(next, "critical", `Surge detected at ${node.name} (Stress ${value}).`);
    else if (before === "critical") next = withLog(next, "info", `${node.name} recovered to Stress ${value}.`);
    else if (after === "warning") next = withLog(next, "warn", `${node.name} is building up (Stress ${value}).`);
  }
  return next;
}

export interface Kpis {
  attendance: number;
  avgWait: number;
  reallocations: number;
  revenue: number;
  revenueLost: number;
  burnRatePerMin: number;
}

export function kpis(state: OpsState): Kpis {
  const queued = state.nodes.reduce((sum, node) => sum + node.queue, 0);
  const weighted = state.nodes.reduce((sum, node) => sum + node.queue * waitMinutes(node), 0);
  const burnRatePerMin = state.nodes.reduce((sum, node) => sum + lostRevenuePerMin(node), 0);
  return {
    attendance: Math.round(state.attendance),
    avgWait: queued > 0 ? weighted / queued : 0,
    reallocations: state.transfers.reduce((sum, transfer) => sum + transfer.staff, 0),
    revenue: state.revenue,
    revenueLost: state.revenueLost,
    burnRatePerMin,
  };
}

/** Generates a downloadable post-event CSV audit summary. */
export function exportOpsCsv(state: OpsState): string {
  const header = "Node ID,Zone Name,Type,Active Staff,Queue Length,Wait (mins),Stress Index,Revenue Burn (INR/min)";
  const rows = state.nodes.map((n) =>
    [
      n.id,
      `"${n.name}"`,
      n.kind,
      n.staff,
      Math.round(n.queue),
      waitMinutes(n).toFixed(1),
      stressIndex(state, n),
      lostRevenuePerMin(n),
    ].join(","),
  );
  return [header, ...rows].join("\n");
}