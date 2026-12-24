import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { LatheGeometry, MathUtils, Vector2, Vector3, type Group } from 'three';
import type { VehicleKind } from '../sim/data';
import type { SimVehicle } from '../sim/engine';
import { Ball } from './bodywork';
import { PLUMAGE } from './plumage';
import { Coat, type Vec } from './vehicle-parts';
import { hull, turned } from './vehicle-shapes';

const NIGHT = '#15202a',
  CREAM = '#fff1cb',
  BROW = '#5a3412',
  /** The roof keeps the sun off. */
  LIT = 0.66;
const sides = [-1, 1],
  looker = new Vector3();

interface Character {
  scarf: string;
  /** How far the brows slope: down to the bill is grim, the other way worried. */
  brow: number;
  /** How far the upper lids hang down. */
  lid: number;
  /** How far the bill stands open, from shut to a whoop. */
  jaw: number;
  /** How far the head leans to one side. */
  tilt?: number;
  Hat: (props: { livery: string }) => React.ReactNode;
}

/** A flat round thing that lies on the head. */
function Disc({ at, r, thick, color }: { at: Vec; r: number; thick: number; color: string }) {
  return (
    <mesh
      geometry={turned(r * 0.97, r, thick, 28, thick * 0.4)}
      position={at}
      castShadow
      receiveShadow
    >
      <Coat color={color} />
    </mesh>
  );
}

/** Years of sun have rolled the edge up all round. */
const brim = new LatheGeometry(
  [
    [0.12, 0.026],
    [0.19, 0.008],
    [0.235, 0.014],
    [0.27, 0.042],
    [0.263, 0.052],
    [0.225, 0.028],
    [0.18, 0.026],
    [0.12, 0.044],
  ].map(([r, y]) => new Vector2(r, y)),
  40,
);

function StrawHat({ livery }: { livery: string }) {
  return (
    <group position={[0, 0.226, -0.02]} rotation={[-0.16, 0, 0.05]}>
      <mesh geometry={brim} castShadow receiveShadow>
        <Coat color="#ecbf5f" />
      </mesh>
      <Ball at={[0, 0.02, 0]} size={[0.15, 0.115, 0.15]} color="#eec266" finish="trim" />
      <Disc at={[0, 0.036, 0]} r={0.156} thick={0.038} color={livery} />
    </group>
  );
}

function HardHat({ shell, livery }: { shell: string; livery: string }) {
  return (
    <group position={[0, 0.2, 0]} rotation={[-0.06, 0, 0]}>
      <Ball at={[0, 0, 0]} size={[0.193, 0.142, 0.205]} color={shell} />
      <Ball at={[0, 0.012, 0.075]} size={[0.178, 0.022, 0.186]} color={shell} />
      {[-0.07, 0, 0.07].map((x) => (
        <Ball
          key={x}
          at={[x, 0.02, -0.005]}
          size={[0.017, x ? 0.128 : 0.142, x ? 0.175 : 0.195]}
          color={x ? shell : livery}
        />
      ))}
    </group>
  );
}

function EarMuffs() {
  return sides.map((side) => (
    <mesh
      key={side}
      geometry={turned(0.052, 0.062, 0.056, 20, 0.014)}
      position={[side * 0.186, 0.115, -0.01]}
      rotation={[0, 0, -side * (Math.PI / 2)]}
    >
      <Coat color="#d8402f" />
    </mesh>
  ));
}

function Cap({ color, peak, back = false }: { color: string; peak: string; back?: boolean }) {
  return (
    <group position={[0, 0.195, 0]} rotation={[back ? 0.1 : -0.04, back ? Math.PI : 0, 0]}>
      <Ball at={[0, 0.01, 0]} size={[0.186, 0.12, 0.188]} color={color} finish="trim" />
      <mesh
        geometry={hull(
          [
            { z: 0.08, y: 0.012, w: 0.3, h: 0.026, r: 0.012 },
            { z: 0.29, y: -0.012, w: 0.2, h: 0.022, r: 0.01 },
          ],
          0.012,
        )}
        castShadow
      >
        <Coat color={peak} />
      </mesh>
      <Ball at={[0, 0.128, 0]} size={[0.022, 0.014, 0.022]} color={peak} />
    </group>
  );
}

