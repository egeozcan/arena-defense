import { Bolts } from './equipment';
import { Rod } from './construction-parts';
import { Coat, type Vec } from './vehicle-parts';
import { flange } from './vehicle-shapes';

const sides = [-1, 1];

/**
 * What makes an arm look welded together rather than cut from a block: on both cheeks a flange
 * follows the outline and leaves the web between sunk in. Side view as for `Plate`.
 */
export function Flanges({
  outline,
  width,
  rim,
  color,
  proud = 0.022,
}: {
  outline: [number, number][];
  /** Of the arm that carries them. */
  width: number;
  rim: number;
  color: string;
  proud?: number;
}) {
  return sides.map((side) => (
    <mesh
      key={side}
      geometry={flange(outline, rim, proud)}
      position={[side * (width / 2 + 0.018) + (side > 0 ? proud : 0), 0, 0]}
      rotation={[0, -Math.PI / 2, 0]}
      castShadow
      receiveShadow
    >
      <Coat color={color} />
    </mesh>
  ));
}

/** A bead of weld between two points, painted over like the plates it joins. */
export function Weld({ from, to, color }: { from: Vec; to: Vec; color: string }) {
  return <Rod from={from} to={to} radius={0.012} color={color} segments={8} />;
}

/** Grease nipples, each on its boss. */
export function Nipples({ at, side }: { at: Vec[]; side: number }) {
  return <Bolts at={at} way={side > 0 ? 'x' : '-x'} r={0.022} />;
}
