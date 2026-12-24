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
  type Sphere,
  Vector2,
  Vector3,
} from 'three';
import { VEHICLES, type OwnedVehicle, type VehicleKind } from '../sim/data';
import { FLEET_ORDER, markOf } from './crowd';
import { FleetMap, surfaceDots } from './fleet-map';

const BONES = 256; // Moving parts of the whole fleet; a vehicle has four to seven.
// Corners within 1/13 m, a pixel or so, become one, which also rounds the normals.
const GRAIN = 13;
/** One thin line in the deep of the vehicle's own paint; a second only where there is news. */
const LINES = [
  { hue: '#141a33', width: 1.35 },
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
    // A little nearer than the vehicle itself, or the floor would cut off the lower lines.
    view.z += 0.4;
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
 * rings theirs, and balloons and pops leave both alone. Two draw calls each at the most.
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
    if (!line) paint.lerp(new Color().setStyle(VEHICLES[kind].color, 'srgb-linear'), 0.24);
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
    // World matrices are only final once the renderer has walked the scene.
    if (!line) mesh.onBeforeRender = () => this.pose();
    this.group.add(mesh);
    return mesh;
  }

  private posed = -1;
  frame = 0;
  private pose() {
    if (this.posed === this.frame) return;
    this.posed = this.frame;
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
    this.frame++;
    this.screen.value.set(width, height);
    let changed = false;
    for (const id of this.ringed.keys())
      if (!fleet.some((v) => v.id === id)) {
        this.drop(id);
        changed = true;
      }
    for (const { id, kind, upgrades: u } of fleet) {
      const shape = `${kind}${u.attack}${u.speed}${u.traction}${u.unique}`,
        model = this.models.get(id),
        now = this.ringed.get(id);
      if (now && now.shape === shape && now.model === model && now.parts.every((p) => p.parent))
        continue;
      if (now) this.drop(id);
      changed = true;
      if (!model) continue;
      const parts: Mesh[] = [];
      model.traverseVisible((object) => {
        if (object instanceof Mesh) parts.push(object);
      });
      let geometry = this.shapes.get(shape);
      if (!geometry) this.shapes.set(shape, (geometry = silhouette(parts)));
      const rings = LINES.map((_, line) => this.ring(markOf(id), line, geometry, kind));
      this.ringed.set(id, { shape, model, parts, rings });
    }
    for (const [id, { rings }] of this.ringed) {
      const tint = this.tints.get(id),
        [line, news] = rings.map((ring) => ring.material.uniforms);
      news.uWidth.value = tint?.width ?? 0;
      // Ink where the line has a second one round it, or it would be lost between the two.
      line.uWidth.value = tint ? 1.9 : LINES[0].width;
      if (tint) news.uHue.value.setStyle(tint.hue, 'srgb-linear');
    }
    if (!changed) return;
    let row = 0;
    for (const { parts, rings } of this.ringed.values()) {
      for (const mesh of rings) {
        mesh.material.uniforms.uFirst.value = row;
        mesh.visible = row + parts.length <= BONES;
      }
      row += parts.length;
    }
  }

  /** Draws the map of the fleet anew, along the camera's axes and from the arena's corner. */
  survey(right: Vector3, up: Vector3) {
    const { map, group } = this;
    map.begin();
    corner.setFromMatrixPosition(group.matrixWorld);
    for (const [id, { parts }] of this.ringed) {
      map.vehicle(id);
      for (const part of parts) {
        const dots = surfaceDots(part.geometry);
        for (let i = 0; i < dots.length; i += 3) {
          centre.fromArray(dots, i).applyMatrix4(part.matrixWorld).sub(corner);
          map.dot(centre.dot(right), centre.dot(up));
        }
      }
    }
  }

  /** Every solid part of the fleet as a ball, in world space. */
  eachPart(visit: (centre: Vector3, radius: number) => void) {
    for (const { parts } of this.ringed.values())
      for (const part of parts) {
        const size = part.matrixWorld.getMaxScaleOnAxis();
        for (const ball of (part.geometry.userData.balls ?? []) as Sphere[])
          visit(centre.copy(ball.center).applyMatrix4(part.matrixWorld), ball.radius * size);
      }
  }

  dispose() {
    for (const id of [...this.ringed.keys()]) this.drop(id);
    for (const shape of this.shapes.values()) shape.dispose();
    this.shapes.clear();
    this.texture.dispose();
  }
}
const centre = new Vector3(),
  corner = new Vector3(),
  right = new Vector3(),
  up = new Vector3();

/** `fleet` is what stands in the arena now; its models have registered with `outline`. */
export function VehicleOutlines({
  fleet,
  outline,
}: {
  fleet: readonly Listed[];
  outline: FleetOutline;
}) {
  useEffect(() => () => outline.dispose(), [outline]);
  useFrame(({ size, camera }) => {
    outline.update(fleet, size.width, size.height);
    if (outline.frame % 3) return;
    outline.survey(
      right.setFromMatrixColumn(camera.matrixWorld, 0),
      up.setFromMatrixColumn(camera.matrixWorld, 1),
    );
  });
  return <primitive object={outline.group} />;
}
