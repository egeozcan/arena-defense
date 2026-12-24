import type { PopEvent, SimVehicle } from '../sim/engine';

/** A stretch that a vehicle has just driven: its middle, heading and half its length. */
export interface Tread {
  x: number;
  z: number;
  heading: number;
  half: number;
  tick: number;
  /** Between the middles of the two lanes, and how wide each of them is. */
  gauge: number;
  width: number;
}
/** A scrap of rubber that has come to rest. */
export interface Scrap {
  x: number;
  z: number;
  turn: number;
  size: number;
  color: string;
  tick: number;
}

/** Powder from inside a balloon, where it came down. */
export interface Stain {
  x: number;
  z: number;
  size: number;
  color: string;
  tick: number;
}

export const TREAD_TICKS = 900,
  SCRAP_TICKS = 720,
  STAIN_TICKS = 540;
/** Ticks before a scrap lies still: until then the pop itself throws it about. */
export const LANDING = 30;
const TREADS = 420,
  SCRAPS = 300,
  STAINS = 60;
const STEP = 0.6; // Metres of ground to a stretch.
const JUMP = 3; // Further than this and it was not driven.
const CRAWLERS = new Set(['excavator', 'crane', 'bulldozer']);

const scatter = (seed: number) => {
  const s = Math.sin(seed * 91.7) * 9613.31;
  return s - Math.floor(s);
};

/**
 * What a round leaves lying on the floor for a while: tyre marks, torn balloons and their powder. It only
 * follows what the simulation reports, and never tells it anything.
 */
export class Traces {
  readonly treads: Tread[] = [];
  readonly scraps: Scrap[] = [];
  readonly stains: Stain[] = [];
  private readonly last = new Map<number, { x: number; z: number }>();
  private lastPop = -1;

  note(tick: number, vehicles: readonly SimVehicle[], events: readonly PopEvent[]) {
    for (const v of vehicles) {
      const from = this.last.get(v.id);
      if (!from) {
        this.last.set(v.id, { x: v.x, z: v.z });
        continue;
      }
      const [dx, dz] = [v.x - from.x, v.z - from.z],
        way = Math.hypot(dx, dz);
      if (way < STEP) continue;
      if (way < JUMP) {
        const crawls = CRAWLERS.has(v.kind);
        this.treads.push({
          x: (v.x + from.x) / 2,
          z: (v.z + from.z) / 2,
          heading: Math.atan2(dx, dz),
          half: way / 2,
          tick,
          gauge: crawls ? 1.68 : 1.8,
          width: crawls ? 0.5 : 0.36,
        });
      }
      from.x = v.x;
      from.z = v.z;
    }
    let newest = this.lastPop;
    for (const e of events) {
      if (e.tick <= this.lastPop) continue;
      newest = Math.max(newest, e.tick);
      // Where many pop in one place, their powder makes one stain, not a heap of them.
      const crowded = this.stains.some(
        (s) => tick - s.tick < 90 && Math.hypot(s.x - e.x, s.z - e.z) < 1.6,
      );
      if (e.y < 3 && !crowded)
        this.stains.push({
          x: e.x,
          z: e.z,
          size: (e.kind === 'carrier' ? 2.6 : 1.45) * (0.8 + scatter(e.id * 1.9) * 0.45),
          color: e.color,
          tick: e.tick,
        });
      const count = e.kind === 'carrier' ? 9 : e.kind === 'basic' ? 2 : 3;
      for (let i = 0; i < count; i++) {
        const seed = e.id * 7.3 + i * 3.1 + e.tick,
          turn = scatter(seed) * 6.28,
          out = 0.5 + scatter(seed + 1) * (e.kind === 'carrier' ? 2.4 : 1.6);
        this.scraps.push({
          x: e.x + Math.cos(turn) * out,
          z: e.z + Math.sin(turn) * out,
          turn: scatter(seed + 2) * 6.28,
          size: 0.13 + scatter(seed + 3) * 0.12,
          color: e.color,
          tick: e.tick,
        });
      }
    }
    this.lastPop = newest;
    const keep = (list: { tick: number }[], limit: number, life: number) => {
      let gone = Math.max(0, list.length - limit);
      while (gone < list.length && tick - list[gone].tick > life) gone++;
      if (gone) list.splice(0, gone);
    };
    keep(this.treads, TREADS, TREAD_TICKS);
    keep(this.scraps, SCRAPS, SCRAP_TICKS);
    keep(this.stains, STAINS, STAIN_TICKS);
  }
}
