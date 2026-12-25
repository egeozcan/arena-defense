import { AMBER, CREAM, INK, STONE, TILE } from './buildings';
import type { PropKit } from './prop-kit';

// The few things a driver steers by: far too big, none of them quite straight, and each with an
// outline that nothing else on the horizon has.

const RED = '#d8432f';

/** An old mill that has leaned into the wind for a century. Its sails face +z. */
export function crookedMill(k: PropKit, s: number) {
  const plank = '#9a6b43';
  k.tube(0, 0.5 * s, 0, 3.3 * s, 3.6 * s, 1 * s, { color: STONE, sides: 10, made: 'stone' });
  // The tower bends one way and then the other, storey by storey.
  const lean = [0, 0.1, 0.34, 0.66, 0.9, 0.98],
    wide = [3, 2.72, 2.4, 2.12, 1.9, 1.78];
  for (let i = 0; i < 5; i++) {
    const y = (0.9 + i * 2.1) * s;
    k.tube(
      (lean[i] + lean[i + 1]) * 0.5 * s,
      y + 1.05 * s,
      0,
      wide[i + 1] * s,
      wide[i] * s,
      2.16 * s,
      {
        color: i % 2 ? '#f3e7cb' : '#efdfbd',
        sides: 10,
        vary: 0.05,
        made: 'stone',
        rz: -(lean[i + 1] - lean[i]) / 2.1,
      },
    );
    if (i)
      k.tube(lean[i] * s, y, 0, (wide[i] + 0.1) * s, (wide[i] + 0.14) * s, 0.26 * s, {
        color: plank,
        sides: 10,
        made: 'wood',
      });
  }
  k.box(0.05 * s, 2 * s, 2.86 * s, 1.5 * s, 2.5 * s, 0.4 * s, {
    color: '#2f7f8d',
    made: 'wood',
    bevel: 0.08 * s,
  });
  for (const [x, y, z] of [
    [-0.7, 5.1, 2.46],
    [1.1, 7.1, 2.2],
    [0.2, 9.3, 1.96],
  ]) {
    k.box(x * s, y * s, z * s, 0.98 * s, 1.3 * s, 0.3 * s, {
      color: CREAM,
      made: 'wood',
      bevel: 0.05 * s,
    });
    k.box(x * s, y * s, (z + 0.1) * s, 0.7 * s, 1.02 * s, 0.22 * s, {
      color: '#3f6f86',
      made: 'plain',
    });
  }
  // A walk all round, on struts.
  k.tube(0.2 * s, 4.2 * s, 0, 3.5 * s, 3.5 * s, 0.18 * s, {
    color: plank,
    sides: 10,
    made: 'wood',
  });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.314,
      [c, z] = [Math.cos(a), Math.sin(a)];
    k.box((0.2 + c * 3.3) * s, 4.72 * s, z * 3.3 * s, 0.14 * s, 0.95 * s, 0.14 * s, {
      color: plank,
      made: 'wood',
    });
    k.beam(
      [(0.2 + c * 3.2) * s, 4.1 * s, z * 3.2 * s],
      [(0.1 + c * 2.5) * s, 2.7 * s, z * 2.5 * s],
      0.16 * s,
      {
        color: plank,
        made: 'wood',
      },
    );
    const b = a + Math.PI / 5;
    k.box(
      (0.2 + Math.cos(b) * 3.14) * s,
      5.16 * s,
      Math.sin(b) * 3.14 * s,
      0.1 * s,
      0.12 * s,
      2.1 * s,
      {
        color: plank,
        ry: -b,
        made: 'wood',
      },
    );
  }
  // A cap like a nightcap, pulled down on one side.
  k.group(
    1 * s,
    11.3 * s,
    0,
    0,
    () => {
      k.tube(0, 0.1 * s, 0, 2.2 * s, 2.36 * s, 0.4 * s, {
        color: '#8f2f24',
        sides: 10,
        made: 'wood',
      });
      k.tube(0.06 * s, 0.9 * s, 0, 1.55 * s, 2.24 * s, 1.3 * s, {
        color: RED,
        sides: 10,
        made: 'stone',
      });
      k.tube(0.24 * s, 2.1 * s, 0, 0.74 * s, 1.56 * s, 1.3 * s, {
        color: RED,
        sides: 10,
        made: 'stone',
        rz: -0.14,
      });
      k.tube(0.6 * s, 3.2 * s, 0, 0.08 * s, 0.76 * s, 1.3 * s, {
        color: RED,
        sides: 10,
        made: 'stone',
        rz: -0.42,
      });
      k.ball(0.94 * s, 3.92 * s, 0, 0.26 * s, {
        color: AMBER,
        detail: 2,
        smooth: true,
        made: 'plain',
      });
    },
    0,
    -0.1,
  );
  // Four sails, patched where a gust got at them.
  k.group(1 * s, 11.7 * s, 2.9 * s, 0, () => {
    k.tube(0, 0, -0.5 * s, 0.34 * s, 0.34 * s, 1.6 * s, {
      color: INK,
      rx: Math.PI / 2,
      sides: 12,
      made: 'metal',
    });
    k.ball(0, 0, 0.36 * s, 0.42 * s, { color: AMBER, detail: 2, smooth: true, made: 'plain' });
    for (let i = 0; i < 4; i++)
      k.group(
        0,
        0,
        0,
        0,
        () => {
          k.box(0, 3.6 * s, 0, 0.2 * s, 7 * s, 0.18 * s, { color: plank, made: 'wood' });
          const rows = 7;
          for (let r = 0; r < rows; r++) {
            const y = (1.7 + r * 0.8) * s,
              torn = i === 1 && r === 5;
            k.box(0.62 * s, y + 0.4 * s, -0.02 * s, 1.5 * s, 0.09 * s, 0.1 * s, {
              color: plank,
              made: 'wood',
            });
            if (!torn)
              k.box(0.78 * s, y, 0.02 * s, 1.24 * s, 0.7 * s, 0.05 * s, {
                color: r % 2 ? '#fff4dc' : i % 2 ? '#e0523c' : '#3fb0b4',
                made: 'plain',
                bevel: 0.02 * s,
              });
          }
          k.box(1.44 * s, 4.1 * s, 0, 0.1 * s, 5.7 * s, 0.1 * s, { color: plank, made: 'wood' });
        },
        0,
        (i * Math.PI) / 2 + 0.42,
      );
  });
}

