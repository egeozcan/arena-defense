import { CanvasTexture, SRGBColorSpace } from 'three';
import { Random } from '../sim/data';
import { Box, Enamel, type Vec } from './vehicle-parts';
import { bentTine, roundness, turned } from './vehicle-shapes';

export const ink = '#203741',
  steel = '#677d83',
  silver = '#c7d2d8',
  gold = '#ffb737',
  ivory = '#fff0cc';
const axes: Record<'x' | 'y' | 'z', Vec> = {
  x: [0, 0, -Math.PI / 2],
  y: [0, 0, 0],
  z: [Math.PI / 2, 0, 0],
};

export function Shaft({
  at,
  axis,
  r,
  length,
  color,
  end = r,
  facets = roundness(Math.max(r, end)),
  cast = true,
}: {
  at: Vec;
  axis: keyof typeof axes;
  r: number;
  length: number;
  color: string;
  end?: number;
  facets?: number;
  /** Off for what is barely proud of its ground: a shadow that thin only comes out ragged. */
  cast?: boolean;
}) {
  return (
    <mesh
      geometry={turned(end, r, length, facets, Math.min(0.014, Math.min(r, end) * 0.18))}
      position={at}
      rotation={axes[axis]}
      castShadow={cast}
      receiveShadow
    >
      <Enamel color={color} />
    </mesh>
  );
}

export function Bead({ at, r, wire, color }: { at: Vec; r: number; wire: number; color: string }) {
  return (
    <mesh position={at} castShadow receiveShadow>
      <torusGeometry args={[r, wire, 10, r > 0.3 ? 48 : 28]} />
      <Enamel color={color} />
    </mesh>
  );
}

/**
 * Both pickups turn as one: discs on a common shaft carry round bars, and the bars carry fingers of
 * spring steel, so that no finger ever leaves its rail.
 */
export function Pickup({ compact = false }: { compact?: boolean }) {
  const half = compact ? 0.71 : 1.48;
  const r = compact ? 0.17 : 0.29;
  const arms = compact ? 4 : 5;
  const fingers = compact ? 8 : 15;
  const discs = compact ? [-0.62, 0, 0.62] : [-1.42, -0.48, 0.48, 1.42];
  const turns = Array.from({ length: arms }, (_, i) => (i * Math.PI * 2) / arms);
  return (
    <>
      <Shaft at={[0, 0, 0]} axis="x" r={compact ? 0.062 : 0.07} length={2 * half} color={ink} />
      {discs.map((x) => (
        <group key={x}>
          <Shaft at={[x, 0, 0]} axis="x" r={r * 0.42} length={0.05} color={gold} facets={20} />
          <Shaft at={[x, 0, 0]} axis="x" r={r * 0.3} length={0.072} color={steel} facets={20} />
          <mesh position={[x, 0, 0]} rotation={[0, Math.PI / 2, 0]} castShadow receiveShadow>
            <torusGeometry args={[r * 0.98, compact ? 0.014 : 0.02, 8, 36]} />
            <Enamel color={gold} />
          </mesh>
          {turns.map((a) => (
            <Box
              key={a}
              position={[x, Math.cos(a) * r * 0.68, Math.sin(a) * r * 0.68]}
              rotation={[a, 0, 0]}
              size={[0.024, r * 0.66, compact ? 0.05 : 0.072]}
              color={gold}
            />
          ))}
        </group>
      ))}
      {turns.map((a) => (
        <group key={a} rotation={[a, 0, 0]}>
          <Shaft
            at={[0, r, 0]}
            axis="x"
            r={compact ? 0.02 : 0.026}
            length={2 * half - 0.04}
            color={compact ? ivory : silver}
          />
          {Array.from({ length: fingers }, (_, n) => {
            const x = ((n + 0.5) / fingers - 0.5) * (2 * half - 0.12);
            return (
              <group key={n} position={[x, r, 0]}>
                <Shaft at={[0, 0, 0]} axis="x" r={0.034} length={0.034} color={ink} facets={10} />
                <mesh
                  geometry={bentTine(0.0105, compact ? 0.12 : 0.17, compact ? 0.05 : 0.075)}
                  castShadow
                  receiveShadow
                >
                  <Enamel color={compact ? gold : silver} />
                </mesh>
              </group>
            );
          })}
        </group>
      ))}
    </>
  );
}

type Emblem = 'dial' | 'wheat' | 'air';
type Pattern = Emblem | 'tank' | 'straw';
const textures = new Map<Pattern, CanvasTexture>();

