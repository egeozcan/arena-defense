import type { VehicleKind } from '../sim/data';
import { Plate, Rod } from './construction-parts';
import {
  Armour,
  Band,
  Bar,
  Bolts,
  Both,
  Canister,
  Lamp,
  Line,
  Shock,
  Spun,
  Tooth,
  Turbine,
  Turbo,
  Winch,
  bright,
  gun,
  iron,
  rubber,
} from './equipment';
import { cabBend } from './cab-shape';
import { cabLayout, UPGRADE_COLORS } from './vehicle-appearance';
import { Arch, Hull } from './bodywork';
import { Box, Paint, type Vec } from './vehicle-parts';

const { attack, speed, traction, unique } = UPGRADE_COLORS;

// These are plain functions rather than components, so that the hardware of a build can be listed
// without drawing it.

/** Where the power pack stands: the middle of its shelf, behind whatever fills the rear deck. */
export function packSeat(kind: VehicleKind): Vec {
  if (kind === 'crane') return [0, 1.75, -1.4];
  if (kind === 'mixer') return [0, 1.36, -1.86];
  if (kind === 'baler') return [0, 1.3, -1.42];
  if (kind === 'harvester') return [0, 1.3, -1.92];
  if (kind === 'excavator') return [0, 1.53, -1.36];
  return [0, 1.3, -1.38];
}

function Shelf({ paint, braced }: { paint: string; braced: boolean }) {
  return (
    <>
      <Paint position={[0, 0, 0]} size={[1.5, 0.07, 0.52]} color={gun} />
      <Paint position={[0, 0.012, -0.262]} size={[1.54, 0.1, 0.05]} color={paint} />
      {braced && (
        <Both>
          {(s) => (
            <>
              <Rod
                from={[s * 0.55, -0.02, -0.2]}
                to={[s * 0.55, -0.52, 0.2]}
                radius={0.036}
                color={iron}
              />
              <Paint position={[s * 0.55, -0.12, 0.16]} size={[0.09, 0.22, 0.14]} color={gun} />
            </>
          )}
        </Both>
      )}
    </>
  );
}

/**
 * The power pack, front to back: the air it breathes, the pipes it shouts through, a turbo with
 * its cooler, nitrous under a wing, and two jets.
 */
