import { CanvasTexture, SRGBColorSpace } from 'three';
import { Random } from '../sim/data';

/** Where the left and the right wheels of something run that follows a curve. */
export function wheelLines(path: number[], gauge: number) {
  const [x0, z0, x1, z1, x2, z2, x3, z3] = path;
  const steps = 48;
  return [-gauge / 2, gauge / 2].map((side) => {
    const points: [number, number][] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps,
        u = 1 - t;
      const x = u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3;
      const z = u * u * u * z0 + 3 * u * u * t * z1 + 3 * u * t * t * z2 + t * t * t * z3;
      let dx = 3 * u * u * (x1 - x0) + 6 * u * t * (x2 - x1) + 3 * t * t * (x3 - x2);
      let dz = 3 * u * u * (z1 - z0) + 6 * u * t * (z2 - z1) + 3 * t * t * (z3 - z2);
      const length = Math.hypot(dx, dz) || 1;
      dx /= length;
      dz /= length;
      points.push([x - dz * side, z + dx * side]);
    }
    return points;
  });
}

/** A canvas measured in metres, with the handful of marks a painted floor is made of. */
export class Painter {
  readonly canvas = document.createElement('canvas');
  readonly ctx: CanvasRenderingContext2D;
  readonly rng: Random;
  /** How high the ground lies: whatever presses into the painting also shapes it. */
  relief: Relief | null = null;

  constructor(
    readonly width: number,
    readonly depth: number,
    readonly scale: number,
    seed: number,
    /** World position of the canvas corner. */
    readonly left = 0,
    readonly top = 0,
  ) {
    this.canvas.width = Math.round(width * scale);
    this.canvas.height = Math.round(depth * scale);
    this.ctx = this.canvas.getContext('2d')!;
    this.ctx.scale(scale, scale);
    this.ctx.translate(-left, -top);
    this.ctx.lineCap = this.ctx.lineJoin = 'round';
    this.rng = new Random(seed);
  }

  between(low: number, high: number) {
    return low + this.rng.next() * (high - low);
  }

  pick<T>(from: readonly T[]) {
    return from[Math.floor(this.rng.next() * from.length)];
  }

  fill(color: string) {
    this.rect(this.left, this.top, this.width, this.depth, color);
  }

  rect(x: number, z: number, w: number, d: number, color: string, alpha = 1) {
    this.ctx.globalAlpha = alpha;
    this.ctx.fillStyle = color;
    this.ctx.fillRect(x, z, w, d);
    this.ctx.globalAlpha = 1;
  }

