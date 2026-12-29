import { useEffect, useMemo, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BufferAttribute,
  BufferGeometry,
  type Camera,
  Color,
  DepthTexture,
  DoubleSide,
  HalfFloatType,
  type Light,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  Scene,
  ShaderChunk,
  ShaderMaterial,
  SRGBColorSpace,
  type Texture,
  UnsignedIntType,
  Vector2,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { useQuality } from './motion';

/** Half the side of the square of deck that is looked at from below. */
const SPAN = 3.6;
/** What the mirror in the deck shows: the vehicle and the lights that fall on it. */
const MIRRORED = 3;

/** What the vehicle does to the deck under it, shared by everything that draws it. */
export interface Deck {
  uUnder: { value: Texture | null };
  uGrounded: { value: number };
  uMirror: { value: Texture | null };
  /** How far off each spot of that picture is. */
  uMirrorDepth: { value: Texture | null };
  /** From the world to the mirror's picture, and back again. */
  uMirrorPlace: { value: Matrix4 };
  uMirrorBack: { value: Matrix4 };
  uMirrorOn: { value: number };
}
export const newDeck = (): Deck => ({
  uUnder: { value: null },
  uGrounded: { value: 0 },
  uMirror: { value: null },
  uMirrorDepth: { value: null },
  uMirrorPlace: { value: new Matrix4() },
  uMirrorBack: { value: new Matrix4() },
  uMirrorOn: { value: 0 },
});

/**
 * Only the first lamp casts shadows. The two behind the stand would shine right through the
 * vehicle and wash its shadow out, so little of them reaches the deck.
 */
const keyed = ShaderChunk.lights_fragment_begin
  .replace(
    'getSpotLightInfo( spotLight, geometryPosition, directLight );',
    `$&
    if ( UNROLLED_LOOP_INDEX > 0 ) directLight.color *= UNROLLED_LOOP_INDEX == 1 ? 0.1 : 0.3;`,
  )
  .replace(/getShadow\( spotShadowMap[^;]*?vSpotLightCoord\[ i \] \)/, 'keyLight');

/**
 * The key is a wide soft box and no point: what stands on the deck has a crisp foot to its shadow,
 * and what hangs high above it a soft one. How high, the shadow map tells by being asked again and
 * again for things that are nearer to the lamp by a bit more.
 */
const softBox = /* glsl */ `
  #if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
  uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];
  float softShade() {
    vec4 spot = vSpotLightCoord[0];
    vec3 at = spot.xyz / spot.w;
    if (at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0 || at.z > 1.0) return 1.0;
    at.z -= 0.0006;
    mat4 m = spotLightMatrix[0];
    // How much of the map a metre on the deck covers, and how much of its depth a metre towards the lamp.
    float metre = length(vec3(m[0].x - 0.5 * m[0].w, m[1].x - 0.5 * m[1].w, m[2].x - 0.5 * m[2].w)) / spot.w;
    float nearer = 21.54 / (spot.w * spot.w);
    float turn = interleavedGradientNoise(gl_FragCoord.xy) * PI2;
    float hits = 0.0, height = 0.0, before = 0.0;
    for (int step = 0; step < 5; step++) {
      float up = step == 0 ? 0.0 : 0.16 * pow(2.1, float(step)), here = 0.0;
      for (int i = 0; i < 7; i++)
        here += 1.0 - texture(spotShadowMap[0], vec3(at.xy + vogelDiskSample(i, 7, turn) * metre * (0.05 + 0.13 * up), at.z - up * nearer));
      here /= 7.0;
      if (step == 0) hits = here;
      height += here * (up - before);
      before = up;
    }
    if (hits < 0.01) hits = 0.35;
    float wide = metre * clamp(0.02 + 0.26 * height / hits, 0.024, 0.6);
    float open = 0.0;
    for (int i = 0; i < 20; i++)
      open += texture(spotShadowMap[0], vec3(at.xy + vogelDiskSample(i, 20, turn) * wide, at.z));
    return open / 20.0;
  }
  #else
  float softShade() { return 1.0; }
  #endif
  float keyLight = 1.0;`;

/**
 * Chequer plate: raised lenses, each across its neighbours. `treads` gives how high the plate is at a
 * spot and how steep it is there. They are worn down where everything has stood.
 */
const treads = /* glsl */ `
  vec3 treads(vec2 at) {
    vec2 cell = at / 0.115, id = floor(cell), p = (fract(cell) - 0.5) * 0.115;
    float lean = mod(id.x + id.y, 2.0) < 1.0 ? 0.70711 : -0.70711;
    vec2 along = vec2(0.70711, lean), across = vec2(-lean, 0.70711);
    vec2 q = vec2(dot(p, along) / 0.047, dot(p, across) / 0.0135);
    float far = length(q), rise = 1.0 - smoothstep(0.45, 1.0, far);
    float steep = -6.0 * clamp((far - 0.45) / 0.55, 0.0, 1.0) * (1.0 - clamp((far - 0.45) / 0.55, 0.0, 1.0));
    vec2 slope = steep * (along * q.x / 0.047 + across * q.y / 0.0135) / max(far, 1e-3) * 0.0135;
    return vec3(rise, slope);
  }`;

/**
 * What the deck mirrors. The picture of the vehicle comes with its depth, and that tells how high
 * above the deck each reflected spot is: what touches the plate is mirrored clearly, what hangs over
 * it runs together more and more, and soon is gone.
 */
const reflection = /* glsl */ `
  vec4 hanging(vec2 at) {
    vec4 place = uMirrorBack * vec4(at, texture2D(uMirrorDepth, at).r, 1.0);
    float there = step(0.02, textureLod(uMirror, at, 0.0).a);
    return vec4(max(0.0, place.y / place.w), there, 0.0, 0.0);
  }
  vec4 mirrored(vec2 at) {
    float turn = interleavedGradientNoise(gl_FragCoord.xy) * PI2;
    vec2 shape = vec2(float(textureSize(uMirror, 0).y) / float(textureSize(uMirror, 0).x), 1.0);
    float high = 0.0, hits = 0.0;
    for (int i = 0; i < 12; i++) {
      vec2 here = hanging(at + vogelDiskSample(i, 12, turn) * shape * 0.02).xy;
      // What is low down counts most: a foot must not be blurred by the bumper behind it.
      float much = here.y * exp(-here.x * 3.0) + here.y * 0.01;
      high += here.x * much;
      hits += much;
    }
    if (hits <= 0.0) return vec4(0.0);
    high /= hits;
    float wide = 0.0012 + 0.021 * min(high, 1.2);
    // From a spot in the world to the same spot on the deck, which has turned.
    vec2 to = vec2(dot(vDeck, vDeckW.xz), vDeck.y * vDeckW.x - vDeck.x * vDeckW.z) / max(1e-4, dot(vDeckW.xz, vDeckW.xz));
    vec4 seen = vec4(0.0);
    for (int i = 0; i < 14; i++) {
      vec2 spot = at + vogelDiskSample(i, 14, turn) * shape * wide;
      vec4 part = textureLod(uMirror, spot, log2(1.0 + wide * 260.0)), place = uMirrorBack * vec4(spot, texture2D(uMirrorDepth, spot).r, 1.0);
      place /= place.w;
      vec2 foot = vec2(place.x * to.x - place.z * to.y, place.x * to.y + place.z * to.x);
      // Whatever is mirrored from the far side is seen through the dark under the vehicle.
      float day = 1.0;
      for (int k = 1; k < 4; k++)
        day = min(day, texture2D(uUnder, mix(vDeck, foot, float(k) * 0.28) / ${(SPAN * 2).toFixed(1)} + 0.5).r);
      float fade = mix(exp(-1.9 * high), exp(-1.9 * max(0.0, place.y)), 0.5);
      seen += vec4(part.rgb * mix(0.1, 1.0, smoothstep(0.04, 0.5, day)), part.a) * fade / 14.0;
    }
    return seen;
  }`;

/** Dark polished tread plate: it takes the shade of the vehicle and holds a picture of its foot. */
export function deckMaterial(map: Texture, deck: Deck, rich = true) {
  const material = new MeshStandardMaterial({
    map,
    // Oiled steel under warm lamps: cool enough that they do not turn it brown, and just pale
    // enough that dark tyres and their shade stand out against it.
    color: new Color(1.06, 1.2, 1.42),
    // The lamps behind the stand would glare on anything smoother; the mirror does the shining.
    roughness: 0.95,
    metalness: 0,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, deck);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec2 vDeck; varying vec3 vDeckW, vAcross, vDown;',
      )
      .replace(
        '#include <project_vertex>',
        `vDeck = vec2(position.x, -position.y);
        vDeckW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vAcross = normalMatrix * vec3(1.0, 0.0, 0.0);
        vDown = normalMatrix * vec3(0.0, -1.0, 0.0);
        #include <project_vertex>`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vDeck; varying vec3 vDeckW, vAcross, vDown;
        uniform sampler2D uUnder; uniform float uGrounded;
        ${
          rich
            ? `uniform sampler2D uMirror; uniform highp sampler2D uMirrorDepth;
        uniform mat4 uMirrorPlace, uMirrorBack; uniform float uMirrorOn;`
            : ''
        }
        ${treads}`,
      )
      .replace(
        '#include <shadowmap_pars_fragment>',
        `#include <shadowmap_pars_fragment>\n${rich ? `${softBox}\n${reflection}` : 'float keyLight = 1.0;'}`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        // Treads that are finer than a pixel blend into the plate.
        float plain = smoothstep(0.045, 0.012, max(length(dFdx(vDeck)), length(dFdy(vDeck))));
        float inside = smoothstep(2.98, 2.95, length(vDeck));
        vec3 tread = treads(vDeck) * inside;
        float worn = smoothstep(2.6, 0.6, length(vDeck) + 0.5 * sin(vDeck.x * 3.1) * sin(vDeck.y * 2.3));
        float foot = clamp(4.0 * tread.x * (1.0 - tread.x), 0.0, 1.0);
        // Bare steel on top of each, dirt round its foot.
        diffuseColor.rgb *= 1.0 + plain * (tread.x * (0.42 + 0.3 * worn) - 0.3 * foot);
        float open = mix(1.0, texture2D(uUnder, vDeck / ${(SPAN * 2).toFixed(1)} + 0.5).r, uGrounded);
        // Shade is never plain black: it leans to blue, and light creeps in from its edge.
        diffuseColor.rgb *= mix(vec3(0.035, 0.045, 0.085), vec3(1.0), open);
        ${rich ? 'keyLight = softShade();' : ''}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        normal = normalize(normal - plain * 0.55 * (tread.y * normalize(vAcross) + tread.z * normalize(vDown)));`,
      )
      .replace('#include <lights_fragment_begin>', keyed);
    if (rich)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `if (uMirrorOn > 0.0) {
          vec4 place = uMirrorPlace * vec4(vDeckW, 1.0);
          vec2 at = place.xy / place.w;
          // Each tread bends the picture a little.
          at += plain * tread.yz * vec2(0.0022, 0.0035);
          vec4 seen = mirrored(at);
          float graze = pow(1.0 - clamp(dot(normalize(vViewPosition), normalize(vNormal)), 0.0, 1.0), 2.0);
          float shine = (0.5 + 0.5 * graze) * uMirrorOn;
          // Lamps would be left lying about as loose scraps of light: they are held down.
          vec3 shown = seen.rgb / max(1.0, max(seen.r, max(seen.g, seen.b)) / 0.55);
          // It covers what is under it, dark parts as well as bright ones.
          outgoingLight = outgoingLight * (1.0 - shine * seen.a) + shown * shine * 0.8;
        }
        #include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => `deck${rich}`;
  return material;
}

/** Writes how high above the deck each part hangs. */
const height = () =>
  new ShaderMaterial({
    side: DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uFoot;
      varying float vHigh;
      void main() {
        vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        p = modelMatrix * p;
        vHigh = p.y - uFoot;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      varying float vHigh;
      void main() { gl_FragColor = vec4(max(vHigh, 0.0), 0.0, 0.0, 1.0); }`,
    uniforms: { uFoot: { value: 0 } },
  });

/**
 * How much of the sky each spot of the deck sees past the vehicle: rings of samples, each weighed
 * by the light that the part hanging there keeps away.
 */
const RINGS = 13,
  SPOKES = 11;
const openness = (rich: boolean) => {
  const rings = rich ? RINGS : 8;
  const spokes = rich ? SPOKES : 7;
  const seamSamples = rich ? 18 : 8;
  const grow = rich ? 1.36 : 1.62;
  return new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { uLow: { value: null as Texture | null } },
    vertexShader:
      'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D uLow;
      varying vec2 vUv;
      void main() {
        float kept = 0.0, inner = 0.0, outer = 0.05;
        float turn = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) * 6.2832;
        for (int ring = 0; ring < ${rings}; ring++) {
          float d = (inner + outer) * 0.5;
          float area = 3.14159 * (outer * outer - inner * inner) / ${spokes}.0;
          for (int i = 0; i < ${spokes}; i++) {
            float a = turn + float(ring) * 0.9 + float(i) * ${((Math.PI * 2) / spokes).toFixed(5)};
            vec4 part = texture2D(uLow, vUv + vec2(cos(a), sin(a)) * d / ${(SPAN * 2).toFixed(1)});
            float h = max(part.r, 0.06), r2 = h * h + d * d;
            // Shade a little deeper than true: high parts still count for something.
            kept += part.a * min(area * h * h / (3.14159 * r2 * r2), 0.12) * 2.2;
          }
          inner = outer;
          outer *= ${grow};
        }
        // Where something stands on the deck a dark seam holds the two together.
        float seam = 0.0;
        for (int i = 0; i < ${seamSamples}; i++) {
          float a = turn + float(i) * 2.39996, d = 0.028 * sqrt(float(i) + 0.5);
          vec4 part = texture2D(uLow, vUv + vec2(cos(a), sin(a)) * d / ${(SPAN * 2).toFixed(1)});
          seam += part.a * exp(-part.r * part.r * 60.0) / ${seamSamples}.0;
        }
        gl_FragColor = vec4(vec3(pow(clamp(1.0 - kept, 0.0, 1.0), 2.7) * (1.0 - 0.96 * min(seam * 2.4, 1.0))), 1.0);
      }`,
  });
};

/** Looks at the vehicle from under the deck, once for every change to it. */
class Underside {
  private readonly low: WebGLRenderTarget;
  readonly open: WebGLRenderTarget;
  private readonly height = height();
  private readonly weigh: ShaderMaterial;
  private readonly camera = new OrthographicCamera(-SPAN, SPAN, SPAN, -SPAN, 0, 8);
  private readonly scene = new Scene();
  private readonly flat = new Scene();
  private readonly quad: Mesh;

  constructor(rich = true) {
    const res = rich ? 512 : 256;
    this.low = new WebGLRenderTarget(res, res, {
      type: HalfFloatType,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
    });
    this.open = new WebGLRenderTarget(res, res, {
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: LinearMipmapLinearFilter,
      magFilter: LinearFilter,
    });
    this.weigh = openness(rich);
    this.scene.overrideMaterial = this.height;
    this.scene.matrixWorldAutoUpdate = false;
    const cover = new BufferGeometry();
    cover.setAttribute(
      'position',
      new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
    );
    cover.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
    this.weigh.uniforms.uLow.value = this.low.texture;
    this.quad = new Mesh(cover, this.weigh);
    this.quad.frustumCulled = false;
    this.flat.add(this.quad);
  }

  take(gl: WebGLRenderer, vehicle: Object3D) {
    const { camera, scene } = this;
    // It looks up from below, its picture laid out like the deck: x to the right, z upwards.
    const turn = vehicle.parent!.matrixWorld;
    camera.matrixAutoUpdate = camera.matrixWorldAutoUpdate = false;
    camera.matrixWorld.makeBasis(new Vector3(1, 0, 0), new Vector3(0, 0, 1), new Vector3(0, -1, 0));
    camera.matrixWorld.setPosition(0, -0.5, 0);
    camera.matrixWorld.premultiply(turn);
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    this.height.uniforms.uFoot.value = turn.elements[13];
    // Borrowed, not moved: the vehicle keeps its place in the real scene.
    scene.children = [vehicle];
    const before = gl.getRenderTarget(),
      shadows = gl.shadowMap.autoUpdate,
      alpha = gl.getClearAlpha();
    gl.shadowMap.autoUpdate = false;
    gl.setClearAlpha(0);
    gl.setRenderTarget(this.low);
    gl.clear();
    gl.render(scene, camera);
    gl.setRenderTarget(this.open);
    gl.render(this.flat, camera);
    gl.setRenderTarget(before);
    gl.setClearAlpha(alpha);
    gl.shadowMap.autoUpdate = shadows;
    scene.children = [];
  }

  dispose() {
    for (const thing of [this.low, this.open, this.height, this.weigh, this.quad.geometry])
      thing.dispose();
  }
}

const eye = new Vector3(),
  ahead = new Vector3(),
  size = new Vector2();
/** Films the vehicle as it hangs head down in the deck. */
class Mirror {
  readonly picture = new WebGLRenderTarget(1, 1, {
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
  });
  private readonly camera = new PerspectiveCamera();
  private lit = false;
  get depth() {
    return this.picture.depthTexture;
  }

  constructor() {
    // As in `Picture`: finished colours, so that no shader has to be made twice.
    (this.picture as { isXRRenderTarget?: boolean }).isXRRenderTarget = true;
    this.picture.texture.colorSpace = SRGBColorSpace;
    this.picture.texture.internalFormat = 'RGBA8';
    this.picture.depthTexture = new DepthTexture(1, 1, UnsignedIntType);
    this.camera.layers.set(MIRRORED);
  }

  film(gl: WebGLRenderer, scene: Scene, own: Camera, place: Matrix4) {
    if (!this.lit) {
      this.lit = true;
      scene.traverse((o) => {
        if ((o as Light).isLight) o.layers.enable(MIRRORED);
      });
    }
    gl.getDrawingBufferSize(size);
    const [w, h] = [Math.ceil(size.x / 2), Math.ceil(size.y / 2)];
    if (this.picture.width !== w || this.picture.height !== h) this.picture.setSize(w, h);
    const { camera } = this;
    own.updateMatrixWorld();
    eye.setFromMatrixPosition(own.matrixWorld);
    own.getWorldDirection(ahead);
    camera.position.set(eye.x, -eye.y, eye.z);
    const { elements } = own.matrixWorld;
    camera.up.set(elements[4], -elements[5], elements[6]);
    camera.lookAt(eye.x + ahead.x, -eye.y - ahead.y, eye.z + ahead.z);
    camera.updateMatrixWorld();
    // Seen in a mirror left is right, also in a picture that is shifted to one side.
    camera.projectionMatrix.copy(own.projectionMatrix);
    camera.projectionMatrix.elements[8] *= -1;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    place
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(camera.projectionMatrix)
      .multiply(camera.matrixWorldInverse);
    const before = gl.getRenderTarget(),
      shadows = gl.shadowMap.autoUpdate,
      alpha = gl.getClearAlpha(),
      { background } = scene;
    scene.background = null;
    gl.shadowMap.autoUpdate = false;
    gl.setClearAlpha(0);
    gl.setRenderTarget(this.picture);
    gl.clear();
    gl.render(scene, camera);
    gl.setRenderTarget(before);
    gl.setClearAlpha(alpha);
    gl.shadowMap.autoUpdate = shadows;
    scene.background = background;
  }

  dispose() {
    this.picture.dispose();
  }
}

/**
 * Sets a vehicle down on the deck: the shade under it, and on high quality its reflection.
 * `hull` is a new object whenever the vehicle has changed, `lift` its height in a fall.
 */
export function Grounding({
  deck,
  vehicle,
  hull,
}: {
  deck: Deck;
  vehicle: RefObject<Object3D | null>;
  hull: () => unknown;
}) {
  const rich = useQuality() === 'high';
  const under = useMemo(() => new Underside(rich), [rich]),
    mirror = useMemo(() => (rich ? new Mirror() : null), [rich]);
  const seen = useMemo<{ hull: unknown }>(() => ({ hull: null }), [vehicle, rich]);
  useEffect(
    () => () => {
      deck.uUnder.value = deck.uMirror.value = deck.uMirrorDepth.value = null;
      deck.uGrounded.value = deck.uMirrorOn.value = 0;
      under.dispose();
      mirror?.dispose();
    },
    [deck, under, mirror],
  );
  useFrame(({ gl, scene, camera }) => {
    const body = vehicle.current,
      shape = hull();
    if (!body || !shape) return;
    if (seen.hull !== shape) {
      seen.hull = shape;
      const { y } = body.position;
      // At rest, as it was measured.
      body.position.y = 0;
      body.updateWorldMatrix(true, true);
      under.take(gl, body);
      body.position.y = y;
      body.updateWorldMatrix(true, true);
      if (rich) body.traverse((o) => o.layers.enable(MIRRORED));
      deck.uUnder.value = under.open.texture;
    }
    deck.uGrounded.value = Math.exp(-body.position.y * 2.6);
    deck.uMirrorOn.value = rich ? 1 : 0;
    if (!rich || !mirror) return;
    mirror.film(gl, scene, camera, deck.uMirrorPlace.value);
    deck.uMirrorBack.value.copy(deck.uMirrorPlace.value).invert();
    deck.uMirror.value = mirror.picture.texture;
    deck.uMirrorDepth.value = mirror.depth;
  });
  return null;
}
