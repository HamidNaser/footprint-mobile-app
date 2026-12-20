/**
 * 073 T010 (FR-008, FR-012, US2 scenarios 3-5) -- the Journal screen itself wires the account's
 * saved look into `JournalBackground`, behind the entry-cards list (never on top of or inside a
 * card) and ahead of `QuickCaptureBar`. The resolution/fallback logic itself (built-in vs
 * uploaded/made, unknown id, download failure, offline) is covered in depth by
 * `components/journal/__tests__/JournalBackground.test.js`; this file is wiring only --
 * `LookService` is read, its ids reach `JournalBackground`, and nothing else on the screen
 * (header, entries, White/Dark) changes because of it.
 *
 * **Fix round 1 (C1/C2).** The screen seeds from `LookService.getCachedLookSync()` via
 * `useAccountLook()` (same as `JournalEntryCard`, T009) *and* triggers the actual
 * `LookService.getLook()` fetch once per mount -- the one thing nothing in this feature did
 * before this fix, which meant the real look never moved past `DEFAULT_LOOK` on a device. An
 * earlier draft that warmed the cache via a bare `LookService.getLook().then(setState)` broke
 * three unrelated JournalScreen test files with no `NetworkMonitor`/`netinfo` mock of their own;
 * `useAccountLook` fixes that by not reaching `ApiClient` at all in the mocked `LookService`
 * shape this file (and those three) now share -- `getLook` here is a plain `jest.fn()`, never the
 * real implementation.
 *
 * Mocks below are the lighter-weight empty-feed harness `JournalScreen.photosIcon.test.js` uses
 * to mount this screen; the additions are `LookService` (a small working fake with real
 * `addListener`/notify semantics, so a case can prove a late-resolving fetch actually changes
 * what is rendered) and `JournalBackgroundsApi` (stubbed so a non-built-in id never reaches a
 * real network/token in a case that is not testing that path).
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

jest.mock('../../api', () => ({
  ReactionsApi: { likeEntry: jest.fn(async () => ({})), unlikeEntry: jest.fn(async () => ({})) },
  CommentsApi: { addComment: jest.fn(async () => ({})) },
  JournalApi: { getEntry: jest.fn(async () => null) },
}));

jest.mock('../../sync/SyncEngine', () => ({
  SyncEngine: { addListener: jest.fn(() => () => {}), syncNow: jest.fn(async () => ({})) },
  SyncEvent: { SYNC_COMPLETED: 'sync_completed' },
}));

jest.mock('../../sync/NetworkMonitor', () => ({
  NetworkMonitor: {
    isOffline: jest.fn(() => false),
    isOnline: jest.fn(() => true),
    addListener: jest.fn(() => () => {}),
  },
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

jest.mock('../../context', () => {
  const useRealtime = jest.fn(() => ({ isConnected: true, unreadNotificationCount: 0, notifications: [] }));
  const useSync = jest.fn(() => ({ pendingCount: 0, failedCount: 0, isSyncing: false, isOnline: true }));
  return { __esModule: true, useRealtime, useSync, SyncState: { IDLE: 'idle' } };
});

jest.mock('../../context/AuthContext', () => ({
  __esModule: true,
  useAuth: () => ({ user: { id: 'user-1', name: 'Sam' }, isAuthenticated: true }),
}));

jest.mock('../../hooks/useJournalRealtime', () => ({
  useJournalRealtime: () => ({}),
}));

jest.mock('../../hooks/useStoryBacklogCount', () => {
  const useStoryBacklogCount = jest.fn(() => null);
  return { __esModule: true, useStoryBacklogCount, default: useStoryBacklogCount };
});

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

// An empty feed -- this file is about the background/label around the list, not the list itself.
jest.mock('../../hooks/useJournal', () => ({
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
    deleteEntry: jest.fn(async () => {}),
  })),
}));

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
  const store = {
    DraftSlot: { NEW: 'new', EDIT: 'edit' },
    TEXT_DEBOUNCE_MS: 500,
    slotDirectory: (slot) => `file:///documents/capture-drafts/${slot}/`,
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
  const api = {
    withLocation: jest.fn(async (capture) => capture),
    stampLocation: jest.fn(async () => null),
    setCaptureEnabled: jest.fn(),
    isCaptureEnabled: jest.fn(() => true),
    clearCachedLocation: jest.fn(),
  };
  return { __esModule: true, ...api, default: api };
});

// 073 T010 fix round 1: the account's saved look. A small working fake rather than bare
// `jest.fn()` stubs -- `addListener` really stores subscribers and `__notify` really calls them,
// matching the real `LookService`'s own `addListener`/`_setCache` contract (see
// `services/__tests__/LookService.test.js`) closely enough that `useAccountLook` (real, not
// mocked, in this file) behaves exactly as it would against the real service. `getLook` defaults
// to resolving whatever `getCachedLookSync()` currently returns -- each case overrides either as
// needed.
jest.mock('../../services/LookService', () => {
  let listeners = [];
  const LookService = {
    getCachedLookSync: jest.fn(),
    getLook: jest.fn(async () => LookService.getCachedLookSync()),
    addListener: jest.fn((callback) => {
      listeners.push(callback);
      return () => { listeners = listeners.filter((l) => l !== callback); };
    }),
    __notify: (look) => listeners.forEach((callback) => callback(look)),
    __resetListeners: () => { listeners = []; },
  };
  return { __esModule: true, LookService, default: LookService };
});

// 073 T010: never actually reached for a built-in id, but stubbed so any accidental call during
// an unrelated case fails the assertion rather than hitting a real network/token.
jest.mock('../../api/JournalBackgroundsApi', () => ({
  listUploadedBackgrounds: jest.fn(async () => []),
  listKeptJournalDesigns: jest.fn(async () => []),
}));

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Image, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import JournalScreen from '../JournalScreen';
import { LookService } from '../../services/LookService';
import { listUploadedBackgrounds, listKeptJournalDesigns } from '../../api/JournalBackgroundsApi';

async function render() {
  const navigation = { navigate: jest.fn(), goBack: jest.fn(), setParams: jest.fn() };
  let tree;
  await act(async () => {
    tree = create(<JournalScreen navigation={navigation} />);
  });
  return tree;
}

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
};

const byTestId = (tree, id) => tree.root.findAllByProps({ testID: id })[0];
const textsAnywhere = (node) =>
  node
    .findAllByType(Text)
    .flatMap((t) => (Array.isArray(t.props.children) ? t.props.children.flat(3) : [t.props.children]))
    .filter((value) => typeof value === 'string');
const iconsIn = (node) => node.findAllByType(Ionicons).map((icon) => icon.props.name);
const controlWithIcon = (tree, icon) =>
  tree.root.findAllByType(TouchableOpacity).find((node) => iconsIn(node).includes(icon));

let mounted = [];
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
  // Unmounting above already unsubscribes every `useAccountLook` listener via its own cleanup;
  // this is belt-and-braces so a leftover from a tree that failed to unmount cleanly can never
  // leak a notification into the next test.
  LookService.__resetListeners();
  jest.clearAllMocks();
});

describe('a saved background (US2 scenario 3)', () => {
  it('draws the picture and label behind the list, and leaves the header/sync rows untouched', async () => {
    LookService.getCachedLookSync.mockReturnValue({
      journalType: 'classic',
      backgroundId: 'classic-2',
      font: null,
      textSize: null,
      textColour: null,
    });

    const tree = await render();
    mounted.push(tree);
    await flush();

    expect(byTestId(tree, 'journal-background-image')).toBeDefined();
    expect(byTestId(tree, 'journal-background-label')).toBeDefined();
    expect(textsAnywhere(byTestId(tree, 'journal-background-label')).join(' ')).toContain('Classic');
    expect(textsAnywhere(byTestId(tree, 'journal-background-label')).join(' ')).toContain('Fantasy');

    // The header is unaffected: the bell and the avatar are both still there, unrelated to the
    // background below it.
    expect(controlWithIcon(tree, 'notifications-outline')).toBeDefined();
  });
});

describe('an id the phone cannot resolve (US2 scenario 4)', () => {
  // An id of the uploaded/made-journal shape that is in neither list -- an upload deleted on
  // another device, say. Built-in-shaped ids are no longer in this category: since the final
  // review's M1 the pair is resolved the way `foot-print-web` resolves it, so a stray position
  // or a dropped journal type's prefix draws the type's first background rather than nothing
  // (`components/journal/__tests__/JournalBackground.test.js` holds that rule).
  it('shows no picture but still shows the label, from the saved ids', async () => {
    LookService.getCachedLookSync.mockReturnValue({
      journalType: 'classic',
      backgroundId: 'bg-deleted-elsewhere',
      font: null,
      textSize: null,
      textColour: null,
    });

    const tree = await render();
    mounted.push(tree);
    await flush();

    expect(byTestId(tree, 'journal-background-image')).toBeUndefined();
    expect(byTestId(tree, 'journal-background-label')).toBeDefined();
  });
});

describe('nothing saved yet (default look)', () => {
  it('shows neither a picture nor a label, and the screen renders exactly as before', async () => {
    LookService.getCachedLookSync.mockReturnValue({
      journalType: null,
      backgroundId: null,
      font: null,
      textSize: null,
      textColour: null,
    });

    const tree = await render();
    mounted.push(tree);
    await flush();

    expect(byTestId(tree, 'journal-background-image')).toBeUndefined();
    expect(byTestId(tree, 'journal-background-label')).toBeUndefined();
    expect(controlWithIcon(tree, 'notifications-outline')).toBeDefined();
  });
});

describe('offline, or a failed list call for an uploaded/made-journal id (US2 scenario 4)', () => {
  it('falls back to plain without throwing, label still shown from the saved ids', async () => {
    LookService.getCachedLookSync.mockReturnValue({
      journalType: 'classic',
      backgroundId: 'bg-77',
      font: null,
      textSize: null,
      textColour: null,
    });
    listUploadedBackgrounds.mockRejectedValue(new Error('No internet connection'));
    listKeptJournalDesigns.mockRejectedValue(new Error('No internet connection'));

    const tree = await render();
    mounted.push(tree);
    await flush();

    expect(byTestId(tree, 'journal-background-image')).toBeUndefined();
    expect(byTestId(tree, 'journal-background-label')).toBeDefined();
    expect(textsAnywhere(byTestId(tree, 'journal-background-label')).join(' ')).toContain('bg-77');
  });
});

describe('the screen triggers the actual fetch once per mount (C1 fix)', () => {
  it('calls LookService.getLook() exactly once, warming the cache for this session', async () => {
    LookService.getCachedLookSync.mockReturnValue({
      journalType: 'classic',
      backgroundId: 'classic-2',
      font: null,
      textSize: null,
      textColour: null,
    });

    const tree = await render();
    mounted.push(tree);
    await flush();

    expect(LookService.getLook).toHaveBeenCalledTimes(1);
  });
});

describe('a fetch resolving after mount actually updates what is rendered (C2 fix)', () => {
  it('swaps the background picture and label once LookService.getLook() resolves with a different look', async () => {
    // What this device already had cached, before this mount -- the never-chosen default, the
    // realistic worst case the bug report described (nothing had ever warmed the cache).
    LookService.getCachedLookSync.mockReturnValue({
      journalType: null,
      backgroundId: null,
      font: null,
      textSize: null,
      textColour: null,
    });
    // What the server actually has saved, which only arrives once `getLook()` resolves --
    // mirroring the real `LookService._setCache`, notification happens as part of resolving,
    // not as some separate later event.
    LookService.getLook.mockImplementation(async () => {
      const fetched = {
        journalType: 'events',
        backgroundId: 'events-5',
        font: null,
        textSize: null,
        textColour: null,
      };
      LookService.__notify(fetched);
      return fetched;
    });

    const tree = await render();
    mounted.push(tree);
    await flush();

    // What actually rendered is the server's answer (events-5 is Space, JOURNALS index 4,
    // foot-print-web JournalCustomizationSidebar.jsx), never the cached default this device
    // started with -- proving the update came from the fetch resolving, not from a render-time
    // snapshot of whatever `getCachedLookSync()` happened to hold at first paint.
    expect(byTestId(tree, 'journal-background-image')).toBeDefined();
    expect(byTestId(tree, 'journal-background-label')).toBeDefined();
    expect(textsAnywhere(byTestId(tree, 'journal-background-label')).join(' ')).toContain('Events');
    expect(textsAnywhere(byTestId(tree, 'journal-background-label')).join(' ')).toContain('Space');
  });
});
