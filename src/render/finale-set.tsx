import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  IcosahedronGeometry,
  type InstancedMesh,
  Object3D,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Random, type ArenaKind } from '../sim/data';
import { noise, SetKit } from './finale-kit';
import type { Vec } from './vehicle-parts';

// The set for the title and the victory picture. It is a film set, not the arena: only what
// these cameras see exists, all of it merged. The camera looks toward -z, the floor is y = 0.

/** Back edge of the floor. Behind it lies open country. */
export const EDGE = -13;

const CREAM = '#fff3d8';

function hayBale(kit: SetKit, position: Vec, turn: number) {
  kit.at(position, turn, () => {
    kit.box([1.7, 0.86, 0.95], [0, 0.43, 0], '#f0b941', { bevel: 0.1 });
    for (const x of [-0.45, 0.45]) kit.box([0.07, 0.9, 0.99], [x, 0.43, 0], '#a8702a');
    for (let i = 0; i < 5; i++)
      kit.box([1.5, 0.03, 0.02], [0, 0.12 + i * 0.16, 0.48], i % 2 ? '#ffd56a' : '#d99a2e');
  });
}

/** A gambrel barn, plank by plank. Its front faces +z. */
function barn(kit: SetKit, width: number, length: number, eave: number) {
  const half = width / 2,
    knee = half * 0.62,
    kneeY = eave + half * 0.62,
    ridge = eave + half * 0.95;
  const roofline = (x: number) => {
    const a = Math.abs(x);
    return a > knee
      ? kneeY + ((eave - kneeY) * (a - knee)) / (half - knee)
      : ridge + ((kneeY - ridge) * a) / knee;
  };
  const z = length / 2;
  const planks = Math.round(width / 0.55),
    step = width / planks;
  kit.box([width - 0.1, eave, length], [0, eave / 2, -0.12], '#7e1d1c');
  kit.cut(
    [
      [-half, 0],
      [half, 0],
      [half, eave],
      [knee, kneeY],
      [0, ridge],
      [-knee, kneeY],
      [-half, eave],
    ],
    0.1,
    [0, 0, z - 0.18],
    '#8c211d',
  );
  for (let i = 0; i < planks; i++) {
    const a = -half + i * step + 0.02,
      b = a + step - 0.04;
    kit.cut(
      [
        [a, 0],
        [b, 0],
        [b, roofline(b)],
        [a, roofline(a)],
      ],
      0.16,
      [0, 0, z - 0.1],
      i % 3 ? '#d23a2c' : '#c23127',
    );
  }
  for (const side of [-1, 1])
    for (let i = 0; i < Math.round(length / 0.7); i++)
      kit.box([0.12, eave, 0.62], [side * half, eave / 2, -z + 0.35 + i * 0.7], '#b92f26');
  // Roof slabs with raised seams.
  const slab = (x0: number, y0: number, x1: number, y1: number) => {
    const run = Math.hypot(x1 - x0, y1 - y0),
      tilt = Math.atan2(y1 - y0, x1 - x0);
    kit.at([(x0 + x1) / 2, (y0 + y1) / 2 + 0.12, 0.25], [0, 0, tilt], () => {
      kit.box([run + 0.14, 0.24, length + 1.2], [0, 0, 0], '#4c6a86');
      for (let i = 0; i <= length + 0.8; i += 1.1)
        kit.box([run + 0.16, 0.1, 0.12], [0, 0.15, -length / 2 - 0.45 + i], '#6d8ca6');
      kit.box([run + 0.18, 0.34, 0.16], [0, -0.02, length / 2 + 0.62], CREAM);
    });
  };
  slab(-half - 0.5, eave - 0.5, -knee, kneeY);
  slab(-knee, kneeY, 0, ridge);
  slab(0, ridge, knee, kneeY);
  slab(knee, kneeY, half + 0.5, eave - 0.5);
  // Doors, half open, with a warm light inside.
  const doorW = width * 0.19,
    doorH = eave * 0.74;
  kit.box([doorW * 2, doorH, 0.05], [0, doorH / 2, z + 0.08], '#3a1a12');
  kit.box([doorW * 2 + 0.5, 0.28, 0.2], [0, doorH + 0.14, z + 0.14], CREAM);
  for (const side of [-1, 1]) {
    kit.at([side * doorW * 1.42, 0, z + 0.2], 0, () => {
      kit.box([doorW, doorH, 0.12], [0, doorH / 2, 0], '#d6402f');
      for (const y of [0.14, doorH / 2, doorH - 0.14])
        kit.box([doorW, 0.24, 0.08], [0, y, 0.09], CREAM);
      for (const x of [-1, 1])
        kit.box([0.24, doorH, 0.08], [x * (doorW / 2 - 0.12), doorH / 2, 0.09], CREAM);
      const lean = Math.atan2(doorH / 2 - 0.3, doorW - 0.3);
      for (const y of [0.25, 0.75])
        for (const way of [-1, 1])
          kit.box(
            [Math.hypot(doorW - 0.3, doorH / 2 - 0.3), 0.16, 0.06],
            [0, doorH * y, 0.08],
            CREAM,
            { rot: [0, 0, way * lean] },
          );
    });
    kit.box([0.34, eave, 0.24], [side * half, eave / 2, z + 0.02], CREAM);
  }
  // Hay loft with its hoist.
  const loft = eave + half * 0.3;
  kit.box([2.1, 2, 0.1], [0, loft, z + 0.08], CREAM);
  kit.box([1.7, 1.6, 0.06], [0, loft, z + 0.13], '#46241a');
  kit.box([1.5, 0.7, 0.3], [0, loft - 0.42, z + 0.1], '#f0b941');
  kit.box([0.22, 0.22, 1.7], [0, ridge - 0.7, z + 0.6], '#8a5a34');
  for (const x of [-half * 0.55, half * 0.55]) {
    kit.box([1.3, 1.3, 0.1], [x, eave, z + 0.1], CREAM);
    kit.box([1, 1, 0.06], [x, eave, z + 0.15], '#2d5873');
    kit.box([1, 0.1, 0.05], [x, eave, z + 0.19], CREAM);
    kit.box([0.1, 1, 0.05], [x, eave, z + 0.19], CREAM);
  }
  // Cupola and weather vane.
  kit.box([1.5, 1.3, 1.5], [0, ridge + 0.55, 0], CREAM);
  for (const y of [0.3, 0.55, 0.8]) kit.box([1.1, 0.14, 1.56], [0, ridge + y, 0], '#c5a97c');
  kit.cone(1.35, 1.1, [0, ridge + 1.75, 0], '#4c6a86', 4);
  kit.rod(0.05, 1.3, [0, ridge + 2.7, 0], '#33424e', { segments: 6 });
  kit.box([1.1, 0.1, 0.06], [0, ridge + 3, 0], '#ffc33a');
  kit.cone(0.2, 0.4, [0, ridge + 3.3, 0], '#ffc33a', 6);
}

