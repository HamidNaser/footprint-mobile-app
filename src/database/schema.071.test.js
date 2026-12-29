/**
 * @jest-environment node
 *
 * 071 T016 (FR-019, SC-005): the phone-sharing update changes nothing already on a phone.
 *
 * Feature 071 adds screens and API calls only. It must not add a column, a table or a migration,
 * so a phone that updates keeps every memory exactly as it was stored. Groups are NOT stored on
 * the phone (data-model.md: they live on the server and are fetched live), so there is no group
 * row to compare; the memory row, including the audience fields it carries (visibility,
 * shared_with, pending_audience_kind), is what must survive.
 *
 * The check that no schema or migration FILE changed on the branch is made with
 * `git diff --stat origin/release/1.0...HEAD -- src/database` (see the task report), not here.
 */

import { DatabaseSync } from 'node:sqlite';

jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));

jest.mock('../services/SettingsService', () => ({
  SettingsService: {
    getStorageMode: jest.fn(async () => 'cloud_sync'),
    isSyncEnabled: jest.fn(async () => true),
    getDefaultJournalId: jest.fn(async () => 'journal-1'),
  },
  StorageMode: { LOCAL_ONLY: 'local_only', CLOUD_SYNC: 'cloud_sync' },
}));

jest.mock('../sync/SyncQueue', () => ({
  SyncQueue: { enqueue: jest.fn(async () => 'op-1') },
  SyncOperationType: {
    CREATE_ENTRY: 'create_entry',
    UPDATE_ENTRY: 'update_entry',
    DELETE_ENTRY: 'delete_entry',
  },
}));

const SQLite = require('expo-sqlite');
const { SCHEMA_VERSION } = require('./schema');
const { migrations } = require('./migrations');
const { initializeDatabase, closeDatabase } = require('./index');
const { JournalRepository } = require('../repositories/JournalRepository');
const { DatabaseService } = require('../services/DatabaseService');

/**
 * The schema version 071 must leave alone. It was 15 on release/1.0; 080 added the unfinished-
 * import tables as v16 on top, and 098 added journal_entries.location_captured_at as v17 on top
 * of that, so the latest is now 17 and 071 still adds no version of its own.
 * Hard-coded on purpose: 071 must not move it.
 */
const RELEASE_1_0_SCHEMA_VERSION = 17;

/** expo-sqlite's async surface, as far as the database layer uses it, over node:sqlite. */
function adapter(raw) {
  const conn = {
    raw,
    execAsync: async (sql) => raw.exec(sql),
    runAsync: async (sql, params = []) =>
      raw.prepare(sql).run(...params.map((p) => (p === undefined ? null : p))),
    getAllAsync: async (sql, params = []) =>
      raw.prepare(sql).all(...params.map((p) => (p === undefined ? null : p))),
    getFirstAsync: async (sql, params = []) =>
      raw.prepare(sql).get(...params.map((p) => (p === undefined ? null : p))) ?? null,
    closeAsync: async () => {},
    withExclusiveTransactionAsync: async (task) => {
      raw.exec('BEGIN EXCLUSIVE');
      try {
        await task(conn);
        raw.exec('COMMIT');
      } catch (error) {
        raw.exec('ROLLBACK');
        throw error;
      }
    },
  };
  return conn;
}

const versionOf = (raw) => raw.prepare('SELECT MAX(version) AS v FROM schema_version').get().v;

afterEach(async () => {
  await closeDatabase();
});

describe('071 changes nothing already on a phone', () => {
  it('leaves the schema version where release/1.0 has it', () => {
    expect(SCHEMA_VERSION).toBe(RELEASE_1_0_SCHEMA_VERSION);
    expect(Math.max(...migrations.map((m) => m.version))).toBe(RELEASE_1_0_SCHEMA_VERSION);
  });

  it('keeps a memory and its audience fields identical across the next app start', async () => {
    const raw = new DatabaseSync(':memory:');
    SQLite.openDatabaseAsync.mockImplementation(async () => adapter(raw));

    await DatabaseService.initialize();
    const custom = await JournalRepository.createEntry({
      journalId: 'journal-1',
      userId: 'u1',
      date: '2026-11-08',
      visibility: 'custom',
      sharedWith: ['u2', 'u3'],
    });
    const named = await JournalRepository.createEntry({
      journalId: 'journal-1',
      userId: 'u1',
      date: '2026-11-09',
      visibility: 'private',
      pendingAudienceKind: 'immediate_family',
    });
    const family = await JournalRepository.createEntry({
      journalId: 'journal-1',
      userId: 'u1',
      date: '2026-11-10',
      visibility: 'family',
    });

    const snapshot = () => raw.prepare('SELECT * FROM journal_entries ORDER BY local_id').all();
    const before = snapshot();
    expect(before).toHaveLength(3);
    const byId = (id) => before.find((r) => r.local_id === id);
    expect(byId(custom.localId).visibility).toBe('custom');
    expect(JSON.parse(byId(custom.localId).shared_with)).toEqual(['u2', 'u3']);
    expect(byId(named.localId).pending_audience_kind).toBe('immediate_family');
    expect(byId(family.localId).visibility).toBe('family');
    const versionBefore = versionOf(raw);

    // The app is closed and opened again: the open/migrate path runs over the same database.
    await closeDatabase();
    await initializeDatabase();

    expect(snapshot()).toEqual(before);
    expect(versionOf(raw)).toBe(versionBefore);
    expect(versionOf(raw)).toBe(RELEASE_1_0_SCHEMA_VERSION);
  });
});
