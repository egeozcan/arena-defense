import { Color, Group, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import type { VehicleKind } from '../sim/data';
import { CAB_DEPTH } from './cab-depth';
import {
  CHROME,
  CockpitKit,
  CREAM,
  GLOSS,
  GOLD,
  GREY,
  INK,
  LAMP,
  LEATHER,
  MATT,
  NIGHT,
  RED,
  RUBBER,
  SATIN,
  seen,
  SILVER,
  STEEL,
  STRAW,
  TEAL,
} from './cockpit-kit';
import type { Vec } from './vehicle-parts';

// The rest of the cab: posts, the roof's edge, the windscreen, and what each crew brought along.
// Built in the view frame, like the dash: x to the left, y up, z ahead, the eye at the origin.

const mix = (a: Vec, b: Vec, t: number) => a.map((v, i) => v + (b[i] - v) * t) as Vec;

/** Posts at both edges of the view: a pressed frame, its rubber seal, screws and a handle. */
export function buildPosts(kit: CockpitKit, paint: string, hide: string) {
  for (const s of [-1, 1]) {
    const foot = seen(0.5 + s * 0.494, 0.95, 0.98),
      head = seen(0.5 + s * 0.482, -0.06, 1.02),
      // Tall enough to stay in the picture when the driver looks up.
      top = mix(foot, head, 1.9);
    // `out` points to the side of the vehicle; the driver sees the inner flank.
    const on = (t: number, out: number, ahead: number): Vec => {
      const p = mix(foot, head, t);
      return [p[0] - s * out, p[1], p[2] + ahead];
    };
    const end = (out: number, ahead: number): Vec => [top[0] - s * out, top[1], top[2] + ahead];
    kit.bar(on(0, 0.012, 0), end(0.012, 0), 0.034, INK, SATIN);
    // A padded sleeve on the side of the driver, buttoned down between two seams.
    for (const [from, to] of [
      [0.24, 0.45],
      [0.755, 0.93],
    ]) {
      kit.bar(on(from, 0.0085, -0.004), on(to, 0.0085, -0.004), 0.036, hide, LEATHER, 0.036, 20);
      for (const t of [from, to]) {
        kit.bar(
          on(t - 0.008, 0.0085, -0.004),
          on(t + 0.008, 0.0085, -0.004),
          0.038,
          paint,
          GLOSS,
          0.038,
          20,
        );
      }
      for (let i = 0; i < 9; i++) {
        const at = (n: number) => from + 0.02 + ((to - from - 0.04) * n) / 9;
        kit.bar(
          on(at(i), -0.0085, -0.0365),
          on(at(i + 0.6), -0.0085, -0.0365),
          0.0017,
          CREAM,
          SATIN,
          0.0017,
          6,
        );
      }
    }
    kit.bar(on(0, -0.022, 0.012), end(-0.022, 0.012), 0.0085, NIGHT, RUBBER, 0.0085, 8);
    kit.bar(on(0, 0.004, -0.031), end(0.004, -0.031), 0.0065, paint, GLOSS, 0.0065, 8);
    for (const t of [0.12, 0.2, 0.5, 0.7])
      kit.ball(0.0052, on(t, -0.0105, -0.0265), SILVER, { finish: CHROME }, [1, 1, 0.5]);
    // A handle for the climb in, worn bright in the middle.
    kit.pipe(
      [
        on(0.47, 0, -0.03),
        on(0.49, -0.004, -0.062),
        on(0.6, -0.006, -0.07),
        on(0.71, -0.004, -0.062),
        on(0.73, 0, -0.03),
      ],
      0.0105,
      GOLD,
      GLOSS,
    );
    for (const t of [0.47, 0.73])
      kit.ball(0.0165, on(t, 0, -0.028), INK, { finish: SATIN }, [1, 1.3, 0.6]);
  }
}

/** The padded edge of the roof, a sun strip under it and two map lamps. */
export function buildHeader(kit: CockpitKit, paint: string, hide: string) {
  const [, y] = seen(0.5, 0.018, 0.98);
  const row = (points: [number, number][]) => {
    const rows: Vec[][] = [];
    for (let i = 0; i <= 28; i++) {
      const u = (i / 28) * 2 - 1,
        // It comes down in a round corner to meet the posts.
        droop = 0.16 * Math.abs(u) ** 7 + 0.02 * u * u;
      rows.push(points.map(([d, h]): Vec => [u * 1.42, y + h - droop, d - 0.12 * u * u]));
    }
    return rows;
  };
  kit.skin(
    row([
      [1.02, 0.4],
      [1.02, 0.05],
      [1.005, 0.012],
      [0.975, 0],
      [0.94, 0.012],
      [0.9, 0.05],
      [0.86, 0.12],
      [0.84, 0.4],
    ]),
    hide,
    LEATHER,
  );
  kit.pipe(
    row([[0.948, 0.004]])
      .map((r) => r[0])
      .filter((_, i) => i % 2 === 0),
    0.0055,
    paint,
    GLOSS,
  );
  const seam = row([[0.915, 0.03]]).map((r) => r[0]);
  for (let i = 0; i < seam.length - 1; i++)
    for (const t of [0.1, 0.6])
      kit.bar(
        mix(seam[i], seam[i + 1], t),
        mix(seam[i], seam[i + 1], t + 0.28),
        0.002,
        CREAM,
        SATIN,
        0.002,
        6,
      );
}

const GLASS = {
  vertex: /* glsl */ `
    varying vec2 vAt;
    void main() {
      vAt = uv * 2.0 - 1.0;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      ${CAB_DEPTH}
    }`,
  fragment: /* glsl */ `
    uniform vec3 uDust;
    varying vec2 vAt;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
    float soft(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
    }
    void main() {
      // Two wipers leave two clean fans; dust stays in the corners and between them.
      vec2 wide = vAt * vec2(1.78, 1.0);
      float fan = min(length(wide - vec2(-0.78, -0.95)), length(wide - vec2(0.72, -0.95)));
      float dirty = smoothstep(1.42, 1.5, fan + (soft(wide * 9.0) - 0.5) * 0.05);
      float rim = smoothstep(1.35, 2.05, length(wide * vec2(0.86, 1.2)));
      float cloud = 0.35 + 0.65 * soft(wide * 3.1 + 4.0) * soft(wide * 11.0);
      float speck = step(0.985, hash(floor(wide * 90.0))) * 0.35;
      float dust = dirty * (cloud * 0.17 + speck * 0.2) + rim * cloud * 0.16;
      // The line of dirt at the end of each stroke.
      dust += smoothstep(0.028, 0.0, abs(fan - 1.45 + (soft(wide * 9.0) - 0.5) * 0.05)) * 0.1 * soft(wide * 14.0);
      // Sky mirrored in the slanted glass.
      float band = wide.x * 0.82 + wide.y * 0.57;
      float sheen = smoothstep(0.62, 0.66, band) * smoothstep(0.98, 0.9, band)
        + 0.6 * smoothstep(1.03, 1.05, band) * smoothstep(1.12, 1.1, band);
      sheen *= 0.055 * smoothstep(-0.75, 0.7, vAt.y);
      float a = dust + sheen;
      gl_FragColor = vec4(mix(uDust, vec3(0.9, 0.97, 1.0), sheen / max(a, 0.001)), a);
    }`,
};
/** The windscreen: hardly there in the middle, dusty where no wiper reaches. */
export function buildWindscreen(dust: string) {
  const [x, y] = seen(0, 0, 1.06),
    [, low] = seen(0, 1, 1.06);
  const glass = new Mesh(
    new PlaneGeometry(x * 2.3, y - low + 0.2),
    new ShaderMaterial({
      vertexShader: GLASS.vertex,
      fragmentShader: GLASS.fragment,
      uniforms: { uDust: { value: new Color(dust).convertLinearToSRGB() } },
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  glass.position.set(0, (y + low) / 2, 1.06);
  glass.rotation.y = Math.PI;
  glass.renderOrder = 8;
  glass.raycast = () => {};
  glass.frustumCulled = false;
  return glass;
}

/** What hangs from the roof's edge: its origin is the hook, so that it swings from there. */
export function buildCharm(kind: VehicleKind, paint: string) {
  const kit = new CockpitKit(kind),
    long = 0.085;
  kit.bar([0, 0, 0], [0, -long, 0], 0.0018, CREAM, SATIN, 0.0018, 6);
  kit.ball(0.0055, [0, -long * 0.72, 0], paint);
  const y = -long;
  if (kind === 'harvester' || kind === 'baler') {
    // An ear of corn tied with a ribbon.
    for (let i = 0; i < 6; i++)
      for (const s of [-1, 1])
        kit.ball(
          0.0085,
          [s * 0.0085, y - 0.014 - i * 0.0125, 0],
          STRAW,
          { rot: [0, 0, s * 0.5] },
          [0.62, 1.15, 0.62],
        );
    kit.ball(0.008, [0, y - 0.093, 0], STRAW, {}, [0.6, 1.3, 0.6]);
    for (const s of [-1, 1])
      kit.ball(0.0105, [s * 0.013, y - 0.001, 0], RED, { rot: [0, 0, s * 0.5] }, [1.2, 0.6, 0.4]);
  } else if (kind === 'crane' || kind === 'excavator') {
    // A pair of soft dice.
    for (const [x, d, turn] of [
      [-0.018, 0.022, 0.4],
      [0.018, 0.045, -0.3],
    ]) {
      kit.at([x, y - d, 0], [0.2, turn, 0.15], () => {
        kit.block(
          [0.036, 0.036, 0.036],
          [0, 0, 0],
          kind === 'crane' ? CREAM : RED,
          { finish: MATT },
          0.009,
        );
        const pip = kind === 'crane' ? INK : CREAM;
        for (const [a, b] of [
          [-0.009, 0.009],
          [0, 0],
          [0.009, -0.009],
        ])
          kit.ball(0.0034, [a, b, -0.018], pip, { finish: MATT }, [1, 1, 0.4]);
        for (const e of [-1, 1])
          kit.ball(0.0034, [e * 0.018, 0.006 * e, 0], pip, { finish: MATT }, [0.4, 1, 1]);
      });
      kit.bar([0, -long * 0.72, 0], [x, y - d + 0.018, 0], 0.0014, CREAM, SATIN, 0.0014, 6);
    }
  } else if (kind === 'sprayer' || kind === 'mixer') {
    // A little fir that has long stopped smelling of anything.
    kit.plate(
      [
        [0, 0],
        [0.017, -0.026],
        [0.009, -0.026],
        [0.026, -0.053],
        [0.012, -0.053],
        [0.034, -0.082],
        [0.006, -0.082],
        [0.006, -0.096],
        [-0.006, -0.096],
        [-0.006, -0.082],
        [-0.034, -0.082],
        [-0.012, -0.053],
        [-0.026, -0.053],
        [-0.009, -0.026],
        [-0.017, -0.026],
      ],
      0.006,
      [0, y, 0],
      kind === 'sprayer' ? '#5fc24a' : TEAL,
      { finish: SATIN },
    );
  } else {
    // A horseshoe, open end up, so that the luck stays in.
    kit.at([0, y - 0.034, 0], [0, 0, Math.PI - 0.55], () => {
      kit.ring(0.027, 0.0075, [0, 0, 0], GOLD, { finish: STEEL }, Math.PI + 1.1);
    });
    kit.bar([0, y, 0], [-0.026, y - 0.02, 0], 0.0014, CREAM, SATIN, 0.0014, 6);
    kit.bar([0, y, 0], [0.026, y - 0.02, 0], 0.0014, CREAM, SATIN, 0.0014, 6);
  }
  return kit.build();
}
export const CHARM_HOOK = seen(0.862, 0.012, 0.93);

/** Something of their own on the padding, in front of the left window. */
export function buildKeepsake(kind: VehicleKind) {
  const root = new Group();
  root.position.set(...seen(0.664, 0.858, 0.8));
  root.scale.setScalar(1.35);
  const kit = new CockpitKit(kind);
  const mug = (hue: string, x = 0) => {
    kit.turned(
      [
        [0, 0],
        [0.022, 0],
        [0.0245, 0.004],
        [0.0245, 0.05],
        [0.0258, 0.053],
        [0.0225, 0.053],
        [0.0215, 0.044],
        [0, 0.044],
      ],
      [x, 0, 0],
      hue,
    );
    kit.ring(0.0135, 0.0036, [x - 0.03, 0.027, 0], hue);
    kit.ball(0.021, [x, 0.043, 0], '#5a3420', { finish: GLOSS }, [1, 0.1, 1]);
    kit.ring(0.0247, 0.0016, [x, 0.0515, 0], NIGHT, { rot: [Math.PI / 2, 0, 0] });
  };
  let spin: Mesh | null = null;
  if (kind === 'harvester') {
    kit.ball(0.026, [0, 0.022, 0], '#d8321f', {}, [1, 0.92, 1]);
    kit.bar([0, 0.042, 0], [0.004, 0.056, 0], 0.0022, '#6b4326', SATIN, 0.0016, 6);
    kit.ball(0.0105, [0.013, 0.053, 0], '#6fb23f', { rot: [0, 0, 0.5] }, [1.2, 0.25, 0.6]);
  } else if (kind === 'excavator' || kind === 'bulldozer') mug(kind === 'excavator' ? CREAM : TEAL);
  else if (kind === 'sprayer') {
    // A seedling that rides along until it is big enough for the field.
    kit.turned(
      [
        [0, 0],
        [0.016, 0],
        [0.022, 0.028],
        [0.025, 0.028],
        [0.025, 0.035],
        [0, 0.034],
      ],
      [0, 0, 0],
      '#c9683c',
      { finish: MATT },
    );
    kit.bar([0, 0.034, 0], [0.002, 0.07, 0], 0.0024, '#5fa53a', SATIN, 0.0018, 6);
    for (const [a, h, r] of [
      [0.5, 0.058, 0.016],
      [2.6, 0.064, 0.017],
      [4.4, 0.07, 0.014],
      [1.6, 0.074, 0.011],
    ])
      kit.ball(
        r,
        [Math.cos(a) * r, h, Math.sin(a) * r],
        '#79c64a',
        { rot: [0, -a, 0.45] },
        [1.1, 0.2, 0.62],
      );
  } else if (kind === 'crane') {
    // The radio to the men on the ground.
    kit.at([0, 0, 0], [-0.12, 0.3, 0.05], () => {
      kit.block([0.036, 0.066, 0.022], [0, 0.035, 0], INK, { finish: SATIN }, 0.006);
      kit.bar([0.011, 0.066, 0], [0.011, 0.115, 0], 0.0034, NIGHT, RUBBER, 0.0022, 8);
      kit.block([0.024, 0.014, 0.004], [0, 0.052, -0.011], '#9fe0b0', { finish: LAMP }, 0.002);
      for (let i = 0; i < 4; i++)
        kit.block([0.024, 0.002, 0.003], [0, 0.036 - i * 0.006, -0.011], GREY, { finish: SATIN });
      kit.ball(0.004, [-0.01, 0.07, 0], RED);
    });
  } else if (kind === 'baler') {
    for (let i = 0; i < 4; i++)
      kit.ring(0.017, 0.0064, [0, 0.007 + i * 0.0095, 0], i % 2 ? '#e58a3a' : '#f0a04a', {
        rot: [Math.PI / 2 + (i % 2 ? 0.08 : -0.06), 0, 0],
        finish: MATT,
      });
    kit.bar([0.012, 0.03, -0.012], [-0.03, 0.074, 0.01], 0.0018, SILVER, CHROME, 0.0012, 6);
  } else if (kind === 'mixer') {
    mug(CREAM, 0.004);
    kit.at([-0.05, 0.004, 0], [0, 0.6, 0], () => {
      kit.plate(
        [
          [0, -0.026],
          [0.015, 0.012],
          [-0.015, 0.012],
        ],
        0.003,
        [0, 0, 0],
        SILVER,
        { rot: [Math.PI / 2, 0, 0], finish: CHROME },
      );
      kit.bar([0, 0.002, 0.012], [0, 0.012, 0.03], 0.003, SILVER, CHROME, 0.003, 6);
      kit.bar([0, 0.012, 0.028], [0, 0.014, 0.062], 0.006, '#b5713c', SATIN, 0.007, 10);
    });
  }
  if (kind === 'blower') {
    // A paper windmill that never stands still in here.
    kit.bar([0, 0, 0], [0, 0.085, 0], 0.0026, CREAM, SATIN, 0.0026, 8);
    kit.ball(0.009, [0, 0.002, 0], INK, { finish: RUBBER }, [1.6, 0.6, 1.6]);
    const vanes = new CockpitKit(kind);
    for (let i = 0; i < 4; i++)
      vanes.at([0, 0, 0], [0, 0, (i * Math.PI) / 2], () =>
        vanes.plate(
          [
            [0, 0],
            [0.034, 0.006],
            [0.03, 0.03],
            [0.004, 0.012],
          ],
          0.0028,
          [0, 0, 0],
          i % 2 ? '#ff7a4a' : '#ffd23f',
          { rot: [0, 0.32, 0], finish: SATIN },
          0.0006,
        ),
      );
    vanes.ball(0.0056, [0, 0, -0.004], SILVER, { finish: CHROME });
    spin = vanes.build();
    spin.position.set(0, 0.085, -0.006);
    root.add(spin);
  }
  root.add(kit.build());
  return { root, spin };
}

/** A work lamp on the bodywork, seen from behind: a painted bowl in a chrome rim. */
export function workLamp(kit: CockpitKit, [x, y, z]: Vec, paint: string) {
  kit.turned(
    [
      [0, -0.112],
      [0.026, -0.108],
      [0.056, -0.09],
      [0.082, -0.05],
      [0.094, 0.0],
      [0.096, 0.036],
      [0, 0.036],
    ],
    [x, y, z],
    paint,
    { rot: [Math.PI / 2, 0, 0] },
    32,
  );
  kit.ring(0.097, 0.0125, [x, y, z + 0.034], SILVER, { finish: CHROME });
  // The housing behind it: a dark cap with ribs that carry the heat away.
  kit.turned(
    [
      [0, -0.128],
      [0.034, -0.126],
      [0.05, -0.116],
      [0.058, -0.094],
      [0.07, -0.08],
      [0.074, -0.066],
      [0, -0.066],
    ],
    [x, y, z],
    INK,
    { rot: [Math.PI / 2, 0, 0], finish: SATIN },
    28,
  );
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.2;
    kit.block(
      [0.011, 0.05, 0.05],
      [x + Math.cos(a) * 0.05, y + Math.sin(a) * 0.05, z - 0.096],
      INK,
      { rot: [0, 0, a + Math.PI / 2], finish: SATIN },
      0.004,
    );
  }
  kit.ball(0.013, [x, y, z - 0.126], SILVER, { finish: CHROME }, [1, 1, 0.6]);
  // Its bracket and the cable that runs down into the body.
  for (const s of [-1, 1]) {
    kit.bar([x + s * 0.106, y, z], [x + s * 0.106, y - 0.13, z], 0.011, INK, SATIN);
    kit.ball(0.017, [x + s * 0.106, y, z], GOLD, {}, [0.7, 1, 1]);
  }
  kit.pipe(
    [
      [x, y - 0.03, z - 0.095],
      [x + 0.02, y - 0.09, z - 0.13],
      [x, y - 0.16, z - 0.07],
    ],
    0.009,
    NIGHT,
  );
}
