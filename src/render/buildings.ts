import type { PropKit } from './prop-kit';
import { type Surface } from './surface-paint';

// Houses, farm buildings and building sites. Everything faces +z and stands on y = 0; whoever
// places it opens a group first.

export const CREAM = '#f3e7cb',
  INK = '#2f4456',
  BRICK = '#b9573f',
  SLATE = '#5a6f80',
  TILE = '#bf5a3d',
  STONE = '#a69f90',
  CONCRETE = '#b8b1a3',
  AMBER = '#f0b13a',
  GLASS = '#3f6f86',
  GLEAM = '#a9d5e2';
type V3 = [number, number, number];

/** A window in its frame: sill, bars, a gleam across the pane, perhaps shutters and flowers. */
function pane(
  k: PropKit,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  { trim = CREAM, shutters = '', flowers = false, bars = true } = {},
) {
  k.box(x, y, z, w + 0.26, h + 0.26, 0.12, { color: trim, bevel: 0.03, made: 'plain' });
  k.box(x, y, z + 0.05, w, h, 0.06, { color: GLASS, made: 'plain' });
  k.prism(
    [
      [x - w * 0.42, y - h * 0.1],
      [x - w * 0.1, y - h * 0.1],
      [x + w * 0.2, y + h * 0.42],
      [x - w * 0.12, y + h * 0.42],
    ],
    z + 0.08,
    z + 0.085,
    { color: GLEAM, made: 'plain' },
  );
  if (bars) {
    k.box(x, y, z + 0.1, 0.07, h, 0.05, { color: trim, made: 'plain' });
    k.box(x, y + h * 0.08, z + 0.1, w, 0.07, 0.05, { color: trim, made: 'plain' });
  }
  k.box(x, y - h / 2 - 0.16, z + 0.1, w + 0.44, 0.1, 0.32, { color: trim, bevel: 0.02 });
  if (shutters)
    for (const s of [-1, 1]) {
      const at = x + s * (w / 2 + 0.38);
      k.box(at, y, z, 0.44, h + 0.2, 0.1, { color: shutters, bevel: 0.02, made: 'painted' });
      for (let i = 0; i < 4; i++)
        k.box(at, y - h * 0.36 + i * h * 0.24, z + 0.06, 0.34, 0.05, 0.04, {
          color: shutters,
          vary: 0.3,
          made: 'plain',
        });
    }
  if (!flowers) return;
  k.box(x, y - h / 2 - 0.16, z + 0.34, w + 0.2, 0.24, 0.26, { color: '#8a5d3b', bevel: 0.03 });
  for (let i = 0; i < 6; i++)
    k.ball(x - w / 2 + (i + 0.5) * (w / 6), y - h / 2, z + 0.34 + (i % 2) * 0.06, 0.15, {
      color: ['#e8577a', '#f3f0e4', '#f2b63c', '#5f9d49'][i % 4],
      made: 'leaf',
    });
}

/** Both slopes of a roof whose ridge runs along x, laid in overlapping courses. */
function pitched(
  k: PropKit,
  w: number,
  y: number,
  d: number,
  rise: number,
  color: string,
  { over = 0.45, made = 'stone' as Surface, trim = CREAM } = {},
) {
  const half = d / 2 + over,
    slope = Math.hypot(half, rise * (half / (d / 2))),
    tilt = Math.atan2(rise, d / 2),
    rows = Math.max(4, Math.round(slope / 0.62)),
    peak = y + rise;
  for (const s of [-1, 1]) {
    for (let i = 0; i < rows; i++) {
      const t = ((i + 0.5) / rows) * slope;
      k.box(
        0,
        peak - Math.sin(tilt) * t + 0.1,
        s * Math.cos(tilt) * t,
        w + over * 2,
        0.13,
        slope / rows + 0.14,
        { color, vary: 0.16, made, rx: s * (tilt - 0.07), bevel: 0.02, grain: 0 },
      );
    }
    // Boards along the open ends, and a gutter under the eaves.
    for (const e of [-1, 1])
      k.beam(
        [e * (w / 2 + over), peak + 0.05, 0],
        [e * (w / 2 + over), peak - Math.sin(tilt) * slope, s * Math.cos(tilt) * slope],
        0.1,
        { color: trim, tall: 0.26, made: 'plain' },
      );
    k.box(
      0,
      peak - Math.sin(tilt) * slope,
      s * (Math.cos(tilt) * slope + 0.04),
      w + 0.7,
      0.13,
      0.15,
      {
        color: trim,
        made: 'plain',
        bevel: 0.04,
      },
    );
  }
  k.box(0, peak + 0.17, 0, w + over * 2 + 0.1, 0.16, 0.34, { color, vary: 0.1, made, bevel: 0.05 });
}
/** Fills the triangles under a pitched roof. */
function gables(
  k: PropKit,
  w: number,
  y: number,
  d: number,
  rise: number,
  color: string,
  made: Surface,
) {
  k.group(0, y, 0, Math.PI / 2, () => {
    for (const s of [-1, 1])
      k.prism(
        [
          [-d / 2, 0],
          [d / 2, 0],
          [0, rise],
        ],
        s * (w / 2 - 0.1) - 0.1,
        s * (w / 2 - 0.1) + 0.1,
        { color, made },
      );
  });
}
function chimney(k: PropKit, x: number, y: number, z: number, h: number) {
  for (let i = 0; i < Math.round(h / 0.3); i++)
    k.box(x, y + 0.15 + i * 0.3, z, 0.9 - (i % 2) * 0.03, 0.28, 0.76 - (i % 2) * 0.03, {
      color: BRICK,
      vary: 0.22,
      made: 'stone',
      bevel: 0.03,
    });
  k.box(x, y + h + 0.08, z, 1.1, 0.18, 0.96, { color: STONE, bevel: 0.04 });
  for (const s of [-0.2, 0.2])
    k.tube(x + s, y + h + 0.36, z, 0.11, 0.14, 0.42, { color: TILE, sides: 10, made: 'stone' });
}

/** What goes on up on a roof, on the slope that is seen from above. */
export type RoofLife = 'mending' | 'kite' | 'garden';

