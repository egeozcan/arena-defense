import {
  ForgedHook,
  Hydraulic,
  Pin,
  Plate,
  Rod,
  Stripes,
  bucketCheek,
  chrome,
  ink,
} from './construction-parts';
import {
  Armour,
  Band,
  Bar,
  Bolts,
  Both,
  Canister,
  Hoop,
  Housing,
  Line,
  Ram,
  Spun,
  Tooth,
  bright,
  gun,
  iron,
} from './equipment';
import { UPGRADE_COLORS, type VehicleUpgrades } from './vehicle-appearance';
import { Box, Paint, type Vec } from './vehicle-parts';

const { attack, unique } = UPGRADE_COLORS;

/** Along the main arm, from its foot at the origin. */
export function excavatorBoom(u: VehicleUpgrades) {
  return (
    u.unique >= 3 && (
      <group name="specialist-dual-hydraulics">
        <Both>
          {(s) => (
            <>
              <Hydraulic x={s * 0.298} start={[0.03, 0.43]} end={[1.8, 1.61]} radius={0.092} />
              <Rod
                from={[s * 0.298, 0.83, 0.96]}
                to={[s * 0.298, 0.9, 1.0]}
                radius={0.108}
                color={unique}
              />
              <Rod
                from={[s * 0.298, 0.16, 0.51]}
                to={[s * 0.298, 0.23, 0.56]}
                radius={0.102}
                color={unique}
              />
            </>
          )}
        </Both>
      </group>
    )
  );
}

/** Around the stick, which runs down and forward from the elbow at y 2.25, z 1.95. */
export function excavatorDip(u: VehicleUpgrades, paint: string) {
  return (
    u.unique >= 1 && (
      <group name="specialist-boom-extension" position={[0, 1.35, 2.82]} rotation={[-0.6, 0, 0]}>
        {/* A telescoping sleeve: collars above and below, polished rails between. */}
        <Paint position={[0, 0.02, 0]} size={[0.39, 0.62, 0.4]} color={paint} />
        {[0.33, -0.29].map((y) => (
          <Paint key={y} position={[0, y, 0]} size={[0.45, 0.12, 0.47]} color={gun} />
        ))}
        <Paint position={[0, -0.2, 0]} size={[0.42, 0.06, 0.44]} color={unique} />
        <Both>
          {(s) => (
            <>
              <Rod
                from={[s * 0.25, 0.38, 0.02]}
                to={[s * 0.25, -0.56, 0.02]}
                radius={0.034}
                color={bright}
              />
              <Rod
                from={[s * 0.25, 0.4, 0.02]}
                to={[s * 0.25, 0.02, 0.02]}
                radius={0.056}
                color={gun}
              />
              <Band at={[s * 0.25, 0.04, 0.02]} r={0.056} wide={0.05} color={unique} />
              <Bolts
                way={s > 0 ? 'x' : '-x'}
                at={[[s * 0.226, 0.33, -0.14] as Vec, [s * 0.226, 0.33, 0.16]]}
              />
            </>
          )}
        </Both>
      </group>
    )
  );
}

