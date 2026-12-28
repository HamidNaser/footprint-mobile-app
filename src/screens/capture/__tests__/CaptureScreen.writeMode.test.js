/**
 * 046 T012 -- the capture editor's WRITE mode: an imported memory, opened from the story backlog.
 *
 * Route params: `{ mode: 'edit', entryLocalId, writeMode: true, serverEntryId, memory }` (see
 * `writeParams`). What is pinned down here:
 *
 *   - the line "place · date · N photos" and "What do you remember?" are shown and are never
 *     part of what is saved (FR-010, FR-015, SC-005);
 *   - typing adds a new text piece; saving goes through `updateEntry` as any edit does;
 *   - a failed save keeps the words on screen and can be tried again (FR-016, US1-3);
 *   - after saving: Back to the list and Next, and the screen does not close (SC-002);
 *   - Skip calls the Hub, records it only when it worked, and opens the next memory; a failed
 *     Skip says so (FR-016);
 *   - Next opens a FRESH screen with `navigation.replace`, picked from the session list, and
 *     says when nothing is left (US1-5);
 *   - leaving with unsaved words asks first (FR-010).
 *
 * The mocks below are copied from `CaptureScreen.test.js` (same stand-ins, same reasons -- see
 * that file's header); only the story-backlog pieces are new.
 */

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Alert, AppState, Linking, TextInput } from 'react-native';

// ============================================================
// Mocks (shared with CaptureScreen.test.js)
// ============================================================

jest.mock('../../../services/CaptureDraftStore', () => {
  const slotDirectory = (slot) => `file:///documents/capture-drafts/${slot}/`;

  /**
   * The store's rule 1: media is copied somewhere durable *before* the piece is recorded,
   * and the piece comes back pointing at the copy. A piece with no file comes back as it was.
   */
  const stored = (slot, piece) =>
    piece?.uri ? { ...piece, uri: `${slotDirectory(slot)}${piece.localId}` } : piece;

  /**
   * What this stand-in is actually holding, slot by slot: the drafts, not the calls (T057).
   *
   * Half of the edit-mode contract is a **negative** -- nothing is written to the draft store
   * until the first change, and opening Edit and closing it again must leave no `edit` slot at
   * all (round-2 M5). `expect(startEdit).not.toHaveBeenCalled()` would prove only that one
   * function on one mock was not called, and would go on passing if the screen wrote the slot
   * through some other door. So the stand-in keeps the state the real store keeps, and the
   * cases below ask it what is in the slot rather than asking a spy what it was asked.
   *
   * It is deliberately only as faithful as the assertions need: one draft per slot, pieces
   * appended by `addPiece`, text replaced by `updateText`, the slot replaced by `startEdit` and
   * removed by `discard` and `clearAfterSave`. The real store's locking, debouncing, media
   * copying and cold-cache throw are its own file's tests.
   */
  const slots = new Map();

  const store = {
    DraftSlot: { NEW: 'new', EDIT: 'edit' },
    TEXT_DEBOUNCE_MS: 500,
    slotDirectory,
    /**
     * A pure function, so the real one is reproduced rather than stubbed: the screen compares
     * drafts with it, and a stub would make the comparison say whatever the mock felt like.
     * Null for anything unidentifiable, because a null must never match (see the store).
     */
    draftIdentity: (pieces = []) =>
      pieces.length && pieces.every((piece) => piece?.localId)
        ? pieces.map((piece) => piece.localId).join('|')
        : null,
    load: jest.fn(),
    addPiece: jest.fn(),
    removePiece: jest.fn(),
    updateText: jest.fn(),
    flush: jest.fn(),
    startEdit: jest.fn(),
    getEditFor: jest.fn(),
    discard: jest.fn(),
    clearAfterSave: jest.fn(),
    __stored: stored,
    /** Every slot the store is holding a draft for, as a plain object. */
    __slots: () => Object.fromEntries(slots),
    /** An unsaved edit of `entryLocalId` already in the slot, as a previous session left it. */
    __seedEdit: (entryLocalId, pieces, extra = {}) => {
      slots.set('edit', {
        id: 'edit',
        entryLocalId,
        pieces: pieces.map((piece) => ({ ...piece })),
        ...extra,
      });
    },
    __reset: () => {
      slots.clear();
      install();
    },
  };

  /** The default behaviour of every method, as `beforeEach` re-installs it. */
  const install = () => {
    store.load.mockImplementation(async () => null);
    store.addPiece.mockImplementation(async (slot, piece) => {
      const kept = stored(slot, piece);
      const draft = slots.get(slot) ?? { id: slot, entryLocalId: null, pieces: [] };
      slots.set(slot, { ...draft, pieces: [...draft.pieces, kept] });
      return kept;
    });
    // T072 gives `removePiece` its first caller, so the stand-in has to hold what the real one
    // holds rather than answer null. The real one (`CaptureDraftStore.js:373`) commits the row
    // without that piece and hands back the draft as it now stands -- null only when the slot
    // holds no draft at all, and the draft unchanged for a `localId` it does not list, so a
    // double tap cannot fail. FR-036's "the unsaved memory no longer lists the removed piece"
    // is a fact about the draft, not about a spy, so the cases below ask the slot.
    //
    // What it deliberately does **not** reproduce is the file deletion: that the store deletes
    // only media it copied itself, and logs rather than reports a file that will not delete, is
    // its own file's tests (T016/T017).
    store.removePiece.mockImplementation(async (slot, localId) => {
      const draft = slots.get(slot);
      if (!draft) return null;
      const next = {
        ...draft,
        pieces: draft.pieces.filter((piece) => piece.localId !== localId),
      };
      slots.set(slot, next);
      return next;
    });
    // Permissive on a slot it is not holding, as this mock has always been: the real store's
    // deliberate cold-cache throw is driven per-case, by the one case that is about it.
    store.updateText.mockImplementation((slot, localId, content) => {
      const draft = slots.get(slot);
      if (!draft) return null;
      const next = {
        ...draft,
        pieces: draft.pieces.map((piece) =>
          piece.localId === localId ? { ...piece, content } : piece,
        ),
      };
      slots.set(slot, next);
      return next;
    });
    store.flush.mockImplementation(async () => {});
    // Replaces the slot outright, which is how the real one takes a previous edit of a
    // different memory away, folder and all, on its way past.
    // 046: the real store keeps `baseUpdatedAt` with the draft (`CaptureDraftStore.startEdit`),
    // so the stand-in does too -- the cases below ask the slot what it is holding.
    store.startEdit.mockImplementation(async (entryLocalId, pieces = [], options = {}) => {
      const draft = {
        id: 'edit',
        entryLocalId,
        pieces: pieces.map((piece) => ({ ...piece })),
        baseUpdatedAt: options.baseUpdatedAt ?? null,
      };
      slots.set('edit', draft);
      return draft;
    });
    // An unsaved edit of a *different* memory is not this one's (the real `getEditFor`).
    store.getEditFor.mockImplementation(async (entryLocalId) => {
      const draft = slots.get('edit');
      return draft && draft.entryLocalId === entryLocalId ? draft : null;
    });
    store.discard.mockImplementation(async (slot) => {
      slots.delete(slot);
    });
    // Reports whether it let a draft go. `true` for the unconditional call the save makes;
    // the conditional call's own refusal is driven per-case where it matters.
    store.clearAfterSave.mockImplementation(async (slot) => {
      slots.delete(slot);
      return true;
    });
  };

  install();

  return { __esModule: true, ...store, default: store };
});

