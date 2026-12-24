import { CanvasTexture, RepeatWrapping, SRGBColorSpace, Texture, type WebGLRenderer } from 'three';
import { Random } from '../sim/data';

/** Atlas corners as u0, v0, u1, v1. */
export type Region = readonly [number, number, number, number];
type Draw = CanvasRenderingContext2D;

const WIDTH = 2048,
  HEIGHT = 1664;
// Pixel rectangles: x, y, width, height.
const SHEET = {
  enamel: [0, 0, 256, 256],
  wood: [256, 0, 768, 256],
  steel: [1024, 0, 256, 256],
  card: [1280, 0, 256, 256],
  hazard: [1536, 0, 256, 64],
  white: [1536, 64, 64, 64],
  danger: [1600, 64, 192, 64],
  fuel: [1536, 128, 128, 128],
  oil: [1664, 128, 128, 128],
  bolts: [1792, 0, 256, 64],
  nuts: [1792, 64, 256, 64],
  washers: [1792, 128, 256, 64],
  fuses: [1792, 192, 256, 64],
  pegboard: [0, 256, 1280, 512],
  window: [1280, 256, 384, 256],
  night: [1664, 256, 384, 256],
  clock: [1280, 512, 256, 256],
  plate: [1536, 512, 512, 128],
  paintA: [1536, 640, 256, 64],
  paintB: [1536, 704, 256, 64],
  paintC: [1792, 640, 256, 64],
  gauge: [1792, 704, 64, 64],
  fragile: [1856, 704, 192, 64],
  garage: [0, 768, 1408, 384],
  days: [1408, 768, 640, 384],
  wanted: [0, 1152, 384, 512],
  blueprint: [384, 1152, 640, 448],
  safety: [1024, 1152, 384, 512],
  calendar: [1408, 1152, 320, 448],
  target: [1728, 1152, 320, 320],
  slats: [1728, 1472, 320, 192],
} satisfies Record<string, [number, number, number, number]>;
export type RegionName = keyof typeof SHEET;

export function region(name: RegionName): Region {
  const [x, y, w, h] = SHEET[name];
  // Inset, so mipmaps do not bleed from one picture into the next.
  const pad = Math.min(6, w * 0.03);
  return [
    (x + pad) / WIDTH,
    1 - (y + h - pad) / HEIGHT,
    (x + w - pad) / WIDTH,
    1 - (y + pad) / HEIGHT,
  ];
}

/** The part of a picture that is seen through one pane of a window, counted from the top left. */
export function pane(name: RegionName, column: number, columns: number, row = 0, rows = 1): Region {
  const [u0, v0, u1, v1] = region(name),
    [du, dv] = [(u1 - u0) / columns, (v1 - v0) / rows];
  return [u0 + column * du, v1 - (row + 1) * dv, u0 + (column + 1) * du, v1 - row * dv];
}

const FONT = "'Lilita One', 'Arial Rounded MT Bold', 'Arial Black', sans-serif";
const CREAM = '#f3e6c6',
  GOLD = '#f0b533',
  NAVY = '#1d2a4d',
  INK = '#171c30';

/** Blue above, gold below, and clouds that the sun has just reached: [x, foot, size]. */
function evening(ctx: Draw, w: number, h: number, clouds: [number, number, number][]) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#5f97c4');
  sky.addColorStop(0.42, '#a8c4cc');
  sky.addColorStop(0.7, '#f1cf94');
  sky.addColorStop(1, '#f2b264');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  for (const [x, foot, size] of clouds)
    for (const [color, dx, dy, grow] of [
      ['#b99fa6', 0, 0, 1],
      ['#e7c4a8', -0.03, -0.05, 0.92],
      ['#fff0cf', -0.07, -0.12, 0.76],
    ] as const) {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (const [u, v, r] of [
        [-0.62, -0.12, 0.2],
        [-0.3, -0.34, 0.32],
        [0.1, -0.46, 0.38],
        [0.45, -0.26, 0.28],
        [0.74, -0.1, 0.16],
      ]) {
        const [cx, cy, cr] = [
          x * w + (u + dx) * size * h,
          foot * h + (v + dy) * size * h,
          r * grow * size * h,
        ];
        ctx.moveTo(cx + cr, cy);
        ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      }
      ctx.fill();
    }
}

/** A line of hills across a painted view. */
function hill(ctx: Draw, w: number, h: number, y: number, high: number, color: string, turn = 0) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    ctx.lineTo(t * w, h * (y - high * (Math.sin(t * 7 + turn) + 0.5 * Math.sin(t * 15 + turn))));
  }
  ctx.lineTo(w, h);
  ctx.fill();
}

