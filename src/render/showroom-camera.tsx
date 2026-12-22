import { useEffect, useRef, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  Fog,
  InstancedMesh,
  Material,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  Vector3,
  type Object3D,
} from 'three';

/** CSS pixels covered by the interface on each side of the canvas. */
export interface FreeArea {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** What the camera, the turntable and the pointer share between frames. */
export interface Stage {
  /** Outline of the vehicle in turntable space, as x, y, z triples. */
  hull: Float32Array | null;
  /** Resting angle of the turntable, including what the player dragged. */
  base: number;
  pitch: number;
  zoom: number;
}

export const SWAY = 0.3;
const MARGIN = 1.03;
const SECTORS = 48;
const SLABS = 32;

/**
 * The outermost vertex in every cell of a cylinder around the turntable's axis,
 * at the lowest and highest point of the cell. That is a few hundred points, yet it frames booms, cables and wide
 * headers tightly from any angle, which a plain box would not.
 */
export function measureHull(group: Object3D) {
  group.updateWorldMatrix(true, true);
  const toLocal = new Matrix4().copy(group.matrixWorld).invert();
  const matrix = new Matrix4();
  const instance = new Matrix4();
  const point = new Vector3();
  const cells = SECTORS * SLABS;
  const reach = new Float32Array(cells).fill(-1);
  const low = new Float32Array(cells).fill(Infinity);
  const high = new Float32Array(cells).fill(-Infinity);
  const outer = new Float32Array(cells * 2);
  const points: number[] = [];
  let top = 0.1;
  const add = () => {
    // Whatever pokes through the turntable is out of sight.
    points.push(point.x, Math.max(0, point.y), point.z);
    top = Math.max(top, point.y);
  };
  group.traverseVisible((object) => {
    if (!(object instanceof Mesh)) return;
    const material = object.material as Material;
    if (material.transparent && !material.depthWrite) return;
    matrix.multiplyMatrices(toLocal, object.matrixWorld);
    const position = object.geometry.attributes.position;
    if (object instanceof InstancedMesh) {
      object.geometry.computeBoundingBox();
      const { min, max } = object.geometry.boundingBox!;
      for (let i = 0; i < object.count; i++) {
        object.getMatrixAt(i, instance);
        instance.premultiply(matrix);
        for (let corner = 0; corner < 8; corner++) {
          point.set(
            corner & 1 ? max.x : min.x,
            corner & 2 ? max.y : min.y,
            corner & 4 ? max.z : min.z,
          );
          point.applyMatrix4(instance);
          add();
        }
      }
    } else
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i).applyMatrix4(matrix);
        add();
      }
  });
  for (let i = 0; i < points.length; i += 3) {
    const x = points[i],
      y = points[i + 1],
      z = points[i + 2];
    const slab = Math.min(SLABS - 1, Math.floor((y / top) * SLABS));
    const turn = Math.atan2(z, x) / (Math.PI * 2) + 0.5;
    const cell = slab * SECTORS + Math.min(SECTORS - 1, Math.floor(turn * SECTORS));
    low[cell] = Math.min(low[cell], y);
    high[cell] = Math.max(high[cell], y);
    const radius = Math.sqrt(x * x + z * z);
    if (radius <= reach[cell]) continue;
    reach[cell] = radius;
    outer[cell * 2] = x;
    outer[cell * 2 + 1] = z;
  }
  const used = [];
  for (let cell = 0; cell < cells; cell++)
    if (reach[cell] >= 0)
      for (const y of [low[cell], high[cell]]) used.push(outer[cell * 2], y, outer[cell * 2 + 1]);
  return Float32Array.from(used);
}

/**
 * The closest camera position from which every hull point, at every angle in
 * the turntable's sway, projects inside a window of the given half tangents.
 * Each edge of the window is a plane, so the answer is exact.
 */
function fit(
  hull: Float32Array,
  base: number,
  sway: number,
  pitch: number,
  tanX: number,
  tanY: number,
  out: Vector3,
) {
  const sin = Math.sin(pitch),
    cos = Math.cos(pitch);
  let right = -Infinity,
    left = Infinity,
    up = -Infinity,
    down = Infinity;
  const steps = sway ? 5 : 1;
  for (let step = 0; step < steps; step++) {
    const angle = base + (steps > 1 ? sway * (step / 2 - 1) : 0);
    const c = Math.cos(angle),
      s = Math.sin(angle);
    for (let i = 0; i < hull.length; i += 3) {
      const x = hull[i] * c + hull[i + 2] * s;
      const z = hull[i + 2] * c - hull[i] * s;
      const y = hull[i + 1];
      // Depth away from the camera, and height on the picture plane.
      const f = -z * cos - y * sin;
      const v = y * cos - z * sin;
      right = Math.max(right, x - tanX * f);
      left = Math.min(left, x + tanX * f);
      up = Math.max(up, v - tanY * f);
      down = Math.min(down, v + tanY * f);
    }
  }
  const depth = Math.min((left - right) / (2 * tanX), (down - up) / (2 * tanY), -6);
  const x = (left + right) / 2;
  const v = (up + down) / 2;
  // Back from (right, up, forward) to world axes.
  return out.set(x, v * cos - depth * sin, -v * sin - depth * cos);
}

