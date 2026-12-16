/**
 * 058 T003: the chosen people travel with `visibility = 'custom'`, and only with it (FR-006,
 * FR-011, data-model `sharedWith`).
 *
 * - A save fixes the list as given; a later change to a group cannot reach it (FR-006).
 * - Picking one of the four words clears it. A new list says `audienceChanged` for a memory the
 *   server holds, so the push tells the server the person really picked someone else.
 * - An edit that names no audience leaves both the word and the list exactly as they are
 *   (FR-011: editing must not change who can see it).
 * - A server copy brings its own list, and its word and list land together -- never a local
 *   list under a server word, never a server list under a local word.
 *
 * Real repository, real queue and real SQLite (Node's engine under production's schema), as
 * `JournalRepository.update.test.js` does, so every claim is read back from the stored row.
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

const { __freshDatabase, __rawDb } = require('../../database');
const { JournalRepository } = require('../JournalRepository');
const { DatabaseService } = require('../../services/DatabaseService');
const { SyncQueue, SyncOperationType } = require('../../sync/SyncQueue');

const BLOCKS = [{ type: 'text', content: 'the quay at dusk', order: 0 }];
const EDITED = [{ type: 'text', content: 'the quay at dusk, tide out', order: 0 }];
const AUNTS = ['user-a', 'user-b'];
const COUSINS = ['user-c'];

const storedRow = (localId) =>
  __rawDb().prepare('SELECT * FROM journal_entries WHERE local_id = ?').get(localId);

const storedList = (localId) => {
  const raw = storedRow(localId).shared_with;
  return raw == null ? null : JSON.parse(raw);
};

const lastQueuedUpdate = async () => {
  const ops = await SyncQueue.getPendingOperations();
  return ops.filter((o) => o.type === SyncOperationType.UPDATE_ENTRY).pop();
};

const saveOnThisPhone = (extra = {}) =>
  JournalRepository.createEntry({
    journalId: 'journal-1',
    userId: 'user-1',
    date: '2026-11-08',
    contentBlocks: BLOCKS,
    ...extra,
  });

const heldByTheServer = (extra = { visibility: 'family' }) =>
  JournalRepository.createFromServer({
    id: 'srv-1',
    journalId: 'journal-1',
    userId: 'user-1',
    date: '2026-11-08',
    contentBlocks: BLOCKS,
    updatedAt: '2026-11-08T17:42:09.123Z',
    ...extra,
  });

beforeEach(async () => {
  __freshDatabase();
  await DatabaseService.initialize();
  jest.clearAllMocks();
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('createEntry', () => {
  it('stores the list with custom', async () => {
    const entry = await saveOnThisPhone({ visibility: 'custom', sharedWith: AUNTS });

    expect(entry.sharedWith).toEqual(AUNTS);
    expect(storedRow(entry.localId).visibility).toBe('custom');
    expect(storedList(entry.localId)).toEqual(AUNTS);
  });

  it('puts the list on the queued create', async () => {
    const entry = await saveOnThisPhone({ visibility: 'custom', sharedWith: AUNTS });
    const ops = await SyncQueue.getPendingOperations();
    const create = ops.find((o) => o.type === SyncOperationType.CREATE_ENTRY && o.entityId === entry.localId);
    expect(create.data.sharedWith).toEqual(AUNTS);
  });

  it('stores no list with one of the four words, even if one was handed over', async () => {
    for (const word of ['private', 'family', 'friends', 'family_friends']) {
      const entry = await saveOnThisPhone({ visibility: word, sharedWith: AUNTS });
      expect(entry.sharedWith).toBeNull();
      expect(storedList(entry.localId)).toBeNull();
    }
  });

  it('fixes the list as it was when saved: changing the array afterwards changes nothing (FR-006)', async () => {
    const group = [...AUNTS];
    const entry = await saveOnThisPhone({ visibility: 'custom', sharedWith: group });
    group.push('user-z');

    expect(storedList(entry.localId)).toEqual(AUNTS);
    expect(entry.sharedWith).toEqual(AUNTS);
  });
});

describe('update', () => {
  it('a word clears the list', async () => {
    const entry = await heldByTheServer({ visibility: 'custom', sharedWith: AUNTS });

    await JournalRepository.update(entry.localId, { visibility: 'friends' });

    expect(storedRow(entry.localId).visibility).toBe('friends');
    expect(storedList(entry.localId)).toBeNull();
    expect(storedRow(entry.localId).audience_changed).toBe(1);
  });

  it('a new list is stored and says audienceChanged for a memory the server holds', async () => {
    const entry = await heldByTheServer({ visibility: 'custom', sharedWith: AUNTS });

    await JournalRepository.update(entry.localId, { visibility: 'custom', sharedWith: COUSINS });

    expect(storedList(entry.localId)).toEqual(COUSINS);
    expect(storedRow(entry.localId).audience_changed).toBe(1);
    const op = await lastQueuedUpdate();
    expect(op.data.sharedWith).toEqual(COUSINS);
    expect(op.data.visibility).toBe('custom');
    expect(op.data.audienceChanged).toBe(true);
  });

  it('a list picked over a word sets custom and says audienceChanged', async () => {
    const entry = await heldByTheServer({ visibility: 'family' });

    await JournalRepository.update(entry.localId, { visibility: 'custom', sharedWith: AUNTS });

    expect(storedRow(entry.localId).visibility).toBe('custom');
    expect(storedList(entry.localId)).toEqual(AUNTS);
    expect(storedRow(entry.localId).audience_changed).toBe(1);
  });

  it('a list given without a word is still custom: the list never sits under a word', async () => {
    const entry = await heldByTheServer({ visibility: 'family' });

    await JournalRepository.update(entry.localId, { sharedWith: AUNTS });

    expect(storedRow(entry.localId).visibility).toBe('custom');
    expect(storedList(entry.localId)).toEqual(AUNTS);
  });

  it('a word handed over with a list wins, and the list is dropped', async () => {
    const entry = await heldByTheServer({ visibility: 'custom', sharedWith: AUNTS });

    await JournalRepository.update(entry.localId, { visibility: 'family', sharedWith: COUSINS });

    expect(storedRow(entry.localId).visibility).toBe('family');
    expect(storedList(entry.localId)).toBeNull();
  });

  it('the same people again, in any order, is not a change', async () => {
    const entry = await heldByTheServer({ visibility: 'custom', sharedWith: AUNTS });

    await JournalRepository.update(entry.localId, {
      contentBlocks: EDITED,
      visibility: 'custom',
      sharedWith: [...AUNTS].reverse(),
    });

    expect(storedRow(entry.localId).audience_changed).toBe(0);
  });

  it('a new list on a memory the server does not hold yet carries no flag', async () => {
    const entry = await saveOnThisPhone({ visibility: 'custom', sharedWith: AUNTS });

    await JournalRepository.update(entry.localId, { visibility: 'custom', sharedWith: COUSINS });

    expect(storedList(entry.localId)).toEqual(COUSINS);
    expect(storedRow(entry.localId).audience_changed).toBe(0);
  });

  it('an edit naming no audience leaves the word and the list untouched (FR-011)', async () => {
    const entry = await heldByTheServer({ visibility: 'custom', sharedWith: AUNTS });

    await JournalRepository.update(entry.localId, { contentBlocks: EDITED });

    expect(storedRow(entry.localId).visibility).toBe('custom');
    expect(storedList(entry.localId)).toEqual(AUNTS);
    expect(storedRow(entry.localId).audience_changed).toBe(0);
    expect((await lastQueuedUpdate()).data.sharedWith).toEqual(AUNTS);
  });

  it('re-sending custom with no list keeps the list (the editor re-sends the word it showed)', async () => {
    const entry = await heldByTheServer({ visibility: 'custom', sharedWith: AUNTS });

    await JournalRepository.update(entry.localId, { contentBlocks: EDITED, visibility: 'custom' });

    expect(storedList(entry.localId)).toEqual(AUNTS);
    expect(storedRow(entry.localId).audience_changed).toBe(0);
  });
});

describe('createFromServer', () => {
  it('takes the list from the server copy', async () => {
    const entry = await heldByTheServer({ visibility: 'custom', sharedWith: AUNTS });

    expect(entry.sharedWith).toEqual(AUNTS);
    expect(storedList(entry.localId)).toEqual(AUNTS);
  });

  it('stores no list under a word, whatever the copy carried', async () => {
    const entry = await heldByTheServer({ visibility: 'family', sharedWith: [] });
    expect(storedList(entry.localId)).toBeNull();
  });
});

describe('applyServerUpdate', () => {
  it('lands the server word and list together', async () => {
    const entry = await heldByTheServer({ visibility: 'family' });

    await JournalRepository.applyServerUpdate(entry.localId, { visibility: 'custom', sharedWith: COUSINS });

    expect(storedRow(entry.localId).visibility).toBe('custom');
    expect(storedList(entry.localId)).toEqual(COUSINS);
  });

  it('a server word clears a local list', async () => {
    const entry = await heldByTheServer({ visibility: 'custom', sharedWith: AUNTS });

    await JournalRepository.applyServerUpdate(entry.localId, { visibility: 'friends' });

    expect(storedRow(entry.localId).visibility).toBe('friends');
    expect(storedList(entry.localId)).toBeNull();
  });

  it('a server custom without a list does not keep the local one', async () => {
    const entry = await heldByTheServer({ visibility: 'custom', sharedWith: AUNTS });

    await JournalRepository.applyServerUpdate(entry.localId, { visibility: 'custom' });

    expect(storedList(entry.localId)).toBeNull();
  });

  it('an update with no visibility leaves the list alone', async () => {
    const entry = await heldByTheServer({ visibility: 'custom', sharedWith: AUNTS });

    await JournalRepository.applyServerUpdate(entry.localId, { contentBlocks: EDITED });

    expect(storedList(entry.localId)).toEqual(AUNTS);
  });
});

describe('clearAudienceChanged', () => {
  it('keeps the flag when a different list was picked while the push was in flight', async () => {
    const entry = await heldByTheServer({ visibility: 'custom', sharedWith: AUNTS });
    await JournalRepository.update(entry.localId, { visibility: 'custom', sharedWith: COUSINS });
    // Before the push carrying COUSINS is answered, the person picks AUNTS again.
    await JournalRepository.update(entry.localId, { visibility: 'custom', sharedWith: AUNTS });

    await JournalRepository.clearAudienceChanged(entry.localId, 'custom', COUSINS);

    expect(storedRow(entry.localId).audience_changed).toBe(1);
  });

  it('clears it when the stored list is the one sent', async () => {
    const entry = await heldByTheServer({ visibility: 'custom', sharedWith: AUNTS });
    await JournalRepository.update(entry.localId, { visibility: 'custom', sharedWith: COUSINS });

    await JournalRepository.clearAudienceChanged(entry.localId, 'custom', COUSINS);

    expect(storedRow(entry.localId).audience_changed).toBe(0);
  });
});