/** Around the bucket, whose pin is the origin and whose mouth opens toward +z. */
/** How far the crusher jaw is open. */
const JAW = 0.5;
export function excavatorBucket(u: VehicleUpgrades, paint: string) {
  return (
    <group position={[0, 0.78, 3.25]}>
      {u.attack >= 1 && (
        <group name="attack-reinforced-edge">
          <Both>
            {(s) => (
              <>
                {/* Side cutters bolted along the cheeks. */}
                <Plate
                  position={[s * 0.555, 0, 0]}
                  width={0.05}
                  bevel={0.01}
                  color={attack}
                  outline={[
                    [0.16, 0.06],
                    [0.24, 0.05],
                    [0.56, -0.5],
                    [0.3, -0.5],
                  ]}
                />
                <Bolts
                  way={s > 0 ? 'x' : '-x'}
                  r={0.028}
                  at={[
                    [s * 0.588, -0.1, 0.24],
                    [s * 0.588, -0.26, 0.33],
                    [s * 0.588, -0.42, 0.42],
                  ]}
                />
              </>
            )}
          </Both>
          <Paint position={[0, -0.575, 0.12]} size={[1.0, 0.05, 0.42]} color={iron} />
        </group>
      )}
      {u.attack >= 2 && (
        <group name="attack-tool-drive">
          <Both>
            {(s) => (
              <>
                {/* A rotary motor on each end of the pin curls the bucket faster. */}
                <Spun
                  at={[s * 0.58, 0, 0]}
                  way={s > 0 ? 'x' : '-x'}
                  color={paint}
                  outline={[
                    [0.2, 0],
                    [0.2, 0.05],
                    [0.145, 0.052],
                    [0.145, 0.15],
                    [0.115, 0.18],
                    [0, 0.18],
                  ]}
                />
                <Band at={[s * 0.61, 0, 0]} way="x" r={0.2} wide={0.036} color={attack} />
                {[0.655, 0.69, 0.725].map((x) => (
                  <Band key={x} at={[s * x, 0, 0]} way="x" r={0.145} wide={0.014} color={bright} />
                ))}
                <Bolts
                  way={s > 0 ? 'x' : '-x'}
                  r={0.018}
                  at={[0, 1, 2, 3, 4, 5].map((i) => {
                    const a = (i / 6) * Math.PI * 2;
                    return [s * 0.63, Math.cos(a) * 0.173, Math.sin(a) * 0.173];
                  })}
                />
                <Line
                  points={[
                    [s * 0.69, 0.13, 0],
                    [s * 0.69, 0.24, 0.02],
                    [s * 0.5, 0.38, 0.1],
                    [s * 0.24, 0.46, 0.18],
                  ]}
                  r={0.03}
                  fitting={attack}
                />
              </>
            )}
          </Both>
        </group>
      )}
      {u.attack >= 3 && (
        <group name="attack-piercing-teeth">
          {[-0.428, -0.143, 0.143, 0.428].map((x) => (
            <Tooth key={x} at={[x, -0.46, 0.34]} wide={0.18} long={0.56} accent={attack} />
          ))}
        </group>
      )}
      {u.attack >= 4 && (
        <group name="attack-heavy-housing">
          {/* Ribs of cast iron round the shell. Only what moves wears the paint of the arm. */}
          {[-0.36, 0, 0.36].map((x) => (
            <Plate
              key={x}
              position={[x, 0, 0]}
              width={0.09}
              bevel={0.012}
              color={gun}
              outline={[
                [-0.28, 0.2],
                [-0.46, 0.06],
                [-0.56, -0.12],
                [-0.56, -0.28],
                [-0.48, -0.46],
                [-0.32, -0.6],
                [-0.1, -0.67],
                [0.2, -0.66],
                [0.2, -0.56],
                [-0.2, -0.52],
                [-0.4, -0.34],
                [-0.44, -0.14],
                [-0.34, 0.04],
              ]}
            />
          ))}
          <Both>
            {(s) => (
              <>
                <Plate
                  position={[s * 0.6, 0, 0]}
                  width={0.045}
                  color={iron}
                  outline={[
                    [-0.3, -0.02],
                    [0.02, -0.04],
                    [0.2, -0.4],
                    [-0.08, -0.45],
                    [-0.28, -0.4],
                    [-0.38, -0.22],
                  ]}
                />
                <Stripes
                  position={[s * 0.646, -0.24, -0.09]}
                  rotation={[0, (s * Math.PI) / 2, 0]}
                  width={0.36}
                  height={0.11}
                />
              </>
            )}
          </Both>
        </group>
      )}
      {u.attack >= 5 && (
        <group name="attack-signature-tool">
          {/* A crusher jaw stands wide open over the bucket. */}
          <group rotation={[-JAW, 0, 0]}>
            {[-0.3, 0, 0.3].map((x) => (
              <group key={x}>
                <Plate
                  position={[x, 0, 0]}
                  width={0.12}
                  color={paint}
                  outline={[
                    [-0.12, 0.1],
                    [0.06, 0.2],
                    [0.5, 0.26],
                    [0.84, 0.1],
                    [0.98, -0.18],
                    [0.86, -0.2],
                    [0.72, -0.02],
                    [0.46, 0.08],
                    [0.1, 0.0],
                    [-0.06, -0.06],
                  ]}
                />
                <Plate
                  position={[x, 0, 0]}
                  width={0.13}
                  bevel={0.012}
                  color={bright}
                  outline={[
                    [0.84, -0.04],
                    [1.0, -0.12],
                    [0.96, -0.38],
                    [0.9, -0.38],
                    [0.85, -0.2],
                  ]}
                />
              </group>
            ))}
            <Rod from={[-0.38, 0.13, 0.6]} to={[0.38, 0.13, 0.6]} radius={0.06} color={attack} />
            <Paint
              position={[0, 0.01, 0.84]}
              rotation={[0.6, 0, 0]}
              size={[0.74, 0.07, 0.14]}
              color={attack}
            />
          </group>
          <Both>
            {(s) => (
              <Ram
                from={[s * 0.17, 0.62, 0.06]}
                to={[
                  s * 0.17,
                  0.24 * Math.cos(JAW) + 0.52 * Math.sin(JAW),
                  0.52 * Math.cos(JAW) - 0.24 * Math.sin(JAW),
                ]}
                r={0.055}
                accent={attack}
              />
            )}
          </Both>
        </group>
      )}
      {u.unique >= 2 && (
        <group name="specialist-wide-bucket">
          <Both>
            {(s) => (
              <>
                <Plate
                  position={[s * 0.66, 0, 0]}
                  width={0.2}
                  color={paint}
                  outline={bucketCheek}
                />
                <Plate
                  position={[s * 0.785, 0, 0]}
                  width={0.045}
                  bevel={0.012}
                  color={unique}
                  outline={[
                    [0.05, 0.15],
                    [0.14, 0.15],
                    [0.5, -0.52],
                    [0.36, -0.52],
                  ]}
                />
                <Pin position={[s * 0.72, -0.011, 0]} width={0.16} radius={0.13} />
                <Stripes
                  position={[s * 0.785, -0.314, -0.09]}
                  rotation={[0, (s * Math.PI) / 2, 0]}
                  width={0.42}
                  height={0.1}
                />
                <Tooth at={[s * 0.68, -0.46, 0.3]} wide={0.14} long={0.42} accent={unique} />
              </>
            )}
          </Both>
        </group>
      )}
      {u.unique >= 4 && (
        <group name="specialist-slam-hammer">
          {/* A hammer hangs from the back of the shell: gas bottle, barrel, anvil. */}
          <Paint position={[0, -0.08, -0.56]} size={[0.62, 0.3, 0.2]} color={gun} />
          <Spun
            at={[0, -0.62, -0.78]}
            color={paint}
            outline={[
              [0.17, 0],
              [0.22, 0.05],
              [0.22, 0.52],
              [0.18, 0.6],
              [0.18, 0.72],
              [0.12, 0.78],
              [0, 0.78],
            ]}
          />
          {[0.1, 0.4].map((y) => (
            <Band key={y} at={[0, y - 0.62, -0.78]} r={0.22} wide={0.06} color={gun} />
          ))}
          <Band at={[0, -0.36, -0.78]} r={0.22} wide={0.05} color={unique} />
          <Rod from={[0, -0.6, -0.78]} to={[0, -0.78, -0.78]} radius={0.1} color={bright} />
          <Spun
            at={[0, -0.88, -0.78]}
            color={iron}
            outline={[
              [0.27, 0],
              [0.29, 0.03],
              [0.26, 0.1],
              [0.1, 0.13],
            ]}
          />
        </group>
      )}
      {u.unique >= 5 && (
        <group name="specialist-demolisher-jaws">
          <Both>
            {(s) => (
              <group position={[s * 0.62, -0.02, 0.32]} rotation={[0, 0, s * -0.26]}>
                <Plate
                  width={0.14}
                  color={paint}
                  outline={[
                    [-0.303, -0.189],
                    [-0.241, 0.257],
                    [0.223, 0.365],
                    [0.62, 0.23],
                    [0.7, 0.05],
                    [0.36, 0.02],
                    [0.175, -0.24],
                  ]}
                />
                <Plate
                  position={[s * 0.09, 0, 0]}
                  width={0.03}
                  bevel={0.008}
                  color={unique}
                  outline={[
                    [-0.2, 0.2],
                    [0.2, 0.31],
                    [0.58, 0.19],
                    [0.55, 0.12],
                    [0.2, 0.22],
                    [-0.17, 0.12],
                  ]}
                />
                <Plate
                  width={0.17}
                  color={bright}
                  outline={[
                    [0.5, 0.2],
                    [0.72, 0.17],
                    [0.86, -0.16],
                    [0.8, -0.2],
                    [0.56, 0.0],
                  ]}
                />
                <Pin position={[0, 0.06, -0.06]} width={0.22} radius={0.12} />
                <Ram
                  from={[-s * 0.38, 0.62, 0.22]}
                  to={[-s * 0.04, 0.33, 0.24]}
                  r={0.06}
                  accent={unique}
                />
              </group>
            )}
          </Both>
        </group>
      )}
    </group>
  );
}

