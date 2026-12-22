import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import { playUi } from '../sound';
import { Icon, type IconName } from './Icon';

const NAMES: Record<string, string> = {
  Escape: 'Esc',
  Delete: 'Del',
  ' ': 'Space',
};
export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="kbd">{children}</kbd>;
}

export interface KeyProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'title'> {
  /**
   * gold: the one best next step. blue: any other action. cream: the chosen tab or segment.
   * quiet: a flat option inside a plate.
   */
  tone?: 'gold' | 'blue' | 'cream' | 'quiet' | 'danger';
  size?: 'small' | 'medium' | 'large';
  icon?: IconName;
  /** Icon after the text, used by keys that move forward. */
  trail?: IconName;
  /** Second line in smaller type. */
  sub?: ReactNode;
  /**
   * KeyboardEvent.key that presses this button from anywhere on the screen, for example "g" or
   * "Enter". The shell finds the button by this value, so a shown key always works.
   * Never put Enter on a button that spends money or ends a run.
   */
  hotkey?: string;
  /** Further keys that do the same, without a chip, split by spaces. */
  alsoKey?: string;
  /** Show the hotkey chip. On by default. */
  chip?: boolean;
  sound?: Parameters<typeof playUi>[0] | null;
  /**
   * Spends money, sells, or ends something. A mouse click then leaves no focus behind, so that a
   * following Enter goes to the way forward and not to a second purchase.
   */
  spends?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

const TWICE = 400; // Milliseconds in which a second click is the end of a double click.
let spent = -Infinity;

/** A raised, moulded button. The lip compresses while it is pressed. */
export function Key({
  tone = 'blue',
  size = 'medium',
  icon,
  trail,
  sub,
  hotkey,
  alsoKey,
  chip = true,
  sound = 'press',
  spends = false,
  className = '',
  children,
  onClick,
  type = 'button',
  ...rest
}: KeyProps) {
  const enter = hotkey === 'Enter';
  const shown = hotkey && (NAMES[hotkey] ?? (hotkey.length === 1 ? hotkey.toUpperCase() : hotkey));
  const keys = [hotkey, alsoKey].filter(Boolean).join(' ') || undefined;
  const label = rest['aria-label'];
  return (
    <button
      type={type}
      className={`key key-${tone} key-${size} ${children ? '' : 'key-icon'} ${className}`}
      data-hotkey={hotkey?.toLowerCase()}
      data-also-key={alsoKey?.toLowerCase()}
      aria-keyshortcuts={keys}
      title={!children && label ? (shown ? `${label} (${shown})` : label) : undefined}
      onClick={(e) => {
        if (spends && e.detail > 0) {
          e.currentTarget.blur();
          // The next purchase may already stand where this one was.
          if (e.timeStamp - spent < TWICE) return;
          spent = e.timeStamp;
        }
        if (sound) playUi(sound);
        onClick?.(e);
      }}
      {...rest}
    >
      {icon && <Icon name={icon} />}
      {(children || sub) && (
        <span className="key-text">
          <span className="key-label">{children}</span>
          {sub && <span className="key-sub">{sub}</span>}
        </span>
      )}
      {trail && <Icon name={trail} className="key-trail" />}
      {hotkey && chip && <kbd className={`kbd ${enter ? 'kbd-corner' : ''}`}>{shown}</kbd>}
    </button>
  );
}
