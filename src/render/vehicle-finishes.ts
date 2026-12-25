import {
  CanvasTexture,
  DataTexture,
  EquirectangularReflectionMapping,
  HalfFloatType,
  LinearFilter,
  NoColorSpace,
  DataUtils,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
} from 'three';
import { Random, VEHICLES, type VehicleKind } from '../sim/data';

// All instances, garage previews and placement ghosts share the same small set of maps.
const maps = new Map<string, CanvasTexture>();
function finish(
  key: string,
  draw: (ctx: CanvasRenderingContext2D) => void,
  width = 256,
  height = width,
) {
  let texture = maps.get(key);
  if (!texture) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    draw(canvas.getContext('2d')!);
    texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    maps.set(key, texture);
  }
  return texture;
}

// A cool sky, an earth bounce and three broad highlights. Three prefilters this
// once per renderer. Keep the environment local to the vehicles so the arena's
// own lighting and the sky in first person stay independent.
let sky: DataTexture | undefined;
export function vehicleReflections() {
  if (sky) return sky;
  const w = 512,
    h = 256;
  const pixels = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / w,
        v = y / h;
      const light = (cx: number, cy: number, rx: number, ry: number) =>
        Math.exp(-(((u - cx) / rx) ** 6 + ((v - cy) / ry) ** 6));
      const key = 4.2 * light(0.19, 0.7, 0.085, 0.07);
      const rim = 3.8 * light(0.71, 0.64, 0.065, 0.045) + 2.5 * light(0.45, 0.6, 0.018, 0.12);
      const ground = Math.max(0, 0.48 - v) * 0.34;
      const blue = v < 0.53 ? 0 : 0.13 + 0.45 * (1 - v);
      const i = 4 * (y * w + x);
      pixels[i] = 0.025 + ground + blue * 0.57 + key + rim * 0.78;
      pixels[i + 1] = 0.035 + ground * 0.78 + blue * 0.8 + key * 0.94 + rim * 0.95;
      pixels[i + 2] = 0.045 + ground * 0.55 + blue + key * 0.82 + rim;
      pixels[i + 3] = 1;
    }
  }
  sky = new DataTexture(
    Uint16Array.from(pixels, DataUtils.toHalfFloat),
    w,
    h,
    RGBAFormat,
    HalfFloatType,
  );
  sky.mapping = EquirectangularReflectionMapping;
  // Read smoothly, or bare metal shows the squares it is made of.
  sky.minFilter = sky.magFilter = LinearFilter;
  sky.wrapS = RepeatWrapping;
  sky.needsUpdate = true;
  return sky;
}

export const enamelTexture = () =>
  finish('enamel', (ctx) => {
    const rand = new Random(2319);
    const glaze = ctx.createLinearGradient(0, 0, 0, 256);
    glaze.addColorStop(0, '#f3f4f4');
    glaze.addColorStop(0.12, '#ffffff');
    glaze.addColorStop(0.68, '#f4f4f7');
    glaze.addColorStop(1, '#bcc0c9');
    ctx.fillStyle = glaze;
    ctx.fillRect(0, 0, 256, 256);
    // A soft recess and thin rim on the four edges, following the rounded UVs.
    for (let i = 0; i < 8; i++) {
      ctx.strokeStyle = i === 7 ? '#ffffff96' : 'rgba(24,28,44,' + (0.17 - i * 0.022) + ')';
      ctx.lineWidth = 1;
      ctx.strokeRect(i + 0.5, i + 0.5, 255 - i * 2, 255 - i * 2);
    }
    // Fine flecks and sparse hairline scuffs, concentrated near the panel edges.
    for (let i = 0; i < 5200; i++) {
      ctx.fillStyle = rand.next() < 0.5 ? '#ffffff88' : '#37271934';
      ctx.fillRect(
        rand.next() * 256,
        rand.next() * 256,
        0.5 + rand.next() * 1.27,
        0.5 + rand.next() * 1.1,
      );
    }
    for (let i = 0; i < 29; i++) {
      const x = rand.next() * 256,
        y = rand.next() * 256;
      const d = 4 + rand.next() * 38;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + d, y + d * (rand.next() - 0.5));
      ctx.lineWidth = rand.next() + 0.36;
      ctx.strokeStyle = '#38291f29';
      ctx.stroke();
    }
    for (let i = 0; i < 85; i++) {
      const x = rand.next() * 256;
      const y = rand.next() ** 3 * 120;
      const w = 1 + rand.next() ** 3 * 15;
      ctx.fillStyle = '#4f372548';
      ctx.fillRect(x, 255 - y, w, 0.65 + rand.next() * 1.38);
      ctx.fillStyle = '#fffaff99';
      ctx.fillRect(x, 256 - y, w, 0.5);
    }
  });

