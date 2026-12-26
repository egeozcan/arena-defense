import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  BufferAttribute,
  BufferGeometry,
  type Camera,
  Color,
  CustomBlending,
  DepthStencilFormat,
  DepthTexture,
  DstColorFactor,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  Mesh,
  type OrthographicCamera,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Texture,
  UnsignedInt248Type,
  Vector2,
  Vector3,
  Vector4,
  type WebGLRenderer,
  WebGLRenderTarget,
  ZeroFactor,
} from 'three';
import { useCalm, useQuality } from './motion';
import { BRIGHT, COVER, DEVELOP, OCCLUSION, SHADE, SMOOTH, SPREAD } from './picture-shaders';

/** How a view is developed. */
export interface Look {
  /** How far corners darken, in metres, how much, and toward which colour. */
  reach: number;
  deep: number;
  shade: string;
  /** Strength of the shadows clouds draw over the land. */
  clouds?: number;
  bloom: number;
  /** Brightness from which things glow. */
  from: number;
  /** Radius of what is out of focus, as a share of the picture's height. */
  blur?: number;
  /** Near start and end, far start and end of the soft parts, in metres. */
  focus?: [number, number, number, number];
  /** Half the size of a piece of land that lies in the light and stays sharp; `focus` counts from its edge. */
  sharp?: [number, number];
  /** How far the air takes the colours of everything beyond that piece. */
  air?: number;
  /** How far the ground and the land are brushed flat, so that small detail is the vehicles' own. */
  calm?: number;
  /** The colour of that air by day, seen from the ground. Without it the land around lies in shade. */
  haze?: string;
  /** Lifts what lies between dark and bright: 1 leaves it, less makes it lighter. */
  middle?: number;
  contrast: number;
  vibrance: number;
  /** Added to dark and to bright parts. */
  low: [number, number, number];
  high: [number, number, number];
  rim: number;
}

export const OVERVIEW: Look = {
  reach: 1.9,
  deep: 1.3,
  shade: '#5a4a72',
  clouds: 0.4,
  bloom: 0.5,
  from: 0.86,
  blur: 0.0015,
  focus: [-2, -1, 3, 30],
  middle: 0.9,
  contrast: 0.34,
  vibrance: 0.24,
  // The same warm sun and violet shade as from the driver's seat.
  low: [0.004, -0.004, 0.01],
  high: [0.034, 0.016, -0.022],
  rim: 0,
  air: 0.7,
  calm: 0.85,
};
export const DRIVING: Look = {
  ...OVERVIEW,
  reach: 0.8,
  deep: 1.15,
  shade: '#3d3355',
  clouds: 0.26,
  blur: 0,
  middle: 0.94,
  contrast: 0.32,
  vibrance: 0.14,
  low: [-0.006, -0.002, 0.022],
  high: [0.022, 0.008, -0.022],
  rim: 0.34,
  air: 0.8,
  calm: 0,
  haze: '#c6dcea',
};
export const GARAGE: Look = {
  reach: 0.55,
  deep: 1.05,
  shade: '#3a2f4c',
  bloom: 0.55,
  from: 0.88,
  blur: 0.0085,
  focus: [0, 0.1, 100, 200],
  middle: 0.9,
  contrast: 0.24,
  vibrance: 0.12,
  low: [-0.004, -0.002, 0.016],
  high: [0.02, 0.008, -0.014],
  rim: 0.36,
};
export const STAGE: Look = {
  ...OVERVIEW,
  calm: 0,
  reach: 0.75,
  deep: 0.95,
  shade: '#3d3355',
  clouds: 0,
  bloom: 0.5,
  from: 0.88,
  blur: 0.0034,
  focus: [0, 0.1, 40, 130],
  middle: 1,
  contrast: 0.22,
  vibrance: 0.18,
  low: [-0.006, -0.002, 0.022],
  high: [0.022, 0.008, -0.022],
  rim: 0.32,
};

const cover = new BufferGeometry().setAttribute(
  'position',
  new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
);
const pass = (fragmentShader: string, uniforms: Record<string, unknown>) =>
  new ShaderMaterial({
    vertexShader: COVER,
    fragmentShader,
    uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])),
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
const buffer = (type?: typeof HalfFloatType) =>
  new WebGLRenderTarget(1, 1, {
    depthBuffer: false,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    ...(type && { type }),
  });
const LEVELS = 4;

/**
 * Develops the picture like a photograph. The scene is drawn into a buffer first; between its solid
 * and its transparent things the corners darken, and at the end come glow, lens and colour.
 */
