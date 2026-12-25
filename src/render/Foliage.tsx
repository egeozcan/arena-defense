import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  type BufferGeometry,
  Color,
  DoubleSide,
  type InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Object3D,
  Vector3,
} from 'three';
import { Random } from '../sim/data';
import { plantShape, sprigTexture, tuftShape, varied, type PlantKind } from './foliage-shapes';
import { useCalm } from './motion';
import { byParcel, useDriven } from './parcels';

export interface Plant {
  kind: PlantKind;
  matrix: Matrix4;
  color: Color;
}

/** Seconds of wind, shared by everything that grows. */
export const wind = { value: 0 };
export function useWind() {
  const calm = useCalm();
  useFrame((_, delta) => {
    if (!calm) wind.value += Math.min(delta, 0.05);
  });
}

const SWAY = /* glsl */ `
  uniform float uWind;
  vec3 windPush(vec3 at, float much) {
    float gust = sin(uWind * 0.7 + at.x * 0.09 + at.z * 0.06) * 0.5 + 0.5;
    float flutter = sin(uWind * 3.1 + at.x * 1.7 + at.y * 2.3 + at.z * 1.3);
    return vec3(0.055 * gust + 0.016 * flutter, 0.011 * flutter, 0.03 * gust - 0.012 * flutter) * much;
  }`;

