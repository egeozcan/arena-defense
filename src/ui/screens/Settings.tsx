import { useId, type CSSProperties, type ReactNode } from 'react';
import { useGame } from '../game/useGame';
import { Dialog } from '../kit/Dialog';
import { Key } from '../kit/Key';
import { updateSettings, type Settings as Values } from '../logic/settings';
import { playUi } from '../sound';

function Row({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="settings-row">
      <div>
        <h3 id={id}>{title}</h3>
        <p className="label">{text}</p>
      </div>
      {children(id)}
    </div>
  );
}
function Choice<T extends string | number | boolean>({
  title,
  text,
  value,
  options,
  onChange,
}: {
  title: string;
  text: string;
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
}) {
  return (
    <Row title={title} text={text}>
      {(id) => (
        <div className="settings-choice well" role="group" aria-labelledby={id}>
          {options.map(([option, name]) => (
            <Key
              key={name}
              size="small"
              tone={option === value ? 'cream' : 'quiet'}
              aria-pressed={option === value}
              onClick={() => onChange(option)}
            >
              {name}
            </Key>
          ))}
        </div>
      )}
    </Row>
  );
}
const ON_OFF: [boolean, string][] = [
  [true, 'On'],
  [false, 'Off'],
];
const LEVELS = [
  ['volume', 'Everything'],
  ['music', 'Music'],
  ['effects', 'Effects'],
] as const satisfies [keyof Values, string][];

/** Sound, text size, motion. */
export function Settings() {
  const { settings, toggleSound, closeDialog } = useGame();
  const { muted } = settings;
  return (
    <Dialog
      title="Settings"
      onClose={closeDialog}
      back
      prop="toolbox"
      place="yard"
      width="45rem"
      className="settings"
    >
      <Row title="Sound" text="Mute is also on the top bar">
        {() => (
          <>
            <Key
              size="small"
              icon={muted ? 'mute' : 'sound'}
              tone={muted ? 'cream' : 'blue'}
              aria-pressed={muted}
              onClick={toggleSound}
            >
              Mute
            </Key>
            <div className={`settings-levels ${muted ? 'is-muted' : ''}`}>
              {LEVELS.map(([name, label]) => {
                const level = Math.round(settings[name] * 100);
                const listen = () => name !== 'music' && playUi('tick');
                return (
                  <label key={name}>
                    <span>{label}</span>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="5"
                      value={level}
                      style={{ '--level': `${level}%` } as CSSProperties}
                      onChange={(e) => updateSettings({ [name]: Number(e.target.value) / 100 })}
                      onPointerUp={listen}
                      onKeyUp={listen}
                    />
                    <span className="num" aria-hidden="true">
                      {level}
                    </span>
                  </label>
                );
              })}
            </div>
          </>
        )}
      </Row>
      <Choice
        title="Text size"
        text="Words grow, the layout stays"
        value={settings.text}
        options={[
          [100, '100%'],
          [115, '115%'],
          [130, '130%'],
        ]}
        onChange={(text) => updateSettings({ text })}
      />
      <Choice
        title="Motion"
        text="Reduced fades, with no rays or confetti"
        value={settings.motion}
        options={[
          ['system', 'As my system'],
          ['full', 'Full'],
          ['reduced', 'Reduced'],
        ]}
        onChange={(motion) => updateSettings({ motion })}
      />
      <Choice
        title="Camera leans to the fight"
        text="Moves closer when the balloons bunch up"
        value={settings.follow}
        options={ON_OFF}
        onChange={(follow) => updateSettings({ follow })}
      />
      <Choice
        title="Camera shake"
        text="On big hits"
        value={settings.shake}
        options={ON_OFF}
        onChange={(shake) => updateSettings({ shake })}
      />
      <Choice
        title="Graphics"
        text="Low drops shadows, sparks and scenery detail"
        value={settings.graphics}
        options={[
          ['high', 'High'],
          ['low', 'Low'],
        ]}
        onChange={(graphics) => updateSettings({ graphics })}
      />
      <Choice
        title="Placement grid"
        text="While you place vehicles"
        value={settings.grid}
        options={ON_OFF}
        onChange={(grid) => updateSettings({ grid })}
      />
    </Dialog>
  );
}
