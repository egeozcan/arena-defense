import assert from 'node:assert/strict';
import test from 'node:test';
import { Pace, SLICE, Slicer, type Steps } from '../src/render/slicer';

/** Steps that take the given ms each on a clock of their own. */
function bench(costs: number[]) {
  const log: number[] = [];
  let time = 0;
  let cleaned = 0;
  function* steps(): Steps {
    try {
      for (const [i, cost] of costs.entries()) {
        time += cost;
        log.push(i);
        yield;
      }
    } finally {
      cleaned++;
    }
  }
  return {
    log,
    slicer: new Slicer(steps(), () => time),
    clock: () => time,
    cleaned: () => cleaned,
  };
}

test('a slice stops before the step that would not fit', () => {
  const { slicer, clock, log } = bench(Array(10).fill(3));
  slicer.run(8);
  assert.equal(clock(), 6);
  assert.deepEqual(log, [0, 1]);
});

test('no run of slices goes over the budget by more than one step', () => {
  const costs = [1, 5, 2, 2, 7, 1, 1, 1, 6, 3, 3, 0, 0, 4];
  const { slicer, clock } = bench(costs);
  while (!slicer.done) {
    const start = clock();
    slicer.run(8);
    assert.ok(clock() - start <= 8 + Math.max(...costs));
  }
});

test('a budget too small for anything still gets one step done', () => {
  const { slicer, log } = bench([20, 20]);
  slicer.run(1);
  assert.deepEqual(log, [0]);
});

test('work resumes where it stopped and every step happens once', () => {
  const { slicer, log } = bench([5, 5, 5, 5, 5]);
  let slices = 0;
  while (!slicer.done && slices < 50) {
    slicer.run(8);
    slices++;
  }
  assert.ok(slices > 1);
  assert.deepEqual(log, [0, 1, 2, 3, 4]);
});

test('running or finishing finished work does nothing', () => {
  const { slicer, log, cleaned } = bench([1, 1]);
  slicer.finish();
  slicer.finish();
  slicer.run(8);
  slicer.stop();
  assert.ok(slicer.done);
  assert.deepEqual(log, [0, 1]);
  assert.equal(cleaned(), 1);
});

test('finishing takes over from a half done run', () => {
  const { slicer, log } = bench([5, 5, 5]);
  slicer.run(5);
  slicer.finish();
  assert.deepEqual(log, [0, 1, 2]);
});

test('work that is given up cleans up after itself and never goes on', () => {
  const { slicer, log, cleaned } = bench([5, 5, 5]);
  slicer.run(5);
  slicer.stop();
  slicer.run(100);
  assert.ok(slicer.done);
  assert.deepEqual(log, [0]);
  assert.equal(cleaned(), 1);
});

test('a slice ends where the work has to wait, and finishing does not wait', async () => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  const log: string[] = [];
  const steps = function* (): Steps {
    log.push('ask');
    yield gate;
    log.push('answer');
  };
  const patient = new Slicer(steps(), () => 0);
  patient.run(8);
  assert.equal(patient.waiting, gate);
  assert.deepEqual(log, ['ask']);
  release();
  await patient.waiting;
  patient.run(8);
  assert.equal(patient.waiting, null);
  assert.ok(patient.done);

  const hasty = new Slicer(steps(), () => 0);
  hasty.finish();
  assert.ok(hasty.done);
  assert.deepEqual(log, ['ask', 'answer', 'ask', 'answer']);
});

test('an error ends the work and reaches the caller', () => {
  const slicer = new Slicer(
    (function* (): Steps {
      yield;
      throw new Error('no graphics');
    })(),
    () => 0,
  );
  assert.throws(() => slicer.run(8), /no graphics/);
  assert.ok(slicer.done);
  assert.doesNotThrow(() => slicer.finish());
});

test('the pace takes what the browser calls idle, up to one slice', () => {
  const pace = new Pace();
  for (let i = 0; i < 10; i++) pace.frame(16);
  assert.equal(pace.budget(5), 5);
  assert.equal(pace.budget(50), SLICE);
  // Safari does not say.
  const guess = pace.budget(null);
  assert.ok(guess > 0 && guess < SLICE);
});

test('a late frame gets a rest, but not for ever', () => {
  const pace = new Pace();
  for (let i = 0; i < 10; i++) pace.frame(16);
  pace.frame(40);
  assert.equal(pace.budget(50), 0);
  pace.frame(16);
  assert.equal(pace.budget(50), SLICE);

  let rests = 0;
  pace.frame(200);
  while (!pace.budget(50) && rests < 100) {
    pace.frame(4000);
    rests++;
  }
  assert.ok(rests > 0 && rests < 100);
});

test('a steadily slow machine is not late, and works in proportion to its frames', () => {
  const pace = new Pace();
  for (let i = 0; i < 100; i++) pace.frame(500);
  const budget = pace.budget(0);
  assert.ok(budget > SLICE && budget <= 50);
});
