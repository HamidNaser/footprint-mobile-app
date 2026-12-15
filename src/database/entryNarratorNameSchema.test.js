/**
 * @jest-environment node
 *
 * The narrator's name, kept per memory (schema v12, 053 T024).
 *
 * <p>
 * A story Sara records about Omar lands as a new entry Sara owns, carrying the Hub's
 * `NarratorId` -- Omar. The Hub tells Sara's own phone who that narrator is on every pull
 * (`storyOf.name`), and `journal_entries` had nowhere to keep the answer, so
 * `JournalComposeModal`'s locked "<name> can always see it." line had nothing to read. This
 * column is where the name lands.
 * </p>
 *
 * <p>
 * Behaviour, not source text, as `entryLocationSharingSchema.test.js` is: the real migration
 * SQL against a real SQLite engine on a real pre-v12 table holding a real row.
 * </p>
 */

import { DatabaseSync } from 'node:sqlite';
import { CREATE_TABLES, SCHEMA_VERSION } from './schema';
import { migrations } from './migrations';

/** The migration that adds the column, found by what it does rather than by its position. */
const adding = migrations.find((m) =>
  m.up.some((sql) => typeof sql === 'string' && /narrator_name/i.test(sql))
);

/**
 * `journal_entries` as v11 declared it: production's own statement with the new column taken
 * back out. Derived from production rather than copied, so this cannot quietly stop
 * resembling it.
 */
const PRE_V12 = CREATE_TABLES.journal_entries
  .replace(/^.*narrator_name.*$/gm, '')
  .replace(/^\s*--.*narrator.*locked line.*$/gim, '');

/** The columns a v11 build knew about, in order, so a row can be inserted the way v11 inserted it. */
const PRE_V12_COLUMNS = [
  'local_id', 'journal_id', 'user_id', 'date', 'content_blocks', 'visibility',
  'created_at', 'updated_at',
];

const insertPreV12 = (db, localId) =>
  db
    .prepare(
      `INSERT INTO journal_entries (${PRE_V12_COLUMNS.join(', ')})
       VALUES (${PRE_V12_COLUMNS.map(() => '?').join(', ')})`
    )
    .run(localId, 'j1', 'u1', '2018-07-04', '[]', 'private', 1, 1);

describe('journal_entries.narrator_name', () => {
  let db;

  afterEach(() => { if (db) db.close(); db = null; });

  it('is there on a fresh install, defaulting to no narrator', () => {
    db = new DatabaseSync(':memory:');
    db.exec(CREATE_TABLES.journal_entries);

    db.prepare(
      `INSERT INTO journal_entries (local_id, journal_id, user_id, date, content_blocks, created_at, updated_at)
       VALUES ('e1', 'j1', 'u1', '2026-01-01', '[]', 1, 1)`
    ).run();

    const [row] = db.prepare('SELECT * FROM journal_entries').all();
    expect(row.narrator_name).toBeNull();
  });

  it('reaches a database that already existed, not only a fresh install', () => {
    // A column declared only in CREATE_TABLES reaches fresh installs and nobody else -- the
    // trap every earlier migration in this file exists to avoid.
    db = new DatabaseSync(':memory:');
    db.exec(PRE_V12);
    insertPreV12(db, 'entry-1');

    for (const statement of adding.up) db.exec(statement);

    const [row] = db.prepare('SELECT * FROM journal_entries').all();
    expect(row.narrator_name).toBeNull();
  });

  it('backfills nothing: a row that predates the column has no name to invent', () => {
    expect(adding.up.join('\n')).not.toMatch(/UPDATE\s+journal_entries/i);
  });

  it('can hold a name once sync writes one', () => {
    db = new DatabaseSync(':memory:');
    db.exec(CREATE_TABLES.journal_entries);

    db.prepare(
      `INSERT INTO journal_entries (local_id, journal_id, user_id, date, content_blocks, narrator_name, created_at, updated_at)
       VALUES ('e1', 'j1', 'u1', '2026-01-01', '[]', 'Omar', 1, 1)`
    ).run();

    const [row] = db.prepare('SELECT * FROM journal_entries').all();
    expect(row.narrator_name).toBe('Omar');
  });

  it('moves the schema version on, so the migration actually runs', () => {
    expect(adding.version).toBe(12);
    expect(adding.version).toBeLessThanOrEqual(SCHEMA_VERSION);
    expect(Math.max(...migrations.map((m) => m.version))).toBe(SCHEMA_VERSION);
  });

  it('leaves the rest of the row alone', () => {
    db = new DatabaseSync(':memory:');
    db.exec(PRE_V12);
    insertPreV12(db, 'entry-1');

    for (const statement of adding.up) db.exec(statement);

    const [row] = db.prepare('SELECT * FROM journal_entries').all();
    expect(row.visibility).toBe('private');
    expect(row.date).toBe('2018-07-04');
    expect(row.local_id).toBe('entry-1');
  });
});
