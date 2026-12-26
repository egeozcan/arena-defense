import { Group, Mesh, type Material } from 'three';
import type { VehicleKind } from '../sim/data';
import { FLEET_ORDER } from './crowd';
import { vehicleBounds } from './vehicle-bounds';
import type { ToyParts } from './toy-fleet';

/** The same articulated model supplies the draw calls and this frame's contact bounds. */
export function toyRig(kind: VehicleKind, parts: ToyParts, material: Material, held = false) {
  const chassis = new Group(),
    upper = new Group(),
    tool = new Group(),
    reel = new Group(),
    load = new Group();
  const solid = (parent: Group, geometry: ToyParts['base']) => {
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = !held;
    mesh.receiveShadow = true;
    mesh.renderOrder = FLEET_ORDER;
    parent.add(mesh);
    return mesh;
  };
  solid(chassis, parts.base);
  const wheels = parts.wheel
    ? [-1, 1].map((side) => {
        const mesh = solid(chassis, parts.wheel!);
        mesh.position.set(side * parts.axle.x, parts.axle.y, parts.axle.z);
        return mesh;
      })
    : [];
  chassis.add(upper);
  upper.position.set(...parts.upperAt);
  if (parts.upper) solid(upper, parts.upper);
  upper.add(tool);
  tool.position.set(...parts.toolAt);
  tool.scale.set(...parts.toolScale);
  if (parts.tool) solid(tool, parts.tool);
  if (parts.reel) {
    (kind === 'harvester' || kind === 'blower' ? tool : chassis).add(reel);
    reel.position.set(...parts.reelAt);
    solid(reel, parts.reel);
  }
  if (parts.load) {
    tool.add(load);
    load.position.set(...parts.loadAt);
    solid(load, parts.load);
  }

  return { chassis, upper, tool, reel, load, wheels, ...vehicleBounds(kind, chassis, tool) };
}
