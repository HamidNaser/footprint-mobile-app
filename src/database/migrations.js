/**
 * Database Migrations
 * 
 * This file contains migration scripts to upgrade the database schema
 * between versions. Each migration is idempotent and can be safely
 * run multiple times.
 */

const CACHED_ADDRESS_KEYS = [
  'thumbnailUrl',
  'thumbnailUri',
  'displayUrl',
  'displayUri',
  'thumbnailServerUrl', // a video's preview address
];

/** A server address, as opposed to the device's own file:// copy. */
const isRemoteAddress = (v) => typeof v === 'string' && /^(https?:\/\/|\/)/i.test(v);

/**
 * v7 step: drop cached rendition addresses from every entry's media. mediaSource ignores
 * the retired ones and the status poller supplies the new ones. Device paths are left alone.
 */
async function clearCachedMediaAddresses(db) {
  const rows = await db.getAllAsync('SELECT local_id, content_blocks FROM journal_entries');
  for (const row of rows || []) {
    let blocks;
    try {
      blocks = JSON.parse(row.content_blocks || '[]');
    } catch {
      continue;
    }
    if (!Array.isArray(blocks)) continue;

    let changed = false;
    const cleaned = blocks.map((block) => {
      if (!block || !Array.isArray(block.media)) return block;
      const media = block.media.map((m) => {
        if (!m || typeof m !== 'object') return m;
        const next = { ...m };
        for (const key of CACHED_ADDRESS_KEYS) {
          if (isRemoteAddress(next[key])) {
            delete next[key];
            changed = true;
          }
        }
        return next;
      });
      return { ...block, media };
    });

    if (changed) {
      await db.runAsync('UPDATE journal_entries SET content_blocks = ? WHERE local_id = ?', [
        JSON.stringify(cleaned),
        row.local_id,
      ]);
    }
  }
}

/**
 * Migration definitions
 * Each migration has:
 * - version: The schema version this migration upgrades to
 * - description: What this migration does
 * - up: SQL statements to apply the migration
 * - down: SQL statements to rollback (optional, for development)
 */