function silo(kit: SetKit, position: Vec, radius: number, height: number, hue = '#dfe4dc') {
  kit.at(position, 0, () => {
    kit.rod(radius, height, [0, height / 2, 0], hue, { segments: 24 });
    for (let y = 1; y < height; y += 1.4)
      kit.ring(radius + 0.02, 0.07, [0, y, 0], '#98aaa8', [Math.PI / 2, 0, 0]);
    kit.turned(
      [
        [radius + 0.14, 0],
        [radius + 0.14, 0.2],
        [radius * 0.96, radius * 0.35],
        [radius * 0.82, radius * 0.6],
        [radius * 0.58, radius * 0.8],
        [radius * 0.3, radius * 0.92],
        [0.01, radius * 0.96],
      ],
      [0, height, 0],
      '#5b7c96',
      32,
    );
  });
}

function windmill(kit: SetKit, position: Vec, turn: number) {
  kit.at(position, turn, () => {
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        kit.at([x * 0.55, 4, z * 0.55], [z * 0.09, 0, x * -0.09], () =>
          kit.box([0.16, 8.2, 0.16], [0, 0, 0], '#c7a779'),
        );
    for (let i = 0; i < 4; i++)
      kit.box([1.9 - i * 0.32, 0.12, 1.9 - i * 0.32], [0, 1.4 + i * 1.8, 0], '#b08d5e');
    for (let i = 0; i < 12; i++)
      kit.at([0, 8.5, 0.5], [0, 0, (i * Math.PI) / 6], () =>
        kit.box([0.5, 1.7, 0.06], [0, 1.35, 0], i % 3 ? '#f6efdc' : '#e5523c', {
          rot: [0, 0.35, 0],
        }),
      );
    kit.rod(0.3, 0.4, [0, 8.5, 0.55], '#e8a23c', { rot: [Math.PI / 2, 0, 0] });
    kit.box([0.1, 0.9, 1.6], [0, 8.6, -1.3], '#e5523c');
  });
}

