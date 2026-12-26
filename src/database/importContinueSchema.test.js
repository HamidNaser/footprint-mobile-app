/**
 * @jest-environment node
 *
 * Schema v16 (080-choose-photos-to-import, FR-021, FR-024): the two tables that remember an
 * unfinished import on the phone, `import_continue` and `import_continue_meta`.
 *
 * <p>
 * The migration only adds the two tables. It changes no existing data, so this runs the real
 * migration SQL on a real SQLite engine (Node's own, the same SQL production runs) on a v15
 * database holding a real row, and asks what survives. A fresh install must end with the same
 * tables as an upgraded phone.
 * </p>
 */

import { DatabaseSync } from 'node:sqlite';
import { CREATE_TABLES, SCHEMA_VERSION } from './schema';
import { migrations } from './migrations';

const TABLES = ['import_continue', 'import_continue_meta'];

const adding = migrations.find((m) =>
  m.up.some((sql) => typeof sql === 'string' && /import_continue/i.test(sql))
);

const runUp = (db, migration) => {
  for (const statement of migration.up) {
    if (typeof statement === 'string' && statement.trim()) db.exec(statement);
  }
};

const columnsOf = (db, table) =>
  db.prepare(`PRAGMA table_info(${table})`).all().map((c) => ({
    name: c.name,
    type: c.type,
    notnull: c.notnull,
    pk: c.pk,
  }));

const tableNames = (db) =>
  db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name);

describe('import_continue schema (v16)', () => {
  let db;
  afterEach(() => {
    if (db) db.close();
    db = null;
  });

  it('is numbered 16, on top of 067\'s v15, and is the latest version', () => {
    expect(adding).toBeDefined();
    expect(adding.version).toBe(16);
    expect(SCHEMA_VERSION).toBe(16);
  });

  it('declares both tables in CREATE_TABLES with the columns of data-model.md', () => {
    db = new DatabaseSync(':memory:');
    TABLES.forEach((t) => db.exec(CREATE_TABLES[t]));

    expect(columnsOf(db, 'import_continue')).toEqual([
      { name: 'user_id', type: 'TEXT', notnull: 1, pk: 1 },
      { name: 'asset_id', type: 'TEXT', notnull: 1, pk: 2 },
    ]);
    expect(columnsOf(db, 'import_continue_meta')).toEqual([
      { name: 'user_id', type: 'TEXT', notnull: 0, pk: 1 },
      { name: 'total', type: 'INTEGER', notnull: 1, pk: 0 },
      { name: 'journal_id', type: 'TEXT', notnull: 0, pk: 0 },
      { name: 'started_at', type: 'INTEGER', notnull: 1, pk: 0 },
    ]);
  });

  it('keeps one row per photograph per person, and the same photograph for two people', () => {
    db = new DatabaseSync(':memory:');
    db.exec(CREATE_TABLES.import_continue);
    const ins = db.prepare('INSERT INTO import_continue (user_id, asset_id) VALUES (?, ?)');
    ins.run('u1', 'a1');
    ins.run('u2', 'a1');
    expect(() => ins.run('u1', 'a1')).toThrow();
    expect(db.prepare("SELECT COUNT(*) AS n FROM import_continue WHERE user_id = 'u1'").get().n).toBe(1);
  });

  it('the v16 migration creates both tables on a v15 database and changes nothing else', () => {
    db = new DatabaseSync(':memory:');
    const others = Object.entries(CREATE_TABLES).filter(([name]) => !TABLES.includes(name));
    others.forEach(([, sql]) => db.exec(sql));
    db.prepare(
      `INSERT INTO journal_entries (local_id, journal_id, user_id, date, content_blocks, visibility, created_at, updated_at)
       VALUES ('e1', 'j1', 'u1', '2018-07-04', '[]', 'family', 1, 1)`
    ).run();
    const before = db.prepare('SELECT * FROM journal_entries').all();
    const tablesBefore = tableNames(db).sort();
    expect(tablesBefore).not.toEqual(expect.arrayContaining(TABLES));

    runUp(db, adding);

    expect(tableNames(db).sort()).toEqual([...tablesBefore, ...TABLES].sort());
    expect(db.prepare('SELECT * FROM journal_entries').all()).toEqual(before);
    TABLES.forEach((t) => expect(db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n).toBe(0));
  });

  it('running the migration twice does no harm (a phone killed before the version was recorded)', () => {
    db = new DatabaseSync(':memory:');
    runUp(db, adding);
    expect(() => runUp(db, adding)).not.toThrow();
  });

  it('an upgraded phone and a fresh install end with the same tables', () => {
    const fresh = new DatabaseSync(':memory:');
    TABLES.forEach((t) => fresh.exec(CREATE_TABLES[t]));
    db = new DatabaseSync(':memory:');
    runUp(db, adding);
    TABLES.forEach((t) => expect(columnsOf(db, t)).toEqual(columnsOf(fresh, t)));
    fresh.close();
  });
});
