import type { ReactNode } from 'react';

/** The board a panel's name is painted on, made of what the place is made of. */
export function Sign({
  place,
  children,
  aside,
}: {
  place: 'barn' | 'yard';
  children: ReactNode;
  /** Something short at the far end, for example a Details link. */
  aside?: ReactNode;
}) {
  return (
    <header className={`sign sign-${place}`}>
      <h2 className="display">{children}</h2>
      {aside && <div className="sign-aside">{aside}</div>}
    </header>
  );
}
