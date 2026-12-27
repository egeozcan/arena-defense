import { vehicleStats, vehicleTool, type StrategyContext } from '../sim/capabilities';
import type { AirBurst, AttackEvent, SimVehicle } from '../sim/engine';
import { toolExtension } from '../sim/projectiles';

type Drop = (
  x: number,
  y: number,
  z: number,
  dx: number,
  dy: number,
  dz: number,
  width: number,
  length: number,
  color: string,
) => void;

// Cone hits are immediate. Show a pressurized fan already spanning its reach,
// then let the tail break into mist. Each trail stays in launch coordinates.
export function drawStreams(
  hit: AttackEvent,
  vehicle: SimVehicle,
  winds: AirBurst[],
  age: number,
  drop: Drop,
  ctx?: StrategyContext,
) {
  const [x, y, z] = hit.from;
  const stats = vehicleStats(vehicle, ctx);
  const fade = 1 - age / 0.4;
  if (hit.ability) {
    // Downburst pulls the whole surrounding column toward the floor.
    for (let i = 0; i < 56; i++) {
      const a = i * 2.4;
      const r = stats.range * Math.sqrt((i + 0.5) / 56);
      const t = (i * 0.37 + age * 2.5) % 1;
      drop(
        x + Math.cos(a) * r,
        y + (hit.to[1] - y) * t,
        z + Math.sin(a) * r,
        0,
        -1,
        0,
        0.06 * fade,
        0.74 * fade,
        '#cefffa',
      );
    }
    return;
  }
  const [cx, cz] = hit.center;
  const tool = vehicleTool(vehicle, ctx);
  const water = hit.kind === 'sprayer';
  const wind = water
    ? undefined
    : winds.find((w) => w.vehicleId === hit.vehicleId && w.started === hit.tick);
  const hue = water ? (tool.acid ? '#cbff63' : '#58ffe7') : '#d6fffc';
  const heading = hit.heading;
  const full = tool.cone === Math.PI;
  const streams = water && !full ? 5 : 8;
  for (let i = 0; i < streams; i++) {
    const side = (i / (streams - 1)) * 2 - 1;
    const angle = full ? heading + (i / streams) * 2 * Math.PI : hit.angle + side * tool.cone;
    const nozzle = water && !full ? side * 2 * toolExtension(vehicle.upgrades.unique) : 0;
    const sx = x + Math.cos(heading) * nozzle + (full ? Math.sin(angle) * 0.68 : 0);
    const sz = z - Math.sin(heading) * nozzle + (full ? Math.cos(angle) * 0.68 : 0);
    const dx = cx + Math.sin(angle) * stats.range - sx;
    const dz = cz + Math.cos(angle) * stats.range - sz;
    const dy = Math.min(stats.max, hit.to[1] + side * 0.5) - y;
    for (let j = 0; j < 7; j++) {
      const t = (j / 7 + age * 2.9 + i * 0.17) % 1;
      if (t < Math.max(0, age - 0.15) * 4) continue;
      const phi = i * 2.4 + t * 5 + age * 9;
      const swirl = water ? 0.14 * t : 0.32 + t * 0.48;
      const offset = Math.sin(phi) * swirl;
      let px = sx + dx * t + Math.cos(angle) * offset,
        pz = sz + dz * t - Math.sin(angle) * offset;
      const py =
        y + dy * t + Math.cos(phi) * swirl + (water ? t * (1 - t) * 0.82 - age * age * 4 : 0);
      let vx = dx,
        vz = dz;
      if (wind) {
        const gather = wind.vortex && age < 0.2;
        const tx = gather ? cx + Math.sin(wind.angle) * wind.range * 0.65 : wind.rallyX;
        const tz = gather ? cz + Math.cos(wind.angle) * wind.range * 0.65 : wind.rallyZ;
        const pull = (gather ? 0.85 : 0.38) * t * t;
        vx += (tx - px) * pull;
        vz += (tz - pz) * pull;
        px += (tx - px) * pull;
        pz += (tz - pz) * pull;
      }
      drop(
        px,
        py,
        pz,
        vx,
        dy + (water ? (1 - 2 * t) * 0.82 : 0),
        vz,
        (water ? 0.06 + 0.06 * t : 0.044) * fade,
        (water ? 0.43 - 0.36 * t : 0.44) * fade,
        j % 3 === 0 ? '#f5fff7' : hue,
      );
    }
  }
}
