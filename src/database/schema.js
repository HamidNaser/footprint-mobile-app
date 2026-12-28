/**
 * Database Schema Definitions
 * 
 * This file contains all table schemas for the local SQLite database.
 * The database stores journal entries, media queue, and sync metadata
 * for offline-first functionality.
 */

// Current schema version - increment when making breaking changes
export const SCHEMA_VERSION = 17;

/**
 * SQL statements to create all tables
 */
export const CREATE_TABLES = {
  /**
   * Journal entries stored locally
   * - local_id: UUID generated on device, primary key
   * - server_id: ID from backend, null until synced
   * - sync_status: tracks sync state (pending, syncing, synced, conflict, local_only)
   */
  journal_entries: `
    CREATE TABLE IF NOT EXISTS journal_entries (
      local_id TEXT PRIMARY KEY,
      server_id TEXT,
      journal_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      date TEXT NOT NULL,
      -- How much of \`date\` is real: day, month or year (FR-013c). A box of scans dated
      -- "1978" stores 1 January 1978, and without this the app shows a day nobody supplied.
      -- Defaulted rather than nullable: "to the day" and "unknown" are different things, and
      -- every row written before v5 meant the former.
      date_precision TEXT NOT NULL DEFAULT 'day',
      content_blocks TEXT NOT NULL,
      location_lat REAL,
      location_lng REAL,
      location_name TEXT,
      -- What the device's own geocoder said about that position (030, FR-012). Nullable with no
      -- default: NULL means "the device did not say", and the server derives a name itself.
      location_city TEXT,
      location_region TEXT,
      location_country TEXT,
      location_country_code TEXT,
      -- 098 (FR-016, storage half): the UTC instant the device's GPS reported this position, an
      -- ISO-8601 string exactly as recorded -- never a guess, and never rewritten for being
      -- implausible (that is a read-time ordering rule only, as with each block's own capturedAt
      -- inside content_blocks). Nullable with no default: a memory with no captured position, or
      -- one written before this column existed, has no instant to backfill.
      location_captured_at TEXT,
      visibility TEXT DEFAULT 'private',
      -- 1 when the person picked a different audience and the server has not heard it yet
      -- (048 R4). The word in \`visibility\` is re-sent on every edit, so the server cannot tell a
      -- deliberate pick from a text edit; this is what says so. Cleared once that push succeeds
      -- or a pull applies the server's own word.
      audience_changed INTEGER NOT NULL DEFAULT 0,
      -- Who may see this memory's EXACT coordinates: private | family | everyone. Distinct from
      -- \`visibility\`, which decides who sees the memory at all; anybody below this level sees a
      -- coarsened (~1km) position instead. The compose screen has offered this control per
      -- memory from the start and there was nowhere to put the answer, so it was discarded and
      -- the account-wide default applied -- the opposite of what the person had just tapped.
      -- Defaulted to 'private' rather than nullable: it is the value the picker shows, and the
      -- narrowest, so a row with no explicit answer can only ever under-share.
      location_sharing TEXT NOT NULL DEFAULT 'private',
      reactions_likes INTEGER DEFAULT 0,
      reactions_liked_by TEXT,
      comments_count INTEGER DEFAULT 0,
      sync_status TEXT DEFAULT 'pending',
      -- NULL | 'waiting' | 'refused'. The only record of what the server last said about the
      -- chosen audience (research R15) -- a batch source_unavailable/do_not_resend or a
      -- single-operation 503/422 audience refusal. No sync_queue conflict row is written for
      -- it, so it is deliberately nullable rather than defaulted: a missing value means the
      -- server has not refused anything, not "unknown".
      share_state TEXT,
      -- The server's updatedAt from the last server copy received (pull: createFromServer,
      -- applyServerUpdate). The reference for the read-time piece-ordering rule; NULL means no
      -- threshold applies (research R2), which is why this is nullable rather than defaulted.
      server_updated_at TEXT,
      -- 053 T024 (contracts/screens.md): the narrator's current display name, carried on the
      -- server entry's storyOf and kept so JournalComposeModal can show "<name> can always see
      -- it." on the recorder's own edit screen without a live call. Nullable with no default:
      -- an entry with no narrator, or one pulled before this column existed, has nothing to
      -- backfill -- NULL means "no narrator", not "unknown".
      narrator_name TEXT,
      -- 058: JSON array of user ids a 'custom' memory is shared with. NULL for every memory saved
      -- before this column existed, and for any memory with no chosen list.
      shared_with TEXT,
      -- 065: a named audience the server has not yet turned into people ('immediate_family').
      -- Sent as audience.kind and replaced by 'custom' plus the returned people on success. NULL
      -- for every memory saved before this column existed, and for any memory with no pending kind.
      pending_audience_kind TEXT,
      -- 067 (FR-008, FR-009): the memory's own time of day, "HH:mm" (the same zero-padded,
      -- 24-hour format the backend validates -- see src/utils/timeOfDay.js). Nullable with no
      -- default: a memory has no time until somebody picks one, and 'midnight' would be a guess
      -- wearing the shape of a fact -- exactly what date_precision above exists to avoid for dates.
      time_of_day TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      synced_at INTEGER,
      deleted_at INTEGER
    );
  `,

  /**
   * Media files pending upload to S3
   * - Tracks local file path and upload status
   * - Links to journal entry via entry_local_id
   */
  media_queue: `
    CREATE TABLE IF NOT EXISTS media_queue (
      local_id TEXT PRIMARY KEY,
      entry_local_id TEXT NOT NULL,
      file_path TEXT NOT NULL,
      media_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      width INTEGER,
      height INTEGER,
      duration INTEGER,
      server_url TEXT,
      thumbnail_path TEXT,
      thumbnail_server_url TEXT,
      display_server_url TEXT,
      upload_status TEXT DEFAULT 'pending',
      retry_count INTEGER DEFAULT 0,
      error_message TEXT,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (entry_local_id) REFERENCES journal_entries(local_id) ON DELETE CASCADE
    );
  `,

  /**
   * What the phone read off a photograph, kept until the server has its own copy.
   *
   * The case this exists for: photographs taken in a field with no signal, the OS killing
   * the app to reclaim memory, and the upload happening days later. Everything the file
   * knew was read at capture time and otherwise lives only in memory, so without this the
   * photograph arrives with none of it — and FR-014 quietly fails for exactly the
   * photographs that are hardest to take again (research.md #13).
   *
   * `confirmed_at` is the whole point: a row is cleared only once the server holds the
   * same facts. Clearing on send would trade a durable copy for a hopeful one.
   */
  photo_metadata: `
    CREATE TABLE IF NOT EXISTS photo_metadata (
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
    );
  `,

  /**
   * The one unsaved memory per slot -- a new capture, or an edit of a saved one (FR-012,
   * FR-013). Exactly two rows ever: id 'new' and id 'edit', `entry_local_id` naming the memory
   * being edited (NULL for 'new'). Held only on the phone: never read by `SyncEngine`, never
   * enqueued, and a row and its media folder are deleted once the save it describes resolves.
   *
   * `base_updated_at` (046, v10): for an edit, the server `updatedAt` of the copy its pieces were
   * read from, sent with the save so the Hub never lets this older copy erase words added on the
   * web since. NULL for a new memory and for any draft written before v10, which then sends none.
   */
  capture_drafts: `
    CREATE TABLE IF NOT EXISTS capture_drafts (
      id TEXT PRIMARY KEY,
      entry_local_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      pieces_json TEXT NOT NULL,
      base_updated_at TEXT
    );
  `,

  /**
   * Sync metadata for incremental sync
   * Key-value store for sync cursors and timestamps
   */
  sync_metadata: `
    CREATE TABLE IF NOT EXISTS sync_metadata (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `,

  /**
   * Cached user data for offline access
   * Stores family/friends info for display when offline
   */
  cached_users: `
    CREATE TABLE IF NOT EXISTS cached_users (
      user_id TEXT PRIMARY KEY,
      name TEXT,
      handle TEXT,
      email TEXT,
      avatar_url TEXT,
      avatar_local_path TEXT,
      relationship TEXT,
      location_lat REAL,
      location_lng REAL,
      location_name TEXT,
      location_updated_at INTEGER,
      updated_at INTEGER NOT NULL
    );
  `,

  /**
   * Comments on journal entries (cached for offline)
   */
  cached_comments: `
    CREATE TABLE IF NOT EXISTS cached_comments (
      local_id TEXT PRIMARY KEY,
      server_id TEXT,
      entry_local_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      synced_at INTEGER,
      FOREIGN KEY (entry_local_id) REFERENCES journal_entries(local_id) ON DELETE CASCADE
    );
  `,

  /**
   * Sync queue for operations that need to be sent to server
   */
  sync_queue: `
    CREATE TABLE IF NOT EXISTS sync_queue (
      id TEXT PRIMARY KEY,
      operation_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      server_id TEXT,
      payload TEXT NOT NULL,
      status TEXT DEFAULT 'pending',
      priority INTEGER DEFAULT 0,
      retry_count INTEGER DEFAULT 0,
      last_error TEXT,
      result TEXT,
      conflict_data TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT,
      completed_at TEXT
    );
  `,

  /**
   * The photographs chosen for an import that has not finished (080 FR-021, FR-024).
   * One row per photograph per person, deleted as each is registered. Belongs to the person who
   * started it; wiped with everything else on sign-out. "How many left" is COUNT(*), never stored.
   */
  import_continue: `
    CREATE TABLE IF NOT EXISTS import_continue (
      user_id TEXT NOT NULL,
      asset_id TEXT NOT NULL,
      PRIMARY KEY (user_id, asset_id)
    );
  `,

  /**
   * One row per person with an unfinished import: how many were chosen and where they were going.
   * A row with no import_continue rows left means everything is uploaded but grouping is not done.
   */
  import_continue_meta: `
    CREATE TABLE IF NOT EXISTS import_continue_meta (
      user_id TEXT PRIMARY KEY,
      total INTEGER NOT NULL,
      journal_id TEXT,
      started_at INTEGER NOT NULL
    );
  `,

  /**
   * Schema version tracking for migrations
   */
  schema_version: `
    CREATE TABLE IF NOT EXISTS schema_version (
      version INTEGER PRIMARY KEY,
      applied_at INTEGER NOT NULL
    );
  `,
};

