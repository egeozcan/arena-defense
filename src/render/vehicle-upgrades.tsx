import type { VehicleKind } from '../sim/data';
import { Box, Paint, type Vec } from './vehicle-parts';
import {
  ForgedHook,
  Hydraulic,
  Pin,
  Plate,
  Rod,
  Stripes,
  bucketCheek,
  ink,
  steel,
  chrome,
} from './construction-parts';
import { cabLayout, UPGRADE_COLORS, type VehicleUpgrades } from './vehicle-appearance';

function Cylinder({
  position,
  radius,
  length,
  color,
  rotation = [0, 0, 0],
}: {
  position: Vec;
  radius: number;
  length: number;
  color: string;
  rotation?: Vec;
}) {
  return (
    <mesh position={position} rotation={rotation} castShadow receiveShadow>
      <cylinderGeometry args={[radius, radius, length, 12]} />
      <meshStandardMaterial color={color} metalness={0.5} roughness={0.35} />
    </mesh>
  );
}
function Ring({
  position,
  radius,
  color,
  rotation = [0, 0, 0],
}: {
  position: Vec;
  radius: number;
  color: string;
  rotation?: Vec;
}) {
  return (
    <mesh position={position} rotation={rotation} castShadow>
      <torusGeometry args={[radius, 0.065, 6, 20]} />
      <meshStandardMaterial color={color} metalness={0.55} roughness={0.3} />
    </mesh>
  );
}

