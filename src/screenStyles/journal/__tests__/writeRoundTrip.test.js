/**
 * 090 T010 (FR-014, FR-015; US2 scenarios 3-5; SC-003, SC-004): the round trip from the Journal's
 * Untold moments to today's writing page and back.
 *
 * Both screens are the real ones: `NewJournalScreen` (with the shared To write list in its Untold
 * area) and `CaptureScreen` in write mode. Between them sits a small stand-in for the root stack:
 * `navigate('Capture', params)` mounts a CaptureScreen over the Journal, which stays mounted as it
 * does under a real stack; `replace` swaps the CaptureScreen for a fresh one (Next); `goBack` takes
 * it away and raises `focus` on the Journal, as the tab navigator does on a return. The server
 * (`StoryBacklogApi`) is a mock whose answer each case changes to what the Hub would say; the
 * session (`storyBacklogSession`) is real, so "written on this phone" travels from the writing page
 * to the list exactly as in the app.
 *
 * The mocks are `NewJournalScreen.test.js`'s for the Journal half and
 * `CaptureScreen.returnTo.test.js`'s for the writing-page half, merged where both mock one module.
 */

jest.setTimeout(30000);

jest.mock('expo-video', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    VideoView: (props) => React.createElement(View, props, props.children),
    useVideoPlayer: jest.fn(() => ({ play: jest.fn(), pause: jest.fn(), release: jest.fn() })),
  };
});

jest.mock('react-native-maps', () => {
  const React = require('react');
  const { View } = require('react-native');
  const Stub = (props) => React.createElement(View, props, props.children);
  return { __esModule: true, default: Stub, Marker: Stub, Callout: Stub, Polyline: Stub, PROVIDER_GOOGLE: 'google' };
});

jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  getAssetInfoAsync: jest.fn().mockResolvedValue({}),
  getAssetsAsync: jest.fn().mockResolvedValue({ assets: [] }),
  MediaType: { photo: 'photo', video: 'video' },
  SortBy: { creationTime: 'creationTime' },
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn().mockResolvedValue(null),
    setItem: jest.fn().mockResolvedValue(undefined),
    removeItem: jest.fn().mockResolvedValue(undefined),
    multiRemove: jest.fn().mockResolvedValue(undefined),
    getAllKeys: jest.fn().mockResolvedValue([]),
  },
}));

jest.mock('../../../database', () => {
  const schema = require('../../../database/schema');
  const connection = {
    execAsync: jest.fn(async () => {}),
    runAsync: jest.fn(async () => {}),
    getFirstAsync: jest.fn(async () => null),
    getAllAsync: jest.fn(async () => []),
    closeAsync: jest.fn(async () => {}),
  };
  return {
    ...schema,
    getDatabase: jest.fn(async () => connection),
    initializeDatabase: jest.fn(async () => connection),
    clearDatabase: jest.fn(async () => {}),
    closeDatabase: jest.fn(async () => {}),
    getDatabaseStats: jest.fn(async () => ({})),
  };
});

jest.mock('../../../api', () => ({
  ReactionsApi: { likeEntry: jest.fn(async () => ({})), unlikeEntry: jest.fn(async () => ({})) },
  CommentsApi: { addComment: jest.fn(async () => ({})) },
  JournalApi: { getEntry: jest.fn(async () => null) },
}));

jest.mock('../../../sync/SyncEngine', () => ({
  SyncEngine: { addListener: jest.fn(() => () => {}), syncNow: jest.fn(async () => ({})) },
  SyncEvent: { SYNC_COMPLETED: 'sync_completed' },
}));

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

jest.mock('../../../sync/NetworkMonitor', () => ({
  NetworkMonitor: {
    initialize: jest.fn(async () => {}),
    isOffline: jest.fn(() => false),
    isOnline: jest.fn(() => true),
    addListener: jest.fn(() => () => {}),
  },
}));

