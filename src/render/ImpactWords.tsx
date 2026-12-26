import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  CanvasTexture,
  PlaneGeometry,
  SRGBColorSpace,
  Vector3,
  type Mesh,
  type OrthographicCamera,
  type PerspectiveCamera,
} from 'three';
import type { SimView } from '../ui/sim-client';
import { LETTERING, letteringReady } from './fonts';
import { FRAME } from './fleet-map';
import { useCalm } from './motion';
import { PopWords, WEIGHT, WORDS, WORD_TICKS, type PopWord } from './pop-words';
import type { FleetOutline } from './VehicleOutlines';

const ROW = 256;
const FILLS = [
  ['#fff7d2', '#ffd23f', '#ffa51f'],
  ['#fff0b8', '#ffa92e', '#ff5a1f'],
  ['#fff3c4', '#ff8a5c', '#f0386b'],
  ['#fffbe0', '#ffe066', '#f0a21a'],
  ['#fff0b8', '#ff9d3d', '#f2502a'],
  ['#fff7d2', '#ffd23f', '#ff8f1f'],
];

/** The lettering of the interface: warm gradient, navy outline, dark red extrusion. */
function drawWords(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  WORDS.forEach((word, row) => {
    ctx.font = `400 ${word.length > 5 ? 146 : 168}px ${LETTERING}`;
    const letters = [...word];
    const widths = letters.map((letter) => ctx.measureText(letter).width + 5);
    const total = widths.reduce((a, b) => a + b, 0);
    let left = canvas.width / 2 - total / 2;
    const places = letters.map((letter, i) => {
      const x = left + widths[i] / 2;
      left += widths[i];
      return { letter, x, y: row * ROW + 184 + (i % 2 ? -7 : 5), turn: (i % 2 ? 1 : -1) * 0.055 };
    });
    const each = (draw: (letter: string) => void, drop = 0) => {
      for (const p of places) {
        ctx.save();
        ctx.translate(p.x, p.y + drop);
        ctx.rotate(p.turn);
        draw(p.letter);
        ctx.restore();
      }
    };
    ctx.strokeStyle = '#fff8e6';
    ctx.lineWidth = 52;
    each((l) => ctx.strokeText(l, 0, 0), 5);
    ctx.strokeStyle = '#141c38';
    ctx.lineWidth = 36;
    each((l) => ctx.strokeText(l, 0, 0), 12);
    each((l) => ctx.strokeText(l, 0, 0));
    ctx.strokeStyle = ctx.fillStyle = '#a3261a';
    ctx.lineWidth = 8;
    for (let drop = 14; drop > 0; drop -= 2)
      each((l) => {
        ctx.strokeText(l, 0, 0);
        ctx.fillText(l, 0, 0);
      }, drop);
    const gradient = ctx.createLinearGradient(0, -124, 0, 6);
    FILLS[row].forEach((color, i) => gradient.addColorStop(i / 2, color));
    ctx.fillStyle = gradient;
    ctx.strokeStyle = '#fffdf0';
    ctx.lineWidth = 5;
    each((l) => {
      ctx.strokeText(l, 0, 0);
      ctx.fillText(l, 0, 0);
    });
  });
}

/** Places to try beside the pops, in half widths of the word, the nearest first. */
const STEPS = [0.4, 0.8, 1.2, 1.6, 2, 2.6, 3.2, 3.9].reduce((all, s) => [...all, s, -s], [0]);
// Share of half the screen between the posts of the cab.
const WINDSCREEN = 0.91;

/** Where a word goes, in metres right of and above the pops it belongs to. */
interface Spot {
  word: PopWord | null;
  kind: number;
  aside: number;
  lift: number;
  /** Share of its full size. */
  size: number;
}