/**
 * Indexes for better query performance
 */
export const CREATE_INDEXES = [
  // Journal entries indexes
  'CREATE INDEX IF NOT EXISTS idx_entries_journal_id ON journal_entries(journal_id);',
  'CREATE INDEX IF NOT EXISTS idx_entries_user_id ON journal_entries(user_id);',
  'CREATE INDEX IF NOT EXISTS idx_entries_date ON journal_entries(date);',
  'CREATE INDEX IF NOT EXISTS idx_entries_sync_status ON journal_entries(sync_status);',
  'CREATE INDEX IF NOT EXISTS idx_entries_server_id ON journal_entries(server_id);',
  
  // Media queue indexes
  'CREATE INDEX IF NOT EXISTS idx_media_entry_id ON media_queue(entry_local_id);',
  'CREATE INDEX IF NOT EXISTS idx_media_upload_status ON media_queue(upload_status);',
  
  // Cached users indexes
  'CREATE INDEX IF NOT EXISTS idx_users_relationship ON cached_users(relationship);',
  
  // Comments indexes
  'CREATE INDEX IF NOT EXISTS idx_comments_entry_id ON cached_comments(entry_local_id);',
  
  // Sync queue indexes
  'CREATE INDEX IF NOT EXISTS idx_sync_queue_status ON sync_queue(status);',
  'CREATE INDEX IF NOT EXISTS idx_sync_queue_entity ON sync_queue(entity_id);',
];

