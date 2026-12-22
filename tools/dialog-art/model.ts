import {
  CatmullRomCurve3,
  type BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  type Object3D,
  Path,
  RepeatWrapping,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  type Texture,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three-stdlib';
import { pictureOf, type RegionName } from '../../src/render/showroom-atlas';
import { enamelRoughness, enamelTexture } from '../../src/render/vehicle-finishes';
import type { Vec } from '../../src/render/vehicle-parts';

export type { Vec };
export type Finish =
  'enamel' | 'plastic' | 'steel' | 'matte' | 'rubber' | 'cloth' | 'skin' | 'gloss';
export interface Look {
  rot?: Vec;
  scale?: Vec | number;
  finish?: Finish;
  map?: Texture;
  /** Radius of a box's edges. */
  r?: number;
  arc?: number;
  /** Glows by itself, so many times its colour. */
  glow?: number;
}

const maps = new Map<string, Texture>();
/** A picture of the garage's atlas, tiled `x` by `y` times. */
export function swatch(name: RegionName, x = 1, y = 1) {
  const key = `${name} ${x} ${y}`;
  let map = maps.get(key);
  if (!map) {
    map = new CanvasTexture(pictureOf(name, 2));
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
    map.wrapS = map.wrapT = RepeatWrapping;
    map.repeat.set(x, y);
    maps.set(key, map);
  }
  return map;
}
export function painted(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext('2d')!);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

function materialOf(color: string, { finish = 'enamel', map, glow }: Look) {
  // The paint of the vehicles, the finishes of the garage.
  if (finish === 'enamel')
    return new MeshPhysicalMaterial({
      color,
      map: map ?? enamelTexture(),
      roughnessMap: enamelRoughness(),
      roughness: 0.62,
      metalness: 0.1,
      clearcoat: 0.7,
      clearcoatRoughness: 0.3,
    });
  const [roughness, metalness] = {
    steel: [0.34, 0.72],
    matte: [0.86, 0],
    rubber: [0.66, 0],
    cloth: [0.95, 0],
    skin: [0.58, 0],
    gloss: [0.16, 0],
    plastic: [0.4, 0],
  }[finish];
  const material = new MeshPhysicalMaterial({ color, map, roughness, metalness, side: DoubleSide });
  if (finish === 'skin' || finish === 'cloth') {
    material.sheen = finish === 'skin' ? 0.35 : 0.25;
    material.sheenRoughness = 0.6;
    material.sheenColor.set(color).lerp(material.color, 0.4).offsetHSL(0, 0, 0.2);
  }
  if (finish === 'plastic') {
    material.clearcoat = 0.5;
    material.clearcoatRoughness = 0.25;
  }
  if (glow) {
    material.emissive.set(color);
    material.emissiveIntensity = glow;
    material.emissiveMap = map ?? null;
  }
  return material;
}

export function outline(points: [number, number][]) {
  return new Shape(points.map(([x, y]) => new Vector2(x, y)));
}
export function ringShape(radius: number, hole: number) {
  const shape = new Shape();
  shape.absarc(0, 0, radius, 0, Math.PI * 2);
  const path = new Path();
  path.absarc(0, 0, hole, 0, Math.PI * 2, true);
  shape.holes.push(path);
  return shape;
}
export function panel(w: number, h: number, r: number) {
  const [x, y] = [w / 2, h / 2];
  const s = new Shape();
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y);
  s.absarc(x - r, -y + r, r, -Math.PI / 2, 0);
  s.lineTo(x, y - r);
  s.absarc(x - r, y - r, r, 0, Math.PI / 2);
  s.lineTo(-x + r, y);
  s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI);
  s.lineTo(-x, -y + r);
  s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}

/** Builds a still from round, finely divided shapes. Nothing here has to be cheap to draw. */
export class Model {
  readonly root = new Group();
  private into: Object3D = this.root;

  at(position: Vec, rot: Vec | number, build: () => void, scale: Vec | number = 1) {
    const before = this.into;
    const group = new Group();
    group.position.set(...position);
    if (typeof rot === 'number') group.rotation.y = rot;
    else group.rotation.set(...rot);
    if (typeof scale === 'number') group.scale.setScalar(scale);
    else group.scale.set(...scale);
    before.add(group);
    this.into = group;
    build();
    this.into = before;
    return group;
  }
  add(geometry: BufferGeometry, position: Vec, color: string, look: Look = {}) {
    const mesh = new Mesh<BufferGeometry, MeshStandardMaterial>(geometry, materialOf(color, look));
    mesh.position.set(...position);
    if (look.rot) mesh.rotation.set(...look.rot);
    if (typeof look.scale === 'number') mesh.scale.setScalar(look.scale);
    else if (look.scale) mesh.scale.set(...look.scale);
    mesh.castShadow = !look.glow;
    mesh.receiveShadow = true;
    this.into.add(mesh);
    return mesh;
  }
  box(size: Vec, position: Vec, color: string, look: Look = {}) {
    const r = look.r ?? Math.min(0.06, Math.min(...size) * 0.3);
    return this.add(new RoundedBoxGeometry(...size, 5, r), position, color, look);
  }
  ball(radius: number, position: Vec, color: string, look: Look = {}) {
    return this.add(new SphereGeometry(radius, 48, 32), position, color, look);
  }
  /** Radius may be [top, bottom]. */
  rod(radius: number | [number, number], height: number, at: Vec, color: string, look: Look = {}) {
    const [top, bottom] = typeof radius === 'number' ? [radius, radius] : radius;
    return this.add(new CylinderGeometry(top, bottom, height, 48), at, color, look);
  }
  pill(radius: number, length: number, position: Vec, color: string, look: Look = {}) {
    return this.add(new CapsuleGeometry(radius, length, 16, 32), position, color, look);
  }
  ring(radius: number, tube: number, position: Vec, color: string, look: Look = {}) {
    const geometry = new TorusGeometry(radius, tube, 20, 72, look.arc ?? Math.PI * 2);
    return this.add(geometry, position, color, look);
  }
  /** Radius and height, bottom to top; corners are rounded off by `soft`. */
  turned(profile: [number, number][], position: Vec, color: string, look: Look = {}) {
    const points = profile.map(([r, y]) => new Vector2(r, y));
    return this.add(new LatheGeometry(points, 72), position, color, look);
  }
  tube(points: Vec[], radius: number, color: string, look: Look = {}) {
    const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
    return this.add(new TubeGeometry(curve, 80, radius, 20), [0, 0, 0], color, look);
  }
  /** A flat outline cut from stock, its face toward +z. */
  cut(shape: Shape, depth: number, position: Vec, color: string, look: Look = {}) {
    const bevel = Math.min(look.r ?? 0.016, depth * 0.45);
    const geometry = new ExtrudeGeometry(shape, {
      depth: depth - bevel * 2,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelOffset: -bevel,
      bevelSegments: 4,
      curveSegments: 32,
    });
    geometry.translate(0, 0, bevel);
    // Pictures lie across the whole outline.
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    const { position: p, uv } = geometry.attributes;
    for (let i = 0; i < p.count; i++)
      uv.setXY(i, (p.getX(i) - min.x) / (max.x - min.x), (p.getY(i) - min.y) / (max.y - min.y));
    return this.add(geometry, position, color, look);
  }
}
