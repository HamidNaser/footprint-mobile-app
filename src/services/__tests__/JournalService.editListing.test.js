/**
 * 067 T038: confirms an edited memory appears at its new date and place in the phone's own
 * listings after Save, and at neither the old date nor the old place, in any of them
 * (FR-011, SC-003) -- a GREEN confirmation, not RED/implement. Tasks 33, 35 and 37 already built
 * every piece; this file is the seam that connects them, driven through production code rather
 * than through a new one.
 *
 * **What "the phone's calendar" means here, and why one query proves it.** The Journal's own
 * day view and month/year calendar are not a materialised index that a write could leave
 * stale -- `DatabaseService.getEntriesInRange` and `DatabaseService.getCalendarIndexRows` read
 * `journal_entries` directly (`DatabaseService.js`'s own comment: "these two read the database
 * directly ... no screen may answer either question by filtering `allEntries`"), and
 * `JournalScreen.reloadDay`/`loadCalendarIndex` call exactly those two functions. So once
 * `JournalRepository.update` (Task 37) writes the new `date`/`date_precision`/location columns
 * to the row -- proven against real SQLite in `JournalRepository.dateTimePlace.test.js` -- the
 * very next read of either query already reflects it, in the same operation, with no separate
 * rebuild step (CLAUDE.md, "Derived data: writes update it immediately"). What had not been
 * exercised anywhere is that chain end to end: `JournalService.updateEntry` (what
 * `useJournal`/`CaptureScreen`'s Save actually calls, per Task 33 and Task 35) really does reach
 * the real `JournalRepository.update`, which really does leave the two calendar queries reading
 * the new day and nothing of the old one. This file drives that whole chain, over the real
 * repository and real SQLite -- nothing here is a fake that could only prove it was told to.
 *
 * **Why "Places" is not re-proven here.** The phone's Places screen holds no local index at
 * all: it reads `PlacesApi.getPlaces()` every time (`PlacesScreen.js`), which answers from the
 * backend's own derived `place_memories` collection -- a different repository's `CLAUDE.md`
 * already states the rule that collection must honour ("writes update it immediately") and
 * owns the tests for it. The one thing this repo controls and can prove is that the phone sends
 * the server the *full* new state the moment Save completes -- the new place, or its removal --
 * so that re-derivation has correct material to work from. That is already proven, over the
 * real `SyncEngine`, by `SyncEngine.dateTimePlaceSync.test.js` (the batch payload carries the
 * queued snapshot verbatim; `clearLocation` survives the single-operation fallback too). The
 * last test below adds the one missing link in that chain on the write side: that the payload
 * `JournalRepository.update` enqueues for the push -- reached from `JournalService.updateEntry`,
 * not poked at directly -- really does carry the new place or its removal, not the old one.
 *
 * ⚠ **Real repository, real queue, real SQLite, on purpose** -- the same reasoning
 * `JournalRepository.dateTimePlace.test.js` and `DatabaseService.calendar.test.js` give: a fake
 * repository or a fake calendar query could only answer what it was written to answer, and
 * would prove nothing about whether a write and a read agree with each other. `expo-sqlite`
 * (native, unloadable under jest) is replaced by Node's own SQLite running production's schema;
 * every claim below is read back out of the tables through the production query functions.
 */

jest.mock('../../database', () => {
  const { DatabaseSync } = require('node:sqlite');
  const { CREATE_TABLES, CREATE_INDEXES } = require('../../database/schema');

  let raw = null;

  const bind = (params = []) => params.map((p) => (p === undefined ? null : p));

  const connection = {
    execAsync: async (sql) => raw.exec(sql),
    runAsync: async (sql, params) => raw.prepare(sql).run(...bind(params)),
    getFirstAsync: async (sql, params) => raw.prepare(sql).get(...bind(params)) ?? null,
    getAllAsync: async (sql, params) => raw.prepare(sql).all(...bind(params)),
    closeAsync: async () => {},
  };

  return {
    __rawDb: () => raw,
    __freshDatabase: () => {
      if (raw) raw.close();
      raw = new DatabaseSync(':memory:');
      for (const create of Object.values(CREATE_TABLES)) raw.exec(create);
      for (const index of CREATE_INDEXES) raw.exec(index);
      return raw;
    },
    getDatabase: async () => connection,
    initializeDatabase: async () => connection,
    clearDatabase: async () => {},
    closeDatabase: async () => {},
    getDatabaseStats: async () => ({}),
  };
});

