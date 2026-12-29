import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Group, InstancedMesh, Mesh, Object3D, type Texture, type WebGLRenderer } from 'three';
import {
  brickTexture,
  concreteTexture,
  floorArt,
  FLOOR_ART,
  plateTexture,
  region,
  workshopAtlas,
  type Work,
} from './showroom-atlas';
import { useQuality } from './motion';
import { type Deck, deckMaterial } from './showroom-deck';
import { Kit, STEEL, workshopMaterial } from './showroom-kit';
import { lampLight } from './showroom-light';
import { BLOCKERS, FOOTPRINTS, furnish, shell } from './showroom-props';

export const FLOOR = -0.34;
export const PLATE_RADIUS = 3.5;

/** The paint on the floor lies on a sheet of its own. */
function paintedFloor() {
  const art = new Kit();
  const { x, z, width, depth } = FLOOR_ART;
  art.sheet(
    [x, 0.006, z + depth],
    [1, 0, 0],
    [0, 0, -1],
    [width, depth],
    0.25,
    [width, depth],
    '#ffffff',
    [0.4, 0, 0],
  );
  return art;
}

/** The fixed skirt of the turntable: hazard band, bolts and steel lips. */
function plinth() {
  const k = new Kit();
  const r = PLATE_RADIUS;
  k.lathe(
    [
      [r + 0.26, 0],
      [r + 0.27, 0.05],
      [r + 0.2, 0.09],
    ],
    [0, 0, 0],
    '#39435c',
    { segments: 72, finish: STEEL },
  );
  k.lathe(
    [
      [r + 0.17, 0.27],
      [r + 0.13, 0.325],
      [r + 0.02, 0.335],
      [r - 0.02, 0.3],
    ],
    [0, 0, 0],
    '#6d778c',
    { segments: 72, finish: STEEL },
  );
  // Painted segments with a gap for a lamp between each pair.
  const segments = 20;
  for (let i = 0; i < segments; i++) {
    const a = ((i + 0.5) / segments) * Math.PI * 2;
    k.at([Math.sin(a) * (r + 0.13), 0.18, Math.cos(a) * (r + 0.13)], a, () => {
      k.box([1.02, 0.19, 0.12], [0, 0, 0], '#ffffff', { tex: region('hazard'), r: 0.008 });
      for (const x of [-0.46, 0.46])
        k.cylinder(0.02, 0.02, [x, 0, 0.065], '#aab4c4', {
          rot: [Math.PI / 2, 0, 0],
          segments: 6,
          finish: STEEL,
        });
    });
    const b = (i / segments) * Math.PI * 2;
    k.at([Math.sin(b) * (r + 0.15), 0.18, Math.cos(b) * (r + 0.15)], b, () =>
      k.box([0.075, 0.12, 0.06], [0, 0, 0], '#ffb04a', {
        tex: region('white'),
        finish: [0.4, 0, 0.9],
        r: 0.02,
      }),
    );
  }
  k.cylinder(r + 0.12, 0.3, [0, 0.15, 0], '#232b41', { segments: 72, open: true });
  return k;
}

export interface Room {
  /** The static set, drawn in five calls. */
  set: Group;
  plate: Texture;
  /** Paints every picture with lettering again, for a typeface that arrived late. */
  letter(): Work;
}

/**
 * Builds the workshop in small steps. Whatever has to be freed goes to `keep` as soon as it exists,
 * so that nothing is lost if the work is given up halfway.
 */
export function* buildRoom(
  gl: WebGLRenderer,
  keep: <T extends { dispose(): void }>(thing: T) => T,
  rich = true,
): Work<Room> {
  const hard = lampLight(BLOCKERS, false),
    soft = lampLight(BLOCKERS, true);
  const furniture = furnish();
  yield;
  const { walls, floor } = shell();
  const parts = {
    props: keep(yield* furniture.build(hard)),
    walls: keep(yield* walls.build(soft)),
    floor: keep(yield* floor.build(soft)),
    art: keep(yield* paintedFloor().build(soft)),
    plinth: keep(yield* plinth().build(hard)),
  };

  const scale = rich ? 1 : 0.5;
  const atlas = workshopAtlas(gl, scale),
    art = floorArt(gl, FOOTPRINTS, scale),
    brick = brickTexture(gl, scale),
    concrete = concreteTexture(gl, scale),
    plate = plateTexture(gl, scale);
  const paintings = [atlas, art, brick, concrete, plate];
  for (const { texture } of paintings) keep(texture);
  yield;
  for (const painting of paintings) yield* painting.fill();

  const furnished = keep(workshopMaterial(atlas.texture));
  const set = new Group();
  const add = (part: keyof typeof parts, material: typeof furnished, shaded = false) => {
    const mesh = new Mesh(parts[part], material);
    mesh.receiveShadow = shaded;
    set.add(mesh);
  };
  add('props', furnished);
  add('walls', keep(workshopMaterial(brick.texture)));
  add('floor', keep(workshopMaterial(concrete.texture)), true);
  add('art', keep(workshopMaterial(art.texture, true)), true);
  add('plinth', furnished);
  return {
    set,
    plate: plate.texture,
    *letter() {
      yield* atlas.fill();
      yield* art.fill();
    },
  };
}

/** The disc that turns under the vehicle. Its top is y = 0. */
export function Plate({ texture, deck }: { texture: Texture; deck: Deck }) {
  const rich = useQuality() === 'high';
  const bolts = useRef<InstancedMesh>(null);
  const material = useMemo(() => deckMaterial(texture, deck, rich), [texture, deck, rich]);
  useEffect(() => () => material.dispose(), [material]);
  useLayoutEffect(() => {
    const dummy = new Object3D();
    for (let i = 0; i < 24; i++) {
      const a = ((i + 0.5) / 24) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * 3.36, 0.012, Math.sin(a) * 3.36);
      dummy.rotation.y = i;
      dummy.updateMatrix();
      bolts.current?.setMatrixAt(i, dummy.matrix);
    }
  }, []);
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={material} receiveShadow>
        <circleGeometry args={[PLATE_RADIUS, 72]} />
      </mesh>
      <instancedMesh ref={bolts} args={[undefined, undefined, 24]}>
        <cylinderGeometry args={[0.05, 0.055, 0.03, 6]} />
        <meshStandardMaterial color="#c8ccd6" roughness={0.4} metalness={0.3} />
      </instancedMesh>
    </>
  );
}