/**
 * FR-014's negative half, kept honest by a mock rather than by a promise.
 *
 * Nothing in the capture path imports the sync machinery today -- `CaptureScreen`,
 * `CaptureDraftStore`, `PieceList`, `CaptureDock` and `journalBlocks` between them name
 * `SyncQueue` nowhere, and nothing but the schema and the store itself touches the
 * `capture_drafts` table, while the push reads `sync_queue` and `journal_entries` (both
 * searched; see the task report). This mock is what turns that from a fact about today into
 * a test: an import added later that enqueues a draft fails here instead of shipping.
 */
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
    SyncOperationType: {
      CREATE_ENTRY: 'CREATE_ENTRY',
      UPDATE_ENTRY: 'UPDATE_ENTRY',
    },
    OperationStatus: { PENDING: 'pending' },
  };
});

jest.mock('../../../services/CaptureLocation', () => {
  /** What the next stamp finds, or null for "the satellites did not cooperate". */
  let place = null;

  // The real one adds `location` only when it has one, and returns the capture untouched
  // when it has not -- so a piece with no place has no `location` key at all.
  const withLocation = jest.fn(async (capture, existing = null) => {
    const found = existing?.lat != null ? existing : place;
    return found ? { ...capture, location: found } : capture;
  });
  const stampLocation = jest.fn(async () => place);

  const api = {
    withLocation,
    stampLocation,
    setCaptureEnabled: jest.fn(),
    isCaptureEnabled: jest.fn(() => true),
    clearCachedLocation: jest.fn(),
  };

  return {
    __esModule: true,
    ...api,
    default: api,
    __setPlace: (next) => {
      place = next;
    },
  };
});

jest.mock('../../../services/SettingsService', () => {
  const service = {
    getOrCreateDefaultJournal: jest.fn(async () => 'journal-1'),
    getDefaultJournalId: jest.fn(async () => 'journal-1'),
  };
  return { __esModule: true, SettingsService: service, default: service };
});

/**
 * The memory an edit opens (T057). `getEntry` is the only thing this screen asks of the
 * service -- the save goes through `useJournal`, as a new memory's does -- and the real one
 * reaches the repository, SQLite and the file system from a module-scope singleton.
 *
 * What `getEntry` hands back is the row as `JournalRepository.getByLocalId` has it, so the
 * cases below feed it real stored shapes: a photos block whose media item is the server's
 * (`{id, url}` and no `localPath`), a text block with its own `capturedAt`, and the `location`
 * block the old composer wrote.
 */
jest.mock('../../../services/JournalService', () => {
  const service = { getEntry: jest.fn(async () => null) };
  return { __esModule: true, JournalService: service, default: service };
});

