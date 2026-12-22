import { useEffect, useRef } from 'react';
import { confettiAt, confettiPieces } from './confetti-path';
import { calm } from './motion';

const COLORS = [
  ['#ff4b3e', '#b3261c'],
  ['#ffc629', '#c98500'],
  ['#22b8f5', '#0b78a8'],
  ['#5fe3a1', '#23905c'],
  ['#a06bff', '#6a35cf'],
  ['#fff6e2', '#cfc2a0'],
];
const LASTS = 3.4;

/** Two paper cannons, one canvas, gone after three seconds. Nothing at all with reduced motion. */
export function Confetti({ delay = 0, pieces = 130 }: { delay?: number; pieces?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current,
      c = canvas?.getContext('2d');
    if (!canvas || !c || calm()) return;
    // Paper needs no retina sharpness, and a smaller canvas is a cheaper upload.
    const [w, h] = [(canvas.width = window.innerWidth), (canvas.height = window.innerHeight)];
    const paper = confettiPieces(pieces, w / h);
    let id = 0;
    const begin = performance.now() + delay;
    function draw(now: number) {
      const time = (now - begin) / 1000;
      c!.setTransform(1, 0, 0, 1, 0, 0);
      c!.clearRect(0, 0, w, h);
      if (time > LASTS) return;
      if (time > 0) {
        c!.globalAlpha = Math.min(1, (LASTS - time) / 0.5);
        for (const p of paper) {
          const at = confettiAt(p, time);
          if (!at.t || at.y > 1.05) continue;
          const [front, back] = COLORS[p.color];
          const size = p.size * h;
          const [sin, cos] = [Math.sin(at.angle), Math.cos(at.angle)];
          c!.setTransform(cos, sin, -sin, cos, at.x * h, at.y * h);
          if (p.streamer) {
            c!.strokeStyle = front;
            c!.lineWidth = size * 0.34;
            c!.lineCap = 'round';
            c!.beginPath();
            for (let k = 0; k <= 14; k++) {
              const y = (k - 7) * size * 0.42;
              const x = Math.sin(k * 0.95 + at.t * 7) * size * 0.5;
              if (k) c!.lineTo(x, y);
              else c!.moveTo(x, y);
            }
            c!.stroke();
          } else {
            c!.fillStyle = at.flip > 0 ? front : back;
            const wide = size * Math.max(0.12, Math.abs(at.flip));
            c!.fillRect(-wide / 2, (-size * p.long) / 2, wide, size * p.long);
          }
        }
      }
      id = requestAnimationFrame(draw);
    }
    id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, [delay, pieces]);
  return <canvas ref={ref} className="confetti fx" aria-hidden="true" />;
}
