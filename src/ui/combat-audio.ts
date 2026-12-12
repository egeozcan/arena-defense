import type { VehicleKind } from '../sim/data';
import type { ImpactEvent } from '../sim/engine';
import type { Point } from '../sim/projectiles';
import type { SimView } from './sim-client';

// Filtered air, a short mechanical resonance and a falling pitch envelope.
// The musical layer belongs to the existing pop and streak cues.
type Voice = [filterHz: number, bodyHz: number, seconds: number, noise: number, body: number];
const tools: Record<VehicleKind, Voice> = {
  baler: [920, 164, 0.19, 0.17, 0.072],
  mixer: [510, 118, 0.27, 0.19, 0.061],
  sprayer: [5200, 620, 0.23, 0.09, 0.006],
  blower: [960, 205, 0.33, 0.18, 0.015],
  harvester: [3100, 285, 0.09, 0.075, 0.012],
  bulldozer: [660, 95, 0.2, 0.16, 0.05],
  excavator: [1300, 124, 0.22, 0.14, 0.07],
  crane: [3600, 825, 0.15, 0.08, 0.022],
};
const impacts = {
  armor: [4100, 1360, 0.13, 0.1, 0.028],
  rubber: [1500, 370, 0.085, 0.045, 0.03],
  straw: [2600, 160, 0.16, 0.105, 0.022],
  crumble: [1900, 210, 0.105, 0.045, 0.009],
  concrete: [1100, 103, 0.23, 0.21, 0.052],
  solid: [1800, 189, 0.15, 0.15, 0.058],
} satisfies Record<string, Voice>;

function contact(hit: ImpactEvent) {
  if (hit.material === 'armor') return 'armor';
  if (hit.material === 'rubber') return hit.popped ? null : 'rubber';
  if (hit.material === 'crumble') return 'crumble';
  if (hit.kind === 'mixer') return 'concrete';
  return hit.material === 'wall' || hit.material === 'platform' || hit.material === 'stall'
    ? 'solid'
    : 'straw';
}
const buffers = new WeakMap<AudioContext, AudioBuffer>();
function noiseBuffer(ctx: AudioContext) {
  let buffer = buffers.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.4), ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    buffers.set(ctx, buffer);
  }
  return buffer;
}

interface Cue {
  voice: Voice;
  gain: number;
  pan: number;
  pitch: number;
}
function play(ctx: AudioContext, { voice, gain, pan, pitch }: Cue) {
  const [cutoff, hz, duration, hiss, body] = voice;
  const at = ctx.currentTime;
  const end = at + duration;
  const source = ctx.createBufferSource(),
    tone = ctx.createOscillator(),
    filter = ctx.createBiquadFilter();
  const noiseGain = ctx.createGain(),
    toneGain = ctx.createGain(),
    stereo = ctx.createStereoPanner();
  stereo.pan.value = pan;
  source.buffer = noiseBuffer(ctx);
  filter.type = 'bandpass';
  filter.Q.value = 0.85;
  filter.frequency.setValueAtTime(cutoff * pitch, at);
  filter.frequency.exponentialRampToValueAtTime(cutoff * 0.45, end);
  tone.type = 'triangle';
  tone.frequency.setValueAtTime(hz * pitch, at);
  tone.frequency.exponentialRampToValueAtTime(hz * 0.45, end);
  for (const [node, level] of [
    [noiseGain, hiss],
    [toneGain, body],
  ] as const) {
    node.gain.setValueAtTime(0, at);
    node.gain.linearRampToValueAtTime(level * gain, at + 0.006);
    node.gain.exponentialRampToValueAtTime(0.0001, end);
    node.connect(stereo);
  }
  source.connect(filter).connect(noiseGain);
  tone.connect(toneGain);
  stereo.connect(ctx.destination);
  source.start(at);
  tone.start(at);
  source.stop(end);
  tone.stop(end);
  tone.onended = () => {
    for (const node of [source, tone, filter, noiseGain, toneGain, stereo]) node.disconnect();
  };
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
    const mix = new Map<string, Cue>();
    const add = (name: string, voice: Voice, at: Point, id: number, tick: number) => {
      const dx = at[0] - (driver?.x ?? at[0]),
        dz = at[2] - (driver?.z ?? at[2]);
      const distance = Math.hypot(dx, dz);
      const gain = driver ? (driver.id === id ? 1 : 0.65) / (1 + distance * 0.09) : 0.53;
      if ((mix.get(name)?.gain ?? 0) >= gain) return;
      const pan = driver
        ? (dz * Math.sin(driver.aimAngle) - dx * Math.cos(driver.aimAngle)) / Math.max(3, distance)
        : 0;
      mix.set(name, { voice, gain, pan: pan * 0.78, pitch: 1 + Math.sin(id * 2.4 + tick) * 0.065 });
    };
    for (const e of frame.attacks)
      if (e.tick >= since) add(e.kind, tools[e.kind], e.from, e.vehicleId, e.tick);
    for (const e of frame.impacts) {
      if (e.tick < since) continue;
      const key = contact(e);
      if (key) add(key, impacts[key], e.at, e.vehicleId, e.tick);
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