jest.mock('../SettingsService', () => ({
  SettingsService: {
    getStorageMode: jest.fn(async () => 'cloud_sync'),
    isSyncEnabled: jest.fn(async () => true),
    getDefaultJournalId: jest.fn(async () => 'journal-1'),
  },
  StorageMode: { LOCAL_ONLY: 'local_only', CLOUD_SYNC: 'cloud_sync' },
}));

jest.mock('../FileService', () => ({
  FileService: {
    persist: jest.fn(async (uri) => uri),
    getFileInfo: jest.fn(async () => ({ size: 2048 })),
  },
  MediaType: { IMAGE: 'image', VIDEO: 'video', AUDIO: 'audio' },
}));

// `JournalService.updateEntry` fires a sync in the background on every successful edit
// (`_syncNow`) -- fire-and-forget, with every error swallowed, exactly as it is in production.
// Stubbed here for the same reason `JournalRepository.dateTimePlace.test.js` stubs it: what a
// push does with the queued operation is `SyncEngine.dateTimePlaceSync.test.js`'s business, not
// this file's -- this file is about what lands in the row and the queue the moment Save
// resolves, before any network round trip.
jest.mock('../../sync/SyncEngine', () => ({
  SyncEngine: { sync: jest.fn(async () => ({})) },
  SyncEvent: { SYNC_COMPLETED: 'sync_completed' },
}));

const { __freshDatabase, __rawDb } = require('../../database');
const { JournalService } = require('../JournalService');
const { JournalRepository } = require('../../repositories/JournalRepository');
const { DatabaseService } = require('../DatabaseService');
const { SyncQueue } = require('../../sync/SyncQueue');
const { SettingsService } = require('../SettingsService');

const BLOCKS = [{ type: 'text', content: 'the quay at dusk', order: 0 }];
const JOURNAL_ID = 'journal-1';
const OLD_PLACE = { lat: 38.7, lng: -9.1, name: 'Alfama' };
const NEW_PLACE = { lat: 41.1, lng: -8.6, name: 'Ribeira' };

const queuedPayload = () => {
  const row = __rawDb()
    .prepare('SELECT payload FROM sync_queue ORDER BY rowid DESC LIMIT 1')
    .get();
  return row ? JSON.parse(row.payload) : null;
};

/** A memory the server holds, as a pull leaves it -- the shape every case below edits. */
const heldByTheServer = (overrides = {}) =>
  JournalRepository.createFromServer({
    id: 'srv-1',
    journalId: JOURNAL_ID,
    userId: 'user-1',
    date: '2026-11-08',
    contentBlocks: BLOCKS,
    visibility: 'family',
    updatedAt: '2026-11-08T17:42:09.123Z',
    ...overrides,
  });

beforeEach(async () => {
  __freshDatabase();
  await DatabaseService.initialize();
  jest.clearAllMocks();
  SettingsService.isSyncEnabled.mockResolvedValue(true);
});

