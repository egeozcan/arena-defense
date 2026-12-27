import {
  balloonHeightRange,
  BALLOONS,
  MODES,
  waveFor,
  type BalloonKind,
  type Spawn,
} from '../sim/data';
import {
  conditionDriftScale,
  contractDriftScale,
  crosswindPeak,
  roundPlan,
} from '../sim/strategy';
import type { SimView } from '../ui/sim-client';

/** Elevation of the overview camera, which stands 30 up and 35 out. */
export const ELEVATION = Math.atan2(30, 35);
export const MAX_ZOOM = 1.65;
// A fight all over the arena, with high-flyers in the far corner, may need a step back.
const MIN_ZOOM = 0.85;
const MARGIN = 0.7; // Metres kept clear around the action.
const AIR = 2; // Metres of play it likes to have on top of that.
/** Seconds of drift that a new framing already leaves room for. */
export const AHEAD = 5;
const PATIENCE = 3; // Seconds a better framing has to last before the camera moves.
const REST_TIME = 3.5; // Seconds it stands still after a move, unless something gets lost.
const SLACK = 0.3; // Metres that may slip under a panel until then.
const EDGE = 8; // Pixels between the action and the edge of the screen.

interface Framing {
  zoom: number;
  right: number;
  up: number;
}
const REST: Framing = { zoom: 1, right: 0, up: 0 };
/** A part of the screen under the interface, hanging from its top or standing on its bottom. */
export interface ClearZone {
  edge: 'top' | 'bottom';
  align: 'left' | 'center' | 'right';
  /** In CSS pixels. `depth` may be infinite, for a column over the whole height. */
  width: number;
  depth: number;
}
/** Where the picture lands on the screen, in CSS pixels, and what it has to stay clear of. */
export interface Stage {
  width: number;
  height: number;
  /** Where the middle of the free area is. */
  x: number;
  y: number;
  /** Pixels per metre with no lean. */
  scale: number;
  /** Metres by which the arena's floor stands below the middle of the free area. */
  sink: number;
  /** The player's own pan, in metres. */
  right: number;
  up: number;
  /** Half of what the whole arena takes up on the screen, in metres. */
  arenaWidth: number;
  arenaHeight: number;
  zones: ClearZone[];
}

const BIN = 0.5; // Metres.
const BINS = 320;
/**
 * The outline of everything the player has to see, in metres to the right of and above the
 * arena's centre: for each strip of the screen how high and how low it goes. Balloons in one
 * corner may then sit beside a panel that a box round all of them would run into.
 */
export class Action {
  readonly top = new Float32Array(BINS);
  readonly bottom = new Float32Array(BINS);
  from = BINS;
  to = -1;

  clear() {
    this.top.fill(-Infinity);
    this.bottom.fill(Infinity);
    this.from = BINS;
    this.to = -1;
    return this;
  }
  add(right: number, up: number, half: number, above: number, below = above) {
    const bin = (u: number) => Math.min(BINS - 1, Math.max(0, Math.floor(u / BIN + BINS / 2)));
    const [from, to] = [bin(right - half), bin(right + half)];
    for (let i = from; i <= to; i++) {
      this.top[i] = Math.max(this.top[i], up + above);
      this.bottom[i] = Math.min(this.bottom[i], up - below);
    }
    this.from = Math.min(this.from, from);
    this.to = Math.max(this.to, to);
    return this;
  }
  get empty() {
    return this.to < this.from;
  }
  get left() {
    return (this.from - BINS / 2) * BIN;
  }
  get right() {
    return (this.to + 1 - BINS / 2) * BIN;
  }
  get middle() {
    let [high, low] = [-Infinity, Infinity];
    for (let i = this.from; i <= this.to; i++) {
      high = Math.max(high, this.top[i]);
      low = Math.min(low, this.bottom[i]);
    }
    return (high + low) / 2;
  }
}

/** Metres a balloon is drawn round its centre, its crate included. */
const drawn = (kind: BalloonKind) => BALLOONS[kind].radius * 1.8 + 0.1;
const hanging = (kind: BalloonKind) => (kind === 'carrier' ? 1.9 : 0);
let coming: { sim: SimView; wave: Spawn[] } | null = null;

/**
 * Everything the player may need to see: every balloon, every vehicle, recent pops and the
 * parts of the gates that balloons still come through. False when nothing goes on. With
 * `ahead` it also holds where the balloons will have drifted in so many seconds.
 */
