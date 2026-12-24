import type { VehicleKind } from '../sim/data';
import { Bezel, Hull } from './bodywork';
import { Rod, chrome, ink } from './construction-parts';
import { Lens } from './lamps';
import { Box, Paint, type Vec } from './vehicle-parts';

type LampProps = { r: number; color: string };

function Round({ r, color }: LampProps) {
  return (
    <>
      <Bezel r={r} color={color} />
      <group position={[0, 0, r * 0.18]}>
        <Lens r={r * 0.95} />
      </group>
    </>
  );
}

/** A square lamp, or a row of them, in one pressed frame. */
function Square({ r, color, count = 1 }: LampProps & { count?: number }) {
  const h = r * 1.8,
    w = h * count;
  const slab = (from: number, to: number, grow: number, tint: string) => (
    <Hull
      color={tint}
      end={0.012}
      cuts={[
        { z: from, w: w + grow - 0.03, h: h + grow - 0.03, r: 0.03 },
        { z: from + 0.03, w: w + grow, h: h + grow, r: 0.035 },
        { z: to, w: w + grow, h: h + grow, r: 0.035 },
      ]}
    />
  );
  return (
    <>
      {slab(-r * 1.1, r * 0.02, 0.05, color)}
      {slab(-r * 0.12, r * 0.16, 0.068, chrome)}
      {slab(-r * 0.05, r * 0.2, 0.012, '#1a2730')}
      {Array.from({ length: count }, (_, i) => (
        <group key={i} position={[(i - (count - 1) / 2) * h, 0, r * 0.19]}>
          <Lens r={h * 0.46} square />
        </group>
      ))}
    </>
  );
}

/** A row of slats before the glass, as on a welder's mask. */
function Shuttered(props: LampProps) {
  const { r } = props;
  return (
    <>
      <Square {...props} />
      {[-0.5, 0, 0.5].map((y) => (
        <Paint
          key={y}
          position={[0, y * r, r * 0.52]}
          rotation={[0.5, 0, 0]}
          size={[r * 1.96, 0.014, 0.042]}
          color={ink}
        />
      ))}
      {[-1, 1].map((s) => (
        <Paint
          key={s}
          position={[s * r * 0.95, 0, r * 0.4]}
          size={[0.018, r * 1.7, 0.066]}
          color={ink}
        />
      ))}
    </>
  );
}

/** One lamp for near over one for far, in a common housing. */
function Stacked({ r, color }: LampProps) {
  const small = r * 0.76;
  return (
    <>
      <Hull
        color={color}
        end={0.03}
        cuts={[
          { z: -r * 1.3, w: r * 1.2, h: r * 2.4, r: r * 0.55 },
          { z: -r * 0.2, w: r * 2, h: r * 3.7, r: r * 0.98 },
          { z: -r * 0.02, w: r * 2, h: r * 3.7, r: r * 0.98 },
        ]}
      />
      {[-1, 1].map((s) => (
        <group key={s} position={[0, s * r * 0.86, 0.02]}>
          <Round r={small} color={ink} />
        </group>
      ))}
    </>
  );
}

/** A chromed bullet that parts the wind. */
function Bullet({ r }: LampProps) {
  return (
    <>
      <Hull
        color={chrome}
        end={0.012}
        cuts={[
          { z: -r * 3, w: r * 0.24, h: r * 0.24, r: r * 0.12 },
          { z: -r * 2.2, w: r * 1.1, h: r * 1.1, r: r * 0.55 },
          { z: -r * 1.2, w: r * 1.9, h: r * 1.9, r: r * 0.95 },
          { z: 0, w: r * 2.3, h: r * 2.3, r: r * 1.15 },
        ]}
      />
      <Round r={r} color={chrome} />
    </>
  );
}

/** Wire before the glass, for a place where things fall down. */
function Caged(props: LampProps) {
  const { r } = props,
    out = r * 0.82;
  return (
    <>
      <Round {...props} />
      {[-0.42, 0.42].map((t) => (
        <group key={t}>
          <Rod from={[t * r, -r, out]} to={[t * r, r, out]} radius={0.011} color={ink} />
          <Rod from={[-r, t * r, out]} to={[r, t * r, out]} radius={0.011} color={ink} />
        </group>
      ))}
      {[-1, 1].flatMap((x) =>
        [-1, 1].map((y) => (
          <group key={x + ',' + y}>
            <Rod
              from={[x * r * 0.42, y * r, out]}
              to={[x * r * 0.48, y * r * 1.08, 0]}
              radius={0.011}
              color={ink}
            />
            <Rod
              from={[x * r, y * r * 0.42, out]}
              to={[x * r * 1.08, y * r * 0.48, 0]}
              radius={0.011}
              color={ink}
            />
          </group>
        )),
      )}
    </>
  );
}

/** Set back under a heavy brow. */
function Browed({ r, color }: LampProps) {
  return (
    <>
      <Round r={r} color={ink} />
      <Hull
        color={color}
        position={[0, r * 1.2, 0]}
        end={0.012}
        cuts={[
          { z: -r * 1.2, w: r * 2.7, h: 0.05, r: 0.018 },
          { z: r * 0.9, y: -0.02, w: r * 2.5, h: 0.04, r: 0.014 },
        ]}
      />
      {[-1, 1].map((s) => (
        <Box
          key={s}
          position={[s * r * 1.26, r * 0.25, -r * 0.3]}
          size={[0.022, r * 2, r * 1.5]}
          color={color}
        />
      ))}
    </>
  );
}

/** The two lamps give a machine its face, and no two in the fleet are sisters. */
export function HeadLamp({ kind, at, ...lamp }: LampProps & { kind: VehicleKind; at: Vec }) {
  return (
    <group position={at}>
      {kind === 'sprayer' ? (
        <Stacked {...lamp} />
      ) : kind === 'baler' ? (
        <Shuttered {...lamp} />
      ) : kind === 'blower' ? (
        <Bullet {...lamp} />
      ) : kind === 'mixer' ? (
        <Square {...lamp} />
      ) : kind === 'excavator' ? (
        <Square {...lamp} r={lamp.r * 0.8} count={2} />
      ) : kind === 'crane' ? (
        <Caged {...lamp} />
      ) : kind === 'bulldozer' ? (
        <Browed {...lamp} />
      ) : (
        <Round {...lamp} />
      )}
    </group>
  );
}
