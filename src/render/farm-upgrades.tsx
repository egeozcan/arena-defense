import { DoubleSide } from 'three';
import { Arch, Hull } from './bodywork';
import { Plate, Rod, Stripes } from './construction-parts';
import {
  Armour,
  Band,
  Bar,
  Bolts,
  Both,
  Canister,
  Housing,
  Line,
  Nozzle,
  Ram,
  Saw,
  Spun,
  Tooth,
  Turbine,
  brass,
  bright,
  gun,
  iron,
  rubber,
} from './equipment';
import { UPGRADE_COLORS, type VehicleUpgrades } from './vehicle-appearance';
import { Box, Coat, Paint, type Vec } from './vehicle-parts';
import { knifeSection, shutter } from './vehicle-shapes';
import { farmTexture } from './farm-parts';

const { attack, unique } = UPGRADE_COLORS;
const gold = '#f2b632';

/** `n` places evenly around a ring. */
const around = (n: number, r: number, from = 0) =>
  Array.from({ length: n }, (_, i) => {
    const a = from + (i / n) * Math.PI * 2;
    return { i, a, at: [Math.sin(a) * r, Math.cos(a) * r, 0] as Vec };
  });

/** A forged spike along +z. */
function Spike({ at, r, long, accent }: { at: Vec; r: number; long: number; accent: string }) {
  return (
    <group position={at}>
      <Spun
        way="z"
        color={accent}
        outline={[
          [r * 0.9, 0],
          [r * 1.25, long * 0.05],
          [r * 1.25, long * 0.2],
          [r * 0.95, long * 0.26],
        ]}
      />
      <Spun
        way="z"
        color={bright}
        outline={[
          [r, long * 0.2],
          [r * 0.86, long * 0.45],
          [r * 0.12, long * 0.98],
          [0, long],
        ]}
      />
    </group>
  );
}

/** Where the fans of the thresher turn, right of the middle. The driver sees between them. */
export const THRESHER_R = 0.31;
export const THRESHER: Vec = [1.38, 0.74, -0.2];
/** The small fans beside the great one, high enough to clear its duct. */
const SIDE_FAN = [0.96, 1.1];

