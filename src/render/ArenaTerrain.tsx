import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  MeshBasicMaterial,
  OrthographicCamera,
  Vector3,
} from 'three';
import type { Arena } from '../sim/data';
import { BARN } from './barn-dressing';
import type { Builder, Side } from './dressing';
import { floorPainting, type Puddle, PUDDLES } from './floor-paint';
import { groundMaterial } from './ground-material';
import { GroundScatter } from './GroundScatter';
import { Plants } from './Foliage';
import { litter } from './litter';
import { useQuality } from './motion';
import { buildObstacles } from './obstacle-props';
import { Parcels, slices, useDriven } from './parcels';
import { type PoolPlace, Pools } from './Pools';
import { PropKit } from './prop-kit';
import { groundNet, raisedUniforms } from './raised-ground';
import { propPaint } from './surface-paint';
import { YARD } from './yard-dressing';

// Lamps keep their colour in any light, and shine a little above the paint around them.
const lamps = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });

function Built({ build, arena, visible }: { build: Builder; arena: Arena; visible?: boolean }) {
  const rich = useQuality() === 'high',
    driven = useDriven();
  const made = useMemo(() => {
    const solid = new PropKit(),
      glow = new PropKit(5);
    build({ solid, glow, arena, rich });
    return {
      solid: solid.build(),
      glow: glow.empty ? null : glow.build(),
      plants: solid.plants,
    };
  }, [build, arena, rich]);
  useEffect(
    () => () => {
      made.solid.dispose();
      made.glow?.dispose();
    },
    [made],
  );
  return (
    <group visible={visible}>
      <Parcels
        geometry={made.solid}
        // From above nearly all of it is seen at once.
        side={driven ? 24 : 1000}
        material={propPaint(rich)}
        castShadow
        receiveShadow
      />
      {made.glow && <mesh geometry={made.glow} material={lamps} raycast={() => null} />}
      <Plants plants={made.plants} rich={rich} />
    </group>
  );
}

const TOWARD: Record<Side, [number, number]> = {
  north: [0, -1],
  south: [0, 1],
  west: [-1, 0],
  east: [1, 0],
};
/**
 * One wall of the arena. Seen from above, the walls nearest the camera are cut
 * down, as in a doll's house, so they never hide the floor or the balloons.
 */
function Wall({
  side,
  arena,
  tall,
  low,
}: {
  side: Side;
  arena: Arena;
  tall: Builder;
  low: Builder;
}) {
  const full = useRef<Group>(null),
    cut = useRef<Group>(null);
  useFrame(({ camera }) => {
    if (!full.current || !cut.current) return;
    const [x, z] = TOWARD[side];
    const near =
      (camera as OrthographicCamera).isOrthographicCamera &&
      camera.position.x * x + camera.position.z * z > 0;
    full.current.visible = !near;
    cut.current.visible = near;
  });
  return (
    <>
      <group ref={full}>
        <Built build={tall} arena={arena} />
      </group>
      <group ref={cut} visible={false}>
        <Built build={low} arena={arena} />
      </group>
    </>
  );
}

/** Cell lines for placing vehicles, in one draw call. */
function Grid({ width, depth }: { width: number; depth: number }) {
  const lines = useMemo(() => {
    const at: number[] = [];
    for (let x = 0; x <= width; x++) at.push(x, 0, 0, x, 0, depth);
    for (let z = 0; z <= depth; z++) at.push(0, 0, z, width, 0, z);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(at, 3));
    return geometry;
  }, [width, depth]);
  useEffect(() => () => lines.dispose(), [lines]);
  return (
    <lineSegments geometry={lines} position={[0, 0.035, 0]} raycast={() => null}>
      <lineBasicMaterial color="#fff3d6" transparent opacity={0.34} depthWrite={false} />
    </lineSegments>
  );
}

