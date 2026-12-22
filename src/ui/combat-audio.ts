import { IMPACTS, TAKES, TOOLS, type Material } from './foley';
import { output } from './mixer';
import { sample, strike } from './sampler';
import type { ImpactEvent } from '../sim/engine';
import type { Point } from '../sim/projectiles';
import type { SimView } from './sim-client';

function contact(hit: ImpactEvent): Material | null {
  if (hit.material === 'armor') return 'armor';
  if (hit.material === 'rubber') return hit.popped ? null : 'rubber';
  if (hit.material === 'crumble') return 'crumble';
  if (hit.kind === 'mixer') return 'concrete';
  return hit.material === 'wall' || hit.material === 'platform' || hit.material === 'stall'
    ? 'solid'
    : 'straw';
}
const SOUNDS = { ...TOOLS, ...IMPACTS };

interface Cue {
  sound: keyof typeof SOUNDS;
  take: number;
  gain: number;
  pan: number;
  pitch: number;
}
/** The musical layer belongs to the pop and chain cues, so tools stay under them. */
const LEVEL = 0.55;
function play(ctx: AudioContext, { sound, take, gain, pan, pitch }: Cue) {
  const buffer = sample(ctx, `hit:${sound}:${take}`, (sr) => SOUNDS[sound](sr, take));
  strike(ctx, buffer, { to: output(ctx), gain: gain * LEVEL, pan, rate: pitch });
}

type SoundFrame = Pick<
  SimView,
  'session' | 'tick' | 'attacks' | 'impacts' | 'driverId' | 'vehicles'
>;
export class CombatAudio {
  private session = -1;
  private since = 0;
  private budget = 0;
  private time = 0;

  // A snapshot may span several ticks or be shown for several frames. Consume
  // its history once, including while muted, and mix the nearest of each sound.
  cues(frame: SoundFrame, seconds: number, audible: boolean) {
    if (frame.session !== this.session) {
      this.session = frame.session;
      this.since = 0;
      this.budget = 4;
    }
    const since = this.since;
    this.since = frame.tick;
    if (!audible || frame.tick === since) return [];
    this.budget = Math.min(4, this.budget + Math.max(0, seconds - this.time) * 24);
    this.time = seconds;
    if (this.budget < 1) return [];
    const driver = frame.vehicles.find((v) => v.id === frame.driverId);
    const mix = new Map<Cue['sound'], Cue>();
    const add = (sound: Cue['sound'], at: Point, id: number, tick: number) => {
      const dx = at[0] - (driver?.x ?? at[0]),
        dz = at[2] - (driver?.z ?? at[2]);
      const distance = Math.hypot(dx, dz);
      const gain = driver ? (driver.id === id ? 1 : 0.65) / (1 + distance * 0.09) : 0.53;
      if ((mix.get(sound)?.gain ?? 0) >= gain) return;
      const pan = driver
        ? (dz * Math.sin(driver.aimAngle) - dx * Math.cos(driver.aimAngle)) / Math.max(3, distance)
        : 0;
      mix.set(sound, {
        sound,
        take: (id + tick) % TAKES,
        gain,
        pan: pan * 0.78,
        pitch: 1 + Math.sin(id * 2.4 + tick) * 0.065,
      });
    };
    for (const e of frame.attacks) if (e.tick >= since) add(e.kind, e.from, e.vehicleId, e.tick);
    for (const e of frame.impacts) {
      if (e.tick < since) continue;
      const key = contact(e);
      if (key) add(key, e.at, e.vehicleId, e.tick);
    }
    const cues = [...mix.values()]
      .sort((a, b) => b.gain - a.gain)
      .slice(0, Math.floor(this.budget));
    this.budget -= cues.length;
    return cues;
  }

  update(frame: SoundFrame, ctx: AudioContext | null) {
    const cues = this.cues(frame, ctx?.currentTime ?? 0, ctx?.state === 'running');
    if (ctx) for (const cue of cues) play(ctx, cue);
  }
}