function Aviator() {
  return (
    <>
      <Ball at={[0, 0.142, -0.022]} size={[0.193, 0.162, 0.184]} color="#7c4524" finish="trim" />
      {sides.map((side) => (
        <group key={side}>
          <Ball at={[side * 0.172, 0.07, -0.01]} size={[0.034, 0.075, 0.06]} color="#6a3a1e" />
          {/* Goggles, pushed up. */}
          <group position={[side * 0.064, 0.252, 0.112]} rotation={[-0.72, side * 0.3, 0]}>
            <mesh geometry={turned(0.05, 0.056, 0.036, 20, 0.008)} rotation={[Math.PI / 2, 0, 0]}>
              <Coat color="#d8a03c" />
            </mesh>
            <Ball at={[0, 0, 0.016]} size={[0.043, 0.043, 0.014]} color="#5fc4d8" />
          </group>
        </group>
      ))}
    </>
  );
}

function Beanie({ livery }: { livery: string }) {
  return (
    <group position={[0, 0.2, -0.01]} rotation={[-0.12, 0, 0]}>
      <Ball at={[0, 0.02, 0]} size={[0.18, 0.13, 0.182]} color={livery} finish="trim" />
      <Disc at={[0, 0.012, 0]} r={0.189} thick={0.05} color={CREAM} />
      <Ball at={[0, 0.152, 0]} size={[0.045, 0.042, 0.045]} color={CREAM} finish="trim" />
    </group>
  );
}

/** Eight ducks, each with its trade, its hat and its temper. */
const CREW: Record<VehicleKind, Character> = {
  harvester: { scarf: '#d8402f', brow: -0.2, lid: 0, jaw: 0.75, tilt: 0.1, Hat: StrawHat },
  sprayer: {
    scarf: '#2f8f5b',
    brow: -0.42,
    lid: 0,
    jaw: 0.3,
    Hat: ({ livery }) => <Cap color={livery} peak={CREAM} />,
  },
  baler: {
    scarf: '#f2c14a',
    brow: 0.12,
    lid: 0.42,
    jaw: 0.45,
    tilt: -0.12,
    Hat: ({ livery }) => <Cap color="#d8402f" peak={livery} back />,
  },
  blower: { scarf: '#fff1cb', brow: -0.3, lid: 0, jaw: 1, Hat: Aviator },
  excavator: {
    scarf: '#2b7fb8',
    brow: 0.3,
    lid: 0.2,
    jaw: 0.6,
    Hat: ({ livery }) => <HardHat shell="#ff6a1f" livery={CREAM} />,
  },
  crane: {
    scarf: '#d8402f',
    brow: -0.5,
    lid: 0,
    jaw: 0.2,
    tilt: 0.14,
    Hat: ({ livery }) => <HardHat shell="#4b9fd6" livery={livery} />,
  },
  bulldozer: {
    scarf: '#d8402f',
    brow: 0.62,
    lid: 0.34,
    jaw: 0.12,
    Hat: ({ livery }) => (
      <>
        <HardHat shell={livery} livery={CREAM} />
        <EarMuffs />
      </>
    ),
  },
  mixer: { scarf: '#2b7fb8', brow: 0, lid: 0.5, jaw: 0.55, tilt: -0.14, Hat: Beanie },
};

/**
 * Who drives: a rubber duck dressed for its job, as on the dashboard. It sits at the origin, looks
 * along +z, is as tall as a cab, and looks into the bend.
 */
