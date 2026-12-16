/**
 * 058 T002: `journal_entries.shared_with`, the people a memory is shared with when its
 * visibility is 'custom' (FR-007, US3 acceptance 3). Driven over a real SQLite engine so the
 * round trip -- insert, update, read back, reopen -- is checked rather than the intent.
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
  visibility: 'custom',
  ...overrides,
});

beforeEach(async () => {
  __freshDatabase();
  DatabaseService.db = null;
  DatabaseService.initialized = false;
  await DatabaseService.initialize();
});

describe('sharedWith round trip', () => {
  it('writes a list as JSON and reads the same array back', async () => {
    await DatabaseService.insertEntry(entry({ sharedWith: ['u1', 'u2'] }));

    const stored = __rawDb().prepare('SELECT shared_with FROM journal_entries').get();
    expect(JSON.parse(stored.shared_with)).toEqual(['u1', 'u2']);
    expect((await DatabaseService.getEntryByLocalId('local-1')).sharedWith).toEqual(['u1', 'u2']);
  });

  it('is null, not undefined, when the entry has none', async () => {
    await DatabaseService.insertEntry(entry({ visibility: 'family' }));

    expect((await DatabaseService.getEntryByLocalId('local-1')).sharedWith).toBeNull();
    expect(__rawDb().prepare('SELECT shared_with FROM journal_entries').get().shared_with).toBeNull();
  });

  it('stores an explicit null as null', async () => {
    await DatabaseService.insertEntry(entry({ sharedWith: null }));
    expect((await DatabaseService.getEntryByLocalId('local-1')).sharedWith).toBeNull();
  });

  it('update sets it, replaces it and clears it', async () => {
    await DatabaseService.insertEntry(entry({ visibility: 'family' }));

    await DatabaseService.updateEntry('local-1', { sharedWith: ['u1'] });
    expect((await DatabaseService.getEntryByLocalId('local-1')).sharedWith).toEqual(['u1']);

    await DatabaseService.updateEntry('local-1', { sharedWith: ['u2', 'u3'] });
    expect((await DatabaseService.getEntryByLocalId('local-1')).sharedWith).toEqual(['u2', 'u3']);

    await DatabaseService.updateEntry('local-1', { sharedWith: null });
    expect((await DatabaseService.getEntryByLocalId('local-1')).sharedWith).toBeNull();
  });

  it('an update that does not mention it leaves it alone', async () => {
    await DatabaseService.insertEntry(entry({ sharedWith: ['u1'] }));
    await DatabaseService.updateEntry('local-1', { visibility: 'custom' });
    expect((await DatabaseService.getEntryByLocalId('local-1')).sharedWith).toEqual(['u1']);
  });

  it('survives reopening: the stored column alone is enough, through both row mappers', async () => {
    await DatabaseService.insertEntry(entry({ sharedWith: ['u1', 'u2'] }));

    // Reopen: drop everything the service might hold and read from the stored row only.
    DatabaseService.db = null;
    DatabaseService.initialized = false;
    await DatabaseService.initialize();

    expect((await DatabaseService.getEntryByLocalId('local-1')).sharedWith).toEqual(['u1', 'u2']);
    const viaRepository = JournalRepository._mapRow(
      __rawDb().prepare('SELECT * FROM journal_entries WHERE local_id = ?').get('local-1')
    );
    expect(viaRepository.sharedWith).toEqual(['u1', 'u2']);
  });
});
