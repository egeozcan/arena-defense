import { createRoot } from 'react-dom/client';
import { advance, Canvas } from '@react-three/fiber';
import '@fontsource/lilita-one/latin-400.css';

/**
 * The page `bake.cjs` photographs. `?clip=reach-a` shows a How to play clip and leaves
 * `window.art.show(seconds)` to turn it frame by frame.
 */
const query = new URLSearchParams(location.search);
const root = createRoot(document.getElementById('root')!);
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const w = window as unknown as { art: unknown };

/**
 * The chain as the top bar shows it, drawn by the second instead of by CSS animations, which would
 * not stop between two pictures.
 */
function chainMeter(due: (i: number) => number) {
  const box = document.createElement('div');
  box.style.cssText =
    'position:fixed;left:50%;bottom:5.5%;width:46%;height:7.5%;translate:-50%;display:flex;gap:1.1%;padding:1%;border-radius:12px;background:#141d38;box-shadow:0 0 0 2px #0d1428,inset 0 2px 0 #ffffff26,0 5px 0 2px #0a1022,0 12px 20px #0a102266';
  const parts = Array.from({ length: 10 }, () => {
    const part = document.createElement('i');
    part.style.cssText = 'flex:1;border-radius:4px;transform:skewX(-14deg)';
    box.append(part);
    return part;
  });
  document.body.append(box);
  return (t: number) => {
    const rush = t - due(9);
    parts.forEach((part, i) => {
      const age = t - due(i),
        on = age >= 0;
      const pop = on ? Math.exp(-age * 9) * Math.cos(age * 22) : 0;
      const flash = Math.max(on ? 1 - age / 0.12 : 0, rush >= 0 ? 1 - rush / 0.25 : 0);
      const beat = rush > 0 ? 0.08 * Math.max(0, Math.sin(rush * 16 - i * 0.7)) : 0;
      part.style.background = !on
        ? '#0a1022'
        : `linear-gradient(#fff${flash > 0 ? 'f' : '0'} , #fff0), linear-gradient(#ffe07a, color-mix(in srgb, #ffa92e, #ff4b1f ${i * 11}%))`;
      part.style.filter = `brightness(${1 + Math.max(0, flash) * 0.9 + beat * 2})`;
      part.style.transform = `skewX(-14deg) scale(${1 + pop * 0.25}, ${1 + pop * 0.9 + beat * 3})`;
      part.style.boxShadow = rush > 0 ? '0 0 14px #ffb52eaa' : 'none';
    });
  };
}

const name = query.get('clip');
if (name) {
  const { CLIPS, ClipScene } = await import('./clips');
  const clip = CLIPS[name]();
  const time = { t: 0 };
  let tick = 0;
  const meter = clip.chain && chainMeter(clip.chain);
  clip.act(0);
  root.render(
    <Canvas
      frameloop="never"
      shadows
      dpr={Number(query.get('dpr') ?? 1)}
      camera={{ fov: 40, near: 0.1, far: 320 }}
      gl={{ antialias: true, stencil: true, preserveDrawingBuffer: true }}
    >
      <ClipScene clip={clip} time={time} />
    </Canvas>,
  );
  await wait(2500);
  // The first frames build shapes and shaders.
  for (let i = 0; i < 3; i++) advance(0);
  w.art = {
    length: clip.length,
    still: clip.still,
    show(seconds: number) {
      const goal = Math.round(seconds * 60);
      while (tick < goal) {
        time.t = ++tick / 60;
        clip.take.tick++;
        clip.act(time.t);
        // Reels, ropes and springs of the models move once per frame.
        if (tick % 2 === 0 && tick < goal) advance(time.t, true);
      }
      advance(time.t);
      meter?.(time.t);
    },
  };
}

const prop = query.get('prop'),
  board = query.get('board'),
  mood = query.get('foreman');
if (prop || board || mood) {
  await document.fonts.load('400 64px "Lilita One"', '0123');
  const [{ photograph }, { Model }] = await Promise.all([import('./still'), import('./model')]);
  const { build, view } = prop
    ? (await import('./props')).PROPS[prop]
    : board
      ? (await import('./boards')).BOARDS[board]
      : (await import('./foreman')).foreman(mood!);
  const model = new Model();
  build(model);
  await photograph(model.root, view, Number(query.get('passes') ?? 48));
  w.art = { show() {} };
}
