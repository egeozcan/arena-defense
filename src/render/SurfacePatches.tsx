import { memo, useEffect, useMemo } from 'react';
import { BufferGeometry, type CanvasTexture, Float32BufferAttribute } from 'three';
import type { SurfacePatch } from '../sim/data';
import { LETTERING, letteringReady } from './fonts';
import { Painter } from './paint-kit';

// Painted for the middle size of patch and stretched a little to fit the others.
const [WIDTH, DEPTH] = [7, 5];

function rough(p: Painter) {
  const { ctx } = p;
  // The torn rim reaches the true edge of the slow ground, never past it.
  p.blob(WIDTH / 2, DEPTH / 2, WIDTH / 2 - 0.04, DEPTH / 2 - 0.04, 0.09, 44, 9);
  ctx.fillStyle = '#6d5642';
  ctx.fill();
  p.blob(WIDTH / 2, DEPTH / 2, WIDTH / 2 - 0.2, DEPTH / 2 - 0.18, 0.11, 40, 8);
  ctx.fillStyle = '#8b7055';
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 46; i++)
    p.stain(
      p.rng.next() * WIDTH,
      p.rng.next() * DEPTH,
      p.between(0.4, 1.3),
      p.between(0.3, 0.9),
      p.pick(['74,54,38', '166,138,104', '112,88,64']),
      0.4,
      p.between(-0.8, 0.8),
    );
  // Churned clods in every direction, each lit from the same side, and loose stones.
  for (let i = 0; i < 210; i++) {
    const clod = i < 90;
    const [x, z, r, turn] = [
      p.rng.next() * WIDTH,
      p.rng.next() * DEPTH,
      clod ? p.between(0.12, 0.3) : p.between(0.04, 0.12),
      p.between(-1.2, 1.2),
    ];
    const top = clod
      ? p.pick(['#977a5b', '#8f7356', '#a2866a'])
      : p.pick(['#ab9f8b', '#968b7a', '#bfb49f']);
    for (const [shift, color, alpha] of [
      [0.06, '#443123', clod ? 0.42 : 0.55],
      [0, top, clod ? 0.75 : 0.95],
    ] as const) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x + shift * 0.8, z + shift, r, r * 0.68, turn, 0, 7);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function oil(p: Painter) {
  const { ctx } = p;
  p.blob(WIDTH / 2, DEPTH / 2, WIDTH / 2 - 0.04, DEPTH / 2 - 0.04, 0.12, 22, 6);
  ctx.fillStyle = '#20242f';
  ctx.globalAlpha = 0.6;
  ctx.fill();
  ctx.globalAlpha = 1;
  p.blob(WIDTH / 2, DEPTH / 2, WIDTH / 2 - 0.2, DEPTH / 2 - 0.18, 0.14, 20, 5);
  ctx.save();
  ctx.fillStyle = '#2b303d';
  ctx.fill();
  ctx.clip();
  // The colours that float on spilt oil: long smears that run into one another.
  const films = ['86,112,160', '126,100,164', '160,112,140', '164,146,98', '94,152,140'];
  for (let i = 0; i < 15; i++)
    p.stain(
      WIDTH * (0.08 + (i / 15) * 0.86) + p.between(-0.3, 0.3),
      DEPTH * (0.24 + 0.36 * Math.abs(Math.sin(i * 1.9))),
      p.between(0.9, 1.7),
      p.between(0.16, 0.36),
      films[i % films.length],
      0.42,
      -0.5 + p.between(-0.16, 0.16),
    );
  p.stain(2.4, 1.1, 2, 0.32, '200,224,238', 0.5, -0.34);
  p.stain(4.9, 2.1, 1.1, 0.16, '200,224,238', 0.4, -0.34);
  ctx.restore();
}

const painted = new Map<SurfacePatch['kind'], CanvasTexture>();
// Drawn locally: a text loader that fetches fonts would hold back the whole
// arena, or leave it blank when its host is unreachable.
function patchTexture(kind: SurfacePatch['kind']) {
  const cached = painted.get(kind);
  if (cached) return cached;
  const p = new Painter(WIDTH, DEPTH, 60, kind === 'oil' ? 77 : 841);
  if (kind === 'oil') oil(p);
  else rough(p);
  const word = kind === 'oil' ? 'OIL' : 'ROUGH';
  const letter = () => {
    const { ctx } = p;
    ctx.font = `400 1px ${LETTERING}`;
    ctx.save();
    ctx.translate(WIDTH / 2, DEPTH - 0.72);
    ctx.scale(0.72, 0.72);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 0.24;
    ctx.strokeStyle = kind === 'oil' ? '#141826' : '#3e2b1b';
    ctx.fillStyle = kind === 'oil' ? '#bfe0ec' : '#ffe2a3';
    ctx.strokeText(word, 0, 0);
    ctx.fillText(word, 0, 0);
    ctx.restore();
  };
  letter();
  const texture = p.texture();
  void letteringReady.then(() => {
    letter();
    texture.needsUpdate = true;
  });
  painted.set(kind, texture);
  return texture;
}

/** One flat geometry for all patches of a kind. */
function ground(patches: SurfacePatch[]) {
  const at: number[] = [],
    uv: number[] = [];
  for (const { x, z, w, d } of patches)
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 1],
    ]) {
      at.push(x + (u - 0.5) * w, 0, z + (0.5 - v) * d);
      uv.push(u, v);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(at, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Slow and slippery ground, one draw call per kind. Each patch is painted right up to the edge
 * the vehicles feel.
 */
export const SurfacePatches = memo(function SurfacePatches({
  patches,
}: {
  patches: SurfacePatch[];
}) {
  const kinds = useMemo(
    () =>
      [...new Set(patches.map((p) => p.kind))].map((kind) => ({
        kind,
        map: patchTexture(kind),
        geometry: ground(patches.filter((p) => p.kind === kind)),
      })),
    [patches],
  );
  useEffect(
    () => () => {
      for (const { geometry } of kinds) geometry.dispose();
    },
    [kinds],
  );
  return (
    <group position={[0, 0.045, 0]}>
      {kinds.map(({ kind, map, geometry }) => (
        <mesh key={kind} geometry={geometry} receiveShadow raycast={() => null}>
          <meshLambertMaterial map={map} transparent depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
});
