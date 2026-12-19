/**
 * 067 T036 (RED for T037): editing an EXISTING, previously-synced memory's date, time of day and
 * place (FR-008, FR-010; research R1, R7; data-model.md "Date, date precision, time of day" and
 * "Place").
 *
 * Three gaps this pins, all on `JournalRepository.update` -- the layer `CaptureScreen.js` (T033)
 * already calls with `date`, `datePrecision`, `time` and `clearLocation` (its own comment: "sent
 * only when the person actually touched them"), and all three are silently dropped today:
 *
 * - **A changed date, precision or time of day is not written to the row at all.** `update`'s
 *   `updateData` is built field by field, and none of the three is in the list -- CLAUDE.md's own
 *   flag, "the phone's saved-edits code ignores a changed date today, so it needs real work".
 * - **`clearLocation` is not recognised at all.** `update` only ever writes `location` when
 *   `updates.location !== undefined`; `clearLocation: true` sets no such key, so a removed place
 *   is neither cleared locally nor queued (research R1: "the phone's local store can hold a null
 *   place, but it is not sent").
 * - **An edit this phone has not yet pushed re-sends `time` as it stood before the edit, not as
 *   null.** Once T037 adds the column, an edit that does not touch the time must not erase a time
 *   the web set: `UpdateSyncEntry.TimeOfDay`'s own doc comment warns "a PATCH it sends must never
 *   wipe a time the web set" -- which an edit that recomputed the queued payload from a stale read
 *   of `entry.time` would do the moment it touched anything else about the memory.
 *
 * ⚠ **The real repository, the real queue and real SQLite, on purpose** -- the same harness and
 * the same reasoning `JournalRepository.update.test.js` gives: a fake `update` can only queue what
 * it was written to queue, so "the queue carries `time`" would be true of the fake by construction
 * and prove nothing. Here `expo-sqlite` (native, unloadable under jest) is replaced by Node's own
 * SQLite running production's schema, and every claim is read back out of the tables themselves.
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

jest.mock('../../services/SettingsService', () => ({
  SettingsService: {
    getStorageMode: jest.fn(async () => 'cloud_sync'),
    isSyncEnabled: jest.fn(async () => true),
    getDefaultJournalId: jest.fn(async () => 'journal-1'),
  },
  StorageMode: { LOCAL_ONLY: 'local_only', CLOUD_SYNC: 'cloud_sync' },
}));

jest.mock('../../services/FileService', () => ({
  FileService: {
    persist: jest.fn(async (uri) => uri),
    getFileInfo: jest.fn(async () => ({ size: 2048 })),
  },
  MediaType: { IMAGE: 'image', VIDEO: 'video', AUDIO: 'audio' },
}));

// SyncEngine is stubbed, as in JournalRepository.update.test.js: what gets queued is this file's
// business, what a push does with it is SyncEngine.dateTimePlaceSync.test.js's.
jest.mock('../../sync/SyncEngine', () => ({
  SyncEngine: { sync: jest.fn(async () => ({})) },
  SyncEvent: { SYNC_COMPLETED: 'sync_completed' },
}));

const { __freshDatabase, __rawDb } = require('../../database');
const { JournalRepository } = require('../JournalRepository');
const { DatabaseService } = require('../../services/DatabaseService');
const { SyncQueue, SyncOperationType } = require('../../sync/SyncQueue');
const { SettingsService } = require('../../services/SettingsService');

const BLOCKS = [{ type: 'text', content: 'the quay at dusk', order: 0 }];

const queuedPayload = () => {
  const row = __rawDb()
    .prepare('SELECT payload FROM sync_queue ORDER BY rowid DESC LIMIT 1')
    .get();
  return row ? JSON.parse(row.payload) : null;
};

const storedRow = (localId) =>
  __rawDb().prepare('SELECT * FROM journal_entries WHERE local_id = ?').get(localId);

/** A memory saved on this phone and not yet uploaded: no server id, a pending create queued. */
const savedOnThisPhone = () =>
  JournalRepository.createEntry({
    journalId: 'journal-1',
    userId: 'user-1',
    date: '2026-11-08',
    contentBlocks: BLOCKS,
    visibility: 'family',
  });

