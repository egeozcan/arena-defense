import type { ReactNode } from 'react';
import { DoubleSide } from 'three';
import { Hose, Plate, Rod, Stripes } from './construction-parts';
import type { Finish } from './vehicle-paint';
import { Box, Coat, Paint, type Vec } from './vehicle-parts';
import { fanBlade, roundness, sawBlade, snail, spring, spun, turned } from './vehicle-shapes';

/**
 * Bolt-on equipment. Upgrades are put together from these, so they share one language: bodies in
 * the vehicle's own paint or gunmetal, bare metal where parts move, and the colour of their path
 * only on caps, bands and edges.
 */
export const gun = '#2f3d4a',
  iron = '#8a98a2',
  bright = '#d3dce0',
  brass = '#d8a03c',
  rubber = '#253844';

export type Way = 'x' | '-x' | 'y' | '-y' | 'z' | '-z';
/** Turns a part that stands along y. */
export const facing: Record<Way, Vec> = {
  x: [0, 0, -Math.PI / 2],
  '-x': [0, 0, Math.PI / 2],
  y: [0, 0, 0],
  '-y': [Math.PI, 0, 0],
  z: [Math.PI / 2, 0, 0],
  '-z': [-Math.PI / 2, 0, 0],
};

export function Spun({
  at = [0, 0, 0],
  way = 'y',
  outline,
  color,
  finish,
  sides = roundness(Math.max(...outline.map(([r]) => r))),
}: {
  at?: Vec;
  way?: Way;
  outline: [number, number][];
  color: string;
  finish?: Finish;
  sides?: number;
}) {
  return (
    <mesh
      geometry={spun(outline, sides)}
      position={at}
      rotation={facing[way]}
      castShadow
      receiveShadow
    >
      <Coat color={color} finish={finish} />
    </mesh>
  );
}

/** Hexagon heads on washers. */
export function Bolts({ at, way = 'y', r = 0.026 }: { at: Vec[]; way?: Way; r?: number }) {
  return at.map((spot, i) => (
    <group key={i} position={spot} rotation={facing[way]}>
      <mesh geometry={turned(r * 1.55, r * 1.55, r * 0.4, 12, r * 0.1)} position={[0, r * 0.15, 0]}>
        <Coat color={iron} />
      </mesh>
      <mesh geometry={turned(r * 0.94, r, r * 1.1, 6, r * 0.2)} position={[0, r * 0.8, 0]}>
        <Coat color={bright} />
      </mesh>
    </group>
  ));
}

/** A band with rounded rims, seen all round. */
export function Band({
  at,
  way = 'y',
  r,
  wide,
  color,
  proud = 0.012,
}: {
  at: Vec;
  way?: Way;
  r: number;
  wide: number;
  color: string;
  proud?: number;
}) {
  return (
    <mesh
      geometry={turned(r + proud, r + proud, wide, roundness(r), Math.min(0.01, wide * 0.25))}
      position={at}
      rotation={facing[way]}
      castShadow
      receiveShadow
    >
      <Coat color={color} />
    </mesh>
  );
}

/** Like a band, but around something open: only a rim, so that it does not close the pipe. */
export function Hoop({
  at,
  way = 'y',
  r,
  wide,
  color,
}: {
  at: Vec;
  way?: Way;
  r: number;
  wide: number;
  color: string;
}) {
  const [h, inner, outer] = [wide / 2, r * 0.97, r + 0.014];
  return (
    <Spun
      at={at}
      way={way}
      color={color}
      sides={roundness(r)}
      outline={[
        [inner, -h],
        [outer - 0.006, -h],
        [outer, -h * 0.6],
        [outer, h * 0.6],
        [outer - 0.006, h],
        [inner, h],
      ]}
    />
  );
}

