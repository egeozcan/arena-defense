import { EqualStencilFunc, type Material, type Mesh, type Vector3 } from 'three';

/** The current roster fits in the stencil. Lifetime purchase ids can wrap onto
 * one another after sales. Zero belongs to the rest of the scene. */
export const markOf = (fleet: readonly { id: number }[], id: number) =>
  1 + fleet.findIndex((v) => v.id === id);
/** Vehicles are drawn after the rest of the solid scene, so that their marks stay. */
export const FLEET_ORDER = 0.9;

/** Keeps a see-through mesh off the vehicles, wherever these are marked: it is drawn later. */
export function clearOfVehicles(mesh: Mesh) {
  const material = mesh.material as Material;
  const { stencilWrite, stencilRef, stencilFunc } = material;
  material.stencilWrite = true;
  material.stencilRef = 0;
  material.stencilFunc = EqualStencilFunc;
  return () => {
    Object.assign(material, { stencilWrite, stencilRef, stencilFunc });
  };
}

const CELL = 1.5;
const COLUMNS = 128; // Cells wrap round, which is harmless: distances are measured anyway.
const REACH = 1.9; // Metres on the screen within which two balloons crowd each other.
const APART = 0.8; // How near two of the front row may come, as a share of their widths.
const LOYALTY = 0.7; // Metres a newcomer has to be nearer to take the place of one in front.

/**
 * How crowded every balloon is on the screen, which is what makes it hard to read. The
 * camera's axes stay fixed in the overview, so distances are taken in metres.
 */
export class Crowd {
  /** Balloons around this one, by nearness: 0 alone, some 6 in the thick of a gate. */
  readonly near: Float32Array;
  /** How much of this balloon others cover, summed: 0 at the front of the pile. */
  readonly under: Float32Array;
  /**
   * 1 for the front row: whole, and hardly overlapped by another of its kind. All others make
   * up the mass behind it.
   */
  readonly front: Uint8Array;
  /** Offset for sorting the front row within the transparent batch, in metres. */
  readonly lift: Float32Array;
  private readonly at: Float32Array;
  private readonly next: Int32Array;
  private readonly order: number[] = [];
  private readonly cells = new Int32Array(COLUMNS * COLUMNS).fill(-1);
  private readonly usedCells: Int32Array;
  private usedCount = 0;
  private count = 0;
  private widest = 0;

  constructor(private readonly limit: number) {
    this.near = new Float32Array(limit);
    this.under = new Float32Array(limit);
    this.front = new Uint8Array(limit);
    this.lift = new Float32Array(limit);
    this.at = new Float32Array(limit * 6);
    this.next = new Int32Array(limit);
    this.usedCells = new Int32Array(limit);
  }

  begin() {
    this.count = 0;
    this.widest = 0;
    const { cells, usedCells, usedCount } = this;
    for (let i = 0; i < usedCount; i++) cells[usedCells[i]] = -1;
    this.usedCount = 0;
  }

  /**
   * `right`, `up` and `toward` are the camera's axes; `flying` keeps a layer of its own.
   * `rank` is 1 for a balloon that was in front already, more for one that has to be, and -1
   * for one that never can be.
   */
  add(
    x: number,
    y: number,
    z: number,
    radius: number,
    flying: boolean,
    right: Vector3,
    up: Vector3,
    toward: Vector3,
    rank = 0,
  ) {
    if (this.count >= this.limit) return;
    const i = this.count++,
      at = this.at;
    at[i * 6] = x * right.x + y * right.y + z * right.z;
    at[i * 6 + 1] = x * up.x + y * up.y + z * up.z;
    at[i * 6 + 2] = x * toward.x + y * toward.y + z * toward.z;
    at[i * 6 + 3] = radius;
    this.widest = Math.max(this.widest, radius);
    at[i * 6 + 4] = flying ? 1 : 0;
    at[i * 6 + 5] = rank;
    const cell = this.cell(at[i * 6], at[i * 6 + 1]);
    if (this.cells[cell] === -1) this.usedCells[this.usedCount++] = cell;
    this.next[i] = this.cells[cell];
    this.cells[cell] = i;
  }

