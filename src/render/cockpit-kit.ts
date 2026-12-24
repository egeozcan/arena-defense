import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  CircleGeometry,
  Color,
  Euler,
  ExtrudeGeometry,
  IcosahedronGeometry,
  LatheGeometry,
  type Material,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three-stdlib';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Random, VEHICLES, type VehicleKind } from '../sim/data';
import { leatherTexture } from './leather';
import { detailTexture } from './surface-paint';
import { vehicleReflections } from './vehicle-finishes';
import type { Vec } from './vehicle-parts';

// What the driver sees from the seat is modelled apart from the vehicle in the arena: it is
// a metre from the eye, so it has round edges everywhere, and one material for all of it.

/** Finish of a part: [roughness, metalness, glow]. */
export type Finish = readonly [number, number, number];
export const GLOSS: Finish = [0.3, 0.02, 0],
  SATIN: Finish = [0.52, 0.02, 0],
  LEATHER: Finish = [0.7, 0, 0],
  RUBBER: Finish = [0.82, 0, 0],
  // Not a mirror: what it would show of the dark cab breaks a ring into pieces.
  CHROME: Finish = [0.27, 0.6, 0],
  STEEL: Finish = [0.36, 0.55, 0],
  LAMP: Finish = [0.35, 0, 0.75],
  MATT: Finish = [0.95, 0, 0];

export const INK = '#22384a',
  NIGHT = '#16283a',
  CREAM = '#fff0cc',
  GOLD = '#ffb52e',
  SILVER = '#dfeaec',
  GREY = '#7d919c',
  TEAL = '#35b9c8',
  RED = '#e5432f',
  STRAW = '#f3bd45';

interface Placing {
  rot?: Vec;
  finish?: Finish;
}

/** The driver looks this far down when nothing is being aimed at. */
export const REST_PITCH = -0.16;
/** Height of the aiming mark on the screen, from the top. */
export const RETICLE = 0.47;

/**
 * A point in the driver's view: where it appears on a 16:9 screen (0 to 1 from the top
 * left) and how far in front. The view frame has x to the left, y up and z ahead.
 */
export function seen(x: number, y: number, ahead: number): Vec {
  const tall = 2 * Math.tan((76 * Math.PI) / 360);
  return [(0.5 - x) * tall * (16 / 9) * ahead, (RETICLE - y) * tall * ahead, ahead];
}

const CELL = {
  stripes: [0, 960, 512, 64],
  dial: [0, 64, 256, 256],
  gauge: [256, 64, 256, 256],
  badge: [512, 64, 256, 128],
  sticker: [768, 64, 256, 256],
  mirror: [0, 320, 256, 384],
  grille: [256, 320, 256, 128],
  buttons: [256, 448, 256, 128],
  caution: [512, 192, 256, 128],
  load: [512, 320, 256, 256],
  label: [768, 320, 256, 64],
  bale: [512, 576, 256, 256],
} as const;
export type Decal = keyof typeof CELL;
const SHEET = 1024;

/** What the plates beside the dials say. No two crews agree on what matters. */
const WARNINGS: Record<VehicleKind, [string, string]> = {
  harvester: ['MIND', 'THE REEL'],
  sprayer: ['DO NOT', 'DRINK'],
  excavator: ['SWINGS', 'WIDE'],
  crane: ['LOOK', 'UP'],
  baler: ['KEEP', 'WINGS IN'],
  blower: ['HOLD', 'YOUR HAT'],
  bulldozer: ['NO', 'BRAKES'],
  mixer: ['STILL', 'WET'],
};
const CREWS: Record<VehicleKind, string> = {
  harvester: 'POP PATROL',
  sprayer: 'GREEN WINGS',
  excavator: 'DUCKWORTH 30T',
  crane: 'HIGH FLYERS',
  baler: 'BALE FORCE ONE',
  blower: 'BIG BREEZE',
  bulldozer: 'QUACK FORCE',
  mixer: 'WET FEET CO.',
};

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, points = 5) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (i * Math.PI) / points - Math.PI / 2,
      d = i % 2 ? r * 0.48 : r;
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.closePath();
}

/** The round sticker on the dash: each crew has its own mark. */
function emblem(ctx: CanvasRenderingContext2D, kind: VehicleKind) {
  ctx.fillStyle = CREAM;
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = 13;
  ctx.lineCap = ctx.lineJoin = 'round';
  if (kind === 'harvester' || kind === 'baler') {
    ctx.beginPath();
    ctx.moveTo(0, 78);
    ctx.quadraticCurveTo(-6, 0, 6, -46);
    ctx.stroke();
    for (let i = 0; i < 4; i++)
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(s * 24 + 2, i * 27 - 48, 10, 23, s * 0.75, 0, 7);
        ctx.fill();
      }
    ctx.beginPath();
    ctx.ellipse(8, -74, 10, 22, 0.1, 0, 7);
    ctx.fill();
  } else if (kind === 'sprayer') {
    ctx.beginPath();
    ctx.moveTo(0, -84);
    ctx.bezierCurveTo(12, -40, 56, -14, 56, 26);
    ctx.bezierCurveTo(56, 98, -56, 98, -56, 26);
    ctx.bezierCurveTo(-56, -14, -12, -40, 0, -84);
    ctx.fill();
  } else if (kind === 'blower') {
    for (const [y, w, r] of [
      [-34, 46, 26],
      [6, 66, 30],
      [46, 34, 22],
    ]) {
      ctx.beginPath();
      ctx.moveTo(-72, y);
      ctx.lineTo(w - 20, y);
      ctx.arc(w - 20, y - r, r, Math.PI / 2, -Math.PI * 0.8, true);
      ctx.stroke();
    }
  } else if (kind === 'crane') {
    ctx.beginPath();
    ctx.moveTo(0, -80);
    ctx.lineTo(0, -22);
    ctx.arc(0, 20, 42, -Math.PI / 2, Math.PI, false);
    ctx.stroke();
  } else {
    star(ctx, 0, 4, 78);
    ctx.fill();
  }
}