/** One comic word at a time, for multi-pops and finished carriers only. */
export function ImpactWords({ sim, outline }: { sim: SimView; outline: FleetOutline }) {
  const ref = useRef<Mesh>(null);
  const spot = useRef<Spot>({ word: null, kind: 0, aside: 0, lift: 0, size: 1 });
  const words = useMemo(() => new PopWords(), [sim]);
  const calm = useCalm();
  const at = useMemo(() => new Vector3(), []),
    right = useMemo(() => new Vector3(), []),
    up = useMemo(() => new Vector3(), []);
  const { texture, planes } = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = ROW * WORDS.length;
    drawWords(canvas);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    const planes = WORDS.map((_, row) => {
      const plane = new PlaneGeometry(3, 1);
      const uv = plane.attributes.uv;
      for (let i = 0; i < 4; i++) uv.setY(i, 1 - (row + 1 - uv.getY(i)) / WORDS.length);
      return plane;
    });
    return { texture, planes };
  }, []);
  useEffect(() => {
    let gone = false;
    void letteringReady.then(() => {
      if (gone) return;
      drawWords(texture.image as HTMLCanvasElement);
      texture.needsUpdate = true;
    });
    return () => {
      gone = true;
      texture.dispose();
      for (const plane of planes) plane.dispose();
    };
  }, [texture, planes]);
  useFrame(({ camera, size }) => {
    words.update(sim.events, sim.effectTick, sim.rhythm.rushStarted);
    const mesh = ref.current,
      word = words.live[0];
    if (!mesh) return;
    mesh.visible = !!word;
    if (!word) return;
    const age = Math.max(0, sim.effectTick - word.tick) / WORD_TICKS;
    mesh.geometry = planes[word.word];
    const flat = (camera as OrthographicCamera).isOrthographicCamera;
    mesh.position.set(word.x, word.y, word.z);
    // Keep the lettering one size on screen, whatever the zoom or distance.
    const perPixel = flat
      ? 1 / camera.zoom
      : (mesh.getWorldPosition(at).distanceTo(camera.position) * 1.35) / size.height;
    const height = Math.min(64, size.height * 0.07) * (1 + WEIGHT[word.word] * 0.08) * perPixel;
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    const place = spot.current;
    if (flat) {
      // The survey already includes the current poses, enlarged balloons, nameplates and HUD.
      // Keep the full tilted word clear, including the first bounce. A moving machine can
      // invalidate a good position before the word has faded.
      const u = mesh.position.dot(right),
        v = mesh.position.dot(up);
      const envelope = height * (calm ? 1 : 1.35);
      const clear = (aside: number, lift: number, scale: number) => {
        const half = envelope * scale * 1.54,
          high = envelope * scale * 0.62;
        return !outline.map.occupied(
          u + aside - half,
          u + aside + half,
          v + lift - high,
          v + lift + high + (calm ? 0 : 0.5),
        );
      };
      if (
        place.word !== word ||
        place.kind !== word.word ||
        !clear(place.aside, place.lift, place.size)
      ) {
        let best = Infinity;
        for (const scale of [1, 0.74])
          for (const step of STEPS) {
            const aside = height * 1.35 * step;
            for (const way of [1, -1]) {
              const cost = Math.abs(aside) * 0.8 + (way < 0 ? 0.8 : 0) + (scale < 1 ? 1.6 : 0);
              for (let d = 1.6; d < 14 && d + cost < best; d += 0.5) {
                if (!clear(aside, d * way, scale)) continue;
                best = d + cost;
                place.word = word;
                place.kind = word.word;
                place.aside = aside;
                place.lift = d * way;
                place.size = scale;
                break;
              }
            }
          }
        if (!Number.isFinite(best)) {
          mesh.visible = false;
          place.word = null;
          return;
        }
      }
    } else {
      place.word = null;
      place.lift = 2;
      place.size = 1;
      // Seen from a cab a word keeps between the posts; one beside or behind it stays away.
      const away = mesh.getWorldPosition(at).distanceTo(camera.position),
        metres =
          away *
          Math.tan(((camera as PerspectiveCamera).fov * Math.PI) / 360) *
          (size.width / size.height);
      at.project(camera);
      mesh.visible = at.z < 1 && Math.abs(at.x) < 1.15;
      const free = Math.max(0, WINDSCREEN - (height * 1.45) / metres);
      place.aside = (Math.max(-free, Math.min(free, at.x)) - at.x) * metres;
    }
    mesh.position
      .addScaledVector(right, place.aside)
      .addScaledVector(up, place.lift + (calm ? 0 : age * 0.5));
    const punch = calm
      ? 1
      : age < 0.09
        ? 0.4 + (age / 0.09) * 0.95
        : 1 + 0.35 * Math.exp(-(age - 0.09) * 26) * Math.cos((age - 0.09) * 42);
    const leave = Math.min(1, (1 - age) / 0.16);
    mesh.scale.setScalar(height * place.size * punch * (calm ? 1 : leave));
    mesh.quaternion.copy(camera.quaternion);
    mesh.rotateZ(word.tilt);
    (mesh.material as { opacity?: number }).opacity = leave;
  }, FRAME.words);
  return (
    <mesh ref={ref} geometry={planes[0]} visible={false} renderOrder={10} raycast={() => null}>
      <meshBasicMaterial
        map={texture}
        transparent
        depthWrite={false}
        depthTest={false}
        toneMapped={false}
        fog={false}
      />
    </mesh>
  );
}