export function craneBoom(u: VehicleUpgrades, paint: string) {
  return (
    <>
      {u.unique >= 1 && (
        <group name="specialist-telescopic-boom" position={[0, 4.72, 3.1]} rotation={[0.582, 0, 0]}>
          <Paint size={[0.44, 0.9, 0.44]} color={paint} />
          {[0.45, -0.45].map((y) => (
            <Paint key={y} position={[0, y, 0]} size={[0.5, 0.12, 0.5]} color={gun} />
          ))}
          <Paint position={[0, 0.34, 0]} size={[0.47, 0.06, 0.47]} color={unique} />
          <Both>
            {(s) => (
              <>
                <Rod
                  from={[s * 0.27, -0.6, 0]}
                  to={[s * 0.27, 0.2, 0]}
                  radius={0.062}
                  color={gun}
                />
                <Rod
                  from={[s * 0.27, 0.2, 0]}
                  to={[s * 0.27, 0.9, 0]}
                  radius={0.034}
                  color={bright}
                />
                <Band at={[s * 0.27, 0.18, 0]} r={0.062} wide={0.05} color={unique} />
              </>
            )}
          </Both>
        </group>
      )}
      {u.unique >= 2 && (
        <group name="specialist-fast-winch" position={[0, 1.66, -0.35]}>
          {/* Motors on both ends of the hoist, with cooling fins. */}
          <Both>
            {(s) => (
              <>
                <Spun
                  at={[s * 0.54, 0, 0]}
                  way={s > 0 ? 'x' : '-x'}
                  color={gun}
                  outline={[
                    [0.3, 0],
                    [0.3, 0.05],
                    [0.23, 0.08],
                    [0.23, 0.32],
                    [0.17, 0.37],
                    [0, 0.37],
                  ]}
                />
                {[0.66, 0.72, 0.78].map((x) => (
                  <Band key={x} at={[s * x, 0, 0]} way="x" r={0.24} wide={0.022} color={iron} />
                ))}
                <Band at={[s * 0.56, 0, 0]} way="x" r={0.3} wide={0.045} color={unique} />
                <Line
                  points={[
                    [s * 0.74, 0.22, 0.06],
                    [s * 0.76, 0.36, 0.2],
                    [s * 0.56, 0.26, 0.5],
                    [s * 0.3, 0.04, 0.66],
                  ]}
                  r={0.032}
                />
              </>
            )}
          </Both>
        </group>
      )}
      {u.unique >= 5 && (
        <group name="specialist-tower-jib">
          {/* A lattice jib: four chords, struts and diagonals, a walkway along the top. */}
          <Both>
            {(s) => (
              <>
                <Rod
                  from={[s * 0.24, 5.12, 0.95]}
                  to={[s * 0.24, 5.12, 4.7]}
                  radius={0.05}
                  color={paint}
                />
                <Rod
                  from={[s * 0.17, 5.98, 0.95]}
                  to={[s * 0.17, 5.98, 4.5]}
                  radius={0.045}
                  color={paint}
                />
                {Array.from({ length: 7 }, (_, i) => (
                  <Rod
                    key={i}
                    from={[s * (i % 2 ? 0.17 : 0.24), i % 2 ? 5.98 : 5.12, 0.95 + i * 0.52]}
                    to={[s * (i % 2 ? 0.24 : 0.17), i % 2 ? 5.12 : 5.98, 1.47 + i * 0.52]}
                    radius={0.026}
                    color={bright}
                  />
                ))}
              </>
            )}
          </Both>
          {Array.from({ length: 8 }, (_, i) => (
            <group key={i}>
              <Rod
                from={[-0.24, 5.12, 0.95 + i * 0.52]}
                to={[0.24, 5.12, 0.95 + i * 0.52]}
                radius={0.026}
                color={bright}
              />
              {i < 7 && (
                <Rod
                  from={[-0.17, 5.98, 0.95 + i * 0.52]}
                  to={[0.17, 5.98, 0.95 + i * 0.52]}
                  radius={0.024}
                  color={bright}
                />
              )}
            </group>
          ))}
          <Paint position={[0, 5.12, 0.94]} size={[0.62, 0.3, 0.16]} color={gun} />
          <Paint position={[0, 5.2, 4.66]} size={[0.56, 0.3, 0.22]} color={unique} />
          <Pin position={[0, 5.25, 4.65]} radius={0.2} width={0.62} color={unique} />
          <Paint position={[0, 6.04, 2.5]} size={[0.26, 0.04, 2.9]} color={gun} />
          <Stripes position={[0, 5.2, 4.775]} width={0.46} height={0.16} />
        </group>
      )}
    </>
  );
}

