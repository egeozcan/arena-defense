// All rhythm uses simulation ticks, so pause, speed and replays stay in sync.
export interface PopRushConfig {
  charge: number;
  chainTicks: number;
  durationTicks: number;
  move: number;
  tool: number;
}
export const POP_RUSH: PopRushConfig = {
  charge: 10,
  chainTicks: 150,
  durationTicks: 300,
  move: 1.45,
  tool: 1.6,
};

export class PopRhythm {
  readonly config: PopRushConfig;
  streak = 0;
  bestStreak = 0;
  charge = 0;
  lastPop = -Infinity;
  rushUntil = 0;
  rushStarted = -Infinity;
  rushes = 0;

  constructor(config: PopRushConfig = POP_RUSH) {
    this.config = { ...config };
  }

  active(tick: number) {
    return tick < this.rushUntil;
  }

  update(tick: number) {
    if (tick - this.lastPop > this.config.chainTicks) {
      this.streak = 0;
      this.charge = 0;
    }
  }

  pop(tick: number) {
    this.update(tick);
    this.lastPop = tick;
    this.bestStreak = Math.max(this.bestStreak, ++this.streak);
    if (this.active(tick)) return false;
    if (++this.charge < this.config.charge) return false;
    this.charge = 0;
    this.rushStarted = tick;
    this.rushUntil = tick + this.config.durationTicks;
    this.rushes++;
    return true;
  }
}