/** A hose or pipe with a fitting at each end. */
export function Line({
  points,
  r = 0.028,
  color = rubber,
  fitting = brass,
}: {
  points: Vec[];
  r?: number;
  color?: string;
  fitting?: string;
}) {
  const last = points.length - 1;
  const collar = (a: Vec, b: Vec) => {
    const d = a.map((v, i) => b[i] - v),
      l = Math.hypot(...d);
    return a.map((v, i) => v + (d[i] / l) * Math.min(0.075, l * 0.4)) as Vec;
  };
  return (
    <>
      <Hose points={points} radius={r} color={color} />
      <Rod
        from={points[0]}
        to={collar(points[0], points[1])}
        radius={r * 1.5}
        color={fitting}
        segments={6}
      />
      <Rod
        from={points[last]}
        to={collar(points[last], points[last - 1])}
        radius={r * 1.5}
        color={fitting}
        segments={6}
      />
    </>
  );
}

/** A hydraulic cylinder between two pins. */
export function Ram({
  from,
  to,
  r = 0.06,
  color = gun,
  accent,
  open = 0.4,
}: {
  from: Vec;
  to: Vec;
  r?: number;
  color?: string;
  accent: string;
  /** Share of its length that is bare rod. */
  open?: number;
}) {
  const on = (t: number) => from.map((v, i) => v + (to[i] - v) * t) as Vec;
  return (
    <>
      <Rod from={on(0.02)} to={on(1 - open)} radius={r} color={color} />
      <Rod from={on(0.05)} to={on(0.1)} radius={r * 1.1} color={accent} />
      <Rod from={on(1 - open - 0.09)} to={on(1 - open)} radius={r * 1.16} color={accent} />
      <Rod from={on(1 - open)} to={on(0.98)} radius={r * 0.52} color={bright} />
      {[from, to].map((p, i) => (
        <group key={i}>
          <Rod
            from={[p[0] - r * 0.95, p[1], p[2]]}
            to={[p[0] + r * 0.95, p[1], p[2]]}
            radius={r * 0.92}
            color={iron}
          />
          <Rod
            from={[p[0] - r * 1.15, p[1], p[2]]}
            to={[p[0] + r * 1.15, p[1], p[2]]}
            radius={r * 0.42}
            color={bright}
            segments={6}
          />
        </group>
      ))}
    </>
  );
}

/** A tank with domed ends, two straps, and a valve on top. `h` is its whole length. */
export function Canister({
  at,
  way = 'y',
  r,
  h,
  color,
  accent,
  valve = true,
}: {
  at: Vec;
  way?: Way;
  r: number;
  h: number;
  color: string;
  accent: string;
  valve?: boolean;
}) {
  const y = h / 2;
  return (
    <group position={at} rotation={facing[way]}>
      <Spun
        color={color}
        outline={[
          [0, -y],
          [r * 0.45, -y + r * 0.04],
          [r * 0.78, -y + r * 0.17],
          [r * 0.95, -y + r * 0.38],
          [r, -y + r * 0.62],
          [r, y - r * 0.62],
          [r * 0.95, y - r * 0.38],
          [r * 0.78, y - r * 0.17],
          [r * 0.45, y - r * 0.04],
          [0, y],
        ]}
      />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Band at={[0, s * (y - r * 0.95), 0]} r={r} wide={r * 0.24} color={gun} />
          <Box
            position={[0, s * (y - r * 0.95), r + 0.02]}
            size={[r * 0.34, r * 0.36, 0.034]}
            color={iron}
          />
        </group>
      ))}
      <Band at={[0, 0, 0]} r={r} wide={h * 0.12} color={accent} proud={0.004} />
      {valve && (
        <>
          <Spun
            at={[0, y - 0.012, 0]}
            color={iron}
            outline={[
              [r * 0.3, 0],
              [r * 0.3, r * 0.16],
              [r * 0.19, r * 0.2],
              [r * 0.19, r * 0.42],
              [0, r * 0.42],
            ]}
          />
          <Spun
            at={[0, y + r * 0.36, 0]}
            color={accent}
            sides={8}
            outline={[
              [r * 0.1, 0],
              [r * 0.36, r * 0.05],
              [r * 0.36, r * 0.15],
              [r * 0.1, r * 0.2],
              [0, r * 0.2],
            ]}
          />
        </>
      )}
    </group>
  );
}