export function powerPack(kind: VehicleKind, tier: number, paint: string) {
  // The baler's press swings overhead.
  const low = kind === 'baler';
  const wing = low ? 0.86 : 1.34;
  return (
    <group position={packSeat(kind)}>
      {tier >= 1 && (
        <group name="speed-intake">
          <Shelf paint={paint} braced={kind !== 'crane' && kind !== 'mixer'} />
          <Canister
            at={[0, 0.24, 0.06]}
            way="x"
            r={0.17}
            h={0.82}
            color={paint}
            accent={speed}
            valve={false}
          />
          <Both>
            {(s) => (
              <>
                {/* Pleated filters at both ends of the airbox. */}
                <Rod
                  from={[s * 0.38, 0.24, 0.06]}
                  to={[s * 0.52, 0.24, 0.06]}
                  radius={0.14}
                  color={iron}
                />
                {[0.41, 0.45, 0.49].map((x) => (
                  <Band
                    key={x}
                    at={[s * x, 0.24, 0.06]}
                    way="x"
                    r={0.14}
                    wide={0.014}
                    color={bright}
                  />
                ))}
                <Rod
                  from={[s * 0.52, 0.24, 0.06]}
                  to={[s * 0.56, 0.24, 0.06]}
                  radius={0.15}
                  color={speed}
                />
                <Line
                  points={[
                    [s * 0.24, 0.12, -0.08],
                    [s * 0.27, 0.02, -0.16],
                    [s * 0.3, -0.14, -0.14],
                    [s * 0.3, -0.3, 0.12],
                  ]}
                  r={0.045}
                />
              </>
            )}
          </Both>
        </group>
      )}
      {tier >= 2 && (
        <group name="speed-twin-exhaust">
          <Both>
            {(s) => (
              <>
                <Rod
                  from={[s * 0.68, 0.02, 0.04]}
                  to={[s * 0.68, 0.98, 0.04]}
                  radius={0.062}
                  color={iron}
                />
                <Spun
                  at={[s * 0.68, 0.2, 0.04]}
                  color={bright}
                  outline={[
                    [0.066, 0],
                    [0.105, 0.05],
                    [0.105, 0.5],
                    [0.066, 0.55],
                  ]}
                />
                {[0.3, 0.38, 0.46, 0.54, 0.62].map((y) => (
                  <Box
                    key={y}
                    position={[s * 0.68, y, -0.062]}
                    size={[0.11, 0.032, 0.012]}
                    color={rubber}
                  />
                ))}
                {[0.24, 0.7].map((y) => (
                  <Band key={y} at={[s * 0.68, y, 0.04]} r={0.105} wide={0.036} color={gun} />
                ))}
                <Spun
                  at={[s * 0.68, 0.92, 0.04]}
                  color={speed}
                  outline={[
                    [0.066, 0],
                    [0.075, 0.03],
                    [0.108, 0.17],
                    [0.108, 0.2],
                    [0.092, 0.2],
                    [0.06, 0.06],
                  ]}
                />
                <Spun
                  at={[s * 0.68, 1.02, 0.04]}
                  color="#101a22"
                  finish="satin"
                  outline={[
                    [0.082, 0],
                    [0.082, 0.004],
                    [0, 0.004],
                  ]}
                />
                <Box position={[s * 0.61, 0.8, 0.1]} size={[0.12, 0.05, 0.16]} color={gun} />
              </>
            )}
          </Both>
        </group>
      )}
      {tier >= 3 && (
        <group name="speed-turbo">
          <Turbo at={[-0.26, 0.6, -0.1]} r={0.2} accent={speed} />
          <Paint position={[-0.26, 0.42, 0.02]} size={[0.26, 0.1, 0.16]} color={gun} />
          {/* The charge air cooler and its pipe. */}
          <Paint position={[0.28, 0.6, -0.04]} size={[0.5, 0.38, 0.12]} color={iron} />
          {Array.from({ length: 7 }, (_, i) => (
            <Box
              key={i}
              position={[0.28, 0.465 + i * 0.045, -0.106]}
              size={[0.42, 0.018, 0.016]}
              color={bright}
            />
          ))}
          <Both>
            {(s) => (
              <Paint
                position={[0.28 + s * 0.25, 0.6, -0.04]}
                size={[0.07, 0.42, 0.15]}
                color={paint}
              />
            )}
          </Both>
          <Line
            points={[
              [-0.1, 0.86, -0.1],
              [0.02, 0.95, -0.08],
              [0.2, 0.95, -0.04],
              [0.28, 0.78, -0.04],
            ]}
            r={0.05}
            color={bright}
            fitting={speed}
          />
        </group>
      )}
      {tier >= 4 && (
        <group name="speed-overdrive-spoiler">
          <Both>
            {(s) => (
              <>
                <Plate
                  position={[s * 0.46, 0, 0]}
                  width={0.045}
                  bevel={0.008}
                  color={gun}
                  outline={[
                    [0.14, 0.03],
                    [0.2, 0.03],
                    [0.04, wing - 0.02],
                    [-0.12, wing - 0.02],
                  ]}
                />
                <Plate
                  position={[s * 0.92, 0, 0]}
                  width={0.03}
                  bevel={0.008}
                  color={speed}
                  outline={[
                    [0.26, wing - 0.09],
                    [0.3, wing + 0.03],
                    [0.1, wing + 0.13],
                    [-0.3, wing + 0.2],
                    [-0.32, wing - 0.02],
                    [-0.08, wing - 0.13],
                  ]}
                />
                {/* Nitrous bottles on either side of the airbox. */}
                <Canister
                  at={[s * 0.36, 0.5, 0.14]}
                  way={s > 0 ? 'x' : '-x'}
                  r={0.085}
                  h={0.52}
                  color="#4aa3d8"
                  accent={bright}
                />
              </>
            )}
          </Both>
          {/* A cambered wing with a lip that stands up behind. */}
          <Plate
            width={1.84}
            bevel={0.006}
            color={paint}
            outline={[
              [0.22, wing - 0.03],
              [0.2, wing + 0.005],
              [0.08, wing + 0.045],
              [-0.1, wing + 0.06],
              [-0.26, wing + 0.09],
              [-0.26, wing + 0.06],
              [-0.08, wing + 0.01],
              [0.08, wing - 0.025],
            ]}
          />
          <Plate
            width={1.84}
            bevel={0.004}
            color={speed}
            outline={[
              [-0.24, wing + 0.08],
              [-0.3, wing + 0.17],
              [-0.32, wing + 0.165],
              [-0.27, wing + 0.07],
            ]}
          />
        </group>
      )}
      {tier >= 5 && (
        <group name="speed-overdrive-cores">
          <Both>
            {(s) => (
              <group position={[s * (low ? 0.92 : 0.94), low ? 0.24 : 0.36, -0.06]}>
                <group rotation={[0, Math.PI, 0]}>
                  <Turbine at={[0, 0, 0]} r={0.23} color={paint} accent={speed} />
                  {/* The flame, held inside its tube. */}
                  <Spun
                    way="z"
                    at={[0, 0, -0.1]}
                    color={bright}
                    outline={[
                      [0.13, 0],
                      [0.15, 0.2],
                      [0.12, 0.33],
                      [0.1, 0.33],
                    ]}
                  />
                </group>
                <Spun
                  way="z"
                  at={[0, 0, 0.1]}
                  color={speed}
                  outline={[
                    [0.18, 0],
                    [0.16, 0.1],
                    [0.08, 0.2],
                    [0, 0.23],
                  ]}
                />
                <Paint position={[-s * 0.2, -0.16, 0]} size={[0.28, 0.12, 0.2]} color={gun} />
              </group>
            )}
          </Both>
        </group>
      )}
    </group>
  );
}

