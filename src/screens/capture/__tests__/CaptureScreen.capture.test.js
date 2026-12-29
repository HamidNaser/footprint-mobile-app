/**
 * 098 T019/T022 (FR-002, FR-004, FR-016): every piece `CaptureScreen` captures -- a note from
 * Type, a clip from the voice bar, a photo or a video from the camera -- is stamped through
 * `CaptureLocation.withLocation` at its one call site, `addCapturedPiece`
 * (confirmed by Task 1's own reading of this file). That module is Task 4's enhanced one,
 * already returning `capturedAt` on every coordinate it hands back (`toCoordinate`); what this
 * suite exists to prove, rather than assume, is whether that `capturedAt` actually reaches the
 * piece this screen stores -- end to end, through the *real* `CaptureLocation` module, not the
 * faithful-but-different stand-in `CaptureScreen.test.js` and `CaptureScreen.ask.test.js` use for
 * their own purposes (driving the screen's mechanics and its permission ask, neither of which is
 * about whether a real coordinate's own `capturedAt` survives the trip).
 *
 * `CaptureScreen.js` never passes a second (`existing`) argument to `withLocation` at that call
 * site, and none of `handleType`/`handleClip`/`handleShot` ever set a piece's own `location`
 * before `addCapturedPiece` sees it (confirmed by Task 1's reading and re-read here) -- so the
 * "existing" branch of `withLocation`, which could in principle need a `capturedAt` backfilled
 * when it is missing one, is unreachable from this screen. These cases exist to prove the
 * reachable path carries `capturedAt`, which is what decides whether T022 needs any production
 * code here at all.
 */

jest.mock('../../../services/CaptureDraftStore', () => {
  const store = {
    DraftSlot: { NEW: 'new', EDIT: 'edit' },
    TEXT_DEBOUNCE_MS: 500,
    slotDirectory: (slot) => `file:///documents/capture-drafts/${slot}/`,
    draftIdentity: (pieces = []) =>
      pieces.length && pieces.every((piece) => piece?.localId)
        ? pieces.map((piece) => piece.localId).join('|')
        : null,
    load: jest.fn(async () => null),
    addPiece: jest.fn(async (slot, piece) => piece),
    removePiece: jest.fn(async () => null),
    updateText: jest.fn(() => null),
    flush: jest.fn(async () => {}),
    startEdit: jest.fn(async (entryLocalId, pieces = []) => ({ id: 'edit', entryLocalId, pieces })),
    getEditFor: jest.fn(async () => null),
    discard: jest.fn(async () => {}),
    clearAfterSave: jest.fn(async () => true),
  };
  return { __esModule: true, ...store, default: store };
});

jest.mock('../../../sync/SyncQueue', () => {
  const queue = {
    enqueue: jest.fn(async () => {}),
    enqueueBatch: jest.fn(async () => {}),
    getPendingOperations: jest.fn(async () => []),
    hasPendingOperations: jest.fn(async () => false),
  };
  return {
    __esModule: true,
    SyncQueue: queue,
    default: queue,
    SyncOperationType: { CREATE_ENTRY: 'CREATE_ENTRY', UPDATE_ENTRY: 'UPDATE_ENTRY' },
    OperationStatus: { PENDING: 'pending' },
  };
});

jest.mock('../../../services/SettingsService', () => {
  const service = {
    getOrCreateDefaultJournal: jest.fn(async () => 'journal-1'),
    getDefaultJournalId: jest.fn(async () => 'journal-1'),
  };
  return { __esModule: true, SettingsService: service, default: service };
});

jest.mock('../../../services/JournalService', () => {
  const service = { getEntry: jest.fn(async () => null) };
  return { __esModule: true, JournalService: service, default: service };
});

jest.mock('../../../context/AuthContext', () => ({
  __esModule: true,
  useAuth: jest.fn(() => ({
    user: { id: 'user-1' },
    accessToken: 'test-access-token-1',
    isAuthenticated: true,
  })),
}));

jest.mock('../../../hooks/useJournal', () => {
  const createEntry = jest.fn(async () => ({ localId: 'entry-1', date: '2026-11-08' }));
  const updateEntry = jest.fn(async () => ({ localId: 'entry-1' }));
  const deleteEntry = jest.fn(async () => undefined);
  const useJournal = jest.fn(() => ({
    createEntry, updateEntry, deleteEntry, entries: [], loading: false, error: null,
  }));
  return { __esModule: true, useJournal };
});

jest.mock('../../../components/capture/SaveAudienceSheet', () => ({
  __esModule: true, default: () => null, SaveAudienceSheet: () => null, AUDIENCE_OPTIONS: [],
}));

jest.mock('../../../components/journal/CalendarSheetBody', () => ({
  __esModule: true, default: () => null, CalendarSheetBody: () => null, CALENDAR_SHEET_COLOURS: {},
}));