/** Around the hook, whose eye is the origin. The block above it is .67 wide. */
export function craneHook(u: VehicleUpgrades, paint: string) {
  return (
    <group position={[0, 1.4, 3.58]}>
      {u.attack >= 1 && (
        <group name="attack-reinforced-edge">
          <Both>
            {(s) => (
              <>
                {/* Forged straps over the block. */}
                <Paint position={[s * 0.23, 0.625, 0]} size={[0.09, 0.5, 0.43]} color={gun} />
                <Paint position={[s * 0.23, 0.88, 0]} size={[0.13, 0.05, 0.4]} color={attack} />
                <Bolts
                  way="z"
                  r={0.024}
                  at={[[s * 0.23, 0.76, 0.215] as Vec, [s * 0.23, 0.49, 0.215]]}
                />
              </>
            )}
          </Both>
        </group>
      )}
      {u.attack >= 2 && (
        <group name="attack-tool-drive">
          <Spun
            at={[0, 0.36, 0]}
            color={gun}
            outline={[
              [0.17, 0],
              [0.24, 0.03],
              [0.24, 0.1],
              [0.17, 0.13],
            ]}
          />
          <Band at={[0, 0.425, 0]} r={0.24} wide={0.035} color={attack} />
          <Both>
            {(s) => (
              <Canister at={[s * 0.46, 0.64, 0]} r={0.085} h={0.42} color={gun} accent={attack} />
            )}
          </Both>
        </group>
      )}
      {u.attack >= 3 && (
        <group name="attack-piercing-teeth">
          <Spun
            at={[0, -0.42, 0]}
            way="-y"
            color={attack}
            outline={[
              [0.09, -0.08],
              [0.14, -0.04],
              [0.14, 0.08],
              [0.1, 0.12],
            ]}
          />
          <Spun
            at={[0, -0.52, 0]}
            way="-y"
            color={bright}
            outline={[
              [0.1, 0],
              [0.085, 0.18],
              [0.015, 0.46],
              [0, 0.47],
            ]}
          />
        </group>
      )}
      {u.attack >= 4 && (
        <group name="attack-heavy-housing">
          <Both>
            {(s) => (
              <>
                <Armour
                  at={[0, 0.62, s * 0.29]}
                  size={[0.74, 0.44]}
                  turn={[0, s > 0 ? 0 : Math.PI, 0]}
                  color={paint}
                  accent={attack}
                />
                <Paint position={[s * 0.36, 0.95, 0]} size={[0.1, 0.16, 0.5]} color={gun} />
              </>
            )}
          </Both>
        </group>
      )}
      {u.attack >= 5 && (
        <group name="attack-signature-tool">
          <group name="attack-twin-hooks">
            {/* A spreader beam with a hook on each side of the first. */}
            <Paint position={[0, 1.02, 0]} size={[1.5, 0.17, 0.2]} color={paint} />
            <Paint position={[0, 1.02, 0]} size={[0.34, 0.24, 0.27]} color={gun} />
            <Both>
              {(s) => (
                <>
                  <Paint position={[s * 0.72, 1.02, 0]} size={[0.13, 0.23, 0.26]} color={attack} />
                  {[0, 1, 2, 3].map((i) => (
                    <mesh
                      key={i}
                      position={[s * 0.72, 0.84 - i * 0.13, 0]}
                      rotation={[0, i % 2 ? Math.PI / 2 : 0, 0]}
                      scale={[0.72, 1, 1]}
                      castShadow
                    >
                      <torusGeometry args={[0.075, 0.024, 8, 18]} />
                      <meshStandardMaterial color={bright} metalness={0.75} roughness={0.32} />
                    </mesh>
                  ))}
                  <group position={[s * 0.72, 0.08, 0]} rotation={[0, s === 1 ? Math.PI : 0, 0]}>
                    <Paint position={[0, 0.27, 0]} size={[0.2, 0.13, 0.22]} color={attack} />
                    <ForgedHook />
                  </group>
                </>
              )}
            </Both>
          </group>
        </group>
      )}
      {u.unique >= 3 && (
        <group name="specialist-wrecking-ball">
          <mesh castShadow receiveShadow>
            <sphereGeometry args={[0.56, 40, 24]} />
            <meshStandardMaterial color="#3d4852" metalness={0.72} roughness={0.42} />
          </mesh>
          <Band at={[0, 0, 0]} r={0.555} wide={0.14} color={gun} proud={0.02} />
          <Band at={[0, 0.095, 0]} r={0.55} wide={0.035} color={unique} proud={0.02} />
          <Band at={[0, -0.095, 0]} r={0.55} wide={0.035} color={unique} proud={0.02} />
          {Array.from({ length: 10 }, (_, i) => {
            const a = (i / 10) * Math.PI * 2;
            return (
              <group key={i} rotation={[0, a, 0]}>
                <Bolts way="z" r={0.036} at={[[0, 0, 0.574]]} />
              </group>
            );
          })}
          <Spun
            at={[0, 0.47, 0]}
            color={gun}
            outline={[
              [0.26, 0],
              [0.24, 0.08],
              [0.13, 0.12],
              [0.1, 0.2],
              [0, 0.2],
            ]}
          />
        </group>
      )}
      {u.unique >= 4 && (
        <group name="specialist-carrier-magnet" position={[0, -0.8, 0]}>
          {/* A lifting magnet under the ball: steel shell, copper winding, glowing rim. */}
          <Spun
            color={paint}
            outline={[
              [0.5, 0],
              [0.54, 0.03],
              [0.54, 0.16],
              [0.44, 0.23],
              [0.2, 0.26],
              [0, 0.26],
            ]}
          />
          <Band at={[0, 0.1, 0]} r={0.54} wide={0.06} color={unique} />
          <mesh position={[0, -0.008, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.36, 0.05, 10, 40]} />
            <meshStandardMaterial color="#c8713a" metalness={0.8} roughness={0.35} />
          </mesh>
          <mesh position={[0, -0.01, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.49, 0.025, 8, 44]} />
            <meshStandardMaterial color={unique} emissive={unique} emissiveIntensity={0.8} />
          </mesh>
          <Both>
            {(s) => (
              <Line
                points={[
                  [s * 0.3, 0.24, 0],
                  [s * 0.62, 0.42, 0],
                  [s * 0.66, 0.9, 0],
                  [s * 0.32, 1.38, 0],
                ]}
                r={0.03}
                fitting={unique}
              />
            )}
          </Both>
        </group>
      )}
    </group>
  );
}

