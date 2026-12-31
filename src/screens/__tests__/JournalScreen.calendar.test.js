/**
 * 016 T005 — the Journal's date bar opens the book-style calendar, and a day's memories come
 * from the phone's own database rather than from the paged feed.
 *
 * Two changes a person can see, and this file is about both.
 *
 * 1. **FR-001.** Tapping the date used to open the platform's own white date picker
 *    (`CalendarPickerModal`). It now opens `CalendarSheet`, the book-style sheet T004 built.
 *    `CalendarPickerModal` itself is untouched and stays exported — `PersonJournalScreen` and
 *    `DateTimeField` still use it (FR-015, research R6) — so what is asserted here is narrow:
 *    *this* screen no longer renders it, and the barrel still offers it to the two screens that do.
 *
 * 2. **FR-004 and FR-010, which is the point of the task.** The Journal's feed is paged, 20 at a
 *    time (`useJournal`), so until now a day could only ever show the memories that page happened
 *    to hold: `allEntries.filter(sameDay)`. A journal of 100 memories therefore had 80 of them
 *    unreachable from the date bar, and the days they were on were not even arrow stops. The day
 *    now reads `getEntriesInRange(day, day, every precision, 'DESC')` and the arrows step over the
 *    calendar index, both of which read the whole journal.
 *
 * Five things this file is deliberately careful about.
 *
 * - **The feed really is paged, and the fixture really is beyond it.** Nothing here stands in for
 *   `useJournal`, `JournalService`, the repository or `DatabaseService`: the whole stack is the
 *   production code, over a real SQLite engine running production's schema (as
 *   `entryLocationSharing.journey.test.js` does, and for the same reason — a fake that returns
 *   what it was asked for would prove nothing about paging). So the first assertion of the main
 *   case is the real feed query returning 20 of 100 **without** the oldest day in it. If that
 *   assertion ever stops holding, the tests under it stop meaning what they say, and they fail
 *   rather than quietly becoming tautologies.
 *
 * - **A card action is driven through the card's own prop.** Pressing the heart inside the card is
 *   `JournalEntryCard`'s own business and is covered by its own tests; what only this screen can
 *   get wrong is *resolving which memory the id belongs to*. It used to look in `allEntries` —
 *   the loaded page — so on a day beyond the feed the handler returned before reaching the API and
 *   a like silently did nothing (analyze round 3, finding G1). That is one `return` away from
 *   coming back, so it has a test of its own.
 *
 * - **The two queries are compared against each other, not described.** Finding F3: the calendar
 *   shows the Journal's own card unchanged, so `getEntriesInRange` has to hand over the entry the
 *   feed's own query would hand over, field for field — which it only does because both map
 *   through `_mapEntryRow`. The case below reads one memory both ways and compares the whole
 *   object, and first checks the comparison is not vacuous by confirming the row's media really
 *   did need normalising on the way out.
 *
 * - **The card is a probe**, drawing nothing and found by its type, so the props the screen hands
 *   it can be read straight off it. That is how "the day view looks exactly as today" (FR-004)
 *   becomes an assertion rather than a hope: the whole set of props is pinned, so none of the four
 *   tasks after this one can quietly add, drop or rename one. The real card is mounted for real by
 *   `JournalScreen.capture.test.js`; mounting it here would be a slower way of testing somebody
 *   else's file.
 *
 * - **No date string is ever parsed as an instant.** Every day in the fixture is derived with
 *   `parseDateKey` (numeric parts, local) and `toDateKey`, so the whole file is stable in any
 *   zone — `scripts/test-tz.mjs` runs it in three.
 *
 * **The file has grown twice since, and the three parts read in order.** T005's cases above are
 * about a day; *a whole month (User Story 2)* is T006's; *a whole year (User Story 3)* is T007's.
 * Each has a journal of its own in the one database, because every case counts on its journal
 * holding exactly what it holds, and the three sets of cases are otherwise independent.
 */

// The first mount transforms this screen and everything React Native pulls in behind it, which
// on a CI runner comfortably exceeds jest's 5s default.
jest.setTimeout(30000);

// ---------------------------------------------------------------------------
// Native modules that cannot load under jest.
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// The local database: a real SQLite engine running production's own schema.
//
// `expo-sqlite` is a native module, so the connection is Node's SQLite instead. Everything above
// it is production code — the CREATE TABLEs, `DatabaseService`'s INSERT, its row mapping, and
// both of the queries this task is about. One database for the whole file: it is seeded once and
// every case below only reads.
// ---------------------------------------------------------------------------

jest.mock('../../database', () => {
  const { DatabaseSync } = require('node:sqlite');
  const { CREATE_TABLES, CREATE_INDEXES } = require('../../database/schema');
  const schema = require('../../database/schema');

  let db = null;

  const connection = {
    execAsync: async (sql) => db.exec(sql),
    runAsync: async (sql, params = []) => db.prepare(sql).run(...params),
    getFirstAsync: async (sql, params = []) => db.prepare(sql).get(...params) ?? null,
    getAllAsync: async (sql, params = []) => db.prepare(sql).all(...params),
    closeAsync: async () => db.close(),
  };

  return {
    ...schema,
    getDatabase: async () => connection,
    initializeDatabase: async () => {
      if (!db) {
        db = new DatabaseSync(':memory:');
        for (const create of Object.values(CREATE_TABLES)) db.exec(create);
        for (const index of CREATE_INDEXES) db.exec(index);
      }
      return connection;
    },
    clearDatabase: async () => {},
    closeDatabase: async () => {},
    getDatabaseStats: async () => ({}),
  };
});

// ---------------------------------------------------------------------------
// The screen's surroundings. The journal stack itself is left real.
// ---------------------------------------------------------------------------

/**
 * The two APIs a card action reaches. Watched rather than replaced with the real client: "the
 * call reaches the API" (finding G1) is a statement about these being called at all.
 */
jest.mock('../../api', () => ({
  ReactionsApi: { likeEntry: jest.fn(async () => ({})), unlikeEntry: jest.fn(async () => ({})) },
  CommentsApi: { addComment: jest.fn(async () => ({})) },
}));

jest.mock('../../api/ApiClient', () => ({
  ApiClient: {
    post: jest.fn(async () => ({})),
    patch: jest.fn(async () => ({})),
    get: jest.fn(async () => ({})),
    delete: jest.fn(async () => ({})),
  },
}));

jest.mock('../../sync/NetworkMonitor', () => ({
  NetworkMonitor: { isOnline: jest.fn(() => true), addListener: jest.fn(() => () => {}) },
}));

jest.mock('../../sync/SyncEngine', () => ({
  SyncEngine: { addListener: jest.fn(() => () => {}), syncNow: jest.fn(async () => ({})) },
  SyncEvent: { SYNC_COMPLETED: 'sync_completed' },
}));