/** A ducted fan that blows along +z, on two feet if there is something below to stand on. */
export function Turbine({
  at,
  r,
  color,
  accent,
  blades = 9,
  wheel = true,
}: {
  at: Vec;
  r: number;
  color: string;
  accent: string;
  blades?: number;
  /** False when something else draws the turning wheel. */
  wheel?: boolean;
}) {
  const d = r * 0.62;
  return (
    <group position={at}>
      <Spun
        way="z"
        color={color}
        outline={[
          [r * 0.86, -d],
          [r * 0.96, -d + 0.02],
          [r, -d * 0.5],
          [r * 1.03, d * 0.4],
          [r * 1.1, d * 0.78],
          [r * 1.1, d * 0.96],
          [r * 1.02, d * 1.06],
          [r * 0.93, d * 0.9],
          [r * 0.9, d * 0.3],
          [r * 0.8, -d],
        ]}
      />
      <Spun
        way="z"
        color={accent}
        outline={[
          [r * 1.085, d * 0.86],
          [r * 1.12, d * 0.9],
          [r * 1.1, d * 1.04],
          [r * 1.02, d * 1.12],
          [r * 0.95, d * 1.02],
        ]}
      />
      {[-0.55, 0.12].map((z) => (
        <Hoop key={z} at={[0, 0, z * d]} way="z" r={r * 1.01} wide={r * 0.1} color={gun} />
      ))}
      <Spun
        way="z"
        at={[0, 0, -d * 0.8]}
        color="#101a22"
        finish="satin"
        outline={[
          [r * 0.86, 0],
          [r * 0.86, 0.01],
          [0, 0.01],
        ]}
      />
      {[0, 1, 2].map((i) => (
        <group key={i} rotation={[0, 0, (i * Math.PI) / 3 + 0.3]} position={[0, 0, -d * 0.45]}>
          <Box size={[r * 1.7, r * 0.07, r * 0.22]} color={gun} />
        </group>
      ))}
      {wheel && <TurbineWheel r={r} accent={accent} blades={blades} />}
    </group>
  );
}
/** The part of a turbine that turns. */
export function TurbineWheel({
  r,
  accent,
  blades = 9,
}: {
  r: number;
  accent: string;
  blades?: number;
}) {
  return (
    <>
      {Array.from({ length: blades }, (_, i) => (
        <mesh
          key={i}
          geometry={fanBlade(r * 0.22, r * 0.86, r * 0.42)}
          rotation={[0, 0, (i / blades) * Math.PI * 2]}
          castShadow
          receiveShadow
        >
          <Coat color="#efe6d2" side={DoubleSide} />
        </mesh>
      ))}
      <Spun
        way="z"
        at={[0, 0, -r * 0.14]}
        color={accent}
        outline={[
          [r * 0.3, 0],
          [r * 0.31, r * 0.2],
          [r * 0.27, r * 0.34],
          [r * 0.17, r * 0.46],
          [0, r * 0.52],
        ]}
      />
    </>
  );
}

/** A turned nozzle along +y: nut, body with a coloured collar, flared mouth. */
export function Nozzle({
  at,
  way = 'z',
  r,
  long,
  color = bright,
  accent,
}: {
  at: Vec;
  way?: Way;
  r: number;
  long: number;
  color?: string;
  accent: string;
}) {
  return (
    <group position={at} rotation={facing[way]}>
      <mesh
        geometry={turned(r * 1.12, r * 1.12, long * 0.2, 6, r * 0.12)}
        position={[0, long * 0.1, 0]}
      >
        <Coat color={brass} finish="metal" />
      </mesh>
      <Spun
        color={color}
        outline={[
          [r * 0.86, long * 0.2],
          [r * 0.9, long * 0.3],
          [r * 0.72, long * 0.62],
          [r * 0.72, long * 0.76],
          [r, long * 0.95],
          [r, long],
          [r * 0.8, long],
          [r * 0.56, long * 0.8],
        ]}
      />
      <Spun
        color="#0f1920"
        finish="satin"
        at={[0, long * 0.8, 0]}
        outline={[
          [r * 0.57, 0],
          [r * 0.57, 0.006],
          [0, 0.006],
        ]}
      />
      <Band
        at={[0, long * 0.46, 0]}
        r={r * 0.82}
        wide={long * 0.13}
        color={accent}
        proud={r * 0.1}
      />
    </group>
  );
}