  private cell(u: number, v: number, du = 0, dv = 0) {
    const i = (Math.floor(u / CELL) + du) & (COLUMNS - 1),
      j = (Math.floor(v / CELL) + dv) & (COLUMNS - 1);
    return i + j * COLUMNS;
  }

  measure() {
    const { at, near, under, next, cells } = this;
    const reachSq = REACH * REACH;
    for (let i = 0; i < this.count; i++) {
      const u = at[i * 6],
        v = at[i * 6 + 1],
        w = at[i * 6 + 2],
        r = at[i * 6 + 3],
        flying = at[i * 6 + 4];
      let company = 0,
        covered = 0;
      const span = Math.ceil(Math.max(REACH, r + this.widest) / CELL);
      const cu = Math.floor(u / CELL),
        cv = Math.floor(v / CELL);
      for (let dv = -span; dv <= span; dv++) {
        const row = ((cv + dv) & (COLUMNS - 1)) * COLUMNS;
        for (let du = -span; du <= span; du++)
          for (let j = cells[((cu + du) & (COLUMNS - 1)) + row]; j >= 0; j = next[j]) {
            if (j === i) continue;
            const dx = at[j * 6] - u,
              dy = at[j * 6 + 1] - v;
            const d2 = dx * dx + dy * dy;
            const touch = r + at[j * 6 + 3];
            const touchSq = touch * touch;
            if (d2 >= reachSq && d2 >= touchSq) continue;
            const d = Math.sqrt(d2);
            if (d < REACH && at[j * 6 + 4] === flying) company += 1 - d / REACH;
            if (at[j * 6 + 2] > w && d < touch) covered += 1 - d / touch;
          }
      }
      near[i] = company;
      under[i] = covered;
    }
  }

  /** Picks the front row, from the nearest balloon to the furthest. Needs `measure` first. */
  line() {
    const { at, front, lift, next, cells, order } = this;
    order.length = this.count;
    for (let i = 0; i < this.count; i++) order[i] = i;
    const nearness = (i: number) => at[i * 6 + 2] + Math.max(0, at[i * 6 + 5]) * LOYALTY;
    order.sort((a, b) => nearness(b) - nearness(a));
    front.fill(0);
    for (let oi = 0; oi < this.count; oi++) {
      const i = order[oi];
      let free = at[i * 6 + 5] >= 0;
      if (free) {
        const u = at[i * 6],
          v = at[i * 6 + 1],
          r = at[i * 6 + 3];
        const span = Math.ceil(((r + this.widest) * APART) / CELL);
        const cu = Math.floor(u / CELL),
          cv = Math.floor(v / CELL);
        outer: for (let dv = -span; dv <= span; dv++) {
          const row = ((cv + dv) & (COLUMNS - 1)) * COLUMNS;
          for (let du = -span; du <= span; du++)
            for (let j = cells[((cu + du) & (COLUMNS - 1)) + row]; j >= 0; j = next[j]) {
              if (j === i || !front[j]) continue;
              const dx = at[j * 6] - u,
                dy = at[j * 6 + 1] - v;
              const lim = (r + at[j * 6 + 3]) * APART;
              if (dx * dx + dy * dy < lim * lim) {
                free = false;
                break outer;
              }
            }
        }
      }
      front[i] = +free;
    }
    for (let oi = 0; oi < this.count; oi++) {
      const i = order[oi];
      lift[i] = 0;
      if (!front[i]) continue;
      const u = at[i * 6],
        v = at[i * 6 + 1],
        w = at[i * 6 + 2],
        r = at[i * 6 + 3];
      const span = Math.ceil(((r + this.widest) * 1.4) / CELL);
      const cu = Math.floor(u / CELL),
        cv = Math.floor(v / CELL);
      for (let dv = -span; dv <= span; dv++) {
        const row = ((cv + dv) & (COLUMNS - 1)) * COLUMNS;
        for (let du = -span; du <= span; du++)
          for (let j = cells[((cu + du) & (COLUMNS - 1)) + row]; j >= 0; j = next[j]) {
            if (j === i || front[j]) continue;
            const nearer = at[j * 6 + 2] - w;
            if (nearer <= 0) continue;
            const dx = at[j * 6] - u,
              dy = at[j * 6 + 1] - v;
            const lim = (r + at[j * 6 + 3]) * 1.4;
            if (dx * dx + dy * dy < lim * lim) lift[i] = Math.max(lift[i], nearer + 0.1);
          }
      }
    }
  }
}

