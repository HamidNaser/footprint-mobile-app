/**
 * T048 (US5, feature 074) -- RED phase. `src/storage/SecureTokenStore.js` does not exist yet;
 * T049 creates it, and this file is its specification: every test below pins a clause of FR-012
 * ("the sign-in MUST be kept only in the phone's protected storage, moved there once from the
 * old place for people already signed in, with the old copy removed; if protected storage cannot
 * be used the app MUST NOT fall back to ordinary storage") and SC-006 ("nothing that signs a
 * person in is left in the phone's ordinary storage, and nobody already signed in is signed out
 * by it").
 *
 * ## The contract this suite assumes (T049 must match it)
 *
 * ```
 * SecureTokenStore.migrate(): Promise<void>
 *   Idempotent and safe to call on every app start, before anything reads a token. A no-op once
 *   MIGRATION_KEYS.DONE exists.
 *
 * SecureTokenStore.getAccessToken(): Promise<string|null>
 * SecureTokenStore.getRefreshToken(): Promise<string|null>
 *   The only read path once migrated: secure storage, or the in-memory session cache while a
 *   migration is mid-flight or secure storage is unavailable. A secure key that cannot be read
 *   resolves to null (signed out), never throws.
 *
 * SecureTokenStore.setTokens({ accessToken, refreshToken, expiresIn }): Promise<void>
 *   Writes secure storage when it is available; otherwise keeps the pair in memory for this
 *   session only and never touches ordinary storage.
 *
 * SecureTokenStore.clearTokens(): Promise<void>
 *   Logout: clears secure storage (if that is where the session lives) and the memory cache.
 *
 * SecureTokenStore.isMemoryOnly(): boolean
 *   The flag screens read to say why the person must sign in every time.
 *
 * export const SECURE_KEYS = { ACCESS_TOKEN, REFRESH_TOKEN, TOKEN_EXPIRY }     (expo-secure-store)
 * export const MIGRATION_KEYS = { STARTED, DONE, TRIES }                       (AsyncStorage,
 *   '@footprint/migration_started' / '_done' / '_tries' per the brief's Data Model)
 * ```
 *
 * `migrate()`'s own shape, as this suite exercises it (my reading of the task line, written down
 * because none of this is spelled out verbatim -- see "Assumptions" below each is first tested):
 *
 *   1. If MIGRATION_KEYS.DONE already exists: no migration work (no reads of the old sources, no
 *      writes, no removals -- clause: "repeated... safe to repeat"). It does still check
 *      `SecureStore.isAvailableAsync()` once, purely to keep `isMemoryOnly()` current for this
 *      process -- without this, a process that starts with DONE already true would have no way
 *      to know, before the first sign-in attempt, whether to tell the screens "protected storage
 *      cannot be used" (Acceptance Scenario US5.3: the sign-in screen has to say *why* it is
 *      asking again, and it has to know that before the person does anything).
 *   2. Otherwise read, once: the old `@footprint_auth` blob, the three old `@footprint/*` keys,
 *      and whichever of the three secure keys already exist.
 *
 *      **Per-field precedence between the two old sources.** `AuthContext.js`'s
 *      `@footprint_auth` blob and `ApiClient.js`'s three separate `@footprint/*` keys are two
 *      independent copies of the same values, and the existing code does not keep them
 *      perfectly in lockstep: `ApiClient.setTokens` only persists `@footprint/refresh_token`
 *      `if (this._refreshToken)`, while `AuthContext.saveAuth` always persists `refreshToken` in
 *      the blob, and `AuthContext`'s `onTokensChanged` bridge keeps the blob's old refresh token
 *      when a refresh response omits one (`freshRefresh ?? parsed.refreshToken`). So a real phone
 *      can have a refresh token in one source and not the other, or two different values. For
 *      each field (access token, refresh token, expiry) independently: take the separate
 *      `@footprint/*` key's value if that key is present; otherwise fall back to the blob's
 *      matching field. When both are present and disagree, **the separate key wins** -- it is the
 *      one `ApiClient`'s own refresh cycle keeps live. A field present in the blob alone (the
 *      separate key absent) must still be migrated; dropping it would sign someone out, which
 *      SC-006 forbids ("nobody already signed in is signed out by it").
 *   3. Nothing old at all, and no secure leftovers either: write DONE, done. ("nothing to
 *      migrate" clause)
 *   4. Nothing old at all, but one or more secure keys already hold a value, and neither mark
 *      exists: a Keychain/Keystore item that survived an earlier uninstall. Delete the secure
 *      keys, then write DONE.
 *   5. Something old exists, or MIGRATION_KEYS.STARTED already exists (a migration in progress):
 *      run / resume the migration --
 *        a. if a secure key already holds a value, leave it alone (do not re-derive it from a
 *           possibly-rotated old value) -- else write it from the old value (per the precedence
 *           rule in step 2), access token, then its expiry, then the refresh token, in that
 *           order;
 *        b. write MIGRATION_KEYS.STARTED (once, if not already there);
 *        c. remove the three old `@footprint/*` keys;
 *        d. rewrite `@footprint_auth` with its `accessToken`/`refreshToken` fields stripped,
 *           everything else intact;
 *        e. write MIGRATION_KEYS.DONE.
 *      Any step in 5 throwing: keep serving the just-read token pair from memory for this
 *      process (the person stays signed in; `isMemoryOnly()` stays **false** -- this is a
 *      transient hiccup with a retry already scheduled for the next start, not "protected
 *      storage cannot be used", and the screens must not say the latter), bump
 *      MIGRATION_KEYS.TRIES, and stop -- the next start retries from step 2, and 5a/5c/5d each
 *      check what is already true before acting, so a retry never repeats a step that already
 *      landed. **At TRIES >= 3**: additionally delete the old tokens outright (5c/5d) even though
 *      the migration itself did not complete, and -- to close a gap where a fourth start could
 *      otherwise land in step 4 and wipe a secure key that *did* make it through before the third
 *      failure -- also write MIGRATION_KEYS.DONE, making this a deliberate terminal state. A
 *      future start that reaches step 1 and finds DONE already there never reaches step 4 at
 *      all, so a partially-migrated secure key from before the escalation is never mistaken for a
 *      Keychain survivor. **`isMemoryOnly()`'s value after this escalation is deliberately left
 *      open** -- unlike step 6, nothing here proved secure storage itself is unusable (the
 *      failure was one specific key's write always rejecting; a later `setTokens()` elsewhere on
 *      the same device might succeed fine), so asserting the flag either way here would be
 *      guessing at a product decision the task line does not make. Not tested either way; a note
 *      for whoever builds T049 to settle.
 *   6. If, in step 5, secure storage reports itself unavailable: never write to secure storage,
 *      and never fall back to writing the tokens into ordinary storage either (FR-012). Still
 *      delete the old tokens (SC-006), still write DONE (there is nothing left to migrate to),
 *      and keep the just-read pair in memory for this process only -- `isMemoryOnly()` reports
 *      true, and the pair does not survive a restart.
 *
 * **AsyncStorage access is individual, sequential `getItem`/`setItem`/`removeItem` calls, never
 * `multiGet`/`multiSet`/`multiRemove`** -- matching the existing `AuthContext.js`/`ApiClient.js`
 * convention. This suite's mock only exposes the three single-key methods, and several tests
 * (the ordering assertions, the "did not re-write an already-secured key" checks) depend on each
 * key's read/write being individually observable.
 *
 * ## Why `jest.resetModules()` appears so often
 *
 * "The next start" is a different OS process, so its only link to the previous one is whatever
 * actually got written to AsyncStorage / the Keychain -- any in-memory cache is gone. This file
 * follows the convention already used for exactly this in
 * `src/services/__tests__/CaptureDraftStore.test.js`: the two backing stores (`ordinaryData`,
 * `secureData` below) live in variables declared *outside* every `jest.mock()` factory, so
 * `jest.resetModules()` -- which throws away `SecureTokenStore`'s own module instance and
 * therefore any in-memory session cache it was holding -- cannot touch them. `freshStart()`
 * wraps the reset-and-re-require pair; call it once per simulated app start.
 */

