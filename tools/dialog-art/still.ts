import {
  CustomBlending,
  DirectionalLight,
  EquirectangularReflectionMapping,
  Box3,
  Color,
  Group,
  HalfFloatType,
  Mesh,
  MeshPhysicalMaterial,
  OneFactor,
  OrthographicCamera,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Sphere,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { Random } from '../../src/sim/data';
import { vehicleReflections } from '../../src/render/vehicle-finishes';

export interface View {
  /** Where the camera stands and what it looks at. */
  from: [number, number, number];
  to: [number, number, number];
  fov: number;
}

/**
 * A still of a model on a transparent ground. The picture is the mean of many, each lit by the sun
 * from a slightly different place and by one patch of the sky, all with shadows. That gives soft
 * shadows, darkness in the corners and smooth edges, which a single game frame cannot afford.
 */
export async function photograph(model: Group, view: View, passes = 48) {
  const [width, height] = [window.innerWidth, window.innerHeight];
  const gl = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  gl.setPixelRatio(devicePixelRatio);
  gl.setSize(width, height);
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = PCFShadowMap;
  gl.setClearColor(0, 0);
  document.getElementById('root')!.append(gl.domElement);

  const env = vehicleReflections();
  env.mapping = EquirectangularReflectionMapping;
  model.traverse((o) => {
    if (!(o instanceof Mesh) || !(o.material instanceof MeshPhysicalMaterial)) return;
    o.material.envMap = env;
    o.material.envMapIntensity = o.material.metalness > 0.4 ? 1.05 : 0.5;
  });
  const scene = new Scene();
  scene.add(model);
  model.updateMatrixWorld(true);
  const ball = new Box3().setFromObject(model).getBoundingSphere(new Sphere());

  const lamp = (size: number) => {
    const light = new DirectionalLight('#fff', 1);
    light.castShadow = true;
    light.shadow.mapSize.set(size, size);
    const r = ball.radius * 1.02;
    Object.assign(light.shadow.camera, { left: -r, right: r, top: r, bottom: -r });
    light.shadow.camera.near = 0.01;
    light.shadow.camera.far = ball.radius * 6;
    light.shadow.normalBias = 0.012 * ball.radius;
    light.shadow.bias = -0.0004;
    light.target.position.copy(ball.center);
    scene.add(light, light.target);
    return light;
  };
  const sun = lamp(2048),
    sky = lamp(1024),
    rim = lamp(1024);

  const camera = new PerspectiveCamera(view.fov, width / height, 0.05, 100);
  camera.position.set(...view.from);
  camera.lookAt(...view.to);
  // The key light comes over the left shoulder of whoever looks, wherever the camera stands.
  const [right, up, toward] = [new Vector3(), new Vector3(), new Vector3()];
  camera.updateMatrixWorld();
  camera.matrixWorld.extractBasis(right, up, toward);
  const way = (x: number, y: number, z: number) =>
    new Vector3().addScaledVector(right, x).addScaledVector(up, y).addScaledVector(toward, z);
  const stand = (light: DirectionalLight, direction: Vector3) =>
    light.position
      .copy(direction)
      .normalize()
      .multiplyScalar(ball.radius * 3)
      .add(ball.center);

  const ratio = gl.getPixelRatio();
  const size = [width * ratio, height * ratio] as const;
  const frame = new WebGLRenderTarget(...size, { type: HalfFloatType, samples: 4 });
  const sum = new WebGLRenderTarget(...size, { type: HalfFloatType });
  const flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const vertexShader =
    'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const quad = new Mesh(new PlaneGeometry(2, 2));
  const page = new Scene();
  page.add(quad);
  const mean = new ShaderMaterial({
    uniforms: { picture: { value: frame.texture }, share: { value: 1 / passes } },
    vertexShader,
    fragmentShader:
      'uniform sampler2D picture; uniform float share; varying vec2 at; void main() { gl_FragColor = texture2D(picture, at) * share; }',
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneFactor,
    depthTest: false,
    transparent: true,
  });
  const develop = new ShaderMaterial({
    uniforms: { picture: { value: sum.texture } },
    vertexShader,
    // The game's filmic curve on the colour alone, so that soft edges keep their colour.
    fragmentShader: `uniform sampler2D picture; varying vec2 at;
      vec3 curve(vec3 v) {
        vec3 a = v * (v + 0.0245786) - 0.000090537;
        vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
        return a / b;
      }
      void main() {
        vec4 c = texture2D(picture, at);
        vec3 rgb = c.rgb / max(c.a, 0.001) / 0.47;
        rgb = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * rgb;
        rgb = curve(rgb);
        rgb = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * rgb;
        rgb = clamp(rgb, 0.0, 1.0);
        rgb = mix(rgb * 12.92, 1.055 * pow(rgb, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, rgb));
        gl_FragColor = vec4(rgb * c.a, c.a);
      }`,
    depthTest: false,
    transparent: true,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneFactor,
  });

  gl.autoClear = false;
  gl.setRenderTarget(sum);
  gl.clear();
  const rng = new Random(4711);
  const warm = new Color('#ffdcab'),
    cool = new Color('#c3d5f4'),
    earth = new Color('#d9a068');
  for (let i = 0; i < passes; i++) {
    const [a, r] = [i * 2.39996, Math.sqrt((i + 0.5) / passes)];
    // The sun is a disc, the sky a dome.
    stand(sun, way(-0.62 + Math.cos(a) * r * 0.13, 0.86 + Math.sin(a) * r * 0.13, 0.78));
    sun.color.copy(warm);
    sun.intensity = 4.1;
    const height = 1 - ((i * 0.618034) % 1) * 1.5;
    const flatness = Math.sqrt(Math.max(0, 1 - height * height));
    const turn = rng.next() * Math.PI * 2;
    stand(sky, way(Math.cos(turn) * flatness, height, Math.sin(turn) * flatness));
    sky.color.copy(height > 0 ? cool : earth);
    sky.intensity = height > 0 ? 4.2 : 2.6;
    stand(rim, way(0.85 + rng.next() * 0.15, 0.55, -0.75));
    rim.color.set('#ffe3b8');
    rim.intensity = 2.1;
    camera.setViewOffset(...size, rng.next() - 0.5, rng.next() - 0.5, ...size);
    gl.setRenderTarget(frame);
    gl.clear();
    gl.render(scene, camera);
    quad.material = mean as never;
    gl.setRenderTarget(sum);
    gl.render(page, flat);
    if (i % 8 === 7) await new Promise((done) => setTimeout(done, 0));
  }
  quad.material = develop as never;
  gl.setRenderTarget(null);
  gl.clear();
  gl.render(page, flat);
}