/** A duck of the building trade, sitting down for a moment. */
function roofer(k: PropKit, x: number, y: number, z: number, ry: number, hat: string) {
  k.group(x, y, z, ry, () => {
    k.ball(0, 0.42, 0, 0.46, { color: '#ffc61e', detail: 2, smooth: true, made: 'plain' });
    k.ball(0, 0.62, -0.36, 0.17, { color: '#ffb90a', detail: 1, smooth: true, made: 'plain' });
    k.ball(0, 1.02, 0.1, 0.35, { color: '#ffd034', detail: 2, smooth: true, made: 'plain' });
    k.box(0, 0.96, 0.46, 0.3, 0.11, 0.26, { color: '#ff7a1c', bevel: 0.04, made: 'plain' });
    for (const s of [-1, 1]) {
      k.ball(s * 0.14, 1.1, 0.39, 0.055, { color: INK, detail: 1, smooth: true, made: 'plain' });
      k.box(s * 0.2, 0.06, 0.5, 0.2, 0.09, 0.34, { color: '#ff8a2c', bevel: 0.03, made: 'plain' });
      k.ball(s * 0.42, 0.44, 0.08, 0.2, {
        color: '#ffb90a',
        detail: 1,
        smooth: true,
        made: 'plain',
      });
    }
    k.tube(0, 1.34, 0.08, 0.2, 0.37, 0.22, { color: hat, sides: 14, made: 'plain' });
    k.tube(0, 1.22, 0.12, 0.45, 0.45, 0.05, { color: hat, sides: 14, made: 'plain' });
  });
}

/** Nobody notices a roof until something happens on it. */
function roofLife(
  k: PropKit,
  { w, h, d }: { w: number; h: number; d: number },
  rise: number,
  life: RoofLife,
) {
  const tilt = Math.atan2(rise, d / 2),
    peak = h + rise;
  /** Opens a frame on the slope: x along the ridge, z up toward it, y out of the roof. */
  const on = (x: number, down: number, build: () => void) =>
    k.group(
      x,
      peak - Math.sin(tilt) * down + 0.17 * Math.cos(tilt),
      -Math.cos(tilt) * down - 0.17 * Math.sin(tilt),
      0,
      build,
      -tilt,
    );
  const skylight = (x: number, down: number) =>
    on(x, down, () => {
      k.box(0, 0.08, 0, 1.24, 0.2, 1.5, { color: CREAM, bevel: 0.03, made: 'plain' });
      k.box(0, 0.17, 0, 0.98, 0.08, 1.24, { color: GLASS, made: 'plain' });
      k.box(-0.16, 0.215, 0.1, 0.3, 0.012, 0.9, { color: GLEAM, ry: 0.5, made: 'plain' });
      k.box(0, 0.2, 0, 0.98, 0.06, 0.07, { color: CREAM, made: 'plain' });
    });
  const moss = (x: number, down: number, size: number) =>
    on(x, down, () => {
      for (let i = 0; i < 5; i++)
        k.mound(
          Math.sin(i * 2.4) * size * 0.7,
          0,
          Math.cos(i * 2.4) * size * 0.45,
          size * (0.5 + 0.09 * i),
          0.1,
          { color: i % 2 ? '#6f8f45' : '#5b7d3d', made: 'leaf' },
        );
    });
  const eaves = Math.hypot(d / 2, rise);
  moss(-w * 0.4, eaves * 0.94, 0.62);
  moss(w * 0.12, eaves * 1.02, 0.5);
  if (life === 'mending') {
    skylight(w * 0.02, eaves * 0.4);
    // A patch is open down to the laths, and half of it has its new shingles.
    on(-w * 0.27, eaves * 0.52, () => {
      k.box(0, 0.02, 0, 2.6, 0.06, 2.2, { color: '#4a3527', made: 'wood' });
      for (let i = 0; i < 5; i++)
        k.box(0, 0.07, -0.88 + i * 0.44, 2.6, 0.08, 0.12, { color: '#c99c5f', made: 'wood' });
      for (let row = 0; row < 3; row++)
        for (let i = 0; i < 6 - row * 2; i++)
          k.box(-1.1 + i * 0.44 + (row % 2) * 0.1, 0.14, -0.8 + row * 0.5, 0.4, 0.08, 0.6, {
            color: ['#e08a4a', '#d67c3d', '#e99b58'][(i + row) % 3],
            rx: 0.06,
            bevel: 0.02,
            made: 'plain',
          });
    });
    on(-w * 0.03, eaves * 0.74, () => {
      k.box(0, 0.24, 0, 0.72, 0.36, 0.4, { color: '#d9402f', bevel: 0.05, made: 'painted' });
      k.box(0, 0.47, 0, 0.4, 0.07, 0.08, { color: INK, made: 'plain' });
    });
    on(-w * 0.27, eaves * 0.98, () => {
      for (const s of [-0.34, 0.34])
        k.box(s, 0.24, -0.2, 0.1, 0.1, 2.6, { color: '#e2b36a', made: 'wood', bevel: 0.02 });
      for (let i = 0; i < 6; i++)
        k.box(0, 0.25, -1.3 + i * 0.44, 0.68, 0.07, 0.08, { color: '#e2b36a', made: 'wood' });
    });
    roofer(k, -w * 0.12, peak + 0.2, -0.1, Math.PI + 0.5, '#ff8a1f');
  } else if (life === 'kite') {
    skylight(-w * 0.22, eaves * 0.46);
    skylight(w * 0.04, eaves * 0.46);
    // It came down behind the ridge and has hung there since the last windy day.
    on(-w * 0.02, eaves * 0.86, () =>
      k.group(0.5, 0.18, 0.3, 0.6, () => {
        const half = (hue: string, outline: [number, number][]) =>
          k.group(0, 0, 0, 0, () => k.prism(outline, 0, 0.05, { color: hue }), -Math.PI / 2);
        half('#f04a3a', [
          [0, -1.15],
          [0.72, 0.12],
          [0, 0.72],
        ]);
        half('#ffc53d', [
          [0, 0.72],
          [-0.72, 0.12],
          [0, -1.15],
        ]);
        for (let i = 0; i < 5; i++)
          k.box(Math.sin(i * 1.4) * 0.22, 0.03, 1.35 + i * 0.34, 0.3, 0.05, 0.14, {
            color: ['#35b9c8', '#fff0cc'][i % 2],
            ry: Math.sin(i * 1.4) * 0.6,
            made: 'plain',
          });
      }),
    );
  } else {
    // Whoever lives here has a chair, a parasol and tomatoes up on the roof.
    skylight(-w * 0.26, eaves * 0.44);
    on(w * 0.06, eaves * 0.5, () => {
      k.box(0, 0.36, -0.1, 3, 0.12, 1.9, { color: '#c08a52', made: 'wood', rx: tilt, bevel: 0.02 });
      for (const x of [-1.2, -0.4])
        k.group(x, 0.4, -0.5, 0, () => {
          k.box(0, 0.2, 0, 0.6, 0.4, 0.5, { color: TILE, bevel: 0.04, made: 'plain' });
          for (let i = 0; i < 4; i++)
            k.ball(Math.sin(i * 2) * 0.18, 0.56 + (i % 2) * 0.16, Math.cos(i * 2) * 0.16, 0.2, {
              color: i === 2 ? '#e5432f' : '#5b9a45',
              made: 'leaf',
            });
        });
      k.tube(0.8, 1.2, 0, 0.05, 0.05, 1.7, { color: CREAM, sides: 8, made: 'plain', rx: tilt });
      for (let i = 0; i < 10; i++)
        k.group(0.8, 2.05, 0, (i / 10) * Math.PI * 2, () =>
          k.box(0, 0, 0.5, 0.36, 0.05, 1, {
            color: i % 2 ? '#e5432f' : CREAM,
            rx: 0.3,
            made: 'plain',
          }),
        );
    });
  }
}

