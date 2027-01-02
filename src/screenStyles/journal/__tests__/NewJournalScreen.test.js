/**
 * 090 T004 (FR-002, FR-004, FR-017, FR-019, FR-022; US1 scenarios 1-3): `JournalScreen` with the
 * optional `newLook` prop, header part.
 *
 * `newLook = { tab, onTabChange, Page, Header, Tabs, Untold, useColours }`. The New parts come in as
 * components (and `useColours`, a hook returning the frame's colours) so JournalScreen imports no
 * New code. This file passes simple fakes for them: what is tested is what JournalScreen hands
 * them and what it draws itself (cloud button, sync status, date bar, card frame, no chip).
 *
 * The mocks are `src/screens/__tests__/JournalScreen.photosIcon.test.js`'s, with the feed and the
 * day read taken from `mockEntries` / `mockDayEntries` so a case can put a photo-only memory on
 * screen.
 */

let mockEntries = [];
let mockDayEntries = [];
const mockNavigate = jest.fn();
// 090 T005: what `getEntriesByJournalId` (the "newest written" read behind FR-012) returns, and
// the realtime hook's state, so a case can save a memory while away or raise the new-entries banner.
let mockWritten = [];
const mockCardMounts = { count: 0 };
const mockRealtime = { hasNewEntries: false, newEntryCount: 0, clearNewEntries: () => {} };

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

// The local database is never reached through here -- `DatabaseService` below is a stand-in.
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

// `PhotosSheet` (mounted for real below) reads this directly -- online, so Share photos is
// never the one thing blocking a case that is not about the offline edge case.
jest.mock('../../../sync/NetworkMonitor', () => ({
  NetworkMonitor: {
    initialize: jest.fn(async () => {}),
    isOffline: jest.fn(() => false),
    isOnline: jest.fn(() => true),
    addListener: jest.fn(() => () => {}),
  },
}));

