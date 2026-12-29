/**
 * 098 T019/T021 (FR-002, FR-004, FR-005, FR-016; Acceptance Scenarios 1-4 of US2):
 * `JournalComposeModal`'s silent seed stamps a NEW entry with the device's own position, through
 * `CaptureLocation.stampLocation()`, instead of the old `LocationService.getCurrentLocation()` +
 * `reverseGeocode()` pair.
 *
 * `CaptureLocation` itself is NOT mocked here -- its own file's tests already cover
 * `stampLocation`'s fix/last-known/none fallback chain and its `capturedAt` stamping in
 * isolation, and `JournalComposeModal.ask.test.js` already covers the separate concern of
 * `LocationAskState.askOnce` being called. What only this file can prove is that the real
 * `stampLocation()` result actually reaches `selectedLocation`, and from there the saved
 * `location` on the entry and on each block -- end to end, through the production code path,
 * not through a stand-in that agrees with itself.
 *
 * Covered here:
 *   - a brand-new text entry carries `{lat, lng, accuracy, capturedAt}` from a live fix
 *     (Acceptance Scenario 1);
 *   - the same for a brand-new audio-only and video-only entry, since the handlers that stamp
 *     them (`handleAudioComplete`, `handleCameraCapture`) are unaffected by T021 but T019's own
 *     text names "text, audio and video" together;
 *   - a photo's own EXIF coordinate wins over the phone's current position (Acceptance
 *     Scenario 2), unchanged by this task (`mediaLocation` in `handleSave` is untouched) but
 *     re-proven here against the real `stampLocation` path it now competes with;
 *   - the last-known position is used, and the save is never held up, when there is no live fix
 *     (Acceptance Scenario 3);
 *   - a location picked by hand is never replaced by the auto-seed, even when the seed resolves
 *     afterwards (Acceptance Scenario 4);
 *   - `LocationService.reverseGeocode` is never called for a new entry (FR-016).
 */

jest.mock('../../../services/LocationAskState', () => {
  const api = { askOnce: jest.fn(async () => {}), isEnabled: jest.fn(async () => true) };
  return { __esModule: true, default: api };
});

/**
 * The only thing stubbed below `CaptureLocation`: the device's own GPS. The real
 * `CaptureLocation.stampLocation`/`withLocation` run untouched, so a `capturedAt` reaching the
 * saved payload is proof the real module's `toCoordinate` reached production's one call site,
 * not proof that a hand-written stand-in agrees with itself.
 */
jest.mock('../../../services/LocationService', () => {
  const api = {
    // "Never prompts on open": the silent seed gates on this before ever reaching
    // `stampLocation()`. Defaults to granted so most cases below exercise the stamp itself;
    // the "no permission" describe block below overrides it per case.
    checkPermissions: jest.fn(async () => ({ foreground: 'granted' })),
    getCurrentLocation: jest.fn(),
    getLastKnownLocation: jest.fn(async () => null),
    // FR-016: the phone must never look up a place name for a new entry's silent seed. Present
    // (not omitted) so a test can assert it was never reached, rather than merely never crashed.
    reverseGeocode: jest.fn(async () => ({ formattedAddress: 'should never be called' })),
    extractLocationFromExif: jest.fn(() => null),
  };
  return {
    __esModule: true,
    default: api,
    LocationAccuracy: { LOWEST: 0, LOW: 1, BALANCED: 2, HIGH: 3, HIGHEST: 4, BEST_FOR_NAVIGATION: 5 },
  };
});

jest.mock('../../media/MediaPicker', () => ({
  MediaPicker: () => null,
  pickMedia: jest.fn(),
  MediaPickerType: {},
}));

jest.mock('../../media/VideoThumbnail', () => ({ VideoThumbnail: () => null }));

jest.mock('../../media/AudioRecorder', () => {
  const ReactLib = require('react');
  const { View, TouchableOpacity } = require('react-native');

  const Mock = (props) => (
    <View testID="audio-recorder-mock">
      <TouchableOpacity
        testID="audio-recorder-finish"
        onPress={() => props.onRecordingComplete?.(Mock.nextRecording)}
      />
    </View>
  );
  Mock.nextRecording = { uri: 'file:///cache/clip.m4a', duration: 12 };
  return { __esModule: true, AudioRecorder: Mock };
});