export interface House {
  w: number;
  d: number;
  /** Height of the walls. */
  h: number;
  wall: string;
  roof: string;
  door?: string;
  shutters?: string;
  /** Boards laid across, brick courses or smooth plaster. */
  skin?: 'boards' | 'brick' | 'plaster';
  porch?: boolean;
  dormers?: number[];
  smoke?: boolean;
  /** Something that happens on the slope away from the door. */
  life?: RoofLife;
}
export function house(k: PropKit, o: House) {
  const { w, d, h, wall, roof, door = '#2f7f8d', shutters = '', skin = 'boards' } = o;
  const rise = d * 0.4,
    storeys = Math.max(1, Math.round(h / 2.8));
  k.box(0, 0.2, 0, w + 0.24, 0.5, d + 0.24, { color: STONE, bevel: 0.06, made: 'stone' });
  if (skin === 'plaster') k.box(0, h / 2, 0, w, h, d, { color: wall, made: 'stone' });
  else {
    const size = skin === 'brick' ? 0.36 : 0.3,
      rows = Math.round((h - 0.4) / size);
    for (let i = 0; i < rows; i++)
      k.box(0, 0.4 + (i + 0.5) * size, 0, w - (i % 2) * 0.05, size - 0.015, d - (i % 2) * 0.05, {
        color: wall,
        vary: skin === 'brick' ? 0.16 : 0.07,
        made: skin === 'brick' ? 'stone' : 'painted',
        bevel: 0.03,
        grain: 0,
      });
  }
  for (const s of [-1, 1])
    for (const e of [-1, 1])
      k.box(s * (w / 2 - 0.02), h / 2, e * (d / 2 - 0.02), 0.24, h, 0.24, {
        color: CREAM,
        made: 'plain',
        bevel: 0.03,
      });
  gables(k, w, h, d, rise, wall, skin === 'boards' ? 'painted' : 'stone');
  pitched(k, w, h, d, rise, roof);
  const bays = Math.max(3, Math.round(w / 2.7)),
    half = (bays - 1) / 2;
  for (let floor = 0; floor < storeys; floor++)
    for (let i = 0; i < bays; i++) {
      if (!floor && i === Math.floor(half)) continue;
      const x = ((i - half) * (w - 1.2)) / bays,
        y = 1.75 + (floor * (h - 0.4)) / storeys;
      pane(k, x, y, d / 2 + 0.02, 0.95, 1.25, { shutters, flowers: !floor && i % 2 === 0 });
    }
  // The back is lived in as well: windows, a kitchen door, a lamp over it and a barrel by the wall.
  k.group(0, 0, 0, Math.PI, () => {
    for (let floor = 0; floor < storeys; floor++)
      for (let i = 0; i < bays; i++) {
        const x = ((i - half) * (w - 1.2)) / bays;
        if (!floor && !i) {
          k.box(x, 1.42, d / 2 + 0.03, 1.36, 2.3, 0.12, {
            color: CREAM,
            made: 'plain',
            bevel: 0.03,
          });
          k.box(x, 1.35, d / 2 + 0.09, 1.02, 2.06, 0.08, { color: door, made: 'painted' });
          k.box(x, 1.85, d / 2 + 0.14, 0.62, 0.7, 0.04, { color: GLASS, made: 'plain' });
          for (let n = 0; n < 2; n++)
            k.box(x, 2.95 - n * 0.12, d / 2 + 0.22 + n * 0.3, 1.8, 0.1, 0.4, {
              color: roof,
              rx: 0.42,
              made: 'stone',
            });
          continue;
        }
        pane(k, x, 1.75 + (floor * (h - 0.4)) / storeys, d / 2 + 0.02, 0.95, 1.25, {
          shutters,
          flowers: !floor && i === bays - 1,
        });
      }
    k.tube(w / 2 - 0.62, 0.62, d / 2 + 0.52, 0.4, 0.36, 1.1, {
      color: '#8a5d3b',
      sides: 16,
      made: 'wood',
    });
    for (const y of [0.35, 0.9])
      k.ring(w / 2 - 0.62, y, d / 2 + 0.52, 0.4, 0.03, { color: INK, rx: Math.PI / 2 });
  });
  for (const s of [-1, 1])
    k.group(0, 0, 0, (s * Math.PI) / 2, () => {
      for (const x of [-d * 0.24, d * 0.24])
        for (let floor = 0; floor < storeys; floor++)
          pane(k, x, 1.75 + (floor * (h - 0.4)) / storeys, w / 2 + 0.02, 0.9, 1.2, { shutters });
      k.tube(0, h + rise * 0.42, w / 2 + 0.06, 0.42, 0.42, 0.1, {
        color: CREAM,
        rx: Math.PI / 2,
        sides: 20,
        made: 'plain',
      });
      k.tube(0, h + rise * 0.42, w / 2 + 0.1, 0.3, 0.3, 0.06, {
        color: GLASS,
        rx: Math.PI / 2,
        sides: 20,
        made: 'plain',
      });
    });
  // Door, with its steps, lamp and a little roof or a whole porch.
  const x = ((Math.floor(half) - half) * (w - 1.2)) / bays;
  k.group(x, 0, d / 2, 0, () => {
    k.box(0, 1.52, 0.03, 1.5, 2.5, 0.14, { color: CREAM, made: 'plain', bevel: 0.03 });
    k.box(0, 1.45, 0.1, 1.12, 2.2, 0.08, { color: door, made: 'painted', bevel: 0.02 });
    for (const s of [-0.27, 0.27])
      for (const [y, tall] of [
        [0.95, 0.7],
        [1.9, 0.75],
      ])
        k.box(s, y, 0.15, 0.36, tall, 0.04, { color: door, vary: 0.4, made: 'plain', bevel: 0.02 });
    k.ball(0.42, 1.4, 0.2, 0.06, { color: AMBER, detail: 1, made: 'plain' });
    if (o.porch) return;
    for (const i of [0, 1])
      k.box(0, 0.3 - i * 0.18, 0.5 + i * 0.36, 1.9 + i * 0.3, 0.18, 0.5, {
        color: STONE,
        bevel: 0.03,
      });
    for (let i = 0; i < 3; i++)
      k.box(0, 3.16 - i * 0.12, 0.24 + i * 0.3, 2.1, 0.1, 0.4, {
        color: roof,
        vary: 0.1,
        rx: 0.42,
        made: 'stone',
      });
  });
  if (o.porch) {
    const deep = 1.9,
      z = d / 2 + deep / 2;
    k.box(0, 0.3, z, w * 0.94, 0.16, deep, { color: '#b98f60', made: 'wood', bevel: 0.03 });
    k.box(0, 0.1, z, w * 0.9, 0.3, deep - 0.2, { color: STONE });
    for (const i of [0, 1])
      k.box(x, 0.2 - i * 0.16, d / 2 + deep + 0.2 + i * 0.3, 1.8, 0.16, 0.36, {
        color: '#b98f60',
        made: 'wood',
      });
    const posts = 5;
    for (let i = 0; i < posts; i++) {
      const u = -w * 0.45 + (i * w * 0.9) / (posts - 1);
      k.box(u, 1.65, d / 2 + deep - 0.12, 0.17, 2.6, 0.17, {
        color: CREAM,
        made: 'plain',
        bevel: 0.03,
      });
      for (const s of [-1, 1])
        if (Math.abs(u + s * 0.3) < w * 0.46)
          k.box(u + s * 0.24, 2.72, d / 2 + deep - 0.12, 0.09, 0.6, 0.09, {
            color: CREAM,
            made: 'plain',
            rz: s * -0.8,
          });
    }
    for (const s of [-1, 1]) {
      const from = s < 0 ? -w * 0.45 : x + 0.95,
        to = s < 0 ? x - 0.95 : w * 0.45;
      k.box((from + to) / 2, 1.22, d / 2 + deep - 0.12, to - from, 0.09, 0.12, {
        color: CREAM,
        made: 'plain',
      });
      for (let u = from + 0.15; u < to; u += 0.3)
        k.box(u, 0.8, d / 2 + deep - 0.12, 0.06, 0.8, 0.06, { color: CREAM, made: 'plain' });
    }
    for (let i = 0; i < 4; i++)
      k.box(0, 3.4 - i * 0.16, d / 2 + 0.22 + i * 0.52, w + 0.5, 0.11, 0.64, {
        color: roof,
        vary: 0.12,
        rx: 0.3,
        made: 'stone',
      });
    k.box(0, 2.96, d / 2 + deep - 0.1, w * 0.95, 0.2, 0.2, {
      color: CREAM,
      made: 'plain',
      bevel: 0.03,
    });
  }
  for (const u of o.dormers ?? [])
    k.group(u, h + rise * 0.24, d * 0.27, 0, () => {
      k.box(0, 0.55, 0, 1.5, 1.3, 1.6, { color: wall, made: 'painted' });
      pane(k, 0, 0.6, 0.82, 0.8, 0.8);
      k.group(0, 1.15, 0, Math.PI / 2, () => {
        gables(k, 1.7, 0, 1.6, 0.7, wall, 'painted');
        pitched(k, 1.7, 0, 1.6, 0.7, roof, { over: 0.2 });
      });
    });
  if (o.life) roofLife(k, o, rise, o.life);
  if (o.smoke !== false) chimney(k, w * 0.3, h + rise * 0.3, -d * 0.16, rise * 0.7 + 1);
}

