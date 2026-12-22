import {
  BufferAttribute,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  type Shape,
} from 'three';
import { HAMMER, HAMMER_HEAD, WRENCH } from '../../src/render/showroom-props';
import { type Model, painted, panel, ringShape, swatch, type Vec } from './model';
import type { View } from './still';

/** The colours of the garage furniture, a little fresher because these stand on their own. */
const C = {
  steel: '#b4c0d2',
  iron: '#4a5468',
  black: '#232836',
  wood: '#b9793f',
  darkWood: '#7c4b2a',
  cream: '#fbefd2',
  paper: '#fff8e6',
  gold: '#f2b32c',
  brass: '#e8ae3c',
  navy: '#22305a',
  red: '#dc3a2a',
  teal: '#2f97a3',
  green: '#4aa455',
  orange: '#f0802a',
  blue: '#3f7fd0',
};
const FONT = "'Lilita One', sans-serif";
const flat: Vec = [Math.PI / 2, 0, 0];

export interface Still {
  build(m: Model): void;
  view: View;
}

/** Paused: an alarm clock that has stopped. */
const clock: Still = {
  view: { from: [-1.5, 1.5, 7.2], to: [0, 1.2, 0], fov: 22.5 },
  build(m) {
    m.at([0, 0.98, 0], [-0.04, 0.12, 0], () => {
      // Drum, bezel, face.
      m.turned(
        [
          [0, -0.3],
          [0.62, -0.3],
          [0.76, -0.22],
          [0.82, -0.06],
          [0.82, 0.12],
          [0.8, 0.2],
          [0.76, 0.23],
        ],
        [0, 0, 0],
        C.red,
        { rot: flat },
      );
      m.ring(0.765, 0.062, [0, 0, 0.215], C.steel, { finish: 'steel' });
      const face = painted(1024, 1024, (ctx) => {
        const glow = ctx.createRadialGradient(430, 380, 40, 512, 512, 560);
        glow.addColorStop(0, '#fffdf4');
        glow.addColorStop(1, '#f3dfb4');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, 1024, 1024);
        ctx.translate(512, 512);
        ctx.fillStyle = C.navy;
        for (let i = 0; i < 60; i++) {
          ctx.save();
          ctx.rotate((i / 60) * Math.PI * 2);
          if (i % 5 === 0) ctx.fillRect(-9, -468, 18, 52);
          else ctx.fillRect(-4, -468, 8, 24);
          ctx.restore();
        }
        ctx.font = `400 148px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const [n, x, y] of [
          [12, 0, -330],
          [3, 338, 6],
          [6, 0, 338],
          [9, -338, 6],
        ])
          ctx.fillText(String(n), x, y);
      });
      m.cut(ringShape(0.73, 0.001), 0.02, [0, 0, 0.17], '#ffffff', { map: face, finish: 'matte' });
      const hand = (angle: number, length: number, width: number, z: number, color: string) =>
        m.at([0, 0, z], [0, 0, -angle], () => {
          m.box([width, length, 0.035], [0, length / 2 - 0.09, 0], color, { r: 0.015 });
        });
      hand(-0.95, 0.44, 0.085, 0.215, C.navy);
      hand(0.86, 0.62, 0.066, 0.25, C.navy);
      hand(3.5, 0.6, 0.026, 0.28, C.red);
      m.ball(0.066, [0, 0, 0.27], C.brass, { finish: 'steel', scale: [1, 1, 0.6] });
    });
    // Bells, striker and carrying loop.
    for (const side of [-1, 1]) {
      m.at([side * 0.5, 1.72, 0], [0, 0, -side * 0.5], () => {
        m.rod(0.045, 0.2, [0, -0.02, 0], C.iron, { finish: 'steel' });
        m.turned(
          [
            [0.36, 0.05],
            [0.375, 0.08],
            [0.35, 0.19],
            [0.26, 0.31],
            [0.13, 0.37],
            [0, 0.385],
          ],
          [0, 0, 0],
          C.brass,
          { finish: 'steel' },
        );
        m.ball(0.06, [0, 0.4, 0], C.red);
      });
      m.at([side * 0.5, 0.2, 0.02], [0, 0, side * 0.42], () => {
        m.rod([0.07, 0.085], 0.3, [0, -0.02, 0], C.steel, { finish: 'steel' });
        m.ball(0.105, [0, -0.17, 0], C.red, { scale: [1, 0.75, 1] });
      });
    }
    m.rod(0.03, 0.28, [0, 1.94, 0], C.iron, { finish: 'steel' });
    m.box([0.24, 0.1, 0.12], [0, 2.07, 0], C.steel, { finish: 'steel', r: 0.04 });
    m.tube(
      [
        [-0.52, 2.0, -0.12],
        [-0.42, 2.32, -0.12],
        [0, 2.46, -0.12],
        [0.42, 2.32, -0.12],
        [0.52, 2.0, -0.12],
      ],
      0.045,
      C.steel,
      { finish: 'steel' },
    );
  },
};

function tool(
  m: Model,
  shape: Shape,
  at: Vec,
  rot: Vec,
  size: number,
  color: string,
  thick = 0.09,
) {
  m.at(
    at,
    rot,
    () =>
      m.cut(shape, thick / size, [0, 0, -thick / size / 2], color, { finish: 'steel', r: 0.02 }),
    size,
  );
}

/** Settings: the toolbox of the bench, open, with the big spanner against it. */
const toolbox: Still = {
  view: { from: [-2.1, 2.2, 8.4], to: [0.06, 0.86, 0], fov: 22.5 },
  build(m) {
    m.at([0, 0, 0], 0.16, () => {
      const [w, d] = [2.3, 0.95];
      // Tools first: they stand in the box.
      m.at(
        [-0.62, 1.32, -0.1],
        [0.05, 0, 0.3],
        () => {
          m.cut(HAMMER, 0.13, [0, 0, -0.06], C.wood, {
            map: swatch('wood', 1, 1),
            finish: 'matte',
          });
          m.cut(HAMMER_HEAD, 0.24, [0, 0, -0.12], C.steel, { finish: 'steel', r: 0.03 });
        },
        1.35,
      );
      tool(m, WRENCH, [0.08, 1.28, -0.16], [0.06, 0, -0.1], 1.5, C.steel);
      m.at(
        [0.62, 1.12, 0],
        [0.04, 0, -0.42],
        () => {
          m.rod(0.045, 0.9, [0, 0.38, 0], C.steel, { finish: 'steel' });
          m.turned(
            [
              [0, -0.5],
              [0.12, -0.48],
              [0.135, -0.36],
              [0.1, -0.22],
              [0.13, -0.08],
              [0.1, 0.02],
              [0.05, 0.05],
            ],
            [0, 0.1, 0],
            C.gold,
          );
          m.box([0.13, 0.14, 0.03], [0, 0.86, 0], C.steel, { finish: 'steel', r: 0.01 });
        },
        1.15,
      );
      m.box([w, 0.72, d], [0, 0.4, 0], C.red, { r: 0.07 });
      m.box([w - 0.14, 0.05, d - 0.14], [0, 0.75, 0], '#5b1712', { finish: 'matte' });
      m.box([w + 0.08, 0.12, d + 0.08], [0, 0.08, 0], '#a02a1f', { r: 0.04 });
      m.box([w + 0.07, 0.1, 0.08], [0, 0.75, d / 2], '#f25a43', { r: 0.035 });
      m.box([w + 0.07, 0.1, 0.08], [0, 0.75, -d / 2], '#a02a1f', { r: 0.035 });
      for (const side of [-1, 1]) {
        m.box([0.08, 0.1, d], [side * (w / 2), 0.75, 0], '#d13b2b', { r: 0.035 });
        // The two lids, folded out to the sides.
        m.at([side * (w / 2 + 0.04), 0.8, 0], [0, 0, side * -0.42], () => {
          m.box([0.09, 0.62, d], [side * 0.08, 0.3, 0], C.red, { r: 0.035 });
          m.box([0.05, 0.5, d - 0.16], [side * 0.03, 0.3, 0], '#8f2f26', { finish: 'matte' });
        });
        // Latches.
        m.box([0.26, 0.34, 0.06], [side * 0.72, 0.56, d / 2 + 0.03], C.steel, {
          finish: 'steel',
          r: 0.025,
        });
        m.box([0.15, 0.1, 0.1], [side * 0.72, 0.46, d / 2 + 0.07], C.iron, {
          finish: 'steel',
          r: 0.025,
        });
      }
      const badge = painted(512, 192, (ctx) => {
        ctx.fillStyle = C.cream;
        ctx.fillRect(0, 0, 512, 192);
        ctx.strokeStyle = C.navy;
        ctx.lineWidth = 14;
        ctx.strokeRect(14, 14, 484, 164);
        ctx.fillStyle = C.navy;
        ctx.translate(256, 96);
        // Three slider tracks, like the dialog the box stands on.
        for (const [i, at] of [0.7, 0.35, 0.55].entries()) {
          const y = (i - 1) * 42;
          ctx.fillStyle = C.navy;
          ctx.fillRect(-190, y - 7, 380, 14);
          ctx.fillStyle = C.red;
          ctx.beginPath();
          ctx.arc(-190 + 380 * at, y, 19, 0, 7);
          ctx.fill();
        }
      });
      m.cut(panel(0.86, 0.32, 0.05), 0.03, [0, 0.42, d / 2 + 0.005], '#ffffff', {
        map: badge,
        finish: 'matte',
      });
    });
    tool(m, WRENCH, [1.0, 0.64, 0.86], [-0.22, -0.2, -0.36], 1.42, '#d3dcea', 0.15);
  },
};

/** How to play: a plan that will not lie flat, and the pencil that drew it. */
const blueprint: Still = {
  view: { from: [-0.5, 1.6, 7.4], to: [0.06, 0.02, 0.2], fov: 27.5 },
  build(m) {
    const drawing = painted(1792, 1120, (ctx) => {
      const [w, h] = [1792, 1120];
      const ground = ctx.createLinearGradient(0, 0, w, h);
      ground.addColorStop(0, '#3a74c4');
      ground.addColorStop(1, '#2a57a0');
      ctx.fillStyle = ground;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#cfe4ff30';
      ctx.lineWidth = 3;
      for (let i = 0; i < w; i += 70) {
        ctx.strokeRect(i, -10, 0, h + 20);
        ctx.strokeRect(-10, i, w + 20, 0);
      }
      ctx.strokeStyle = ctx.fillStyle = '#f2f8ff';
      ctx.lineJoin = ctx.lineCap = 'round';
      ctx.lineWidth = 16;
      ctx.strokeRect(300, 70, w - 600, h - 140);
      // A machine, a balloon above it, and the height between them.
      const line = (points: [number, number][]) => {
        ctx.beginPath();
        points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.stroke();
      };
      const round = (x: number, y: number, r: number) => {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, 7);
        ctx.stroke();
      };
      round(620, 830, 116);
      round(620, 830, 46);
      round(910, 864, 80);
      line([
        [505, 760],
        [530, 520],
        [730, 520],
        [760, 690],
        [985, 715],
        [1000, 800],
      ]);
      line([
        [735, 850],
        [828, 860],
      ]);
      line([
        [900, 705],
        [900, 600],
      ]);
      line([
        [1000, 800],
        [1120, 800],
        [1150, 920],
        [1020, 930],
      ]);
      ctx.beginPath();
      ctx.ellipse(1190, 300, 100, 124, 0, 0, 7);
      ctx.stroke();
      line([
        [1190, 424],
        [1166, 460],
        [1214, 460],
        [1190, 424],
      ]);
      line([
        [1190, 470],
        [1178, 530],
        [1204, 590],
      ]);
      ctx.lineWidth = 9;
      ctx.setLineDash([26, 24]);
      line([
        [1340, 300],
        [1340, 920],
      ]);
      line([
        [1310, 300],
        [1370, 300],
      ]);
      ctx.setLineDash([]);
      line([
        [1310, 340],
        [1340, 300],
        [1370, 340],
      ]);
      line([
        [1310, 880],
        [1340, 920],
        [1370, 880],
      ]);
      line([
        [420, 946],
        [1390, 946],
      ]);
      // Creases and a coffee ring.
      ctx.fillStyle = '#ffffff14';
      ctx.fillRect(890, 0, 8, h);
      ctx.fillStyle = '#0a1f4420';
      ctx.fillRect(898, 0, 8, h);
    });
    // The sheet curls up at both ends.
    const [long, tall, steps] = [5.6, 2.5, 220];
    const sheet = new PlaneGeometry(long, tall, steps, 24);
    const p = sheet.attributes.position as BufferAttribute;
    const path: [number, number, number][] = [[0, 0, 0]];
    const step = long / 2 / 400;
    let angle = 0;
    for (let i = 1; i <= 400; i++) {
      const s = i * step;
      // Nearly flat, then an ever tighter roll.
      const bend = s < 1.5 ? 0.05 : 0.05 + (s - 1.5) ** 1.2 * 5.6;
      angle += Math.min(bend, 5.4) * step;
      const [x, z] = path[i - 1];
      path.push([x + Math.cos(angle) * step, z + Math.sin(angle) * step, angle]);
    }
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i);
      const [px, pz] = path[Math.min(400, Math.round(Math.abs(x) / step))];
      p.setXYZ(i, Math.sign(x) * px, y, pz + Math.sin(y * 1.4 + x) * 0.02);
    }
    sheet.computeVertexNormals();
    m.at([0, 0, 0], [-0.32, -0.12, 0.07], () => {
      const front = m.add(sheet, [0, 0, 0], '#ffffff', { map: drawing, finish: 'matte' });
      front.material.side = DoubleSide;
      // Paper has a pale back.
      const back = sheet.clone();
      const at = back.attributes.position;
      const n = back.attributes.normal;
      for (let i = 0; i < at.count; i++)
        at.setXYZ(i, at.getX(i) - n.getX(i) * 0.012, at.getY(i), at.getZ(i) - n.getZ(i) * 0.012);
      m.add(back, [0, 0, 0], '#cfe0f5', { finish: 'matte' });
    });
    m.at([1.12, -0.78, 1.0], [0.1, 0.2, 1.05], () => {
      m.rod(0.085, 1.25, [0, 0, 0], C.gold);
      m.rod(0.09, 0.12, [0, 0.67, 0], C.steel, { finish: 'steel' });
      m.pill(0.085, 0.1, [0, 0.77, 0], '#ef7f86', { finish: 'rubber' });
      m.rod([0.085, 0.022], 0.24, [0, -0.74, 0], '#f0cf98', { finish: 'matte' });
      m.rod([0.024, 0.002], 0.07, [0, -0.89, 0], C.black, { finish: 'matte' });
    });
  },
};

/** New run: the keys of the gate, on their hook. */
const keys: Still = {
  view: { from: [-1.7, 0.2, 8.2], to: [0.02, -0.52, 0], fov: 23.5 },
  build(m) {
    m.cut(panel(1.02, 0.78, 0.14), 0.16, [0, 0.62, -0.16], C.wood, {
      map: swatch('wood', 0.7, 0.5),
      finish: 'matte',
      r: 0.04,
    });
    for (const x of [-0.37, 0.37])
      m.ball(0.055, [x, 0.62, 0.0], C.steel, { finish: 'steel', scale: [1, 1, 0.5] });
    m.rod(0.2, 0.07, [0, 0.66, 0.03], C.brass, { finish: 'steel', rot: flat });
    m.tube(
      [
        [0, 0.66, 0.05],
        [0, 0.64, 0.26],
        [0, 0.42, 0.36],
        [0, 0.27, 0.27],
        [0, 0.3, 0.12],
      ],
      0.052,
      C.brass,
      { finish: 'steel' },
    );
    m.ball(0.075, [0, 0.31, 0.11], C.brass, { finish: 'steel' });
    m.at([0, -0.1, 0.28], [0.05, 0.25, 0], () => {
      m.ring(0.43, 0.036, [0, 0, 0], C.steel, { finish: 'steel' });
      const key = (angle: number, z: number, size: number, color: string, turn: number) =>
        m.at(
          [Math.sin(angle) * 0.43, -Math.cos(angle) * 0.43, z],
          [0, turn, angle * 0.62],
          () => {
            m.at([0, -0.24, 0], 0, () => {
              m.ring(0.2, 0.062, [0, 0, 0], color, { finish: 'steel' });
              m.rod(0.062, 0.98, [0, -0.68, 0], color, { finish: 'steel' });
              m.ring(0.075, 0.03, [0, -0.29, 0], color, { finish: 'steel', rot: flat });
              m.box([0.3, 0.1, 0.075], [0.17, -1.08, 0], color, { finish: 'steel', r: 0.02 });
              m.box([0.24, 0.1, 0.075], [0.14, -0.9, 0], color, { finish: 'steel', r: 0.02 });
            });
          },
          size,
        );
      key(-0.62, 0.05, 1.06, C.brass, 0.25);
      key(0.02, -0.05, 1.2, C.steel, -0.35);
      // The tag of the fleet: a red balloon.
      m.at([0.29, -0.31, 0.08], [0, -0.1, 0.42], () => {
        m.ring(0.07, 0.02, [0, -0.03, 0], C.steel, { finish: 'steel' });
        const tag = painted(480, 660, (ctx) => {
          ctx.fillStyle = C.cream;
          ctx.fillRect(0, 0, 480, 660);
          ctx.strokeStyle = C.navy;
          ctx.lineWidth = 16;
          ctx.beginPath();
          ctx.roundRect(32, 32, 416, 596, 70);
          ctx.stroke();
          ctx.fillStyle = '#f0342a';
          ctx.beginPath();
          ctx.ellipse(240, 340, 132, 156, 0, 0, 7);
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(240, 480);
          ctx.lineTo(202, 540);
          ctx.lineTo(278, 540);
          ctx.fill();
          ctx.fillStyle = '#ffffffd0';
          ctx.beginPath();
          ctx.ellipse(190, 270, 24, 44, 0.5, 0, 7);
          ctx.fill();
          ctx.fillStyle = C.navy;
          ctx.beginPath();
          ctx.arc(240, 96, 30, 0, 7);
          ctx.fill();
        });
        m.cut(panel(0.72, 0.98, 0.14), 0.09, [0, -0.52, -0.045], '#ffffff', {
          map: tag,
          finish: 'matte',
          r: 0.03,
        });
      });
    });
  },
};

/** Details: the clipboard of whoever counts the balloons. */
const clipboard: Still = {
  view: { from: [-1.7, 1.0, 8.2], to: [0.05, 0.05, 0], fov: 23 },
  build(m) {
    m.at([0, 0, 0], [-0.12, 0.1, -0.09], () => {
      m.cut(panel(1.92, 2.6, 0.16), 0.1, [0, -0.1, -0.1], C.wood, {
        map: swatch('wood', 0.5, 1),
        finish: 'matte',
        r: 0.03,
      });
      const sheet = (page: number) =>
        painted(832, 1088, (ctx) => {
          ctx.fillStyle = page ? '#efe2c0' : C.paper;
          ctx.fillRect(0, 0, 832, 1088);
          if (page) return;
          ctx.strokeStyle = '#3f7fd02e';
          ctx.lineWidth = 3;
          for (let y = 190; y < 1088; y += 58) ctx.strokeRect(-9, y, 860, 0);
          // Three kinds of balloon: two ticked off, one still open.
          const rows = [
            ['#ff8a1f', '#ffd339'],
            ['#ff4b3e', ''],
            ['#22b8f5', 'up'],
          ];
          rows.forEach(([color, mark], i) => {
            const y = 330 + i * 265;
            ctx.fillStyle = color;
            if (mark === 'up') {
              // A dart with fins.
              ctx.beginPath();
              ctx.moveTo(110, y + 10);
              ctx.lineTo(62, y + 112);
              ctx.lineTo(278, y + 112);
              ctx.lineTo(230, y + 10);
              ctx.fill();
              ctx.beginPath();
              ctx.moveTo(170, y - 124);
              ctx.quadraticCurveTo(264, y - 20, 236, y + 48);
              ctx.quadraticCurveTo(170, y + 140, 104, y + 48);
              ctx.quadraticCurveTo(76, y - 20, 170, y - 124);
              ctx.fill();
            } else if (mark) {
              // Petals round the next layer.
              for (let k = 0; k < 5; k++) {
                const angle = (k * Math.PI * 2) / 5;
                ctx.beginPath();
                ctx.arc(170 + Math.sin(angle) * 60, y - Math.cos(angle) * 60, 48, 0, 7);
                ctx.fill();
              }
            } else {
              ctx.beginPath();
              ctx.ellipse(170, y, 84, 100, 0, 0, 7);
              ctx.fill();
            }
            ctx.beginPath();
            ctx.moveTo(170, y + 92);
            ctx.lineTo(144, y + 126);
            ctx.lineTo(196, y + 126);
            ctx.fill();
            if (mark.startsWith('#')) {
              ctx.fillStyle = mark;
              ctx.beginPath();
              ctx.ellipse(170, y, 50, 64, 0, 0, 7);
              ctx.fill();
            }
            if (mark === 'up') {
              ctx.fillStyle = '#ffffff';
              ctx.beginPath();
              for (const [x, dy] of [
                [0, -62],
                [48, -8],
                [20, -8],
                [20, 52],
                [-20, 52],
                [-20, -8],
                [-48, -8],
              ])
                ctx.lineTo(170 + x, y + dy);
              ctx.fill();
            }
            ctx.fillStyle = '#ffffffb0';
            ctx.beginPath();
            ctx.ellipse(136, y - 48, 14, 26, 0.5, 0, 7);
            ctx.fill();
            ctx.strokeStyle = '#8b97b4';
            ctx.lineCap = 'round';
            ctx.lineWidth = 20;
            for (const [k, w] of [230, 150].entries()) {
              ctx.beginPath();
              ctx.moveTo(320, y - 28 + k * 58);
              ctx.lineTo(320 + w, y - 28 + k * 58);
              ctx.stroke();
            }
            ctx.strokeStyle = i < 2 ? '#1f9d5c' : '#e0482f';
            ctx.lineWidth = 32;
            ctx.lineJoin = 'round';
            ctx.beginPath();
            if (i < 2) {
              ctx.moveTo(630, y + 6);
              ctx.lineTo(676, y + 54);
              ctx.lineTo(762, y - 56);
              ctx.stroke();
            } else {
              ctx.lineWidth = 26;
              ctx.arc(694, y, 62, 0.2, 6.4);
              ctx.stroke();
            }
          });
        });
      m.at([0.03, -0.24, 0.02], [0, 0, 0.035], () =>
        m.cut(panel(1.66, 2.16, 0.02), 0.012, [0, 0, 0], '#ffffff', {
          map: sheet(1),
          finish: 'matte',
          r: 0.002,
        }),
      );
      m.cut(panel(1.66, 2.16, 0.02), 0.014, [0, -0.22, 0.035], '#ffffff', {
        map: sheet(0),
        finish: 'matte',
        r: 0.002,
      });
      // Spring clip.
      m.box([0.92, 0.22, 0.13], [0, 0.98, 0.08], C.steel, { finish: 'steel', r: 0.05 });
      m.cut(panel(0.66, 0.42, 0.18), 0.07, [0, 1.16, 0.05], C.steel, { finish: 'steel', r: 0.03 });
      m.rod(0.08, 0.76, [0, 1.06, 0.15], C.iron, { finish: 'steel', rot: [0, 0, Math.PI / 2] });
      m.cut(ringShape(0.1, 0.05), 0.02, [0, 1.24, 0.12], C.iron, { finish: 'steel', r: 0.005 });
    });
    m.at([0.98, -0.72, 0.42], [0.05, 0, 0.34], () => {
      m.rod(0.085, 1.25, [0, 0, 0], C.red);
      m.rod(0.09, 0.12, [0, 0.67, 0], C.brass, { finish: 'steel' });
      m.pill(0.085, 0.1, [0, 0.77, 0], '#f6a5a0', { finish: 'rubber' });
      m.rod([0.085, 0.022], 0.24, [0, -0.74, 0], '#f0cf98', { finish: 'matte' });
      m.rod([0.024, 0.002], 0.07, [0, -0.89, 0], C.black, { finish: 'matte' });
    });
  },
};

/** Launch check: the amber lamp of a road block. */
const lantern: Still = {
  view: { from: [-1.4, 1.75, 8.4], to: [0, 1.28, 0], fov: 25.5 },
  build(m) {
    const halo = painted(512, 512, (ctx) => {
      const g = ctx.createRadialGradient(256, 256, 0, 256, 256, 256);
      g.addColorStop(0, '#ffb640b0');
      g.addColorStop(0.35, '#ff9a2050');
      g.addColorStop(1, '#ff8a1000');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 512);
    });
    const light = new Mesh(
      new PlaneGeometry(3.05, 3.05),
      new MeshBasicMaterial({ map: halo, transparent: true, depthWrite: false, toneMapped: false }),
    );
    light.position.set(0, 1.18, -0.6);
    m.root.add(light);
    // Base with its hazard band.
    m.turned(
      [
        [0, 0],
        [0.74, 0],
        [0.8, 0.05],
        [0.8, 0.14],
        [0.74, 0.2],
      ],
      [0, 0, 0],
      C.navy,
    );
    const band = swatch('hazard', 3, 1);
    m.turned(
      [
        [0.66, 0.18],
        [0.66, 0.46],
      ],
      [0, 0, 0],
      '#ffffff',
      { map: band, finish: 'gloss' },
    );
    m.turned(
      [
        [0.68, 0.44],
        [0.72, 0.48],
        [0.7, 0.55],
        [0.55, 0.6],
      ],
      [0, 0, 0],
      C.gold,
    );
    // Glass, lit from inside.
    const amber = painted(64, 256, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 0, 256);
      for (const [at, color] of [
        [0, '#ff7d12'],
        [0.3, '#ff9f1f'],
        [0.52, '#fff1a6'],
        [0.7, '#ffb52c'],
        [1, '#ff7a10'],
      ] as const)
        g.addColorStop(at, color);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 256);
    });
    const glass: [number, number][] = [];
    for (let i = 0; i <= 40; i++) {
      const s = i / 40;
      // Fresnel rings on a round lens.
      glass.push([
        0.44 + Math.sin(s * Math.PI) * 0.17 + Math.abs(Math.sin(s * Math.PI * 7)) * 0.018,
        0.58 + s * 1.12,
      ]);
    }
    m.turned(glass, [0, 0, 0], '#ffffff', { map: amber, finish: 'gloss', glow: 0.95 });
    // Guard, cap, chimney and bail.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const [x, z] = [Math.sin(a), Math.cos(a)];
      m.tube(
        [
          [x * 0.68, 0.5, z * 0.68],
          [x * 0.74, 1.14, z * 0.74],
          [x * 0.62, 1.74, z * 0.62],
        ],
        0.032,
        C.gold,
      );
    }
    m.ring(0.735, 0.032, [0, 1.14, 0], C.gold, { rot: flat });
    m.turned(
      [
        [0.5, 1.68],
        [0.76, 1.7],
        [0.78, 1.76],
        [0.66, 1.88],
        [0.42, 1.98],
        [0.38, 2.12],
        [0.3, 2.14],
      ],
      [0, 0, 0],
      C.gold,
    );
    m.turned(
      [
        [0.32, 2.08],
        [0.32, 2.26],
        [0.46, 2.28],
        [0.46, 2.33],
        [0.2, 2.44],
        [0, 2.46],
      ],
      [0, 0, 0],
      C.navy,
    );
    m.tube(
      [
        [-0.74, 1.76, 0],
        [-0.96, 2.1, 0.08],
        [-0.66, 2.72, 0.2],
        [0, 2.92, 0.24],
        [0.66, 2.72, 0.2],
        [0.96, 2.1, 0.08],
        [0.74, 1.76, 0],
      ],
      0.036,
      C.steel,
      { finish: 'steel' },
    );
    m.pill(0.075, 0.36, [0, 2.91, 0.24], C.red, { rot: [0, 0, Math.PI / 2], finish: 'rubber' });
    for (const side of [-1, 1]) m.ball(0.07, [side * 0.75, 1.76, 0], C.steel, { finish: 'steel' });
  },
};

export const PROPS: Record<string, Still> = { clock, toolbox, blueprint, keys, clipboard, lantern };
