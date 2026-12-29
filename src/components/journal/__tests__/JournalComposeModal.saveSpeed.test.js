/**
 * 098 T020 (SC-005): "Saving an entry takes no longer than today, within one second, with or
 * without a location fix."
 *
 * `handleSave` never awaits the silent seed's own `stampLocation()` call -- it reads whatever
 * `selectedLocation` already holds the instant Save is tapped, and the seed's effect updates
 * that state in the background, independently, whenever its own fix (or last-known position, or
 * neither) resolves. So the save path itself does no new waiting this task could have added; what
 * this suite exists to catch is a change that accidentally wired the two together -- Save
 * awaiting the stamp directly, or awaiting a promise derived from it -- which would silently
 * reintroduce exactly the delay FR-005 forbids.
 *
 * The device's own GPS is mocked to never resolve, in both cases below, so a save that somehow
 * depended on it would hang for the rest of the test's timeout (15s, `jest.config.js`) rather
 * than for some plausible-looking number -- a save that is actually fast could not accidentally
 * make this pass.
 */

jest.mock('../../../services/LocationAskState', () => {
  const api = { askOnce: jest.fn(async () => {}), isEnabled: jest.fn(async () => true) };
  return { __esModule: true, default: api };
});

jest.mock('../../../services/LocationService', () => {
  const api = {
    // Granted so the seed actually attempts a fix in every case below -- what this suite needs
    // to prove is that Save does not wait on that attempt, not that it never happens.
    checkPermissions: jest.fn(async () => ({ foreground: 'granted' })),
    getCurrentLocation: jest.fn(),
    getLastKnownLocation: jest.fn(),
    reverseGeocode: jest.fn(async () => ({ formattedAddress: 'should never be called' })),
    extractLocationFromExif: jest.fn(() => null),
  };
  return {
    __esModule: true,
    default: api,
    LocationAccuracy: { LOWEST: 0, LOW: 1, BALANCED: 2, HIGH: 3, HIGHEST: 4, BEST_FOR_NAVIGATION: 5 },
  };
});

jest.mock('../../media/AudioRecorder', () => ({ AudioRecorder: () => null }));
jest.mock('../../media/CameraCapture', () => ({ CameraCapture: () => null }));
jest.mock('../../media/MediaPicker', () => ({
  MediaPicker: () => null,
  pickMedia: jest.fn(),
  MediaPickerType: {},
}));
jest.mock('../../media/VideoThumbnail', () => ({ VideoThumbnail: () => null }));
jest.mock('../../map/LocationPicker', () => ({ LocationPicker: () => null, LocationDisplay: () => null }));

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text, TextInput, TouchableOpacity } from 'react-native';

import { JournalComposeModal } from '../JournalComposeModal';
import LocationServiceDefault from '../../../services/LocationService';
import CaptureLocation from '../../../services/CaptureLocation';

/**
 * `CaptureLocation.js`'s own `FIX_TIMEOUT_MS` -- not exported, so named again here as the
 * sanity-check upper bound the task brief asks for. A save landing anywhere near it, let alone
 * past it, would mean Save itself started waiting on the device fix.
 */
const FIX_TIMEOUT_MS = 4000;

let trees = [];

const render = async () => {
  let tree;
  const saved = [];
  await act(async () => {
    tree = create(
      <JournalComposeModal visible onClose={jest.fn()} onSave={(payload) => saved.push(payload)} />,
    );
  });
  tree.__saved = saved;
  trees.push(tree);
  return tree;
};

const pressableWithText = (tree, label) => {
  const matches = tree.root
    .findAllByType(TouchableOpacity)
    .filter((node) => node.findAllByType(Text).some((t) =>
      (Array.isArray(t.props.children) ? t.props.children.join('') : t.props.children) === label,
    ));
  return matches[matches.length - 1];
};

const typeText = async (tree, text) => {
  await act(async () => {
    tree.root.findAllByType(TextInput)[0].props.onChangeText(text);
  });
};

/** Taps Save, and how long tapping it took to resolve, measured around the tap alone. */
const timedSave = async (tree) => {
  const target = pressableWithText(tree, 'Save');
  expect(target).toBeDefined();
  const start = Date.now();
  await act(async () => {
    target.props.onPress();
  });
  const elapsed = Date.now() - start;
  expect(tree.__saved).toHaveLength(1);
  return { payload: tree.__saved[0], elapsed };
};

beforeEach(() => {
  jest.clearAllMocks();
  CaptureLocation.clearCachedLocation();
  CaptureLocation.setCaptureEnabled(true);
  // Both never resolve: a save that depended on either, directly or indirectly, would never
  // complete at all inside this test's own timeout, not just arrive late.
  LocationServiceDefault.getCurrentLocation.mockImplementation(() => new Promise(() => {}));
  LocationServiceDefault.getLastKnownLocation.mockImplementation(() => new Promise(() => {}));
});

afterEach(() => {
  trees.forEach((tree) => { try { act(() => tree.unmount()); } catch { /* already gone */ } });
  trees = [];
});

it('saves well within the device fix timeout when no fix ever arrives', async () => {
  const tree = await render();
  await typeText(tree, 'Written while the GPS is still thinking about it.');

  const { payload, elapsed } = await timedSave(tree);

  // FR-005: no fix, and nothing was withheld for it -- the entry still saved, with no location
  // (`selectedLocation`'s own initial `null`, carried straight through).
  expect(payload.location).toBeNull();
  expect(elapsed).toBeLessThan(FIX_TIMEOUT_MS / 2);
});

it('saves just as fast once a fix has already landed, not slower for having one', async () => {
  // A fix that resolves on this test's very next microtask -- about as fast a real fix could
  // ever be -- so the seed's own effect has very likely already set `selectedLocation` by the
  // time Save is tapped, without this test needing to depend on exactly how many ticks that
  // takes.
  LocationServiceDefault.getCurrentLocation.mockResolvedValue({
    latitude: 1, longitude: 1, accuracy: 1, timestamp: 1,
  });

  const tree = await render();
  await typeText(tree, 'Written once a fix was already in hand.');

  const { elapsed } = await timedSave(tree);

  expect(elapsed).toBeLessThan(FIX_TIMEOUT_MS / 2);
});