// Each path owns a separate mounting zone: engine at the rear, traction on
// the undercarriage, attack at the tool, and specialist inside the tool assembly.
export function ChassisUpgrades({
  kind,
  upgrades: u,
}: {
  kind: VehicleKind;
  upgrades: VehicleUpgrades;
}) {
  const speed = UPGRADE_COLORS.speed;
  const cab = cabLayout(kind);
  const setback = kind === 'mixer' ? -0.74 : kind === 'crane' ? -0.43 : -0.09;
  return (
    <>
      {kind === 'harvester' && u.unique >= 3 && (
        <group name="specialist-rear-header" position={[0, 0.62, -1.55]}>
          <Paint size={[2.5, 0.25, 0.55]} color="#56cadd" />
          {[-1, -0.5, 0, 0.5, 1].map((x) => (
            <Box key={x} position={[x, -0.08, -0.42]} size={[0.12, 0.16, 0.45]} color="#e5f2ec" />
          ))}
        </group>
      )}

      <group position={[0, 0, setback]}>
        {u.speed >= 1 && (
          <group name="speed-intake">
            <Paint position={[0, 1.34, -0.99]} size={[1.42, 0.235, 0.43]} color="#374a52" />
            {kind === 'mixer' && (
              <Paint position={[0, 1.28, -0.721]} size={[1.35, 0.17, 0.48]} color="#374a52" />
            )}
            <Paint position={[0, 1.55, -1.04]} size={[0.72, 0.3, 0.44]} color={speed} />
            <Box position={[0, 1.6, -1.27]} size={[0.57, 0.15, 0.035]} color="#23313a" />
          </group>
        )}
        {u.speed >= 2 && (
          <group name="speed-twin-exhaust">
            {[-1, 1].map((side) => (
              <group key={side}>
                <Cylinder
                  position={[side * 0.61, 1.68, -1.04]}
                  radius={0.105}
                  length={0.85}
                  color="#c5d3da"
                />
                <Cylinder
                  position={[side * 0.61, 1.666, -1.04]}
                  radius={0.119}
                  length={0.313}
                  color="#3b5560"
                />
                <Cylinder
                  position={[side * 0.61, 2.18, -1.04]}
                  radius={0.098}
                  length={0.017}
                  color="#162a36"
                />
                <Cylinder
                  position={[side * 0.61, 2.12, -1.04]}
                  radius={0.14}
                  length={0.12}
                  color={speed}
                />
              </group>
            ))}
          </group>
        )}
        {u.speed >= 3 && (
          <group name="speed-turbo">
            <Cylinder
              position={[0, 1.94, -1.09]}
              radius={0.29}
              length={0.3}
              color={speed}
              rotation={[Math.PI / 2, 0, 0]}
            />
            <Ring position={[0, 1.94, -1.26]} radius={0.2} color="#e6f4f8" />
            <Cylinder
              position={[0, 1.94, -1.254]}
              radius={0.166}
              length={0.032}
              rotation={[Math.PI / 2, 0, 0]}
              color="#23313a"
            />
            {[0, 1, 2].map((n) => (
              <Box
                key={n}
                position={[0, 1.94, -1.281]}
                size={[0.036, 0.32, 0.021]}
                rotation={[0, 0, (n * Math.PI) / 3]}
                color="#8ba3ad"
              />
            ))}
            <Cylinder
              position={[0, 1.94, -1.296]}
              radius={0.055}
              length={0.067}
              rotation={[Math.PI / 2, 0, 0]}
              color={speed}
            />
          </group>
        )}
        {u.speed >= 4 && (
          <group name="speed-overdrive-spoiler">
            {[-0.58, 0.58].map((x) => (
              <Box key={x} position={[x, 2.2, -1.06]} size={[0.09, 0.55, 0.12]} color="#304553" />
            ))}
            <Paint
              position={[0, 2.47, -1.07]}
              size={[1.8, 0.112, 0.42]}
              rotation={[-0.1, 0, 0]}
              color={speed}
            />
            <Paint position={[0, 2.523, -1.257]} size={[1.79, 0.084, 0.071]} color="#263d53" />
            {[-1, 1].map((side) => (
              <group key={side}>
                <Paint
                  position={[side * 0.884, 2.489, -1.07]}
                  size={[0.056, 0.228, 0.48]}
                  color="#263d53"
                />
                <Box
                  position={[side * 0.914, 2.492, -1.07]}
                  size={[0.015, 0.057, 0.331]}
                  color={speed}
                />
                <Box
                  position={[side * 0.577, 2.325, -1.149]}
                  rotation={[-0.47, 0, 0]}
                  size={[0.074, 0.243, 0.047]}
                  color="#76878d"
                />
                {[0, 1, 2].map((n) => (
                  <Box
                    key={n}
                    position={[side * (0.35 + n * 0.109), 2.531, -1.079]}
                    size={[0.053, 0.014, 0.243]}
                    rotation={[-0.1, side * 0.33, 0]}
                    color="#263d53"
                  />
                ))}
              </group>
            ))}
          </group>
        )}
      </group>
      {u.speed >= 5 && (
        <group name="speed-overdrive-cores">
          {[-1, 1].map((side) => (
            <group key={side}>
              <Paint
                position={[side * 0.65, 1.28, -0.66]}
                size={[0.36, 0.42, 0.72]}
                color="#263d53"
              />
              {[0, 1, 2].map((i) => (
                <Box
                  key={i}
                  position={[side * 0.84, 1.27, -0.9 + i * 0.22]}
                  size={[0.045, 0.3, 0.08]}
                  color={speed}
                />
              ))}
            </group>
          ))}
        </group>
      )}
      {u.attack >= 3 && (
        <group name="attack-cab-armor">
          {[-1, 1].map((side) => (
            <Paint
              key={side}
              position={[cab.x + side * (cab.width / 2 + 0.033), cab.y + cab.height * 0.23, cab.z]}
              size={[0.08, 0.25, 0.84]}
              color={UPGRADE_COLORS.attack}
            />
          ))}
        </group>
      )}
      {u.attack >= 4 && (
        <group name="attack-roof-armor">
          <Paint
            position={[cab.x, cab.y + cab.height * 1.11, cab.z + 0.13]}
            size={[cab.width + 0.235, 0.12, 0.48]}
            color={UPGRADE_COLORS.attack}
          />
          {[-1, 1].map((side) => (
            <group
              key={side}
              position={[
                cab.x + side * cab.width * 0.452,
                cab.y + cab.height * 1.11 + 0.062,
                cab.z + 0.13,
              ]}
            >
              <Paint size={[0.117, 0.035, 0.43]} color="#314451" />
              {[-0.14, 0.14].map((z) => (
                <Cylinder
                  key={z}
                  position={[0, 0.02, z]}
                  radius={0.033}
                  length={0.021}
                  color="#dce4db"
                />
              ))}
            </group>
          ))}
        </group>
      )}
    </>
  );
}

