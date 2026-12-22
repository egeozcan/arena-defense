import { VEHICLES, type VehicleKind } from '../src/sim/data';
import { portraitModel } from './portraits/fleet';
import { encodePng } from './portraits/png';
import { newRenderer, photograph, type Shot } from './portraits/studio';

const deg = Math.PI / 180;
/** The unit card: from low in front, near enough for the tool to loom. */
const CARD: Shot = {
  azimuth: 38 * deg,
  elevation: 17 * deg,
  distance: 8.5,
  fov: 40,
  width: 768,
  height: 640,
  margin: 6,
  ink: 11,
  cream: 7,
  inner: 3,
  punch: 1,
  lamps: 1,
};
/** The badge is seen at a sixth of its size: lines and light as strong as that takes. */
const BADGE: Shot = {
  ...CARD,
  azimuth: 36 * deg,
  elevation: 15 * deg,
  width: 192,
  height: 160,
  margin: 1,
  ink: 4.5,
  cream: 4,
  inner: 1.2,
  punch: 1.2,
};

const renderer = newRenderer();
async function bake(kind: VehicleKind, small: boolean, change: Partial<Shot> = {}) {
  const geometry = portraitModel(kind, small);
  const image = photograph(renderer, geometry, { ...(small ? BADGE : CARD), ...change });
  geometry.dispose();
  return encodePng(image);
}

const main = document.querySelector('main')!;
for (const kind of Object.keys(VEHICLES) as VehicleKind[]) {
  const card = document.createElement('article'),
    button = document.createElement('button');
  button.textContent = `Bake ${VEHICLES[kind].short}`;
  button.onclick = async () => {
    button.disabled = true;
    await new Promise((done) => setTimeout(done, 30));
    card.replaceChildren(button);
    for (const small of [false, true]) {
      const picture = await bake(kind, small);
      const link = document.createElement('a'),
        image = new Image();
      link.href = image.src = URL.createObjectURL(picture);
      link.download = `${kind}.png`;
      link.append(
        image,
        `${small ? 'Save small' : 'Save'} (${Math.round(picture.size / 1024)} KB)`,
      );
      card.append(link);
    }
    button.disabled = false;
  };
  card.append(button);
  main.append(card);
}

declare global {
  interface Window {
    /** For a script that drives this page. */
    bakePortrait: typeof bake;
  }
}
window.bakePortrait = bake;
