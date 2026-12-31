/**
 * 102 T013 / T014 (FR-006, FR-009, FR-010; US2 scenarios 1, 3, 7, 8; SC-004): the period on the
 * New Journal.
 *
 * T013: with `newLook.datebarAbove` (set by `NewJournalScreen`) the date bar sits above the tabs,
 * outside Today's area, on both tabs; the day reads "Wednesday, Dec 16, 2026", All time reads
 * "All time" with both arrows disabled, and the arrows are "Previous period" / "Next period".
 * Switching tabs never changes the period; a second tap on My Journal still returns to today; the
 * first period on opening still follows today's rule.
 *
 * T014: All time on My Journal -- `handleCalendarPick({kind:'all'})`, read with `rangeFor`'s
 * whole-journal range, drawn under collapsible year headings, newest year first.
 *
 * The mocks are `NewJournalScreen.test.js`'s (paths moved one folder up).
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

// `PhotosSheet` (mounted for real below) reads this directly -- online, so Share photos is
// never the one thing blocking a case that is not about the offline edge case.
jest.mock('../../sync/NetworkMonitor', () => ({
  NetworkMonitor: {
    initialize: jest.fn(async () => {}),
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
jest.mock('../../context', () => {
  const useRealtime = jest.fn(() => ({ isConnected: true, unreadNotificationCount: 0, notifications: [] }));
  const useSync = jest.fn(() => ({ pendingCount: 0, failedCount: 0, isSyncing: false, isOnline: true }));
  return {
    __esModule: true,
    useRealtime,
    useSync,
    SyncState: { IDLE: 'idle', SYNCING: 'syncing', PAUSED: 'paused', ERROR: 'error', OFFLINE: 'offline', DISABLED: 'disabled' },
  };
});

jest.mock('../../context/AuthContext', () => ({
  __esModule: true,
  useAuth: () => ({ user: { id: 'user-1', name: 'Sam' }, isAuthenticated: true }),
}));

jest.mock('../../hooks/useJournalRealtime', () => ({
  useJournalRealtime: () => mockRealtime,
}));

// 090 T005: the frame's own parts, mounted for real by the wrapper cases.
jest.mock('../../hooks/useCoverColour', () => ({ useCoverColour: () => '#0066ad' }));
jest.mock('../../theme/scriptFont', () => ({ useScriptFont: () => 'DancingScript' }));
jest.mock('../../services/CoverColourService', () => ({ CoverColourService: { refresh: jest.fn() } }));

// T026's own hook, mocked as a `jest.fn()` so each case controls what "the backlog" reads.
jest.mock('../../hooks/useStoryBacklogCount', () => {
  const useStoryBacklogCount = jest.fn(() => null);
  return { __esModule: true, useStoryBacklogCount, default: useStoryBacklogCount };
});

// 090 T009: the To write list's server read (086's tests mock it the same way), so each case
// sets what the Untold moments list and its badge read.
jest.mock('../../api/StoryBacklogApi', () => ({
  __esModule: true,
  getStoryBacklog: jest.fn(),
  skipStory: jest.fn(async () => ({})),
  unskipStory: jest.fn(async () => ({})),
}));
jest.mock('../../components/media/DerivativeImage', () => () => null);
jest.mock('../../services/openMemoryToWrite', () => ({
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

jest.mock('../../services/LocationService', () => ({
  __esModule: true,
  default: {
    checkPermissions: jest.fn(async () => ({ foreground: 'granted' })),
    getCurrentLocation: jest.fn(async () => ({ latitude: 48.8809, longitude: 2.3553 })),
    reverseGeocode: jest.fn(async () => ({ formattedAddress: 'Gare du Nord' })),
    extractLocationFromExif: jest.fn(() => null),
  },
}));

// An empty feed -- nothing here is about the list, only about the header above it.
jest.mock('../../hooks/useJournal', () => ({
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

jest.mock('../../services/DatabaseService', () => {
  const service = {
    getEntryByServerId: jest.fn(async () => null),
    getEntriesByJournalId: jest.fn(async () => mockWritten),
    getEntriesInRange: jest.fn(async () => mockDayEntries),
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

// The card is a stand-in (as `JournalScreen.changeAudience.test.js` does): what is tested is the
// props JournalScreen gives it, not how it draws.
jest.mock('../../components/journal/JournalEntryCard', () => {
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
import { StyleSheet, Text } from 'react-native';

import JournalScreen from '../JournalScreen';
import NewJournalScreen from '../../screenStyles/journal/NewJournalScreen';
import { LookProvider } from '../../theme/LookProvider';
import { CalendarSheet } from '../../components/journal/CalendarSheet';
import { CalendarListHeading } from '../../components/journal/CalendarListHeading';
import { getStoryBacklog } from '../../api/StoryBacklogApi';
import { storyBacklogSession } from '../../services/storyBacklogSession';
import { DatabaseService } from '../../services/DatabaseService';
import { Ionicons } from '@expo/vector-icons';
import { screenStyleColours } from '../../theme/screenStyleColours';

// ---------------------------------------------------------------------------
// Harness
// ---------------------------------------------------------------------------

const mounted = [];

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

function makeNavigation() {
  return {
    navigate: jest.fn(),
    goBack: jest.fn(),
    setParams: jest.fn(),
    addListener: jest.fn(() => () => {}),
  };
}

/** The real New Journal: wrapper, frame, tabs and all. */
async function renderNew() {
  let tree;
  await act(async () => {
    tree = create(
      <LookProvider initialLook="white">
        <NewJournalScreen navigation={makeNavigation()} route={undefined} />
      </LookProvider>,
    );
  });
  await flush();
  mounted.push(tree);
  return tree;
}