jest.mock('../../../components/map/LocationPicker', () => ({
  __esModule: true, default: () => null, LocationPicker: () => null,
}));

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  const actual = jest.requireActual('react-native-safe-area-context');
  return {
    ...actual,
    useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }),
    SafeAreaView: (props) => ReactLib.createElement(View, { ...props, testID: 'lib-safe-area-view' }),
  };
});

// 098 T015: the permission ask is a different concern, covered by CaptureScreen.ask.test.js.
jest.mock('../../../services/LocationAskState', () => {
  const api = { askOnce: jest.fn(async () => {}), isEnabled: jest.fn(async () => true) };
  return { __esModule: true, default: api };
});

/**
 * The only thing stubbed below `CaptureLocation` itself: the device's own GPS. Real
 * `CaptureLocation.withLocation`/`stampLocation` run untouched -- a `capturedAt` on the piece
 * this screen stores is proof the real module's `toCoordinate` reached the real call site, not
 * proof that a hand-written stand-in agrees with itself (unlike `CaptureScreen.test.js`, which
 * mocks `CaptureLocation` wholesale for its own, different, purposes).
 */
jest.mock('../../../services/LocationService', () => {
  const api = {
    getCurrentLocation: jest.fn(),
    getLastKnownLocation: jest.fn(async () => null),
    extractLocationFromExif: jest.fn(() => null),
  };
  return {
    __esModule: true,
    default: api,
    LocationAccuracy: { LOWEST: 0, LOW: 1, BALANCED: 2, HIGH: 3, HIGHEST: 4, BEST_FOR_NAVIGATION: 5 },
  };
});

jest.mock('../../../components/capture/VoiceRecorderBar', () => {
  const ReactLib = require('react');
  const { View, Text, TouchableOpacity } = require('react-native');

  let clips = 0;

  const Mock = (props) => {
    const [recording, setRecording] = ReactLib.useState(false);

    const start = () => {
      setRecording(true);
      props.onRecordingChange?.(true);
    };

    const stop = () => {
      clips += 1;
      setRecording(false);
      props.onRecordingChange?.(false);
      props.onClip?.({
        uri: `file:///cache/clip-${clips}.m4a`,
        duration: 30 + clips,
        waveform: [0.3, 0.6, 0.2],
        capturedAt: `2026-11-08T0${7 + clips}:00:00.000Z`,
      });
    };

    if (!recording) {
      return (
        <TouchableOpacity testID="voice-record-button" style={props.style} onPress={start}>
          <Text>Voice</Text>
        </TouchableOpacity>
      );
    }
    return (
      <View testID="voice-recorder-bar" style={props.style}>
        <TouchableOpacity testID="voice-stop-button" onPress={stop}><Text>Stop</Text></TouchableOpacity>
      </View>
    );
  };

  Mock.displayName = 'VoiceRecorderBarMock';
  return { __esModule: true, default: Mock, MAX_CLIP_MS: 5 * 60 * 1000 };
});

jest.mock('../../../components/capture/DualShutterCamera', () => {
  const ReactLib = require('react');
  const { View, TouchableOpacity } = require('react-native');

  let shots = 0;

  const Mock = (props) => {
    const photo = () => {
      shots += 1;
      props.onShot?.({
        kind: 'photo',
        uri: `file:///cache/photo-${shots}.jpg`,
        width: 4032,
        height: 3024,
        capturedAt: '2026-11-08T08:57:00.000Z',
      });
    };

    return (
      <View testID="dual-shutter-camera" style={props.style}>
        <TouchableOpacity testID="camera-close-button" onPress={props.onClose} />
        <TouchableOpacity testID="camera-photo-button" onPress={photo} />
        <TouchableOpacity testID="camera-done-button" onPress={props.onDone} />
      </View>
    );
  };

  Mock.displayName = 'DualShutterCameraMock';
  return { __esModule: true, default: Mock };
});

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Alert, AppState, Linking, TextInput } from 'react-native';

import CaptureDraftStore from '../../../services/CaptureDraftStore';
import { JournalService } from '../../../services/JournalService';
import LocationServiceDefault from '../../../services/LocationService';
import CaptureLocation from '../../../services/CaptureLocation';
import CaptureScreen from '../CaptureScreen';

global.IS_REACT_ACT_ENVIRONMENT = true;

let trees = [];
let navigation;

const render = async (params = { mode: 'new' }) => {
  let tree;
  await act(async () => {
    tree = renderer.create(<CaptureScreen route={{ params }} navigation={navigation} />);
  });
  trees.push(tree);
  return tree;
};

const pressable = (tree, testID) =>
  tree.root.findAll((n) => n.props?.testID === testID && typeof n.props?.onPress === 'function')[0];

const tap = async (tree, testID) => {
  const target = pressable(tree, testID);
  expect(target).toBeDefined();
  await act(async () => { target.props.onPress(); });
};

