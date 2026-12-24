import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  MeshBasicMaterial,
  MeshLambertMaterial,
  OrthographicCamera,
} from 'three';
import type { Arena } from '../sim/data';
import { BARN } from './barn-dressing';
import type { Builder, Side } from './dressing';
import { floorTexture } from './floor-paint';
import { Plants } from './Foliage';
import { useQuality } from './motion';
import { buildObstacles } from './obstacle-props';
import { PropKit } from './prop-kit';
import { propPaint } from './surface-paint';
import { surfaceTexture } from './textures';
import { YARD } from './yard-dressing';

// Lamps keep their colour in any light, and shine a little above the paint around them.
const lamps = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });

function Built({ build, arena, visible }: { build: Builder; arena: Arena; visible?: boolean }) {
  const rich = useQuality() === 'high';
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
      <mesh
        geometry={made.solid}
        material={propPaint(rich)}
        castShadow
        receiveShadow
        raycast={() => null}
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

function Floor({ arena }: { arena: Arena }) {
  const fine = useQuality() === 'high';
  const material = useMemo(() => {
    const m = new MeshLambertMaterial({ map: floorTexture(arena, fine) });
    const grain = surfaceTexture(arena.kind === 'barn' ? 'soil' : 'concrete');
    // Close to the ground the painting runs out of detail; a fine grain takes over.
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uGrain = { value: grain };
      shader.uniforms.uRepeat = { value: arena.width / 2.6 };
      shader.uniforms.uShape = { value: arena.depth / arena.width };
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform sampler2D uGrain; uniform float uRepeat; uniform float uShape;',
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          diffuseColor.rgb *= 0.72 + 0.31 * texture2D(uGrain, vMapUv * vec2(1.0, uShape) * uRepeat).r;`,
        );
    };
    return m;
  }, [arena.kind, arena.width, arena.depth, fine]);
  useEffect(() => () => material.dispose(), [material]);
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
  };
const STANDING = { barn: standing(BARN.always), yard: standing(YARD.always) };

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
      {grid && <Grid width={arena.width} depth={arena.depth} />}
      <Built build={STANDING[arena.kind]} arena={arena} />
      {(Object.keys(sides) as Side[]).map((side) => (
        <Wall key={`${arena.kind}${side}`} side={side} arena={arena} {...sides[side]!} />
      ))}
    </group>
  );
});
