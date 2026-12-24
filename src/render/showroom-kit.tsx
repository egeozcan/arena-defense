import {
  Box3,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  LatheGeometry,
  Matrix4,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  Euler,
  Shape,
  Sphere,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type Texture,
} from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Vec } from './vehicle-parts';
import { vehicleReflections } from './vehicle-finishes';
import { region, type Region } from './showroom-atlas';

/** Roughness, metalness and glow of a part. */
export type Finish = readonly [number, number, number];
export const MATTE: Finish = [0.86, 0, 0];
export const ENAMEL: Finish = [0.42, 0.05, 0];
export const STEEL: Finish = [0.36, 0.65, 0];
export const RUBBER: Finish = [0.78, 0, 0];

export interface PartOptions {
  rot?: Vec;
  finish?: Finish;
  tex?: Region;
  /** Bevel radius of a box. Zero gives a plain box for tiny parts. */
  r?: number;
}

// Corner signs along the two other axes, and the texture directions, for the
// faces +x, -x, +y, -y, +z, -z.
const FACES = [0, 1, 2].flatMap((axis) => [1, -1].map((sign) => ({ axis, sign })));
const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];
const across = (axis: number) => [(axis + 1) % 3, (axis + 2) % 3];
const boxCorners = FACES.flatMap(({ axis, sign }) =>
  CORNERS.map(([a, b]) => {
    const signs = [0, 0, 0];
    const [u, v] = across(axis);
    signs[axis] = sign;
    signs[u] = a;
    signs[v] = b;
    return { axis, signs };
  }),
);
const boxIndex = (() => {
  const index: number[] = [];
  const add = (...ids: number[]) => {
    // Unit cube with a wide bevel: enough to tell which way a triangle faces.
    const [a, b, c] = ids.map((id) => {
      const { axis, signs } = boxCorners[id];
      return new Vector3(...signs.map((s, i) => (i === axis ? s : s * 0.6)));
    });
    const facing = b.clone().sub(a).cross(c.clone().sub(a)).dot(a.clone().add(b).add(c));
    index.push(...(facing > 0 ? ids : [ids[0], ids[2], ids[1]]));
  };
  const at = (axis: number, signs: number[]) =>
    boxCorners.findIndex((c) => c.axis === axis && c.signs.every((s, i) => s === signs[i]));
  for (let face = 0; face < 6; face++) {
    const i = face * 4;
    add(i, i + 1, i + 2);
    add(i, i + 2, i + 3);
  }
  for (let along = 0; along < 3; along++) {
    const [u, v] = across(along);
    for (const [a, b] of CORNERS) {
      const low = [0, 0, 0];
      low[u] = a;
      low[v] = b;
      const high = [...low];
      low[along] = -1;
      high[along] = 1;
      add(at(u, low), at(u, high), at(v, high));
      add(at(u, low), at(v, high), at(v, low));
    }
  }
  for (const x of [-1, 1])
    for (const y of [-1, 1])
      for (const z of [-1, 1]) add(...[0, 1, 2].map((a) => at(a, [x, y, z])));
  return index;
})();

/** The arrays of one primitive, ready to be copied into place any number of times. */
interface Template {
  position: ArrayLike<number>;
  normal: ArrayLike<number>;
  uv: ArrayLike<number>;
  index: ArrayLike<number> | null;
}

function template(geometry: BufferGeometry): Template {
  const { position, normal, uv } = geometry.attributes;
  return {
    position: position.array,
    normal: normal.array,
    uv: uv.array,
    index: geometry.index?.array ?? null,
  };
}

/**
 * A box with softened edges from only 24 vertices: the bevels share the flat
 * faces' vertices, so shading rolls smoothly around every edge.
 */
function bevelledBox(size: Vec, radius: number): Template {
  const position = new Float32Array(72),
    normal = new Float32Array(72),
    uv = new Float32Array(48);
  boxCorners.forEach(({ axis, signs }, i) => {
    for (let k = 0; k < 3; k++)
      position[i * 3 + k] = signs[k] * (size[k] / 2 - (k === axis ? 0 : radius));
    normal[i * 3 + axis] = signs[axis];
    const [x, y, z] = signs;
    uv[i * 2] = 0.5 + 0.5 * (axis === 0 ? -z * x : axis === 1 ? x : x * z);
    uv[i * 2 + 1] = 0.5 + 0.5 * (axis === 1 ? -z * y : y);
  });
  return { position, normal, uv, index: boxIndex };
}

