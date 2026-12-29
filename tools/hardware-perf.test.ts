import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import {
  isConstrainedMemory,
  isIPad,
  isNonMSeriesIPad,
  prefersLowGraphics,
  type DeviceProfile,
} from '../src/ui/logic/hardware';
import { DEFAULT_SETTINGS, defaultSettings, parseSettings } from '../src/ui/logic/settings';
import { FleetMap } from '../src/render/fleet-map';
import { Crowd } from '../src/render/crowd';

const desktopMac: DeviceProfile = {
  userAgent:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
  platform: 'MacIntel',
  maxTouchPoints: 0,
  hardwareConcurrency: 10,
};

const ipadA14: DeviceProfile = {
  userAgent:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
  platform: 'MacIntel',
  maxTouchPoints: 5,
  hardwareConcurrency: 6,
};

const ipadLegacy: DeviceProfile = {
  userAgent:
    'Mozilla/5.0 (iPad; CPU OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1',
  platform: 'iPad',
  maxTouchPoints: 5,
  hardwareConcurrency: 4,
};

const ipadM2: DeviceProfile = {
  userAgent:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
  platform: 'MacIntel',
  maxTouchPoints: 5,
  hardwareConcurrency: 8,
};

const iphone: DeviceProfile = {
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  platform: 'iPhone',
  maxTouchPoints: 5,
  hardwareConcurrency: 6,
};

test('detects non-M-series iPads (both desktop-mode Safari and legacy UA) and defaults to low graphics', () => {
  assert.equal(isIPad(desktopMac), false);
  assert.equal(isIPad(ipadA14), true);
  assert.equal(isIPad(ipadLegacy), true);
  assert.equal(isIPad(ipadM2), true);
  assert.equal(isIPad(iphone), false);

  assert.equal(isNonMSeriesIPad(ipadA14), true);
  assert.equal(isNonMSeriesIPad(ipadLegacy), true);
  assert.equal(isNonMSeriesIPad(ipadM2), false);
  assert.equal(isNonMSeriesIPad(desktopMac), false);

  assert.equal(prefersLowGraphics(ipadA14), true);
  assert.equal(prefersLowGraphics(ipadLegacy), true);
  assert.equal(prefersLowGraphics(iphone), true);
  assert.equal(prefersLowGraphics(ipadM2), false);
  assert.equal(prefersLowGraphics(desktopMac), false);

  assert.equal(isConstrainedMemory(ipadA14), true);
  assert.equal(isConstrainedMemory(ipadM2), true);
  assert.equal(isConstrainedMemory(desktopMac), false);
});

test('parseSettings preserves a device fallback for graphics unless the user chose one', () => {
  const lowFallback = defaultSettings(true);
  assert.equal(lowFallback.graphics, 'low');
  assert.equal(parseSettings(null, lowFallback).graphics, 'low');
  assert.equal(parseSettings('{"muted":true}', lowFallback).graphics, 'low');
  assert.equal(parseSettings('{"graphics":"high"}', lowFallback).graphics, 'high');
  assert.equal(parseSettings('{"graphics":"low"}', DEFAULT_SETTINGS).graphics, 'low');
});

test('FleetMap generation stamps isolate frames cleanly across reuse and wraparound', () => {
  const map = new FleetMap();
  map.begin();
  map.vehicle(1);
  map.dot(2, 3, 5);
  map.reserve(10, 11, 10, 11);
  assert.equal(map.at(2, 3), 0);
  assert.equal(map.occupied(10, 11, 10, 11), true);
  assert.ok(map.inFront(2, 3, 6, 0.5, 0.5) > 0);

  // Next frame must not see stale owners or reservations.
  map.begin();
  assert.equal(map.at(2, 3), -1);
  assert.equal(map.occupied(10, 11, 10, 11), false);
  assert.equal(map.inFront(2, 3, 6, 0.5, 0.5), 0);

  // Simulate stamp wraparound at 0xffff without stale leakage.
  (map as unknown as { stamp: number }).stamp = 0xfffe;
  map.begin();
  assert.equal(map.at(2, 3), -1);
  map.vehicle(7);
  map.dot(4, 4, 2);
  assert.equal(map.at(4, 4), 0);
  map.begin();
  assert.equal(map.at(4, 4), -1);
});

test('Crowd sparse cell reset clears previous frame entries accurately', () => {
  const crowd = new Crowd(16);
  const [right, up, toward] = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];
  crowd.begin();
  crowd.add(0, 1, 0, 0.5, false, right, up, toward);
  crowd.add(0.4, 1, 0.4, 0.5, false, right, up, toward);
  crowd.measure();
  assert.ok(crowd.near[0] > 0.5);

  // Second frame with a single isolated balloon must see zero neighbors.
  crowd.begin();
  crowd.add(0, 1, 0, 0.5, false, right, up, toward);
  crowd.measure();
  crowd.line();
  assert.equal(crowd.near[0], 0);
  assert.equal(crowd.front[0], 1);
});
