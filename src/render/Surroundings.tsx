import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  CubeCamera,
  type Light,
  LinearFilter,
  LinearMipmapLinearFilter,
  type Object3D,
  type PerspectiveCamera,
  type Texture,
  SRGBColorSpace,
  WebGLCubeRenderTarget,
} from 'three';
import { useQuality } from './motion';

/** What stands still around the arena, as seen from its middle. For mirrors and puddles. */
export const surroundings = {
  map: { value: null as Texture | null },
  /** 1 once the picture is complete. */
  ready: { value: 0 },
};

const STILL = 1;
const SIZE = 512;

/**
 * Photographs everything marked `userData.still` in six directions, once, one direction a frame.
 * Vehicles and balloons stay out of the picture, or their ghosts would stay in it.
 */
export function Surroundings({ height = 2.4 }: { height?: number }) {
  const size = useQuality() === 'high' ? SIZE : SIZE / 2;
  const camera = useMemo(() => {
    const target = new WebGLCubeRenderTarget(size, {
      minFilter: LinearMipmapLinearFilter,
      magFilter: LinearFilter,
      generateMipmaps: true,
    });
    // As in `Picture`: three fills it with finished colours, ready to be shown.
    (target as { isXRRenderTarget?: boolean }).isXRRenderTarget = true;
    target.texture.colorSpace = SRGBColorSpace;
    target.texture.internalFormat = 'RGBA8';
    const cube = new CubeCamera(0.3, 320, target);
    cube.position.set(0, height, 0);
    return cube;
  }, [height, size]);
  const progress = useMemo(() => ({ frame: -4 }), [camera]);
  useEffect(() => {
    surroundings.ready.value = 0;
    return () => {
      surroundings.ready.value = 0;
      surroundings.map.value = null;
      camera.renderTarget.dispose();
    };
  }, [camera]);
  useFrame(({ gl, scene }) => {
    const side = progress.frame;
    if (side > 5) return;
    progress.frame++;
    if (side < 0) return;
    if (!side) {
      camera.coordinateSystem = gl.coordinateSystem;
      camera.updateCoordinateSystem();
      camera.updateMatrixWorld();
      for (const eye of camera.children) eye.layers.set(STILL);
      scene.traverse((o: Object3D) => {
        if ((o as Light).isLight) o.layers.enable(STILL);
        if (o.userData.still) o.traverse((part) => part.layers.enable(STILL));
      });
    }
    const { renderTarget } = camera,
      target = gl.getRenderTarget(),
      shadows = gl.shadowMap.autoUpdate;
    gl.shadowMap.autoUpdate = false;
    renderTarget.texture.generateMipmaps = side === 5;
    gl.setRenderTarget(renderTarget, side);
    gl.clear();
    gl.render(scene, camera.children[side] as PerspectiveCamera);
    gl.setRenderTarget(target);
    gl.shadowMap.autoUpdate = shadows;
    if (side < 5) return;
    surroundings.map.value = renderTarget.texture;
    surroundings.ready.value = 1;
  });
  return null;
}

/** For shaders: light from direction `r`, blurred by `blur` halvings, or `other` for want of a picture. */
export const SURROUND = /* glsl */ `
  uniform samplerCube uAround;
  uniform float uAroundReady;
  vec3 around(vec3 r, vec3 other, float blur) {
    return uAroundReady > 0.5 ? textureLod(uAround, r, blur).rgb : other;
  }`;
export const surroundUniforms = { uAround: surroundings.map, uAroundReady: surroundings.ready };