// Merged: the Journal's settings and the writing page's default journal.
jest.mock('../../../services/SettingsService', () => {
  const service = {
    getOrCreateDefaultJournal: jest.fn(async () => 'journal-1'),
    getDefaultJournalId: jest.fn(async () => 'journal-1'),
    getStorageMode: jest.fn(async () => 'cloud_sync'),
    isSyncEnabled: jest.fn(async () => true),
    get: jest.fn(async () => null),
    addListener: jest.fn(() => () => {}),
    setTheme: jest.fn(async () => {}),
  };
  return {
    __esModule: true,
    SettingsService: service,
    StorageMode: { LOCAL_ONLY: 'local_only', CLOUD_SYNC: 'cloud_sync' },
    default: service,
  };
});

jest.mock('../../../context', () => {
  const useRealtime = jest.fn(() => ({ isConnected: true, unreadNotificationCount: 0, notifications: [] }));
  const useSync = jest.fn(() => ({ pendingCount: 0, failedCount: 0, isSyncing: false, isOnline: true }));
  return { __esModule: true, useRealtime, useSync, SyncState: { IDLE: 'idle' } };
});

jest.mock('../../../context/AuthContext', () => ({
  __esModule: true,
  useAuth: () => ({ user: { id: 'user-1', name: 'Sam' }, isAuthenticated: true }),
}));

jest.mock('../../../hooks/useJournalRealtime', () => ({
  useJournalRealtime: () => ({ hasNewEntries: false, newEntryCount: 0, clearNewEntries: () => {} }),
}));

jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => '#0066ad' }));
jest.mock('../../../theme/scriptFont', () => ({ useScriptFont: () => 'DancingScript' }));
jest.mock('../../../services/CoverColourService', () => ({ CoverColourService: { refresh: jest.fn() } }));

jest.mock('../../../hooks/useStoryBacklogCount', () => {
  const useStoryBacklogCount = jest.fn(() => null);
  return { __esModule: true, useStoryBacklogCount, default: useStoryBacklogCount };
});

// The server: each case sets what the Hub's story backlog says.
jest.mock('../../../api/StoryBacklogApi', () => ({
  __esModule: true,
  getStoryBacklog: jest.fn(),
  skipStory: jest.fn(async () => ({})),
  unskipStory: jest.fn(async () => ({})),
}));
jest.mock('../../../components/media/DerivativeImage', () => () => null);
jest.mock('../../../services/openMemoryToWrite', () => {
  const openMemoryToWrite = jest.fn(async (entryId) => ({ localId: `local-${entryId}`, serverId: entryId }));
  return { __esModule: true, openMemoryToWrite, default: openMemoryToWrite };
});

// JournalScreen's focus effects run on mount; nothing here is about them.
jest.mock('@react-navigation/native', () => {
  const React = require('react');
  return {
    useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
    useFocusEffect: (effect) => {
      React.useEffect(() => effect(), [effect]);
    },
  };
});

jest.mock('../../../services/LocationService', () => ({
  __esModule: true,
  default: {
    checkPermissions: jest.fn(async () => ({ foreground: 'granted' })),
    getCurrentLocation: jest.fn(async () => ({ latitude: 48.8809, longitude: 2.3553 })),
    reverseGeocode: jest.fn(async () => ({ formattedAddress: 'Gare du Nord' })),
    extractLocationFromExif: jest.fn(() => null),
  },
}));

// Merged: the Journal's empty feed, and the writing page's save (`updateEntry`).
jest.mock('../../../hooks/useJournal', () => {
  const createEntry = jest.fn(async () => ({ localId: 'entry-1' }));
  const updateEntry = jest.fn(async (localId) => ({ localId }));
  const useJournal = jest.fn(() => ({
    entries: [],
    loading: false,
    error: null,
    refreshing: false,
    hasMore: false,
    refresh: jest.fn(async () => {}),
    loadMore: jest.fn(async () => {}),
    createEntry,
    updateEntry,
    deleteEntry: jest.fn(async () => {}),
  }));
  return { __esModule: true, useJournal, __createEntry: createEntry, __updateEntry: updateEntry };
});

