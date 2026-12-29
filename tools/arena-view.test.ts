import test from 'node:test';
import assert from 'node:assert/strict';
import { arenaFor, type BalloonKind } from '../src/sim/data';
import type { SimView } from '../src/ui/sim-client';
import type { PopEvent } from '../src/sim/engine';
import { Color, SRGBColorSpace, Vector3 } from 'three';
import { balloonHues } from '../src/render/balloon-paint';
import {
  Action,
  clearHeights,
  findAction,
  FollowCamera,
  MAX_ZOOM,
  type Stage,
  lopsided,
} from '../src/render/follow-camera';
import { rushBounds, safeAreaFor } from '../src/ui/logic/layout';
import { Crowd, LEAD, PopRanks } from '../src/render/crowd';
import { HUSH_TICKS, PopWords } from '../src/render/pop-words';
import { OVERVIEW_SCALE, roomFor } from '../src/render/vehicle-scale';

const rem = 16;
const zones = safeAreaFor('combat', rem).zones!;
const stage: Stage = {
  width: 1600,
  height: 900,
  x: 656,
  y: 460,
  scale: 14,
  sink: 1.3,
  right: 0,
  up: 0,
  arenaWidth: 32,
  arenaHeight: 21,
  zones,
};
/** Balloons at the corners of a box, in metres to the right of and above the arena's centre. */
const fight = (left: number, right: number, bottom: number, top: number) => {
  const action = new Action();
  for (const u of [left, right]) for (const v of [bottom, top]) action.add(u, v, 0.8, 0.8);
  return action;
};
function run(camera: FollowCamera, action: Action | null, seconds: number) {
  const seen: number[] = [];
  for (let t = 0; t < seconds; t += 0.2) {
    camera.look(action, stage, 0.2);
    for (let i = 0; i < 12; i++) camera.step(1 / 60);
    seen.push(camera.zoom.value);
  }
  return seen;
}
const shows = (c: FollowCamera, action: Action) => {
  const heights = clearHeights(action, stage, c.zoom.value, c.right.value, 0);
  return !!heights && c.up.value >= heights[0] && c.up.value <= heights[1];
};

test('Pop Rush leaves room for advice, abilities and fleet even if the player arms mid-title', () => {
  for (const [width, height, unit] of [
    [1280, 720, 14],
    [1440, 900, 16],
    [1920, 1080, 19.2],
  ]) {
    const area = rushBounds(width, height, unit);
    assert.ok(area.width >= 32 * unit && area.height >= 10.5 * unit);
    for (const zone of safeAreaFor('combat', unit).zones!) {
      if (zone.align === 'right') assert.ok(area.left + area.width <= width - zone.width);
      else if (zone.edge === 'top') assert.ok(area.top >= zone.depth);
      else assert.ok(area.top + area.height <= height - zone.depth);
    }
  }
});

test('the camera leans toward a fight without overshoot and keeps all of it in view', () => {
  const camera = new FollowCamera(),
    action = fight(8, 20, -6, 4);
  const zooms = run(camera, action, 8);
  assert.ok(camera.zoom.value > 1.4 && camera.zoom.value <= MAX_ZOOM);
  assert.ok(shows(camera, action));
  zooms.reduce((a, b) => (assert.ok(b >= a - 1e-6), b));
});

test('small movements inside the picture leave the camera alone', () => {
  const camera = new FollowCamera();
  run(camera, fight(8, 20, -6, 4), 8);
  const before = [camera.zoom.value, camera.right.value, camera.up.value];
  for (let i = 0; i < 20; i++)
    run(camera, fight(8 + (i % 3) * 0.5, 20 + (i % 2) * 0.5, -6 + (i % 2) * 0.5, 4), 0.4);
  [camera.zoom.value, camera.right.value, camera.up.value].forEach((v, i) =>
    assert.ok(Math.abs(v - before[i]) < 0.05),
  );
});

test('a fight at both gates comes closer than the whole arena and clears every panel', () => {
  const camera = new FollowCamera();
  // Opposite corners of the arena, as the two gates are.
  const action = new Action();
  for (const [u, v] of [
    [-24, 4],
    [-12, 15],
    [8, -17],
    [20, -8],
  ])
    action.add(u, v, 1, 1);
  run(camera, action, 8);
  assert.ok(camera.zoom.value > 1.1, `${camera.zoom.value}`);
  assert.ok(shows(camera, action));
});