/** A white ranch fence along x, from one end to the other. */
function fence(kit: SetKit, from: number, to: number, z: number, hue: string) {
  const posts = Math.max(1, Math.round((to - from) / 2.6));
  for (let i = 0; i <= posts; i++) {
    const x = from + ((to - from) * i) / posts;
    kit.box([0.22, 1.35, 0.22], [x, 0.67, z], hue);
    kit.box([0.3, 0.1, 0.3], [x, 1.38, z], hue);
  }
  for (const y of [0.45, 0.98])
    kit.box([to - from, 0.2, 0.09], [(from + to) / 2, y, z + 0.12], hue);
}

function container(kit: SetKit, position: Vec, turn: number, hue: string, dark: string) {
  kit.at(position, turn, () => {
    kit.box([6.1, 2.5, 2.4], [0, 1.25, 0], dark);
    for (let i = 0; i < 15; i++)
      for (const side of [-1, 1])
        kit.box([0.22, 2.2, 0.1], [-2.8 + i * 0.4, 1.25, side * 1.21], hue);
    for (const y of [0.09, 2.42]) kit.box([6.2, 0.2, 2.5], [0, y, 0], hue);
    for (const x of [-1, 1])
      for (const z of [-1, 1]) kit.box([0.2, 2.5, 0.2], [x * 3.02, 1.25, z * 1.18], hue);
    for (const z of [-0.58, 0.58]) {
      kit.box([0.08, 2.1, 1.05], [3.07, 1.25, z], hue);
      for (const o of [-0.25, 0.25]) kit.box([0.06, 2.1, 0.06], [3.14, 1.25, z + o], '#dfe6e4');
    }
  });
}

function towerCrane(kit: SetKit, position: Vec, turn: number, height: number) {
  const hue = '#ffbe2f';
  kit.at(position, turn, () => {
    kit.box([3.4, 0.9, 3.4], [0, 0.45, 0], '#a9aca4');
    for (const x of [-0.7, 0.7])
      for (const z of [-0.7, 0.7]) kit.box([0.2, height, 0.2], [x, height / 2, z], hue);
    for (let y = 1.4, i = 0; y < height; y += 1.5, i++) {
      kit.box([1.6, 0.12, 1.6], [0, y, 0], '#e8a21f');
      kit.box([2, 0.12, 0.12], [0, y + 0.75, 0.7], hue, { rot: [0, 0, i % 2 ? 0.8 : -0.8] });
    }
    kit.box([1.7, 1.7, 1.8], [0.2, height + 0.7, 0.4], '#f3efe2');
    kit.box([1.72, 0.8, 1.5], [0.25, height + 0.9, 0.6], '#2f6079');
    kit.box([19, 0.3, 0.3], [6, height + 1.8, 0], hue);
    kit.box([19, 0.24, 0.24], [6, height + 3, 0], hue);
    for (let i = 0; i < 16; i++)
      kit.box([1.55, 0.12, 0.12], [-3 + i * 1.2, height + 2.4, 0], '#e8a21f', {
        rot: [0, 0, i % 2 ? 0.8 : -0.8],
      });
    kit.box([2.4, 1.7, 1.4], [-3, height + 1, 0], '#8c979a');
    kit.box([0.26, 5, 0.26], [0, height + 4, 0], hue);
    kit.box([0.07, 5, 0.07], [12.5, height - 0.7, 0], '#3c4a52');
    kit.box([0.6, 0.7, 0.4], [12.5, height - 3.4, 0], '#e2452f');
  });
}

