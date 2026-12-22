/** One piece of paper in the air. Positions are in screen heights, time in seconds. */
export interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Seconds after the bang. */
  wait: number;
  size: number;
  long: number;
  spin: number;
  turn: number;
  sway: number;
  color: number;
  streamer: boolean;
}

/** The same bang every time, thrown from both lower corners towards the middle. */
export function confettiPieces(count: number, aspect: number): Piece[] {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: count }, (_, i) => {
    const left = i % 2 === 0;
    const power = 1.7 + random() * 2.1;
    const angle = (0.24 + random() * 0.24) * Math.PI;
    return {
      x: left ? -0.02 : aspect + 0.02,
      y: 0.86 + random() * 0.08,
      vx: Math.cos(angle) * power * (left ? 1 : -1) * aspect * 0.62,
      vy: -Math.sin(angle) * power * 1.15,
      wait: random() * 0.12,
      size: 0.011 + random() * 0.009,
      long: 1.2 + random() * 0.9,
      spin: (random() - 0.5) * 9,
      turn: 5 + random() * 8,
      sway: random() * Math.PI * 2,
      color: Math.floor(random() * 6),
      streamer: i % 11 === 5,
    };
  });
}

const DRAG = 2.6;
/** Terminal speed of falling paper, in screen heights per second. */
const FALL = 0.24;

/** Where a piece is after `time` seconds: thrown hard, braked by the air, then fluttering down. */
export function confettiAt(p: Piece, time: number) {
  const t = Math.max(0, time - p.wait);
  const push = (1 - Math.exp(-DRAG * t)) / DRAG;
  const calmDown = 1 - Math.exp(-DRAG * t);
  return {
    t,
    x: p.x + p.vx * push + Math.sin(p.sway + t * 3.1) * 0.022 * calmDown,
    y: p.y + (p.vy - FALL) * push + FALL * t,
    angle: p.sway + p.spin * t * 0.5,
    /** -1 to 1. The sign tells which side of the paper faces the player. */
    flip: Math.cos(p.sway + p.turn * t),
  };
}