function cutTemplate(outline: Shape, depth: number, bevel: number): Template {
  const solid = new ExtrudeGeometry(outline, {
    depth: Math.max(0.001, depth - bevel * 2),
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
    curveSegments: 5,
  });
  // Share the vertices, which quarters the work of baking light into them.
  solid.deleteAttribute('uv');
  const geometry = mergeVertices(solid, 1e-4);
  geometry.translate(0, 0, bevel);
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const p = geometry.attributes.position,
    uv = new BufferAttribute(new Float32Array(p.count * 2), 2);
  geometry.setAttribute('uv', uv);
  for (let i = 0; i < p.count; i++)
    uv.setXY(i, (p.getX(i) - min.x) / (max.x - min.x), (p.getY(i) - min.y) / (max.y - min.y));
  return template(geometry);
}

/** Primitives by their measurements. Bolts, bulbs and tyres repeat dozens of times. */
class Templates {
  private known = new Map<string, Template>();
  private cuts = new Map<Shape, Map<string, Template>>();
  get(key: string, make: () => BufferGeometry) {
    let found = this.known.get(key);
    if (!found) this.known.set(key, (found = template(make())));
    return found;
  }
  cut(outline: Shape, depth: number, bevel: number) {
    let sizes = this.cuts.get(outline);
    if (!sizes) this.cuts.set(outline, (sizes = new Map()));
    const key = `${depth},${bevel}`;
    let found = sizes.get(key);
    if (!found) sizes.set(key, (found = cutTemplate(outline, depth, bevel)));
    return found;
  }
}

/** Number arrays that grow like a list and end up on the graphics card as they are. */
class Buffers {
  position = new Float32Array(3 * 1024);
  normal = new Float32Array(3 * 1024);
  uv = new Float32Array(2 * 1024);
  color = new Float32Array(3 * 1024);
  surface = new Float32Array(3 * 1024);
  index = new Uint32Array(6 * 1024);
  vertices = 0;
  indices = 0;
  /** Makes room for that many more vertices and indices. */
  reserve(vertices: number, indices: number) {
    const count = this.vertices + vertices;
    if (count * 3 > this.position.length) {
      const room = Math.max(count, (this.position.length / 3) * 2);
      const grown = (old: Float32Array, size: number) => {
        const next = new Float32Array(room * size);
        next.set(old);
        return next;
      };
      this.position = grown(this.position, 3);
      this.normal = grown(this.normal, 3);
      this.uv = grown(this.uv, 2);
      this.color = grown(this.color, 3);
      this.surface = grown(this.surface, 3);
    }
    if (this.indices + indices > this.index.length) {
      const next = new Uint32Array(Math.max(this.indices + indices, this.index.length * 2));
      next.set(this.index);
      this.index = next;
    }
  }
}

const UNIT = new Vector3(1, 1, 1);
const tints = new Map<string, Color>();
const tintOf = (color: string) => {
  let tint = tints.get(color);
  if (!tint) tints.set(color, (tint = new Color(color)));
  return tint;
};

/**
 * Collects primitive shapes into one mesh. Colour, finish, atlas position and
 * baked light all live in vertex attributes, so the furnished workshop is a
 * single draw call however many bolts it holds.
 *
 * The calls only note what to build, which is quick. `build` does the work, one
 * shape at a time, so that it can be spread over many frames.
 */
export class Kit {
  private jobs: ((out: Buffers, shapes: Templates) => void)[] = [];
  private matrix = new Matrix4();
  private stack: Matrix4[] = [];