jest.mock('../../media/CameraCapture', () => {
  const ReactLib = require('react');
  const { View, TouchableOpacity } = require('react-native');

  const Mock = (props) => (
    <View testID="camera-capture-mock">
      <TouchableOpacity testID="camera-capture-shoot" onPress={() => props.onCapture?.(Mock.nextMedia)} />
      <TouchableOpacity testID="camera-capture-done" onPress={() => props.onDone?.()} />
    </View>
  );
  Mock.nextMedia = { uri: 'file:///cache/photo.jpg', type: 'photo' };
  return { __esModule: true, CameraCapture: Mock };
});

jest.mock('../../map/LocationPicker', () => {
  const ReactLib = require('react');
  const { View, TouchableOpacity } = require('react-native');

  const Mock = (props) => {
    if (!props.visible) return null;
    return (
      <View testID="location-picker-mock">
        <TouchableOpacity
          testID="location-picker-select"
          onPress={() => {
            props.onSelect?.(Mock.nextPlace);
            props.onClose?.();
          }}
        />
      </View>
    );
  };
  Mock.nextPlace = { lat: 10, lng: 20, name: 'Hand-picked place' };
  return { __esModule: true, LocationPicker: Mock, LocationDisplay: () => null };
});

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text, TextInput, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { JournalComposeModal } from '../JournalComposeModal';
import LocationServiceDefault from '../../../services/LocationService';
import CaptureLocation from '../../../services/CaptureLocation';
import { CameraCapture } from '../../media/CameraCapture';
import { AudioRecorder } from '../../media/AudioRecorder';
import { LocationPicker } from '../../map/LocationPicker';

let trees = [];

/** Renders with an `onSave` that records every payload onto the tree itself. */
const render = async (props = {}) => {
  let tree;
  const saved = [];
  await act(async () => {
    tree = create(
      <JournalComposeModal
        visible
        onClose={jest.fn()}
        onSave={(payload) => saved.push(payload)}
        {...props}
      />,
    );
  });
  tree.__saved = saved;
  trees.push(tree);
  return tree;
};

/** Lets every pending microtask in the stamp's own await chain settle. */
const flush = async (tree) => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
  return tree;
};

/** A toolbar button is only reachable by the icon inside it -- none of them carry a testID. */
const iconButton = (tree, ...names) =>
  tree.root
    .findAllByType(TouchableOpacity)
    .find((node) => node.findAllByType(Ionicons).some((icon) => names.includes(icon.props.name)));

const tapIcon = async (tree, ...names) => {
  const target = iconButton(tree, ...names);
  expect(target).toBeDefined();
  await act(async () => { target.props.onPress(); });
};

const tapTestId = async (tree, testID) => {
  const target = tree.root.findAll(
    (n) => n.props?.testID === testID && typeof n.props?.onPress === 'function',
  )[0];
  expect(target).toBeDefined();
  await act(async () => { target.props.onPress(); });
};

/** The innermost pressable showing this label. */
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

/** Taps Save and returns the payload `render`'s `onSave` recorded. */
const save = async (tree) => {
  const target = pressableWithText(tree, 'Save');
  expect(target).toBeDefined();
  await act(async () => {
    target.props.onPress();
  });
  expect(tree.__saved).toHaveLength(1);
  return tree.__saved[0];
};

beforeEach(() => {
  jest.clearAllMocks();
  CaptureLocation.clearCachedLocation();
  CaptureLocation.setCaptureEnabled(true);
  // `.mockResolvedValue(...)` replaces the implementation permanently, not just for the test
  // that calls it (unlike `mockClear`/`clearAllMocks`, which leave it in place) -- reasserted
  // fresh here so a later test is never left reading a `foreground` an earlier one set.
  LocationServiceDefault.checkPermissions.mockResolvedValue({ foreground: 'granted' });
  LocationServiceDefault.getLastKnownLocation.mockResolvedValue(null);
  CameraCapture.nextMedia = { uri: 'file:///cache/photo.jpg', type: 'photo' };
  AudioRecorder.nextRecording = { uri: 'file:///cache/clip.m4a', duration: 12 };
  LocationPicker.nextPlace = { lat: 10, lng: 20, name: 'Hand-picked place' };
});

