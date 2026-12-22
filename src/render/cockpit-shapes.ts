import {
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  IcosahedronGeometry,
  Mesh,
  ShaderMaterial,
  TorusGeometry,
  Vector3,
} from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { merge, paint } from './toon-props';
import { rgb } from './sprites';

// Shapes for what flies past the driver. They are seen from a metre or two away, so they are
// round where the ones for the overview may be coarse.

/** An icosphere with shared normals. `lump` presses dents into it. */
export function roundBall(detail: number, lump = 0) {
  const raw = new IcosahedronGeometry(1, detail);
  raw.deleteAttribute('uv');
  raw.deleteAttribute('normal');
  const ball = mergeVertices(raw);
  raw.dispose();
  const at = ball.attributes.position,
    p = new Vector3();
  if (lump)
    for (let i = 0; i < at.count; i++) {
      p.fromBufferAttribute(at, i);
      p.multiplyScalar(
        1 + lump * (Math.sin(p.x * 3.1 + 1) + Math.sin(p.y * 3.7 + 2) + Math.sin(p.z * 3.3)),
      );
      at.setXYZ(i, p.x, p.y, p.z);
    }
  ball.computeVertexNormals();
  return ball;
}

/** A drop, chip or spark: whatever its scale makes of it. */
export const beadGeometry = () => paint(roundBall(1), '#ffffff');

/** Smooth lobes that read as one soft cloud. */
export function cloudGeometry() {
  const lobes = [
    [0, 0, 0, 0.74],
    [0.6, -0.1, 0.18, 0.5],
    [-0.52, -0.08, 0.36, 0.54],
    [-0.14, -0.06, -0.6, 0.5],
    [0.14, 0.46, 0.08, 0.5],
  ];
  return merge(
    lobes.map(([x, y, z, r], i) =>
      paint(
        roundBall(i ? 1 : 2)
          .scale(r, r, r)
          .translate(x, y, z),
        '#ffffff',
      ),
    ),
  );
}

/** One gore of a burst balloon: a curved leaf of rubber with a rolled, wavy edge. */
export function petalGeometry() {
  const at: number[] = [],
    index: number[] = [];
  const [rows, columns] = [10, 8];
  for (let i = 0; i <= rows; i++) {
    const v = i / rows,
      // Broad and round at the crown, narrow where it ran down to the knot.
      width = 0.5 * Math.sin(Math.PI * (0.06 + 0.88 * v)) ** 0.62 * (1.1 - 0.5 * v),
      bend = (v - 0.3) * 1.35;
    for (let j = 0; j <= columns; j++) {
      const u = (j / columns) * 2 - 1;
      // The free edge curls and ripples.
      const lip = u * u * u * u * 0.1 * Math.sin(v * 9 + u * 2);
      at.push(
        u * width,
        Math.sin(bend) * 0.9,
        Math.cos(bend) * 0.9 - 0.9 - u * u * width * 0.55 + lip,
      );
    }
  }
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < columns; j++) {
      const a = i * (columns + 1) + j,
        b = a + columns + 1;
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  const petal = new BufferGeometry();
  petal.setAttribute('position', new Float32BufferAttribute(at, 3));
  petal.setIndex(index);
  petal.computeVertexNormals();
  return paint(petal, '#ffffff');
}

export function coinGeometry() {
  return merge([
    paint(new CylinderGeometry(0.94, 0.94, 0.18, 24).rotateX(Math.PI / 2), '#ffbe35'),
    paint(new TorusGeometry(0.9, 0.12, 8, 28), '#ffd25c'),
    paint(new CylinderGeometry(0.56, 0.56, 0.27, 5).rotateX(Math.PI / 2), '#fff0a6'),
  ]);
}