/**
 * It starts between the eyes, slopes down and broadens like a spoon, and its corners are drawn up
 * into a smile. The lower half drops a little, so that one sees it is a bill and no pair of lips.
 */
function duckBill(k: PropKit, s: number) {
  /** From the face to the tip: how far ahead, half its width, its height, and how thick it is. */
  type Cut = [ahead: number, wide: number, y: number, over: number, under: number];
  const half = (line: Cut[], color: string, smile: number) => {
    const last = line[line.length - 1][0],
      first = line[0][0];
    k.drawn(
      line.map(([ahead, wide, y, over, under]) =>
        Array.from({ length: 40 }, (_, j) => {
          const a = (j / 40) * Math.PI * 2,
            [side, up] = [Math.cos(a), Math.sin(a)];
          const grin = smile * side * side * Math.min(1, ((last - ahead) / (last - first)) * 1.6);
          return [side * wide * s, (y + grin + up * (up > 0 ? over : under)) * s, ahead * s];
        }),
      ),
      { color, made: 'plain' },
    );
  };
  half(
    [
      [1.7, 0.34, 5.86, 0.2, 0.5],
      [1.98, 0.5, 5.66, 0.26, 0.42],
      [2.28, 0.76, 5.36, 0.32, 0.22],
      [2.58, 0.98, 5.13, 0.33, 0.12],
      [2.86, 1.08, 4.99, 0.3, 0.09],
      [3.1, 1.06, 4.92, 0.26, 0.08],
      [3.3, 0.94, 4.89, 0.21, 0.07],
      [3.44, 0.7, 4.88, 0.15, 0.06],
      [3.52, 0.38, 4.88, 0.09, 0.04],
      [3.55, 0.02, 4.88, 0.01, 0.01],
    ],
    '#ff8f22',
    0.2,
  );
  half(
    [
      [1.6, 0.6, 4.86, 0.06, 0.26],
      [2.1, 0.78, 4.62, 0.05, 0.2],
      [2.5, 0.82, 4.5, 0.05, 0.16],
      [2.8, 0.74, 4.44, 0.05, 0.13],
      [3.0, 0.52, 4.43, 0.04, 0.1],
      [3.1, 0.26, 4.44, 0.03, 0.06],
      [3.14, 0.02, 4.45, 0.01, 0.01],
    ],
    '#e8740f',
    0.24,
  );
  const soft = { detail: 3, smooth: true, made: 'plain' as const };
  // Dark inside, with a tongue.
  k.ball(0, 4.86 * s, 1.95 * s, 0.76 * s, { ...soft, color: '#6e1d1d', flat: 0.42 });
  k.ball(0, 4.62 * s, 2.36 * s, 0.44 * s, { ...soft, color: '#e2584a', flat: 0.3, rx: 0.2 });
  for (const x of [-1, 1])
    k.ball(x * 0.24 * s, 5.68 * s, 2.36 * s, 0.09 * s, {
      ...soft,
      color: '#9c3f08',
      flat: 0.55,
      rx: 0.5,
      rz: x * -0.4,
    });
}

