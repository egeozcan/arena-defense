import { type Side } from 'three';
import { bevelBox } from './vehicle-shapes';
import { worn, type Finish } from './vehicle-paint';
import { surfaceTexture } from './textures';
export type Vec = [number, number, number];
export interface ShapeProps {
  position?: Vec;
  size?: Vec;
  color?: string;
  rotation?: Vec;
  surface?: Parameters<typeof surfaceTexture>[0];
}
export function Box({
  position = [0, 0, 0],
  size = [1, 1, 1],
  color = '#ccc',
  rotation = [0, 0, 0],
  surface,
}: ShapeProps) {
  const thin = Math.min(...size);
  return (
    <mesh
      geometry={bevelBox(...size, thin < 0.03 ? 0 : Math.min(0.014, thin * 0.2))}
      position={position}
      rotation={rotation}
      castShadow
      receiveShadow
    >
      {surface ? (
        <meshStandardMaterial color={color} roughness={0.85} map={surfaceTexture(surface)} />
      ) : (
        <Coat color={color} finish={finishOf(color) === 'satin' ? 'satin' : 'trim'} />
      )}
    </mesh>
  );
}
export function Paint({
  position = [0, 0, 0],
  size = [1, 1, 1],
  color = '#ccc',
  rotation = [0, 0, 0],
}: ShapeProps) {
  return (
    <mesh
      geometry={bevelBox(...size, Math.min(0.05, Math.min(...size) * 0.2))}
      position={position}
      rotation={rotation}
      castShadow
      receiveShadow
    >
      <Enamel color={color} />
    </mesh>
  );
}

const finishes = new Map<string, Finish>();
/** Dark parts are plastic and castings, greys are metal, the palest of them plated. The rest is painted. */
export function finishOf(color: string): Finish {
  let finish = finishes.get(color);
  if (finish) return finish;
  const digits = color.length < 7 ? color.replace(/[^#]/g, '$&$&') : color;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(digits.slice(i, i + 2), 16) / 255);
  const [top, foot] = [Math.max(r, g, b), Math.min(r, g, b)];
  if (top < 0.36) finish = r > b && top < 0.25 ? 'trim' : 'satin';
  else if (top - foot < 0.16 && !(r > b && top > 0.85)) finish = foot > 0.78 ? 'chrome' : 'metal';
  // Cream and white that are nobody's livery: roofs, hoods and boxes of glass fibre.
  else if (top > 0.92 && foot > 0.7) finish = 'shell';
  else finish = 'enamel';
  finishes.set(color, finish);
  return finish;
}

/** The right material for a colour, or for the finish that is asked for. */
export function Coat({
  color,
  side,
  finish = finishOf(color),
}: {
  color: string;
  side?: Side;
  finish?: Finish;
}) {
  if (finish === 'enamel')
    return (
      <meshPhysicalMaterial
        color={color}
        side={side}
        roughness={0.6}
        metalness={0.02}
        specularIntensity={0.45}
        clearcoat={1}
        clearcoatRoughness={0.07}
        {...worn('enamel')}
      />
    );
  const [roughness, metalness] = {
    shell: [0.55, 0],
    moulded: [0.62, 0],
    tank: [0.3, 0],
    satin: [0.58, 0.1],
    metal: [0.36, 0.78],
    chrome: [0.12, 0.94],
    trim: [0.82, 0],
  }[finish];
  return (
    <meshStandardMaterial
      color={color}
      side={side}
      roughness={roughness}
      metalness={metalness}
      {...worn(finish)}
    />
  );
}
export const Enamel = Coat;