const sheets = new Map<VehicleKind, CanvasTexture>();
/** Everything printed inside one cab. The top left corner stays white for plain paint. */
function decalSheet(kind: VehicleKind) {
  const known = sheets.get(kind);
  if (known) return known;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SHEET * 2;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(2, 2);
  const paint = VEHICLES[kind].color;
  const rng = new Random(77);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, SHEET, SHEET);
  const cell = (name: Decal, draw: (w: number, h: number) => void) => {
    const [x, y, w, h] = CELL[name];
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.translate(x, y);
    draw(w, h);
    ctx.restore();
  };
  cell('stripes', (w, h) => {
    ctx.fillStyle = '#ffc02e';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1f2f3c';
    for (let x = -h; x < w + h; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.lineTo(x + 32, h);
      ctx.lineTo(x + 32 + h * 0.75, 0);
      ctx.lineTo(x + h * 0.75, 0);
      ctx.fill();
    }
  });
  /** An instrument: zones round the edge, ticks, a number at every fifth, and what it tells. */
  const face = (name: Decal, zones: [string, number, number][], word: string, top: number) =>
    cell(name, () => {
      ctx.translate(128, 128);
      ctx.fillStyle = '#132537';
      ctx.fillRect(-128, -128, 256, 256);
      const dish = ctx.createRadialGradient(0, -20, 10, 0, 0, 128);
      dish.addColorStop(0, '#1d3448');
      dish.addColorStop(1, '#0c1925');
      ctx.fillStyle = dish;
      ctx.beginPath();
      ctx.arc(0, 0, 124, 0, 7);
      ctx.fill();
      const from = Math.PI * 0.75,
        sweep = Math.PI * 1.5;
      ctx.lineWidth = 13;
      for (const [hue, a, b] of zones) {
        ctx.strokeStyle = hue;
        ctx.beginPath();
        ctx.arc(0, 0, 108, from + sweep * a, from + sweep * b);
        ctx.stroke();
      }
      for (let i = 0; i <= 20; i++) {
        ctx.save();
        ctx.rotate(from + (sweep * i) / 20);
        ctx.fillStyle = CREAM;
        ctx.fillRect(i % 5 ? 88 : 80, i % 5 ? -2 : -3.5, i % 5 ? 11 : 19, i % 5 ? 4 : 7);
        ctx.restore();
      }
      ctx.fillStyle = CREAM;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '31px "Lilita One", Arial, sans-serif';
      for (let i = 0; i <= 4; i++) {
        const a = from + (sweep * i) / 4;
        ctx.fillText(String((top * i) / 4), Math.cos(a) * 58, Math.sin(a) * 58 + 1);
      }
      ctx.font = '36px "Lilita One", Arial, sans-serif';
      ctx.fillText(word, 0, 87);
    });
  face(
    'dial',
    [
      ['#57dba0', 0, 0.45],
      ['#ffc53d', 0.46, 0.76],
      ['#f2553c', 0.77, 1],
    ],
    'km/h',
    80,
  );
  face(
    'gauge',
    [
      ['#f2553c', 0, 0.16],
      ['#ffc53d', 0.17, 0.4],
      ['#57dba0', 0.41, 1],
    ],
    {
      harvester: 'REEL',
      sprayer: 'BAR',
      excavator: 'OIL',
      crane: 'LOAD',
      baler: 'PRESS',
      blower: 'AIR',
      bulldozer: 'PUSH',
      mixer: 'MIX',
    }[kind],
    8,
  );
  cell('badge', () => {
    // Numbers match the deployment hotkeys and the plate on the outside of the vehicle.
    ctx.fillStyle = '#132537';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = CREAM;
    ctx.fillRect(8, 8, 240, 112);
    ctx.fillStyle = '#1b3145';
    ctx.fillRect(14, 14, 228, 100);
    ctx.transform(1, 0, -0.18, 1, 12, 0);
    ctx.fillStyle = CREAM;
    ctx.font = '96px "Lilita One", Arial, sans-serif';
    ctx.fillText('0' + (Object.keys(VEHICLES).indexOf(kind) + 1), 26, 98);
    ctx.fillStyle = paint;
    ctx.fillRect(152, 24, 36, 80);
    ctx.fillStyle = CREAM;
    ctx.fillRect(196, 24, 14, 80);
  });
  cell('sticker', () => {
    ctx.translate(128, 128);
    ctx.fillStyle = CREAM;
    ctx.fillRect(-128, -128, 256, 256);
    ctx.fillStyle = paint;
    ctx.beginPath();
    ctx.arc(0, 0, 112, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#00000022';
    ctx.beginPath();
    ctx.arc(0, 8, 104, 0.1, Math.PI - 0.1);
    ctx.fill();
    emblem(ctx, kind);
  });
  cell('mirror', (w, h) => {
    // The road behind, as bright as the one ahead.
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.5);
    sky.addColorStop(0, '#6fbdf2');
    sky.addColorStop(1, '#f3efcf');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    for (const [x, y, r] of [
      [70, 92, 22],
      [98, 80, 30],
      [130, 94, 20],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = '#7dbb5b';
    ctx.beginPath();
    ctx.ellipse(60, h * 0.56, 190, 44, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#5da44b';
    ctx.beginPath();
    ctx.ellipse(230, h * 0.58, 150, 40, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#d9c79c';
    ctx.fillRect(0, h * 0.56, w, h);
    ctx.fillStyle = '#b9a67d';
    ctx.beginPath();
    ctx.moveTo(110, h * 0.56);
    ctx.lineTo(140, h * 0.56);
    ctx.lineTo(260, h);
    ctx.lineTo(-20, h);
    ctx.fill();
    ctx.fillStyle = paint;
    ctx.fillRect(214, h * 0.44, 50, h);
    ctx.strokeStyle = '#ffffff66';
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.moveTo(26, h * 0.62);
    ctx.lineTo(150, h * 0.12);
    ctx.stroke();
  });
  cell('grille', (w, h) => {
    ctx.fillStyle = '#1a2c3b';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#4c6476';
    for (let y = 8; y < h; y += 20) ctx.fillRect(10, y, w - 20, 8);
  });
  cell('buttons', (w, h) => {
    ctx.fillStyle = '#1b3145';
    ctx.fillRect(0, 0, w, h);
    ['#f2553c', '#ffc53d', '#57dba0', '#4fc6ff', CREAM].forEach((hue, i) => {
      ctx.fillStyle = '#0f1e2c';
      ctx.fillRect(10 + i * 49, 14, 40, 44);
      ctx.fillStyle = hue;
      ctx.fillRect(15 + i * 49, 19, 30, 30);
      ctx.fillStyle = '#ffffff66';
      ctx.fillRect(15 + i * 49, 19, 30, 8);
      ctx.fillStyle = '#7f93a0';
      ctx.fillRect(12 + i * 49, 78, 36, 7);
      ctx.fillRect(12 + i * 49, 92, 22, 7);
    });
  });
  cell('caution', () => {
    ctx.fillStyle = '#ffc02e';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#1f2f3c';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(62, 18);
    ctx.lineTo(112, 106);
    ctx.lineTo(12, 106);
    ctx.fill();
    ctx.fillStyle = '#ffc02e';
    ctx.fillRect(56, 48, 12, 32);
    ctx.fillRect(56, 86, 12, 11);
    ctx.fillStyle = '#1f2f3c';
    ctx.font = '40px "Lilita One", Arial, sans-serif';
    WARNINGS[kind].forEach((word, i) => ctx.fillText(word, 126, 60 + i * 40, 122));
  });
  cell('load', () => {
    ctx.fillStyle = CREAM;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#1b3145';
    ctx.font = '30px "Lilita One", Arial, sans-serif';
    ctx.fillText('CHECKED', 40, 52);
    ctx.strokeStyle = '#1b3145';
    ctx.lineWidth = 6;
    for (let i = 0; i < 4; i++) {
      ctx.strokeRect(30, 76 + i * 42, 24, 24);
      ctx.fillRect(74, 84 + i * 42, 120 - i * 14, 9);
      ctx.strokeStyle = '#e5432f';
      ctx.beginPath();
      ctx.moveTo(32, 88 + i * 42);
      ctx.lineTo(42, 98 + i * 42);
      ctx.lineTo(62, 72 + i * 42);
      ctx.stroke();
      ctx.strokeStyle = '#1b3145';
    }
  });
  cell('label', (w, h) => {
    ctx.fillStyle = '#1b3145';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = paint;
    ctx.fillRect(0, 0, w, 7);
    ctx.fillRect(0, h - 7, w, 7);
    ctx.fillStyle = CREAM;
    ctx.font = '40px "Lilita One", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(CREWS[kind], w / 2, 47, w - 24);
  });
  cell('bale', (w, h) => {
    ctx.fillStyle = '#eeb547';
    ctx.fillRect(0, 0, w, h);
    ctx.lineCap = 'round';
    for (let i = 0; i < 900; i++) {
      ctx.strokeStyle = ['#c98a2a', '#ffd873', '#ffe9a4', '#dba03a'][i % 4];
      ctx.lineWidth = 1.5 + rng.next() * 3;
      const x = rng.next() * w,
        y = rng.next() * h;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 12 + rng.next() * 30, y + rng.next() * 12 - 6);
      ctx.stroke();
    }
  });
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  sheets.set(kind, texture);
  return texture;
}

/** Which way the sun stands from the seat, and how the world turns into the seat's own space. */
export const cabinSun = {
  uCab: { value: new Matrix4() },
  uSunAt: { value: new Vector3(0, 1, 0) },
  /** The driver's arms in the seat's own space, each from its knuckles to its elbow. */
  uArms: { value: Array.from({ length: 4 }, () => new Vector3(0, -9, 0)) },
};
/**
 * The cab as the sun knows it: a windscreen between two posts, a window on each side, and a roof.
 * Whatever sits inside is lit only where a ray toward the sun leaves through one of them, so the
 * shadows of the posts wander over the dash as the vehicle turns.
 */
const cabin = /* glsl */ `
  uniform vec3 uSunAt;
  uniform vec3 uArms[4];
  varying vec3 vCab;
  /** What the arms take from a place: x of the sky above it, y of the sun. They spare themselves. */
  vec2 underArms(vec3 p, vec3 n, vec3 toSun) {
    vec2 left = vec2(1.0);
    for (int i = 0; i < 2; i++) {
      vec3 hand = uArms[i * 2], arm = uArms[i * 2 + 1] - hand;
      float along = clamp(dot(p - hand, arm) / dot(arm, arm), 0.0, 1.0);
      vec3 over = hand + arm * along - p;
      float far = length(over), other = smoothstep(0.062, 0.088, far);
      left.x *= 1.0 - other * 0.85 * min(1.0, 0.0052 / (far * far)) * clamp(dot(n, over / far) + 0.35, 0.0, 1.0);
      for (int k = 0; k < 4; k++) {
        vec3 ball = hand + arm * (float(k) * 0.24) - p;
        float ahead = dot(ball, toSun), off = length(ball - toSun * ahead);
        left.y = min(left.y, 1.0 - other * step(0.0, ahead) * smoothstep(0.074, 0.046, off));
      }
    }
    return left;
  }
  float pane(float v, float low, float high, float blur) {
    return smoothstep(low - blur, low + blur, v) * smoothstep(high + blur, high - blur, v);
  }
  float sunInCab(vec3 p) {
    // Its rays come in flatter than they are, or the roof would keep nearly all of them out.
    vec3 toSun = normalize(uSunAt * vec3(1.0, 0.38, 1.0));
    float ahead = (0.98 - p.z) / max(toSun.z, 0.001);
    vec3 q = p + toSun * ahead;
    float blur = 0.006 + 0.045 * min(ahead, 1.0);
    float front = step(0.001, toSun.z) * pane(q.x, -1.18, 1.18, blur) * pane(q.y, -1.2, 0.68, blur);
    float far = (1.36 - p.x * sign(toSun.x)) / max(abs(toSun.x), 0.001);
    q = p + toSun * far;
    blur = 0.006 + 0.045 * min(far, 1.0);
    float beside = pane(q.z, -0.3, 0.8, blur) * pane(q.y, -0.62, 0.72, blur);
    return min(1.0, front + beside);
  }`;

const materials = new Map<VehicleKind, MeshStandardMaterial>();
/** One material per cab. Roughness, metal and glow come with each vertex. */
export function cockpitMaterial(kind: VehicleKind) {
  let m = materials.get(kind);
  if (m) return m;
  m = new MeshStandardMaterial({
    vertexColors: true,
    map: decalSheet(kind),
    envMap: vehicleReflections(),
    envMapIntensity: 0.95,
    roughness: 1,
    metalness: 1,
  });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec3 aSurf; uniform mat4 uCab; varying vec3 vSurf; varying vec3 vPart; varying vec3 vCab;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvSurf = aSurf; vPart = position; vCab = (uCab * modelMatrix * vec4(position, 1.0)).xyz;',
      );
    shader.uniforms.uDetail = { value: detailTexture() };
    shader.uniforms.uLeather = { value: leatherTexture() };
    Object.assign(shader.uniforms, cabinSun);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vSurf; varying vec3 vPart; uniform sampler2D uDetail; uniform sampler2D uLeather; uniform mat3 normalMatrix; uniform mat4 uCab;
        vec3 slope = vec3(0.0); float soft = 0.0;${cabin}
        /** Reads a picture from the three sides of a solid, each as far as the surface faces it. */
        vec3 hide(sampler2D skin, vec3 p, vec3 n, float scale, float strong, inout vec3 slope) {
          vec3 w = pow(abs(n), vec3(6.0));
          w /= w.x + w.y + w.z;
          vec3 x = texture2D(skin, p.zy * scale).rgb, y = texture2D(skin, p.xz * scale).rgb,
            z = texture2D(skin, p.xy * scale).rgb;
          slope += strong * (vec3(0.0, x.g - 0.5, x.r - 0.5) * w.x + vec3(y.r - 0.5, 0.0, y.g - 0.5) * w.y
            + vec3(z.r - 0.5, z.g - 0.5, 0.0) * w.z);
          return x * w.x + y * w.y + z * w.z;
        }
`,
      )
      // The low sun and the tone curve bleach paint this close to the eye, so it starts richer.
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float grey = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
        diffuseColor.rgb = max(vec3(0.0), mix(vec3(grey), diffuseColor.rgb, 1.16)) * 0.95;
        soft = smoothstep(0.42, 0.52, vSurf.x) * step(vSurf.z, 0.1) * (1.0 - vSurf.y);
        vec3 faces = normalize(vNormal * normalMatrix);
        // Moulded plastic is smooth, and only its tone wanders. Leather has a skin of cushions,
        // and soil, straw and cloth are rough.
        vec3 tone = hide(uDetail, vPart, faces, 0.7, 0.0, slope);
        diffuseColor.rgb *= mix(1.0, 0.84 + 0.32 * tone.b, soft);
        float leather = soft * smoothstep(0.6, 0.66, vSurf.x) * smoothstep(0.75, 0.72, vSurf.x);
        if (leather > 0.0) {
          float high = hide(uLeather, vPart, faces, 6.2, 0.7 * leather, slope).b;
          diffuseColor.rgb *= mix(1.0, 0.88 + 0.14 * high, leather);
        }
        float coarse = soft * smoothstep(0.88, 0.94, vSurf.x);
        if (coarse > 0.0) {
          vec3 rough = hide(uDetail, vPart, faces, 3.4, 0.0, slope);
          diffuseColor.rgb *= mix(1.0, 0.62 + 0.72 * rough.b, coarse);
        }
        // Paint that has been out to work: rubbed pale along streaks, with dust in the low parts.
        float paint = (1.0 - smoothstep(0.34, 0.42, vSurf.x)) * (1.0 - step(0.3, vSurf.y)) * step(vSurf.z, 0.1);
        vec4 old = texture2D(uDetail, vPart.xy * vec2(0.55, 0.8) + vPart.z * 0.37);
        vec4 close = texture2D(uDetail, vPart.xy * 2.3 + vPart.z);
        float rub = smoothstep(0.6, 0.78, old.a * 0.62 + close.a * 0.42);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.62 + vec3(0.13, 0.125, 0.11), paint * rub * 0.55);
        diffuseColor.rgb *= mix(1.0, 0.86 + 0.22 * old.b, paint);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          vec3 lean = normalMatrix * slope;
          normal = normalize(normal - (lean - dot(lean, normal) * normal));
        }`,
      )
      // The roof keeps the sun off the padding; only paint, print and metal catch it whole.
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        float within = smoothstep(1.03, 0.97, vCab.z) * step(abs(vCab.x), 1.5) * step(0.05, vCab.z);
        float sunny = mix(1.0, sunInCab(vCab), within);
        vec3 aside = normalize(mat3(uCab) * (transpose(mat3(viewMatrix)) * normal));
        vec2 arms = mix(vec2(1.0), underArms(vCab, aside, normalize(uSunAt * vec3(1.0, 0.6, 1.0))), within);
        sunny *= arms.y;
        reflectedLight.directDiffuse *= sunny * (1.0 - 0.3 * soft) * (1.0 + 0.3 * within);
        reflectedLight.directSpecular *= sunny * (1.0 - 0.72 * soft);
        reflectedLight.indirectDiffuse *= 1.0 + 0.3 * soft - 0.3 * within;
        // The windscreen is where the light comes in: down in the footwell little of it is left,
        // and the eye is led up and out.
        float deep = within * smoothstep(-0.2, -0.62, -vViewPosition.y / vViewPosition.z);
        float room = arms.x * (1.0 - 0.62 * deep * (1.0 - vSurf.z));
        reflectedLight.indirectDiffuse *= room;
        reflectedLight.indirectSpecular *= room;
        reflectedLight.directDiffuse *= 1.0 - 0.35 * deep;
        // What faces the driver faces away from a sun ahead. Padding and plumage let it creep over
        // the edge all the same, so that the patch of light and the shadow of the post show.
        float tilt = dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 0.82, 0.56) * within * sunny
          * (1.0 - vSurf.y) * 1.1 * smoothstep(-0.5, 1.0, tilt);
        // The bright ground outside shines up under the windscreen.
        reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.1, 0.075, 0.05)
          * within * smoothstep(0.35, 0.95, vCab.z);
        // Bare metal shows the sky over a dark horizon and the warm ground under it, or it would
        // pass for white plastic.
        float bare = smoothstep(0.4, 0.55, vSurf.y);
        if (bare > 0.0) {
          float up = (transpose(mat3(viewMatrix)) * reflect(-normalize(vViewPosition), normal)).y;
          vec3 around = mix(vec3(0.05, 0.07, 0.1), vec3(0.5, 0.4, 0.3), smoothstep(-0.95, -0.2, up));
          around = mix(around, vec3(0.04, 0.055, 0.08), exp(-pow((up - 0.02) * 6.0, 2.0)));
          around = mix(around, vec3(0.86, 0.94, 1.0), smoothstep(0.1, 0.6, up)) * room;
          reflectedLight.indirectSpecular =
            mix(reflectedLight.indirectSpecular, around * diffuseColor.rgb * 0.9, bare);
          reflectedLight.directDiffuse *= 1.0 - 0.6 * bare;
          reflectedLight.indirectDiffuse *= 1.0 - 0.6 * bare;
        }`,
      )
      // As on the bodies outside: full light deepens a colour instead of bleaching it.
      .replace(
        'vec3 totalSpecular =',
        `float glare = max(totalDiffuse.r, max(totalDiffuse.g, totalDiffuse.b));
        if (glare > 0.42) totalDiffuse *= (0.42 + 0.3 * (1.0 - exp((0.42 - glare) / 0.3))) / glare;
        vec3 totalSpecular =`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
      .replace(
        '#include <emissivemap_fragment>',
        'totalEmissiveRadiance += diffuseColor.rgb * vSurf.z;',
      );
  };
  m.customProgramCacheKey = () => 'cockpit';
  materials.set(kind, m);
  return m;
}

const UP = new Vector3(0, 1, 0);

/** Collects rounded, smoothly shaded parts into one mesh. */
export class CockpitKit {
  private parts: BufferGeometry[] = [];
  private matrix = new Matrix4();
  /** Darkens toward the first height: [low, high, strength]. A cheap stand-in for occlusion. */
  shade: [number, number, number] | null = null;

  constructor(private readonly kind: VehicleKind) {}

  at(position: Vec, rot: Vec, build: () => void, scale: Vec = [1, 1, 1]) {
    const before = this.matrix.clone();
    this.matrix.multiply(
      new Matrix4().compose(
        new Vector3(...position),
        new Quaternion().setFromEuler(new Euler(...rot)),
        new Vector3(...scale),
      ),
    );
    build();
    this.matrix = before;
  }

  add(geometry: BufferGeometry, local: Matrix4, hue: string, finish: Finish, decal?: Decal) {
    const part = geometry.index ? geometry.toNonIndexed() : geometry;
    if (part !== geometry) geometry.dispose();
    const dusk = part.attributes.dusk;
    for (const name of Object.keys(part.attributes))
      if (!['position', 'normal', 'uv'].includes(name)) part.deleteAttribute(name);
    part.clearGroups();
    part.applyMatrix4(local.premultiply(this.matrix));
    const count = part.attributes.position.count,
      at = part.attributes.position,
      uv = decal ? part.attributes.uv : null,
      color = new Color(hue),
      colors = new Float32Array(count * 3),
      surf = new Float32Array(count * 3),
      map = new Float32Array(count * 2);
    const [cx, cy, cw, ch] = decal ? CELL[decal] : [16, 16, 0, 0];
    for (let i = 0; i < count; i++) {
      let light = 1;
      if (this.shade) {
        const [low, high, strength] = this.shade;
        light -= strength * (1 - Math.min(1, Math.max(0, (at.getY(i) - low) / (high - low))));
      }
      const less = dusk?.getX(i) ?? 0;
      colors.set(
        [
          color.r * light * (1 - 0.5 * less),
          color.g * light * (1 - 0.68 * less),
          color.b * light * (1 - 0.82 * less),
        ],
        i * 3,
      );
      surf.set(finish, i * 3);
      map[i * 2] = (cx + (uv ? uv.getX(i) * (cw - 4) + 2 : 0)) / SHEET;
      map[i * 2 + 1] = 1 - (cy + (uv ? (1 - uv.getY(i)) * (ch - 4) + 2 : 0)) / SHEET;
    }
    part.setAttribute('color', new BufferAttribute(colors, 3));
    part.setAttribute('aSurf', new BufferAttribute(surf, 3));
    part.setAttribute('uv', new BufferAttribute(map, 2));
    this.parts.push(part);
  }

  private place(position: Vec, rot: Vec = [0, 0, 0]) {
    return new Matrix4().makeRotationFromEuler(new Euler(...rot)).setPosition(...position);
  }

  /** A moulded block. The radius rounds every edge. */
  block(size: Vec, position: Vec, hue: string, { rot, finish = GLOSS }: Placing = {}, r?: number) {
    const least = Math.min(...size);
    const radius = Math.min(r ?? least * 0.28, least * 0.49);
    this.add(
      new RoundedBoxGeometry(...size, radius > 0.012 ? 3 : 1, radius),
      this.place(position, rot),
      hue,
      finish,
    );
  }

  /** A solid of revolution around y: pairs of radius and height, from the bottom up. */
  turned(
    profile: [number, number][],
    position: Vec,
    hue: string,
    { rot, finish = GLOSS }: Placing = {},
    segments = 28,
  ) {
    // Lathes face outward when they run upward.
    let area = 0;
    for (let i = 1; i < profile.length; i++)
      area += (profile[i][0] + profile[i - 1][0]) * (profile[i][1] - profile[i - 1][1]);
    if (area < 0) profile = [...profile].reverse();
    const lathe = new LatheGeometry(
      profile.map(([r, y]) => new Vector2(Math.max(r, 1e-4), y)),
      segments,
    );
    this.add(toCreasedNormals(lathe, 0.62), this.place(position, rot), hue, finish);
    lathe.dispose();
  }

  /** A round bar between two points, its ends slightly rounded. The end radius may differ. */
  bar(from: Vec, to: Vec, r: number, hue: string, finish: Finish = GLOSS, end = r, segments = 18) {
    const a = new Vector3(...from),
      along = new Vector3(...to).sub(a),
      length = along.length();
    const c = Math.min(r, end, length) * 0.3;
    const profile: [number, number][] = [
      [0, 0],
      [r - c, 0],
      [r - c * 0.3, c * 0.3],
      [r, c],
      [end, length - c],
      [end - c * 0.3, length - c * 0.3],
      [end - c, length],
      [0, length],
    ];
    const lathe = new LatheGeometry(
      profile.map(([x, y]) => new Vector2(Math.max(x, 1e-4), y)),
      segments,
    );
    this.add(
      toCreasedNormals(lathe, 0.9),
      new Matrix4().compose(
        a,
        new Quaternion().setFromUnitVectors(UP, along.normalize()),
        new Vector3(1, 1, 1),
      ),
      hue,
      finish,
    );
    lathe.dispose();
  }

  /** A bent pipe or hose through the points. */
  pipe(points: Vec[], r: number, hue: string, finish: Finish = RUBBER, closed = false) {
    const curve = new CatmullRomCurve3(
      points.map((p) => new Vector3(...p)),
      closed,
    );
    this.add(new TubeGeometry(curve, points.length * 7, r, 12, closed), new Matrix4(), hue, finish);
    if (!closed)
      for (const p of [points[0], points[points.length - 1]]) this.ball(r, p, hue, { finish });
  }

  /**
   * A limb through the points: `thick` gives its radius from 0 at the root to 1 at the tip. Where
   * it has neighbours on both sides of `beside` it is dusky there, so that each stands apart.
   */
  limb(
    points: Vec[],
    thick: (t: number) => number,
    hue: string,
    finish: Finish,
    beside: Vec = [0, 0, 0],
  ) {
    const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p))),
      rings = 26,
      round = 14,
      tube = new TubeGeometry(curve, rings, 1, round, false);
    const { position, normal } = tube.attributes,
      dusk = new Float32Array(position.count);
    for (let i = 0; i < position.count; i++) {
      const t = Math.floor(i / (round + 1)) / rings,
        less = 1 - thick(t),
        [x, y, z] = beside;
      dusk[i] = Math.abs(normal.getX(i) * x + normal.getY(i) * y + normal.getZ(i) * z) ** 1.5;
      position.setXYZ(
        i,
        position.getX(i) - normal.getX(i) * less,
        position.getY(i) - normal.getY(i) * less,
        position.getZ(i) - normal.getZ(i) * less,
      );
    }
    tube.computeVertexNormals();
    tube.setAttribute('dusk', new BufferAttribute(dusk, 1));
    this.add(tube, new Matrix4(), hue, finish);
    const tip = points[points.length - 1];
    this.ball(thick(1), tip, hue, { finish });
  }

  /**
   * A feather along the points, flat across `side`: `wide` gives half its width from 0 at the root
   * to 1 at the tip. A quill runs down its middle, and it is dusky at its root and its edges.
   */
  feather(
    points: Vec[],
    side: Vec,
    wide: (t: number) => number,
    thick: number,
    hue: string,
    finish: Finish,
    /** Where the wind has parted it, along its length: one side has a notch there. */
    parted: number[] = [],
  ) {
    const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p))),
      rings = 44,
      round = 24,
      flat = new Vector3(...side).normalize();
    const at = new Float32Array((rings + 1) * (round + 1) * 3),
      dusk = new Float32Array((rings + 1) * (round + 1)),
      index: number[] = [];
    const [p, along, across, up] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
    for (let i = 0; i <= rings; i++) {
      // Closer together towards the tip, which is round.
      const t = 1 - (1 - i / rings) ** 1.35,
        half = wide(t);
      curve.getPoint(t, p);
      curve.getTangent(t, along);
      across.copy(flat).addScaledVector(along, -flat.dot(along)).normalize();
      up.crossVectors(across, along);
      const deep = thick * Math.min(1, half / thick) * (0.72 + 0.28 * Math.sin(Math.PI * t));
      for (let k = 0; k <= round; k++) {
        const a = (k / round) * Math.PI * 2,
          x = Math.cos(a),
          // The quill stands out along the middle, less and less towards the tip.
          y = Math.sin(a) + 0.42 * Math.exp(-((x * 7) ** 2)) * Math.sign(Math.sin(a)) * (1 - t);
        const n = i * (round + 1) + k;
        const split = parted.reduce(
            (deep, at, m) =>
              x * (m % 2 ? -1 : 1) > 0 ? Math.max(deep, 1 - Math.abs(t - at) / 0.035) : deep,
            0,
          ),
          reach = x * half * (1 - 0.24 * split * Math.abs(x));
        at.set(
          [
            p.x + across.x * reach + up.x * y * deep,
            p.y + across.y * reach + up.y * y * deep,
            p.z + across.z * reach + up.z * y * deep,
          ],
          n * 3,
        );
        // Deeper in colour at its root, along its edges and at the tip.
        dusk[n] = Math.min(
          1,
          Math.abs(x) ** 3.6 * 1.05 +
            Math.max(0, 0.4 - t) * 1.5 +
            Math.max(0, t - 0.72) * 2.4 +
            split * 0.5,
        );
        if (i < rings && k < round) {
          const [c, d] = [n + round + 1, n + round + 2];
          index.push(n, c, n + 1, n + 1, c, d);
        }
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(at, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    g.setAttribute('dusk', new BufferAttribute(dusk, 1));
    this.add(g, new Matrix4(), hue, finish);
  }

  ball(r: number, position: Vec, hue: string, { rot, finish = GLOSS }: Placing = {}, scale?: Vec) {
    const ball = new SphereGeometry(r, r > 0.08 ? 28 : 14, r > 0.08 ? 18 : 10);
    if (scale) ball.scale(...scale);
    this.add(ball, this.place(position, rot), hue, finish);
  }

  /** A broken lump of soil. */
  clod(r: number, position: Vec, hue: string, rng: Random) {
    const lump = new IcosahedronGeometry(r, 1),
      { position: at } = lump.attributes,
      seed = rng.next() * 9;
    for (let i = 0; i < at.count; i++) {
      // The same corner of two faces has to move the same way.
      const [x, y, z] = [at.getX(i) / r, at.getY(i) / r, at.getZ(i) / r],
        out = 0.86 + 0.28 * Math.sin(x * 5.1 + seed) * Math.sin(y * 4.3 + z * 3.7 + seed * 2);
      at.setXYZ(i, x * r * out * 1.25, y * r * out * 0.85, z * r * out);
    }
    lump.computeVertexNormals();
    this.add(lump, this.place(position, [0, rng.next() * 6, rng.next() - 0.5]), hue, MATT);
  }

  /** A ring facing z, or part of one. */
  ring(
    r: number,
    wire: number,
    position: Vec,
    hue: string,
    { rot, finish = GLOSS }: Placing = {},
    arc = Math.PI * 2,
  ) {
    this.add(
      new TorusGeometry(r, wire, 12, Math.max(12, Math.round(arc * 8)), arc),
      this.place(position, rot),
      hue,
      finish,
    );
  }

  /** A plate cut to an outline in x and y, with rounded edges, centred on its thickness. */
  plate(
    outline: [number, number][] | Shape,
    thick: number,
    position: Vec,
    hue: string,
    { rot, finish = GLOSS }: Placing = {},
    bevel = Math.min(0.03, thick * 0.3),
  ) {
    const shape =
      outline instanceof Shape ? outline : new Shape(outline.map(([x, y]) => new Vector2(x, y)));
    const cut = new ExtrudeGeometry(shape, {
      depth: Math.max(0.001, thick - bevel * 2),
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 3,
      curveSegments: 10,
    }).translate(0, 0, -thick / 2 + bevel);
    this.add(toCreasedNormals(cut, 0.75), this.place(position, rot), hue, finish);
    cut.dispose();
  }

  /** A sheet stretched over rows of points; both sides share one skin, so close it yourself. */
  skin(rows: Vec[][], hue: string, finish: Finish = GLOSS, flip = false) {
    const [n, m] = [rows.length, rows[0].length];
    const at = new Float32Array(n * m * 3),
      index: number[] = [];
    rows.forEach((row, i) => row.forEach((p, j) => at.set(p, (i * m + j) * 3)));
    for (let i = 0; i < n - 1; i++)
      for (let j = 0; j < m - 1; j++) {
        const a = i * m + j,
          b = a + 1,
          c = a + m,
          d = c + 1;
        if (flip) index.push(a, c, b, b, c, d);
        else index.push(a, b, c, b, d, c);
      }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(at, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    this.add(g, new Matrix4(), hue, finish);
  }

  /** A sticker that faces the driver (-z) before `rot`, so its print is not mirrored. */
  decal(name: Decal, width: number, height: number, position: Vec, { rot, finish }: Placing = {}) {
    const local = this.place(position, rot).multiply(new Matrix4().makeRotationY(Math.PI));
    this.add(new PlaneGeometry(width, height), local, '#ffffff', finish ?? SATIN, name);
  }
  disc(name: Decal, r: number, position: Vec, { rot, finish }: Placing = {}) {
    const local = this.place(position, rot).multiply(new Matrix4().makeRotationY(Math.PI));
    this.add(new CircleGeometry(r, 36), local, '#ffffff', finish ?? SATIN, name);
  }

  get empty() {
    return !this.parts.length;
  }

  build({ cast = false, receive = false } = {}) {
    const geometry = mergeGeometries(this.parts)!;
    for (const part of this.parts) part.dispose();
    this.parts = [];
    const mesh = new Mesh<BufferGeometry, Material>(geometry, cockpitMaterial(this.kind));
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    mesh.raycast = () => {};
    // It surrounds the camera; testing its bounds never saves anything.
    mesh.frustumCulled = false;
    return mesh;
  }
}
