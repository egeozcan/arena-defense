import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { Random } from '../sim/data';

type Finish = 'drum' | 'blade' | 'warning';
const cache = new Map<Finish, CanvasTexture>();

// The drum's stripes meet across the lathe seam. Each helix has a narrow
// keyline so the direction of rotation is readable even at low speed.
function drum(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#fff2d6';
  ctx.fillRect(0, 0, 1024, 512);
  ctx.save();
  ctx.transform(1, 0, 0.94, 1, 0, 0);
  for (let x = -512; x < 1024; x += 512) {
    ctx.fillStyle = '#ee682f';
    ctx.fillRect(x, 0, 206, 512);
    ctx.fillStyle = '#ffae36';
    ctx.fillRect(x - 53, 0, 40, 512);
    ctx.fillStyle = '#254854';
    ctx.fillRect(x + 224, 0, 14, 512);
  }
  ctx.restore();
}

function blade(ctx: CanvasRenderingContext2D, rng: Random) {
  const patina = ctx.createLinearGradient(0, 0, 0, 512);
  for (const [stop, color] of [
    [0, '#56636b'],
    [0.09, '#d7e2e8'],
    [0.32, '#95a6aa'],
    [0.64, '#4d6170'],
    [0.87, '#8a9b9f'],
    [1, '#534539'],
  ] as const)
    patina.addColorStop(stop, color);
  ctx.fillStyle = patina;
  ctx.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 1450; i++) {
    ctx.strokeStyle = i % 2 ? '#f2fbff2c' : '#23384325';
    const y = rng.next() * 600;
    const x = rng.next() * 1024;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + rng.next() * 10 - 5, y - rng.next() * 135);
    ctx.stroke();
  }
}

export function finish(name: Finish) {
  const cached = cache.get(name);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = name === 'warning' ? 192 : 512;
  const ctx = canvas.getContext('2d')!;
  const rng = new Random(1729);
  if (name === 'drum') drum(ctx);
  if (name === 'blade') blade(ctx, rng);
  if (name === 'warning') {
    ctx.fillStyle = '#ffca38';
    ctx.fillRect(0, 0, 1024, 192);
    ctx.save();
    ctx.transform(1, 0, -0.75, 1, 0, 0);
    ctx.fillStyle = '#20333e';
    for (let x = 0; x <= 1024; x += 256) ctx.fillRect(x, 0, 128, 192);
    ctx.restore();
  }
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = i % 2 ? '#42270e21' : '#fffad922';
    ctx.fillRect(rng.next() * 1024, rng.next() * canvas.height, 1 + rng.next() * 3, 1);
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  cache.set(name, texture);
  return texture;
}
