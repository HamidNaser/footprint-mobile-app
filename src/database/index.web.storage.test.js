/**
 * @jest-environment jsdom
 */
// Feature 076 T031 (FR-009): the browser's storage can be full or switched off (private mode).
// The web database says so in plain words instead of failing silently.
jest.mock('../web/abilities', () => ({
  checkAbility: jest.fn(() => ({ ability: 'storage', available: true, message: '' })),
}));

const MESSAGE = "Your browser can't keep things on this device right now.";

let db;
let abilities;
beforeEach(() => {
  jest.resetModules();
  window.localStorage.clear();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  abilities = require('../web/abilities');
  abilities.checkAbility.mockImplementation(() => ({ ability: 'storage', available: true, message: '' }));
  db = require('./index.web');
});
afterEach(() => jest.restoreAllMocks());

// A new id each time: the web database refuses a duplicate primary key, as SQLite does.
let nextEntry = 0;
const insert = async () => {
  const database = await db.getDatabase();
  nextEntry += 1;
  await database.runAsync('INSERT INTO journal_entries (local_id) VALUES (?)', [`entry_${nextEntry}`]);
};

describe('web database storage problems', () => {
  it('has no problem while the browser keeps what is written', async () => {
    await db.initializeDatabase();
    await insert();
    expect(db.getStorageProblem()).toBeNull();
  });

  it('says so when a write to browser storage fails (full or private mode)', async () => {
    await db.initializeDatabase();
    const seen = [];
    db.onStorageProblem((m) => seen.push(m));
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    abilities.checkAbility.mockImplementation(() => ({ ability: 'storage', available: false, message: MESSAGE }));
    await insert();
    expect(db.getStorageProblem()).toBe(MESSAGE);
    expect(seen).toEqual([null, MESSAGE]);
  });

  it('clears the problem when a later write works', async () => {
    await db.initializeDatabase();
    const spy = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    abilities.checkAbility.mockImplementation(() => ({ ability: 'storage', available: false, message: MESSAGE }));
    await insert();
    spy.mockRestore();
    await insert();
    expect(db.getStorageProblem()).toBeNull();
  });

  it('checks storage when the database starts, before relying on it', async () => {
    abilities.checkAbility.mockImplementation(() => ({ ability: 'storage', available: false, message: MESSAGE }));
    await db.initializeDatabase();
    expect(abilities.checkAbility).toHaveBeenCalledWith('storage');
    expect(db.getStorageProblem()).toBe(MESSAGE);
  });

  it('stops telling a listener after it unsubscribes', async () => {
    const cb = jest.fn();
    const off = db.onStorageProblem(cb);
    off();
    cb.mockClear();
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    await insert();
    expect(cb).not.toHaveBeenCalled();
  });
});
