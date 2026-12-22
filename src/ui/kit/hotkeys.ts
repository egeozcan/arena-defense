/**
 * Buttons declare their key in data-hotkey. Pressing it clicks the front-most enabled button that
 * asks for it, so a key shown on screen can never do something else. Second keys, which are not
 * shown, stand in data-also-key and only count when no button shows that key.
 */
export function hotkeyOwner(
  key: string,
  root: Pick<Document, 'querySelectorAll'> = document,
): HTMLElement | null {
  const dialogs = root.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]');
  const scope: Pick<ParentNode, 'querySelectorAll'> = dialogs.length
    ? dialogs[dialogs.length - 1]
    : root;
  const wanted = key.toLowerCase();
  const pressable = [
    ...scope.querySelectorAll<HTMLElement>('[data-hotkey], [data-also-key]'),
  ].filter(
    (el) => !(el as HTMLButtonElement).disabled && el.getAttribute('aria-disabled') !== 'true',
  );
  return (
    pressable.filter((el) => el.dataset.hotkey === wanted).at(-1) ??
    pressable.filter((el) => el.dataset.alsoKey?.split(' ').includes(wanted)).at(-1) ??
    null
  );
}