class Darkroom {
  readonly picture = new WebGLRenderTarget(1, 1, { samples: 4, stencilBuffer: true });
  private readonly depth = new DepthTexture(1, 1, UnsignedInt248Type);
  private readonly open = buffer();
  private readonly smooth = buffer();
  private readonly glow = Array.from({ length: LEVELS }, () => [buffer(), buffer()]);
  private readonly shared = {
    uDepth: this.depth,
    uUnproject: new Matrix4(),
    uWorld: new Matrix4(),
  };
  private readonly half = new Vector2();
  private readonly occlusion = pass(OCCLUSION, {
    ...this.shared,
    uTexel: this.half,
    uReach: 1,
    uScale: 1,
    uFlat: 0,
  });
  private readonly average = pass(SMOOTH, {
    ...this.shared,
    uMap: this.open.texture,
    uTexel: this.half,
    uReach: 1,
  });
  private readonly bright = pass(BRIGHT, {
    uMap: this.picture.texture,
    uTexel: this.half,
    uFrom: 0.9,
  });
  private readonly spread = pass(SPREAD, {
    uMap: null,
    uAdd: null,
    uTexel: new Vector2(),
    uKeep: 0,
  });
  private readonly develop = pass(DEVELOP, {
    ...this.shared,
    uMap: this.picture.texture,
    uGlow: this.glow[0][0].texture,
    uTexel: new Vector2(),
    uBloom: 0,
    uFocus: new Vector4(),
    uBlur: 0,
    uSharp: new Vector2(),
    uMiddle: 1,
    uContrast: 0,
    uVibrance: 0,
    uLow: new Vector3(),
    uHigh: new Vector3(),
    uRim: 0,
    uAir: 0,
    uCalm: 0,
    uStroke: 0,
    uHaze: new Vector4(),
  });
  /** Lies in the scene and is drawn between its solid and its transparent things. */
  readonly shade: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly quad = new Mesh(cover, this.occlusion);
  private readonly stage = new Scene();
  private readonly black = new Texture();
  private camera: Camera | null = null;

  constructor() {
    const { picture } = this;
    this.depth.format = DepthStencilFormat;
    picture.depthTexture = this.depth;
    // Makes three treat the buffer as the screen: finished colours, not linear light.
    (picture as { isXRRenderTarget?: boolean }).isXRRenderTarget = true;
    picture.texture.colorSpace = SRGBColorSpace;
    picture.texture.internalFormat = 'RGBA8';
    this.quad.frustumCulled = false;
    this.stage.add(this.quad);
    const material = pass(SHADE, {
      ...this.shared,
      uMap: this.smooth.texture,
      uOn: 0,
      uDeep: 1,
      uShade: new Color(),
      uClouds: 0,
      uTime: 0,
      uStage: new Vector2(),
    });
    material.transparent = true;
    material.blending = CustomBlending;
    material.blendSrc = DstColorFactor;
    material.blendDst = ZeroFactor;
    this.shade = new Mesh(cover, material);
    this.shade.frustumCulled = false;
    this.shade.renderOrder = -10;
    this.shade.raycast = () => {};
    this.shade.onBeforeRender = (gl, _scene, camera) => this.darken(gl, camera);
  }

  setLook(look: Look) {
    const { uniforms: u } = this.develop;
    u.uBloom.value = look.bloom;
    u.uFocus.value.set(...(look.focus ?? [-2, -1, 1e5, 1e6]));
    u.uSharp.value.set(...(look.sharp ?? [0, 0]));
    u.uBlur.value = (look.blur ?? 0) * this.picture.height;
    u.uMiddle.value = look.middle ?? 1;
    u.uContrast.value = look.contrast;
    u.uVibrance.value = look.vibrance;
    u.uLow.value.set(...look.low);
    u.uHigh.value.set(...look.high);
    u.uRim.value = look.rim;
    u.uAir.value = look.air ?? 0;
    u.uCalm.value = look.calm ?? 0;
    u.uStroke.value = this.picture.height * 0.0042;
    const haze = new Color(look.haze ?? '#000').convertLinearToSRGB();
    u.uHaze.value.set(haze.r, haze.g, haze.b, look.haze ? 1 : 0);
    this.bright.uniforms.uFrom.value = look.from;
    this.occlusion.uniforms.uReach.value = this.average.uniforms.uReach.value = look.reach;
    const shade = this.shade.material.uniforms;
    shade.uDeep.value = look.deep;
    // Mixed in display colours, like everything here.
    shade.uShade.value.set(look.shade).convertLinearToSRGB();
    shade.uClouds.value = look.clouds ?? 0;
    // From the ground the sun lies on everything alike.
    shade.uStage.value.set(...((!look.haze && look.sharp) || [0, 0]));
  }