jest.mock('../../../services/DatabaseService', () => {
  const service = {
    getEntryByServerId: jest.fn(async () => null),
    getEntriesByJournalId: jest.fn(async () => []),
    getEntriesInRange: jest.fn(async () => []),
    getCalendarIndexRows: jest.fn(async () => []),
  };
  return { __esModule: true, DatabaseService: service, default: service };
});

// Merged: the Journal's reshare/listener, and the writing page's `getEntry` (the imported memory).
jest.mock('../../../services/JournalService', () => {
  const service = {
    getEntry: jest.fn(async () => null),
    reshareEntry: jest.fn(async () => ({ localId: 'local-refused', shareState: null })),
    on: jest.fn(() => () => {}),
  };
  return { __esModule: true, JournalService: service, default: service };
});

/**
 * 098 (fix round after whole-branch review, Critical 1): `CaptureScreen`'s edit-mode mount
 * effect now also fetches `locationGuess` fresh from the Hub (`JournalApi.getEntry`, by the
 * memory's own server id, which this file's own `importedEntry` fixture always carries) -- the
 * real module reaches `ApiClient` -> `NetworkMonitor` -> `@react-native-community/netinfo`,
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

// A stateful stand-in, as `CaptureScreen.returnTo.test.js` has it (one draft per slot).
jest.mock('../../../services/CaptureDraftStore', () => {
  const slotDirectory = (slot) => `file:///documents/capture-drafts/${slot}/`;
  const stored = (slot, piece) => (piece?.uri ? { ...piece, uri: `${slotDirectory(slot)}${piece.localId}` } : piece);
  const slots = new Map();
  const store = {
    DraftSlot: { NEW: 'new', EDIT: 'edit' },
    TEXT_DEBOUNCE_MS: 500,
    slotDirectory,
    draftIdentity: (pieces = []) =>
      pieces.length && pieces.every((piece) => piece?.localId) ? pieces.map((piece) => piece.localId).join('|') : null,
    load: jest.fn(async () => null),
    addPiece: jest.fn(async (slot, piece) => {
      const kept = stored(slot, piece);
      const draft = slots.get(slot) ?? { id: slot, entryLocalId: null, pieces: [] };
      slots.set(slot, { ...draft, pieces: [...draft.pieces, kept] });
      return kept;
    }),
    removePiece: jest.fn(async (slot, localId) => {
      const draft = slots.get(slot);
      if (!draft) return null;
      const next = { ...draft, pieces: draft.pieces.filter((piece) => piece.localId !== localId) };
      slots.set(slot, next);
      return next;
    }),
    updateText: jest.fn((slot, localId, content) => {
      const draft = slots.get(slot);
      if (!draft) return null;
      const next = { ...draft, pieces: draft.pieces.map((p) => (p.localId === localId ? { ...p, content } : p)) };
      slots.set(slot, next);
      return next;
    }),
    flush: jest.fn(async () => {}),
    startEdit: jest.fn(async (entryLocalId, pieces = [], options = {}) => {
      const draft = { id: 'edit', entryLocalId, pieces: pieces.map((p) => ({ ...p })), baseUpdatedAt: options.baseUpdatedAt ?? null };
      slots.set('edit', draft);
      return draft;
    }),
    getEditFor: jest.fn(async (entryLocalId) => {
      const draft = slots.get('edit');
      return draft && draft.entryLocalId === entryLocalId ? draft : null;
    }),
    discard: jest.fn(async (slot) => { slots.delete(slot); }),
    clearAfterSave: jest.fn(async (slot) => { slots.delete(slot); return true; }),
    __reset: () => slots.clear(),
  };
  return { __esModule: true, ...store, default: store };
});

jest.mock('../../../services/CaptureLocation', () => {
  const api = {
    withLocation: jest.fn(async (capture) => capture),
    stampLocation: jest.fn(async () => null),
    setCaptureEnabled: jest.fn(),
    isCaptureEnabled: jest.fn(() => true),
    clearCachedLocation: jest.fn(),
  };
  return { __esModule: true, ...api, default: api };
});

jest.mock('../../../components/journal/JournalEntryCard', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    isOwnMemory: () => true,
    JournalEntryCard: ({ entry }) => React.createElement(View, { testID: `card-${entry.localId}` }),
  };
});

// The writing page's voice bar and camera: `CaptureScreen.returnTo.test.js`'s
// stand-ins, cut to what these cases press.
jest.mock('../../../components/capture/VoiceRecorderBar', () => {
  const { Text, TouchableOpacity } = require('react-native');
  const Mock = (props) => (
    <TouchableOpacity testID="voice-record-button" style={props.style} onPress={() => {}}>
      <Text>Voice</Text>
    </TouchableOpacity>
  );
  return { __esModule: true, default: Mock, MAX_CLIP_MS: 5 * 60 * 1000 };
});

jest.mock('../../../components/capture/DualShutterCamera', () => {
  const { View, TouchableOpacity } = require('react-native');
  let shots = 0;
  const Mock = (props) => (
    <View testID="dual-shutter-camera" style={props.style}>
      <TouchableOpacity testID="camera-close-button" onPress={props.onClose} />
      <TouchableOpacity
        testID="camera-photo-button"
        onPress={() => {
          shots += 1;
          props.onShot?.({
            kind: 'photo',
            uri: `file:///cache/photo-${shots}.jpg`,
            width: 4032,
            height: 3024,
            capturedAt: '2026-11-08T08:57:00.000Z',
          });
        }}
      />
      <TouchableOpacity testID="camera-done-button" onPress={props.onDone} />
    </View>
  );
  return { __esModule: true, default: Mock };
});

jest.mock('react-native-safe-area-context', () => {
  const actual = jest.requireActual('react-native-safe-area-context');
  return { ...actual, useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }) };
});

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Alert, AppState, StyleSheet, TextInput } from 'react-native';

import NewJournalScreen from '../NewJournalScreen';
import CaptureScreen from '../../../screens/capture/CaptureScreen';
import { LookProvider } from '../../../theme/LookProvider';
import { ToWriteList } from '../../shared/toWrite/ToWriteList';
import { CalendarSheet } from '../../../components/journal/CalendarSheet';
import { getStoryBacklog, skipStory, unskipStory } from '../../../api/StoryBacklogApi';
import { JournalService } from '../../../services/JournalService';
import CaptureDraftStore from '../../../services/CaptureDraftStore';
import * as journalHook from '../../../hooks/useJournal';
import { storyBacklogSession, writeParams } from '../../../services/storyBacklogSession';

global.IS_REACT_ACT_ENVIRONMENT = true;

// ---------------------------------------------------------------------------
// The server's story backlog (085 S2's shape, as NewJournalScreen.test.js has it)
// ---------------------------------------------------------------------------

const memory = (entryId, date, extra = {}) => ({
  entryId, journalId: 'journal-1', date, datePrecision: 'day', photoCount: 2, placeName: 'Lenexa',
  thumbnailUrls: [`https://cdn.test/${entryId}-1.jpg`, `https://cdn.test/${entryId}-2.jpg`],
  countryCode: 'US', country: 'United States', region: 'Kansas', city: 'Lenexa', ...extra,
});
const E1 = memory('e1', '2026-11-28');
const E2 = memory('e2', '2026-11-20');
const E3 = memory('e3', '2026-10-02', { placeName: 'Chicago', region: 'Illinois', city: 'Chicago' });

/** What the Hub says: the memories still to write (grouped by place), and those skipped. */
function serverSays({ toWrite = [E1, E2, E3], skipped = [] } = {}) {
  const byPlace = new Map();
  toWrite.forEach((m) => {
    if (!byPlace.has(m.placeName)) byPlace.set(m.placeName, []);
    byPlace.get(m.placeName).push(m);
  });
  return {
    count: toWrite.length,
    skippedCount: skipped.length,
    latestImportId: 'imp-1',
    places: [...byPlace].map(([placeName, memories]) => ({ placeId: placeName, placeName, memories })),
    skipped,
    pictures: [],
  };
}

