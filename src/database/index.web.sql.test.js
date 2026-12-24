/**
 * @jest-environment jsdom
 */
// Feature 076 review (FR-008, FR-009): the web database must mean what the app's SQL says.
// Before this, `WHERE status = ?` on the sync queue returned every operation (completed ones
// too), `UPDATE ... SET` matched on local_id and only bumped updated_at -- so markCompleted never
// took effect and an entry edit never reached the stored row -- and unknown tables stored nothing.
jest.mock('../web/abilities', () => ({
  checkAbility: jest.fn(() => ({ ability: 'storage', available: true, message: '' })),
}));

let web;
let db;
beforeEach(async () => {
  jest.resetModules();
  window.localStorage.clear();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  web = require('./index.web');
  db = await web.initializeDatabase();
});
afterEach(() => jest.restoreAllMocks());

const enqueue = (id, createdAt, status = 'pending') =>
  db.runAsync(
    `INSERT INTO sync_queue (
        id, operation_type, entity_id, server_id, payload,
        status, priority, retry_count, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, 'create_entry', `entry_${id}`, null, '{}', status, 0, 0, createdAt, createdAt]
  );

const PENDING_SQL = `SELECT * FROM sync_queue 
       WHERE status = ? OR (status = ? AND retry_count < ?)
       ORDER BY priority DESC, created_at ASC
       LIMIT ?`;

describe('the sync queue on the web database', () => {
  it('a completed operation is no longer pending', async () => {
    await enqueue('op1', '2026-12-24T10:00:00.000Z');
    await enqueue('op2', '2026-12-24T10:00:01.000Z');
    const result = await db.runAsync(
      `UPDATE sync_queue SET 
         status = ?, 
         result = ?,
         completed_at = ?,
         updated_at = ?
       WHERE id = ?`,
      ['completed', null, 'now', 'now', 'op1']
    );
    expect(result.changes).toBe(1);
    const pending = await db.getAllAsync(PENDING_SQL, ['pending', 'failed', 3, 50]);
    expect(pending.map((r) => r.id)).toEqual(['op2']);
    const op1 = await db.getFirstAsync('SELECT * FROM sync_queue WHERE id = ?', ['op1']);
    expect(op1.status).toBe('completed');
    expect(op1.completed_at).toBe('now');
  });

  it('honours ORDER BY and LIMIT, and retries a failed operation only under the limit', async () => {
    await enqueue('late', '2026-12-24T10:00:02.000Z');
    await enqueue('early', '2026-12-24T10:00:00.000Z');
    await enqueue('worn', '2026-12-24T10:00:01.000Z', 'failed');
    await db.runAsync('UPDATE sync_queue SET retry_count = ? WHERE id = ?', [3, 'worn']);
    expect((await db.getAllAsync(PENDING_SQL, ['pending', 'failed', 3, 50])).map((r) => r.id))
      .toEqual(['early', 'late']);
    expect((await db.getAllAsync(PENDING_SQL, ['pending', 'failed', 3, 1])).map((r) => r.id)).toEqual(['early']);
    const count = await db.getFirstAsync(
      'SELECT COUNT(*) as count FROM sync_queue WHERE status IN (?, ?)',
      ['pending', 'in_progress']
    );
    expect(count.count).toBe(2);
    const stats = await db.getAllAsync('SELECT status, COUNT(*) as count FROM sync_queue GROUP BY status');
    expect(stats).toEqual(expect.arrayContaining([
      { status: 'pending', count: 2 },
      { status: 'failed', count: 1 },
    ]));
  });

  it('DELETE honours its WHERE: a pending cancel does not remove a completed operation', async () => {
    await enqueue('a', '1');
    await enqueue('b', '2', 'completed');
    const r = await db.runAsync('DELETE FROM sync_queue WHERE id = ? AND status = ?', ['b', 'pending']);
    expect(r.changes).toBe(0);
    await db.runAsync('DELETE FROM sync_queue WHERE id = ?', ['a']);
    expect((await db.getAllAsync('SELECT * FROM sync_queue')).map((x) => x.id)).toEqual(['b']);
  });

  it('withTransactionAsync runs the batch and undoes it if a statement throws', async () => {
    await db.withTransactionAsync(async () => {
      await enqueue('t1', '1');
      await enqueue('t2', '2');
    });
    await expect(db.withTransactionAsync(async () => {
      await enqueue('t3', '3');
      await enqueue('t1', '4'); // duplicate primary key, as SQLite refuses
    })).rejects.toThrow(/UNIQUE/);
    expect((await db.getAllAsync('SELECT id FROM sync_queue')).map((x) => x.id)).toEqual(['t1', 't2']);
  });
});

describe('journal entries on the web database', () => {
  const insertEntry = (localId, date, createdAt) =>
    db.runAsync(
      `INSERT INTO journal_entries (local_id, journal_id, user_id, date, content_blocks, visibility, audience_changed, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [localId, 'j1', 'u1', date, '[]', 'private', false, createdAt, createdAt]
    );

  it('UPDATE ... SET changes the stored fields of that entry only', async () => {
    await insertEntry('entry_a', '2026-01-01', 1);
    await insertEntry('entry_b', '2026-01-02', 2);
    await db.runAsync(
      'UPDATE journal_entries SET content_blocks = ?, visibility = ?, audience_changed = ?, updated_at = ? WHERE local_id = ?',
      ['[{"type":"text","content":"edited"}]', 'family', true, 99, 'entry_a']
    );
    const a = await db.getFirstAsync('SELECT * FROM journal_entries WHERE local_id = ? AND deleted_at IS NULL', ['entry_a']);
    expect(a.content_blocks).toBe('[{"type":"text","content":"edited"}]');
    expect(a.visibility).toBe('family');
    expect(a.audience_changed).toBe(1); // booleans are stored as SQLite stores them
    expect(a.updated_at).toBe(99);
    const b = await db.getFirstAsync('SELECT * FROM journal_entries WHERE local_id = ?', ['entry_b']);
    expect(b.content_blocks).toBe('[]');
    expect(b.updated_at).toBe(2);
  });

  it('fills schema defaults, and a soft delete hides the entry from deleted_at IS NULL reads', async () => {
    await insertEntry('entry_a', '2026-01-01', 1);
    const row = await db.getFirstAsync('SELECT * FROM journal_entries WHERE local_id = ?', ['entry_a']);
    expect(row.date_precision).toBe('day');
    expect(row.sync_status).toBe('pending');
    expect(row.location_sharing).toBe('private');
    await db.runAsync('UPDATE journal_entries SET deleted_at = ?, sync_status = ? WHERE local_id = ?', [5, 'pending', 'entry_a']);
    expect(await db.getFirstAsync('SELECT local_id FROM journal_entries WHERE local_id = ? AND deleted_at IS NULL', ['entry_a'])).toBeNull();
  });

  it('pages with ORDER BY ... LIMIT ? OFFSET ?', async () => {
    await insertEntry('entry_1', '2026-01-01', 1);
    await insertEntry('entry_2', '2026-01-03', 2);
    await insertEntry('entry_3', '2026-01-02', 3);
    const sql = `SELECT * FROM journal_entries 
       WHERE journal_id = ? AND deleted_at IS NULL 
       ORDER BY date DESC, created_at DESC
       LIMIT ? OFFSET ?`;
    expect((await db.getAllAsync(sql, ['j1', 2, 0])).map((r) => r.local_id)).toEqual(['entry_2', 'entry_3']);
    expect((await db.getAllAsync(sql, ['j1', 2, 2])).map((r) => r.local_id)).toEqual(['entry_1']);
  });
});

