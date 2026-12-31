/**
 * @jest-environment node
 *
 * Every route a phone can take to the current schema, run through the real initializeDatabase
 * against a real SQLite engine.
 *
 * <p>
 * main shipped v6 (journal_entries.location_sharing, PR #43) while 007 was being built, and 007
 * had also called its own migration v6. A phone that installed main's build records version 6;
 * if 007's migration were still numbered 6, `getPendingMigrations(6)` would skip it and that
 * phone would never get media_queue.display_server_url or have its retired thumbnail addresses
 * cleared -- with no error anywhere. So 007's migration is v7, main's v6 is left exactly as it
 * shipped, and these tests walk each starting point to the end.
 * </p>
 *
 * <p>
 * `expo-sqlite` is native and cannot load under jest, so it is replaced with a thin adapter over
 * Node's own SQLite: the same engine and the same SQL production runs, including the exclusive
 * transaction applyMigration opens and the PRAGMA guard that keeps a fresh install from adding
 * a column CREATE_TABLES already made.
 * </p>
 *
 * <p>
 * The same guard covers a phone left part-way: v5 or v6 added its column but the app died before
 * the version was recorded (PR #47). The column is there and the version says it is not, so the
 * migration runs again and must not crash on "duplicate column".
 * </p>
 */

import { DatabaseSync } from 'node:sqlite';

jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));

const SQLite = require('expo-sqlite');
const { CREATE_TABLES, SCHEMA_VERSION } = require('./schema');
const { migrations } = require('./migrations');
const { initializeDatabase, closeDatabase } = require('./index');