/** A treetop with the sun on one shoulder. */
function crown(ctx: Draw, x: number, y: number, r: number) {
  for (const [color, d, grow] of [
    ['#3c5c3c', 0, 1],
    ['#5f8743', -0.2, 0.74],
    ['#a3b45a', -0.38, 0.42],
  ] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x + d * r, y + d * r, r * grow, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** What dusty glass adds to a view: a slanting shine, and dirt along the sill. */
function glare(ctx: Draw, w: number, h: number) {
  ctx.fillStyle = 'rgba(255,246,224,.2)';
  for (const [x, wide] of [
    [0.16, 0.1],
    [0.3, 0.03],
    [0.72, 0.08],
  ]) {
    ctx.beginPath();
    ctx.moveTo(w * x, 0);
    ctx.lineTo(w * (x + wide), 0);
    ctx.lineTo(w * (x + wide - 0.12), h);
    ctx.lineTo(w * (x - 0.12), h);
    ctx.fill();
  }
  const dust = ctx.createLinearGradient(0, h * 0.72, 0, h);
  dust.addColorStop(0, 'rgba(120,80,50,0)');
  dust.addColorStop(1, 'rgba(120,80,50,.4)');
  ctx.fillStyle = dust;
  ctx.fillRect(0, 0, w, h);
}

function canvasOf(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, ctx: canvas.getContext('2d')! };
}

function text(
  ctx: Draw,
  words: string,
  x: number,
  y: number,
  size: number,
  fill: string,
  { align = 'center', width }: { align?: CanvasTextAlign; width?: number } = {},
) {
  ctx.font = `400 ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fill;
  ctx.fillText(words, x, y, width);
}

function panel(ctx: Draw, x: number, y: number, w: number, h: number, r: number, fill: string) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

// Pictures are painted in strips, see `PaintedTexture`. A strip skips the specks outside it: there are
// thousands, and even drawing nothing takes the canvas a while.
let strip = { top: 0, bottom: 0 };
const inStrip = (top: number, height: number) => top < strip.bottom && top + height > strip.top;

/** Scratches, chips and dirt that make a flat print look used. */
function wear(ctx: Draw, rng: Random, w: number, h: number, amount: number, dirt = '#2a1d12') {
  for (let i = 0; i < amount * 40; i++) {
    const alpha = 0.03 + rng.next() * 0.09;
    const fill = rng.next() < 0.35 ? '#ffffff' : dirt;
    const x = rng.next() * w,
      y = rng.next() * h,
      wide = 1 + rng.next() * 3,
      high = 1 + rng.next() * 3;
    if (!inStrip(y, high)) continue;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, wide, high);
  }
  for (let i = 0; i < amount; i++) {
    const x = rng.next() * w,
      y = rng.next() * h;
    ctx.globalAlpha = 0.08 + rng.next() * 0.16;
    ctx.strokeStyle = rng.next() < 0.5 ? '#ffffff' : dirt;
    ctx.lineWidth = 0.6 + rng.next() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 6 + rng.next() * 40, y + (rng.next() - 0.5) * 22);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function stripes(ctx: Draw, w: number, h: number, a: string, b: string, pitch: number) {
  ctx.fillStyle = a;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = b;
  for (let x = -h; x < w + h; x += pitch * 2) {
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x + h, 0);
    ctx.lineTo(x + h + pitch, 0);
    ctx.lineTo(x + pitch, h);
    ctx.fill();
  }
}

function balloon(ctx: Draw, x: number, y: number, r: number, color: string, angry = false) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, r * 0.88, r, 0, 0, Math.PI * 2);
  ctx.moveTo(x - r * 0.16, y + r * 1.18);
  ctx.lineTo(x + r * 0.16, y + r * 1.18);
  ctx.lineTo(x, y + r * 0.94);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.5)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.4, y - r * 0.45, r * 0.13, r * 0.26, 0.5, 0, Math.PI * 2);
  ctx.fill();
  if (!angry) return;
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.ellipse(x + side * r * 0.32, y - r * 0.02, r * 0.2, r * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(x + side * r * 0.25, y + r * 0.04, r * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = r * 0.12;
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.moveTo(x + side * r * 0.56, y - r * 0.38);
    ctx.lineTo(x + side * r * 0.14, y - r * 0.2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(x, y + r * 0.62, r * 0.24, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
}

const PICTURES: Record<RegionName, (ctx: Draw, w: number, h: number, rng: Random) => void> = {
  enamel(ctx, w, h, rng) {
    const glaze = ctx.createLinearGradient(0, 0, 0, h);
    glaze.addColorStop(0, '#ffffff');
    glaze.addColorStop(0.7, '#f0f0f2');
    glaze.addColorStop(1, '#b7b2ac');
    ctx.fillStyle = glaze;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,.9)';
    ctx.lineWidth = 9;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    for (let i = 0; i < 6; i++) {
      ctx.strokeStyle = `rgba(26,24,36,${0.13 - i * 0.02})`;
      ctx.lineWidth = 2;
      ctx.strokeRect(11 + i * 2, 11 + i * 2, w - 22 - i * 4, h - 22 - i * 4);
    }
    wear(ctx, rng, w, h, 46);
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = 'rgba(70,48,30,.22)';
      ctx.fillRect(rng.next() * w, h - rng.next() ** 3 * 90, 2 + rng.next() * 14, 1 + rng.next());
    }
  },
  wood(ctx, w, h, rng) {
    ctx.fillStyle = '#f0e6da';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) {
      ctx.fillStyle = `rgba(${rng.next() < 0.3 ? '255,250,235' : '74,40,16'},${0.05 + rng.next() * 0.15})`;
      ctx.fillRect(
        rng.next() * w - 60,
        rng.next() * h,
        60 + rng.next() * 380,
        0.8 + rng.next() * 2.4,
      );
    }
    for (let i = 0; i < 9; i++) {
      const x = rng.next() * w,
        y = rng.next() * h;
      for (let ring = 5; ring > 0; ring--) {
        ctx.strokeStyle = `rgba(66,34,14,${0.4 - ring * 0.055})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(x, y, ring * 9, ring * 3.2, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(58,28,10,.75)';
      ctx.beginPath();
      ctx.ellipse(x, y, 7, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,248,230,.8)';
    ctx.lineWidth = 8;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    wear(ctx, rng, w, h, 50);
  },
  steel(ctx, w, h, rng) {
    ctx.fillStyle = '#ececf0';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) {
      ctx.fillStyle = `rgba(${rng.next() < 0.5 ? '255,255,255' : '40,46,64'},${rng.next() * 0.16})`;
      ctx.fillRect(rng.next() * w - 20, rng.next() * h, 20 + rng.next() * 120, 1);
    }
    wear(ctx, rng, w, h, 30, '#4b2f1c');
  },
  card(ctx, w, h, rng) {
    ctx.fillStyle = '#f4ede2';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 5) {
      ctx.fillStyle = 'rgba(90,56,24,.07)';
      ctx.fillRect(0, y, w, 2);
    }
    ctx.fillStyle = 'rgba(255,250,225,.75)';
    ctx.fillRect(0, h * 0.42, w, 34);
    ctx.fillStyle = 'rgba(80,50,20,.28)';
    ctx.fillRect(0, h * 0.42 + 34, w, 2);
    ctx.strokeStyle = 'rgba(90,56,24,.4)';
    ctx.lineWidth = 6;
    ctx.strokeRect(0, 0, w, h);
    wear(ctx, rng, w, h, 40);
  },
  hazard(ctx, w, h, rng) {
    stripes(ctx, w, h, '#efb52f', '#22222c', 32);
    wear(ctx, rng, w, h, 24);
  },
  white(ctx, w, h) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
  },
  danger(ctx, w, h, rng) {
    stripes(ctx, w, h, '#efb52f', '#22222c', 16);
    panel(ctx, 10, 10, w - 20, h - 20, 6, CREAM);
    text(ctx, 'MIND YOUR TOES', w / 2, h / 2 + 2, 26, INK, { width: w - 32 });
    wear(ctx, rng, w, h, 8);
  },
  fuel(ctx, w, h, rng) {
    ctx.fillStyle = CREAM;
    ctx.fillRect(0, 0, w, h);
    text(ctx, 'FUEL', w / 2, h * 0.36, 52, '#a92f22');
    ctx.fillStyle = '#a92f22';
    ctx.beginPath();
    ctx.moveTo(w / 2, h * 0.56);
    ctx.quadraticCurveTo(w * 0.7, h * 0.86, w / 2, h * 0.9);
    ctx.quadraticCurveTo(w * 0.3, h * 0.86, w / 2, h * 0.56);
    ctx.fill();
    wear(ctx, rng, w, h, 12);
  },
  oil(ctx, w, h, rng) {
    ctx.fillStyle = GOLD;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = NAVY;
    ctx.fillRect(0, h * 0.18, w, h * 0.62);
    text(ctx, 'OIL', w / 2, h * 0.5, 64, CREAM);
    wear(ctx, rng, w, h, 12);
  },
  bolts: (ctx, w, h) => binLabel(ctx, w, h, 'BOLTS'),
  nuts: (ctx, w, h) => binLabel(ctx, w, h, 'NUTS'),
  washers: (ctx, w, h) => binLabel(ctx, w, h, 'WASHERS'),
  fuses: (ctx, w, h) => binLabel(ctx, w, h, 'FUSES'),
  pegboard(ctx, w, h, rng) {
    ctx.fillStyle = '#c39a68';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const tone = rng.next() < 0.5 ? '255,228,180' : '72,38,14',
        alpha = rng.next() * 0.17;
      const x = rng.next() * w,
        y = rng.next() * h,
        wide = 1 + rng.next() * 6,
        high = 1 + rng.next() * 2;
      if (!inStrip(y, high)) continue;
      ctx.fillStyle = `rgba(${tone},${alpha})`;
      ctx.fillRect(x, y, wide, high);
    }
    const pitch = w / 46;
    for (let y = pitch; y < h - 6; y += pitch)
      for (let x = pitch; x < w - 6 && inStrip(y - 5, 11); x += pitch) {
        ctx.fillStyle = 'rgba(255,230,180,.5)';
        ctx.beginPath();
        ctx.arc(x, y + 1.4, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4a2f1c';
        ctx.beginPath();
        ctx.arc(x, y, 3.7, 0, Math.PI * 2);
        ctx.fill();
      }
    wear(ctx, rng, w, h, 60);
  },
  window(ctx, w, h) {
    // Over the yard to the farm: hills, a barn and its trees against a low sun.
    evening(ctx, w, h, [
      [0.13, 0.36, 0.15],
      [0.62, 0.24, 0.2],
    ]);
    hill(ctx, w, h, 0.62, 0.05, '#7f9a86');
    hill(ctx, w, h, 0.72, 0.045, '#5f8656', 1.9);
    ctx.fillStyle = '#8e3a2c';
    ctx.fillRect(w * 0.33, h * 0.56, w * 0.13, h * 0.2);
    ctx.fillStyle = '#4d5a70';
    ctx.beginPath();
    for (const [x, y] of [
      [0.315, 0.58],
      [0.345, 0.47],
      [0.395, 0.42],
      [0.445, 0.47],
      [0.475, 0.58],
    ])
      ctx.lineTo(w * x, h * y);
    ctx.fill();
    for (const [x, y, r] of [
      [0.05, 0.68, 0.085],
      [0.11, 0.64, 0.1],
      [0.56, 0.68, 0.075],
      [0.61, 0.66, 0.09],
      [0.86, 0.62, 0.12],
      [0.94, 0.66, 0.11],
    ])
      crown(ctx, w * x, h * y, h * r);
    ctx.fillStyle = '#54753f';
    ctx.fillRect(0, h * 0.8, w, h * 0.2);
    glare(ctx, w, h);
  },
  night(ctx, w, h) {
    // The same evening, seen higher up: clouds, and the tips of the poplars.
    evening(ctx, w, h, [
      [0.2, 0.62, 0.3],
      [0.7, 0.42, 0.24],
      [0.93, 0.74, 0.22],
    ]);
    for (const [x, y] of [
      [0.42, 0.7],
      [0.47, 0.6],
      [0.52, 0.76],
    ])
      for (let i = 0; i < 9; i++)
        crown(ctx, w * (x + (i % 2 ? 0.006 : -0.006)), h * (y + i * 0.05), h * (0.03 + i * 0.006));
    glare(ctx, w, h);
  },
  clock(ctx, w) {
    ctx.fillStyle = '#efe3c8';
    ctx.fillRect(0, 0, w, w);
    const c = w / 2;
    ctx.strokeStyle = INK;
    ctx.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.lineWidth = i % 3 ? 6 : 13;
      ctx.beginPath();
      ctx.moveTo(c + Math.sin(a) * w * 0.4, c - Math.cos(a) * w * 0.4);
      ctx.lineTo(c + Math.sin(a) * w * 0.33, c - Math.cos(a) * w * 0.33);
      ctx.stroke();
    }
    for (const [a, l, t] of [
      [5.3, 0.2, 15],
      [0.95, 0.3, 10],
    ]) {
      ctx.lineWidth = t;
      ctx.beginPath();
      ctx.moveTo(c, c);
      ctx.lineTo(c + Math.sin(a) * w * l, c - Math.cos(a) * w * l);
      ctx.stroke();
    }
    ctx.fillStyle = '#c2412f';
    ctx.beginPath();
    ctx.arc(c, c, 11, 0, Math.PI * 2);
    ctx.fill();
  },
  plate(ctx, w, h, rng) {
    panel(ctx, 0, 0, w, h, 0, GOLD);
    panel(ctx, 12, 12, w - 24, h - 24, 14, NAVY);
    text(ctx, 'TOOLS GO BACK HERE', w / 2, h / 2 + 3, 50, CREAM, { width: w - 56 });
    wear(ctx, rng, w, h, 20);
  },
  paintA: (ctx, w, h, rng) => paintLabel(ctx, w, h, rng, '#c2412f', 'RED'),
  paintB: (ctx, w, h, rng) => paintLabel(ctx, w, h, rng, '#3f8fb0', 'SKY'),
  paintC: (ctx, w, h, rng) => paintLabel(ctx, w, h, rng, '#5d9a4a', 'LEAF'),
  gauge(ctx, w) {
    ctx.fillStyle = '#efe3c8';
    ctx.fillRect(0, 0, w, w);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#c2412f';
    ctx.beginPath();
    ctx.arc(w / 2, w / 2, w * 0.33, -0.7, 0.8);
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.arc(w / 2, w / 2, w * 0.33, 2.4, 5.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w / 2, w / 2);
    ctx.lineTo(w * 0.66, w * 0.3);
    ctx.stroke();
  },
  fragile(ctx, w, h) {
    ctx.fillStyle = '#d9b98a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#a92f22';
    ctx.lineWidth = 5;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    text(ctx, 'THIS WAY UP', w / 2, h / 2 + 2, 29, '#a92f22', { width: w - 30 });
  },
  garage(ctx, w, h, rng) {
    ctx.fillStyle = '#9c6424';
    ctx.fillRect(0, 0, w, h);
    panel(ctx, 14, 12, w - 28, h - 24, 46, GOLD);
    panel(ctx, 30, 28, w - 60, h - 56, 34, NAVY);
    const shine = ctx.createLinearGradient(0, 28, 0, h - 28);
    shine.addColorStop(0, 'rgba(120,160,235,.35)');
    shine.addColorStop(0.5, 'rgba(80,110,190,.08)');
    shine.addColorStop(1, 'rgba(0,0,0,.25)');
    ctx.beginPath();
    ctx.roundRect(30, 28, w - 60, h - 56, 34);
    ctx.fillStyle = shine;
    ctx.fill();
    ctx.font = `400 262px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.letterSpacing = '14px';
    const x = w / 2 + 7,
      y = h / 2 + 4;
    // A chunky extrusion below cream letters.
    for (let i = 20; i >= 0; i--) {
      ctx.lineWidth = 30;
      ctx.strokeStyle = '#0c1226';
      ctx.strokeText('GARAGE', x, y + i);
    }
    for (let i = 15; i > 0; i--) {
      ctx.fillStyle = i > 13 ? '#7d4c12' : '#c9841c';
      ctx.lineWidth = 6;
      ctx.strokeStyle = ctx.fillStyle;
      ctx.strokeText('GARAGE', x, y + i);
      ctx.fillText('GARAGE', x, y + i);
    }
    const face = ctx.createLinearGradient(0, y - 100, 0, y + 90);
    face.addColorStop(0, '#fffbe9');
    face.addColorStop(0.55, '#f8e7bf');
    face.addColorStop(1, '#eec878');
    ctx.fillStyle = face;
    ctx.fillText('GARAGE', x, y);
    ctx.letterSpacing = '0px';
    wear(ctx, rng, w, h, 60);
  },
  days(ctx, w, h, rng) {
    ctx.fillStyle = '#2f5a49';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = CREAM;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(18, 18, w - 36, h - 36, 24);
    ctx.stroke();
    text(ctx, 'THIS GARAGE HAS WORKED', w / 2, 72, 40, CREAM, { width: w - 90 });
    panel(ctx, w / 2 - 92, 112, 184, 158, 18, '#f3e6c6');
    ctx.fillStyle = 'rgba(40,30,20,.35)';
    ctx.fillRect(w / 2 - 92, 189, 184, 4);
    text(ctx, '0', w / 2, 196, 160, '#c2412f');
    text(ctx, 'DAYS WITHOUT A POP', w / 2, 318, 44, GOLD, { width: w - 90 });
    wear(ctx, rng, w, h, 40);
  },
  wanted(ctx, w, h, rng) {
    ctx.fillStyle = '#e6d3a8';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#6b4322';
    ctx.lineWidth = 8;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    text(ctx, 'WANTED', w / 2, 72, 84, '#4b2c17', { width: w - 70 });
    balloon(ctx, w / 2, 246, 104, '#cf4433', true);
    text(ctx, 'POPPED OR', w / 2, 410, 46, '#4b2c17');
    text(ctx, 'VERY POPPED', w / 2, 458, 46, '#a92f22', { width: w - 70 });
    wear(ctx, rng, w, h, 60);
  },
  blueprint(ctx, w, h, rng) {
    ctx.fillStyle = '#2d5690';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(200,225,255,.2)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < w; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, h);
      ctx.moveTo(0, i);
      ctx.lineTo(w, i);
      ctx.stroke();
    }
    ctx.strokeStyle = '#dcebff';
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.strokeRect(16, 16, w - 32, h - 32);
    // A tractor in elevation, with dimensions.
    ctx.beginPath();
    ctx.arc(210, 290, 86, 0, Math.PI * 2);
    ctx.moveTo(250, 290);
    ctx.arc(210, 290, 40, 0, Math.PI * 2);
    ctx.moveTo(498, 326);
    ctx.arc(448, 326, 50, 0, Math.PI * 2);
    ctx.moveTo(150, 212);
    ctx.lineTo(170, 90);
    ctx.lineTo(312, 90);
    ctx.lineTo(330, 196);
    ctx.lineTo(490, 210);
    ctx.lineTo(500, 292);
    ctx.moveTo(300, 296);
    ctx.lineTo(398, 306);
    ctx.moveTo(400, 200);
    ctx.lineTo(400, 120);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(124, 404);
    ctx.lineTo(500, 404);
    ctx.moveTo(124, 392);
    ctx.lineTo(124, 416);
    ctx.moveTo(500, 392);
    ctx.lineTo(500, 416);
    ctx.stroke();
    text(ctx, 'Mk 5', 552, 70, 52, '#dcebff');
    wear(ctx, rng, w, h, 40, '#0f2443');
  },
  safety(ctx, w, h, rng) {
    ctx.fillStyle = GOLD;
    ctx.fillRect(0, 0, w, h);
    panel(ctx, 20, 20, w - 40, h - 40, 26, INK);
    ctx.fillStyle = GOLD;
    ctx.strokeStyle = GOLD;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 34;
    ctx.beginPath();
    ctx.moveTo(w / 2, 84);
    ctx.lineTo(w - 92, 296);
    ctx.lineTo(92, 296);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    text(ctx, '!', w / 2, 218, 190, INK);
    text(ctx, 'LOUD', w / 2, 378, 70, CREAM);
    text(ctx, 'NOISES', w / 2, 446, 70, CREAM);
    wear(ctx, rng, w, h, 50);
  },
  calendar(ctx, w, h, rng) {
    ctx.fillStyle = CREAM;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2f6d78';
    ctx.fillRect(0, 0, w, 196);
    ctx.fillStyle = '#e3b04a';
    ctx.fillRect(0, 148, w, 48);
    balloon(ctx, 96, 84, 44, '#e8a13a');
    balloon(ctx, 170, 66, 36, '#c2412f');
    balloon(ctx, 236, 92, 42, '#79b45e');
    for (let row = 0; row < 5; row++)
      for (let column = 0; column < 7; column++) {
        ctx.fillStyle = column > 4 ? '#c2412f' : '#4b5570';
        ctx.fillRect(24 + column * 40, 220 + row * 43, 28, 28);
        if (row * 7 + column < 17) {
          ctx.strokeStyle = CREAM;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(29 + column * 40, 225 + row * 43);
          ctx.lineTo(47 + column * 40, 243 + row * 43);
          ctx.stroke();
        }
      }
    wear(ctx, rng, w, h, 20);
  },
  target(ctx, w) {
    const rings = [INK, '#efe3c8', '#c2412f', '#efe3c8', '#c2412f', GOLD];
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, w, w);
    rings.forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(w / 2, w / 2, (w / 2) * (1 - i * 0.165), 0, Math.PI * 2);
      ctx.fill();
    });
  },
  slats(ctx, w, h, rng) {
    ctx.fillStyle = '#e9e9ec';
    ctx.fillRect(0, 0, w, h);
    // Enamel over tin: grey toward the lower lip, a little rust out of the seams.
    const lip = ctx.createLinearGradient(0, 0, 0, h);
    lip.addColorStop(0, 'rgba(255,255,255,.5)');
    lip.addColorStop(0.4, 'rgba(255,255,255,0)');
    lip.addColorStop(1, 'rgba(70,76,100,.34)');
    ctx.fillStyle = lip;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) {
      const x = rng.next() * w;
      const drip = ctx.createLinearGradient(0, 0, 0, h);
      drip.addColorStop(0, 'rgba(96,58,30,.16)');
      drip.addColorStop(1, 'rgba(96,58,30,0)');
      ctx.fillStyle = drip;
      ctx.fillRect(x, 0, 1 + rng.next() * 2, h * rng.next());
    }
    wear(ctx, rng, w, h, 7);
  },
};

function binLabel(ctx: Draw, w: number, h: number, words: string) {
  ctx.fillStyle = CREAM;
  ctx.fillRect(0, 0, w, h);
  text(ctx, words, w / 2, h / 2 + 2, 46, INK, { width: w - 24 });
}

function paintLabel(ctx: Draw, w: number, h: number, rng: Random, color: string, words: string) {
  ctx.fillStyle = CREAM;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(0, h * 0.72, w, h * 0.28);
  for (const x of [w * 0.25, w * 0.75]) {
    text(ctx, words, x, h * 0.38, 32, INK);
    // Drips from the rim.
    ctx.fillStyle = color;
    for (let i = 0; i < 4; i++) {
      const left = x + (rng.next() - 0.5) * 100;
      panel(ctx, left, -8, 5 + rng.next() * 7, 12 + rng.next() * 34, 4, color);
    }
  }
}

type Rect = readonly [x: number, y: number, width: number, height: number];
interface Picture {
  /** Where on the texture, in pixels from the top left. */
  area: Rect;
  /** Paints the whole picture; what lies outside the current strip is lost. */
  paint(ctx: Draw, width: number, height: number): void;
  /** Height of a strip, for pictures that would take too long in one go. */
  rows?: number;
}

/** Half-finished work: run it to the end, or stop at any yield and go on later. */
export type Work<T = void> = Generator<undefined, T, unknown>;

/**
 * A texture that lives on the graphics card only. Canvases this large take 20 to 100 ms each to
 * paint, convert and copy, so `fill` paints small pieces and copies them into place one by one.
 */
export class PaintedTexture {
  readonly texture: Texture<HTMLCanvasElement>;
  constructor(
    private gl: WebGLRenderer,
    width: number,
    height: number,
    private pictures: Picture[],
    tiled = false,
  ) {
    const texture = new Texture({ width, height } as HTMLCanvasElement);
    if (tiled) texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    // Make room for the picture and its mipmaps; there is nothing to copy yet.
    texture.source.dataReady = false;
    texture.needsUpdate = true;
    gl.initTexture(texture);
    this.texture = texture;
  }
  *fill(): Work {
    const { gl, texture } = this;
    const strips = this.pictures.flatMap(({ area: [x, y, w, h], paint, rows = h }) =>
      Array.from({ length: Math.ceil(h / rows) }, (_, i) => {
        const top = i * rows;
        return { x, y, w, h, top, height: Math.min(rows, h - top), paint };
      }),
    );
    for (const [i, { x, y, w, h, top, height, paint }] of strips.entries()) {
      const { canvas, ctx } = canvasOf(w, height);
      ctx.translate(0, -top);
      strip = { top, bottom: top + height };
      paint(ctx, w, h);
      // Three's own `copyTextureToTexture` reads five settings back, each of which waits for the
      // graphics card to catch up.
      const context = gl.getContext() as WebGL2RenderingContext;
      const { __webglTexture: target } = gl.properties.get(texture) as {
        __webglTexture: WebGLTexture;
      };
      gl.state.bindTexture(context.TEXTURE_2D, target);
      context.pixelStorei(context.UNPACK_FLIP_Y_WEBGL, true);
      context.pixelStorei(context.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      context.pixelStorei(context.UNPACK_ALIGNMENT, 4);
      context.pixelStorei(context.UNPACK_COLORSPACE_CONVERSION_WEBGL, context.NONE);
      context.texSubImage2D(
        context.TEXTURE_2D,
        0,
        x,
        // Textures count from the bottom.
        texture.image.height - y - top - height,
        context.RGBA,
        context.UNSIGNED_BYTE,
        canvas,
      );
      if (i === strips.length - 1) context.generateMipmap(context.TEXTURE_2D);
      yield;
    }
  }
}

/** One picture of the sheet on a canvas of its own, sharper by `scale`, for baked stills. */
export function pictureOf(name: RegionName, scale = 1) {
  const [x, y, w, h] = SHEET[name];
  const { canvas, ctx } = canvasOf(w * scale, h * scale);
  ctx.scale(scale, scale);
  strip = { top: 0, bottom: h };
  PICTURES[name](ctx, w, h, new Random(x * 7 + y + 11));
  return canvas;
}

/** Every label, poster and material swatch of the workshop on one sheet. */
export function workshopAtlas(gl: WebGLRenderer) {
  const pictures = Object.entries(SHEET).map(([name, area]) => {
    const [x, y] = area;
    return {
      area,
      rows: name === 'pegboard' || name === 'garage' ? 128 : undefined,
      paint: (ctx: Draw, w: number, h: number) =>
        PICTURES[name as RegionName](ctx, w, h, new Random(x * 7 + y + 11)),
    };
  });
  return new PaintedTexture(gl, WIDTH, HEIGHT, pictures);
}

/** Painted brick, 4 by 2 world units to a tile. */
export function brickTexture(gl: WebGLRenderer) {
  const paint = (ctx: Draw) => {
    const rng = new Random(77);
    ctx.fillStyle = '#8d8f98';
    ctx.fillRect(0, 0, 1024, 512);
    const height = 32,
      width = 73.14;
    for (let row = 0; row < 16; row++)
      for (let column = -1; column < 14 && inStrip(row * height, height); column++) {
        const x = (column + (row % 2) / 2) * width,
          y = row * height;
        const seed = new Random(row * 53 + ((column + 14) % 14) * 7 + 3);
        const shade = 196 + seed.next() * 42;
        const w = width - 4,
          h = height - 4;
        ctx.fillStyle = `rgb(${shade - 4},${shade},${shade + 3})`;
        ctx.beginPath();
        ctx.roundRect(x + 2, y + 2, w, h, 5);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.34)';
        ctx.fillRect(x + 5, y + 3, w - 6, 3);
        ctx.fillStyle = 'rgba(22,26,46,.3)';
        ctx.fillRect(x + 5, y + h - 2, w - 6, 3.4);
        if (seed.next() < 0.12) {
          // A chip in the paint shows warm clay.
          ctx.fillStyle = 'rgba(176,112,82,.7)';
          ctx.beginPath();
          ctx.ellipse(
            x + 14 + seed.next() * 40,
            y + 6 + seed.next() * 16,
            5 + seed.next() * 9,
            4,
            0.3,
            0,
            7,
          );
          ctx.fill();
        }
      }
    for (let i = 0; i < 6000; i++) {
      const tone = rng.next() < 0.5 ? '255,255,255' : '20,24,44',
        alpha = rng.next() * 0.1;
      const x = rng.next() * 1024,
        y = rng.next() * 512,
        w = 1 + rng.next() * 3,
        h = 1 + rng.next() * 3;
      if (!inStrip(y, h)) continue;
      ctx.fillStyle = `rgba(${tone},${alpha})`;
      ctx.fillRect(x, y, w, h);
    }
  };
  return new PaintedTexture(gl, 1024, 512, [{ area: [0, 0, 1024, 512], paint, rows: 128 }], true);
}

/** Polished, scuffed concrete with cut joints, 4 by 4 world units to a tile. */
export function concreteTexture(gl: WebGLRenderer) {
  const wrapped = (x: number, y: number, r: number, draw: (x: number, y: number) => void) => {
    for (const dx of [-1024, 0, 1024])
      for (const dy of [-1024, 0, 1024])
        if (x + dx > -r && x + dx < 1024 + r && inStrip(y + dy - r, r * 2)) draw(x + dx, y + dy);
  };
  const paint = (ctx: Draw) => {
    const rng = new Random(404);
    ctx.fillStyle = '#d2d3d6';
    ctx.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 90; i++) {
      const r = 50 + rng.next() * 150;
      const tone = rng.next() < 0.5 ? '250,248,240' : '88,92,112';
      wrapped(rng.next() * 1024, rng.next() * 1024, r, (x, y) => {
        const cloud = ctx.createRadialGradient(x, y, 0, x, y, r);
        cloud.addColorStop(0, `rgba(${tone},.13)`);
        cloud.addColorStop(1, `rgba(${tone},0)`);
        ctx.fillStyle = cloud;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      });
    }
    for (let i = 0; i < 15000; i++) {
      const tone = rng.next() < 0.45 ? '255,255,255' : '48,48,66',
        alpha = rng.next() * 0.16;
      const s = 1 + rng.next() * 2.6;
      const x = rng.next() * 1024,
        y = rng.next() * 1024;
      if (!inStrip(y, s)) continue;
      ctx.fillStyle = `rgba(${tone},${alpha})`;
      ctx.fillRect(x, y, s, s);
    }
    for (let i = 0; i < 50; i++) {
      const x = rng.next() * 1024,
        y = rng.next() * 1024;
      ctx.strokeStyle = `rgba(${rng.next() < 0.6 ? '255,255,255' : '40,40,60'},.16)`;
      ctx.lineWidth = 1 + rng.next() * 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 30, y + 10, x + 40 + rng.next() * 60, y + (rng.next() - 0.5) * 80);
      ctx.stroke();
    }
    for (const at of [0, 512]) {
      ctx.fillStyle = 'rgba(42,44,62,.62)';
      ctx.fillRect(at, 0, 5, 1024);
      ctx.fillRect(0, at, 1024, 5);
      ctx.fillStyle = 'rgba(255,255,255,.4)';
      ctx.fillRect(at + 5, 0, 2.4, 1024);
      ctx.fillRect(0, at + 5, 1024, 2.4);
    }
    // One hairline crack.
    ctx.strokeStyle = 'rgba(40,40,58,.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(512, 700);
    for (let i = 1; i < 9; i++) ctx.lineTo(512 + i * 26, 700 + Math.sin(i * 2.4) * 16 + i * 9);
    ctx.stroke();
  };
  return new PaintedTexture(gl, 1024, 1024, [{ area: [0, 0, 1024, 1024], paint, rows: 64 }], true);
}

// The scuffs decide how worn the letters look. This seed is the look that was approved.
const WEAR_SEED = 913 + 45366 * 0x6d2b79f5;

/** The paint, oil and rubber left on the floor. World rectangle in room space. */
export const FLOOR_ART = { x: -8, z: -6.2, width: 20, depth: 15 };

export function floorArt(gl: WebGLRenderer, footprints: readonly Rect[]) {
  const scale = 102.4;
  const X = (x: number) => (x - FLOOR_ART.x) * scale,
    Z = (z: number) => (z - FLOOR_ART.z) * scale;
  const TAU = Math.PI * 2;
  const paint = (ctx: Draw) => {
    const rng = new Random(WEAR_SEED);
    // Bay lines, worn thin where wheels cross them.
    ctx.fillStyle = '#d8a32f';
    for (const x of [-4.75, 5.05]) ctx.fillRect(X(x), Z(-5.2), 0.13 * scale, 11.6 * scale);
    ctx.fillRect(X(-4.75), Z(-5.2), 9.9 * scale, 0.13 * scale);
    ctx.fillStyle = '#d9cfb4';
    ctx.save();
    ctx.translate(X(7.05), Z(1.9));
    text(ctx, 'BAY', 0, -96, 104, '#d9cfb4');
    text(ctx, '1', 0, 28, 220, '#d9cfb4');
    ctx.strokeStyle = '#d9cfb4';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.roundRect(-128, -168, 256, 320, 34);
    ctx.stroke();
    ctx.restore();
    // Hazard apron in front of the roller door.
    ctx.save();
    ctx.beginPath();
    ctx.rect(X(-7.9), Z(-5.95), 5 * scale, 0.42 * scale);
    ctx.clip();
    ctx.translate(X(-7.9), Z(-5.95));
    stripes(ctx, 5 * scale, 0.42 * scale, '#d8a32f', '#2b2c38', 26);
    ctx.restore();
    // Wear: erase flecks and long scuffs from all of the paint.
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 9000; i++) {
      const alpha = 0.25 + rng.next() * 0.6;
      const x = rng.next() * 2048,
        y = rng.next() * 1536,
        w = 1 + rng.next() * 6,
        h = 1 + rng.next() * 4;
      if (!inStrip(y, h)) continue;
      ctx.globalAlpha = alpha;
      ctx.fillRect(x, y, w, h);
    }
    ctx.globalAlpha = 0.3;
    ctx.lineWidth = 9;
    for (let i = 0; i < 60; i++) {
      const x = rng.next() * 2048,
        y = rng.next() * 1536;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 40 + rng.next() * 160, y + rng.next() * 40);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // Tyre marks from the door to the turntable, and a tight turn beside it.
    const track = (points: [number, number][], gauge: number, alpha: number) => {
      for (const side of [-gauge, gauge]) {
        ctx.save();
        ctx.setLineDash([9, 7]);
        for (const lane of [-9, 0, 9]) {
          ctx.lineDashOffset = lane;
          ctx.lineWidth = 7.5;
          ctx.strokeStyle = `rgba(24,24,34,${alpha})`;
          ctx.beginPath();
          const [a, b, c, d] = points;
          ctx.moveTo(X(a[0] + side) + lane, Z(a[1]));
          ctx.bezierCurveTo(
            X(b[0] + side) + lane,
            Z(b[1]),
            X(c[0] + side * 0.6) + lane,
            Z(c[1] - side * 0.6),
            X(d[0]),
            Z(d[1] - side) - lane,
          );
          ctx.stroke();
        }
        ctx.restore();
      }
    };
    track(
      [
        [-5.5, -6],
        [-5.5, -2.5],
        [-5, -1],
        [-2, -0.6],
      ],
      0.75,
      0.42,
    );
    track(
      [
        [6.2, 8.6],
        [6, 5.2],
        [4.4, 3.4],
        [1, 2.6],
      ],
      0.75,
      0.36,
    );

    // Oil, with a thin glossy edge.
    for (const [x, z, r] of [
      [3.7, 4.5, 0.5],
      [4.35, 4.9, 0.2],
      [-4.3, 2.2, 0.42],
      [6.3, -1.5, 0.55],
      [2.6, 5.2, 0.34],
      [8.6, 0.2, 0.36],
      [-6.4, -3.2, 0.4],
    ]) {
      ctx.save();
      ctx.translate(X(x), Z(z));
      ctx.beginPath();
      for (let i = 0; i <= 28; i++) {
        const a = (i / 28) * TAU;
        const wobble = 1 + 0.16 * Math.sin(a * 3 + x) + 0.1 * Math.sin(a * 5 + z);
        ctx.lineTo(Math.cos(a) * r * scale * wobble, Math.sin(a) * r * scale * wobble * 0.86);
      }
      ctx.closePath();
      const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, r * scale * 1.2);
      pool.addColorStop(0, 'rgba(18,18,28,.8)');
      pool.addColorStop(0.75, 'rgba(24,24,36,.62)');
      pool.addColorStop(1, 'rgba(30,28,38,.24)');
      ctx.fillStyle = pool;
      ctx.fill();
      ctx.restore();
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = 'rgba(22,22,32,.5)';
        ctx.beginPath();
        const a = rng.next() * TAU;
        const d = r * (1.2 + rng.next() * 0.9) * scale;
        ctx.arc(X(x) + Math.cos(a) * d, Z(z) + Math.sin(a) * d, 2 + rng.next() * 6, 0, TAU);
        ctx.fill();
      }
    }
    // Low sun through the four door windows.
    for (let i = 0; i < 4; i++) {
      const left = X(-7.35 + i * 1.14 + 0.5);
      ctx.save();
      ctx.shadowColor = 'rgba(255,206,130,.5)';
      ctx.shadowBlur = 22;
      ctx.shadowOffsetX = 4096;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(left - 4096, Z(-3.9));
      ctx.lineTo(left + 88 - 4096, Z(-3.9));
      ctx.lineTo(left + 88 + 74 - 4096, Z(-2.5));
      ctx.lineTo(left + 74 - 4096, Z(-2.5));
      ctx.fill();
      ctx.restore();
    }
    // Soft contact shadows under everything that stands on the floor.
    ctx.save();
    ctx.shadowColor = 'rgba(10,12,28,.78)';
    ctx.shadowOffsetX = 4096;
    for (const [x, z, w, d] of footprints) {
      ctx.shadowBlur = 26;
      ctx.fillRect(X(x - w / 2) - 4096, Z(z - d / 2), w * scale, d * scale);
    }
    ctx.shadowColor = 'rgba(10,12,28,.85)';
    ctx.shadowBlur = 60;
    ctx.beginPath();
    ctx.arc(X(0) - 4096, Z(0), 3.62 * scale, 0, TAU);
    ctx.fill();
    ctx.restore();
  };
  return new PaintedTexture(gl, 2048, 1536, [{ area: [0, 0, 2048, 1536], paint, rows: 96 }]);
}

/** Chequer plate with a worn gold ring, for the turning part of the stand. */
export function plateTexture(gl: WebGLRenderer) {
  const size: Rect = [0, 0, 1024, 1024];
  return new PaintedTexture(gl, 1024, 1024, [{ area: size, paint: paintPlate, rows: 256 }]);
}

function paintPlate(ctx: Draw) {
  const rng = new Random(31);
  const TAU = Math.PI * 2;
  // Dark and rubbed dull: the stand is there to show something else.
  ctx.fillStyle = '#5b5c66';
  ctx.fillRect(0, 0, 1024, 1024);
  ctx.lineCap = 'round';
  // Fine and even, and rubbed down to nothing in the middle, where everything has stood.
  for (let row = 0; row < 64; row++)
    for (let column = 0; column < 64 && inStrip(row * 16 - 8, 24); column++) {
      const x = column * 16 + 8,
        y = row * 16 + 8,
        worn = Math.min(1, 0.45 + Math.hypot(x - 512, y - 512) / 700);
      const lean = (row + column) % 2 ? 4 : -4;
      ctx.lineWidth = 3.6;
      ctx.strokeStyle = `rgba(28,31,50,${(0.42 * worn).toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(x - 4, y + lean + 1.4);
      ctx.lineTo(x + 4, y - lean + 1.4);
      ctx.stroke();
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = `rgba(150,158,180,${(0.44 * worn).toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(x - 4, y + lean);
      ctx.lineTo(x + 4, y - lean);
      ctx.stroke();
    }
  const ring = (radius: number, width: number, color: string) => {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(512, 512, radius, 0, TAU);
    ctx.stroke();
  };
  ring(486, 52, '#3d4358');
  ring(462, 4, 'rgba(255,255,255,.2)');
  ring(436, 14, '#c98f2c');
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * TAU;
    const long = i % 6 === 0;
    ctx.lineWidth = long ? 9 : 4;
    ctx.strokeStyle = long ? '#cfc3a8' : 'rgba(207,195,168,.5)';
    ctx.beginPath();
    ctx.moveTo(512 + Math.cos(a) * 474, 512 + Math.sin(a) * 474);
    ctx.lineTo(512 + Math.cos(a) * (long ? 498 : 490), 512 + Math.sin(a) * (long ? 498 : 490));
    ctx.stroke();
  }
  // Rubber where vehicles roll on and off.
  ctx.lineCap = 'butt';
  for (const side of [-1, 1])
    for (let i = 0; i < 5; i++) {
      ctx.setLineDash([10, 8]);
      ctx.lineWidth = 11;
      ctx.strokeStyle = 'rgba(24,24,36,.24)';
      ctx.beginPath();
      ctx.moveTo(512 + side * 124 + i * 11 - 22, 60);
      ctx.lineTo(512 + side * 124 + i * 11 - 22, 964);
      ctx.stroke();
    }
  ctx.setLineDash([]);
  // Rubbed spots where the paint of the treads has gone, and old oil in the corners.
  for (let i = 0; i < 46; i++) {
    const a = rng.next() * TAU,
      r = Math.sqrt(rng.next()) * 430,
      wide = 16 + rng.next() * 46;
    const [x, y] = [512 + Math.cos(a) * r, 512 + Math.sin(a) * r];
    const spot = ctx.createRadialGradient(x, y, 0, x, y, wide);
    const tone = i % 3 ? '22,22,36' : '168,166,176';
    spot.addColorStop(0, `rgba(${tone},.2)`);
    spot.addColorStop(1, `rgba(${tone},0)`);
    ctx.fillStyle = spot;
    ctx.fillRect(x - wide, y - wide, wide * 2, wide * 2);
  }
  const shade = ctx.createRadialGradient(512, 512, 120, 512, 512, 512);
  shade.addColorStop(0, 'rgba(20,22,40,.1)');
  shade.addColorStop(0.75, 'rgba(20,22,40,.12)');
  shade.addColorStop(1, 'rgba(20,22,40,.5)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 1024, 1024);
}

/** A soft round spot, for lamp glows, dust puffs and motes. */
export function glowTexture() {
  const { canvas, ctx } = canvasOf(64, 64);
  const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(0.35, 'rgba(255,255,255,.42)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 64, 64);
  return new CanvasTexture(canvas);
}
