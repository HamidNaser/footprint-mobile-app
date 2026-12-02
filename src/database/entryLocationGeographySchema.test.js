/**
 * @jest-environment node
 *
 * Schema v9 (030-place-geography, FR-012): the city, state, country and country code the phone
 * already knows for a memory's position, kept per memory so they can be sent with it.
 *
 * Real migration SQL, real SQLite engine (Node's own, as `expo-sqlite` is native), real pre-v9
 * table holding a real row: the dangerous half is losing rows on the way up.
 */

import { DatabaseSync } from 'node:sqlite';
import { CREATE_TABLES, SCHEMA_VERSION } from './schema';
import { migrations } from './migrations';

const COLUMNS = ['location_city', 'location_region', 'location_country', 'location_country_code'];

const adding = migrations.find((m) =>
  m.up.some((sql) => typeof sql === 'string' && /location_city/i.test(sql))
);

/** `journal_entries` as v8 declared it: production's statement with the new columns taken out. */
const PRE_V9 = CREATE_TABLES.journal_entries.replace(/^.*location_(city|region|country|country_code)\b.*$/gm, '');

const insertOld = (db) =>
  db
    .prepare(
      `INSERT INTO journal_entries (local_id, journal_id, user_id, date, content_blocks, created_at, updated_at)
       VALUES ('entry-1', 'j1', 'u1', '2018-07-04', '[]', 1, 1)`
    )
    .run();

describe('journal_entries location geography columns', () => {
  let db;
  afterEach(() => { if (db) db.close(); db = null; });

  it('are there on a fresh install, nullable', () => {
    db = new DatabaseSync(':memory:');
    db.exec(CREATE_TABLES.journal_entries);
    insertOld(db);
    const row = db.prepare('SELECT * FROM journal_entries').get();
    for (const c of COLUMNS) expect(row[c]).toBeNull();
  });

  it('are added by migration to an existing database, keeping its rows', () => {
    expect(adding).toBeDefined();
    db = new DatabaseSync(':memory:');
    db.exec(PRE_V9);
    expect(db.prepare('PRAGMA table_info(journal_entries)').all().map((c) => c.name)).not.toContain('location_city');
    insertOld(db);

    for (const sql of adding.up) if (typeof sql === 'string') db.exec(sql);

    const row = db.prepare('SELECT * FROM journal_entries').get();
    expect(row.local_id).toBe('entry-1');
    expect(row.date).toBe('2018-07-04');
    for (const c of COLUMNS) expect(row[c]).toBeNull();
  });

  it('moves the schema version on, so the migration actually runs', () => {
    expect(adding.version).toBe(9);
    expect(Math.max(...migrations.map((m) => m.version))).toBe(SCHEMA_VERSION);
  });
});
