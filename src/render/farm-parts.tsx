import { CanvasTexture, SRGBColorSpace } from 'three';
import { Random } from '../sim/data';
import { Box, Enamel, type Vec } from './vehicle-parts';
import { roundness, turned } from './vehicle-shapes';

export const ink = '#203741',
  steel = '#677d83',
  silver = '#d1dfd7',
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
}: {
  at: Vec;
  axis: keyof typeof axes;
  r: number;
  length: number;
  color: string;
  end?: number;
  facets?: number;
}) {
  return (
    <mesh
      geometry={turned(end, r, length, facets, Math.min(0.014, Math.min(r, end) * 0.18))}
      position={at}
      rotation={axes[axis]}
      castShadow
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

// Both pickups use a common shaft and offset spiders that carry the tine bars.
// One parent rotor animates the whole assembly so teeth never separate from their rails.
export function Pickup({ compact = false }: { compact?: boolean }) {
  const half = compact ? 0.71 : 1.48;
  const r = compact ? 0.17 : 0.29;
  const arms = compact ? 4 : 5;
  const fingers = compact ? 6 : 12;
  return (
    <>
      <Shaft at={[0, 0, 0]} axis="x" r={0.087} length={2 * half} color={ink} />
      {Array.from({ length: arms }, (_, i) => (
        <group key={i} rotation={[(i * Math.PI * 2) / arms, 0, 0]}>
          <Box
            position={[0, r, 0]}
            size={[2 * half, 0.043, 0.052]}
            color={compact ? ivory : steel}
          />
          {(compact ? [-0.61, 0.61] : [-1.4, -0.48, 0.48, 1.4]).map((x) => (
            <Box key={x} position={[x, r / 2, 0]} size={[0.043, r, 0.064]} color={gold} />
          ))}
          {Array.from({ length: fingers }, (_, n) => (
            <Box
              key={n}
              position={[(n - (fingers - 1) / 2) * 0.23, r + 0.048, -0.021]}
              size={[0.029, 0.128, 0.026]}
              rotation={[-0.42, 0, 0]}
              color={compact ? gold : silver}
            />
          ))}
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
  canvas.width = mark === 'tank' ? 1024 : 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = mark === 'dial' ? ivory : ink;
  ctx.fillRect(0, 0, 256, 256);
  if (mark === 'straw') {
    const random = new Random(111);
    ctx.fillStyle = '#d69939';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1900; i++) {
      ctx.strokeStyle = ['#6743258c', '#ffc64cb0', '#fff3b9a1', '#ffe983ca'][i % 4];
      ctx.lineWidth = 0.8 + random.next() * 2.5;
      const x = random.next() * 300 - 44,
        y = random.next() * 256;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + random.next() * 34 + 8, y + random.next() * 14 - 7);
      ctx.stroke();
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
