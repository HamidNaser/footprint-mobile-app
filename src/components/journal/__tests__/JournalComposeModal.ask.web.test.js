/**
 * @jest-environment jsdom
 */

/**
 * 098 T018 (FR-001, Acceptance Scenario 1 and 5, web target; plan.md Technical Context -- "the
 * same screens also run in the phone browser (feature 076), so `.web.js` variants are kept in
 * step"): the same ask fires when `JournalComposeModal` runs under `LocationService.web.js`
 * instead of the native module.
 *
 * `JournalComposeModal.ask.test.js` (Task 8/T015) already proves the screen calls
 * `LocationAskState.askOnce(true)` at the right moment, against a fully mocked
 * `LocationAskState`/`LocationService`. `LocationAskState.test.js` already proves `askOnce`'s own
 * once-ever gate, against a fully mocked `LocationService`. Neither proves the thing this task is
 * for: that the gate's own calls -- `LocationService.checkPermissions()` /
 * `.requestPermissions()` -- do something real and correct when `LocationService` is the module
 * Metro actually puts in a phone-browser bundle, i.e. the browser's own Permissions API and
 * `navigator.geolocation`, not a double that could silently diverge from it.
 *
 * Jest has no platform-aware module resolution of its own: every existing `.web.js` suite in
 * this repo gets the web variant by requiring it by file name (`LocationService.web.test.js`) or,
 * for a consumer that only ever imports the bare name, by swapping it in with
 * `jest.mock(bareName, () => jest.requireActual(bareName + '.web'))` -- the exact pattern
 * `AuthContext.web.test.js` already uses for `SecureTokenStore`. That is the swap below: it is
 * the only way to exercise `JournalComposeModal` "as it runs in the phone browser" under jest.
 */

jest.mock('../../media/AudioRecorder', () => ({ AudioRecorder: () => null }));
jest.mock('../../media/CameraCapture', () => ({ CameraCapture: () => null }));
jest.mock('../../media/MediaPicker', () => ({
  MediaPicker: () => null,
  pickMedia: jest.fn(),
  MediaPickerType: {},
}));
jest.mock('../../media/VideoThumbnail', () => ({ VideoThumbnail: () => null }));
jest.mock('../../map/LocationPicker', () => ({ LocationPicker: () => null, LocationDisplay: () => null }));

// The web `LocationService`'s own ability check (secure context, `navigator.geolocation` present)
// -- stubbed exactly as `LocationService.web.test.js` stubs it, since this suite is not about
// that module's own behaviour.
jest.mock('../../../web/abilities', () => ({
  checkAbility: jest.fn(() => ({ ability: 'location', available: true, message: '' })),
  permissionDeniedMessage: jest.fn(() => ({ ability: 'location', available: false, message: 'Location is blocked.' })),
}));

// The swap: `JournalComposeModal.js` and `LocationAskState.js` both `import ... from
// '../../services/LocationService'` (no `.web`) -- the bare name Metro resolves to
// `LocationService.web.js` when this screen is bundled for the phone browser. Jest never does
// that resolution on its own, so this is the one place the platform has to be told by hand.
jest.mock('../../../services/LocationService', () => jest.requireActual('../../../services/LocationService.web'));

const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
    setItem: jest.fn(async (k, v) => { mockStore.set(k, v); }),
    removeItem: jest.fn(async (k) => { mockStore.delete(k); }),
    multiRemove: jest.fn(async (ks) => { ks.forEach((k) => mockStore.delete(k)); }),
    getAllKeys: jest.fn(async () => [...mockStore.keys()]),
  },
}));

import React from 'react';
import { act, create } from 'react-test-renderer';
import { JournalComposeModal } from '../JournalComposeModal';
import LocationService from '../../../services/LocationService';
import CaptureLocation from '../../../services/CaptureLocation';

const ASKED_KEY = '@footprint/locationAsk.asked';
const ENABLED_KEY = '@footprint/locationAsk.enabled';

const EXISTING_ENTRY = {
  contentBlocks: [{ type: 'text', content: 'Already written.' }],
  visibility: 'private',
};

let geo;

beforeEach(() => {
  mockStore.clear();
  jest.clearAllMocks();
  // 098 T021: the silent seed now stamps every new entry through `CaptureLocation.stampLocation`
  // (Task 4), which caches a fix for two minutes -- cleared here so one test's own call to the
  // browser's geolocation API can never be mistaken for (or mask) another's.
  CaptureLocation.clearCachedLocation();
  CaptureLocation.setCaptureEnabled(true);
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'log').mockImplementation(() => {});

  geo = {
    getCurrentPosition: jest.fn((ok) => ok({
      coords: { latitude: 51.62, longitude: -3.94, altitude: null, accuracy: 20 },
      timestamp: 123,
    })),
  };
  Object.defineProperty(global.navigator, 'geolocation', { value: geo, configurable: true });
  Object.defineProperty(global.navigator, 'permissions', { value: undefined, configurable: true });

  // Fresh singleton state between tests -- same reset `LocationService.web.test.js` does.
  LocationService.lastKnownLocation = null;
  LocationService.permissionStatus = 'undetermined';
});

