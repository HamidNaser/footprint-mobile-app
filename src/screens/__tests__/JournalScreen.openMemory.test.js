/**
 * 033 T015 -- the Journal learns to open a memory it is asked for (FR-021,
 * contracts/journal-open.md):
 *
 *   navigation.navigate('Journal', { openMemory: { entryId, returnTo, requestedAt } })
 *
 * The local copy wins when there is one (editable exactly as today). Otherwise the server's
 * own copy is fetched and shown to read, with no Edit and no Delete -- `JournalEntryDetail`
 * already turns a missing `onEdit`/`onDelete` into a no-op (`onEdit?.(entry)`), so this screen
 * reuses that rather than teaching the detail view a new prop. If neither can be had, the
 * screen says so and stays on the list. Back from a memory opened this way clears the
 * parameter and leaves for `returnTo`; a normal tap on a card is untouched.
 *
 * The mocks below are the same shape `JournalScreen.capture.test.js` uses to mount this same
 * screen under jest -- the native modules the screen's own imports pull in regardless of what
 * is exercised, trimmed to a minimal feed (empty) since nothing here is about the list itself.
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
  return {
    __esModule: true,
    default: Stub,
    Marker: Stub,
    Callout: Stub,
    Polyline: Stub,
    PROVIDER_GOOGLE: 'google',
  };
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

// The local database is never reached through here: `DatabaseService` below is a stand-in, and
// nothing in this file opens a real connection.
jest.mock('../../database', () => {
  const schema = require('../../database/schema');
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

/**
 * `JournalApi.getEntry` is this task's own fallback read -- `getEntryByServerId` below is the
 * local one. Both default to "nothing found" and each test says what it needs.
 */
jest.mock('../../api', () => ({
  ReactionsApi: { likeEntry: jest.fn(async () => ({})), unlikeEntry: jest.fn(async () => ({})) },
  CommentsApi: { addComment: jest.fn(async () => ({})) },
  JournalApi: { getEntry: jest.fn(async () => null) },
}));

jest.mock('../../sync/SyncEngine', () => ({
  SyncEngine: { addListener: jest.fn(() => () => {}), syncNow: jest.fn(async () => ({})) },
  SyncEvent: { SYNC_COMPLETED: 'sync_completed' },
}));

jest.mock('../../services/SettingsService', () => {
  const service = {
    getOrCreateDefaultJournal: jest.fn(async () => 'journal-1'),
    getDefaultJournalId: jest.fn(async () => 'journal-1'),
    getStorageMode: jest.fn(async () => 'cloud_sync'),
    isSyncEnabled: jest.fn(async () => true),
    get: jest.fn(async () => null),
  };
  return {
    __esModule: true,
    SettingsService: service,
    StorageMode: { LOCAL_ONLY: 'local_only', CLOUD_SYNC: 'cloud_sync' },
    default: service,
  };
});

// 073 T010 fix round 1 (C1): `JournalScreen` now calls `LookService.getLook()` once on mount
// (useAccountLook's own fetch trigger) -- unmocked, that reaches the real `ApiClient` ->
// `NetworkMonitor` -> `@react-native-community/netinfo`, which this file never set up and has
// nothing to do with. This is irrelevant to what the file tests; stub it out the same way
// `JournalScreen.background.test.js` does.
jest.mock('../../services/LookService', () => {
  const look = { journalType: null, backgroundId: null, font: null, textSize: null, textColour: null };
  const service = {
    getCachedLookSync: jest.fn(() => look),
    getLook: jest.fn(async () => look),
    addListener: jest.fn(() => () => {}),
  };
  return { __esModule: true, LookService: service, default: service };
});

jest.mock('../../context', () => ({
  useRealtime: () => ({ isConnected: true, unreadNotificationCount: 0, notifications: [] }),
  useSync: () => ({ pendingCount: 0, failedCount: 0, isSyncing: false, isOnline: true }),
  SyncState: { IDLE: 'idle' },
}));

jest.mock('../../context/AuthContext', () => ({
  __esModule: true,
  useAuth: () => ({ user: { id: 'user-1', name: 'Sam' }, isAuthenticated: true }),
}));

jest.mock('../../hooks/useJournalRealtime', () => ({
  useJournalRealtime: () => ({}),
}));