/** An imported memory as stored on the phone: photographs and no words. */
const importedEntry = (localId, serverId) => ({
  localId,
  serverId,
  journalId: 'journal-1',
  userId: 'user-1',
  date: '2026-11-28',
  datePrecision: 'day',
  visibility: 'private',
  syncStatus: 'synced',
  serverUpdatedAt: '2026-12-01T10:00:00.000Z',
  contentBlocks: [
    {
      id: 'b1',
      type: 'photos',
      media: [{ localId: 'm1', id: 'media-1', url: 'https://media.example/1.jpg', thumbnailUrl: 'https://media.example/1-t.jpg', capturedAt: '2026-11-28T15:00:00.000Z' }],
    },
  ],
});

// ---------------------------------------------------------------------------
// A stand-in root stack: the Journal underneath, the writing page over it
// ---------------------------------------------------------------------------

const mounted = [];

const flush = async () => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

function makeStack() {
  const stack = { journal: null, capture: null, captureParams: null, journalNav: null, captureNav: null };

  const journalListeners = new Map();
  stack.journalNav = {
    navigate: jest.fn((name, params) => {
      if (name === 'Capture') stack.pending = params;
    }),
    goBack: jest.fn(),
    setParams: jest.fn(),
    addListener: jest.fn((name, fn) => {
      if (!journalListeners.has(name)) journalListeners.set(name, new Set());
      journalListeners.get(name).add(fn);
      return () => journalListeners.get(name).delete(fn);
    }),
    emit: (name) => (journalListeners.get(name) || new Set()).forEach((fn) => fn()),
  };

  let captureListeners = {};
  const unmountCapture = () => {
    if (!stack.capture) return;
    const tree = stack.capture;
    stack.capture = null;
    act(() => tree.unmount());
  };
  stack.captureNav = {
    // Back to the list, Back and the X: the writing page goes and the Journal is focused again.
    goBack: jest.fn(() => {
      stack.leaving = true;
    }),
    // Next: a fresh writing page for the next memory.
    replace: jest.fn((name, params) => {
      stack.replacing = params;
    }),
    navigate: jest.fn(),
    popTo: jest.fn(),
    dispatch: jest.fn(),
    setOptions: jest.fn(),
    getState: jest.fn(() => ({ routeNames: ['Main', 'Capture', 'StoryBacklog'] })),
    addListener: jest.fn((event, listener) => {
      (captureListeners[event] = captureListeners[event] ?? []).push(listener);
      return () => {
        captureListeners[event] = (captureListeners[event] ?? []).filter((l) => l !== listener);
      };
    }),
  };

  const mountCapture = async (params) => {
    captureListeners = {};
    stack.captureParams = params;
    await act(async () => {
      stack.capture = create(<CaptureScreen route={{ params }} navigation={stack.captureNav} />);
    });
    await flush();
  };

  /** Carries out whatever navigation the last press asked for, as the stack would. */
  stack.settle = async () => {
    if (stack.pending) {
      const params = stack.pending;
      stack.pending = null;
      await mountCapture(params);
    }
    if (stack.replacing) {
      const params = stack.replacing;
      stack.replacing = null;
      unmountCapture();
      await mountCapture(params);
    }
    if (stack.leaving) {
      stack.leaving = false;
      unmountCapture();
      await act(async () => { stack.journalNav.emit('focus'); });
      await flush();
    }
  };

  return stack;
}

