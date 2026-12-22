import { useId } from 'react';
import type { BalloonKind } from '../../sim/data';
import { balloonHues } from '../../render/balloon-paint';

/** The hue itself, nearly black, for a line round it. */
const inkOf = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const part = (shift: number, k: number, add: number) =>
    Math.round((((n >> shift) & 255) / 255) ** 1.7 * 255 * k + add);
  return `rgb(${part(16, 0.3, 10)} ${part(8, 0.26, 10)} ${part(0, 0.36, 20)})`;
};
const at = (n: number) => +n.toFixed(2);
const PETALS = [0, 72, 144, 216, 288].map((turn) => {
  const angle = (turn * Math.PI) / 180;
  return [at(16 + Math.sin(angle) * 9.2), at(17 - Math.cos(angle) * 9.2)];
});
const KNOT = {
  round: 'm14.900 30.500-2.700 4.800h7.600l-2.700-4.800z',
  petals: 'm15 27.600-2.800 4.800h7.600l-2.800-4.800z',
  box: 'm14.900 29-2.700 4.700h7.600L17.100 29z',
  dart: 'm15 30.500-2.300 4.200h6.600L17 30.500z',
};

/**
 * A balloon drawn like the ones in the arena: same outline, same colours. A plain one is round,
 * layers are petals round the next colour, armor is a bolted box, a high-flyer is a dart with
 * fins, and a hay carrier has its crate, its straw and its temper.
 */