// `useFocusEffect` runs the real effect on mount (as React Navigation does on focus), rather
// than swallowing it -- the screen's own "is there an unsaved edit" read goes through it.
// `useNavigation` is imported by the screen but never called (navigation arrives as a prop).
jest.mock('@react-navigation/native', () => {
  const React = require('react');
  return {
    useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
    useFocusEffect: (effect) => {
      React.useEffect(() => {
        const cleanup = effect();
        return () => {
          if (typeof cleanup === 'function') cleanup();
        };
      }, [effect]);
    },
  };
});

jest.mock('../../services/LocationService', () => ({
  __esModule: true,
  default: {
    checkPermissions: jest.fn(async () => ({ foreground: 'granted' })),
    getCurrentLocation: jest.fn(async () => ({ latitude: 48.8809, longitude: 2.3553 })),
    reverseGeocode: jest.fn(async () => ({ formattedAddress: 'Gare du Nord' })),
    extractLocationFromExif: jest.fn(() => null),
  },
}));

/**
 * An empty feed -- nothing here is about the list, only about the detail view this screen
 * shows over it. `deleteEntry` is exported so a test can assert "no Delete" by its absence.
 */
jest.mock('../../hooks/useJournal', () => {
  const deleteEntry = jest.fn(async () => {});
  return {
    __esModule: true,
    useJournal: jest.fn(() => ({
      entries: [],
      loading: false,
      error: null,
      refreshing: false,
      hasMore: false,
      refresh: jest.fn(async () => {}),
      loadMore: jest.fn(async () => {}),
      createEntry: jest.fn(async () => ({})),
      deleteEntry,
    })),
    __deleteEntry: deleteEntry,
  };
});

/**
 * `getEntryByServerId` is the local half of the contract -- each test says what it resolves
 * to. The calendar queries are given harmless empty answers: nothing here is about the day
 * list, and `journalId` still has to resolve for the screen to finish initialising.
 */
jest.mock('../../services/DatabaseService', () => {
  const service = {
    getEntryByServerId: jest.fn(async () => null),
    getEntriesByJournalId: jest.fn(async () => []),
    getEntriesInRange: jest.fn(async () => []),
    getCalendarIndexRows: jest.fn(async () => []),
  };
  return { __esModule: true, DatabaseService: service, default: service };
});

jest.mock('../../services/JournalService', () => {
  const service = {
    reshareEntry: jest.fn(async () => ({ localId: 'local-refused', shareState: null })),
    on: jest.fn(() => () => {}),
  };
  return { __esModule: true, JournalService: service, default: service };
});

jest.mock('../../services/CaptureDraftStore', () => {
  const slotDirectory = (slot) => `file:///documents/capture-drafts/${slot}/`;
  const store = {
    DraftSlot: { NEW: 'new', EDIT: 'edit' },
    TEXT_DEBOUNCE_MS: 500,
    slotDirectory,
    load: jest.fn(async () => null),
    addPiece: jest.fn(async (slot, piece) => piece),
    removePiece: jest.fn(async () => null),
    updateText: jest.fn(() => null),
    flush: jest.fn(async () => {}),
    startEdit: jest.fn(async () => null),
    getEditFor: jest.fn(async () => null),
    discard: jest.fn(async () => {}),
    clearAfterSave: jest.fn(async () => {}),
  };
  return { __esModule: true, ...store, default: store };
});

jest.mock('../../services/CaptureLocation', () => {
  const place = { lat: 51.5308, lng: -0.1238, accuracy: 12 };
  const api = {
    withLocation: jest.fn(async (capture) => ({ ...capture, location: place })),
    stampLocation: jest.fn(async () => place),
    setCaptureEnabled: jest.fn(),
    isCaptureEnabled: jest.fn(() => true),
    clearCachedLocation: jest.fn(),
  };
  return { __esModule: true, ...api, default: api };
});

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Alert, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import JournalScreen from '../JournalScreen';
import { JournalEntryDetail } from '../JournalEntryDetail';
import { DatabaseService } from '../../services/DatabaseService';
import { JournalApi } from '../../api';
import { __deleteEntry as deleteEntryMock } from '../../hooks/useJournal';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

/** What `DatabaseService.getEntryByServerId` resolves to when the phone already has the memory. */
const LOCAL_ENTRY = {
  localId: 'local-1',
  serverId: 'srv-1',
  journalId: 'journal-1',
  userId: 'user-1',
  date: '2026-11-01',
  createdAt: Date.now(),
  contentBlocks: [{ type: 'text', content: 'the local copy of this memory' }],
};

