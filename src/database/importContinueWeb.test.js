/**
 * @jest-environment jsdom
 */
// Feature 080 (FR-021, FR-024): the browser backend creates the same two tables as the native
// schema, behaves like SQLite on them, and the sign-out wipe (clearDatabase) empties both.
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

const left = async (user) =>
  (await db.getFirstAsync('SELECT COUNT(*) AS n FROM import_continue WHERE user_id = ?', [user])).n;

const seed = async () => {
  for (const [u, a] of [['u1', 'a1'], ['u1', 'a2'], ['u2', 'a1']]) {
    await db.runAsync('INSERT INTO import_continue (user_id, asset_id) VALUES (?, ?)', [u, a]);
  }
  await db.runAsync(
    'INSERT INTO import_continue_meta (user_id, total, journal_id, started_at) VALUES (?, ?, ?, ?)',
    ['u1', 2, 'j1', 1000]
  );
};

describe('import_continue on the web database', () => {
  it('has both tables from a fresh start, counting per person', async () => {
    await seed();
    expect(await left('u1')).toBe(2);
    expect(await left('u2')).toBe(1);
    const meta = await db.getFirstAsync('SELECT * FROM import_continue_meta WHERE user_id = ?', ['u1']);
    expect(meta).toMatchObject({ user_id: 'u1', total: 2, journal_id: 'j1', started_at: 1000 });
  });

  it('refuses the same photograph twice for one person, as SQLite does', async () => {
    await seed();
    await expect(
      db.runAsync('INSERT INTO import_continue (user_id, asset_id) VALUES (?, ?)', ['u1', 'a1'])
    ).rejects.toThrow();
  });

  it('deletes one photograph for one person only', async () => {
    await seed();
    await db.runAsync('DELETE FROM import_continue WHERE user_id = ? AND asset_id = ?', ['u1', 'a1']);
    expect(await left('u1')).toBe(1);
    expect(await left('u2')).toBe(1);
  });

  it('the sign-out wipe empties both tables (FR-024)', async () => {
    await seed();
    await web.clearDatabase();
    expect(await left('u1')).toBe(0);
    expect(await left('u2')).toBe(0);
    const meta = await db.getFirstAsync('SELECT * FROM import_continue_meta WHERE user_id = ?', ['u1']);
    expect(meta == null).toBe(true);
  });
});
