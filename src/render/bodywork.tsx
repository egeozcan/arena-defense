import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { type Group } from 'three';
import type { SimVehicle } from '../sim/engine';
import { Coat, type Vec } from './vehicle-parts';
import type { Finish } from './vehicle-paint';
import { arch, ball, hull, roundness, turned, type Cut } from './vehicle-shapes';

/**
 * The large panels of a body. Bolts and brackets are boxes and rods, but what gives a machine its
 * silhouette is pressed: it bulges, tapers and follows the wheels.
 */
export function Hull({
  cuts,
  end,
  color,
  finish,
  position,
  rotation,
}: {
  cuts: Cut[];
  end?: number;
  color: string;
  finish?: Finish;
  position?: Vec;
  rotation?: Vec;
}) {
  return (
    <mesh
      geometry={hull(cuts, end)}
      position={position}
      rotation={rotation}
      castShadow
      receiveShadow
    >
      <Coat color={color} finish={finish} />
    </mesh>
  );
}

export function Arch({
  r,
  thick = 0.07,
  wide,
  from,
  to,
  crown,
  color,
  position,
}: {
  r: number;
  thick?: number;
  wide: number;
  from: number;
  to: number;
  crown?: number;
  color: string;
  position?: Vec;
}) {
  return (
    <mesh
      geometry={arch(r, thick, wide, from, to, crown)}
      position={position}
      castShadow
      receiveShadow
    >
      <Coat color={color} />
    </mesh>
  );
}

export function Ball({
  at = [0, 0, 0],
  size,
  turn,
  color,
  finish,
  glow = 0,
}: {
  at?: Vec;
  size: Vec;
  turn?: Vec;
  color: string;
  finish?: Finish;
  /** How much it shines by itself, for what sits in the shade but should be seen. */
  glow?: number;
}) {
  return (
    <mesh geometry={ball()} position={at} scale={size} rotation={turn} castShadow receiveShadow>
      {glow ? (
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={glow}
          roughness={0.35}
        />
      ) : (
        <Coat color={color} finish={finish} />
      )}
    </mesh>
  );
}

/** The bezel of a round lamp that looks along +z. The lens belongs to whoever lights it. */
export function Bezel({ r, color, rim = '#d6dfe2' }: { r: number; color: string; rim?: string }) {
  const sides = roundness(r);
  return (
    <group rotation={[Math.PI / 2, 0, 0]}>
      <mesh
        geometry={turned(r * 1.16, r * 0.78, r * 1.1, sides, 0.02)}
        position={[0, -r * 0.55, 0]}
      >
        <Coat color={color} />
      </mesh>
      <mesh
        geometry={turned(r * 1.13, r * 1.2, r * 0.22, sides, 0.014)}
        position={[0, r * 0.06, 0]}
      >
        <Coat color={rim} />
      </mesh>
      <mesh
        geometry={turned(r * 0.98, r * 0.98, r * 0.1, sides, 0.004)}
        position={[0, r * 0.14, 0]}
      >
        <Coat color="#1a2730" />
      </mesh>
    </group>
  );
}

const DOWN = '#ffd21f',
  BILL = '#ff7a1c',
  NIGHT = '#15202a',
  /** The roof keeps the sun off. */
  LIT = 0.42;

/**
 * Who drives: a rubber duck in a helmet of the livery, as on the dashboard. It sits at the origin,
 * looks along +z, is as tall as a cab, and looks into the bend.
 */
export function Driver({ livery, vehicle }: { livery: string; vehicle?: SimVehicle }) {
  const head = useRef<Group>(null);
  useFrame(({ clock, frameloop }) => {
    if (!head.current) return;
    const idle = frameloop === 'demand' ? 0 : clock.elapsedTime + (vehicle?.id ?? 0) * 1.7;
    const steer = vehicle?.steer ?? Math.sin(idle * 0.7) * Math.max(0, Math.sin(idle * 0.31)) * 0.6;
    head.current.rotation.set(Math.sin(idle * 1.3) * 0.03, steer * 0.8, steer * -0.12);
  });
  return (
    <group>
      <Ball at={[0, 0.14, -0.03]} size={[0.235, 0.21, 0.24]} color={DOWN} glow={LIT} />
      <Ball
        at={[0, 0.24, -0.2]}
        size={[0.1, 0.07, 0.14]}
        turn={[0.7, 0, 0]}
        color={DOWN}
        glow={LIT}
      />
      {/* A scarf, and wings on the wheel. */}
      <Ball at={[0, 0.285, 0]} size={[0.15, 0.05, 0.145]} color="#d8402f" glow={LIT} />
      {[-1, 1].map((side) => (
        <Ball
          key={side}
          at={[side * 0.205, 0.17, 0.12]}
          size={[0.062, 0.1, 0.2]}
          turn={[-0.42, -side * 0.42, 0]}
          color="#ffbf12"
          glow={LIT}
        />
      ))}
      <group ref={head} position={[0, 0.33, 0]} userData={{ dynamic: true }}>
        <Ball at={[0, 0.115, 0.01]} size={[0.178, 0.165, 0.172]} color={DOWN} glow={LIT} />
        <Ball
          at={[0, 0.075, 0.185]}
          size={[0.094, 0.026, 0.092]}
          turn={[-0.12, 0, 0]}
          color={BILL}
        />
        <Ball
          at={[0, 0.045, 0.165]}
          size={[0.074, 0.019, 0.07]}
          turn={[0.1, 0, 0]}
          color="#e25c10"
        />
        {[-1, 1].map((side) => (
          <group key={side} position={[side * 0.073, 0.135, 0.142]} rotation={[0, side * 0.4, 0]}>
            <Ball size={[0.042, 0.054, 0.028]} color="#fffaf0" glow={LIT} />
            <Ball at={[-side * 0.008, -0.004, 0.018]} size={[0.024, 0.034, 0.017]} color={NIGHT} />
            <Ball at={[-side * 0.014, 0.012, 0.033]} size={[0.008, 0.01, 0.005]} color="#ffffff" />
          </group>
        ))}
        {/* Helmet with a peak and a stripe. */}
        <mesh
          geometry={hull(
            [
              { z: -0.19, y: 0.02, w: 0.24, h: 0.13, r: 0.06, crown: 0.02 },
              { z: -0.1, y: 0.045, w: 0.38, h: 0.17, r: 0.085, crown: 0.04 },
              { z: 0.06, y: 0.05, w: 0.38, h: 0.18, r: 0.09, crown: 0.045 },
              { z: 0.17, y: 0.02, w: 0.27, h: 0.11, r: 0.05, crown: 0.02 },
            ],
            0.04,
          )}
          position={[0, 0.2, 0]}
          castShadow
        >
          <Coat color={livery} />
        </mesh>
        <mesh
          geometry={hull(
            [
              { z: 0.1, w: 0.34, h: 0.034, r: 0.016 },
              { z: 0.27, y: -0.018, w: 0.22, h: 0.026, r: 0.012 },
            ],
            0.012,
          )}
          position={[0, 0.205, 0]}
        >
          <Coat color={livery} />
        </mesh>
        <Ball at={[0, 0.258, -0.005]} size={[0.034, 0.092, 0.188]} color="#fff1cb" />
        {[-1, 1].map((side) => (
          <mesh
            key={side}
            geometry={turned(0.052, 0.058, 0.05, 20, 0.012)}
            position={[side * 0.19, 0.13, -0.01]}
            rotation={[0, 0, -side * (Math.PI / 2)]}
          >
            <Coat color={NIGHT} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
