import { CanvasTexture, SRGBColorSpace } from 'three';
import { Random } from '../sim/data';
import { LETTERING, letteringReady } from './fonts';
import type { Vec } from './vehicle-parts';

/** Who built the fleet. */
export const MAKER = 'DUCKWORTH';

const SHEET = [512, 96] as const;
const painted = new Map<string, CanvasTexture>();

/** Letters laid on through a stencil years ago: they fill the sheet, and some have flaked. */
function stencilled(text: string, color: string) {
  const key = text + color;
  const cached = painted.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  const [w, h] = SHEET;
  [canvas.width, canvas.height] = SHEET;
  const ctx = canvas.getContext('2d')!;
  const letter = () => {
    const rng = new Random(text.length * 97);
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    ctx.font = `400 ${h * 1.12}px ${LETTERING}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.translate(w / 2, h * 0.54);
    ctx.scale((w * 0.97) / ctx.measureText(text).width, 1);
    ctx.fillText(text, 0, 0);
    ctx.restore();
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 70; i++) {
      const size = 1 + rng.next() ** 3 * 9;
      ctx.beginPath();
      ctx.ellipse(
        rng.next() * w,
        rng.next() * h,
        size,
        size * (0.4 + rng.next() * 0.5),
        rng.next() * 3,
        0,
        7,
      );
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  };
  letter();
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  void letteringReady.then(() => {
    letter();
    texture.needsUpdate = true;
  });
  painted.set(key, texture);
  return texture;
}

/** A word painted straight onto the metal. It reads along +x and faces +z before it is turned. */
export function Lettering({
  text = MAKER,
  at,
  turn,
  size: [w, h],
  color = '#17303d',
}: {
  text?: string;
  at: Vec;
  turn?: Vec;
  size: [number, number];
  color?: string;
}) {
  return (
    <mesh position={at} rotation={turn} receiveShadow>
      <planeGeometry args={[w, h]} />
      <meshStandardMaterial
        map={stencilled(text, color)}
        transparent
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-1}
        roughness={0.5}
      />
    </mesh>
  );
}
