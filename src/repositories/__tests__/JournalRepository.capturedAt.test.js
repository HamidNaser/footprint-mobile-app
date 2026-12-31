/**
 * 098 T005/T009 (trip-locations-phone, FR-016, storage half): `journal_entries.location_captured_at`
 * has to be read back the same way through **both** of this codebase's row-mappers, or one read
 * path silently loses it -- `DatabaseService._mapEntryRow` (used by `getByLocalId`, the push
 * path) and this file's own, independent `_mapRow` (used by the raw-SQL read paths below:
 * search, date range, entries-with-media). `JournalRepository.narratorName.test.js` and
 * `DatabaseService.sharedWith.test.js` check the same "through both row mappers" property for the
 * columns 053 and 058 added; this does it for 098's.
 *
 * Each block's own `capturedAt` (inside `content_blocks`, a block's own location) needs no column
 * of its own and is checked here too, through the same raw-SQL paths.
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

jest.mock('../../sync/SyncQueue', () => ({
  SyncQueue: { enqueue: jest.fn(async () => 'op-1') },
  SyncOperationType: {
    CREATE_ENTRY: 'create_entry',
    UPDATE_ENTRY: 'update_entry',
    DELETE_ENTRY: 'delete_entry',
  },
}));

const { __freshDatabase, __rawDb } = require('../../database');
const { JournalRepository } = require('../JournalRepository');
const { DatabaseService } = require('../../services/DatabaseService');

beforeEach(async () => {
  __freshDatabase();
  await DatabaseService.initialize();
  jest.clearAllMocks();
});

describe('location_captured_at, read through the raw-SQL mapper too', () => {
  it('searchByText maps it onto location.capturedAt', async () => {
    const created = await JournalRepository.createEntry({
      journalId: 'journal-1',
      userId: 'u1',
      date: '2026-12-01',
      contentBlocks: [{ type: 'text', content: 'a trip note', order: 0 }],
      location: { lat: 38.7, lng: -9.1, name: 'Alfama', capturedAt: '2026-12-01T10:00:00.000Z' },
    });

    const [found] = await JournalRepository.searchByText('journal-1', 'trip note');

    expect(found.localId).toBe(created.localId);
    expect(found.location.capturedAt).toBe('2026-12-01T10:00:00.000Z');
  });

  it('getEntriesWithMedia maps it, and the entry-level mapper agrees', async () => {
    const created = await JournalRepository.createEntry({
      journalId: 'journal-1',
      userId: 'u1',
      date: '2026-12-01',
      contentBlocks: [{
        type: 'image',
        location: { lat: 10, lng: 20, name: 'Spot', capturedAt: '2026-12-01T08:00:00.000Z' },
        media: [{ localId: 'm1', uri: 'file:///a.jpg', type: 'image', capturedAt: '2026-12-01T08:00:00.000Z' }],
      }],
      location: { lat: 38.7, lng: -9.1, name: 'Alfama', capturedAt: '2026-12-01T10:00:00.000Z' },
    });

    const [viaMedia] = await JournalRepository.getEntriesWithMedia('journal-1');
    expect(viaMedia.localId).toBe(created.localId);
    expect(viaMedia.location.capturedAt).toBe('2026-12-01T10:00:00.000Z');
    // The block's own capturedAt (on its location, inside content_blocks) survives unchanged.
    expect(viaMedia.contentBlocks[0].location.capturedAt).toBe('2026-12-01T08:00:00.000Z');
    expect(viaMedia.contentBlocks[0].media[0].capturedAt).toBe('2026-12-01T08:00:00.000Z');

    const viaEntryMapper = await JournalRepository.getByLocalId(created.localId);
    expect(viaEntryMapper.location.capturedAt).toBe(viaMedia.location.capturedAt);
  });

  it('is absent (not a null key) from location when the entry has none', async () => {
    await JournalRepository.createEntry({
      journalId: 'journal-1',
      userId: 'u1',
      date: '2026-12-01',
      contentBlocks: [{ type: 'text', content: 'no place here', order: 0 }],
      location: { lat: 1, lng: 2, name: 'x' },
    });

    const [found] = await JournalRepository.searchByText('journal-1', 'no place here');
    expect(found.location).toEqual({ lat: 1, lng: 2, name: 'x' });
    expect('capturedAt' in found.location).toBe(false);
  });

  it('an edit that replaces the location carries its new capturedAt through both mappers', async () => {
    const created = await JournalRepository.createEntry({
      journalId: 'journal-1',
      userId: 'u1',
      date: '2026-12-01',
      contentBlocks: [{ type: 'text', content: 'edited later', order: 0 }],
      location: { lat: 1, lng: 2, name: 'old', capturedAt: '2026-12-01T09:00:00.000Z' },
    });

    await JournalRepository.update(created.localId, {
      location: { lat: 3, lng: 4, name: 'new', capturedAt: '2026-12-03T09:00:00.000Z' },
    });

    const [found] = await JournalRepository.searchByText('journal-1', 'edited later');
    expect(found.location).toEqual({ lat: 3, lng: 4, name: 'new', capturedAt: '2026-12-03T09:00:00.000Z' });

    const viaEntryMapper = await JournalRepository.getByLocalId(created.localId);
    expect(viaEntryMapper.location.capturedAt).toBe('2026-12-03T09:00:00.000Z');
  });

  it('survives reopening the database: through both row mappers', async () => {
    const created = await JournalRepository.createEntry({
      journalId: 'journal-1',
      userId: 'u1',
      date: '2026-12-01',
      contentBlocks: [{ type: 'text', content: 'a lasting trip note', order: 0 }],
      location: { lat: 38.7, lng: -9.1, name: 'Alfama', capturedAt: '2026-12-01T10:00:00.000Z' },
    });

    // Reopen: drop everything the service holds and read from the stored row only.
    DatabaseService.db = null;
    DatabaseService.initialized = false;
    await DatabaseService.initialize();

    const [viaRepository] = await JournalRepository.searchByText('journal-1', 'a lasting trip note');
    expect(viaRepository.location.capturedAt).toBe('2026-12-01T10:00:00.000Z');

    const viaService = JournalRepository._mapRow(
      __rawDb().prepare('SELECT * FROM journal_entries WHERE local_id = ?').get(created.localId)
    );
    expect(viaService.location.capturedAt).toBe('2026-12-01T10:00:00.000Z');
  });
});
