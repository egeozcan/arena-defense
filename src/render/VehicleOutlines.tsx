import { useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  FloatType,
  Group,
  Mesh,
  NearestFilter,
  NotEqualStencilFunc,
  type Object3D,
  ReplaceStencilOp,
  RGBAFormat,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import { VEHICLES, type OwnedVehicle, type VehicleKind } from '../sim/data';
import { FLEET_ORDER, markOf } from './crowd';
import { FRAME, FleetMap, surfaceDots } from './fleet-map';
import type { SafeArea } from './ArenaScene';

const BONES = 256; // Moving parts of the whole fleet; a vehicle has four to seven.
// Corners within 1/13 m, a pixel or so, become one, which also rounds the normals.
const GRAIN = 13;
/** One thin line in the deep of the vehicle's own paint; a second only where there is news. */
const LINES = [
  { hue: '#141a33', width: 1.15 },
  { hue: '#fff6dc', width: 3.6 },
];
/** What an outer line says about a vehicle that the player is dealing with. */
export interface Tint {
  hue: string;
  /** In CSS pixels, the ink included. */
  width: number;
}

const vertexShader = /* glsl */ `
  attribute float aBone;
  uniform highp sampler2D uBones;
  uniform float uFirst;
  uniform vec2 uScreen;
  uniform float uWidth;
  void main() {
    int row = int(uFirst + aBone + 0.5);
    mat4 world = mat4(
      texelFetch(uBones, ivec2(0, row), 0), texelFetch(uBones, ivec2(1, row), 0),
      texelFetch(uBones, ivec2(2, row), 0), texelFetch(uBones, ivec2(3, row), 0));
    mat4 toView = viewMatrix * world;
    vec4 view = toView * vec4(position, 1.0);
    // Only the edge needs a small bias. A whole shell pulled forward paints through nearer cabs.
    view.z += 0.01;
    gl_Position = projectionMatrix * view;
    vec2 push = (toView * vec4(normal, 0.0)).xy;
    gl_Position.xy += push / max(length(push), 1e-5) * uWidth * 2.0 / uScreen * gl_Position.w;
  }`;

/** One light geometry of everything solid in a vehicle, one bone per moving mesh. */
function silhouette(parts: readonly Mesh[]) {
  const at: number[] = [],
    normals: number[] = [],
    bones: number[] = [],
    index: number[] = [];
  const [a, b, c, n] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  parts.forEach(({ geometry }, bone) => {
    const source = geometry.attributes.position,
      facing = geometry.attributes.normal,
      order = geometry.index,
      corners = order ? order.count : source.count;
    const known = new Map<string, number>();
    const corner = (v: Vector3) => {
      const key = `${Math.round(v.x * GRAIN)},${Math.round(v.y * GRAIN)},${Math.round(v.z * GRAIN)}`;
      let i = known.get(key);
      if (i === undefined) {
        known.set(key, (i = bones.length));
        at.push(v.x, v.y, v.z);
        normals.push(0, 0, 0);
        bones.push(bone);
      }
      return i;
    };
    for (let i = 0; i < corners; i += 3) {
      const from = [0, 1, 2].map((k) => (order ? order.getX(i + k) : i + k));
      const [p, q, r] = [a, b, c].map((v, k) => corner(v.fromBufferAttribute(source, from[k])));
      if (p === q || q === r || r === p) continue;
      index.push(p, q, r);
      const area = b.sub(a).cross(c.sub(a)).length();
      for (const [k, v] of [p, q, r].entries()) {
        n.fromBufferAttribute(facing, from[k]).multiplyScalar(area);
        normals[v * 3] += n.x;
        normals[v * 3 + 1] += n.y;
        normals[v * 3 + 2] += n.z;
      }
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  geometry.setAttribute('aBone', new BufferAttribute(new Float32Array(bones), 1));
  geometry.setIndex(new BufferAttribute(new Uint32Array(index), 1));
  geometry.normalizeNormals();
  return geometry;
}

type Listed = Pick<OwnedVehicle, 'id' | 'kind' | 'upgrades'>;
interface Ringed {
  shape: string;
  model: Object3D;
  parts: Mesh[];
  rings: Mesh<BufferGeometry, ShaderMaterial>[];
}

/**
 * Keeps the fleet readable in the densest crowd: draws a line round every vehicle on its own,
 * also where two of them overlap. The vehicles mark their pixels in the stencil buffer, the
 * rings theirs. The depth test still lets a foreground balloon pass in front of both.
 */
export class FleetOutline {
  readonly group = new Group();
  readonly models = new Map<number, Object3D>();
  readonly tints = new Map<number, Tint>();
  readonly map = new FleetMap();
  private readonly ringed = new Map<number, Ringed>();
  private readonly shapes = new Map<string, BufferGeometry>();
  private readonly bones = new Float32Array(BONES * 16);
  private readonly texture = new DataTexture(this.bones, 4, BONES, RGBAFormat, FloatType);
  private readonly screen = { value: new Vector2(1600, 900) };

  constructor() {
    this.texture.minFilter = this.texture.magFilter = NearestFilter;
  }

  private ring(mark: number, line: number, geometry: BufferGeometry, kind: VehicleKind) {
    const { hue, width } = LINES[line];
    const paint = new Color().setStyle(hue, 'srgb-linear');
    if (!line) paint.lerp(new Color().setStyle(VEHICLES[kind].color, 'srgb-linear'), 0.36);
    const mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        vertexShader,
        fragmentShader: `uniform vec3 uHue; void main() { gl_FragColor = vec4(uHue, 1.0); }`,
        uniforms: {
          uBones: { value: this.texture },
          uFirst: { value: 0 },
          uScreen: this.screen,
          uWidth: { value: width },
          uHue: { value: paint },
        },
        side: DoubleSide,
        toneMapped: false,
        stencilWrite: true,
        stencilRef: mark,
        stencilFunc: NotEqualStencilFunc,
        stencilZPass: ReplaceStencilOp,
      }),
    );
    // After every vehicle, before balloons and everything see-through.
    mesh.renderOrder = FLEET_ORDER + 0.1 * (line + 1);
    mesh.frustumCulled = false;
    mesh.raycast = () => {};
    this.group.add(mesh);
    return mesh;
  }

  private pose() {
    let row = 0;
    for (const { parts } of this.ringed.values())
      for (const part of parts) part.matrixWorld.toArray(this.bones, row++ * 16);
    this.texture.needsUpdate = true;
  }

  private drop(id: number) {
    for (const mesh of this.ringed.get(id)!.rings) {
      mesh.removeFromParent();
      mesh.material.dispose();
    }
    this.ringed.delete(id);
  }

  update(fleet: readonly Listed[], width: number, height: number) {
    this.screen.value.set(width, height);
    for (const id of this.ringed.keys())
      if (!fleet.some((v) => v.id === id)) {
        this.drop(id);
      }
    for (const { id, kind, upgrades: u } of fleet) {
      const shape = `${kind}${u.attack}${u.speed}${u.traction}${u.unique}`,
        model = this.models.get(id),
        now = this.ringed.get(id);
      const mark = markOf(fleet, id);
      if (
        now &&
        now.shape === shape &&
        now.model === model &&
        now.rings[0].material.stencilRef === mark &&
        now.parts.every((p) => p.parent)
      )
        continue;
      if (now) this.drop(id);
      if (!model) continue;
      const parts: Mesh[] = [];
      model.traverseVisible((object) => {
        if (object instanceof Mesh) parts.push(object);
      });
      let geometry = this.shapes.get(shape);
      if (!geometry) this.shapes.set(shape, (geometry = silhouette(parts)));
      const rings = LINES.map((_, line) => this.ring(mark, line, geometry, kind));
      this.ringed.set(id, { shape, model, parts, rings });
    }
    let row = 0;
    for (const [id, { parts, rings }] of this.ringed) {
      const tint = this.tints.get(id),
        [line, news] = rings.map((ring) => ring.material.uniforms);
      news.uWidth.value = tint?.width ?? 0;
      // Ink where the line has a second one round it, or it would be lost between the two.
      line.uWidth.value = tint ? 1.9 : LINES[0].width;
      if (tint) news.uHue.value.setStyle(tint.hue, 'srgb-linear');
      const fits = row + parts.length <= BONES;
      for (const mesh of rings) mesh.material.uniforms.uFirst.value = row;
      rings[0].visible = fits;
      // A zero-width shell still writes colour, depth and stencil at grazing angles.
      rings[1].visible = fits && !!tint;
      row += parts.length;
    }
  }

  /** Draws the map of the fleet anew, along the camera's axes and from the arena's corner. */
  survey(right: Vector3, up: Vector3) {
    const { map, group } = this;
    map.begin();
    toward.crossVectors(right, up);
    group.updateWorldMatrix(true, false);
    corner.setFromMatrixPosition(group.matrixWorld);
    const rx = right.x,
      ry = right.y,
      rz = right.z;
    const ux = up.x,
      uy = up.y,
      uz = up.z;
    const tx = toward.x,
      ty = toward.y,
      tz = toward.z;
    const cx = corner.x,
      cy = corner.y,
      cz = corner.z;
    for (const [id, { parts, model }] of this.ringed) {
      // The renderer has not walked the scene yet. Use this frame's bones for both passes.
      model.updateWorldMatrix(true, true);
      map.vehicle(id);
      for (const part of parts) {
        const dots = surfaceDots(part.geometry);
        const e = part.matrixWorld.elements;
        const m0 = e[0],
          m1 = e[1],
          m2 = e[2],
          m4 = e[4],
          m5 = e[5],
          m6 = e[6],
          m8 = e[8],
          m9 = e[9],
          m10 = e[10],
          m12 = e[12] - cx,
          m13 = e[13] - cy,
          m14 = e[14] - cz;
        for (let i = 0; i < dots.length; i += 3) {
          const x = dots[i],
            y = dots[i + 1],
            z = dots[i + 2];
          const wx = m0 * x + m4 * y + m8 * z + m12;
          const wy = m1 * x + m5 * y + m9 * z + m13;
          const wz = m2 * x + m6 * y + m10 * z + m14;
          map.dot(
            wx * rx + wy * ry + wz * rz,
            wx * ux + wy * uy + wz * uz,
            wx * tx + wy * ty + wz * tz,
          );
        }
      }
    }
    this.pose();
  }

  dispose() {
    for (const id of [...this.ringed.keys()]) this.drop(id);
    for (const shape of this.shapes.values()) shape.dispose();
    this.shapes.clear();
    this.texture.dispose();
  }
}
const corner = new Vector3(),
  right = new Vector3(),
  up = new Vector3(),
  toward = new Vector3();

/** `fleet` is what stands in the arena now; its models have registered with `outline`. */
export function VehicleOutlines({
  fleet,
  outline,
  safeArea,
}: {
  safeArea?: SafeArea;
  fleet: readonly Listed[];
  outline: FleetOutline;
}) {
  useEffect(() => () => outline.dispose(), [outline]);
  useFrame(({ size, camera }) => {
    outline.update(fleet, size.width, size.height);
    outline.survey(
      right.setFromMatrixColumn(camera.matrixWorld, 0),
      up.setFromMatrixColumn(camera.matrixWorld, 1),
    );
    corner.setFromMatrixPosition(outline.group.matrixWorld).project(camera);
    outline.map.view(
      ((1 + corner.x) * size.width) / 2,
      ((1 - corner.y) * size.height) / 2,
      camera.zoom,
      size.width,
      size.height,
      safeArea,
    );
  }, FRAME.survey);
  return <primitive object={outline.group} />;
}
