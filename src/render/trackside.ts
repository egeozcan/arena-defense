import type { Builder, Dress } from './dressing';
import { along, bunting } from './dressing';
import type { PropKit } from './prop-kit';

// The long side that faces the road. Seen from above it would hide the floor, so there it is left
// out; from the seat of a machine it says where the arena ends: boards, tyres, lamps and flags.

const INK = '#2b3942',
  CREAM = '#efe4c8';

type Motif = 'star' | 'balloon' | 'arrows' | 'stripes' | 'duck';
/** Painted signs without a word: understood in every language. */
function motif(k: PropKit, what: Motif, z: number, w: number, h: number, on: string) {
  const flat = { made: 'plain' as const };
  const disc = (x: number, y: number, r: number, color: string, lift = 0) =>
    k.tube(x, y, z + 0.015 + lift, r, r, 0.03, { color, rx: Math.PI / 2, sides: 24, ...flat });
  if (what === 'star')
    for (const x of [-w * 0.3, 0, w * 0.3])
      k.group(x, 0, z, 0, () =>
        k.prism(
          Array.from({ length: 10 }, (_, i): [number, number] => {
            const a = (i / 10) * Math.PI * 2 + Math.PI / 2,
              r = h * (i % 2 ? 0.15 : 0.36) * (x ? 0.8 : 1);
            return [Math.cos(a) * r, Math.sin(a) * r];
          }),
          0,
          0.03,
          { color: on, ...flat },
        ),
      );
  else if (what === 'balloon') {
    disc(0, 0.02, h * 0.38, '#ffffff');
    disc(0, h * 0.07, h * 0.19, '#e5432f', 0.02);
    k.box(0, -h * 0.17, z + 0.045, 0.035, h * 0.16, 0.02, { color: INK, ...flat });
    k.ring(0, 0.02, z + 0.05, h * 0.37, h * 0.045, { color: '#e5432f', ...flat });
    k.box(0, 0.02, z + 0.07, h * 0.72, h * 0.08, 0.02, { color: '#e5432f', rz: 0.78, ...flat });
    for (const s of [-1, 1])
      k.box(s * w * 0.33, 0, z + 0.02, w * 0.16, h * 0.14, 0.03, {
        color: on,
        bevel: 0.01,
        ...flat,
      });
  } else if (what === 'arrows')
    for (let i = 0; i < 5; i++)
      for (const v of [-1, 1])
        k.box(-w * 0.34 + i * w * 0.17, v * h * 0.13, z + 0.02, h * 0.13, h * 0.42, 0.03, {
          color: on,
          rz: v * 0.72,
          ...flat,
        });
  else if (what === 'stripes')
    for (let i = 0; i < 9; i++)
      k.prism(
        [
          [-w * 0.46 + i * w * 0.104, -h * 0.4],
          [-w * 0.41 + i * w * 0.104, -h * 0.4],
          [-w * 0.37 + i * w * 0.104, h * 0.4],
          [-w * 0.42 + i * w * 0.104, h * 0.4],
        ],
        z,
        z + 0.03,
        { color: on, ...flat },
      );
  else {
    // The mascot in profile.
    disc(-h * 0.05, -h * 0.12, h * 0.24, '#ffd23f');
    disc(h * 0.14, h * 0.16, h * 0.17, '#ffd23f', 0.01);
    k.prism(
      [
        [-h * 0.42, h * 0.04],
        [-h * 0.1, -h * 0.02],
        [-h * 0.14, -h * 0.3],
      ],
      z,
      z + 0.04,
      { color: '#ffd23f', ...flat },
    );
    k.prism(
      [
        [h * 0.27, h * 0.2],
        [h * 0.46, h * 0.13],
        [h * 0.27, h * 0.08],
      ],
      z,
      z + 0.05,
      { color: '#f07a24', ...flat },
    );
    disc(h * 0.18, h * 0.2, h * 0.03, INK, 0.03);
    for (const s of [-1, 1])
      k.box(s * w * 0.36, 0, z + 0.02, w * 0.12, h * 0.5, 0.03, {
        color: on,
        bevel: 0.01,
        ...flat,
      });
  }
}

