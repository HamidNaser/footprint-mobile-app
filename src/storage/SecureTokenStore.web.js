/**
 * The sign-in on the phone version in a browser (feature 076, FR-007). Same API as
 * `SecureTokenStore.js`, which Metro swaps for this file on web.
 *
 * A browser has no expo-secure-store, so the pair is kept in the browser's own storage
 * (localStorage) under the same key names; a sign-in therefore survives a reload, exactly as it
 * survives an app restart on a phone. `clearTokens` (log out, AccountWipe) removes it. If the
 * browser refuses its storage (private mode, full), the pair lives in memory for this page only
 * and `isMemoryOnly()` says so, as on a phone whose protected storage cannot be used.
 *
 * This file never imports expo-secure-store and never logs or shows a token. Nothing here
 * changes the native module (FR-014).
 */

/** Same names as the native store, so the two read alike. */
export const SECURE_KEYS = {
  ACCESS_TOKEN: 'footprint_access_token',
  REFRESH_TOKEN: 'footprint_refresh_token',
  TOKEN_EXPIRY: 'footprint_token_expiry',
};

// The pair for this page only: the fallback when the browser refuses its storage.
let sessionAccessToken = null;
let sessionRefreshToken = null;
let memoryOnly = false;

/** The browser's storage, or null when there is none or it cannot be reached. */
function browserStorage() {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

function readKey(key) {
  try {
    const storage = browserStorage();
    return storage ? storage.getItem(key) : null;
  } catch {
    return null;
  }
}

function writeKey(key, value) {
  try {
    const storage = browserStorage();
    if (!storage) return false;
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function removeKey(key) {
  try {
    browserStorage()?.removeItem(key);
  } catch {
    // Best-effort: the memory copy is cleared either way, which is what signs the person out.
  }
}

/** Same names as the native store, so the two modules are interchangeable. Unused on web. */
export const MIGRATION_KEYS = {
  STARTED: '@footprint/migration_started',
  DONE: '@footprint/migration_done',
  TRIES: '@footprint/migration_tries',
};

// Where tokens were kept before feature 074 (AsyncStorage is localStorage on web). Removed, not
// moved: they are plaintext copies the new store must not leave behind.
const LEGACY_TOKEN_KEYS = ['@footprint/access_token', '@footprint/refresh_token', '@footprint/token_expiry'];

/** Removes legacy plaintext token keys, and checks the storage is usable. */
async function migrate() {
  const storage = browserStorage();
  if (!storage) {
    memoryOnly = true;
    return;
  }
  LEGACY_TOKEN_KEYS.forEach(removeKey);
  try {
    const probe = '__footprint_probe';
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    memoryOnly = false;
  } catch {
    memoryOnly = true;
  }
}

async function getAccessToken() {
  return readKey(SECURE_KEYS.ACCESS_TOKEN) ?? sessionAccessToken ?? null;
}

async function getRefreshToken() {
  return readKey(SECURE_KEYS.REFRESH_TOKEN) ?? sessionRefreshToken ?? null;
}

/** @param {{accessToken: string, refreshToken: string, expiresIn: number}} tokens */
async function setTokens({ accessToken, refreshToken, expiresIn }) {
  sessionAccessToken = accessToken ?? null;
  sessionRefreshToken = refreshToken ?? null;

  let wroteSomething = false;
  // A failed write must not leave the OLD value behind: reads prefer storage over memory, so a
  // stale token would shadow the fresh one after a rotation. Remove the key; reads fall to memory.
  if (typeof accessToken === 'string' && writeKey(SECURE_KEYS.ACCESS_TOKEN, accessToken)) {
    wroteSomething = true;
  } else {
    removeKey(SECURE_KEYS.ACCESS_TOKEN);
  }
  // As native: a missing refresh token leaves any stored one alone.
  if (typeof refreshToken === 'string' && refreshToken.length > 0
      && writeKey(SECURE_KEYS.REFRESH_TOKEN, refreshToken)) {
    wroteSomething = true;
  } else if (typeof refreshToken === 'string' && refreshToken.length > 0) {
    removeKey(SECURE_KEYS.REFRESH_TOKEN);
  }
  const numericExpiresIn = Number(expiresIn);
  const expirySeconds = Number.isFinite(numericExpiresIn) ? numericExpiresIn : 0;
  if (writeKey(SECURE_KEYS.TOKEN_EXPIRY, String(Date.now() + expirySeconds * 1000))) {
    wroteSomething = true;
  }
  memoryOnly = !wroteSomething;
}

/** Log out / AccountWipe: removes the pair from the browser storage and from memory. */
async function clearTokens() {
  sessionAccessToken = null;
  sessionRefreshToken = null;
  removeKey(SECURE_KEYS.ACCESS_TOKEN);
  removeKey(SECURE_KEYS.REFRESH_TOKEN);
  removeKey(SECURE_KEYS.TOKEN_EXPIRY);
}

function isMemoryOnly() {
  return memoryOnly;
}

export const SecureTokenStore = {
  migrate,
  getAccessToken,
  getRefreshToken,
  setTokens,
  clearTokens,
  isMemoryOnly,
};

export default SecureTokenStore;