/** Steel workshop with a sawtooth roof. */
function hangar(kit: SetKit, width: number, length: number, height: number) {
  const z = length / 2;
  kit.box([width, height, length], [0, height / 2, 0], '#7fa3b4');
  const ribs = Math.round(width / 0.6);
  for (let i = 0; i <= ribs; i++)
    kit.box(
      [0.16, height, 0.14],
      [-width / 2 + (i * width) / ribs, height / 2, z + 0.05],
      '#93b6c5',
    );
  const teeth = 4,
    tooth = width / teeth;
  for (let i = 0; i < teeth; i++) {
    const x = -width / 2 + i * tooth;
    kit.cut(
      [
        [x, height],
        [x + tooth, height],
        [x + tooth, height + 0.5],
        [x, height + 2.3],
      ],
      length,
      [0, 0, -z],
      '#5e8297',
    );
    kit.box([tooth + 0.2, 0.2, length + 0.6], [x + tooth / 2, height + 1.45, 0.1], '#e9eee8', {
      rot: [0, 0, -Math.atan2(1.8, tooth)],
    });
  }
  kit.box([width + 0.3, 0.4, length + 0.3], [0, height, 0], '#e9eee8');
  for (const x of [-width * 0.25, width * 0.25]) {
    kit.box([width * 0.36, height * 0.74, 0.1], [x, height * 0.37, z + 0.12], '#5d8da2');
    for (let i = 0; i < 7; i++)
      kit.box([width * 0.34, 0.07, 0.12], [x, height * 0.3 + i * 0.42, z + 0.14], '#7dabbd');
    for (const side of [-1, 1])
      kit.box(
        [0.3, height * 0.76, 0.24],
        [x + side * width * 0.18, height * 0.38, z + 0.14],
        '#ffbe2f',
      );
    kit.box([width * 0.39, 0.36, 0.26], [x, height * 0.76, z + 0.14], '#ffbe2f');
  }
}

function barrier(kit: SetKit, position: Vec, turn: number) {
  kit.at(position, turn, () => {
    kit.cut(
      [
        [-0.42, 0],
        [0.42, 0],
        [0.36, 0.22],
        [0.16, 0.42],
        [0.12, 1],
        [-0.12, 1],
        [-0.16, 0.42],
        [-0.36, 0.22],
      ],
      2.7,
      [-1.35, 0, 0],
      '#d8d6c9',
      [0, Math.PI / 2, 0],
    );
    for (let i = 0; i < 4; i++)
      kit.box([0.34, 0.3, 0.27], [-1 + i * 0.66, 0.82, 0], i % 2 ? '#26334a' : '#ffbe2f', {
        rot: [0, 0, 0],
      });
  });
}

function cone(kit: SetKit, x: number, z: number) {
  kit.box([0.62, 0.08, 0.62], [x, 0.04, z], '#26334a', { bevel: 0.03 });
  kit.rod([0.05, 0.23], 0.8, [x, 0.46, z], '#ff7a22');
  kit.rod([0.115, 0.16], 0.2, [x, 0.5, z], '#fff8e8');
}

function pipes(kit: SetKit, position: Vec, turn: number) {
  kit.at(position, turn, () => {
    for (const [x, y] of [
      [-1.1, 0.5],
      [0, 0.5],
      [1.1, 0.5],
      [-0.55, 1.42],
      [0.55, 1.42],
      [0, 2.34],
    ]) {
      kit.rod(0.5, 5, [x, y, 0], '#c9c6ba', { rot: [Math.PI / 2, 0, 0], segments: 18 });
      kit.rod(0.38, 5.04, [x, y, 0], '#4a5356', { rot: [Math.PI / 2, 0, 0], segments: 18 });
    }
  });
}

