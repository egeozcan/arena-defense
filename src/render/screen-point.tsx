import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { Vector3, type Camera } from 'three';
import type { Arena } from '../sim/data';

let view: { camera: Camera; canvas: HTMLElement; width: number; depth: number } | null = null;
const at = new Vector3();

/** Where a place in the arena is on the screen, in CSS pixels, or null while no arena is shown. */
export function screenPoint(x: number, y: number, z: number) {
  if (!view) return null;
  const box = view.canvas.getBoundingClientRect();
  at.set(x - view.width / 2, y, z - view.depth / 2).project(view.camera);
  return {
    x: box.left + ((at.x + 1) / 2) * box.width,
    y: box.top + ((1 - at.y) / 2) * box.height,
  };
}

/** Lets effects of the interface start in the arena, such as coins from a big pop. */
export function ScreenPoints({ arena }: { arena: Arena }) {
  const camera = useThree((state) => state.camera);
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => {
    const mine = (view = { camera, canvas, width: arena.width, depth: arena.depth });
    return () => {
      if (view === mine) view = null;
    };
  }, [camera, canvas, arena]);
  return null;
}