/** Classic: no newLook at all. */
async function renderClassic() {
  let tree;
  await act(async () => {
    tree = create(<JournalScreen navigation={makeNavigation()} route={undefined} />);
  });
  await flush();
  mounted.push(tree);
  return tree;
}

const hosts = (node, id) => node.findAll((n) => n.props.testID === id && typeof n.type === 'string');
const host = (tree, id) => hosts(tree.root, id)[0];
const hidden = (node) => StyleSheet.flatten(node.props.style)?.display === 'none';
const texts = (node) => node
  .findAllByType(Text)
  .flatMap((t) => (Array.isArray(t.props.children) ? t.props.children.flat(3) : [t.props.children]))
  .filter((value) => typeof value === 'string');

/** What the date bar reads: its first line. */
const barWords = (tree) => texts(host(tree, 'date-bar-period'))[0];

const tapTab = async (tree, id) => {
  const node = tree.root.findAll((n) => n.props.testID === `underline-tab-${id}` && typeof n.props.onPress === 'function')[0];
  await act(async () => { node.props.onPress(); });
  await flush();
};

/** A calendar choice, as the sheet hands it to the screen (T017 adds All time to the sheet). */
const pick = async (tree, period) => {
  await act(async () => { tree.root.findByType(CalendarSheet).props.onPick(period); });
  await flush();
};

/** The day-or-period ancestor test: is `node` inside `area`? */
const contains = (area, node) => area.findAll((n) => n === node).length > 0;

/**
 * Whether `a` comes before `b` in the tree (a depth-first walk), which is how "the bar is above
 * the tabs" is said without pixels.
 */
function comesBefore(root, a, b) {
  let seenA = false;
  let answer = null;
  const walk = (node) => {
    if (answer !== null || !node || typeof node !== 'object') return;
    if (node === a) seenA = true;
    if (node === b) { answer = seenA; return; }
    (node.children || []).forEach(walk);
  };
  walk(root);
  return answer;
}

const entry = (id, date, datePrecision = 'day', createdAt = 1000) => ({
  localId: id,
  journalId: 'journal-1',
  userId: 'user-1',
  date,
  datePrecision,
  createdAt,
  updatedAt: createdAt,
  visibility: 'private',
  contentBlocks: [{ type: 'text', order: 0, content: id }],
  reactions: { likes: 0, likedByUserIds: [] },
});

/** The whole journal, across three years; a day read answers only its own day. */
const JOURNAL = [
  entry('a-2024', '2024-05-02'),
  entry('b-2025-aug', '2025-08-14'),
  entry('c-2025-rough', '2025-01-01', 'year'),
  entry('d-2026-dec', '2026-12-16'),
  entry('e-2026-mar', '2026-03-01', 'month'),
];

const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

beforeEach(() => {
  mockEntries = [];
  mockDayEntries = [];
  mockWritten = [];
  mockRealtime.hasNewEntries = false;
  getStoryBacklog.mockImplementation(async () => ({
    count: 0, skippedCount: 0, latestImportId: null, places: [], skipped: [], pictures: [],
  }));
  storyBacklogSession.reset();
  // A range read answers what the journal holds inside that range (precision and order aside).
  DatabaseService.getEntriesInRange.mockImplementation(async (_journal, from, to) => (
    JOURNAL.filter((e) => e.date >= from && e.date <= to)
  ));
  DatabaseService.getCalendarIndexRows.mockImplementation(async () => []);
});

afterEach(() => {
  while (mounted.length) {
    const tree = mounted.pop();
    try {
      act(() => { tree.unmount(); });
    } catch {
      /* already gone */
    }
  }
  jest.clearAllMocks();
});

// ---------------------------------------------------------------------------
// T013: the date bar above the tabs
// ---------------------------------------------------------------------------