/** The same floor for whoever stands on it: its ruts are deep, and their rims stand up. */
function RaisedFloor({ arena }: { arena: Arena }) {
  const ref = useRef<Group>(null),
    eye = useMemo(() => new Vector3(), []),
    look = useMemo(() => new Vector3(), []);
  const nets = useMemo(() => {
    const far = groundNet(true);
    // The eye is up to three metres off the middle, and the far nets begin after four.
    return { near: groundNet(false), far, ahead: slices(far, 0.72) };
  }, []);
  const { material, uniforms } = useMemo(() => {
    const uniforms = raisedUniforms(arena);
    const material = groundMaterial({
      ...floorPainting(arena, true),
      bed: arena.kind === 'barn' ? 'earth' : 'concrete',
      rich: true,
      raised: uniforms,
    });
    return { material, uniforms };
  }, [arena]);
  useEffect(
    () => () => {
      nets.near.dispose();
      nets.far.dispose();
    },
    [nets],
  );
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ camera }) => {
    if (!ref.current) return;
    // Little of it is needed behind the driver, so most of the fine part lies ahead.
    camera.getWorldDirection(look).setY(0).normalize().multiplyScalar(2.6);
    ref.current.worldToLocal(camera.getWorldPosition(eye).add(look));
    uniforms.uMiddle.value.set(eye.x, eye.z);
  });
  return (
    <group ref={ref} position={[0, 0.012, 0]}>
      {[nets.near, nets.far].map((net, i) => (
        <mesh
          key={i}
          geometry={net}
          material={material}
          onBeforeRender={i ? nets.ahead : undefined}
          frustumCulled={false}
          receiveShadow
          raycast={() => null}
        />
      ))}
      <GroundScatter arena={arena} raised={uniforms} />
    </group>
  );
}

function Floor({ arena }: { arena: Arena }) {
  const fine = useQuality() === 'high',
    driven = useDriven();
  const material = useMemo(
    () =>
      groundMaterial({
        ...floorPainting(arena, fine),
        bed: arena.kind === 'barn' ? 'earth' : 'concrete',
        rich: fine,
      }),
    [arena.kind, arena.width, arena.depth, fine],
  );
  useEffect(() => () => material.dispose(), [material]);
  if (driven && fine) return <RaisedFloor arena={arena} />;
  return (
    <mesh
      position={[arena.width / 2, 0.012, arena.depth / 2]}
      rotation={[-Math.PI / 2, 0, 0]}
      material={material}
      receiveShadow
      raycast={() => null}
    >
      <planeGeometry args={[arena.width, arena.depth]} />
    </mesh>
  );
}

// One geometry for all that never leaves the picture.
const standing =
  (always: Builder): Builder =>
  (site) => {
    always(site);
    buildObstacles(site.solid, site.arena);
    litter(site.solid, site.arena, site.rich);
  };
const STANDING = { barn: standing(BARN.always), yard: standing(YARD.always) };

const pools = (puddles: Puddle[]) =>
  puddles.map(([x, z, rx, rz]): PoolPlace => ({ x, z, w: rx * 2, d: rz * 2 }));
const STANDING_RAIN = { barn: pools(PUDDLES.barn), yard: pools(PUDDLES.yard) };

/** Floor, edge, walls, gates and everything that stands around an arena. */
export const ArenaTerrain = memo(function ArenaTerrain({
  arena,
  grid,
}: {
  arena: Arena;
  grid: boolean;
}) {
  const { sides } = arena.kind === 'barn' ? BARN : YARD;
  return (
    <group>
      <Floor arena={arena} />
      <Pools kind="rain" places={STANDING_RAIN[arena.kind]} y={0.02} />
      {grid && <Grid width={arena.width} depth={arena.depth} />}
      <Built build={STANDING[arena.kind]} arena={arena} />
      {(Object.keys(sides) as Side[]).map((side) => (
        <Wall key={`${arena.kind}${side}`} side={side} arena={arena} {...sides[side]!} />
      ))}
    </group>
  );
});