/** What `JournalApi.getEntry` resolves to -- the raw server DTO `adaptEntry` maps. */
const SERVER_ENTRY_RAW = {
  id: 'srv-1',
  journalId: 'journal-1',
  userId: 'user-2',
  date: '2026-11-02',
  datePrecision: 'day',
  createdAt: '2026-11-02T10:00:00.000Z',
  updatedAt: '2026-11-02T10:00:00.000Z',
  visibility: 'private',
  contentBlocks: [{ type: 'text', content: 'the server copy of this memory' }],
  author: { id: 'user-2', name: 'Alex' },
};

const openMemoryParams = (overrides = {}) => ({
  openMemory: { entryId: 'srv-1', returnTo: 'Timeline', requestedAt: 1, ...overrides },
});

// ---------------------------------------------------------------------------
// Harness
// ---------------------------------------------------------------------------

const mounted = [];

/** The screen, with a watchable navigator. `routeParams` of `undefined` means no `route` prop at all. */
async function render(routeParams) {
  const navigation = { navigate: jest.fn(), goBack: jest.fn(), setParams: jest.fn() };
  const route = routeParams === undefined ? undefined : { params: routeParams };
  let tree;
  await act(async () => {
    tree = route
      ? create(<JournalScreen navigation={navigation} route={route} />)
      : create(<JournalScreen navigation={navigation} />);
  });
  mounted.push(tree);
  return { tree, navigation };
}

/** Re-render with a new `route`, as React Navigation does when params change under a mounted screen. */
async function updateRoute(tree, navigation, routeParams) {
  await act(async () => {
    tree.update(<JournalScreen navigation={navigation} route={{ params: routeParams }} />);
  });
}

const silencedWarnings = [];
const silenceWarnings = () => {
  const spy = jest.spyOn(console, 'warn').mockImplementation(() => {});
  silencedWarnings.push(spy);
  return spy;
};

let alertSpy;

