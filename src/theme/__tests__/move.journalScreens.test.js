/**
 * 059 T013 (part 1): the Journal screen and the entry detail follow the look. Drawn on White and on
 * Dark and scanned (see move.journalComponents.test.js for what the scan checks). The mocks are the
 * ones JournalScreen.openMemory.test.js uses.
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
    addListener: jest.fn(() => () => {}),
    getTheme: jest.fn(async () => 'light'),
    setTheme: jest.fn(async () => {}),
    get: jest.fn(async () => null),
  };
  return {
    __esModule: true,
    SettingsService: service,
    StorageMode: { LOCAL_ONLY: 'local_only', CLOUD_SYNC: 'cloud_sync' },
    default: service,
  };
});

// 073 T010 fix round 1 (C1): `JournalScreen`/`JournalEntryCard` now call/subscribe to
// `LookService` (`useAccountLook`'s own fetch trigger on mount) -- unmocked, that reaches the
// real `ApiClient` -> `NetworkMonitor` -> `@react-native-community/netinfo`, which this file
// never set up and has nothing to do with (it is about White/Dark colours, a different "look"
// entirely -- see `LookService.js`'s own header for the distinction).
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

jest.mock('@expo/vector-icons', () => {
  const { IconStub } = require('../testing/lookKit');
  return { Ionicons: IconStub, MaterialIcons: IconStub, FontAwesome: IconStub };
});
jest.mock('../../components/media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});

import React from 'react';
import { StyleSheet } from 'react-native';
import { act } from 'react-test-renderer';
import { renderLook, unmountAll, faintFills, scan, unreadable, whiteLeft, norm, faintPlaceholders } from '../testing/lookKit';
import { palettes } from '../palettes';
import { useJournal } from '../../hooks/useJournal';
import JournalScreen from '../../screens/JournalScreen';
import { JournalEntryDetail } from '../../screens/JournalEntryDetail';

global.IS_REACT_ACT_ENVIRONMENT = true;

const noop = () => {};
const ENTRY = {
  localId: 'local-1', serverId: 'srv-1', journalId: 'journal-1', userId: 'user-1', date: '2026-11-01',
  datePrecision: 'day', createdAt: Date.now(), visibility: 'private', syncStatus: 'synced',
  contentBlocks: [
    { type: 'text', content: 'The arcade smelled of rain' },
    { type: 'photos', media: [{ id: 'p1', url: 'https://cdn/p1.jpg', kind: 'photo' }] },
  ],
};

const CASES = {
  'JournalScreen (a memory in the feed)': () => <JournalScreen navigation={{ navigate: noop, goBack: noop, setParams: noop }} />,
  'JournalScreen (empty feed)': () => <JournalScreen navigation={{ navigate: noop, goBack: noop, setParams: noop }} />,
  JournalEntryDetail: () => <JournalEntryDetail entry={ENTRY} onBack={noop} onEdit={noop} onDelete={noop} />,
  'JournalEntryDetail (not found)': () => <JournalEntryDetail entry={null} onBack={noop} />,
};

async function draw(name, look) {
  useJournal.mockReturnValue({
    entries: name.includes('empty') ? [] : [ENTRY], loading: false, error: null, refreshing: false, hasMore: false,
    refresh: jest.fn(async () => {}), loadMore: jest.fn(async () => {}), createEntry: jest.fn(async () => ({})), deleteEntry: jest.fn(async () => {}),
  });
  const tree = await renderLook(CASES[name](), look);
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
  return tree;
}

const ALLOWED = ['#000000', 'rgba(0,0,0,0.5)', 'rgba(0,0,0,0.3)', 'rgba(0,0,0,0.4)', 'rgba(0,0,0,0.35)'];
const flat = (node) => StyleSheet.flatten(node && node.props && node.props.style) || {};

afterEach(unmountAll);

describe.each(Object.keys(CASES))('%s', (name) => {
  it('on Dark: no fill is lost against the panel it sits on (under 1.15:1)', async () => {
    expect(faintFills(scan(await draw(name, 'dark'), 'dark'))).toEqual([]);
  });

  it('on Dark: everything is readable and no White-only surface is left', async () => {
    const tree = await draw(name, 'dark');
    const found = scan(tree, 'dark');
    expect(found.texts.length + found.icons.length).toBeGreaterThan(0);
    expect(unreadable(found)).toEqual([]);
    expect(faintPlaceholders(found)).toEqual([]);
    // '#8E8E93' is SyncStatusBadge's own dot, a file of the shared-components group, not this one.
    expect(whiteLeft(found, [...ALLOWED, '#8e8e93'])).toEqual([]);
  });

  it('on White: only White palette values, and it draws as much as Dark', async () => {
    const white = scan(await draw(name, 'white'), 'white');
    const dark = scan(await draw(name, 'dark'), 'dark');
    expect(white.texts.length).toBe(dark.texts.length);
    const values = new Set(Object.values(palettes.white).map(norm));
    [...white.backgrounds, ...white.texts.map((t) => t.colour), ...white.icons.map((i) => i.colour)]
      .filter(Boolean)
      .forEach((c) => {
        if (/^hsl\(|^#[0-9a-f]{8}$/i.test(c) || ['#ddd', '#fff'].includes(norm(c))) return; // SyncStatusBadge and WaveformStrip are other groups' files
        expect(values.has(norm(c))).toBe(true);
      });
  });
});

describe('the page behind the Journal', () => {
  it('Dark: the feed page is the Dark blue-white replacement, White keeps #f0f4ff', async () => {
    const dark = scan(await draw('JournalScreen (a memory in the feed)', 'dark'), 'dark').backgrounds.map(norm);
    expect(dark).toContain(norm(palettes.dark.backgroundBlue));
    expect(dark).not.toContain('#f0f4ff');
    const white = scan(await draw('JournalScreen (a memory in the feed)', 'white'), 'white').backgrounds.map(norm);
    expect(white).toContain('#f0f4ff');
  });
  it('the detail screen keeps its black photo backdrop only inside the viewer, and its page follows the look', async () => {
    const dark = scan(await draw('JournalEntryDetail', 'dark'), 'dark').backgrounds.map(norm);
    expect(dark).not.toContain('#f2f2f7');
    expect(dark).not.toContain('#ffffff');
    const white = scan(await draw('JournalEntryDetail', 'white'), 'white').backgrounds.map(norm);
    expect(white).toContain('#ffffff');
  });
});