jest.mock('../../services/SettingsService', () => {
  const service = {
    getOrCreateDefaultJournal: jest.fn(async () => 'journal-calendar'),
    getDefaultJournalId: jest.fn(async () => 'journal-calendar'),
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

jest.mock('../../services/FileService', () => ({
  FileService: {
    persist: jest.fn(async (uri) => uri),
    isPersisted: jest.fn(() => true),
    savePhoto: jest.fn(async (uri) => ({ localPath: uri })),
  },
  MediaType: { IMAGE: 'image', VIDEO: 'video', AUDIO: 'audio' },
}));

jest.mock('../../context', () => ({
  useRealtime: () => ({ isConnected: true, unreadNotificationCount: 0, notifications: [] }),
  useSync: () => ({ pendingCount: 0, failedCount: 0, isSyncing: false, isOnline: true }),
  SyncState: { IDLE: 'idle' },
}));

jest.mock('../../context/AuthContext', () => ({
  __esModule: true,
  useAuth: () => ({ user: { id: 'user-1', name: 'Sam' }, isAuthenticated: true }),
}));

/**
 * The realtime feed, as one live object for the whole file so a case can turn the
 * **"N new entries — tap to refresh"** banner on.
 *
 * That banner's press is `handleRefresh`, the very handler pull-to-refresh uses, and T008 makes
 * it re-read the day and the index as well as the paged feed (research R5, F1). `clearNewEntries`
 * is a real function here because `handleRefresh` calls it first: with the `{}` this used to be,
 * the first pull-to-refresh in the suite would have thrown rather than refreshed.
 */
jest.mock('../../hooks/useJournalRealtime', () => {
  const state = {
    hasNewEntries: false,
    newEntryCount: 0,
    clearNewEntries: jest.fn(),
    isConnected: true,
  };
  return { useJournalRealtime: () => state, __realtime: state };
});

/**
 * `useFocusEffect` runs, and **blur and focus are two separate moments.**
 *
 * It was a `jest.fn()` that swallowed what it was given, which no case up to T007 needed. T008
 * does: the Journal records what the journal held at the moment it was left and compares it when
 * it comes back, so a memory has to be able to be saved *in between* — which the `__refocus()`
 * helper the other screens' suites use (blur and focus in one call) cannot express.
 *
 * The effect runs on mount, as React Navigation runs it on focus. `__blur()` runs each mounted
 * effect's latest cleanup and leaves it blurred; `__focus()` runs the effect again and keeps the
 * new cleanup for the unmount. Running them in that order with the test's own work in between is
 * the journey this file could not otherwise reach: leave the Journal, save a memory on the
 * capture screen, come back.
 */
jest.mock('@react-navigation/native', () => {
  const React = require('react');
  /** The cleanup each mounted focus effect last returned, by effect. Null while blurred. */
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

jest.mock('../../services/LocationService', () => ({
  __esModule: true,
  default: {
    checkPermissions: jest.fn(async () => ({ foreground: 'granted' })),
    getCurrentLocation: jest.fn(async () => ({ latitude: 48.8809, longitude: 2.3553 })),
    reverseGeocode: jest.fn(async () => ({ formattedAddress: 'Gare du Nord' })),
    extractLocationFromExif: jest.fn(() => null),
  },
}));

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

/**
 * A probe in the card's place, which records every prop the screen hands it.
 *
 * `isOwnMemory` comes out of the same module and is the card's own rule for whose memory a card
 * shows, so the mock has to carry it too. It answers truthfully for this file's one author.
 */
jest.mock('../../components/journal/JournalEntryCard', () => {
  const React = require('react');
  const { View } = require('react-native');
  /*
   * It draws nothing and carries no `testID`, and the cases below find it **by its type**.
   *
   * ⚠ Not by a `testID` on a host view, which is what this was first: React Native's own `View`
   * renders a nested host view of its own under some prop combinations, and that inner view
   * inherits the id — so every card was found twice, and `toEqual` on the ids read as a
   * duplicated memory. One composite instance per card is exactly one per card.
   */
  const Card = () => React.createElement(View, null);
  Card.displayName = 'JournalEntryCardProbe';
  return {
    __esModule: true,
    JournalEntryCard: Card,
    default: Card,
    isOwnMemory: (entry, userId) => !!userId && entry?.userId === userId,
  };
});

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Alert, FlatList, Image, SectionList, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import JournalScreen from '../JournalScreen';
import Avatar from '../../components/Avatar';
import { CalendarSheet } from '../../components/journal/CalendarSheet';
import { CalendarListHeading } from '../../components/journal/CalendarListHeading';
import { CalendarPickerModal, DateSwipeContainer } from '../../components/journal';
import { JournalEntryCard as CardProbe } from '../../components/journal/JournalEntryCard';
// Nothing on this screen opens the old composer any more, and its mount is kept deliberately
// (see `handleSaveEntry`'s comment). It is the one way a test can reach this screen's own save
// path, which is what the fix-round-1 case at the foot of this file needs.
import { JournalComposeModal as ComposeModal } from '../../components/journal/JournalComposeModal';
import { DatabaseService } from '../../services/DatabaseService';
// The real service, left real like the rest of the journal stack: `entryUpdated` and
// `entryDeleted` are what T008 listens for, and the only honest way to make one happen is to
// edit or delete a memory for real (`entryCreated` is never emitted — research R5).
import { JournalService } from '../../services/JournalService';
import { SyncEngine, SyncEvent } from '../../sync/SyncEngine';
import { SettingsService } from '../../services/SettingsService';
import { ReactionsApi } from '../../api';
import { parseDateKey, toDateKey } from '../../utils/journalDate';
import { buildIndex } from '../../utils/calendarModel';

// ---------------------------------------------------------------------------
// The journal on the phone: 100 memories, four months of them.
// ---------------------------------------------------------------------------

const JOURNAL = 'journal-calendar';

/** How many memories the feed asks for at a time. `useJournal`'s own `initialLimit`. */
const PAGE = 20;

/** `n` days from `key`. Numeric parts only, so the answer is the same in every zone. */
const shiftDay = (key, n) => {
  const day = parseDateKey(key);
  day.setDate(day.getDate() + n);
  return toDateKey(day);
};

/** How many months apart two days are, which is how many ◄ the sheet needs between them. */
const monthsBetween = (fromKey, toKey) =>
  (Number(fromKey.slice(0, 4)) - Number(toKey.slice(0, 4))) * 12
  + (Number(fromKey.slice(5, 7)) - Number(toKey.slice(5, 7)));

/** 98 consecutive days with one memory each, the last of them the newest in the journal. */
const DAYS = 98;
const NEWEST_DAY = '2026-10-31';
const OLDEST_DAY = shiftDay(NEWEST_DAY, -(DAYS - 1));

/**
 * A 1st inside that run which holds **two** memories: the day's own, and one known only to its
 * month, which the holding area stores on the 1st (FR-016). It is well beyond the loaded feed.
 */
const ROUGH_DAY = '2026-09-01';

/** A day holding *nothing but* a memory known only to its year — so it is no day at all. */
const YEAR_ONLY_DAY = '2026-01-01';

const dayEntryId = (key) => `day-${key}`;

/** A photograph as the server sends one, so the row's media really needs normalising (F3). */
const serverPhoto = () => [{
  type: 'photo',
  order: 0,
  media: [{ id: 'media-1', url: 'https://cdn/original.jpg', thumbnailUrl: 'https://cdn/thumb.jpg' }],
}];

const note = (words) => [{ type: 'text', content: words, order: 0 }];

async function store({
  localId,
  date,
  datePrecision = 'day',
  createdAt,
  contentBlocks,
  // Whose memory it is. The reader's unless a case says otherwise — T008's save detection turns
  // on this field, because a friend's memory arriving in a sync must not be taken for a save.
  userId = 'user-1',
}) {
  await DatabaseService.insertEntry({
    localId,
    serverId: `server-${localId}`,
    journalId: JOURNAL,
    userId,
    date,
    datePrecision,
    createdAt,
    contentBlocks,
    visibility: 'private',
  });
}

/**
 * One hundred memories: 98 day-dated, one per day; one known only to its month, on a 1st that
 * already has a day-dated memory of its own; and one known only to its year, on a day nothing
 * else is on.
 *
 * `createdAt` ascends with the day, so "newest first" within a day is a definite order: on
 * `ROUGH_DAY` the day-dated memory was created after the month-dated one and so comes first.
 */
async function seed() {
  for (let i = 0; i < DAYS; i += 1) {
    const day = shiftDay(OLDEST_DAY, i);
    await store({
      localId: dayEntryId(day),
      date: day,
      createdAt: 1_000_000 + i,
      // The newest memory is a photograph with nothing said about it, which is what puts
      // something in the "No story yet" worklist.
      contentBlocks: day === NEWEST_DAY ? serverPhoto() : note(`a memory of ${day}`),
    });
  }

  await store({
    localId: 'rough-month',
    date: ROUGH_DAY,
    datePrecision: 'month',
    createdAt: 900_000,
    contentBlocks: serverPhoto(),
  });

  await store({
    localId: 'rough-year',
    date: YEAR_ONLY_DAY,
    datePrecision: 'year',
    createdAt: 800_000,
    contentBlocks: note('sometime in 2026'),
  });
}

// ---------------------------------------------------------------------------
// A second journal, for User Story 2: a few months, scattered.
//
// Its own journal rather than more rows in the one above, because every case up to here counts
// on that journal holding exactly 100 memories across 98 consecutive days — adding a March to
// it would quietly rewrite the index counts three of those cases assert. One database still,
// seeded once; `getOrCreateDefaultJournal` is what decides which journal a mount reads.
// ---------------------------------------------------------------------------

const MONTHS = 'journal-months';

/** The newest day in it, so a mount lands here and the sheet opens on June 2026. */
const MONTHS_NEWEST_DAY = '2026-06-10';

/** March 2026 as the sheet reports it, and as the date bar names it. */
const MARCH_PICKED = { kind: 'month', year: 2026, month: 3 };
const MARCH_LABEL = 'March 2026';

/** The read a picked March makes: the whole month, day and month precision, calendar order. */
const MARCH_READ = [MONTHS, '2026-03-01', '2026-03-31', ['day', 'month'], 'ASC'];

/**
 * Eight memories, chosen so that each of User Story 2's three scenarios is a real question.
 *
 * - **March 2026** holds the scenario's own four: the 3rd, the 14th and two on the 22nd.
 * - **January and June 2026** are the months either side of it *with* memories, and April and
 *   May hold nothing — so ► stopping at June rather than stepping onto April is an assertion
 *   rather than a coincidence.
 * - **July 2024** holds one day-dated memory and one dated only "July 2024". The rough one was
 *   created **first** and is stored on the 1st, so plain date-then-created order would put it at
 *   the top of the month; FR-005 puts it last, under its own label, and that is scenario 3.
 * - **One memory known only to its year**, which the holding area stores on 1 January. It belongs
 *   to 2026 and not to January (FR-011, FR-016), so a picked January must leave it out — which is
 *   what makes the month read's precision list a behaviour and not just an argument.
 */
const MONTHS_MEMORIES = [
  { localId: 'jul24-month', date: '2024-07-01', datePrecision: 'month', createdAt: 1000000 },
  { localId: 'jul24-19', date: '2024-07-19', createdAt: 1000100 },
  { localId: 'y2026', date: '2026-01-01', datePrecision: 'year', createdAt: 1800000 },
  { localId: 'jan-05', date: '2026-01-05', createdAt: 1900000 },
  { localId: 'mar-03', date: '2026-03-03', createdAt: 2000000 },
  { localId: 'mar-14', date: '2026-03-14', createdAt: 2000100 },
  { localId: 'mar-22-a', date: '2026-03-22', createdAt: 2000200 },
  { localId: 'mar-22-b', date: '2026-03-22', createdAt: 2000300 },
  // A photograph with nothing said about it, which is what puts something in the "No story yet"
  // worklist — and the only reason that chip is on screen at all in this journal.
  { localId: 'jun-10', date: '2026-06-10', createdAt: 2100000, contentBlocks: serverPhoto() },
];

// ---------------------------------------------------------------------------
// A third journal, for User Story 3: whole years.
//
// Its own journal again, and for the same reason the months one is: every case above counts on
// `journal-months` holding exactly what it holds — April and May empty, June the newest month —
// and a year needs nine months in one of them, which would rewrite all of it. One database still.
// ---------------------------------------------------------------------------

const YEARS = 'journal-years';

/** The newest day in it, so a mount lands here and the sheet opens on September 2026. */
const YEARS_NEWEST_DAY = '2026-09-15';

/** 2026 as the sheet reports it, and as the date bar names it. */
const Y2026_PICKED = { kind: 'year', year: 2026 };
const Y2026_LABEL = '2026';

/**
 * The read a picked 2026 makes: the whole civil year, **every** precision, calendar order.
 *
 * All three, unlike a month's two: a memory known only to its year is stored on 1 January and
 * belongs to the year (FR-011, FR-016), so a year is the one period that must ask for it — and
 * `buildRows` puts it under "2026, month not known" rather than in January (FR-006).
 */
const YEAR_2026_READ = [YEARS, '2026-01-01', '2026-12-31', ['day', 'month', 'year'], 'ASC'];

/**
 * Fourteen memories across four years, chosen so each of User Story 3's scenarios is a real
 * question rather than a restatement.
 *
 * - **2026** holds memories in exactly **nine** months — October, November and December hold
 *   none — so "exactly those nine headings" (scenario 1) is an assertion and not a count of
 *   twelve. February holds **two**, so an opened month is more than one row; April holds nothing
 *   but a memory dated only "April 2026", which is the one case where the grey sub-heading reads
 *   the same words as the pinned heading above it (FR-005, settled in T004's review).
 * - **2019** holds one day-dated memory and one dated only "2019", which is scenario 3: a final
 *   "2019, month not known" heading, after a month heading rather than instead of one.
 * - **2022** is the one year between them with memories, so ◄ ► skipping 2020, 2021 and 2023–25
 *   is a behaviour rather than a coincidence (FR-007, FR-008).
 * - **2016** holds *nothing but* a memory dated only "2016", so its "month not known" heading is
 *   the only heading it has — and therefore the first one, which is the one FR-006 opens (fix
 *   round 1, C). It is also the oldest year here, which is where ◄ stops.
 */
const YEARS_MEMORIES = [
  { localId: 'y16-rough', date: '2016-01-01', datePrecision: 'year', createdAt: 900_000 },
  { localId: 'y19-rough', date: '2019-01-01', datePrecision: 'year', createdAt: 1_000_000 },
  { localId: 'y19-05-20', date: '2019-05-20', createdAt: 1_100_000 },
  { localId: 'y22-08-09', date: '2022-08-09', createdAt: 1_200_000 },
  { localId: 'y26-01-05', date: '2026-01-05', createdAt: 1_300_000 },
  { localId: 'y26-02-07', date: '2026-02-07', createdAt: 1_310_000 },
  { localId: 'y26-02-18', date: '2026-02-18', createdAt: 1_320_000 },
  { localId: 'y26-03-09', date: '2026-03-09', createdAt: 1_330_000 },
  { localId: 'y26-04-rough', date: '2026-04-01', datePrecision: 'month', createdAt: 1_340_000 },
  { localId: 'y26-05-11', date: '2026-05-11', createdAt: 1_350_000 },
  { localId: 'y26-06-02', date: '2026-06-02', createdAt: 1_360_000 },
  { localId: 'y26-07-23', date: '2026-07-23', createdAt: 1_370_000 },
  { localId: 'y26-08-30', date: '2026-08-30', createdAt: 1_380_000 },
  { localId: 'y26-09-15', date: YEARS_NEWEST_DAY, createdAt: 1_390_000 },
];

async function seedYears() {
  for (const memory of YEARS_MEMORIES) {
    // eslint-disable-next-line no-await-in-loop
    await DatabaseService.insertEntry({
      serverId: `server-${memory.localId}`,
      journalId: YEARS,
      userId: 'user-1',
      datePrecision: 'day',
      contentBlocks: note(`a memory of ${memory.date}`),
      visibility: 'private',
      ...memory,
    });
  }
}

async function seedMonths() {
  for (const memory of MONTHS_MEMORIES) {
    // eslint-disable-next-line no-await-in-loop
    await DatabaseService.insertEntry({
      serverId: `server-${memory.localId}`,
      journalId: MONTHS,
      userId: 'user-1',
      datePrecision: 'day',
      contentBlocks: note(`a memory of ${memory.date}`),
      visibility: 'private',
      ...memory,
    });
  }
}

// ---------------------------------------------------------------------------
// Harness
// ---------------------------------------------------------------------------

const mounted = [];

/** Every pending read resolved and every resulting render committed. */
const settle = async () => {
  for (let i = 0; i < 6; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await act(async () => {});
  }
};

async function render() {
  let tree;
  await act(async () => {
    tree = create(<JournalScreen navigation={{ navigate: jest.fn(), goBack: jest.fn() }} />);
  });
  mounted.push(tree);
  await settle();
  return tree;
}

/** The control carrying this `testID` — the sheet's tiles and arrows are all named. */
const control = (tree, testID) =>
  tree.root.findAllByType(TouchableOpacity).find((node) => node.props.testID === testID);

const tap = async (tree, testID) => {
  const node = control(tree, testID);
  if (!node) throw new Error(`no control with testID "${testID}"`);
  if (node.props.disabled) throw new Error(`"${testID}" is faded and cannot be tapped`);
  await act(async () => {
    node.props.onPress();
  });
  await settle();
};

const dayTileId = (key) => `calendar-day-${key}`;

/** Every string a node renders, flattened — children may be an array of fragments. */
const textsIn = (node) =>
  node.findAllByType(Text).flatMap((t) => {
    const children = Array.isArray(t.props.children) ? t.props.children.flat(3) : [t.props.children];
    return children.filter((c) => typeof c === 'string');
  });

/** The date bar's own label, as `DateSelector` formats it. */
const dateLabel = (key) =>
  parseDateKey(key).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

/** The day the date bar currently names. */
const barShows = (tree, key) =>
  tree.root.findAllByType(TouchableOpacity).some((node) => textsIn(node).includes(dateLabel(key)));

/**
 * Tap the date bar itself — the one control FR-001 is about — found by what it says.
 *
 * By its words rather than by a `testID`, because in month mode (T006) the bar does not name a
 * day at all: it names the period, "March 2026" (FR-007). One helper for both, so a test about a
 * month taps the same control a test about a day taps.
 */
const tapBarSaying = async (tree, words) => {
  const node = tree.root
    .findAllByType(TouchableOpacity)
    .filter((candidate) => textsIn(candidate).includes(words))
    .pop();
  if (!node) throw new Error(`the date bar does not say "${words}"`);
  await act(async () => {
    node.props.onPress();
  });
  await settle();
};

const tapDateBar = (tree, key) => tapBarSaying(tree, dateLabel(key));

/**
 * The date bar's ◄ or ►, by the name the bar gives it — and asserted to be the only control of
 * that name on screen, so pressing it cannot be pressing something else.
 *
 * ⚠ **It used to be found by the chevron inside it** ("the one button on screen with a
 * `chevron-forward`"), which was true until a year list existed: every *closed* month heading
 * draws a forward chevron of its own (T006's `CalendarListHeading`), so a year puts several on
 * screen and the old helper threw on its own length assertion before pressing anything. A month
 * list draws no month headings at all, which is why it was safe up to T007. The heading's chevron
 * is right and is left alone; the date bar's arrows are named instead.
 */
const tapDateArrow = async (tree, direction) => {
  const testID = direction === 1 ? 'date-bar-next' : 'date-bar-previous';
  const buttons = tree.root
    .findAllByType(TouchableOpacity)
    .filter((node) => node.props.testID === testID);
  expect(buttons).toHaveLength(1);
  await act(async () => {
    buttons[0].props.onPress();
  });
  await settle();
};

const SwipeContainer = DateSwipeContainer.type ?? DateSwipeContainer;
const swipe = (tree) => tree.root.findByType(SwipeContainer);

/**
 * The platform's own picker, as `findByType` needs it.
 *
 * ⚠ `CalendarPickerModal` is wrapped in `memo`, and React gives a simple memo component's fiber
 * the **inner** function as its type. Handed the wrapper, `findByType` finds nothing — which for
 * an assertion that the picker is *gone* is a pass for the wrong reason, and was one here until
 * the deprecation warning the real picker logs gave it away.
 */
const PlatformPicker = CalendarPickerModal.type ?? CalendarPickerModal;

/** Every card the screen has drawn, in order. */
const cards = (tree) => tree.root.findAllByType(CardProbe);

/** The memories on screen, in the order their cards are drawn. */
const cardIds = (tree) => cards(tree).map((card) => card.props.entry.localId);

/** The props the screen handed one memory's card. */
const cardProps = (tree, localId) =>
  cards(tree).find((card) => card.props.entry.localId === localId).props;

/**
 * One memory's card as a thing two renders can be compared by (SC-002).
 *
 * Every prop, with the handlers reduced to the fact that they are handlers: `onReact` and the
 * rest are new closures on every render, so comparing them by identity would fail between two
 * renders of the *same* day and prove nothing. Everything that decides what a card **draws** —
 * the entry, its author, whose memory it is, whether it is on screen, the unsaved-edit flag, the
 * colour — is compared by value, which is what "zero differences" means here (SC-002).
 */
const cardShape = (props) =>
  Object.fromEntries(
    Object.entries(props)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([name, value]) => [name, typeof value === 'function' ? '[a handler]' : value]),
  );

/** The one list the Journal draws — in a day, a month or a year (research R8: never two). */
const list = (tree) => tree.root.findByType(FlatList);

/** The headings on screen, in order. Empty in a day, which is FR-005's rule. */
const headingLabels = (tree) =>
  tree.root.findAllByType(CalendarListHeading).map((heading) => heading.props.label);

/**
 * What a person reads down the list, a row at a time: `heading:<label>` or `card:<localId>`.
 *
 * Taken off the rendered tree in document order rather than off the list's `data`, so it says
 * what was really drawn and in what order — which is the whole of User Story 2's first scenario
 * ("four cards show under three day labels, in date order").
 */
const rowsOnScreen = (tree) =>
  tree.root
    .findAll((node) => node.type === CalendarListHeading || node.type === CardProbe)
    .map((node) => (node.type === CardProbe
      ? `card:${node.props.entry.localId}`
      : `heading:${node.props.label}`));

/**
 * What a person reads down the **whole** list, a row at a time — off the list's own rows rather
 * than off the rendered tree, in the same `heading:<label>` / `card:<localId>` vocabulary.
 *
 * ⚠ **`rowsOnScreen` cannot answer for a long list.** `FlatList` draws ten rows to begin with
 * (`initialNumToRender`) and the rest as they are scrolled to, so a year of nine month headings
 * has rows the tree does not hold yet. They are rows of the one list all the same. Where both
 * answers fit, the cases below use `rowsOnScreen`, because it is the one that says what was
 * really drawn, in the order it was drawn.
 *
 * Only meaningful for a month or a year: a day's `data` is its entries, not rows.
 */
const rowsInList = (tree) =>
  list(tree).props.data.map((row) => (row.kind === 'entry'
    ? `card:${row.key}`
    : `heading:${row.label}`));

/** The month headings the whole year list holds, by label — the nine, not the eight drawn. */
const monthHeadingLabels = (tree) =>
  list(tree).props.data.filter((row) => row.kind === 'monthHeading').map((row) => row.label);

/** Every month heading a year list has **drawn**, in order. A day list and a month list have none. */
const monthHeadings = (tree) =>
  tree.root
    .findAllByType(CalendarListHeading)
    .filter((heading) => heading.props.kind === 'monthHeading');

/**
 * Open or close a month of a year, the way a person does: by pressing the heading itself.
 *
 * Through the heading's own control rather than its `onPress` prop, so a heading the screen
 * forgot to make openable (T006 draws it as a plain view when nothing is listening) fails here
 * rather than passing on a prop nobody can reach.
 */
const tapHeading = async (tree, label) => {
  const heading = monthHeadings(tree).find((node) => node.props.label === label);
  if (!heading) throw new Error(`no month heading says "${label}"`);
  const controls = heading.findAllByType(TouchableOpacity);
  if (controls.length !== 1) throw new Error(`the heading "${label}" cannot be opened or closed`);
  await act(async () => {
    controls[0].props.onPress();
  });
  await settle();
};

/**
 * Which way each month heading's chevron points — down for an open month, forward for a closed
 * one, which is what somebody looking at the list can actually see.
 */
const headingChevrons = (tree) =>
  monthHeadings(tree).map((heading) => [
    heading.props.label,
    heading.findAllByType(Ionicons).map((icon) => icon.props.name).join(),
  ]);

/**
 * React Native reporting a pinned heading's height, as it does on layout.
 *
 * The screen cannot know it any other way — `react-test-renderer` lays nothing out, and on a real
 * phone the height depends on the text size somebody has chosen — so this is the one input to
 * FR-017's year adjustment, and the cases below hand over two different heights to prove the
 * screen uses the measurement rather than a constant that happens to match.
 *
 * It calls the screen's own callback, which is the screen→heading seam. That the heading really
 * puts it on the view React Native measures is the heading's own business, and
 * `CalendarListHeading.test.js` asserts it there.
 */
const measureHeading = async (tree, label, height) => {
  const heading = monthHeadings(tree).find((node) => node.props.label === label);
  if (!heading) throw new Error(`no month heading says "${label}"`);
  if (typeof heading.props.onLayout !== 'function') {
    throw new Error(`the heading "${label}" is never measured`);
  }
  await act(async () => {
    heading.props.onLayout({ nativeEvent: { layout: { height, width: 390, x: 0, y: 0 } } });
  });
  await settle();
};

const sheet = (tree) => tree.root.findByType(CalendarSheet);

/**
 * The person leaving the Journal — for the capture screen, say — and coming back to it.
 *
 * Two moments, not one, because everything T008 does about a saved memory happens between them:
 * the Journal records what the journal held as it is left, and compares it as it comes back
 * (research R5). Whatever a case does in between is what the person did while they were away.
 */
const leaveJournal = async () => {
  await act(async () => {
    require('@react-navigation/native').__blur();
  });
  await settle();
};

const returnToJournal = async () => {
  await act(async () => {
    require('@react-navigation/native').__focus();
  });
  await settle();
};

/** The "No story yet · N" chip, which is on screen only while there is something in it. */
const storyChip = (tree) => tree.root
  .findAllByType(TouchableOpacity)
  .find((node) => textsIn(node).some((said) => said.startsWith('No story yet')));

/** Whether the chip is lit — what a person sees, through the state the chip announces. */
const chipIsOn = (tree) => {
  const chip = storyChip(tree);
  // The chip is only drawn while there is something in the worklist, so a case that has emptied
  // it (or picked a journal with nothing in it) should read that rather than a `TypeError`.
  if (!chip) throw new Error('the "No story yet" chip is not on screen');
  return chip.props.accessibilityState.selected;
};

const tapChip = async (tree) => {
  const chip = storyChip(tree);
  if (!chip) throw new Error('the "No story yet" chip is not on screen');
  await act(async () => {
    chip.props.onPress();
  });
  await settle();
};

/** The list pulled down — `RefreshControl`'s own `onRefresh`, which is the screen's handler. */
const pullToRefresh = async (tree) => {
  await act(async () => {
    await list(tree).props.refreshControl.props.onRefresh();
  });
  await settle();
};

/**
 * A `created_at` unambiguously **after** the blur that has just happened.
 *
 * The clock is read in whole milliseconds and a test does its work inside one, so "now" would
 * leave "after the moment the Journal was left" a coin toss. A second later is what a memory
 * really saved on the capture screen looks like, and it is the same side of the comparison.
 */
const momentsLater = () => Date.now() + 1000;

/**
 * The screen records a line of its own on each read it could not make. Deliberate, and kept —
 * but it belongs in a production console, not in this suite's output. Restored by `afterEach`.
 */
const silenceWarnings = () => jest.spyOn(console, 'warn').mockImplementation(() => {});

let rangeReads;
let indexReads;

beforeAll(async () => {
  // `useJournal`, `JournalService` and this screen all narrate what they are doing. Kept out of
  // this suite's output, where a real warning is what a reader should notice.
  jest.spyOn(console, 'log').mockImplementation(() => {});
  await seed();
  await seedMonths();
  await seedYears();
});

afterAll(() => {
  console.log.mockRestore();
});

beforeEach(() => {
  // Called through, not replaced: the day and the index really are read from the database, and
  // the spies are only how "it is read again" becomes an assertion.
  rangeReads = jest.spyOn(DatabaseService, 'getEntriesInRange');
  indexReads = jest.spyOn(DatabaseService, 'getCalendarIndexRows');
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
  // The spies (the range read, `Alert`, the consoles) and then the module factories' own
  // `jest.fn()`s, which `restoreAllMocks` does not touch — a like counted in one case must not
  // still be counted in the next.
  jest.restoreAllMocks();
  jest.clearAllMocks();
  jest.spyOn(console, 'log').mockImplementation(() => {});

  /*
   * ⚠ **Which journal a mount reads, put back by hand — because nothing else puts it back.**
   *
   * `jest.spyOn` over a property that is **already** a `jest.fn` (as every method of the
   * `SettingsService` factory above is) hands back that same mock and registers nothing to
   * restore. So `restoreAllMocks` has nothing to undo, `clearAllMocks` clears the calls but
   * keeps the implementation, and a `mockResolvedValue` set inside one `describe` outlives its
   * own block — the months and years blocks each set one. Nothing ran after those blocks until
   * T008's cases did, which is why this had never shown; a test that ran next would have read
   * the wrong journal and failed in a way that pointed nowhere near the cause.
   *
   * Set here rather than guarded in each block, so the trap is disarmed for whatever is appended
   * to this file next (fix round 1, finding C). A block that wants another journal still says so
   * in its own `beforeEach`, which runs after this.
   */
  SettingsService.getOrCreateDefaultJournal.mockResolvedValue(JOURNAL);
  SettingsService.getDefaultJournalId.mockResolvedValue(JOURNAL);
});

// ---------------------------------------------------------------------------
// The fixture itself, stated once so nothing below is a tautology.
// ---------------------------------------------------------------------------

describe('the journal this screen is reading', () => {
  it('holds 100 memories, and the feed can only hand over 20 of them', async () => {
    const all = await DatabaseService.getEntriesByJournalId(JOURNAL, {
      limit: 500,
      orderBy: 'date',
      order: 'DESC',
    });
    expect(all).toHaveLength(100);

    // The page the screen's own feed loads, through the very query `useJournal` drives.
    const page = await DatabaseService.getEntriesByJournalId(JOURNAL, {
      limit: PAGE,
      offset: 0,
      orderBy: 'date',
      order: 'DESC',
    });
    expect(page).toHaveLength(PAGE);

    const loaded = page.map((entry) => entry.localId);
    expect(loaded).toContain(dayEntryId(NEWEST_DAY));
    // The three days every case below depends on being out of reach of the feed.
    expect(loaded).not.toContain(dayEntryId(OLDEST_DAY));
    expect(loaded).not.toContain(dayEntryId(ROUGH_DAY));
    expect(loaded).not.toContain('rough-month');
  });

  it('runs from July to October, so the oldest day is three months back', () => {
    expect(OLDEST_DAY).toBe('2026-07-26');
    expect(monthsBetween(NEWEST_DAY, OLDEST_DAY)).toBe(3);
    expect(ROUGH_DAY > OLDEST_DAY && ROUGH_DAY < NEWEST_DAY).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 055 T013, User Story 3 item 5: the signed-in person's own avatar is initials, never a
// stranger's face. This fixture's user ('Sam') has no avatarUrl, so the header must fall back
// to Avatar's initials rather than to the old randomuser.me default.
// ---------------------------------------------------------------------------

// `Avatar` is a plain `memo(...)` component, so (as `PlatformPicker` above notes for the same
// reason) its fiber's `type` is the inner render function, not this wrapper object.
const AvatarType = Avatar.type ?? Avatar;

describe("the signed-in person's own avatar (055 T013)", () => {
  it('draws the header avatar with components/Avatar, with no photo to show', async () => {
    const tree = await render();

    const headerAvatar = tree.root.findAllByType(AvatarType).find((node) => node.props.name === 'Sam');
    expect(headerAvatar).toBeDefined();
    expect(headerAvatar.props.src).toBeFalsy();

    // The stranger photograph this task removes must never appear anywhere on screen.
    const uris = tree.root.findAllByType(Image).map((img) => img.props.source?.uri).filter(Boolean);
    expect(uris.some((uri) => uri.includes('randomuser.me'))).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// FR-001: the date bar opens the book calendar, and not the platform's picker.
// ---------------------------------------------------------------------------

describe('the date bar opens the book-style calendar (FR-001)', () => {
  it('opens CalendarSheet, closed until it is tapped', async () => {
    const tree = await render();

    expect(sheet(tree).props.visible).toBe(false);

    await tapDateBar(tree, NEWEST_DAY);

    expect(sheet(tree).props.visible).toBe(true);
    // The sheet is drawn, not merely handed a flag: its own grid is on screen.
    expect(control(tree, dayTileId(NEWEST_DAY))).toBeDefined();
  });

  it('never opens with no index, so no calendar is ever wholly faded', async () => {
    const tree = await render();
    await tapDateBar(tree, NEWEST_DAY);

    const open = sheet(tree);
    expect(open.props.visible).toBe(true);
    expect(open.props.index).not.toBeNull();
    expect(open.props.index.days.size).toBeGreaterThan(0);
  });

  it('refuses to open, and says so, when the calendar cannot be read at all', async () => {
    silenceWarnings();
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest
      .spyOn(DatabaseService, 'getCalendarIndexRows')
      .mockRejectedValue(new Error('the database is unreadable'));

    const tree = await render();
    // **Today**, not the newest day of the journal: since T008 the day the Journal lands on comes
    // from the calendar index rather than from the paged feed, and here the index is exactly what
    // could not be read. That is the honest answer — the arrows have no stops either, and the
    // calendar is about to refuse to open — rather than a day chosen on the strength of a page
    // (`lands on the newest day from the index` is the other side of this).
    await tapDateBar(tree, toDateKey(new Date()));

    expect(sheet(tree).props.visible).toBe(false);
    expect(alert).toHaveBeenCalled();
    expect(String(alert.mock.calls[0][0])).toMatch(/calendar/i);
  });

  it('tells the sheet which day the Journal is on', async () => {
    const tree = await render();
    await tapDateBar(tree, NEWEST_DAY);

    expect(sheet(tree).props.picked).toEqual({ kind: 'day', date: NEWEST_DAY });
  });

  it('closes itself when a day is picked, and only then', async () => {
    const tree = await render();
    await tapDateBar(tree, NEWEST_DAY);

    // Browsing the calendar leaves the Journal exactly where it was.
    await tap(tree, 'calendar-view-month');
    expect(sheet(tree).props.visible).toBe(true);
    expect(barShows(tree, NEWEST_DAY)).toBe(true);

    await tap(tree, 'calendar-view-date');
    await tap(tree, dayTileId(shiftDay(NEWEST_DAY, -1)));

    expect(sheet(tree).props.visible).toBe(false);
    expect(barShows(tree, shiftDay(NEWEST_DAY, -1))).toBe(true);
  });

  it('closes on ✕ with nothing chosen', async () => {
    const tree = await render();
    await tapDateBar(tree, NEWEST_DAY);
    await tap(tree, 'calendar-sheet-close');

    expect(sheet(tree).props.visible).toBe(false);
    expect(barShows(tree, NEWEST_DAY)).toBe(true);
  });

  it('no longer mounts the platform picker here, and leaves it for the screens that use it', async () => {
    const tree = await render();

    expect(tree.root.findAllByType(PlatformPicker)).toHaveLength(0);
    // FR-015: `PersonJournalScreen` and `DateTimeField` still import it from here.
    expect(CalendarPickerModal).toBeDefined();
    expect(typeof PlatformPicker).toBe('function');
  });
});

// ---------------------------------------------------------------------------
// FR-004 / FR-010: the day comes from the phone, not from the loaded page.
// ---------------------------------------------------------------------------

describe('a day shows every memory the phone holds for it (FR-004, FR-010)', () => {
  it('picking the oldest day shows its memories, 80 pages beyond the feed', async () => {
    const tree = await render();
    await tapDateBar(tree, NEWEST_DAY);

    // Back to July, the sheet's own ◄ — three months, read off the fixture.
    for (let i = 0; i < monthsBetween(NEWEST_DAY, OLDEST_DAY); i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await tap(tree, 'calendar-prev');
    }

    // The tile is not faded: the index knows that day holds a memory, which the feed does not.
    await tap(tree, dayTileId(OLDEST_DAY));

    expect(barShows(tree, OLDEST_DAY)).toBe(true);
    expect(cardIds(tree)).toEqual([dayEntryId(OLDEST_DAY)]);
    expect(rangeReads).toHaveBeenCalledWith(JOURNAL, OLDEST_DAY, OLDEST_DAY, null, 'DESC');
  });

  it('◄ ► on the date bar step through days the feed has never loaded', async () => {
    const tree = await render();
    await tapDateBar(tree, NEWEST_DAY);
    for (let i = 0; i < monthsBetween(NEWEST_DAY, OLDEST_DAY); i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await tap(tree, 'calendar-prev');
    }
    await tap(tree, dayTileId(OLDEST_DAY));

    // There is nothing earlier with a day of its own, so ◄ stops here rather than wrapping.
    expect(swipe(tree).props.hasPrevious).toBe(false);
    expect(swipe(tree).props.hasNext).toBe(true);

    await tapDateArrow(tree, 1);
    expect(barShows(tree, shiftDay(OLDEST_DAY, 1))).toBe(true);
    expect(cardIds(tree)).toEqual([dayEntryId(shiftDay(OLDEST_DAY, 1))]);

    await tapDateArrow(tree, 1);
    expect(barShows(tree, shiftDay(OLDEST_DAY, 2))).toBe(true);
    expect(cardIds(tree)).toEqual([dayEntryId(shiftDay(OLDEST_DAY, 2))]);

    await tapDateArrow(tree, -1);
    expect(barShows(tree, shiftDay(OLDEST_DAY, 1))).toBe(true);
    expect(cardIds(tree)).toEqual([dayEntryId(shiftDay(OLDEST_DAY, 1))]);
  });

  it('keeps a memory known only to its month on the 1st, as today (FR-016)', async () => {
    const tree = await render();
    await tapDateBar(tree, NEWEST_DAY);
    for (let i = 0; i < monthsBetween(NEWEST_DAY, ROUGH_DAY); i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await tap(tree, 'calendar-prev');
    }
    await tap(tree, dayTileId(ROUGH_DAY));

    // Both of that 1st's memories, newest first: the day-dated one, then the month-dated one.
    expect(cardIds(tree)).toEqual([dayEntryId(ROUGH_DAY), 'rough-month']);
  });

  it('does not make a day out of a memory known only to its year (FR-016)', async () => {
    const tree = await render();
    await tapDateBar(tree, NEWEST_DAY);

    // January holds one memory, known only to its year. Its 1st is faded and inert, and the
    // date bar's ◄ does not stop there either — the oldest day is July's.
    for (let i = 0; i < monthsBetween(NEWEST_DAY, YEAR_ONLY_DAY); i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await tap(tree, 'calendar-prev');
    }
    expect(control(tree, dayTileId(YEAR_ONLY_DAY)).props.disabled).toBe(true);

    expect(sheet(tree).props.index.days.has(YEAR_ONLY_DAY)).toBe(false);
    expect(sheet(tree).props.index.years.get('2026')).toBe(100);
  });

  it('hands its cards exactly the props the day feed has always handed them (FR-004)', async () => {
    const tree = await render();

    expect(Object.keys(cardProps(tree, dayEntryId(NEWEST_DAY))).sort()).toEqual([
      'currentUserId',
      'entry',
      'hasUnfinishedEdit',
      'isVisible',
      'onAddResponse',
      'onChangeAudience',
      'onContinueEdit',
      'onEdit',
      'onGalleryPress',
      'onPhotoPress',
      'onReact',
      'onRequestScrollTo',
      'onReshare',
      'onVideoPress',
      'primaryColor',
      'user',
    ]);
  });

  it('keeps the "No story yet" worklist exactly as it is', async () => {
    const tree = await render();

    // On the oldest day, where the worklist's own memory is not.
    await tapDateBar(tree, NEWEST_DAY);
    for (let i = 0; i < monthsBetween(NEWEST_DAY, OLDEST_DAY); i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await tap(tree, 'calendar-prev');
    }
    await tap(tree, dayTileId(OLDEST_DAY));
    expect(cardIds(tree)).toEqual([dayEntryId(OLDEST_DAY)]);

    const chip = tree.root
      .findAllByType(TouchableOpacity)
      .find((node) => textsIn(node).some((s) => s.startsWith('No story yet')));
    expect(chip).toBeDefined();

    await act(async () => {
      chip.props.onPress();
    });
    await settle();

    // The worklist ignores the selected day, as it always has.
    expect(cardIds(tree)).toEqual([dayEntryId(NEWEST_DAY)]);
  });
});

// ---------------------------------------------------------------------------
// Finding G1: a card action on a day beyond the feed.
// ---------------------------------------------------------------------------

describe('a card action reaches the API on a day beyond the loaded feed (G1)', () => {
  /** The screen on `ROUGH_DAY`, two cards, neither of them in the loaded page. */
  const onRoughDay = async () => {
    const tree = await render();
    await tapDateBar(tree, NEWEST_DAY);
    for (let i = 0; i < monthsBetween(NEWEST_DAY, ROUGH_DAY); i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await tap(tree, 'calendar-prev');
    }
    await tap(tree, dayTileId(ROUGH_DAY));
    return tree;
  };

  it('a like on such a card is sent, and the day is read again afterwards', async () => {
    const tree = await onRoughDay();

    const card = cardProps(tree, 'rough-month');
    const before = rangeReads.mock.calls.length;
    const indexBefore = indexReads.mock.calls.length;

    await act(async () => {
      await card.onReact('rough-month', 'heart');
    });
    await settle();

    // It used to be resolved out of `allEntries` — the loaded page — and this memory is not in
    // it, so the handler returned and the like went nowhere at all.
    expect(ReactionsApi.likeEntry).toHaveBeenCalledWith('server-rough-month');
    // And the open day is read again, so the card is not left showing what it showed before.
    expect(rangeReads.mock.calls.length).toBeGreaterThan(before);
    expect(rangeReads).toHaveBeenLastCalledWith(JOURNAL, ROUGH_DAY, ROUGH_DAY, null, 'DESC');
    // The index with it. A like changes no day's count, so this half is insurance — but the
    // two are one function precisely so they cannot drift apart (fix round 1, A).
    expect(indexReads.mock.calls.length).toBeGreaterThan(indexBefore);
  });

  it('a reply on such a card is sent too', async () => {
    const { CommentsApi } = require('../../api');
    const tree = await onRoughDay();

    const card = cardProps(tree, dayEntryId(ROUGH_DAY));
    await act(async () => {
      await card.onAddResponse(dayEntryId(ROUGH_DAY), 'I remember this');
    });
    await settle();

    expect(CommentsApi.addComment).toHaveBeenCalledWith(
      `server-${dayEntryId(ROUGH_DAY)}`,
      'I remember this',
    );
  });
});

// ---------------------------------------------------------------------------
// Finding F3: the two queries hand over the same entry.
// ---------------------------------------------------------------------------

describe('a day read is the same entry the feed would hand over (F3)', () => {
  it('matches field for field, media normalisation included', async () => {
    const viaRange = await DatabaseService.getEntriesInRange(JOURNAL, ROUGH_DAY, ROUGH_DAY, null, 'DESC');
    expect(viaRange).toHaveLength(2);

    const viaFeed = await DatabaseService.getEntriesByJournalId(JOURNAL, {
      limit: 500,
      orderBy: 'date',
      order: 'DESC',
    });
    const byId = new Map(viaFeed.map((entry) => [entry.localId, entry]));

    viaRange.forEach((entry) => {
      expect(byId.get(entry.localId)).toBeDefined();
      expect(entry).toEqual(byId.get(entry.localId));
    });

    // The comparison is not vacuous: this row's media was stored as the server sends it and
    // came out normalised, which is the work `JournalRepository`'s own mapper does not do.
    const rough = viaRange.find((entry) => entry.localId === 'rough-month');
    expect(rough.contentBlocks[0].media[0]).toMatchObject({
      serverUrl: 'https://cdn/original.jpg',
      thumbnailUri: 'https://cdn/thumb.jpg',
    });
  });

  it('is built from the same rows the calendar counts', async () => {
    const index = buildIndex(await DatabaseService.getCalendarIndexRows(JOURNAL));

    expect(index.days.size).toBe(DAYS);
    expect(index.days.get(ROUGH_DAY)).toBe(1);
    expect(index.months.get('2026-09')).toBe(31);
    expect(index.roughMonths.get('2026-09')).toBe(1);
    expect(index.years.get('2026')).toBe(100);
  });
});

// ---------------------------------------------------------------------------
// Fix round 1. Four things the first draft of this task got wrong, and two
// gaps in what it covered.
// ---------------------------------------------------------------------------

describe('what the screen does when a read does not answer (fix round 1)', () => {
  /**
   * **B.** The day's memories and the feed's are two different queries — this one has its own
   * `substr`, its own precision clause — so this one can fail on its own while the rest of the
   * screen looks perfectly healthy. When it does, the screen must not answer the question it
   * failed to ask.
   *
   * It used to set the day to `[]` in the `catch`, and `[]` is "read, and there are none": the
   * empty state drew *"No entries yet"* and *"Start journaling your thoughts, photos, and
   * memories"* over a day holding memories. Telling somebody their day is empty is a claim about
   * their own data, and a failed read is no basis for it.
   */
  it('says nothing about a day it could not read, rather than that it is empty', async () => {
    silenceWarnings();
    jest
      .spyOn(DatabaseService, 'getEntriesInRange')
      .mockRejectedValue(new Error('the day is unreadable'));

    const tree = await render();

    expect(cardIds(tree)).toEqual([]);
    const said = textsIn(tree.root);
    expect(said).not.toContain('No entries yet');
    expect(said).not.toContain('Start journaling your thoughts, photos, and memories');
  });

  /**
   * **C.** `initializeJournal` is asynchronous, so there is a moment on arrival when there is no
   * journal to read a calendar of. That is not a failure and must not be reported as one: a tap
   * then used to raise "Could not open the calendar", where the picker this replaces simply
   * opened. The body of the screen is showing "Loading journal…" at that point, so the honest
   * answer is to do nothing at all.
   */
  it('does not call a journal that has not loaded yet a failure', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    // The journal never arrives, which is the first frame held still.
    jest.spyOn(SettingsService, 'getOrCreateDefaultJournal').mockResolvedValueOnce(null);

    const tree = await render();
    const label = tree.root
      .findAllByType(TouchableOpacity)
      .filter((node) => textsIn(node).some((s) => s === dateLabel(toDateKey(new Date()))))
      .pop();
    expect(label).toBeDefined();

    await act(async () => {
      label.props.onPress();
    });
    await settle();

    expect(alert).not.toHaveBeenCalled();
    expect(sheet(tree).props.visible).toBe(false);
  });
});

describe('an empty journal (fix round 1, D)', () => {
  /**
   * The spec's own edge case: *"the calendar opens with everything faded"*. It still **opens** —
   * `buildIndex([])` is an index, so `openCalendar` has one and the constraint it guards is met —
   * and every day in it is faded and inert, because there is nothing to pick.
   *
   * And this is the other half of the case above: a day that really has been read and really has
   * nothing does get "No entries yet". Without this, that case could pass on an empty state that
   * never renders at all.
   */
  it('opens the calendar anyway, with every day faded, and says the day is empty', async () => {
    jest.spyOn(SettingsService, 'getOrCreateDefaultJournal').mockResolvedValueOnce('journal-none');

    const tree = await render();
    const today = toDateKey(new Date());

    expect(cardIds(tree)).toEqual([]);
    expect(textsIn(tree.root)).toContain('No entries yet');
    expect(swipe(tree).props.hasNext).toBe(false);
    expect(swipe(tree).props.hasPrevious).toBe(false);

    await tapDateBar(tree, today);

    expect(sheet(tree).props.visible).toBe(true);
    expect(sheet(tree).props.index).not.toBeNull();
    expect(sheet(tree).props.index.days.size).toBe(0);

    const tiles = tree.root
      .findAllByType(TouchableOpacity)
      .filter((node) => String(node.props.testID).startsWith('calendar-day-'));
    expect(tiles.length).toBeGreaterThan(27);
    expect(tiles.every((tile) => tile.props.disabled)).toBe(true);
  });
});

describe('the far end of the journal (fix round 1, D)', () => {
  /** The oldest day stops ◄; this is the other end, which nothing covered. */
  it('stops ► on the newest day', async () => {
    const tree = await render();

    expect(barShows(tree, NEWEST_DAY)).toBe(true);
    expect(swipe(tree).props.hasNext).toBe(false);
    expect(swipe(tree).props.hasPrevious).toBe(true);

    // And ► really does nothing, rather than the container alone refusing it.
    await tapDateArrow(tree, 1);
    expect(barShows(tree, NEWEST_DAY)).toBe(true);
    expect(cardIds(tree)).toEqual([dayEntryId(NEWEST_DAY)]);
  });
});

describe("the date bar's arrows and period are named for a screen reader (T009, FR-014)", () => {
  /**
   * `DateSelector`'s ◄ ► carry a label naming where they go, and `accessibilityState.disabled`
   * reading the same `hasPreviousDate` / `hasNextDate` the swipe container already refuses the
   * gesture with (T007's own comment on those two) -- so the two cannot disagree about which end
   * of the journal is reached. `render()` lands on `NEWEST_DAY`, where ► has nowhere to go.
   */
  it('names the day each arrow would go to, and says ► has nowhere further to go', async () => {
    const tree = await render();

    expect(control(tree, 'date-bar-previous').props.accessibilityRole).toBe('button');
    expect(control(tree, 'date-bar-previous').props.accessibilityLabel).toBe('Previous day');
    expect(control(tree, 'date-bar-previous').props.accessibilityState).toEqual({ disabled: false });

    expect(control(tree, 'date-bar-next').props.accessibilityRole).toBe('button');
    expect(control(tree, 'date-bar-next').props.accessibilityLabel).toBe('Next day');
    expect(control(tree, 'date-bar-next').props.accessibilityState).toEqual({ disabled: true });
  });

  /** The other end of the journal, where it is ◄ that has nowhere further to go. */
  it('says the opposite at the other end of the journal', async () => {
    const tree = await render();
    await tapDateBar(tree, NEWEST_DAY);
    for (let i = 0; i < monthsBetween(NEWEST_DAY, OLDEST_DAY); i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await tap(tree, 'calendar-prev');
    }
    await tap(tree, dayTileId(OLDEST_DAY));

    expect(control(tree, 'date-bar-previous').props.accessibilityState).toEqual({ disabled: true });
    expect(control(tree, 'date-bar-next').props.accessibilityState).toEqual({ disabled: false });
  });

  /**
   * The bar's own period: one label for the two `Text`s it draws (FR-007's name and its count),
   * so a screen reader reads them as one thing. In day mode there is no count, and the label is
   * exactly the day the bar already shows.
   */
  it('names the period and its count as one label, in day mode too', async () => {
    const tree = await render();

    expect(control(tree, 'date-bar-period').props.accessibilityRole).toBe('button');
    expect(control(tree, 'date-bar-period').props.accessibilityLabel).toBe(dateLabel(NEWEST_DAY));
  });
});

describe('a memory saved onto a day that had none (fix round 1, A)', () => {
  /**
   * **A.** The day's memories and "which days hold memories" are two answers to one question,
   * and only the first was re-read after a save. So the memory appeared, and then its day was
   * not a stop for ◄ ► and its tile in the calendar was faded and untappable until the sheet
   * next happened to be opened. Before this feature the arrows read the live feed, so a brand
   * new day became a stop at once — that was a loss, and this is it covered.
   *
   * The save goes through the screen's own handler and the real service, so the memory really is
   * written to the database this screen reads. The row is removed again afterwards: every other
   * case in this file counts on the journal holding exactly 100 memories.
   */
  it('makes that day a stop for the arrows, without the calendar being reopened', async () => {
    const NEW_DAY = shiftDay(NEWEST_DAY, 3);
    const tree = await render();

    try {
      // Before: the newest day is the end of the journal, and the new day is not in the index.
      expect(swipe(tree).props.hasNext).toBe(false);
      await tapDateBar(tree, NEWEST_DAY);
      expect(sheet(tree).props.index.days.has(NEW_DAY)).toBe(false);
      await tap(tree, 'calendar-sheet-close');

      await act(async () => {
        await tree.root.findByType(ComposeModal).props.onSave({
          contentBlocks: [{ type: 'text', content: 'a memory of a brand new day', order: 0 }],
          visibility: 'private',
          locationSharing: 'private',
          date: NEW_DAY,
        });
      });
      await settle();

      // The save is confirmed on screen, which is `revealEntry`'s whole job.
      expect(barShows(tree, NEW_DAY)).toBe(true);
      expect(cardIds(tree)).toHaveLength(1);

      // And the new day is a real day of the journal: ◄ steps off it, and ► comes back to it.
      expect(swipe(tree).props.hasPrevious).toBe(true);
      await tapDateArrow(tree, -1);
      expect(barShows(tree, NEWEST_DAY)).toBe(true);
      expect(swipe(tree).props.hasNext).toBe(true);
      await tapDateArrow(tree, 1);
      expect(barShows(tree, NEW_DAY)).toBe(true);
    } finally {
      const db = await DatabaseService.getDb();
      await db.runAsync('DELETE FROM journal_entries WHERE date = ?', [NEW_DAY]);
    }
  });
});

// ---------------------------------------------------------------------------
// 016 T006 — User Story 2: a whole month.
//
// Picking a month used to close the sheet and do nothing at all. It now lists every memory of
// that month, under FR-005's small grey heading per day, drawn by the Journal's own card exactly
// as a day draws it — one flat `ViewportFlatList`, never a `SectionList` (research R8), because
// a card's map pin scrolls by row index and a section list has no `scrollToIndex`.
//
// Read against the second journal above, where the three acceptance scenarios are real
// questions rather than arrangements of the 98-day run the file opens with.
// ---------------------------------------------------------------------------

describe('a whole month (User Story 2)', () => {
  beforeEach(() => {
    // Every mount in this block reads the months journal. The one above is untouched.
    jest.spyOn(SettingsService, 'getOrCreateDefaultJournal').mockResolvedValue(MONTHS);
  });

  /** The Journal with March 2026 picked, by the route a person takes: date bar → Month → March. */
  const onMarch = async () => {
    const tree = await render();
    await tapDateBar(tree, MONTHS_NEWEST_DAY);
    await tap(tree, 'calendar-view-month');
    await tap(tree, 'calendar-month-tile-2026-03');
    return tree;
  };

  it('lands on the newest day of this journal, so the cases below start where they say', async () => {
    const tree = await render();

    expect(barShows(tree, MONTHS_NEWEST_DAY)).toBe(true);
    expect(cardIds(tree)).toEqual(['jun-10']);
    // A day has no headings at all: FR-005 puts them in month and year lists only.
    expect(headingLabels(tree)).toEqual([]);
  });

  it('shows four cards under three day labels, in date order (scenario 1, FR-005, SC-003)', async () => {
    const tree = await onMarch();

    expect(rowsOnScreen(tree)).toEqual([
      'heading:Tue 3 March',
      'card:mar-03',
      'heading:Sat 14 March',
      'card:mar-14',
      'heading:Sun 22 March',
      'card:mar-22-a',
      'card:mar-22-b',
    ]);
    // The whole month from the phone's own database, both precisions, oldest first — not a
    // filter over the page the feed happens to hold (FR-010, SC-003).
    expect(rangeReads).toHaveBeenCalledWith(...MARCH_READ);
  });

  it('keys an entry row by its memory and a heading row by its period (research R8)', async () => {
    const tree = await onMarch();
    const { data, keyExtractor } = list(tree).props;

    // An entry row keeps the key a day has always used — its `localId` — so `useViewableKeys`
    // and the `isVisible` it answers see exactly the keys they see today, and a card does not
    // lose track of whether it is on screen because it is being shown inside a month. A heading
    // is namespaced, because a period key and a memory's id share one list.
    expect(data.map((row, index) => keyExtractor(row, index))).toEqual([
      'heading:2026-03-03',
      'mar-03',
      'heading:2026-03-14',
      'mar-14',
      'heading:2026-03-22',
      'mar-22-a',
      'mar-22-b',
    ]);
  });

  it('leaves a memory known only to its year out of the month its 1st falls in (FR-016)', async () => {
    const tree = await render();
    await tapDateBar(tree, MONTHS_NEWEST_DAY);
    await tap(tree, 'calendar-view-month');
    await tap(tree, 'calendar-month-tile-2026-01');

    // The holding area stores a memory known only to 2026 on 1 January. It belongs to the year,
    // and January is not where somebody goes looking for it — the same answer the calendar's own
    // faded 1st gives, and the same one `buildRows` gives.
    expect(rowsOnScreen(tree)).toEqual(['heading:Mon 5 January', 'card:jan-05']);
    expect(textsIn(tree.root)).toContain('1 memory');
  });

  it('draws them in one flat list, and never a section list (research R8)', async () => {
    const tree = await onMarch();

    expect(tree.root.findAllByType(SectionList)).toHaveLength(0);
    expect(tree.root.findAllByType(FlatList)).toHaveLength(1);
    // The function a pressed pin calls. A `SectionList` has none, which is the whole reason R8
    // settled on one flat list.
    expect(typeof list(tree).instance.scrollToIndex).toBe('function');
  });

  it('names the month and its count on the date bar (FR-007)', async () => {
    const tree = await onMarch();
    const said = textsIn(tree.root);

    expect(said).toContain(MARCH_LABEL);
    expect(said).toContain('4 memories');
    // And it no longer names a day, which is the thing a month is not.
    expect(barShows(tree, MONTHS_NEWEST_DAY)).toBe(false);
  });

  it('draws a card in March exactly as the same memory on its own day (SC-002, FR-009)', async () => {
    const onItsDay = await render();
    await tapDateBar(onItsDay, MONTHS_NEWEST_DAY);
    for (let i = 0; i < monthsBetween(MONTHS_NEWEST_DAY, '2026-03-14'); i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await tap(onItsDay, 'calendar-prev');
    }
    await tap(onItsDay, dayTileId('2026-03-14'));
    expect(cardIds(onItsDay)).toEqual(['mar-14']);
    const asADay = cardShape(cardProps(onItsDay, 'mar-14'));

    const inMarch = await onMarch();
    const asAMonth = cardShape(cardProps(inMarch, 'mar-14'));

    // Zero differences (SC-002). ⚠ If this ever disagrees, the **list** is wrong, not the card:
    // FR-009 and this feature's governing rule put `JournalEntryCard` out of bounds entirely.
    expect(asAMonth).toEqual(asADay);
    // ⚠ `updatedAt` is when this phone last wrote the row, which `insertEntry` stamps from the
    // clock, so it is the one field a committed snapshot cannot name. It is still compared
    // exactly by the assertion above — both reads are of the same row — so nothing is lost here.
    expect(asAMonth).toMatchSnapshot({ entry: { updatedAt: expect.any(Number) } });
  });

  it('scrolls to the row a pressed pin is really in, not to the memory’s place (FR-017)', async () => {
    const scrollToIndex = jest
      .spyOn(FlatList.prototype, 'scrollToIndex')
      .mockImplementation(() => {});
    const tree = await onMarch();

    await act(async () => {
      cardProps(tree, 'mar-14').onRequestScrollTo(160);
    });

    // Row **3** of the seven: the three day headings are rows of the same list. The memory is
    // the second *card*, so an implementation that counted memories would say 1 and scroll the
    // person to the heading above 14 March instead of to the piece they pressed.
    expect(scrollToIndex).toHaveBeenCalledTimes(1);
    expect(scrollToIndex).toHaveBeenCalledWith({ index: 3, viewOffset: -160, animated: true });
  });

  it('does not throw when a pin is pressed on the last card of the month (FR-017)', async () => {
    silenceWarnings();
    const tree = await onMarch();

    // The real `scrollToIndex` this time, unmocked. `VirtualizedList` throws an invariant for an
    // index past the end of its own `data`, so this is what proves the row index and the list's
    // data are the same list: with the four entries as data, row 6 of 7 would be out of range
    // and a pressed pin would take the Journal down — there is no error boundary in `src`.
    expect(() => cardProps(tree, 'mar-22-b').onRequestScrollTo(80)).not.toThrow();
    expect(typeof list(tree).props.onScrollToIndexFailed).toBe('function');
  });

  it('sends a like from a card in the month list, and reads the month again (FR-017, G1)', async () => {
    const tree = await onMarch();
    const before = rangeReads.mock.calls.length;

    await act(async () => {
      await cardProps(tree, 'mar-22-a').onReact('mar-22-a', 'heart');
    });
    await settle();

    // ⚠ The rows carry no `localId` (research R8), so a handler resolving the memory out of the
    // *row* array would find nothing and return — the heart tapped, and nothing happening on
    // screen or on the server (analyze round 4, finding G1).
    expect(ReactionsApi.likeEntry).toHaveBeenCalledWith('server-mar-22-a');
    expect(rangeReads.mock.calls.length).toBeGreaterThan(before);
    expect(rangeReads).toHaveBeenLastCalledWith(...MARCH_READ);
  });

  it('sends a reply from a card in the month list (FR-017, G1)', async () => {
    const { CommentsApi } = require('../../api');
    const tree = await onMarch();

    await act(async () => {
      await cardProps(tree, 'mar-03').onAddResponse('mar-03', 'I remember this');
    });
    await settle();

    expect(CommentsApi.addComment).toHaveBeenCalledWith('server-mar-03', 'I remember this');
  });

  it('goes to the later month with memories, on ► and on a forward swipe (scenario 2)', async () => {
    const tree = await onMarch();

    // April and May hold nothing, so ► reaches June rather than stepping onto the next
    // calendar month and showing an empty one (FR-007, FR-008).
    expect(swipe(tree).props.hasNext).toBe(true);
    expect(swipe(tree).props.hasPrevious).toBe(true);

    await tapDateArrow(tree, 1);
    expect(textsIn(tree.root)).toContain('June 2026');
    expect(rowsOnScreen(tree)).toEqual(['heading:Wed 10 June', 'card:jun-10']);

    // ◄ comes back to March, and the swipe does what the arrow does.
    await tapDateArrow(tree, -1);
    expect(textsIn(tree.root)).toContain(MARCH_LABEL);

    await act(async () => {
      swipe(tree).props.onNextDate();
    });
    await settle();
    expect(textsIn(tree.root)).toContain('June 2026');
  });

  it('stops where there is no further month with memories (FR-007)', async () => {
    const tree = await onMarch();
    await tapDateArrow(tree, 1);

    // June is the newest month in this journal, so ► has nowhere to go and says so.
    expect(swipe(tree).props.hasNext).toBe(false);
    await tapDateArrow(tree, 1);
    expect(textsIn(tree.root)).toContain('June 2026');
    expect(cardIds(tree)).toEqual(['jun-10']);
  });

  it('puts a memory dated only “July 2024” last, under its own label (scenario 3, FR-005)', async () => {
    const tree = await render();
    await tapDateBar(tree, MONTHS_NEWEST_DAY);
    await tap(tree, 'calendar-view-month');
    // Month view's ◄ steps the year, so two taps reach 2024 — browsing, which tells the
    // Journal nothing until a month is really chosen.
    await tap(tree, 'calendar-prev');
    await tap(tree, 'calendar-prev');
    await tap(tree, 'calendar-month-tile-2024-07');

    expect(rowsOnScreen(tree)).toEqual([
      'heading:Fri 19 July',
      'card:jul24-19',
      'heading:July 2024',
      'card:jul24-month',
    ]);
    expect(textsIn(tree.root)).toContain('2 memories');
  });

  it('shows a month it reopens the sheet on, rather than a day (FR-001, FR-007)', async () => {
    const tree = await onMarch();

    await tapBarSaying(tree, MARCH_LABEL);

    // The sheet opens in Month view on the month the Journal is on, rather than making somebody
    // find it again (`initialView`).
    expect(sheet(tree).props.visible).toBe(true);
    expect(sheet(tree).props.picked).toEqual(MARCH_PICKED);
  });

  it('goes back to a single day when a day is picked again', async () => {
    const tree = await onMarch();
    await tapBarSaying(tree, MARCH_LABEL);

    await tap(tree, 'calendar-view-date');
    await tap(tree, dayTileId('2026-03-22'));

    // That day, newest first and with no headings at all — exactly as a day is today (FR-004,
    // FR-005).
    expect(barShows(tree, '2026-03-22')).toBe(true);
    expect(headingLabels(tree)).toEqual([]);
    expect(cardIds(tree)).toEqual(['mar-22-b', 'mar-22-a']);
    expect(textsIn(tree.root)).not.toContain(MARCH_LABEL);
  });

  /**
   * **Whole-branch review, item 4.** `revealEntry` (reached, as in the day-mode case above,
   * through the one path left to it — `ComposeModal`'s own `onSave`) used to move
   * `selectedDate` without clearing `picked`. With March picked, that left the date bar and the
   * list reading "March 2026" over a `selectedDate` that had quietly moved to the new memory's
   * own day underneath it — neither the month nor the day a person could actually see. Saving
   * through this handler is meant to always "visibly confirm" where a memory landed (the
   * function's own comment); showing the day it lands on means leaving the picked month first.
   */
  it('leaves a picked month and shows the day a save lands on, instead of a month showing neither the old nor the new day', async () => {
    const NEW_DAY = '2026-08-15';
    const tree = await onMarch();
    await tapBarSaying(tree, MARCH_LABEL);

    try {
      await act(async () => {
        await tree.root.findByType(ComposeModal).props.onSave({
          contentBlocks: [{ type: 'text', content: 'a memory saved with a month picked', order: 0 }],
          visibility: 'private',
          locationSharing: 'private',
          date: NEW_DAY,
        });
      });
      await settle();

      // The picked month is gone and the bar names the day the save actually landed on — not
      // March, and not silently still on March's own label.
      expect(barShows(tree, NEW_DAY)).toBe(true);
      expect(textsIn(tree.root)).not.toContain(MARCH_LABEL);
      expect(headingLabels(tree)).toEqual([]);
    } finally {
      const db = await DatabaseService.getDb();
      await db.runAsync('DELETE FROM journal_entries WHERE date = ? AND journal_id = ?', [
        NEW_DAY,
        MONTHS,
      ]);
    }
  });

  /**
   * **Fix round 1, finding A.** Three gates decide what a readable month is — `rangeFor` here,
   * and `calendarModel`'s `neighbourMonth` and `monthRows` — and they have to agree. The model's
   * two refuse a year its own four-digit keys cannot be compared against; `rangeFor` was checking
   * only that the year was a whole number.
   *
   * So a month with a year of 5 would have been accepted, read as `'5-03-01'` (which
   * `getEntriesInRange` refuses and answers nothing for), and then drawn: `formatPeriodDate` has
   * no words for a year that is not four digits, so the bar would have fallen back to naming a
   * **day** while the list sat empty under it and said *"No entries yet"* — a claim that the day
   * on the bar holds nothing, which is the one thing the three-valued read exists to prevent.
   *
   * Not reachable from the sheet, whose grid can only report a real year, so it is driven through
   * the sheet's own `onPick` contract — the gate itself, rather than a route to it.
   */
  it('refuses a month it could not read, and leaves what is on screen alone (fix round 1, A)', async () => {
    const tree = await onMarch();
    const before = rangeReads.mock.calls.length;

    await act(async () => {
      sheet(tree).props.onPick({ kind: 'month', year: 5, month: 3 });
    });
    await settle();

    // March is untouched: the pick changed nothing whatever, which is the fail-closed answer.
    expect(textsIn(tree.root)).toContain(MARCH_LABEL);
    expect(cardIds(tree)).toEqual(['mar-03', 'mar-14', 'mar-22-a', 'mar-22-b']);
    expect(textsIn(tree.root)).not.toContain('No entries yet');
    // And nothing was asked of the database about a month that is not one.
    expect(rangeReads.mock.calls.length).toBe(before);
  });

  /**
   * **FR-013, and the case this replaces.** T006 kept a pick made while the worklist was on, and
   * kept it *invisibly*: the list, the headings, the date bar and even the reopened sheet all
   * went on showing the day, so the tap on March looked dead and March surfaced later, when the
   * chip happened to be switched off. The case here used to assert exactly that deferred reveal.
   *
   * FR-013 is the proper fix and makes the two mutually exclusive: **picking a period switches
   * the chip off, visibly**, so the pick is what is on screen the moment it is made and there is
   * no kept-but-hidden period left for anything to describe.
   */
  it('switches the "No story yet" chip off when a month is picked, and shows the month (FR-013)', async () => {
    const tree = await render();

    await tapChip(tree);
    expect(chipIsOn(tree)).toBe(true);
    expect(cardIds(tree)).toEqual(['jun-10']);
    expect(textsIn(tree.root)).not.toContain(MARCH_LABEL);

    await tapDateBar(tree, MONTHS_NEWEST_DAY);
    await tap(tree, 'calendar-view-month');
    await tap(tree, 'calendar-month-tile-2026-03');

    // The chip is visibly off — it is the chip's own announced state, which is what a person
    // sees — and March is on screen at once rather than when the chip is next touched.
    expect(chipIsOn(tree)).toBe(false);
    expect(textsIn(tree.root)).toContain(MARCH_LABEL);
    expect(cardIds(tree)).toEqual(['mar-03', 'mar-14', 'mar-22-a', 'mar-22-b']);
    expect(headingLabels(tree)).toEqual(['Tue 3 March', 'Sat 14 March', 'Sun 22 March']);
  });

  /**
   * FR-013 names three picks, and `handleCalendarPick` answers each of them in a branch of its
   * own — so each one is asked here. A day and a year go through the same sheet and the same
   * journal; the chip is on screen in this one because `jun-10` is a photograph with nothing
   * said about it.
   */
  it('switches it off when a day is picked, and when a year is (FR-013)', async () => {
    const tree = await render();

    await tapChip(tree);
    expect(chipIsOn(tree)).toBe(true);

    await tapDateBar(tree, MONTHS_NEWEST_DAY);
    await tap(tree, 'calendar-view-date');
    // With nothing picked the sheet opens on the month the selected day is in, so March is three
    // ◄ back — unlike the cases above, which reopen the sheet over a picked March.
    for (let i = 0; i < monthsBetween(MONTHS_NEWEST_DAY, '2026-03-22'); i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await tap(tree, 'calendar-prev');
    }
    await tap(tree, dayTileId('2026-03-22'));

    expect(chipIsOn(tree)).toBe(false);
    expect(barShows(tree, '2026-03-22')).toBe(true);
    expect(cardIds(tree)).toEqual(['mar-22-b', 'mar-22-a']);

    await tapChip(tree);
    expect(chipIsOn(tree)).toBe(true);

    // Switching the chip *on* over a day moves nothing, so the bar still names the 22nd — the
    // newest-day rule is for a picked month or year (the case below).
    await tapDateBar(tree, '2026-03-22');
    await tap(tree, 'calendar-view-year');
    await tap(tree, 'calendar-year-tile-2026');

    expect(chipIsOn(tree)).toBe(false);
    expect(textsIn(tree.root)).toContain('2026');
    expect(monthHeadingLabels(tree)).toEqual([
      'January 2026', 'March 2026', 'June 2026', '2026, month not known',
    ]);
  });

  /**
   * **The other half of the rule, from the spec's own Edge Cases:** *"Turning it on while a month
   * or year is shown closes that month or year and shows the filtered memories on the newest day,
   * as from a day."*
   *
   * Easy to miss, and not symmetrical with the half above: it is not enough to drop the pick,
   * because the day underneath is wherever the person left it — and that is what they are given
   * back when the chip goes off again. So the day is the newest day with memories, exactly as
   * FR-012 lands a save, which is what "as from a day" means. The case starts by stepping ◄ off
   * the newest day, so "it landed on the newest day" cannot pass by the day never having moved.
   */
  it('closes a picked month when the chip goes on, and lands on the newest day (Edge Cases)', async () => {
    const tree = await render();

    await tapDateArrow(tree, -1);
    expect(barShows(tree, '2026-03-22')).toBe(true);

    await tapDateBar(tree, '2026-03-22');
    await tap(tree, 'calendar-view-month');
    await tap(tree, 'calendar-month-tile-2026-03');
    expect(textsIn(tree.root)).toContain(MARCH_LABEL);

    await tapChip(tree);

    // March is closed, not merely covered: nothing on screen names it, and the list has gone
    // back to the shape a day has — no headings at all.
    expect(chipIsOn(tree)).toBe(true);
    expect(textsIn(tree.root)).not.toContain(MARCH_LABEL);
    expect(headingLabels(tree)).toEqual([]);
    expect(barShows(tree, MONTHS_NEWEST_DAY)).toBe(true);

    await tapChip(tree);

    // And the day underneath is the newest day — not the 22nd of March the person had stepped
    // back to, and not March itself.
    //
    // ⚠ The chip's own state is asserted because in this journal it is the **only** thing that
    // tells the two apart: the one memory with nothing said about it is `jun-10`, which is also
    // the only memory on the newest day, so the worklist and that day draw the same single card
    // (found by the mutation sweep — a chip that never switched off again passed everything).
    expect(chipIsOn(tree)).toBe(false);
    expect(barShows(tree, MONTHS_NEWEST_DAY)).toBe(true);
    expect(cardIds(tree)).toEqual(['jun-10']);
    expect(headingLabels(tree)).toEqual([]);
  });

  /**
   * The month's half of Task 5's three-valued discipline, which its own review ruled on: a read
   * that failed must never be drawn as a period that really has nothing in it.
   *
   * It is reachable on its own — the month query is its own SQL, with its own precision clause —
   * so it can fail while the rest of the screen looks perfectly healthy. Saying *"No entries
   * yet"* then, or *"0 memories"*, would be this screen making a claim about somebody's own
   * memories that it has no basis for.
   */
  it('says nothing about a month it could not read, rather than that it is empty', async () => {
    const warnings = silenceWarnings();
    const tree = await render();
    await tapDateBar(tree, MONTHS_NEWEST_DAY);
    await tap(tree, 'calendar-view-month');
    jest
      .spyOn(DatabaseService, 'getEntriesInRange')
      .mockRejectedValue(new Error('the month is unreadable'));
    await tap(tree, 'calendar-month-tile-2026-03');

    // Recorded rather than said to the person, and recorded in words that name what failed: one
    // `catch` serves a month and a year, so "the period could not be read" is what it must say
    // whichever of the two it was (T007 fix round 1, A).
    expect(warnings).toHaveBeenCalledWith(
      '[JournalScreen] the period could not be read',
      'the month is unreadable',
    );

    const said = textsIn(tree.root);
    expect(cardIds(tree)).toEqual([]);
    expect(said).toContain(MARCH_LABEL);
    expect(said).not.toContain('No entries yet');
    expect(said).not.toContain('Start journaling your thoughts, photos, and memories');
    expect(said).not.toContain('0 memories');
  });

  /**
   * And the other half, which is this case's control: a month that really has been read and
   * really holds nothing does say so. Without it, the case above could pass on an empty state
   * and a count that never render at all.
   *
   * Reached the way it happens in life — the month on screen losing its last memory, which the
   * spec's own edge cases name — rather than by picking an empty month, which the calendar
   * rightly will not let anybody do.
   */
  it('does say a month is empty once it has really been read and really is', async () => {
    const tree = await onMarch();
    jest.spyOn(DatabaseService, 'getEntriesInRange').mockResolvedValue([]);

    await tapDateArrow(tree, 1);

    const said = textsIn(tree.root);
    expect(said).toContain('June 2026');
    expect(cardIds(tree)).toEqual([]);
    expect(said).toContain('No entries yet');
    expect(said).toContain('0 memories');
  });

  /**
   * T009, FR-014: the same bar, named for a screen reader. March sits between January and June,
   * the months either side of it with memories (see `MONTHS_MEMORIES`'s own comment), so neither
   * arrow is faded here — the boundary itself is covered in day mode above and in year mode
   * below, and a month's ◄ ► are the same component reading the same two booleans.
   */
  it('names the month each arrow would step to, and the period as one label (T009)', async () => {
    const tree = await onMarch();

    expect(control(tree, 'date-bar-period').props.accessibilityLabel).toBe('March 2026, 4 memories');
    expect(control(tree, 'date-bar-previous').props.accessibilityLabel).toBe('Previous month');
    expect(control(tree, 'date-bar-next').props.accessibilityLabel).toBe('Next month');
    expect(control(tree, 'date-bar-previous').props.accessibilityState).toEqual({ disabled: false });
    expect(control(tree, 'date-bar-next').props.accessibilityState).toEqual({ disabled: false });
  });
});

// ---------------------------------------------------------------------------
// User Story 3 — a whole year (T007).
//
// A year is the **same one flat list** a month is (research R8), with one more kind of row in
// it: a month heading, which pins while its month scrolls and which opens and closes. The two
// things only a year can get wrong are both in here — which months get a heading at all
// (FR-006), and where a pressed map pin scrolls to, because the top of the list is where the
// pinned heading sits and a piece put there lands under it (FR-017, analyze round 3's C1).
// ---------------------------------------------------------------------------

describe('a whole year (User Story 3)', () => {
  beforeEach(() => {
    // Every mount in this block reads the years journal. The two above are untouched.
    jest.spyOn(SettingsService, 'getOrCreateDefaultJournal').mockResolvedValue(YEARS);
  });

  /** The Journal with 2026 picked, by the route a person takes: date bar → Year → 2026. */
  const on2026 = async () => {
    const tree = await render();
    await tapDateBar(tree, YEARS_NEWEST_DAY);
    await tap(tree, 'calendar-view-year');
    await tap(tree, 'calendar-year-tile-2026');
    return tree;
  };

  /** The same for 2019, which the twelve-year list shows one ◄ back. */
  const on2019 = async () => {
    const tree = await render();
    await tapDateBar(tree, YEARS_NEWEST_DAY);
    await tap(tree, 'calendar-view-year');
    await tap(tree, 'calendar-prev');
    await tap(tree, 'calendar-year-tile-2019');
    return tree;
  };

  it('lands on the newest day of this journal, so the cases below start where they say', async () => {
    const tree = await render();

    expect(barShows(tree, YEARS_NEWEST_DAY)).toBe(true);
    expect(cardIds(tree)).toEqual(['y26-09-15']);
    expect(headingLabels(tree)).toEqual([]);
  });

  /**
   * Scenario 1, and FR-006's "one heading per month **with memories**". 2026 holds memories in
   * nine of its twelve months, so three of them have no heading at all — which is also the
   * answer to the spec's edge case within a year ("a month with no memories left simply has no
   * heading").
   */
  it('shows one heading per month with memories, the first already open (scenario 1, FR-006)', async () => {
    const tree = await on2026();

    // Exactly nine headings, in calendar order, and nothing for the three months that hold
    // nothing — not an empty October among the months that do.
    expect(monthHeadingLabels(tree)).toEqual([
      'January 2026', 'February 2026', 'March 2026', 'April 2026', 'May 2026',
      'June 2026', 'July 2026', 'August 2026', 'September 2026',
    ]);

    // The first of them is open, with its day label and its memory below it, and no other month
    // has brought anything with it.
    expect(rowsInList(tree)).toEqual([
      'heading:January 2026',
      'heading:Mon 5 January',
      'card:y26-01-05',
      'heading:February 2026',
      'heading:March 2026',
      'heading:April 2026',
      'heading:May 2026',
      'heading:June 2026',
      'heading:July 2026',
      'heading:August 2026',
      'heading:September 2026',
    ]);
    // And that is what is really drawn, at the top, without anybody scrolling.
    expect(rowsOnScreen(tree).slice(0, 3)).toEqual([
      'heading:January 2026',
      'heading:Mon 5 January',
      'card:y26-01-05',
    ]);

    // Open is something a person can see. Every heading the list has drawn, in the order the
    // model has them, so a heading that did not draw at all fails here rather than slipping past
    // a filter (fix round 1, D) — and then only the first of them points down.
    const drawn = headingChevrons(tree);
    expect(drawn.length).toBeGreaterThan(1);
    expect(drawn.map(([label]) => label)).toEqual(monthHeadingLabels(tree).slice(0, drawn.length));
    expect(drawn.filter(([, icon]) => icon !== 'chevron-forward'))
      .toEqual([['January 2026', 'chevron-down']]);

    // The whole year from the phone's own database, every precision, oldest first.
    expect(rangeReads).toHaveBeenCalledWith(...YEAR_2026_READ);
  });

  /**
   * Scenario 2. "Below it at full width, not boxed inside it" is two assertions: the cards are
   * rows of the **same list** as every other card, directly after the heading, and no heading has
   * a card anywhere inside it. A heading that wrapped its month would also indent it, and
   * FR-009's card is the one thing this feature may not restyle.
   */
  it('opens a heading’s cards below it, and closes them again (scenario 2, FR-006)', async () => {
    const tree = await on2026();

    await tapHeading(tree, 'February 2026');

    expect(rowsInList(tree).slice(0, 9)).toEqual([
      'heading:January 2026',
      'heading:Mon 5 January',
      'card:y26-01-05',
      'heading:February 2026',
      'heading:Sat 7 February',
      'card:y26-02-07',
      'heading:Wed 18 February',
      'card:y26-02-18',
      // January was open before February was, and opening a second month does not close it.
      'heading:March 2026',
    ]);
    // Drawn, and in that order, as far as the ten rows a `FlatList` starts with reach.
    expect(rowsOnScreen(tree).slice(0, 8)).toEqual(rowsInList(tree).slice(0, 8));

    // Not boxed inside the heading: no heading on screen contains a card at all, and February's
    // two memories are rows of the one list, exactly as January's and a day's are.
    expect(tree.root.findAllByType(CalendarListHeading)
      .filter((heading) => heading.findAllByType(CardProbe).length > 0)).toEqual([]);
    const rowKeys = list(tree).props.data.map((row, i) => list(tree).props.keyExtractor(row, i));
    expect(rowKeys).toContain('y26-02-07');
    expect(rowKeys).toContain('y26-02-18');

    await tapHeading(tree, 'February 2026');

    // Tapping again hides them, and leaves every heading where it was.
    expect(rowsInList(tree)).toEqual([
      'heading:January 2026',
      'heading:Mon 5 January',
      'card:y26-01-05',
      'heading:February 2026',
      'heading:March 2026',
      'heading:April 2026',
      'heading:May 2026',
      'heading:June 2026',
      'heading:July 2026',
      'heading:August 2026',
      'heading:September 2026',
    ]);
  });

  it('closes the first month too, when that is what is tapped (FR-006)', async () => {
    const tree = await on2026();

    await tapHeading(tree, 'January 2026');

    // The one open month a year starts with is not a month that cannot be closed.
    expect(rowsInList(tree)).toEqual([
      'heading:January 2026',
      'heading:February 2026',
      'heading:March 2026',
      'heading:April 2026',
      'heading:May 2026',
      'heading:June 2026',
      'heading:July 2026',
      'heading:August 2026',
      'heading:September 2026',
    ]);
    expect(cardIds(tree)).toEqual([]);
  });

  /**
   * Scenario 3. The memory dated only "2019" was created **before** the day-dated one and is
   * stored on 1 January, so plain date order would put it first; FR-006 puts it last, under a
   * heading of its own, after every month that has one.
   */
  it('puts a memory dated only “2019” under a final heading of its own (scenario 3, FR-006)', async () => {
    const tree = await on2019();

    expect(rowsOnScreen(tree)).toEqual([
      'heading:May 2019',
      'heading:Mon 20 May',
      'card:y19-05-20',
      'heading:2019, month not known',
    ]);

    await tapHeading(tree, '2019, month not known');
    expect(rowsOnScreen(tree)).toEqual([
      'heading:May 2019',
      'heading:Mon 20 May',
      'card:y19-05-20',
      'heading:2019, month not known',
      'card:y19-rough',
    ]);
    expect(textsIn(tree.root)).toContain('2 memories');
  });

  /**
   * **Fix round 1, C.** FR-006's "the first heading MUST be open" says nothing about which *kind*
   * of heading it is, and a year whose only memories are dated to the year has no month heading
   * at all — its "month not known" heading is both the final one and the first one. `yearRows`
   * pushes it through the same `pushHeading`, so it lands in `stickyIndices` like any other and
   * the screen reads `stickyIndices[0]` without caring; this is the path nothing else exercises.
   */
  it('opens the “month not known” heading when it is the only one a year has (FR-006)', async () => {
    const tree = await render();
    await tapDateBar(tree, YEARS_NEWEST_DAY);
    await tap(tree, 'calendar-view-year');
    await tap(tree, 'calendar-prev');
    await tap(tree, 'calendar-year-tile-2016');

    expect(rowsInList(tree)).toEqual([
      'heading:2016, month not known',
      'card:y16-rough',
    ]);
    expect(headingChevrons(tree)).toEqual([['2016, month not known', 'chevron-down']]);
    expect(textsIn(control(tree, 'date-bar-period'))).toEqual(['2016', '1 memory']);
    // The oldest year in this journal, so ◄ has nowhere to go — the other end of the stop
    // `stops where there is no further year with memories` pins for ►.
    expect(swipe(tree).props.hasPrevious).toBe(false);
    // T009, FR-014: the same boolean the bar's own ◄ reads, as `accessibilityState.disabled`.
    expect(control(tree, 'date-bar-previous').props.accessibilityState).toEqual({ disabled: true });
    expect(control(tree, 'date-bar-next').props.accessibilityState).toEqual({ disabled: false });
  });

  /** T009, FR-014: the bar's own words for a year, as one label, and its arrows named by kind. */
  it('names the year each arrow would step to, and the period as one label (T009)', async () => {
    const tree = await on2026();

    expect(control(tree, 'date-bar-period').props.accessibilityLabel).toBe('2026, 10 memories');
    expect(control(tree, 'date-bar-previous').props.accessibilityLabel).toBe('Previous year');
    expect(control(tree, 'date-bar-next').props.accessibilityLabel).toBe('Next year');
  });

  /**
   * FR-005's grey sub-heading inside an open month says "April 2026" — the same words as the
   * pinned heading above it. That redundancy is specified verbatim and was settled in T004's
   * review, so it is asserted positionally here rather than treated as a defect.
   */
  it('words a month-only memory’s label the same as the heading above it (FR-005)', async () => {
    const tree = await on2026();

    await tapHeading(tree, 'April 2026');

    expect(rowsInList(tree).slice(3, 8)).toEqual([
      'heading:February 2026',
      'heading:March 2026',
      // The pinned heading, and then the grey sub-heading saying the very same words.
      'heading:April 2026',
      'heading:April 2026',
      'card:y26-04-rough',
    ]);
  });

  it('names the year and its count on the date bar (FR-007)', async () => {
    const tree = await on2026();

    // The bar itself, rather than anywhere on screen: every open month heading says a count of
    // its own, so "somewhere a count is said" would be satisfied by one of those.
    expect(textsIn(control(tree, 'date-bar-period'))).toEqual([Y2026_LABEL, '10 memories']);
    // And it no longer names a day, which is the thing a year is not.
    expect(barShows(tree, YEARS_NEWEST_DAY)).toBe(false);
  });

  /**
   * FR-006's "an open heading MUST stay pinned while its month scrolls", which on a `FlatList` is
   * `stickyHeaderIndices` (research R8). **Only** the month headings: a grey day heading that
   * stuck would pile two labels on top of each other and cover the memory being read.
   */
  it('pins the month headings and nothing else (FR-006, research R8)', async () => {
    const tree = await on2026();
    await tapHeading(tree, 'February 2026');

    const { data, stickyHeaderIndices } = list(tree).props;
    const monthRows = data
      .map((row, index) => (row.kind === 'monthHeading' ? index : null))
      .filter((index) => index !== null);

    expect(monthRows).toHaveLength(9);
    expect(stickyHeaderIndices).toEqual(monthRows);
    // Said the other way round, because it is the half that matters: no day heading, and no card.
    data.forEach((row, index) => {
      if (row.kind !== 'monthHeading') expect(stickyHeaderIndices).not.toContain(index);
    });
  });

  it('pins nothing in a month list, where a day heading is the only heading (FR-005)', async () => {
    const tree = await render();
    await tapDateBar(tree, YEARS_NEWEST_DAY);
    await tap(tree, 'calendar-view-month');
    await tap(tree, 'calendar-month-tile-2026-02');

    expect(rowsOnScreen(tree)).toEqual([
      'heading:Sat 7 February',
      'card:y26-02-07',
      'heading:Wed 18 February',
      'card:y26-02-18',
    ]);
    expect(list(tree).props.stickyHeaderIndices).toEqual([]);
  });

  it('draws a card in a year exactly as the same memory on its own day (SC-002, FR-009)', async () => {
    const onItsDay = await render();
    await tapDateBar(onItsDay, YEARS_NEWEST_DAY);
    for (let i = 0; i < monthsBetween(YEARS_NEWEST_DAY, '2026-01-05'); i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await tap(onItsDay, 'calendar-prev');
    }
    await tap(onItsDay, dayTileId('2026-01-05'));
    expect(cardIds(onItsDay)).toEqual(['y26-01-05']);
    const asADay = cardShape(cardProps(onItsDay, 'y26-01-05'));

    const inTheYear = await on2026();
    const asAYear = cardShape(cardProps(inTheYear, 'y26-01-05'));

    // Zero differences (SC-002). ⚠ If this ever disagrees, the **list** is wrong, not the card:
    // FR-009 and this feature's governing rule put `JournalEntryCard` out of bounds entirely.
    expect(asAYear).toEqual(asADay);
    expect(asAYear).toMatchSnapshot({ entry: { updatedAt: expect.any(Number) } });
  });

  /**
   * FR-017 and research R8's one year adjustment (analyze round 3, finding C1).
   *
   * `scrollToIndex({viewOffset: -offset})` puts the pressed piece at the very top of the list,
   * and in a year the top of the list is where the pinned month heading is — so the piece lands
   * **under** the heading naming its month, which is the one place it cannot be read. The
   * heading's own measured height is added, so it lands just below it.
   *
   * Two different measurements, because a constant that happened to equal the first would pass a
   * single one: the screen has to use what the heading reported.
   */
  it('scrolls a pressed pin clear of the pinned heading, by its measured height (FR-017)', async () => {
    const scrollToIndex = jest
      .spyOn(FlatList.prototype, 'scrollToIndex')
      .mockImplementation(() => {});
    const tree = await on2026();
    await tapHeading(tree, 'February 2026');
    await measureHeading(tree, 'February 2026', 44);

    await act(async () => {
      cardProps(tree, 'y26-02-18').onRequestScrollTo(160);
    });

    // Row **7** of the list: a card in the *second* month somebody opened, with two month
    // headings, two day headings and two cards above it. An implementation counting memories
    // would say 2 and scroll to somebody else's memory.
    expect(scrollToIndex).toHaveBeenCalledTimes(1);
    expect(scrollToIndex).toHaveBeenCalledWith({ index: 7, viewOffset: 44 - 160, animated: true });

    await measureHeading(tree, 'February 2026', 60);
    await act(async () => {
      cardProps(tree, 'y26-02-18').onRequestScrollTo(160);
    });
    expect(scrollToIndex).toHaveBeenLastCalledWith({ index: 7, viewOffset: 60 - 160, animated: true });
  });

  /**
   * **Fix round 1, B.** The headings are not all the same height — "2026, month not known" is a
   * longer label than "March 2026" and wraps at a large text size on a narrow screen — so the
   * gap a pressed pin has to clear is **that row's own** pinned heading, not whichever heading
   * happened to lay out most recently. With one shared number, a tall heading below January would
   * make a pin pressed in January clear a gap a line too big.
   */
  it('clears the heading pinned above the pressed card, not whichever measured last (FR-017)', async () => {
    const scrollToIndex = jest
      .spyOn(FlatList.prototype, 'scrollToIndex')
      .mockImplementation(() => {});
    const tree = await on2026();
    await tapHeading(tree, 'February 2026');

    // February measures taller than January, and measures **after** it.
    await measureHeading(tree, 'January 2026', 44);
    await measureHeading(tree, 'February 2026', 72);

    // A card in January clears January's heading, although February's is the last one measured.
    await act(async () => {
      cardProps(tree, 'y26-01-05').onRequestScrollTo(160);
    });
    expect(scrollToIndex).toHaveBeenLastCalledWith({ index: 2, viewOffset: 44 - 160, animated: true });

    // And a card in February clears February's.
    await act(async () => {
      cardProps(tree, 'y26-02-07').onRequestScrollTo(160);
    });
    expect(scrollToIndex).toHaveBeenLastCalledWith({ index: 5, viewOffset: 72 - 160, animated: true });
  });

  it('does not throw when a pin is pressed on the very last row of the list (FR-017)', async () => {
    silenceWarnings();
    // 2019, because its whole list is four rows and the memory below the last heading really is
    // the last row of it — a year of nine headings would have the same memory somewhere in the
    // middle, which is a weaker question.
    const tree = await on2019();
    await tapHeading(tree, '2019, month not known');
    await measureHeading(tree, '2019, month not known', 44);
    expect(rowsInList(tree)).toHaveLength(5);

    // The real `scrollToIndex`, unmocked: `VirtualizedList` throws an invariant for an index past
    // the end of its own `data`, so this is what proves the row index and the list are one list.
    // With the year's two memories as data, row 4 of 5 would be out of range and a pressed pin
    // would take the Journal down — there is no error boundary in `src`.
    expect(() => cardProps(tree, 'y19-rough').onRequestScrollTo(80)).not.toThrow();
    expect(typeof list(tree).props.onScrollToIndexFailed).toBe('function');
  });

  /**
   * The other half of the adjustment, and the one a regression would arrive through: a **month**
   * list has no pinned heading, so the offset is passed unchanged. A screen that remembered the
   * height it measured in a year would scroll a month's pressed pin a heading too far, past the
   * piece somebody asked to see.
   */
  it('leaves a month list’s pin where it was, after a year has been measured (FR-017)', async () => {
    const scrollToIndex = jest
      .spyOn(FlatList.prototype, 'scrollToIndex')
      .mockImplementation(() => {});
    const tree = await on2026();
    await measureHeading(tree, 'January 2026', 44);

    // From the year to one of its months, which is the route that leaves a measurement behind.
    await tapBarSaying(tree, Y2026_LABEL);
    await tap(tree, 'calendar-view-month');
    await tap(tree, 'calendar-month-tile-2026-03');
    expect(rowsOnScreen(tree)).toEqual(['heading:Mon 9 March', 'card:y26-03-09']);

    await act(async () => {
      cardProps(tree, 'y26-03-09').onRequestScrollTo(160);
    });

    expect(scrollToIndex).toHaveBeenLastCalledWith({ index: 1, viewOffset: -160, animated: true });
  });

  it('sends a like from a card in an opened month, and leaves the month open (FR-017, G1)', async () => {
    const tree = await on2026();
    await tapHeading(tree, 'February 2026');
    const rowsBefore = rowsOnScreen(tree);
    const before = rangeReads.mock.calls.length;

    await act(async () => {
      await cardProps(tree, 'y26-02-07').onReact('y26-02-07', 'heart');
    });
    await settle();

    // ⚠ The rows carry no `localId` (research R8), so a handler resolving the memory out of the
    // *row* array would find nothing and return — the heart tapped and nothing happening at all.
    expect(ReactionsApi.likeEntry).toHaveBeenCalledWith('server-y26-02-07');
    expect(rangeReads.mock.calls.length).toBeGreaterThan(before);
    expect(rangeReads).toHaveBeenLastCalledWith(...YEAR_2026_READ);
    // And the re-read does not shut the month somebody opened under them.
    expect(rowsOnScreen(tree)).toEqual(rowsBefore);
  });

  it('sends a reply from a card in an opened month too (FR-017, G1)', async () => {
    const { CommentsApi } = require('../../api');
    const tree = await on2026();
    await tapHeading(tree, 'February 2026');

    await act(async () => {
      await cardProps(tree, 'y26-02-18').onAddResponse('y26-02-18', 'I remember this');
    });
    await settle();

    expect(CommentsApi.addComment).toHaveBeenCalledWith('server-y26-02-18', 'I remember this');
  });

  it('goes to the later year with memories, on ► and on a forward swipe (FR-007, FR-008)', async () => {
    const tree = await on2019();

    // 2020 and 2021 hold nothing, so ► reaches 2022 rather than stepping onto an empty year.
    // Both directions are offered: 2016 is behind this year and 2022 ahead of it, and the two
    // ends of the journal are pinned by their own cases.
    expect(swipe(tree).props.hasNext).toBe(true);
    expect(swipe(tree).props.hasPrevious).toBe(true);

    await tapDateArrow(tree, 1);
    expect(textsIn(tree.root)).toContain('2022');
    expect(rowsOnScreen(tree)).toEqual([
      'heading:August 2022',
      'heading:Tue 9 August',
      'card:y22-08-09',
    ]);

    // ◄ comes back to 2019, and the swipe does what the arrow does.
    await tapDateArrow(tree, -1);
    expect(textsIn(tree.root)).toContain('2019');

    await act(async () => {
      swipe(tree).props.onNextDate();
    });
    await settle();
    expect(textsIn(tree.root)).toContain('2022');
  });

  it('stops where there is no further year with memories (FR-007)', async () => {
    const tree = await on2026();

    // 2026 is the newest year in this journal, so ► has nowhere to go and says so.
    expect(swipe(tree).props.hasNext).toBe(false);
    await tapDateArrow(tree, 1);
    expect(textsIn(tree.root)).toContain(Y2026_LABEL);
    expect(monthHeadingLabels(tree)).toHaveLength(9);
  });

  /**
   * FR-006 again, for the year somebody **arrives** at rather than picks.
   *
   * It only bites once a month has been opened or closed by hand: until then nobody has chosen
   * anything and the first heading of whatever year is on screen opens itself. After a tap the
   * screen is holding that year's own month keys — `'2026-02'` — and carrying them into 2022,
   * whose keys none of them are, would leave every heading of 2022 shut with no way to tell that
   * from somebody having closed them.
   */
  it('opens the first month of the year it has stepped to, not the one it came from (FR-006)', async () => {
    const tree = await on2026();

    // Somebody opens a second month, so the screen is now holding a choice made about 2026.
    await tapHeading(tree, 'February 2026');
    expect(headingChevrons(tree).filter(([, icon]) => icon !== 'chevron-forward')).toEqual([
      ['January 2026', 'chevron-down'],
      ['February 2026', 'chevron-down'],
    ]);

    await tapDateArrow(tree, -1);

    // 2022's months are not 2026's, so what is open is the first of *these* — not nothing.
    expect(rowsInList(tree)).toEqual([
      'heading:August 2022',
      'heading:Tue 9 August',
      'card:y22-08-09',
    ]);
    expect(headingChevrons(tree)).toEqual([['August 2022', 'chevron-down']]);
  });

  it('shows a year it reopens the sheet on, rather than a day (FR-001, FR-007)', async () => {
    const tree = await on2026();

    await tapBarSaying(tree, Y2026_LABEL);

    expect(sheet(tree).props.visible).toBe(true);
    expect(sheet(tree).props.picked).toEqual(Y2026_PICKED);
  });

  it('goes back to a single day when a day is picked again', async () => {
    const tree = await on2026();
    await tapBarSaying(tree, Y2026_LABEL);

    // The sheet reopened on 2026 opens its Date view on January, which is where a year starts.
    await tap(tree, 'calendar-view-date');
    await tap(tree, dayTileId('2026-01-05'));

    expect(barShows(tree, '2026-01-05')).toBe(true);
    expect(headingLabels(tree)).toEqual([]);
    expect(cardIds(tree)).toEqual(['y26-01-05']);
    expect(list(tree).props.stickyHeaderIndices).toBeUndefined();
  });

  it('refuses a year it could not read, and leaves what is on screen alone', async () => {
    const tree = await on2026();
    const before = rangeReads.mock.calls.length;

    await act(async () => {
      sheet(tree).props.onPick({ kind: 'year', year: 5 });
    });
    await settle();

    // 2026 is untouched: the pick changed nothing whatever, which is the fail-closed answer.
    expect(textsIn(tree.root)).toContain(Y2026_LABEL);
    expect(monthHeadingLabels(tree)).toHaveLength(9);
    expect(textsIn(tree.root)).not.toContain('No entries yet');
    expect(rangeReads.mock.calls.length).toBe(before);
  });

  /**
   * The year's half of the three-valued discipline Tasks 5 and 6 both hold, and the first of the
   * pair: a read that failed must never be drawn as a year that really has nothing in it. Saying
   * *"No entries yet"* over a 2026 holding ten memories would be this screen making a claim about
   * somebody's own memories that it has no basis for.
   */
  it('says nothing about a year it could not read, rather than that it is empty', async () => {
    const warnings = silenceWarnings();
    const tree = await render();
    await tapDateBar(tree, YEARS_NEWEST_DAY);
    await tap(tree, 'calendar-view-year');
    jest
      .spyOn(DatabaseService, 'getEntriesInRange')
      .mockRejectedValue(new Error('the year is unreadable'));
    await tap(tree, 'calendar-year-tile-2026');

    // The same line, from the same `catch`, naming the period rather than a month — which is the
    // half of it only a year can prove (fix round 1, A).
    expect(warnings).toHaveBeenCalledWith(
      '[JournalScreen] the period could not be read',
      'the year is unreadable',
    );

    const said = textsIn(tree.root);
    expect(cardIds(tree)).toEqual([]);
    expect(monthHeadingLabels(tree)).toHaveLength(0);
    expect(said).toContain(Y2026_LABEL);
    expect(said).not.toContain('No entries yet');
    expect(said).not.toContain('Start journaling your thoughts, photos, and memories');
    expect(said).not.toContain('0 memories');
  });

  /**
   * And the other half, which is that case's control: a year really read and really empty does
   * say so.
   *
   * Reached exactly as the spec's edge case describes it (fix round 1, D) — **the year on screen
   * losing its last memory**, rather than by stepping onto an empty one. 2026 stays picked, and
   * both reads behind it are made to answer as they would after a sync had deleted everything in
   * it: no memories, and a calendar index that no longer lists 2026 at all. A card action is what
   * re-reads the two together, which is the route a deletion elsewhere takes.
   *
   * That is also what makes the claim about the arrows real: ◄ still reaches 2022 **from a year
   * that is no longer in the index**, which is `neighbourYear` searching from where 2026 would
   * sort rather than from whether it is there (verified under Task 2's review).
   */
  it('keeps a year on screen, empty, when it loses its last memory', async () => {
    const tree = await on2026();

    jest.spyOn(DatabaseService, 'getEntriesInRange').mockResolvedValue([]);
    jest.spyOn(DatabaseService, 'getCalendarIndexRows').mockResolvedValue([
      { day: '2019-05-20', precision: 'day', count: 1 },
      { day: '2022-08-09', precision: 'day', count: 1 },
    ]);

    await act(async () => {
      await cardProps(tree, 'y26-01-05').onReact('y26-01-05', 'heart');
    });
    await settle();

    const said = textsIn(tree.root);
    // Still 2026, and now honestly empty: the count reads 0 rather than being withheld.
    expect(textsIn(control(tree, 'date-bar-period'))).toEqual([Y2026_LABEL, '0 memories']);
    expect(cardIds(tree)).toEqual([]);
    expect(monthHeadingLabels(tree)).toHaveLength(0);
    expect(said).toContain('No entries yet');

    // And ◄ still moves, from a year the index no longer holds — 2022 is the earlier year with
    // memories, and there is no later one.
    expect(swipe(tree).props.hasPrevious).toBe(true);
    expect(swipe(tree).props.hasNext).toBe(false);
    await tapDateArrow(tree, -1);
    expect(textsIn(control(tree, 'date-bar-period'))).toEqual(['2022', '0 memories']);
  });
});

// ---------------------------------------------------------------------------
// 016 T008 — the cross-cutting half: what happens after a memory is created, keeping the lists
// and the calendar index fresh, and the "needs a story" chip's rule.
//
// **Why this section exists at all.** Before T005 the Journal's day was `allEntries.filter(
// sameDay)`, and `useJournal` keeps `allEntries` live through `JournalService`'s own events, so
// every mutation reached the day instantly from anywhere — the capture screen, a detail view, a
// sync pull. T005 replaced that live projection with an independent read of `getEntriesInRange`,
// refreshed only on a day or journal change and after a card action. So a memory saved on the
// capture screen did not appear, and a deleted card stayed on screen — which reads to a person
// as a failed delete rather than as a stale list. Everything below is that gap closed, trigger
// by trigger.
//
// The save itself is detected by comparing what the journal held when the Journal was left
// against what it holds when it comes back (research R5): `JournalService` never emits
// `entryCreated`, so there is no event to listen for, and the comparison also catches a memory
// saved while the app was in the background. Three conditions, and the three negative cases
// below are each the control for one of them.
// ---------------------------------------------------------------------------

describe('the Journal keeps up with what changes while nobody is looking (T008)', () => {
  /**
   * Back to the journal this file opens with — the 100 memories across 98 days.
   *
   * Said out loud rather than left to the default, as the months and years blocks above do. The
   * file's own teardown now puts the default back (see `afterEach`, and the `jest.spyOn`
   * trap it explains), so this is belt and braces rather than the fix — but a block that reads
   * the wrong journal fails in a way that points nowhere near the cause, and one line here is
   * cheaper than that.
   */
  beforeEach(() => {
    jest.spyOn(SettingsService, 'getOrCreateDefaultJournal').mockResolvedValue(JOURNAL);
  });

  /** One ◄ back from the newest day — somewhere that is *not* where a save would land. */
  const SECOND_NEWEST_DAY = shiftDay(NEWEST_DAY, -1);

  /** Two days after the newest, so a memory saved on it becomes the newest day of the journal. */
  const SAVED_DAY = shiftDay(NEWEST_DAY, 2);

  /** Rows put in by a case, taken out again however the case ends: every case in this file
   *  counts on this journal holding exactly the 100 memories it was seeded with. */
  const added = [];

  const addMemory = async (memory) => {
    added.push(memory.localId);
    await store(memory);
  };

  afterEach(async () => {
    const db = await DatabaseService.getDb();
    while (added.length) {
      // eslint-disable-next-line no-await-in-loop
      await db.runAsync('DELETE FROM journal_entries WHERE local_id = ?', [added.pop()]);
    }
    const { __realtime } = require('../../hooks/useJournalRealtime');
    __realtime.hasNewEntries = false;
    __realtime.newEntryCount = 0;
  });

  /** The Journal on the day before the newest one, reached the way a person reaches it. */
  const onSecondNewestDay = async () => {
    const tree = await render();
    await tapDateArrow(tree, -1);
    expect(barShows(tree, SECOND_NEWEST_DAY)).toBe(true);
    return tree;
  };

  /** The Journal with September 2026 picked — a whole month, which a save must close (FR-012). */
  const onSeptember = async () => {
    const tree = await render();
    await tapDateBar(tree, NEWEST_DAY);
    await tap(tree, 'calendar-view-month');
    await tap(tree, 'calendar-month-tile-2026-09');
    expect(textsIn(tree.root)).toContain('September 2026');
    return tree;
  };

  // -------------------------------------------------------------------------
  // handleRefresh: pull-to-refresh and the banner (research R5, F1; FR-004)
  // -------------------------------------------------------------------------

  /**
   * Pulling the list down reloaded the **paged feed** and nothing else (analyze round 2, U2), so
   * the one gesture a person makes when they think the screen is stale left the two things the
   * screen is actually drawn from — the day and the calendar index — exactly as they were.
   */
  it('re-reads the day and the index when the list is pulled down', async () => {
    const tree = await onSecondNewestDay();
    const reads = rangeReads.mock.calls.length;
    const indexes = indexReads.mock.calls.length;

    await pullToRefresh(tree);

    expect(rangeReads.mock.calls.length).toBeGreaterThan(reads);
    expect(rangeReads).toHaveBeenLastCalledWith(
      JOURNAL, SECOND_NEWEST_DAY, SECOND_NEWEST_DAY, null, 'DESC',
    );
    expect(indexReads.mock.calls.length).toBeGreaterThan(indexes);
    // And what the gesture already did is still done: the "new entries" marker is cleared.
    expect(require('../../hooks/useJournalRealtime').__realtime.clearNewEntries)
      .toHaveBeenCalled();
  });

  /**
   * The **"N new entries — tap to refresh"** banner is the same handler, which is the whole of
   * why fixing `handleRefresh` fixes both — so this case asserts that it *is* the same function
   * rather than a second path that happens to behave alike today.
   */
  it('re-reads them from the "N new entries" banner too, which is the same handler', async () => {
    const { __realtime } = require('../../hooks/useJournalRealtime');
    __realtime.hasNewEntries = true;
    __realtime.newEntryCount = 3;

    const tree = await onSecondNewestDay();
    const banner = tree.root
      .findAllByType(TouchableOpacity)
      .find((node) => textsIn(node).some((said) => said.includes('Tap to refresh')));
    expect(banner).toBeDefined();
    expect(banner.props.onPress).toBe(list(tree).props.refreshControl.props.onRefresh);

    const reads = rangeReads.mock.calls.length;
    const indexes = indexReads.mock.calls.length;
    await act(async () => {
      await banner.props.onPress();
    });
    await settle();

    expect(rangeReads.mock.calls.length).toBeGreaterThan(reads);
    expect(indexReads.mock.calls.length).toBeGreaterThan(indexes);
  });

  /**
   * ⚠ **One day's memories must never be drawn under another day's date** (fix round 1, finding
   * A), and a refresh in flight is how that happened.
   *
   * Every freshness trigger awaits something before it re-reads — `handleRefresh` the paged feed,
   * the sync listener the stored journal id, `handleReact` a whole network round trip — and each
   * of them holds the copy of `reloadDay` it was made with. Step a day during that await and the
   * copy that resumes is the one made for the day just left; it then takes a *newer* read token
   * than the day change's own read, because the token counts reads and knows nothing about days,
   * and writes the old day's memories under the new date. No unusual timing is needed: pull down,
   * then swipe.
   *
   * Driven exactly that way. The feed's own query is parked — not the day's, which is left real —
   * so the pull is held mid-flight while ◄ moves the Journal, and then let go.
   */
  it('does not draw the day it was reading under the day it has moved to', async () => {
    const tree = await render();
    expect(barShows(tree, NEWEST_DAY)).toBe(true);

    // The feed's read, parked on one shared promise so that every call made while the pull is in
    // flight is released together.
    const feedRead = DatabaseService.getEntriesByJournalId.bind(DatabaseService);
    let release;
    const parked = new Promise((resolve) => { release = resolve; });
    jest.spyOn(DatabaseService, 'getEntriesByJournalId').mockImplementation(async (...args) => {
      await parked;
      return feedRead(...args);
    });

    // Pull to refresh, and **do not wait for it**: it is now stuck inside `refresh()`.
    let pulling;
    await act(async () => {
      pulling = list(tree).props.refreshControl.props.onRefresh();
    });

    // Step back a day while it is stuck. The date bar moves at once; the list itself is behind
    // "Loading journal…" until the pull lands, which is pre-existing (`refresh()` sets the hook's
    // `loading`) and is exactly why nobody sees the wrong day *until* it lands — so the
    // assertion that matters is the one after the release.
    await tapDateArrow(tree, -1);
    expect(barShows(tree, SECOND_NEWEST_DAY)).toBe(true);

    // Now let the pull finish, which is where it re-reads.
    await act(async () => {
      release();
      await pulling;
    });
    await settle();

    // The date and the memories under it still agree. Before the fix the resumed pull wrote the
    // 31st's card under "Fri, Oct 30".
    expect(barShows(tree, SECOND_NEWEST_DAY)).toBe(true);
    expect(cardIds(tree)).toEqual([dayEntryId(SECOND_NEWEST_DAY)]);
  });

  /**
   * The same race from the widest window there is, and the oldest instance of it: a **like**,
   * which T005 shipped with a network round trip between the tap and the re-read. Tap the heart,
   * swipe to the next day while it is in the air, and the day being left used to arrive under the
   * day arrived at.
   *
   * Kept as a case of its own because it is a different caller, not a different fix: both are
   * answered by the reads asking what is on screen when they run rather than when they were made.
   */
  it('does not draw the day a like was sent from under the day stepped to', async () => {
    const tree = await render();
    const heart = cardProps(tree, dayEntryId(NEWEST_DAY)).onReact;

    let release;
    const parked = new Promise((resolve) => { release = resolve; });
    ReactionsApi.likeEntry.mockImplementation(async () => {
      await parked;
      return {};
    });

    let liking;
    await act(async () => {
      liking = heart(dayEntryId(NEWEST_DAY), 'heart');
    });

    await tapDateArrow(tree, -1);
    expect(barShows(tree, SECOND_NEWEST_DAY)).toBe(true);

    await act(async () => {
      release();
      await liking;
    });
    await settle();

    expect(ReactionsApi.likeEntry).toHaveBeenCalledWith(`server-${dayEntryId(NEWEST_DAY)}`);
    expect(barShows(tree, SECOND_NEWEST_DAY)).toBe(true);
    expect(cardIds(tree)).toEqual([dayEntryId(SECOND_NEWEST_DAY)]);
  });

  // -------------------------------------------------------------------------
  // A memory created on the capture screen (FR-012, research R5)
  // -------------------------------------------------------------------------

  /**
   * **The gap at its most visible.** Creation moved to 013's capture screen, and
   * `JournalService` emits no `entryCreated` — so nothing told this screen, and a memory saved
   * onto the very day on screen did not appear on it.
   *
   * ⚠ **Saved onto the day the Journal is already on, deliberately**, which is what makes this a
   * case about freshness rather than about FR-012: the newest day of the journal is the day on
   * screen, so nothing moves and no day change re-reads anything. The only thing that can put
   * that card on screen is the day being read again.
   */
  it('shows a memory saved onto the day already on screen', async () => {
    const tree = await render();
    expect(barShows(tree, NEWEST_DAY)).toBe(true);
    expect(cardIds(tree)).toEqual([dayEntryId(NEWEST_DAY)]);

    await leaveJournal();
    await addMemory({
      localId: 'saved-on-this-day',
      date: NEWEST_DAY,
      createdAt: momentsLater(),
      contentBlocks: note('saved on the capture screen'),
    });
    await returnToJournal();

    // Newest first, as a day has always been ordered (FR-004).
    expect(cardIds(tree)).toEqual(['saved-on-this-day', dayEntryId(NEWEST_DAY)]);
    expect(barShows(tree, NEWEST_DAY)).toBe(true);
  });

  /**
   * **FR-012.** A memory saved from the "+" on any tab lands wherever it is dated, and the
   * Journal shows **the newest day**, closing any picked month or year — the same rule as the
   * web's, and a replacement for "land on the saved memory's day".
   *
   * Everything is asked at once here because it is one behaviour: the month closes, the day is
   * the newest day of the journal, the memory is on it, and the new day is a real day of the
   * journal — a stop for ◄ ► without the calendar having been reopened.
   */
  it('closes a picked month and shows the newest day after a memory is saved (FR-012)', async () => {
    const tree = await onSeptember();

    await leaveJournal();
    await addMemory({
      localId: 'saved-on-capture',
      date: SAVED_DAY,
      createdAt: momentsLater(),
      contentBlocks: note('a memory of a day beyond the journal'),
    });
    await returnToJournal();

    expect(textsIn(tree.root)).not.toContain('September 2026');
    expect(headingLabels(tree)).toEqual([]);
    expect(barShows(tree, SAVED_DAY)).toBe(true);
    expect(cardIds(tree)).toEqual(['saved-on-capture']);
    // A real day of the journal: ◄ steps off it and ► comes back, which is the calendar index
    // having been re-read beside the day (the pair T005 merged into one function).
    expect(swipe(tree).props.hasNext).toBe(false);
    await tapDateArrow(tree, -1);
    expect(barShows(tree, NEWEST_DAY)).toBe(true);
    await tapDateArrow(tree, 1);
    expect(barShows(tree, SAVED_DAY)).toBe(true);
  });

  /**
   * **The newest day, and not the saved memory's day** — the distinction FR-012 exists to make
   * ("this replaces today's 'land on the saved memory's day'"), and the one thing the case above
   * cannot show, because there the memory *is* dated onto the newest day.
   *
   * So this one saves a memory dated into the middle of the journal. The Journal shows the newest
   * day, which does **not** hold that memory; it is on its own day, and reachable there. Recorded
   * because it is deliberate and surprising, not because it is in doubt (fix round 1, finding B).
   */
  it('shows the newest day after a save, not the day the memory is dated to (FR-012)', async () => {
    const MIDDLE_DAY = '2026-09-15';
    const tree = await onSeptember();

    await leaveJournal();
    await addMemory({
      localId: 'saved-into-the-middle',
      date: MIDDLE_DAY,
      createdAt: momentsLater(),
      contentBlocks: note('a memory of a day in the middle of the journal'),
    });
    await returnToJournal();

    // The newest day of the journal, which is three days after the memory's own.
    expect(barShows(tree, NEWEST_DAY)).toBe(true);
    expect(barShows(tree, MIDDLE_DAY)).toBe(false);
    expect(cardIds(tree)).toEqual([dayEntryId(NEWEST_DAY)]);
    expect(textsIn(tree.root)).not.toContain('September 2026');

    // And it really is on its own day, which the calendar can still reach.
    await tapDateBar(tree, NEWEST_DAY);
    await tap(tree, 'calendar-prev');
    await tap(tree, dayTileId(MIDDLE_DAY));
    expect(cardIds(tree)).toEqual(['saved-into-the-middle', dayEntryId(MIDDLE_DAY)]);
  });

  /**
   * **Discard changes nothing** (tasks.md). The control for the case above, by the same route
   * with nothing saved: the picked month is still what is on screen, and the memories under it
   * are the same ones in the same order.
   *
   * But the lists are read again all the same, because a sync could have landed while the screen
   * was away — so "nothing changed" is about where the Journal is, never about how stale it is.
   */
  it('changes nothing when the capture screen is closed with nothing saved (Discard)', async () => {
    const tree = await onSeptember();
    const september = rowsInList(tree);
    const reads = rangeReads.mock.calls.length;

    await leaveJournal();
    await returnToJournal();

    expect(textsIn(tree.root)).toContain('September 2026');
    expect(rowsInList(tree)).toEqual(september);
    expect(rangeReads.mock.calls.length).toBeGreaterThan(reads);
  });

  /**
   * **Research R5, round 4, N1.** The app syncs straight after a save, so sync status is no help
   * in telling a save from a pull — which leaves whose memory it is. A friend's memory arriving
   * in a sync while the person was away is not something they saved, and jumping the Journal to
   * the newest day over it would move them off the day they were reading.
   *
   * It must still *appear*, because the day is read again either way, and that is the half of
   * this case which proves the jump was withheld rather than the whole re-read being missed.
   */
  it('does not take a friend’s memory arriving in a sync for a save', async () => {
    const tree = await onSecondNewestDay();

    await leaveJournal();
    await addMemory({
      localId: 'pulled-from-a-friend',
      date: SECOND_NEWEST_DAY,
      createdAt: momentsLater(),
      userId: 'friend-2',
      contentBlocks: note('a friend’s memory, pulled by the sync'),
    });
    await returnToJournal();

    // Still the day they were reading, not the newest day of the journal.
    expect(barShows(tree, SECOND_NEWEST_DAY)).toBe(true);
    // And the day is fresh: the friend's memory is on it.
    expect(cardIds(tree)).toEqual(['pulled-from-a-friend', dayEntryId(SECOND_NEWEST_DAY)]);
  });

  /**
   * The second condition's own control: **`created_at` after the moment the Journal was left.**
   * An older memory of the reader's own, pulled down by a sync, is not a save either — the same
   * sync that brings a friend's memory brings the reader's own from another device.
   */
  it('does not take an older memory of the reader’s own for a save', async () => {
    const tree = await onSecondNewestDay();

    await leaveJournal();
    await addMemory({
      localId: 'pulled-from-another-phone',
      date: SECOND_NEWEST_DAY,
      // ⚠ **Written before the blur, but newer than everything else in this journal** — above
      // the 1_000_000-and-up stamps the fixture uses, and a lifetime below the clock. Both
      // halves are needed: it has to be inside the window of newest-written memories the screen
      // compares, or the case would pass because the memory was never looked at rather than
      // because its `created_at` is older than the moment the Journal was left. (Found by the
      // mutation sweep: with a stamp of 5_000 it was outside that window, and dropping the
      // `created_at` test altogether still passed.)
      createdAt: 1_500_000,
      contentBlocks: note('written on another phone, months ago'),
    });
    await returnToJournal();

    expect(barShows(tree, SECOND_NEWEST_DAY)).toBe(true);
    // On screen, and at the top of the day: it is the newest-*written* memory of this journal,
    // which is what a day's newest-first order goes by within one date (FR-004).
    expect(cardIds(tree)).toEqual(['pulled-from-another-phone', dayEntryId(SECOND_NEWEST_DAY)]);
  });

  /**
   * The third condition's own control: **the memory's `local_id` was not there when the Journal
   * was left.** It is what keeps a clock from being the whole answer — a memory already on
   * screen whose stored `created_at` is in the future (a phone whose clock was wrong when it was
   * written, or a server copy stamped ahead) is not something anybody has just saved.
   */
  it('does not take a memory that was already there for a save, whatever its created_at says', async () => {
    await addMemory({
      localId: 'stamped-in-the-future',
      date: SECOND_NEWEST_DAY,
      createdAt: Date.now() + 600_000,
      contentBlocks: note('written by a phone whose clock was wrong'),
    });

    const tree = await onSecondNewestDay();
    expect(cardIds(tree)).toEqual(['stamped-in-the-future', dayEntryId(SECOND_NEWEST_DAY)]);

    await leaveJournal();
    await returnToJournal();

    expect(barShows(tree, SECOND_NEWEST_DAY)).toBe(true);
  });

  // -------------------------------------------------------------------------
  // The rest of the freshness triggers (research R5, rounds 2–4)
  // -------------------------------------------------------------------------

  /**
   * A sync pull is the one source of new memories nobody on this phone asked for, and
   * `SYNC_COMPLETED` is the only thing that announces it. The screen already listened — to adopt
   * the server's journal id and refresh the paged feed — so this is that handler widened rather
   * than a second subscription.
   */
  it('re-reads the day and the index when a sync completes', async () => {
    const tree = await onSecondNewestDay();
    const listeners = SyncEngine.addListener.mock.calls;
    const announce = listeners[listeners.length - 1][0];

    await addMemory({
      localId: 'arrived-in-a-sync',
      date: SECOND_NEWEST_DAY,
      createdAt: momentsLater(),
      contentBlocks: note('pulled down by the sync'),
    });
    const indexes = indexReads.mock.calls.length;

    await act(async () => {
      await announce(SyncEvent.SYNC_COMPLETED);
    });
    await settle();

    expect(cardIds(tree)).toEqual(['arrived-in-a-sync', dayEntryId(SECOND_NEWEST_DAY)]);
    expect(indexReads.mock.calls.length).toBeGreaterThan(indexes);
  });

  /**
   * **The worst of the failures this task closes.** A memory deleted elsewhere — the detail view,
   * another device's delete arriving — left its card on the day, and a card still there after a
   * delete reads as a delete that failed, not as a list that is stale.
   *
   * Driven through the real service, so what is asserted is this screen listening to the event it
   * really emits. The day loses the card, and the index loses the day: ► can no longer reach it.
   */
  it('takes a deleted memory off the day, and the day off the arrows', async () => {
    const tree = await render();
    expect(cardIds(tree)).toEqual([dayEntryId(NEWEST_DAY)]);

    try {
      await act(async () => {
        await JournalService.deleteEntry(dayEntryId(NEWEST_DAY));
      });
      await settle();

      expect(cardIds(tree)).toEqual([]);
      expect(textsIn(tree.root)).toContain('No entries yet');

      // The index too: the newest day holds nothing now, so stepping back from it is a one-way
      // trip — ► has nowhere to go.
      await tapDateArrow(tree, -1);
      expect(barShows(tree, SECOND_NEWEST_DAY)).toBe(true);
      expect(swipe(tree).props.hasNext).toBe(false);
    } finally {
      const db = await DatabaseService.getDb();
      await db.runAsync(
        'UPDATE journal_entries SET deleted_at = NULL WHERE local_id = ?',
        [dayEntryId(NEWEST_DAY)],
      );
    }
  });

  /**
   * An edit saved anywhere — the capture screen, a sync — reaches the day the same way, through
   * `entryUpdated`. `useJournal` replaces the entry it holds for itself, but the day on screen is
   * a read of its own now, so the card would otherwise go on showing the memory as it was before
   * the edit.
   */
  it('redraws a memory the moment an edit to it is saved', async () => {
    const tree = await render();
    expect(cardProps(tree, dayEntryId(NEWEST_DAY)).entry.visibility).toBe('private');

    try {
      await act(async () => {
        await JournalService.updateEntry(dayEntryId(NEWEST_DAY), { visibility: 'family' });
      });
      await settle();

      // Read back out of the database, not patched in place: this is the card the day's own
      // query handed over.
      expect(cardProps(tree, dayEntryId(NEWEST_DAY)).entry.visibility).toBe('family');
    } finally {
      await DatabaseService.updateEntry(dayEntryId(NEWEST_DAY), { visibility: 'private' });
    }
  });

  /**
   * **The day the Journal lands on comes from the calendar index**, which is where everything
   * else on this screen now comes from. It used to be worked out from the paged feed, so a
   * journal whose feed could not be read at all left somebody on today — an empty page, with the
   * memories of 98 days sitting on the phone behind it.
   */
  /**
   * The other half of the landing rule, which is older than this feature and is kept: **a day
   * that already holds memories is not left behind.** It only shows itself where there is a
   * *later* day in the journal than the one the screen starts on — a memory dated ahead of today,
   * which a date picker will take and a phone with a wrong clock will write by itself.
   *
   * Found by the mutation sweep: with no journal in this file holding anything dated today, the
   * guard could be deleted and every case still passed.
   */
  it('stays on today when today holds memories, even with a later day in the journal', async () => {
    const today = toDateKey(new Date());

    await addMemory({
      localId: 'a-memory-of-today',
      date: today,
      createdAt: momentsLater(),
      contentBlocks: note('something that happened today'),
    });
    await addMemory({
      localId: 'a-memory-dated-ahead',
      date: shiftDay(today, 1),
      createdAt: momentsLater(),
      contentBlocks: note('something dated tomorrow'),
    });

    const tree = await render();

    expect(barShows(tree, today)).toBe(true);
    expect(cardIds(tree)).toEqual(['a-memory-of-today']);
  });

  it('lands on the newest day from the index, not from the page the feed loaded', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest
      .spyOn(DatabaseService, 'getEntriesByJournalId')
      .mockRejectedValue(new Error('the feed is unreadable'));

    const tree = await render();

    expect(barShows(tree, NEWEST_DAY)).toBe(true);
    expect(cardIds(tree)).toEqual([dayEntryId(NEWEST_DAY)]);
  });
});
