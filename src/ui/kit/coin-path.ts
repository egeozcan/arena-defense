/** How coins travel. Pure, so the arcs can be tested without a screen. */

/** More money is more coins, up to a dozen. */
export function coinCount(amount: number) {
  return Math.max(3, Math.min(12, Math.round(Math.log2(Math.max(1, amount)))));
}

/** Splits an amount into whole parts that add up to it exactly. */
export function shares(amount: number, parts: number) {
  return Array.from(
    { length: parts },
    (_, i) => Math.floor((amount * (i + 1)) / parts) - Math.floor((amount * i) / parts),
  );
}

export interface CoinStep {
  x: number;
  y: number;
  /** Direction of travel in radians, without jumps between steps. */
  angle: number;
  /** Pixels covered since the step before. */
  speed: number;
}

/**
 * One coin of a burst, in equal time steps: it jumps out of the source, hangs for a moment and
 * then falls towards the target, faster and faster.
 */
export function coinPath(
  from: { x: number; y: number },
  to: { x: number; y: number },
  coin: number,
  coins: number,
  /** Pixels per rem. */
  rem = 16,
  steps = 18,
): CoinStep[] {
  // The golden angle spreads any number of coins evenly without a pattern.
  const spread = ((coin * 0.618034) % 1) * 2 - 1;
  const reach = Math.hypot(to.x - from.x, to.y - from.y);
  const hop = rem * (5 + (coin % 3) * 1.4);
  const out = { x: from.x + spread * rem * 7, y: from.y - hop };
  if (out.y < rem * 2) {
    // No room above, as under the cash plate: fan out towards the target instead.
    const [x, y] = [(to.x - from.x) / (reach || 1), (to.y - from.y) / (reach || 1)];
    out.x = from.x + (x * hop - y * spread * rem * 5) * 1.4;
    out.y = Math.max(rem * 2, from.y + (y * hop + x * spread * rem * 5) * 1.4);
  }
  const side = coins > 1 ? spread : 0;
  const pull = {
    x: to.x + (from.x - to.x) * 0.3 + side * reach * 0.1,
    y: to.y + (from.y - to.y) * 0.3 - reach * 0.16,
  };
  const path: CoinStep[] = [];
  for (let i = 0; i <= steps; i++) {
    const time = i / steps;
    // Quick out, slow at the top, quick in.
    const t =
      time < 0.4 ? 0.36 * (1 - (1 - time / 0.4) ** 2) : 0.36 + 0.64 * ((time - 0.4) / 0.6) ** 1.9;
    const u = 1 - t;
    const mix = (a: number, b: number, c: number, d: number) =>
      u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
    const x = mix(from.x, out.x, pull.x, to.x),
      y = mix(from.y, out.y, pull.y, to.y);
    const last = path.at(-1);
    let angle = last ? Math.atan2(y - last.y, x - last.x) : -Math.PI / 2;
    if (last) while (angle - last.angle > Math.PI) angle -= Math.PI * 2;
    if (last) while (angle - last.angle < -Math.PI) angle += Math.PI * 2;
    path.push({ x, y, angle, speed: last ? Math.hypot(x - last.x, y - last.y) : 0 });
  }
  return path;
}