// The gloss follows the same scratches as the color map. Its linear green
// channel dulls the scuffed areas while the intact enamel stays polished.
export function enamelRoughness() {
  const map = finish('roughness', (ctx) => {
    ctx.drawImage(enamelTexture().image, 0, 0);
    const pixels = ctx.getImageData(0, 0, 256, 256);
    const rng = new Random(91);
    for (let i = 1; i < pixels.data.length; i += 4) {
      const wear = 255 - pixels.data[i];
      pixels.data[i] = 116 + 1.65 * wear + rng.next() * 46;
    }
    ctx.putImageData(pixels, 0, 0);
  });
  map.colorSpace = NoColorSpace;
  return map;
}

// Clear enough to see who drives. The printed frit around the rim, the sun strip and the streaks
// of reflected sky stay legible even on a thumbnail.
/**
 * A headlamp from the front. It has to read from afar as a deep silvered bowl: dark under the upper
 * rim, bright where the light collects below, with the bulb glowing through a few broad flutes.
 */
export const lampTexture = () =>
  finish('lamp', (ctx) => {
    const TAU = Math.PI * 2;
    ctx.fillStyle = '#1b2630';
    ctx.fillRect(0, 0, 256, 256);
    ctx.translate(128, 128);
    const disc = (r: number, fill: CanvasGradient | string, y = 0) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(0, y, r, 0, TAU);
      ctx.fill();
    };
    const bowl = ctx.createLinearGradient(0, -112, 0, 112);
    bowl.addColorStop(0, '#5b6a78');
    bowl.addColorStop(0.34, '#a9b4ba');
    bowl.addColorStop(0.7, '#f3ead2');
    bowl.addColorStop(1, '#fff9e6');
    disc(114, bowl);
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, 114, 0, TAU);
    ctx.clip();
    // Flutes: every one a small cylinder of glass, light on the left and dark on the right.
    for (let x = -112; x < 112; x += 32) {
      const flute = ctx.createLinearGradient(x, 0, x + 32, 0);
      flute.addColorStop(0, 'rgba(255,255,255,0)');
      flute.addColorStop(0.3, 'rgba(255,255,255,.42)');
      flute.addColorStop(0.62, 'rgba(255,255,255,0)');
      flute.addColorStop(0.94, 'rgba(38,52,66,.42)');
      flute.addColorStop(1, 'rgba(38,52,66,.1)');
      ctx.fillStyle = flute;
      ctx.fillRect(x, -120, 32, 240);
    }
    const spill = ctx.createRadialGradient(0, 4, 10, 0, 4, 92);
    spill.addColorStop(0, 'rgba(255,247,214,1)');
    spill.addColorStop(0.32, 'rgba(255,226,150,.92)');
    spill.addColorStop(1, 'rgba(255,196,96,0)');
    ctx.fillStyle = spill;
    ctx.fillRect(-128, -128, 256, 256);
    disc(25, '#fffdf2', 4);
    // The bezel throws its shade into the bowl.
    ctx.lineWidth = 26;
    ctx.strokeStyle = 'rgba(16,24,34,.5)';
    ctx.shadowColor = 'rgba(16,24,34,.8)';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(0, 10, 126, 0, TAU);
    ctx.stroke();
    ctx.restore();
  });

