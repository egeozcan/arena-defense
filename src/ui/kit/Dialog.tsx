import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { art } from './art';
import { nextFocus, tabStops } from './focus';
import { Foreman, type Mood } from './Foreman';
import { Key } from './Key';
import { Sign } from './Sign';

/** The page wakes when the last one closes, in whatever order they go. */
let openDialogs = 0;

/**
 * Keep keyboard focus inside `box` while it is open and give it back to the opener afterwards.
 * The first element marked data-autofocus gets it, otherwise the first control.
 */
export function useFocusTrap(box: RefObject<HTMLElement | null>, open = true) {
  // Read during render: by the time effects run, an inert page may have dropped its focus.
  const [opener] = useState(() =>
    // After a mouse click it goes nowhere, so that Enter then presses the way forward.
    document.activeElement instanceof HTMLElement &&
    document.activeElement.matches(':focus-visible')
      ? document.activeElement
      : null,
  );
  useLayoutEffect(() => {
    const node = box.current;
    if (!open || !node) return;
    const first = node.querySelector<HTMLElement>('[data-autofocus]') ?? tabStops(node)[0] ?? node;
    first.focus({ preventScroll: true });
    function keydown(e: KeyboardEvent) {
      if (e.key !== 'Tab' || !node) return;
      // Only the front dialog holds focus; a dialog opened on top of it takes over.
      const dialogs = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
      if (dialogs.length && dialogs[dialogs.length - 1] !== node) return;
      const target = nextFocus(tabStops(node), document.activeElement, e.shiftKey);
      e.preventDefault();
      (target ?? node).focus();
    }
    document.addEventListener('keydown', keydown, true);
    return () => {
      document.removeEventListener('keydown', keydown, true);
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open, box, opener]);
}

/** The one real thing that belongs to a dialog and hangs over the edge of its panel. */
export type DialogProp = keyof typeof PROPS;
/** Size of each picture. The stylesheet places it. */
const PROPS = {
  clock: [420, 420],
  toolbox: [560, 460],
  blueprint: [560, 420],
  keys: [400, 520],
  clipboard: [420, 520],
  lantern: [400, 540],
} as const;

/** A modal panel over the dimmed game. Esc and the close button both call `onClose`. */
export function Dialog({
  title,
  onClose,
  children,
  footer,
  width = '40rem',
  className = '',
  closeLabel = 'Close',
  back = false,
  place = 'barn',
  prop,
  aside,
  foreman,
  side = false,
  beside,
}: {
  title: string;
  /** Leave out for a dialog that must be answered. */
  onClose?: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
  className?: string;
  closeLabel?: string;
  /** The close button says Back: this dialog lies on top of another screen. */
  back?: boolean;
  /** What the sign with the title is made of: barn boards or yard steel. */
  place?: 'barn' | 'yard';
  prop?: DialogProp;
  /** On the sign, before the close button: tabs, for example. */
  aside?: ReactNode;
  /** The foreman stands next to the panel. Leave room: the panel moves aside for them. */
  foreman?: Mood;
  /** A sheet along the left edge of the screen, as high as the screen. */
  side?: boolean;
  /** A second, smaller panel to the right. It belongs to the dialog and shares its focus. */
  beside?: ReactNode;
}) {
  const box = useRef<HTMLElement>(null);
  // Before the focus trap, so that closing wakes the page before focus returns to it.
  useLayoutEffect(() => {
    const app = document.getElementById('root');
    if (!app) return;
    openDialogs++;
    app.inert = true;
    return () => {
      app.inert = --openDialogs > 0;
    };
  }, []);
  useFocusTrap(box);
  const [propWidth, propHeight] = prop ? PROPS[prop] : [0, 0];
  return createPortal(
    <div className={`dialog-veil ${side ? 'is-side' : ''} ${foreman ? 'has-foreman' : ''}`}>
      <section
        ref={box}
        className={`dialog ${className}`}
        data-prop={prop}
        style={{ '--width': width } as CSSProperties}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
      >
        <div className="panel dialog-panel">
          <Sign
            place={place}
            aside={
              <>
                {aside}
                {onClose && (
                  <Key
                    size="small"
                    icon={back ? 'back' : 'close'}
                    aria-label={back ? 'Back' : closeLabel}
                    hotkey="Escape"
                    chip={back}
                    onClick={onClose}
                    sound="back"
                  >
                    {back && 'Back'}
                  </Key>
                )}
              </>
            }
          >
            {title}
          </Sign>
          <div className="dialog-body">{children}</div>
          {footer && <footer className="dialog-foot">{footer}</footer>}
          {prop && (
            <img
              className="dialog-prop"
              src={art(`prop/${prop}.webp`)}
              width={propWidth}
              height={propHeight}
              alt=""
              aria-hidden="true"
              draggable={false}
            />
          )}
        </div>
        {beside && <div className="panel dialog-panel dialog-beside">{beside}</div>}
      </section>
      {foreman && <Foreman mood={foreman} className="dialog-foreman" />}
    </div>,
    document.body,
  );
}
