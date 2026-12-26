/** see the describe blocks below */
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

const mockFeed = { entries: [] };
const mockToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
jest.mock('../../hooks/useJournal', () => ({
  __esModule: true,
  useJournal: jest.fn(() => ({
    entries: mockFeed.entries,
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

/** Probes in place of the three heavy components: they record the props the screen gives them. */
jest.mock('../../components/journal/JournalEntryCard', () => {
  const R = require('react');
  const actual = jest.requireActual('../../components/journal/JournalEntryCard');
  return {
    ...actual,
    JournalEntryCard: (props) => R.createElement('CardProbe', { ...props, testID: `card-${props.entry.localId}` }),
  };
});
jest.mock('../../components/journal/FullScreenMediaViewer', () => {
  const R = require('react');
  const Probe = (props) => R.createElement('ViewerProbe', props);
  return { __esModule: true, FullScreenMediaViewer: Probe, default: Probe };
});
jest.mock('../JournalEntryDetail', () => {
  const R = require('react');
  return { __esModule: true, JournalEntryDetail: (props) => R.createElement('DetailProbe', props) };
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
    getEntriesInRange: jest.fn(async () => mockFeed.entries),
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

import JournalScreen from '../JournalScreen';
import { DatabaseService } from '../../services/DatabaseService';

/**
 * 049 T016 (FR-007, US2-AS4): the Journal screen tells the detail view and the full-screen viewer
 * whether the memory is the signed-in person's own (user-1), so a video or voice note in it asks
 * for a fresh address. Real screen, probes in place of the card, viewer and detail view.
 */
const entryBy = (localId, userId) => ({
  localId, serverId: `srv-${localId}`, journalId: 'journal-1', userId,
  date: mockToday(), createdAt: Date.now(), visibility: 'private',
  contentBlocks: [{ type: 'video', media: [{ id: 'v1', serverUrl: 'https://cdn/old.mp4' }] }],
});

const mounted = [];
async function render() {
  let tree;
  await act(async () => {
    tree = create(<JournalScreen navigation={{ navigate: jest.fn(), goBack: jest.fn(), setParams: jest.fn() }} />);
  });
  mounted.push(tree);
  return tree;
}
const one = (tree, type) => tree.root.findAll((n) => n.type === type)[0];

afterEach(() => {
  while (mounted.length) { const t = mounted.pop(); try { act(() => t.unmount()); } catch { /* gone */ } }
  mockFeed.entries = [];
});

describe('JournalScreen hands ownership to the viewer, from a feed-card tap', () => {
  it.each([
    ['her own memory', 'user-1', true],
    ["someone else's memory", 'user-2', false],
  ])('%s: viewer isOwn is %s', async (_n, owner, expected) => {
    mockFeed.entries = [entryBy('e1', owner)];
    const tree = await render();
    const card = one(tree, 'CardProbe');
    expect(card).toBeTruthy();
    await act(async () => { card.props.onVideoPress(card.props.entry.contentBlocks[0].media, 0); });
    const viewer = one(tree, 'ViewerProbe');
    expect(viewer.props.visible).toBe(true);
    expect(viewer.props.mediaType).toBe('video');
    expect(viewer.props.isOwn).toBe(expected);
  });
});

describe('JournalScreen hands ownership to the detail view (opened as the Timeline asks)', () => {
  it.each([
    ['her own memory', 'user-1', true],
    ["someone else's memory", 'user-2', false],
  ])('%s: detail isOwn is %s', async (_n, owner, expected) => {
    DatabaseService.getEntryByServerId.mockResolvedValueOnce(entryBy('e1', owner));
    let tree;
    await act(async () => {
      tree = create(
        <JournalScreen
          navigation={{ navigate: jest.fn(), goBack: jest.fn(), setParams: jest.fn() }}
          route={{ params: { openMemory: { entryId: 'srv-e1', returnTo: 'Timeline', requestedAt: 1 } } }}
        />,
      );
    });
    mounted.push(tree);
    const detail = one(tree, 'DetailProbe');
    expect(detail).toBeTruthy();
    expect(detail.props.isOwn).toBe(expected);
  });
});