// ---------------------------------------------------------------------------
// The phone's storage, in memory, and deliberately outside every jest.mock() factory below --
// see the "why jest.resetModules()" note above.
// ---------------------------------------------------------------------------

const ordinaryData = new Map(); // AsyncStorage's backing store
const secureData = new Map(); // the Keychain/Keystore's backing store
let secureAvailable = true;
const secureReadFailures = new Set(); // sticky: every read of this key throws until removed
const secureWriteFailureOnce = new Set(); // one-shot: the *next* write of this key throws
let secureWriteFailureAlways = null; // { key, error } | null -- every write of `key` throws
const secureDeleteFailureOnce = new Set();
const ordinaryWriteFailureOnce = new Set();
const ordinaryRemoveFailureOnce = new Set();
const callOrder = []; // { store: 'secure' | 'ordinary', op: 'get'|'set'|'remove'|'delete', key }

function resetMockState() {
  ordinaryData.clear();
  secureData.clear();
  secureAvailable = true;
  secureReadFailures.clear();
  secureWriteFailureOnce.clear();
  secureWriteFailureAlways = null;
  secureDeleteFailureOnce.clear();
  ordinaryWriteFailureOnce.clear();
  ordinaryRemoveFailureOnce.clear();
  callOrder.length = 0;
}

// Named with the `mock` prefix on purpose: jest's hoisting plugin refuses a jest.mock() factory
// that closes over an out-of-scope variable unless its name starts with "mock".
const mockAsyncStorage = {
  getItem: jest.fn(async (key) => {
    callOrder.push({ store: 'ordinary', op: 'get', key });
    return ordinaryData.has(key) ? ordinaryData.get(key) : null;
  }),
  setItem: jest.fn(async (key, value) => {
    if (ordinaryWriteFailureOnce.has(key)) {
      ordinaryWriteFailureOnce.delete(key);
      throw new Error(`simulated AsyncStorage.setItem failure: ${key}`);
    }
    callOrder.push({ store: 'ordinary', op: 'set', key });
    ordinaryData.set(key, value);
  }),
  removeItem: jest.fn(async (key) => {
    if (ordinaryRemoveFailureOnce.has(key)) {
      ordinaryRemoveFailureOnce.delete(key);
      throw new Error(`simulated AsyncStorage.removeItem failure: ${key}`);
    }
    callOrder.push({ store: 'ordinary', op: 'remove', key });
    ordinaryData.delete(key);
  }),
};

const mockSecureStore = {
  isAvailableAsync: jest.fn(async () => secureAvailable),
  getItemAsync: jest.fn(async (key) => {
    if (secureReadFailures.has(key)) {
      throw new Error(`simulated SecureStore.getItemAsync failure: ${key}`);
    }
    callOrder.push({ store: 'secure', op: 'get', key });
    return secureData.has(key) ? secureData.get(key) : null;
  }),
  setItemAsync: jest.fn(async (key, value) => {
    if (secureWriteFailureAlways && secureWriteFailureAlways.key === key) {
      throw secureWriteFailureAlways.error;
    }
    if (secureWriteFailureOnce.has(key)) {
      secureWriteFailureOnce.delete(key);
      throw new Error(`simulated SecureStore.setItemAsync failure: ${key}`);
    }
    callOrder.push({ store: 'secure', op: 'set', key });
    secureData.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key) => {
    if (secureDeleteFailureOnce.has(key)) {
      secureDeleteFailureOnce.delete(key);
      throw new Error(`simulated SecureStore.deleteItemAsync failure: ${key}`);
    }
    callOrder.push({ store: 'secure', op: 'delete', key });
    secureData.delete(key);
  }),
};

jest.mock('@react-native-async-storage/async-storage', () => mockAsyncStorage);
jest.mock('expo-secure-store', () => mockSecureStore, { virtual: true });