/** A lamp post whose head leans over the rim, with a pennant below it. */
function lamp({ solid: k, glow }: Dress, x: number, h: number, pole: string, flag: string) {
  k.box(x, h / 2, -0.35, 0.16, h, 0.16, { color: pole, bevel: 0.03 });
  k.box(x, 0.2, -0.35, 0.42, 0.5, 0.42, { color: '#a69c8a', bevel: 0.08, made: 'stone' });
  k.beam([x, h, -0.35], [x, h + 0.22, 0.4], 0.1, { color: pole });
  k.tube(x, h + 0.14, 0.42, 0.1, 0.3, 0.24, { color: INK, sides: 16 });
  glow.tube(x, h + 0.02, 0.42, 0.2, 0.2, 0.05, { color: '#ffe6ae', sides: 14 });
  k.prism(
    [
      [x + 0.1, h - 0.3],
      [x + 0.86, h - 0.38],
      [x + 0.7, h - 0.95],
      [x + 0.86, h - 1.5],
      [x + 0.1, h - 1.56],
    ],
    -0.37,
    -0.34,
    { color: flag, made: 'plain' },
  );
}

/** Old tyres in a heap of three, painted so that nobody drives into them twice. */
function tyres(k: PropKit, x: number, colors: [string, string]) {
  for (let i = 0; i < 3; i++)
    k.group(x + (k.random() - 0.5) * 0.08, 0.17 + i * 0.29, -0.1, k.random() * 3, () => {
      k.ring(0, 0, 0, 0.33, 0.15, { color: colors[i % 2], rx: Math.PI / 2, made: 'plain' });
      k.tube(0, 0, 0, 0.2, 0.2, 0.12, { color: '#1d2429', sides: 16, made: 'plain' });
    });
}

/** The seven bars of a figure: top, both upper sides, middle, both lower sides, bottom. */
const FIGURES = ['1110111', '0010010', '1011101', '1011011', '0111010'];
function figure(k: PropKit, n: number, h: number, color: string) {
  const w = h * 0.52,
    t = h * 0.15;
  const bars: [number, number, boolean][] = [
    [0, h / 2 - t / 2, true],
    [-w / 2 + t / 2, h / 4, false],
    [w / 2 - t / 2, h / 4, false],
    [0, 0, true],
    [-w / 2 + t / 2, -h / 4, false],
    [w / 2 - t / 2, -h / 4, false],
    [0, -h / 2 + t / 2, true],
  ];
  bars.forEach(([x, y, lies], i) => {
    if (FIGURES[n][i] === '1')
      k.box(x, y, 0, lies ? w : t, lies ? t : h / 2, 0.04, { color, bevel: 0.012, made: 'plain' });
  });
}