/** Everything that stands still. `finale` builds the backdrop close, for the parade. */
function buildSet(kind: ArenaKind, finale: boolean) {
  const kit = new SetKit();
  const onLand = (x: number, z: number, turn: number, build: () => void) =>
    kit.at([x, landHeight(x, z) - 0.25, z], turn, build);
  if (kind === 'barn') {
    if (finale) {
      onLand(-4.6, EDGE - 21, 0.16, () => barn(kit, 17, 16, 6.4));
      silo(kit, [-17, 0, EDGE - 20], 2.5, 11);
      silo(kit, [-22.2, 0, EDGE - 22], 2.2, 8.6, '#e8d8b8');
      windmill(kit, [18, 0, EDGE - 15], -0.35);
      fence(kit, 3, 47, EDGE, CREAM);
      fence(kit, -52, -8, EDGE, CREAM);
    } else {
      onLand(-11.5, EDGE - 46, 0.42, () => barn(kit, 15, 17, 5.6));
      onLand(-0.6, EDGE - 50, 0, () => silo(kit, [0, 0, 0], 2.3, 10.5));
      onLand(4.4, EDGE - 52, 0, () => silo(kit, [0, 0, 0], 2, 8, '#e8d8b8'));
      onLand(15.5, EDGE - 32, -0.3, () => windmill(kit, [0, 0, 0], 0));
      fence(kit, -52, 44, EDGE, CREAM);
    }
    for (const [x, y, z, turn] of [
      [9.6, 0, -9.4, 0.25],
      [11.3, 0, -9.7, -0.1],
      [10.4, 0.86, -9.5, 0.1],
      [12.9, 0, -8.6, 0.7],
    ])
      hayBale(kit, [x, y, z], turn);
  } else {
    if (finale) {
      kit.at([-6, 0, EDGE - 19], 0.12, () => hangar(kit, 21, 13, 7));
      towerCrane(kit, [14.5, 0, EDGE - 19], 0.35, 18);
      container(kit, [17, 0, EDGE - 4], 0.1, '#e5563c', '#b93f2c');
      container(kit, [17.4, 2.5, EDGE - 4.1], 0.04, '#2fa3b8', '#22798b');
      container(kit, [24.5, 0, EDGE - 5], -0.1, '#f2a93a', '#c98325');
      container(kit, [-19.5, 0, EDGE - 5], 0.14, '#2fa3b8', '#22798b');
    } else {
      kit.at([-9, 0, EDGE - 30], 0.4, () => hangar(kit, 19, 14, 6.4));
      towerCrane(kit, [7, 0, EDGE - 24], 0.5, 15);
      container(kit, [13.5, 0, EDGE - 4], 0.16, '#2fa3b8', '#22798b');
      container(kit, [13.8, 2.5, EDGE - 4.1], 0.1, '#e5563c', '#b93f2c');
      container(kit, [21, 0, EDGE - 5.5], -0.06, '#f2a93a', '#c98325');
      pipes(kit, [5.2, 0, EDGE - 4], 0.35);
    }
    for (let i = 0; i < 27; i++) barrier(kit, [-46 + i * 3.4, 0, EDGE], 0);
    for (const [x, z] of [
      [8.8, -8.6],
      [10.6, -8.2],
      [-6.2, -9.4],
    ])
      cone(kit, x, z);
    // Lane paint.
    for (const z of [-6.4, 4.4]) kit.box([90, 0.012, 0.16], [0, 0.007, z], '#ffd34f');
    for (let i = 0; i < 22; i++) kit.box([1.9, 0.012, 0.13], [-42 + i * 4, 0.007, -1], '#f5efdc');
  }
  return kit.build();
}