// ---------------------------------------------------------------------------
// The old storage shape (AuthContext.js's `@footprint_auth`, ApiClient.js's three
// `@footprint/*` keys), read directly here rather than imported, so this spec does not depend on
// either file keeping its private constant names.
// ---------------------------------------------------------------------------

const OLD_AUTH_KEY = '@footprint_auth';
const OLD_ACCESS_KEY = '@footprint/access_token';
const OLD_REFRESH_KEY = '@footprint/refresh_token';
const OLD_EXPIRY_KEY = '@footprint/token_expiry';

function seedOldAuthBlob(fields) {
  ordinaryData.set(OLD_AUTH_KEY, JSON.stringify(fields));
}

function seedOldTokenKeys({ accessToken, refreshToken, tokenExpiry }) {
  if (accessToken != null) ordinaryData.set(OLD_ACCESS_KEY, accessToken);
  if (refreshToken != null) ordinaryData.set(OLD_REFRESH_KEY, refreshToken);
  if (tokenExpiry != null) ordinaryData.set(OLD_EXPIRY_KEY, String(tokenExpiry));
}

/** A realistic "already signed in under the old scheme" fixture: both old sources agree. */
function seedSignedInUnderOldScheme({ accessToken = 'old-access', refreshToken = 'old-refresh' } = {}) {
  seedOldAuthBlob({
    user: { id: 'u1', email: 'a@b.com' },
    accessToken,
    refreshToken,
    profileFetchedAt: 1700000000000,
  });
  seedOldTokenKeys({ accessToken, refreshToken, tokenExpiry: 1800000000000 });
}

/** The three old `@footprint/*` keys. */
const oldTokenKeysPresent = () =>
  ordinaryData.has(OLD_ACCESS_KEY) || ordinaryData.has(OLD_REFRESH_KEY) || ordinaryData.has(OLD_EXPIRY_KEY);

/** Simulates a new OS process: forgets every in-memory module, keeps every persisted store. */
function freshStart() {
  jest.resetModules();
  // eslint-disable-next-line global-require
  return require('../SecureTokenStore');
}

beforeEach(() => {
  resetMockState();
  jest.clearAllMocks();
});

// ---------------------------------------------------------------------------
// Clause: "tokens are stored and read only through secure storage" (foundational, also
// underpins every other test -- these two are the direct check).
// ---------------------------------------------------------------------------

describe('tokens live only in secure storage once set', () => {
  it('setTokens writes to secure storage when it is available, not to AsyncStorage', async () => {
    const { SecureTokenStore, SECURE_KEYS } = freshStart();

    await SecureTokenStore.setTokens({ accessToken: 'a1', refreshToken: 'r1', expiresIn: 3600 });

    expect(secureData.get(SECURE_KEYS.ACCESS_TOKEN)).toBe('a1');
    expect(secureData.get(SECURE_KEYS.REFRESH_TOKEN)).toBe('r1');
    // The stronger, full-sweep form (not just "not called with a1"): nothing that signs this
    // person in landed under *any* ordinary-storage key, expected or not.
    for (const value of ordinaryData.values()) {
      expect(value).not.toContain('a1');
      expect(value).not.toContain('r1');
    }
    expect(await SecureTokenStore.getAccessToken()).toBe('a1');
    expect(await SecureTokenStore.getRefreshToken()).toBe('r1');
  });

  // Review finding (T051 fix round 1, Important 2): `setTokens` used to write the access
  // token, then the refresh token, then the expiry in one unguarded sequence -- a non-string
  // refresh token (`ApiClient.js` passes whatever `this._refreshToken` currently is, including
  // null/undefined when there is none to give) made `SecureStore.setItemAsync` throw, and
  // because that throw was caught by a single try/catch wrapping all three writes, the expiry
  // write after it never ran either, even though nothing was wrong with the access token or the
  // expiry themselves.
  it('writes the access token and expiry even when there is no (or a non-string) refresh token to give, and leaves an existing one alone', async () => {
    const { SecureTokenStore, SECURE_KEYS } = freshStart();
    await SecureTokenStore.migrate(); // nothing to migrate; required bootstrap call
    await SecureTokenStore.setTokens({ accessToken: 'a0', refreshToken: 'r0', expiresIn: 3600 });
    mockSecureStore.setItemAsync.mockClear();

    await expect(
      SecureTokenStore.setTokens({ accessToken: 'a1', refreshToken: null, expiresIn: 3600 }),
    ).resolves.toBeUndefined();

    expect(secureData.get(SECURE_KEYS.ACCESS_TOKEN)).toBe('a1');
    expect(secureData.get(SECURE_KEYS.TOKEN_EXPIRY)).toBeTruthy();
    // The refresh-token write was skipped outright: never attempted (no call with that key at
    // all), and the value already there survives untouched -- not overwritten with null/"null".
    expect(mockSecureStore.setItemAsync).not.toHaveBeenCalledWith(SECURE_KEYS.REFRESH_TOKEN, expect.anything());
    expect(secureData.get(SECURE_KEYS.REFRESH_TOKEN)).toBe('r0');
    expect(await SecureTokenStore.getAccessToken()).toBe('a1');
    expect(await SecureTokenStore.getRefreshToken()).toBe('r0');
    // A successful write of at least one field means secure storage is genuinely usable now.
    expect(SecureTokenStore.isMemoryOnly()).toBe(false);
  });

  it('a fresh process with nothing to migrate reads tokens straight from secure storage', async () => {
    // migrate() first, as the real app bootstrap does ("before anything reads a token") --
    // this is also what plants MIGRATION_KEYS.DONE before setTokens runs, so the second start
    // below finds a completed migration rather than the "nothing old, secure keys present, no
    // marks" shape that means a Keychain survivor (see the dedicated describe block below).
    let mod = freshStart();
    await mod.SecureTokenStore.migrate(); // nothing to migrate; writes MIGRATION_KEYS.DONE
    await mod.SecureTokenStore.setTokens({ accessToken: 'a1', refreshToken: 'r1', expiresIn: 3600 });

    // A real restart: SecureTokenStore's own module state (any in-memory cache) is gone, only
    // what is actually in `secureData` / `ordinaryData` remains.
    mod = freshStart();
    await mod.SecureTokenStore.migrate(); // DONE already exists; no-op
    mockSecureStore.getItemAsync.mockClear();

    expect(await mod.SecureTokenStore.getAccessToken()).toBe('a1');
    expect(mockSecureStore.getItemAsync).toHaveBeenCalledWith(mod.SECURE_KEYS.ACCESS_TOKEN);
  });
});

