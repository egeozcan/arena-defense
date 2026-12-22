import { useGame } from '../game/useGame';
import { Icon } from '../kit/Icon';
import { Key } from '../kit/Key';

/** One short message above the dock. It leaves by itself. */
export function Notice() {
  const { notice, setNotice, engineError } = useGame();
  return (
    <div className="notices" role="status">
      {notice?.action ? (
        <div key={notice.id} className="notice has-action plate from-bottom">
          {notice.text}
          <Key size="small" onClick={notice.action.run}>
            {notice.action.label}
          </Key>
          <Key size="small" icon="close" aria-label="Close" onClick={() => setNotice(null)} />
        </div>
      ) : (
        notice && (
          <button
            key={notice.id}
            className={`notice plate from-bottom ${notice.bad ? 'is-bad' : ''}`}
            onClick={() => setNotice(null)}
          >
            <Icon name={notice.bad ? 'alert' : 'check'} />
            {notice.text}
          </button>
        )
      )}
      {engineError && (
        <div className="notice plate is-bad">
          <Icon name="alert" />
          The physics engine could not load. Reload the page to try again. ({engineError})
        </div>
      )}
    </div>
  );
}