/** expo-sqlite's async surface, as far as the database layer uses it, over node:sqlite. */
function adapter(raw) {
  const conn = {
    raw,
    execAsync: async (sql) => raw.exec(sql),
    runAsync: async (sql, params = []) => raw.prepare(sql).run(...params),
    getAllAsync: async (sql, params = []) => raw.prepare(sql).all(...params),
    getFirstAsync: async (sql, params = []) => raw.prepare(sql).get(...params) ?? null,
    closeAsync: async () => raw.close(),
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

const columns = (raw, table) => raw.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
const versionOf = (raw) => raw.prepare('SELECT MAX(version) AS v FROM schema_version').get().v;

/** The version that added a column, found by what it does rather than by its position. */
const versionAdding = (column) =>
  migrations.find((m) => m.up.some((s) => typeof s === 'string' && new RegExp(column, 'i').test(s)))
    ?.version;

const withoutLine = (sql, pattern) => sql.replace(new RegExp(`^.*${pattern}.*$`, 'gm'), '');

/**
 * Build a database as an older build would have left it: its tables (the current ones with the
 * later columns taken back out -- derived from production, so it cannot drift from it) and the
 * schema_version rows it recorded.
 */
function installedAt(version, { dropColumns, dropTables = [] }) {
  const raw = new DatabaseSync(':memory:');
  for (const [table, sql] of Object.entries(CREATE_TABLES)) {
    if (dropTables.includes(table)) continue; // the table itself didn't exist yet at this version
    let ddl = sql;
    for (const column of dropColumns[table] || []) ddl = withoutLine(ddl, `^\\s*${column}\\s`);
    raw.exec(ddl);
  }
  for (let v = 1; v <= version; v++) {
    raw.prepare('INSERT INTO schema_version (version, applied_at) VALUES (?, ?)').run(v, 1);
  }
  return raw;
}

const REMOTE_BLOCKS = JSON.stringify([
  {
    type: 'image',
    media: [
      {
        id: 'srv-1',
        serverUrl: 'https://cdn/orig',
        url: 'https://cdn/orig',
        thumbnailUrl: 'https://api/api/v1/media/t/srv-1',
        displayUrl: 'https://cdn/old-display',
      },
    ],
  },
]);

function seedEntry(raw, extra = {}) {
  const row = {
    local_id: 'e1',
    journal_id: 'j1',
    user_id: 'u1',
    date: '2018-07-04',
    content_blocks: REMOTE_BLOCKS,
    visibility: 'family',
    created_at: 1,
    updated_at: 1,
    ...extra,
  };
  const keys = Object.keys(row);
  raw
    .prepare(`INSERT INTO journal_entries (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`)
    .run(...keys.map((k) => row[k]));
  raw
    .prepare(
      `INSERT INTO media_queue (local_id, entry_local_id, file_path, media_type, file_size,
         thumbnail_server_url, created_at) VALUES ('m1', 'e1', 'file:///a.jpg', 'image', 1, ?, 1)`
    )
    .run('https://api/api/v1/media/t/srv-1');
}

async function open(raw) {
  SQLite.openDatabaseAsync.mockResolvedValue(adapter(raw));
  await initializeDatabase();
}

afterEach(async () => {
  await closeDatabase();
});

describe('migration numbering', () => {
  it('keeps the v6 main shipped exactly as it shipped', () => {
    const v6 = migrations.filter((m) => m.version === 6);
    expect(v6).toHaveLength(1);
    expect(v6[0].up).toEqual([
      "ALTER TABLE journal_entries ADD COLUMN location_sharing TEXT NOT NULL DEFAULT 'private';",
    ]);
  });

  it('puts 007 on top of it, never into a number that has shipped', () => {
    const numbers = migrations.map((m) => m.version);
    expect(new Set(numbers).size).toBe(numbers.length);
    expect(versionAdding('display_server_url')).toBe(7);
    expect(SCHEMA_VERSION).toBe(Math.max(...numbers));
  });

  it('013 lands capture_drafts, share_state and server_updated_at as v8', () => {
    expect(versionAdding('capture_drafts')).toBe(8);
    expect(versionAdding('share_state')).toBe(8);
    expect(versionAdding('server_updated_at')).toBe(8);
  });

  it("046 lands capture_drafts.base_updated_at as v10, on top of 030's v9", () => {
    expect(versionAdding('location_country_code')).toBe(9);
    expect(versionAdding('base_updated_at')).toBe(10);
  });

  it("048 lands journal_entries.audience_changed as v11, on top of 046's v10", () => {
    expect(versionAdding('audience_changed')).toBe(11);
  });

  it("053 lands journal_entries.narrator_name as v12, on top of 048's v11", () => {
    expect(versionAdding('narrator_name')).toBe(12);
  });

  it("058 lands journal_entries.shared_with as v13, on top of 053's v12", () => {
    expect(versionAdding('shared_with')).toBe(13);
  });

  it("065 lands journal_entries.pending_audience_kind as v14, on top of 058's v13", () => {
    expect(versionAdding('pending_audience_kind')).toBe(14);
  });

  it("067 lands journal_entries.time_of_day as v15, on top of 065's v14", () => {
    expect(versionAdding('time_of_day')).toBe(15);
  });

  it("080 lands import_continue and import_continue_meta as v16, on top of 067's v15", () => {
    expect(versionAdding('import_continue')).toBe(16);
  });

  it("098 lands journal_entries.location_captured_at as v17, on top of 080's v16", () => {
    expect(versionAdding('location_captured_at')).toBe(17);
    expect(SCHEMA_VERSION).toBe(Math.max(...migrations.map((m) => m.version)));
  });
});

describe('upgrade paths', () => {
  it('fresh install -> latest: every column, the latest version, no duplicate-column crash', async () => {
    const raw = new DatabaseSync(':memory:');
    await open(raw);

    expect(columns(raw, 'journal_entries')).toEqual(
      expect.arrayContaining(['date_precision', 'location_sharing', 'share_state', 'server_updated_at'])
    );
    expect(columns(raw, 'media_queue')).toContain('display_server_url');
    expect(columns(raw, 'capture_drafts')).toEqual(
      expect.arrayContaining(['id', 'entry_local_id', 'created_at', 'updated_at', 'pieces_json'])
    );
    expect(versionOf(raw)).toBe(SCHEMA_VERSION);
  });

  it("main's latest (v6) -> latest: 007's migration still runs, and main's data is untouched", async () => {
    const raw = installedAt(6, { dropColumns: { media_queue: ['display_server_url'] } });
    seedEntry(raw, { location_sharing: 'family' });

    await open(raw);

    expect(versionOf(raw)).toBe(SCHEMA_VERSION);
    expect(columns(raw, 'media_queue')).toContain('display_server_url');

    const entry = raw.prepare("SELECT * FROM journal_entries WHERE local_id = 'e1'").get();
    // The choice main's v6 stored survives 007's migration.
    expect(entry.location_sharing).toBe('family');
    expect(entry.visibility).toBe('family');
    // 007's cache clear ran: the retired addresses are gone, the original is kept.
    const [media] = JSON.parse(entry.content_blocks)[0].media;
    expect(media.thumbnailUrl).toBeUndefined();
    expect(media.displayUrl).toBeUndefined();
    expect(media.serverUrl).toBe('https://cdn/orig');
    const queued = raw.prepare("SELECT * FROM media_queue WHERE local_id = 'm1'").get();
    expect(queued.thumbnail_server_url).toBeNull();
  });

  it('pre-007 (v5) -> latest: gains both main\'s v6 and 007\'s v7, sharing nothing it did not choose', async () => {
    const raw = installedAt(5, {
      dropColumns: { journal_entries: ['location_sharing'], media_queue: ['display_server_url'] },
    });
    seedEntry(raw);

    await open(raw);

    expect(versionOf(raw)).toBe(SCHEMA_VERSION);
    expect(columns(raw, 'journal_entries')).toContain('location_sharing');
    expect(columns(raw, 'media_queue')).toContain('display_server_url');

    const entry = raw.prepare("SELECT * FROM journal_entries WHERE local_id = 'e1'").get();
    expect(entry.location_sharing).toBe('private');
    expect(JSON.parse(entry.content_blocks)[0].media[0].thumbnailUrl).toBeUndefined();
  });

  it("013's v8 (M7): a v7 database gains capture_drafts, share_state and server_updated_at, data intact", async () => {
    const raw = installedAt(7, {
      dropColumns: { journal_entries: ['share_state', 'server_updated_at'] },
      dropTables: ['capture_drafts'],
    });
    seedEntry(raw, { location_sharing: 'family' });

    await open(raw);

    expect(versionOf(raw)).toBe(SCHEMA_VERSION);
    expect(columns(raw, 'journal_entries')).toEqual(
      expect.arrayContaining(['share_state', 'server_updated_at'])
    );
    expect(columns(raw, 'capture_drafts')).toEqual(
      expect.arrayContaining(['id', 'entry_local_id', 'created_at', 'updated_at', 'pieces_json'])
    );

    const entry = raw.prepare("SELECT * FROM journal_entries WHERE local_id = 'e1'").get();
    // The row v7 wrote survives the upgrade, untouched -- and the two new columns start NULL,
    // not some guessed default, because neither is computable from what v7 already knew.
    expect(entry.location_sharing).toBe('family');
    expect(entry.visibility).toBe('family');
    expect(entry.date).toBe('2018-07-04');
    expect(entry.share_state).toBeNull();
    expect(entry.server_updated_at).toBeNull();
  });

  it("046's v10: a v9 database's unsaved edit gains base_updated_at, its pieces intact", async () => {
    // capture_drafts as v8 made it and v9 left it: v8's own statement, not CREATE_TABLES (whose
    // last column cannot be taken out by deleting its line without leaving a dangling comma).
    const raw = installedAt(9, { dropColumns: {}, dropTables: ['capture_drafts'] });
    raw.exec(
      migrations.find((m) => m.version === 8).up.find((sql) => /CREATE TABLE.*capture_drafts/is.test(sql))
    );
    expect(columns(raw, 'capture_drafts')).not.toContain('base_updated_at');
    raw
      .prepare(
        `INSERT INTO capture_drafts (id, entry_local_id, created_at, updated_at, pieces_json)
         VALUES ('edit', 'e1', 'a', 'b', '[{"localId":"t1","kind":"text","content":"half-written"}]')`
      )
      .run();

    await open(raw);

    expect(versionOf(raw)).toBe(SCHEMA_VERSION);
    const draft = raw.prepare("SELECT * FROM capture_drafts WHERE id = 'edit'").get();
    // A draft from before has no base, and sends none -- the Hub then keeps every web change.
    expect(draft.base_updated_at).toBeNull();
    expect(JSON.parse(draft.pieces_json)[0].content).toBe('half-written');
  });

  it("048's v11: a v10 database's memories gain audience_changed = 0, nothing else touched", async () => {
    const raw = installedAt(10, { dropColumns: { journal_entries: ['audience_changed'] } });
    expect(columns(raw, 'journal_entries')).not.toContain('audience_changed');
    seedEntry(raw, { visibility: 'family_friends' });

    await open(raw);

    expect(versionOf(raw)).toBe(SCHEMA_VERSION);
    const entry = raw.prepare("SELECT * FROM journal_entries WHERE local_id = 'e1'").get();
    // Every memory already on a phone starts as "the audience has not been changed since the
    // server last heard it", so the first text edit after the upgrade removes nobody.
    expect(entry.audience_changed).toBe(0);
    expect(entry.visibility).toBe('family_friends');
  });

  it("058's v13: a v12 database's memories gain shared_with = null, visibility and the rest untouched", async () => {
    const raw = installedAt(12, { dropColumns: { journal_entries: ['shared_with'] } });
    expect(columns(raw, 'journal_entries')).not.toContain('shared_with');
    seedEntry(raw, { visibility: 'family_friends' });

    await open(raw);

    expect(versionOf(raw)).toBe(SCHEMA_VERSION);
    const entries = raw.prepare('SELECT * FROM journal_entries ORDER BY local_id').all();
    expect(entries).toHaveLength(1);
    // No memory already on a phone gains a chosen list, so none changes its audience.
    expect(entries[0].shared_with).toBeNull();
    expect(entries[0].visibility).toBe('family_friends');
  });

  it("065's v14: a v13 database's memories gain pending_audience_kind = null, audience untouched", async () => {
    const raw = installedAt(13, { dropColumns: { journal_entries: ['pending_audience_kind'] } });
    expect(columns(raw, 'journal_entries')).not.toContain('pending_audience_kind');
    seedEntry(raw, { visibility: 'family' });

    await open(raw);

    expect(versionOf(raw)).toBe(SCHEMA_VERSION);
    const entries = raw.prepare('SELECT * FROM journal_entries ORDER BY local_id').all();
    expect(entries).toHaveLength(1);
    // No memory already on a phone gains a pending kind, so none is re-resolved (FR-014).
    expect(entries[0].pending_audience_kind).toBeNull();
    expect(entries[0].visibility).toBe('family');
  });

  it("067's v15: a v14 database's memories gain time_of_day = null, date and visibility untouched", async () => {
    const raw = installedAt(14, { dropColumns: { journal_entries: ['time_of_day'] } });
    expect(columns(raw, 'journal_entries')).not.toContain('time_of_day');
    seedEntry(raw, { visibility: 'family' });

    await open(raw);

    expect(versionOf(raw)).toBe(SCHEMA_VERSION);
    const entries = raw.prepare('SELECT * FROM journal_entries ORDER BY local_id').all();
    expect(entries).toHaveLength(1);
    // No memory already on a phone gains a time nobody picked -- 'midnight' would be a guess.
    expect(entries[0].time_of_day).toBeNull();
    expect(entries[0].visibility).toBe('family');
  });

  it("080's v16: a v15 database gains the two import tables, empty, and its memories are untouched", async () => {
    const raw = installedAt(15, {
      dropColumns: {},
      dropTables: ['import_continue', 'import_continue_meta'],
    });
    const tablesOf = () =>
      raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name);
    expect(tablesOf()).not.toContain('import_continue');
    expect(tablesOf()).not.toContain('import_continue_meta');
    seedEntry(raw, { visibility: 'family' });
    const before = raw.prepare('SELECT * FROM journal_entries').all();

    await open(raw);

    expect(versionOf(raw)).toBe(SCHEMA_VERSION);
    expect(tablesOf()).toEqual(expect.arrayContaining(['import_continue', 'import_continue_meta']));
    expect(columns(raw, 'import_continue')).toEqual(['user_id', 'asset_id']);
    expect(columns(raw, 'import_continue_meta')).toEqual(['user_id', 'total', 'journal_id', 'started_at']);
    expect(countOf('import_continue')).toBe(0);
    expect(raw.prepare('SELECT * FROM journal_entries').all()).toEqual(before);

    function countOf(table) {
      return raw.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
    }
  });

  it("098's v17: a v16 database's memories gain location_captured_at = null, place and visibility untouched", async () => {
    const raw = installedAt(16, { dropColumns: { journal_entries: ['location_captured_at'] } });
    expect(columns(raw, 'journal_entries')).not.toContain('location_captured_at');
    seedEntry(raw, { visibility: 'family', location_lat: 38.7, location_lng: -9.1, location_name: 'Alfama' });

    await open(raw);

    expect(versionOf(raw)).toBe(SCHEMA_VERSION);
    const entries = raw.prepare('SELECT * FROM journal_entries ORDER BY local_id').all();
    expect(entries).toHaveLength(1);
    // No memory already on a phone gains a captured instant nobody's GPS recorded.
    expect(entries[0].location_captured_at).toBeNull();
    expect(entries[0].location_lat).toBe(38.7);
    expect(entries[0].visibility).toBe('family');
  });

  it('opening an up-to-date database again changes nothing', async () => {
    const again = installedAt(SCHEMA_VERSION, { dropColumns: {} });
    seedEntry(again, { location_sharing: 'everyone' });
    await open(again);

    const entry = again.prepare("SELECT * FROM journal_entries WHERE local_id = 'e1'").get();
    expect(entry.location_sharing).toBe('everyone');
    // Nothing re-ran: the cached addresses a current build wrote are not cleared again.
    expect(JSON.parse(entry.content_blocks)[0].media[0].thumbnailUrl).toBe(
      'https://api/api/v1/media/t/srv-1'
    );
    expect(versionOf(again)).toBe(SCHEMA_VERSION);
  });

  it('column present at schema version 4 (killed between the ALTER and the version write) completes', async () => {
    const raw = installedAt(4, {
      dropColumns: { journal_entries: ['location_sharing'], media_queue: ['display_server_url'] },
    });
    seedEntry(raw, { date_precision: 'month' });

    await open(raw);

    expect(columns(raw, 'journal_entries')).toContain('location_sharing');
    const entry = raw.prepare("SELECT * FROM journal_entries WHERE local_id = 'e1'").get();
    expect(entry.date_precision).toBe('month');
    expect(entry.location_sharing).toBe('private');
    expect(versionOf(raw)).toBe(SCHEMA_VERSION);
  });

  it('v6 has the same exposure: location_sharing present at schema version 5 completes', async () => {
    const raw = installedAt(5, { dropColumns: { media_queue: ['display_server_url'] } });
    seedEntry(raw, { location_sharing: 'family' });

    await open(raw);

    const entry = raw.prepare("SELECT * FROM journal_entries WHERE local_id = 'e1'").get();
    expect(entry.location_sharing).toBe('family');
    expect(versionOf(raw)).toBe(SCHEMA_VERSION);
  });
});