describe('the day view (DatabaseService.getEntriesInRange, what JournalScreen.reloadDay runs)', () => {
  it('the memory leaves its old day and appears on the new one, with the new place, the moment Save resolves', async () => {
    const entry = await heldByTheServer({ date: '2026-11-08', location: OLD_PLACE });

    // What CaptureScreen's Save calls in production (Task 33/35: `useJournal().updateEntry` ->
    // `JournalService.updateEntry`), not `JournalRepository.update` directly -- the one hop
    // `JournalRepository.dateTimePlace.test.js` does not cover.
    await JournalService.updateEntry(entry.localId, {
      date: '2026-12-25',
      datePrecision: 'day',
      location: NEW_PLACE,
    });

    const oldDay = await DatabaseService.getEntriesInRange(JOURNAL_ID, '2026-11-08', '2026-11-08', null, 'DESC');
    expect(oldDay.map((e) => e.localId)).not.toContain(entry.localId);

    const newDay = await DatabaseService.getEntriesInRange(JOURNAL_ID, '2026-12-25', '2026-12-25', null, 'DESC');
    expect(newDay).toHaveLength(1);
    expect(newDay[0].localId).toBe(entry.localId);
    expect(newDay[0].date).toBe('2026-12-25');
    expect(newDay[0].location).toEqual(NEW_PLACE);
  });

  it('a removed place is gone from the day view too, not left showing the old one', async () => {
    const entry = await heldByTheServer({ date: '2026-11-08', location: OLD_PLACE });

    await JournalService.updateEntry(entry.localId, { clearLocation: true });

    const [found] = await DatabaseService.getEntriesInRange(JOURNAL_ID, '2026-11-08', '2026-11-08', null, 'DESC');
    expect(found.location).toBeNull();
  });

  it('two memories on the same old day: only the edited one moves, the other stays exactly where it was', async () => {
    const edited = await heldByTheServer({ date: '2026-11-08', location: OLD_PLACE });
    const untouched = await JournalRepository.createFromServer({
      id: 'srv-2',
      journalId: JOURNAL_ID,
      userId: 'user-1',
      date: '2026-11-08',
      contentBlocks: BLOCKS,
      visibility: 'family',
      updatedAt: '2026-11-08T17:42:09.123Z',
      location: OLD_PLACE,
    });

    await JournalService.updateEntry(edited.localId, { date: '2026-12-25', clearLocation: true });

    const oldDay = await DatabaseService.getEntriesInRange(JOURNAL_ID, '2026-11-08', '2026-11-08', null, 'DESC');
    expect(oldDay.map((e) => e.localId)).toEqual([untouched.localId]);
    expect(oldDay[0].location).toEqual(OLD_PLACE);

    const newDay = await DatabaseService.getEntriesInRange(JOURNAL_ID, '2026-12-25', '2026-12-25', null, 'DESC');
    expect(newDay.map((e) => e.localId)).toEqual([edited.localId]);
  });
});

describe("the calendar's faded-day index (DatabaseService.getCalendarIndexRows, what JournalScreen.loadCalendarIndex feeds buildIndex)", () => {
  it('the old day drops out of the index once it holds nothing, and the new day appears in it', async () => {
    const entry = await heldByTheServer({ date: '2026-11-08' });

    const before = await DatabaseService.getCalendarIndexRows(JOURNAL_ID);
    expect(before).toEqual(
      expect.arrayContaining([expect.objectContaining({ day: '2026-11-08', count: 1 })]),
    );

    await JournalService.updateEntry(entry.localId, { date: '2026-12-25', datePrecision: 'day' });

    const after = await DatabaseService.getCalendarIndexRows(JOURNAL_ID);
    expect(after.find((row) => row.day === '2026-11-08')).toBeUndefined();
    expect(after).toEqual(
      expect.arrayContaining([expect.objectContaining({ day: '2026-12-25', count: 1 })]),
    );
  });
});

describe('the one thing the phone owes every other list -- Family/Friends calendar and Places are both server-derived (JournalCalendarService, PlacesApi), so the phone\'s own contribution is sending the full new state for the server to re-derive from', () => {
  it('queues exactly one UPDATE_ENTRY carrying the new date and the new place, reached through JournalService.updateEntry', async () => {
    const entry = await heldByTheServer({ date: '2026-11-08', location: OLD_PLACE });

    await JournalService.updateEntry(entry.localId, {
      date: '2026-12-25',
      datePrecision: 'day',
      location: NEW_PLACE,
    });

    const ops = await SyncQueue.getPendingOperations();
    expect(ops).toHaveLength(1);
    expect(ops[0].serverId).toBe('srv-1');
    expect(queuedPayload()).toEqual(
      expect.objectContaining({ date: '2026-12-25', location: NEW_PLACE }),
    );
  });

  it('queues clearLocation, not a location the row no longer has, when the place is removed instead', async () => {
    const entry = await heldByTheServer({ date: '2026-11-08', location: OLD_PLACE });

    await JournalService.updateEntry(entry.localId, { clearLocation: true });

    expect(queuedPayload()).toEqual(expect.objectContaining({ clearLocation: true }));
  });
});
