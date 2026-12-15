/**
 * 053 T024: `journal_entries.narrator_name`, the narrator's current name off a pulled entry's
 * `storyOf`, used by `JournalComposeModal`'s locked "<name> can always see it." line on the
 * recorder's own edit screen.
 *
 * The Hub sends `storyOf` only to the recorder and the narrator, and sync's own pull
 * (`GetChangedSinceAsync`) only ever returns entries this account owns -- so on this phone
 * `storyOf` can only ever describe an entry this account recorded about somebody else, never
 * one this account narrates. Driven over a real SQLite engine, as
 * `JournalRepository.serverUpdatedAt.test.js` is, so the round trip is checked rather than the
 * intent.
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

/** A server copy of a recorded story, as `JournalApi` hands one to the repository on a pull. */
const serverEntry = (overrides = {}) => ({
  id: 'srv-1',
  journalId: 'journal-1',
  userId: 'sara',
  date: '2026-11-08',
  contentBlocks: [{ type: 'text', content: "Omar's story, recorded by Sara", order: 0 }],
  visibility: 'family',
  createdAt: '2026-11-08T09:00:00.000Z',
  updatedAt: '2026-11-08T09:30:00.000Z',
  storyOf: { id: 'omar', name: 'Omar', isMe: false },
  ...overrides,
});

const storedRow = (localId) =>
  __rawDb().prepare('SELECT * FROM journal_entries WHERE local_id = ?').get(localId);

beforeEach(async () => {
  __freshDatabase();
  await DatabaseService.initialize();
  jest.clearAllMocks();
});

describe('narrator_name, from storyOf on a pull', () => {
  it('createFromServer stores the narrator\'s name off storyOf', async () => {
    const entry = await JournalRepository.createFromServer(serverEntry());

    expect(storedRow(entry.localId).narrator_name).toBe('Omar');
  });

  it('is null for an ordinary entry that carries no storyOf at all', async () => {
    const entry = await JournalRepository.createFromServer(serverEntry({ storyOf: undefined }));

    expect(storedRow(entry.localId).narrator_name).toBeNull();
  });

  it('is null when storyOf is present but the name could not be resolved', async () => {
    const entry = await JournalRepository.createFromServer(
      serverEntry({ storyOf: { id: 'omar', name: null, isMe: false } })
    );

    expect(storedRow(entry.localId).narrator_name).toBeNull();
  });

  it('applyServerUpdate keeps it in step with a later copy\'s storyOf', async () => {
    const entry = await JournalRepository.createFromServer(serverEntry({ storyOf: undefined }));
    expect(storedRow(entry.localId).narrator_name).toBeNull();

    await JournalRepository.applyServerUpdate(entry.localId, {
      contentBlocks: serverEntry().contentBlocks,
      visibility: 'family',
      narratorName: 'Omar',
    });

    expect(storedRow(entry.localId).narrator_name).toBe('Omar');
  });

  it('reaches the app as camelCase narratorName, null rather than undefined when absent', async () => {
    const entry = await JournalRepository.createFromServer(serverEntry());
    const mapped = await DatabaseService.getEntryByLocalId(entry.localId);
    expect(mapped.narratorName).toBe('Omar');

    const plain = await JournalRepository.createFromServer(serverEntry({ storyOf: undefined }));
    const mappedPlain = await DatabaseService.getEntryByLocalId(plain.localId);
    expect(mappedPlain.narratorName).toBeNull();
    expect('narratorName' in mappedPlain).toBe(true);
  });
});