export function findAction(sim: SimView, angle: number, out: Action, ahead = 0) {
  out.clear();
  if (!sim.balloons.length && !sim.pending) return false;
  const { arena } = sim;
  const [cx, cz] = [arena.width / 2, arena.depth / 2];
  const [s, c] = [Math.sin(angle), Math.cos(angle)];
  const [rise, lie] = [Math.cos(ELEVATION), Math.sin(ELEVATION)];
  const add = (x: number, y: number, z: number, half: number, above = half, below = half) =>
    out.add(
      (x - cx) * c - (z - cz) * s,
      y * rise - ((x - cx) * s + (z - cz) * c) * lie,
      half,
      above,
      below,
    );
  const plan = roundPlan(sim.run);
  const driftMult =
    MODES[sim.run.mode].drift *
    conditionDriftScale(sim.run.mode, plan.archetype, plan.conditions) *
    contractDriftScale(sim.run.mode, sim.run.contract);
  const windPeak = plan.conditions.includes('crosswind')
    ? crosswindPeak(sim.run.mode) * plan.windDir
    : 0;
  for (const b of sim.balloons) {
    const r = drawn(b.kind);
    add(b.x, b.y, b.z, r, r + 0.2, r + hanging(b.kind));
    if (!ahead) continue;
    const way = BALLOONS[b.kind].speed * driftMult * ahead;
    const windShift =
      windPeak *
      (b.kind === 'high' ? 1.2 : b.armor || b.kind === 'armored' ? 0.55 : 1) *
      ahead *
      0.6;
    const inside = (at: number, size: number) => Math.min(size - 1, Math.max(1, at));
    add(
      inside(b.x + b.dx * way + windShift, arena.width),
      b.y,
      inside(b.z + b.dz * way, arena.depth),
      r,
    );
  }
  // A crane holds its boom high above itself.
  for (const v of sim.vehicles) add(v.x, 1, v.z, 2.3, v.kind === 'crane' ? 6.2 : 2.6, 2);
  for (let i = sim.events.length - 1; i >= 0; i--) {
    const e = sim.events[i];
    if (sim.effectTick - e.tick > 75) break;
    add(e.x, e.y, e.z, 1);
  }
  if (sim.pending) {
    if (coming?.sim !== sim)
      coming = { sim, wave: waveFor(sim.run.round, sim.run.seed, sim.run.mode, sim.run.contract) };
    for (const s of coming.wave.slice(-sim.pending)) {
      const [low, high] = balloonHeightRange(
          s.kind,
          sim.run.round,
          arena,
          plan.conditions,
          sim.run.mode,
        ),
        r = drawn(s.kind);
      const lanes = s.lane === undefined ? [2, arena.depth - 2] : [s.lane * arena.depth];
      for (const gate of s.gate === undefined ? [0, 1] : [s.gate])
        for (const z of lanes) {
          const x = gate === 0 ? 1.8 : arena.width - 1.8;
          add(x, low, z, r, r, r + hanging(s.kind));
          add(x, high, z, r);
        }
    }
  }
  return true;
}

/**
 * The heights the camera may take so that all of the action clears every panel, or null. With
 * the zoom and the way to the side given, every strip of the picture sets one limit each way.
 */
export function clearHeights(
  action: Action,
  stage: Stage,
  zoom: number,
  right: number,
  margin: number,
): [number, number] | null {
  const scale = stage.scale * zoom,
    centre = stage.width / 2;
  let low = -Infinity,
    high = Infinity;
  for (let i = action.from; i <= action.to; i++) {
    if (action.top[i] === -Infinity) continue;
    const at = stage.x + scale * ((i - BINS / 2) * BIN - right - stage.right);
    const [x0, x1] = [at - margin * scale, at + (BIN + margin) * scale];
    if (x0 < EDGE || x1 > stage.width - EDGE) return null;
    let above = EDGE,
      below = EDGE;
    for (const { edge, align, width, depth } of stage.zones) {
      const start =
        align === 'left' ? 0 : align === 'right' ? stage.width - width : centre - width / 2;
      if (x1 < start || x0 > start + width) continue;
      if (edge === 'top') above = Math.max(above, depth);
      else below = Math.max(below, depth);
    }
    if (above + below >= stage.height) return null;
    // Where the arena's centre is on the screen, before the camera moves up or down.
    const floor = stage.y + scale * (stage.sink + stage.up);
    low = Math.max(low, action.top[i] + margin + (above - floor) / scale);
    high = Math.min(high, action.bottom[i] - margin + (stage.height - below - floor) / scale);
    if (low > high) return null;
  }
  return [low, high];
}

/**
 * Metres of arena beyond one side of the picture while as much empty land shows on the other. The
 * free area reaches `half` metres either way of its middle.
 */
export const lopsided = (right: number, arena: number, half: number) =>
  Math.max(0, Math.abs(right) - Math.abs(arena - half));

/** A value drawn to its goal by a critically damped spring, exact at any frame rate. */
class Damped {
  speed = 0;
  constructor(public value: number) {}
  step(goal: number, rate: number, dt: number) {
    const away = this.value - goal,
      push = (this.speed + rate * away) * dt,
      decay = Math.exp(-rate * dt);
    this.value = goal + (away + push) * decay;
    this.speed = (this.speed - rate * push) * decay;
  }
}

/**
 * Leans the overview toward the fight. It settles on one framing and keeps it: only
 * action leaving the picture, or a clearly better view that lasts, makes it move again.
 */
export class FollowCamera {
  readonly zoom = new Damped(1);
  readonly right = new Damped(0);
  readonly up = new Damped(0);
  /** Set once the player pans or zooms; the view then stays put until the wave ends. */
  held = false;
  private goal = REST;
  private better = 0;
  private still = 0;
  private hurried = false;