/** Around the header: 3.24 wide, the reel turning at y .34 and the knife at y -.14. */
export function harvesterTools(u: VehicleUpgrades, paint: string, turning: boolean) {
  return (
    <>
      {u.attack >= 1 && (
        <group name="attack-reinforced-edge">
          {/* Hardened wear plates over the lip of the table. */}
          {[-2, -1, 0, 1, 2].map((i) => (
            <group key={i} position={[i * 0.58, -0.092, 0.47]} rotation={[0.1, 0, 0]}>
              <Paint size={[0.54, 0.04, 0.24]} color={iron} />
              <Paint position={[0, 0.004, 0.1]} size={[0.55, 0.05, 0.05]} color={attack} />
              <Bolts r={0.02} at={[-0.18, 0.18].map((x) => [x, 0.022, -0.04] as Vec)} />
            </group>
          ))}
        </group>
      )}
      {u.attack >= 2 && (
        <group name="attack-tool-drive">
          <Both>
            {(s) => (
              <group position={[s * 1.66, 0.34, 0.36]}>
                {/* A hydraulic motor with a planetary hub on each end of the reel. */}
                <Spun
                  way={s > 0 ? 'x' : '-x'}
                  color={gun}
                  outline={[
                    [0.24, 0],
                    [0.24, 0.05],
                    [0.165, 0.052],
                    [0.165, 0.17],
                    [0.125, 0.21],
                    [0, 0.21],
                  ]}
                />
                <Band at={[s * 0.026, 0, 0]} way="x" r={0.24} wide={0.036} color={attack} />
                {[0.08, 0.115, 0.15].map((x) => (
                  <Band key={x} at={[s * x, 0, 0]} way="x" r={0.165} wide={0.014} color={iron} />
                ))}
                <Bolts
                  way={s > 0 ? 'x' : '-x'}
                  r={0.02}
                  at={[0, 1, 2, 3, 4, 5].map((i) => {
                    const a = (i / 6) * Math.PI * 2;
                    return [s * 0.052, Math.cos(a) * 0.212, Math.sin(a) * 0.212];
                  })}
                />
                <Line
                  points={[
                    [s * 0.14, 0.12, -0.08],
                    [s * 0.16, 0.3, -0.2],
                    [s * 0.02, 0.32, -0.46],
                    [-s * 0.3, 0.02, -0.52],
                  ]}
                  r={0.032}
                  fitting={attack}
                />
              </group>
            )}
          </Both>
        </group>
      )}
      {u.attack >= 3 && (
        <group name="attack-piercing-teeth">
          {[-1.02, -0.34, 0.34, 1.02].map((x) => (
            <Tooth key={x} at={[x, -0.2, 0.56]} wide={0.13} long={0.62} accent={attack} />
          ))}
          <Both>
            {(s) => <Saw at={[s * 1.74, -0.1, 0.86]} r={0.33} accent={attack} side={s} />}
          </Both>
          <Both>
            {(s) => (
              <Paint
                position={[s * 1.68, 0.05, 0.62]}
                rotation={[0.5, 0, 0]}
                size={[0.07, 0.13, 0.52]}
                color={gun}
              />
            )}
          </Both>
        </group>
      )}
      {u.attack >= 4 && (
        <group name="attack-heavy-housing">
          <Both>
            {(s) => (
              <Plate
                position={[s * 1.652, 0, 0]}
                width={0.05}
                color={paint}
                outline={[
                  [-0.22, -0.2],
                  [-0.24, 0.34],
                  [0.02, 0.74],
                  [0.42, 0.76],
                  [0.78, 0.42],
                  [0.94, -0.02],
                  [0.84, -0.18],
                ]}
              />
            )}
          </Both>
          {/* A roll bar over the reel with a deflector behind. */}
          <Bar
            points={[
              [-1.64, 0.62, 0.02],
              [-1.56, 0.78, 0.06],
              [-0.8, 0.82, 0.08],
              [0.8, 0.82, 0.08],
              [1.56, 0.78, 0.06],
              [1.64, 0.62, 0.02],
            ]}
            r={0.045}
          />
          {[-1.1, 0, 1.1].map((x) => (
            <Band key={x} at={[x, 0.82, 0.08]} way="x" r={0.045} wide={0.2} color={attack} />
          ))}
          <Paint
            position={[0, 0.42, -0.13]}
            rotation={[-0.2, 0, 0]}
            size={[3.1, 0.42, 0.05]}
            color={gun}
          />
          <Paint position={[0, 0.645, -0.17]} size={[3.14, 0.06, 0.08]} color={attack} />
          {[-1.05, 0, 1.05].map((x) => (
            <Rod key={x} from={[x, 0.6, -0.14]} to={[x, 0.82, 0.08]} radius={0.03} color={gun} />
          ))}
        </group>
      )}
      {u.attack >= 5 && (
        <group name="attack-signature-tool">
          {/* A shaft of saws ahead of the knife. */}
          <Rod from={[-1.66, 0.06, 1.12]} to={[1.66, 0.06, 1.12]} radius={0.055} color={iron} />
          {[-3, -2, -1, 0, 1, 2, 3].map((i) => (
            <group key={i}>
              <Saw at={[i * 0.454, 0.06, 1.12]} r={0.29} accent={attack} side={i < 0 ? -1 : 1} />
              <Band
                at={[(i + 0.5) * 0.454, 0.06, 1.12]}
                way="x"
                r={0.055}
                wide={0.09}
                color={gun}
              />
            </group>
          ))}
          <Both>
            {(s) => (
              <>
                <Plate
                  position={[s * 1.62, 0, 0]}
                  width={0.09}
                  color={gun}
                  outline={[
                    [0.4, 0.2],
                    [0.7, 0.3],
                    [1.2, 0.16],
                    [1.24, 0.02],
                    [1.12, -0.06],
                    [0.72, 0.08],
                  ]}
                />
                <Spun
                  at={[s * 1.68, 0.06, 1.12]}
                  way={s > 0 ? 'x' : '-x'}
                  color={attack}
                  outline={[
                    [0.12, 0],
                    [0.12, 0.09],
                    [0.08, 0.13],
                    [0, 0.13],
                  ]}
                />
              </>
            )}
          </Both>
        </group>
      )}
      {u.unique >= 1 && (
        <group name="specialist-header-extensions">
          <Both>
            {(s) => (
              <>
                {/* The table, its trough and its knife go on, up to a longer snout. */}
                <group position={[s * 1.9, 0.03, 0]} rotation={[0, Math.PI / 2, 0]}>
                  <Hull
                    color={paint}
                    end={0.03}
                    cuts={[
                      { z: -0.27, w: 0.28, h: 0.4, r: 0.12 },
                      { z: 0.27, w: 0.28, h: 0.4, r: 0.12 },
                    ]}
                  />
                </group>
                <Paint position={[s * 1.9, -0.146, 0.26]} size={[0.5, 0.1, 0.68]} color={gun} />
                <Paint position={[s * 1.9, -0.134, 0.6]} size={[0.5, 0.06, 0.1]} color={brass} />
                {/* The same knife as on the table between, on a bar in the colour of the kit. */}
                <Paint position={[s * 1.9, -0.13, 0.63]} size={[0.44, 0.05, 0.08]} color={unique} />
                {[1.79, 2.0].map((x) => (
                  <group key={x} position={[s * x, -0.12, 0.64]}>
                    <mesh geometry={knifeSection(0.2, 0.34, 0.022)} castShadow receiveShadow>
                      <Coat color="#e3eaee" finish="metal" />
                    </mesh>
                  </group>
                ))}
                {[1.69, 1.895, 2.1].map((x) => (
                  <Spun
                    key={x}
                    way="z"
                    at={[s * x, -0.155, 0.6]}
                    color={iron}
                    outline={[
                      [0.034, 0],
                      [0.032, 0.14],
                      [0.008, 0.44],
                      [0, 0.45],
                    ]}
                  />
                ))}
                <Rod
                  from={[s * 1.7, 0.24, -0.02]}
                  to={[s * 2.14, 0.24, -0.02]}
                  radius={0.06}
                  color={unique}
                />
                <Hull
                  color={paint}
                  position={[s * 2.2, 0, 0]}
                  end={0.05}
                  cuts={[
                    { z: -0.3, y: 0.05, w: 0.2, h: 0.5, r: 0.09 },
                    { z: 0.1, y: 0.13, w: 0.27, h: 0.72, r: 0.125 },
                    { z: 0.52, y: 0.09, w: 0.29, h: 0.6, r: 0.135 },
                    { z: 0.98, y: -0.03, w: 0.24, h: 0.34, r: 0.115 },
                    { z: 1.16, y: -0.07, w: 0.2, h: 0.24, r: 0.1 },
                  ]}
                />
                <Hull
                  color={unique}
                  position={[s * 2.2, 0, 0]}
                  end={0.02}
                  cuts={[
                    { z: 1.13, y: -0.07, w: 0.215, h: 0.25, r: 0.105 },
                    { z: 1.32, y: -0.11, w: 0.13, h: 0.15, r: 0.062 },
                    { z: 1.44, y: -0.14, w: 0.05, h: 0.06, r: 0.024 },
                  ]}
                />
                <Paint position={[s * 2.2, -0.2, 0.42]} size={[0.2, 0.06, 1.3]} color={gun} />
                {/* Two hoops of cream like those on the inner snout, and a bolted wear plate. */}
                <Hull
                  color="#f3e6c8"
                  position={[s * 2.2, 0, 0]}
                  end={0.02}
                  cuts={[
                    { z: 0.74, y: 0.036, w: 0.284, h: 0.486, r: 0.13 },
                    { z: 0.83, y: 0.009, w: 0.272, h: 0.436, r: 0.125 },
                  ]}
                />
                <Hull
                  color="#f3e6c8"
                  position={[s * 2.2, 0, 0]}
                  end={0.02}
                  cuts={[
                    { z: 0.92, y: -0.012, w: 0.262, h: 0.382, r: 0.12 },
                    { z: 0.99, y: -0.033, w: 0.25, h: 0.345, r: 0.115 },
                  ]}
                />
                <Plate
                  position={[s * 2.333, 0, 0]}
                  width={0.034}
                  bevel={0.01}
                  color={gun}
                  outline={[
                    [-0.18, -0.12],
                    [-0.18, 0.26],
                    [0.1, 0.36],
                    [0.5, 0.26],
                    [0.58, -0.12],
                  ]}
                />
                <group position={[s * 2.352, 0.08, 0.18]} rotation={[0, (s * Math.PI) / 2, 0]}>
                  <Stripes position={[0, 0, 0]} width={0.5} height={0.13} />
                </group>
                <Bolts
                  way={s > 0 ? 'x' : '-x'}
                  r={0.024}
                  at={[
                    [s * 2.35, -0.07, -0.13],
                    [s * 2.35, 0.21, -0.13],
                    [s * 2.35, 0.21, 0.45],
                    [s * 2.35, -0.07, 0.51],
                  ]}
                />
              </>
            )}
          </Both>
        </group>
      )}
      {u.unique >= 2 && (
        <group name="specialist-header-lift">
          <Both>
            {(s) => (
              <>
                <Ram
                  from={[s * 0.68, 0.5, -0.62]}
                  to={[s * 1.02, 0.24, -0.06]}
                  r={0.072}
                  accent={unique}
                />
                <Paint position={[s * 1.02, 0.2, -0.06]} size={[0.24, 0.1, 0.2]} color={gun} />
                <Paint position={[s * 0.68, 0.44, -0.66]} size={[0.24, 0.16, 0.16]} color={gun} />
              </>
            )}
          </Both>
        </group>
      )}
      {u.unique >= 4 && (
        <group name="specialist-high-cutter">
          <Both>
            {(s) => (
              <group
                position={[s * 2.2, 0.46, -0.08]}
                rotation={[0, 0, -s * 0.2]}
                scale={[1, 0.8, 1]}
              >
                {/* A mast of knives leans out at each end, clear of the driver's view. */}
                <Hull
                  color={gun}
                  position={[0, 0.7, 0]}
                  rotation={[-Math.PI / 2, 0, 0]}
                  end={0.04}
                  cuts={[
                    { z: -0.72, w: 0.2, h: 0.34, r: 0.07, y: 0.06 },
                    { z: -0.3, w: 0.14, h: 0.22, r: 0.06, y: 0.03 },
                    { z: 0.4, w: 0.12, h: 0.17, r: 0.055 },
                    { z: 0.8, w: 0.1, h: 0.13, r: 0.045, y: -0.03 },
                  ]}
                />
                <Paint position={[0, 0.72, 0.1]} size={[0.07, 1.42, 0.05]} color={iron} />
                {/* A spine of holes keeps the mast light, straps hold the knives to it. */}
                <Paint
                  position={[s * 0.062, 0.62, -0.01]}
                  size={[0.03, 0.98, 0.075]}
                  color={paint}
                />
                <Bolts
                  way={s > 0 ? 'x' : '-x'}
                  r={0.021}
                  at={[0.2, 0.41, 0.62, 0.83, 1.04].map((y) => [s * 0.076, y, -0.01])}
                />
                {[0.36, 0.82, 1.2].map((y) => (
                  <Paint
                    key={y}
                    position={[0, y, 0.01]}
                    size={[0.17, 0.075, 0.2]}
                    color={y > 1 ? unique : iron}
                  />
                ))}
                {Array.from({ length: 9 }, (_, i) => (
                  <Plate
                    key={i}
                    position={[0, 0.09 + i * 0.158, 0.1]}
                    width={0.04}
                    bevel={0.006}
                    color={bright}
                    outline={[
                      [0, 0.06],
                      [0.25, 0.012],
                      [0.25, -0.012],
                      [0, -0.06],
                    ]}
                  />
                ))}
                {/* The belt that drives the knives runs over a wheel at the top. */}
                <group position={[0, 1.5, 0.04]}>
                  <Spun
                    way={s > 0 ? 'x' : '-x'}
                    at={[-s * 0.05, 0, 0]}
                    color={gun}
                    outline={[
                      [0.1, 0],
                      [0.115, 0.01],
                      [0.115, 0.09],
                      [0.1, 0.1],
                      [0, 0.1],
                    ]}
                  />
                  <Band at={[0, 0, 0]} way="x" r={0.112} wide={0.04} color={unique} />
                  <Bolts way={s > 0 ? 'x' : '-x'} r={0.03} at={[[s * 0.05, 0, 0]]} />
                </group>
                <Rod from={[0, 0.1, -0.13]} to={[0, 1.49, -0.07]} radius={0.017} color={rubber} />
                <Paint position={[0, 0.02, 0.0]} size={[0.24, 0.14, 0.3]} color={gun} />
                <Ram
                  from={[-s * 0.3, -0.24, -0.06]}
                  to={[-s * 0.05, 0.7, -0.06]}
                  r={0.05}
                  accent={unique}
                />
              </group>
            )}
          </Both>
        </group>
      )}
      {u.unique >= 5 && (
        <group name="specialist-thresher-turbines">
          <Both>
            {(s) => (
              <>
                {/* Two fans on necks that grow out of the trough, either side of the view. */}
                <Turbine
                  at={[s * THRESHER[0], THRESHER[1], THRESHER[2]]}
                  r={THRESHER_R}
                  color={paint}
                  accent={unique}
                  wheel={!turning}
                />
                <Hull
                  color={paint}
                  position={[s * 1.38, 0.28, -0.18]}
                  rotation={[-Math.PI / 2, 0, 0]}
                  cuts={[
                    { z: -0.24, w: 0.5, h: 0.3, r: 0.12 },
                    { z: 0.0, w: 0.26, h: 0.22, r: 0.1 },
                    { z: 0.26, w: 0.36, h: 0.28, r: 0.12 },
                  ]}
                />
                <Band at={[s * 1.38, 0.3, -0.18]} r={0.15} wide={0.05} color={unique} />
                {/* A yoke holds each fan from below, a strut from behind. */}
                <group
                  position={[s * THRESHER[0], THRESHER[1], THRESHER[2]]}
                  rotation={[0, Math.PI / 2, 0]}
                >
                  <Arch
                    r={0.335}
                    thick={0.06}
                    wide={0.16}
                    from={Math.PI - 0.15}
                    to={Math.PI * 2 + 0.15}
                    color={gun}
                  />
                </group>
                <Both>
                  {(t) => (
                    <>
                      <Bolts
                        way={t > 0 ? 'x' : '-x'}
                        r={0.036}
                        at={[[s * THRESHER[0] + t * 0.395, THRESHER[1], THRESHER[2]]]}
                      />
                      <Rod
                        from={[s * 1.38 + t * 0.31, 0.56, -0.2]}
                        to={[s * 1.38 + t * 0.24, 0.1, -0.24]}
                        radius={0.032}
                        color={bright}
                      />
                    </>
                  )}
                </Both>
                {/* The arm that carries it from the end of the table, for all to see. */}
                <Plate
                  position={[s * 1.75, 0, 0]}
                  width={0.075}
                  color={unique}
                  outline={[
                    [-0.3, 0.74],
                    [-0.23, 0.84],
                    [-0.15, 0.84],
                    [-0.08, 0.74],
                    [-0.08, 0.52],
                    [0.08, 0.28],
                    [-0.32, 0.28],
                    [-0.28, 0.5],
                  ]}
                />
                <Spun
                  at={[s * 1.68, THRESHER[1], THRESHER[2]]}
                  way={s > 0 ? 'x' : '-x'}
                  color={gun}
                  outline={[
                    [0.1, 0],
                    [0.1, 0.13],
                    [0.06, 0.155],
                    [0, 0.155],
                  ]}
                />
                <Line
                  points={[
                    [s * 1.38, 0.74, -0.44],
                    [s * 1.38, 0.7, -0.66],
                    [s * 1.38, 0.42, -0.72],
                    [s * 1.38, 0.12, -0.54],
                    [s * 1.38, 0.05, -0.24],
                  ]}
                  r={0.12}
                  color={gun}
                  fitting={iron}
                />
              </>
            )}
          </Both>
        </group>
      )}
    </>
  );
}