/** Side plates on the cab, then a cage around it that carries four lamps. */
export function cabArmour(kind: VehicleKind, tier: number, paint: string) {
  const cab = cabLayout(kind);
  const w = cab.width / 2,
    h = cab.height;
  return (
    <group position={[cab.x, cab.y, cab.z]} userData={{ bend: cabBend(kind, h) }}>
      {tier >= 3 && (
        <group name="attack-cab-armor">
          <Both>
            {(s) => (
              <Armour
                at={[s * (w + 0.1), 0.24 * h, 0.06]}
                size={[0.84, 0.3 * h]}
                turn={[0, (s * Math.PI) / 2, 0]}
                color={paint}
                accent={attack}
              />
            )}
          </Both>
        </group>
      )}
      {tier >= 4 && (
        <group name="attack-roof-armor">
          <Both>
            {(s) => (
              <>
                <Bar
                  points={[
                    [s * (w + 0.05), 0.16 * h, 0.62],
                    [s * (w + 0.1), 0.62 * h, 0.6],
                    [s * (w + 0.11), 1.02 * h, 0.56],
                    [s * (w + 0.06), 1.13 * h, 0.4],
                    [s * (w + 0.06), 1.13 * h, -0.42],
                    [s * (w + 0.1), 1.02 * h, -0.6],
                    [s * (w + 0.06), 0.4 * h, -0.62],
                  ]}
                  r={0.034}
                />
                <Band at={[s * (w + 0.1), 0.72 * h, 0.595]} r={0.034} wide={0.1} color={attack} />
              </>
            )}
          </Both>
          {[0.44, -0.36].map((z) => (
            <Rod
              key={z}
              from={[-w - 0.06, 1.13 * h, z]}
              to={[w + 0.06, 1.13 * h, z]}
              radius={0.032}
              color={gun}
            />
          ))}
          <Paint position={[0, 1.13 * h, 0.47]} size={[w * 1.5, 0.06, 0.05]} color={attack} />
          {[-1.5, -0.5, 0.5, 1.5].map((i) => (
            <Lamp key={i} at={[i * w * 0.44, 1.13 * h + 0.11, 0.48]} r={w * 0.17} />
          ))}
        </group>
      )}
    </group>
  );
}