/**
 * 098 (fix round after whole-branch review, Critical 1): the edit-mode mount effect now also
 * fetches `locationGuess` fresh from the Hub (`JournalApi.getEntry`, by the memory's own server
 * id), which reaches `ApiClient` -> `NetworkMonitor` -> `@react-native-community/netinfo`,
 * whose real native module throws on its first touch under jest. See
 * `CaptureScreen.test.js`'s own copy of this mock for the full explanation.
 */
jest.mock('../../../api/JournalApi', () => ({
  __esModule: true,
  JournalApi: {
    getEntry: jest.fn(async () => null),
    confirmLocationGuess: jest.fn(async () => ({})),
    removeLocationGuess: jest.fn(async () => ({})),
  },
}));

jest.mock('../../../context/AuthContext', () => ({
  __esModule: true,
  useAuth: jest.fn(() => ({ user: { id: 'user-1' }, isAuthenticated: true })),
}));

jest.mock('../../../hooks/useJournal', () => {
  const createEntry = jest.fn(async () => ({ localId: 'entry-1', date: '2026-11-08' }));
  const updateEntry = jest.fn(async () => ({ localId: 'entry-1' }));
  const useJournal = jest.fn(() => ({
    createEntry,
    updateEntry,
    entries: [],
    loading: false,
    error: null,
  }));
  return {
    __esModule: true,
    useJournal,
    __createEntry: createEntry,
    __updateEntry: updateEntry,
  };
});

jest.mock('../../../components/capture/VoiceRecorderBar', () => {
  const ReactLib = require('react');
  const { View, Text, TouchableOpacity } = require('react-native');

  let mounts = 0;
  let latest = null;
  let clips = 0;

  /**
   * Idle it is the dock's Voice button; recording it is the bar with Stop. One component,
   * both states, because a Voice tap that only revealed a bar would make FR-006's one tap
   * two. `onClip` is called and **not** awaited -- a rejected promise from the screen's
   * handler is invisible here, exactly as in the real component.
   */
  const Mock = (props) => {
    const [recording, setRecording] = ReactLib.useState(false);
    latest = props;

    ReactLib.useEffect(() => {
      mounts += 1;
    }, []);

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
        <TouchableOpacity testID="voice-stop-button" onPress={stop}>
          <Text>Stop</Text>
        </TouchableOpacity>
      </View>
    );
  };

  Mock.displayName = 'VoiceRecorderBarMock';

  return {
    __esModule: true,
    default: Mock,
    MAX_CLIP_MS: 5 * 60 * 1000,
    __props: () => latest,
    __mounts: () => mounts,
    __reset: () => {
      mounts = 0;
      latest = null;
      clips = 0;
    },
  };
});

jest.mock('../../../components/capture/DualShutterCamera', () => {
  const ReactLib = require('react');
  const { View, TouchableOpacity } = require('react-native');

  let mounts = 0;
  let latest = null;
  let shots = 0;

  /**
   * The real control structure: Close, Photo, Video, Done, no mode switch. Video starts on
   * one tap and stops on the next, so the tap count is counted against what the real
   * component asks for. There is no `onRecordingChange`: it is full screen and owns its own
   * indicator. `onShot` is called, not awaited.
   */
  const Mock = (props) => {
    const [recording, setRecording] = ReactLib.useState(false);
    latest = props;

    ReactLib.useEffect(() => {
      mounts += 1;
    }, []);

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

    const video = () => {
      if (!recording) {
        setRecording(true);
        return;
      }
      setRecording(false);
      shots += 1;
      // A video carries no width/height: `recordAsync` returns only `{ uri }`.
      props.onShot?.({
        kind: 'video',
        uri: `file:///cache/video-${shots}.mov`,
        duration: 12,
        capturedAt: '2026-11-08T09:00:00.000Z',
      });
    };

    return (
      <View testID="dual-shutter-camera" style={props.style}>
        <TouchableOpacity testID="camera-close-button" onPress={props.onClose} />
        <TouchableOpacity testID="camera-photo-button" onPress={photo} />
        <TouchableOpacity testID="camera-video-button" onPress={video} />
        <TouchableOpacity testID="camera-done-button" onPress={props.onDone} />
      </View>
    );
  };

  Mock.displayName = 'DualShutterCameraMock';

  return {
    __esModule: true,
    default: Mock,
    __props: () => latest,
    __mounts: () => mounts,
    __reset: () => {
      mounts = 0;
      latest = null;
      shots = 0;
    },
  };
});