afterEach(() => {
  trees.forEach((tree) => { try { act(() => tree.unmount()); } catch { /* already gone */ } });
  trees = [];
});

describe('a new entry carries {lat, lng, accuracy, capturedAt} from a live fix (Acceptance Scenario 1)', () => {
  beforeEach(() => {
    LocationServiceDefault.getCurrentLocation.mockResolvedValue({
      latitude: 51.5074,
      longitude: -0.1278,
      accuracy: 8,
      timestamp: 1_700_000_000_000,
    });
  });

  it('on a text-only entry', async () => {
    const tree = await render();
    await flush(tree);
    await typeText(tree, 'Walked along the river today.');

    const payload = await save(tree);

    expect(payload.location).toMatchObject({
      lat: 51.5074,
      lng: -0.1278,
      accuracy: 8,
      capturedAt: new Date(1_700_000_000_000).toISOString(),
    });
    // FR-016: no name is looked up on the phone.
    expect(payload.location.name).toBeUndefined();

    const textBlock = payload.contentBlocks.find((b) => b.type === 'text');
    expect(textBlock.location).toMatchObject({
      lat: 51.5074,
      lng: -0.1278,
      accuracy: 8,
      capturedAt: new Date(1_700_000_000_000).toISOString(),
    });
  });

  it('on an audio-only entry', async () => {
    const tree = await render();
    await flush(tree);

    await tapIcon(tree, 'mic-outline');
    await tapTestId(tree, 'audio-recorder-finish');

    const payload = await save(tree);

    const audioBlock = payload.contentBlocks.find((b) => b.type === 'audio');
    expect(audioBlock).toBeDefined();
    expect(audioBlock.location).toMatchObject({
      lat: 51.5074,
      lng: -0.1278,
      accuracy: 8,
      capturedAt: new Date(1_700_000_000_000).toISOString(),
    });
  });

  it('on a video-only entry', async () => {
    const tree = await render();
    await flush(tree);

    CameraCapture.nextMedia = { uri: 'file:///cache/clip.mov', type: 'video' };
    await tapIcon(tree, 'camera-outline');
    await tapTestId(tree, 'camera-capture-shoot');
    await tapTestId(tree, 'camera-capture-done');

    const payload = await save(tree);

    const videoBlock = payload.contentBlocks.find((b) => b.type === 'video');
    expect(videoBlock).toBeDefined();
    expect(videoBlock.media[0].location).toMatchObject({
      lat: 51.5074,
      lng: -0.1278,
      accuracy: 8,
      capturedAt: new Date(1_700_000_000_000).toISOString(),
    });
  });
});

describe('FR-016: the phone no longer looks up a place name for a new entry', () => {
  it('never calls LocationService.reverseGeocode', async () => {
    LocationServiceDefault.getCurrentLocation.mockResolvedValue({
      latitude: 1, longitude: 2, accuracy: 3, timestamp: 4,
    });

    const tree = await render();
    await flush(tree);
    await typeText(tree, 'A note with a position but no looked-up name.');
    await save(tree);

    expect(LocationServiceDefault.reverseGeocode).not.toHaveBeenCalled();
  });
});

describe("a photo's own place wins over the phone's position (Acceptance Scenario 2)", () => {
  it('keeps the EXIF coordinate, not the device fix', async () => {
    LocationServiceDefault.getCurrentLocation.mockResolvedValue({
      latitude: 0, longitude: 0, accuracy: 1, timestamp: 100,
    });
    const EXIF_PLACE = { lat: 48.8566, lng: 2.3522 };
    LocationServiceDefault.extractLocationFromExif.mockImplementation((exif) =>
      exif?.hasGps ? EXIF_PLACE : null,
    );
    CameraCapture.nextMedia = {
      uri: 'file:///cache/photo.jpg',
      type: 'photo',
      exif: { hasGps: true },
    };

    const tree = await render();
    await flush(tree);

    await tapIcon(tree, 'camera-outline');
    await tapTestId(tree, 'camera-capture-shoot');
    await tapTestId(tree, 'camera-capture-done');

    const payload = await save(tree);

    const photosBlock = payload.contentBlocks.find((b) => b.type === 'photos');
    expect(photosBlock).toBeDefined();
    expect(photosBlock.media[0].location).toEqual(EXIF_PLACE);
  });
});