const cache = new Map<string, CanvasTexture>();
/** Five metres of floor that repeat without a seam. */
function floorTexture(kind: ArenaKind) {
  const known = cache.get(kind);
  if (known) return known;
  const px = 1024,
    canvas = document.createElement('canvas');
  canvas.width = canvas.height = px;
  const ctx = canvas.getContext('2d')!;
  const rng = new Random(kind === 'barn' ? 91 : 47);
  const barnFloor = kind === 'barn';
  ctx.fillStyle = barnFloor ? '#e3ad66' : '#c9c5b8';
  ctx.fillRect(0, 0, px, px);
  // Draw at both sides of an edge so the tile wraps.
  const wrapped = (x: number, y: number, reach: number, draw: () => void) => {
    for (const dx of [-px, 0, px])
      for (const dy of [-px, 0, px])
        if (x + dx > -reach && x + dx < px + reach && y + dy > -reach && y + dy < px + reach) {
          ctx.save();
          ctx.translate(x + dx, y + dy);
          draw();
          ctx.restore();
        }
  };
  const blotches = barnFloor
    ? ['rgba(190,128,62,.10)', 'rgba(250,205,132,.13)', 'rgba(160,100,48,.08)']
    : ['rgba(150,150,146,.10)', 'rgba(228,224,208,.14)', 'rgba(120,124,124,.07)'];
  for (let i = 0; i < 90; i++) {
    const r = 40 + rng.next() * 130;
    const hue = blotches[i % 3];
    wrapped(rng.next() * px, rng.next() * px, r, () => {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, hue);
      g.addColorStop(1, hue.replace(/[\d.]+\)$/, '0)'));
      ctx.fillStyle = g;
      ctx.fillRect(-r, -r, r * 2, r * 2);
    });
  }
  for (let i = 0; i < (barnFloor ? 1500 : 2200); i++) {
    const s = 0.8 + rng.next() * (barnFloor ? 2.6 : 1.4);
    ctx.fillStyle = barnFloor
      ? ['rgba(140,86,40,.35)', 'rgba(255,224,160,.5)', 'rgba(176,118,60,.4)'][i % 3]
      : ['rgba(110,112,110,.3)', 'rgba(244,242,230,.4)'][i % 2];
    ctx.beginPath();
    ctx.ellipse(rng.next() * px, rng.next() * px, s * 1.3, s, rng.next() * 3, 0, 7);
    ctx.fill();
  }
  if (barnFloor)
    for (let i = 0; i < 190; i++) {
      const length = 14 + rng.next() * 34,
        turn = rng.next() * 6.28,
        bend = (rng.next() - 0.5) * 12,
        hue = ['#f7d987', '#ffe9ab', '#d8a03f'][i % 3];
      wrapped(rng.next() * px, rng.next() * px, 60, () => {
        ctx.rotate(turn);
        ctx.lineCap = 'round';
        ctx.lineWidth = 4.4;
        ctx.strokeStyle = 'rgba(120,70,28,.28)';
        ctx.beginPath();
        ctx.moveTo(1, 3);
        ctx.quadraticCurveTo(length / 2, bend + 3, length, 3);
        ctx.stroke();
        ctx.lineWidth = 3;
        ctx.strokeStyle = hue;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(length / 2, bend, length, 0);
        ctx.stroke();
      });
    }
  else {
    // One expansion joint each way.
    for (const [a, b, w] of [
      ['rgba(96,98,98,.75)', 0, 5],
      ['rgba(246,244,232,.7)', 5, 3],
    ] as const) {
      ctx.fillStyle = a;
      ctx.fillRect(b, 0, w, px);
      ctx.fillRect(0, b, px, w);
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  cache.set(kind, texture);
  return texture;
}

/** Broad tones over the repeating floor, so the tile does not show. */
function floorGeometry(kind: ArenaKind) {
  const width = 130,
    depth = 76;
  const geometry = new PlaneGeometry(width, depth, 65, 38).rotateX(-Math.PI / 2);
  geometry.translate(0, 0, EDGE + depth / 2);
  const at = geometry.attributes.position,
    uv = geometry.attributes.uv,
    color = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i),
      z = at.getZ(i);
    uv.setXY(i, x / 5, z / 5);
    const tone = 0.86 + 0.22 * noise(x * 0.16 + 9, z * 0.2) + 0.08 * noise(x * 0.5, z * 0.5 + 4);
    const cool = noise(x * 0.09 + 30, z * 0.12 + 5) * (kind === 'barn' ? 0.08 : 0.04);
    color[i * 3] = tone * (1 + cool * 0.5);
    color[i * 3 + 1] = tone;
    color[i * 3 + 2] = tone * (1 - cool);
  }
  geometry.setAttribute('color', new BufferAttribute(color, 3));
  return geometry;
}

const LAND = { width: 420, depth: 210 };
function landHeight(x: number, z: number) {
  const away = EDGE - z;
  const rise = Math.max(0, away - 26) / 170;
  const near = noise(x * 0.018 + 3, z * 0.022) * 0.9 + noise(x * 0.041, z * 0.05 + 8) * 0.35;
  return -0.12 + rise ** 1.15 * (9 + near * 25);
}

