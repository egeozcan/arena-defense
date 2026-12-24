import { memo, useEffect, useMemo } from 'react';
import { BufferGeometry, type CanvasTexture, Float32BufferAttribute } from 'three';
import type { SurfacePatch } from '../sim/data';
import { LETTERING, letteringReady } from './fonts';
import { groundMaterial } from './ground-material';
import { useQuality } from './motion';
import { Painter } from './paint-kit';
import { Pools } from './Pools';
import { PropKit } from './prop-kit';
import { propPaint } from './surface-paint';

// Painted for the middle size of patch and stretched a little to fit the others.
const [WIDTH, DEPTH] = [7, 5];
const LABEL: [number, number] = [2.6, 0.9];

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
  // Ruts, dug by everything that got stuck here before.
  p.tracks([-0.5, 1.4, 2, 2.4, 4.4, 0.8, 7.5, 2], '#3a281a', 0.6, { width: 0.42 });
  p.tracks([-0.5, 3.9, 2.4, 3, 4.6, 4.4, 7.5, 3.4], '#3a281a', 0.5, { width: 0.42 });
  ctx.restore();
}

let churned: CanvasTexture | undefined;
function roughTexture() {
  if (churned) return churned;
  const p = new Painter(WIDTH, DEPTH, 60, 841);
  rough(p);
  return (churned = p.texture());
}

const NAMES = { oil: 'OIL', rough: 'ROUGH' } as const;
const lettered = new Map<SurfacePatch['kind'], CanvasTexture>();
/** The word a ground crew sprays beside a patch, with the overspray of its stencil. */
// Drawn locally: a text loader that fetches fonts would hold back the whole
// arena, or leave it blank when its host is unreachable.
function stencil(kind: SurfacePatch['kind']) {
  const cached = lettered.get(kind);
  if (cached) return cached;
  const p = new Painter(LABEL[0], LABEL[1], 90, 5);
  const { ctx } = p;
  const letter = () => {
    ctx.clearRect(0, 0, ...LABEL);
    ctx.save();
    ctx.translate(LABEL[0] / 2, LABEL[1] / 2);
    ctx.font = `400 0.78px ${LETTERING}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff1d2';
    ctx.shadowColor = 'rgba(30,20,16,0.75)';
    ctx.shadowBlur = 9;
    ctx.fillText(NAMES[kind], 0, 0.03);
    ctx.restore();
  };
  letter();
  const texture = p.texture();
  void letteringReady.then(() => {
    letter();
    texture.needsUpdate = true;
  });
  lettered.set(kind, texture);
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

/** Stones and clods that lie on torn ground, low enough to drive over. */
function Rubble({ patches }: { patches: SurfacePatch[] }) {
  const rich = useQuality() === 'high';
  const geometry = useMemo(() => {
    const k = new PropKit(57);
    for (const { x, z, w, d } of patches)
      for (let i = 0; i < w * d * 1.1; i++) {
        const [a, r, s] = [k.random() * 6.28, Math.sqrt(k.random()) * 0.46, k.random()];
        k.ball(x + Math.cos(a) * r * w, 0.02, z + Math.sin(a) * r * d, 0.07 + s * s * 0.17, {
          color: ['#8a6c4e', '#a08a6e', '#6f5640', '#b3a68e'][i % 4],
          flat: 0.6,
          ry: a,
          made: 'stone',
        });
      }
    return k.build();
  }, [patches]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh
      geometry={geometry}
      material={propPaint(rich)}
      castShadow
      receiveShadow
      raycast={() => null}
    />
  );
}

/** Slow and slippery ground. Each patch reaches right up to the edge the vehicles feel. */
export const SurfacePatches = memo(function SurfacePatches({
  patches,
  labels,
}: {
  patches: SurfacePatch[];
  /** Names beside the patches, for whoever plans from above. */
  labels: boolean;
}) {
  const rich = useQuality() === 'high';
  const made = useMemo(() => {
    const of = (kind: SurfacePatch['kind']) => patches.filter((p) => p.kind === kind);
    const names = (['oil', 'rough'] as const).map((kind) => ({
      kind,
      geometry: ground(
        of(kind).map((p) => ({ ...p, z: p.z + p.d / 2 + 0.42, w: LABEL[0], d: LABEL[1] })),
      ),
    }));
    return { oil: of('oil'), rough: of('rough'), torn: ground(of('rough')), names };
  }, [patches]);
  const churnedGround = useMemo(() => {
    const material = groundMaterial({ map: roughTexture(), bed: 'earth', rich });
    material.transparent = true;
    material.depthWrite = false;
    return material;
  }, [rich]);
  useEffect(
    () => () => {
      made.torn.dispose();
      for (const { geometry } of made.names) geometry.dispose();
    },
    [made],
  );
  useEffect(() => () => churnedGround.dispose(), [churnedGround]);
  return (
    <group>
      {made.oil.length > 0 && <Pools kind="oil" places={made.oil} y={0.045} />}
      {made.rough.length > 0 && (
        <>
          <mesh
            geometry={made.torn}
            material={churnedGround}
            position={[0, 0.04, 0]}
            receiveShadow
            raycast={() => null}
          />
          <Rubble patches={made.rough} />
        </>
      )}
      {labels &&
        made.names.map(({ kind, geometry }) => (
          <mesh key={kind} geometry={geometry} position={[0, 0.05, 0]} raycast={() => null}>
            <meshBasicMaterial map={stencil(kind)} transparent opacity={0.85} depthWrite={false} />
          </mesh>
        ))}
    </group>
  );
});