/** Feathers cut into the breast, row over row like tiles, each a little paler than its neighbour. */
function breastFeathers(k: PropKit, s: number) {
  for (let row = 0; row < 4; row++) {
    const down = 0.42 - row * 0.3;
    for (let i = 0; i < 7 - (row % 2); i++) {
      const turn = (i - (6 - (row % 2)) / 2) * 0.27,
        [reach, y] = [Math.cos(down) * 1.62, Math.sin(down) * 1.5];
      k.group(0, 2.82 * s, 0.56 * s, turn, () =>
        k.ball(0, y * s, reach * s, 0.3 * s, {
          color: (i + row) % 2 ? '#ffe07a' : '#ffd658',
          detail: 3,
          smooth: true,
          made: 'plain',
          flat: 0.26,
          rx: Math.PI / 2 - down - 0.34,
        }),
      );
    }
  }
}

/** A bath duck the size of a house, on a trailer: the pride of the county. It faces +z. */
export function countyDuck(k: PropKit, s: number) {
  const down = { color: '#ffcb2e', detail: 4, smooth: true, made: 'plain' as const };
  k.box(0, 0.9 * s, 0, 4.4 * s, 0.4 * s, 6.4 * s, {
    color: '#8a5d3b',
    made: 'wood',
    bevel: 0.06 * s,
  });
  k.box(0, 0.94 * s, 3.24 * s, 4.5 * s, 0.6 * s, 0.14 * s, {
    color: RED,
    made: 'wood',
    bevel: 0.04 * s,
  });
  for (const x of [-2.2, 2.2])
    for (const z of [-1.9, 1.9]) {
      k.tube(x * s, 0.68 * s, z * s, 0.7 * s, 0.7 * s, 0.4 * s, {
        color: INK,
        rz: Math.PI / 2,
        sides: 20,
        made: 'plain',
      });
      k.tube(x * s, 0.68 * s, z * s, 0.36 * s, 0.36 * s, 0.46 * s, {
        color: AMBER,
        rz: Math.PI / 2,
        sides: 16,
        made: 'plain',
      });
    }
  k.ball(0, 2.7 * s, -0.3 * s, 2.35 * s, { ...down, flat: 0.8 });
  k.ball(0, 3 * s, -1.9 * s, 1.2 * s, { ...down, flat: 0.9, rx: 0.4 });
  k.ball(0, 3.8 * s, -2.9 * s, 0.6 * s, { ...down, rx: 0.4 });
  for (const x of [-1, 1])
    k.ball(x * 2.02 * s, 2.9 * s, -0.5 * s, 1.24 * s, {
      ...down,
      color: '#ffb81f',
      flat: 0.62,
      rx: -0.3,
    });
  k.ball(0, 5.4 * s, 0.7 * s, 1.62 * s, down);
  // A paler breast in feathers, and long ones along the wings.
  k.ball(0, 2.82 * s, 0.56 * s, 1.6 * s, { ...down, color: '#ffd44e', flat: 0.92 });
  breastFeathers(k, s);
  for (const x of [-1, 1])
    for (let i = 0; i < 4; i++)
      k.ball(x * (2.42 - i * 0.05) * s, (2.4 + i * 0.36) * s, (-1.5 - i * 0.12) * s, 0.5 * s, {
        ...down,
        detail: 3,
        color: i % 2 ? '#ffc21f' : '#f7a916',
        flat: 0.42,
        rx: 0.5,
      });
  // The bill is open, for it has a lot to say.
  duckBill(k, s);
  for (const x of [-1, 1]) {
    // Tall eyes set into the head, under raised lids.
    k.ball(x * 0.76 * s, 5.94 * s, 1.68 * s, 0.52 * s, { ...down, color: '#fffdf6', flat: 1.28 });
    k.ball(x * 0.69 * s, 5.93 * s, 1.93 * s, 0.375 * s, { ...down, color: '#3f7fb5', flat: 1.28 });
    k.ball(x * 0.68 * s, 5.92 * s, 2.03 * s, 0.3 * s, { ...down, color: '#1a2132', flat: 1.28 });
    k.ball(x * 0.68 * s + 0.12 * s, 6.14 * s, 2.27 * s, 0.11 * s, { ...down, color: '#ffffff' });
    k.ball(x * 0.68 * s - 0.1 * s, 5.76 * s, 2.29 * s, 0.05 * s, { ...down, color: '#ffffff' });
    // Pink with pride.
    k.ball(x * 1.18 * s, 5.16 * s, 1.62 * s, 0.34 * s, { ...down, color: '#ff9a3c', flat: 0.7 });
    k.ball(x * 0.76 * s, 6.56 * s, 1.6 * s, 0.5 * s, {
      ...down,
      color: '#ffc52a',
      flat: 0.34,
      // Raised on the outside, or it would look cross.
      rz: x * -0.06,
    });
  }
  // A kerchief hides where the head sits on the body.
  k.tube(0, 4.24 * s, 0.32 * s, 1.36 * s, 1.72 * s, 0.4 * s, {
    color: RED,
    sides: 24,
    made: 'plain',
    rx: 0.12,
  });
  k.ball(-0.5 * s, 4.1 * s, 1.92 * s, 0.24 * s, { ...down, color: RED });
  for (const turn of [-0.5, 0.35])
    k.prism(
      [
        [-0.5 * s - 0.06 * s, 4.1 * s],
        [(-0.5 + turn - 0.2) * s, 3.4 * s],
        [(-0.5 + turn + 0.2) * s, 3.4 * s],
        [-0.5 * s + 0.06 * s, 4.1 * s],
      ],
      1.98 * s,
      2.06 * s,
      { color: '#c23a28', made: 'plain' },
    );
  // A straw hat keeps the sun off.
  k.group(
    0,
    6.6 * s,
    0.46 * s,
    0,
    () => {
      k.tube(0, 0, 0, 2.05 * s, 2.2 * s, 0.16 * s, { color: '#e8bf62', sides: 26, made: 'straw' });
      k.tube(0, 0.2 * s, 0, 1.24 * s, 1.27 * s, 0.34 * s, { color: RED, sides: 24, made: 'plain' });
      k.tube(0, 0.68 * s, 0, 1 * s, 1.2 * s, 0.76 * s, {
        color: '#efc96e',
        sides: 24,
        made: 'straw',
      });
    },
    -0.16,
    0.1,
  );
}