let fields: CanvasTexture | undefined;
/** Patchwork fields with crop rows and hedges, seen across the hills. */
function fieldTexture() {
  if (fields) return fields;
  const w = 2048,
    h = 1024,
    canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rng = new Random(316);
  ctx.fillStyle = '#5f9a3f';
  ctx.fillRect(0, 0, w, h);
  const crops = [
    ['#86c04b', '#79b343'],
    ['#a7cc52', '#99bf49'],
    ['#efcb5b', '#e2ba4a'],
    ['#6eae47', '#63a240'],
    ['#d9b04f', '#cba144'],
    ['#93c85a', '#86bb50'],
    ['#7ab553', '#6fa94a'],
  ];
  // Rows of fields, each cut at different places; the canvas bottom is the near side.
  let y = h;
  for (let row = 0; y > 0; row++) {
    const tall = 118 - row * 3 + rng.next() * 40;
    let x = -rng.next() * 200;
    while (x < w) {
      const wide = 150 + rng.next() * 190;
      const [light, dark] = crops[Math.floor(rng.next() * crops.length)];
      const skew = (rng.next() - 0.5) * 26;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x + 5, y - 5);
      ctx.lineTo(x + wide - 5, y - 5 + skew * 0.3);
      ctx.lineTo(x + wide - 5 + skew, y - tall + 5);
      ctx.lineTo(x + 5 + skew, y - tall + 5);
      ctx.closePath();
      ctx.clip();
      ctx.fillStyle = light;
      ctx.fillRect(x - 40, y - tall - 20, wide + 80, tall + 40);
      ctx.strokeStyle = dark;
      ctx.lineWidth = 5;
      const lean = (rng.next() - 0.5) * 1.6;
      for (let i = -200; i < wide + 200; i += 13) {
        ctx.beginPath();
        ctx.moveTo(x + i, y);
        ctx.lineTo(x + i + lean * tall, y - tall);
        ctx.stroke();
      }
      ctx.restore();
      x += wide;
    }
    y -= tall;
  }
  fields = new CanvasTexture(canvas);
  fields.colorSpace = SRGBColorSpace;
  fields.anisotropy = 8;
  return fields;
}

function landGeometry() {
  const { width, depth } = LAND;
  const geometry = new PlaneGeometry(width, depth, 70, 42).rotateX(-Math.PI / 2);
  geometry.translate(0, 0, EDGE - depth / 2);
  const at = geometry.attributes.position;
  for (let i = 0; i < at.count; i++) at.setY(i, landHeight(at.getX(i), at.getZ(i)));
  geometry.computeVertexNormals();
  return geometry;
}

/** A round toy tree: overlapping crowns, darker underneath. */
function treeGeometry() {
  const parts: BufferGeometry[] = [];
  const add = (source: BufferGeometry, low: string, high: string, y0: number, y1: number) => {
    const part = source.index ? source.toNonIndexed() : source;
    part.deleteAttribute('uv');
    const at = part.attributes.position,
      paint = new Float32Array(at.count * 3),
      a = new Color(low),
      b = new Color(high),
      c = new Color();
    for (let i = 0; i < at.count; i++)
      c.lerpColors(a, b, Math.min(1, Math.max(0, (at.getY(i) - y0) / (y1 - y0)))).toArray(
        paint,
        i * 3,
      );
    part.setAttribute('color', new BufferAttribute(paint, 3));
    parts.push(part);
  };
  const trunk = new SetKit(0);
  trunk.rod([0.13, 0.2], 1.4, [0, 0.7, 0], '#ffffff', { segments: 7 });
  add(trunk.build(), '#5d3a22', '#8a5a36', 0, 1.4);
  for (const [x, y, z, r] of [
    [0, 1.75, 0, 0.95],
    [-0.62, 1.55, 0.18, 0.66],
    [0.66, 1.6, 0.1, 0.7],
    [0.02, 1.5, 0.6, 0.62],
    [0.02, 2.4, 0.05, 0.7],
  ]) {
    const crown = new IcosahedronGeometry(r, 2);
    crown.scale(1, 0.94, 1).translate(x, y, z);
    add(crown, '#8fb4a0', '#ffffff', 0.95, 2.5);
  }
  const tree = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return tree;
}