// ---------------------------------------------------------------------------
// Clauses: normal migration order, and "the migration started mark is written after the secure
// copies and before the old keys are removed".
// ---------------------------------------------------------------------------

describe('the first start after the update', () => {
  it('reads the old sources, writes the secure copies, marks it started, then removes the old keys, in that order', async () => {
    seedSignedInUnderOldScheme({ accessToken: 'old-access', refreshToken: 'old-refresh' });
    const expectedExpiry = ordinaryData.get(OLD_EXPIRY_KEY); // captured before migrate() removes it
    const { SecureTokenStore, SECURE_KEYS, MIGRATION_KEYS } = freshStart();

    await SecureTokenStore.migrate();

    // The values actually moved -- the expiry is the exact value that was migrated, not just
    // "something truthy".
    expect(secureData.get(SECURE_KEYS.ACCESS_TOKEN)).toBe('old-access');
    expect(secureData.get(SECURE_KEYS.REFRESH_TOKEN)).toBe('old-refresh');
    expect(secureData.get(SECURE_KEYS.TOKEN_EXPIRY)).toBe(expectedExpiry);

    // The old copies are gone: the three separate keys outright, the blob's token fields only.
    expect(ordinaryData.has(OLD_ACCESS_KEY)).toBe(false);
    expect(ordinaryData.has(OLD_REFRESH_KEY)).toBe(false);
    expect(ordinaryData.has(OLD_EXPIRY_KEY)).toBe(false);
    const strippedBlob = JSON.parse(ordinaryData.get(OLD_AUTH_KEY));
    expect(strippedBlob.accessToken).toBeUndefined();
    expect(strippedBlob.refreshToken).toBeUndefined();
    expect(strippedBlob.user).toEqual({ id: 'u1', email: 'a@b.com' }); // non-token fields survive
    expect(strippedBlob.profileFetchedAt).toBe(1700000000000);

    expect(ordinaryData.get(MIGRATION_KEYS.DONE)).toBeTruthy();

    // A normal, fully secure-backed migration is not "memory only" -- a constant
    // `isMemoryOnly() => true` implementation must not pass this suite (it would tell every
    // signed-in person on every screen that they have to sign in every time).
    expect(SecureTokenStore.isMemoryOnly()).toBe(false);

    // Nothing that signs this person in is left anywhere in ordinary storage (SC-006), not just
    // under the three known old keys -- a full sweep, the same strength used in the
    // memory-only-mode tests below.
    for (const value of ordinaryData.values()) {
      expect(value).not.toContain('old-access');
      expect(value).not.toContain('old-refresh');
    }

    // Order: both secure writes, then STARTED, then the old-key removals, then the blob
    // rewrite, then DONE.
    const indexOfSecureSet = (key) =>
      callOrder.findIndex((c) => c.store === 'secure' && c.op === 'set' && c.key === key);
    const indexOfOrdinary = (op, key) =>
      callOrder.findIndex((c) => c.store === 'ordinary' && c.op === op && c.key === key);

    const accessWritten = indexOfSecureSet(SECURE_KEYS.ACCESS_TOKEN);
    const refreshWritten = indexOfSecureSet(SECURE_KEYS.REFRESH_TOKEN);
    const startedWritten = indexOfOrdinary('set', MIGRATION_KEYS.STARTED);
    const oldAccessRemoved = indexOfOrdinary('remove', OLD_ACCESS_KEY);
    const blobRewritten = callOrder.findLastIndex(
      (c) => c.store === 'ordinary' && c.op === 'set' && c.key === OLD_AUTH_KEY,
    );
    const doneWritten = indexOfOrdinary('set', MIGRATION_KEYS.DONE);

    expect(accessWritten).toBeGreaterThanOrEqual(0);
    expect(refreshWritten).toBeGreaterThan(accessWritten);
    expect(startedWritten).toBeGreaterThan(refreshWritten);
    expect(oldAccessRemoved).toBeGreaterThan(startedWritten);
    expect(blobRewritten).toBeGreaterThan(oldAccessRemoved);
    expect(doneWritten).toBeGreaterThan(blobRewritten);
  });
});

// ---------------------------------------------------------------------------
// Important finding from review: the fixture above always keeps `@footprint_auth`'s token
// fields and the three separate `@footprint/*` keys in agreement, so which source migration
// actually reads from -- or how it reconciles them when they disagree -- was untested. See the
// per-field precedence rule written into the contract header (step 2): the separate key wins
// when both exist; the blob is the only source for a field whose separate key is missing.
// ---------------------------------------------------------------------------