export function Driver({
  kind,
  livery,
  vehicle,
}: {
  kind: VehicleKind;
  livery: string;
  vehicle?: SimVehicle;
}) {
  const head = useRef<Group>(null);
  const { scarf, brow, lid, jaw, tilt = 0, Hat } = CREW[kind],
    { body, wing, breast, head: crest = body, bill = '#ff7a1c' } = PLUMAGE[kind];
  useFrame(({ clock, camera, frameloop }) => {
    if (!head.current) return;
    if (!vehicle) {
      // Nobody to fight and nowhere to go: it looks whoever looks at it in the eye.
      const eye = head.current.parent!.worldToLocal(looker.copy(camera.position)),
        wander = frameloop === 'demand' ? 0 : Math.sin(clock.elapsedTime * 0.9) * 0.05;
      const turn = MathUtils.clamp(Math.atan2(eye.x, eye.z), -1.35, 1.35) * 0.9;
      const lift = Math.atan2(eye.y - 0.5, Math.hypot(eye.x, eye.z));
      head.current.rotation.set(-lift * 0.6, turn + wander, 0.07 * Math.sign(turn) + tilt, 'YXZ');
      return;
    }
    const idle = frameloop === 'demand' ? 0 : clock.elapsedTime + vehicle.id * 1.7;
    const { steer } = vehicle;
    head.current.rotation.set(Math.sin(idle * 1.3) * 0.03, steer * 0.8, steer * -0.12 + tilt);
  });
  return (
    <group>
      <Ball at={[0, 0.14, -0.03]} size={[0.24, 0.215, 0.24]} color={body} glow={LIT} />
      {/* A paler breast, and a tail that curls up. */}
      <Ball at={[0, 0.15, 0.06]} size={[0.17, 0.16, 0.165]} color={breast} glow={LIT} />
      {[-0.5, 0, 0.5].map((a) => (
        <Ball
          key={a}
          at={[a * 0.12, 0.27, -0.23]}
          size={[0.045, 0.035, 0.12]}
          turn={[0.9, a * 0.7, 0]}
          color={wing}
          glow={LIT}
        />
      ))}
      <Ball at={[0, 0.292, 0]} size={[0.158, 0.05, 0.152]} color={scarf} finish="trim" />
      <Ball
        at={[-0.1, 0.24, 0.125]}
        size={[0.036, 0.075, 0.022]}
        turn={[-0.3, 0, -0.35]}
        color={scarf}
        finish="trim"
      />
      {/* Wings on the wheel, three feathers each. */}
      {sides.map((side) => (
        <group key={side} position={[side * 0.212, 0.18, 0.1]} rotation={[-0.42, -side * 0.42, 0]}>
          <Ball size={[0.055, 0.1, 0.19]} color={wing} glow={LIT} />
          {[0, 1, 2].map((n) => (
            <Ball
              key={n}
              at={[side * 0.014, -0.045 + n * 0.045, 0.13 + n * 0.03]}
              size={[0.032, 0.03, 0.1]}
              color={n % 2 ? body : wing}
              glow={LIT}
            />
          ))}
        </group>
      ))}
      <group ref={head} position={[0, 0.34, 0]} userData={{ dynamic: true }} scale={1.08}>
        <Ball at={[0, 0.115, 0.01]} size={[0.18, 0.165, 0.174]} color={crest} glow={LIT} />
        <Ball
          at={[0, 0.074, 0.188]}
          size={[0.09, 0.034, 0.1]}
          turn={[0.38, 0, 0]}
          color={bill}
          glow={0.12}
        />
        <Ball
          at={[0, 0.036 - jaw * 0.024, 0.166 - jaw * 0.008]}
          size={[0.066, 0.017, 0.07]}
          turn={[0.5 + jaw * 0.42, 0, 0]}
          color="#e25c10"
        />
        {jaw > 0.25 && (
          <>
            <Ball
              at={[0, 0.05 - jaw * 0.012, 0.152]}
              size={[0.062, 0.012 + jaw * 0.022, 0.062]}
              turn={[0.45 + jaw * 0.2, 0, 0]}
              color="#6b1420"
            />
            <Ball
              at={[0, 0.038 - jaw * 0.02, 0.184]}
              size={[0.036, 0.012, 0.042]}
              turn={[0.5 + jaw * 0.42, 0, 0]}
              color="#ff7d86"
              glow={0.2}
            />
          </>
        )}
        {sides.map((side) => (
          <group key={side}>
            <Ball
              at={[side * 0.124, 0.066, 0.118]}
              size={[0.032, 0.021, 0.014]}
              turn={[0, side * 0.78, 0]}
              color="#ff9a4a"
              glow={0.3}
            />
            <Ball at={[side * 0.024, 0.1, 0.214]} size={[0.007, 0.005, 0.01]} color="#b8440a" />
            <group position={[side * 0.075, 0.142, 0.14]} rotation={[0, side * 0.4, 0]}>
              <Ball size={[0.05, 0.062, 0.031]} color="#fffaf0" glow={LIT} />
              <Ball at={[-side * 0.01, -0.006, 0.019]} size={[0.029, 0.04, 0.018]} color={NIGHT} />
              <Ball
                at={[-side * 0.002, 0.014, 0.036]}
                size={[0.01, 0.012, 0.005]}
                color="#ffffff"
              />
              {lid > 0 && (
                <Ball
                  at={[0, 0.062 - lid * 0.075, 0.004]}
                  size={[0.054, 0.034, 0.036]}
                  turn={[0.1, 0, side * brow * 0.6]}
                  color={crest}
                  glow={LIT}
                />
              )}
              <Ball
                at={[side * 0.002, 0.08, 0.014]}
                size={[0.05, 0.0155, 0.017]}
                turn={[0, 0, side * brow]}
                color={BROW}
              />
            </group>
          </group>
        ))}
        <Hat livery={livery} />
      </group>
    </group>
  );
}