beforeEach(() => {
  jest.clearAllMocks();
  CaptureLocation.clearCachedLocation();
  CaptureLocation.setCaptureEnabled(true);
  LocationServiceDefault.getLastKnownLocation.mockResolvedValue(null);
  JournalService.getEntry.mockImplementation(async () => null);

  navigation = {
    goBack: jest.fn(),
    navigate: jest.fn(),
    replace: jest.fn(),
    dispatch: jest.fn(),
    setOptions: jest.fn(),
    getState: jest.fn(() => ({ routeNames: ['Main', 'Capture'] })),
    addListener: jest.fn(() => () => {}),
  };

  jest.spyOn(AppState, 'addEventListener').mockImplementation(() => ({ remove: jest.fn() }));
  jest.spyOn(TextInput.prototype, 'focus').mockImplementation(() => {});
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(Linking, 'openSettings').mockImplementation(() => {});
  const printWarn = console.warn;
  const printError = console.error;
  const mine = (args) => typeof args[0] === 'string' && args[0].startsWith('[CaptureScreen]');
  jest.spyOn(console, 'warn').mockImplementation((...args) => { if (!mine(args)) printWarn(...args); });
  jest.spyOn(console, 'error').mockImplementation((...args) => { if (!mine(args)) printError(...args); });
});

afterEach(() => {
  trees.forEach((tree) => {
    try { act(() => tree.unmount()); } catch { /* already gone */ }
  });
  trees = [];
  jest.restoreAllMocks();
});

describe('every piece CaptureScreen stores carries capturedAt on its location (T022)', () => {
  it('stamps a typed note with a live fix, carrying capturedAt on its location', async () => {
    LocationServiceDefault.getCurrentLocation.mockResolvedValue({
      latitude: 51.5, longitude: -0.12, accuracy: 8, timestamp: 1_700_000_000_000,
    });

    const tree = await render();
    await tap(tree, 'capture-type-button');

    expect(CaptureDraftStore.addPiece).toHaveBeenCalledTimes(1);
    const [, piece] = CaptureDraftStore.addPiece.mock.calls[0];
    expect(piece.kind).toBe('text');
    // The piece's own instant (research R8) -- unaffected by this task, checked only so a
    // regression there would not be mistaken for a location problem.
    expect(typeof piece.capturedAt).toBe('string');
    expect(piece.location).toMatchObject({
      lat: 51.5, lng: -0.12, accuracy: 8, capturedAt: new Date(1_700_000_000_000).toISOString(),
    });
  });

  it('stamps a photo the same way', async () => {
    LocationServiceDefault.getCurrentLocation.mockResolvedValue({
      latitude: 48.85, longitude: 2.35, accuracy: 10, timestamp: 1_700_000_500_000,
    });

    const tree = await render();
    await tap(tree, 'capture-camera-button');
    await tap(tree, 'camera-photo-button');

    expect(CaptureDraftStore.addPiece).toHaveBeenCalledTimes(1);
    const [, piece] = CaptureDraftStore.addPiece.mock.calls[0];
    expect(piece.kind).toBe('photo');
    expect(piece.location.capturedAt).toBe(new Date(1_700_000_500_000).toISOString());
  });

  it('stamps a voice clip the same way', async () => {
    LocationServiceDefault.getCurrentLocation.mockResolvedValue({
      latitude: 40.7, longitude: -74.0, accuracy: 15, timestamp: 1_700_000_900_000,
    });

    const tree = await render();
    await tap(tree, 'voice-record-button');
    await tap(tree, 'voice-stop-button');

    expect(CaptureDraftStore.addPiece).toHaveBeenCalledTimes(1);
    const [, piece] = CaptureDraftStore.addPiece.mock.calls[0];
    expect(piece.kind).toBe('audio');
    expect(piece.location.capturedAt).toBe(new Date(1_700_000_900_000).toISOString());
  });

  it("carries the LAST-KNOWN fix's own timestamp, not the moment it was asked for (FR-016)", async () => {
    LocationServiceDefault.getCurrentLocation.mockRejectedValue(new Error('cold GPS'));
    LocationServiceDefault.getLastKnownLocation.mockResolvedValue({
      latitude: 1, longitude: 2, accuracy: 50, timestamp: 1_600_000_000_000,
    });

    const tree = await render();
    await tap(tree, 'capture-type-button');

    const [, piece] = CaptureDraftStore.addPiece.mock.calls[0];
    expect(piece.location.capturedAt).toBe(new Date(1_600_000_000_000).toISOString());
  });

  it('with no fix at all, the piece still carries its own capturedAt, with no location key (FR-005)', async () => {
    LocationServiceDefault.getCurrentLocation.mockRejectedValue(new Error('no signal'));
    LocationServiceDefault.getLastKnownLocation.mockResolvedValue(null);

    const tree = await render();
    await tap(tree, 'capture-type-button');

    const [, piece] = CaptureDraftStore.addPiece.mock.calls[0];
    expect(typeof piece.capturedAt).toBe('string');
    expect(piece.location).toBeUndefined();
  });
});