/** On the tank, whose middle is at y 1.354, z .662. */
export function sprayerTank(u: VehicleUpgrades, paint: string) {
  return (
    <>
      {u.unique >= 1 && (
        <group name="specialist-pressure-pump">
          <Housing at={[0, 1.98, 0.36]} size={[0.52, 0.26, 0.34]} color={paint} accent={unique} />
          <Both>
            {(s) => (
              <>
                <Rod
                  from={[s * 0.26, 1.96, 0.36]}
                  to={[s * 0.4, 1.96, 0.36]}
                  radius={0.085}
                  color={gun}
                />
                <Rod
                  from={[s * 0.4, 1.96, 0.36]}
                  to={[s * 0.43, 1.96, 0.36]}
                  radius={0.095}
                  color={unique}
                />
                <Line
                  points={[
                    [s * 0.36, 1.9, 0.44],
                    [s * 0.5, 1.8, 0.5],
                    [s * 0.56, 1.64, 0.56],
                    [s * 0.5, 1.5, 0.62],
                  ]}
                  r={0.03}
                />
              </>
            )}
          </Both>
          <Paint position={[0, 1.83, 0.36]} size={[0.62, 0.06, 0.3]} color={gun} />
        </group>
      )}
      {u.unique >= 3 && (
        <group name="specialist-sticky-reservoirs">
          <Both>
            {(s) => (
              <>
                <Paint position={[s * 0.86, 1.4, 0.55]} size={[0.44, 0.06, 0.44]} color={gun} />
                <Canister
                  at={[s * 0.86, 1.78, 0.55]}
                  r={0.185}
                  h={0.7}
                  color="#f0b429"
                  accent={unique}
                />
                <Line
                  points={[
                    [s * 0.86, 2.18, 0.55],
                    [s * 0.78, 2.3, 0.6],
                    [s * 0.6, 2.22, 0.66],
                    [s * 0.4, 1.85, 0.68],
                  ]}
                  r={0.032}
                  fitting={unique}
                />
              </>
            )}
          </Both>
        </group>
      )}
      {u.unique >= 4 && (
        <group name="specialist-acid-canister" position={[0, 1.93, 0.86]}>
          {/* A glass vessel in a cage, two thirds full. The acid glows from below. */}
          <mesh position={[0, 0.24, 0]}>
            <cylinderGeometry args={[0.145, 0.145, 0.3, 24]} />
            <meshStandardMaterial
              color="#7fc31c"
              emissive="#5fa80c"
              emissiveIntensity={0.55}
              roughness={0.3}
            />
          </mesh>
          <mesh position={[0, 0.392, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.146, 24]} />
            <meshStandardMaterial color="#e4ff8c" emissive="#b4e63a" emissiveIntensity={0.7} />
          </mesh>
          {[
            [0.06, 0.41, 0.07, 0.034],
            [-0.05, 0.405, 0.09, 0.026],
            [0.02, 0.402, -0.04, 0.04],
            [0.1, 0.21, 0.1, 0.022],
            [-0.09, 0.3, 0.108, 0.017],
            [0.0, 0.16, 0.143, 0.02],
          ].map(([x, y, z, r]) => (
            <mesh key={x} position={[x, y, z]}>
              <sphereGeometry args={[r, 10, 8]} />
              <meshStandardMaterial color="#dcff7a" emissive="#a6dc2c" roughness={0.15} />
            </mesh>
          ))}
          <mesh position={[0, 0.31, 0]} renderOrder={2}>
            <cylinderGeometry args={[0.175, 0.175, 0.44, 24, 1, true]} />
            <meshPhysicalMaterial
              color="#dff7e4"
              transparent
              opacity={0.24}
              roughness={0.04}
              clearcoat={1}
              depthWrite={false}
            />
          </mesh>
          {[0.04, 0.55].map((y) => (
            <Spun
              key={y}
              at={[0, y, 0]}
              color={gun}
              outline={[
                [0.19, 0],
                [0.21, 0.02],
                [0.21, 0.07],
                [0.18, 0.1],
                [0, 0.1],
              ]}
            />
          ))}
          <Band at={[0, 0.6, 0]} r={0.205} wide={0.03} color={unique} />
          {[0, 1, 2, 3, 4, 5].map((i) => {
            const a = (i / 6) * Math.PI * 2 + 0.3;
            const [x, z] = [Math.cos(a) * 0.195, Math.sin(a) * 0.195];
            return (
              <Rod key={i} from={[x, 0.08, z]} to={[x, 0.6, z]} radius={0.014} color={bright} />
            );
          })}
          <Stripes position={[0, 0.3, 0.176]} width={0.16} height={0.1} />
        </group>
      )}
      {u.unique >= 5 && (
        <group name="specialist-radial-fog-cannon" position={[0, 2.12, 0.36]}>
          {/* A flanged riser, a bell that opens upward and a lid that opens down over it: the fog
              leaves through the slot between them, all the way round. */}
          <Spun
            at={[0, -0.02, 0]}
            color={gun}
            outline={[
              [0.24, 0],
              [0.24, 0.05],
              [0.15, 0.07],
              [0.13, 0.14],
              [0.13, 0.26],
              [0.17, 0.33],
            ]}
          />
          <Bolts r={0.022} at={around(6, 0.195).map(({ at }) => [at[0], 0.035, at[1]] as Vec)} />
          <Spun
            at={[0, 0.28, 0]}
            color={paint}
            sides={48}
            outline={[
              [0.13, 0],
              [0.19, 0.02],
              [0.3, 0.07],
              [0.42, 0.15],
              [0.5, 0.25],
              [0.47, 0.26],
              [0.38, 0.17],
              [0.2, 0.12],
              [0, 0.11],
            ]}
          />
          <Spun
            at={[0, 0.4, 0]}
            color="#17232b"
            outline={[
              [0.3, 0],
              [0.27, 0.13],
              [0.3, 0.26],
            ]}
          />
          {around(16, 0.4).map(({ i, a, at }) => (
            <Paint
              key={i}
              position={[at[0], 0.545, at[1]]}
              rotation={[0, Math.PI / 2 - a, 0]}
              size={[0.018, 0.15, 0.13]}
              color={bright}
            />
          ))}
          <Band at={[0, 0.535, 0]} r={0.495} wide={0.045} color={unique} />
          <Spun
            at={[0, 0.6, 0]}
            color={paint}
            sides={48}
            outline={[
              [0, -0.02],
              [0.4, 0.02],
              [0.55, -0.01],
              [0.57, 0.02],
              [0.5, 0.08],
              [0.36, 0.15],
              [0.2, 0.2],
              [0, 0.215],
            ]}
          />
          <Band at={[0, 0.612, 0]} r={0.565} wide={0.035} color={unique} />
          {/* The motor that spins the vanes, under a cowl with a lifting eye. */}
          <Spun
            at={[0, 0.79, 0]}
            color={gun}
            outline={[
              [0.17, 0],
              [0.17, 0.03],
              [0.13, 0.05],
              [0.125, 0.13],
              [0.09, 0.17],
              [0, 0.18],
            ]}
          />
          <mesh position={[0, 0.99, 0]} castShadow>
            <torusGeometry args={[0.05, 0.016, 8, 20]} />
            <Coat color={unique} />
          </mesh>
          {/* Two pressure lines climb from the pump into the riser. */}
          <Both>
            {(s) => (
              <Line
                points={[
                  [s * 0.2, -0.12, -0.06],
                  [s * 0.34, 0.0, -0.1],
                  [s * 0.32, 0.18, -0.07],
                  [s * 0.12, 0.22, -0.02],
                ]}
                r={0.036}
                fitting={unique}
              />
            )}
          </Both>
        </group>
      )}
    </>
  );
}