/** A memory the server holds, as a pull leaves it. */
const heldByTheServer = (overrides = {}) =>
  JournalRepository.createFromServer({
    id: 'srv-1',
    journalId: 'journal-1',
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

describe('editing date, precision and time of day (FR-008, FR-009)', () => {
  it('writes the new date, precision and time of day to the row', async () => {
    const entry = await heldByTheServer();

    const updated = await JournalRepository.update(entry.localId, {
      date: '2026-12-25',
      datePrecision: 'day',
      time: { hour: 15, minute: 40 },
    });

    expect(updated.date).toBe('2026-12-25');
    expect(updated.datePrecision).toBe('day');
    expect(updated.time).toEqual({ hour: 15, minute: 40 });

    const row = storedRow(entry.localId);
    expect(row.date).toBe('2026-12-25');
    expect(row.date_precision).toBe('day');

    // A re-read through the same mapper the Journal's feed and the push path use -- a column
    // that is written and never mapped back never reaches either (DatabaseService._mapEntryRow's
    // own repeated-failure note).
    const reread = await JournalRepository.getByLocalId(entry.localId);
    expect(reread.date).toBe('2026-12-25');
    expect(reread.datePrecision).toBe('day');
    expect(reread.time).toEqual({ hour: 15, minute: 40 });
  });

  it('queues exactly one UPDATE_ENTRY carrying the new date, precision and time', async () => {
    const entry = await heldByTheServer();

    await JournalRepository.update(entry.localId, {
      date: '2026-12-25',
      datePrecision: 'day',
      time: { hour: 15, minute: 40 },
    });

    const ops = await SyncQueue.getPendingOperations();
    expect(ops).toHaveLength(1);
    expect(ops[0].type).toBe(SyncOperationType.UPDATE_ENTRY);
    expect(ops[0].serverId).toBe('srv-1');

    expect(queuedPayload()).toEqual(
      expect.objectContaining({
        date: '2026-12-25',
        datePrecision: 'day',
        time: { hour: 15, minute: 40 },
      }),
    );
  });

  it('a year- or month-only memory keeps its precision when only the time changes (data-model.md)', async () => {
    const entry = await heldByTheServer({ datePrecision: 'month', date: '2019-03-01' });

    await JournalRepository.update(entry.localId, { time: { hour: 9, minute: 0 } });

    const row = storedRow(entry.localId);
    expect(row.date).toBe('2019-03-01');
    expect(row.date_precision).toBe('month');
  });

  it('keeps the previously known time of day on an edit that does not touch it', async () => {
    // Anti-regression for UpdateSyncEntry.TimeOfDay's own warning: "a PATCH it sends must never
    // wipe a time the web set." A pull already carried a time this phone did not set itself --
    // an unrelated edit (adding a word) must still send that same time, not null.
    const entry = await heldByTheServer({ timeOfDay: '09:05' });
    expect((await JournalRepository.getByLocalId(entry.localId)).time).toEqual({ hour: 9, minute: 5 });

    await JournalRepository.update(entry.localId, {
      contentBlocks: [{ type: 'text', content: 'the quay at dusk, tide out', order: 0 }],
    });

    expect(queuedPayload().time).toEqual({ hour: 9, minute: 5 });
    expect(storedRow(entry.localId)).toEqual(
      expect.objectContaining({ time_of_day: '09:05' }),
    );
  });
});

describe("removing a memory's place (clearLocation, research R1, contracts/api.md)", () => {
  const place = { lat: 38.7, lng: -9.1, name: 'Alfama' };

  it('clears the local location when clearLocation is sent', async () => {
    const entry = await heldByTheServer({ location: place });
    expect((await JournalRepository.getByLocalId(entry.localId)).location).toEqual(place);

    const updated = await JournalRepository.update(entry.localId, { clearLocation: true });

    expect(updated.location).toBeNull();
    const row = storedRow(entry.localId);
    expect(row.location_lat).toBeNull();
    expect(row.location_lng).toBeNull();
    expect(row.location_name).toBeNull();
  });

  it('queues the UPDATE_ENTRY carrying clearLocation, not a location the row no longer has', async () => {
    const entry = await heldByTheServer({ location: place });

    await JournalRepository.update(entry.localId, { clearLocation: true });

    // `clearLocation` is not the same thing as "sent no location" (research R1: "a separate flag
    // cannot be confused with not sent") -- it has to survive on the queued operation as its own
    // fact, carried the same way `baseUpdatedAt` is (JournalRepository.js's own comment on that
    // field), because the push path re-reads the row fresh and a row with no location looks
    // identical whether it never had one or was just cleared.
    expect(queuedPayload()).toEqual(expect.objectContaining({ clearLocation: true }));
  });

  it('does not clear the location on an edit that never mentions clearLocation', async () => {
    const entry = await heldByTheServer({ location: place });

    await JournalRepository.update(entry.localId, { contentBlocks: BLOCKS });

    expect((await JournalRepository.getByLocalId(entry.localId)).location).toEqual(place);
    expect(queuedPayload()).not.toHaveProperty('clearLocation');
  });

  it('replaces rather than clears when a new place is sent instead', async () => {
    const entry = await heldByTheServer({ location: place });
    const newPlace = { lat: 41.1, lng: -8.6, name: 'Ribeira' };

    const updated = await JournalRepository.update(entry.localId, { location: newPlace });

    expect(updated.location).toEqual(newPlace);
    expect(queuedPayload()).not.toHaveProperty('clearLocation');
  });
});

describe('date, time and place on a memory not yet synced (consistent with the CREATE-carries-it rule)', () => {
  it('stores the edit locally and queues nothing, leaving the pending CREATE to carry it', async () => {
    const entry = await savedOnThisPhone();

    await JournalRepository.update(entry.localId, {
      date: '2026-12-25',
      datePrecision: 'day',
      time: { hour: 15, minute: 40 },
      clearLocation: true,
    });

    const row = storedRow(entry.localId);
    expect(row.date).toBe('2026-12-25');

    const ops = await SyncQueue.getPendingOperations();
    expect(ops).toHaveLength(1);
    expect(ops[0].type).toBe(SyncOperationType.CREATE_ENTRY);
  });
});
