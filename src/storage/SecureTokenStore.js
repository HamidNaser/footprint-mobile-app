import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

/**
 * The sign-in, kept only in the phone's protected storage (FR-012, feature 074 US5).
 *
 * `migrate()` moves whoever is already signed in there, once, from the two places that held
 * tokens before this existed -- `AuthContext.js`'s `@footprint_auth` blob and `ApiClient.js`'s
 * three separate `@footprint/*` keys -- and removes the old copies. After that, `setTokens` /
 * `getAccessToken` / `getRefreshToken` / `clearTokens` are the only path: secure storage when it
 * is available, an in-memory cache for this process only when it is not. Nothing that signs a
 * person in is ever written to AsyncStorage from this module (SC-006) -- if secure storage
 * cannot be used, the pair lives in memory for this process and nowhere else, and `isMemoryOnly()`
 * tells the screens why a fresh sign-in is being asked for.
 *
 * `migrate()` is idempotent and safe to call on every app start, before anything reads a token:
 *
 *   1. `MIGRATION_KEYS.DONE` already set -- no migration work, but `isAvailableAsync()` is still
 *      checked once so `isMemoryOnly()` is accurate for this process before any sign-in attempt.
 *   2. Otherwise read, once: the old blob, the three old separate keys, and whether a migration
 *      was already marked started. For each field (access token, refresh token, expiry)
 *      independently, the separate `@footprint/*` key wins when both it and the blob hold a
 *      value -- it is the one `ApiClient`'s own refresh cycle keeps live; the blob is the only
 *      source for a field whose separate key is missing.
 *   3/4. Nothing old, and no mark of a migration ever starting: any secure key that survived
 *      from before (a Keychain/Keystore item left over from an earlier install) is wiped; a
 *      genuinely fresh install has nothing there to disturb either way. Then `DONE` is written.
 *   5. Something old exists, or `STARTED` already does (resuming an interrupted migration): write
 *      each secure field that is not already there (never re-deriving one that is, in case the
 *      old value has since rotated), mark `STARTED`, remove the old copies, then mark `DONE`.
 *      A step throwing leaves the just-read pair served from memory for this process -- the
 *      person stays signed in, `isMemoryOnly()` is unaffected -- bumps `MIGRATION_KEYS.TRIES`,
 *      and stops; the next start retries from step 2. At three tries, the old tokens are deleted
 *      and `DONE` is written anyway, as a deliberate terminal state: otherwise a fourth start
 *      could land in step 4 and wipe a secure key that did make it through before the failures.
 *   6. Secure storage reports itself unavailable: never write to it, and never fall back to
 *      ordinary storage (FR-012) either. The old copies are still deleted (nothing is left to
 *      migrate to) and `DONE` is still written; the pair is kept in memory for this process only.
 */

// The old storage this migrates away from. Duplicated here rather than imported from
// `AuthContext.js` / `ApiClient.js` -- this module must not depend on either file's private
// constant names, and T051 (wiring them to use this store) comes later.
const OLD_AUTH_KEY = '@footprint_auth';
const OLD_ACCESS_KEY = '@footprint/access_token';
const OLD_REFRESH_KEY = '@footprint/refresh_token';
const OLD_EXPIRY_KEY = '@footprint/token_expiry';

/** expo-secure-store keys. */
export const SECURE_KEYS = {
  ACCESS_TOKEN: 'footprint_access_token',
  REFRESH_TOKEN: 'footprint_refresh_token',
  TOKEN_EXPIRY: 'footprint_token_expiry',
};

/** AsyncStorage marks -- never the tokens themselves, only bookkeeping about moving them. */
export const MIGRATION_KEYS = {
  STARTED: '@footprint/migration_started',
  DONE: '@footprint/migration_done',
  TRIES: '@footprint/migration_tries',
};

// The current session's tokens, held only for this process: the fallback while secure storage
// is unavailable, and the pair a mid-migration failure keeps serving without having written it
// anywhere. Never persisted by this module.
let sessionAccessToken = null;
let sessionRefreshToken = null;

// What the screens read to say why a fresh sign-in is being asked for.
let memoryOnly = false;

async function safeDeleteSecureKey(key) {
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    // Best-effort: there is nothing to retry this from if it fails, and nothing was read from
    // it either way.
  }
}

/** Removes the old `@footprint/*` keys outright, and strips `@footprint_auth`'s token fields. */
async function removeOldTokenSources(oldBlob) {
  await AsyncStorage.removeItem(OLD_ACCESS_KEY);
  await AsyncStorage.removeItem(OLD_REFRESH_KEY);
  await AsyncStorage.removeItem(OLD_EXPIRY_KEY);

  if (oldBlob) {
    const stripped = { ...oldBlob };
    delete stripped.accessToken;
    delete stripped.refreshToken;
    delete stripped.tokenExpiry;
    await AsyncStorage.setItem(OLD_AUTH_KEY, JSON.stringify(stripped));
  }
}

