/**
 * 080 T048 (FR-021, FR-022, FR-024): the unfinished import remembered on the phone, per person.
 * Driven over a real SQLite engine, with the real v16 tables from the schema.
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
    withTransactionAsync: async (task) => {
      raw.exec('BEGIN');
      try { await task(); raw.exec('COMMIT'); } catch (e) { raw.exec('ROLLBACK'); throw e; }
    },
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

const ids = (n, prefix = 'a') => Array.from({ length: n }, (_, i) => `${prefix}${String(i).padStart(5, '0')}`);
const rowCount = (user) => __rawDb().prepare('SELECT COUNT(*) AS n FROM import_continue WHERE user_id = ?').get(user).n;

beforeEach(async () => {
  __freshDatabase();
  DatabaseService.db = null;
  DatabaseService.initialized = false;
  await DatabaseService.initialize();
});

describe('unfinished import (T048)', () => {
  it('reads nothing when nothing was saved', async () => {
    expect(await DatabaseService.readImportContinue('u1')).toBeNull();
  });

  it('saves a list and reads back how many are left, the total and the journal', async () => {
    await DatabaseService.saveImportContinue('u1', ['a', 'b', 'c'], 3, 'j1');

    const read = await DatabaseService.readImportContinue('u1');
    expect(read).toMatchObject({ left: 3, total: 3, journalId: 'j1' });
    expect([...read.ids].sort()).toEqual(['a', 'b', 'c']);
  });

  it('saves a long list in batches: every id lands, once', async () => {
    const many = ids(1234);
    await DatabaseService.saveImportContinue('u1', many, 1234, 'j1');

    const read = await DatabaseService.readImportContinue('u1');
    expect(read.left).toBe(1234);
    expect(read.ids).toHaveLength(1234);
    expect(new Set(read.ids).size).toBe(1234);
  });

  it('reads left as a row count, not a stored number', async () => {
    await DatabaseService.saveImportContinue('u1', ['a', 'b', 'c'], 3, 'j1');
    __rawDb().prepare("DELETE FROM import_continue WHERE user_id = 'u1' AND asset_id = 'b'").run();

    expect((await DatabaseService.readImportContinue('u1')).left).toBe(2);
  });

  it('ignores a photograph listed twice', async () => {
    await DatabaseService.saveImportContinue('u1', ['a', 'a', 'b'], 3, 'j1');
    expect((await DatabaseService.readImportContinue('u1')).left).toBe(2);
  });

  it('saving again replaces the person\'s earlier list', async () => {
    await DatabaseService.saveImportContinue('u1', ['a', 'b'], 2, 'j1');
    await DatabaseService.saveImportContinue('u1', ['c'], 1, 'j2');

    const read = await DatabaseService.readImportContinue('u1');
    expect(read).toMatchObject({ left: 1, total: 1, journalId: 'j2', ids: ['c'] });
  });

  it('drops only the ids given, and only for that person', async () => {
    await DatabaseService.saveImportContinue('u1', ['a', 'b', 'c'], 3, 'j1');
    await DatabaseService.saveImportContinue('u2', ['a', 'b'], 2, 'j9');

    await DatabaseService.dropImportContinued('u1', ['a', 'c']);

    expect((await DatabaseService.readImportContinue('u1')).ids).toEqual(['b']);
    expect((await DatabaseService.readImportContinue('u2')).left).toBe(2);
  });

  it('drops a long list in batches', async () => {
    const many = ids(1500);
    await DatabaseService.saveImportContinue('u1', many, 1500, 'j1');

    await DatabaseService.dropImportContinued('u1', many.slice(0, 1200));

    expect(rowCount('u1')).toBe(300);
  });

  it('dropping nothing, or ids that are not there, changes nothing', async () => {
    await DatabaseService.saveImportContinue('u1', ['a'], 1, 'j1');
    await DatabaseService.dropImportContinued('u1', []);
    await DatabaseService.dropImportContinued('u1', ['zzz']);
    expect((await DatabaseService.readImportContinue('u1')).left).toBe(1);
  });

  it('keeps the record when every photograph is dropped: grouping may still be pending', async () => {
    await DatabaseService.saveImportContinue('u1', ['a', 'b'], 2, 'j1');
    await DatabaseService.dropImportContinued('u1', ['a', 'b']);

    expect(await DatabaseService.readImportContinue('u1')).toEqual({
      left: 0, total: 2, journalId: 'j1', ids: [],
    });
  });

  it('clears the person\'s list and record, and nobody else\'s', async () => {
    await DatabaseService.saveImportContinue('u1', ['a', 'b'], 2, 'j1');
    await DatabaseService.saveImportContinue('u2', ['a'], 1, 'j2');

    await DatabaseService.clearImportContinue('u1');

    expect(await DatabaseService.readImportContinue('u1')).toBeNull();
    expect(await DatabaseService.readImportContinue('u2')).toMatchObject({ left: 1, total: 1 });
  });

  it('never reads another person\'s rows (FR-024)', async () => {
    await DatabaseService.saveImportContinue('u1', ['a', 'b'], 2, 'j1');

    expect(await DatabaseService.readImportContinue('u2')).toBeNull();
  });

  it('refuses to read, write or clear with no person', async () => {
    await expect(DatabaseService.saveImportContinue('', ['a'], 1, 'j1')).rejects.toThrow();
    await expect(DatabaseService.readImportContinue(null)).resolves.toBeNull();
    await DatabaseService.saveImportContinue('u1', ['a'], 1, 'j1');
    await DatabaseService.clearImportContinue(undefined);
    expect((await DatabaseService.readImportContinue('u1')).left).toBe(1);
  });

  it('a failed batch leaves nothing half-saved', async () => {
    await DatabaseService.saveImportContinue('u1', ['old'], 1, 'j0');
    // 'bad' is not a string: the bind throws part-way through the list.
    await expect(DatabaseService.saveImportContinue('u1', ['a', {}, 'c'], 3, 'j1')).rejects.toThrow();

    expect(await DatabaseService.readImportContinue('u1')).toMatchObject({ ids: ['old'], journalId: 'j0' });
  });
});
