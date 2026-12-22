import { BAND } from './instruments';
import { mixer } from './mixer';
import { isReady, sample, strike, warm } from './sampler';
import {
  BAR,
  SCENES,
  STINGERS,
  barSeconds,
  plays,
  swung,
  type Note,
  type SceneName,
  type StingerName,
} from './score';
import { mix } from './synth';

/** Seconds that are handed to the audio clock ahead of time. */
const AHEAD = 0.3;
/** Instruments are worked out at every third semitone and stretched in between. */
const STEP = 3;

interface Run {
  scene: SceneName;
  /** Time of the bar line before `bar`. */
  line: number;
  bar: number;
  /** Next beat of that bar, 0 to 3. */
  beat: number;
  intensity: number;
  seats: AudioNode[];
  out: GainNode;
}

/** The stored sound a note is played from, and how fast to run it to land on its pitch. */
function voiced({ by, notes }: Pick<Note, 'by' | 'notes'>) {
  const player = BAND[by];
  if (notes.length > 1) {
    // A chord is one sound: strummed on strings, together on everything else.
    const strum = by === 'ukulele' ? 0.011 : 0.003;
    const render = (sr: number) => {
      const out = new Float32Array(Math.round(sr * 1.1));
      notes.forEach((n, i) => mix(out, player.render(sr, n, 1), sr, i * strum, 0.62));
      return out;
    };
    return { name: `${by}:${notes}`, render, rate: 1 };
  }
  const near = player.release ? Math.round(notes[0] / STEP) * STEP : notes[0];
  return {
    name: `${by}:${near}`,
    render: (sr: number) => player.render(sr, near),
    rate: 2 ** ((notes[0] - near) / 12),
  };
}

/** The band. It plays into one audio context and is driven by calling `advance` now and then. */
export class Band {
  private run: Run | null = null;
  private target: SceneName | null = null;
  private intensity = 0;
  private rush = false;
  private paused = false;
  /** A stinger holds the stage until this time. */
  private hold = 0;
  /** What is left of the stinger. */
  private cues: { note: Note; at: number; eighth: number; seats: AudioNode[] }[] = [];
  /** Bar at which a scene is taken up again. */
  private place: Partial<Record<SceneName, number>> = {};
  private readonly desk: AudioNode;

  constructor(private readonly ctx: BaseAudioContext) {
    this.desk = mixer(ctx).music;
  }

  setScene(scene: SceneName | null) {
    this.target = scene;
  }
  setIntensity(value: number) {
    this.intensity = value;
  }
  setRush(on: boolean) {
    this.rush = on;
  }
  setPaused(paused: boolean, now = this.ctx.currentTime) {
    if (paused === this.paused) return;
    this.paused = paused;
    if (paused) {
      this.cues = [];
      const { scene, bar } = this.run ?? {};
      this.leave(now, 0.05);
      if (scene) this.place[scene] = bar;
    }
    this.hold = Math.max(this.hold, now + 0.06);
  }

  /** Plays a short piece at once. The scene that is wanted by then starts as it ends. */
  stinger(name: StingerName, now = this.ctx.currentTime) {
    if (this.paused) return;
    this.cues = [];
    const piece = STINGERS[name],
      eighth = 30 / piece.bpm,
      start = now + 0.04;
    this.leave(start, 0.05);
    const { seats, out } = this.stage();
    piece.bars.forEach((bar, i) => {
      for (const note of bar)
        this.cues.push({ note, at: start + (i * BAR + note.at) * eighth, eighth, seats });
    });
    this.hold = start + piece.length * eighth;
    this.retire(out, this.hold + 0.05, 0.5);
    this.advance(now);
  }