/** On the blade: 2.7 wide, its lip at y -.48, z .5 and its top edge at y .55. */
export function bulldozerBlade(u: VehicleUpgrades, paint: string) {
  return (
    <>
      {u.attack >= 1 && (
        <group name="attack-tool-stage-1">
          {/* Hardened edge plates, the outer two marked. */}
          {[-2, -1, 0, 1, 2].map((i) => (
            <group key={i} position={[i * 0.55, -0.5, 0.54]}>
              <Paint size={[0.53, 0.16, 0.06]} color={iron} />
              {Math.abs(i) === 2 && (
                <Paint position={[0, 0.075, 0.004]} size={[0.54, 0.035, 0.07]} color={attack} />
              )}
              <Bolts way="z" r={0.026} at={[-0.15, 0.15].map((x) => [x, 0.02, 0.03] as Vec)} />
            </group>
          ))}
        </group>
      )}
      {u.attack >= 2 && (
        <group name="attack-tool-stage-2">
          <Both>
            {(s) => (
              <>
                {/* Tilt rams from the push arms to the upper corners. */}
                <Ram
                  from={[s * 1.06, -0.1, -0.72]}
                  to={[s * 1.06, 0.42, -0.14]}
                  r={0.085}
                  accent={attack}
                />
                {/* On each cheek a ram stands over the end bit and drives it into the ground. */}
                <Plate
                  position={[s * 1.43, 0, 0]}
                  width={0.13}
                  color={paint}
                  outline={[
                    [-0.02, 0.36],
                    [-0.02, 0.56],
                    [0.06, 0.62],
                    [0.22, 0.6],
                    [0.28, 0.5],
                    [0.2, 0.36],
                  ]}
                />
                <Ram
                  from={[s * 1.46, 0.5, 0.13]}
                  to={[s * 1.46, -0.36, 0.42]}
                  r={0.08}
                  accent={attack}
                  open={0.34}
                />
                {/* The cheek ends in a fist of its own paint that holds a forged claw. */}
                <Plate
                  position={[s * 1.43, 0, 0]}
                  width={0.14}
                  bevel={0.035}
                  color={paint}
                  outline={[
                    [0.14, -0.2],
                    [0.32, -0.14],
                    [0.5, -0.2],
                    [0.6, -0.4],
                    [0.3, -0.48],
                    [0.12, -0.44],
                  ]}
                />
                <Plate
                  position={[s * 1.43, 0, 0]}
                  width={0.2}
                  bevel={0.014}
                  color={attack}
                  outline={[
                    [0.29, -0.43],
                    [0.605, -0.35],
                    [0.63, -0.41],
                    [0.3, -0.5],
                  ]}
                />
                <Plate
                  position={[s * 1.43, 0, 0]}
                  width={0.13}
                  bevel={0.03}
                  color={bright}
                  outline={[
                    [0.3, -0.45],
                    [0.61, -0.37],
                    [0.74, -0.5],
                    [0.84, -0.63],
                    [0.66, -0.62],
                    [0.36, -0.59],
                  ]}
                />
                {/* A rib runs down it to the point, and two bolts let it be changed. */}
                <Plate
                  position={[s * 1.43, 0, 0]}
                  width={0.17}
                  bevel={0.02}
                  color={gun}
                  outline={[
                    [0.34, -0.47],
                    [0.55, -0.42],
                    [0.66, -0.5],
                    [0.7, -0.555],
                    [0.56, -0.55],
                    [0.38, -0.54],
                  ]}
                />
                <Bolts
                  way={s > 0 ? 'x' : '-x'}
                  r={0.024}
                  at={[
                    [s * 1.517, -0.495, 0.42],
                    [s * 1.517, -0.475, 0.55],
                  ]}
                />
                <Line
                  points={[
                    [s * 1.46, 0.42, 0.06],
                    [s * 1.47, 0.4, -0.1],
                    [s * 1.38, 0.2, -0.22],
                    [s * 1.2, 0.05, -0.3],
                  ]}
                  r={0.028}
                  fitting={attack}
                />
              </>
            )}
          </Both>
        </group>
      )}
      {u.attack >= 3 && (
        <group name="attack-tool-stage-3">
          {[-3, -2, -1, 0, 1, 2, 3].map((i) => (
            <Tooth key={i} at={[i * 0.39, -0.53, 0.52]} wide={0.17} long={0.46} accent={attack} />
          ))}
        </group>
      )}
      {u.attack >= 4 && (
        <group name="attack-tool-stage-4">
          {/* A rock guard over the blade: slots, so that the driver sees through. */}
          <Bar
            points={[
              [-1.24, 0.5, 0.12],
              [-1.2, 0.84, 0.16],
              [-1.08, 0.94, 0.17],
              [0, 0.95, 0.18],
              [1.08, 0.94, 0.17],
              [1.2, 0.84, 0.16],
              [1.24, 0.5, 0.12],
            ]}
            r={0.045}
          />
          {Array.from({ length: 13 }, (_, i) => (
            <Paint
              key={i}
              position={[(i - 6) * 0.18, 0.74, 0.16]}
              size={[0.035, 0.4, 0.06]}
              color={gun}
            />
          ))}
          <Both>
            {(s) => (
              <Band at={[s * 0.7, 0.95, 0.176]} way="x" r={0.045} wide={0.3} color={attack} />
            )}
          </Both>
        </group>
      )}
      {u.attack >= 5 && (
        <group name="attack-tool-stage-5">
          {/* Three pistons punch through the face. */}
          {[-0.78, 0, 0.78].map((x) => (
            <group key={x} position={[x, 0.02, 0.16]}>
              <Spun
                way="z"
                color={gun}
                outline={[
                  [0.25, 0],
                  [0.27, 0.05],
                  [0.27, 0.1],
                  [0.21, 0.14],
                  [0.21, 0.34],
                  [0.24, 0.37],
                  [0.24, 0.43],
                  [0.15, 0.46],
                ]}
              />
              <Band at={[0, 0, 0.24]} way="z" r={0.21} wide={0.1} color={attack} />
              <Rod from={[0, 0, 0.42]} to={[0, 0, 0.62]} radius={0.12} color={bright} />
              <Spun
                way="z"
                at={[0, 0, 0.58]}
                color={iron}
                outline={[
                  [0.12, 0],
                  [0.21, 0.04],
                  [0.22, 0.16],
                  [0.17, 0.2],
                  [0.07, 0.3],
                  [0, 0.31],
                ]}
              />
              <Bolts
                way="z"
                r={0.024}
                at={[0, 1, 2, 3, 4, 5].map((i) => {
                  const a = (i / 6) * Math.PI * 2;
                  return [Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0.1];
                })}
              />
            </group>
          ))}
        </group>
      )}
      {u.unique >= 1 && (
        <group name="specialist-bulldozer-stage-1">
          <Both>
            {(s) => (
              <>
                {/* Spill plates bring the cheeks forward. */}
                <Plate
                  position={[s * 1.4, 0, 0]}
                  width={0.07}
                  color={paint}
                  outline={[
                    [-0.1, 0.4],
                    [0.24, 0.5],
                    [0.62, 0.28],
                    [0.86, -0.36],
                    [0.7, -0.5],
                    [-0.05, -0.44],
                  ]}
                />
                <Plate
                  position={[s * 1.4, 0, 0]}
                  width={0.1}
                  bevel={0.01}
                  color={unique}
                  outline={[
                    [0.62, 0.3],
                    [0.68, 0.28],
                    [0.93, -0.38],
                    [0.76, -0.54],
                    [0.68, -0.5],
                    [0.84, -0.34],
                  ]}
                />
                <Bolts
                  way={s > 0 ? 'x' : '-x'}
                  r={0.03}
                  at={[
                    [s * 1.445, 0.3, 0.08],
                    [s * 1.445, 0.04, 0.02],
                    [s * 1.445, -0.3, 0.06],
                  ]}
                />
              </>
            )}
          </Both>
        </group>
      )}
      {u.unique >= 2 && (
        <group name="specialist-bulldozer-stage-2">
          {/* A lip that rolls the load back in. */}
          <Plate
            width={2.6}
            color={paint}
            outline={[
              [0.16, 0.44],
              [0.2, 0.56],
              [0.34, 0.68],
              [0.42, 0.7],
              [0.43, 0.65],
              [0.35, 0.62],
              [0.26, 0.53],
              [0.24, 0.44],
            ]}
          />
          <Rod from={[-1.3, 0.685, 0.42]} to={[1.3, 0.685, 0.42]} radius={0.04} color={unique} />
          {[-0.9, -0.3, 0.3, 0.9].map((x) => (
            <Plate
              key={x}
              position={[x, 0, 0]}
              width={0.05}
              color={gun}
              outline={[
                [0.1, 0.5],
                [0.12, 0.64],
                [0.32, 0.7],
                [0.2, 0.52],
              ]}
            />
          ))}
        </group>
      )}
      {u.unique >= 3 && (
        <group name="specialist-bulldozer-stage-3">
          {[-0.9, 0, 0.9].map((x) => (
            <Tooth key={x} at={[x, -0.48, 0.5]} wide={0.3} long={0.62} accent={unique} />
          ))}
        </group>
      )}
      {u.unique >= 4 && (
        <group name="specialist-bulldozer-stage-4">
          <Both>
            {(s) => (
              <>
                {/* A mast on each side raises the blade. */}
                <Paint position={[s * 1.12, 0.02, -0.24]} size={[0.15, 1.24, 0.13]} color={gun} />
                <Ram
                  from={[s * 1.12, -0.5, -0.38]}
                  to={[s * 1.12, 0.6, -0.38]}
                  r={0.06}
                  accent={unique}
                />
                <Paint position={[s * 1.12, 0.66, -0.28]} size={[0.22, 0.1, 0.32]} color={unique} />
              </>
            )}
          </Both>
        </group>
      )}
      {u.unique >= 5 && (
        <group name="specialist-bulldozer-stage-5">
          <Both>
            {(s) => (
              <group position={[s * 1.48, 0, 0.2]} rotation={[0, -s * 0.42, 0]}>
                {/* Folding wings with their own edge and teeth. */}
                <Rod from={[0, -0.5, 0]} to={[0, 0.54, 0]} radius={0.075} color={iron} />
                {[-0.34, 0.02, 0.38].map((y) => (
                  <Band key={y} at={[0, y, 0]} r={0.075} wide={0.13} color={gun} />
                ))}
                <Plate
                  position={[s * 0.36, 0, 0]}
                  width={0.66}
                  color={paint}
                  outline={[
                    [0.24, 0.54],
                    [0.12, 0.34],
                    [0.06, 0.04],
                    [0.1, -0.24],
                    [0.24, -0.5],
                    [0.12, -0.52],
                    [-0.04, -0.24],
                    [-0.06, 0.06],
                    [0.02, 0.4],
                    [0.14, 0.58],
                  ]}
                />
                <Paint position={[s * 0.36, 0.55, 0.19]} size={[0.68, 0.06, 0.12]} color={unique} />
                <Paint position={[s * 0.36, -0.5, 0.24]} size={[0.68, 0.12, 0.05]} color={bright} />
                <Stripes
                  position={[s * 0.36, 0.42, 0.21]}
                  rotation={[-0.5, 0, 0]}
                  width={0.5}
                  height={0.1}
                />
                <Tooth at={[s * 0.6, -0.5, 0.18]} wide={0.16} long={0.4} accent={unique} />
                <Ram
                  from={[s * 0.1, 0.1, -0.44]}
                  to={[s * 0.5, 0.1, -0.1]}
                  r={0.055}
                  accent={unique}
                />
              </group>
            )}
          </Both>
        </group>
      )}
    </>
  );
}