/** A second, smaller mower under the tail, for what the header has missed. */
export function rearHeader(paint: string) {
  return (
    <group name="specialist-rear-header" position={[0, 0.5, -1.62]}>
      <Plate
        width={2.26}
        color={paint}
        outline={[
          [0.2, 0.12],
          [0.12, 0.24],
          [-0.1, 0.27],
          [-0.27, 0.17],
          [-0.33, 0],
          [-0.29, 0],
          [-0.23, 0.14],
          [-0.08, 0.21],
          [0.08, 0.18],
          [0.14, 0.09],
        ]}
      />
      <Rod from={[-1.1, 0, -0.06]} to={[1.1, 0, -0.06]} radius={0.085} color={gun} />
      {Array.from({ length: 11 }, (_, i) => (
        <group key={i} position={[(i - 5) * 0.2, 0, -0.06]} rotation={[i * 1.1, 0, 0]}>
          {[0, Math.PI].map((turn) => (
            <group key={turn} rotation={[turn, 0, 0]}>
              <Paint position={[0, 0.14, 0]} size={[0.045, 0.15, 0.07]} color={bright} />
            </group>
          ))}
        </group>
      ))}
      <Both>
        {(s) => (
          <>
            <Plate
              position={[s * 1.16, 0, 0]}
              width={0.05}
              color={unique}
              outline={[
                [0.24, 0.1],
                [0.13, 0.28],
                [-0.11, 0.31],
                [-0.31, 0.2],
                [-0.38, -0.06],
                [-0.16, -0.22],
                [0.14, -0.2],
              ]}
            />
            <Rod from={[s * 1.19, 0, -0.06]} to={[s * 1.24, 0, -0.06]} radius={0.09} color={gun} />
            <Bolts way={s > 0 ? 'x' : '-x'} at={[[s * 1.24, 0, -0.06]]} r={0.035} />
            <Rod from={[s * 0.5, 0.2, 0]} to={[s * 0.5, 0.3, 0.52]} radius={0.05} color={iron} />
          </>
        )}
      </Both>
    </group>
  );
}