jest.mock('../../../components/capture/SaveAudienceSheet', () => {
  const ReactLib = require('react');
  const { View, TouchableOpacity } = require('react-native');

  const AUDIENCE_OPTIONS = [
    { value: 'private', label: 'Only me' },
    { value: 'family', label: 'Family' },
    { value: 'friends', label: 'Friends' },
    { value: 'family_friends', label: 'Family & Friends' },
  ];

  /**
   * `{visible, onChoose, onDismiss, preSelected}`; one tap on an option saves.
   *
   * `preSelected` is surfaced as a testID rather than ignored, because which option opens
   * ticked is now a property of the route this screen was opened on: the Journal quick bar's
   * audience picker travels here (fix round 1 after the whole-branch review, Important 2).
   */
  const Mock = ({ visible, onChoose, onDismiss, preSelected }) => {
    if (!visible) return null;
    return (
      <View testID="audience-sheet">
        <View testID={`audience-sheet-preselected-${preSelected ?? 'none'}`} />
        {AUDIENCE_OPTIONS.map(({ value }) => (
          <TouchableOpacity
            key={value}
            testID={`audience-option-${value}`}
            onPress={() => onChoose?.(value)}
          />
        ))}
        <TouchableOpacity testID="audience-sheet-cancel-button" onPress={onDismiss} />
      </View>
    );
  };

  Mock.displayName = 'SaveAudienceSheetMock';

  return { __esModule: true, default: Mock, SaveAudienceSheet: Mock, AUDIENCE_OPTIONS };
});

// Task 10: the insets come from the hook (device: top 59, bottom 34), and the library's native
// SafeAreaView is replaced by a marker so the test can prove the screen no longer renders it.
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

// 098 T015: this suite is about WRITE mode, not the location permission ask -- stub it so a
// new-session mount here never reaches the real LocationAskState (its own file's tests cover it;
// `CaptureScreen.ask.test.js` covers that this screen calls it).
jest.mock('../../../services/LocationAskState', () => ({
  __esModule: true,
  default: { askOnce: jest.fn(async () => {}) },
}));

// ============================================================
// Mocks (046: the story backlog)
// ============================================================

jest.mock('../../../api/StoryBacklogApi', () => ({
  __esModule: true,
  getStoryBacklog: jest.fn(),
  skipStory: jest.fn(),
  unskipStory: jest.fn(),
}));

jest.mock('../../../services/openMemoryToWrite', () => {
  const openMemoryToWrite = jest.fn();
  return { __esModule: true, openMemoryToWrite, default: openMemoryToWrite };
});

import CaptureDraftStore from '../../../services/CaptureDraftStore';
import { JournalService } from '../../../services/JournalService';
import * as journalHook from '../../../hooks/useJournal';
import * as voiceBar from '../../../components/capture/VoiceRecorderBar';
import * as dualCamera from '../../../components/capture/DualShutterCamera';
import { getStoryBacklog, skipStory } from '../../../api/StoryBacklogApi';
import { openMemoryToWrite } from '../../../services/openMemoryToWrite';
import storyBacklogSession, { writeParams } from '../../../services/storyBacklogSession';
import CaptureScreen from '../CaptureScreen';

global.IS_REACT_ACT_ENVIRONMENT = true;

// ============================================================
// Fixtures and helpers
// ============================================================

const memory = (entryId, date, extra = {}) => ({
  entryId,
  journalId: 'j1',
  placeName: 'Toronto Zoo',
  date,
  datePrecision: 'day',
  photoCount: 22,
  thumbnailUrl: null,
  ...extra,
});

const ZOO = memory('srv-zoo', '2019-06-14');
const PARIS = memory('srv-paris', '2016-01-01', { placeName: 'Paris', photoCount: 3 });
const UNKNOWN = memory('srv-unknown', '2015-05-05', { placeName: null, photoCount: 1 });

const backlog = (memories = [ZOO, PARIS, UNKNOWN]) => ({
  count: memories.length,
  skippedCount: 0,
  latestImportId: 'b1',
  next: memories[0] ?? null,
  places: memories.map((m) => ({ placeId: m.placeName, placeName: m.placeName, memories: [m] })),
  skipped: [],
});

/** An imported memory as stored on the phone: photographs and no words. */
const importedEntry = (localId, serverId) => ({
  localId,
  serverId,
  journalId: 'journal-1',
  userId: 'user-1',
  date: '2019-06-14',
  datePrecision: 'day',
  visibility: 'private',
  syncStatus: 'synced',
  serverUpdatedAt: '2026-12-01T10:00:00.000Z',
  contentBlocks: [
    {
      id: 'b1',
      type: 'photos',
      media: [
        {
          localId: 'm1',
          id: 'media-1',
          url: 'https://media.example/1.jpg',
          thumbnailUrl: 'https://media.example/1-t.jpg',
          capturedAt: '2019-06-14T15:00:00.000Z',
        },
      ],
    },
  ],
});

const createEntry = journalHook.__createEntry;
const updateEntry = journalHook.__updateEntry;

let trees = [];
let navigation;
let listeners;

const render = async (params) => {
  let tree;
  await act(async () => {
    tree = renderer.create(<CaptureScreen route={{ params }} navigation={navigation} />);
  });
  trees.push(tree);
  return tree;
};

const openWriting = (m = ZOO, localId = 'loc-zoo') => {
  JournalService.getEntry.mockImplementation(async (id) =>
    id === localId ? importedEntry(localId, m.entryId) : null,
  );
  return render(writeParams({ localId }, m));
};