describe('102 T013: the date bar above the tabs (FR-006, US2 scenario 1)', () => {
  it('sits above the tabs, outside both tab areas, on My Journal', async () => {
    const tree = await renderNew();
    const bars = hosts(tree.root, 'date-bar');
    expect(bars).toHaveLength(1);
    const bar = bars[0];
    expect(contains(host(tree, 'journal-today-area'), bar)).toBe(false);
    expect(contains(host(tree, 'journal-untold-area'), bar)).toBe(false);
    expect(comesBefore(tree.root, bar, host(tree, 'underline-tabs'))).toBe(true);
  });

  it('is still shown, in the same place, on Untold Stories', async () => {
    const tree = await renderNew();
    await tapTab(tree, 'untold');
    expect(hidden(host(tree, 'journal-today-area'))).toBe(true);
    const bars = hosts(tree.root, 'date-bar');
    expect(bars).toHaveLength(1);
    expect(contains(host(tree, 'journal-today-area'), bars[0])).toBe(false);
    expect(comesBefore(tree.root, bars[0], host(tree, 'underline-tabs'))).toBe(true);
  });

  it('reads a day as "Wednesday, Dec 16, 2026", a month as "March 2026" and a year as "2026"', async () => {
    const tree = await renderNew();
    await pick(tree, { kind: 'day', date: '2026-12-16' });
    expect(barWords(tree)).toBe('Wednesday, Dec 16, 2026');
    await pick(tree, { kind: 'month', year: 2026, month: 3 });
    expect(barWords(tree)).toBe('March 2026');
    await pick(tree, { kind: 'year', year: 2026 });
    expect(barWords(tree)).toBe('2026');
  });

  it('reads "All time" with both arrows disabled under All time', async () => {
    const tree = await renderNew();
    await pick(tree, { kind: 'all' });
    expect(barWords(tree)).toBe('All time');
    // The frame's colours for White with the mocked cover colour: the bar's muted and text colours.
    const frame = screenStyleColours('white', '#0066ad');
    const muted = frame.te?.quiet ?? frame.panel.text;
    expect(muted).not.toBe(frame.panel.text);
    for (const id of ['date-bar-previous', 'date-bar-next']) {
      const arrow = host(tree, id);
      expect(arrow.props.accessibilityState.disabled).toBe(true);
      // It refuses the tap (the touchable itself is disabled), and its chevron is greyed.
      const touchable = tree.root.findAll((n) => n.props.testID === id && typeof n.props.onPress === 'function')[0];
      expect(touchable.props.disabled).toBe(true);
      expect(touchable.findAllByType(Ionicons)[0].props.color).toBe(muted);
    }
  });

  it('shows no count line on Untold Stories, and the count comes back on My Journal', async () => {
    const tree = await renderNew();
    await pick(tree, { kind: 'month', year: 2025, month: 8 });
    expect(texts(host(tree, 'date-bar-period'))).toEqual(['August 2025', '1 memory']);
    await tapTab(tree, 'untold');
    expect(texts(host(tree, 'date-bar-period'))).toEqual(['August 2025']);
    expect(host(tree, 'date-bar-period').props.accessibilityLabel).toBe('August 2025');
    await tapTab(tree, 'today');
    expect(texts(host(tree, 'date-bar-period'))).toEqual(['August 2025', '1 memory']);
  });

  it('names the arrows "Previous period" and "Next period"', async () => {
    const tree = await renderNew();
    expect(host(tree, 'date-bar-previous').props.accessibilityLabel).toBe('Previous period');
    expect(host(tree, 'date-bar-next').props.accessibilityLabel).toBe('Next period');
    await pick(tree, { kind: 'month', year: 2026, month: 3 });
    expect(host(tree, 'date-bar-previous').props.accessibilityLabel).toBe('Previous period');
  });

  it('Classic keeps its bar where it was, with the short day and "Previous day" / "Next day"', async () => {
    const tree = await renderClassic();
    expect(host(tree, 'date-bar')).toBeUndefined();
    expect(host(tree, 'date-bar-previous').props.accessibilityLabel).toBe('Previous day');
    expect(host(tree, 'date-bar-next').props.accessibilityLabel).toBe('Next day');
    await pick(tree, { kind: 'day', date: '2026-12-16' });
    expect(barWords(tree)).not.toContain('Wednesday');
    expect(barWords(tree)).not.toContain('2026');
  });

  it('Classic refuses All time: the period does not change', async () => {
    const tree = await renderClassic();
    await pick(tree, { kind: 'day', date: '2026-12-16' });
    const before = barWords(tree);
    await pick(tree, { kind: 'all' });
    expect(barWords(tree)).toBe(before);
  });
});

describe('102 T013: one period for both tabs (FR-009, US2 scenario 3, SC-004)', () => {
  it('keeps August 2025 chosen on My Journal when switching to Untold Stories and back, 10 times', async () => {
    const tree = await renderNew();
    await pick(tree, { kind: 'month', year: 2025, month: 8 });
    expect(barWords(tree)).toBe('August 2025');
    for (let i = 0; i < 10; i += 1) {
      await tapTab(tree, 'untold');
      expect(hidden(host(tree, 'journal-untold-area'))).toBe(false);
      expect(barWords(tree)).toBe('August 2025');
      expect(hosts(tree.root, 'date-bar')).toHaveLength(1);
      expect(comesBefore(tree.root, host(tree, 'date-bar'), host(tree, 'underline-tabs'))).toBe(true);
      await tapTab(tree, 'today');
      expect(hidden(host(tree, 'journal-today-area'))).toBe(false);
      expect(barWords(tree)).toBe('August 2025');
      expect(hosts(tree.root, 'date-bar')).toHaveLength(1);
      expect(comesBefore(tree.root, host(tree, 'date-bar'), host(tree, 'underline-tabs'))).toBe(true);
    }
  });

  it('keeps a period chosen on Untold Stories when switching to My Journal and back, 10 times', async () => {
    const tree = await renderNew();
    await tapTab(tree, 'untold');
    await pick(tree, { kind: 'day', date: '2026-12-16' });
    expect(barWords(tree)).toBe('Wednesday, Dec 16, 2026');
    for (let i = 0; i < 10; i += 1) {
      await tapTab(tree, 'today');
      expect(barWords(tree)).toBe('Wednesday, Dec 16, 2026');
      await tapTab(tree, 'untold');
      expect(barWords(tree)).toBe('Wednesday, Dec 16, 2026');
    }
  });

  it('keeps All time across tab switches, 10 times', async () => {
    const tree = await renderNew();
    await pick(tree, { kind: 'all' });
    for (let i = 0; i < 10; i += 1) {
      await tapTab(tree, 'untold');
      expect(barWords(tree)).toBe('All time');
      await tapTab(tree, 'today');
      expect(barWords(tree)).toBe('All time');
    }
  });

  it('a second tap on My Journal still returns to today', async () => {
    const tree = await renderNew();
    await pick(tree, { kind: 'month', year: 2025, month: 8 });
    await tapTab(tree, 'today');
    const [y, m, d] = todayKey().split('-').map(Number);
    const expected = new Date(y, m - 1, d).toLocaleDateString(undefined, {
      weekday: 'long', month: 'short', day: 'numeric', year: 'numeric',
    });
    expect(barWords(tree)).toBe(expected);
  });

  it('the first period on opening follows today\'s rule: the newest day with memories when today has none', async () => {
    DatabaseService.getCalendarIndexRows.mockImplementation(async () => [
      { day: '2024-05-02', count: 1, precision: 'day' },
      { day: '2025-08-14', count: 2, precision: 'day' },
    ]);
    const tree = await renderNew();
    await flush();
    expect(barWords(tree)).toBe('Thursday, Aug 14, 2025');
  });
});