const materials = new Map<boolean, MeshLambertMaterial>();
function leafMaterial(rich: boolean) {
  let material = materials.get(rich);
  if (material) return material;
  material = new MeshLambertMaterial({
    map: sprigTexture(),
    alphaTest: rich ? 0.42 : 0,
    side: rich ? DoubleSide : 0,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = wind;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nattribute vec4 aLeaf; varying vec4 vLeaf; varying vec3 vRoot;${SWAY}`,
      )
      .replace(
        '#include <project_vertex>',
        `vLeaf = aLeaf;
        #ifdef USE_INSTANCING
          vRoot = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vRoot = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #endif
        transformed += windPush(vRoot, aLeaf.z);
        #include <project_vertex>`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vLeaf; varying vec3 vRoot;')
      .replace(
        '#include <color_fragment>',
        `vec3 lit = vec3(1.0);
        #ifdef USE_COLOR
          lit = vColor.rgb;
        #endif
        float grey = diffuseColor.r;
        // Down in the crown a green turns cool and deep; on top it catches the sun.
        vec3 deep = lit * vec3(0.24, 0.42, 0.5);
        vec3 high = min(lit * vec3(1.3, 1.16, 0.84) + vec3(0.035, 0.03, 0.0), vec3(1.0));
        float sky = clamp(vLeaf.x + (vLeaf.y - 0.5) * 0.12, 0.0, 1.0);
        vec3 leaf = mix(deep, mix(lit, high, smoothstep(0.62, 1.0, sky)), smoothstep(0.02, 0.8, sky));
        leaf *= mix(0.9, 1.36, grey) * mix(0.96, 1.04, fract(vLeaf.y * 7.3));
        // No two trees and no two sprigs are quite the same green.
        float patchy = sin(vRoot.x * 0.61) * sin(vRoot.z * 0.53 + 1.3) * 0.5 + 0.5;
        leaf *= mix(vec3(0.94, 1.0, 1.05), vec3(1.08, 1.0, 0.86), patchy);
        vec3 bark = mix(vec3(0.075, 0.045, 0.03), vec3(0.27, 0.17, 0.105), vLeaf.x)
          * (0.8 + 0.35 * sin(vRoot.x * 31.0 + sin(vRoot.y * 9.0) * 1.7) * sin(vRoot.z * 29.0));
        vec3 blossom = mix(vec3(0.62, 0.26, 0.02), vec3(1.0, 0.68, 0.06), vLeaf.x);
        // Birch bark is chalk, with dark lips across it.
        float lips = smoothstep(0.72, 0.86, sin(vRoot.y * 9.0 + sin(vRoot.x * 3.0 + vRoot.z * 2.0) * 2.0)
          * (0.6 + 0.6 * sin(vRoot.x * 17.0 + vRoot.y * 5.0)));
        vec3 chalk = mix(vec3(0.4, 0.4, 0.42), vec3(0.88, 0.86, 0.78), vLeaf.x) * (1.0 - 0.8 * lips);
        vec3 apple = mix(vec3(0.4, 0.02, 0.03), vec3(0.95, 0.13, 0.07), vLeaf.x);
        vec3 part = mix(bark, blossom, step(1.5, vLeaf.w));
        part = mix(mix(part, chalk, step(2.5, vLeaf.w)), apple, step(3.5, vLeaf.w));
        diffuseColor.rgb = mix(leaf, part, min(vLeaf.w, 1.0));`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        // Both sides of a sprig are lit as the ball it stands for.
        'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;',
      )
      .replace(
        '#include <opaque_fragment>',
        `{
          // Sun through the leaves, seen against the light.
          vec3 sunV = normalize((viewMatrix * vec4(-0.5, 0.78, 0.39, 0.0)).xyz);
          float through = pow(clamp(dot(normalize(vViewPosition), -sunV) * 0.5 + 0.5, 0.0, 1.0), 2.0);
          outgoingLight += diffuseColor.rgb * vec3(0.9, 1.0, 0.35) * through * 0.42 * vLeaf.x * max(0.0, 1.0 - vLeaf.w);
        }
        #include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => `leaf${rich}`;
  materials.set(rich, material);
  return material;
}

const KINDS: PlantKind[] = [
  'broad',
  'round',
  'poplar',
  'birch',
  'apple',
  'pine',
  'bush',
  'corn',
  'cabbage',
  'sunflower',
  'reed',
  'wheat',
];
function Kind({
  kind,
  plants,
  rich,
  shadows,
}: {
  kind: PlantKind;
  plants: Plant[];
  rich: boolean;
  shadows: boolean;
}) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    plants.forEach((plant, i) => {
      ref.current!.setMatrixAt(i, plant.matrix);
      ref.current!.setColorAt(i, plant.color);
    });
    ref.current!.instanceMatrix.needsUpdate = true;
    ref.current!.instanceColor!.needsUpdate = true;
    ref.current!.computeBoundingSphere();
  }, [plants]);
  return (
    <instancedMesh
      ref={ref}
      args={[plantShape(kind, rich), leafMaterial(rich), plants.length]}
      // A field of straws shades itself in its colours; thousands of thin shadows only flicker.
      castShadow={shadows && kind !== 'wheat'}
      receiveShadow={shadows}
      raycast={() => null}
      dispose={null}
    />
  );
}

/** From this many triangles on it pays to plant a kind in parcels. */
const MANY = 9000;
/** Trees and bushes, one draw call for each kind that grows here, or for each parcel of many. */
export function Plants({
  plants,
  rich,
  shadows = true,
}: {
  plants: Plant[];
  rich: boolean;
  shadows?: boolean;
}) {
  const driven = useDriven();
  const sorted = useMemo(
    () =>
      KINDS.flatMap((kind) => {
        const list = plants.filter((plant) => plant.kind === kind);
        if (!list.length) return [];
        const { index, attributes } = plantShape(kind, rich),
          triangles = (index?.count ?? attributes.position.count) / 3;
        const lots =
          driven && triangles * list.length > MANY
            ? byParcel(list, 40, ({ matrix: { elements } }) => [elements[12], elements[14]])
            : [list];
        return lots.map((list) => ({ kind, list }));
      }),
    [plants, rich, driven],
  );
  return sorted.map(({ kind, list }, i) => (
    <Kind
      key={`${kind}${i}${list.length}${rich}`}
      kind={kind}
      plants={list}
      rich={rich}
      shadows={shadows}
    />
  ));
}

export interface Ground {
  /** Red, green and blue of the painted land at a point, 0 to 255, or null off the picture. */
  at(x: number, z: number): [number, number, number] | null;
}

function bladeMaterial() {
  const material = new MeshLambertMaterial({ side: DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = wind;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nattribute float aHigh; varying float vHigh;${SWAY}`,
      )
      .replace(
        '#include <project_vertex>',
        `vHigh = aHigh;
        vec3 root = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        transformed += windPush(root, aHigh * aHigh * 3.4);
        #include <project_vertex>`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vHigh;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // The foot has the tone of the ground it grows from, the tip that of the sun.
        diffuseColor.rgb *= mix(vec3(0.8, 0.88, 0.78), vec3(1.5, 1.46, 0.9), vHigh);`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;',
      );
  };
  return material;
}

/**
 * Tufts of grass wherever the painted land is green, in its own colour. They thin out where the
 * grass does, so roads and trodden edges stay bare without being told.
 */
export function Grass({
  ground,
  area,
  count,
  y,
  close,
}: {
  ground: Ground;
  /** Left, top, right and bottom, in metres. */
  area: [number, number, number, number];
  count: number;
  y: number;
  close: boolean;
}) {
  const material = useMemo(bladeMaterial, []);
  useEffect(() => () => material.dispose(), [material]);
  const [left, top, right, bottom] = area;
  const lots = useMemo(() => {
    const rng = new Random(4711),
      object = new Object3D(),
      tufts: Tuft[] = [];
    for (let i = 0; i < count * 3 && tufts.length < count; i++) {
      const x = left + rng.next() * (right - left),
        z = top + rng.next() * (bottom - top),
        tone = ground.at(x, z);
      const keep = rng.next(),
        scale = rng.next(),
        turn = rng.next();
      if (!tone) continue;
      const [r, g, b] = tone;
      // Greener than it is red: grass. The clearer, the denser.
      const green = (g - Math.max(r, b)) / 40;
      if (green < 0.12 || keep > green + 0.15) continue;
      const clump = Math.sin(x * 0.7 + Math.sin(z * 0.45) * 2) * Math.sin(z * 0.62) * 0.5 + 0.5;
      // From above, only broad tufts are more than a speck.
      const s =
        (0.24 + scale * 0.26 + clump * 0.18) *
        (0.6 + 0.4 * Math.min(1, green)) *
        (close ? 1 : 1.35);
      object.position.set(x, y - 0.02, z);
      object.rotation.set(0, turn * 6.28, 0);
      const wide = close ? 1.25 : 1.7;
      object.scale.set(s * wide, s, s * wide);
      object.updateMatrix();
      tufts.push({
        matrix: object.matrix.clone(),
        color: new Color().setRGB(r / 255, g / 255, b / 255, 'srgb'),
      });
    }
    return byParcel(tufts, 44, ({ matrix: { elements } }) => [elements[12], elements[14]]);
  }, [ground, left, top, right, bottom, count, y, close]);
  return lots.map((tufts, i) => (
    <Tufts
      key={`${i} ${tufts.length}`}
      tufts={tufts}
      shape={tuftShape(close ? 7 : 5, close)}
      material={material}
    />
  ));
}

interface Tuft {
  matrix: Matrix4;
  color: Color;
}
function Tufts({
  tufts,
  shape,
  material,
}: {
  tufts: Tuft[];
  shape: BufferGeometry;
  material: MeshLambertMaterial;
}) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    tufts.forEach(({ matrix, color }, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color);
    });
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [tufts]);
  return (
    <instancedMesh
      ref={ref}
      args={[shape, material, tufts.length]}
      receiveShadow
      raycast={() => null}
      dispose={null}
    />
  );
}

const scale = new Vector3();
export function plantAt(
  kind: PlantKind,
  color: string,
  frame: Matrix4,
  size: number,
  rng: Random,
): Plant {
  return {
    kind,
    matrix: frame.clone().scale(scale.setScalar(size)),
    color: varied(color, rng),
  };
}
