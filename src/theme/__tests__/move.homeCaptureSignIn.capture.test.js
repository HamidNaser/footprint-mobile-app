/**
 * 059 T012: the capture screen follows the look. Drawn on White and on Dark, empty and with one of
 * each piece, with its camera, voice bar and audience sheet stood in for (their own colours are
 * checked in `move.homeCaptureSignIn.test.js`). Setup copied from
 * `src/screens/capture/__tests__/CaptureScreen.test.js`.
 */
jest.setTimeout(30000);
// The media components belong to a later group (their own colours are moved there): host stand-ins.
jest.mock('../../components/media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});
jest.mock('../../components/media/VideoThumbnail', () => {
  const R = require('react');
  return { __esModule: true, VideoThumbnail: (props) => R.createElement('VideoThumbnail', props) };
});
jest.mock('../../components/journal/FreshVoicePlayer', () => ({ __esModule: true, default: () => null }));
jest.mock('@expo/vector-icons', () => {
  const { IconStub } = require('../testing/lookKit');
  return { Ionicons: IconStub };
});
import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Alert, AppState, Linking, Text, TextInput } from 'react-native';

// ============================================================
// Mocks
// ============================================================

jest.mock('../../services/CaptureDraftStore', () => {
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
jest.mock('../../sync/SyncQueue', () => {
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

jest.mock('../../services/CaptureLocation', () => {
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

jest.mock('../../services/SettingsService', () => {
  const service = {
    getOrCreateDefaultJournal: jest.fn(async () => 'journal-1'),
    getDefaultJournalId: jest.fn(async () => 'journal-1'),
    // The look provider listens for a changed look.
    addListener: jest.fn(() => () => {}),
    getTheme: jest.fn(async () => 'white'),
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
jest.mock('../../services/JournalService', () => {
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
jest.mock('../../api/JournalApi', () => ({
  __esModule: true,
  JournalApi: {
    getEntry: jest.fn(async () => null),
    confirmLocationGuess: jest.fn(async () => ({})),
    removeLocationGuess: jest.fn(async () => ({})),
  },
}));

jest.mock('../../context/AuthContext', () => ({
  __esModule: true,
  useAuth: jest.fn(() => ({ user: { id: 'user-1' }, isAuthenticated: true })),
}));

jest.mock('../../hooks/useJournal', () => {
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

jest.mock('../../components/capture/VoiceRecorderBar', () => {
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

jest.mock('../../components/capture/DualShutterCamera', () => {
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

jest.mock('../../components/capture/SaveAudienceSheet', () => {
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
        {/* 058 T007: a group tap hands over the group's people as they are at this moment.
            The list is the module's own, so a test can change the group afterwards (FR-006). */}
        <TouchableOpacity
          testID="audience-option-group-cousins"
          onPress={() => onChoose?.({ visibility: 'custom', sharedWith: Mock.cousins })}
        />
        <TouchableOpacity testID="audience-sheet-cancel-button" onPress={onDismiss} />
      </View>
    );
  };

  Mock.displayName = 'SaveAudienceSheetMock';
  /** The Cousins group's people, as the sheet would read them; mutable on purpose. */
  Mock.cousins = ['user-ana', 'user-ben', 'user-cy'];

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

import CaptureDraftStore from '../../services/CaptureDraftStore';
import { JournalService } from '../../services/JournalService';
import { SyncQueue } from '../../sync/SyncQueue';
import CaptureLocation from '../../services/CaptureLocation';
// The real ones, deliberately: these are the functions the tiles, the gallery and the players
// ask for a source with, so an edit's output is judged by them rather than by a copy of their
// rules (fix round 1, Critical 2).
import { thumbnailSource, fullSizeSource, videoSource } from '../../utils/mediaSource';
import * as captureLocationModule from '../../services/CaptureLocation';
import * as journalHook from '../../hooks/useJournal';
import * as voiceBar from '../../components/capture/VoiceRecorderBar';
import * as dualCamera from '../../components/capture/DualShutterCamera';
import CaptureScreen from '../../screens/capture/CaptureScreen';

const { LookProvider } = require('../LookProvider');
const { scan, unreadable, whiteLeft, norm, faintPlaceholders } = require('../testing/lookKit');
const { palettes } = require('../palettes');

const seeded = () => {
  CaptureDraftStore.__seedEdit('entry-7', [
    { localId: 'm-photo', kind: 'photo', remote: { id: 'media-1', url: 'https://media.example/p.jpg' }, capturedAt: new Date(2026, 10, 8, 8, 57).toISOString(), width: 10, height: 10 },
    { localId: 'd-note', kind: 'text', content: 'Half a thought', capturedAt: new Date(2026, 10, 8, 9, 12).toISOString() },
  ]);
  JournalService.getEntry.mockImplementation(async (id) => (id === 'entry-7'
    ? { localId: 'entry-7', journalId: 'j', userId: 'u', date: '2026-11-08', visibility: 'family', serverId: 's', syncStatus: 'synced', contentBlocks: [] }
    : null));
};

const CASES = {
  'a new memory': { params: { mode: 'new' }, arrange: () => {} },
  'an edited memory': { params: { mode: 'edit', entryLocalId: 'entry-7' }, arrange: seeded },
};

let drawn = [];
async function draw(name, look) {
  CASES[name].arrange();
  let tree;
  await act(async () => {
    tree = renderer.create(
      <LookProvider initialLook={look}>
        <CaptureScreen route={{ params: CASES[name].params }} navigation={{ goBack: jest.fn(), navigate: jest.fn(), setOptions: jest.fn() }} />
      </LookProvider>,
    );
  });
  for (let i = 0; i < 4; i += 1) await act(async () => {});
  drawn.push(tree);
  return tree;
}

beforeEach(() => {
  jest.clearAllMocks();
  voiceBar.__reset();
  dualCamera.__reset();
  captureLocationModule.__setPlace(null);
  CaptureDraftStore.__reset();
  journalHook.__createEntry.mockImplementation(async () => ({ localId: 'entry-1', date: '2026-11-08' }));
  JournalService.getEntry.mockImplementation(async () => null);
});
afterEach(() => { drawn.forEach((t) => { try { act(() => t.unmount()); } catch { /* gone */ } }); drawn = []; });

describe.each(Object.keys(CASES))('CaptureScreen, %s', (name) => {
  it('on Dark: readable, and no White-only surface left', async () => {
    const found = scan(await draw(name, 'dark'), 'dark');
    expect(found.texts.length).toBeGreaterThan(0);
    // The voice recorder is a stand-in here whose "Voice" label has no colour of its own.
    expect(unreadable(found).filter((m) => !m.includes('"Voice"'))).toEqual([]);
    expect(faintPlaceholders(found)).toEqual([]);
    expect(whiteLeft(found)).toEqual([]);
  });

  it('on White: only White palette colours, the white page and white header', async () => {
    const found = scan(await draw(name, 'white'), 'white');
    const white = new Set(Object.values(palettes.white).map(norm));
    [...found.backgrounds, ...found.texts.map((t) => t.colour), ...found.icons.map((i) => i.colour)]
      .filter((c) => c && !/^hsl/.test(c)).forEach((c) => expect([c, white.has(norm(c))]).toEqual([c, true]));
    expect(found.backgrounds).toContain('#ffffff');
  });
});