const nodeAt = (tree, testID) => tree.root.findAll((n) => n.props?.testID === testID)[0];
const has = (tree, testID) => tree.root.findAll((n) => n.props?.testID === testID).length > 0;
const textAt = (tree, testID) => {
  const node = nodeAt(tree, testID);
  if (!node) return undefined;
  const { children } = node.props;
  return Array.isArray(children) ? children.join('') : String(children);
};
const tap = async (tree, testID) => {
  const target = tree.root.findAll(
    (n) => n.props?.testID === testID && typeof n.props?.onPress === 'function',
  )[0];
  expect(target).toBeDefined();
  await act(async () => {
    await target.props.onPress();
  });
};
const noteInputs = (tree) =>
  Array.from(
    new Set(
      tree.root
        .findAll(
          (n) =>
            typeof n.props?.testID === 'string' &&
            n.props.testID.startsWith('piece-note-input-') &&
            n.props?.onChangeText,
        )
        .map((n) => n.props.testID),
    ),
  );
const type = async (tree, testID, value) => {
  const input = tree.root.findAll(
    (n) => n.props?.testID === testID && typeof n.props?.onChangeText === 'function',
  )[0];
  expect(input).toBeDefined();
  await act(async () => {
    input.props.onChangeText(value);
  });
};

/** Type words into a new note on the writing page. */
const writeWords = async (tree, words) => {
  await tap(tree, 'write-type-here');
  const [input] = noteInputs(tree);
  await type(tree, input, words);
};

/** What `beforeRemove` does with a leave, as react-navigation delivers it. */
const tryToLeave = async () => {
  const event = { preventDefault: jest.fn(), data: { action: { type: 'GO_BACK' } } };
  await act(async () => {
    (listeners.beforeRemove ?? []).forEach((listener) => listener(event));
  });
  return event;
};

/** Press the Alert button whose text matches. */
const answerAlert = async (label) => {
  const buttons = Alert.alert.mock.calls[Alert.alert.mock.calls.length - 1][2];
  const button = buttons.find((b) => b.text === label);
  expect(button).toBeDefined();
  await act(async () => {
    await button.onPress?.();
  });
};

const flush = async () => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

beforeEach(() => {
  jest.clearAllMocks();
  voiceBar.__reset();
  dualCamera.__reset();
  CaptureDraftStore.__reset();
  storyBacklogSession.reset();

  createEntry.mockImplementation(async () => ({ localId: 'entry-1' }));
  updateEntry.mockImplementation(async () => ({ localId: 'loc-zoo' }));
  JournalService.getEntry.mockImplementation(async () => null);
  getStoryBacklog.mockImplementation(async () => backlog());
  skipStory.mockImplementation(async () => {});
  openMemoryToWrite.mockImplementation(async (serverId) => ({
    localId: `loc-${serverId}`,
    serverId,
  }));

  listeners = {};
  navigation = {
    goBack: jest.fn(),
    navigate: jest.fn(),
    replace: jest.fn(),
    dispatch: jest.fn(),
    setOptions: jest.fn(),
    getState: jest.fn(() => ({ routeNames: ['Main', 'Capture'] })),
    addListener: jest.fn((event, listener) => {
      (listeners[event] = listeners[event] ?? []).push(listener);
      return () => {
        listeners[event] = listeners[event].filter((l) => l !== listener);
      };
    }),
  };

  jest.spyOn(AppState, 'addEventListener').mockImplementation(() => ({ remove: jest.fn() }));
  jest.spyOn(TextInput.prototype, 'focus').mockImplementation(() => {});
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(Linking, 'openSettings').mockImplementation(() => {});
  const printWarn = console.warn;
  const printError = console.error;
  const mine = (args) => typeof args[0] === 'string' && args[0].startsWith('[CaptureScreen]');
  jest.spyOn(console, 'warn').mockImplementation((...args) => {
    if (!mine(args)) printWarn(...args);
  });
  jest.spyOn(console, 'error').mockImplementation((...args) => {
    if (!mine(args)) printError(...args);
  });
});

afterEach(() => {
  trees.forEach((tree) => {
    try {
      act(() => tree.unmount());
    } catch {
      // Already gone.
    }
  });
  trees = [];
  jest.restoreAllMocks();
});

// ============================================================
// The page (FR-010, US1-1)
// ============================================================

