import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  FrontSide,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Object3D,
  ShaderMaterial,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rgb } from './sprites';

// Small painted parts (straps, crates, shreds, dust) share one inexpensive shader:
// vertex colour times instance tint, wrapped light from the sun side and a sky rim.
const vertexShader = /* glsl */ `
  attribute vec3 aPaint;
  attribute vec4 aTint;
  varying vec3 vColor;
  varying vec3 vNormalW;
  varying vec3 vNormalV;
  varying float vDim;
  void main() {
    mat3 basis = mat3(instanceMatrix);
    vec3 n = normal / vec3(dot(basis[0], basis[0]), dot(basis[1], basis[1]), dot(basis[2], basis[2]));
    n = normalize(basis * n);
    vNormalW = n;
    vNormalV = normalize(normalMatrix * n);
    vColor = aPaint * aTint.rgb;
    vDim = aTint.a;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }`;
const fragmentShader = /* glsl */ `
  uniform float uShine;
  uniform vec3 uShade;
  uniform float uSoft;
  varying vec3 vColor;
  varying vec3 vNormalW;
  varying vec3 vNormalV;
  varying float vDim;
  void main() {
    float side = gl_FrontFacing ? 1.0 : -1.0;
    vec3 n = normalize(vNormalW) * side;
    vec3 v = normalize(vNormalV) * side;
    float sun = dot(n, normalize(vec3(-0.42, 0.78, 0.47))) * 0.5 + 0.5;
    vec3 color = mix(pow(vColor, vec3(1.5)) * uShade, vColor, smoothstep(0.18, 0.72, sun));
    color += (vec3(1.0, 0.98, 0.9) - color) * smoothstep(0.78, 1.0, sun) * 0.22;
    float spec = max(0.0, dot(v, normalize(vec3(-0.42, 0.6, 0.68))));
    color *= mix(0.8, 1.0, smoothstep(-0.5, 0.55, v.y - v.x * 0.5));
    color += uShine * smoothstep(0.9, 0.98, spec) * vec3(0.7);
    color += pow(1.0 - clamp(v.z, 0.0, 1.0), 3.0) * vec3(0.16, 0.2, 0.24);
    float grey = dot(color, vec3(0.3, 0.55, 0.15));
    color = mix(color, mix(vec3(grey), vec3(0.72, 0.67, 0.58), 0.55), vDim * 0.6 * (1.0 - uSoft));
    // Dust is a solid thing for a moment, lit on one side. Then it wears away from its rim inward,
    // and keeps a clean edge until the last of it is gone.
    float worn = vDim * 0.97;
    float thick = smoothstep(worn - 0.04, worn + 0.05 + vDim * 0.12, v.z) * (1.0 - vDim * vDim * 0.35);
    color = mix(color, pow(vColor, vec3(1.25)) * uShade, uSoft * 0.85 * (1.0 - smoothstep(0.3, 0.6, sun)));
    // Drawn like a cloud in a comic: a deep edge runs round every lobe.
    float edge = smoothstep(worn + 0.5, worn + 0.2, v.z);
    color = mix(color, pow(vColor, vec3(1.7)) * uShade * 0.8, uSoft * 0.62 * edge);
    gl_FragColor = vec4(color, mix(1.0, thick, uSoft));
  }`;

/** Bakes one display-space colour into a geometry and drops what the shader does not read. */
export function paint(geometry: BufferGeometry, hex: string) {
  const part = geometry.index ? geometry.toNonIndexed() : geometry;
  part.deleteAttribute('uv');
  const count = part.attributes.position.count,
    c = rgb(hex),
    colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set(c, i * 3);
  part.setAttribute('aPaint', new BufferAttribute(colors, 3));
  return part;
}

export function merge(parts: BufferGeometry[]) {
  const geometry = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return geometry;
}

/** One draw call of identical painted parts, refilled every frame. */
export class PropBatch {
  readonly mesh: InstancedMesh<BufferGeometry, ShaderMaterial>;
  private readonly tint: InstancedBufferAttribute;
  private count = 0;

  constructor(
    geometry: BufferGeometry,
    private readonly limit: number,
    { shine = 0, twoSided = false, soft = false, shade = [0.66, 0.7, 0.86] } = {},
  ) {
    this.tint = new InstancedBufferAttribute(new Float32Array(limit * 4), 4);
    this.tint.setUsage(DynamicDrawUsage);
    geometry.setAttribute('aTint', this.tint);
    this.mesh = new InstancedMesh(
      geometry,
      new ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: {
          uShine: { value: shine },
          uSoft: { value: soft ? 1 : 0 },
          uShade: { value: new Vector3(...shade) },
        },
        transparent: soft,
        depthWrite: !soft,
        side: twoSided ? DoubleSide : FrontSide,
        toneMapped: false,
      }),
      limit,
    );
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => {};
    this.mesh.count = 0;
  }

  get full() {
    return this.count >= this.limit;
  }

  begin() {
    this.count = 0;
  }

  add(object: Object3D, hue = '#ffffff', dim = 0) {
    object.updateMatrix();
    this.addMatrix(object.matrix, hue, dim);
  }

  addMatrix(matrix: Matrix4, hue = '#ffffff', dim = 0) {
    if (this.count >= this.limit) return;
    const c = rgb(hue);
    this.mesh.setMatrixAt(this.count, matrix);
    this.tint.setXYZW(this.count++, c[0], c[1], c[2], dim);
  }

  commit() {
    this.mesh.count = this.count;
    this.mesh.visible = this.count > 0;
    if (!this.count) return;
    for (const attribute of [this.mesh.instanceMatrix, this.tint]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, this.count * attribute.itemSize);
      attribute.needsUpdate = true;
    }
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