export function TractionUpgrades({ kind, tier }: { kind: VehicleKind; tier: number }) {
  const color = UPGRADE_COLORS.traction;
  const farm = kind !== 'excavator' && kind !== 'crane' && kind !== 'bulldozer';
  return (
    <>
      {tier >= 1 && (
        <group name="traction-wheel-guards">
          {[-1, 1].map((side) => (
            <group key={side} position={[side * 0.98, farm ? 1.23 + tier * 0.04 : 0.862, -0.27]}>
              <Paint size={[0.32, 0.132, 1.5]} color={color} />
              <Paint position={[0, -0.062, 0]} size={[0.328, 0.043, 1.48]} color="#213842" />
              {[-0.54, 0.425].map((z) => (
                <group key={z} position={[0, 0, z]}>
                  <Paint position={[0, 0.009, 0]} size={[0.346, 0.159, 0.128]} color="#334654" />
                  <Cylinder
                    position={[0, 0.094, 0]}
                    radius={0.036}
                    length={0.026}
                    color="#c5d3da"
                  />
                  <Box
                    position={[-side * 0.162, -0.076, 0]}
                    size={[0.206, 0.151, 0.108]}
                    color="#334654"
                  />
                </group>
              ))}
              {[-1, 0, 1].map((n) => (
                <Box
                  key={n}
                  position={[0, 0.069, -0.041 + n * 0.122]}
                  size={[0.232, 0.013, 0.064]}
                  rotation={[0, side * 0.34, 0]}
                  color="#29444a"
                />
              ))}
            </group>
          ))}
        </group>
      )}
      {tier >= 2 && (
        <group name="traction-axle-braces">
          {[-1, 1].map((side) => (
            <Paint
              key={side}
              position={[side * 0.8, farm ? 0.9 : 0.85, -0.18]}
              size={[0.16, 0.22, 0.7]}
              color={color}
            />
          ))}
        </group>
      )}
      {tier >= 3 && (
        <group name="traction-mud-plow">
          <Paint
            position={[0, 0.43, 1.16]}
            size={[2.15, 0.38, 0.2]}
            rotation={[0.18, 0, 0]}
            color={color}
          />
          {[-0.8, 0, 0.8].map((x) => (
            <Box key={x} position={[x, 0.33, 1.28]} size={[0.17, 0.3, 0.14]} color="#dbe4ce" />
          ))}
        </group>
      )}
      {tier >= 4 && (
        <group name="traction-recovery-winch">
          <Paint position={[0, 0.81, -1.25]} size={[0.9, 0.32, 0.33]} color={color} />
          <Cylinder
            position={[0, 0.84, -1.43]}
            radius={0.13}
            length={0.56}
            color="#e8e3c8"
            rotation={[0, 0, Math.PI / 2]}
          />
        </group>
      )}
      {tier >= 5 && (
        <group name="traction-all-terrain-cage">
          {[-1, 1].map((side) => (
            <group key={side}>
              <Box position={[side * 0.88, 1.06, -0.45]} size={[0.14, 0.65, 0.16]} color={color} />
              <Paint position={[side * 0.91, 1.37, -0.28]} size={[0.19, 0.14, 1.7]} color={color} />
            </group>
          ))}
        </group>
      )}
    </>
  );
}

