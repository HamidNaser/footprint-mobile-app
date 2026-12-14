/**
 * Feature 055 (T009): a refresh racing a password change must not resurrect the old token.
 *
 * Changing the password revokes every earlier sign-in server-side and returns a brand-new
 * pair (contracts/api.md). If a refresh was already in flight on the *old* refresh token when
 * that happens, the server will refuse it (401/403) -- and until now, ApiClient's refusal
 * handler treated any 401/403 as "the session is over": it cleared tokens and told
 * AuthContext the session was revoked, wiping out the brand-new session the password change
 * had just installed and signing the phone out of an account it was still properly signed
 * into.
 *
 * The fix: a monotonic token version, bumped by setTokens/clearTokens. A refresh captures the
 * version (and the refresh token) it is attempting against before awaiting the network; if
 * either has moved by the time the response arrives, something else (a password change, or
 * another refresh) has already replaced the session, and this stale response must not act on
 * it -- neither clearing the newer tokens nor applying a rotated pair over them.
 *
 * "Stale" is not always "replaced with something newer", though: clearTokens() -- a plain
 * sign-out -- bumps the same version, and in that case there is no session at all, not a newer
 * one. Both stale branches therefore resolve `!!this._accessToken`, not a bare `true`: a valid
 * session exists after a password change (so the caller that triggered this refresh must not be
 * told there is no session -- that would throw a spurious auth failure for one in-flight request,
 * even though the very next request would succeed), but none exists after a sign-out, and a
 * caller must see that honestly rather than carrying on as if it had just refreshed.
 */
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
  removeItem: jest.fn(async () => {}),
}));

jest.mock('../../sync/NetworkMonitor', () => ({
  NetworkMonitor: { isOffline: () => false, initialize: jest.fn(async () => {}) },
}));

import { ApiClient } from '../ApiClient';

beforeEach(() => {
  jest.clearAllMocks();
  ApiClient._accessToken = null;
  ApiClient._refreshToken = null;
  ApiClient._tokenExpiry = null;
  ApiClient._tokenVersion = 0;
  ApiClient._isRefreshing = false;
  ApiClient._refreshPromise = null;
  ApiClient._tokenListeners = new Set();
  ApiClient._sessionRevokedListeners = new Set();
});

function deferred() {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
}