/** A round store of steel rings with a ladder up its side and a chute from its cap. */
export function silo(
  k: PropKit,
  x: number,
  z: number,
  r: number,
  h: number,
  body: string,
  cap: string,
) {
  k.group(x, 0, z, 0, () => {
    k.tube(0, 0.25, 0, r + 0.2, r + 0.3, 0.6, { color: STONE, sides: 24, made: 'stone' });
    const rings = Math.round(h / 0.95);
    for (let i = 0; i < rings; i++) {
      const y = 0.5 + ((i + 0.5) * (h - 0.5)) / rings;
      k.tube(0, y, 0, r, r, (h - 0.5) / rings - 0.05, {
        color: body,
        sides: 28,
        vary: 0.09,
        made: 'plain',
      });
      k.tube(0, y + (h - 0.5) / rings / 2, 0, r + 0.05, r + 0.05, 0.1, {
        color: cap,
        sides: 28,
        made: 'plain',
      });
    }
    for (let i = 0; i < 3; i++)
      k.tube(0, h + r * (0.1 + i * 0.2), 0, r * (0.72 - i * 0.29), r * (1.06 - i * 0.31), r * 0.2, {
        color: cap,
        sides: 28,
        vary: 0.1,
        made: 'plain',
      });
    k.tube(0, h + r * 0.68, 0, 0.16, 0.2, 0.4, { color: AMBER, sides: 12, made: 'plain' });
    // Ladder in its cage.
    for (const s of [-0.22, 0.22])
      k.box(s, h / 2 + 0.4, r + 0.18, 0.06, h, 0.06, { color: INK, made: 'metal' });
    for (let y = 0.6; y < h + 0.6; y += 0.4)
      k.box(0, y, r + 0.18, 0.44, 0.05, 0.05, { color: INK, made: 'metal' });
    for (let y = 2.6; y < h + 0.6; y += 1.1)
      k.ring(0, y, r + 0.32, 0.38, 0.03, { color: INK, made: 'metal', rx: Math.PI / 2 });
  });
}