// Screen-print artwork stays sharp in the garage and mips down to a single
// colour accent on the arena camera. Only one texture per design for the fleet.
export function farmTexture(mark: Pattern) {
  const cached = textures.get(mark);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = mark === 'tank' ? 1024 : mark === 'straw' ? 512 : 256;
  canvas.height = mark === 'straw' ? 512 : 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = mark === 'dial' ? ivory : ink;
  ctx.fillRect(0, 0, 256, 256);
  if (mark === 'straw') {
    const random = new Random(111);
    ctx.fillStyle = '#9a6424';
    ctx.fillRect(0, 0, 512, 512);
    // Stalk over stalk, the deep ones in shade: each has a dark side and a lit back.
    const COUNT = 1500;
    ctx.lineCap = 'round';
    for (let i = 0; i < COUNT; i++) {
      const up = i / COUNT,
        long = 60 + random.next() * 90,
        wide = 4 + random.next() * 5,
        lean = (random.next() - 0.5) * 0.5,
        bow = (random.next() - 0.5) * 12;
      const [x, y] = [random.next() * 560 - 80, random.next() * 512];
      const [ex, ey] = [x + Math.cos(lean) * long, y + Math.sin(lean) * long];
      const tone = (light: number) => `hsl(${38 + random.next() * 6} ${66 + up * 14}% ${light}%)`;
      const stalk = (dy: number, width: number, color: string) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(x, y + dy);
        ctx.quadraticCurveTo((x + ex) / 2, (y + ey) / 2 + bow + dy, ex, ey + dy);
        ctx.stroke();
      };
      const light = 36 + up * 24 + random.next() * 8;
      stalk(wide * 0.45, wide, `rgba(94,54,14,${0.35 + up * 0.25})`);
      stalk(0, wide, tone(light));
      stalk(-wide * 0.2, wide * 0.36, tone(Math.min(86, light + 14)));
    }
  } else if (mark === 'tank') {
    // The seam follows the underside of the drum. The scale and water drop
    // sit on the two curved shoulders between the retaining straps.
    ctx.fillStyle = '#e2eeae';
    ctx.fillRect(0, 0, 1024, 256);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(512 + side * 138, 128);
      ctx.rotate((-side * Math.PI) / 2);
      ctx.fillStyle = '#23675a';
      for (let i = 0; i < 9; i++) ctx.fillRect(-57, -40 + i * 10, i % 4 ? 16 : 27, 4);
      ctx.beginPath();
      ctx.moveTo(20, -49);
      ctx.bezierCurveTo(10, -21, -17, -9, -17, 9);
      ctx.bezierCurveTo(-17, 58, 57, 58, 57, 9);
      ctx.bezierCurveTo(57, -9, 30, -21, 20, -49);
      ctx.fill();
      ctx.strokeStyle = '#b7ea7c';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(20, 9, 23, 0, Math.PI * 0.52);
      ctx.stroke();
      ctx.restore();
    }
  } else if (mark === 'dial') {
    ctx.translate(128, 128);
    ctx.lineWidth = 19;
    for (const [i, color] of ['#3bafa8', '#db982c', '#e84b37'].entries()) {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, 96, Math.PI * (0.78 + i * 0.48), Math.PI * (1.25 + i * 0.48));
      ctx.stroke();
    }
    for (let n = 0; n < 19; n++) {
      ctx.save();
      ctx.rotate((n - 9) * Math.PI * 0.08);
      ctx.fillStyle = ink;
      ctx.fillRect(-3, -111, 6, n % 3 ? 12 : 32);
      ctx.restore();
    }
    ctx.fillRect(-24, 56, 48, 8);
  } else {
    ctx.translate(128, 128);
    ctx.strokeStyle = mark === 'wheat' ? gold : ivory;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(0, 0, 115, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle;
    if (mark === 'wheat') {
      ctx.rotate(0.35);
      ctx.fillRect(-5, -52, 10, 139);
      for (let i = 0; i < 3; i++) {
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.ellipse(side * 27, i * 34 - 29, 13, 31, -side * 0.85, 0, 2 * Math.PI);
          ctx.fill();
        }
      }
      ctx.beginPath();
      ctx.ellipse(0, -69, 14, 25, 0, 0, 2 * Math.PI);
      ctx.fill();
    } else {
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.moveTo(-3, -12);
        ctx.bezierCurveTo(-84, -27, -6, -132, 49, -62);
        ctx.quadraticCurveTo(10, -66, -3, -12);
        ctx.fill();
      }
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.anisotropy = 4;
  texture.colorSpace = SRGBColorSpace;
  textures.set(mark, texture);
  return texture;
}

export function Badge({ mark, r }: { mark: Emblem; r: number }) {
  return (
    <mesh receiveShadow>
      <circleGeometry args={[r, 32]} />
      <meshStandardMaterial map={farmTexture(mark)} roughness={0.5} />
    </mesh>
  );
}
