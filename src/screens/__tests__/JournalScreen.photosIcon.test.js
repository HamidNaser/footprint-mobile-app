/**
 * 068 T029 -- failing tests for the Journal header's new photos icon (FR-010, US2.1, US2.2,
 * US2.4), ahead of T030's implementation.
 *
 * `spec.md`'s Assumptions overrule the prototype image on one point: the icon this task adds is
 * a **cloud-upload** style icon, not the photo-stack icon
 * `prototype/screens/07-phone-journal-icon-final.jpg` originally drew (that picture also shows
 * it to the *left* of the bell; the task brief places the new icon between the bell and the
 * avatar instead, and that placement is what this file tests). Established here, for T030 to
 * meet:
 *
 *   - `testID="journal-header-photos"` on the new header `TouchableOpacity`, sitting in
 *     `topHeaderRight` between the bell and the avatar.
 *   - Its `Ionicons` name starts with `cloud-upload` (outline, matching the bell's own
 *     `notifications-outline`, rather than the filled `cloud-upload` this screen already uses
 *     for the sync-status row elsewhere -- a different icon for a different purpose).
 *   - It always renders a `NotificationBadge` (`size="small"`, matching the bell's own), with
 *     `count={storyBacklogCount ?? 0}` from `useStoryBacklogCount()` (T026).
 *   - Tapping it opens `PhotosSheet` (T028), `visible`/`onClose` wired the same way
 *     `CalendarSheet` is elsewhere on this screen.
 *   - `PhotosSheet`'s `onImportPhotos` navigates to `Import` (the real, already-registered
 *     route -- `AppNavigator.js` line 274, and the same route `SettingsScreen.js` already
 *     navigates to); `onSharePhotos` navigates to `SharePhotos` (not registered until Task 36 --
 *     this file tests only that the call is made, not that the route exists).
 *
 * **Why the null-vs-0 case gets three tests of its own.** `useStoryBacklogCount()` returns
 * `null`, never `0`, for "no number" (its own file header). `NotificationBadge`'s `count` prop
 * is read as `propCount ?? unreadNotificationCount` -- so a naive `count={storyBacklogCount}`
 * would read `null ?? unreadNotificationCount` and silently show the **unrelated** realtime
 * notification count instead of no badge at all. Every case below that checks "no badge" sets
 * `unreadNotificationCount` to something else nonzero first, so a badge showing *that* number
 * would be caught rather than mistaken for the correct empty state.
 *
 * **Scope (US2.4): this change is additive to `JournalScreen.js` only.** Home and the other
 * tabs (`HomeScreen`, `FamilyScreen`, `FriendsScreen`, `PlacesScreen`, `TimelineScreen`) are not
 * touched by T030 and get no new button -- not re-asserted file by file here, since nothing in
 * this task's plan changes any of them; a grep for `journal-header-photos` or `PhotosSheet`
 * outside this screen is the cheap way to confirm that stayed true.
 *
 * The mocks below are the lighter-weight shape `JournalScreen.openMemory.test.js` uses to mount
 * this screen (an empty feed; nothing here is about the list), plus `PhotosSheet`'s own
 * `NetworkMonitor` mock (`PhotosSheet.test.js`) since this file mounts the real sheet rather than
 * a stand-in -- the whole point is that the real icon opens the real sheet and the real sheet's
 * two rows reach this screen's own navigation calls.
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

// A `jest.fn()` so each case can set its own `unreadNotificationCount` -- the number the bug
// this file pins against would wrongly show instead of "no badge".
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

// T026's own hook, mocked as a `jest.fn()` so each case controls what "the backlog" reads.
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

// An empty feed -- nothing here is about the list, only about the header above it.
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

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import JournalScreen from '../JournalScreen';
import { useRealtime } from '../../context';
import { useStoryBacklogCount } from '../../hooks/useStoryBacklogCount';

// ---------------------------------------------------------------------------
// Harness
// ---------------------------------------------------------------------------

const mounted = [];

async function render() {
  const navigation = { navigate: jest.fn(), goBack: jest.fn(), setParams: jest.fn() };
  let tree;
  await act(async () => {
    tree = create(<JournalScreen navigation={navigation} />);
  });
  mounted.push(tree);
  return { tree, navigation };
}

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

/** The one node (of any type) carrying this `testID`, or `undefined` when nothing does. */
const byTestId = (tree, id) => tree.root.findAllByProps({ testID: id })[0];