function Trees({ clear }: { clear: (x: number, z: number) => boolean }) {
  const mesh = useRef<InstancedMesh>(null);
  const geometry = useMemo(treeGeometry, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useLayoutEffect(() => {
    const trees = mesh.current!;
    const rng = new Random(2207),
      object = new Object3D(),
      color = new Color();
    let n = 0;
    for (let i = 0; i < 700 && n < TREES; i++) {
      // Rows along hedges, plus a few loose groups.
      const row = 9 + Math.floor(rng.next() ** 1.4 * 9) * 15;
      const z = EDGE - row - (rng.next() - 0.5) * 3,
        x = (rng.next() - 0.5) * (70 + row * 1.7);
      if (noise(x * 0.07 + row, row * 0.31) < 0.46 || clear(x, z)) continue;
      const scale = 1.35 + rng.next() * 1.25;
      object.position.set(x, landHeight(x, z) - 0.15, z);
      object.rotation.set(0, rng.next() * 6.28, 0);
      object.scale.set(scale, scale * (0.9 + rng.next() * 0.3), scale);
      object.updateMatrix();
      trees.setMatrixAt(n, object.matrix);
      color.set(['#63b446', '#84c94c', '#55a452', '#a9d24e', '#f0ab3c'][i % 17 === 0 ? 4 : i % 4]);
      trees.setColorAt(n++, color);
    }
    trees.count = n;
    trees.instanceMatrix.needsUpdate = true;
    if (trees.instanceColor) trees.instanceColor.needsUpdate = true;
    trees.computeBoundingSphere();
  }, [clear]);
  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, TREES]}>
      <meshStandardMaterial vertexColors roughness={0.9} />
    </instancedMesh>
  );
}
const TREES = 84;

/** Loose straw or gravel that gives the floor a crisp grain close to the camera. */
function Litter({ kind }: { kind: ArenaKind }) {
  const mesh = useRef<InstancedMesh>(null);
  const count = kind === 'barn' ? 420 : 60;
  useLayoutEffect(() => {
    const litter = mesh.current!;
    const rng = new Random(640),
      object = new Object3D(),
      color = new Color();
    for (let i = 0; i < count; i++) {
      const a = rng.next() * 6.28,
        r = 1 + rng.next() ** 0.7 * 15;
      object.position.set(Math.cos(a) * r, 0.012, Math.sin(a) * r * 0.8 + 2);
      object.rotation.set(0, rng.next() * 6.28, (rng.next() - 0.5) * 0.3);
      if (kind === 'barn') object.scale.set(0.14 + rng.next() * 0.2, 0.014, 0.018);
      else object.scale.setScalar(0.02 + rng.next() * 0.035);
      object.updateMatrix();
      litter.setMatrixAt(i, object.matrix);
      color.set(
        kind === 'barn' ? ['#ffe19a', '#f3c55c', '#d49a3e'][i % 3] : ['#aaa89d', '#8d8f8b'][i % 2],
      );
      litter.setColorAt(i, color);
    }
    litter.instanceMatrix.needsUpdate = true;
    litter.instanceColor!.needsUpdate = true;
    litter.computeBoundingSphere();
  }, [kind, count]);
  return (
    <instancedMesh key={kind} ref={mesh} args={[undefined, undefined, count]} receiveShadow>
      {kind === 'barn' ? <boxGeometry /> : <icosahedronGeometry args={[1, 0]} />}
      <meshStandardMaterial roughness={0.95} />
    </instancedMesh>
  );
}

const clearTitle = (x: number, z: number) =>
  // Nothing dark or busy behind the logo and the menu: only far, small trees there.
  z > EDGE - 14 || (x < (z - 9) * 0.27 && z > EDGE - 75) || (x > -24 && x < 9 && z > EDGE - 62);
const clearFinale = (x: number, z: number) => (x > -30 && x < 20 && z > EDGE - 34) || z > EDGE - 14;

/** Floor, buildings, fields, hills and trees of the title and victory pictures. */
export function StageSet({ kind, finale }: { kind: ArenaKind; finale: boolean }) {
  const parts = useMemo(
    () => ({ set: buildSet(kind, finale), floor: floorGeometry(kind), land: landGeometry() }),
    [kind, finale],
  );
  useEffect(() => () => Object.values(parts).forEach((part) => part.dispose()), [parts]);
  return (
    <>
      <mesh geometry={parts.set} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.72} />
      </mesh>
      <mesh geometry={parts.floor} receiveShadow>
        <meshStandardMaterial map={floorTexture(kind)} vertexColors roughness={0.95} />
      </mesh>
      <mesh geometry={parts.land}>
        <meshStandardMaterial map={fieldTexture()} roughness={1} />
      </mesh>
      <Trees clear={finale ? clearFinale : clearTitle} />
      <Litter kind={kind} />
    </>
  );
}
