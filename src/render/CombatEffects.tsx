import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, Color, InstancedMesh, Object3D, Vector3 } from 'three';
import { drawStreams } from './streams';
import { sample } from '../sim/projectiles';
import type { SimView } from '../ui/sim-client';

const forward = new Vector3(0, 0, 1);
const debrisColor = {
  baler: '#edbd4c',
  mixer: '#acb5ae',
  sprayer: '#56f4dc',
  blower: '#baf6ff',
  harvester: '#e4c577',
  excavator: '#bc9259',
  crane: '#8fc5d6',
  bulldozer: '#dca15b',
};

export function CombatEffects({ sim }: { sim: SimView }) {
  const drops = useRef<InstancedMesh>(null),
    flecks = useRef<InstancedMesh>(null),
    rings = useRef<InstancedMesh>(null),
    dust = useRef<InstancedMesh>(null),
    sparks = useRef<InstancedMesh>(null),
    glows = useRef<InstancedMesh>(null);
  const obj = useMemo(() => new Object3D(), []),
    color = useMemo(() => new Color(), []),
    offset = useMemo(() => new Vector3(), []);
  useFrame(({ camera }) => {
    if (
      !flecks.current ||
      !drops.current ||
      !rings.current ||
      !dust.current ||
      !sparks.current ||
      !glows.current
    )
      return;
    let d = 0,
      f = 0,
      r = 0,
      p = 0,
      s = 0,
      g = 0;
    const ring = (
      x: number,
      y: number,
      z: number,
      size: number,
      hue: string,
      billboard = false,
    ) => {
      if (r >= 400 || size <= 0) return;
      obj.position.set(x, y, z);
      obj.scale.setScalar(size);
      if (billboard) obj.quaternion.copy(camera.quaternion);
      else obj.rotation.set(-Math.PI / 2, 0, 0);
      obj.updateMatrix();
      rings.current!.setMatrixAt(r, obj.matrix);
      color.set(hue);
      rings.current!.setColorAt(r++, color);
    };
    const glow = (x: number, y: number, z: number, size: number, hue: string) => {
      if (g >= 300 || size <= 0) return;
      obj.position.set(x, y, z);
      obj.scale.setScalar(size);
      obj.quaternion.copy(camera.quaternion);
      obj.updateMatrix();
      glows.current!.setMatrixAt(g, obj.matrix);
      color.set(hue);
      glows.current!.setColorAt(g++, color);
    };
    const burst = (
      x: number,
      y: number,
      z: number,
      age: number,
      hue: string,
      seed: number,
      power = 1,
    ) => {
      if (age < 0 || age > 0.48) return;
      const fade = Math.pow(1 - age / 0.48, 1.5);
      for (let i = 0; i < 12 && s < 1800; i++) {
        const angle = (i * Math.PI) / 6 + seed * 0.71;
        const radius = (0.15 + age * (4.5 + (i % 3))) * power;
        offset
          .set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0)
          .applyQuaternion(camera.quaternion);
        obj.position.set(x + offset.x, y + offset.y, z + offset.z);
        obj.quaternion.copy(camera.quaternion);
        obj.rotateZ(angle);
        obj.scale.set((0.25 + age * 1.6) * fade * power, fade * power, 1);
        obj.updateMatrix();
        sparks.current!.setMatrixAt(s, obj.matrix);
        color.set(i % 3 === 0 ? '#fffce1' : hue);
        sparks.current!.setColorAt(s++, color);
      }
    };
    const now = sim.effectTick;
    // The local Z axis is the long axis for both a water jet and a straw sliver.
    const particle = (
      x: number,
      y: number,
      z: number,
      dx: number,
      dy: number,
      dz: number,
      width: number,
      length: number,
      hue: string,
      solid = false,
    ) => {
      if (width <= 0 || (solid ? f >= 1200 : d >= 900)) return;
      obj.position.set(x, Math.max(0.055, y), z);
      offset.set(dx, dy, dz).normalize();
      obj.quaternion.setFromUnitVectors(forward, offset);
      obj.scale.set(width, width, length);
      obj.updateMatrix();
      color.set(hue);
      if (solid) {
        flecks.current!.setMatrixAt(f, obj.matrix);
        flecks.current!.setColorAt(f++, color);
      } else {
        drops.current!.setMatrixAt(d, obj.matrix);
        drops.current!.setColorAt(d++, color);
      }
    };
    for (const shot of sim.shots) {
      if (shot.kind !== 'baler') continue;
      for (let i = 0; i < 7; i++) {
        const t = (sim.flightTick - shot.tick - i * 0.68) / shot.ticks;
        if (t <= 0 || t > 1) continue;
        const [x, y, z] = sample(shot, t);
        const angle = shot.tick + i * 2.4 + t * 8;
        const dx = Math.sin(angle),
          dz = Math.cos(angle);
        particle(
          x + dx * shot.radius,
          y + dz * 0.27 - i * i * 0.012,
          z + dz * shot.radius,
          dx,
          0.5,
          dz,
          0.045 - i * 0.004,
          0.22,
          '#ffdb76',
          true,
        );
      }
    }
    for (let index = sim.attacks.length - 1; index >= 0; index--) {
      const hit = sim.attacks[index];
      const age = (now - hit.tick) / 60;
      if (age < 0 || age > 0.4) continue;
      const [x, y, z] = hit.from;
      const fade = 1 - age / 0.4;
      if (hit.kind === 'sprayer' || hit.kind === 'blower') {
        const vehicle = sim.vehicles.find((v) => v.id === hit.vehicleId);
        if (vehicle) drawStreams(hit, vehicle, sim.winds, age, particle);
        continue;
      }
      if (hit.kind === 'mixer' && hit.ability) {
        for (let i = 0; i < 14; i++) {
          const a = i * 2.4,
            r = (0.2 + age * 7) * (0.8 + (i % 3) * 0.1);
          particle(
            x + Math.cos(a) * r,
            hit.to[1] + (i % 4) * 0.62 - age * 2,
            z + Math.sin(a) * r,
            0,
            1,
            0,
            0.14 * fade,
            0.25 * fade,
            '#c7caba',
            true,
          );
        }
        continue;
      }
      if (hit.kind === 'baler' || hit.kind === 'mixer') {
        const hay = hit.kind === 'baler';
        for (let i = 0; i < 10; i++) {
          const a = hit.angle + Math.sin(i * 2.4 + hit.tick) * 1.25;
          const speed = 1.3 + (i % 4);
          const dx = Math.sin(a) * speed,
            dz = Math.cos(a) * speed,
            dy = Math.cos(i * 3.4) * 1.9;
          particle(
            x + dx * age,
            y + dy * age - 6 * age * age,
            z + dz * age,
            dx,
            dy - 12 * age,
            dz,
            (hay ? 0.055 : 0.11) * fade,
            (hay ? 0.32 : 0.15) * fade,
            hay ? '#ffda75' : '#d6d6c9',
            true,
          );
        }
      }
    }
    for (let index = sim.impacts.length - 1; index >= 0; index--) {
      const hit = sim.impacts[index];
      const age = (now - hit.tick) / 60;
      if (age < 0 || age >= 0.48) continue;
      const [x, y, z] = hit.at;
      const [dx, dy, dz] = hit.direction;
      const fade = 1 - age / 0.48;
      const armor = hit.material === 'armor';
      const endpoint = !armor && hit.material !== 'rubber';
      const wet = hit.kind === 'mixer' || hit.kind === 'sprayer';
      const heavy = hit.kind === 'bulldozer' || hit.kind === 'excavator';
      const hue = armor ? '#deedff' : debrisColor[hit.kind];
      const crumble = hit.material === 'crumble';
      const count = crumble ? 7 : endpoint ? (hit.radius ? 24 : 13) : hit.popped ? 4 : 8;
      const power = crumble ? 0.42 : endpoint ? Math.max(1, hit.radius) : heavy ? 1.2 : 0.85;
      const direction = endpoint && hit.material !== 'range' && !crumble ? -1 : 1;
      for (let i = 0; i < count && f < 1200; i++) {
        const a = i * 2.4 + hit.tick * 0.35 + hit.vehicleId;
        const speed = (2 + (i % 4)) * power;
        const vx = (Math.sin(a) + dx * direction * 0.65) * speed;
        const vz = (Math.cos(a) + dz * direction * 0.65) * speed;
        const vy = (0.45 + 0.75 * Math.cos(i * 4.1) + dy * direction * 0.4) * speed;
        const t = age * (1 - age * 0.75);
        const width = (armor ? 0.075 : wet ? 0.12 : 0.062) * fade;
        particle(
          x + vx * t,
          y + vy * t - age * age * 7,
          z + vz * t,
          vx,
          vy - age * 14,
          vz,
          width,
          (wet ? 0.19 : 0.34) * fade,
          i % 4 === 0 ? (armor ? '#ffba3a' : '#fff3cd') : hue,
          armor || !wet || crumble,
        );
      }
      if (armor) glow(x, y, z, Math.max(0, 1 - age * 9) * 0.82, '#ffe389');
      if (endpoint && hit.radius && hit.kind === 'baler')
        burst(x, y, z, age, '#ffda79', hit.tick, 0.92);
      if ((heavy || (endpoint && wet && !crumble)) && y < 1.6) {
        for (let i = 0; i < 7 && p < 220; i++) {
          const a = i * 2.4 + hit.tick;
          const r = (0.2 + age * 3.3) * power;
          obj.position.set(x + Math.sin(a) * r, 0.12 + age * 0.62, z + Math.cos(a) * r);
          obj.scale.set(0.46 * fade, 0.31 * fade, 0.46 * fade);
          obj.updateMatrix();
          dust.current.setMatrixAt(p++, obj.matrix);
        }
      }
    }
    for (const e of sim.events) {
      const age = (now - e.tick) / 60;
      const power =
        (e.kind === 'carrier' ? 1.5 : e.kind === 'armored' ? 1.3 : 1) *
        (e.tick >= sim.rhythm.rushStarted && e.tick < sim.rhythm.rushUntil ? 1.2 : 1);
      burst(e.x, e.y, e.z, age, e.color, e.id, power);
      if (age < 0.5) {
        const fade = 1 - age / 0.5;
        ring(e.x, e.y, e.z, (0.45 + age * 4) * fade * power, '#fff4ba', true);
        if (e.y < 1.2) ring(e.x, 0.08, e.z, (0.4 + age * 5) * fade * power, e.color);
        glow(e.x, e.y, e.z, Math.max(0, 1 - age / 0.2) * 1.15 * power, '#fff2a4');
      }
    }
    for (const v of sim.vehicles) {
      const rushing = sim.rhythm.active(sim.tick);
      if (v.boostUntil > sim.tick || v.activeUntil > sim.tick || rushing) {
        const hue = rushing ? '#ffcf57' : '#80f3ef';
        ring(v.x, 0.09, v.z, 1.35 + Math.sin(sim.tick / 5) * 0.12, hue);
        glow(v.x, 0.4, v.z, rushing ? 1.4 : 1, hue);
      }
      const ignitionAge = (sim.tick - sim.rhythm.rushStarted) / 60;
      if (ignitionAge >= 0 && ignitionAge < 0.8) {
        ring(v.x, 0.1, v.z, (1 + ignitionAge * 7) * (1 - ignitionAge / 0.8), '#ffdf73');
        burst(v.x, 0.5, v.z, ignitionAge, '#ffcf57', v.id, 1.25);
      }
      if (rushing && v.state === 'moving') {
        for (let i = 0; i < 3; i++) {
          const t = (sim.tick / 12 + i / 3) % 1;
          glow(
            v.x - Math.sin(v.angle) * (1 + t * 2),
            0.3,
            v.z - Math.cos(v.angle) * (1 + t * 2),
            (1 - t) * 0.45,
            '#ffbc45',
          );
        }
      }
      const speed = Math.hypot(v.vx, v.vz);
      const churning = Math.max(speed, Math.abs(v.yawRate) * 0.65);
      if (churning < 0.25) continue;
      const forwardX = speed > 0.1 ? v.vx / speed : Math.sin(v.angle);
      const forwardZ = speed > 0.1 ? v.vz / speed : Math.cos(v.angle);
      const power = Math.min(1.4, churning / 6 + Math.abs(v.steer) * 0.25);
      for (let i = 0; i < 8 && p < 220; i++) {
        const t = (sim.tick / 25 + i / 8) % 1,
          back = 0.7 + t * Math.min(3, churning * 0.4);
        obj.position.set(
          v.x - forwardX * back + Math.cos(v.angle) * (i % 2 ? 0.85 : -0.85),
          0.15 + t * 0.3,
          v.z - forwardZ * back - Math.sin(v.angle) * (i % 2 ? 0.85 : -0.85),
        );
        obj.rotation.set(t, i, 0);
        obj.scale.setScalar((0.12 + Math.sin(t * Math.PI) * 0.27) * (1 - t) * power);
        obj.updateMatrix();
        dust.current.setMatrixAt(p++, obj.matrix);
      }
    }
    if (sim.gust.until > sim.tick) {
      offset.set(sim.gust.dx, 0.08, sim.gust.dz).normalize();
      for (let i = 0; i < 60 && d < 900; i++) {
        const t = (sim.tick / 45 + i * 0.13) % 1;
        obj.position.set(
          sim.arena.width / 2 + offset.x * (t - 0.5) * sim.arena.width + ((i % 5) - 2) * 2,
          1 + (i % 4),
          sim.arena.depth / 2 + offset.z * (t - 0.5) * sim.arena.depth + ((i % 6) - 3) * 1.5,
        );
        obj.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), offset);
        obj.scale.set(0.04, 0.85, 0.04);
        obj.updateMatrix();
        drops.current.setMatrixAt(d, obj.matrix);
        color.set('#d6fff4');
        drops.current.setColorAt(d++, color);
      }
    }
    for (const cloud of sim.clouds)
      if (cloud.until > sim.tick) {
        ring(cloud.x, 0.1, cloud.z, 4 + Math.sin(sim.tick / 12) * 0.35, '#a3f78d');
      }
    for (const [mesh, count] of [
      [drops.current, d],
      [flecks.current, f],
      [rings.current, r],
      [dust.current, p],
      [sparks.current, s],
      [glows.current, g],
    ] as const) {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  });
  return (
    <>
      <instancedMesh ref={flecks} args={[undefined, undefined, 1200]} frustumCulled={false}>
        <boxGeometry />
        <meshStandardMaterial roughness={0.65} />
      </instancedMesh>
      <instancedMesh ref={drops} args={[undefined, undefined, 900]} frustumCulled={false}>
        <sphereGeometry args={[1, 6, 4]} />
        <meshBasicMaterial transparent opacity={0.9} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={rings} args={[undefined, undefined, 400]} frustumCulled={false}>
        <ringGeometry args={[0.86, 1, 32]} />
        <meshBasicMaterial transparent opacity={0.8} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={sparks} args={[undefined, undefined, 1800]} frustumCulled={false}>
        <boxGeometry args={[1, 0.1, 0.04]} />
        <meshBasicMaterial transparent opacity={0.95} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={glows} args={[undefined, undefined, 300]} frustumCulled={false}>
        <circleGeometry args={[1, 24]} />
        <meshBasicMaterial
          transparent
          opacity={0.3}
          depthWrite={false}
          blending={AdditiveBlending}
        />
      </instancedMesh>
      <instancedMesh ref={dust} args={[undefined, undefined, 220]} frustumCulled={false}>
        <icosahedronGeometry args={[1, 0]} />
        <meshBasicMaterial color="#dfc49a" transparent opacity={0.32} depthWrite={false} />
      </instancedMesh>
    </>
  );
}