export const migrations = [
  {
    version: 1,
    description: 'Initial schema - journal entries, media queue, sync metadata',
    up: [
      // This is handled by CREATE_TABLES in schema.js
      // No additional migration needed for v1
    ],
    down: [
      'DROP TABLE IF EXISTS sync_queue;',
      'DROP TABLE IF EXISTS cached_comments;',
      'DROP TABLE IF EXISTS cached_users;',
      'DROP TABLE IF EXISTS sync_metadata;',
      'DROP TABLE IF EXISTS media_queue;',
      'DROP TABLE IF EXISTS journal_entries;',
      'DROP TABLE IF EXISTS schema_version;',
    ],
  },
  {
    version: 2,
    description: 'Rebuild sync_queue to match SyncQueue.js, which never matched it',
    up: [
      // The table and its only live consumer have disagreed since the sync engine landed.
      // schema.js created entity_type/entity_local_id/last_attempt_at; SyncQueue.js — used
      // by SyncEngine and JournalRepository — writes entity_id/server_id/priority/
      // updated_at/completed_at. Every enqueue therefore failed with "no such column", and
      // the failure was swallowed: entries saved locally, reported success, and silently
      // never synced. It only became visible when a logout reset the database and
      // recreated the table from schema.js rather than leaving an older one in place.
      //
      // Dropped rather than migrated column by column. Nothing was ever successfully
      // written here — the inserts are exactly what was failing — so there is no pending
      // work to preserve, and SQLite cannot add NOT NULL columns to an existing table
      // without a rebuild anyway.
      //
      // The losing shape still has a reader: DatabaseService.js:481-543. Nothing calls it
      // (no reference to getSyncQueue/addToSyncQueue exists anywhere in src/), so it is
      // dead code left in place rather than deleted as part of a bug fix.
      'DROP TABLE IF EXISTS sync_queue;',
      `CREATE TABLE sync_queue (
        id TEXT PRIMARY KEY,
        operation_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        server_id TEXT,
        payload TEXT NOT NULL,
        status TEXT DEFAULT 'pending',
        priority INTEGER DEFAULT 0,
        retry_count INTEGER DEFAULT 0,
        last_error TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT,
        completed_at TEXT
      );`,
      'CREATE INDEX IF NOT EXISTS idx_sync_queue_status ON sync_queue(status);',
      'CREATE INDEX IF NOT EXISTS idx_sync_queue_entity ON sync_queue(entity_id);',
    ],
    down: [
      'DROP TABLE IF EXISTS sync_queue;',
    ],
  },
  {
    version: 3,
    description: 'Add the sync_queue columns v2 missed: result and conflict_data',
    up: [
      // v2 rebuilt this table from SyncQueue.js's INSERT statements and stopped there. The
      // UPDATEs use two more columns that no insert mentions: `result`, written when an
      // operation succeeds, and `conflict_data`, written when one conflicts. So enqueueing
      // worked and completing did not -- an operation would push, succeed, and then fail to
      // record that it had, leaving it to be retried forever.
      //
      // Added rather than rebuilt: unlike v2 there are now real rows here, and they are
      // pending sync operations. Dropping the table would discard work the user has done
      // and believes is saved. ALTER TABLE ADD COLUMN is safe for nullable columns.
      'ALTER TABLE sync_queue ADD COLUMN result TEXT;',
      'ALTER TABLE sync_queue ADD COLUMN conflict_data TEXT;',
    ],
    down: [
      // SQLite cannot drop columns without a table rebuild; leaving them is harmless.
    ],
  },
  // Future migrations will be added here
  // {
  //   version: 2,
  //   description: 'Add new column for feature X',
  //   up: [
  //     'ALTER TABLE journal_entries ADD COLUMN new_field TEXT;',
  //   ],
  //   down: [
  //     // SQLite doesn't support DROP COLUMN easily
  //   ],
  // },
  {
    version: 4,
    description: 'Durable photo_metadata, so capture data survives the app being killed',
    up: [
      // Every phone in the wild is on an earlier version, and a table that exists only in
      // CREATE_TABLES reaches fresh installs and nobody else.
      `CREATE TABLE IF NOT EXISTS photo_metadata (
        local_id TEXT PRIMARY KEY,
        media_local_id TEXT NOT NULL,
        content_hash TEXT,
        capture_route TEXT NOT NULL,
        taken_at_local TEXT,
        taken_at_source TEXT,
        taken_at_plausible INTEGER DEFAULT 1,
        taken_at_offset_minutes INTEGER,
        raw_lat REAL,
        raw_lng REAL,
        altitude REAL,
        lat_lng_source TEXT,
        lat_lng_plausible INTEGER DEFAULT 1,
        camera_make TEXT,
        camera_model TEXT,
        lens TEXT,
        orientation INTEGER,
        original_file_name TEXT,
        raw_metadata TEXT,
        created_at INTEGER NOT NULL,
        confirmed_at INTEGER
      );`,
      'CREATE INDEX IF NOT EXISTS idx_photo_metadata_media ON photo_metadata(media_local_id);',
      // The queue of rows still owed to the server, which is what the retry path reads.
      'CREATE INDEX IF NOT EXISTS idx_photo_metadata_unconfirmed ON photo_metadata(confirmed_at);',
    ],
    down: [
      'DROP TABLE IF EXISTS photo_metadata;',
    ],
  },
  {
    version: 5,
    description: 'journal_entries.date_precision, so an offline entry keeps how much of its date is real',
    up: [
      // Every phone in the wild is on v4, and a column declared only in CREATE_TABLES reaches
      // fresh installs and nobody else -- the same trap v4 exists to avoid.
      //
      // SQLite applies the DEFAULT to rows that are already there, so no backfill is needed:
      // every entry written before this was dated to the day, which is what 'day' says.
      "ALTER TABLE journal_entries ADD COLUMN date_precision TEXT NOT NULL DEFAULT 'day';",
    ],
    down: [
      // SQLite cannot drop a column without rebuilding the table, and rebuilding one to undo
      // an additive change risks the rows it is protecting. Left deliberately empty: the
      // column is harmless to an older build, which simply ignores it.
    ],
  },
  {
    version: 6,
    description: "journal_entries.location_sharing, so a per-memory 'who sees the exact spot' choice is kept",
    up: [
      // Every phone in the wild is on v5, and a column declared only in CREATE_TABLES reaches
      // fresh installs and nobody else -- the same trap v4 and v5 exist to avoid.
      //
      // SQLite applies the DEFAULT to rows that are already there, so no backfill is needed --
      // and none is wanted. 'private' is the narrowest level and the one the picker has always
      // shown, so an entry written before this column existed can only read back as sharing
      // its exact position with nobody. Backfilling the account-wide default instead would
      // widen rows nobody chose to widen, which is the one mistake with no safe side.
      "ALTER TABLE journal_entries ADD COLUMN location_sharing TEXT NOT NULL DEFAULT 'private';",
    ],
    down: [
      // SQLite cannot drop a column without rebuilding the table, and rebuilding one to undo an
      // additive change risks the rows it is protecting. Left deliberately empty, as v5 is: the
      // column is harmless to an older build, which simply ignores it.
    ],
  },
  {
    // 007 first wrote this as v6. main shipped its own v6 (location_sharing, PR #43) before
    // 007 merged, so this goes on top: a phone already on main's v6 would skip a second v6.
    version: 7,
    description: 'media_queue.display_server_url, and clear cached thumbnail/display addresses (007 R10)',
    up: [
      'ALTER TABLE media_queue ADD COLUMN display_server_url TEXT;',
      // Addresses cached before renditions were replaced point at the retired
      // /api/v1/media/t/ route. Cleared, not rewritten: the server owns them.
      'UPDATE media_queue SET thumbnail_server_url = NULL, display_server_url = NULL;',
      // Cached entries carry the same addresses inside content_blocks.
      clearCachedMediaAddresses,
      // No pull-cursor reset (R-a): mediaSource ignores the retired addresses and the status
      // poller supplies the new ones, and a reset would need a full re-pull and miss deletions.
    ],
    down: [
      // Additive column, harmless to an older build; cleared addresses repopulate from the server.
    ],
  },
  {
    version: 8,
    description:
      'capture_drafts table, and journal_entries.share_state / server_updated_at (013 R7, R15)',
    up: [
      // Every phone in the wild is on v7, and a table or column declared only in CREATE_TABLES
      // reaches fresh installs and nobody else -- the same trap v4 through v7 exist to avoid.
      `CREATE TABLE IF NOT EXISTS capture_drafts (
        id TEXT PRIMARY KEY,
        entry_local_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        pieces_json TEXT NOT NULL
      );`,
      // Both nullable with no DEFAULT: each is the only record of a fact the server reported,
      // and a row written before this column existed has no such fact to backfill. NULL means
      // "the server has not said", not "nothing".
      'ALTER TABLE journal_entries ADD COLUMN share_state TEXT;',
      'ALTER TABLE journal_entries ADD COLUMN server_updated_at TEXT;',
    ],
    down: [
      // capture_drafts holds no data worth preserving (FR-014: never synced), so it can be
      // dropped outright. The two columns cannot be dropped without a table rebuild, and
      // rebuilding one to undo an additive change risks the rows it is protecting -- the same
      // reasoning v5 through v7 leave in place. Harmless to an older build either way.
      'DROP TABLE IF EXISTS capture_drafts;',
    ],
  },
  {
    version: 9,
    description: 'journal_entries.location_city / region / country / country_code (030 FR-012)',
    up: [
      // Nullable with no DEFAULT: a row written before this has no geocoder answer to backfill.
      'ALTER TABLE journal_entries ADD COLUMN location_city TEXT;',
      'ALTER TABLE journal_entries ADD COLUMN location_region TEXT;',
      'ALTER TABLE journal_entries ADD COLUMN location_country TEXT;',
      'ALTER TABLE journal_entries ADD COLUMN location_country_code TEXT;',
    ],
    down: [
      // Additive columns, harmless to an older build; not dropped, as with v5 through v8.
    ],
  },
  {
    version: 10,
    description: 'capture_drafts.base_updated_at (046 stale-save rule)',
    up: [
      // Nullable with no DEFAULT: an unsaved edit kept before this has no record of which server
      // copy it was read from, and a guess would be worse than none -- a draft with no base sends
      // none, and the Hub then keeps every block changed on the server since.
      'ALTER TABLE capture_drafts ADD COLUMN base_updated_at TEXT;',
    ],
    down: [
      // Additive column, harmless to an older build; not dropped, as with v5 through v9.
    ],
  },
  {
    version: 11,
    description: 'journal_entries.audience_changed (048 R4: say when the audience really changed)',
    up: [
      // Defaulted to 0, not NULL: every existing row means "the person has not changed the
      // audience since the server last heard it", which is what keeps an upgraded phone from
      // removing anybody on its next text edit.
      'ALTER TABLE journal_entries ADD COLUMN audience_changed INTEGER NOT NULL DEFAULT 0;',
    ],
    down: [
      // Additive column, harmless to an older build; not dropped.
    ],
  },
  {
    version: 12,
    description: 'journal_entries.narrator_name (053 T024: the recorder\'s edit screen locked line)',
    up: [
      // Nullable with no DEFAULT: a row written before this column existed, or one with no
      // narrator at all, has no name to backfill -- NULL means "no narrator", not "unknown".
      'ALTER TABLE journal_entries ADD COLUMN narrator_name TEXT;',
    ],
    down: [
      // Additive column, harmless to an older build; not dropped, as with v5 through v11.
    ],
  },
  {
    version: 13,
    description: 'journal_entries.shared_with (058: the chosen list a custom memory is shared with)',
    up: [
      // Nullable JSON array of user ids, no DEFAULT: every memory already on the phone keeps
      // NULL, so none gains a list and none changes its audience.
      'ALTER TABLE journal_entries ADD COLUMN shared_with TEXT;',
    ],
    down: [
      // Additive column, harmless to an older build; not dropped, as with v5 through v12.
    ],
  },
  {
    version: 14,
    description: 'journal_entries.pending_audience_kind (065: Close family, resolved by the server when sent)',
    up: [
      // Nullable text, no DEFAULT: every memory already on the phone keeps NULL, so none is
      // re-resolved and none changes its people (FR-014).
      'ALTER TABLE journal_entries ADD COLUMN pending_audience_kind TEXT;',
    ],
    down: [
      // Additive column, harmless to an older build; not dropped, as with v5 through v13.
    ],
  },
  {
    version: 15,
    description: "journal_entries.time_of_day (067 FR-008, FR-009): the memory's own time of day",
    up: [
      // Nullable with no DEFAULT, for the same reason v5's date_precision backfill does NOT
      // apply here: every row written before this column existed has no time anybody picked,
      // and 'midnight' would be a guess wearing the shape of a fact. No backfill, because there
      // is nothing honest to backfill it with.
      //
      // Numbered 15, on top of 065's v14 (pending_audience_kind), not the v14 this migration
      // was first written as: 065 merged into release/1.0 first and had already claimed 14, so
      // this moved up rather than displacing it -- the same rule 007's v7 (not 6) follows above.
      'ALTER TABLE journal_entries ADD COLUMN time_of_day TEXT;',
    ],
    down: [
      // Additive column, harmless to an older build; not dropped, as with v5 through v14.
    ],
  },
  {
    version: 16,
    description: 'import_continue and import_continue_meta (080: an unfinished import, remembered per person)',
    up: [
      // Two new tables and nothing else: no existing row is read or changed. A fresh install gets
      // them from CREATE_TABLES; a phone already on v15 gets them here, IF NOT EXISTS so that a
      // run killed before the version was recorded can safely run again.
      `CREATE TABLE IF NOT EXISTS import_continue (
        user_id TEXT NOT NULL,
        asset_id TEXT NOT NULL,
        PRIMARY KEY (user_id, asset_id)
      );`,
      `CREATE TABLE IF NOT EXISTS import_continue_meta (
        user_id TEXT PRIMARY KEY,
        total INTEGER NOT NULL,
        journal_id TEXT,
        started_at INTEGER NOT NULL
      );`,
    ],
    down: [
      // The remembered list is only a convenience and is rebuilt when an import starts.
      'DROP TABLE IF EXISTS import_continue_meta;',
      'DROP TABLE IF EXISTS import_continue;',
    ],
  },
  {
    version: 17,
    description:
      "journal_entries.location_captured_at (098 FR-016, storage half): the UTC instant the device's GPS reported the entry's own position",
    up: [
      // Nullable with no DEFAULT, for the same reason v15's time_of_day backfill does NOT apply
      // here: every row written before this column existed has no recorded instant, and 'now'
      // (or the row's own created_at) would be a guess wearing the shape of a fact.
      'ALTER TABLE journal_entries ADD COLUMN location_captured_at TEXT;',
    ],
    down: [
      // Additive column, harmless to an older build; not dropped, as with v5 through v16.
    ],
  },
];