const tap = async (tree, testID) => {
  const node = byTestId(tree, testID);
  if (!node) throw new Error(`no control with testID "${testID}"`);
  await act(async () => {
    node.props.onPress();
  });
  await flush();
};

/** Every string a node renders, flattened -- children may be an array of fragments. */
const textsAnywhere = (node) =>
  node
    .findAllByType(Text)
    .flatMap((t) => (Array.isArray(t.props.children) ? t.props.children.flat(3) : [t.props.children]))
    .filter((value) => typeof value === 'string');

const iconsIn = (node) => node.findAllByType(Ionicons).map((icon) => icon.props.name);

/**
 * Every numeric string a node renders -- the only shape a `NotificationBadge` count ever takes.
 *
 * ⚠ **T030 correction (2026-12-19), not part of the original T029 contract.** Two cases below
 * originally asserted `node.findAllByType(Text)).toHaveLength(0)` for "no badge" -- literally zero
 * `Text` descendants. That is unsatisfiable while the required `cloud-upload` `Ionicons` icon
 * (test 1, same file) sits inside the same control: `@expo/vector-icons`' `createIconSet` always
 * renders its glyph through a `Text` (confirmed against the installed `15.1.1` -- both the
 * font-not-yet-loaded early return and the loaded `RNVIconComponent` path return one), so the
 * icon this file requires contributes exactly one `Text` regardless of badge state. T029's own
 * report recorded only a RED run (the control did not exist yet, so the assertion never actually
 * executed against a real icon) -- this is the GREEN-run correction. What "no badge" actually
 * means -- no numeric count showing -- is what this helper checks instead; the plain-string
 * `not.toContain` checks already beside it are unchanged and still do the rest of the pinning.
 */
const numericTextsIn = (node) => textsAnywhere(node).filter((value) => /^\d+\+?$/.test(value));

/** The header `TouchableOpacity` carrying a given icon -- how the bell is found, by its own icon
 * rather than a testID it does not have. */
const controlWithIcon = (tree, icon) =>
  tree.root.findAllByType(TouchableOpacity).find((node) => iconsIn(node).includes(icon));