  /** A soft round stain. `rgb` is "r,g,b". */
  stain(x: number, z: number, rx: number, rz: number, rgb: string, alpha: number, turn = 0) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x, z);
    ctx.rotate(turn);
    ctx.scale(rx, rz);
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, `rgba(${rgb},${alpha})`);
    gradient.addColorStop(0.55, `rgba(${rgb},${alpha * 0.62})`);
    gradient.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = gradient;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  line(points: [number, number][], color: string, width: number, alpha = 1, dash: number[] = []) {
    const { ctx } = this;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.beginPath();
    points.forEach(([x, z], i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z)));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  /** An uneven round outline, left as the current path. */
  blob(x: number, z: number, rx: number, rz: number, rough = 0.18, steps = 18, square = 3) {
    const { ctx } = this;
    const radii = Array.from({ length: steps }, () => 1 - rough / 2 + this.rng.next() * rough);
    const at = (i: number): [number, number] => {
      const angle = ((i % steps) / steps) * Math.PI * 2;
      // Between a circle and a box, so a patch can fill the rectangle it stands for.
      const c = Math.cos(angle),
        s = Math.sin(angle);
      const reach = (Math.abs(c) ** square + Math.abs(s) ** square) ** (-1 / square);
      const r = radii[i % steps] * reach;
      return [x + c * r * rx, z + s * r * rz];
    };
    ctx.beginPath();
    const middle = (i: number): [number, number] => {
      const [a, b] = [at(i), at(i + 1)];
      return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    };
    ctx.moveTo(...middle(0));
    for (let i = 1; i <= steps; i++) ctx.quadraticCurveTo(...at(i), ...middle(i));
    ctx.closePath();
  }

  /** Two tyre prints side by side along a curve, with a worn tread. */
  tracks(
    path: [number, number, number, number, number, number, number, number],
    color: string,
    alpha: number,
    /** `press`: how much of it goes into the ground, which is little where that is hard. */
    { gauge = 1.6, width = 0.34, tread = true, press = 1 } = {},
  ) {
    const { ctx } = this;
    for (const line of wheelLines(path, gauge)) {
      ctx.lineCap = 'butt';
      // No wheel presses evenly: the print comes and goes, and runs out at both ends.
      const step = 4,
        phase = this.rng.next() * 9;
      for (let i = 0; i + 1 < line.length; i += step) {
        const t = i / (line.length - 1),
          ends = Math.min(1, t * 7 + 0.25, (1 - t) * 7),
          firm = 0.62 + 0.38 * Math.sin(i * 0.31 + phase) * Math.sin(i * 0.13 + phase * 2);
        const bit = line.slice(i, i + step + 1),
          much = alpha * ends * firm;
        this.line(bit, color, width, much * 0.55);
        if (tread) this.lugs(bit, color, width, much);
      }
      ctx.lineCap = 'round';
      if (press) this.relief?.rut(line, width, alpha * press, tread);
    }
  }

  /** The print of a tractor tyre: slanting bars that take turns left and right of the middle. */
  lugs(line: [number, number][], color: string, width: number, alpha: number) {
    const { ctx } = this,
      gap = width * 0.56;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width * 0.2;
    ctx.beginPath();
    let along = 0;
    for (let i = 1; i < line.length; i++) {
      const [x0, z0] = line[i - 1],
        [x1, z1] = line[i];
      const long = Math.hypot(x1 - x0, z1 - z0) || 1,
        ux = (x1 - x0) / long,
        uz = (z1 - z0) / long;
      for (; along < long; along += gap / 2) {
        const side = Math.round(along / (gap / 2)) % 2 ? 1 : -1,
          x = x0 + ux * along,
          z = z0 + uz * along,
          out = side * width * 0.5,
          back = width * 0.36;
        ctx.moveTo(x - uz * out * 0.06, z + ux * out * 0.06);
        ctx.lineTo(x - uz * out - ux * back, z + ux * out - uz * back);
      }
      along -= long;
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /** Shade that hugs the foot of a solid block standing on the floor. */
  foot(x: number, z: number, w: number, d: number, reach: number, alpha: number, rgb = '38,24,16') {
    const { ctx, scale } = this;
    // Only the blurred shadow of a rectangle far outside the canvas lands on it.
    const away = this.canvas.width * 2;
    ctx.save();
    ctx.shadowColor = `rgba(${rgb},${alpha})`;
    ctx.shadowBlur = reach * scale;
    ctx.shadowOffsetX = away;
    ctx.fillStyle = '#000';
    ctx.fillRect(x - w / 2 - away / scale, z - d / 2, w, d);
    ctx.restore();
  }

  text(value: string, x: number, z: number, size: number, color: string, alpha: number, turn = 0) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x, z);
    ctx.rotate(turn);
    ctx.globalAlpha = alpha;
    ctx.font = `900 100px 'Arial Black', Impact, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.scale(size / 100, size / 100);
    ctx.fillText(value, 0, 0);
    ctx.restore();
  }

  /** Scuffs of the ground colour over fresh paint, so that marks look walked on. */
  wear(x: number, z: number, w: number, d: number, color: string, count: number, alpha = 0.5) {
    for (let i = 0; i < count; i++) {
      const px = x + this.rng.next() * w,
        pz = z + this.rng.next() * d,
        size = this.between(0.05, 0.34);
      this.ctx.globalAlpha = this.rng.next() * alpha;
      this.ctx.fillStyle = color;
      this.ctx.beginPath();
      this.ctx.ellipse(px, pz, size, size * this.between(0.3, 0.8), this.between(0, 3), 0, 7);
      this.ctx.fill();
    }
    this.ctx.globalAlpha = 1;
  }

  speckle(colors: string[], count: number, low: number, high: number, alpha: number) {
    for (let i = 0; i < count; i++) {
      const size = this.between(low, high);
      this.rect(
        this.left + this.rng.next() * this.width,
        this.top + this.rng.next() * this.depth,
        size,
        size * 0.7,
        this.pick(colors),
        alpha,
      );
    }
  }

  texture() {
    const texture = new CanvasTexture(this.canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }
}

/**
 * The height of a painted ground, drawn along with it. Red is the height, half way up where it is
 * level; green are cracks, which stay sharp however close one comes; blue is tarmac.
 */
export class Relief extends Painter {
  constructor(width: number, depth: number, scale: number, seed: number) {
    super(width, depth, scale, seed);
    this.fill('#800000');
  }

  private within(mode: GlobalCompositeOperation, draw: () => void) {
    this.ctx.globalCompositeOperation = mode;
    draw();
    this.ctx.globalCompositeOperation = 'source-over';
  }
  /** Whatever is drawn in #00ffff sinks in, by as much as it covers. */
  sink(draw: () => void) {
    this.within('multiply', draw);
  }
  /** Whatever is drawn in red, green or blue is added to height, cracks or tarmac. */
  add(draw: () => void) {
    this.within('lighter', draw);
  }

  /** A wheel presses the ground down and pushes some of it up at both sides. */
  rut(line: [number, number][], width: number, weight: number, tread: boolean) {
    // It runs out at both ends: nothing that rolls sets down and lifts off at once.
    const fade = Math.min(7, line.length >> 2);
    this.groove(line.slice(fade, line.length - fade), width, weight, tread);
    for (let i = 0; i < fade; i++) {
      const thin = weight * ((i + 0.5) / fade),
        end = line.length - 1 - i;
      this.groove(line.slice(i, i + 2), width, thin, tread);
      this.groove(line.slice(end - 1, end + 1), width, thin, tread);
    }
  }
  private groove(line: [number, number][], width: number, weight: number, tread: boolean) {
    this.ctx.lineCap = 'butt';
    this.add(() => {
      for (const [grow, alpha] of [
        [2.5, 0.12],
        [1.9, 0.22],
        [1.5, 0.24],
      ])
        this.line(line, '#ff0000', width * grow, Math.min(0.3, weight * alpha));
    });
    this.sink(() => {
      for (const [grow, alpha] of [
        [1.15, 0.7],
        [0.85, 0.8],
      ])
        this.line(line, '#00ffff', width * grow, Math.min(0.5, weight * alpha));
      if (tread) this.lugs(line, '#00ffff', width * 0.9, Math.min(0.42, weight * 0.75));
    });
    this.ctx.lineCap = 'round';
  }
}
