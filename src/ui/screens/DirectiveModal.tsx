import { useMemo } from 'react';
import { VEHICLES } from '../../sim/data';
import {
  ARCHETYPES,
  DIRECTIVES,
  conditionBadge,
  directiveChoices,
  supplyGrantCash,
  type DirectivePool,
} from '../../sim/strategy';
import { useGame } from '../game/useGame';
import { Dialog } from '../kit/Dialog';
import { Icon } from '../kit/Icon';
import { Key } from '../kit/Key';

const POOL_LABEL: Record<DirectivePool, string> = {
  role: 'Crew role',
  structure: 'Fleet plan',
  tactics: 'Tactics',
};

/** Milestone Yard Directive draft: pick 1 of 3 doctrines (or decline for cash on Med/Hard). */
export function DirectiveModal() {
  const { run, plan, briefing, closeDialog, pickDirective, skipDirective } = useGame();
  const choices = useMemo(
    () => directiveChoices(run),
    [run.seed, run.mode, run.directives, run.skippedDirectives],
  );
  const easy = run.mode === 'easy';
  const grant = supplyGrantCash(run.round);
  const fleetSummary = useMemo(() => {
    const counts = new Map<string, number>();
    for (const v of run.fleet) {
      const name = VEHICLES[v.kind].short;
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    if (!counts.size) return 'No vehicles yet';
    return [...counts.entries()].map(([name, n]) => (n > 1 ? `${n}× ${name}` : name)).join(', ');
  }, [run.fleet]);
  const waveNote = [
    `Round ${run.round}: ${briefing.total} balloons`,
    ARCHETYPES[plan.archetype].name,
    ...plan.conditions.map((c) => conditionBadge(c, plan.windDir)),
  ].join(' · ');

  return (
    <Dialog
      title={easy ? 'Crew perk' : 'Yard directive'}
      className="directive-dialog"
      onClose={closeDialog}
      place={run.arena}
      prop="blueprint"
      width="64rem"
    >
      <div className="directive-context well">
        <span>
          <Icon name="garage" size="1rem" />
          <b>Fleet ({run.fleet.length}):</b> {fleetSummary}
        </span>
        <span>
          <Icon name="flag" size="1rem" />
          <b>Next:</b> {waveNote}
        </span>
      </div>
      <p className="directive-lead">
        {easy
          ? 'Pick one crew perk for the rest of this run. All upside, no drawback.'
          : 'Pick one doctrine for the rest of this run. Every doctrine reshapes your build with a real trade-off.'}
      </p>
      <div className="directive-cards">
        {choices.map((id, idx) => {
          const meta = DIRECTIVES[id];
          const upside = meta.upside[run.mode];
          const tradeoff = meta.tradeoff[run.mode];
          return (
            <article key={id} className="directive-card well">
              <header className="directive-card-head">
                <span className="chip directive-pool">{POOL_LABEL[meta.pool]}</span>
                <span className="label">{meta.tag}</span>
              </header>
              <h3 className="display">{meta.name}</h3>
              <p className="directive-upside">
                <Icon name="check" size="1rem" />
                <span>{upside}</span>
              </p>
              {tradeoff ? (
                <p className="directive-tradeoff">
                  <Icon name="alert" size="1rem" />
                  <span>{tradeoff}</span>
                </p>
              ) : (
                <p className="directive-clean">
                  <Icon name="star" size="1rem" />
                  <span>No trade-off on Easy.</span>
                </p>
              )}
              <Key
                tone="blue"
                spends
                data-autofocus={idx === 0 || undefined}
                onClick={() => pickDirective(id)}
              >
                Choose {meta.name}
              </Key>
            </article>
          );
        })}
      </div>
      <div className="directive-foot">
        <Key hotkey="Escape" sound="back" onClick={closeDialog}>
          Inspect arena first
        </Key>
        {!easy && (
          <Key spends onClick={skipDirective}>
            Decline for +${grant.toLocaleString('en-US')} supply grant
          </Key>
        )}
      </div>
    </Dialog>
  );
}