beforeEach(() => {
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
// The icon itself (FR-010, US2.1): cloud-upload style, beside the bell, the red number from
// T026's hook and none at 0.
// ---------------------------------------------------------------------------

describe('the new photos icon beside the bell (FR-010, US2.1)', () => {
  it('sits in the header, between the bell and the avatar, as a cloud-upload style icon', async () => {
    const { tree } = await render();

    const control = byTestId(tree, 'journal-header-photos');
    expect(control).toBeDefined();
    // Per spec.md's Assumptions: cloud-upload, never the prototype's photo-stack icon.
    expect(iconsIn(control).some((name) => name.startsWith('cloud-upload'))).toBe(true);

    // Order in the header: the bell, then this new icon, then the avatar -- read off the
    // document order of every header `TouchableOpacity`, each identified by what it carries.
    const headerControls = tree.root.findAllByType(TouchableOpacity);
    const bellIndex = headerControls.findIndex((node) => iconsIn(node).includes('notifications-outline'));
    const photosIndex = headerControls.indexOf(control);
    const avatarIndex = headerControls.findIndex((node) => node.findAllByProps({ name: 'Sam' }).length > 0);

    expect(bellIndex).toBeGreaterThanOrEqual(0);
    expect(avatarIndex).toBeGreaterThanOrEqual(0);
    expect(bellIndex).toBeLessThan(photosIndex);
    expect(photosIndex).toBeLessThan(avatarIndex);
  });

  it('shows no badge when there is nothing in the backlog (null from the hook)', async () => {
    useStoryBacklogCount.mockReturnValue(null);
    // A nonzero, unrelated realtime count: if the screen ever coalesced the hook's `null`
    // straight into `NotificationBadge`'s own `propCount ?? unreadNotificationCount`, this is
    // the number that would wrongly show.
    useRealtime.mockReturnValue({ isConnected: true, unreadNotificationCount: 5, notifications: [] });

    const { tree } = await render();

    const control = byTestId(tree, 'journal-header-photos');
    expect(numericTextsIn(control)).toHaveLength(0);
    expect(textsAnywhere(control)).not.toContain('5');
  });

  it('shows no badge even if the hook ever reported 0 directly (defensive, not just the null case)', async () => {
    useStoryBacklogCount.mockReturnValue(0);
    useRealtime.mockReturnValue({ isConnected: true, unreadNotificationCount: 9, notifications: [] });

    const { tree } = await render();

    const control = byTestId(tree, 'journal-header-photos');
    expect(numericTextsIn(control)).toHaveLength(0);
    expect(textsAnywhere(control)).not.toContain('9');
  });

  it('shows the red number from useStoryBacklogCount(), not the unrelated realtime count', async () => {
    useStoryBacklogCount.mockReturnValue(6);
    useRealtime.mockReturnValue({ isConnected: true, unreadNotificationCount: 2, notifications: [] });

    const { tree } = await render();

    const photosControl = byTestId(tree, 'journal-header-photos');
    expect(textsAnywhere(photosControl)).toContain('6');

    // The bell is untouched and still reads its own, different number.
    const bellControl = controlWithIcon(tree, 'notifications-outline');
    expect(textsAnywhere(bellControl)).toContain('2');
    expect(textsAnywhere(bellControl)).not.toContain('6');
  });
});

// ---------------------------------------------------------------------------
// Tapping opens PhotosSheet (US2.2), visible/onClose wired.
// ---------------------------------------------------------------------------

describe('tapping the icon opens PhotosSheet (US2.2)', () => {
  it('is closed until tapped, then opens the sheet', async () => {
    const { tree } = await render();

    expect(byTestId(tree, 'photos-sheet')).toBeUndefined();

    await tap(tree, 'journal-header-photos');

    expect(byTestId(tree, 'photos-sheet')).toBeDefined();
    // The sheet really drew its own two rows, not just a visible flag with nothing under it.
    expect(byTestId(tree, 'photos-sheet-import')).toBeDefined();
    expect(byTestId(tree, 'photos-sheet-share')).toBeDefined();
  });

  it('closes on the sheet backdrop, through onClose', async () => {
    const { tree } = await render();
    await tap(tree, 'journal-header-photos');
    expect(byTestId(tree, 'photos-sheet')).toBeDefined();

    await tap(tree, 'photos-sheet-backdrop');

    expect(byTestId(tree, 'photos-sheet')).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Import photos -> the real, already-registered Import route (US2.3).
// ---------------------------------------------------------------------------

describe('Import photos opens the real Import screen (US2.3)', () => {
  it("navigates to 'Import', the route AppNavigator.js and SettingsScreen.js already use", async () => {
    const { tree, navigation } = await render();
    await tap(tree, 'journal-header-photos');

    await tap(tree, 'photos-sheet-import');

    expect(navigation.navigate).toHaveBeenCalledWith('Import');
  });
});

// ---------------------------------------------------------------------------
// Share photos -> 'SharePhotos' (US2.3). The route is not registered until Task 36 -- this is
// a test of the call being made, not of the navigation outcome.
// ---------------------------------------------------------------------------

describe('Share photos calls navigate with SharePhotos (US2.3, route added by Task 36)', () => {
  it("navigates to 'SharePhotos'", async () => {
    const { tree, navigation } = await render();
    await tap(tree, 'journal-header-photos');

    await tap(tree, 'photos-sheet-share');

    expect(navigation.navigate).toHaveBeenCalledWith('SharePhotos');
  });
});