export function BalloonIcon({
  kind,
  layer = 1,
  armored = false,
  size = '2.25rem',
}: {
  kind: BalloonKind;
  layer?: number;
  armored?: boolean;
  /** Width as a CSS length. The height follows. */
  size?: string;
}) {
  const light = useId();
  const { outer, inner } = balloonHues(kind, layer);
  const ink = inkOf(outer);
  const line = { stroke: ink, strokeWidth: 1.6, strokeLinejoin: 'round' as const };
  const lit = `url(#${light})`;
  return (
    <svg
      viewBox="0 0 32 42"
      className="balloon-icon"
      style={{ width: size, height: `calc(${size} * 1.3125)` }}
      aria-hidden="true"
    >
      <radialGradient id={light} cx=".34" cy=".24" r=".86">
        <stop offset="0" stopColor="#fff" stopOpacity=".42" />
        <stop offset=".45" stopColor="#fff" stopOpacity="0" />
        <stop offset="1" stopColor={ink} stopOpacity=".5" />
      </radialGradient>
      {kind === 'high' ? (
        <>
          <path
            d="M9.500 18.500 1.600 31.200q-.7 1.500 1 1.500l8.700-1.700zM22.500 18.500l7.900 12.700q.7 1.500-1 1.500L20.700 31z"
            fill="#eef6ff"
            {...line}
          />
          <path d={KNOT.dart} fill={outer} {...line} />
          <path
            d="M16 1.500C10.300 7.500 7 14 7 20.300a9 10.900 0 0 0 18 0C25 14 21.700 7.500 16 1.500z"
            fill={outer}
            {...line}
          />
          <path
            d="M16 1.500C10.300 7.500 7 14 7 20.300a9 10.900 0 0 0 18 0C25 14 21.700 7.500 16 1.500z"
            fill={lit}
          />
          <path
            d="m16 9.200 6 8.300h-3.500V27h-5v-9.500H10z"
            fill="#fff"
            stroke="#0b5f8c"
            strokeWidth=".9"
          />
        </>
      ) : kind === 'carrier' ? (
        <>
          <path
            d="m13.900 7.500-3.500-5.300 4.300 2.900L16.700.8l1.200 4.300 4.700-2-3.700 4.500z"
            fill="#ffb52e"
            {...line}
            strokeWidth="1"
          />
          <path d="m12 25-2 7M20 25l2 7" stroke="#4a2a10" strokeWidth="2.600" />
          <path d="m12 25-2 7M20 25l2 7" stroke="#ffe3a3" strokeWidth="1.200" />
          <circle cx="16" cy="16.500" r="10.800" fill={outer} {...line} />
          <circle cx="16" cy="16.500" r="10.800" fill={lit} />
          <path
            d="m9 13.200 5.800 2.500a2.900 2.900 0 1 1-5.500 1.300zM23 13.200l-5.800 2.500a2.900 2.900 0 1 0 5.500 1.300z"
            fill="#fff"
          />
          <path
            d="m8.800 12.800 5.700 2.700M23.200 12.800l-5.700 2.700M12.800 23.300q3.200-2.800 6.400 0"
            stroke="#452210"
            strokeWidth="2.100"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="13" cy="17.300" r="1.300" fill="#452210" />
          <circle cx="19" cy="17.300" r="1.300" fill="#452210" />
          <rect
            x="7.600"
            y="31.200"
            width="16.800"
            height="9.800"
            rx="1.600"
            fill="#c47c30"
            stroke="#4a2a10"
            strokeWidth="1.500"
          />
          <path d="M10 33.700h4.600v4.900H10zM17.400 33.700H22v4.900h-4.600z" fill="#ffd257" />
        </>
      ) : kind === 'armored' ? (
        <>
          <path d={KNOT.box} fill={outer} {...line} />
          <path
            d="M7.600 3.800h16.800l4.800 4.800v16.800l-4.800 4.800H7.600l-4.800-4.800V8.600z"
            fill="#667a9e"
            stroke="#1c2540"
            strokeWidth="1.600"
            strokeLinejoin="round"
          />
          <path
            d="M4 24.800V9.100L8.100 5h15.700"
            stroke="#a5b8d8"
            strokeWidth="1.100"
            fill="none"
          />
          <circle cx="16" cy="17" r="9.400" fill={outer} stroke="#1c2540" strokeWidth="1.500" />
          <circle cx="16" cy="17" r="9.400" fill={lit} />
          {[7.4, 24.6].flatMap((x) =>
            [8.4, 25.6].map((y) => (
              <circle key={`${x}|${y}`} cx={x} cy={y} r="1.700" fill="#fff" />
            )),
          )}
        </>
      ) : inner ? (
        <>
          {/* All outlines first, so that the petals grow together. */}
          {[1, 0].map((under) => (
            <g
              key={under}
              fill={under ? ink : outer}
              stroke={under ? ink : 'none'}
              strokeWidth="1.600"
            >
              {PETALS.map(([x, y]) => (
                <circle key={x} cx={x} cy={y} r="5.700" />
              ))}
            </g>
          ))}
          <g fill={lit}>
            {PETALS.map(([x, y]) => (
              <circle key={x} cx={x} cy={y} r="5.700" />
            ))}
          </g>
          <path d={KNOT.petals} fill={outer} {...line} strokeWidth="1.300" />
          <circle cx="16" cy="17" r="7.500" fill={inner} stroke={ink} strokeWidth="1.300" />
          <circle cx="16" cy="17" r="7.500" fill={lit} />
        </>
      ) : (
        <>
          <path d={KNOT.round} fill={outer} {...line} />
          <path
            d="M16 2.400c7.400 0 12.400 5.500 12.400 12.800 0 8-6.600 16-12.400 16S3.600 23.200 3.600 15.200C3.600 7.900 8.600 2.400 16 2.400z"
            fill={outer}
            {...line}
          />
          <path
            d="M16 2.400c7.400 0 12.400 5.500 12.400 12.800 0 8-6.600 16-12.400 16S3.600 23.200 3.600 15.200C3.600 7.900 8.600 2.400 16 2.400z"
            fill={lit}
          />
        </>
      )}
      {armored && kind !== 'armored' && (
        <g>
          <rect
            x="1"
            y="16"
            width="30"
            height="5.400"
            rx="1.300"
            fill="#c9d6ea"
            stroke="#1c2540"
            strokeWidth="1.300"
          />
          <path
            d="M5.500 18.700h.1M13.500 18.700h.1M18.500 18.700h.1M26.500 18.700h.1"
            stroke="#33425f"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
      )}
      <ellipse
        {...(inner
          ? { cx: 13.3, cy: 13.6, rx: 1.3, ry: 2.4 }
          : kind === 'high'
            ? { cx: 10.6, cy: 16.2, rx: 0.9, ry: 3 }
            : kind === 'armored'
              ? { cx: 12.2, cy: 12.6, rx: 1.6, ry: 2.9 }
              : {
                  cx: kind === 'carrier' ? 10.8 : 9.6,
                  cy: 9.6,
                  rx: 1.8,
                  ry: kind === 'carrier' ? 2.2 : 3.7,
                })}
        fill="#fff"
        opacity=".9"
        style={{ transformBox: 'fill-box', transformOrigin: 'center', transform: 'rotate(32deg)' }}
      />
    </svg>
  );
}
