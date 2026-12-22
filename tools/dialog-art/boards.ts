import { Shape } from 'three';
import { Random } from '../../src/sim/data';
import { enamelTexture } from '../../src/render/vehicle-finishes';
import { type Model, outline, painted, panel } from './model';
import type { Still } from './props';

/**
 * Frames and signs of the dialogs, seen from the front and a little from below. CSS cuts each in
 * nine and stretches the middle parts, so everything of note stays near a corner.
 * One unit is 100 pixels of the picture.
 */
const front = (height: number): Still['view'] => ({
  from: [0, -9, 60],
  to: [0, 0, 0],
  fov: (Math.atan(height / 2 / Math.hypot(9, 60)) * 360) / Math.PI,
});

function bolt(m: Model, x: number, y: number, z: number, r: number, turn: number) {
  m.rod(r * 1.45, 0.02, [x, y, z], '#7886a4', { finish: 'steel', rot: [Math.PI / 2, 0, 0] });
  m.at([x, y, z], [0, 0, turn], () => {
    const hex = Array.from({ length: 6 }, (_, i): [number, number] => {
      const a = (i / 6) * Math.PI * 2;
      return [Math.cos(a) * r, Math.sin(a) * r];
    });
    m.cut(outline(hex), 0.06, [0, 0, 0], '#c3cee0', { finish: 'steel', r: 0.014 });
  });
}

/** A chip of missing paint: a small uneven patch of bare metal. */
function chip(m: Model, rng: Random, x: number, y: number, z: number, size: number, color: string) {
  const patch = Array.from({ length: 9 }, (_, i): [number, number] => {
    const a = (i / 9) * Math.PI * 2,
      r = size * (0.45 + rng.next() * 0.65);
    return [x + Math.cos(a) * r * 1.5, y + Math.sin(a) * r];
  });
  m.cut(outline(patch), 0.004, [0, 0, z], color, { finish: 'steel', r: 0.001 });
}

/** The panel of a dialog: enamelled steel with a raised rim, bolted at its corners. */
const plate: Still = {
  view: front(4.8),
  build(m) {
    const [w, h] = [4.56, 4.5];
    const rng = new Random(77);
    m.at([0, 0.05, 0], 0, () => {
      m.cut(panel(w, h, 0.2), 0.52, [0, 0, -0.52], '#10183a', { finish: 'matte', r: 0.05 });
      m.cut(panel(w - 0.03, h - 0.03, 0.19), 0.05, [0, 0, -0.02], '#12265f', {
        finish: 'plastic',
        r: 0.02,
      });
      const rim = panel(w - 0.02, h - 0.02, 0.19);
      const [x, y, c] = [w / 2 - 0.14, h / 2 - 0.14, 0.27];
      // Wider at the corners, where the bolts go.
      const inner = outline([
        [-x + c, -y],
        [-x, -y + c],
        [-x, y - c],
        [-x + c, y],
        [x - c, y],
        [x, y - c],
        [x, -y + c],
        [x - c, -y],
      ]);
      rim.holes.push(inner);
      m.cut(rim, 0.09, [0, 0, 0.02], '#2f468c', {
        map: enamelTexture(),
        finish: 'plastic',
        r: 0.026,
      });
      for (const sx of [-1, 1])
        for (const sy of [-1, 1]) {
          bolt(m, sx * (w / 2 - 0.175), sy * (h / 2 - 0.175), 0.112, 0.062, rng.next() * 2);
          for (let i = 0; i < 8; i++) {
            const along = 0.1 + rng.next() * 0.44;
            const flat = rng.next() > 0.5;
            chip(
              m,
              rng,
              sx * (w / 2 - (flat ? along : 0.045 + rng.next() * 0.03)),
              sy * (h / 2 - (flat ? 0.045 + rng.next() * 0.03 : along)),
              0.108,
              0.008 + rng.next() * 0.015,
              '#7388bd',
            );
          }
        }
    });
  },
};