describe('every table the native schema declares is kept on the web', () => {
  it('stores and reads back a row in each table', async () => {
    const { CREATE_TABLES } = require('./schema');
    for (const table of Object.keys(CREATE_TABLES)) {
      const rows = await db.getAllAsync(`SELECT COUNT(*) as count FROM ${table}`);
      expect({ table, rows }).toEqual({ table, rows: [{ count: 0 }] });
    }
    await db.runAsync('INSERT OR REPLACE INTO sync_metadata (key, value, updated_at) VALUES (?, ?, ?)', ['cursor', 'a', 1]);
    await db.runAsync('INSERT OR REPLACE INTO sync_metadata (key, value, updated_at) VALUES (?, ?, ?)', ['cursor', 'b', 2]);
    expect(await db.getAllAsync('SELECT value FROM sync_metadata WHERE key = ?', ['cursor'])).toEqual([{ value: 'b' }]);
  });

  it('keeps what it stored across a reload, including tables an older stored copy did not have', async () => {
    window.localStorage.setItem('footprint_db', JSON.stringify({ journal_entries: [], sync_queue: [], settings: [] }));
    jest.resetModules();
    web = require('./index.web');
    db = await web.initializeDatabase();
    await db.runAsync(
      'INSERT INTO capture_drafts (id, entry_local_id, created_at, updated_at, pieces_json, base_updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      ['new', null, 'c', 'u', '[]', null]
    );
    jest.resetModules();
    web = require('./index.web');
    db = await web.initializeDatabase();
    expect((await db.getFirstAsync('SELECT * FROM capture_drafts WHERE id = ?', ['new'])).pieces_json).toBe('[]');
  });

  it('runs every statement shape the app issues without a parse error', async () => {
    const statements = [
      ['SELECT substr(date, 1, 10) AS day, date_precision, COUNT(*) AS count FROM journal_entries WHERE journal_id = ? AND deleted_at IS NULL GROUP BY day, date_precision ORDER BY day ASC, date_precision ASC', ['j1']],
      ['SELECT * FROM journal_entries WHERE journal_id = ? AND deleted_at IS NULL AND substr(date, 1, 10) BETWEEN ? AND ? AND date_precision IN (?, ?) ORDER BY substr(date, 1, 10) DESC, created_at DESC, local_id ASC', ['j1', 'a', 'z', 'day', 'month']],
      ['SELECT * FROM journal_entries WHERE journal_id = ? AND deleted_at IS NULL AND LOWER(content_blocks) LIKE ? ORDER BY date DESC, created_at DESC LIMIT 50', ['j1', '%x%']],
      [`SELECT * FROM journal_entries WHERE journal_id = ? AND deleted_at IS NULL AND (content_blocks LIKE '%"type":"image"%' OR content_blocks LIKE '%"type":"video"%') ORDER BY date DESC, created_at DESC`, ['j1']],
      ["SELECT COUNT(*) as count FROM journal_entries WHERE sync_status IS NULL OR sync_status != 'synced'", []],
      ["SELECT COUNT(*) as count FROM media_queue WHERE upload_status IN ('pending','uploading','failed')", []],
      ['SELECT * FROM photo_metadata WHERE confirmed_at IS NULL ORDER BY created_at ASC LIMIT ?', [100]],
      ['DELETE FROM photo_metadata WHERE confirmed_at IS NOT NULL', []],
      ['SELECT * FROM sync_queue WHERE entity_id = ? AND status != ? ORDER BY created_at ASC', ['e', 'completed']],
      ['SELECT * FROM sync_queue WHERE status = ? ORDER BY updated_at DESC LIMIT ?', ['conflict', 50]],
      ["SELECT * FROM sync_queue WHERE status = 'pending' ORDER BY created_at ASC", []],
      ['DELETE FROM sync_queue WHERE status = ? AND completed_at < ?', ['completed', 'x']],
      ['SELECT * FROM cached_users WHERE relationship = ?', ['friend']],
    ];
    for (const [sql, params] of statements) {
      await expect(db.getAllAsync(sql, params)).resolves.toEqual(expect.any(Array));
    }
  });
});