/** A box for machinery: body, a lid with a gap and four bolts, louvres, and a coloured strip. */
export function Housing({
  at,
  size: [w, h, d],
  color,
  accent,
  turn,
}: {
  at: Vec;
  size: Vec;
  color: string;
  accent: string;
  turn?: Vec;
}) {
  const lid = Math.min(0.07, h * 0.26);
  const slats = Math.max(2, Math.floor((h - lid) / 0.07));
  return (
    <group position={at} rotation={turn}>
      <Paint position={[0, -lid / 2 - 0.008, 0]} size={[w, h - lid - 0.016, d]} color={color} />
      <Box
        position={[0, h / 2 - lid - 0.004, 0]}
        size={[w * 0.95, 0.03, d * 0.95]}
        color={rubber}
      />
      <Paint position={[0, h / 2 - lid / 2, 0]} size={[w * 1.02, lid, d * 1.02]} color={color} />
      <Bolts
        r={Math.min(0.024, d * 0.08)}
        at={[-1, 1].flatMap((x) =>
          [-1, 1].map((z) => [x * (w / 2 - 0.05), h / 2, z * (d / 2 - 0.045)] as Vec),
        )}
      />
      {[-1, 1].map((s) => (
        <group key={s} position={[0, -lid / 2, s * (d / 2 + 0.002)]}>
          <Box size={[w * 0.56, (h - lid) * 0.62, 0.012]} color={rubber} />
          {Array.from({ length: slats }, (_, i) => (
            <Box
              key={i}
              position={[0, ((i + 0.5) / slats - 0.5) * (h - lid) * 0.58, s * 0.012]}
              rotation={[s * 0.5, 0, 0]}
              size={[w * 0.54, 0.03, 0.03]}
              color={iron}
            />
          ))}
          <Box
            position={[w * 0.39, 0, s * 0.004]}
            size={[w * 0.07, (h - lid) * 0.62, 0.014]}
            color={accent}
          />
        </group>
      ))}
    </group>
  );
}

/** A plate that stands off the side of something: raised field, rivets, coloured lower edge. */
export function Armour({
  at,
  size: [w, h],
  turn,
  color = gun,
  accent,
}: {
  at: Vec;
  /** Width and height; it faces +z. */
  size: [number, number];
  turn?: Vec;
  color?: string;
  accent: string;
}) {
  return (
    <group position={at} rotation={turn}>
      <Paint size={[w, h, 0.05]} color={color} />
      <Paint position={[0, h * 0.06, 0.026]} size={[w * 0.8, h * 0.56, 0.03]} color={color} />
      <Box position={[0, -h / 2 + 0.022, 0.012]} size={[w * 0.985, 0.045, 0.05]} color={accent} />
      <Stripes position={[w * 0.18, h * 0.06, 0.044]} width={w * 0.36} height={h * 0.2} />
      <Bolts
        way="z"
        r={0.018}
        at={[-1, 1].flatMap((x) =>
          [-1, 1].map((y) => [x * (w / 2 - 0.04), y * (h / 2 - 0.045) + 0.012, 0.024] as Vec),
        )}
      />
      {[-1, 1].map((x) => (
        <Box key={x} position={[x * w * 0.3, 0, -0.05]} size={[0.07, h * 0.4, 0.07]} color={iron} />
      ))}
    </group>
  );
}

/** Rope or cable on a drum between two cheeks, with the motor at one end. */
export function Winch({
  at,
  wide,
  r,
  accent,
}: {
  at: Vec;
  wide: number;
  r: number;
  accent: string;
}) {
  const turns = Math.round((wide - 0.1) / (r * 0.32));
  return (
    <group position={at}>
      <Rod from={[-wide / 2, 0, 0]} to={[wide / 2, 0, 0]} radius={r * 0.7} color={iron} />
      {Array.from({ length: turns }, (_, i) => (
        <mesh
          key={i}
          position={[((i + 0.5) / turns - 0.5) * (wide - 0.08), 0, 0]}
          rotation={[0, Math.PI / 2 + 0.05, 0]}
          castShadow
        >
          <torusGeometry args={[r * 0.78, r * 0.17, 7, 22]} />
          <Coat color={bright} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <group key={s}>
          <Rod
            from={[(s * wide) / 2, 0, 0]}
            to={[s * (wide / 2 + 0.035), 0, 0]}
            radius={r * 1.2}
            color={accent}
          />
          <Paint
            position={[s * (wide / 2 + 0.055), -r * 0.35, 0]}
            size={[0.045, r * 2.3, r * 2]}
            color={gun}
          />
          <Rod
            from={[s * (wide / 2 + 0.07), 0, 0]}
            to={[s * (wide / 2 + (s > 0 ? 0.2 : 0.11)), 0, 0]}
            radius={r * (s > 0 ? 0.86 : 0.5)}
            color={s > 0 ? gun : iron}
          />
        </group>
      ))}
      <Bolts way="x" r={r * 0.2} at={[[wide / 2 + 0.2, 0, 0]]} />
    </group>
  );
}