test('nothing alive ends up under a panel, wherever it is', () => {
  for (let i = 0; i < 24; i++) {
    const camera = new FollowCamera(),
      [u, v] = [Math.sin(i * 2.4) * 24, Math.cos(i * 1.7) * 14];
    const action = fight(u - 3, u + 3, v - 3, v + 3);
    run(camera, action, 8);
    const [x, y] = [
      stage.x + stage.scale * camera.zoom.value * (u - camera.right.value),
      stage.y + stage.scale * camera.zoom.value * (stage.sink - v + camera.up.value),
    ];
    for (const { edge, align, width, depth } of zones) {
      const from = align === 'left' ? 0 : align === 'right' ? 1600 - width : 800 - width / 2;
      const under = edge === 'top' ? y < depth : y > 900 - depth;
      assert.ok(!(x > from && x < from + width && under), `${x} ${y} under ${edge} ${align}`);
    }
    assert.ok(x > 0 && y > 0 && y < 900);
  }
});

test('action that spreads out takes the camera back, and the end of it to rest', () => {
  const camera = new FollowCamera();
  run(camera, fight(8, 20, -6, 4), 6);
  const wide = fight(-32, 32, -11, 11);
  run(camera, wide, 6);
  assert.ok(camera.zoom.value < 1.4);
  assert.ok(shows(camera, wide));
  run(camera, null, 8);
  assert.ok(Math.abs(camera.zoom.value - 1) < 0.01);
  assert.ok(Math.abs(camera.right.value) < 0.05);
});

test('after a manual pan or zoom the camera stays put until it is released', () => {
  const camera = new FollowCamera();
  run(camera, fight(8, 20, -6, 4), 1.9);
  camera.hold();
  const kept = camera.right.value;
  run(camera, fight(-20, -8, -6, 4), 6);
  assert.equal(camera.right.value, kept);
  camera.release();
  run(camera, null, 6);
  assert.ok(Math.abs(camera.right.value) < 0.01);
});

test('the action holds every balloon and vehicle, and the gates that more come through', () => {
  const run = { round: 9, seed: 5, mode: 'easy' };
  const sim = {
    run,
    arena: arenaFor('barn'),
    effectTick: 100,
    pending: 0,
    vehicles: [{ x: 24, z: 18, kind: 'harvester', state: 'idle' }],
    balloons: [] as unknown[],
    events: [],
  };
  const view = sim as unknown as SimView,
    out = new Action();
  assert.equal(findAction(view, Math.PI / 4, out), false, 'no wave, nothing to lean to');
  sim.balloons.push({ id: 1, kind: 'basic', x: 24, y: 2, z: 20 });
  assert.ok(findAction(view, Math.PI / 4, out));
  assert.ok(out.left > -6);
  sim.balloons.push({ id: 2, kind: 'basic', x: 2, y: 2, z: 34 });
  findAction(view, Math.PI / 4, out);
  assert.ok(out.left < -25);
  sim.vehicles.push({ x: 44, z: 4, kind: 'harvester', state: 'idle' });
  findAction(view, Math.PI / 4, out);
  assert.ok(out.right > 25);
  // With more to come the gates count too, even while nothing flies.
  sim.balloons.length = sim.vehicles.length = 0;
  sim.pending = 30;
  assert.ok(findAction(view, Math.PI / 4, out));
  assert.ok(!out.empty);
});

test('a kind has the same colours everywhere, and no layer comes near the high-flyers', () => {
  const hue = (hex: string) => new Color(hex).getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace).h * 360;
  const flyer = hue(balloonHues('high').outer);
  for (let layer = 1; layer <= 4; layer++) {
    const { outer, inner } = balloonHues('layered', layer);
    assert.ok(Math.abs(hue(outer) - flyer) > 50, `layer ${layer}`);
    assert.equal(inner, layer > 1 ? balloonHues('layered', layer - 1).outer : null);
  }
});

const pops = (tick: number, count: number, kind: BalloonKind = 'basic'): PopEvent[] =>
  Array.from({ length: count }, (_, id) => ({ id, x: 10, y: 2, z: 10, color: '#fff', kind, tick }));