/** A long shed of corrugated sheet with rolling doors. */
export function shed(
  k: PropKit,
  w: number,
  h: number,
  d: number,
  wall: string,
  roof: string,
  doors = 1,
) {
  k.box(0, 0.3, 0, w + 0.1, 0.7, d + 0.1, { color: STONE, made: 'stone', bevel: 0.04 });
  const count = Math.round(w / 0.7);
  k.box(0, h / 2, 0, w - 0.1, h, d - 0.1, { color: wall, made: 'plain' });
  for (let i = 0; i < count; i++)
    k.box(-w / 2 + ((i + 0.5) * w) / count, h / 2 + 0.3, 0, (w / count) * 0.55, h - 0.6, d, {
      color: wall,
      vary: 0.1,
      made: 'plain',
      bevel: 0.04,
    });
  gables(k, w, h, d, d * 0.24, wall, 'plain');
  pitched(k, w, h, d, d * 0.24, roof, { made: 'tin', over: 0.6, trim: INK });
  for (let i = 0; i < doors; i++) {
    const x = (i - (doors - 1) / 2) * 4.8;
    k.box(x, 1.95, d / 2 + 0.04, 3.9, 3.9, 0.2, { color: CREAM, made: 'plain', bevel: 0.04 });
    for (let r = 0; r < 8; r++)
      k.box(x, 0.24 + r * 0.45, d / 2 + 0.16, 3.5, 0.42, 0.08, {
        color: '#7fa7ae',
        made: 'plain',
        bevel: 0.04,
        vary: 0.08,
      });
    k.box(x, 4.15, d / 2 + 0.4, 4.2, 0.12, 0.9, { color: roof, rx: 0.25, made: 'tin' });
  }
}

/** A village church: a nave, and a tower with clock and spire. */
export function church(k: PropKit) {
  k.group(3.6, 0, 0, 0, () => {
    k.box(0, 2.3, 0, 8, 4.6, 5, { color: '#ece3cf', made: 'stone' });
    gables(k, 8, 4.6, 5, 2.8, '#ece3cf', 'stone');
    pitched(k, 8, 4.6, 5, 2.8, SLATE);
    for (const x of [-2.6, 0, 2.6]) pane(k, x, 2.6, 2.52, 0.8, 2);
  });
  k.box(-2, 4.4, 0, 3.2, 8.8, 3.2, { color: '#f4ecd9', made: 'stone' });
  for (const y of [0.3, 5.4, 8.7]) k.box(-2, y, 0, 3.5, 0.3, 3.5, { color: STONE, bevel: 0.05 });
  k.tube(-2, 11.4, 0, 0.05, 2.5, 5.4, { color: SLATE, sides: 4, ry: Math.PI / 4, made: 'stone' });
  k.box(-2, 14.6, 0, 0.1, 1.2, 0.1, { color: AMBER, made: 'plain' });
  k.box(-2, 14.7, 0, 0.6, 0.1, 0.1, { color: AMBER, made: 'plain' });
  k.tube(-2, 7.1, 1.62, 0.95, 0.95, 0.12, {
    color: CREAM,
    rx: Math.PI / 2,
    sides: 24,
    made: 'plain',
  });
  k.tube(-2, 7.1, 1.7, 0.78, 0.78, 0.06, { color: INK, rx: Math.PI / 2, sides: 24, made: 'plain' });
  k.box(-2, 7.35, 1.76, 0.08, 0.6, 0.04, { color: CREAM, made: 'plain' });
  k.box(-1.8, 7.1, 1.76, 0.44, 0.08, 0.04, { color: CREAM, made: 'plain' });
  k.box(-2, 1.4, 1.62, 1.4, 2.6, 0.14, { color: '#7d5233', made: 'wood' });
}

/** Poles beside a road with wires sagging from one to the next. */
export function wires(k: PropKit, points: V3[], h = 7, wood = '#7a5a40') {
  points.forEach(([x, y, z], i) => {
    const next = points[i + 1] ?? points[i],
      last = points[i - 1] ?? points[i];
    const turn = Math.atan2(-(next[2] - last[2]), next[0] - last[0]);
    k.group(x, y, z, turn, () => {
      k.tube(0, h / 2, 0, 0.11, 0.17, h, { color: wood, sides: 8, made: 'wood' });
      k.box(0, h - 0.5, 0, 0.14, 0.16, 2.2, { color: wood, made: 'wood' });
      for (const s of [-0.9, 0, 0.9])
        k.tube(0, h - 0.28 + (s ? 0 : 0.35), s, 0.05, 0.08, 0.26, {
          color: CREAM,
          sides: 8,
          made: 'plain',
        });
    });
    if (next === points[i]) return;
    const [dx, dz] = [next[0] - x, next[2] - z],
      long = Math.hypot(dx, dz);
    for (const s of [-0.9, 0, 0.9]) {
      const at = (t: number): V3 => [
        x + dx * t + (dz / long) * -s,
        y + h - 0.16 + (s ? 0 : 0.35) - 0.9 * 4 * t * (1 - t) + (next[1] - y) * t,
        z + dz * t + (dx / long) * s,
      ];
      for (let j = 0; j < 7; j++)
        k.beam(at(j / 7), at((j + 1) / 7), 0.028, { color: '#7d8ba6', made: 'plain' });
    }
  });
}

