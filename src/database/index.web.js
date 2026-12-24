/**
 * Database Web Implementation
 * 
 * Web-compatible in-memory database that mimics the expo-sqlite API.
 * Uses localStorage for persistence across page reloads. Statements are run by `./webSql`,
 * which implements exactly the SQL the app issues (see the list at the top of that file).
 */

import { checkAbility } from '../web/abilities';
import { CREATE_TABLES } from './schema';
import { execute, tableDefinition } from './webSql';

const STORAGE_KEY = 'footprint_db';

// 076 (FR-009): when the browser will not keep what is written (storage full, private mode), the
// person is told in plain words. `storageProblem` is that message, or null while all is well.
let storageProblem = null;
const problemListeners = new Set();

const setStorageProblem = (message) => {
  if (message === storageProblem) return;
  storageProblem = message;
  problemListeners.forEach((cb) => cb(storageProblem));
};

/** The plain message about browser storage, or null when it is working. */
export const getStorageProblem = () => storageProblem;

/** Tell `callback` now and on every change. Returns the unsubscribe function. */
export const onStorageProblem = (callback) => {
  problemListeners.add(callback);
  callback(storageProblem);
  return () => problemListeners.delete(callback);
};

const FALLBACK_PROBLEM =
  "Your browser couldn't save that on this device. What you write may be lost when you close this page.";

const checkStorage = () => {
  const result = checkAbility('storage');
  setStorageProblem(result.available ? null : result.message);
};

// The tables: every one the native schema declares (so nothing the app writes is dropped as an
// "unknown table" -- capture_drafts was, until feature 076's review), plus the shim's own old
// extras, kept so a copy stored by an older build still loads.
const DEFINITIONS = Object.fromEntries(
  Object.entries(CREATE_TABLES).map(([name, sql]) => [name, tableDefinition(sql)])
);
const EXTRA_TABLES = ['journal_media', 'profiles', 'settings'];
const TABLE_NAMES = [...Object.keys(DEFINITIONS), ...EXTRA_TABLES];

const emptyTables = () => Object.fromEntries(TABLE_NAMES.map((name) => [name, []]));

let tables = emptyTables();
let lastRowId = 0;

/** A rowid for a new row: increasing, and never below one already stored. */
const nextRowId = () => {
  lastRowId = Math.max(lastRowId + 1, Date.now());
  return lastRowId;
};

// Load from localStorage on init
const loadFromStorage = () => {
  try {
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        // A copy stored by an older build may lack tables added since: they start empty.
        tables = { ...emptyTables(), ...JSON.parse(stored) };
        Object.values(tables).forEach((rows) =>
          (Array.isArray(rows) ? rows : []).forEach((row) => {
            if (typeof row?._id === 'number' && row._id > lastRowId) lastRowId = row._id;
          })
        );
        console.log('[WebDB] Loaded data from localStorage');
      }
    }
  } catch (e) {
    console.warn('[WebDB] Failed to load from localStorage:', e);
  }
};

// Save to localStorage
const saveToStorage = () => {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tables));
      setStorageProblem(null);
    }
  } catch (e) {
    console.warn('[WebDB] Failed to save to localStorage:', e);
    // The write failed even if the quick check passes (full, not private): still say so.
    const result = checkAbility('storage');
    setStorageProblem(result.available ? FALLBACK_PROBLEM : result.message);
  }
};

/**
 * The expo-sqlite connection API, over the in-memory tables.
 *
 * Statements run through `./webSql` -- a small engine for exactly the statement shapes the app
 * issues (listed there), so `WHERE`, `ORDER BY`, `LIMIT`, `UPDATE ... SET` and `ON CONFLICT`
 * mean what they say. A statement it cannot run throws, as SQLite would, instead of quietly
 * doing nothing (FR-009).
 */
class WebDatabase {
  constructor() {
    loadFromStorage();
    this._transactionDepth = 0;
  }

  /**
   * Execute SQL-like queries (simplified)
   */
  async execAsync(sql) {
    // Pragma and schema statements (CREATE TABLE / INDEX, PRAGMA): the tables already exist.
    console.log('[WebDB] execAsync:', sql.substring(0, 50) + '...');
    return { changes: 0 };
  }

  _run(sql, params) {
    const result = execute(tables, DEFINITIONS, sql, params, nextRowId);
    if (result.unknownTable) {
      console.warn('[WebDB] Unknown table:', result.unknownTable);
    } else if (result.changes > 0 && this._transactionDepth === 0) {
      saveToStorage();
    }
    return result;
  }

  /**
   * Run a single query that modifies data
   */
  async runAsync(sql, params = []) {
    const { changes = 0, lastInsertRowId = 0 } = this._run(sql, params);
    return { changes, lastInsertRowId };
  }

  /**
   * Get all rows matching a query
   */
  async getAllAsync(sql, params = []) {
    return this._run(sql, params).rows ?? [];
  }

  /**
   * Get first row matching a query
   */
  async getFirstAsync(sql, params = []) {
    const results = await this.getAllAsync(sql, params);
    return results[0] || null;
  }

  /**
   * expo-sqlite's transaction: everything `task` writes lands together, or -- if it throws --
   * none of it does, and the error is passed on.
   */
  async withTransactionAsync(task) {
    const snapshot = JSON.stringify(tables);
    this._transactionDepth += 1;
    try {
      await task();
    } catch (error) {
      tables = JSON.parse(snapshot);
      throw error;
    } finally {
      this._transactionDepth -= 1;
    }
    if (this._transactionDepth === 0) saveToStorage();
  }
}

// Singleton instance
let webDbInstance = null;

/**
 * Get or create the database instance
 * @returns {Promise<WebDatabase>} The database instance
 */
export const getDatabase = async () => {
  if (!webDbInstance) {
    console.log('[WebDB] Creating web database instance');
    webDbInstance = new WebDatabase();
  }
  return webDbInstance;
};

/**
 * Initialize the database (web version)
 * @returns {Promise<WebDatabase>} Initialized database instance
 */
export const initializeDatabase = async () => {
  checkStorage(); // use the check before relying on browser storage
  const db = await getDatabase();
  console.log('[WebDB] Database initialized (web mode)');
  return db;
};

/**
 * Get database statistics (web version)
 */
export const getDatabaseStats = async () => {
  return {
    entries: tables.journal_entries.length,
    media: tables.journal_media.length,
    pendingSync: tables.sync_queue.length,
    databaseSize: JSON.stringify(tables).length,
  };
};

/**
 * Close the database (web version - no-op)
 */
export const closeDatabase = async () => {
  console.log('[WebDB] Close called (no-op on web)');
};

/**
 * Clear all data (web version)
 */
export const clearDatabase = async () => {
  tables = emptyTables();
  saveToStorage();
  console.log('[WebDB] Database cleared');
};

export default { getDatabase, initializeDatabase, getDatabaseStats, closeDatabase, clearDatabase };