test('one comic word at a time, and none under the title of a Pop Rush', () => {
  const words = new PopWords();
  words.update([...pops(10, 5), ...pops(11, 1, 'carrier').map((e) => ({ ...e, x: 40 }))], 12);
  assert.equal(words.live.length, 1);
  words.update(pops(20, 6), 21, 15);
  assert.equal(words.live.length, 0);
  words.update(pops(15 + HUSH_TICKS + 20, 5), 15 + HUSH_TICKS + 21, 15);
  assert.equal(words.live.length, 1);
});

test('balloons know their company and who covers them, high-flyers apart', () => {
  const crowd = new Crowd(8);
  const [right, up, toward] = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];
  const add = (x: number, z: number, flying = false) =>
    crowd.add(x, 1, z, 0.5, flying, right, up, toward);
  crowd.begin();
  add(0, 0);
  add(0.4, 1);
  add(0.2, 2, true);
  add(20, 0);
  crowd.measure();
  assert.ok(crowd.near[0] > 0.5);
  assert.equal(crowd.near[2], 0);
  assert.equal(crowd.near[3], 0);
  assert.ok(crowd.under[0] > crowd.under[1] && crowd.under[1] > 0);
  assert.equal(crowd.under[2], 0);
});

test('every pop leads in a quiet fight, one at a time in a crowd, and ranks never change', () => {
  const place = (e: PopEvent) => ({ x: e.x, z: e.z, grand: e.kind === 'carrier' });
  const key = (e: PopEvent) => e.id;
  const quiet = new PopRanks();
  quiet.update(pops(10, 2), 10, key, place);
  assert.deepEqual([quiet.level(0), quiet.level(1)], [LEAD, LEAD]);
  const busy = new PopRanks();
  const crowd = pops(10, 12);
  busy.update(crowd, 10, key, place);
  const levels = crowd.map((e) => busy.level(e.id));
  assert.ok(levels.filter((level) => level === LEAD).length <= 3);
  busy.update(crowd.slice(4), 14, key, place);
  assert.deepEqual(
    crowd.map((e) => busy.level(e.id)),
    levels,
  );
});

test('one gate never has more scraps alive than its cap, and gets them back in time', () => {
  const life = 0.5,
    cap = 18;
  const ranks = new PopRanks(16, 2.8, 11, {
    cap,
    spend: [
      { scraps: 7, life },
      { scraps: 3, life },
      { scraps: 1, life },
    ],
  });
  const key = (e: { id: number }) => e.id;
  const place = (e: { id: number }) => ({ x: 4 + (e.id % 5), z: 10 + (e.id % 3), grand: true });
  const list: { id: number; tick: number }[] = [];
  let most = 0;
  for (let tick = 0; tick < 240; tick++) {
    for (let k = 0; k < 2; k++) list.push({ id: list.length, tick });
    ranks.update(list.slice(-60), tick, key, place);
    const alive = list
      .slice(-60)
      .filter((e) => tick - e.tick < life * 60)
      .reduce((sum, e) => sum + ranks.scraps(e.id), 0);
    most = Math.max(most, alive);
  }
  assert.ok(most > 0 && most <= cap, `${most} scraps`);
  // Another gate has its own; this one starts afresh once its scraps are gone.
  const far = [{ id: 9000, tick: 240 }],
    later = [{ id: 9001, tick: 400 }];
  ranks.update(far, 240, key, () => ({ x: 44, z: 10, grand: false }));
  assert.equal(ranks.scraps(9000), 7);
  ranks.update(later, 400, key, () => ({ x: 4, z: 10, grand: false }));
  assert.equal(ranks.scraps(9001), 7);
});

test('vehicles are drawn larger only where there is room', () => {
  const arena = { ...arenaFor('yard'), obstacles: [] };
  const at = (id: number, x: number, z = 24) => ({ id, x, z, kind: 'excavator' as const });
  assert.equal(roomFor(at(1, 30), [at(1, 30), at(2, 40)], arena), OVERVIEW_SCALE);
  const beside = roomFor(at(1, 30), [at(1, 30), at(2, 32.3)], arena);
  const edge = roomFor(at(1, 1.3), [], arena);
  assert.ok(beside > 0.5 && beside < 1);
  assert.ok(edge > beside && edge < 1);
});

test('a lean is lopsided only by what it cuts off while the other side shows empty land', () => {
  assert.equal(lopsided(0, 20, 25), 0);
  assert.equal(lopsided(5, 20, 25), 0, 'the whole arena still fits');
  assert.equal(lopsided(-9, 20, 25), 4);
  assert.equal(lopsided(5, 30, 20), 0, 'closer in there is no empty land to show');
});
