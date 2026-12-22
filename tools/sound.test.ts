import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waveIntensity } from '../src/ui/logic/wave-progress';
import { mixer } from '../src/ui/mixer';
import { Band } from '../src/ui/music';
import {
  BAR,
  BUSY,
  HURRY,
  KEY,
  PENTATONIC,
  SCENES,
  STINGERS,
  barSeconds,
  chordAt,
  chordTones,
  plays,
  swung,
  tune,
  type Note,
  type SceneName,
} from '../src/ui/score';

const DRUMS = ['drum', 'brush', 'snare', 'block', 'shaker', 'anvil', 'spanner', 'cymbal'];
const melodic = (n: Note) => !DRUMS.includes(n.by);

test('a written bar that is too long or too short is refused', () => {
  assert.equal(tune('cornet', 1, 'g4/2 -/2 b4/4')[0].length, 2);
  assert.throws(() => tune('cornet', 1, 'g4/4 | g4/3'));
  assert.throws(() => tune('cornet', 1, 'g4/9'));
});

test('every part of every scene has all its bars and stays inside them', () => {
  for (const [name, scene] of Object.entries(SCENES)) {
    assert.ok(scene.chords.length >= 16 && scene.chords.length <= 32, name);
    for (const part of scene.parts) {
      assert.equal(part.bars.length, scene.chords.length, `${name}, ${part.by}`);
      for (const n of part.bars.flat()) assert.ok(n.at >= 0 && n.at < BAR && n.length > 0);
    }
  }
  assert.equal(barSeconds(SCENES.title.bpm) * 2, barSeconds(SCENES.combat.bpm) * 3);
  assert.equal(swung(3, 0.5), 3);
  assert.ok(swung(3, 0.65) > 3 && swung(3.5, 0.65) < 4);
});

test('melody and bass agree with the chord of the bar', () => {
  const pieces = { ...SCENES, ...STINGERS };
  for (const [name, piece] of Object.entries(pieces)) {
    const lines = 'parts' in piece ? piece.parts.map((p) => p.bars) : [piece.bars];
    for (const line of lines)
      line.forEach((bar, i) => {
        for (const n of bar.filter(melodic)) {
          const chord = chordTones(chordAt(piece.chords[i], n.at));
          const where = `${name}, bar ${i + 1}, ${n.by}, ${n.at}: ${n.notes}`;
          for (const pitch of n.notes.map((m) => m % 12)) {
            // On one and three, and wherever a note stays, it belongs to the chord. Between them it
            // may pass, inside the key or for a single eighth just beside it.
            if (n.at % 4 === 0 || n.length >= 3) assert.ok(chord.includes(pitch), where);
            else assert.ok(chord.includes(pitch) || KEY.includes(pitch) || n.length <= 1, where);
          }
          if (n.by === 'tuba') assert.ok(n.notes[0] >= 36, where);
        }
      });
  }
  for (const note of PENTATONIC) assert.ok(KEY.includes(note % 12));
});

test('intensity adds parts, and a tune is only played by one lead at a time', () => {
  const { parts, chords } = SCENES.combat;
  const count = (intensity: number, rush = false) =>
    parts.filter((p) => plays(p, intensity, rush, 0)).length;
  assert.ok(count(0) >= 4 && count(0) < count(BUSY));
  assert.ok(count(BUSY) < count(HURRY) && count(HURRY) < count(HURRY, true));
  const leads = parts.filter((p) => p.pass);
  for (const pass of [0, 1, 2, 3])
    assert.equal(leads.filter((p) => plays(p, BUSY, false, pass)).length, 1);
  assert.equal(chords.length, 32);

  assert.equal(waveIntensity(30, { field: 0 }), 1);
  assert.ok(waveIntensity(170, { field: 0.02 }) < BUSY);
  const crowd = waveIntensity(90, { field: 0.6 });
  assert.ok(crowd >= BUSY && crowd < HURRY);
});

/** Just enough of an audio context to see when sources are started. */
function fakeContext() {
  const starts: number[] = [];
  const param = () => ({
    value: 0,
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    setTargetAtTime() {},
    cancelScheduledValues() {},
  });
  const node = () => {
    const self: Record<string, unknown> = { stop() {}, disconnect() {}, start() {} };
    for (const p of ['gain', 'pan', 'playbackRate', 'frequency', 'offset']) self[p] = param();
    for (const p of ['threshold', 'knee', 'ratio', 'attack', 'release']) self[p] = param();
    self.connect = (to: unknown) => to;
    return self;
  };
  const ctx = {
    currentTime: 0,
    sampleRate: 4000,
    createBuffer: (_: number, length: number) => ({
      getChannelData: () => new Float32Array(length),
    }),
    createBufferSource: () => ({ ...node(), start: (at: number) => starts.push(at) }),
  };
  for (const kind of ['Gain', 'StereoPanner', 'ConstantSource', 'BiquadFilter', 'WaveShaper'])
    Object.assign(ctx, { [`create${kind}`]: node });
  Object.assign(ctx, { createDynamicsCompressor: node, createConvolver: node });
  return { ctx: ctx as unknown as AudioContext & { currentTime: number }, starts };
}

test('scenes change on a bar line, a stinger at once', () => {
  const { ctx, starts } = fakeContext();
  mixer(ctx);
  const band = new Band(ctx);
  const until = (seconds: number) => {
    while (ctx.currentTime < seconds) {
      ctx.currentTime += 0.1;
      band.advance();
    }
  };
  const change = (from: SceneName, to: SceneName, at: number) => {
    const { line } = band.playing!;
    band.setScene(to);
    until(at);
    assert.equal(band.playing!.scene, to);
    const bars = (band.playing!.line - line) / barSeconds(SCENES[from].bpm);
    return bars;
  };
  band.setScene('prepare');
  until(5.1);
  assert.equal(band.playing!.scene, 'prepare');
  assert.ok(Math.abs(change('prepare', 'garage', 7.3) - 1) < 1e-6);
  until(9);
  assert.ok(Math.abs(change('garage', 'title', 11.3) - 1) < 1e-6);

  band.setScene('combat');
  const before = starts.length,
    now = ctx.currentTime;
  band.stinger('wave');
  assert.ok(starts.length > before && starts.at(-1)! - now < 0.5);
  until(now + 1);
  const { scene, line } = band.playing!;
  assert.equal(scene, 'combat');
  assert.ok(Math.abs(line - now - 1.04) < 1e-6, 'the wave starts one countdown later');

  band.setPaused(true);
  const quiet = starts.length;
  until(now + 4);
  assert.equal(starts.length, quiet);
  band.setPaused(false);
  until(now + 5);
  assert.ok(starts.length > quiet);
});
