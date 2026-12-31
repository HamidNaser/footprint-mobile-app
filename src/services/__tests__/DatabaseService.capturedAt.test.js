/**
 * 098 T005/T009 (trip-locations-phone, FR-016, storage half): "Every captured place MUST be sent
 * with the date and time the position was taken..." -- storage is the precondition for sending
 * it. `journal_entries.location_captured_at` holds the UTC instant the device's GPS reported the
 * entry's own position, exactly as recorded.
 *
 * Driven over a real SQLite engine so the round trip -- insert, update, read back, reopen -- is
 * checked rather than the intent, as `DatabaseService.sharedWith.test.js` does for shared_with.
 *
 * Each block's own `capturedAt` (inside `content_blocks`, a block's own location) needs no column
 * of its own -- schema-less JSON -- but is checked here too, end to end, so nothing in the write
 * or read path silently truncates or drops it.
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

const { __freshDatabase, __rawDb } = require('../../database');
const { DatabaseService } = require('../DatabaseService');
const { JournalRepository } = require('../../repositories/JournalRepository');

const entry = (overrides = {}) => ({
  localId: 'local-1',
  journalId: 'journal-1',
  userId: 'me',
  date: '2026-12-01',
  contentBlocks: [],
  visibility: 'private',
  ...overrides,
});

beforeEach(async () => {
  __freshDatabase();
  DatabaseService.db = null;
  DatabaseService.initialized = false;
  await DatabaseService.initialize();
});

describe('location_captured_at round trip (entry)', () => {
  it('writes the UTC instant and reads it back as location.capturedAt', async () => {
    await DatabaseService.insertEntry(entry({
      location: { lat: 38.7, lng: -9.1, name: 'Alfama', capturedAt: '2026-12-01T10:00:00.000Z' },
    }));

    const stored = __rawDb().prepare('SELECT location_captured_at FROM journal_entries').get();
    expect(stored.location_captured_at).toBe('2026-12-01T10:00:00.000Z');
    expect((await DatabaseService.getEntryByLocalId('local-1')).location.capturedAt).toBe(
      '2026-12-01T10:00:00.000Z'
    );
  });

  it('is null, not a guessed value, for a location with no capturedAt', async () => {
    await DatabaseService.insertEntry(entry({ location: { lat: 1, lng: 2, name: 'x' } }));

    expect(
      __rawDb().prepare('SELECT location_captured_at FROM journal_entries').get().location_captured_at
    ).toBeNull();
    const mapped = await DatabaseService.getEntryByLocalId('local-1');
    expect(mapped.location).toEqual({ lat: 1, lng: 2, name: 'x' });
    expect('capturedAt' in mapped.location).toBe(false);
  });

  it('is null for an entry with no location at all', async () => {
    await DatabaseService.insertEntry(entry());
    expect((await DatabaseService.getEntryByLocalId('local-1')).location).toBeNull();
  });

  it('update sets it alongside a new location', async () => {
    await DatabaseService.insertEntry(entry({ location: { lat: 1, lng: 2, name: 'x' } }));

    await DatabaseService.updateEntry('local-1', {
      location: { lat: 3, lng: 4, name: 'y', capturedAt: '2026-12-02T09:00:00.000Z' },
    });

    const mapped = await DatabaseService.getEntryByLocalId('local-1');
    expect(mapped.location).toEqual({
      lat: 3, lng: 4, name: 'y', capturedAt: '2026-12-02T09:00:00.000Z',
    });
  });

  it('clears a stale instant when the location is rewritten with none of its own', async () => {
    await DatabaseService.insertEntry(entry({
      location: { lat: 1, lng: 2, name: 'x', capturedAt: '2026-12-01T09:00:00.000Z' },
    }));

    // A new location replacing the old one must not keep the old position's instant attached
    // to the new spot.
    await DatabaseService.updateEntry('local-1', { location: { lat: 3, lng: 4, name: 'y' } });

    expect(
      __rawDb().prepare('SELECT location_captured_at FROM journal_entries').get().location_captured_at
    ).toBeNull();
  });

  it('an update that does not mention location leaves it alone', async () => {
    await DatabaseService.insertEntry(entry({
      location: { lat: 1, lng: 2, name: 'x', capturedAt: '2026-12-01T09:00:00.000Z' },
    }));

    await DatabaseService.updateEntry('local-1', { visibility: 'family' });

    expect((await DatabaseService.getEntryByLocalId('local-1')).location.capturedAt).toBe(
      '2026-12-01T09:00:00.000Z'
    );
  });

  it('survives reopening: the stored column alone is enough, through both row mappers', async () => {
    await DatabaseService.insertEntry(entry({
      location: { lat: 1, lng: 2, name: 'x', capturedAt: '2026-12-01T09:00:00.000Z' },
    }));

    // Reopen: drop everything the service might hold and read from the stored row only.
    DatabaseService.db = null;
    DatabaseService.initialized = false;
    await DatabaseService.initialize();

    expect((await DatabaseService.getEntryByLocalId('local-1')).location.capturedAt).toBe(
      '2026-12-01T09:00:00.000Z'
    );
    const viaRepository = JournalRepository._mapRow(
      __rawDb().prepare('SELECT * FROM journal_entries WHERE local_id = ?').get('local-1')
    );
    expect(viaRepository.location.capturedAt).toBe('2026-12-01T09:00:00.000Z');
  });
});

describe("a block's own capturedAt inside content_blocks (no schema change, but must round-trip)", () => {
  it('survives insert and read-back unchanged, on the block location and on its media', async () => {
    const blocks = [
      {
        type: 'image',
        location: { lat: 10, lng: 20, name: 'Spot', capturedAt: '2026-12-01T08:00:00.000Z' },
        media: [{ localId: 'm1', uri: 'file:///a.jpg', capturedAt: '2026-12-01T08:00:00.000Z' }],
      },
    ];
    await DatabaseService.insertEntry(entry({ contentBlocks: blocks }));

    const mapped = await DatabaseService.getEntryByLocalId('local-1');
    expect(mapped.contentBlocks[0].location.capturedAt).toBe('2026-12-01T08:00:00.000Z');
    expect(mapped.contentBlocks[0].media[0].capturedAt).toBe('2026-12-01T08:00:00.000Z');
  });
});
