import type { PopEvent } from '../sim/engine';

export const WORDS = ['POP!', 'BOOM!', 'KAPOW!', 'YEEHAW!', 'WHAM!', 'BANG!'] as const;
// How big a multi-pop each word stands for.
export const WEIGHT = [0, 1, 2, 3, 2, 0];
export interface PopWord {
  x: number;
  y: number;
  z: number;
  tick: number;
  word: number;
  tilt: number;
}
interface Cluster {
  x: number;
  y: number;
  z: number;
  tick: number;
  count: number;
  word: PopWord | null;
}
export const WORD_TICKS = 52;
/** While the title of a Pop Rush shows, the pops speak for themselves. */
export const HUSH_TICKS = 90;
const GAP = 100; // Ticks between two new words: they mark the best moments, not every one.
const TOGETHER = 20; // Pops this close in time...
const NEAR = 5.5; // ...and in metres count as one multi-pop.

/** Chooses the few pops worth a comic word: four or more together, or a finished carrier. */
export class PopWords {
  readonly live: PopWord[] = [];
  private clusters: Cluster[] = [];
  private lastTick = -1;
  private lastWord = -Infinity;
  private made = 0;

  /** Another word for the common multi-pops now and then, but always the same for carriers. */
  private vary(word: number) {
    return this.made % 2 && word === 0 ? 5 : this.made % 2 && word === 1 ? 4 : word;
  }

  update(events: readonly PopEvent[], now: number, rushStarted = -Infinity) {
    if (now < this.lastTick) {
      // A new round reuses this object with an earlier clock.
      this.live.length = 0;
      this.clusters = [];
      this.lastTick = -1;
      this.lastWord = -Infinity;
    }
    for (let i = this.live.length - 1; i >= 0; i--)
      if (now - this.live[i].tick > WORD_TICKS) this.live.splice(i, 1);
    const hushed = (tick: number) => tick >= rushStarted && tick < rushStarted + HUSH_TICKS;
    if (hushed(now)) this.live.length = 0;
    let newest = this.lastTick;
    for (const e of events) {
      if (e.tick <= this.lastTick) continue;
      newest = Math.max(newest, e.tick);
      if (now - e.tick > WORD_TICKS) continue;
      this.clusters = this.clusters.filter((c) => e.tick - c.tick <= TOGETHER);
      let cluster = this.clusters.find((c) => Math.hypot(c.x - e.x, c.z - e.z) < NEAR);
      if (!cluster)
        this.clusters.push(
          (cluster = { x: e.x, y: e.y, z: e.z, tick: e.tick, count: 0, word: null }),
        );
      cluster.count++;
      cluster.tick = e.tick;
      cluster.x += (e.x - cluster.x) / cluster.count;
      cluster.y = Math.max(cluster.y, e.y);
      cluster.z += (e.z - cluster.z) / cluster.count;
      const carrier = e.kind === 'carrier';
      const word = carrier ? 3 : cluster.count >= 7 ? 2 : cluster.count >= 5 ? 1 : 0;
      if (cluster.word) {
        // A growing chain upgrades its word in place instead of stacking another.
        if (WEIGHT[word] > WEIGHT[cluster.word.word]) cluster.word.word = word;
      } else if (
        (carrier || cluster.count >= 4) &&
        !this.live.length &&
        !hushed(e.tick) &&
        !hushed(now) &&
        e.tick - this.lastWord >= GAP
      ) {
        cluster.word = {
          x: cluster.x,
          y: cluster.y,
          z: cluster.z,
          tick: e.tick,
          word: this.vary(word),
          tilt: this.made++ % 2 ? -0.07 : 0.08,
        };
        this.lastWord = e.tick;
        this.live.push(cluster.word);
      }
    }
    this.lastTick = newest;
  }
}