/** Grip from the wheels up: flaps, springs, a plough, gear to get unstuck, and a cage of tubes. */
export function gripKit(kind: VehicleKind, tier: number, paint: string) {
  const tracked = kind === 'excavator' || kind === 'crane' || kind === 'bulldozer';
  const grow = 1 + tier * 0.035;
  const mudguard = 1.02 + (grow - 1) * 0.86;
  return (
    <>
      {tier >= 1 && (
        <group name="traction-wheel-guards">
          <Both>
            {(s) =>
              tracked ? (
                <>
                  {/* A tread plate over the track, on brackets, with a rubber skirt outside. */}
                  <Paint position={[s * 0.86, 0.87, 0]} size={[0.62, 0.05, 2.1]} color={paint} />
                  <Box position={[s * 1.175, 0.8, 0]} size={[0.03, 0.18, 1.9]} color={rubber} />
                  <Paint
                    position={[s * 1.185, 0.88, 0]}
                    size={[0.035, 0.05, 2.1]}
                    color={traction}
                  />
                  {[-0.8, -0.27, 0.27, 0.8].map((z) => (
                    <group key={z} position={[s * 1.198, 0.79, z]}>
                      <Paint size={[0.03, 0.12, 0.09]} color={iron} />
                      <Bolts way={s > 0 ? 'x' : '-x'} at={[[s * 0.015, 0, 0]]} r={0.02} />
                    </group>
                  ))}
                  {[1, -1].map((end) => (
                    <group
                      key={end}
                      position={[s * 0.86, 0.8, end * 1.14]}
                      rotation={[end * 0.75, 0, 0]}
                    >
                      <Paint size={[0.6, 0.045, 0.3]} color={paint} />
                      <Paint
                        position={[0, 0, end * 0.15]}
                        size={[0.62, 0.05, 0.04]}
                        color={traction}
                      />
                    </group>
                  ))}
                </>
              ) : (
                <>
                  {/* Mud flaps on steel hangers behind both wheels. */}
                  {[
                    [0.04, 0.95, 0.44],
                    [-1.25, mudguard - 0.27, 0.46],
                  ].map(([z, y, h]) => (
                    <group key={z} position={[s * 0.92, y, z]} rotation={[0.08, 0, 0]}>
                      <Box size={[0.44, h, 0.028]} color={rubber} />
                      <Paint
                        position={[0, h / 2 - 0.03, 0]}
                        size={[0.47, 0.075, 0.06]}
                        color={gun}
                      />
                      <Paint
                        position={[0, -h / 2 + 0.05, 0.004]}
                        size={[0.45, 0.08, 0.04]}
                        color={traction}
                      />
                      <Bolts
                        way="z"
                        r={0.017}
                        at={[-0.16, 0, 0.16].map((x) => [x, h / 2 - 0.03, 0.03] as Vec)}
                      />
                    </group>
                  ))}
                  {/* Wider flares over both wheels. */}
                  {(
                    [
                      [0.58, 0.75, 1.17],
                      [0.43, -0.72, 1.13],
                    ] as const
                  ).map(([r, z, x]) => (
                    <group key={z} position={[s * x, r * grow, z]}>
                      <Arch
                        r={r * grow + 0.075}
                        thick={0.13}
                        wide={0.06}
                        from={0.5}
                        to={2.75}
                        color={traction}
                      />
                      <Bolts
                        way={s > 0 ? 'x' : '-x'}
                        r={0.016}
                        at={[0.7, 1.15, 1.6, 2.05, 2.5].map(
                          (a) =>
                            [
                              s * 0.03,
                              Math.sin(a) * (r * grow + 0.14),
                              Math.cos(a) * (r * grow + 0.14),
                            ] as Vec,
                        )}
                      />
                    </group>
                  ))}
                </>
              )
            }
          </Both>
        </group>
      )}
      {tier >= 2 && (
        <group name="traction-axle-braces">
          <Both>
            {(s) =>
              tracked ? (
                <>
                  {/* A beam ties the rollers together, with a cap over each hub. */}
                  <Hull
                    color={paint}
                    position={[s * 1.135, 0.375, 0]}
                    end={0.02}
                    cuts={[
                      { z: -0.86, w: 0.05, h: 0.09, r: 0.024 },
                      { z: 0, w: 0.06, h: 0.13, r: 0.028 },
                      { z: 0.86, w: 0.05, h: 0.09, r: 0.024 },
                    ]}
                  />
                  {[-1, -1 / 3, 1 / 3, 1].map((t) => (
                    <group key={t} position={[s * 1.15, 0.375, t * 0.85]}>
                      <Spun
                        way={s > 0 ? 'x' : '-x'}
                        color={gun}
                        outline={[
                          [0.105, -0.03],
                          [0.105, 0.03],
                          [0.085, 0.05],
                          [0, 0.05],
                        ]}
                      />
                      <Band at={[s * 0.01, 0, 0]} way="x" r={0.1} wide={0.026} color={traction} />
                      <Bolts way={s > 0 ? 'x' : '-x'} at={[[s * 0.05, 0, 0]]} r={0.026} />
                    </group>
                  ))}
                </>
              ) : (
                <>
                  {[-0.13, 0.13].map((z) => (
                    <group key={z}>
                      <Paint position={[s * 0.84, 1.1, z]} size={[0.24, 0.07, 0.13]} color={gun} />
                      <Shock
                        from={[s * 0.9, 0.73, z]}
                        to={[s * 0.9, 1.08, z]}
                        r={0.056}
                        accent={traction}
                      />
                    </group>
                  ))}
                  <Rod
                    from={[s * 0.7, 0.55, -0.42]}
                    to={[s * 0.92, 0.6, 0.22]}
                    radius={0.034}
                    color={iron}
                  />
                </>
              )
            }
          </Both>
        </group>
      )}
      {tier >= 3 && plough(kind, paint, grow)}
      {tier >= 4 && (
        <group name="traction-recovery-winch">
          <group position={[0, tracked ? 0.72 : 0.62, kind === 'crane' ? -1.42 : -1.4]}>
            <Paint position={[0, -0.12, 0.06]} size={[1.0, 0.06, 0.34]} color={gun} />
            <Winch at={[0, 0.04, 0]} wide={0.6} r={0.1} accent={traction} />
            <Paint position={[0, -0.02, -0.17]} size={[0.3, 0.12, 0.04]} color={iron} />
            <Rod from={[0, 0.0, -0.1]} to={[0, -0.02, -0.24]} radius={0.018} color={bright} />
            <mesh position={[0, -0.05, -0.28]} rotation={[0, Math.PI / 2, 0]} castShadow>
              <torusGeometry args={[0.045, 0.016, 8, 18, Math.PI * 1.6]} />
              <meshStandardMaterial color="#d0432f" metalness={0.4} roughness={0.4} />
            </mesh>
          </group>
          <Both>
            {(s) => (
              <Boards
                at={
                  tracked
                    ? [s * (kind === 'bulldozer' ? 0.98 : 1.0), 0.93, -0.42]
                    : [s * 1.0, mudguard + 0.21, -0.72]
                }
                side={s}
                flat={tracked}
              />
            )}
          </Both>
        </group>
      )}
      {tier >= 5 && (
        <group name="traction-all-terrain-cage">
          <Both>
            {(s) =>
              tracked ? (
                <>
                  <Bar
                    points={[
                      [s * 1.0, 0.88, 1.0],
                      [s * 1.2, 0.98, 0.94],
                      [s * 1.24, 1.02, 0.5],
                      [s * 1.24, 1.02, -0.6],
                      [s * 1.2, 0.98, -0.96],
                      [s * 1.0, 0.88, -1.0],
                    ]}
                    r={0.036}
                    color={gun}
                  />
                  {[-0.3, 0.3].map((z) => (
                    <Paint
                      key={z}
                      position={[s * 1.24, 1.02, z]}
                      size={[0.09, 0.09, 0.14]}
                      color={traction}
                    />
                  ))}
                  {[-0.5, 0, 0.5].map((z) => (
                    <Rod
                      key={z}
                      from={[s * 1.23, 1.02, z]}
                      to={[s * 1.08, 0.89, z]}
                      radius={0.026}
                      color={gun}
                    />
                  ))}
                  <Lamp at={[s * 1.1, 1.06, 0.98]} r={0.085} />
                </>
              ) : (
                <>
                  {/* A tube round the front mudguard, on past the shocks to the tail. */}
                  <Bar
                    points={[
                      ...[0.45, 0.9, 1.4, 1.9, 2.35].map((a): Vec => [
                        s * 1.21,
                        0.58 * grow + Math.sin(a) * (0.58 * grow + 0.22),
                        0.75 + Math.cos(a) * (0.58 * grow + 0.22),
                      ]),
                      [s * 1.2, 0.43 * grow + 0.7, -0.5],
                      [s * 1.19, 0.43 * grow + 0.68, -0.9],
                      [s * 1.12, 0.9, -1.3],
                    ]}
                    r={0.034}
                    color={gun}
                  />
                  {[0.9, 1.9].map((a) => (
                    <group
                      key={a}
                      position={[
                        s * 1.19,
                        0.58 * grow + Math.sin(a) * (0.58 * grow + 0.18),
                        0.75 + Math.cos(a) * (0.58 * grow + 0.18),
                      ]}
                      rotation={[-a, 0, 0]}
                    >
                      <Paint size={[0.09, 0.1, 0.13]} color={traction} />
                    </group>
                  ))}
                  <Lamp at={[s * 1.0, 0.58 * grow * 2 + 0.24, 0.92]} r={0.085} />
                </>
              )
            }
          </Both>
        </group>
      )}
    </>
  );
}