  /** Hands everything up to `now + ahead` to the audio clock. */
  advance(now = this.ctx.currentTime, ahead = AHEAD) {
    const until = now + ahead;
    this.cues = this.cues.filter(({ note, at, eighth, seats }) => {
      if (at > until) return true;
      this.play(note, at, eighth, seats);
      return false;
    });
    while (!this.paused) {
      if (!this.run) {
        if (!this.target || this.hold > until) return;
        this.enter(this.target, Math.max(this.hold, now + 0.03));
      }
      const run = this.run!,
        scene = SCENES[run.scene],
        eighth = 30 / scene.bpm;
      const at = run.line + run.beat * 2 * eighth;
      if (at > until) return;
      if (at < now - 1) {
        // The page was asleep. Pick the bar up again instead of catching up.
        run.line = now + 0.05;
        run.beat = 0;
        continue;
      }
      if (run.beat === 0) {
        if (this.target !== run.scene) {
          this.leave(at, 0.09);
          if (this.target) this.enter(this.target, at);
          continue;
        }
        // Louder on the next pair of bars, quieter only once the phrase is over.
        if (run.bar % (this.intensity > run.intensity ? 2 : 4) === 0)
          run.intensity = this.intensity;
      }
      const bar = run.bar % scene.chords.length,
        pass = Math.floor(run.bar / scene.chords.length);
      for (const part of scene.parts) {
        if (!plays(part, run.intensity, this.rush, pass)) continue;
        for (const note of part.bars[bar])
          if (Math.floor(note.at / 2) === run.beat)
            this.play(note, run.line + swung(note.at, scene.swing) * eighth, eighth, run.seats);
      }
      if (run.beat === 3 && this.target !== run.scene && !this.rush)
        for (const [step, level] of [0.2, 0.26, 0.34, 0.44].entries())
          this.play(
            { at: 0, length: 0.5, by: 'snare', notes: [60], level },
            at + (step * eighth) / 2,
            eighth,
            run.seats,
          );
      if (++run.beat === 4) {
        run.beat = 0;
        run.bar++;
        run.line += barSeconds(scene.bpm);
      }
    }
  }

  /** What is playing, for tests and measurements. */
  get playing() {
    const run = this.run;
    return run && { scene: run.scene, bar: run.bar, line: run.line, intensity: run.intensity };
  }

  private play(note: Note, at: number, eighth: number, seats: AudioNode[]) {
    if (at < this.ctx.currentTime - 0.03) return;
    const player = BAND[note.by];
    const { name, render, rate } = voiced(note);
    // Nobody in a real band is exactly on time or equally loud twice.
    const human = Math.sin(at * 997 + note.notes[0] * 3.1);
    strike(this.ctx, sample(this.ctx, name, render), {
      to: seats[player.seat + 1],
      at: Math.max(this.ctx.currentTime, at + human * 0.004),
      gain: player.gain * note.level * (1 + human * 0.06),
      rate,
      length: player.release && Math.max(0.05, note.length * eighth - player.release * 0.5),
      release: player.release,
    });
  }

  private stage() {
    const out = this.ctx.createGain();
    out.connect(this.desk);
    const seats = [-0.38, 0, 0.38].map((pan) => {
      const seat = this.ctx.createStereoPanner();
      seat.pan.value = pan;
      seat.connect(out);
      return seat;
    });
    return { out, seats };
  }
  private enter(scene: SceneName, line: number) {
    const bar = this.place[scene] ?? 0;
    this.run = { scene, line, bar, beat: 0, intensity: this.intensity, ...this.stage() };
  }
  private leave(at: number, fade: number) {
    if (!this.run) return;
    // A scene that comes back goes on with its next phrase, not with its first bar again.
    this.place[this.run.scene] = Math.ceil(this.run.bar / 8) * 8;
    this.retire(this.run.out, at, fade);
    this.run = null;
  }
  /** Fades a stage out from `at` and takes it apart once it is silent. */
  private retire(out: GainNode, at: number, fade: number) {
    out.gain.setTargetAtTime(0, Math.max(this.ctx.currentTime, at), fade);
    const timer = this.ctx.createConstantSource();
    timer.offset.value = 0;
    timer.connect(out);
    timer.onended = () => out.disconnect();
    timer.start();
    timer.stop(Math.max(this.ctx.currentTime, at) + fade * 9);
  }
}

/** Whether a scene can start without holding up the page to work its sounds out. */
export const rehearsed = (ctx: BaseAudioContext, scene: SceneName) =>
  SCENES[scene].parts.every((p) => p.bars.flat().every((n) => isReady(ctx, voiced(n).name)));
/** Works out every sound of the score between frames, so that none is missing mid-tune. */
export function rehearse(ctx: BaseAudioContext) {
  const parts = Object.values(SCENES).flatMap((s) => s.parts.flatMap((p) => p.bars.flat()));
  const stings = Object.values(STINGERS).flatMap((s) => s.bars.flat());
  const sounds = new Map([...parts, ...stings].map((n) => [voiced(n).name, voiced(n).render]));
  warm(ctx, [...sounds]);
}