describe('the two old sources can disagree', () => {
  it('migrates a refresh token that exists only in the @footprint_auth blob', async () => {
    // ApiClient.setTokens only persists the separate refresh-token key `if (this._refreshToken)`
    // -- a real phone can reach a state where the blob has a refresh token the separate key
    // never got. Losing it here would be an SC-006 violation (signing someone out who was
    // signed in).
    seedOldAuthBlob({ user: { id: 'u1' }, accessToken: 'old-access', refreshToken: 'blob-only-refresh' });
    seedOldTokenKeys({ accessToken: 'old-access', tokenExpiry: 1800000000000 }); // no refresh key at all
    const { SecureTokenStore, SECURE_KEYS } = freshStart();

    await SecureTokenStore.migrate();

    expect(secureData.get(SECURE_KEYS.REFRESH_TOKEN)).toBe('blob-only-refresh');
    expect(await SecureTokenStore.getRefreshToken()).toBe('blob-only-refresh');
  });

  it('prefers the separate @footprint/refresh_token key over a stale value in the blob', async () => {
    // The reverse disagreement: AuthContext's onTokensChanged bridge keeps the blob's *old*
    // refresh token when a refresh response did not return a new one (`freshRefresh ??
    // parsed.refreshToken`), while ApiClient's own copy under the separate key is the one that
    // actually moved on. The separate key is the live one and must win.
    seedOldAuthBlob({ user: { id: 'u1' }, accessToken: 'old-access', refreshToken: 'stale-blob-refresh' });
    seedOldTokenKeys({
      accessToken: 'old-access',
      refreshToken: 'fresh-key-refresh',
      tokenExpiry: 1800000000000,
    });
    const { SecureTokenStore, SECURE_KEYS } = freshStart();

    await SecureTokenStore.migrate();

    expect(secureData.get(SECURE_KEYS.REFRESH_TOKEN)).toBe('fresh-key-refresh');
    expect(await SecureTokenStore.getRefreshToken()).toBe('fresh-key-refresh');
  });
});

// ---------------------------------------------------------------------------
// Clause: "each step failing in turn ... leaves the person signed in and the next start finishes
// the job" -- one sub-test per named step.
// ---------------------------------------------------------------------------