/** Slotted boards to put under a stuck wheel, strapped to the side or laid on the track guard. */
function Boards({ at, side, flat }: { at: Vec; side: number; flat: boolean }) {
  return (
    <group position={at} rotation={[flat ? -1.3 : 0, (side * Math.PI) / 2, 0, 'YXZ']}>
      {[0, 1].map((n) => (
        <group key={n} position={[n * 0.03, n * 0.02, n * 0.045]}>
          <Paint size={[0.82, 0.24, 0.035]} color={traction} />
          {[-3, -2, -1, 0, 1, 2, 3].map((i) => (
            <Box
              key={i}
              position={[i * 0.108, 0, 0.018]}
              rotation={[0, 0, i % 2 ? 0.5 : -0.5]}
              size={[0.036, 0.15, 0.022]}
              color="#1f8a54"
            />
          ))}
        </group>
      ))}
      {[-0.26, 0.26].map((x) => (
        <group key={x}>
          <Box position={[x, 0.01, 0.075]} size={[0.045, 0.3, 0.014]} color={rubber} />
          <Paint position={[x, 0.06, 0.088]} size={[0.062, 0.05, 0.02]} color={bright} />
          <Box position={[x, 0, -0.04]} size={[0.05, 0.2, 0.06]} color={gun} />
        </group>
      ))}
    </group>
  );
}