async function openJournal() {
  const stack = makeStack();
  await act(async () => {
    stack.journal = create(
      <LookProvider initialLook="white">
        <NewJournalScreen navigation={stack.journalNav} route={undefined} />
      </LookProvider>,
    );
  });
  await flush();
  // The tab navigator's arrival focus (the hook skips it: the mount already read).
  await act(async () => { stack.journalNav.emit('focus'); });
  await flush();
  // 102 T015: Untold Stories and its badge follow the chosen period; these memories are dated
  // 2026-10 to 2026-11, so the round trip is run under All time, where every one of them shows.
  await act(async () => { stack.journal.root.findByType(CalendarSheet).props.onPick({ kind: 'all' }); });
  await flush();
  mounted.push(() => stack.journal);
  mounted.push(() => stack.capture);
  return stack;
}

// ---------------------------------------------------------------------------
// Queries and presses
// ---------------------------------------------------------------------------

const hostIn = (tree, testID) => tree.root.findAll((n) => n.props.testID === testID && typeof n.type === 'string');
const pressableIn = (root, testID) =>
  root.findAll((n) => n.props?.testID === testID && typeof n.props?.onPress === 'function')[0];
const untoldArea = (stack) => hostIn(stack.journal, 'journal-untold-area')[0];
const inUntold = (stack, testID) => untoldArea(stack).findAll((n) => n.props.testID === testID && typeof n.type === 'string');
const badge = (stack) => {
  const node = hostIn(stack.journal, 'underline-tab-badge-text-untold')[0];
  return node ? node.props.children : null;
};
const untoldSelected = (stack) => hostIn(stack.journal, 'underline-tab-untold')[0].props.accessibilityState.selected;
const isHidden = (node) => StyleSheet.flatten(node.props.style)?.display === 'none';
const groupToggle = (stack, pattern) =>
  untoldArea(stack).findAll((n) => typeof n.props.testID === 'string' && pattern.test(n.props.testID)
    && typeof n.props.onPress === 'function')[0];