/** Two rows of lattice between corner posts: masts, jibs and towers. */
function lattice(
  k: PropKit,
  from: V3,
  to: V3,
  side: number,
  step: number,
  thick: number,
  color: string,
) {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]),
    flat = to[1] === from[1],
    n = Math.max(2, Math.round(long / step)),
    s = side / 2;
  const at = (t: number, a: number, b: number): V3 => [
    from[0] + (to[0] - from[0]) * t + (flat ? 0 : a * s),
    from[1] + (to[1] - from[1]) * t + (flat ? a * s : 0),
    from[2] + (to[2] - from[2]) * t + b * s,
  ];
  const corners = [
    [-1, -1],
    [-1, 1],
    [1, 1],
    [1, -1],
  ];
  const part = { color, made: 'plain' as Surface };
  corners.forEach(([a, b], c) => {
    k.beam(at(0, a, b), at(1, a, b), thick, part);
    const [p, q] = corners[(c + 1) % 4];
    for (let i = 0; i < n; i++) {
      const [t0, t1] = [i / n, (i + 1) / n];
      k.beam(at(t1, a, b), at(t1, p, q), thick * 0.6, part);
      if ((i + c) % 2) k.beam(at(t0, a, b), at(t1, p, q), thick * 0.55, part);
      else k.beam(at(t0, p, q), at(t1, a, b), thick * 0.55, part);
    }
  });
}

/** A crane that stands over a whole district. The jib points along +x. */
export function skyCrane(k: PropKit, h: number, jib: number, color: string) {
  k.box(0, 0.5, 0, 4.6, 1, 4.6, { color: CONCRETE, made: 'stone', bevel: 0.15 });
  lattice(k, [0, 1, 0], [0, h, 0], 1.5, 1.6, 0.2, color);
  k.box(0, h + 0.25, 0, 2.1, 0.5, 2.1, { color: INK, made: 'metal', bevel: 0.08 });
  k.box(1.7, h + 0.3, 1.1, 1.5, 1.9, 1.4, { color: CREAM, made: 'plain', bevel: 0.12 });
  k.box(2.46, h + 0.5, 1.1, 0.06, 1.1, 1.1, { color: GLASS, made: 'plain' });
  k.box(1.7, h + 0.5, 1.82, 1.1, 1, 0.06, { color: GLASS, made: 'plain' });
  lattice(k, [-1, h + 1.2, 0], [jib, h + 1.2, 0], 1.1, 1.7, 0.15, color);
  lattice(k, [-1, h + 1.2, 0], [-jib * 0.34, h + 1.2, 0], 1, 1.7, 0.14, color);
  for (let i = 0; i < 3; i++)
    k.box(-jib * 0.34 + 0.6 + i * 1.05, h + 0.2, 0, 0.95, 2.6, 1.5, {
      color: CONCRETE,
      vary: 0.12,
      made: 'stone',
      bevel: 0.08,
    });
  lattice(k, [0, h + 0.5, 0], [0, h + 6, 0], 0.9, 1.5, 0.14, color);
  for (const x of [jib * 0.45, jib * 0.85])
    k.beam([0, h + 6, 0], [x, h + 1.75, 0], 0.07, { color: INK, made: 'plain' });
  k.beam([0, h + 6, 0], [-jib * 0.32, h + 1.7, 0], 0.07, { color: INK, made: 'plain' });
  const x = jib * 0.62;
  k.box(x, h + 0.5, 0, 1.4, 0.4, 1.2, { color: INK, made: 'metal' });
  for (const s of [-0.3, 0.3])
    k.box(x + s, h - 3.2, 0, 0.05, 7.4, 0.05, { color: INK, made: 'plain' });
  k.box(x, h - 7.1, 0, 0.9, 0.8, 0.5, { color: '#d9482f', made: 'plain', bevel: 0.1 });
  // A load on its way up.
  for (const s of [-1, 1])
    k.beam([x, h - 7.5, 0], [x + s * 1.5, h - 9.2, 0], 0.05, { color: INK, made: 'plain' });
  for (let i = 0; i < 3; i++)
    k.box(x, h - 9.35 - i * 0.24, 0, 4.4, 0.2, 1, { color: '#c9803a', made: 'metal', vary: 0.15 });
}

/** Poles, planks and netting in front of a wall that is still growing. */
function scaffold(k: PropKit, w: number, h: number, z: number, net: string) {
  const bays = Math.max(2, Math.round(w / 2.4)),
    decks = Math.floor(h / 2.1);
  const steel = { color: '#8d9ba4', made: 'plain' as Surface };
  for (let i = 0; i <= bays; i++)
    for (const s of [0, 1.1]) k.box(-w / 2 + (i * w) / bays, h / 2, z + s, 0.09, h, 0.09, steel);
  for (let j = 1; j <= decks; j++) {
    const y = j * 2.1;
    k.box(0, y, z + 0.55, w + 0.3, 0.1, 1.05, { color: '#c79a5f', made: 'wood', vary: 0.14 });
    for (const e of [0.5, 1]) k.box(0, y + e, z + 1.12, w, 0.06, 0.06, steel);
    for (let i = 0; i < bays; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / bays;
      if ((i + j) % 3)
        k.beam([x - w / bays / 2, y - 2.1, z + 1.14], [x + w / bays / 2, y, z + 1.14], 0.05, steel);
      if ((i * 2 + j) % 5 < 2)
        k.box(x, y + 1, z + 1.2, w / bays - 0.1, 1.9, 0.04, {
          color: net,
          made: 'plain',
          vary: 0.14,
        });
    }
  }
}