/** Two barn boards, one a little longer than the other, on nails. */
const barn: Still = {
  view: front(1.5),
  build(m) {
    const rng = new Random(12);
    const grain = (tone: string, seed: number) =>
      painted(2048, 128, (ctx) => {
        const r = new Random(seed);
        ctx.fillStyle = tone;
        ctx.fillRect(0, 0, 2048, 128);
        for (let i = 0; i < 90; i++) {
          const y = r.next() * 128;
          ctx.strokeStyle = r.next() > 0.45 ? '#2e1306' : '#e8a868';
          ctx.globalAlpha = 0.05 + r.next() * 0.16;
          ctx.lineWidth = 0.6 + r.next() * 2.6;
          ctx.beginPath();
          ctx.moveTo(-10, y);
          for (let x = 0; x <= 2150; x += 90)
            ctx.lineTo(x, y + Math.sin(x * 0.004 + i) * 3 + r.next() * 1.4);
          ctx.stroke();
        }
        // Knots near the ends, and a paler, worn rim.
        ctx.globalAlpha = 1;
        for (const [x, y] of [
          [150 + seed * 6, 40],
          [1880 - seed * 5, 86],
        ]) {
          for (let k = 5; k > 0; k--) {
            ctx.fillStyle = k % 2 ? '#4f2510' : '#7c4220';
            ctx.beginPath();
            ctx.ellipse(x, y, k * 6, k * 2.6, 0, 0, 7);
            ctx.fill();
          }
        }
      });
    const board = (
      y: number,
      h: number,
      left: number,
      right: number,
      z: number,
      map: ReturnType<typeof grain>,
    ) => {
      // Sawn ends are never quite straight.
      const s = new Shape();
      s.moveTo(left + 0.03, y - h / 2);
      s.lineTo(right - 0.05, y - h / 2);
      s.lineTo(right, y - h / 2 + 0.06);
      s.lineTo(right - 0.035, y);
      s.lineTo(right - 0.01, y + h / 2 - 0.07);
      s.lineTo(right - 0.08, y + h / 2);
      s.lineTo(left + 0.05, y + h / 2);
      s.lineTo(left, y + h / 2 - 0.05);
      s.lineTo(left + 0.045, y + 0.02);
      s.lineTo(left + 0.015, y - h / 2 + 0.05);
      m.cut(s, 0.2, [0, 0, z], '#ffffff', { map, finish: 'matte', r: 0.026 });
    };
    // Dark gap between the boards.
    m.box([8.7, 1.0, 0.05], [0, 0, -0.16], '#3a1d0e', { finish: 'matte' });
    board(0.315, 0.62, -4.62, 4.56, -0.1, grain('#8a4a24', 3));
    board(-0.315, 0.62, -4.55, 4.63, -0.12, grain('#7d411f', 8));
    for (const x of [-4.38, 4.38])
      for (const y of [-0.315, 0.315])
        m.at([x + (rng.next() - 0.5) * 0.04, y, 0.1], 0, () => {
          m.ball(0.062, [0, 0, 0], '#b9c4d6', { finish: 'steel', scale: [1, 1, 0.5] });
        });
  },
};

/** A pressed steel plate of the yard, with warning stripes at both ends. */
const yard: Still = {
  view: front(1.5),
  build(m) {
    const rng = new Random(31);
    m.cut(panel(9.2, 1.26, 0.09), 0.2, [0, 0, -0.12], '#42598c', {
      map: enamelTexture(),
      finish: 'matte',
      r: 0.035,
    });
    m.cut(panel(8.0, 1.02, 0.06), 0.03, [0, 0, 0.066], '#34508a', { finish: 'plastic', r: 0.012 });
    for (const side of [-1, 1]) {
      const stripes = painted(256, 512, (ctx) => {
        ctx.fillStyle = '#ffbf26';
        ctx.fillRect(0, 0, 256, 512);
        ctx.fillStyle = '#1d2233';
        for (let y = -512; y < 1024; y += 190) {
          ctx.beginPath();
          ctx.moveTo(0, y + 256);
          ctx.lineTo(256, y);
          ctx.lineTo(256, y + 95);
          ctx.lineTo(0, y + 351);
          ctx.fill();
        }
        for (let i = 0; i < 60; i++) {
          ctx.fillStyle = `rgba(150,165,195,${0.25 + rng.next() * 0.5})`;
          const edge = rng.next() > 0.5;
          ctx.fillRect(
            edge ? (rng.next() > 0.5 ? 0 : 244) : rng.next() * 256,
            rng.next() * 512,
            3 + rng.next() * 12,
            2 + rng.next() * 12,
          );
        }
      });
      m.cut(panel(0.42, 1.12, 0.05), 0.02, [side * 4.33, 0, 0.075], '#ffffff', {
        map: stripes,
        finish: 'plastic',
        r: 0.005,
      });
      for (const y of [-0.42, 0.42]) bolt(m, side * 4.33, y, 0.1, 0.066, rng.next() * 2);
    }
  },
};

export const BOARDS: Record<string, Still> = { plate, barn, yard };
