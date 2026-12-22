/** @jsxRuntime automatic */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><div id="root"></div>', { pretendToBeVisual: true });
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  Element: dom.window.Element,
  Node: dom.window.Node,
  IS_REACT_ACT_ENVIRONMENT: true,
});
const { act, useState } = await import('react');
const { createRoot } = await import('react-dom/client');
const { Dialog } = await import('../src/ui/kit/Dialog');
const { hotkeyOwner } = await import('../src/ui/kit/hotkeys');

function Page() {
  const [open, setOpen] = useState<string[]>([]);
  const close = () => setOpen((o) => o.slice(0, -1));
  return (
    <>
      <button id="pause" onClick={() => setOpen(['pause'])}>
        Pause
      </button>
      <button id="behind">Shop</button>
      {open.includes('pause') && (
        <Dialog title="Paused" onClose={close}>
          <button id="resume" data-autofocus data-hotkey="enter" onClick={close}>
            Resume
          </button>
          <button id="settings" onClick={() => setOpen(['pause', 'settings'])}>
            Settings
          </button>
        </Dialog>
      )}
      {open.includes('settings') && (
        <Dialog title="Settings" onClose={close}>
          <button id="mute">Mute</button>
          <button id="leave" onClick={() => setOpen([])}>
            Leave
          </button>
        </Dialog>
      )}
    </>
  );
}

const byId = (id: string) => document.getElementById(id)!;
const press = (id: string) =>
  act(async () => {
    byId(id).focus();
    byId(id).click();
  });
const tab = (shiftKey = false) =>
  act(async () => {
    document.activeElement!.dispatchEvent(
      new dom.window.KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true }),
    );
  });
const focused = () => document.activeElement?.id || document.activeElement?.ariaLabel;

let root: ReturnType<typeof createRoot> | undefined;
beforeEach(async () => {
  await act(async () => root?.unmount());
  root = createRoot(byId('root'));
  await act(async () => root!.render(<Page />));
});

test('opening the pause menu focuses Resume and makes the page behind it inert', async () => {
  await press('pause');
  assert.equal(focused(), 'resume');
  assert.equal(byId('root').inert, true);
});

test('Tab stays inside the pause menu', async () => {
  await press('pause');
  const seen = new Set<unknown>();
  for (let i = 0; i < 7; i++) {
    seen.add(document.activeElement?.closest('[role="dialog"]')?.getAttribute('aria-label'));
    await tab(i > 3);
  }
  assert.deepEqual([...seen], ['Paused']);
});

test('closing gives focus back to the button that opened it', async () => {
  await press('pause');
  await press('resume');
  assert.equal(document.querySelector('[role="dialog"]'), null);
  assert.equal(focused(), 'pause');
  assert.ok(!byId('root').inert);
});

test('a dialog on top takes keys and focus, then returns them', async () => {
  await press('pause');
  await press('settings');
  const front = document.activeElement!.closest('[role="dialog"]')!;
  assert.equal(front.getAttribute('aria-label'), 'Settings');
  assert.equal(hotkeyOwner('Enter'), null, 'Resume is behind the front dialog');
  await tab();
  assert.ok(front.contains(document.activeElement));
  await act(async () => hotkeyOwner('Escape')!.click());
  assert.equal(focused(), 'settings');
  assert.equal(hotkeyOwner('Enter'), byId('resume'));
  assert.equal(byId('root').inert, true, 'the pause menu is still open');
});

test('Escape closes the menu while Resume has focus', async () => {
  await press('pause');
  await act(async () => hotkeyOwner('Escape')!.click());
  assert.equal(focused(), 'pause');
});

test('two dialogs that close at the same moment leave a page that can be used', async () => {
  await press('pause');
  await press('settings');
  await press('leave');
  assert.equal(document.querySelector('[role="dialog"]'), null);
  assert.equal(byId('root').inert, false);
});

test('a key shown on a button wins over the second key of the way forward', () => {
  const ask = document.createElement('div');
  ask.innerHTML =
    '<button id="keep" data-hotkey="escape"></button>' +
    '<button id="go" data-hotkey="enter" data-also-key="escape g"></button>';
  assert.equal(hotkeyOwner('Escape', ask)?.id, 'keep');
  assert.equal(hotkeyOwner('g', ask)?.id, 'go');
  ask.firstElementChild!.remove();
  assert.equal(hotkeyOwner('Escape', ask)?.id, 'go');
});