// ---------------------------------------------------------------------------
// T014: All time on My Journal
// ---------------------------------------------------------------------------

describe('102 T014: All time on My Journal (FR-010, US2 scenario 7)', () => {
  const headings = (tree) => tree.root.findAllByType(CalendarListHeading);
  const yearHeadings = (tree) => headings(tree).filter((h) => /^\d{4}$/.test(h.props.label));
  const cards = (tree) => host(tree, 'journal-today-area').findAll((n) => typeof n.props.testID === 'string'
    && n.props.testID.startsWith('card-') && typeof n.type === 'string').map((n) => n.props.testID);

  it('reads the whole journal with rangeFor\'s All time range', async () => {
    const tree = await renderNew();
    DatabaseService.getEntriesInRange.mockClear();
    await pick(tree, { kind: 'all' });
    expect(DatabaseService.getEntriesInRange).toHaveBeenCalledWith(
      'journal-1', '0001-01-01', '9999-12-31', ['day', 'month', 'year'], 'ASC',
    );
    // The count of what was read, under the words.
    expect(texts(host(tree, 'date-bar-period'))).toEqual(['All time', '5 memories']);
  });

  it('draws one heading per year, newest first, with its count; the newest year opens', async () => {
    const tree = await renderNew();
    await pick(tree, { kind: 'all' });
    const years = yearHeadings(tree);
    expect(years.map((h) => h.props.label)).toEqual(['2026', '2025', '2024']);
    expect(years.map((h) => h.props.count)).toEqual([2, 2, 1]);
    expect(years.map((h) => h.props.open)).toEqual([true, false, false]);
    // No "Year not known" group (owner, 2026-12-30).
    expect(headings(tree).some((h) => /not known/i.test(h.props.label) && !/^\d{4},/.test(h.props.label))).toBe(false);
  });

  // 102 review fix (prototype phone-journal-alltime.png): the newest year opens with its newest
  // month open, so its newest memory is on screen straight away.
  it('right after picking All time, the newest year\'s newest month is open and its card shows', async () => {
    const tree = await renderNew();
    await pick(tree, { kind: 'all' });
    const december = headings(tree).find((h) => h.props.label === 'December 2026');
    expect(december).toBeDefined();
    expect(december.props.open).toBe(true);
    expect(cards(tree)).toContain('card-d-2026-dec');
    // Only that month: the year's other month stays closed, and the closed years build nothing.
    expect(headings(tree).find((h) => h.props.label === 'March 2026').props.open).toBe(false);
    expect(cards(tree)).toEqual(['card-d-2026-dec']);
  });

  it('opens and closes a year on a tap, and inside it the Year view\'s month headings', async () => {
    const tree = await renderNew();
    await pick(tree, { kind: 'all' });
    const year2025 = () => yearHeadings(tree).find((h) => h.props.label === '2025');
    expect(typeof year2025().props.onPress).toBe('function');
    await act(async () => { year2025().props.onPress(); });
    await flush();
    expect(year2025().props.open).toBe(true);
    // 2025's months, as the Year view draws them: August 2025, then "2025, month not known".
    const labels = headings(tree).map((h) => h.props.label);
    expect(labels).toEqual(expect.arrayContaining(['August 2025', '2025, month not known']));
    // Open August 2025: its memory appears.
    const august = headings(tree).find((h) => h.props.label === 'August 2025');
    await act(async () => { august.props.onPress(); });
    await flush();
    expect(cards(tree)).toContain('card-b-2025-aug');
    // Close 2025 again: its months and memories go.
    await act(async () => { year2025().props.onPress(); });
    await flush();
    expect(year2025().props.open).toBe(false);
    expect(headings(tree).map((h) => h.props.label)).not.toContain('August 2025');
    expect(cards(tree)).not.toContain('card-b-2025-aug');
  });

  it('the year headings are pinned while their year scrolls', async () => {
    const tree = await renderNew();
    await pick(tree, { kind: 'all' });
    const list = tree.root.findAll((n) => Array.isArray(n.props.stickyHeaderIndices) && Array.isArray(n.props.data))[0];
    const pinned = list.props.stickyHeaderIndices.map((i) => list.props.data[i]);
    expect(pinned.map((row) => row.kind)).toEqual(['yearHeading', 'yearHeading', 'yearHeading']);
  });

  it('a day picked after All time goes back to that day', async () => {
    const tree = await renderNew();
    await pick(tree, { kind: 'all' });
    await pick(tree, { kind: 'day', date: '2026-12-16' });
    expect(barWords(tree)).toBe('Wednesday, Dec 16, 2026');
    expect(yearHeadings(tree)).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// T015: Untold Stories filtered and counted by the chosen period (route R6a)
// ---------------------------------------------------------------------------

const memory = (entryId, date, datePrecision = 'day', where = {}) => ({
  entryId, date, datePrecision, photoCount: 1, placeName: 'Somewhere',
  thumbnailUrls: [], countryCode: 'US', country: 'United States', region: 'Kansas', city: 'Lenexa', ...where,
});
const FRANCE = { countryCode: 'FR', country: 'France', region: null, city: 'Paris' };
const NOWHERE = { countryCode: null, country: null, region: null, city: null };

/** Six waiting memories over three years and today, and two skipped ones. */
function backlogFixture() {
  return {
    count: 6,
    skippedCount: 2,
    latestImportId: 'imp-1',
    pictures: [],
    places: [
      { placeId: 'p-ks', placeName: 'Lenexa', memories: [
        memory('m-today', todayKey()),
        memory('m-aug14', '2025-08-14'),
        memory('m-2025', '2025-01-01', 'year'),
        memory('m-2024', '2024-05-02'),
      ] },
      { placeId: 'p-fr', placeName: 'Paris', memories: [memory('m-aug20', '2025-08-20', 'day', FRANCE)] },
      { placeId: 'p-x', placeName: '', memories: [memory('m-aug-rough', '2025-08-01', 'month', NOWHERE)] },
    ],
    skipped: [memory('s-aug03', '2025-08-03'), memory('s-2024', '2024-01-01', 'year')],
  };
}

const badgeText = (tree) => {
  const node = host(tree, 'underline-tab-badge-text-untold');
  return node ? [].concat(node.props.children).join('') : null;
};
const untoldArea = (tree) => host(tree, 'journal-untold-area');

/** Opens every group card in the Untold list, so every memory is listed. */
async function openAllGroups(tree) {
  for (let guard = 0; guard < 50; guard += 1) {
    const next = untoldArea(tree).findAll((n) => typeof n.type === 'string'
      && /^to-write-group-/.test(n.props.testID || '') && n.props.accessibilityState?.expanded === false)[0];
    if (!next) return;
    await act(async () => { next.props.onClick(); });
  }
}

/** The top-level group cards, with their counts, and the memories listed inside each. */
function untoldGroups(tree) {
  const list = host(tree, 'to-write-list');
  const cards = list.findAll((n) => typeof n.type === 'string' && /^to-write-card-/.test(n.props.testID || '')
    && !/^to-write-card-memory/.test(n.props.testID) && n.props.testID.indexOf('entry') === -1);
  // A top-level card is one with no group card above it.
  const top = cards.filter((card) => !cards.some((other) => other !== card && contains(other, card)));
  return top.map((card) => {
    const header = card.findAll((n) => typeof n.type === 'string' && /^to-write-group-/.test(n.props.testID || ''))[0];
    const count = Number(/, (\d[\d,]*)/.exec(header.props.accessibilityLabel)[1].replace(/,/g, ''));
    const items = card.findAll((n) => typeof n.type === 'string' && /^to-write-row-/.test(n.props.testID || '')).length;
    return { key: card.props.testID.replace('to-write-card-', ''), count, items };
  });
}

async function renderNewWithBacklog(data = backlogFixture()) {
  getStoryBacklog.mockImplementation(async () => data);
  const tree = await renderNew();
  await flush();
  return tree;
}

describe('102 T015: Untold Stories by period (FR-010, US2 scenarios 4, 5; SC-003)', () => {
  it('on first open the badge counts the first period (today): the period is reported once on opening', async () => {
    const tree = await renderNewWithBacklog();
    expect(barWords(tree)).toBe(new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' }));
    expect(badgeText(tree)).toBe('1');
  });

  it('August 2025: only its untold stories, counted without the Skipped group', async () => {
    const tree = await renderNewWithBacklog();
    await pick(tree, { kind: 'month', year: 2025, month: 8 });
    await tapTab(tree, 'untold');
    expect(badgeText(tree)).toBe('3');
    await openAllGroups(tree);
    const listed = untoldArea(tree).findAll((n) => typeof n.type === 'string' && /^to-write-row-/.test(n.props.testID || ''))
      .map((n) => n.props.testID.replace('to-write-row-', '')).sort();
    expect(listed).toEqual(['m-aug-rough', 'm-aug14', 'm-aug20', 's-aug03']);
  });

  it('the badge follows the period on My Journal too, and the period never changes because of Untold', async () => {
    const tree = await renderNewWithBacklog();
    await pick(tree, { kind: 'year', year: 2025 });
    expect(badgeText(tree)).toBe('4');
    await tapTab(tree, 'untold');
    expect(barWords(tree)).toBe('2025');
    await pick(tree, { kind: 'all' });
    expect(badgeText(tree)).toBe('6');
  });

  it.each([
    ['a day', { kind: 'day', date: '2025-08-14' }, 1, 0],
    ['a month', { kind: 'month', year: 2025, month: 8 }, 3, 1],
    ['a year', { kind: 'year', year: 2024 }, 1, 1],
    ['All time', { kind: 'all' }, 6, 2],
  ])('SC-003 on %s: badge == non-Skipped group counts == non-Skipped items; Skipped count == its items', async (_name, period, waiting, skipped) => {
    const tree = await renderNewWithBacklog();
    await tapTab(tree, 'untold');
    await pick(tree, period);
    await openAllGroups(tree);
    const groups = untoldGroups(tree);
    const others = groups.filter((g) => g.key !== 'skipped');
    const sumCounts = others.reduce((n, g) => n + g.count, 0);
    const sumItems = others.reduce((n, g) => n + g.items, 0);
    expect(badgeText(tree)).toBe(String(waiting));
    expect(sumCounts).toBe(waiting);
    expect(sumItems).toBe(waiting);
    const skippedGroup = groups.find((g) => g.key === 'skipped');
    if (skipped === 0) {
      expect(skippedGroup).toBeUndefined();
    } else {
      expect(skippedGroup.count).toBe(skipped);
      expect(skippedGroup.items).toBe(skipped);
    }
  });

  it('an empty period: no badge, "No untold stories on March 2023." and "Show all 6", which switches to All time', async () => {
    const tree = await renderNewWithBacklog();
    await tapTab(tree, 'untold');
    await pick(tree, { kind: 'month', year: 2023, month: 3 });
    expect(badgeText(tree)).toBeNull();
    expect(texts(untoldArea(tree))).toContain('No untold stories on March 2023.');
    const button = untoldArea(tree).findAll((n) => typeof n.type === 'string' && n.props.accessibilityLabel === 'Show all 6 untold stories')[0];
    expect(texts(button)).toEqual(['Show all 6']);
    await act(async () => { button.props.onClick(); });
    await flush();
    expect(barWords(tree)).toBe('All time');
    expect(badgeText(tree)).toBe('6');
    expect(texts(untoldArea(tree))).not.toContain('No untold stories on March 2023.');
  });

  it('an empty day is named in the date bar\'s words', async () => {
    const tree = await renderNewWithBacklog();
    await tapTab(tree, 'untold');
    await pick(tree, { kind: 'day', date: '2026-12-15' });
    expect(texts(untoldArea(tree))).toContain(`No untold stories on ${barWords(tree)}.`);
    expect(barWords(tree)).toBe('Tuesday, Dec 15, 2026');
  });

  it('a period with only skipped photos shows the message with the Skipped group below it', async () => {
    const data = backlogFixture();
    data.places = data.places.map((p) => ({ ...p, memories: p.memories.filter((m) => !m.date.startsWith('2024')) }));
    const tree = await renderNewWithBacklog(data);
    await tapTab(tree, 'untold');
    await pick(tree, { kind: 'year', year: 2024 });
    expect(badgeText(tree)).toBeNull();
    expect(texts(untoldArea(tree))).toContain('No untold stories on 2024.');
    expect(comesBefore(tree.root, host(tree, 'to-write-empty-period'), host(tree, 'to-write-card-skipped'))).toBe(true);
  });

  it('a large backlog shows "1,248" on the badge and in "Show all"', async () => {
    // 102 T024 follow-up: the newest story is alone in France, so France is the group the list opens
    // first; the other 1,247 sit in the United States group, which stays closed (only its heading is
    // drawn). Still 1,248 untold stories in all.
    const older = Array.from({ length: 1247 }, (_, i) => memory(`big-${i}`, '2020-06-01'));
    const data = {
      ...backlogFixture(),
      count: 1248,
      places: [
        { placeId: 'p-paris', placeName: 'Paris', memories: [memory('big-newest', '2020-06-02', 'day', FRANCE)] },
        { placeId: 'p-big', placeName: 'Lenexa', memories: older },
      ],
      skipped: [],
    };
    const tree = await renderNewWithBacklog(data);
    // "Show all" on a period with no matches (nothing listed), then the All time badge.
    await tapTab(tree, 'untold');
    await pick(tree, { kind: 'month', year: 2023, month: 3 });
    expect(texts(untoldArea(tree))).toContain('Show all 1,248');
    expect(untoldArea(tree).findAll((n) => typeof n.type === 'string' && n.props.accessibilityLabel === 'Show all 1,248 untold stories')).toHaveLength(1);
    await tapTab(tree, 'today');
    await pick(tree, { kind: 'all' });
    expect(badgeText(tree)).toBe('1,248');
    expect(host(tree, 'underline-tab-badge-text-untold').props.numberOfLines).toBe(1);
  });

  it('nothing waiting anywhere: "Nothing left to write." and no "Show all", also under All time', async () => {
    const data = { ...backlogFixture(), count: 0, places: [], skipped: [] };
    const tree = await renderNewWithBacklog(data);
    await tapTab(tree, 'untold');
    await pick(tree, { kind: 'month', year: 2023, month: 3 });
    expect(texts(untoldArea(tree))).toContain('Nothing left to write.');
    expect(texts(untoldArea(tree)).some((t) => /^Show all/.test(t))).toBe(false);
    await pick(tree, { kind: 'all' });
    expect(texts(untoldArea(tree))).toContain('Nothing left to write.');
  });

  it('a period with no matches after an import never says "You haven\'t imported any photos yet."', async () => {
    const tree = await renderNewWithBacklog({ ...backlogFixture(), latestImportId: null });
    await tapTab(tree, 'untold');
    await pick(tree, { kind: 'month', year: 2023, month: 3 });
    expect(texts(untoldArea(tree))).not.toContain("You haven't imported any photos yet.");
    expect(texts(untoldArea(tree))).toContain('No untold stories on March 2023.');
  });

  it('nothing ever imported still says so, whatever the period', async () => {
    const tree = await renderNewWithBacklog({ count: 0, skippedCount: 0, latestImportId: null, places: [], skipped: [], pictures: [] });
    await tapTab(tree, 'untold');
    await pick(tree, { kind: 'month', year: 2023, month: 3 });
    expect(texts(untoldArea(tree))).toContain("You haven't imported any photos yet.");
  });
});

// ---------------------------------------------------------------------------
// T016: the Untold calendar marks and arrows follow untold stories (research R7)
// ---------------------------------------------------------------------------

describe('102 T016: the calendar and arrows on Untold Stories (FR-010, US2 scenario 6)', () => {
  /** My Journal's calendar index: the whole journal, as `getCalendarIndexRows` reads it. */
  const journalRows = () => JOURNAL.map((e) => ({ day: e.date, precision: e.datePrecision, count: 1 }));
  const sheetIndex = (tree) => tree.root.findByType(CalendarSheet).props.index;
  const press = async (tree, id) => {
    const touchable = tree.root.findAll((n) => n.props.testID === id && typeof n.props.onPress === 'function')[0];
    await act(async () => { touchable.props.onPress(); });
    await flush();
  };
  const disabled = (tree, id) => host(tree, id).props.accessibilityState.disabled;
  const longDay = (key) => {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
  };

  beforeEach(() => {
    DatabaseService.getCalendarIndexRows.mockImplementation(async () => journalRows());
  });

  it('on Untold Stories the calendar is dark only where a story waits (Skipped not counted)', async () => {
    const tree = await renderNewWithBacklog();
    await tapTab(tree, 'untold');
    const index = sheetIndex(tree);
    expect([...index.days.keys()].sort()).toEqual(['2024-05-02', '2025-08-14', '2025-08-20', todayKey()].sort());
    expect(index.days.has('2025-08-03')).toBe(false); // skipped
    expect(index.days.has('2026-12-16')).toBe(false); // a journal day with no untold story
    expect(index.months.get('2025-08')).toBe(3);
    expect(index.years.has('2025')).toBe(true);
    expect(index.years.has('2024')).toBe(true);
  });

  it('on My Journal the calendar is today\'s whole-journal index, and switching back keeps it', async () => {
    const tree = await renderNewWithBacklog();
    const journal = sheetIndex(tree);
    expect([...journal.days.keys()].sort()).toEqual(['2024-05-02', '2025-08-14', '2026-12-16']);
    await tapTab(tree, 'untold');
    expect(sheetIndex(tree)).not.toBe(journal);
    await tapTab(tree, 'today');
    expect(sheetIndex(tree)).toBe(journal);
  });

  it('day arrows on Untold step between days with untold stories; on My Journal as today', async () => {
    const tree = await renderNewWithBacklog();
    await tapTab(tree, 'untold');
    await pick(tree, { kind: 'day', date: '2025-08-14' });
    await press(tree, 'date-bar-next');
    expect(barWords(tree)).toBe(longDay('2025-08-20'));
    await press(tree, 'date-bar-previous');
    await press(tree, 'date-bar-previous');
    expect(barWords(tree)).toBe(longDay('2024-05-02'));
    expect(disabled(tree, 'date-bar-previous')).toBe(true);

    await tapTab(tree, 'today');
    await pick(tree, { kind: 'day', date: '2025-08-14' });
    await press(tree, 'date-bar-next');
    expect(barWords(tree)).toBe(longDay('2026-12-16'));
  });

  it('month arrows on Untold step between months with untold stories; on My Journal as today', async () => {
    const tree = await renderNewWithBacklog();
    await tapTab(tree, 'untold');
    await pick(tree, { kind: 'month', year: 2025, month: 8 });
    await press(tree, 'date-bar-next');
    const [ty, tm] = todayKey().split('-').map(Number);
    expect(barWords(tree)).toBe(formatMonth(ty, tm));
    await pick(tree, { kind: 'month', year: 2025, month: 8 });
    await press(tree, 'date-bar-previous');
    expect(barWords(tree)).toBe('May 2024');
    expect(disabled(tree, 'date-bar-previous')).toBe(true);

    await tapTab(tree, 'today');
    await pick(tree, { kind: 'month', year: 2025, month: 8 });
    await press(tree, 'date-bar-next');
    expect(barWords(tree)).toBe('March 2026');
  });

  it('year arrows on Untold stop at the last year with an untold story', async () => {
    const data = backlogFixture();
    data.places = data.places.map((p) => ({ ...p, memories: p.memories.filter((m) => m.entryId !== 'm-today') }));
    const tree = await renderNewWithBacklog(data);
    await tapTab(tree, 'untold');
    await pick(tree, { kind: 'year', year: 2025 });
    expect(disabled(tree, 'date-bar-next')).toBe(true);
    await tapTab(tree, 'today');
    expect(disabled(tree, 'date-bar-next')).toBe(false);
  });
});

function formatMonth(year, month) {
  return new Date(year, month - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

describe('102 T017: the calendar gets the Journal\'s colours and All time on New only (FR-008)', () => {
  it('New passes colours and allowAll', async () => {
    const tree = await renderNew();
    const props = tree.root.findByType(CalendarSheet).props;
    expect(props.allowAll).toBe(true);
    expect(props.colours).toEqual(expect.objectContaining({
      sheet: expect.any(String), text: expect.any(String), accent: expect.any(String), onAccent: expect.any(String),
    }));
  });

  it('Classic passes neither', async () => {
    const tree = await renderClassic();
    const props = tree.root.findByType(CalendarSheet).props;
    expect(props.allowAll).toBeFalsy();
    expect(props.colours).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// 102 T024: accessibility pass on the controls this feature changed (FR-021, SC-007)
// ---------------------------------------------------------------------------

describe('102 T024: accessibility of the New Journal\'s changed controls (FR-021)', () => {
  const flat = (node) => StyleSheet.flatten(node.props.style) || {};
  /** The touch size one way: the drawn size plus the hit slop on both sides. */
  const reach = (node, drawn, a, b) => drawn + ((node.props.hitSlop || {})[a] || 0) + ((node.props.hitSlop || {})[b] || 0);
  // The words follow the phone's text size (icons are glyphs and keep theirs, so only words are read).
  const noFixedText = (node) => node.findAllByType(Text)
    .filter((t) => !t.findAll((n) => n.type === Ionicons).length && !t.parent?.type?.displayName?.includes?.('Icon'))
    .filter((t) => [].concat(t.props.children).some((c) => typeof c === 'string' && /[A-Za-z0-9]/.test(c)))
    .forEach((t) => {
      expect(t.props.allowFontScaling).not.toBe(false);
    });

  it('the date bar\'s arrows reach 44 and are named "Previous period" / "Next period"', async () => {
    const tree = await renderNew();
    ['previous', 'next'].forEach((side) => {
      const arrow = host(tree, `date-bar-${side}`);
      expect(flat(arrow).minWidth).toBeGreaterThanOrEqual(44);
      expect(flat(arrow).minHeight).toBeGreaterThanOrEqual(44);
    });
    expect(host(tree, 'date-bar-previous').props.accessibilityLabel).toBe('Previous period');
    expect(host(tree, 'date-bar-next').props.accessibilityLabel).toBe('Next period');
  });

  it('the date bar\'s period (which opens the calendar) reaches 44 high', async () => {
    const tree = await renderNew();
    expect(flat(host(tree, 'date-bar-period')).minHeight).toBeGreaterThanOrEqual(44);
  });

  it('large text: the long day wraps between the arrows, never cut', async () => {
    const tree = await renderNew();
    const period = host(tree, 'date-bar-period');
    // It takes the room left between the two 44-wide arrows and shrinks there (narrow 320 phone).
    expect(flat(period).flex).toBe(1);
    period.findAllByType(Text).forEach((t) => {
      expect(t.props.numberOfLines).toBeUndefined();
      expect(t.props.adjustsFontSizeToFit).toBeUndefined();
    });
    noFixedText(period);
  });

  it('under All time the arrows say they are disabled and refuse the tap', async () => {
    const tree = await renderNew();
    await pick(tree, { kind: 'all' });
    ['previous', 'next'].forEach((side) => {
      const arrow = tree.root.findAll((n) => n.props.testID === `date-bar-${side}` && typeof n.props.onPress === 'function')[0];
      expect(arrow.props.disabled).toBe(true);
      expect(arrow.props.accessibilityState).toEqual({ disabled: true });
    });
    expect(barWords(tree)).toBe('All time');
  });

  it('the photo button reaches 44 and is named "Add or share photos"', async () => {
    const tree = await renderNew();
    const button = host(tree, 'journal-header-photos');
    expect(button.props.accessibilityLabel).toBe('Add or share photos');
    expect(button.props.accessibilityRole).toBe('button');
    const padding = flat(button).padding || 0;
    const drawn = 24 + padding * 2; // the 24 icon inside its padding
    expect(reach(button, drawn, 'top', 'bottom')).toBeGreaterThanOrEqual(44);
    expect(reach(button, drawn, 'left', 'right')).toBeGreaterThanOrEqual(44);
  });

  // (The badge's own one-line, never-shrinking "1,248" is NewJournalScreen.test.js's T024 case and
  // T015's above; this one goes straight to an empty period, so the 1,248 rows are never drawn.)
  it('large text: "Show all 1,248" is never cut, and reaches 44', async () => {
    const many = Array.from({ length: 1248 }, (_, i) => memory(`big-${i}`, '2020-06-01'));
    const data = { ...backlogFixture(), count: 1248, places: [{ placeId: 'p-big', placeName: 'Lenexa', memories: many }], skipped: [] };
    const tree = await renderNewWithBacklog(data);
    await tapTab(tree, 'untold');
    await pick(tree, { kind: 'month', year: 2023, month: 3 });
    const showAll = host(tree, 'to-write-show-all');
    const button = showAll.findAll((n) => typeof n.type === 'string' && n.props.accessibilityLabel === 'Show all 1,248 untold stories')[0];
    expect(button).toBeDefined();
    expect(reach(button, flat(button).minHeight, 'top', 'bottom')).toBeGreaterThanOrEqual(44);
    const label = host(tree, 'frame-pill-label');
    expect(texts(showAll)).toContain('Show all 1,248');
    // Wraps rather than ends in "…" when the text is large.
    expect(label.props.numberOfLines).toBeUndefined();
    noFixedText(showAll);
  });
});

// ---------------------------------------------------------------------------
// 102 review fix: the narrowed backlog is memoised, so the To write list is not handed a new
// object (and re-rendered) on every render of the New Journal.
// ---------------------------------------------------------------------------

describe('102 review fix: the Untold list keeps the same backlog across unrelated renders', () => {
  it('a tab switch, which re-renders the New Journal, hands ToWriteList the same backlog object', async () => {
    const { ToWriteList } = require('../../screenStyles/shared/toWrite/ToWriteList');
    const backlogNow = (tree) => tree.root.findAll((n) => n.type === ToWriteList)[0].props.backlog;
    const tree = await renderNew();
    await tapTab(tree, 'untold');
    const before = backlogNow(tree);
    expect(before).toBeTruthy();
    expect(before.data).toBeTruthy();
    await tapTab(tree, 'today');
    await tapTab(tree, 'untold');
    expect(backlogNow(tree)).toBe(before);
  });
});