  at(position: Vec, rotation: Vec | number, build: () => void, scale = 1) {
    this.stack.push(this.matrix.clone());
    const euler = Array.isArray(rotation) ? new Euler(...rotation) : new Euler(0, rotation, 0);
    this.matrix.multiply(
      new Matrix4().compose(
        new Vector3(...position),
        new Quaternion().setFromEuler(euler),
        new Vector3(scale, scale, scale),
      ),
    );
    build();
    this.matrix = this.stack.pop()!;
  }

  private add(
    shape: (shapes: Templates) => Template,
    position: Vec,
    color: string,
    { rot = [0, 0, 0], finish = ENAMEL, tex = region('enamel') }: PartOptions = {},
  ) {
    const placed = new Matrix4()
      .compose(new Vector3(...position), new Quaternion().setFromEuler(new Euler(...rot)), UNIT)
      .premultiply(this.matrix);
    this.jobs.push((out, shapes) => {
      const source = shape(shapes);
      const count = source.position.length / 3;
      const { index } = source;
      out.reserve(count, index?.length ?? count);
      const first = out.vertices;
      const m = placed.elements;
      const tint = tintOf(color);
      const [u0, v0, u1, v1] = tex;
      const { position: p, normal: n, uv } = source;
      for (let i = 0; i < count; i++) {
        const a = i * 3,
          b = i * 2,
          to = (first + i) * 3;
        const x = p[a],
          y = p[a + 1],
          z = p[a + 2];
        out.position[to] = m[0] * x + m[4] * y + m[8] * z + m[12];
        out.position[to + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
        out.position[to + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
        // Turns and even scales only, so the normal turns with the shape.
        const nx = m[0] * n[a] + m[4] * n[a + 1] + m[8] * n[a + 2],
          ny = m[1] * n[a] + m[5] * n[a + 1] + m[9] * n[a + 2],
          nz = m[2] * n[a] + m[6] * n[a + 1] + m[10] * n[a + 2];
        const length = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        out.normal[to] = nx / length;
        out.normal[to + 1] = ny / length;
        out.normal[to + 2] = nz / length;
        const u = uv[b],
          v = uv[b + 1];
        out.uv[(first + i) * 2] = u0 + (u1 - u0) * (u < 0 ? 0 : u > 1 ? 1 : u);
        out.uv[(first + i) * 2 + 1] = v0 + (v1 - v0) * (v < 0 ? 0 : v > 1 ? 1 : v);
        out.color[to] = tint.r;
        out.color[to + 1] = tint.g;
        out.color[to + 2] = tint.b;
        out.surface[to] = finish[0];
        out.surface[to + 1] = finish[1];
        out.surface[to + 2] = finish[2];
      }
      if (index)
        for (let i = 0; i < index.length; i++) out.index[out.indices + i] = first + index[i];
      else for (let i = 0; i < count; i++) out.index[out.indices + i] = first + i;
      out.vertices += count;
      out.indices += index?.length ?? count;
    });
  }

  box(size: Vec, position: Vec, color: string, options: PartOptions = {}) {
    const radius = options.r ?? Math.min(0.05, Math.min(...size) * 0.24);
    this.add(
      (shapes) =>
        radius > 0
          ? bevelledBox(size, radius)
          : shapes.get(`box ${size}`, () => new BoxGeometry(...size)),
      position,
      color,
      options,
    );
  }
  /** A plank with its grain along the longest of x and y. */
  plank(size: Vec, position: Vec, color: string, options: PartOptions = {}) {
    const [x, y, z] = size;
    const wood = { finish: MATTE, tex: region('wood'), ...options };
    if (y <= x) return this.box(size, position, color, wood);
    const [rx, ry, rz] = options.rot ?? [0, 0, 0];
    this.box([y, x, z], position, color, { ...wood, rot: [rx, ry, rz + Math.PI / 2] });
  }
  cylinder(
    radius: number | [number, number],
    height: number,
    position: Vec,
    color: string,
    {
      segments = 16,
      open = false,
      ...options
    }: PartOptions & { segments?: number; open?: boolean } = {},
  ) {
    const [top, bottom] = Array.isArray(radius) ? radius : [radius, radius];
    this.add(
      (shapes) =>
        shapes.get(
          `cylinder ${[top, bottom, height, segments, open]}`,
          () => new CylinderGeometry(top, bottom, height, segments, 1, open),
        ),
      position,
      color,
      options,
    );
  }
  /** A turned shape from pairs of radius and height, bottom to top. */
  lathe(
    profile: [number, number][],
    position: Vec,
    color: string,
    { segments = 20, ...options }: PartOptions & { segments?: number } = {},
  ) {
    this.add(
      (shapes) =>
        shapes.get(
          `lathe ${profile} ${segments}`,
          () =>
            new LatheGeometry(
              profile.map(([r, y]) => new Vector2(r, y)),
              segments,
            ),
        ),
      position,
      color,
      options,
    );
  }
  sphere(radius: number, position: Vec, color: string, options: PartOptions = {}) {
    this.add(
      (shapes) => shapes.get(`sphere ${radius}`, () => new SphereGeometry(radius, 14, 10)),
      position,
      color,
      options,
    );
  }
  torus(
    radius: number,
    tube: number,
    position: Vec,
    color: string,
    {
      arc = Math.PI * 2,
      segments = 24,
      ...options
    }: PartOptions & { arc?: number; segments?: number } = {},
  ) {
    this.add(
      (shapes) =>
        shapes.get(
          `torus ${[radius, tube, segments, arc]}`,
          () => new TorusGeometry(radius, tube, 8, segments, arc),
        ),
      position,
      color,
      options,
    );
  }
  tube(points: Vec[], radius: number, color: string, options: PartOptions = {}, segments = 0) {
    this.add(
      () => {
        const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
        return template(new TubeGeometry(curve, segments || points.length * 7, radius, 7));
      },
      [0, 0, 0],
      color,
      options,
    );
  }
  /** A flat outline cut from bevelled stock, face towards +z. Reuse `outline` for equal parts. */
  cut(
    outline: Shape,
    depth: number,
    position: Vec,
    color: string,
    { bevel = 0.012, ...options }: PartOptions & { bevel?: number } = {},
  ) {
    this.add((shapes) => shapes.cut(outline, depth, bevel), position, color, options);
  }
  /** A picture from the atlas on a flat card. */
  card(width: number, height: number, position: Vec, tex: Region, options: PartOptions = {}) {
    this.add(
      (shapes) => shapes.get(`card ${width},${height}`, () => new PlaneGeometry(width, height)),
      position,
      '#ffffff',
      { finish: MATTE, ...options, tex },
    );
  }

  /** A finely divided wall or floor that can hold smooth baked light. */
  sheet(
    origin: Vec,
    along: Vec,
    up: Vec,
    [width, height]: [number, number],
    step: number,
    tile: [number, number],
    color: string,
    finish: Finish = MATTE,
  ) {
    const a = new Vector3(...along),
      b = new Vector3(...up);
    const n = new Vector3().crossVectors(a, b);
    const columns = Math.ceil(width / step),
      rows = Math.ceil(height / step);
    this.jobs.push((out) => {
      const tint = tintOf(color);
      const first = out.vertices;
      out.reserve((rows + 1) * (columns + 1), rows * columns * 6);
      for (let row = 0; row <= rows; row++)
        for (let column = 0; column <= columns; column++) {
          const x = (column / columns) * width,
            y = (row / rows) * height;
          const i = out.vertices++;
          out.position[i * 3] = origin[0] + a.x * x + b.x * y;
          out.position[i * 3 + 1] = origin[1] + a.y * x + b.y * y;
          out.position[i * 3 + 2] = origin[2] + a.z * x + b.z * y;
          out.normal[i * 3] = n.x;
          out.normal[i * 3 + 1] = n.y;
          out.normal[i * 3 + 2] = n.z;
          out.uv[i * 2] = x / tile[0];
          out.uv[i * 2 + 1] = y / tile[1];
          out.color[i * 3] = tint.r;
          out.color[i * 3 + 1] = tint.g;
          out.color[i * 3 + 2] = tint.b;
          out.surface[i * 3] = finish[0];
          out.surface[i * 3 + 1] = finish[1];
          out.surface[i * 3 + 2] = finish[2];
          if (row < rows && column < columns) {
            const j = first + row * (columns + 1) + column;
            out.index[out.indices++] = j;
            out.index[out.indices++] = j + 1;
            out.index[out.indices++] = j + columns + 2;
            out.index[out.indices++] = j;
            out.index[out.indices++] = j + columns + 2;
            out.index[out.indices++] = j + columns + 1;
          }
        }
    });
  }

  /** Shapes everything and bakes the light. Yields often; the last value is the geometry. */
  *build(light: BakeLight): Generator<undefined, BufferGeometry> {
    const out = new Buffers();
    const shapes = new Templates();
    for (const job of this.jobs) {
      job(out, shapes);
      yield;
    }
    this.jobs = [];
    const { vertices } = out;
    const geometry = new BufferGeometry();
    for (const name of ['position', 'normal', 'color', 'surface', 'uv'] as const) {
      const width = name === 'uv' ? 2 : 3;
      geometry.setAttribute(name, new BufferAttribute(out[name].slice(0, vertices * width), width));
      yield;
    }
    geometry.setIndex(new BufferAttribute(out.index.slice(0, out.indices), 1));
    yield;
    const position = geometry.attributes.position.array as Float32Array,
      normal = geometry.attributes.normal.array as Float32Array;
    const bake = new Float32Array(vertices * 3);
    const box = new Box3(),
      point = new Vector3();
    for (let from = 0; from < bake.length; from += BAKE_STEP * 3) {
      const to = Math.min(bake.length, from + BAKE_STEP * 3);
      light(position, normal, from, to, bake);
      for (let i = from; i < to; i += 3) box.expandByPoint(point.fromArray(position, i));
      yield;
    }
    geometry.setAttribute('bake', new BufferAttribute(bake, 3));
    // Three would measure all of it in one go.
    geometry.boundingSphere = box.getBoundingSphere(new Sphere());
    return geometry;
  }
}

const BAKE_STEP = 256;

/** Writes the light arriving at the numbers `from` to `to` of `position` into `out`. */
export type BakeLight = (
  position: Float32Array,
  normal: Float32Array,
  from: number,
  to: number,
  out: Float32Array,
) => void;

/**
 * The workshop's one material. The static lamps are baked per vertex and added
 * to the indirect light, which leaves the real lights for the vehicle.
 */
export function workshopMaterial(map: Texture, transparent = false) {
  const material = new MeshStandardMaterial({
    map,
    vertexColors: true,
    transparent,
    depthWrite: !transparent,
    envMap: vehicleReflections(),
    envMapIntensity: 0.32,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec3 surface;
        attribute vec3 bake;
        varying vec3 vSurface;
        varying vec3 vBake;
        varying float vPool;
        varying float vBack;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vPool = 1.0 - smoothstep(3.2, 7.6, length(position.xz));
        vBack = smoothstep(-2.6, -5.4, position.z);
        vSurface = surface;
        vBake = bake;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vSurface;
        varying vec3 vBake;
        varying float vPool;
        varying float vBack;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // The wall is a backdrop: its colours step back, so that no vehicle has to compete.
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))) * vec3(0.95, 0.99, 1.08) + 0.012, vBack * 0.42);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = clamp(vSurface.x + (0.8 - diffuseColor.g) * 0.12, 0.05, 1.0);',
      )
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurface.y;')
      .replace(
        '#include <emissivemap_fragment>',
        'totalEmissiveRadiance += diffuseColor.rgb * vSurface.z;',
      )
      .replace(
        '#include <lights_fragment_maps>',
        `#include <lights_fragment_maps>
        irradiance += vBake;
        // The vehicle's own lights leave only a tight pool around the turntable.
        reflectedLight.directDiffuse *= 0.75 * vPool;
        reflectedLight.directSpecular *= 0.75 * vPool;
        // Reflections fade with the light around them: no gloss in dark corners.
        radiance *= clamp(dot(vBake, vec3(0.33)) * 0.7, 0.12, 1.6);`,
      );
  };
  material.customProgramCacheKey = () => 'workshop';
  return material;
}