  setSize(width: number, height: number) {
    if (this.picture.width === width && this.picture.height === height) return;
    this.picture.setSize(width, height);
    const [w, h] = [Math.ceil(width / 2), Math.ceil(height / 2)];
    this.open.setSize(w, h);
    this.smooth.setSize(w, h);
    this.half.set(1 / w, 1 / h);
    this.develop.uniforms.uTexel.value.set(1 / width, 1 / height);
    this.glow.forEach((pair, i) => {
      for (const target of pair)
        target.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1)));
    });
  }

  private run(gl: WebGLRenderer, material: ShaderMaterial, target: WebGLRenderTarget | null) {
    this.quad.material = material;
    gl.setRenderTarget(target);
    gl.render(this.stage, this.camera!);
  }

  /** Called in the middle of drawing the scene. */
  private darken(gl: WebGLRenderer, camera: Camera) {
    const target = gl.getRenderTarget(),
      { uOn } = this.shade.material.uniforms;
    // Something else is drawing the scene, to warm up or for a reflection.
    uOn.value = target === this.picture ? 1 : 0;
    if (target !== this.picture) return;
    // The depths drawn so far, one for each pixel.
    const context = gl.getContext() as WebGL2RenderingContext;
    const { __webglFramebuffer: plain, __webglMultisampledFramebuffer: many } = gl.properties.get(
      target,
    ) as Record<string, WebGLFramebuffer>;
    const { width, height } = target;
    if (many) {
      gl.state.bindFramebuffer(context.READ_FRAMEBUFFER, many);
      gl.state.bindFramebuffer(context.DRAW_FRAMEBUFFER, plain);
      context.blitFramebuffer(
        0,
        0,
        width,
        height,
        0,
        0,
        width,
        height,
        context.DEPTH_BUFFER_BIT,
        context.NEAREST,
      );
      gl.state.bindFramebuffer(context.READ_FRAMEBUFFER, null);
    }
    this.camera = camera;
    this.shared.uUnproject.copy(camera.projectionMatrixInverse);
    this.shared.uWorld.copy(camera.matrixWorld);
    const { uniforms } = this.occlusion;
    uniforms.uScale.value = camera.projectionMatrix.elements[5] / 2;
    uniforms.uFlat.value = (camera as OrthographicCamera).isOrthographicCamera ? 1 : 0;
    const shadows = gl.shadowMap.autoUpdate;
    gl.shadowMap.autoUpdate = false;
    this.run(gl, this.occlusion, this.open);
    this.run(gl, this.average, this.smooth);
    gl.shadowMap.autoUpdate = shadows;
    gl.setRenderTarget(target);
  }

  finish(gl: WebGLRenderer, camera: Camera) {
    this.camera = camera;
    this.run(gl, this.bright, this.glow[0][0]);
    const { uMap, uAdd, uTexel, uKeep } = this.spread.uniforms;
    const spread = (from: WebGLRenderTarget, to: WebGLRenderTarget, add?: WebGLRenderTarget) => {
      uMap.value = from.texture;
      uAdd.value = add?.texture ?? this.black;
      uKeep.value = add ? 1 : 0;
      uTexel.value.set(1 / from.width, 1 / from.height);
      this.run(gl, this.spread, to);
    };
    // Smaller and smaller, then back up: a wide glow around a bright core.
    for (let i = 1; i < LEVELS; i++) spread(this.glow[i - 1][0], this.glow[i][0]);
    for (let i = LEVELS - 1; i > 0; i--)
      spread(this.glow[i][i === LEVELS - 1 ? 0 : 1], this.glow[i - 1][1], this.glow[i - 1][0]);
    this.develop.uniforms.uGlow.value = this.glow[0][1].texture;
    this.run(gl, this.develop, null);
  }

  tick(seconds: number) {
    this.shade.material.uniforms.uTime.value = seconds;
  }

  dispose() {
    for (const thing of [
      this.picture,
      this.depth,
      this.open,
      this.smooth,
      ...this.glow.flat(),
      this.occlusion,
      this.average,
      this.bright,
      this.spread,
      this.develop,
      this.shade.material,
    ])
      thing.dispose();
  }
}

const size = new Vector2();
/**
 * Both quality settings draw at priority 1, after the screen-space passes.
 * `camera` can film with a camera of its own and `look` may change from frame to frame.
 */
export function Picture({ look, camera }: { look: Look | (() => Look); camera?: Camera }) {
  const rich = useQuality() === 'high';
  return rich ? <Developed look={look} camera={camera} /> : <Plain camera={camera} />;
}

function Plain({ camera }: { camera?: Camera }) {
  useFrame(({ gl, scene, camera: own }) => gl.render(scene, camera ?? own), 1);
  return null;
}

function Developed({ look, camera }: { look: Look | (() => Look); camera?: Camera }) {
  const calm = useCalm();
  const room = useMemo(() => new Darkroom(), []);
  const time = useRef(0);
  const { width, height } = useThree((state) => state.size);
  useEffect(() => () => room.dispose(), [room]);
  // Off screen the canvas shrinks to a dot, and the buffers give their memory back with it.
  useEffect(() => {
    if (width <= 1 || height <= 1) room.setSize(1, 1);
  }, [room, width, height]);
  useFrame(({ gl, scene, camera: own }, delta) => {
    const eye = camera ?? own;
    gl.getDrawingBufferSize(size);
    room.setSize(size.x, size.y);
    room.setLook(typeof look === 'function' ? look() : look);
    if (!calm) room.tick((time.current += Math.min(delta, 0.05)));
    gl.setRenderTarget(room.picture);
    gl.render(scene, eye);
    room.finish(gl, eye);
  }, 1);
  return <primitive object={room.shade} dispose={null} />;
}