/** A push blade where there is room for one, scrapers before the wheels or a ripper where not. */
function plough(kind: VehicleKind, paint: string, grow: number) {
  if (kind === 'bulldozer')
    return (
      <group name="traction-mud-plow" position={[0, 0.62, -1.4]}>
        <Paint size={[1.7, 0.2, 0.2]} color={paint} />
        <Paint position={[0, 0.11, 0]} size={[1.74, 0.05, 0.22]} color={traction} />
        {[-0.62, 0, 0.62].map((x) => (
          <group key={x} position={[x, -0.04, -0.06]}>
            <Paint size={[0.17, 0.3, 0.26]} color={gun} />
            <group rotation={[Math.PI * 0.62, 0, 0]}>
              <Tooth at={[0, 0, 0.06]} wide={0.12} long={0.5} accent={traction} />
            </group>
          </group>
        ))}
        <Both>
          {(s) => (
            <Rod
              from={[s * 0.44, 0.06, 0.05]}
              to={[s * 0.44, 0.24, 0.32]}
              radius={0.055}
              color={iron}
            />
          )}
        </Both>
      </group>
    );
  if (kind === 'harvester' || kind === 'baler')
    return (
      <group name="traction-mud-plow">
        <Both>
          {(s) => (
            <group position={[s * 0.95, 0.27, 0.86 + 0.68 * grow]} rotation={[0, s * 0.42, 0]}>
              <Blade wide={0.6} paint={paint} />
              <Rod
                from={[-s * 0.1, 0.08, -0.05]}
                to={[-s * 0.3, 0.26, -0.5]}
                radius={0.04}
                color={iron}
              />
            </group>
          )}
        </Both>
      </group>
    );
  const z = kind === 'mixer' ? 1.98 : kind === 'blower' ? 1.72 : kind === 'sprayer' ? 1.72 : 1.72;
  return (
    <group name="traction-mud-plow" position={[0, 0.4, z]}>
      <Both>
        {(s) => (
          <>
            <group position={[s * 0.52, 0, -0.1]} rotation={[0, s * 0.24, 0]}>
              <Blade wide={1.1} paint={paint} />
            </group>
            <Rod
              from={[s * 0.4, 0.06, -0.12]}
              to={[s * 0.4, 0.2, -0.75]}
              radius={0.055}
              color={iron}
            />
            <Rod
              from={[s * 0.4, 0.22, -0.7]}
              to={[s * 0.2, 0.18, -0.1]}
              radius={0.036}
              color={bright}
            />
          </>
        )}
      </Both>
      <Paint position={[0, 0.02, 0.06]} size={[0.09, 0.46, 0.09]} color={gun} />
    </group>
  );
}

/** One wing of a plough: a curved sheet, a steel edge below, a coloured lip above. */
function Blade({ wide, paint }: { wide: number; paint: string }) {
  return (
    <>
      <Plate
        width={wide}
        bevel={0.008}
        color={paint}
        outline={[
          [0.13, 0.26],
          [0.05, 0.16],
          [0.01, 0.02],
          [0.03, -0.12],
          [0.11, -0.25],
          [0.07, -0.27],
          [-0.03, -0.13],
          [-0.05, 0.03],
          [-0.01, 0.18],
          [0.09, 0.28],
        ]}
      />
      <Paint position={[0, 0.265, 0.1]} size={[wide, 0.05, 0.075]} color={traction} />
      <Paint position={[0, -0.25, 0.105]} size={[wide, 0.09, 0.045]} color={bright} />
      <Bolts
        way="z"
        r={0.018}
        at={Array.from({ length: Math.round(wide * 5) }, (_, i, n = Math.round(wide * 5)) => [
          ((i + 0.5) / n - 0.5) * wide,
          -0.245,
          0.126,
        ])}
      />
      {[-0.36, 0.36].map((x) => (
        <Paint key={x} position={[x * wide, 0, -0.06]} size={[0.06, 0.4, 0.07]} color={gun} />
      ))}
    </>
  );
}
