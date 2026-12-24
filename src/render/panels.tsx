import { Bolts, bright } from './equipment';
import { Hose, Rod } from './construction-parts';
import { Box, Paint, type Vec } from './vehicle-parts';

/**
 * What tells sheet metal that opens from sheet metal that does not: the gap round a door, the
 * hinges it hangs by, the latch, and the rungs to get up to it. Everything looks along +z.
 */
const gap = '#131b23',
  rubber = '#253844';
const sides = [-1, 1];

/** A door or a hatch, a finger's width proud of the body, in its gap. */
export function Panel({
  at,
  turn = [0, 0, 0],
  w,
  h,
  color,
  hinge = -1,
  latch = true,
  hinges = 2,
}: {
  at: Vec;
  turn?: Vec;
  w: number;
  h: number;
  color: string;
  /** The edge it hangs by: -1 left, 1 right. */
  hinge?: number;
  latch?: boolean;
  hinges?: number;
}) {
  const [edge, open] = [(hinge * w) / 2, (-hinge * w) / 2];
  return (
    <group position={at} rotation={turn}>
      <Box size={[w + 0.028, h + 0.028, 0.024]} color={gap} />
      <Paint position={[0, 0, 0.012]} size={[w, h, 0.032]} color={color} />
      {Array.from({ length: hinges }, (_, i) => {
        const y = hinges < 2 ? 0 : (i / (hinges - 1) - 0.5) * h * 0.62;
        return (
          <group key={i} position={[edge, y, 0.026]}>
            <Rod from={[0, -0.034, 0]} to={[0, 0.034, 0]} radius={0.017} color={bright} />
            <Box position={[-hinge * 0.036, 0, 0]} size={[0.06, 0.036, 0.012]} color={bright} />
          </group>
        );
      })}
      {latch && (
        <group position={[open + hinge * 0.06, 0, 0.03]}>
          <Box size={[0.05, 0.095, 0.012]} color={gap} />
          <Box position={[0, 0.006, 0.014]} size={[0.022, 0.07, 0.018]} color={bright} />
        </group>
      )}
    </group>
  );
}

/** Where two sheets meet: a dark gap, straight, along x. */
export function Seam({ at, turn = [0, 0, 0], long }: { at: Vec; turn?: Vec; long: number }) {
  return (
    <group position={at} rotation={turn}>
      <Box size={[long, 0.014, 0.012]} color={gap} />
    </group>
  );
}

/** Slots pressed into the sheet, each with its lip. */
export function Slots({
  at,
  turn = [0, 0, 0],
  count,
  w,
  pitch = 0.055,
  color,
}: {
  at: Vec;
  turn?: Vec;
  count: number;
  w: number;
  pitch?: number;
  color: string;
}) {
  return (
    <group position={at} rotation={turn}>
      {Array.from({ length: count }, (_, i) => (
        <group key={i} position={[0, (i - (count - 1) / 2) * pitch, 0]}>
          <Box size={[w, pitch * 0.5, 0.01]} color={gap} />
          <Paint
            position={[0, pitch * 0.26, 0.012]}
            rotation={[0.5, 0, 0]}
            size={[w + 0.02, pitch * 0.42, 0.02]}
            color={color}
          />
        </group>
      ))}
    </group>
  );
}

/** Rungs between two stiles that hang from the first point. */
export function Ladder({
  at,
  turn = [0, 0, 0],
  w,
  h,
  rungs,
  color = rubber,
}: {
  at: Vec;
  turn?: Vec;
  w: number;
  h: number;
  rungs: number;
  color?: string;
}) {
  return (
    <group position={at} rotation={turn}>
      {sides.map((s) => (
        <Rod
          key={s}
          from={[(s * w) / 2, 0.04, 0]}
          to={[(s * w) / 2, -h, 0]}
          radius={0.021}
          color={color}
        />
      ))}
      {Array.from({ length: rungs }, (_, i) => (
        <group key={i} position={[0, -h + 0.03 + (i * (h - 0.06)) / Math.max(1, rungs - 1), 0]}>
          <Box size={[w, 0.028, 0.085]} color="#8b979e" />
          {[-0.3, 0, 0.3].map((x) => (
            <Box key={x} position={[x * w, 0.018, 0]} size={[0.034, 0.012, 0.07]} color={bright} />
          ))}
        </group>
      ))}
    </group>
  );
}

/** Something to hold on to: a rail that stands off on two feet, along y. */
export function Grab({
  at,
  turn = [0, 0, 0],
  long,
  color = bright,
  off = 0.07,
}: {
  at: Vec;
  turn?: Vec;
  long: number;
  color?: string;
  off?: number;
}) {
  const h = long / 2;
  return (
    <group position={at} rotation={turn}>
      <Hose
        radius={0.017}
        color={color}
        points={[
          [0, -h, 0],
          [0, -h + 0.03, off * 0.85],
          [0, 0, off],
          [0, h - 0.03, off * 0.85],
          [0, h, 0],
        ]}
      />
      <Bolts
        way="z"
        r={0.016}
        at={[
          [0, -h, 0],
          [0, h, 0],
        ]}
      />
    </group>
  );
}