/** What stands about on a floor that is being worked on, `y` being its top. */
function working(k: PropKit, w: number, d: number, y: number) {
  const wood = { color: '#c9995c', made: 'wood' as Surface, vary: 0.16 };
  k.group(w * 0.3, y, d * 0.2, 0.12, () => {
    k.box(0, 0.08, 0, 1.7, 0.14, 1.2, wood);
    for (let i = 0; i < 9; i++)
      k.box(-0.54 + (i % 3) * 0.54, 0.36 + Math.floor(i / 3) * 0.4, 0, 0.5, 0.38, 1.05, {
        color: BRICK,
        made: 'stone',
        vary: 0.2,
        bevel: 0.03,
      });
  });
  k.group(-w * 0.32, y, d * 0.27, -0.2, () => {
    for (let i = 0; i < 4; i++)
      k.box((i % 2) * 0.12, 0.1 + i * 0.16, 0, 3, 0.13, 0.9 - i * 0.12, wood);
  });
  k.group(w * 0.12, y, -d * 0.3, 0.5, () => {
    k.tube(0, 0.6, 0, 0.62, 0.62, 0.8, { color: '#2f8597', rx: Math.PI / 2, sides: 14 });
    for (const z of [-0.42, 0.42])
      k.tube(0, 0.6, z, 0.95, 0.95, 0.1, { color: '#b9854c', rx: Math.PI / 2, sides: 14 });
  });
  k.group(w * 0.36, y, -d * 0.28, 0, () => {
    k.box(0, 0.7, 0, 1.3, 1.4, 1, { color: AMBER, made: 'painted', bevel: 0.07 });
    k.box(0, 0.8, 0.52, 0.9, 0.7, 0.04, { color: INK, made: 'metal' });
    k.box(0.3, 1.5, 0, 0.16, 0.3, 0.16, { color: INK, made: 'metal' });
  });
  // Bars laid out in both directions, waiting for concrete.
  for (let i = 0; i < 7; i++) {
    const bar = { color: '#a85a36', made: 'plain' as Surface };
    k.box(-w * 0.06, y + 0.1, -d * 0.02 + i * 0.36, 2.7, 0.06, 0.06, bar);
    k.box(-w * 0.06 - 1.1 + i * 0.36, y + 0.14, -d * 0.02 + 1.08, 0.06, 0.06, 2.7, bar);
  }
}

/** A concrete tower that has reached half its height: slabs, columns, brickwork and bare steel. */
export function risingTower(k: PropKit, w: number, d: number, floors: number, net = '#3a9a8e') {
  const storey = 3.1,
    [nx, nz] = [Math.round(w / 3.6), Math.round(d / 3.6)];
  const raw = { color: CONCRETE, made: 'stone' as Surface };
  k.box(0, 0.1, 0, w + 1.4, 0.5, d + 1.4, { ...raw, bevel: 0.1 });
  for (let f = 0; f <= floors; f++) {
    const y = f * storey;
    if (f) k.box(0, y, 0, w + 0.5, 0.34, d + 0.5, { ...raw, bevel: 0.05, vary: 0.08 });
    for (let i = 0; i <= nx; i++)
      for (let j = 0; j <= nz; j++) {
        if (i % nx && j % nz) continue;
        const [x, z] = [
          -w / 2 + (i * w) / nx + (i ? -0.25 : 0.25) * +(i % nx === 0),
          -d / 2 + (j * d) / nz,
        ];
        if (f < floors) k.box(x, y + storey / 2, z, 0.5, storey, 0.5, { ...raw, bevel: 0.04 });
        else
          for (const a of [-0.15, 0.15])
            for (const b of [-0.15, 0.15])
              k.box(x + a, y + 0.75, z + b, 0.05, 1.4, 0.05, { color: '#b4643c', made: 'plain' });
      }
    if (f === floors) continue;
    // Lower floors are walled in, bay by bay; the upper ones only have a rail.
    for (const [side, count, reach, half] of [
      [0, nx, w, d / 2],
      [Math.PI / 2, nz, d, w / 2],
      [-Math.PI / 2, nz, d, w / 2],
    ] as const)
      k.group(0, y, 0, side, () => {
        for (let i = 0; i < count; i++) {
          const x = -reach / 2 + ((i + 0.5) * reach) / count,
            bay = reach / count - 0.5;
          if (f < floors - 2 && (i * 3 + f * 2) % 7 !== 0) {
            const glazed = f < floors - 3;
            k.box(x, 1.55, half - 0.12, bay, storey - 0.34, 0.2, {
              color: glazed ? '#d8a878' : BRICK,
              made: 'stone',
              vary: 0.12,
            });
            pane(k, x, 1.7, half, bay * 0.58, 1.5, {
              trim: glazed ? CREAM : CONCRETE,
              bars: glazed,
            });
          } else
            for (const h of [0.6, 1.1])
              k.box(x, h, half + 0.12, bay + 0.5, 0.1, 0.06, {
                color: h > 1 ? '#e8702f' : CREAM,
                made: 'plain',
              });
          if (f === floors - 1)
            k.box(x + 0.6, storey / 2, half - 1.4, 0.12, storey - 0.3, 0.12, {
              color: AMBER,
              made: 'plain',
            });
        }
      });
  }
  // The shaft for lift and stairs runs ahead, in its red shutters.
  const [shaft, tall] = [-w * 0.14, floors * storey + 4.4];
  k.box(shaft, tall / 2 + 0.2, -d * 0.1, 3.4, tall, 3.2, raw);
  // Every pour has left a seam and a row of tie holes, and the last one is still in its boards.
  for (let y = 1.7; y < tall - 2.4; y += 1.55) {
    k.box(shaft, y, -d * 0.1, 3.47, 0.07, 3.27, { color: '#8b8f93', made: 'plain' });
    for (const s of [-1, 0, 1]) {
      k.box(shaft + s, y + 0.75, -d * 0.1 + 1.6, 0.13, 0.13, 0.05, { color: INK, made: 'plain' });
      k.box(shaft + 1.7, y + 0.75, -d * 0.1 + s, 0.05, 0.13, 0.13, { color: INK, made: 'plain' });
    }
  }
  k.box(shaft, tall - 1.1, -d * 0.1, 3.7, 1.7, 3.5, { color: '#c9803a', made: 'wood' });
  for (const s of [-1.2, -0.4, 0.4, 1.2]) {
    k.box(shaft + s, tall - 1.1, -d * 0.1, 0.13, 1.9, 3.74, { color: AMBER, made: 'painted' });
    k.box(shaft, tall - 1.1, -d * 0.1 + s, 3.94, 1.9, 0.13, { color: AMBER, made: 'painted' });
  }
  working(k, w, d, floors * storey + 0.17);
  // On top of it a motor room under a tin roof, a hoist, and the little tree that says: topped out.
  k.group(-w * 0.14, floors * storey + 4.6, -d * 0.1, 0, () => {
    k.box(0, 0.5, 0, 3, 1.5, 2.8, { color: '#c4583c', made: 'stone', bevel: 0.05 });
    for (const x of [-0.7, 0.7]) {
      k.box(x, 0.6, 1.43, 0.78, 0.8, 0.08, { color: INK, made: 'metal' });
      for (let i = 0; i < 4; i++)
        k.box(x, 0.32 + i * 0.19, 1.48, 0.7, 0.07, 0.05, { color: '#8d979a', made: 'plain' });
    }
    k.group(0, 1.25, 0, 0, () =>
      k.prism(
        [
          [-1.85, 0],
          [1.85, 0],
          [1.85, 0.35],
          [-1.85, 0.95],
        ],
        -1.7,
        1.7,
        { color: '#4f8f98', made: 'tin' },
      ),
    );
    k.beam([-1.2, 1.9, 0.4], [-1.2, 1.9, 3.4], 0.16, { color: AMBER, made: 'metal' });
    k.beam([-1.2, 2.6, 0.2], [-1.2, 1.95, 3.2], 0.07, { color: INK, made: 'metal' });
    k.beam([-1.2, 1.85, 3.2], [-1.2, 0.3, 3.2], 0.04, { color: INK, made: 'metal' });
    k.box(-1.2, 0.05, 3.2, 0.7, 0.4, 0.7, { color: '#c39a68', made: 'wood', bevel: 0.03 });
    k.box(1.1, 1.75, 0, 0.1, 0.5, 0.1, { color: INK, made: 'metal' });
    k.plant(1.1, 1.9, 0, 0.34, 'pine', { color: '#4d9460' });
  });
  k.group(w * 0.2, 0, 0, 0, () => scaffold(k, w * 0.56, floors * storey + 1.6, d / 2 + 0.55, net));
}