const damp = (rate: number, dt: number) => -Math.expm1(-rate * dt);

/** Keeps the whole vehicle inside the part of the screen the panels leave free. */
export function CameraRig({
  stage,
  free,
  still,
}: {
  stage: RefObject<Stage>;
  free: FreeArea;
  still: boolean;
}) {
  const goal = useRef(new Vector3());
  const now = useRef({ ready: false, width: 0, height: 0, x: 0, y: 0, pitch: 0, zoom: 1 });
  const solved = useRef<unknown[]>([]);
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);

  // Dragging turns the turntable rather than the camera, so the player can see
  // all sides of a vehicle without ever looking out of the open side of the set.
  useEffect(() => {
    const canvas = gl.domElement;
    const pointers = new Map<number, { x: number; y: number }>();
    let spread = 0;
    const gap = () => {
      const [a, b] = [...pointers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const zoomBy = (factor: number) => {
      stage.current.zoom = Math.min(1.7, Math.max(0.85, stage.current.zoom * factor));
      invalidate();
    };
    const down = (event: PointerEvent) => {
      if (event.button > 0) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      canvas.setPointerCapture(event.pointerId);
      canvas.style.cursor = 'grabbing';
      if (pointers.size === 2) spread = gap();
    };
    const move = (event: PointerEvent) => {
      const last = pointers.get(event.pointerId);
      if (!last) return;
      const dx = event.clientX - last.x,
        dy = event.clientY - last.y;
      last.x = event.clientX;
      last.y = event.clientY;
      if (pointers.size === 2) {
        const next = gap();
        if (spread > 0) zoomBy(next / spread);
        spread = next;
      } else {
        stage.current.base += dx * 0.009;
        stage.current.pitch = Math.min(0.55, Math.max(0.06, stage.current.pitch + dy * 0.003));
        invalidate();
      }
    };
    const up = (event: PointerEvent) => {
      pointers.delete(event.pointerId);
      if (!pointers.size) canvas.style.cursor = 'grab';
    };
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      zoomBy(Math.exp(-event.deltaY * 0.0011));
    };
    canvas.style.cursor = 'grab';
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', wheel, { passive: false });
    return () => {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('wheel', wheel);
    };
  }, [gl, invalidate, stage]);

  useFrame(({ camera, size, scene }, delta) => {
    const { hull, base, pitch, zoom } = stage.current;
    if (!(camera instanceof PerspectiveCamera) || !hull?.length) return;
    const view = now.current;
    const dt = Math.min(delta, 0.05);
    const snap = still || !view.ready || view.width !== size.width || view.height !== size.height;
    view.ready = true;
    view.width = size.width;
    view.height = size.height;
    const ease = snap ? 1 : damp(9, dt);
    view.pitch += (pitch - view.pitch) * ease;
    view.zoom += (zoom - view.zoom) * ease;

    // Too little room (a phone in landscape): give the panels up rather than
    // shrink the vehicle to a dot.
    const width = Math.max(size.width * 0.3, size.width - free.left - free.right);
    const height = Math.max(size.height * 0.3, size.height - free.top - free.bottom);
    const focal = size.height / 2 / Math.tan((camera.fov * Math.PI) / 360);
    const tanX = width / 2 / focal / MARGIN,
      tanY = height / 2 / focal / MARGIN;
    const inputs = [hull, base, view.pitch, tanX, tanY, still];
    if (inputs.some((value, i) => value !== solved.current[i])) {
      solved.current = inputs;
      fit(hull, base, still ? 0 : SWAY, view.pitch, tanX, tanY, goal.current);
    }
    camera.position.lerp(goal.current, snap ? 1 : damp(7, dt));
    camera.rotation.set(-view.pitch, 0, 0);

    // A lens shift puts the vanishing point in the middle of the free area, so
    // the vehicle is seen straight on instead of from the side of a wide lens.
    const x = (free.right - free.left) / 2,
      y = (free.bottom - free.top) / 2;
    view.x += (x - view.x) * (snap ? 1 : damp(8, dt));
    view.y += (y - view.y) * (snap ? 1 : damp(8, dt));
    camera.zoom = view.zoom;
    camera.setViewOffset(size.width, size.height, view.x, view.y, size.width, size.height);
    if (scene.fog instanceof Fog) {
      const distance = camera.position.length();
      scene.fog.near = distance + 1;
      scene.fog.far = distance + 27;
    }
  }, -1);
  return null;
}