const LAYERS = [1, 0.68, 0.36];
/** Nested cones along z, from the nozzle at 0 to the reach at 1. */
function coneGeometry() {
  const parts = LAYERS.map((spread, layer) => {
    const cone = new CylinderGeometry(1, 0, 1, 40, 14, true)
      .rotateX(Math.PI / 2)
      .translate(0, 0, 0.5);
    const at = cone.attributes.position,
      info: number[] = [];
    for (let i = 0; i < at.count; i++) {
      const z = at.getZ(i),
        // Narrow at first, then opening like a trumpet.
        r = spread * (0.045 + 0.955 * z ** 1.25);
      const a = Math.atan2(at.getY(i), at.getX(i));
      if (z > 0.0001) at.setXY(i, Math.cos(a) * r, Math.sin(a) * r);
      info.push(cone.attributes.uv.getX(i), z, layer);
    }
    cone.deleteAttribute('uv');
    cone.deleteAttribute('normal');
    cone.setAttribute('aInfo', new Float32BufferAttribute(info, 3));
    return cone;
  });
  const all = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return all;
}

/**
 * The stream of a sprayer or a blower: water leaves in drawn-out dashes, air in ribbons that
 * wind around the line of aim.
 */
export class Jet {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  constructor(air: boolean, hue: string, light: string) {
    this.mesh = new Mesh(
      coneGeometry(),
      new ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uHead: { value: 0 },
          uTail: { value: 0 },
          uPower: { value: 1 },
          uHue: { value: new Vector3(...rgb(hue)) },
          uLight: { value: new Vector3(...rgb(light)) },
        },
        defines: air ? { AIR: '' } : {},
        vertexShader: /* glsl */ `
          attribute vec3 aInfo;
          varying vec3 vInfo;
          varying float vNear;
          void main() {
            vInfo = aInfo;
            vec4 view = modelViewMatrix * vec4(position, 1.0);
            vNear = smoothstep(0.5, 1.5, -view.z);
            gl_Position = projectionMatrix * view;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uTime, uHead, uTail, uPower;
          uniform vec3 uHue, uLight;
          varying vec3 vInfo;
          varying float vNear;
          float hash(float n) { return fract(sin(n * 91.7) * 4375.5); }
          void main() {
            float z = vInfo.y, layer = vInfo.z;
            float around = vInfo.x;
            // Only as far as the stream has come, and only from where it was cut off.
            float here = smoothstep(uHead, uHead - 0.12, z) * smoothstep(uTail - 0.02, uTail + 0.1, z);
            float ends = smoothstep(0.0, 0.05, z) * (1.0 - smoothstep(0.62, 1.0, z));
            float a; vec3 color;
            #ifdef AIR
              float turn = around * 2.0 + layer * 0.31 + z * (1.5 + layer * 0.5) - uTime * (1.3 + layer * 0.35);
              float band = abs(fract(turn) - 0.5);
              float width = 0.055 + 0.1 * z * (1.0 - z);
              float along = 0.55 + 0.45 * sin((z * 9.0 - uTime * 11.0) + layer * 2.0);
              a = smoothstep(width, width * 0.55, band) * (0.5 + 0.5 * along);
              color = mix(uHue, uLight, 0.45 + 0.55 * smoothstep(width, 0.0, band));
              a += 0.07;
            #else
              float cells = 17.0 - layer * 5.0;
              float cell = floor(around * cells), h = hash(cell + layer * 31.0);
              float across = abs(fract(around * cells) - 0.5) * 2.0;
              float run = fract(z * (1.5 + h) - uTime * (3.4 + h * 1.6) + h * 7.0);
              // A dash with a blunt head and a drawn-out tail.
              float body = smoothstep(0.02, 0.6, run) * (1.0 - smoothstep(0.86, 0.94, run));
              float slim = (0.25 + 0.5 * h) * (0.3 + 0.7 * run);
              float dash = smoothstep(slim, slim - 0.2, across) * body;
              a = 0.24 * (1.0 - z * 0.6) + dash * 0.8;
              color = mix(uHue, uLight, clamp(dash * 0.75 + (1.0 - z) * 0.3, 0.0, 1.0));
            #endif
            a *= here * ends * uPower * vNear;
            if (a < 0.004) discard;
            gl_FragColor = vec4(color, a);
          }`,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        toneMapped: false,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.raycast = () => {};
    this.mesh.visible = false;
  }
  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