/** The score of the day, on posts behind the fence where everyone can read it. */
function scoreboard(
  { solid: k, glow }: Dress,
  x: number,
  paint: { frame: string; board: string; post: string; made: 'wood' | 'metal' },
) {
  const { frame, board, post, made } = paint;
  k.group(x, 0, -1.35, 0, () => {
    for (const s of [-1, 1]) {
      k.box(s * 1.9, 1.9, 0, 0.24, 4.4, 0.24, { color: post, made, bevel: 0.04 });
      k.beam([s * 1.9, 0.2, -1.5], [s * 1.9, 2.7, -0.1], 0.16, { color: post, made });
      k.beam([s * 1.9, 1.05, 0.05], [s * 0.9, 1.85, 0.05], 0.13, { color: post, made });
    }
    k.box(0, 2.95, 0.02, 5.1, 2.1, 0.2, { color: frame, bevel: 0.07, made: 'painted' });
    for (let b = 0; b < 5; b++)
      k.box((k.random() - 0.5) * 0.04, 2.95 + (b - 2) * 0.36, 0.12, 4.74, 0.345, 0.06, {
        color: board,
        bevel: 0.014,
        vary: 0.1,
        made: 'painted',
      });
    k.group(-1.5, 2.95, 0.15, 0, () => motif(k, 'balloon', 0, 0.1, 1.9, board));
    // Three plates on hooks, changed by hand after every round.
    for (const [i, n] of [1, 2, 4].entries())
      k.group(0.05 + i * 0.86, 2.93, 0.2, 0, () => {
        k.box(0, 0, 0, 0.76, 1.2, 0.07, { color: '#1f2b33', bevel: 0.03, made: 'metal' });
        k.box(0, 0, 0.04, 0.76, 0.018, 0.02, { color: '#0f161b', made: 'plain' });
        for (const s of [-0.22, 0.22])
          k.box(s, 0.66, 0.02, 0.05, 0.16, 0.05, { color: '#b9bdb6', made: 'metal' });
        k.group(0, 0, 0.05, 0, () => figure(k, n, 0.86, '#ffdc7a'));
      });
    // A little roof keeps the rain off the figures; lamps hang below its edge.
    for (const s of [-1, 1])
      k.box(0, 4.22 + 0.02, s * 0.24, 5.6, 0.09, 0.62, {
        color: s > 0 ? '#c9482f' : '#a63a26',
        rx: s * 0.5,
        bevel: 0.03,
        made: 'painted',
      });
    for (let i = 0; i < 9; i++)
      glow.group(x, 0, -1.35, 0, () =>
        glow.ball(-2.4 + i * 0.6, 4.02, 0.5, 0.065, {
          color: i % 2 ? '#ffe6ae' : '#ffb35a',
          detail: 1,
        }),
      );
    // Two horns say it to those who cannot see it.
    for (const s of [-1, 1])
      k.group(s * 1.1, 4.62, 0, s * 0.5, () => {
        k.box(0, -0.1, 0, 0.07, 0.3, 0.07, { color: INK, made: 'metal' });
        k.tube(0, 0.08, 0.2, 0.26, 0.07, 0.42, {
          color: '#b9bdb6',
          rx: Math.PI / 2,
          sides: 18,
          made: 'metal',
        });
        k.tube(0, 0.08, 0.42, 0.22, 0.2, 0.02, {
          color: INK,
          rx: Math.PI / 2,
          sides: 18,
          made: 'plain',
        });
      });
  });
}

/** A windsock on a tall pole, half filled. */
function windsock(k: PropKit, x: number, h: number) {
  k.tube(x, h / 2, -1.1, 0.05, 0.09, h, { color: '#e8e4d8', sides: 12, made: 'metal' });
  k.ball(x, h + 0.05, -1.1, 0.1, { color: '#ffc53d', detail: 1, made: 'plain' });
  k.group(x, h - 0.2, -1.1, 0.5, () => {
    for (let i = 0; i < 5; i++) {
      const lean = 0.16 + i * 0.1;
      k.tube(0.3 + i * 0.47, -i * i * 0.05 - 0.05, 0, 0.31 - i * 0.045, 0.27 - i * 0.045, 0.48, {
        color: i % 2 ? '#fbf3df' : '#e5432f',
        rz: Math.PI / 2 - lean,
        sides: 18,
        made: 'plain',
      });
    }
  });
}