/**
 * Get the latest schema version
 */
export const getLatestVersion = () => {
  if (migrations.length === 0) return 1;
  return Math.max(...migrations.map(m => m.version));
};

/**
 * Get migrations that need to be applied
 * @param {number} currentVersion - Current database schema version
 * @returns {Array} Migrations to apply
 */
export const getPendingMigrations = (currentVersion) => {
  return migrations
    .filter(m => m.version > currentVersion)
    .sort((a, b) => a.version - b.version);
};

/**
 * Apply a single migration
 * @param {SQLiteDatabase} db - Database instance
 * @param {object} migration - Migration to apply
 */
export const applyMigration = async (db, migration) => {
  console.log(`[Migration] Applying v${migration.version}: ${migration.description}`);
  
  try {
    const run = async (conn) => {
      for (const statement of migration.up) {
        if (typeof statement === 'function') {
          await statement(conn);
        } else if (statement && statement.trim()) {
          // A fresh install builds its tables from CREATE_TABLES, which already has every
          // column, and then runs each migration from v1. Adding a column that is there is a
          // "duplicate column" crash, so look first.
          const add = /^\s*ALTER TABLE (\w+) ADD COLUMN (\w+)/i.exec(statement);
          if (add) {
            const columns = await conn.getAllAsync(`PRAGMA table_info(${add[1]})`);
            if ((columns || []).some((c) => c.name === add[2])) continue;
          }
          await conn.runAsync(statement);
        }
      }

      // Record the migration
      await conn.runAsync(
        'INSERT OR REPLACE INTO schema_version (version, applied_at) VALUES (?, ?)',
        [migration.version, Date.now()]
      );
    };

    // All or nothing: a migration that dies half way must not leave a half-cleared cache
    // with no version recorded.
    if (typeof db.withExclusiveTransactionAsync === 'function') {
      await db.withExclusiveTransactionAsync(run);
    } else {
      await run(db);
    }
    
    console.log(`[Migration] Successfully applied v${migration.version}`);
    return true;
  } catch (error) {
    console.error(`[Migration] Failed to apply v${migration.version}:`, error);
    throw error;
  }
};

/**
 * Run all pending migrations
 * @param {SQLiteDatabase} db - Database instance
 * @param {number} currentVersion - Current database schema version
 */
export const runMigrations = async (db, currentVersion) => {
  const pending = getPendingMigrations(currentVersion);
  
  if (pending.length === 0) {
    console.log('[Migration] Database is up to date');
    return currentVersion;
  }
  
  console.log(`[Migration] Found ${pending.length} pending migration(s)`);
  
  let newVersion = currentVersion;
  
  for (const migration of pending) {
    await applyMigration(db, migration);
    newVersion = migration.version;
  }
  
  return newVersion;
};
