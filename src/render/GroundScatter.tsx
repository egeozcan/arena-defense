import { useEffect, useMemo } from 'react';
import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  DodecahedronGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  MeshStandardMaterial,
} from 'three';
import type { Arena } from '../sim/data';
import { floorPainting } from './floor-paint';
import { FLATS, raisedHead, type raisedUniforms } from './raised-ground';

// What lies on the ground right in front of the wheels. Every square of the floor has a stone or a
// straw of its own, but only those near the driver are ever drawn.

interface Sort {
  geometry: () => BufferGeometry;
  /** Side of a square in metres, and squares along the side of the window that is drawn. */
  square: number;
  across: number;
  size: [small: number, large: number];
  colors: Record<Arena['kind'], [string, string]>;
  /** GLSL: the share of squares with something in them, from the red and green of the matter map. */
  share: Record<Arena['kind'], string>;
  flat: string;
}
const SORTS: Sort[] = [
  {
    geometry: () => new DodecahedronGeometry(1, 0),
    square: 0.34,
    across: 46,
    size: [0.012, 0.075],
    colors: { barn: ['#8c6040', '#c0a07c'], yard: ['#77787a', '#b9b2a0'] },
    share: { barn: '0.42 + 0.3 * m.r', yard: '0.1 + 0.9 * m.r' },
    flat: 'vec3(1.0, 0.66, 0.82)',
  },
  {
    geometry: () => new CylinderGeometry(0.032, 0.026, 2, 4, 2).rotateZ(Math.PI / 2),
    square: 0.42,
    across: 34,
    size: [0.07, 0.2],
    colors: { barn: ['#b98a34', '#f0d584'], yard: ['#8a7a56', '#c2b184'] },
    share: { barn: '0.1 + 0.9 * m.g', yard: '0.05' },
    flat: 'vec3(1.0)',
  },
];

function scatterGeometry({ geometry, across }: Sort) {
  const one = geometry(),
    g = new InstancedBufferGeometry();
  g.index = one.index;
  g.setAttribute('position', one.attributes.position);
  g.setAttribute('normal', one.attributes.normal);
  const slots = new Float32Array(across * across * 2);
  for (let i = 0; i < across * across; i++)
    slots.set([(i % across) - across / 2, Math.floor(i / across) - across / 2], i * 2);
  g.setAttribute('aSlot', new InstancedBufferAttribute(slots, 2));
  g.instanceCount = across * across;
  return g;
}

function scatterMaterial(arena: Arena, sort: Sort, raised: ReturnType<typeof raisedUniforms>) {
  const material = new MeshStandardMaterial({ roughness: 0.94 }),
    { relief, matter, size } = floorPainting(arena, true),
    [dark, pale] = sort.colors[arena.kind].map((hue) => new Color(hue));
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, raised, {
      uLay: { value: relief },
      uMatter: { value: matter },
      uSize: { value: size },
      uDark: { value: dark },
      uPale: { value: pale },
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        ${raisedHead}
        attribute vec2 aSlot;
        uniform sampler2D uMatter;
        uniform vec3 uDark;
        uniform vec3 uPale;
        varying vec3 vTone;
        float lot(vec2 p) {
          vec3 q = fract(vec3(p.xyx) * 0.1031);
          q += dot(q, q.yzx + 33.33);
          return fract((q.x + q.y) * q.z);
        }
        mat3 lie;
        vec3 lieAt;`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `vec2 slot = aSlot + floor(uMiddle / ${sort.square.toFixed(2)});
        vec2 spot = (slot + vec2(lot(slot + 0.5), lot(slot + 71.5))) * ${sort.square.toFixed(2)};
        vec2 rim = abs(spot - uMiddle) / ${((sort.square * sort.across) / 2).toFixed(2)};
        vec3 m = textureLod(uMatter, vec2(spot.x / uSize.x, 1.0 - spot.y / uSize.y), 0.0).rgb;
        float share = (${sort.share[arena.kind]}) * (1.0 - m.b);
        float luck = lot(slot + 137.5), turn = lot(slot + 211.5) * 6.2832;
        // It shrinks into the ground at the edge of the window, and nothing lies on what is level.
        float big = mix(${sort.size[0].toFixed(3)}, ${sort.size[1].toFixed(3)}, pow(luck, 5.0) * 0.8 + 0.2 * luck)
          * step(lot(slot + 307.5), share) * (1.0 - smoothstep(0.75, 0.98, max(rim.x, rim.y)))
          * step(0.0, min(spot.x, spot.y)) * step(0.0, min(uSize.x - spot.x, uSize.y - spot.y));
        float ground = raisedAt(spot, 0.07), lean = (lot(slot + 401.5) - 0.5) * 0.24;
        for (int i = 0; i < ${FLATS}; i++)
          big *= step(0.01, length(max(abs(spot - uFlats[i].xy) - uFlats[i].zw, 0.0)));
        lie = mat3(cos(turn), 0.0, -sin(turn), 0.0, 1.0, 0.0, sin(turn), 0.0, cos(turn))
          * mat3(cos(lean), sin(lean), 0.0, -sin(lean), cos(lean), 0.0, 0.0, 0.0, 1.0);
        vec3 shape = ${sort.flat};
        lieAt = lie * (position * shape * big) + vec3(spot.x, ground + big * ${sort.flat === 'vec3(1.0)' ? '0.06' : '0.3'}, spot.y);
        vec3 objectNormal = lie * normalize(normal / shape);
        // Dark where it touches the ground.
        vTone = mix(uDark, uPale, lot(slot + 503.5)) * mix(0.42, 1.12, smoothstep(-0.7, 0.5, position.y));`,
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = lieAt;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTone;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vTone;');
  };
  material.customProgramCacheKey = () => `scatter${arena.kind}${sort.square}`;
  return material;
}

/** Pebbles, clods and straws on the raised floor. `raised` tells where the driver is. */
export function GroundScatter({
  arena,
  raised,
}: {
  arena: Arena;
  raised: ReturnType<typeof raisedUniforms>;
}) {
  const layers = useMemo(
    () =>
      SORTS.map((sort) => ({
        geometry: scatterGeometry(sort),
        material: scatterMaterial(arena, sort, raised),
      })),
    [arena, raised],
  );
  useEffect(
    () => () => {
      for (const { geometry, material } of layers) {
        geometry.dispose();
        material.dispose();
      }
    },
    [layers],
  );
  return layers.map(({ geometry, material }, i) => (
    <mesh
      key={i}
      geometry={geometry}
      material={material}
      frustumCulled={false}
      receiveShadow
      raycast={() => null}
    />
  ));
}