/** Draws a mesh of loose bits under the balloons that are still alive, and off the vehicles. */
export function underBalloons(mesh: Mesh) {
  const restore = clearOfVehicles(mesh);
  const material = mesh.material as Material;
  const { depthWrite } = material,
    { renderOrder } = mesh;
  material.depthWrite = false;
  mesh.renderOrder = FLEET_ORDER + 0.5;
  return () => {
    restore();
    material.depthWrite = depthWrite;
    mesh.renderOrder = renderOrder;
  };
}

/** What one pop may spend: the leading burst of its area, a supporting one, or crumbs. */
export const LEAD = 0,
  SUPPORT = 1,
  CRUMBS = 2;
interface Beat {
  key: number;
  tick: number;
  x: number;
  z: number;
  level: number;
  /** Scraps it threw, and when the last of them has gone. */
  scraps: number;
  until: number;
}
interface Spend {
  scraps: number;
  /** Seconds. */
  life: number;
}

/**
 * Gives every pop its place in the picture, once, from the pops just before it. In a
 * quiet fight each one leads; in a crowd one burst at a time does and the rest support. With
 * a budget it also deals out the scraps, never more than `cap` alive in one area.
 */
export class PopRanks {
  private beats: Beat[] = [];
  private readonly known = new Map<number, Beat>();
  private newest = -1;

  constructor(
    private readonly window = 16,
    private readonly near = 2.8,
    private readonly wide = 11,
    private readonly budget: { cap: number; spend: readonly Spend[] } = { cap: 0, spend: [] },
  ) {}

  /** Takes in what is new in the list, which runs from old to new. */
  update<T extends { tick: number }>(
    list: readonly T[],
    now: number,
    keyOf: (item: T) => number,
    read: (item: T) => { x: number; z: number; grand: boolean },
  ) {
    if (now < this.newest) {
      this.beats.length = 0;
      this.known.clear();
      this.newest = -1;
    }
    this.newest = now;
    for (const item of list) {
      const key = keyOf(item);
      if (this.known.has(key)) continue;
      const { x, z, grand } = read(item);
      let close = 0,
        around = 0,
        led = false,
        live = 0;
      for (const b of this.beats) {
        const d = Math.hypot(b.x - x, b.z - z);
        if (d < this.wide && b.until > item.tick) live += b.scraps;
        if (item.tick - b.tick > this.window) continue;
        if (d < this.near) close++;
        if (d < this.wide) {
          around++;
          led ||= b.level === LEAD && item.tick - b.tick < this.window * 0.75;
        }
      }
      const level =
        !led || around < 2 || (grand && around < 6) ? LEAD : close < 2 ? SUPPORT : CRUMBS;
      const { cap, spend } = this.budget,
        { scraps, life } = spend[level] ?? { scraps: 0, life: 0 };
      const beat = {
        key,
        tick: item.tick,
        x,
        z,
        level,
        scraps: Math.min(scraps, Math.max(0, cap - live)),
        until: item.tick + life * 60,
      };
      this.known.set(key, beat);
      this.beats.push(beat);
    }
    if (this.beats.length > 64 && now - this.beats[0].tick > 90) {
      for (const b of this.beats) if (now - b.tick > 80) this.known.delete(b.key);
      this.beats = this.beats.filter((b) => now - b.tick <= 80);
    }
  }

  level(key: number) {
    return this.known.get(key)?.level ?? LEAD;
  }

  scraps(key: number) {
    return this.known.get(key)?.scraps ?? 0;
  }
}