export function ToolUpgrades({
  kind,
  upgrades: u,
  mount,
}: {
  kind: VehicleKind;
  upgrades: VehicleUpgrades;
  // An articulated tool mounts each part on its corresponding moving joint.
  mount?: 'boom' | 'dip' | 'head';
}) {
  const attack = UPGRADE_COLORS.attack,
    special = UPGRADE_COLORS.unique;
  const cutter = kind === 'harvester',
    spray = kind === 'sprayer',
    crane = kind === 'crane';
  if (kind === 'bulldozer' || kind === 'mixer')
    return (
      <>
        {[1, 2, 3, 4, 5]
          .filter((tier) => u.attack >= tier)
          .map((tier) => (
            <group key={tier} name={`attack-tool-stage-${tier}`}>
              <Paint
                position={
                  kind === 'bulldozer'
                    ? [0.26 + tier * 0.105, 0.53, 0.115]
                    : [0.346, -0.034, tier * 0.1]
                }
                size={kind === 'bulldozer' ? [0.074, 0.12, 0.06] : [0.058, 0.18, 0.073]}
                color={attack}
              />
            </group>
          ))}
        {[1, 2, 3, 4, 5]
          .filter((tier) => u.unique >= tier)
          .map((tier) => (
            <group key={tier} name={`specialist-${kind}-stage-${tier}`}>
              <Paint
                position={
                  kind === 'bulldozer'
                    ? [-0.26 - tier * 0.105, 0.53, 0.115]
                    : [-0.346, -0.034, tier * 0.1]
                }
                size={kind === 'bulldozer' ? [0.074, 0.12, 0.06] : [0.058, 0.18, 0.073]}
                color={special}
              />
            </group>
          ))}
      </>
    );
  // Keep the entire propeller sweep and bale feed path clear at every tier.
  if (kind === 'baler' || kind === 'blower')
    return (
      <>
        {[1, 2, 3, 4, 5]
          .filter((tier) => u.attack >= tier)
          .map((tier) => (
            <group key={tier} name={`attack-tool-stage-${tier}`}>
              {[-1, 1].map((side) =>
                kind === 'blower' ? (
                  <group key={side} rotation={[0, 0, ((tier - 0.5) * Math.PI * side) / 5]}>
                    <Paint
                      position={[0, 0.845, 0.387]}
                      size={[0.142, 0.144, 0.224]}
                      color={attack}
                    />
                  </group>
                ) : (
                  <Paint
                    key={side}
                    position={[side * 0.577, 0.45 - tier * 0.149, 0.496]}
                    size={[0.12, 0.091, 0.37]}
                    color={attack}
                  />
                ),
              )}
            </group>
          ))}
        {[1, 2, 3, 4, 5]
          .filter((tier) => u.unique >= tier)
          .map((tier) => (
            <group key={tier} name={`specialist-${kind}-stage-${tier}`}>
              {kind === 'blower' ? (
                <group rotation={[0, 0, (tier - 1) * Math.PI * 0.4]}>
                  <Paint
                    position={[0, 0.769, 0.03]}
                    size={[0.127, 0.175, 0.429]}
                    rotation={[-0.28, 0, 0]}
                    color={special}
                  />
                </group>
              ) : (
                <Paint
                  position={[0, 0.448, 0.715 - tier * 0.161]}
                  size={[0.582, 0.152, 0.116]}
                  color={special}
                />
              )}
            </group>
          ))}
      </>
    );
  const headAttack = !mount || mount === 'head' ? u.attack : 0;
  const head: Vec = cutter
    ? [0, 0, 0.6]
    : spray
      ? [0, 1.04, 1.38]
      : kind === 'excavator'
        ? [0, 0.58, 3.25]
        : [0, 1.4, 3.58];
  return (
    <>
      <group position={head}>
        {headAttack >= 1 && (
          <group name="attack-reinforced-edge">
            {spray &&
              [-1.76, 1.76].map((x) => (
                <Paint
                  key={x}
                  position={[x, -0.07, 0.13]}
                  size={[0.104, 0.34, 0.116]}
                  color={ink}
                />
              ))}
            {crane ? (
              <Ring position={[0, 0, 0]} radius={0.34} color={attack} />
            ) : (
              <Paint
                position={[0, cutter ? -0.13 : -0.22, 0.1]}
                size={[cutter ? 3.1 : spray ? 3.8 : 1.1, 0.13, 0.23]}
                color={attack}
              />
            )}
          </group>
        )}
        {headAttack >= 2 && (
          <group name="attack-tool-drive">
            {cutter &&
              [-1.64, 1.64].map((x) => (
                <Pin key={x} position={[x, 0.12, -0.06]} width={0.227} radius={0.139} />
              ))}
            {crane ? (
              <Cylinder position={[0, 0.75, 0]} radius={0.2} length={0.3} color={attack} />
            ) : (
              [-1, 1].map((side) => (
                <Cylinder
                  key={side}
                  position={[side * (cutter ? 1.64 : spray ? 1.7 : 0.5), 0.12, -0.06]}
                  radius={0.21}
                  length={0.22}
                  color={attack}
                  rotation={[0, 0, Math.PI / 2]}
                />
              ))
            )}
          </group>
        )}
        {headAttack >= 3 && (
          <group name="attack-piercing-teeth">
            {crane ? (
              <Box
                position={[0, -0.42, 0]}
                size={[0.18, 0.7, 0.18]}
                rotation={[0, 0, 0.2]}
                color="#e6eef2"
              />
            ) : spray ? (
              Array.from({ length: 6 }, (_, i) => (
                <group key={i} position={[(i - 2.5) * 0.647, -0.219, 0.176]}>
                  <Cylinder
                    radius={0.089}
                    length={0.322}
                    position={[0, 0, 0]}
                    rotation={[Math.PI / 2, 0, 0]}
                    color="#e6eef2"
                  />
                  <Cylinder
                    radius={0.053}
                    length={0.033}
                    position={[0, 0, 0.158]}
                    rotation={[Math.PI / 2, 0, 0]}
                    color="#253343"
                  />
                </group>
              ))
            ) : cutter ? (
              Array.from({ length: 8 }, (_, i) => (
                <Plate
                  key={i}
                  position={[(i - 3.5) * 0.4, -0.187, 0.162]}
                  width={0.111}
                  bevel={0.011}
                  color={chrome}
                  outline={[
                    [0, 0.12],
                    [0.19, 0.092],
                    [0.436, -0.047],
                    [0.436, -0.073],
                    [0, -0.06],
                  ]}
                />
              ))
            ) : (
              Array.from({ length: 4 }, (_, i) => (
                <Box
                  key={i}
                  position={[(i - 1.5) * 0.3, -0.2, 0.36]}
                  size={[0.13, 0.2, 0.36]}
                  color="#e6eef2"
                  rotation={[0.2, 0, 0]}
                />
              ))
            )}
          </group>
        )}
        {headAttack >= 4 && (
          <group name="attack-heavy-housing">
            {crane && <Box position={[0, 0.2, 0]} size={[1.5, 0.14, 0.16]} color={attack} />}
            {[-1, 1].map((side) => (
              <Paint
                key={side}
                position={[side * (cutter ? 1.7 : spray ? 2.1 : 0.65), 0.04, 0]}
                size={[0.24, 0.6, 0.64]}
                color={attack}
              />
            ))}
          </group>
        )}
        {headAttack >= 5 && (
          <group name="attack-signature-tool">
            {crane ? (
              <group name="attack-twin-hooks">
                <Cylinder position={[0, 0.35, 0]} radius={0.38} length={0.35} color="#352b3d" />
                <Box position={[0, 0.35, 0]} size={[1.15, 0.2, 0.25]} color={attack} />
                {[-1, 1].map((side) => (
                  <group key={side} position={[side * 0.45, 0, 0]}>
                    <Box position={[0, 0.18, 0]} size={[0.07, 0.5, 0.07]} color="#304553" />
                    <group position={[0, -0.356, 0]} rotation={[0, side === 1 ? Math.PI : 0, 0]}>
                      <Paint position={[0, 0.266, 0]} size={[0.241, 0.125, 0.253]} color={attack} />
                      <ForgedHook />
                    </group>
                  </group>
                ))}
              </group>
            ) : spray ? (
              [-1, 1].map((side) => (
                <group key={side}>
                  <Cylinder
                    position={[side * 1.4, 0.35, 0.22]}
                    radius={0.3}
                    length={0.65}
                    rotation={[Math.PI / 2, 0, 0]}
                    color={attack}
                  />
                  <Cylinder
                    position={[side * 1.4, 0.35, 0.56]}
                    radius={0.23}
                    length={0.025}
                    rotation={[Math.PI / 2, 0, 0]}
                    color="#253343"
                  />
                  <Ring position={[side * 1.4, 0.35, 0.58]} radius={0.24} color="#e6eef2" />
                  <Cylinder
                    position={[side * 1.4, 0.35, 0.598]}
                    radius={0.084}
                    length={0.074}
                    color="#ffd36c"
                    rotation={[Math.PI / 2, 0, 0]}
                  />
                </group>
              ))
            ) : (
              <>
                <Paint
                  position={[0, 0.15, 0.35]}
                  size={[cutter ? 3.8 : 1.7, 0.32, 0.36]}
                  color="#352b3d"
                />
                {cutter &&
                  [-1.18, 0, 1.18].map((x) => (
                    <Stripes key={x} position={[x, 0.15, 0.533]} width={0.81} height={0.135} />
                  ))}
                {[-1, 1].map((side) => (
                  <Box
                    key={side}
                    position={[side * (cutter ? 1.82 : 0.77), 0.2, 0.55]}
                    size={[0.2, 0.65, 0.35]}
                    color={attack}
                    rotation={[0, 0, side * 0.3]}
                  />
                ))}
              </>
            )}
          </group>
        )}
      </group>
      {cutter && (
        <>
          {u.unique >= 1 && (
            <group name="specialist-header-extensions">
              {[-1, 1].map((side) => (
                <Paint
                  key={side}
                  position={[side * 1.78, 0, 0]}
                  size={[0.4, 0.3, 0.7]}
                  color={special}
                />
              ))}
            </group>
          )}
          {u.unique >= 2 && (
            <group name="specialist-header-lift">
              {[-1.355, 1.355].map((x) => (
                <group key={x} position={[x, 0.35, -0.108]} rotation={[0.12, 0, 0]}>
                  <Cylinder position={[0, 0, 0]} radius={0.085} length={0.724} color={special} />
                  <Cylinder
                    position={[0, 0.346, 0]}
                    radius={0.092}
                    length={0.055}
                    color="#253343"
                  />
                  <Cylinder position={[0, 0.59, 0]} radius={0.053} length={0.521} color="#d2dfdf" />
                  <Cylinder
                    position={[0, 0.853, 0]}
                    radius={0.086}
                    length={0.167}
                    color={special}
                    rotation={[0, 0, Math.PI / 2]}
                  />
                </group>
              ))}
            </group>
          )}
          {u.unique >= 4 && (
            <group name="specialist-high-cutter">
              <Paint position={[0, 1.3, 0]} size={[3.6, 0.18, 0.3]} color={special} />
              {[-1.6, -0.8, 0, 0.8, 1.6].map((x) => (
                <Plate
                  key={x}
                  position={[x, 1.3, 0.124]}
                  width={0.135}
                  bevel={0.011}
                  color={chrome}
                  outline={[
                    [0, 0.061],
                    [0.116, 0.062],
                    [0.376, -0.004],
                    [0.37, -0.047],
                    [0, -0.065],
                  ]}
                />
              ))}
            </group>
          )}
          {u.unique >= 5 && (
            <group name="specialist-thresher-turbines">
              {[-0.9, 0.9].map((x) => (
                <group key={x} position={[x, 1.016, 0.065]}>
                  <Cylinder
                    position={[0, 0, 0]}
                    radius={0.287}
                    length={0.296}
                    color="#254652"
                    rotation={[Math.PI / 2, 0, 0]}
                  />
                  <Ring position={[0, 0, 0.157]} radius={0.263} color={special} />
                </group>
              ))}
            </group>
          )}
        </>
      )}
      {spray && (
        <>
          {u.unique >= 1 && (
            <group name="specialist-pressure-pump">
              <Paint position={[0, 1.752, 0.65]} size={[0.55, 0.326, 0.48]} color={special} />
            </group>
          )}
          {u.unique >= 2 && (
            <group name="specialist-fan-nozzles">
              {[-1, 1].map((side) => (
                <Paint
                  key={side}
                  position={[side * 2.42, 1.03, 1.54]}
                  size={[0.4, 0.25, 0.35]}
                  rotation={[0, side * 0.4, 0]}
                  color={special}
                />
              ))}
            </group>
          )}
          {u.unique >= 3 && (
            <group name="specialist-sticky-reservoirs">
              {[-0.68, 0.68].map((x) => (
                <group key={x}>
                  <Cylinder
                    position={[x, 1.54, 0.45]}
                    radius={0.19}
                    length={0.65}
                    color={special}
                  />
                  <Cylinder
                    position={[x, 1.74, 0.45]}
                    radius={0.2}
                    length={0.071}
                    color="#253343"
                  />
                  <Cylinder
                    position={[x, 1.869, 0.45]}
                    radius={0.109}
                    length={0.081}
                    color="#ffe38a"
                  />
                </group>
              ))}
            </group>
          )}
          {u.unique >= 4 && (
            <group name="specialist-acid-canister">
              <Cylinder position={[0, 2.15, 0.65]} radius={0.3} length={0.55} color="#caff57" />
              <Ring
                position={[0, 2.15, 0.65]}
                radius={0.31}
                color="#304f45"
                rotation={[Math.PI / 2, 0, 0]}
              />
            </group>
          )}
          {u.unique >= 5 && (
            <group name="specialist-radial-fog-cannon">
              <Cylinder position={[0, 2.56, 0.65]} radius={0.26} length={0.4} color={special} />
              {Array.from({ length: 8 }, (_, i) => (
                <group key={i} position={[0, 2.7, 0.65]} rotation={[0, (i * Math.PI) / 4, 0]}>
                  <Cylinder
                    position={[0, 0, 0.44]}
                    radius={0.121}
                    length={0.55}
                    rotation={[Math.PI / 2, 0, 0]}
                    color={special}
                  />
                  <Cylinder
                    position={[0, 0, 0.636]}
                    radius={0.138}
                    length={0.062}
                    rotation={[Math.PI / 2, 0, 0]}
                    color="#253343"
                  />
                  <Cylinder
                    position={[0, 0, 0.715]}
                    radius={0.089}
                    length={0.065}
                    rotation={[Math.PI / 2, 0, 0]}
                    color="#ffe38a"
                  />
                  <Cylinder
                    position={[0, 0, 0.743]}
                    radius={0.048}
                    length={0.027}
                    rotation={[Math.PI / 2, 0, 0]}
                    color="#253343"
                  />
                </group>
              ))}
            </group>
          )}
        </>
      )}
      {kind === 'excavator' && (
        <>
          {(!mount || mount === 'dip') && u.unique >= 1 && (
            <group name="specialist-boom-extension">
              <Paint
                position={[0, 1.7, 2.5]}
                size={[0.42, 0.6, 0.44]}
                rotation={[-0.75, 0, 0]}
                color={special}
              />
            </group>
          )}
          {(!mount || mount === 'head') && u.unique >= 2 && (
            <group name="specialist-wide-bucket">
              {[-1, 1].map((side) => (
                <group key={side} position={[side * 0.65, 0.78, 3.25]}>
                  <Plate width={0.277} color={special} outline={bucketCheek} />
                  <Pin position={[0, -0.011, 0]} width={0.344} radius={0.136} />
                  <Stripes
                    position={[side * 0.166, -0.314, -0.068]}
                    rotation={[0, (side * Math.PI) / 2, 0]}
                    width={0.476}
                    height={0.106}
                  />
                </group>
              ))}
            </group>
          )}
          {(!mount || mount === 'boom') && u.unique >= 3 && (
            <group name="specialist-dual-hydraulics">
              {[-0.298, 0.298].map((x) => (
                <Hydraulic
                  key={x}
                  x={x}
                  start={[0.03, 0.43]}
                  end={[1.8, 1.61]}
                  radius={0.102}
                  color={special}
                />
              ))}
            </group>
          )}
          {(!mount || mount === 'head') && u.unique >= 4 && (
            <group name="specialist-slam-hammer">
              <Cylinder position={[0, 0.9, 3.05]} radius={0.34} length={0.9} color={special} />
              <Cylinder position={[0, 1.243, 3.05]} radius={0.366} length={0.088} color={ink} />
              <Cylinder position={[0, 1.344, 3.05]} radius={0.275} length={0.078} color={chrome} />
              <Paint position={[0, 0.35, 3.04]} size={[1.15, 0.2, 0.6]} color="#dae5ef" />
            </group>
          )}
          {(!mount || mount === 'head') && u.unique >= 5 && (
            <group name="specialist-demolisher-jaws">
              {[-1, 1].map((side) => (
                <group
                  key={side}
                  position={[side * 0.608, 0.71, 3.56]}
                  rotation={[0, 0, side * -0.3]}
                >
                  <Plate
                    width={0.25}
                    color={special}
                    outline={[
                      [-0.303, -0.189],
                      [-0.241, 0.257],
                      [0.223, 0.365],
                      [0.599, 0.205],
                      [0.611, 0.072],
                      [0.281, 0.029],
                      [0.175, -0.24],
                    ]}
                  />
                  <Plate
                    width={0.189}
                    color={chrome}
                    outline={[
                      [0.441, 0.183],
                      [0.583, 0.209],
                      [0.732, -0.104],
                      [0.691, -0.159],
                      [0.48, 0.016],
                    ]}
                  />
                  <Pin position={[0, 0.133, 0.178]} width={0.316} radius={0.129} />
                </group>
              ))}
            </group>
          )}
        </>
      )}
      {kind === 'crane' && (
        <>
          {(!mount || mount === 'boom') && u.unique >= 1 && (
            <group name="specialist-telescopic-boom">
              <Paint
                position={[0, 4.65, 3.12]}
                size={[0.4, 0.65, 0.4]}
                rotation={[0.58, 0, 0]}
                color={special}
              />
            </group>
          )}
          {(!mount || mount === 'boom') && u.unique >= 2 && (
            <group name="specialist-fast-winch">
              <Cylinder
                position={[0, 1.66, -0.35]}
                radius={0.38}
                length={0.95}
                color={special}
                rotation={[0, 0, Math.PI / 2]}
              />
              {[-0.334, -0.112, 0.112, 0.334].map((x) => (
                <Rod
                  key={x}
                  from={[x - 0.023, 1.66, -0.35]}
                  to={[x + 0.023, 1.66, -0.35]}
                  radius={0.398}
                  color={ink}
                  segments={18}
                />
              ))}
            </group>
          )}
          {(!mount || mount === 'head') && u.unique >= 3 && (
            <group name="specialist-wrecking-ball">
              <mesh position={[0, 1.4, 3.58]} castShadow>
                <icosahedronGeometry args={[0.58, 1]} />
                <meshStandardMaterial color="#455565" metalness={0.7} roughness={0.4} />
              </mesh>
              <Ring
                position={[0, 1.4, 3.58]}
                radius={0.59}
                color={special}
                rotation={[Math.PI / 2, 0, 0]}
              />
            </group>
          )}
          {(!mount || mount === 'head') && u.unique >= 4 && (
            <group name="specialist-carrier-magnet">
              {[-1, 1].map((side) => (
                <group key={side} position={[side * 0.42, 0.94, 3.58]}>
                  <Paint size={[0.221, 0.513, 0.38]} color={special} />
                  <Paint position={[0, -0.236, 0]} size={[0.25, 0.121, 0.394]} color={steel} />
                  <Pin position={[0, 0.077, 0]} width={0.236} radius={0.091} />
                </group>
              ))}
              <Box position={[0, 1.18, 3.58]} size={[1.05, 0.18, 0.38]} color={special} />
            </group>
          )}
          {(!mount || mount === 'boom') && u.unique >= 5 && (
            <group name="specialist-tower-jib">
              <Paint position={[0, 5.25, 2.82]} size={[0.606, 0.314, 3.8]} color={special} />
              <Paint position={[0, 5.989, 2.82]} size={[0.413, 0.155, 3.8]} color={ink} />
              {[-1, 1].map((side) => (
                <group key={side}>
                  <Rod
                    from={[side * 0.216, 5.995, 0.93]}
                    to={[side * 0.216, 5.995, 4.71]}
                    radius={0.051}
                    color={special}
                  />
                  <Rod
                    from={[side * 0.219, 5.114, 1.064]}
                    to={[side * 0.219, 5.114, 4.598]}
                    radius={0.064}
                    color={steel}
                  />
                  {Array.from({ length: 6 }, (_, i) => (
                    <Rod
                      key={i}
                      from={[side * 0.201, i % 2 ? 5.965 : 5.359, 0.993 + i * 0.607]}
                      to={[side * 0.201, i % 2 ? 5.359 : 5.965, 1.6 + i * 0.607]}
                      radius={0.061}
                      color={chrome}
                    />
                  ))}
                  <Stripes
                    position={[side * 0.305, 5.25, 1.755]}
                    rotation={[0, (side * Math.PI) / 2, 0]}
                    width={1.082}
                    height={0.145}
                  />
                </group>
              ))}
              <Pin position={[0, 5.25, 0.99]} radius={0.212} width={0.665} color={steel} />
              <Pin position={[0, 5.25, 4.65]} radius={0.237} width={0.653} color={special} />
            </group>
          )}
        </>
      )}
    </>
  );
}
