import {
  BufferGeometry,
  CustomBlending,
  AddEquation,
  DoubleSide,
  FloatType,
  GLSL3,
  HalfFloatType,
  Mesh,
  NearestFilter,
  NoBlending,
  OneFactor,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  RedFormat,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';

/**
 * Photographs one vehicle. The shapes are drawn once into buffers of place, facing and
 * paint; hundreds of small lamps, each with its own shadow, then give soft key light and
 * ambient occlusion, and one last shader mixes the paint of the toy fleet from them.
 */
export interface Shot {
  /** Camera heading from the nose of the vehicle towards its left side, and height. */
  azimuth: number;
  elevation: number;
  distance: number;
  fov: number;
  width: number;
  height: number;
  /** Free border, in pixels of the picture. */
  margin: number;
  /** Lines round the silhouette, in pixels of the picture. */
  ink: number;
  cream: number;
  /** Line where one part stands in front of another. */
  inner: number;
  /** Multiplies the light accents, for pictures a few dozen pixels wide. */
  punch: number;
  /** Lamps, 1 for a final picture, less for a quick look. */
  lamps: number;
}

const SCALE = 3; // Samples per pixel along each side.
const INK = [16, 22, 46],
  CREAM = [255, 246, 222];

const drawVertex = /* glsl */ `
  in vec3 aPaint;
  in vec2 aKind;
  out vec3 vAt;
  out vec3 vFacing;
  out vec3 vPaint;
  flat out vec2 vKind;
  void main() {
    vAt = position;
    vFacing = normal;
    vPaint = aPaint;
    vKind = aKind;
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  }`;
const drawFragment = /* glsl */ `
  precision highp float;
  in vec3 vAt;
  in vec3 vFacing;
  in vec3 vPaint;
  flat in vec2 vKind;
  layout(location = 0) out vec4 oAt;
  layout(location = 1) out vec4 oFacing;
  layout(location = 2) out vec4 oPaint;
  void main() {
    vec3 n = normalize(vFacing);
    // Turned shapes may be drawn inside out: what is seen faces the camera.
    vec3 face = cross(dFdx(vAt), dFdy(vAt));
    if (dot(face, cameraPosition - vAt) < 0.0) face = -face;
    if (dot(n, face) < 0.0) n = -n;
    oAt = vec4(vAt, vKind.x);
    oFacing = vec4(n, vKind.y);
    oPaint = vec4(vPaint, 1.0);
  }`;
const depthVertex = /* glsl */ `
  out float vDeep;
  void main() {
    vec4 at = viewMatrix * vec4(position, 1.0);
    vDeep = -at.z;
    gl_Position = projectionMatrix * at;
  }`;
const depthFragment = /* glsl */ `
  precision highp float;
  in float vDeep;
  layout(location = 0) out vec4 oDeep;
  void main() { oDeep = vec4(vDeep); }`;
const screenVertex = /* glsl */ `
  void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const lampFragment = /* glsl */ `
  precision highp float;
  uniform sampler2D uAt, uFacing, uDeep;
  uniform mat4 uLamp, uLampView;
  uniform vec3 uTo;
  uniform vec4 uGain;
  layout(location = 0) out vec4 oLight;
  void main() {
    ivec2 p = ivec2(gl_FragCoord.xy);
    vec4 at = texelFetch(uAt, p, 0);
    if (at.w < 0.5) discard;
    vec3 n = texelFetch(uFacing, p, 0).xyz;
    float face = dot(n, uTo);
    if (face <= 0.0) discard;
    vec4 from = vec4(at.xyz + n * 0.02, 1.0);
    vec4 q = uLamp * from;
    float deep = -(uLampView * from).z;
    float near = texture(uDeep, q.xy * 0.5 + 0.5).r;
    if (near > 0.0 && near < deep - 0.02) discard;
    // Key light by angle; sky light as it comes, the lamps are already spread by cosine.
    oLight = vec4(face * uGain.x, uGain.y, face * uGain.z, 1.0);
  }`;
const mixFragment = /* glsl */ `
  precision highp float;
  uniform sampler2D uAt, uFacing, uPaint, uLight;
  uniform vec3 uEye;
  uniform vec3 uRight, uUp;
  uniform float uInner, uPunch, uTall;
  layout(location = 0) out vec4 oColor;

  float box(vec2 p, vec2 at, vec2 half_, float soft) {
    vec2 d = abs(p - at) - half_;
    return smoothstep(soft, -soft, max(d.x, d.y));
  }
  /** What a glossy surface mirrors: a broad lamp above on the left, a strip on the right. */
  vec3 studio(vec3 r, float strip, out float lamp) {
    float x = dot(r, uRight), y = dot(r, uUp), z = dot(r, normalize(cross(uRight, uUp)));
    vec2 p = vec2(x, y);
    lamp = box(p, vec2(-0.42, 0.62), vec2(0.27, 0.17), 0.035) * step(-0.45, z);
    lamp += strip * box(p, vec2(0.86, 0.2), vec2(0.05, 0.38), 0.05);
    vec3 sky = mix(vec3(0.99, 0.93, 0.82), vec3(0.42, 0.68, 0.98), smoothstep(0.02, 0.75, r.y));
    vec3 floor_ = mix(vec3(0.62, 0.42, 0.30), vec3(0.17, 0.13, 0.22), smoothstep(-0.05, -0.8, r.y));
    return mix(floor_, sky, smoothstep(-0.06, 0.05, r.y));
  }

  void main() {
    ivec2 p = ivec2(gl_FragCoord.xy);
    vec4 at = texelFetch(uAt, p, 0);
    if (at.w < 0.5) { oColor = vec4(0.0); return; }
    vec4 facing = texelFetch(uFacing, p, 0);
    vec3 n = normalize(facing.xyz), base = texelFetch(uPaint, p, 0).rgb;
    int kind = int(facing.w + 0.5);
    vec3 v = normalize(uEye - at.xyz);
    vec4 light = texelFetch(uLight, p, 0);
    float key = light.x, sky = light.y, side = light.z;
    float open = smoothstep(0.02, 0.62, sky);
    float look = clamp(dot(n, v), 0.0, 1.0);
    float glance = pow(1.0 - look, 4.0);
    vec3 r = reflect(-v, n);
    float lamp;
    vec3 env = studio(r, kind == 0 ? 0.0 : 0.55, lamp);
    lamp *= mix(0.35, 1.0, open);

    // Paint: deep and cool in the shade, its own hue in the light, warm where that is full.
    // White paint shades towards blue, strong colours towards a richer tone of their own.
    float vivid = max(base.r, max(base.g, base.b)) - min(base.r, min(base.g, base.b));
    vec3 deep = mix(base * vec3(0.66, 0.70, 0.83), pow(base, vec3(1.4)) * vec3(0.78, 0.60, 0.74), smoothstep(0.1, 0.5, vivid));
    key += side * 0.34;
    vec3 warm = min(base * vec3(1.16, 1.12, 1.02) + vec3(0.075, 0.055, 0.01), vec3(1.0));
    vec3 c = mix(deep, base, smoothstep(0.02, 0.5, key));
    c = mix(c, warm, smoothstep(0.42, 0.95, key));
    // Cool fill from the right and the sky, warm light thrown back by the ground.
    c += base * vec3(0.22, 0.30, 0.40) * (side * 0.5 + sky * 0.2) * (1.0 - smoothstep(0.1, 0.7, key));
    c += base * vec3(0.42, 0.22, 0.08) * max(0.0, -n.y) * 0.8;
    c *= mix(vec3(0.44, 0.38, 0.54), vec3(1.0), open);
    c *= mix(vec3(0.74, 0.68, 0.82), vec3(1.0), smoothstep(0.0, 0.55 * uTall, at.y));

    if (kind == 0) {
      c = mix(c, env, (0.05 + 0.4 * glance) * mix(0.4, 1.0, open));
      c = mix(c, vec3(1.0, 0.985, 0.94), lamp * 0.62 * uPunch);
    } else if (kind == 1) {
      c = mix(c, vec3(0.52, 0.60, 0.82), 0.30 * glance * open + 0.05 * lamp);
    } else if (kind == 2) {
      c = mix(c, c * 0.45 + env * 0.62 * mix(base, vec3(1.0), 0.45), 0.55 * mix(0.3, 1.0, open));
      c = mix(c, vec3(1.0), lamp * 0.65 * uPunch);
    } else if (kind == 3) {
      // A pane darkens downwards and carries the sky across its upper half.
      vec3 pane = mix(vec3(0.045, 0.12, 0.25), vec3(0.16, 0.50, 0.74), smoothstep(-0.35, 0.55, r.y));
      c = pane * mix(0.55, 1.0, open);
      c = mix(c, env, 0.10 + 0.55 * glance);
      c = mix(c, vec3(0.92, 0.985, 1.0), lamp * 0.8);
    } else {
      c = mix(base, vec3(1.0, 0.99, 0.9), pow(look, 5.0) * 0.35) * mix(0.86, 1.06, open);
      c = mix(c, vec3(1.0), lamp * 0.7);
    }

    // Rim: a clean edge of light from behind, on the right and along the top.
    float edge = pow(1.0 - look, 2.2);
    float back = smoothstep(0.1, 0.65, dot(n, normalize(uRight * 0.85 + uUp * 0.45 - normalize(cross(uRight, uUp)) * 0.35)));
    c = mix(c, vec3(0.80, 0.95, 1.0), clamp(edge * back * 1.55, 0.0, 0.92) * mix(0.35, 1.0, open) * (kind == 1 ? 0.55 : 1.0) * uPunch);
    float crown = smoothstep(0.35, 0.9, dot(n, normalize(uUp * 0.9 - uRight * 0.5)));
    c = mix(c, vec3(1.0, 0.98, 0.9), clamp(edge * crown * 1.1, 0.0, 0.6) * open * (kind == 1 ? 0.4 : 1.0));

    // A little more colour than light alone leaves.
    float grey = dot(c, vec3(0.3, 0.55, 0.15));
    c = mix(vec3(grey), c, 1.12);

    // Ink where something nearer covers this point, fainter where two parts touch.
    float hide = 0.0, seam = 0.0, far = distance(uEye, at.xyz);
    for (int ring = 1; ring <= 3; ring++)
      for (int i = 0; i < 12; i++) {
        float a = float(i) * 0.5236 + float(ring) * 0.26, reach = uInner * float(ring) / 3.0;
        ivec2 q = p + ivec2(round(vec2(cos(a), sin(a)) * reach));
        vec4 o = texelFetch(uAt, q, 0);
        if (o.w < 0.5 || abs(o.w - at.w) < 0.5) continue;
        float gap = far - distance(uEye, o.xyz);
        if (gap > 0.16) hide = 1.0;
        if (ring == 1) seam = 1.0;
      }
    vec3 ink = vec3(0.065, 0.085, 0.18);
    c = mix(c, mix(ink, base * 0.25, 0.25), max(hide * 0.92, seam * 0.45));
    oColor = vec4(clamp(c, 0.0, 1.0), 1.0);
  }`;

const material = (vertexShader: string, fragmentShader: string, extra = {}) =>
  new ShaderMaterial({
    glslVersion: GLSL3,
    vertexShader,
    fragmentShader,
    blending: NoBlending,
    toneMapped: false,
    ...extra,
  });

/** Points on a disc in the order of a sunflower, evenly spread. */
const sunflower = (i: number, count: number) => {
  const r = Math.sqrt((i + 0.5) / count),
    a = i * Math.PI * (3 - Math.sqrt(5));
  return [r * Math.cos(a), r * Math.sin(a)];
};

export function photograph(renderer: WebGLRenderer, geometry: BufferGeometry, shot: Shot) {
  const [w, h] = [shot.width * SCALE, shot.height * SCALE];
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const { center, radius } = geometry.boundingSphere!;
  const camera = new PerspectiveCamera(shot.fov, 1, 0.1, 100);
  const [a, e] = [shot.azimuth, shot.elevation];
  camera.position
    .set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e))
    .multiplyScalar(shot.distance)
    .add(center);
  camera.lookAt(center);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();

  // Fit what is seen into the picture: as large as it goes, standing on the lower border.
  const place = geometry.attributes.position,
    q = new Vector3();
  let [x0, x1, y0, y1] = [9, -9, 9, -9];
  for (let i = 0; i < place.count; i++) {
    q.fromBufferAttribute(place, i).project(camera);
    x0 = Math.min(x0, q.x);
    x1 = Math.max(x1, q.x);
    y0 = Math.min(y0, q.y);
    y1 = Math.max(y1, q.y);
  }
  const free = shot.margin + shot.ink + shot.cream;
  const scale = Math.min((shot.width - free * 2) / (x1 - x0), (shot.height - free * 2) / (y1 - y0));
  const [sx, sy] = [(scale * 2) / shot.width, (scale * 2) / shot.height];
  const m = camera.projectionMatrix.elements;
  const [dx, dy] = [(-(x0 + x1) / 2) * sx, -1 + (free * 2) / shot.height - y0 * sy];
  for (let col = 0; col < 4; col++) {
    m[col * 4] = m[col * 4] * sx + m[col * 4 + 3] * dx;
    m[col * 4 + 1] = m[col * 4 + 1] * sy + m[col * 4 + 3] * dy;
  }
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

  const flat = { minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false };
  const seen = new WebGLRenderTarget(w, h, {
    ...flat,
    count: 3,
    type: FloatType,
    format: RGBAFormat,
  });
  const lit = new WebGLRenderTarget(w, h, { ...flat, type: HalfFloatType, depthBuffer: false });
  const deep = new WebGLRenderTarget(1024, 1024, { ...flat, type: FloatType, format: RedFormat });
  const out = new WebGLRenderTarget(w, h, { ...flat, depthBuffer: false });

  const scene = new Scene(),
    model = new Mesh(geometry, material(drawVertex, drawFragment, { side: DoubleSide }));
  model.frustumCulled = false;
  scene.add(model);
  renderer.autoClear = true;
  renderer.setClearColor(0x000000, 0);
  renderer.setRenderTarget(seen);
  renderer.render(scene, camera);

  const screen = new Scene(),
    quad = new Mesh(new PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  screen.add(quad);
  const lampMaterial = material(screenVertex, lampFragment, {
    depthTest: false,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
    uniforms: {
      uAt: { value: seen.textures[0] },
      uFacing: { value: seen.textures[1] },
      uDeep: { value: deep.texture },
      uLamp: { value: camera.projectionMatrix.clone() },
      uLampView: { value: camera.matrixWorldInverse.clone() },
      uTo: { value: new Vector3() },
      uGain: { value: [0, 0, 0, 0] },
    },
  });
  const depthMaterial = material(depthVertex, depthFragment, { side: DoubleSide });
  const lamp = new OrthographicCamera(-radius, radius, radius, -radius, 0.1, radius * 4);
  const [right, up, back] = [new Vector3(), new Vector3(), new Vector3()];
  camera.matrixWorld.extractBasis(right, up, back);
  renderer.setRenderTarget(lit);
  renderer.clear();

  const shine = (to: Vector3, gain: number[]) => {
    lamp.position.copy(center).addScaledVector(to, radius * 2);
    lamp.up.set(Math.abs(to.y) > 0.9 ? 1 : 0, Math.abs(to.y) > 0.9 ? 0 : 1, 0);
    lamp.lookAt(center);
    lamp.updateMatrixWorld();
    model.material = depthMaterial;
    renderer.autoClear = true;
    renderer.setRenderTarget(deep);
    renderer.render(scene, lamp);
    const u = lampMaterial.uniforms;
    u.uLampView.value.copy(lamp.matrixWorldInverse);
    u.uLamp.value.multiplyMatrices(lamp.projectionMatrix, lamp.matrixWorldInverse);
    u.uTo.value.copy(to);
    u.uGain.value = gain;
    quad.material = lampMaterial;
    renderer.autoClear = false;
    renderer.setRenderTarget(lit);
    renderer.render(screen, camera);
  };
  /** A round lamp of the given half width in the frame of the camera. */
  const soft = (toward: Vec3, spread: number, count: number, gain: (n: number) => number[]) => {
    const to = new Vector3()
      .addScaledVector(right, toward[0])
      .addScaledVector(up, toward[1])
      .addScaledVector(back, toward[2])
      .normalize();
    const u = new Vector3(0, 1, 0).cross(to).normalize(),
      v = to.clone().cross(u);
    for (let i = 0; i < count; i++) {
      const [x, y] = sunflower(i, count);
      shine(
        to
          .clone()
          .addScaledVector(u, x * spread)
          .addScaledVector(v, y * spread)
          .normalize(),
        gain(count),
      );
    }
  };
  soft([-0.62, 0.78, 0.5], 0.16, Math.ceil(40 * shot.lamps), (n) => [1 / n, 0, 0, 0]);
  soft([0.95, 0.12, 0.5], 0.35, Math.ceil(24 * shot.lamps), (n) => [0, 0, 1 / n, 0]);
  // The sky: lamps over the whole upper half and a little below the horizon.
  const count = Math.ceil(220 * shot.lamps);
  for (let i = 0; i < count; i++) {
    const y = 1 - ((i + 0.5) / count) * 1.35,
      r = Math.sqrt(1 - y * y),
      t = i * Math.PI * (3 - Math.sqrt(5));
    shine(new Vector3(r * Math.cos(t), y, r * Math.sin(t)), [0, 2.35 / count, 0, 0]);
  }

  quad.material = material(screenVertex, mixFragment, {
    depthTest: false,
    uniforms: {
      uAt: { value: seen.textures[0] },
      uFacing: { value: seen.textures[1] },
      uPaint: { value: seen.textures[2] },
      uLight: { value: lit.texture },
      uEye: { value: camera.position },
      uRight: { value: right },
      uUp: { value: up },
      uInner: { value: shot.inner * SCALE },
      uPunch: { value: shot.punch },
      uTall: { value: 2.2 },
    },
  });
  renderer.autoClear = true;
  renderer.setRenderTarget(out);
  renderer.render(screen, camera);
  const raw = new Uint8Array(w * h * 4);
  renderer.readRenderTargetPixels(out, 0, 0, w, h, raw);
  renderer.setRenderTarget(null);
  for (const target of [seen, lit, deep, out]) target.dispose();
  return develop(raw, shot);
}
type Vec3 = [number, number, number];

/** Distance of every sample to the nearest marked one (Felzenszwalb and Huttenlocher). */
function distances(marked: Uint8Array, w: number, h: number) {
  const far = 1e12,
    field = new Float64Array(w * h).map((_, i) => (marked[i] ? 0 : far));
  const size = Math.max(w, h),
    line = new Float64Array(size),
    at = new Int32Array(size),
    from = new Float64Array(size + 1);
  const pass = (start: number, step: number, n: number) => {
    for (let i = 0; i < n; i++) line[i] = field[start + i * step];
    let k = 0;
    at[0] = 0;
    from[0] = -Infinity;
    from[1] = Infinity;
    for (let i = 1; i < n; i++) {
      let s: number;
      do {
        const j = at[k];
        s = (line[i] + i * i - line[j] - j * j) / (2 * i - 2 * j);
      } while (s <= from[k] && --k >= 0);
      at[++k] = i;
      from[k] = s;
      from[k + 1] = Infinity;
    }
    k = 0;
    for (let i = 0; i < n; i++) {
      while (from[k + 1] < i) k++;
      field[start + i * step] = (i - at[k]) ** 2 + line[at[k]];
    }
  };
  for (let x = 0; x < w; x++) pass(x, w, h);
  for (let y = 0; y < h; y++) pass(y * w, 1, w);
  return field.map(Math.sqrt);
}

/** Rings the silhouette with ink and cream and brings the samples down to pixels. */
function develop(raw: Uint8Array, { width, height, ink, cream }: Shot) {
  const [w, h] = [width * SCALE, height * SCALE];
  const solid = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) solid[i] = raw[i * 4 + 3] ? 1 : 0;
  const near = distances(solid, w, h);
  // Gaps too narrow for both lines are filled with ink, so that the outline stays calm.
  const close = (ink + cream * 0.5) * SCALE;
  const outside = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) outside[i] = near[i] > close ? 1 : 0;
  // And so are pinholes: patches of background with no room for more than their outline.
  const patch: number[] = [],
    known = new Uint8Array(w * h);
  for (let start = 0; start < w * h; start++) {
    if (!outside[start] || known[start]) continue;
    known[start] = 1;
    patch.length = 0;
    patch.push(start);
    let room = 0;
    for (let k = 0; k < patch.length; k++) {
      const i = patch[k],
        x = i % w;
      room = Math.max(room, near[i]);
      for (const j of [x ? i - 1 : i, x < w - 1 ? i + 1 : i, i - w, i + w])
        if (outside[j] && !known[j]) {
          known[j] = 1;
          patch.push(j);
        }
    }
    if (room < (ink + cream * 1.6) * SCALE) for (const i of patch) outside[i] = 0;
  }
  const clear = distances(outside, w, h);
  const body = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) body[i] = clear[i] >= close || solid[i] ? 1 : 0;
  const edge = distances(body, w, h);

  const picture = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      let [r, g, b, alpha] = [0, 0, 0, 0];
      for (let k = 0; k < SCALE * SCALE; k++) {
        const i = (h - 1 - (y * SCALE + Math.floor(k / SCALE))) * w + x * SCALE + (k % SCALE);
        const inked = Math.max(0, Math.min(1, ink * SCALE + 0.5 - edge[i]));
        const creamed = Math.max(0, Math.min(1, (ink + cream) * SCALE + 0.5 - edge[i]));
        const over = solid[i] ? 1 : creamed;
        for (let c = 0; c < 3; c++) {
          const v = solid[i] ? raw[i * 4 + c] : CREAM[c] + (INK[c] - CREAM[c]) * inked;
          if (c === 0) r += v * over;
          else if (c === 1) g += v * over;
          else b += v * over;
        }
        alpha += over;
      }
      const o = (y * width + x) * 4;
      if (alpha) picture.set([r / alpha, g / alpha, b / alpha, (alpha / (SCALE * SCALE)) * 255], o);
    }
  return new ImageData(picture, width, height);
}

export const newRenderer = () => {
  const renderer = new WebGLRenderer({ antialias: false });
  renderer.setPixelRatio(1);
  renderer.getContext().getExtension('EXT_color_buffer_float');
  renderer.getContext().getExtension('EXT_float_blend');
  return renderer;
};