async function bumpMigrationTries() {
  const raw = await AsyncStorage.getItem(MIGRATION_KEYS.TRIES);
  const next = (raw ? parseInt(raw, 10) : 0) + 1;
  await AsyncStorage.setItem(MIGRATION_KEYS.TRIES, String(next));
  return next;
}

async function migrate() {
  const done = await AsyncStorage.getItem(MIGRATION_KEYS.DONE);
  if (done) {
    // Nothing to migrate, but this process still needs to know whether secure storage can be
    // used before the first sign-in attempt.
    memoryOnly = !(await SecureStore.isAvailableAsync());
    return;
  }

  const oldBlobRaw = await AsyncStorage.getItem(OLD_AUTH_KEY);
  let oldBlob = null;
  if (oldBlobRaw != null) {
    try {
      oldBlob = JSON.parse(oldBlobRaw);
    } catch {
      // A blob that cannot be parsed (corrupt/truncated on a years-old install) holds no
      // migratable tokens -- treat it as absent rather than letting migrate() reject forever.
      oldBlob = null;
    }
  }
  const oldAccessSeparate = await AsyncStorage.getItem(OLD_ACCESS_KEY);
  const oldRefreshSeparate = await AsyncStorage.getItem(OLD_REFRESH_KEY);
  const oldExpirySeparate = await AsyncStorage.getItem(OLD_EXPIRY_KEY);
  const startedMark = await AsyncStorage.getItem(MIGRATION_KEYS.STARTED);

  const hasOldSomething =
    oldBlob != null || oldAccessSeparate != null || oldRefreshSeparate != null || oldExpirySeparate != null;

  const available = await SecureStore.isAvailableAsync();
  memoryOnly = !available;

  if (!hasOldSomething && !startedMark) {
    // Steps 3 & 4: nothing to resume. A secure key that survived from before (a Keychain/
    // Keystore item left over from an earlier install) is wiped; a genuinely fresh install has
    // nothing there to disturb either way.
    if (available) {
      await safeDeleteSecureKey(SECURE_KEYS.ACCESS_TOKEN);
      await safeDeleteSecureKey(SECURE_KEYS.REFRESH_TOKEN);
      await safeDeleteSecureKey(SECURE_KEYS.TOKEN_EXPIRY);
    }
    await AsyncStorage.setItem(MIGRATION_KEYS.DONE, 'true');
    return;
  }

  // Step 5 (and 6): something to move, or resuming a migration an earlier start started.
  // Per-field precedence: the separate `@footprint/*` key wins when present; the blob is the
  // only source for a field whose separate key is missing.
  const fieldAccess = oldAccessSeparate != null ? oldAccessSeparate : (oldBlob?.accessToken ?? null);
  const fieldRefresh = oldRefreshSeparate != null ? oldRefreshSeparate : (oldBlob?.refreshToken ?? null);
  const fieldExpiry = oldExpirySeparate != null ? oldExpirySeparate : (oldBlob?.tokenExpiry ?? null);

  // Served from memory for this process no matter how the rest of this call goes -- a step
  // throwing below must never sign the person out (SC-006).
  sessionAccessToken = fieldAccess;
  sessionRefreshToken = fieldRefresh;

  if (!available) {
    // Step 6: FR-012 -- never fall back to ordinary storage. Nothing left to migrate to, so the
    // old copies are deleted anyway and the migration is marked done.
    await removeOldTokenSources(oldBlob);
    await AsyncStorage.setItem(MIGRATION_KEYS.DONE, 'true');
    return;
  }

  try {
    const secureAccessExisting = await SecureStore.getItemAsync(SECURE_KEYS.ACCESS_TOKEN);
    const secureExpiryExisting = await SecureStore.getItemAsync(SECURE_KEYS.TOKEN_EXPIRY);
    const secureRefreshExisting = await SecureStore.getItemAsync(SECURE_KEYS.REFRESH_TOKEN);

    // 5a -- leave an already-secured field alone rather than re-derive it from a possibly
    // rotated old value; access token, then its expiry, then the refresh token, in that order.
    if (secureAccessExisting == null && fieldAccess != null) {
      await SecureStore.setItemAsync(SECURE_KEYS.ACCESS_TOKEN, fieldAccess);
    }
    if (secureExpiryExisting == null && fieldExpiry != null) {
      await SecureStore.setItemAsync(SECURE_KEYS.TOKEN_EXPIRY, fieldExpiry);
    }
    if (secureRefreshExisting == null && fieldRefresh != null) {
      await SecureStore.setItemAsync(SECURE_KEYS.REFRESH_TOKEN, fieldRefresh);
    }

    // 5b
    if (!startedMark) {
      await AsyncStorage.setItem(MIGRATION_KEYS.STARTED, 'true');
    }

    // 5c + 5d
    await removeOldTokenSources(oldBlob);

    // 5e
    await AsyncStorage.setItem(MIGRATION_KEYS.DONE, 'true');
  } catch {
    // Best-effort from here down: the same storage failure that triggered this catch (full
    // disk, corrupt SQLite -- not necessarily key-specific) could also make the tries-bump or
    // the escalation write fail, and none of that may propagate out of migrate() either --
    // the whole point of the retry-then-escalate design is that it never rejects.
    try {
      const tries = await bumpMigrationTries();
      if (tries >= 3) {
        // Escalate: a deliberate terminal state, so a fourth start cannot land in step 4 and
        // wipe a secure key that did make it through before these failures.
        await removeOldTokenSources(oldBlob);
        await AsyncStorage.setItem(MIGRATION_KEYS.DONE, 'true');
      }
    } catch {
      // Best-effort; the next start retries from step 2 either way.
    }
  }
}