/** A water tank on legs that have sunk at different speeds. */
export function waterTower(k: PropKit, s: number, tank: string, band: string) {
  const top = 8.4 * s;
  k.group(
    0,
    0,
    0,
    0,
    () => {
      const feet: [number, number][] = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ];
      feet.forEach(([x, z], i) => {
        const [nx, nz] = feet[(i + 1) % 4];
        k.beam([x * 2.2 * s, 0, z * 2.2 * s], [x * 1.5 * s, top, z * 1.5 * s], 0.26 * s, {
          color: '#8a5d3b',
          made: 'wood',
        });
        for (const [low, high] of [
          [0.6, 4],
          [4, 7.6],
        ]) {
          const at = (y: number) => 2.2 - (0.7 * y * s) / top;
          k.beam(
            [x * at(low) * s, low * s, z * at(low) * s],
            [nx * at(high) * s, high * s, nz * at(high) * s],
            0.12 * s,
            { color: INK, made: 'metal' },
          );
        }
      });
      k.tube(0, top + 0.1 * s, 0, 3.1 * s, 3.1 * s, 0.24 * s, {
        color: '#8a5d3b',
        sides: 20,
        made: 'wood',
      });
      for (let i = 0; i < 4; i++)
        k.tube(
          0,
          top + (0.8 + i * 1.1) * s,
          0,
          (2.62 + 0.1 * Math.sin(i * 1.2)) * s,
          2.6 * s,
          1.08 * s,
          {
            color: i === 2 ? band : tank,
            sides: 22,
            vary: 0.05,
            made: 'painted',
          },
        );
      k.tube(0, top + 5.3 * s, 0, 0.3 * s, 3 * s, 1.5 * s, {
        color: TILE,
        sides: 22,
        made: 'stone',
      });
      k.ball(0, top + 6.2 * s, 0, 0.3 * s, {
        color: AMBER,
        detail: 2,
        smooth: true,
        made: 'plain',
      });
      k.beam([0, top, 0], [0.1, 0, 0], 0.4 * s, { color: INK, made: 'metal' });
    },
    0,
    0.07,
  );
}