/** A driven saw across x, half under its guard. */
export function Saw({ at, r, accent, side }: { at: Vec; r: number; accent: string; side: number }) {
  return (
    <group position={at} rotation={[0, Math.PI / 2, 0]}>
      <mesh geometry={sawBlade(r, 18, 0.03)} castShadow receiveShadow>
        <Coat color={bright} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <Band at={[0, 0, s * 0.024]} way="z" r={r * 0.46} wide={0.022} color={accent} />
          <Band at={[0, 0, s * 0.045]} way="z" r={r * 0.24} wide={0.05} color={gun} />
        </group>
      ))}
      <Bolts
        way={side > 0 ? 'z' : '-z'}
        r={r * 0.09}
        at={[0, 1, 2, 3, 4].map((i) => {
          const a = (i / 5) * Math.PI * 2;
          return [Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36, side * 0.036];
        })}
      />
      {/* The guard keeps to the upper rear half. */}
      <mesh rotation={[0, 0, side > 0 ? 0.35 : 0.35]} castShadow receiveShadow>
        <torusGeometry args={[r * 1.07, 0.035, 8, 26, Math.PI * 0.95]} />
        <Coat color={gun} />
      </mesh>
    </group>
  );
}

/** Spring over damper, with its small gas bottle. */
export function Shock({ from, to, r, accent }: { from: Vec; to: Vec; r: number; accent: string }) {
  const long = Math.hypot(...to.map((v, i) => v - from[i]));
  return (
    <>
      <Rod from={from} to={to} radius={r * 0.42} color={bright} />
      <group position={from}>
        <mesh
          geometry={spring(r, r * 0.2, long * 0.62, 5.5)}
          position={[0, long * 0.24, 0]}
          castShadow
        >
          <Coat color={accent} />
        </mesh>
        <Band at={[0, long * 0.22, 0]} r={r * 1.12} wide={r * 0.3} color={gun} />
        <Band at={[0, long * 0.88, 0]} r={r * 1.12} wide={r * 0.3} color={gun} />
        <Rod
          from={[r * 1.5, long * 0.36, 0]}
          to={[r * 1.5, long * 0.8, 0]}
          radius={r * 0.42}
          color={iron}
        />
      </group>
      {[from, to].map((p, i) => (
        <Rod
          key={i}
          from={[p[0] - r, p[1], p[2]]}
          to={[p[0] + r, p[1], p[2]]}
          radius={r * 0.62}
          color={gun}
        />
      ))}
    </>
  );
}

/** A bent tube, such as a cage or a bumper, on welded feet. */
export function Bar({
  points,
  r = 0.04,
  color = gun,
}: {
  points: Vec[];
  r?: number;
  color?: string;
}) {
  return (
    <>
      <Hose points={points} radius={r} color={color} />
      {[points[0], points[points.length - 1]].map((p, i) => (
        <Band key={i} at={p} r={r * 1.4} wide={r * 0.8} color={iron} />
      ))}
    </>
  );
}

/** A round work lamp that looks along +z. */
export function Lamp({ at, r = 0.075 }: { at: Vec; r?: number }) {
  return (
    <group position={at}>
      <Spun
        way="z"
        color={gun}
        outline={[
          [r * 0.5, -r * 0.9],
          [r * 0.86, -r * 0.6],
          [r, 0],
          [r, r * 0.42],
          [r * 0.84, r * 0.42],
          [r * 0.8, r * 0.2],
        ]}
      />
      <mesh
        geometry={turned(r * 0.82, r * 0.82, 0.012, 20, 0)}
        position={[0, 0, r * 0.24]}
        rotation={facing.z}
      >
        <meshStandardMaterial
          color="#fff3cf"
          emissive="#ffe2a0"
          emissiveIntensity={0.9}
          roughness={0.2}
        />
      </mesh>
      <Box position={[0, -r * 1.05, -r * 0.2]} size={[r * 0.5, r * 0.5, r * 0.4]} color={iron} />
    </group>
  );
}