/** Along the boom: the pipe lies at y 1.13, z 1.56 and is 4.84 long. */
export function sprayerBoom(u: VehicleUpgrades, paint: string) {
  return (
    <>
      {u.attack >= 1 && (
        <group name="attack-reinforced-edge">
          {/* A second, high-pressure line under the first. */}
          <Rod from={[-2.36, 1.02, 1.62]} to={[2.36, 1.02, 1.62]} radius={0.032} color={bright} />
          {[-1.5, -0.5, 0.5, 1.5].map((x) => (
            <group key={x}>
              <Band at={[x, 1.02, 1.62]} way="x" r={0.034} wide={0.1} color={attack} />
              <Paint position={[x, 1.07, 1.6]} size={[0.05, 0.13, 0.06]} color={gun} />
            </group>
          ))}
          <Both>
            {(s) => (
              <Band at={[s * 2.36, 1.02, 1.62]} way="x" r={0.045} wide={0.07} color={attack} />
            )}
          </Both>
        </group>
      )}
      {u.attack >= 2 && (
        <group name="attack-tool-drive">
          <Both>
            {(s) => (
              <>
                <Housing
                  at={[s * 0.62, 1.52, 1.5]}
                  size={[0.36, 0.24, 0.26]}
                  color={paint}
                  accent={attack}
                />
                <Rod
                  from={[s * 0.8, 1.5, 1.5]}
                  to={[s * 0.93, 1.5, 1.5]}
                  radius={0.075}
                  color={gun}
                />
                <Line
                  points={[
                    [s * 0.88, 1.45, 1.56],
                    [s * 0.98, 1.34, 1.66],
                    [s * 0.96, 1.14, 1.72],
                    [s * 0.86, 1.02, 1.64],
                  ]}
                  r={0.025}
                  fitting={attack}
                />
              </>
            )}
          </Both>
        </group>
      )}
      {u.attack >= 3 && (
        <group name="attack-piercing-teeth">
          {[-1.5, -0.5, 0.5, 1.5].flatMap((x) => [
            <Nozzle key={x} at={[x, 1.02, 1.64]} r={0.055} long={0.36} accent={attack} />,
            <Nozzle
              key={x + 0.2}
              at={[x + (x > 0 ? 0.22 : -0.22), 1.02, 1.64]}
              r={0.05}
              long={0.3}
              accent={attack}
            />,
          ])}
        </group>
      )}
      {u.attack >= 4 && (
        <group name="attack-heavy-housing">
          <Both>
            {(s) => (
              <>
                <Canister
                  at={[s * 1.86, 1.52, 1.54]}
                  way={s > 0 ? 'x' : '-x'}
                  r={0.13}
                  h={0.8}
                  color={paint}
                  accent={attack}
                />
                <Line
                  points={[
                    [s * 1.52, 1.5, 1.6],
                    [s * 1.44, 1.42, 1.7],
                    [s * 1.5, 1.2, 1.74],
                    [s * 1.6, 1.04, 1.66],
                  ]}
                  r={0.026}
                  fitting={attack}
                />
              </>
            )}
          </Both>
        </group>
      )}
      {u.attack >= 5 && (
        <group name="attack-signature-tool">
          <Both>
            {(s) => (
              <group position={[s * 1.18, 1.42, 1.56]}>
                {/* A water cannon in a yoke. */}
                <Rod from={[0, -0.03, 0]} to={[0, 0.06, 0]} radius={0.14} color={gun} />
                <Band at={[0, 0.03, 0]} r={0.14} wide={0.03} color={attack} />
                {[-1, 1].map((e) => (
                  <Paint
                    key={e}
                    position={[e * 0.14, 0.2, 0]}
                    size={[0.045, 0.34, 0.16]}
                    color={gun}
                  />
                ))}
                <Rod from={[-0.18, 0.28, 0]} to={[0.18, 0.28, 0]} radius={0.05} color={bright} />
                <group position={[0, 0.28, -0.24]} rotation={[-0.12, 0, 0]}>
                  <Spun
                    way="z"
                    color={paint}
                    outline={[
                      [0, 0],
                      [0.09, 0.01],
                      [0.115, 0.06],
                      [0.115, 0.4],
                      [0.09, 0.46],
                    ]}
                  />
                  <Nozzle at={[0, 0, 0.44]} r={0.115} long={0.5} accent={attack} />
                </group>
              </group>
            )}
          </Both>
        </group>
      )}
      {u.unique >= 2 && (
        <group name="specialist-fan-nozzles">
          <Both>
            {(s) => (
              <group position={[s * 2.42, 1.13, 1.56]}>
                {/* Three jets spread beyond each tip. */}
                <Spun
                  way={s > 0 ? 'x' : '-x'}
                  color={gun}
                  outline={[
                    [0.09, -0.12],
                    [0.13, -0.08],
                    [0.13, 0.06],
                    [0.09, 0.12],
                    [0, 0.12],
                  ]}
                />
                <Band at={[0, 0, 0]} way="x" r={0.13} wide={0.05} color={unique} />
                {[0.15, 0.65, 1.15].map((a) => (
                  <group key={a} rotation={[0, s * a, 0]}>
                    <Nozzle at={[0, 0, 0.08]} r={0.055} long={0.26} accent={unique} />
                  </group>
                ))}
              </group>
            )}
          </Both>
        </group>
      )}
    </>
  );
}