afterEach(() => {
  jest.restoreAllMocks();
});

// `askOnce`'s own chain (hasAsked -> isEnabled -> checkPermissions -> setAsked ->
// requestPermissions) is several `await`s deep; a single microtask turn after `create()` is not
// enough to run it to completion. Same shape as this folder's other multi-await suites
// (`EngagementSection.test.js`, `PhotosSheet.test.js`), just with more turns to be safe.
const flush = () => act(async () => {
  for (let i = 0; i < 10; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await Promise.resolve();
  }
});

async function mount(props = {}) {
  let tree;
  await act(async () => {
    tree = create(<JournalComposeModal visible onClose={jest.fn()} onSave={jest.fn()} {...props} />);
  });
  await flush();
  return tree;
}

describe('the same ask, in the phone browser (LocationService.web.js)', () => {
  it('asks the browser once, through requestPermissions, when a new entry opens and permission is undetermined', async () => {
    const requestSpy = jest.spyOn(LocationService, 'requestPermissions');

    const tree = await mount();

    expect(requestSpy).toHaveBeenCalledTimes(1);
    // 098 T021: two separate callers now reach the browser's geolocation API in the same
    // mount -- `askOnce`'s own `requestPermissions` (asserted above) and the silent seed's
    // `CaptureLocation.stampLocation` (Task 4), which no longer gates on a permission check of
    // its own before asking for a position. Neither is a second *ask* in the FR-003 sense: on a
    // real browser, calling `getCurrentPosition` again after the permission decision is already
    // made never re-shows the browser's own prompt, it just fetches a position -- this mock
    // simply cannot tell "asked" from "fetched" apart the way a real browser does, so it counts
    // both calls.
    expect(geo.getCurrentPosition).toHaveBeenCalledTimes(2);
    expect(mockStore.get(ASKED_KEY)).toBe('true');

    await act(async () => { tree.unmount(); });
  });

  it('does not ask again once the phone has already been asked, but still seeds a position', async () => {
    mockStore.set(ASKED_KEY, 'true');
    const requestSpy = jest.spyOn(LocationService, 'requestPermissions');

    const tree = await mount();

    expect(requestSpy).not.toHaveBeenCalled();
    // 098 T021: the silent seed's own `stampLocation` call does not depend on `askOnce` at all
    // (Acceptance Scenario 1 -- any new entry carries a place once permission is already
    // settled, not only the one that happened to trigger the original ask), so it still asks
    // the browser for a position here, through the permission the phone already has.
    expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1);

    await act(async () => { tree.unmount(); });
  });

  it('does not ask when the Settings switch is off, and does not mark asked', async () => {
    mockStore.set(ENABLED_KEY, 'false');
    const requestSpy = jest.spyOn(LocationService, 'requestPermissions');

    const tree = await mount();

    expect(requestSpy).not.toHaveBeenCalled();
    expect(geo.getCurrentPosition).not.toHaveBeenCalled();
    expect(mockStore.get(ASKED_KEY)).toBeUndefined();

    await act(async () => { tree.unmount(); });
  });

  it('does not ask when the browser permission is already determined (granted), and does not mark asked', async () => {
    Object.defineProperty(global.navigator, 'permissions', {
      value: { query: jest.fn(async () => ({ state: 'granted' })) },
      configurable: true,
    });
    const requestSpy = jest.spyOn(LocationService, 'requestPermissions');

    const tree = await mount();

    expect(requestSpy).not.toHaveBeenCalled();
    expect(mockStore.get(ASKED_KEY)).toBeUndefined();

    await act(async () => { tree.unmount(); });
  });

  it('never asks while editing an existing entry', async () => {
    const requestSpy = jest.spyOn(LocationService, 'requestPermissions');

    const tree = await mount({ entry: EXISTING_ENTRY });

    expect(requestSpy).not.toHaveBeenCalled();
    expect(mockStore.get(ASKED_KEY)).toBeUndefined();

    await act(async () => { tree.unmount(); });
  });

  it('never throws and still marks asked, even when the person says no to the browser box', async () => {
    geo.getCurrentPosition.mockImplementation((_ok, err) => err({ code: 1 }));

    const tree = await mount();

    expect(mockStore.get(ASKED_KEY)).toBe('true');

    await act(async () => { tree.unmount(); });
  });
});