/** The compressor of a turbo: snail, open mouth and wheel, looking along -z. */
export function Turbo({ at, r, accent }: { at: Vec; r: number; accent: string }) {
  return (
    <group position={at} rotation={[0, Math.PI, 0]}>
      <mesh geometry={snail(r, r * 0.2, r * 0.42)} castShadow receiveShadow>
        <Coat color="#aeb9bf" />
      </mesh>
      <Spun
        way="z"
        at={[0, 0, -r * 0.5]}
        color={gun}
        outline={[
          [r * 0.95, 0],
          [r * 1.05, r * 0.12],
          [r * 1.05, r * 0.72],
          [r * 0.86, r * 0.86],
        ]}
      />
      <Spun
        way="z"
        color="#aeb9bf"
        outline={[
          [r * 0.98, r * 0.3],
          [r * 0.8, r * 0.52],
          [r * 0.7, r * 0.6],
          [r * 0.7, r * 0.92],
          [r * 0.58, r * 0.92],
          [r * 0.56, r * 0.5],
        ]}
      />
      <Band
        at={[0, 0, r * 0.84]}
        way="z"
        r={r * 0.68}
        wide={r * 0.2}
        color={accent}
        proud={r * 0.06}
      />
      <Spun
        way="z"
        at={[0, 0, r * 0.42]}
        color="#101a22"
        finish="satin"
        outline={[
          [r * 0.58, 0],
          [r * 0.58, 0.004],
          [0, 0.004],
        ]}
      />
      <group position={[0, 0, r * 0.64]} scale={[1, 1, 0.8]}>
        {Array.from({ length: 8 }, (_, i) => (
          <mesh
            key={i}
            geometry={fanBlade(r * 0.1, r * 0.56, r * 0.3)}
            rotation={[0, 0, (i * Math.PI) / 4]}
          >
            <Coat color="#efe6d2" side={DoubleSide} />
          </mesh>
        ))}
        <Spun
          way="z"
          color={brass}
          finish="metal"
          sides={6}
          outline={[
            [r * 0.13, -r * 0.1],
            [r * 0.13, r * 0.16],
            [0, r * 0.2],
          ]}
        />
      </group>
      <Bolts
        way="z"
        r={r * 0.075}
        at={[0, 1, 2, 3, 4, 5].map((i) => {
          const a = (i / 6) * Math.PI * 2;
          return [Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9, r * 0.4];
        })}
      />
    </group>
  );
}

/** A forged tooth on its adapter, side view as for `Plate`, pointing along +z. */
export function Tooth({
  at,
  wide,
  long,
  accent,
}: {
  at: Vec;
  wide: number;
  long: number;
  accent: string;
}) {
  return (
    <group position={at}>
      <Plate
        width={wide * 1.18}
        bevel={0.01}
        color={accent}
        outline={[
          [-long * 0.12, long * 0.17],
          [long * 0.34, long * 0.13],
          [long * 0.34, -long * 0.13],
          [-long * 0.12, -long * 0.17],
        ]}
      />
      <Plate
        width={wide * 0.8}
        bevel={0.012}
        color={bright}
        outline={[
          [long * 0.28, long * 0.12],
          [long * 0.62, long * 0.07],
          [long, -long * 0.05],
          [long * 0.99, -long * 0.1],
          [long * 0.6, -long * 0.13],
          [long * 0.28, -long * 0.12],
        ]}
      />
      <Bolts way="y" r={wide * 0.16} at={[[0, long * 0.15, long * 0.1]]} />
    </group>
  );
}

/** The same thing on the left and on the right. */
export function Both({ children }: { children: (side: number) => ReactNode }) {
  return [-1, 1].map((side) => <group key={side}>{children(side)}</group>);
}