function Bale({ at, turn = 0 }: { at: Vec; turn?: number }) {
  return (
    <group position={at} rotation={[0, turn, 0]}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[0.6, 0.3, 0.36]} />
        <meshStandardMaterial map={farmTexture('straw')} roughness={0.96} />
      </mesh>
      {[-0.17, 0.17].map((x) => (
        <Box key={x} position={[x, 0, 0]} size={[0.03, 0.31, 0.37]} color="#7b4c29" />
      ))}
    </group>
  );
}

/** Around the press, a box 1.08 wide whose mouth is at z .8. The way of the bale stays free. */
export function balerTools(u: VehicleUpgrades, paint: string) {
  return (
    <>
      {u.attack >= 1 && (
        <group name="attack-reinforced-edge">
          {/* A bolted steel collar around the mouth, its corners painted. */}
          <Both>
            {(s) => (
              <>
                <Paint position={[s * 0.62, 0, 0.72]} size={[0.07, 1.0, 0.2]} color={iron} />
                <Paint position={[0, s * 0.48, 0.72]} size={[1.24, 0.07, 0.2]} color={iron} />
                {[-1, 1].map((e) => (
                  <group key={e}>
                    <Paint
                      position={[s * 0.6, e * 0.46, 0.72]}
                      size={[0.14, 0.14, 0.22]}
                      color={attack}
                    />
                    <Bolts way="z" r={0.024} at={[[s * 0.61, e * 0.47, 0.83]]} />
                  </group>
                ))}
              </>
            )}
          </Both>
        </group>
      )}
      {u.attack >= 2 && (
        <group name="attack-tool-drive">
          <Both>
            {(s) => (
              <group position={[s * 0.6, 0.02, -0.06]}>
                {/* A flywheel keeps the plunger going. */}
                <mesh
                  position={[s * 0.09, 0, 0]}
                  rotation={[0, Math.PI / 2, 0]}
                  castShadow
                  receiveShadow
                >
                  <torusGeometry args={[0.32, 0.05, 12, 40]} />
                  <meshStandardMaterial color={iron} metalness={0.75} roughness={0.35} />
                </mesh>
                <Band at={[s * 0.09, 0, 0]} way="x" r={0.1} wide={0.12} color={gun} />
                {[0, 1, 2, 3, 4].map((i) => (
                  <group
                    key={i}
                    position={[s * 0.09, 0, 0]}
                    rotation={[(i / 5) * Math.PI * 2, 0, 0]}
                  >
                    <Paint position={[0, 0.19, 0]} size={[0.045, 0.22, 0.06]} color={attack} />
                  </group>
                ))}
                <Bolts way={s > 0 ? 'x' : '-x'} r={0.045} at={[[s * 0.15, 0, 0]]} />
              </group>
            )}
          </Both>
        </group>
      )}
      {u.attack >= 3 && (
        <group name="attack-piercing-teeth">
          <Both>
            {(s) => (
              <>
                {[-0.3, 0, 0.3].map((y) => (
                  <Spike key={y} at={[s * 0.62, y, 0.8]} r={0.05} long={0.34} accent={attack} />
                ))}
                {[-0.32, 0, 0.32].map((x) => (
                  <Spike key={x} at={[x, s * 0.48, 0.8]} r={0.05} long={0.34} accent={attack} />
                ))}
              </>
            )}
          </Both>
        </group>
      )}
      {u.attack >= 4 && (
        <group name="attack-heavy-housing">
          <Both>
            {(s) => (
              <>
                <Armour
                  at={[s * 0.68, -0.2, 0.28]}
                  size={[0.62, 0.36]}
                  turn={[0, (s * Math.PI) / 2, 0]}
                  color={paint}
                  accent={attack}
                />
                <Ram
                  from={[s * 0.44, 0.52, -0.42]}
                  to={[s * 0.44, 0.52, 0.7]}
                  r={0.075}
                  accent={attack}
                />
              </>
            )}
          </Both>
        </group>
      )}
      {u.attack >= 5 && (
        <group name="attack-signature-tool">
          {/* A muzzle brake: two frames on four rails, with vents to the sides. */}
          {[1.1, 1.36].map((z) => (
            <group key={z} position={[0, 0, z]}>
              <Both>
                {(s) => (
                  <>
                    <Paint position={[s * 0.6, 0, 0]} size={[0.15, 1.06, 0.12]} color={gun} />
                    <Paint position={[0, s * 0.48, 0]} size={[1.06, 0.15, 0.12]} color={gun} />
                    {[-1, 1].map((e) => (
                      <Paint
                        key={e}
                        position={[s * 0.6, e * 0.48, 0]}
                        size={[0.22, 0.22, 0.16]}
                        color={attack}
                      />
                    ))}
                  </>
                )}
              </Both>
            </group>
          ))}
          <Both>
            {(s) => (
              <>
                {[-1, 1].map((e) => (
                  <Rod
                    key={e}
                    from={[s * 0.6, e * 0.48, 0.76]}
                    to={[s * 0.6, e * 0.48, 1.45]}
                    radius={0.06}
                    color={iron}
                  />
                ))}
                {[-0.24, 0, 0.24].map((y) => (
                  <Paint
                    key={y}
                    position={[s * 0.61, y, 1.23]}
                    rotation={[0, s * 0.7, 0]}
                    size={[0.05, 0.16, 0.2]}
                    color={bright}
                  />
                ))}
              </>
            )}
          </Both>
        </group>
      )}
      {u.unique >= 1 && (
        <group name="specialist-baler-stage-1">
          {/* A chute carries the bale further before it flies. */}
          <Paint position={[0, -0.43, 1.12]} size={[0.8, 0.05, 0.66]} color={iron} />
          <Both>
            {(s) => (
              <>
                <Plate
                  position={[s * 0.42, 0, 0]}
                  width={0.05}
                  color={paint}
                  outline={[
                    [0.8, -0.47],
                    [0.8, -0.16],
                    [1.3, -0.3],
                    [1.48, -0.42],
                    [1.46, -0.47],
                  ]}
                />
                <Rod
                  from={[s * 0.42, -0.15, 0.82]}
                  to={[s * 0.42, -0.31, 1.36]}
                  radius={0.028}
                  color={unique}
                />
                <Rod
                  from={[s * 0.36, -0.46, 1.3]}
                  to={[s * 0.4, -0.5, 0.5]}
                  radius={0.03}
                  color={gun}
                />
              </>
            )}
          </Both>
        </group>
      )}
      {u.unique >= 2 && (
        <group name="specialist-baler-stage-2">
          {/* Recoil rams along the lower edges. */}
          <Both>
            {(s) => (
              <Ram
                from={[s * 0.62, -0.42, -0.42]}
                to={[s * 0.62, -0.42, 0.62]}
                r={0.07}
                accent={unique}
                open={0.34}
              />
            )}
          </Both>
        </group>
      )}
      {u.unique >= 3 && (
        <group name="specialist-baler-stage-3">
          {/* A magazine with the next two bales. */}
          <Paint position={[0, 0.47, 0.04]} size={[0.78, 0.07, 0.66]} color={gun} />
          <Both>
            {(s) => (
              <>
                <Plate
                  position={[s * 0.38, 0, 0]}
                  width={0.05}
                  color={paint}
                  outline={[
                    [-0.28, 0.46],
                    [-0.24, 0.92],
                    [-0.1, 0.98],
                    [0.22, 0.98],
                    [0.36, 0.46],
                  ]}
                />
                <Rod
                  from={[s * 0.38, 0.99, -0.12]}
                  to={[s * 0.38, 0.99, 0.24]}
                  radius={0.035}
                  color={unique}
                />
              </>
            )}
          </Both>
          <Bale at={[0, 0.67, 0.05]} />
          <Bale at={[0, 0.98, 0.06]} turn={0.06} />
        </group>
      )}
      {u.unique >= 4 && (
        <group name="specialist-baler-stage-4">
          {/* Flared cheeks let a wider bale through. */}
          <Both>
            {(s) => (
              <>
                <group position={[s * 0.72, 0, 0.94]} rotation={[0, s * 0.42, 0]}>
                  <Paint size={[0.07, 0.94, 0.46]} color={paint} />
                  <Paint position={[0, 0, 0.23]} size={[0.09, 0.98, 0.06]} color={unique} />
                  <Bolts
                    way={s > 0 ? 'x' : '-x'}
                    r={0.026}
                    at={[-0.32, 0, 0.32].map((y) => [s * 0.035, y, -0.1] as Vec)}
                  />
                </group>
                <Rod
                  from={[s * 0.6, 0.3, 0.6]}
                  to={[s * 0.8, 0.3, 1.0]}
                  radius={0.03}
                  color={bright}
                />
              </>
            )}
          </Both>
        </group>
      )}
      {u.unique >= 5 && (
        <group name="specialist-baler-stage-5">
          {/* Pressure bottles burst the straw when it lands. */}
          <Both>
            {(s) => (
              <>
                <Canister
                  at={[s * 0.72, 0.32, 0.12]}
                  way="z"
                  r={0.14}
                  h={0.92}
                  color={paint}
                  accent={unique}
                />
                <Line
                  points={[
                    [s * 0.72, 0.36, 0.62],
                    [s * 0.78, 0.42, 0.76],
                    [s * 0.7, 0.5, 0.84],
                    [s * 0.5, 0.46, 0.82],
                  ]}
                  r={0.034}
                  fitting={unique}
                />
              </>
            )}
          </Both>
        </group>
      )}
    </>
  );
}