describe('a step failing partway leaves the person signed in, and the next start finishes it', () => {
  it('secure write of the access token failing', async () => {
    seedSignedInUnderOldScheme({ accessToken: 'old-access', refreshToken: 'old-refresh' });
    let mod = freshStart();
    secureWriteFailureOnce.add(mod.SECURE_KEYS.ACCESS_TOKEN);

    await mod.SecureTokenStore.migrate();

    // Nothing persisted moved: the write that would have proven it is what failed.
    expect(secureData.has(mod.SECURE_KEYS.ACCESS_TOKEN)).toBe(false);
    expect(ordinaryData.has(mod.MIGRATION_KEYS.STARTED)).toBe(false);
    expect(oldTokenKeysPresent()).toBe(true);
    expect(ordinaryData.get(mod.MIGRATION_KEYS.TRIES)).toBe('1');

    // But the person is still signed in this session.
    expect(await mod.SecureTokenStore.getAccessToken()).toBe('old-access');
    expect(await mod.SecureTokenStore.getRefreshToken()).toBe('old-refresh');

    // A transient write failure with a retry already scheduled for the next start is not the
    // same thing as "protected storage cannot be used" -- the screens must not say the latter
    // over a hiccup. Contrast with the dedicated "secure storage unavailable" tests below, where
    // this is true.
    expect(mod.SecureTokenStore.isMemoryOnly()).toBe(false);

    // The next start (secure storage behaving again) finishes the job.
    mod = freshStart();
    await mod.SecureTokenStore.migrate();
    expect(secureData.get(mod.SECURE_KEYS.ACCESS_TOKEN)).toBe('old-access');
    expect(secureData.get(mod.SECURE_KEYS.REFRESH_TOKEN)).toBe('old-refresh');
    expect(ordinaryData.get(mod.MIGRATION_KEYS.DONE)).toBeTruthy();
    expect(oldTokenKeysPresent()).toBe(false);
  });

  it('secure write of the refresh token failing', async () => {
    seedSignedInUnderOldScheme({ accessToken: 'old-access', refreshToken: 'old-refresh' });
    let mod = freshStart();
    secureWriteFailureOnce.add(mod.SECURE_KEYS.REFRESH_TOKEN);

    await mod.SecureTokenStore.migrate();

    // The access token (and its expiry) did make it; the refresh token did not.
    expect(secureData.get(mod.SECURE_KEYS.ACCESS_TOKEN)).toBe('old-access');
    expect(secureData.has(mod.SECURE_KEYS.REFRESH_TOKEN)).toBe(false);
    expect(ordinaryData.has(mod.MIGRATION_KEYS.STARTED)).toBe(false);
    expect(oldTokenKeysPresent()).toBe(true);
    expect(ordinaryData.get(mod.MIGRATION_KEYS.TRIES)).toBe('1');

    expect(await mod.SecureTokenStore.getAccessToken()).toBe('old-access');
    expect(await mod.SecureTokenStore.getRefreshToken()).toBe('old-refresh');

    // The next start must not re-derive the access token it already has secured; it only
    // needs to retry the refresh token and finish.
    mod = freshStart();
    const accessWritesBefore = mockSecureStore.setItemAsync.mock.calls.filter(
      (c) => c[0] === mod.SECURE_KEYS.ACCESS_TOKEN,
    ).length;
    await mod.SecureTokenStore.migrate();
    const accessWritesAfter = mockSecureStore.setItemAsync.mock.calls.filter(
      (c) => c[0] === mod.SECURE_KEYS.ACCESS_TOKEN,
    ).length;
    expect(accessWritesAfter).toBe(accessWritesBefore); // not re-written
    expect(secureData.get(mod.SECURE_KEYS.REFRESH_TOKEN)).toBe('old-refresh');
    expect(ordinaryData.get(mod.MIGRATION_KEYS.DONE)).toBeTruthy();
    expect(oldTokenKeysPresent()).toBe(false);
  });

  it('removing the old keys failing', async () => {
    seedSignedInUnderOldScheme({ accessToken: 'old-access', refreshToken: 'old-refresh' });
    let mod = freshStart();
    ordinaryRemoveFailureOnce.add(OLD_ACCESS_KEY);

    await mod.SecureTokenStore.migrate();

    // The secure copies and the started mark landed; the old keys are still there.
    expect(secureData.get(mod.SECURE_KEYS.ACCESS_TOKEN)).toBe('old-access');
    expect(secureData.get(mod.SECURE_KEYS.REFRESH_TOKEN)).toBe('old-refresh');
    expect(ordinaryData.get(mod.MIGRATION_KEYS.STARTED)).toBeTruthy();
    expect(oldTokenKeysPresent()).toBe(true);
    expect(ordinaryData.get(mod.MIGRATION_KEYS.DONE)).toBeFalsy();
    expect(ordinaryData.get(mod.MIGRATION_KEYS.TRIES)).toBe('1');
    expect(await mod.SecureTokenStore.getAccessToken()).toBe('old-access');

    mod = freshStart();
    await mod.SecureTokenStore.migrate();
    expect(oldTokenKeysPresent()).toBe(false);
    expect(ordinaryData.get(mod.MIGRATION_KEYS.DONE)).toBeTruthy();
  });

  it('rewriting @footprint_auth without its tokens failing', async () => {
    seedSignedInUnderOldScheme({ accessToken: 'old-access', refreshToken: 'old-refresh' });
    let mod = freshStart();
    ordinaryWriteFailureOnce.add(OLD_AUTH_KEY); // the migration's own rewrite, not the seed above

    await mod.SecureTokenStore.migrate();

    // Everything up to the blob rewrite landed.
    expect(secureData.get(mod.SECURE_KEYS.ACCESS_TOKEN)).toBe('old-access');
    expect(ordinaryData.get(mod.MIGRATION_KEYS.STARTED)).toBeTruthy();
    expect(oldTokenKeysPresent()).toBe(false); // the three separate keys were removed
    const unstrippedBlob = JSON.parse(ordinaryData.get(OLD_AUTH_KEY));
    expect(unstrippedBlob.accessToken).toBe('old-access'); // rewrite did not land
    expect(ordinaryData.get(mod.MIGRATION_KEYS.DONE)).toBeFalsy();
    expect(ordinaryData.get(mod.MIGRATION_KEYS.TRIES)).toBe('1');
    expect(await mod.SecureTokenStore.getAccessToken()).toBe('old-access');

    mod = freshStart();
    await mod.SecureTokenStore.migrate();
    const strippedBlob = JSON.parse(ordinaryData.get(OLD_AUTH_KEY));
    expect(strippedBlob.accessToken).toBeUndefined();
    expect(strippedBlob.user).toEqual({ id: 'u1', email: 'a@b.com' });
    expect(ordinaryData.get(mod.MIGRATION_KEYS.DONE)).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
// Clause: "migration is repeated until its completion marker exists and is safe to repeat".
// ---------------------------------------------------------------------------

describe('once the completion marker exists, migrate() is a no-op', () => {
  it('does nothing and throws nothing on a second call, even across a restart', async () => {
    seedSignedInUnderOldScheme();
    let mod = freshStart();
    await mod.SecureTokenStore.migrate();
    expect(ordinaryData.get(mod.MIGRATION_KEYS.DONE)).toBeTruthy();

    const secureCallsBefore = mockSecureStore.setItemAsync.mock.calls.length
      + mockSecureStore.deleteItemAsync.mock.calls.length;
    const ordinaryWritesBefore = mockAsyncStorage.setItem.mock.calls.length
      + mockAsyncStorage.removeItem.mock.calls.length;

    await expect(mod.SecureTokenStore.migrate()).resolves.toBeUndefined();

    expect(mockSecureStore.setItemAsync.mock.calls.length + mockSecureStore.deleteItemAsync.mock.calls.length)
      .toBe(secureCallsBefore);
    expect(mockAsyncStorage.setItem.mock.calls.length + mockAsyncStorage.removeItem.mock.calls.length)
      .toBe(ordinaryWritesBefore);

    // And again from a brand-new process.
    mod = freshStart();
    await expect(mod.SecureTokenStore.migrate()).resolves.toBeUndefined();
    expect(await mod.SecureTokenStore.getAccessToken()).toBe('old-access');
  });
});

// ---------------------------------------------------------------------------
// Clause: "refresh-token rotation between reads: the secure copy wins once written".
// ---------------------------------------------------------------------------

describe('a refresh-token rotation mid-migration', () => {
  it('does not overwrite an already-written secure refresh token with a later, different old value', async () => {
    // Simulate a migration already resumed partway: the secure refresh token was written on an
    // earlier (failed-elsewhere) start, migration_started is set, but the old keys are still
    // there -- and the old refresh token has since rotated to a different value.
    let mod = freshStart();
    secureData.set(mod.SECURE_KEYS.ACCESS_TOKEN, 'secure-access');
    secureData.set(mod.SECURE_KEYS.REFRESH_TOKEN, 'secure-refresh');
    ordinaryData.set(mod.MIGRATION_KEYS.STARTED, 'true');
    seedOldAuthBlob({ user: { id: 'u1' }, accessToken: 'secure-access', refreshToken: 'rotated-old-refresh' });
    seedOldTokenKeys({ accessToken: 'secure-access', refreshToken: 'rotated-old-refresh', tokenExpiry: 1 });

    await mod.SecureTokenStore.migrate();

    expect(secureData.get(mod.SECURE_KEYS.REFRESH_TOKEN)).toBe('secure-refresh'); // not clobbered
    expect(await mod.SecureTokenStore.getRefreshToken()).toBe('secure-refresh');
    expect(ordinaryData.get(mod.MIGRATION_KEYS.DONE)).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
// Clause: "the old tokens are deleted when secure storage is unavailable at migration time" and
// the memory-only / flag half of "secure storage unavailable means tokens are kept in memory
// only for that session, nothing is written to ordinary storage, and a flag tells the screens to
// say so" (the migration-time instance of it).
// ---------------------------------------------------------------------------

describe('secure storage unavailable at migration time', () => {
  it('still deletes the old tokens, keeps the session alive in memory, and flags it -- but only for this session', async () => {
    seedSignedInUnderOldScheme({ accessToken: 'old-access', refreshToken: 'old-refresh' });
    secureAvailable = false;
    let mod = freshStart();

    await mod.SecureTokenStore.migrate();

    expect(mockSecureStore.setItemAsync).not.toHaveBeenCalled(); // never even attempted
    expect(oldTokenKeysPresent()).toBe(false);
    const strippedBlob = JSON.parse(ordinaryData.get(OLD_AUTH_KEY));
    expect(strippedBlob.accessToken).toBeUndefined();
    expect(strippedBlob.refreshToken).toBeUndefined();
    expect(ordinaryData.get(mod.MIGRATION_KEYS.DONE)).toBeTruthy();

    expect(mod.SecureTokenStore.isMemoryOnly()).toBe(true);
    expect(await mod.SecureTokenStore.getAccessToken()).toBe('old-access'); // still signed in, this process

    // Nothing that signs the person in was written anywhere in ordinary storage (SC-006).
    for (const value of ordinaryData.values()) {
      expect(value).not.toContain('old-access');
      expect(value).not.toContain('old-refresh');
    }

    // A real restart: the memory-only pair does not survive it (Acceptance Scenario US5.3 --
    // "it asks the person to sign in each time"), and the flag is still set -- secure storage is
    // still unavailable, so the screens must still say why a fresh sign-in is being asked for,
    // not merely show a plain "you're signed out".
    mod = freshStart();
    await mod.SecureTokenStore.migrate();
    expect(await mod.SecureTokenStore.getAccessToken()).toBeNull();
    expect(mod.SecureTokenStore.isMemoryOnly()).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Clauses: "the first start after a fresh install clears the secure keys" and "a Keychain item
// that survived uninstall (no marks, no old keys, secure keys present) is cleared" -- the same
// mechanism, described twice in the brief; and, by contrast, "an interrupted migration (started
// mark present) is finished, never wiped" -- plus the ordering half of "the completion mark is
// written at the first start even with nothing to migrate, AFTER the Keychain-survivor check".
// ---------------------------------------------------------------------------

describe('a Keychain/Keystore item left over from before', () => {
  it('is cleared when nothing marks a migration as ever having started (a survivor, or a fresh install)', async () => {
    const mod = freshStart();
    secureData.set(mod.SECURE_KEYS.ACCESS_TOKEN, 'leftover-access');
    secureData.set(mod.SECURE_KEYS.REFRESH_TOKEN, 'leftover-refresh');
    secureData.set(mod.SECURE_KEYS.TOKEN_EXPIRY, 'leftover-expiry');
    // No marks, no old @footprint/* keys, no @footprint_auth -- the "no marks, no old keys"
    // precondition from the brief.

    await mod.SecureTokenStore.migrate();

    expect(secureData.size).toBe(0); // wiped
    expect(ordinaryData.get(mod.MIGRATION_KEYS.DONE)).toBeTruthy();
    expect(await mod.SecureTokenStore.getAccessToken()).toBeNull(); // never served to anyone

    // Ordering: the survivor check (the deletes) happened before the completion mark.
    const lastDelete = callOrder.findLastIndex((c) => c.store === 'secure' && c.op === 'delete');
    const doneWritten = callOrder.findIndex(
      (c) => c.store === 'ordinary' && c.op === 'set' && c.key === mod.MIGRATION_KEYS.DONE,
    );
    expect(lastDelete).toBeGreaterThanOrEqual(0);
    expect(doneWritten).toBeGreaterThan(lastDelete);
  });

  it('is left alone, and the migration finished instead, once the started mark exists', async () => {
    const mod = freshStart();
    // Same "secure keys present, no old @footprint/* keys" shape as the survivor case above --
    // the only difference is migration_started, and that alone must flip the outcome from
    // "wipe" to "finish".
    secureData.set(mod.SECURE_KEYS.ACCESS_TOKEN, 'real-access');
    secureData.set(mod.SECURE_KEYS.REFRESH_TOKEN, 'real-refresh');
    ordinaryData.set(mod.MIGRATION_KEYS.STARTED, 'true');
    // The old @footprint/* keys already made it off in an earlier, interrupted run; only
    // @footprint_auth's rewrite is still outstanding.
    seedOldAuthBlob({ user: { id: 'u1' }, accessToken: 'real-access', refreshToken: 'real-refresh' });

    await mod.SecureTokenStore.migrate();

    expect(mockSecureStore.deleteItemAsync).not.toHaveBeenCalled(); // never wiped
    expect(secureData.get(mod.SECURE_KEYS.ACCESS_TOKEN)).toBe('real-access');
    expect(secureData.get(mod.SECURE_KEYS.REFRESH_TOKEN)).toBe('real-refresh');
    expect(ordinaryData.get(mod.MIGRATION_KEYS.DONE)).toBeTruthy();
    expect(await mod.SecureTokenStore.getAccessToken()).toBe('real-access'); // not signed out
  });
});

// ---------------------------------------------------------------------------
// Clause: "the completion mark is written at the first start even with nothing to migrate".
// ---------------------------------------------------------------------------

describe('a genuinely fresh install (nothing old, nothing secure, no marks)', () => {
  it('still ends the first start with the completion mark written', async () => {
    const mod = freshStart();

    await mod.SecureTokenStore.migrate();

    expect(ordinaryData.get(mod.MIGRATION_KEYS.DONE)).toBeTruthy();
    expect(await mod.SecureTokenStore.getAccessToken()).toBeNull();
    // Nothing is written, because there is nothing to migrate. Deliberately not asserting
    // deleteItemAsync was never called: an implementation that always clears the three secure
    // keys idempotently (read-then-delete, or an unconditional delete-if-exists) before checking
    // whether there was anything to migrate is equally legitimate here, since there is nothing
    // in secureData for a delete to disturb either way.
    expect(mockSecureStore.setItemAsync).not.toHaveBeenCalled();
    expect(secureData.size).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Clause: "a secure key that cannot be read means signed out".
// ---------------------------------------------------------------------------

describe('a secure key that cannot be read', () => {
  it('is treated as signed out, not a crash', async () => {
    seedSignedInUnderOldScheme();
    let mod = freshStart();
    await mod.SecureTokenStore.migrate(); // fully migrated, secure-backed

    mod = freshStart(); // a later, ordinary start -- migration is already done
    secureReadFailures.add(mod.SECURE_KEYS.ACCESS_TOKEN); // e.g. a Keychain item the OS refuses

    await expect(mod.SecureTokenStore.getAccessToken()).resolves.toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Clause: "after three failed starts the old tokens are deleted".
// ---------------------------------------------------------------------------

describe('three consecutive failed starts', () => {
  it('deletes the old tokens on the third failure, even though migration never completed', async () => {
    seedSignedInUnderOldScheme({ accessToken: 'old-access', refreshToken: 'old-refresh' });
    let mod = freshStart();
    secureWriteFailureAlways = { key: mod.SECURE_KEYS.ACCESS_TOKEN, error: new Error('Keychain refused') };

    await mod.SecureTokenStore.migrate(); // start 1
    expect(ordinaryData.get(mod.MIGRATION_KEYS.TRIES)).toBe('1');
    expect(oldTokenKeysPresent()).toBe(true);

    mod = freshStart();
    await mod.SecureTokenStore.migrate(); // start 2
    expect(ordinaryData.get(mod.MIGRATION_KEYS.TRIES)).toBe('2');
    expect(oldTokenKeysPresent()).toBe(true);

    mod = freshStart();
    await mod.SecureTokenStore.migrate(); // start 3 -- escalation
    expect(ordinaryData.get(mod.MIGRATION_KEYS.TRIES)).toBe('3');
    expect(oldTokenKeysPresent()).toBe(false);
    const blob = JSON.parse(ordinaryData.get(OLD_AUTH_KEY));
    expect(blob.accessToken).toBeUndefined();
    expect(blob.refreshToken).toBeUndefined();

    // The person was still signed in for each of the three failed starts.
    expect(await mod.SecureTokenStore.getAccessToken()).toBe('old-access');

    // The escalation is a deliberate terminal state, written here on purpose (see the contract
    // note under step 5 above): without MIGRATION_KEYS.DONE, a fourth start would fall through
    // to step 1 finding no marker, see no old keys (just deleted) and no secure keys (the write
    // that kept failing never landed one), and could be mistaken for the "nothing to migrate"
    // case -- harmless here since no secure key landed before the escalation, but the same shape
    // as the Keychain-survivor branch in step 4 if even one secure key *had* landed first. DONE
    // being already true closes that off a fourth start would otherwise have to get right.
    expect(ordinaryData.get(mod.MIGRATION_KEYS.DONE)).toBeTruthy();

    // `isMemoryOnly()`'s value from here on is deliberately NOT asserted: unlike the
    // "secure storage unavailable" tests (where `isAvailableAsync()` itself reports false, a
    // device-wide, presumably durable fact), this escalation was forced by one specific key's
    // write always failing -- which could be a corrupted single Keychain item rather than a
    // broken device, so a later `setTokens()` (a fresh sign-in) might succeed perfectly well.
    // Whether the screens should still say "protected storage could not be used" at this exact
    // moment is a genuine product call the task line does not settle; left to T049 /
    // whoever reconciles this contract, rather than asserted here on a guess.

    // A fourth start: DONE already exists, so it is the plain no-op path (step 1), not a
    // Keychain-survivor check -- nothing left to wipe, nothing left to migrate.
    mod = freshStart();
    await expect(mod.SecureTokenStore.migrate()).resolves.toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Clause: "secure storage unavailable means tokens are kept in memory only for that session,
// nothing is written to ordinary storage, and a flag tells the screens to say so" -- the general
// case (a plain sign-in attempt, not migration).
// ---------------------------------------------------------------------------

describe('secure storage unavailable outside migration (e.g. a sign-in attempt)', () => {
  it('keeps the new tokens in memory only, writes nothing to ordinary storage, and flags it', async () => {
    let mod = freshStart();
    await mod.SecureTokenStore.migrate(); // nothing to migrate; required bootstrap call
    secureAvailable = false;

    await mod.SecureTokenStore.setTokens({ accessToken: 'new-a', refreshToken: 'new-r', expiresIn: 3600 });

    expect(mockSecureStore.setItemAsync).not.toHaveBeenCalled();
    expect(mod.SecureTokenStore.isMemoryOnly()).toBe(true);
    expect(await mod.SecureTokenStore.getAccessToken()).toBe('new-a');
    for (const value of ordinaryData.values()) {
      expect(value).not.toContain('new-a');
      expect(value).not.toContain('new-r');
    }

    // Does not survive a restart -- still memory-only, and unavailable, next time too.
    mod = freshStart();
    await mod.SecureTokenStore.migrate();
    expect(await mod.SecureTokenStore.getAccessToken()).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Clause: "log out clears them" -- both of a session's two possible shapes.
// ---------------------------------------------------------------------------

describe('logging out', () => {
  it('clears a secure-backed session', async () => {
    const mod = freshStart();
    await mod.SecureTokenStore.migrate();
    await mod.SecureTokenStore.setTokens({ accessToken: 'a1', refreshToken: 'r1', expiresIn: 3600 });

    await mod.SecureTokenStore.clearTokens();

    expect(secureData.has(mod.SECURE_KEYS.ACCESS_TOKEN)).toBe(false);
    expect(secureData.has(mod.SECURE_KEYS.REFRESH_TOKEN)).toBe(false);
    expect(secureData.has(mod.SECURE_KEYS.TOKEN_EXPIRY)).toBe(false);
    expect(await mod.SecureTokenStore.getAccessToken()).toBeNull();
    expect(await mod.SecureTokenStore.getRefreshToken()).toBeNull();
  });

  it('clears a memory-only session', async () => {
    const mod = freshStart();
    await mod.SecureTokenStore.migrate();
    secureAvailable = false;
    await mod.SecureTokenStore.setTokens({ accessToken: 'a1', refreshToken: 'r1', expiresIn: 3600 });
    expect(await mod.SecureTokenStore.getAccessToken()).toBe('a1');

    await mod.SecureTokenStore.clearTokens();

    expect(await mod.SecureTokenStore.getAccessToken()).toBeNull();
    expect(await mod.SecureTokenStore.getRefreshToken()).toBeNull();
  });
});