describe('a refresh racing a password change', () => {
  it('does not clear the new session or emit session-revoked when the stale refresh is later refused', async () => {
    ApiClient._accessToken = 'old-access';
    ApiClient._refreshToken = 'old-refresh';

    const revoked = [];
    ApiClient.onSessionRevoked((event) => revoked.push(event));

    // The refresh starts first, on the old refresh token, and hangs mid-flight.
    const pending = deferred();
    global.fetch = jest.fn(() => pending.promise);
    const refreshDone = ApiClient.refreshAccessToken();

    // While it's in flight, the password change succeeds and installs a brand-new session --
    // exactly what AuthContext's saveAuth does by calling ApiClient.setTokens.
    await ApiClient.setTokens({ accessToken: 'new-access', refreshToken: 'new-refresh', expiresIn: 900 });

    // Now the stale refresh's response arrives: the server refuses it, because the old refresh
    // token it was carrying was revoked by the password change.
    pending.resolve({
      ok: false,
      status: 401,
      json: async () => ({ code: 'TOKEN_EXPIRED' }),
    });
    const result = await refreshDone;

    // A valid session already exists (the one the password change just installed), so this
    // stale refusal must resolve true, not false -- false would tell a caller like request()
    // "there is no session" and throw a spurious auth failure for a device that is fully
    // signed in.
    expect(result).toBe(true);
    // The new session must survive untouched.
    expect(ApiClient.getAccessToken()).toBe('new-access');
    expect(ApiClient._refreshToken).toBe('new-refresh');
    // And the phone must not be told its session was revoked.
    expect(revoked).toEqual([]);
  });

  it('does not overwrite a newer session with a stale refresh success', async () => {
    ApiClient._accessToken = 'old-access';
    ApiClient._refreshToken = 'old-refresh';

    const pending = deferred();
    global.fetch = jest.fn(() => pending.promise);
    const refreshDone = ApiClient.refreshAccessToken();

    await ApiClient.setTokens({ accessToken: 'new-access', refreshToken: 'new-refresh', expiresIn: 900 });

    // The stale refresh eventually succeeds too (e.g. the server processed it just before the
    // revocation took effect) -- but it must not win over the session already in place.
    pending.resolve({
      ok: true,
      status: 200,
      json: async () => ({ accessToken: 'stale-rotated-access', refreshToken: 'stale-rotated-refresh', expiresIn: 3600 }),
    });
    await refreshDone;

    expect(ApiClient.getAccessToken()).toBe('new-access');
    expect(ApiClient._refreshToken).toBe('new-refresh');
  });

  it('a refresh that starts and finishes with nothing else changing still clears tokens on refusal (unchanged behaviour)', async () => {
    ApiClient._accessToken = 'old-access';
    ApiClient._refreshToken = 'old-refresh';

    const revoked = [];
    ApiClient.onSessionRevoked((event) => revoked.push(event));

    global.fetch = jest.fn(async () => ({ ok: false, status: 401, json: async () => ({ code: 'TOKEN_EXPIRED' }) }));
    const result = await ApiClient.refreshAccessToken();

    expect(result).toBe(false);
    expect(ApiClient.getAccessToken()).toBeNull();
    expect(revoked).toEqual([{ reason: 'expired' }]);
  });

  // The regressions above pin _doRefreshToken's own return value and side effects. This one
  // closes the gap a review flagged: it exercises request() itself -- the thing that actually
  // consumes refreshAccessToken()'s result -- so a caller's real outcome during the race is
  // covered, not just the internal plumbing.
  describe("a request whose own proactive refresh is the one that races the password change", () => {
    const ok = (body = { ok: true }) => ({
      ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => body,
    });

    beforeEach(() => {
      ApiClient._initialized = true;
    });

    it('succeeds on the new session instead of throwing AUTH_REQUIRED for the stale refusal', async () => {
      ApiClient._accessToken = 'old-access';
      ApiClient._refreshToken = 'old-refresh';
      ApiClient._tokenExpiry = Date.now() - 1000; // expired, so request() refreshes before sending

      const refreshPending = deferred();
      global.fetch = jest.fn((url) => {
        if (String(url).includes('/auth/refresh')) return refreshPending.promise;
        return Promise.resolve(ok({ data: 'hub-response' }));
      });

      const requestPromise = ApiClient.get('https://hub.test/api/v1/whatever');

      // The password change installs a new session while this request's own proactive refresh
      // -- on the old, now-revoked refresh token -- is still in flight.
      await ApiClient.setTokens({ accessToken: 'new-access', refreshToken: 'new-refresh', expiresIn: 900 });

      // The stale refresh is refused, because the old refresh token it carried no longer exists.
      refreshPending.resolve({ ok: false, status: 401, json: async () => ({ code: 'TOKEN_EXPIRED' }) });

      const result = await requestPromise;

      // The request must succeed -- using the new session -- not throw AUTH_REQUIRED for a
      // device that is, in fact, fully signed in.
      expect(result).toEqual({ data: 'hub-response' });
      const [, requestInit] = global.fetch.mock.calls.find(([url]) => !String(url).includes('/auth/refresh'));
      expect(requestInit.headers.Authorization).toBe('Bearer new-access');
      expect(ApiClient.getAccessToken()).toBe('new-access');
    });
  });
});

describe('a sign-out racing a refresh (the opposite case)', () => {
  it('a refusal that arrives after a sign-out reports no session, not a false success', async () => {
    ApiClient._accessToken = 'old-access';
    ApiClient._refreshToken = 'old-refresh';

    const revoked = [];
    ApiClient.onSessionRevoked((event) => revoked.push(event));

    const pending = deferred();
    global.fetch = jest.fn(() => pending.promise);
    const refreshDone = ApiClient.refreshAccessToken();

    // The person signs out while the refresh is still in flight -- the same clearTokens() path
    // logout() uses.
    await ApiClient.clearTokens();

    // The stale refresh is then refused. Unlike the password-change case, there is no newer
    // session waiting to be mistaken for "no session" -- there genuinely is none.
    pending.resolve({ ok: false, status: 401, json: async () => ({ code: 'TOKEN_EXPIRED' }) });
    const result = await refreshDone;

    expect(result).toBe(false);
    expect(ApiClient.getAccessToken()).toBeNull();
    expect(ApiClient._refreshToken).toBeNull();
    // A sign-out is not a revocation -- it must not additionally fire session-revoked.
    expect(revoked).toEqual([]);
  });

  it('a success that arrives after a sign-out reports no session, not a false success', async () => {
    ApiClient._accessToken = 'old-access';
    ApiClient._refreshToken = 'old-refresh';

    const pending = deferred();
    global.fetch = jest.fn(() => pending.promise);
    const refreshDone = ApiClient.refreshAccessToken();

    await ApiClient.clearTokens();

    // The stale refresh succeeds anyway (the server processed it just before the sign-out's
    // effects were visible to it) -- it must not resurrect a session the person just ended.
    pending.resolve({
      ok: true,
      status: 200,
      json: async () => ({ accessToken: 'stale-rotated-access', refreshToken: 'stale-rotated-refresh', expiresIn: 3600 }),
    });
    const result = await refreshDone;

    expect(result).toBe(false);
    expect(ApiClient.getAccessToken()).toBeNull();
    expect(ApiClient._refreshToken).toBeNull();
  });
});