  hold() {
    this.held = true;
    this.goal = { zoom: this.zoom.value, right: this.right.value, up: this.up.value };
    this.zoom.speed = this.right.speed = this.up.speed = 0;
  }

  release() {
    this.held = false;
    this.goal = REST;
    this.better = 0;
  }

  /**
   * A close framing that keeps all of the action clear of the interface. Of two about equally
   * close ones it takes that which is nearer to what the camera shows already.
   */
  private frame(action: Action, stage: Stage, cap = MAX_ZOOM, near = Infinity): Framing | null {
    const { goal } = this;
    // From rest any way is as good as another, and a good one now saves a long one later.
    const pull = goal === REST ? 0.1 : 1;
    const centre = (action.left + action.right) / 2,
      { middle } = action;
    let best: Framing | null = null,
      cost = Infinity,
      closest = 0;
    for (
      let zoom = Math.max(cap, MIN_ZOOM);
      zoom >= Math.max(MIN_ZOOM, closest - 0.16);
      zoom -= 0.025
    ) {
      const scale = stage.scale * zoom;
      const play = stage.width / scale - (action.right - action.left) - MARGIN * 2;
      if (play < 0) continue;
      // Never lean so far that empty land takes the place of arena.
      const lean = (wanted: number, arena: number, half: number) => {
        const limit = Math.max(0, arena + 2 - half / scale);
        return Math.max(-limit, Math.min(limit, wanted));
      };
      const wanted = lean(centre, stage.arenaWidth, Math.min(stage.x, stage.width - stage.x)),
        level = lean(middle, stage.arenaHeight, stage.height / 2);
      for (let aside = -play; aside <= play; aside += Math.max(0.8, play / 40)) {
        const right = wanted + aside;
        if (Math.abs(right - goal.right) > near) continue;
        const heights = clearHeights(action, stage, zoom, right, MARGIN);
        if (!heights) continue;
        closest ||= zoom;
        // Room to spare on every side, or the next step of a balloon moves the camera again.
        const spare = Math.min(AIR, (heights[1] - heights[0]) / 2);
        const up = Math.max(heights[0] + spare, Math.min(heights[1] - spare, level));
        const sides = [-1, 1].filter(
          (side) => !clearHeights(action, stage, zoom, right + side * AIR, MARGIN),
        ).length;
        const half = Math.min(stage.x, stage.width - stage.x) / scale;
        const price =
          lopsided(right, stage.arenaWidth, half) * 8 +
          (closest - zoom) * 300 +
          (AIR - spare) * 8 +
          sides * 8 +
          Math.abs(aside) * 1.5 +
          Math.abs(up - level) * 0.8 +
          Math.hypot(right - goal.right, up - goal.up) * pull;
        if (price < cost) [cost, best] = [price, { zoom, right, up }];
      }
    }
    return best;
  }

  /** Whether the way there leads past the panels too, and not under one. */
  private open(action: Action, stage: Stage, to: Framing) {
    return [0.25, 0.5, 0.75].every((t) => {
      const at = (key: keyof Framing) => this[key].value + (to[key] - this[key].value) * t;
      const heights = clearHeights(action, stage, at('zoom'), at('right'), 0);
      return heights !== null && at('up') >= heights[0] && at('up') <= heights[1];
    });
  }

  /**
   * Takes a fresh look at the action, `since` seconds after the last one. `soon` also holds
   * where everything is heading; a new framing leaves room for that, so that it lasts.
   */
  look(action: Action | null, stage: Stage, since: number, soon = action) {
    if (this.held) return;
    const { goal } = this;
    this.still += since;
    const busy = action !== null && !action.empty;
    let next = (busy && ((soon && this.frame(soon, stage)) || this.frame(action, stage))) || REST;
    const heights =
      busy &&
      clearHeights(action, stage, goal.zoom, goal.right, this.still < REST_TIME ? -SLACK : 0);
    const lost = busy && (!heights || goal.up < heights[0] || goal.up > heights[1]);
    const away = Math.hypot(next.right - goal.right, next.up - goal.up);
    const half = stage.width / 2 / (stage.scale * goal.zoom);
    const tempting = busy ? next.zoom > goal.zoom + 0.12 || away > half * 0.4 : goal !== REST;
    this.better = tempting ? this.better + since : 0;
    if (!lost && this.better < PATIENCE) return;
    // Something nicer is not worth it if half the fight ducks under a panel on the way.
    if (!lost && busy && next.zoom < goal.zoom + 0.3 && !this.open(action, stage, next)) return;
    if (lost) {
      // The far side of a panel may be closer, but then the fight ducks under it on the way.
      if (goal !== REST && !this.open(action, stage, next)) {
        const here = this.frame(action, stage, next.zoom, 12);
        if (here && here.zoom > next.zoom - 0.25) next = here;
      }
    }
    this.hurried = lost;
    this.better = 0;
    this.still = 0;
    this.goal = next;
  }

  step(dt: number) {
    const rate = this.hurried ? 3.4 : 1.7;
    this.zoom.step(this.goal.zoom, rate, dt);
    this.right.step(this.goal.right, rate, dt);
    this.up.step(this.goal.up, rate, dt);
  }
}