/** Press a control and let the stack do what it asked. */
async function press(stack, root, testID) {
  const target = pressableIn(root, testID);
  if (!target) throw new Error(`no control with testID "${testID}"`);
  await act(async () => { await target.props.onPress(); });
  await flush();
  await stack.settle();
}

const onJournal = (stack, testID) => press(stack, stack.journal.root, testID);
const onPage = (stack, testID) => press(stack, stack.capture.root, testID);
const showUntold = (stack) => onJournal(stack, 'underline-tab-untold');
const openMemory = (stack, id) => onJournal(stack, `to-write-memory-${id}`);

async function writeWords(stack, words) {
  await onPage(stack, 'write-type-here');
  const input = stack.capture.root.findAll((n) => typeof n.props?.testID === 'string'
    && n.props.testID.startsWith('piece-note-input-') && typeof n.props?.onChangeText === 'function')[0];
  expect(input).toBeDefined();
  await act(async () => { input.props.onChangeText(words); });
}

beforeEach(() => {
  storyBacklogSession.reset();
  CaptureDraftStore.__reset();
  getStoryBacklog.mockImplementation(async () => serverSays());
  JournalService.getEntry.mockImplementation(async (localId) =>
    (typeof localId === 'string' && localId.startsWith('local-') ? importedEntry(localId, localId.slice(6)) : null));
  jest.spyOn(AppState, 'addEventListener').mockImplementation(() => ({ remove: jest.fn() }));
  jest.spyOn(TextInput.prototype, 'focus').mockImplementation(() => {});
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const printWarn = console.warn;
  const mine = (args) => typeof args[0] === 'string' && /^\[(CaptureScreen|ToWriteList|useStoryBacklog|LookService)]/.test(args[0]);
  jest.spyOn(console, 'warn').mockImplementation((...args) => {
    if (!mine(args)) printWarn(...args);
  });
});