/** Around the duct, .83 in radius at its mouth. The sweep of the propeller stays free. */
export function blowerTools(u: VehicleUpgrades, paint: string) {
  return (
    <>
      {u.attack >= 1 && (
        <group name="attack-tool-stage-1">
          <Spun
            way="z"
            at={[0, 0, 0.43]}
            color={iron}
            outline={[
              [0.87, -0.07],
              [0.93, -0.05],
              [0.95, 0],
              [0.93, 0.07],
              [0.88, 0.09],
              [0.84, 0.05],
            ]}
          />
          {around(4, 0.935, Math.PI / 4).map(({ i, a, at }) => (
            <group key={i} position={[at[0], at[1], 0.44]} rotation={[0, 0, -a]}>
              <Paint size={[0.36, 0.07, 0.16]} color={attack} />
              <Bolts r={0.026} at={[-0.11, 0.11].map((x) => [x, 0.035, 0] as Vec)} />
            </group>
          ))}
        </group>
      )}
      {u.attack >= 2 && (
        <group name="attack-tool-stage-2">
          <Both>
            {(s) => (
              <group rotation={[0, 0, -s * 0.72]}>
                {/* Booster motors on saddles. */}
                <Paint position={[0, 0.82, -0.02]} size={[0.24, 0.12, 0.34]} color={gun} />
                <Canister
                  at={[0, 0.96, -0.02]}
                  way="z"
                  r={0.13}
                  h={0.52}
                  color={gun}
                  accent={attack}
                  valve={false}
                />
                <Line
                  points={[
                    [0, 0.96, -0.27],
                    [0, 0.98, -0.42],
                    [0, 0.8, -0.5],
                    [0, 0.6, -0.42],
                  ]}
                  r={0.04}
                />
              </group>
            )}
          </Both>
        </group>
      )}
      {u.attack >= 3 && (
        <group name="attack-tool-stage-3">
          {around(12, 0.89, Math.PI / 12).map(({ i, at }) => (
            <Spike key={i} at={[at[0], at[1], 0.48]} r={0.036} long={0.3} accent={attack} />
          ))}
        </group>
      )}
      {u.attack >= 4 && (
        <group name="attack-tool-stage-4">
          {around(8, 0.93, Math.PI / 8)
            .filter(({ at }) => Math.abs(at[0]) < 0.8)
            .map(({ i, a, at }) => (
              <group key={i} position={[at[0], at[1], 0.1]} rotation={[0, 0, -a]}>
                <group rotation={[-Math.PI / 2, 0, 0]}>
                  <Armour at={[0, 0, 0]} size={[0.52, 0.36]} color={paint} accent={attack} />
                </group>
              </group>
            ))}
        </group>
      )}
      {u.attack >= 5 && (
        <group name="attack-tool-stage-5">
          {/* A second stage squeezes the wind into a jet. */}
          <Spun
            way="z"
            at={[0, 0, 0.62]}
            color={paint}
            outline={[
              [0.94, 0],
              [0.94, 0.05],
              [0.84, 0.34],
              [0.8, 0.34],
              [0.88, 0.02],
            ]}
          />
          <Spun
            way="z"
            at={[0, 0, 0.93]}
            color={attack}
            outline={[
              [0.87, 0],
              [0.88, 0.05],
              [0.83, 0.1],
              [0.78, 0.08],
              [0.79, 0],
            ]}
          />
          {around(6, 0.92).map(({ i, at }) => (
            <Rod
              key={i}
              from={[at[0], at[1], 0.4]}
              to={[at[0] * 0.98, at[1] * 0.98, 0.72]}
              radius={0.032}
              color={gun}
            />
          ))}
        </group>
      )}
      {u.unique >= 1 && (
        <group name="specialist-blower-stage-1">
          {/* A longer mouth throws the air further. */}
          <Spun
            way="z"
            at={[0, 0, 0.42]}
            color={paint}
            outline={[
              [0.87, 0],
              [0.92, 0.04],
              [0.93, 0.24],
              [0.9, 0.24],
              [0.87, 0.1],
            ]}
          />
          <Spun
            way="z"
            at={[0, 0, 0.62]}
            color={unique}
            outline={[
              [0.93, 0],
              [0.96, 0.03],
              [0.95, 0.09],
              [0.9, 0.11],
              [0.87, 0.06],
              [0.88, 0],
            ]}
          />
          <Bolts
            way="z"
            r={0.024}
            at={around(12, 0.92).map(({ at }) => [at[0], at[1], 0.72] as Vec)}
          />
        </group>
      )}
      {u.unique >= 5 && (
        <group name="specialist-blower-stage-2">
          {/* The petals have become the leaves of a shutter, from the mouth out to the duct. */}
          <mesh geometry={shutter(14, [0.9, 0.72], [1.03, 0.93], 0.03)} receiveShadow>
            <Coat color="#4c606d" side={DoubleSide} finish="satin" />
          </mesh>
          <Bolts
            way="z"
            r={0.02}
            at={around(14, 0.945, 0.16).map(({ at }) => [at[0], at[1], 0.79] as Vec)}
          />
        </group>
      )}
      {u.unique >= 2 && u.unique < 5 && (
        <group name="specialist-blower-stage-2">
          {around(8, 1.02, Math.PI / 8).map(({ i, a, at }) => (
            <group key={i} position={[at[0], at[1], 0.8]} rotation={[0, 0, -a]}>
              <group rotation={[0.42, 0, 0]}>
                {/* Petals open the cone; small rams hold them. */}
                <Paint size={[0.6, 0.04, 0.32]} color={paint} />
                <Paint position={[0, 0, 0.15]} size={[0.62, 0.055, 0.05]} color={unique} />
                <Paint position={[0, 0.03, -0.02]} size={[0.05, 0.05, 0.24]} color={gun} />
              </group>
              <Rod from={[0, -0.02, -0.4]} to={[0, 0.04, 0.02]} radius={0.02} color={bright} />
            </group>
          ))}
        </group>
      )}
      {u.unique >= 3 && (
        <group name="specialist-blower-stage-3">
          <Both>
            {(s) => (
              <>
                {/* Two small fans in cream shells, each in a fork on a pylon from the drum. */}
                <group position={[s * SIDE_FAN[0], SIDE_FAN[1], 0]}>
                  <Turbine at={[0, 0, 0]} r={0.27} color="#f3e2bd" accent={gold} />
                  <group rotation={[0, 0, -s * 0.72]}>
                    <group rotation={[0, Math.PI / 2, 0]}>
                      <Arch
                        r={0.33}
                        thick={0.055}
                        wide={0.15}
                        from={Math.PI - 0.1}
                        to={Math.PI * 2 + 0.1}
                        color={gun}
                      />
                    </group>
                    <Both>
                      {(t) => (
                        <Bolts way={t > 0 ? 'x' : '-x'} r={0.04} at={[[t * 0.385, 0.02, 0]]} />
                      )}
                    </Both>
                    <Hull
                      color={gun}
                      position={[0, -0.34, 0]}
                      rotation={[Math.PI / 2, 0, 0]}
                      end={0.02}
                      cuts={[
                        { z: -0.02, w: 0.16, h: 0.16, r: 0.05 },
                        { z: 0.12, w: 0.13, h: 0.15, r: 0.05 },
                        { z: 0.34, w: 0.26, h: 0.3, r: 0.07 },
                      ]}
                    />
                    <Band at={[0, -0.41, 0]} r={0.088} wide={0.05} color={unique} />
                  </group>
                </group>
              </>
            )}
          </Both>
        </group>
      )}
      {u.unique >= 4 && (
        <group name="specialist-blower-stage-4">
          <Both>
            {(s) => (
              <>
                <Canister
                  at={[s * 0.86, -0.72, -0.02]}
                  way="z"
                  r={0.13}
                  h={0.66}
                  color={paint}
                  accent={unique}
                />
                <Paint
                  position={[s * 0.7, -0.6, 0]}
                  rotation={[0, 0, s * 0.72]}
                  size={[0.14, 0.2, 0.2]}
                  color={gun}
                />
                <Line
                  points={[
                    [s * 0.86, -0.72, -0.36],
                    [s * 0.84, -0.66, -0.52],
                    [s * 0.62, -0.42, -0.52],
                    [s * 0.44, -0.24, -0.42],
                  ]}
                  r={0.035}
                  fitting={unique}
                />
              </>
            )}
          </Both>
        </group>
      )}
      {u.unique >= 5 && (
        <group name="specialist-blower-stage-5">
          {/* An outer duct, like that of an airliner, on struts from the drum. */}
          <Spun
            way="z"
            at={[0, 0, 0.36]}
            color={paint}
            sides={56}
            outline={[
              [0.95, 0],
              [1.05, 0.03],
              [1.12, 0.14],
              [1.135, 0.32],
              [1.1, 0.52],
              [1.05, 0.6],
            ]}
          />
          <Spun
            way="z"
            at={[0, 0, 0.36]}
            color={gun}
            sides={56}
            outline={[
              [1.02, 0.58],
              [1.02, 0.2],
              [0.95, 0],
            ]}
          />
          <mesh position={[0, 0, 0.96]} castShadow>
            <torusGeometry args={[1.04, 0.05, 12, 64]} />
            <meshStandardMaterial
              color={unique}
              emissive={unique}
              emissiveIntensity={0.35}
              roughness={0.3}
            />
          </mesh>
          {/* Its weight hangs on two arms from the trunnions, each with a ram below. */}
          <Both>
            {(s) => (
              <>
                <Plate
                  position={[s * 1.17, 0, 0]}
                  width={0.12}
                  color={gun}
                  outline={[
                    [-0.2, -0.12],
                    [-0.26, 0.02],
                    [-0.18, 0.16],
                    [0.1, 0.2],
                    [0.7, 0.12],
                    [0.78, 0],
                    [0.7, -0.11],
                    [0.1, -0.2],
                  ]}
                />
                <Paint position={[s * 1.08, 0, -0.04]} size={[0.2, 0.26, 0.28]} color={gun} />
                <Spun
                  way={s > 0 ? 'x' : '-x'}
                  at={[s * 1.23, 0, -0.04]}
                  color={unique}
                  outline={[
                    [0.12, 0],
                    [0.13, 0.02],
                    [0.11, 0.05],
                    [0, 0.05],
                  ]}
                />
                <Bolts
                  way={s > 0 ? 'x' : '-x'}
                  r={0.03}
                  at={[
                    [s * 1.232, 0.045, 0.56],
                    [s * 1.232, -0.045, 0.68],
                    [s * 1.28, 0, -0.04],
                  ]}
                />
                <Ram
                  from={[s * 1.0, -0.56, -0.24]}
                  to={[s * 1.12, -0.16, 0.42]}
                  r={0.062}
                  accent={unique}
                />
              </>
            )}
          </Both>
          {around(8, 1, Math.PI / 8).map(({ i, a }) => (
            <group key={i} rotation={[0, 0, -a]}>
              <Rod from={[0, 0.84, 0.16]} to={[0, 1.04, 0.44]} radius={0.034} color={bright} />
              <Paint position={[0, 1.09, 0.5]} size={[0.12, 0.09, 0.16]} color={gun} />
              <Band at={[0, 0.95, 0.31]} r={0.034} wide={0.05} color={unique} />
            </group>
          ))}
          <Bolts
            way="z"
            r={0.026}
            at={around(16, 1.075, Math.PI / 16).map(({ at }) => [at[0], at[1], 0.95] as Vec)}
          />
        </group>
      )}
    </>
  );
}
