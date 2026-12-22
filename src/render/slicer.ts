/**
 * Work cut into small steps. A step ends at every `yield`; one that yields a promise has nothing to
 * do until the promise settles.
 */
export type Steps<T = void> = Generator<Promise<unknown> | undefined, T, unknown>;

/** Runs steps for a given time and picks up again where it stopped. */
export class Slicer {
  /** Everything is done, or the work was given up. */
  done = false;
  /** What the work waits for. No use to run it before this has settled. */
  waiting: Promise<unknown> | null = null;
  private busy = false;
  constructor(
    private steps: Steps,
    private now: () => number = () => performance.now(),
  ) {}

  /** Works for about `budget` ms: always one step, and more only while the next is likely to fit. */
  run(budget: number) {
    const start = this.now();
    let before = start;
    this.waiting = null;
    while (!this.done) {
      this.step();
      const time = this.now();
      if (this.waiting || time - start + (time - before) > budget) return;
      before = time;
    }
  }

  /** Does all that is left at once, without waiting for anything. */
  finish() {
    while (!this.done) this.step();
    this.waiting = null;
  }

  /** Gives up. The steps get to clean up in their `finally` blocks. */
  stop() {
    if (this.done) return;
    this.done = true;
    this.waiting = null;
    this.steps.return();
  }

  private step() {
    // A step that opens the garage, say, must not start the work a second time inside itself.
    if (this.busy) throw new Error('A slice of work cannot run inside another');
    this.busy = true;
    try {
      const { done, value } = this.steps.next();
      this.done = !!done;
      this.waiting = done ? null : (value ?? null);
    } catch (error) {
      this.done = true;
      throw error;
    } finally {
      this.busy = false;
    }
  }
}

/** The longest slice, in ms. Half a frame at 60 Hz. */
export const SLICE = 8;
/** A page that is never idle still gives up this share of a frame, but no less than this many ms. */
const SHARE = 0.1;
const SCRAP = 2;
/** Late frames in a row after which work goes on regardless, or a slow machine would never finish. */
const PATIENCE = 6;

/** Decides how much work fits between two frames. Knows nothing of the browser. */
export class Pace {
  private usual = 0;
  private late = false;
  private rested = 0;

  /** Call for every frame with the ms since the one before. */
  frame(interval: number) {
    this.late = this.usual > 0 && interval > this.usual * 1.5;
    // Follows a faster display at once and a slower one gradually.
    this.usual =
      !this.usual || interval < this.usual
        ? interval
        : this.usual + (Math.min(interval, this.usual * 2) - this.usual) * 0.1;
  }

  /** Ms to work now, 0 to sit this one out. `idle` is what the browser says is free, if it does. */
  budget(idle: number | null) {
    if (this.late && this.rested < PATIENCE) {
      this.rested++;
      return 0;
    }
    this.rested = 0;
    // On a machine that needs a second for a frame, 8 ms at a time would take minutes.
    const least = Math.max(SCRAP, this.usual * SHARE);
    if (this.late) return least;
    return Math.max(least, Math.min(SLICE, idle ?? SLICE / 2));
  }
}

const IDLE_WAIT = 200;

/** Calls back when the page has nothing better to do, with the ms it is likely to stay that way. */
function whenIdle(work: (idle: number | null) => void) {
  if (typeof requestIdleCallback === 'function')
    requestIdleCallback((deadline) => work(deadline.timeRemaining()), { timeout: IDLE_WAIT });
  else setTimeout(() => work(null), 4);
}

/** Works through `slicer` between frames. Resolves when it is done or given up. */
export function runBetweenFrames(slicer: Slicer): Promise<void> {
  const pace = new Pace();
  let last = 0;
  let frame = requestAnimationFrame(function tick(time) {
    if (last) pace.frame(time - last);
    last = time;
    frame = requestAnimationFrame(tick);
  });
  return new Promise<void>((resolve, reject) => {
    const next = () => (slicer.done ? resolve() : whenIdle(turn));
    const turn = (idle: number | null) => {
      if (slicer.done) return resolve();
      try {
        const budget = pace.budget(idle);
        if (!budget) return void requestAnimationFrame(next);
        slicer.run(budget);
      } catch (error) {
        return reject(error);
      }
      if (slicer.waiting) void slicer.waiting.then(next, next);
      else next();
    };
    next();
  }).finally(() => cancelAnimationFrame(frame));
}