afterEach(() => {
  while (mounted.length) {
    const tree = mounted.pop()();
    if (!tree) continue;
    try {
      act(() => tree.unmount());
    } catch {
      /* already gone */
    }
  }
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

// ---------------------------------------------------------------------------
// The round trip
// ---------------------------------------------------------------------------

describe('Untold moments -> writing page -> back (090 T010)', () => {
  it('a card tap opens today\'s writing page for that memory, with writeReturnTo "Journal" (SC-003: the tab, then the memory)', async () => {
    const stack = await openJournal();
    await showUntold(stack);
    await openMemory(stack, 'e1');

    expect(stack.journalNav.navigate).toHaveBeenCalledTimes(1);
    expect(stack.journalNav.navigate).toHaveBeenCalledWith('Capture', {
      ...writeParams({ localId: 'local-e1' }, E1),
      writeReturnTo: 'Journal',
    });
    // Today's writing page, in write mode, for e1.
    expect(stack.capture).not.toBeNull();
    expect(hostIn(stack.capture, 'write-memory-line')).toHaveLength(1);
    expect(hostIn(stack.capture, 'write-skip-button')).toHaveLength(1);
  });

  it('Back to the list calls goBack() and lands on Untold moments, the same cards open', async () => {
    const stack = await openJournal();
    await showUntold(stack);
    const list = stack.journal.root.findByType(ToWriteList);
    // First show opens the newest path only (Kansas). Open Illinois by hand, so "the same cards"
    // is something a remount (back to the first-show state) would lose.
    const illinois = groupToggle(stack, /^to-write-group-country:.*\/region:Illinois$/);
    expect(illinois.props.accessibilityState).toEqual({ expanded: false });
    await act(async () => { illinois.props.onPress(); });
    expect(inUntold(stack, 'to-write-memory-e3')).toHaveLength(1);

    await openMemory(stack, 'e1');
    await writeWords(stack, 'The farmers market.');
    await onPage(stack, 'capture-save-button');
    await onPage(stack, 'write-back-to-list-button');

    expect(stack.captureNav.goBack).toHaveBeenCalledTimes(1);
    expect(stack.captureNav.popTo).not.toHaveBeenCalled();
    expect(stack.captureNav.navigate).not.toHaveBeenCalled();
    expect(stack.capture).toBeNull();
    expect(untoldSelected(stack)).toBe(true);
    expect(isHidden(untoldArea(stack))).toBe(false);
    expect(stack.journal.root.findByType(ToWriteList)).toBe(list);
    expect(groupToggle(stack, /^to-write-group-country:.*\/region:Illinois$/).props.accessibilityState).toEqual({ expanded: true });
    expect(groupToggle(stack, /^to-write-group-country:.*\/region:Kansas$/).props.accessibilityState).toEqual({ expanded: true });
    expect(inUntold(stack, 'to-write-memory-e3')).toHaveLength(1);
  });

  it('after Next, Back to the list still calls goBack() back to the Journal (writeReturnTo passed on)', async () => {
    const stack = await openJournal();
    await showUntold(stack);
    await openMemory(stack, 'e1');

    await onPage(stack, 'write-next-button');
    expect(stack.captureNav.replace).toHaveBeenCalledWith('Capture', {
      ...writeParams({ localId: 'local-e2' }, E2),
      writeReturnTo: 'Journal',
    });
    expect(stack.captureParams.serverEntryId).toBe('e2');

    await writeWords(stack, 'Rain all day.');
    await onPage(stack, 'capture-save-button');
    await onPage(stack, 'write-back-to-list-button');

    expect(stack.captureNav.goBack).toHaveBeenCalledTimes(1);
    expect(stack.captureNav.popTo).not.toHaveBeenCalled();
    expect(stack.capture).toBeNull();
    expect(untoldSelected(stack)).toBe(true);
  });

  it('Save with words, then back (the server still lists it): the memory is gone and the count one lower (US2 scenario 4, SC-004)', async () => {
    const stack = await openJournal();
    await showUntold(stack);
    expect(badge(stack)).toBe('3');
    const list = stack.journal.root.findByType(ToWriteList);
    // Illinois opened by hand as well, so all three cards can be seen.
    await act(async () => { groupToggle(stack, /^to-write-group-country:.*\/region:Illinois$/).props.onPress(); });

    await openMemory(stack, 'e1');
    await writeWords(stack, 'The farmers market.');
    await onPage(stack, 'capture-save-button');
    expect(journalHook.__updateEntry).toHaveBeenCalledTimes(1);
    const readsBefore = getStoryBacklog.mock.calls.length;
    await onPage(stack, 'write-back-to-list-button');

    // The return re-read the list (focus), and the server has not caught up: it still lists e1.
    expect(getStoryBacklog.mock.calls.length).toBe(readsBefore + 1);
    expect(await getStoryBacklog.mock.results[readsBefore].value).toEqual(serverSays());
    expect(inUntold(stack, 'to-write-memory-e1')).toHaveLength(0);
    expect(inUntold(stack, 'to-write-memory-e2')).toHaveLength(1);
    expect(inUntold(stack, 'to-write-memory-e3')).toHaveLength(1);
    expect(badge(stack)).toBe('2');
    expect(untoldSelected(stack)).toBe(true);
    expect(stack.journal.root.findByType(ToWriteList)).toBe(list);
  });

  it('a photos-only save leaves the memory on the list, and the count as it was', async () => {
    const stack = await openJournal();
    await showUntold(stack);
    await openMemory(stack, 'e1');

    await onPage(stack, 'capture-camera-button');
    await onPage(stack, 'camera-photo-button');
    await onPage(stack, 'camera-done-button');
    await onPage(stack, 'capture-save-button');
    expect(journalHook.__updateEntry).toHaveBeenCalledTimes(1);
    expect(storyBacklogSession.isWritten('e1')).toBe(false);
    await onPage(stack, 'write-back-to-list-button');

    expect(stack.captureNav.goBack).toHaveBeenCalledTimes(1);
    expect(inUntold(stack, 'to-write-memory-e1')).toHaveLength(1);
    expect(badge(stack)).toBe('3');
  });

  it('Skip on the writing page puts the memory under Skipped; Put back returns it (US2 scenario 5)', async () => {
    const stack = await openJournal();
    await showUntold(stack);
    await openMemory(stack, 'e1');

    // The Hub skips it; from then on it lists e1 as skipped.
    skipStory.mockImplementation(async () => {
      getStoryBacklog.mockImplementation(async () => serverSays({ toWrite: [E2, E3], skipped: [E1] }));
      return {};
    });
    await onPage(stack, 'write-skip-button');
    expect(skipStory).toHaveBeenCalledWith('e1');
    // Skip opens the next memory, still returning to the Journal.
    expect(stack.captureNav.replace).toHaveBeenCalledWith('Capture', {
      ...writeParams({ localId: 'local-e2' }, E2),
      writeReturnTo: 'Journal',
    });

    // The X (Back): the screen underneath, re-read on focus.
    await onPage(stack, 'capture-close-button');
    expect(stack.captureNav.goBack).toHaveBeenCalledTimes(1);
    expect(stack.capture).toBeNull();
    expect(untoldSelected(stack)).toBe(true);
    expect(badge(stack)).toBe('2');
    const skipped = groupToggle(stack, /^to-write-group-skipped$/);
    expect(skipped).toBeDefined();
    if (skipped.props.accessibilityState.expanded !== true) await act(async () => { skipped.props.onPress(); });
    expect(inUntold(stack, 'to-write-put-back-e1')).toHaveLength(1);

    // Put back: the Hub lists it to write again.
    unskipStory.mockImplementation(async () => {
      getStoryBacklog.mockImplementation(async () => serverSays());
      return {};
    });
    const putBack = untoldArea(stack).findAll((n) => n.props.testID === 'to-write-put-back-e1')[0]
      .findAll((n) => typeof n.props.onPress === 'function')[0];
    await act(async () => { await putBack.props.onPress(); });
    await flush();

    expect(unskipStory).toHaveBeenCalledWith('e1');
    expect(inUntold(stack, 'to-write-put-back-e1')).toHaveLength(0);
    expect(inUntold(stack, 'to-write-memory-e1')).toHaveLength(1);
    expect(groupToggle(stack, /^to-write-group-skipped$/)).toBeUndefined();
    expect(badge(stack)).toBe('3');
  });
});
