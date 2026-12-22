import { Vector3 } from 'three';
import type { SimVehicle } from '../sim/engine';
import { angleDifference } from '../sim/vehicle-motion';
import type { DriverInput } from '../sim/vehicle-pilot';

/** A critically damped follower. */
class Spring {
  value = 0;
  private speed = 0;
  constructor(private readonly stiffness: number) {}
  step(goal: number, dt: number) {
    const w = this.stiffness,
      gap = this.value - goal,
      push = (this.speed + w * gap) * dt,
      fade = Math.exp(-w * dt);
    this.speed = (this.speed - w * push) * fade;
    this.value = goal + (gap + push) * fade;
    return this.value;
  }
  reset() {
    this.value = this.speed = 0;
  }
}
const clamp = (v: number, limit: number) => Math.max(-limit, Math.min(limit, v));

/**
 * What the driver's body feels, shared by the camera, the cab around it and the effects.
 * Weight shows mostly in the cab moving against the eye. The view itself turns by less
 * than a degree, so the aiming mark keeps pointing where the simulation aims.
 */
export class DriverRig {
  /** Head against seat, in metres and radians. */
  readonly surge = new Spring(9);
  readonly lean = new Spring(7);
  readonly nod = new Spring(8);
  heave = 0;
  /** The cab swings after the view when it turns to aim. */
  trail = 0;
  yaw = 0;
  pitch = 0;
  /** Set by the cab each frame, in arena coordinates: where the tool lets go of things. */
  readonly muzzle = new Vector3();
  readonly eye = new Vector3();
  readonly look = new Vector3(0, 0, 1);
  /** How far the trigger is down, eased. */
  trigger = 0;
  private settled = false;

  step(v: SimVehicle, input: DriverInput, alpha: number, delta: number, calm: boolean) {
    const dt = Math.min(delta, 0.05);
    const turn = angleDifference(input.yaw, this.yaw);
    this.yaw = input.yaw;
    this.pitch = input.pitch;
    this.trigger += ((input.fire ? 1 : 0) - this.trigger) * (1 - Math.exp(-dt * 16));
    if (calm || !this.settled) {
      for (const spring of [this.surge, this.lean, this.nod]) spring.reset();
      this.heave = this.trail = 0;
      this.settled = true;
      return;
    }
    const travel = v.ptravel + (v.travel - v.ptravel) * alpha,
      pace = Math.abs(v.speed);
    this.surge.step(clamp(v.acceleration * -0.0075, 0.05), dt);
    this.nod.step(clamp(v.acceleration * 0.0016, 0.011), dt);
    this.lean.step(clamp(v.yawRate * pace * -0.0034, 0.03), dt);
    // Two uneven beats, so that the road never feels like a machine.
    this.heave =
      Math.sin(travel * 5) * Math.min(0.014, pace * 0.0018) +
      Math.sin(travel * 8.3 + 1) * Math.min(0.006, pace * 0.0008);
    this.trail = clamp((this.trail + turn) * Math.exp(-dt * 14), 0.07);
  }
}