// Clear enough to see who drives. The printed frit around the rim, the sun strip and the streaks
// of reflected sky stay legible even on a thumbnail.
export const glassTexture = () =>
  finish('glass', (ctx) => {
    const glass = ctx.createLinearGradient(0, 0, 40, 256);
    glass.addColorStop(0, 'rgba(18,40,66,0.9)');
    glass.addColorStop(0.07, 'rgba(26,84,118,0.7)');
    glass.addColorStop(0.14, 'rgba(150,222,244,0.14)');
    glass.addColorStop(0.55, 'rgba(96,180,214,0.08)');
    glass.addColorStop(1, 'rgba(28,84,112,0.24)');
    ctx.fillStyle = glass;
    ctx.fillRect(0, 0, 256, 256);
    ctx.transform(1, 0, -0.49, 1, 0, 0);
    for (const [x, w, clear] of [
      [58, 44, 0.42],
      [112, 9, 0.46],
      [306, 30, 0.34],
    ]) {
      const streak = ctx.createLinearGradient(0, 0, 0, 256);
      streak.addColorStop(0.1, `rgba(222,250,255,${clear})`);
      streak.addColorStop(0.55, `rgba(222,250,255,${clear * 0.55})`);
      streak.addColorStop(1, `rgba(222,250,255,${clear * 0.1})`);
      ctx.fillStyle = streak;
      ctx.fillRect(x, 0, w, 256);
    }
    ctx.resetTransform();
    ctx.strokeStyle = 'rgba(13,28,40,0.95)';
    ctx.lineWidth = 14;
    ctx.strokeRect(0, 0, 256, 256);
    // Dust that the wiper never reaches.
    for (const x of [0, 256]) {
      const dust = ctx.createRadialGradient(x, 256, 10, x, 256, 120);
      dust.addColorStop(0, 'rgba(196,160,112,0.5)');
      dust.addColorStop(1, 'rgba(196,160,112,0)');
      ctx.fillStyle = dust;
      ctx.fillRect(0, 0, 256, 256);
    }
  });

export const grilleTexture = () =>
  finish(
    'grille',
    (ctx) => {
      ctx.fillStyle = '#33444b';
      ctx.fillRect(0, 0, 256, 128);
      for (let y = 0; y < 16; y++)
        for (let x = 0; x < 33; x++) {
          const left = x * 8 - (y % 2) * 4;
          ctx.fillStyle = '#607074';
          ctx.fillRect(left, y * 8, 6, 7);
          ctx.fillStyle = '#0b1520';
          ctx.fillRect(left, y * 8, 6, 6);
        }
    },
    256,
    128,
  );

export const fleetBadge = (kind: VehicleKind) =>
  finish(
    kind,
    (ctx) => {
      // Numerals match the deployment hotkeys and the color chips match the stock paint.
      const id = Object.keys(VEHICLES).indexOf(kind) + 1;
      ctx.fillStyle = '#152c3a';
      ctx.fillRect(0, 0, 256, 128);
      ctx.fillStyle = '#ffefc9';
      ctx.fillRect(5, 5, 246, 118);
      ctx.fillStyle = '#192f39';
      ctx.fillRect(9, 9, 238, 110);
      ctx.transform(1, 0, -0.22, 1, 16, 0);
      ctx.fillStyle = '#fff4d6';
      ctx.font = '1000 114px Arial, sans-serif';
      ctx.fillText('0' + id, 24, 104);
      ctx.fillStyle = VEHICLES[kind].color;
      ctx.fillRect(165, 20, 34, 88);
      ctx.fillStyle = '#fff4d6';
      ctx.fillRect(207, 20, 13, 88);
    },
    256,
    128,
  );

// Soft occlusion immediately under the axles complements the directional
// shadows. The four tire patches differ from the longer crawler footprints.
export const groundTexture = (wheeled: boolean) =>
  finish(wheeled ? 'wheels' : 'tracks', (ctx) => {
    const patch = (x: number, z: number, w: number, d: number, alpha: number) => {
      ctx.save();
      ctx.translate(128 + x * 80, 128 + z * 80);
      ctx.scale(w * 80, d * 80);
      const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      gradient.addColorStop(0, 'rgba(23,16,15,' + alpha + ')');
      gradient.addColorStop(0.52, 'rgba(23,16,15,' + alpha * 0.6 + ')');
      gradient.addColorStop(1, 'rgba(23,16,15,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    };
    patch(0, 0, 1.52, 1.56, 0.54);
    for (const side of [-1, 1]) {
      if (wheeled) {
        patch(side * 0.91, -0.72, 0.46, 0.54, 0.73);
        patch(side * 0.91, 0.75, 0.49, 0.64, 0.78);
      } else {
        patch(side * 0.82, 0, 0.61, 1.52, 0.61);
        patch(side * 0.82, 0, 0.41, 1.46, 0.38);
      }
    }
  });