jest.mock('../../../services/SettingsService', () => {
  const service = {
    getOrCreateDefaultJournal: jest.fn(async () => 'journal-1'),
    getDefaultJournalId: jest.fn(async () => 'journal-1'),
    getStorageMode: jest.fn(async () => 'cloud_sync'),
    isSyncEnabled: jest.fn(async () => true),
    get: jest.fn(async () => null),
    // 090 T005: the real LookProvider (White and Dark cases) listens for the theme.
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

// A `jest.fn()` so each case can set its own `unreadNotificationCount` -- the number the bug
// this file pins against would wrongly show instead of "no badge".
jest.mock('../../../context', () => {
  const useRealtime = jest.fn(() => ({ isConnected: true, unreadNotificationCount: 0, notifications: [] }));
  const useSync = jest.fn(() => ({ pendingCount: 0, failedCount: 0, isSyncing: false, isOnline: true }));
  return {
    __esModule: true,
    useRealtime,
    useSync,
    SyncState: { IDLE: 'idle', SYNCING: 'syncing', PAUSED: 'paused', ERROR: 'error', OFFLINE: 'offline', DISABLED: 'disabled' },
  };
});

jest.mock('../../../context/AuthContext', () => ({
  __esModule: true,
  useAuth: () => ({ user: { id: 'user-1', name: 'Sam' }, isAuthenticated: true }),
}));

jest.mock('../../../hooks/useJournalRealtime', () => ({
  useJournalRealtime: () => mockRealtime,
}));

// 090 T005: the frame's own parts, mounted for real by the wrapper cases.
jest.mock('../../../theme/scriptFont', () => ({ useScriptFont: () => 'DancingScript' }));

// T026's own hook, mocked as a `jest.fn()` so each case controls what "the backlog" reads.
// 102 T024: the window width, so a case can draw the narrow (320 wide) phone. Everything else
// (height, scale, fontScale) is the real hook's; with no width set, the real width too.
let mockWindowWidth = null;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => {
  const actual = jest.requireActual('react-native/Libraries/Utilities/useWindowDimensions');
  const real = actual.default || actual;
  return {
    __esModule: true,
    default: () => {
      const dims = real();
      return mockWindowWidth == null ? dims : { ...dims, width: mockWindowWidth };
    },
  };
});

jest.mock('../../../hooks/useStoryBacklogCount', () => {
  const useStoryBacklogCount = jest.fn(() => null);
  return { __esModule: true, useStoryBacklogCount, default: useStoryBacklogCount };
});

// 090 T009: the To write list's server read (086's tests mock it the same way), so each case
// sets what the Untold moments list and its badge read.
jest.mock('../../../api/StoryBacklogApi', () => ({
  __esModule: true,
  getStoryBacklog: jest.fn(),
  skipStory: jest.fn(async () => ({})),
  unskipStory: jest.fn(async () => ({})),
}));
jest.mock('../../../components/media/DerivativeImage', () => () => null);
jest.mock('../../../services/openMemoryToWrite', () => ({
  openMemoryToWrite: jest.fn(async (entryId) => ({ localId: `local-${entryId}`, serverId: entryId })),
}));

// Runs on mount as before; 090 T005 adds `__blur()` / `__focus()` (JournalScreen.calendar.test.js's
// helper) so a case can leave the Journal, save a memory, and come back.
jest.mock('@react-navigation/native', () => {
  const React = require('react');
  const focused = new Map();
  return {
    useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }),
    useFocusEffect: (effect) => {
      React.useEffect(() => {
        focused.set(effect, effect());
        return () => {
          const cleanup = focused.get(effect);
          focused.delete(effect);
          if (typeof cleanup === 'function') cleanup();
        };
      }, [effect]);
    },
    __blur: () => {
      focused.forEach((cleanup, effect) => {
        if (typeof cleanup === 'function') cleanup();
        focused.set(effect, null);
      });
    },
    __focus: () => {
      focused.forEach((cleanup, effect) => {
        if (typeof cleanup === 'function') cleanup();
        focused.set(effect, effect());
      });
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

// An empty feed -- nothing here is about the list, only about the header above it.
jest.mock('../../../hooks/useJournal', () => ({
  __esModule: true,
  useJournal: jest.fn(() => ({
    entries: mockEntries,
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

jest.mock('../../../services/DatabaseService', () => {
  const service = {
    getEntryByServerId: jest.fn(async () => null),
    getEntriesByJournalId: jest.fn(async () => mockWritten),
    getEntriesInRange: jest.fn(async () => mockDayEntries),
    getCalendarIndexRows: jest.fn(async () => []),
  };
  return { __esModule: true, DatabaseService: service, default: service };
});

jest.mock('../../../services/JournalService', () => {
  const service = {
    reshareEntry: jest.fn(async () => ({ localId: 'local-refused', shareState: null })),
    on: jest.fn(() => () => {}),
  };
  return { __esModule: true, JournalService: service, default: service };
});

jest.mock('../../../services/CaptureDraftStore', () => {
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

// The card is a stand-in (as `JournalScreen.changeAudience.test.js` does): what is tested is the
// props JournalScreen gives it, not how it draws.
jest.mock('../../../components/journal/JournalEntryCard', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    isOwnMemory: () => true,
    // 090 T005: counts its mounts, so a case can tell "hidden" from "unmounted and drawn again".
    JournalEntryCard: ({ entry }) => {
      React.useEffect(() => {
        mockCardMounts.count += 1;
      }, []);
      return React.createElement(View, { testID: `card-${entry.localId}` });
    },
  };
});

import React from 'react';
import { act, create } from 'react-test-renderer';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import JournalScreen from '../../../screens/JournalScreen';
import NewJournalScreen from '../NewJournalScreen';
import NewJournalHeader from '../NewJournalHeader';
import { NewPage } from '../../frame/NewPage';
import { useFrameColours } from '../../frame/useFrameColours';
import { screenStyleColours } from '../../../theme/screenStyleColours';
import { LookProvider } from '../../../theme/LookProvider';
import { TileVisibility } from '../../../hooks/mediaVisibility';
import { CalendarSheet } from '../../../components/journal/CalendarSheet';
import { JournalEntryCard } from '../../../components/journal/JournalEntryCard';
import { ConnectionStatusIndicator } from '../../../components/common/ConnectionStatusIndicator';
import { SyncStatusBadge } from '../../../components/common/SyncStatusBadge';
import { useRealtime } from '../../../context';
import { useStoryBacklogCount } from '../../../hooks/useStoryBacklogCount';
import { getStoryBacklog } from '../../../api/StoryBacklogApi';
import { storyBacklogSession } from '../../../services/storyBacklogSession';
import { ToWriteList, LOAD_ERROR, NOTHING_IMPORTED, NOTHING_LEFT, INTRO } from '../../shared/toWrite/ToWriteList';
import { REFRESH_FAILED } from '../../shared/toWrite/useStoryBacklog';
import JournalBackground from '../../../components/journal/JournalBackground';

// ---------------------------------------------------------------------------
// Fakes for the New parts
// ---------------------------------------------------------------------------

const COLOURS = {
  page: '#e0e8ff',
  transparent: 'transparent',
  panel: { card: ['#f0f4ff', '#d8e0ff'], line: '#b0c0f0', text: '#333333', strong: '#102040' },
  te: { quiet: '#556677' },
};

const FakePage = ({ children }) => <View testID="fake-page">{children}</View>;
const headerProps = [];
const FakeHeader = (props) => {
  headerProps.push(props);
  return (
    <View testID="fake-header">
      <View testID="fake-header-sync">{props.syncStatus}</View>
      <View testID="fake-header-cloud">{props.cloudButton}</View>
    </View>
  );
};
const tabsProps = [];
const FakeTabs = (props) => {
  tabsProps.push(props);
  return <View testID="fake-tabs" />;
};
const FakeUntold = () => <View testID="fake-untold" />;

const makeLook = (overrides = {}) => ({
  tab: 'today',
  onTabChange: jest.fn(),
  Page: FakePage,
  Header: FakeHeader,
  Tabs: FakeTabs,
  Untold: FakeUntold,
  useColours: () => COLOURS,
  ...overrides,
});

// ---------------------------------------------------------------------------
// Harness
// ---------------------------------------------------------------------------

const mounted = [];

async function render(newLook, route) {
  const navigation = { navigate: jest.fn(), goBack: jest.fn(), setParams: jest.fn() };
  let tree;
  await act(async () => {
    tree = create(<JournalScreen navigation={navigation} route={route} newLook={newLook} />);
  });
  await flush();
  mounted.push(tree);
  return { tree, navigation };
}

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

const byTestId = (tree, id) => tree.root.findAllByProps({ testID: id })[0];
const hostByTestId = (tree, id) =>
  tree.root.findAll((n) => n.props.testID === id && typeof n.type === 'string')[0];

const tap = async (tree, testID) => {
  const node = byTestId(tree, testID);
  if (!node) throw new Error(`no control with testID "${testID}"`);
  await act(async () => {
    node.props.onPress();
  });
  await flush();
};

const textsAnywhere = (node) =>
  node
    .findAllByType(Text)
    .flatMap((t) => (Array.isArray(t.props.children) ? t.props.children.flat(3) : [t.props.children]))
    .filter((value) => typeof value === 'string');

const iconsIn = (node) => node.findAllByType(Ionicons).map((icon) => icon.props.name);

const photoOnly = (id) => ({
  localId: id,
  journalId: 'journal-1',
  userId: 'user-1',
  date: '2026-06-10',
  createdAt: 2100000,
  updatedAt: 2100000,
  visibility: 'private',
  contentBlocks: [{ type: 'photo', order: 0, serverUrl: 'https://img.example/p.jpg' }],
  reactions: { likes: 0, likedByUserIds: [] },
});

const chipOnScreen = (tree) =>
  tree.root
    .findAllByType(TouchableOpacity)
    .some((node) => textsAnywhere(node).some((said) => said.startsWith('No story yet')));

beforeEach(() => {
  mockEntries = [];
  mockDayEntries = [];
  mockWritten = [];
  mockRealtime.hasNewEntries = false;
  mockRealtime.newEntryCount = 0;
  mockRealtime.clearNewEntries = () => {};
  mockCardMounts.count = 0;
  headerProps.length = 0;
  tabsProps.length = 0;
  useStoryBacklogCount.mockReturnValue(null);
  // 090 T009: a list with nothing in it by default (no badge), and no memory written on this phone.
  getStoryBacklog.mockImplementation(async () => backlogData({ count: 0, latestImportId: null }));
  storyBacklogSession.reset();
  useRealtime.mockReturnValue({ isConnected: true, unreadNotificationCount: 0, notifications: [] });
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
  jest.clearAllMocks();
});

// ---------------------------------------------------------------------------
// Classic: no newLook, today's screen
// ---------------------------------------------------------------------------

describe('without newLook (US1 scenario 1, SC-001)', () => {
  it('draws today\'s header and none of the New parts', async () => {
    mockEntries = [photoOnly('p-1')];
    const { tree } = await render(undefined);

    expect(byTestId(tree, 'fake-page')).toBeUndefined();
    expect(byTestId(tree, 'fake-header')).toBeUndefined();
    expect(byTestId(tree, 'fake-tabs')).toBeUndefined();
    // Today's bell and the chip are there.
    expect(tree.root.findAllByType(TouchableOpacity).some((n) => iconsIn(n).includes('notifications-outline'))).toBe(true);
    expect(chipOnScreen(tree)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// New: page, header, tabs
// ---------------------------------------------------------------------------

describe('with newLook: page, header and tabs (FR-002, US1 scenario 2)', () => {
  it('draws Page around the screen and Header instead of today\'s top header', async () => {
    const { tree } = await render(makeLook());

    const page = byTestId(tree, 'fake-page');
    expect(page).toBeDefined();
    expect(page.findAllByProps({ testID: 'fake-header' }).length).toBeGreaterThan(0);
    // Today's bell and avatar are not drawn (the frame's Header has its own).
    expect(tree.root.findAllByType(TouchableOpacity).some((n) => iconsIn(n).includes('notifications-outline'))).toBe(false);
    expect(tree.root.findAllByProps({ name: 'Sam' })).toHaveLength(0);
  });

  it('hands Header today\'s sync status and the cloud button', async () => {
    const { tree } = await render(makeLook());

    const sync = byTestId(tree, 'fake-header-sync');
    expect(textsAnywhere(sync)).toContain('Synced');
    const cloud = byTestId(tree, 'fake-header-cloud');
    expect(cloud.findAllByProps({ testID: 'journal-header-photos' }).length).toBeGreaterThan(0);
  });

  it('passes bellDot with today\'s dot condition', async () => {
    const first = await render(makeLook());
    expect(headerProps[headerProps.length - 1].bellDot).toBe(false);
    act(() => first.tree.unmount());
    mounted.pop();

    useRealtime.mockReturnValue({ isConnected: true, unreadNotificationCount: 2, notifications: [] });
    await render(makeLook());
    expect(headerProps[headerProps.length - 1].bellDot).toBe(true);
  });

  it('draws Tabs under the header, with the tab and onTabChange', async () => {
    const look = makeLook();
    const { tree } = await render(look);

    const tabs = byTestId(tree, 'fake-tabs');
    expect(tabs).toBeDefined();
    const last = tabsProps[tabsProps.length - 1];
    expect(last.tab).toBe('today');
    // 090 T005 (changed on purpose): JournalScreen now hands Tabs its own handler, which adds the
    // second-tap-on-Today rule (FR-006) and passes every choice on to `onTabChange`.
    act(() => last.onTabChange('untold'));
    expect(look.onTabChange).toHaveBeenCalledWith('untold');

    // Under the header: later in document order.
    const order = tree.root.findAll((n) => ['fake-header', 'fake-tabs'].includes(n.props.testID) && typeof n.type === 'string')
      .map((n) => n.props.testID);
    expect(order).toEqual(['fake-header', 'fake-tabs']);
  });

  it('keeps the banners (FR-004)', async () => {
    const { tree } = await render(makeLook());
    expect(tree.root.findAllByType(ConnectionStatusIndicator)).toHaveLength(1);
    expect(tree.root.findAllByType(SyncStatusBadge)).toHaveLength(1);
  });

  it('draws no "No story yet" chip, even with such entries (FR-017 item 2)', async () => {
    mockEntries = [photoOnly('p-1')];
    const { tree } = await render(makeLook());
    expect(chipOnScreen(tree)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// The cloud button (FR-002, FR-022, contract "Header names")
// ---------------------------------------------------------------------------

describe('with newLook: the cloud button', () => {
  it('is named "Photos" with a 44 touch area when there is no count', async () => {
    const { tree } = await render(makeLook());
    const control = hostByTestId(tree, 'journal-header-photos');
    expect(control.props.accessibilityLabel).toBe('Photos');
    expect(control.props.accessibilityRole).toBe('button');
    const style = StyleSheet.flatten(control.props.style) || {};
    const slop = control.props.hitSlop || {};
    // padding 4 + icon 24 + padding 4 = 32, and 6 more each side
    expect(32 + (slop.top || 0) + (slop.bottom || 0)).toBeGreaterThanOrEqual(44);
    expect(32 + (slop.left || 0) + (slop.right || 0)).toBeGreaterThanOrEqual(44);
    expect(style.padding).toBe(4);
  });

  it('says the count in its name and shows the badge', async () => {
    useStoryBacklogCount.mockReturnValue(3);
    const { tree } = await render(makeLook());
    const control = byTestId(tree, 'journal-header-photos');
    expect(control.props.accessibilityLabel).toBe('Photos, 3');
    expect(textsAnywhere(control)).toContain('3');
    expect(iconsIn(control).some((name) => name.startsWith('cloud-upload'))).toBe(true);
  });

  it('opens the photos sheet, whose rows navigate as today', async () => {
    const { tree, navigation } = await render(makeLook());
    expect(byTestId(tree, 'photos-sheet')).toBeUndefined();
    await tap(tree, 'journal-header-photos');
    expect(byTestId(tree, 'photos-sheet')).toBeDefined();
    await tap(tree, 'photos-sheet-import');
    expect(navigation.navigate).toHaveBeenCalledWith('Import');
  });
});

// ---------------------------------------------------------------------------
// 102 T008: the quiet header (newLook.quietSync) -- no pill, a photo-with-plus button, no count
// ---------------------------------------------------------------------------

describe('102 T008: with newLook.quietSync', () => {
  it('passes no sync status to the header', async () => {
    const { tree } = await render(makeLook({ quietSync: true }));
    expect(headerProps[headerProps.length - 1].syncStatus).toBeUndefined();
    expect(textsAnywhere(byTestId(tree, 'fake-header-sync'))).toHaveLength(0);
  });

  it('draws the photo-with-plus button named "Add or share photos", with no badge and no cloud icon', async () => {
    useStoryBacklogCount.mockReturnValue(3);
    const { tree } = await render(makeLook({ quietSync: true }));
    const control = byTestId(tree, 'journal-header-photos');
    expect(control.props.accessibilityLabel).toBe('Add or share photos');
    expect(control.props.accessibilityRole).toBe('button');
    expect(textsAnywhere(control)).not.toContain('3');
    const icons = iconsIn(control);
    expect(icons.some((name) => name.startsWith('cloud-upload'))).toBe(false);
    expect(icons.some((name) => name.startsWith('images'))).toBe(true);
    expect(icons.some((name) => name.startsWith('add'))).toBe(true);
  });

  it('still opens the photos sheet, whose rows navigate as today', async () => {
    const { tree, navigation } = await render(makeLook({ quietSync: true }));
    expect(byTestId(tree, 'photos-sheet')).toBeUndefined();
    await tap(tree, 'journal-header-photos');
    expect(byTestId(tree, 'photos-sheet')).toBeDefined();
    await tap(tree, 'photos-sheet-import');
    expect(navigation.navigate).toHaveBeenCalledWith('Import');
  });

  it('asks for no count (the hook is turned off), while Classic-shaped looks leave it on', async () => {
    useStoryBacklogCount.mockClear();
    await render(makeLook({ quietSync: true }));
    expect(useStoryBacklogCount).toHaveBeenCalled();
    useStoryBacklogCount.mock.calls.forEach((call) => expect(call[1]).toEqual({ enabled: false }));
    useStoryBacklogCount.mockClear();
    await render(makeLook());
    useStoryBacklogCount.mock.calls.forEach((call) => expect(call[1]?.enabled ?? true).toBe(true));
  });
});

// ---------------------------------------------------------------------------
// 110 T008 (FR-013, FR-015): the photo button in the accent, with its name on a long press
// ---------------------------------------------------------------------------

describe('110 T008: the photo button', () => {
  const nameLabels = (node) => node.findAll((n) => n.props.testID === 'frame-icon-name' && typeof n.type === 'string');

  it.each([[false, 'Photos'], [true, 'Add or share photos']])(
    'draws its icons in the accent (panel.strong), quietSync=%s',
    async (quietSync) => {
      const { tree } = await render(makeLook(quietSync ? { quietSync: true } : {}));
      const control = byTestId(tree, 'journal-header-photos');
      const icons = control.findAllByType(Ionicons);
      expect(icons.length).toBeGreaterThan(0);
      icons.forEach((icon) => expect(icon.props.color).toBe(COLOURS.panel.strong));
    },
  );

  // 110 T008 fix round 1: the TouchableOpacity fades while held, so the name sits outside it.
  it.each([false, true])('the name is drawn outside the fading button (quietSync=%s)', async (quietSync) => {
    const { tree } = await render(makeLook(quietSync ? { quietSync: true } : {}));
    const button = () => tree.root.findAll((n) => n.type === TouchableOpacity && n.props.testID === 'journal-header-photos')[0];
    await act(async () => { button().props.onLongPress(); });
    expect(nameLabels(tree.root)).toHaveLength(1);
    expect(nameLabels(button())).toHaveLength(0);
    const cloud = byTestId(tree, 'fake-header-cloud');
    expect(nameLabels(cloud)).toHaveLength(1);
    await act(async () => { button().props.onPressOut(); });
  });

  it.each([[false, 'Photos'], [true, 'Add or share photos']])(
    'a long press shows its name until released; a tap still opens the sheet (quietSync=%s)',
    async (quietSync, name) => {
      const { tree, navigation } = await render(makeLook(quietSync ? { quietSync: true } : {}));
      expect(nameLabels(tree.root)).toHaveLength(0);
      await act(async () => { byTestId(tree, 'journal-header-photos').props.onLongPress(); });
      const shown = nameLabels(tree.root);
      expect(shown).toHaveLength(1);
      expect(textsAnywhere(shown[0])).toEqual([name]);
      await act(async () => { byTestId(tree, 'journal-header-photos').props.onPressOut(); });
      expect(nameLabels(tree.root)).toHaveLength(0);
      expect(byTestId(tree, 'journal-header-photos').props.accessibilityLabel).toBe(name);
      await tap(tree, 'journal-header-photos');
      expect(byTestId(tree, 'photos-sheet')).toBeDefined();
      await tap(tree, 'photos-sheet-import');
      expect(navigation.navigate).toHaveBeenCalledWith('Import');
    },
  );
});

// ---------------------------------------------------------------------------
// 102 T009: quiet banner, no quick bar, no background picture (newLook flags)
// ---------------------------------------------------------------------------

describe('102 T009: with newLook.quietSync / hideQuickCapture / hideBackground', () => {
  const { useSync } = require('../../../context');
  const quiet = (extra) => makeLook({ quietSync: true, hideQuickCapture: true, hideBackground: true, ...extra });
  const syncValue = (o = {}) => ({
    syncState: 'idle', pendingCount: 0, failedCount: 0, isSyncing: false, isOnline: true,
    isInitialized: true, lastSyncTime: new Date(), refusedMemories: [], triggerSync: jest.fn(), ...o,
  });
  const bannerTexts = (tree) => textsAnywhere(tree.root.findByType(SyncStatusBadge));
  afterEach(() => { useSync.mockReturnValue({ pendingCount: 0, failedCount: 0, isSyncing: false, isOnline: true }); });

  it('synced shows no banner', async () => {
    useSync.mockReturnValue(syncValue());
    const { tree } = await render(quiet());
    expect(tree.root.findByType(SyncStatusBadge).props.showLastSync).toBe(false);
    expect(tree.root.findByType(SyncStatusBadge).findAll((n) => typeof n.type === 'string')).toHaveLength(0);
    expect(bannerTexts(tree)).not.toContain('Synced');
  });

  it('without the flag the banner still shows "Synced" with the last sync, as today', async () => {
    useSync.mockReturnValue(syncValue());
    const { tree } = await render(makeLook());
    expect(tree.root.findByType(SyncStatusBadge).props.showLastSync).toBe(true);
    expect(bannerTexts(tree)).toContain('Synced');
  });

  it.each([
    ['offline', { syncState: 'offline' }, 'Offline'],
    ['sync error, with Retry', { syncState: 'error' }, 'Sync Error'],
    ['sync turned off', { syncState: 'disabled' }, 'Sync Disabled'],
    ['waiting', { pendingCount: 2 }, '2 pending'],
    ['not sent', { failedCount: 3 }, '3 not sent'],
  ])('still shows %s', async (_name, value, text) => {
    useSync.mockReturnValue(syncValue(value));
    const { tree } = await render(quiet());
    expect(bannerTexts(tree)).toContain(text);
    if (value.syncState === 'error' || value.failedCount) expect(bannerTexts(tree)).toContain('Retry');
  });

  it('hides the in-progress "Syncing..." line on New (FR-005), but still shows it without the flag', async () => {
    useSync.mockReturnValue(syncValue({ syncState: 'syncing' }));
    const quietTree = (await render(quiet())).tree;
    expect(bannerTexts(quietTree)).not.toContain('Syncing...');
    const plainTree = (await render(makeLook())).tree;
    expect(bannerTexts(plainTree)).toContain('Syncing...');
  });

  it('still shows queued work while a sync runs on New', async () => {
    useSync.mockReturnValue(syncValue({ syncState: 'syncing', pendingCount: 2 }));
    const { tree } = await render(quiet());
    // Work is still queued, so the line stays (it names the sync in progress and offers Retry).
    expect(bannerTexts(tree)).toContain('Retry');
  });

  it('still shows the card\'s "Unfinished edit — continue" line', async () => {
    const store = require('../../../services/CaptureDraftStore').default;
    store.load.mockImplementation(async () => ({ entryLocalId: 'p-1' }));
    try {
      mockDayEntries = [photoOnly('p-1')];
      const { tree } = await render(quiet());
      // The card is a stand-in here; the screen drives its "Unfinished edit — continue" line by this prop.
      const cards = tree.root.findAllByType(JournalEntryCard);
      expect(cards.length).toBeGreaterThan(0);
      expect(cards[0].props.hasUnfinishedEdit).toBe(true);
    } finally {
      store.load.mockImplementation(async () => null);
    }
  });

  it('+ still opens capture with today\'s starting audience (none passed, so the capture screen\'s own)', () => {
    const CaptureFab = require('../../../components/capture/CaptureFab').default;
    mockNavigate.mockClear();
    let fab;
    act(() => { fab = create(<CaptureFab color="#000" />); });
    mounted.push(fab);
    const button = fab.root.findAll((n) => n.props.testID === 'capture-fab' && typeof n.props.onPress === 'function')[0];
    act(() => { button.props.onPress(); });
    expect(mockNavigate).toHaveBeenCalledWith('Capture', { mode: 'new' });
  });

  it('still shows refused memories', async () => {
    useSync.mockReturnValue(syncValue({ failedCount: 1, refusedMemories: [{ operationId: 'o1', title: 'A refused note', day: '2026-12-01' }] }));
    const { tree } = await render(quiet());
    expect(bannerTexts(tree).join(' ')).toContain('A refused note');
  });

  it('still shows the connection banner and the new entries line', async () => {
    mockRealtime.hasNewEntries = true;
    const { tree } = await render(quiet());
    expect(tree.root.findAllByType(ConnectionStatusIndicator)).toHaveLength(1);
    expect(textsAnywhere(tree.root).some((t) => t.includes('Tap to refresh'))).toBe(true);
  });

  it('draws no quick bar and no "Keeping that note…" row', async () => {
    const { tree } = await render(quiet());
    expect(tree.root.findAll((n) => typeof n.props.onSend === 'function' && n.props.placeholder === 'Message...')).toHaveLength(0);
    expect(textsAnywhere(tree.root).some((t) => t.includes('Keeping that note'))).toBe(false);
  });

  it('draws no background picture, but the memories are still drawn', async () => {
    mockDayEntries = [photoOnly('p-1')];
    const { tree } = await render(quiet());
    expect(tree.root.findAllByType(JournalBackground)).toHaveLength(0);
    expect(tree.root.findAllByType(JournalEntryCard).length).toBeGreaterThan(0);
  });

  it('keeps the quick bar and the background with only the sync flag set', async () => {
    const { tree } = await render(makeLook({ quietSync: true }));
    expect(tree.root.findAll((n) => typeof n.props.onSend === 'function' && n.props.placeholder === 'Message...').length).toBeGreaterThan(0);
    expect(tree.root.findAllByType(JournalBackground)).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// The date bar (FR-005, FR-019, FR-022)
// ---------------------------------------------------------------------------

describe('with newLook: the plain date bar', () => {
  it('puts an arrow at each edge and the date centred, semibold, in the New text colour', async () => {
    const { tree } = await render(makeLook());

    const bar = StyleSheet.flatten(hostByTestId(tree, 'date-bar').props.style);
    expect(bar.flexDirection).toBe('row');
    expect(bar.justifyContent).toBe('space-between');
    expect(bar.backgroundColor).toBe(COLOURS.transparent);

    const period = hostByTestId(tree, 'date-bar-period');
    expect(StyleSheet.flatten(period.props.style).flex).toBe(1);
    const dateText = period.findAllByType(Text)[0];
    const textStyle = StyleSheet.flatten(dateText.props.style);
    expect(textStyle.fontWeight).toBe('600');
    expect(textStyle.textAlign).toBe('center');
    expect(textStyle.color).toBe(COLOURS.panel.text);
  });

  it('names both arrows and gives each a touch area of 44 or more', async () => {
    const { tree } = await render(makeLook());
    for (const [id, label] of [['date-bar-previous', 'Previous day'], ['date-bar-next', 'Next day']]) {
      const arrow = hostByTestId(tree, id);
      expect(arrow.props.accessibilityLabel).toBe(label);
      const style = StyleSheet.flatten(arrow.props.style);
      expect(style.minWidth).toBeGreaterThanOrEqual(44);
      expect(style.minHeight).toBeGreaterThanOrEqual(44);
      expect(arrow.findAllByType(Ionicons)[0].props.color).toBe(COLOURS.panel.text);
    }
  });

  it('opens the calendar sheet from the date, as today', async () => {
    const { tree } = await render(makeLook());
    const period = byTestId(tree, 'date-bar-period');
    expect(typeof period.props.onPress).toBe('function');
  });

  it('is today\'s bar without newLook (no testID, today\'s arrows)', async () => {
    const { tree } = await render(undefined);
    expect(hostByTestId(tree, 'date-bar')).toBeUndefined();
    const arrow = hostByTestId(tree, 'date-bar-previous');
    expect(StyleSheet.flatten(arrow.props.style).minWidth).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Entry cards get the premium journalLook (FR-019; 102 T011 replaces the 090 frame)
// ---------------------------------------------------------------------------

describe('entry cards', () => {
  // 102 T011: was "get frame { colors: panel.card, border: panel.line } and no newLook with
  // newLook". On New the card now gets `journalLook` (the New colours and their kind colours)
  // instead of `frame` (research R2, contract).
  it('get journalLook { colours, kindColours }, no frame and no newLook with newLook', async () => {
    mockDayEntries = [photoOnly('p-1')];
    const { tree } = await render(makeLook());
    const cards = tree.root.findAllByType(JournalEntryCard);
    expect(cards.length).toBeGreaterThan(0);
    expect(cards[0].props.journalLook).toEqual({ colours: COLOURS, kindColours: COLOURS.kinds });
    expect('frame' in cards[0].props).toBe(false);
    expect(cards[0].props.newLook).toBeUndefined();
  });

  it('get no journalLook prop without newLook', async () => {
    mockDayEntries = [photoOnly('p-1')];
    const { tree } = await render(undefined);
    const cards = tree.root.findAllByType(JournalEntryCard);
    expect(cards.length).toBeGreaterThan(0);
    expect('journalLook' in cards[0].props).toBe(false);
  });

  it('get no frame prop at all without newLook', async () => {
    mockDayEntries = [photoOnly('p-1')];
    const { tree } = await render(undefined);
    const cards = tree.root.findAllByType(JournalEntryCard);
    expect(cards.length).toBeGreaterThan(0);
    expect('frame' in cards[0].props).toBe(false);
  });
});

// 102 T012 (FR-019): on Dark, fixed per look, the cards get the Dark New colours and
// draw the Dark panel card, with the memory date reading on it.
describe('102 T012: entry cards on Dark', () => {
  const { scan, unreadable, whiteLeft, renderLook, unmountAll } = require('../../../theme/testing/lookKit');

  async function renderDark() {
    const colours = screenStyleColours('dark');
    const navigation = { navigate: jest.fn(), goBack: jest.fn(), setParams: jest.fn() };
    let tree;
    await act(async () => {
      tree = create(
        <LookProvider initialLook="dark">
          <JournalScreen navigation={navigation} newLook={makeLook({ useColours: () => colours })} />
        </LookProvider>,
      );
    });
    await flush();
    mounted.push(tree);
    return { tree, colours };
  }

  it('draws the Dark card', async () => {
    mockDayEntries = [{ ...photoOnly('p-1'), syncStatus: 'synced' }];
    const { tree, colours } = await renderDark();
    const card = tree.root.findAllByType(JournalEntryCard)[0];
    expect(card.props.journalLook).toEqual({ colours, kindColours: colours.kinds });
    // The card is a stand-in in this file, so the real one is drawn with the props the screen
    // handed it, on Dark.
    const { JournalEntryCard: RealCard } = jest.requireActual('../../../components/journal/JournalEntryCard');
    const real = await renderLook(<RealCard {...card.props} />, 'dark');
    const s = StyleSheet.flatten(real.toJSON().props.style);
    expect(s.backgroundColor).toBe(colours.panel.card[0]);
    expect(s.borderColor).toBe(colours.panel.line);
    const found = scan(real, 'dark');
    expect(found.texts.map((t) => t.text)).toContain('Jun 10, 2026');
    expect(unreadable(found)).toEqual([]);
    expect(whiteLeft(found)).toEqual([]);
    await unmountAll();
  });
});

// 090 final review: the framed cards sit 10 in from each screen edge on New, as the approved
// picture, New Home's list and the preview do; Classic's feed keeps no side padding.
const feedList = (tree) =>
  tree.root.findAll(
    (n) => typeof n.type !== 'string' && StyleSheet.flatten(n.props.contentContainerStyle)?.paddingBottom === 120,
  )[0];

describe('entry cards: the side inset', () => {
  // 103 T006 (FR-012): the feed's side margin is 12 (was 10).
  it('is 12 on each side with newLook', async () => {
    mockDayEntries = [photoOnly('p-1')];
    const { tree } = await render(makeLook());
    const style = StyleSheet.flatten(feedList(tree).props.contentContainerStyle);
    expect(style.paddingHorizontal).toBe(12);
    expect(style.paddingTop).toBe(8);
  });

  // 102 T022 (FR-018): with the New bottom bar the last memory's controls stay reachable -- the
  // feed's bottom padding is at least the New bar's height plus the + button (56) and its gap.
  it('leaves room below the last memory for the New bar and the + button with newLook', async () => {
    const { NEW_TAB_BAR_HEIGHT } = require('../../frame/newTabBarSize');
    mockDayEntries = [photoOnly('p-1')];
    const { tree } = await render(makeLook());
    const style = StyleSheet.flatten(feedList(tree).props.contentContainerStyle);
    expect(style.paddingBottom).toBeGreaterThanOrEqual(NEW_TAB_BAR_HEIGHT + 56);
  });

  it('is none without newLook', async () => {
    mockDayEntries = [photoOnly('p-1')];
    const { tree } = await render(undefined);
    const style = StyleSheet.flatten(feedList(tree).props.contentContainerStyle);
    expect(style.paddingHorizontal).toBeUndefined();
    expect(style.paddingLeft).toBeUndefined();
    expect(style.paddingRight).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// 090 T005: the two tabs inside JournalScreen (FR-003, FR-006, FR-016)
// ---------------------------------------------------------------------------

const hidden = (node) => StyleSheet.flatten(node.props.style)?.display === 'none';
const calendarSheet = (tree) => tree.root.findByType(CalendarSheet);
const lastTabs = () => tabsProps[tabsProps.length - 1];
const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

async function rerender(tree, newLook, route) {
  const navigation = { navigate: jest.fn(), goBack: jest.fn(), setParams: jest.fn() };
  await act(async () => {
    tree.update(<JournalScreen navigation={navigation} route={route} newLook={newLook} />);
  });
  await flush();
}

describe('with newLook: Today and Untold moments (FR-003, FR-006)', () => {
  it('shows Today\'s content and keeps Untold mounted but hidden on Today', async () => {
    const { tree } = await render(makeLook());
    const today = hostByTestId(tree, 'journal-today-area');
    const untold = hostByTestId(tree, 'journal-untold-area');
    expect(today).toBeDefined();
    expect(hidden(today)).toBe(false);
    expect(today.findAllByProps({ testID: 'date-bar' }).length).toBeGreaterThan(0);
    expect(untold).toBeDefined();
    expect(hidden(untold)).toBe(true);
    expect(untold.findAllByProps({ testID: 'fake-untold' }).length).toBeGreaterThan(0);
  });

  it('hides Today (still mounted) and shows Untold on the other tab', async () => {
    const { tree } = await render(makeLook({ tab: 'untold' }));
    const today = hostByTestId(tree, 'journal-today-area');
    expect(hidden(today)).toBe(true);
    expect(today.findAllByProps({ testID: 'date-bar' }).length).toBeGreaterThan(0);
    expect(hidden(hostByTestId(tree, 'journal-untold-area'))).toBe(false);
  });

  it('hands Untold the navigation and whether it is the tab shown', async () => {
    const { tree } = await render(makeLook({ tab: 'untold' }));
    const untold = tree.root.findByType(FakeUntold);
    expect(untold.props.active).toBe(true);
    expect(typeof untold.props.navigation.navigate).toBe('function');
    await rerender(tree, makeLook({ tab: 'today' }));
    expect(tree.root.findByType(FakeUntold).props.active).toBe(false);
  });

  it('keeps the banners on both tabs, above the tab content', async () => {
    const { tree } = await render(makeLook({ tab: 'untold' }));
    expect(tree.root.findAllByType(ConnectionStatusIndicator)).toHaveLength(1);
    expect(tree.root.findAllByType(SyncStatusBadge)).toHaveLength(1);
    expect(hostByTestId(tree, 'journal-today-area').findAllByType(SyncStatusBadge)).toHaveLength(0);
  });

  it('returns to the same day and pick: nothing is unmounted by a tab change', async () => {
    mockDayEntries = [photoOnly('p-1')];
    const { tree } = await render(makeLook());
    await act(async () => calendarSheet(tree).props.onPick({ kind: 'month', year: 2025, month: 3 }));
    await flush();
    const mountsBefore = mockCardMounts.count;
    const picked = calendarSheet(tree).props.picked;
    expect(picked).toEqual({ kind: 'month', year: 2025, month: 3 });

    await rerender(tree, makeLook({ tab: 'untold' }));
    await rerender(tree, makeLook({ tab: 'today' }));

    expect(calendarSheet(tree).props.picked).toEqual(picked);
    expect(mockCardMounts.count).toBe(mountsBefore);
  });

  it('counts Today\'s cards as not visible while Untold shows, so media stops', async () => {
    mockDayEntries = [photoOnly('p-1')];
    const { tree } = await render(makeLook());
    expect(tree.root.findAllByType(JournalEntryCard)[0].props.isVisible).toBe(true);

    await rerender(tree, makeLook({ tab: 'untold' }));
    const card = tree.root.findAllByType(JournalEntryCard)[0];
    expect(card.props.isVisible).toBe(false);
    // The photo and video tiles read the nearest TileVisibility: the card's own says no.
    const providers = tree.root.findAllByType(TileVisibility).filter((p) => p.findAllByType(JournalEntryCard).length === 1);
    expect(providers[providers.length - 1].props.visible).toBe(false);

    await rerender(tree, makeLook({ tab: 'today' }));
    expect(tree.root.findAllByType(JournalEntryCard)[0].props.isVisible).toBe(true);
  });

  it('Today tapped while on Today clears a month pick and selects today\'s date', async () => {
    const look = makeLook();
    const { tree } = await render(look);
    await act(async () => calendarSheet(tree).props.onPick({ kind: 'month', year: 2025, month: 3 }));
    await flush();
    expect(calendarSheet(tree).props.picked.kind).toBe('month');

    await act(async () => lastTabs().onTabChange('today'));
    await flush();
    expect(calendarSheet(tree).props.picked).toEqual({ kind: 'day', date: todayKey() });
    expect(look.onTabChange).toHaveBeenCalledWith('today');
  });

  it('Today tapped while on Today leaves a picked day for today\'s date', async () => {
    const { tree } = await render(makeLook());
    await act(async () => calendarSheet(tree).props.onPick({ kind: 'day', date: '2025-01-02' }));
    await flush();
    expect(calendarSheet(tree).props.picked).toEqual({ kind: 'day', date: '2025-01-02' });

    await act(async () => lastTabs().onTabChange('today'));
    await flush();
    expect(calendarSheet(tree).props.picked).toEqual({ kind: 'day', date: todayKey() });
  });

  it('Today tapped from Untold moments returns where it was (no jump)', async () => {
    const look = makeLook({ tab: 'untold' });
    const { tree } = await render(look);
    await act(async () => calendarSheet(tree).props.onPick({ kind: 'year', year: 2024 }));
    await flush();

    await act(async () => lastTabs().onTabChange('today'));
    await flush();
    expect(look.onTabChange).toHaveBeenCalledWith('today');
    expect(calendarSheet(tree).props.picked).toEqual({ kind: 'year', year: 2024 });
  });

  it('Untold tapped is passed on and changes nothing on Today', async () => {
    const look = makeLook();
    const { tree } = await render(look);
    await act(async () => calendarSheet(tree).props.onPick({ kind: 'year', year: 2024 }));
    await flush();
    await act(async () => lastTabs().onTabChange('untold'));
    await flush();
    expect(look.onTabChange).toHaveBeenCalledWith('untold');
    expect(calendarSheet(tree).props.picked).toEqual({ kind: 'year', year: 2024 });
  });
});

describe('with newLook: the keyboard on the tab change', () => {
  it('is dismissed on switching to Untold moments, not on Today taps', async () => {
    const { Keyboard } = require('react-native');
    const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
    try {
      await render(makeLook());
      await act(async () => lastTabs().onTabChange('today'));
      await flush();
      expect(dismiss).not.toHaveBeenCalled();
      await act(async () => lastTabs().onTabChange('untold'));
      await flush();
      expect(dismiss).toHaveBeenCalledTimes(1);
      await act(async () => lastTabs().onTabChange('today'));
      await flush();
      expect(dismiss).toHaveBeenCalledTimes(1);
    } finally {
      dismiss.mockRestore();
    }
  });
});

describe('with newLook: what selects Today (FR-003)', () => {
  it('a link to a memory (openMemory) selects Today', async () => {
    jest.spyOn(require('react-native').Alert, 'alert').mockImplementation(() => {});
    const look = makeLook({ tab: 'untold' });
    await render(look, { params: { openMemory: { entryId: 'srv-1', returnTo: 'Timeline', requestedAt: 1 } } });
    expect(look.onTabChange).toHaveBeenCalledWith('today');
  });

  it('a tap on the new-entries banner selects Today and refreshes as today', async () => {
    mockRealtime.hasNewEntries = true;
    mockRealtime.newEntryCount = 2;
    const clear = jest.fn();
    mockRealtime.clearNewEntries = clear;
    const look = makeLook({ tab: 'untold' });
    const { tree } = await render(look);

    const banner = tree.root.findAllByType(TouchableOpacity)
      .find((n) => textsAnywhere(n).some((t) => t.includes('Tap to refresh')));
    expect(banner).toBeDefined();
    await act(async () => { await banner.props.onPress(); });
    await flush();
    expect(look.onTabChange).toHaveBeenCalledWith('today');
    expect(clear).toHaveBeenCalled();
  });

  const leave = async () => {
    await act(async () => { require('@react-navigation/native').__blur(); });
    await flush();
  };
  const comeBack = async () => {
    await act(async () => { require('@react-navigation/native').__focus(); });
    await flush();
    await flush();
  };

  it('a new memory saved while away (the existing focus check) selects Today', async () => {
    const look = makeLook({ tab: 'untold' });
    await render(look);
    await leave();
    mockWritten = [{ ...photoOnly('saved-new'), createdAt: Date.now() + 1000 }];
    await comeBack();
    expect(look.onTabChange).toHaveBeenCalledWith('today');
  });

  it('coming back from the writing page with no new memory does not', async () => {
    mockWritten = [photoOnly('imported-1')];
    const look = makeLook({ tab: 'untold' });
    await render(look);
    await leave();
    // The writing page saved words onto an existing (imported) memory: same id, nothing new.
    mockWritten = [{ ...photoOnly('imported-1'), updatedAt: Date.now() + 1000 }];
    await comeBack();
    expect(look.onTabChange).not.toHaveBeenCalled();
  });

  it('103 T011: Classic feed has no onScroll and no throttle', async () => {
    const { tree } = await render(undefined);
    const list = tree.root.findAllByType(require('react-native').FlatList)[0];
    expect(list.props.onScroll).toBeUndefined();
    expect(list.props.scrollEventThrottle).toBeUndefined();
  });

  it('Classic is untouched: the banner only refreshes and no tab is told anything', async () => {
    mockRealtime.hasNewEntries = true;
    mockRealtime.newEntryCount = 1;
    const clear = jest.fn();
    mockRealtime.clearNewEntries = clear;
    const { tree } = await render(undefined);
    expect(hostByTestId(tree, 'journal-today-area')).toBeUndefined();
    expect(hostByTestId(tree, 'journal-untold-area')).toBeUndefined();
    const banner = tree.root.findAllByType(TouchableOpacity)
      .find((n) => textsAnywhere(n).some((t) => t.includes('Tap to refresh')));
    await act(async () => { await banner.props.onPress(); });
    expect(clear).toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// 090 T005: the New Journal wrapper (FR-003, FR-016, FR-018)
// ---------------------------------------------------------------------------

describe('NewJournalScreen', () => {
  async function renderNew(look = 'white', route) {
    const navigation = { navigate: jest.fn(), goBack: jest.fn(), setParams: jest.fn() };
    let tree;
    await act(async () => {
      tree = create(
        <LookProvider initialLook={look}>
          <NewJournalScreen navigation={navigation} route={route} />
        </LookProvider>,
      );
    });
    await flush();
    mounted.push(tree);
    return { tree, navigation };
  }

  it('103 T011: newLook.onScroll feeds the + button, newLook.onFocus brings it back', async () => {
    const fab = require('../fabScroll');
    fab.resetFab();
    const { tree } = await renderNew();
    const look = tree.root.findByType(JournalScreen).props.newLook;
    expect(typeof look.onScroll).toBe('function');
    expect(typeof look.onFocus).toBe('function');
    const ev = (y) => ({ nativeEvent: { contentOffset: { y }, contentSize: { height: 5000 }, layoutMeasurement: { height: 800 } } });
    look.onScroll(ev(300));
    expect(fab.getFabVisible()).toBe(false);
    look.onFocus();
    expect(fab.getFabVisible()).toBe(true);
    // Back at the offset the list kept (300): scrolling up shows, it does not read as a big move down.
    look.onScroll(ev(280));
    expect(fab.getFabVisible()).toBe(true);
    look.onScroll(ev(400));
    expect(fab.getFabVisible()).toBe(false);
  });

  it('103 final review: changing tab shows the + button again, and My Journal keeps its offset', async () => {
    const fab = require('../fabScroll');
    fab.resetFab();
    const { tree } = await renderNew();
    const look = () => tree.root.findByType(JournalScreen).props.newLook;
    const ev = (y) => ({ nativeEvent: { contentOffset: { y }, contentSize: { height: 5000 }, layoutMeasurement: { height: 800 } } });
    await act(async () => { look().onScroll(ev(300)); });
    expect(fab.getFabVisible()).toBe(false);
    await act(async () => { look().onTabChange('untold'); });
    expect(look().tab).toBe('untold');
    expect(fab.getFabVisible()).toBe(true);
    await act(async () => { look().onTabChange('today'); });
    expect(look().tab).toBe('today');
    expect(fab.getFabVisible()).toBe(true);
    // Measured from the kept 300: a small scroll up stays shown, a big one down hides.
    await act(async () => { look().onScroll(ev(280)); });
    expect(fab.getFabVisible()).toBe(true);
    await act(async () => { look().onScroll(ev(400)); });
    expect(fab.getFabVisible()).toBe(false);
  });

  it('103 T011: the feed gets onScroll with a 16 ms throttle, and coming back to the screen resets the + button', async () => {
    const fab = require('../fabScroll');
    const { tree } = await renderNew();
    const list = tree.root.findAllByType(require('react-native').FlatList)[0];
    expect(typeof list.props.onScroll).toBe('function');
    expect(list.props.scrollEventThrottle).toBe(16);
    await act(async () => {
      list.props.onScroll({ nativeEvent: { contentOffset: { y: 300 }, contentSize: { height: 5000 }, layoutMeasurement: { height: 800 } } });
    });
    expect(fab.getFabVisible()).toBe(false);
    await act(async () => { require('@react-navigation/native').__focus(); });
    expect(fab.getFabVisible()).toBe(true);
  });

  it('draws JournalScreen with a newLook of the frame parts', async () => {
    const { tree } = await renderNew();
    const screen = tree.root.findByType(JournalScreen);
    const look = screen.props.newLook;
    expect(look.Page).toBe(NewPage);
    expect(look.Header).toBe(NewJournalHeader);
    expect(look.useColours).toBe(useFrameColours);
    expect(typeof look.Tabs).toBe('function');
    expect(look.tab).toBe('today');
  });

  it('shows the tabs My Journal and Untold Stories, My Journal first and chosen on opening', async () => {
    const { tree } = await renderNew();
    const labels = tree.root
      .findAll((n) => typeof n.type === 'string' && /^underline-tab-label-/.test(n.props.testID || ''))
      .map((n) => [n.props.testID, n.props.children]);
    expect(labels).toEqual([
      ['underline-tab-label-today', 'My Journal'],
      ['underline-tab-label-untold', 'Untold Stories'],
    ]);
    expect(hostByTestId(tree, 'underline-tab-today').props.accessibilityState).toEqual({ selected: true });
    expect(hostByTestId(tree, 'underline-tab-untold').props.accessibilityState).toEqual({ selected: false });
  });

  it('switches tabs: Untold shows and Today is kept, hidden; Today brings it back', async () => {
    const { tree } = await renderNew();
    await tap(tree, 'underline-tab-untold');
    expect(hostByTestId(tree, 'underline-tab-untold').props.accessibilityState).toEqual({ selected: true });
    expect(hidden(hostByTestId(tree, 'journal-today-area'))).toBe(true);
    expect(hidden(hostByTestId(tree, 'journal-untold-area'))).toBe(false);

    await tap(tree, 'underline-tab-today');
    expect(hidden(hostByTestId(tree, 'journal-today-area'))).toBe(false);
    expect(hidden(hostByTestId(tree, 'journal-untold-area'))).toBe(true);
  });

  it('keeps newLook the same object while the tab is unchanged', async () => {
    const { tree } = await renderNew();
    const first = tree.root.findByType(JournalScreen).props.newLook;
    // A second tap on Today: the tab stays, so the object stays.
    await tap(tree, 'underline-tab-today');
    expect(tree.root.findByType(JournalScreen).props.newLook).toBe(first);
  });

  it('has no badge on Untold moments yet (no count is known)', async () => {
    const { tree } = await renderNew();
    expect(hostByTestId(tree, 'underline-tab-badge-untold')).toBeUndefined();
  });

  it.each(['white', 'dark'])('takes its colours from the frame in %s', async (look) => {
    const { tree } = await renderNew(look);
    const expected = screenStyleColours(look, '#0066ad');
    const label = hostByTestId(tree, 'underline-tab-label-today');
    expect(StyleSheet.flatten(label.props.style).color).toBe(expected.tabBar.activeLabel); // 102 T010: the chosen tab is in the cover colour
    const bar = StyleSheet.flatten(hostByTestId(tree, 'date-bar').props.style);
    expect(bar.backgroundColor).toBe(expected.transparent);
  });

  it('White and Dark draw different tab colours', async () => {
    expect(screenStyleColours('white', '#0066ad').panel.text).not.toBe(screenStyleColours('dark', '#0066ad').panel.text);
  });
});

// ---------------------------------------------------------------------------
// 090 T009: Untold moments -- the shared To write list on the Journal (FR-003, FR-007 to FR-013)
// ---------------------------------------------------------------------------

// The server's story backlog, in 085 S2's shape (086's tests use the same fields).
const memory = (entryId, date, extra = {}) => ({
  entryId, date, datePrecision: 'day', photoCount: 2, placeName: 'Lenexa',
  thumbnailUrls: [`https://cdn.test/${entryId}-1.jpg`, `https://cdn.test/${entryId}-2.jpg`],
  countryCode: 'US', country: 'United States', region: 'Kansas', city: 'Lenexa', ...extra,
});
function backlogData(overrides = {}) {
  return {
    count: 0, skippedCount: 0, latestImportId: 'imp-1', places: [], skipped: [], pictures: [], ...overrides,
  };
}
// US2 scenario 1: two in Lenexa (Kansas) and one in Chicago (Illinois).
const threeMemories = () => backlogData({
  count: 3,
  places: [
    { placeId: 'p1', placeName: 'Lenexa', memories: [memory('e1', '2026-11-28'), memory('e2', '2026-11-20')] },
    { placeId: 'p2', placeName: 'Chicago', memories: [memory('e3', '2026-10-02', { placeName: 'Chicago', region: 'Illinois', city: 'Chicago' })] },
  ],
});

describe('NewJournalScreen: Untold moments (T009)', () => {
  // A navigation that can raise 'focus' as the tab navigator does.
  function makeNavigation() {
    const listeners = new Map();
    return {
      navigate: jest.fn(),
      goBack: jest.fn(),
      setParams: jest.fn(),
      addListener: jest.fn((name, fn) => {
        if (!listeners.has(name)) listeners.set(name, new Set());
        listeners.get(name).add(fn);
        return () => listeners.get(name).delete(fn);
      }),
      emit: (name) => (listeners.get(name) || new Set()).forEach((fn) => fn()),
    };
  }

  async function renderNew(navigation = makeNavigation()) {
    let tree;
    await act(async () => {
      tree = create(
        <LookProvider initialLook="white">
          <NewJournalScreen navigation={navigation} route={undefined} />
        </LookProvider>,
      );
    });
    await flush();
    // 102 T015: Untold Stories follows the chosen period; this block's memories are dated 2026-09
    // to 2026-11, so it runs under All time, where every one of them shows.
    await act(async () => { tree.root.findByType(CalendarSheet).props.onPick({ kind: 'all' }); });
    await flush();
    mounted.push(tree);
    return { tree, navigation };
  }

  const untoldArea = (tree) => hostByTestId(tree, 'journal-untold-area');
  const todayArea = (tree) => hostByTestId(tree, 'journal-today-area');
  const badgeText = (tree) => hostByTestId(tree, 'underline-tab-badge-text-untold');
  const inUntold = (tree, testID) => untoldArea(tree).findAll((n) => n.props.testID === testID && typeof n.type === 'string');
  const showUntold = (tree) => tap(tree, 'underline-tab-untold');
  // Today's quick bar (a memo component, so found by the props JournalScreen gives it).
  const quickBars = (node) => node.findAll((n) => typeof n.props.onSend === 'function' && n.props.placeholder === 'Message...');

  it('reads the list once, and mounts the To write list in the Untold area from the first show, hidden on Today', async () => {
    getStoryBacklog.mockImplementation(async () => threeMemories());
    const { tree, navigation } = await renderNew();
    expect(getStoryBacklog).toHaveBeenCalledTimes(1);
    const lists = untoldArea(tree).findAllByType(ToWriteList);
    expect(lists).toHaveLength(1);
    expect(tree.root.findAllByType(ToWriteList)).toHaveLength(1);
    expect(lists[0].props.returnTo).toBe('Journal');
    expect(lists[0].props.navigation).toBe(navigation);
    expect(lists[0].props.backlog.status).toBe('ready');
    expect(hidden(untoldArea(tree))).toBe(true);
    lists[0].props.onImport();
    expect(navigation.navigate).toHaveBeenCalledWith('Import');
  });

  it('badge: the list\'s own count, not the photo button\'s', async () => {
    useStoryBacklogCount.mockReturnValue(9);
    getStoryBacklog.mockImplementation(async () => threeMemories());
    const { tree } = await renderNew();
    expect(badgeText(tree).props.children).toBe('3');
    // 102 T008 (changed on purpose): the New header's photo button no longer carries the server count.
    expect(hostByTestId(tree, 'journal-header-photos').props.accessibilityLabel).toBe('Add or share photos');
  });

  it('badge: none at 0, none while loading, none when the list could not be read', async () => {
    getStoryBacklog.mockImplementation(async () => backlogData({ count: 0 }));
    let { tree } = await renderNew();
    expect(hostByTestId(tree, 'underline-tab-badge-untold')).toBeUndefined();

    getStoryBacklog.mockImplementation(() => new Promise(() => {}));
    ({ tree } = await renderNew());
    expect(hostByTestId(tree, 'underline-tab-badge-untold')).toBeUndefined();

    getStoryBacklog.mockImplementation(async () => { throw new Error('offline'); });
    ({ tree } = await renderNew());
    expect(hostByTestId(tree, 'underline-tab-badge-untold')).toBeUndefined();
  });

  it('badge and list leave out a memory written on this phone', async () => {
    storyBacklogSession.markWritten('e1');
    getStoryBacklog.mockImplementation(async () => threeMemories());
    const { tree } = await renderNew();
    expect(badgeText(tree).props.children).toBe('2');
    expect(inUntold(tree, 'to-write-memory-e1')).toHaveLength(0);
  });

  it('shows the tree (US2 scenario 1): United States "3 memories • 2 states", then Kansas and Illinois', async () => {
    getStoryBacklog.mockImplementation(async () => threeMemories());
    const { tree } = await renderNew();
    await showUntold(tree);
    const said = textsAnywhere(untoldArea(tree));
    expect(said[0]).toBe(INTRO);
    expect(said).toEqual(expect.arrayContaining(['United States', '3 memories • 2 states', 'Kansas']));
    // Illinois sits in the (open) country, after Kansas.
    expect(said.indexOf('Illinois')).toBeGreaterThan(said.indexOf('Kansas'));
  });

  it('keeps open cards across tab switches (the list is not remounted)', async () => {
    getStoryBacklog.mockImplementation(async () => threeMemories());
    const { tree } = await renderNew();
    await showUntold(tree);
    const list = tree.root.findByType(ToWriteList);
    const kansas = untoldArea(tree).findAll((n) => typeof n.props.testID === 'string'
      && /^to-write-group-country:.*\/region:Kansas$/.test(n.props.testID) && typeof n.props.onPress === 'function')[0];
    expect(kansas.props.accessibilityState).toEqual({ expanded: true });
    await act(async () => { kansas.props.onPress(); });
    await tap(tree, 'underline-tab-today');
    await showUntold(tree);
    expect(tree.root.findByType(ToWriteList)).toBe(list);
    const again = untoldArea(tree).findAll((n) => n.props.testID === kansas.props.testID && typeof n.props.onPress === 'function')[0];
    expect(again.props.accessibilityState).toEqual({ expanded: false });
  });

  it('re-reads the list and the badge on every return to the Journal (focus), not on arrival', async () => {
    getStoryBacklog.mockImplementation(async () => threeMemories());
    const { tree, navigation } = await renderNew();
    expect(navigation.addListener).toHaveBeenCalledWith('focus', expect.any(Function));
    // The arrival's own focus: already read on mount.
    await act(async () => { navigation.emit('focus'); });
    await flush();
    expect(getStoryBacklog).toHaveBeenCalledTimes(1);

    getStoryBacklog.mockImplementation(async () => backlogData({
      count: 1, places: [{ placeId: 'p2', placeName: 'Chicago', memories: [memory('e3', '2026-10-02', { region: 'Illinois', city: 'Chicago' })] }],
    }));
    await act(async () => { navigation.emit('focus'); });
    await flush();
    expect(getStoryBacklog).toHaveBeenCalledTimes(2);
    expect(badgeText(tree).props.children).toBe('1');
  });

  it('loading: a spinner in the Untold area, under the tabs', async () => {
    getStoryBacklog.mockImplementation(() => new Promise(() => {}));
    const { tree } = await renderNew();
    await showUntold(tree);
    expect(inUntold(tree, 'to-write-loading')).toHaveLength(1);
    // The tabs come before the Untold area.
    const order = tree.root.findAll((n) => typeof n.type === 'string'
      && ['underline-tab-untold', 'journal-untold-area'].includes(n.props.testID)).map((n) => n.props.testID);
    expect(order).toEqual(['underline-tab-untold', 'journal-untold-area']);
  });

  it('error (US2 scenario 6): "Couldn\'t load your list." with Try again, never "Nothing left to write."', async () => {
    getStoryBacklog.mockImplementation(async () => { throw new Error('offline'); });
    const { tree } = await renderNew();
    await showUntold(tree);
    const said = textsAnywhere(untoldArea(tree));
    expect(said).toContain(LOAD_ERROR);
    expect(said).toContain('Try again');
    expect(said).not.toContain(NOTHING_LEFT);

    getStoryBacklog.mockImplementation(async () => threeMemories());
    await tap(tree, 'to-write-retry');
    expect(getStoryBacklog).toHaveBeenCalledTimes(2);
    expect(textsAnywhere(untoldArea(tree))).toContain(INTRO);
    expect(badgeText(tree).props.children).toBe('3');
  });

  it('a failed re-read keeps the list with the refresh message', async () => {
    getStoryBacklog.mockImplementation(async () => threeMemories());
    const { tree, navigation } = await renderNew();
    await showUntold(tree);
    getStoryBacklog.mockImplementation(async () => { throw new Error('offline'); });
    await act(async () => { navigation.emit('focus'); navigation.emit('focus'); });
    await flush();
    const said = textsAnywhere(untoldArea(tree));
    expect(said).toContain(REFRESH_FAILED);
    expect(said).toContain(INTRO);
  });

  it('never imported: "You haven\'t imported any photos yet." with Import photos, which opens Import', async () => {
    getStoryBacklog.mockImplementation(async () => backlogData({ count: 0, latestImportId: null }));
    const { tree, navigation } = await renderNew();
    await showUntold(tree);
    expect(textsAnywhere(untoldArea(tree))).toContain(NOTHING_IMPORTED);
    const pill = untoldArea(tree).findAll((n) => n.props.testID === 'to-write-import')[0]
      .findAll((n) => typeof n.props.onPress === 'function')[0];
    await act(async () => { pill.props.onPress(); });
    expect(navigation.navigate).toHaveBeenCalledWith('Import');
  });

  it('nothing left: "Nothing left to write."', async () => {
    getStoryBacklog.mockImplementation(async () => backlogData({ count: 0 }));
    const { tree } = await renderNew();
    await showUntold(tree);
    const said = textsAnywhere(untoldArea(tree));
    expect(said).toContain(NOTHING_LEFT);
    expect(said).not.toContain(NOTHING_IMPORTED);
    expect(said).not.toContain('Skipped');
  });

  it('skipped only: "Nothing left to write." and Skipped, whose memory has Put back', async () => {
    getStoryBacklog.mockImplementation(async () => backlogData({ count: 0, skippedCount: 1, skipped: [memory('s1', '2026-09-01')] }));
    const { tree } = await renderNew();
    await showUntold(tree);
    const said = textsAnywhere(untoldArea(tree));
    expect(said).toContain(NOTHING_LEFT);
    expect(said).toContain('Skipped');
    const skipped = untoldArea(tree).findAll((n) => n.props.testID === 'to-write-group-skipped' && typeof n.props.onPress === 'function')[0];
    if (skipped.props.accessibilityState.expanded !== true) await act(async () => { skipped.props.onPress(); });
    expect(inUntold(tree, 'to-write-put-back-s1')).toHaveLength(1);
    expect(hostByTestId(tree, 'underline-tab-badge-untold')).toBeUndefined();
  });

  it('an older server: every memory under Unknown location, with one thumbnail', async () => {
    const old = (entryId, date) => ({
      entryId, journalId: 'j1', placeName: 'Lenexa', date, datePrecision: 'day', photoCount: 3, thumbnailUrl: `https://cdn.test/${entryId}.jpg`,
    });
    getStoryBacklog.mockImplementation(async () => backlogData({
      count: 2, places: [{ placeId: 'p1', placeName: 'Lenexa', memories: [old('o1', '2026-11-28'), old('o2', '2026-11-01')] }],
    }));
    const { tree } = await renderNew();
    await showUntold(tree);
    const groups = untoldArea(tree).findAll((n) => typeof n.type === 'string' && /^to-write-group-/.test(n.props.testID || ''))
      .map((n) => n.props.testID);
    expect(groups).toEqual(['to-write-group-unknown']);
    expect(textsAnywhere(untoldArea(tree))).toContain('Unknown location');
    const arrow = untoldArea(tree).findAll((n) => n.props.testID === 'to-write-arrow-o1' && typeof n.props.onPress === 'function')[0];
    if (!inUntold(tree, 'to-write-strip-o1').length) await act(async () => { arrow.props.onPress(); });
    expect(inUntold(tree, 'to-write-photo-o1-0')).toHaveLength(1);
    expect(inUntold(tree, 'to-write-photo-o1-1')).toHaveLength(0);
  });

  it('has no quick bar, no date bar and no background picture on Untold moments, and Today has the date bar but no quick bar or background (102 T009)', async () => {
    getStoryBacklog.mockImplementation(async () => threeMemories());
    const { tree } = await renderNew();
    await showUntold(tree);
    expect(hidden(todayArea(tree))).toBe(true);
    expect(hidden(untoldArea(tree))).toBe(false);
    expect(quickBars(untoldArea(tree))).toHaveLength(0);
    expect(untoldArea(tree).findAll((n) => n.props.testID === 'date-bar')).toHaveLength(0);
    expect(untoldArea(tree).findAllByType(JournalBackground)).toHaveLength(0);
    // 102 T009 (changed on purpose): New's Today has no quick bar and no background picture.
    expect(quickBars(todayArea(tree))).toHaveLength(0);
    // 102 T013 (changed on purpose): the date bar left Today's area for above the tabs, so it is in
    // neither area and shows on both tabs.
    expect(todayArea(tree).findAll((n) => n.props.testID === 'date-bar')).toHaveLength(0);
    expect(tree.root.findAll((n) => n.props.testID === 'date-bar' && typeof n.type === 'string')).toHaveLength(1);
    expect(todayArea(tree).findAllByType(JournalBackground)).toHaveLength(0);
    // The plain tinted page around both: the frame's NewPage.
    expect(tree.root.findByType(NewPage).findAll((n) => n.props.testID === 'journal-untold-area').length).toBeGreaterThan(0);
  });

  it('a tap on a memory opens today\'s writing page with Back returning to the Journal', async () => {
    getStoryBacklog.mockImplementation(async () => threeMemories());
    const { tree, navigation } = await renderNew();
    await showUntold(tree);
    const row = untoldArea(tree).findAll((n) => n.props.testID === 'to-write-memory-e1' && typeof n.props.onPress === 'function')[0];
    await act(async () => { await row.props.onPress(); });
    await flush();
    expect(navigation.navigate).toHaveBeenCalledWith('Capture', expect.objectContaining({ writeReturnTo: 'Journal' }));
  });
});

// ---------------------------------------------------------------------------
// 102 T024: accessibility pass -- touch areas, spoken labels, large text, narrow phone (FR-021)
// ---------------------------------------------------------------------------

describe('102 T024: the New Journal header and tabs (FR-021, SC-007)', () => {
  async function renderNew() {
    const navigation = { navigate: jest.fn(), goBack: jest.fn(), setParams: jest.fn() };
    let tree;
    await act(async () => {
      tree = create(
        <LookProvider initialLook="white">
          <NewJournalScreen navigation={navigation} />
        </LookProvider>,
      );
    });
    await flush();
    mounted.push(tree);
    return tree;
  }
  const flat = (node) => StyleSheet.flatten(node.props.style) || {};
  const slop = (node, a, b) => ((node.props.hitSlop || {})[a] || 0) + ((node.props.hitSlop || {})[b] || 0);

  afterEach(() => { mockWindowWidth = null; });

  it('each tab reaches 44 high (32 drawn + the slop above and below) and is a named tab', async () => {
    const tree = await renderNew();
    ['today', 'untold'].forEach((id) => {
      const tab = hostByTestId(tree, `underline-tab-${id}`);
      expect(flat(tab).minHeight + slop(tab, 'top', 'bottom')).toBeGreaterThanOrEqual(44);
      expect(tab.props.accessibilityRole).toBe('tab');
    });
  });

  it('large text on a narrow phone: a tab label wraps rather than push the count badge out of its tab', async () => {
    mockWindowWidth = 320;
    // Dated today: the badge counts the period on screen, which opens on today.
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const many = Array.from({ length: 12 }, (_, i) => memory(`big-${i}`, today));
    // ("1,248" itself is JournalScreen.premiumPeriod.test.js's case; a short list keeps this one quick.)
    getStoryBacklog.mockImplementation(async () => backlogData({ count: 12, places: [{ placeId: 'p-big', placeName: 'Lenexa', memories: many }] }));
    const tree = await renderNew();
    ['today', 'untold'].forEach((id) => {
      const label = hostByTestId(tree, `underline-tab-label-${id}`);
      expect(flat(label).flexShrink).toBe(1);
      expect(label.props.numberOfLines).toBeUndefined();
      expect(label.props.allowFontScaling).not.toBe(false);
    });
    const badge = hostByTestId(tree, 'underline-tab-badge-untold');
    expect(badge).toBeDefined();
    expect(flat(badge).flexShrink).toBe(0);
    expect(hostByTestId(tree, 'underline-tab-badge-text-untold').props.numberOfLines).toBe(1);
    expect(hostByTestId(tree, 'underline-tab-badge-text-untold').props.children).toBe('12');
  });

  it('a narrow phone (320 wide): the header keeps the photo button, calendar, bell and picture, each reaching 44', async () => {
    mockWindowWidth = 320;
    const tree = await renderNew();
    const title = hostByTestId(tree, 'new-header-title');
    // The title gives way (one line, taking what is left), so no button is pushed off the row.
    expect(flat(title).flex).toBe(1);
    expect(title.props.numberOfLines).toBe(1);
    const photo = hostByTestId(tree, 'journal-header-photos');
    expect(photo.props.accessibilityLabel).toBe('Add or share photos');
    const header = hostByTestId(tree, 'new-header');
    const buttons = header.findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'button' && n.props.accessibilityLabel);
    const labels = buttons.map((b) => b.props.accessibilityLabel);
    expect(labels).toEqual(expect.arrayContaining(['Add or share photos', 'Events', 'Notifications', 'My Profile']));
    buttons.forEach((b) => {
      const s = flat(b);
      const drawn = s.width ?? s.minWidth ?? (24 + 2 * (s.padding || 0));
      const high = s.height ?? s.minHeight ?? (24 + 2 * (s.padding || 0));
      expect(drawn + slop(b, 'left', 'right')).toBeGreaterThanOrEqual(44);
      expect(high + slop(b, 'top', 'bottom')).toBeGreaterThanOrEqual(44);
    });
    // The date bar between its two 44-wide arrows, and its period shrinks to fit.
    expect(flat(hostByTestId(tree, 'date-bar-previous')).minWidth).toBeGreaterThanOrEqual(44);
    expect(flat(hostByTestId(tree, 'date-bar-next')).minWidth).toBeGreaterThanOrEqual(44);
    expect(flat(hostByTestId(tree, 'date-bar-period')).flex).toBe(1);
  });
});