/** The only read path once migrated: secure storage, or the in-memory session cache. Never throws. */
async function getAccessToken() {
  try {
    const value = await SecureStore.getItemAsync(SECURE_KEYS.ACCESS_TOKEN);
    if (value != null) return value;
  } catch {
    // A throw here is not necessarily "signed out" -- on a platform where secure storage is
    // genuinely unavailable, expo-secure-store's getItemAsync throws rather than resolving
    // null (the native method does not exist at all), and that must still fall through to the
    // in-memory session cache (FR-012's memory-only fallback), not sign the person out within
    // the same process.
    return sessionAccessToken ?? null;
  }
  return sessionAccessToken ?? null;
}

/** As `getAccessToken`, for the refresh token. */
async function getRefreshToken() {
  try {
    const value = await SecureStore.getItemAsync(SECURE_KEYS.REFRESH_TOKEN);
    if (value != null) return value;
  } catch {
    return sessionRefreshToken ?? null;
  }
  return sessionRefreshToken ?? null;
}

/**
 * Writes secure storage when it is available; otherwise keeps the pair in memory for this
 * session only and never touches ordinary storage.
 * @param {{accessToken: string, refreshToken: string, expiresIn: number}} tokens
 */
async function setTokens({ accessToken, refreshToken, expiresIn }) {
  sessionAccessToken = accessToken ?? null;
  sessionRefreshToken = refreshToken ?? null;

  const available = await SecureStore.isAvailableAsync();
  if (!available) {
    memoryOnly = true;
    return;
  }

  // Each field writes independently: expo-secure-store throws on a non-string value, and a
  // caller that has no refresh token to give (or anything else that isn't a non-empty string)
  // must not have that also block the access token or expiry from being written -- the old
  // `if (this._refreshToken)` guard (pre-FR-012, in ApiClient.js) existed for exactly this
  // reason: "a missing refresh token would otherwise reject the whole batch and leave the keys
  // inconsistent."
  let wroteSomething = false;
  try {
    await SecureStore.setItemAsync(SECURE_KEYS.ACCESS_TOKEN, accessToken);
    wroteSomething = true;
  } catch {
    // A transient per-key write failure, not a reflection of availability -- the pair already
    // lives in the session cache above, so the caller stays signed in for this process.
  }

  // Treat a non-string refresh token (null/undefined/anything else) the same way the old guard
  // treated a missing one: leave whatever refresh token is already in secure storage alone,
  // rather than attempt a write that can only throw.
  if (typeof refreshToken === 'string' && refreshToken.length > 0) {
    try {
      await SecureStore.setItemAsync(SECURE_KEYS.REFRESH_TOKEN, refreshToken);
      wroteSomething = true;
    } catch {
      // A transient per-key write failure; see above.
    }
  }

  // A missing/non-numeric `expiresIn` is treated as a zero-TTL expiry below, same as before --
  // but explicitly, via Number.isFinite, rather than via `|| 0`, which would silently coerce
  // NaN/undefined into the same "already expired" value as a genuine zero-TTL response.
  const numericExpiresIn = Number(expiresIn);
  const expirySeconds = Number.isFinite(numericExpiresIn) ? numericExpiresIn : 0;
  const expiryTime = Date.now() + expirySeconds * 1000;
  try {
    await SecureStore.setItemAsync(SECURE_KEYS.TOKEN_EXPIRY, String(expiryTime));
    wroteSomething = true;
  } catch {
    // A transient per-key write failure; see above.
  }

  // isMemoryOnly() is left as it was on a total failure (nothing wrote); a successful write of
  // at least one field means secure storage is, in fact, usable right now.
  if (wroteSomething) memoryOnly = false;
}

/** Logout: clears secure storage (if that is where the session lives) and the memory cache. */
async function clearTokens() {
  sessionAccessToken = null;
  sessionRefreshToken = null;

  const available = await SecureStore.isAvailableAsync();
  if (!available) return;

  try {
    await SecureStore.deleteItemAsync(SECURE_KEYS.ACCESS_TOKEN);
    await SecureStore.deleteItemAsync(SECURE_KEYS.REFRESH_TOKEN);
    await SecureStore.deleteItemAsync(SECURE_KEYS.TOKEN_EXPIRY);
  } catch {
    // Best-effort: the memory cache above is already cleared, which is what matters for being
    // signed out.
  }
}

/** The flag screens read to say why the person must sign in every time. */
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
