import { Mesh, type Material, type Object3D } from 'three';

export const DRIVER_NEAR = 0.06;
const CAB_LIMIT = 0.24;

/** Reserve the first part of the depth buffer for the driver's own model.
 * The remap preserves perspective and depth order between its moving parts.
 * World positions, shadow maps and the muzzle used for shots are unchanged. */
export const CAB_DEPTH = `gl_Position.z = mix(-gl_Position.w, gl_Position.z, ${1 - DRIVER_NEAR / CAB_LIMIT});`;

export const cabVertex = (source: string) =>
  source.replace('#include <project_vertex>', `#include <project_vertex>\n${CAB_DEPTH}`);

/** The rear cutter shares exterior geometry and paint with the rest of the
 * fleet. Give just the driver's copy the same depth range as the dashboard. */
export function rearView(root: Object3D) {
  const paints = new Map<Material, Material>();
  const originals = new Map<Mesh, Material | Material[]>();
  const paint = (source: Material) => {
    let copy = paints.get(source);
    if (!copy) {
      copy = source.clone();
      copy.customProgramCacheKey = () => source.customProgramCacheKey() + '-rear';
      copy.onBeforeCompile = function (shader, renderer) {
        source.onBeforeCompile.call(this, shader, renderer);
        shader.vertexShader = cabVertex(shader.vertexShader);
      };
      paints.set(source, copy);
    }
    return copy;
  };
  root.traverseVisible((part) => {
    if (!(part instanceof Mesh)) return;
    const source = part.material;
    originals.set(part, source);
    part.material = Array.isArray(source) ? source.map(paint) : paint(source);
  });
  return () => {
    for (const [part, source] of originals) part.material = source;
    for (const copy of paints.values()) copy.dispose();
  };
}
