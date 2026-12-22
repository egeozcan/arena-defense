/** @jsxRuntime automatic */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><div id="root"></div>', { pretendToBeVisual: true });
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  IS_REACT_ACT_ENVIRONMENT: true,
});
dom.window.matchMedia = (() => ({ matches: false, addEventListener() {} })) as never;
const { act } = await import('react');
const { createRoot } = await import('react-dom/client');
const { Key } = await import('../src/ui/kit/Key');

test('a mouse click on a button that spends leaves no focus for a following Enter', async () => {
  let bought = 0;
  await act(async () =>
    createRoot(document.getElementById('root')!).render(
      <>
        <Key id="buy" spends sound={null} onClick={() => bought++}>
          Buy
        </Key>
        <Key id="tab" sound={null}>
          Shop
        </Key>
      </>,
    ),
  );
  const press = (id: string, detail: number) => {
    const el = document.getElementById(id)!;
    el.focus();
    el.dispatchEvent(new window.MouseEvent('click', { bubbles: true, detail }));
    return document.activeElement === el;
  };
  assert.equal(press('buy', 1), false, 'mouse');
  assert.equal(press('buy', 0), true, 'keyboard users keep their place');
  assert.equal(press('tab', 1), true, 'other buttons keep focus');
  assert.equal(bought, 2);
});