beforeEach(() => {
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

afterEach(() => {
  while (mounted.length) {
    const tree = mounted.pop();
    try {
      act(() => {
        tree.unmount();
      });
    } catch {
      /* already gone */
    }
  }
  while (silencedWarnings.length) {
    silencedWarnings.pop().mockRestore();
  }
  alertSpy.mockRestore();
  jest.clearAllMocks();
});

/** Every string the tree renders, flattened -- children may be an array of fragments. */
const textsAnywhere = (node) =>
  node
    .findAllByType(Text)
    .map((t) => (Array.isArray(t.props.children) ? t.props.children.join('') : t.props.children))
    .filter((value) => typeof value === 'string');

const iconsIn = (node) => node.findAllByType(Ionicons).map((icon) => icon.props.name);

/** The detail view's own header button carrying this icon (its back arrow). */
function controlWithIcon(tree, icon) {
  const matches = tree.root
    .findAllByType(TouchableOpacity)
    .filter((node) => iconsIn(node).includes(icon));
  if (matches.length === 0) {
    throw new Error(`No control carries the "${icon}" icon`);
  }
  return matches[0];
}

/** The detail view's pencil or trash, by testID -- `undefined` when the screen drew neither
 * (067 T035, replacing the old "..." -> "Entry Options" menu). */
function controlWithTestID(tree, testID) {
  const matches = tree.root.findAll(
    (node) =>
      node.type === TouchableOpacity &&
      node.props?.testID === testID &&
      typeof node.props?.onPress === 'function',
  );
  return matches[matches.length - 1];
}

const tap = async (control) => {
  await act(async () => {
    control.props.onPress();
  });
};

// ---------------------------------------------------------------------------
// FR-021 / contracts/journal-open.md
// ---------------------------------------------------------------------------

describe('opening a memory the Timeline asked for (FR-021, contracts/journal-open.md)', () => {
  it('opens the local copy when it has one, and leaves it editable', async () => {
    DatabaseService.getEntryByServerId.mockResolvedValueOnce(LOCAL_ENTRY);

    const { tree, navigation } = await render(openMemoryParams());

    expect(textsAnywhere(tree.root)).toContain('the local copy of this memory');
    expect(JournalApi.getEntry).not.toHaveBeenCalled();

    // Editable: the pencil really reaches the capture screen on this memory, exactly as it
    // does for any other memory on this screen (FR-018's own path, `openEdit`) -- 067 T035
    // replaced the old "..." -> "Entry Options" -> Edit menu with a direct tap.
    await tap(controlWithTestID(tree, 'entry-detail-edit'));

    expect(navigation.navigate).toHaveBeenCalledWith('Capture', {
      mode: 'edit',
      entryLocalId: 'local-1',
    });
  });

  it('opens the server copy, read-only, when there is no local copy yet (no Edit, no Delete)', async () => {
    DatabaseService.getEntryByServerId.mockResolvedValueOnce(null);
    JournalApi.getEntry.mockResolvedValueOnce(SERVER_ENTRY_RAW);

    const { tree, navigation } = await render(openMemoryParams());

    expect(textsAnywhere(tree.root)).toContain('the server copy of this memory');

    // No Edit, no Delete: `onEdit`/`onDelete` are left undefined for this read-only server
    // copy, so the detail view draws neither control at all (067 T035) -- not a control that
    // no-ops when pressed.
    expect(controlWithTestID(tree, 'entry-detail-edit')).toBeUndefined();
    expect(controlWithTestID(tree, 'entry-detail-delete')).toBeUndefined();
    expect(navigation.navigate).not.toHaveBeenCalledWith('Capture', expect.anything());
    expect(deleteEntryMock).not.toHaveBeenCalled();

    // And the detail view is still the one on screen.
    expect(tree.root.findAllByType(JournalEntryDetail)).toHaveLength(1);
  });

  it("says \"Couldn't load this memory\" and stays on the list when neither can be had", async () => {
    DatabaseService.getEntryByServerId.mockResolvedValueOnce(null);
    JournalApi.getEntry.mockRejectedValueOnce(new Error('network down'));
    const warned = silenceWarnings();

    const { tree, navigation } = await render(openMemoryParams());

    expect(alertSpy).toHaveBeenCalledWith("Couldn't load this memory");
    expect(tree.root.findAllByType(JournalEntryDetail)).toHaveLength(0);
    expect(navigation.navigate).not.toHaveBeenCalled();
    // The parameter is cleared so the failed request is not retried on the next render.
    expect(navigation.setParams).toHaveBeenCalledWith({ openMemory: undefined });
    expect(warned).toHaveBeenCalled();
  });

  it('Back from that detail clears the parameter and navigates to returnTo', async () => {
    DatabaseService.getEntryByServerId.mockResolvedValueOnce(LOCAL_ENTRY);

    const { tree, navigation } = await render(openMemoryParams({ returnTo: 'Timeline' }));
    expect(tree.root.findAllByType(JournalEntryDetail)).toHaveLength(1);

    await tap(controlWithIcon(tree, 'arrow-back'));

    expect(navigation.setParams).toHaveBeenCalledWith({ openMemory: undefined });
    expect(navigation.navigate).toHaveBeenCalledWith('Timeline');
    expect(tree.root.findAllByType(JournalEntryDetail)).toHaveLength(0);
  });

  it('a repeated openMemory for the same entryId with a new requestedAt re-fetches', async () => {
    DatabaseService.getEntryByServerId
      .mockResolvedValueOnce(LOCAL_ENTRY)
      .mockResolvedValueOnce(LOCAL_ENTRY);

    const { tree, navigation } = await render(openMemoryParams({ requestedAt: 1 }));
    expect(DatabaseService.getEntryByServerId).toHaveBeenCalledTimes(1);

    // Same entryId, a new requestedAt: the contract says this counts again, not a no-op.
    await updateRoute(tree, navigation, openMemoryParams({ requestedAt: 2 }));

    expect(DatabaseService.getEntryByServerId).toHaveBeenCalledTimes(2);
  });

  it('without the openMemory param, the Journal behaves exactly as today (regression)', async () => {
    const { tree, navigation } = await render(undefined);

    expect(DatabaseService.getEntryByServerId).not.toHaveBeenCalled();
    expect(JournalApi.getEntry).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
    expect(tree.root.findAllByType(JournalEntryDetail)).toHaveLength(0);
    expect(navigation.navigate).not.toHaveBeenCalled();
    expect(navigation.setParams).not.toHaveBeenCalled();
  });
});