/**
 * Sync status values
 */
export const SyncStatus = {
  PENDING: 'pending',       // Needs to be synced
  SYNCING: 'syncing',       // Currently syncing
  SYNCED: 'synced',         // Successfully synced
  CONFLICT: 'conflict',     // Sync conflict detected
  LOCAL_ONLY: 'local_only', // User chose not to sync (local-only mode)
  FAILED: 'failed',         // Sync failed after retries
};

/**
 * What `journal_entries.share_state` may hold: the only record of what the server last said
 * about a memory's chosen audience (research R15). `null` means it has said nothing, which is
 * every memory until it has not.
 *
 * Here beside `SyncStatus`, and not in `SyncEngine.js`, because the column is this file's and
 * the sync engine is only one of its readers: the memory's own card has to render these two
 * states, and a component importing a card string out of the sync engine is a dependency
 * pointing the wrong way.
 */
export const ShareState = {
  /** The server could not work the audience out yet; the phone sends it again by itself. */
  WAITING: 'waiting',
  /** It never will, so the phone has stopped. Nothing about the memory is shared. */
  REFUSED: 'refused',
};

/**
 * Upload status values for media
 */
export const UploadStatus = {
  PENDING: 'pending',
  UPLOADING: 'uploading',
  UPLOADED: 'uploaded',
  FAILED: 'failed',
};

/**
 * Content block types
 */
export const ContentBlockType = {
  TEXT: 'text',
  PHOTOS: 'photos',
  AUDIO: 'audio',
  VIDEO: 'video',
  // Stored on entries but not yet rendered by JournalEntryCard. Declared so
  // ContentBlock.location() emits a real type -- it previously referenced a
  // missing constant and produced `type: undefined`, which renders as nothing.
  LOCATION: 'location',
};

/**
 * Visibility options
 */
export const Visibility = {
  PRIVATE: 'private',
  FRIENDS: 'friends',
  FAMILY: 'family',
  PUBLIC: 'public',
};

/**
 * Sync queue operation types
 */
export const SyncOperation = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
};

/**
 * Entity types for sync queue
 */
export const EntityType = {
  JOURNAL_ENTRY: 'journal_entry',
  COMMENT: 'comment',
  REACTION: 'reaction',
  MEDIA: 'media',
};