describe('write mode: the page', () => {
  it('shows "place · date · N photos" and "What do you remember?"', async () => {
    const tree = await openWriting();

    expect(textAt(tree, 'write-memory-line')).toBe('Toronto Zoo · 14 June 2019 · 22 photos');
    expect(textAt(tree, 'write-question')).toBe('What do you remember?');
    expect(has(tree, 'write-skip-button')).toBe(true);
    expect(has(tree, 'write-next-button')).toBe(true);
    // Back to the list comes after saving, as in the prototype.
    expect(has(tree, 'write-back-to-list-button')).toBe(false);
  });

  it('says "Unknown place" for a memory with no place', async () => {
    const tree = await openWriting(UNKNOWN, 'loc-unknown');
    expect(textAt(tree, 'write-memory-line')).toBe('Unknown place · 5 May 2015 · 1 photo');
  });

  it('is not shown in an ordinary edit', async () => {
    JournalService.getEntry.mockImplementation(async () => importedEntry('loc-zoo', 'srv-zoo'));
    const tree = await render({ mode: 'edit', entryLocalId: 'loc-zoo' });
    expect(has(tree, 'write-question')).toBe(false);
    expect(has(tree, 'write-skip-button')).toBe(false);
  });

  it('loads the session list when writing starts', async () => {
    await openWriting();
    await flush();
    expect(getStoryBacklog).toHaveBeenCalledTimes(1);
    expect(storyBacklogSession.isLoaded()).toBe(true);
  });

  it('typing adds a new text piece, stamped with the day it was written', async () => {
    const tree = await openWriting();

    await writeWords(tree, 'Adam was scared of the giraffes at first.');

    const draft = CaptureDraftStore.__slots().edit;
    const note = draft.pieces.find((p) => p.kind === 'text');
    expect(note.content).toBe('Adam was scared of the giraffes at first.');
    expect(note.writtenOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

// ============================================================
// Saving (FR-010, FR-015, FR-016, SC-002, SC-005)
// ============================================================

describe('write mode: saving', () => {
  it('saves only the person’s words and the memory’s own pieces, never the line or the question', async () => {
    const tree = await openWriting();
    await writeWords(tree, 'Adam was scared of the giraffes at first.');

    await tap(tree, 'capture-save-button');

    expect(updateEntry).toHaveBeenCalledTimes(1);
    const [localId, update] = updateEntry.mock.calls[0];
    expect(localId).toBe('loc-zoo');
    const saved = JSON.stringify(update.contentBlocks);
    expect(saved).toContain('Adam was scared of the giraffes at first.');
    expect(saved).not.toContain('What do you remember?');
    expect(saved).not.toContain('Toronto Zoo');
    expect(saved).not.toContain('22 photos');
    const texts = update.contentBlocks.filter((b) => b.type === 'text');
    expect(texts).toHaveLength(1);
  });

  it('after saving: stays open with Back to the list and Next, and Skip is gone', async () => {
    const tree = await openWriting();
    await writeWords(tree, 'Giraffes.');

    await tap(tree, 'capture-save-button');

    expect(navigation.goBack).not.toHaveBeenCalled();
    expect(has(tree, 'write-back-to-list-button')).toBe(true);
    expect(has(tree, 'write-next-button')).toBe(true);
    expect(has(tree, 'write-skip-button')).toBe(false);
    expect(storyBacklogSession.isDone('srv-zoo')).toBe(true);
  });

  it('a failed save keeps the words on screen and can be tried again (US1-3)', async () => {
    const tree = await openWriting();
    await writeWords(tree, 'Adam was scared of the giraffes at first.');
    updateEntry.mockImplementationOnce(async () => {
      throw new Error('disk full');
    });

    await tap(tree, 'capture-save-button');

    expect(has(tree, 'capture-save-error')).toBe(true);
    const [input] = noteInputs(tree);
    expect(nodeAt(tree, input).props.value).toBe('Adam was scared of the giraffes at first.');
    expect(storyBacklogSession.isDone('srv-zoo')).toBe(false);
    expect(has(tree, 'write-back-to-list-button')).toBe(false);

    await tap(tree, 'capture-save-retry-button');

    expect(updateEntry).toHaveBeenCalledTimes(2);
    expect(has(tree, 'write-back-to-list-button')).toBe(true);
  });

  it('Back to the list goes back while the list screen is not registered', async () => {
    const tree = await openWriting();
    await writeWords(tree, 'Giraffes.');
    await tap(tree, 'capture-save-button');

    await tap(tree, 'write-back-to-list-button');

    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('Back to the list opens the StoryBacklog screen once it is registered', async () => {
    navigation.getState.mockReturnValue({ routeNames: ['Main', 'Capture', 'StoryBacklog'] });
    navigation.popTo = jest.fn();
    const tree = await openWriting();
    await writeWords(tree, 'Giraffes.');
    await tap(tree, 'capture-save-button');

    await tap(tree, 'write-back-to-list-button');

    expect(navigation.popTo).toHaveBeenCalledWith('StoryBacklog');
    expect(navigation.goBack).not.toHaveBeenCalled();
  });
});

// ============================================================
// Next (SC-002, US1-5)
// ============================================================

describe('write mode: Next', () => {
  it('opens the next memory on a fresh screen with navigation.replace', async () => {
    const tree = await openWriting();

    await tap(tree, 'write-next-button');

    expect(openMemoryToWrite).toHaveBeenCalledWith('srv-paris');
    expect(navigation.replace).toHaveBeenCalledWith(
      'Capture',
      writeParams({ localId: 'loc-srv-paris' }, PARIS),
    );
  });

  it('after saving, Next skips what was written this session and is one tap away', async () => {
    storyBacklogSession.start(backlog());
    storyBacklogSession.markWritten('srv-paris');
    const tree = await openWriting();
    await writeWords(tree, 'Giraffes.');
    await tap(tree, 'capture-save-button');

    await tap(tree, 'write-next-button');

    expect(navigation.replace).toHaveBeenCalledWith(
      'Capture',
      writeParams({ localId: 'loc-srv-unknown' }, UNKNOWN),
    );
  });

  it('works offline from the list loaded when writing started', async () => {
    const tree = await openWriting();
    await flush();
    getStoryBacklog.mockRejectedValue(new Error('No internet connection'));

    await tap(tree, 'write-next-button');

    expect(navigation.replace).toHaveBeenCalledTimes(1);
  });

  it('says nothing is left after the last one, and opens nothing', async () => {
    getStoryBacklog.mockImplementation(async () => backlog([ZOO]));
    const tree = await openWriting();
    await writeWords(tree, 'Giraffes.');
    await tap(tree, 'capture-save-button');

    await tap(tree, 'write-next-button');

    expect(navigation.replace).not.toHaveBeenCalled();
    expect(textAt(tree, 'write-notice')).toMatch(/nothing left/i);
  });

  it('says so when the list cannot be loaded and Next has nothing to pick from', async () => {
    getStoryBacklog.mockRejectedValue(new Error('No internet connection'));
    const tree = await openWriting();
    await flush();

    await tap(tree, 'write-next-button');

    expect(navigation.replace).not.toHaveBeenCalled();
    expect(textAt(tree, 'write-notice')).toMatch(/couldn’t load/i);
  });

  it('skips a memory deleted elsewhere (not found) and opens the one after it', async () => {
    const tree = await openWriting();
    await flush();
    const first = storyBacklogSession.nextAfter({ entryId: 'srv-zoo', date: ZOO.date });
    const notFound = Object.assign(new Error('Not found'), { status: 404 });
    openMemoryToWrite.mockImplementation(async (id) => {
      if (id === first.entryId) throw notFound;
      return { localId: `loc-${id}` };
    });

    await tap(tree, 'write-next-button');

    expect(storyBacklogSession.isDone(first.entryId)).toBe(true);
    expect(navigation.replace).toHaveBeenCalledTimes(1);
    expect(navigation.replace.mock.calls[0][1].serverEntryId).not.toBe(first.entryId);
  });

  it('says nothing is left when every other memory is gone, rather than looping', async () => {
    const tree = await openWriting();
    await flush();
    openMemoryToWrite.mockRejectedValue(Object.assign(new Error('Not found'), { status: 404 }));

    await tap(tree, 'write-next-button');

    expect(navigation.replace).not.toHaveBeenCalled();
    expect(textAt(tree, 'write-notice')).toMatch(/nothing left/i);
    expect(openMemoryToWrite.mock.calls.length).toBeLessThanOrEqual(storyBacklogSession.memories().length);
  });

  it('says so when the next memory cannot be opened, and stays put', async () => {
    openMemoryToWrite.mockRejectedValue(new Error('No internet connection'));
    const tree = await openWriting();

    await tap(tree, 'write-next-button');

    expect(navigation.replace).not.toHaveBeenCalled();
    expect(textAt(tree, 'write-notice')).toMatch(/couldn’t open/i);
  });
});

// ============================================================
// Skip (US1-6, FR-016)
// ============================================================

describe('write mode: Skip', () => {
  it('skips this memory on the server by its server id, then opens the next', async () => {
    const tree = await openWriting();

    await tap(tree, 'write-skip-button');

    expect(skipStory).toHaveBeenCalledWith('srv-zoo');
    expect(storyBacklogSession.isDone('srv-zoo')).toBe(true);
    expect(navigation.replace).toHaveBeenCalledWith(
      'Capture',
      writeParams({ localId: 'loc-srv-paris' }, PARIS),
    );
  });

  it('a failed Skip is shown, is not recorded, and opens nothing', async () => {
    skipStory.mockRejectedValue(new Error('No internet connection'));
    const tree = await openWriting();

    await tap(tree, 'write-skip-button');

    expect(textAt(tree, 'write-notice')).toMatch(/couldn’t skip/i);
    expect(storyBacklogSession.isDone('srv-zoo')).toBe(false);
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  it('skipping the last one says nothing is left and offers Back to the list', async () => {
    getStoryBacklog.mockImplementation(async () => backlog([ZOO]));
    const tree = await openWriting();
    await flush();

    await tap(tree, 'write-skip-button');

    expect(textAt(tree, 'write-notice')).toMatch(/nothing left/i);
    expect(has(tree, 'write-back-to-list-button')).toBe(true);
  });
});

// ============================================================
// Leaving with unsaved words (FR-010)
// ============================================================

describe('write mode: leaving with unsaved words asks first', () => {
  it('leaves without asking when nothing was written', async () => {
    await openWriting();

    const event = await tryToLeave();

    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('asks before leaving with unsaved words; Keep writing stays', async () => {
    const tree = await openWriting();
    await writeWords(tree, 'Half a sentence');

    const event = await tryToLeave();

    expect(event.preventDefault).toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    await answerAlert('Keep writing');
    expect(navigation.dispatch).not.toHaveBeenCalled();
    expect(CaptureDraftStore.__slots().edit).toBeDefined();
  });

  it('Leave without saving discards this memory’s unsaved words and then leaves', async () => {
    const tree = await openWriting();
    await writeWords(tree, 'Half a sentence');

    const event = await tryToLeave();
    await answerAlert('Leave without saving');

    expect(CaptureDraftStore.__slots().edit).toBeUndefined();
    expect(navigation.dispatch).toHaveBeenCalledWith(event.data.action);
  });

  it('Next with unsaved words asks FIRST, before fetching anything; Keep writing stays (M1)', async () => {
    const tree = await openWriting();
    await writeWords(tree, 'Half a sentence');

    await tap(tree, 'write-next-button');

    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(openMemoryToWrite).not.toHaveBeenCalled();
    expect(navigation.replace).not.toHaveBeenCalled();

    await answerAlert('Keep writing');

    expect(openMemoryToWrite).not.toHaveBeenCalled();
    expect(navigation.replace).not.toHaveBeenCalled();
    expect(CaptureDraftStore.__slots().edit).toBeDefined();
  });

  it('Next with unsaved words, Leave: opens the next, discards, and asks exactly once (M1)', async () => {
    const tree = await openWriting();
    await writeWords(tree, 'Half a sentence');

    await tap(tree, 'write-next-button');
    await answerAlert('Leave without saving');
    await flush();

    expect(navigation.replace).toHaveBeenCalledWith(
      'Capture',
      writeParams({ localId: 'loc-srv-paris' }, PARIS),
    );
    // react-navigation then fires beforeRemove for the replaced screen.
    const event = await tryToLeave();
    await flush();
    expect(event.preventDefault).toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(CaptureDraftStore.__slots().edit).toBeUndefined();
    expect(navigation.dispatch).toHaveBeenCalledWith(event.data.action);
  });

  it('Next with unsaved words, Leave, but the next cannot be opened: the words stay and a later leave asks again', async () => {
    openMemoryToWrite.mockRejectedValue(new Error('No internet connection'));
    const tree = await openWriting();
    await writeWords(tree, 'Half a sentence');

    await tap(tree, 'write-next-button');
    await answerAlert('Leave without saving');
    await flush();

    expect(navigation.replace).not.toHaveBeenCalled();
    expect(textAt(tree, 'write-notice')).toMatch(/couldn’t open/i);
    expect(CaptureDraftStore.__slots().edit).toBeDefined();

    const event = await tryToLeave();
    expect(event.preventDefault).toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledTimes(2);
    expect(navigation.dispatch).not.toHaveBeenCalled();
  });

  it('Skip with unsaved words asks BEFORE calling the server; Keep writing skips nothing (I1)', async () => {
    const tree = await openWriting();
    await writeWords(tree, 'Half a sentence');

    await tap(tree, 'write-skip-button');

    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(skipStory).not.toHaveBeenCalled();

    await answerAlert('Keep writing');

    expect(skipStory).not.toHaveBeenCalled();
    expect(storyBacklogSession.isDone('srv-zoo')).toBe(false);
    expect(navigation.replace).not.toHaveBeenCalled();
    expect(CaptureDraftStore.__slots().edit).toBeDefined();
  });

  it('Skip with unsaved words, Leave: skips, opens the next, discards, exactly one question (I1)', async () => {
    const tree = await openWriting();
    await writeWords(tree, 'Half a sentence');

    await tap(tree, 'write-skip-button');
    await answerAlert('Leave without saving');
    await flush();

    expect(skipStory).toHaveBeenCalledWith('srv-zoo');
    expect(storyBacklogSession.isDone('srv-zoo')).toBe(true);
    expect(navigation.replace).toHaveBeenCalledWith(
      'Capture',
      writeParams({ localId: 'loc-srv-paris' }, PARIS),
    );
    const event = await tryToLeave();
    await flush();
    expect(event.preventDefault).toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(CaptureDraftStore.__slots().edit).toBeUndefined();
    expect(navigation.dispatch).toHaveBeenCalledWith(event.data.action);
  });

  it('Skip with unsaved words, Leave, but the skip fails: shown, words kept, nothing discarded (I1)', async () => {
    skipStory.mockRejectedValue(new Error('No internet connection'));
    const tree = await openWriting();
    await writeWords(tree, 'Half a sentence');

    await tap(tree, 'write-skip-button');
    await answerAlert('Leave without saving');
    await flush();

    expect(textAt(tree, 'write-notice')).toMatch(/couldn’t skip/i);
    expect(storyBacklogSession.isDone('srv-zoo')).toBe(false);
    expect(navigation.replace).not.toHaveBeenCalled();
    expect(CaptureDraftStore.__slots().edit).toBeDefined();
    const [input] = noteInputs(tree);
    expect(nodeAt(tree, input).props.value).toBe('Half a sentence');
  });

  it('does not ask once the words are saved', async () => {
    const tree = await openWriting();
    await writeWords(tree, 'Giraffes.');
    await tap(tree, 'capture-save-button');

    const event = await tryToLeave();

    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  it('an ordinary edit never registers the question', async () => {
    JournalService.getEntry.mockImplementation(async () => importedEntry('loc-zoo', 'srv-zoo'));
    await render({ mode: 'edit', entryLocalId: 'loc-zoo' });
    expect(listeners.beforeRemove ?? []).toHaveLength(0);
  });
});
