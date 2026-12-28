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
  return { __esModule: true, useRealtime, useSync, SyncState: { IDLE: 'idle' } };
});

jest.mock('../../../context/AuthContext', () => ({
  __esModule: true,
  useAuth: () => ({ user: { id: 'user-1', name: 'Sam' }, isAuthenticated: true }),
}));

jest.mock('../../../hooks/useJournalRealtime', () => ({
  useJournalRealtime: () => mockRealtime,
}));

// 090 T005: the frame's own parts, mounted for real by the wrapper cases.
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => '#0066ad' }));
jest.mock('../../../theme/scriptFont', () => ({ useScriptFont: () => 'DancingScript' }));
jest.mock('../../../services/CoverColourService', () => ({ CoverColourService: { refresh: jest.fn() } }));

// T026's own hook, mocked as a `jest.fn()` so each case controls what "the backlog" reads.
jest.mock('../../../hooks/useStoryBacklogCount', () => {
  const useStoryBacklogCount = jest.fn(() => null);
  return { __esModule: true, useStoryBacklogCount, default: useStoryBacklogCount };
});

// Runs on mount as before; 090 T005 adds `__blur()` / `__focus()` (JournalScreen.calendar.test.js's
// helper) so a case can leave the Journal, save a memory, and come back.
jest.mock('@react-navigation/native', () => {
  const React = require('react');
  const focused = new Map();
  return {
    useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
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
// Entry cards get the frame (FR-019)
// ---------------------------------------------------------------------------

describe('entry cards', () => {
  it('get frame { colors: panel.card, border: panel.line } and no newLook with newLook', async () => {
    mockDayEntries = [photoOnly('p-1')];
    const { tree } = await render(makeLook());
    const cards = tree.root.findAllByType(JournalEntryCard);
    expect(cards.length).toBeGreaterThan(0);
    expect(cards[0].props.frame).toEqual({ colors: COLOURS.panel.card, border: COLOURS.panel.line });
    expect(cards[0].props.newLook).toBeUndefined();
  });

  it('get no frame prop at all without newLook', async () => {
    mockDayEntries = [photoOnly('p-1')];
    const { tree } = await render(undefined);
    const cards = tree.root.findAllByType(JournalEntryCard);
    expect(cards.length).toBeGreaterThan(0);
    expect('frame' in cards[0].props).toBe(false);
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

  it('shows the tabs Today and Untold moments, Today first and chosen on opening', async () => {
    const { tree } = await renderNew();
    const labels = tree.root
      .findAll((n) => typeof n.type === 'string' && /^underline-tab-label-/.test(n.props.testID || ''))
      .map((n) => [n.props.testID, n.props.children]);
    expect(labels).toEqual([
      ['underline-tab-label-today', 'Today'],
      ['underline-tab-label-untold', 'Untold moments'],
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
    expect(StyleSheet.flatten(label.props.style).color).toBe(expected.panel.text);
    const bar = StyleSheet.flatten(hostByTestId(tree, 'date-bar').props.style);
    expect(bar.backgroundColor).toBe(expected.transparent);
  });

  it('White and Dark draw different tab colours', async () => {
    expect(screenStyleColours('white', '#0066ad').panel.text).not.toBe(screenStyleColours('dark', '#0066ad').panel.text);
  });
});