describe('no live fix (Acceptance Scenario 3)', () => {
  it('uses the last-known position, with its own capture time, when there is no live fix', async () => {
    LocationServiceDefault.getCurrentLocation.mockRejectedValue(new Error('cold GPS'));
    LocationServiceDefault.getLastKnownLocation.mockResolvedValue({
      latitude: 5, longitude: 6, accuracy: 40, timestamp: 1_600_000_000_000,
    });

    const tree = await render();
    await flush(tree);
    await typeText(tree, 'Written with a stale fix.');

    const payload = await save(tree);

    expect(payload.location).toMatchObject({
      lat: 5, lng: 6, accuracy: 40, capturedAt: new Date(1_600_000_000_000).toISOString(),
    });
  });

  it('carries no location at all, and still saves promptly, when there is no fix of any kind', async () => {
    LocationServiceDefault.getCurrentLocation.mockRejectedValue(new Error('no signal'));
    LocationServiceDefault.getLastKnownLocation.mockResolvedValue(null);

    const tree = await render();
    await flush(tree);
    await typeText(tree, 'Written with no position at all.');

    const payload = await save(tree);

    // `selectedLocation` never left its initial `null` -- a real "no place" distinct from the
    // `undefined` a manually-cleared location sends (`onRemove`'s own `setSelectedLocation(null)`
    // takes the same value, by design).
    expect(payload.location).toBeNull();
  });
});

describe('never prompts on open -- the seed never reaches the device fix without permission already granted', () => {
  /**
   * The old effect gated its own fetch behind a fresh `checkPermissions()` read, specifically
   * so a silent, no-button-pressed moment could never itself trigger the live system permission
   * box (`LocationService.getCurrentLocation()`'s own fallback to `requestPermissions()`
   * whenever its cached status is not `granted` -- a fallback with no "ask once, ever" gate of
   * its own, unlike `LocationAskState.askOnce()`). `stampLocation()` replaced the *fetch*, not
   * that gate -- these cases prove the gate is still there, not just that nothing crashes.
   */
  it.each([
    ['undetermined', 'undetermined'],
    ['denied', 'denied'],
  ])('never calls getCurrentLocation when permission is %s', async (_label, foreground) => {
    LocationServiceDefault.checkPermissions.mockResolvedValue({ foreground });

    const tree = await render();
    await flush(tree);
    await typeText(tree, 'Written with no permission yet.');

    const payload = await save(tree);

    // The distinguishing signal: not merely that nothing crashed (the catch below would also
    // swallow a `stampLocation` throw), but that the device fix was never reached at all.
    expect(LocationServiceDefault.getCurrentLocation).not.toHaveBeenCalled();
    expect(payload.location).toBeNull();
  });

  it('checks permission exactly once, before the fix, when permission is already granted', async () => {
    LocationServiceDefault.getCurrentLocation.mockResolvedValue({
      latitude: 1, longitude: 1, accuracy: 1, timestamp: 1,
    });

    const tree = await render();
    await flush(tree);

    expect(LocationServiceDefault.checkPermissions).toHaveBeenCalledTimes(1);
    expect(LocationServiceDefault.getCurrentLocation).toHaveBeenCalledTimes(1);
  });
});

describe('a picked place is never replaced (Acceptance Scenario 4)', () => {
  it('keeps the hand-picked place even when the auto-seed resolves afterwards', async () => {
    let resolveFix;
    LocationServiceDefault.getCurrentLocation.mockImplementation(
      () => new Promise((resolve) => { resolveFix = resolve; }),
    );

    const tree = await render();

    // The person picks a place by hand while the phone is still trying for a fix.
    await tapIcon(tree, 'location-outline', 'location');
    await tapTestId(tree, 'location-picker-select');

    // Only now does the auto-seed's own fix resolve.
    await act(async () => {
      resolveFix({ latitude: 1, longitude: 1, accuracy: 1, timestamp: 1 });
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    await typeText(tree, 'Written after picking a place by hand.');
    const payload = await save(tree);

    expect(payload.location).toMatchObject({ lat: 10, lng: 20, name: 'Hand-picked place' });
  });
});