const farmSide: Builder = (d) =>
  along('south', d, (length) => {
    const { solid: k } = d,
      flags = ['#e5432f', '#ffc53d', '#6cbf4b', CREAM];
    const bay = 6,
      plans: [Motif, string, string][] = [
        ['balloon', '#ffcf56', INK],
        ['star', '#b8402c', CREAM],
        ['duck', '#2f8597', CREAM],
        ['arrows', CREAM, '#c9482f'],
      ];
    for (let i = 0; i <= length / bay; i++) {
      const x = i * bay;
      k.box(x, 0.66, -0.35, 0.3, 1.5, 0.3, { color: CREAM, bevel: 0.05, made: 'painted' });
      k.box(x, 1.45, -0.35, 0.4, 0.1, 0.4, { color: '#8a5d3b', bevel: 0.03 });
      if (i % 2 === 1) lamp(d, x + 0.4, 3.5, '#6d4c30', flags[i % 4]);
      if (x + bay > length) break;
      for (const y of [0.34, 1.08])
        k.box(x + bay / 2, y, -0.36, bay - 0.2, 0.16, 0.1, { color: '#a97847', vary: 0.14 });
      const [what, ground, on] = plans[i % plans.length];
      k.group(x + bay / 2, 0.74, -0.24, 0, () => {
        const w = 4.6,
          h = 0.94;
        for (let b = 0; b < 4; b++)
          k.box((k.random() - 0.5) * 0.12, -h * 0.375 + (b * h) / 4, 0, w, h / 4 - 0.015, 0.08, {
            color: ground,
            made: 'painted',
            vary: 0.08,
            bevel: 0.012,
          });
        motif(k, what, 0.045, w, h, on);
      });
    }
    for (let i = 1; i + 2 <= length / bay; i += 2)
      bunting(k, [i * bay + 0.4, 3.2, -0.35], [(i + 2) * bay + 0.4, 3.2, -0.35], flags, 0.75);
    // Between the stands.
    scoreboard(d, length * 0.47, {
      frame: '#efe4c8',
      board: '#2f6f5f',
      post: '#7a5636',
      made: 'wood',
    });
    windsock(k, length * 0.12, 6.4);
  });

const siteSide: Builder = (d) =>
  along('south', d, (length) => {
    const { solid: k } = d,
      flags = ['#e5432f', '#ffc53d', '#35b9c8', '#ffffff'];
    const bay = 8,
      plans: [Motif, string, string][] = [
        ['stripes', '#ffb52e', INK],
        ['balloon', '#2f8597', CREAM],
        ['arrows', INK, '#ffb52e'],
        ['duck', '#c9482f', CREAM],
      ];
    for (let i = 0; i < length / bay; i++) {
      const x = i * bay + bay / 2;
      // Jersey blocks, red and white, scraped at the height of a wheel hub.
      k.grime = [0, 0.5, 0.3];
      for (let b = 0; b < 4; b++)
        k.group(x - bay / 2 + (b + 0.5) * 2, 0, -0.42, Math.PI / 2, () =>
          k.prism(
            [
              [-0.3, 0],
              [0.3, 0],
              [0.27, 0.2],
              [0.13, 0.42],
              [0.1, 0.84],
              [-0.1, 0.84],
              [-0.13, 0.42],
              [-0.27, 0.2],
            ],
            -0.97,
            0.97,
            { color: (b + i) % 2 ? '#c9482f' : '#ddd6c6', made: 'stone', vary: 0.08 },
          ),
        );
      k.grime = null;
      const [what, ground, on] = plans[i % plans.length];
      for (const s of [-2, 2])
        k.box(x + s, 1.2, -0.44, 0.1, 1.3, 0.1, { color: '#5d6b74', made: 'metal' });
      k.group(x, 1.42, -0.38, 0, () => {
        k.box(0, 0, 0, 5, 0.94, 0.09, { color: ground, made: 'metal', bevel: 0.03 });
        k.box(0, 0, -0.03, 5.14, 1.08, 0.07, { color: '#d9ddd8', made: 'metal', bevel: 0.02 });
        motif(k, what, 0.05, 4.8, 0.94, on);
      });
      if (i % 2) lamp(d, x + bay / 2, 4.4, '#5d6b74', flags[i % 4]);
      for (const s of [-0.5, 0.5])
        tyres(
          k,
          x + bay / 2 - 0.05 + s * 0.86,
          i % 2 ? ['#e8e1d0', '#c9482f'] : ['#2a3238', '#ffb52e'],
        );
    }
    for (let i = 1; i + 2 < length / bay; i += 2)
      bunting(k, [(i + 1) * bay, 4, -0.35], [(i + 3) * bay, 4, -0.35], flags, 0.95);
  });

const nothing: Builder = () => {};
export const FARM_SIDE = { tall: farmSide, low: nothing };
export const SITE_SIDE = { tall: siteSide, low: nothing };