/** A frame of red steel, bolted up floor by floor, glass already in at the foot. */
export function steelFrame(k: PropKit, w: number, d: number, floors: number) {
  const storey = 3.4,
    bays = Math.round(w / 4);
  const steel = { color: '#c9502f', made: 'painted' as Surface };
  const beam = (x: number, y: number, z: number, long: number, turn: number) =>
    k.group(x, y, z, turn, () => {
      for (const e of [-0.2, 0.2]) k.box(0, e, 0, long, 0.07, 0.34, steel);
      k.box(0, 0, 0, long, 0.36, 0.09, steel);
    });
  for (let f = 1; f <= floors; f++) {
    const y = f * storey,
      reach = f > floors - 2 ? bays - 1 : bays;
    for (const z of [-d / 2, d / 2])
      beam(-w / 2 + (reach * 2 * w) / bays / 4, y, z, (reach * w) / bays, 0);
    for (let i = 0; i <= reach; i++) {
      const x = -w / 2 + (i * w) / bays;
      beam(x, y, 0, d, Math.PI / 2);
      for (const z of [-d / 2, d / 2]) k.box(x, y - storey / 2, z, 0.34, storey, 0.34, steel);
    }
    const [mid, long] = [-w / 2 + (reach * w) / bays / 2, (reach * w) / bays];
    // Plates and bolts where beam meets column.
    for (let i = 0; i <= reach; i++)
      for (const s of [-1, 1]) {
        const x = -w / 2 + (i * w) / bays;
        k.box(x, y, s * (d / 2 + 0.18), 0.78, 0.62, 0.06, { color: '#a83e24', made: 'painted' });
        for (const a of [-0.26, 0.26])
          for (const b of [-0.2, 0.2])
            k.box(x + a, y + b, s * (d / 2 + 0.23), 0.1, 0.1, 0.06, { color: CREAM });
      }
    if (f < floors) {
      k.box(mid, y + 0.26, 0, long, 0.16, d, { color: CONCRETE, made: 'stone' });
      // The floor above is still bare tin, laid sheet by sheet as far as it goes.
      if (f === floors - 1) {
        for (let i = 0; i * 0.5 < long * 0.62; i++)
          k.box(mid - long / 2 + 0.25 + i * 0.5, y + 0.37, 0, 0.26, 0.1, d - 0.3, {
            color: i % 8 < 4 ? '#9fb0ba' : '#8d9faa',
            made: 'metal',
          });
        working(k, long, d, y + 0.4);
      }
      for (const s of [-1, 1])
        for (const h of [0.8, 1.35])
          k.box(mid, y + h, s * (d / 2 + 0.02), long, 0.09, 0.07, {
            color: h > 1 ? '#ffc53d' : CREAM,
            made: 'plain',
          });
    }
    if (f % 2) {
      const x = -w / 2 + ((f % bays) * w) / bays;
      k.beam([x, y - storey, d / 2], [x + w / bays, y, d / 2], 0.14, steel);
      k.beam([x + w / bays, y - storey, d / 2], [x, y, d / 2], 0.14, steel);
    }
    if (f > floors - 2) continue;
    for (let i = 0; i < bays * 2; i++)
      if ((i * 5 + f * 3) % 11 > f)
        k.box(
          -w / 2 + ((i + 0.5) * w) / bays / 2,
          y - storey / 2 + 0.1,
          d / 2 + 0.2,
          w / bays / 2 - 0.12,
          storey - 0.5,
          0.08,
          {
            color: i % 3 ? '#4d8fa3' : '#6fb2c0',
            made: 'plain',
            vary: 0.1,
          },
        );
  }
}