/** Around the spout, a box .67 wide with its mouth at z .9. */
export function mixerSpout(u: VehicleUpgrades, paint: string) {
  return (
    <>
      {u.attack >= 1 && (
        <group name="attack-tool-stage-1">
          <Spun
            way="z"
            at={[0, 0, 0.76]}
            color={gun}
            outline={[
              [0.33, 0],
              [0.4, 0.02],
              [0.4, 0.1],
              [0.35, 0.13],
            ]}
          />
          <Hoop at={[0, 0, 0.82]} way="z" r={0.4} wide={0.04} color={attack} />
          <Bolts
            way="z"
            r={0.024}
            at={Array.from({ length: 10 }, (_, i) => {
              const a = (i / 10) * Math.PI * 2;
              return [Math.cos(a) * 0.37, Math.sin(a) * 0.37, 0.875];
            })}
          />
        </group>
      )}
      {u.attack >= 2 && (
        <group name="attack-tool-stage-2">
          <Both>
            {(s) => (
              <>
                {/* Pumps on both sides, piped into the barrel. */}
                <Spun
                  at={[s * 0.33, -0.1, 0.02]}
                  way={s > 0 ? 'x' : '-x'}
                  color={gun}
                  outline={[
                    [0.17, 0],
                    [0.17, 0.06],
                    [0.13, 0.09],
                    [0.13, 0.22],
                    [0.08, 0.26],
                    [0, 0.26],
                  ]}
                />
                <Band at={[s * 0.37, -0.1, 0.02]} way="x" r={0.17} wide={0.035} color={attack} />
                <Line
                  points={[
                    [s * 0.5, -0.02, 0.06],
                    [s * 0.56, 0.02, 0.26],
                    [s * 0.54, 0.0, 0.54],
                    [s * 0.36, 0, 0.68],
                  ]}
                  r={0.045}
                  fitting={attack}
                />
              </>
            )}
          </Both>
        </group>
      )}
      {u.attack >= 3 && (
        <group name="attack-tool-stage-3">
          {/* Barrel rods clamp a hardened liner. */}
          {[0.25, 0.75, 1.25, 1.75].map((q) => {
            const [x, y] = [Math.cos(q * Math.PI) * 0.34, Math.sin(q * Math.PI) * 0.34];
            return (
              <group key={q}>
                <Rod from={[x, y, 0.4]} to={[x, y, 1.14]} radius={0.034} color={bright} />
                <Rod
                  from={[x, y, 1.08]}
                  to={[x, y, 1.18]}
                  radius={0.05}
                  color={attack}
                  segments={6}
                />
              </group>
            );
          })}
          <Spun
            way="z"
            at={[0, 0, 0.96]}
            color={iron}
            outline={[
              [0.3, 0],
              [0.36, 0.02],
              [0.38, 0.12],
              [0.3, 0.16],
              [0.25, 0.1],
              [0.25, 0],
            ]}
          />
        </group>
      )}
      {u.attack >= 4 && (
        <group name="attack-tool-stage-4">
          <Both>
            {(s) => (
              <Armour
                at={[s * 0.42, 0.1, 0.24]}
                size={[0.74, 0.4]}
                turn={[0, (s * Math.PI) / 2, 0]}
                color={paint}
                accent={attack}
              />
            )}
          </Both>
          <Canister at={[0, 0.42, 0.16]} way="z" r={0.13} h={0.76} color={gun} accent={attack} />
        </group>
      )}
      {u.attack >= 5 && (
        <group name="attack-tool-stage-5">
          {/* A second barrel section with a slotted brake. */}
          <Spun
            way="z"
            at={[0, 0, 1.1]}
            color={paint}
            outline={[
              [0.29, 0],
              [0.31, 0.03],
              [0.3, 0.34],
              [0.38, 0.38],
              [0.4, 0.58],
              [0.33, 0.62],
              [0.24, 0.6],
              [0.24, 0],
            ]}
          />
          {[1.52, 1.66].map((z) => (
            <Hoop key={z} at={[0, 0, z]} way="z" r={0.4} wide={0.045} color={attack} />
          ))}
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i / 8) * Math.PI * 2 + 0.4;
            return (
              <group
                key={i}
                position={[Math.cos(a) * 0.4, Math.sin(a) * 0.4, 1.59]}
                rotation={[0, 0, a]}
              >
                <Box size={[0.03, 0.12, 0.08]} color="#101a22" />
              </group>
            );
          })}
          <Rod from={[0, 0, 1.69]} to={[0, 0, 1.7]} radius={0.24} color="#101a22" />
        </group>
      )}
      {u.unique >= 1 && (
        <group name="specialist-mixer-stage-1">
          <Spun
            way="z"
            at={[0, 0, 0.9]}
            color={gun}
            outline={[
              [0.34, 0],
              [0.3, 0.05],
              [0.3, 0.24],
              [0.35, 0.28],
              [0.35, 0.36],
              [0.24, 0.36],
              [0.24, 0],
            ]}
          />
          <Hoop at={[0, 0, 1.22]} way="z" r={0.35} wide={0.05} color={unique} />
        </group>
      )}
      {u.unique >= 2 && (
        <group name="specialist-mixer-stage-2">
          {/* A hopper feeds coarse gravel from above. */}
          <Plate
            width={0.5}
            color={paint}
            outline={[
              [-0.1, 0.27],
              [-0.22, 0.6],
              [0.34, 0.6],
              [0.2, 0.27],
            ]}
          />
          <Paint position={[0, 0.61, 0.06]} size={[0.56, 0.06, 0.62]} color={unique} />
          <Paint position={[0, 0.625, 0.06]} size={[0.46, 0.05, 0.52]} color="#5d5a55" />
          {Array.from({ length: 14 }, (_, i) => (
            <mesh
              key={i}
              position={[
                Math.sin(i * 2.4) * 0.17,
                0.65 + (i % 3) * 0.012,
                0.06 + Math.cos(i * 1.7) * 0.2,
              ]}
              rotation={[i, i * 2, 0]}
            >
              <icosahedronGeometry args={[0.05 + (i % 3) * 0.012, 0]} />
              <meshStandardMaterial
                color={i % 2 ? '#8d8a82' : '#6d6a64'}
                roughness={0.9}
                flatShading
              />
            </mesh>
          ))}
        </group>
      )}
      {u.unique >= 3 && (
        <group name="specialist-mixer-stage-3">
          <Both>
            {(s) => (
              <>
                <Canister
                  at={[s * 0.46, 0.1, 0.2]}
                  way="z"
                  r={0.11}
                  h={0.66}
                  color={paint}
                  accent={unique}
                />
                <Line
                  points={[
                    [s * 0.46, 0.14, 0.56],
                    [s * 0.5, 0.2, 0.7],
                    [s * 0.42, 0.24, 0.82],
                    [s * 0.28, 0.18, 0.92],
                  ]}
                  r={0.03}
                  fitting={unique}
                />
              </>
            )}
          </Both>
        </group>
      )}
      {u.unique >= 4 && (
        <group name="specialist-mixer-stage-4">
          {/* Bundles of reinforcing bar, cut and strapped below. */}
          <Both>
            {(s) => (
              <group position={[s * 0.22, -0.36, 0.2]}>
                {[
                  [0, 0],
                  [0.07, 0.01],
                  [-0.07, 0.01],
                  [0.035, 0.065],
                  [-0.035, 0.065],
                ].map(([x, y], i) => (
                  <Rod
                    key={i}
                    from={[x, y, -0.42 - i * 0.02]}
                    to={[x, y, 0.66 + (i % 3) * 0.05]}
                    radius={0.032}
                    color="#8a5a3c"
                    segments={8}
                  />
                ))}
                {[-0.24, 0.4].map((z) => (
                  <Paint
                    key={z}
                    position={[0, 0.035, z]}
                    size={[0.24, 0.17, 0.05]}
                    color={unique}
                  />
                ))}
              </group>
            )}
          </Both>
        </group>
      )}
      {u.unique >= 5 && (
        <group name="specialist-mixer-stage-5">
          {/* A splash collar spreads the last load wide. */}
          <Spun
            way="z"
            at={[0, 0, 1.2]}
            color={paint}
            outline={[
              [0.3, 0],
              [0.34, 0.06],
              [0.52, 0.26],
              [0.54, 0.3],
              [0.48, 0.3],
              [0.27, 0.08],
            ]}
          />
          <Hoop at={[0, 0, 1.49]} way="z" r={0.53} wide={0.04} color={unique} />
          {[0, 1, 2].map((i) => {
            const a = (i / 3) * Math.PI * 2 + 0.52;
            return (
              <Rod
                key={i}
                from={[Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0.84]}
                to={[Math.cos(a) * 0.5, Math.sin(a) * 0.5, 1.42]}
                radius={0.03}
                color={chrome}
              />
            );
          })}
          <Rod from={[0, 0, 1.24]} to={[0, 0, 1.25]} radius={0.27} color={ink} />
        </group>
      )}
    </>
  );
}
