/** @jsxRuntime automatic */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { renderToStaticMarkup } from 'react-dom/server';
import { ReachChart } from '../src/ui/kit/ReachChart';
import { reachColumns } from '../src/ui/logic/reach';
import { stockVehicle, type Threat } from '../src/ui/wave-forecast';

const basic: Threat = {
  key: 'basic',
  kind: 'basic',
  count: 40,
  min: 0.6,
  max: 2.8,
  child: false,
  armored: false,
  coverage: 'covered',
  responders: [],
};
const carrier: Threat = { ...basic, key: 'carrier', kind: 'carrier', min: 2.5, max: 3.5 };
const cargo: Threat = { ...basic, key: 'cargo', child: true, min: 0.8, max: 0.8, count: 120 };

function chart(threats: Threat[], fleet = [stockVehicle('sprayer')]) {
  return JSDOM.fragment(
    renderToStaticMarkup(
      <ReachChart columns={reachColumns(threats, fleet)} fleet={fleet} height={5} />,
    ),
  );
}

test('a short chart names the reach zone outside the balloon flight bands', () => {
  const view = chart([basic, { ...basic, key: 'layered', kind: 'layered' }]);
  assert.match(view.querySelector('.reach-heads')!.textContent, /Your reach/);
  assert.doesNotMatch(view.querySelector('.reach-plot')!.textContent, /Your reach/);
  assert.equal(view.querySelectorAll('.reach-zone').length, 1);
});

test('cargo has its own marker without splitting the carrier in either order', () => {
  for (const threats of [
    [cargo, carrier],
    [carrier, cargo],
  ]) {
    const view = chart(threats);
    assert.equal(view.querySelectorAll('.reach-lane').length, 2);
    assert.equal(view.querySelectorAll('.reach-lane.is-cargo').length, 1);
    assert.equal(view.querySelectorAll('.is-split').length, 0);
  }
});

test('equal armor verdicts share one marker and keep the shield count and cargo', () => {
  const view = chart([cargo, carrier, { ...carrier, key: 'armored', armored: true, count: 7 }]);
  assert.equal(view.querySelectorAll('.reach-lane').length, 2);
  assert.equal(view.querySelector('.reach-shields')!.textContent, '7');
  assert.equal(view.querySelectorAll('.reach-lane.is-cargo').length, 1);
});

test('a different verdict for armored balloons still splits their column', () => {
  const view = chart(
    [basic, { ...basic, key: 'armored', armored: true, count: 7 }],
    [stockVehicle('harvester')],
  );
  assert.equal(view.querySelectorAll('.is-split .reach-lane').length, 2);
  assert.equal(view.querySelector('.reach-shields')!.textContent, '7');
  assert.doesNotMatch(view.querySelector('.reach-heads')!.textContent, /Your reach/);
});
