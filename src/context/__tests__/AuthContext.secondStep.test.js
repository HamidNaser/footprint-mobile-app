/**
 * 074 T054 (US2, RED phase). Pins the future wiring (T055) of `AuthContext.js`'s two-step
 * sign-in challenge-handling: `login`'s capability header and its 200-challenge/426 branches,
 * plus a brand-new `loginSecondStep(challenge, proof)` export that exchanges the challenge for
 * a real session (contracts/api.md: `POST login` / `POST login/second-step`).
 *
 * Mirrors the web equivalent of this same task (T034,
 * `foot-print-web/src/services/__tests__/authService.test.js`) wherever the two platforms'
 * architecture agrees, and departs from it once where it does not -- see the two notes below.
 *
 * ## Where `POST login/second-step` lives: `AuthContext.js`'s own raw fetch, not `SecondStepApi.js`
 *
 * `SecondStepApi.js` (T053, already built) is explicitly scoped to "the signed-in two-step
 * **settings** routes" (`/auth/second-step/{setup,enable,spare-codes,disable}`) -- every one of
 * its four calls reads a bearer token from `ApiClient.getAccessToken()` and is posted by someone
 * already signed in. `login/second-step` is the opposite: it is posted by someone who is NOT
 * signed in yet (the challenge stands in for a token, exactly as `contracts/api.md` describes
 * it), on the unauthenticated login path. That is exactly the shape `AuthContext.js`'s own
 * `login`, `register`, `requestPasswordReset` and `resetPasswordWithCode` already have -- each a
 * raw, unauthenticated `fetch` against `${API_BASE_URL}/api/${API_VERSION}/auth/...`, with no
 * `Authorization` header and no `ApiClient` involved. `login/second-step` is placed there too, as
 * a new `loginSecondStep` export beside `login`, for the same reason `loginSecondStep` sits
 * beside `login` in the web's own `authService.js` rather than in a separate module.
 *
 * ## Why the success path reuses `saveAuth` rather than inventing a second one
 *
 * On the web, `login` and `getCurrentUser` are two separate calls, so `AuthContext.jsx`'s `login`
 * calls `authService.getCurrentUser()` itself after a plain sign-in, and `loginSecondStep`'s
 * caller (`LoginPage`) calls `checkAuth()` once the code step's own session is stored. On the
 * phone, `login`'s single response already carries both `user` and the token pair together --
 * there is no second profile fetch -- so every existing sign-in path (`login`, `register`, the
 * three social logins, `changePassword`'s own 200-is-a-new-session branch) funnels through this
 * file's one choke point, `saveAuth(userData, tokens)` (pinned for every one of those paths by
 * `AuthContext.secureStore.test.js`, T050). `loginSecondStep`'s own success path is pinned here
 * to call that exact same choke point -- not a second, parallel "set user/set tokens" path -- so
 * it inherits the SecureTokenStore-only storage T051 already built, rather than needing its own
 * copy that could drift from it.
 *
 * ## `AuthContext.js` has no `apiRequest`-style 401-refresh wrapper to accidentally trigger
 *
 * The web's sibling test has to prove a 401 from `login/second-step` never falls into
 * `apiRequest`'s generic "401 means an authenticated call's token went stale, refresh and retry"
 * branch, because `authService.login`/`loginSecondStep` are both routed through that same shared
 * `apiRequest` helper. `AuthContext.js` has no such shared wrapper for its raw-fetch calls --
 * `login`, `register` and `loginSecondStep` each call `fetch` directly and only ever inspect
 * `response.ok`/`response.status` once, never re-issuing the request themselves. The same FR-017
 * fail-closed outcome -- a wrong code never signs anyone out, clears a token, or causes a second
 * network call -- is still asserted explicitly below (`fetch` called exactly once; neither
 * `SecureTokenStore.clearTokens` nor `ApiClient.clearTokens` touched), because the fact that
 * nothing in this file currently does that is exactly the invariant a future refactor could
 * break without a dedicated test ever noticing.
 *
 * Every mock here is built the same way `AuthContext.secureStore.test.js` builds its
 * `SecureTokenStore` mock -- entirely *inside* the `jest.mock` factory, never closing over an
 * out-of-scope `const` -- for the same reason that file documents: `import` and `jest.mock()`
 * are hoisted above every other top-level statement, so a factory that closed over such a
 * `const` would capture `undefined`.
 */

import React from 'react';
import { act, create } from 'react-test-renderer';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
  removeItem: jest.fn(async () => {}),
}));

jest.mock('../../storage/SecureTokenStore', () => {
  const store = {
    migrate: jest.fn(async () => {}),
    getAccessToken: jest.fn(async () => null),
    getRefreshToken: jest.fn(async () => null),
    setTokens: jest.fn(async () => {}),
    clearTokens: jest.fn(async () => {}),
    isMemoryOnly: jest.fn(() => false),
  };
  return { __esModule: true, SecureTokenStore: store, default: store };
});

jest.mock('../../api/ApiClient', () => ({
  ApiClient: {
    setTokens: jest.fn(async () => {}),
    clearTokens: jest.fn(async () => {}),
    onTokensChanged: jest.fn(() => () => {}),
    onSessionRevoked: jest.fn(() => () => {}),
  },
}));
jest.mock('../../sync/SyncBootstrap', () => ({
  startSync: jest.fn(),
  stopSync: jest.fn(),
  teardownLocalData: jest.fn(async () => {}),
}));
jest.mock('../../services/HomeService', () => ({ clearHomeCaches: jest.fn() }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiClient } from '../../api/ApiClient';
// Plain require, not a static import -- see the file header: a static import would resolve
// (and run) the mock factory before this file's own top-level code, which is fine here since
// nothing above closes over it, but kept as a `require()` for consistency with
// AuthContext.secureStore.test.js's documented reasoning.
const { SecureTokenStore } = require('../../storage/SecureTokenStore');
import { AuthProvider, useAuth } from '../AuthContext';

/** A JSON `fetch` reply, with optional response headers (for `Retry-After`). */
const reply = (status, body, headers = {}) => {
  global.fetch = jest.fn(async () => ({
    ok: status < 400,
    status,
    text: async () => JSON.stringify(body),
    json: async () => body,
    headers: { get: (name) => (name in headers ? headers[name] : null) },
  }));
};

async function getAuth() {
  let auth;
  const Probe = () => { auth = useAuth(); return null; };
  await act(async () => { create(<AuthProvider><Probe /></AuthProvider>); });
  return () => auth;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

// ---------------------------------------------------------------------------
// Every password-credential call carries the capability header (contracts/api.md: "new apps
// send X-Client-Capabilities: second-step on every password-credential call (login,
// reset-password)"). Both `login` and `resetPasswordWithCode` are pinned here -- this is the
// underlying fetch call's own header, independent of T055a, which only wires the
// `ForgotPasswordModal` *screen's* reset-password call into the challenge/token flow after a
// reset succeeds. Without this, a reset-password call on a two-step account gets 426
// `update_required` per the contract, with nothing here to catch it if the header is never
// added.
// ---------------------------------------------------------------------------

describe('login sends the second-step capability header', () => {
  it('sends X-Client-Capabilities: second-step on an ordinary (non-two-step) login', async () => {
    const auth = await getAuth();
    reply(200, { user: { id: 'u1', email: 'a@b.com' }, accessToken: 'at', refreshToken: 'rt' });

    await act(async () => { await auth().login('a@b.com', 'pw'); });

    const [, options] = global.fetch.mock.calls[0];
    expect(options.headers['X-Client-Capabilities']).toBe('second-step');
  });
});

describe('resetPasswordWithCode sends the second-step capability header', () => {
  it('sends X-Client-Capabilities: second-step on every reset-password call', async () => {
    const auth = await getAuth();
    // This exact body has no accessToken, so since fix round 1 (Important 1, below) it now
    // throws rather than signing in -- caught here because this test is only about the header
    // on the request that was actually sent, not the response.
    reply(200, { message: 'Password reset successfully' });

    await act(async () => {
      await auth().resetPasswordWithCode('a@b.com', '123456', 'new-pw').catch(() => {});
    });

    const [, options] = global.fetch.mock.calls[0];
    expect(options.headers['X-Client-Capabilities']).toBe('second-step');
  });
});

// ---------------------------------------------------------------------------
// 074 T055a (FR-019, owner decision 074-Q1 option A). `resetPasswordWithCode`'s own
// challenge/sign-in wiring -- the same shape `login` already has above, reached from a
// different password-credential route (contracts/api.md: "Other routes that sign a person in
// from a password credential while they are NOT signed in -- reset-password... -- return the
// same { twoStepRequired, challenge } ... instead of tokens when two-step is on"). Before this
// task, a successful reset-password call returned the raw response and stored nothing, however
// the two-step gate answered -- leaving the caller (`ForgotPasswordModal`) to send the person
// back to the ordinary sign-in form to type their new password by hand even when two-step was
// off and real tokens had already been issued.
// ---------------------------------------------------------------------------

describe('resetPasswordWithCode returning a two-step challenge', () => {
  it('resolves { twoStepRequired: true, challenge }, storing nothing and never signing in', async () => {
    const auth = await getAuth();
    reply(200, { twoStepRequired: true, challenge: 'chal-reset-1' });

    let result;
    await act(async () => {
      result = await auth().resetPasswordWithCode('mira@example.com', '123456', 'new-pw-12345');
    });

    expect(result).toEqual({ twoStepRequired: true, challenge: 'chal-reset-1' });
    expect(SecureTokenStore.setTokens).not.toHaveBeenCalled();
    expect(ApiClient.setTokens).not.toHaveBeenCalled();
    // The only AsyncStorage writes a sign-in could make are saveAuth's -- none happened.
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    expect(auth().isAuthenticated).toBe(false);
    expect(auth().user).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 074 T055a fix round 1 (Important 1, found on review). A 200 carrying neither
// `twoStepRequired` nor a real `accessToken` must never reach `saveAuth` -- that would leave
// `isAuthenticated` true with no actual credential stored, a "signed in with no session" state
// nothing else catches. Reachable concretely when a phone build carrying this change talks to a
// backend that has not yet deployed 074's reset-password response shape: the exact fixture
// pinned just above this block (`{ message: 'Password reset successfully' }`, no `accessToken`
// at all) is the old response shape such a backend would still send on a successful, two-step-
// off reset.
// ---------------------------------------------------------------------------

describe('resetPasswordWithCode guards against a token-less 200 (fix round 1, Important 1)', () => {
  it('throws rather than signing in when the response has no accessToken and no twoStepRequired', async () => {
    const auth = await getAuth();
    // The exact old-shape, pre-074 body: a genuine success with nothing for saveAuth to use.
    reply(200, { message: 'Password reset successfully' });

    const err = await act(async () =>
      auth().resetPasswordWithCode('mira@example.com', '123456', 'new-pw-12345').catch((e) => e),
    );

    expect(err).toBeInstanceOf(Error);
    expect(err.message).toMatch(/sign in/i);
    // 074 T055a fix round 2 (lower-severity item b): a `code` marker, so `ForgotPasswordModal.js`
    // can show this one in a neutral notice rather than the red/danger error box, without
    // matching on the message text.
    expect(err.code).toBe('PASSWORD_CHANGED_NO_SESSION');
    // Never reached saveAuth: no token written, no signed-in state.
    expect(SecureTokenStore.setTokens).not.toHaveBeenCalled();
    expect(ApiClient.setTokens).not.toHaveBeenCalled();
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    expect(auth().isAuthenticated).toBe(false);
    expect(auth().user).toBeNull();
  });
});

describe('resetPasswordWithCode with two-step off signs in automatically (FR-019)', () => {
  it('calls saveAuth: SecureTokenStore.setTokens, user set, isAuthenticated true', async () => {
    const auth = await getAuth();
    reply(200, {
      user: { id: 'u9', email: 'mira@example.com' },
      accessToken: 'reset-access',
      refreshToken: 'reset-refresh',
    });

    let result;
    await act(async () => {
      result = await auth().resetPasswordWithCode('mira@example.com', '123456', 'new-pw-12345');
    });

    expect(SecureTokenStore.setTokens).toHaveBeenCalledWith(
      expect.objectContaining({ accessToken: 'reset-access', refreshToken: 'reset-refresh' }),
    );
    expect(auth().isAuthenticated).toBe(true);
    expect(auth().user).toEqual({ id: 'u9', email: 'mira@example.com' });
    expect(result.accessToken).toBe('reset-access');
    // Never written into the plaintext blob -- FR-012, the same choke point T050/T051 pinned.
    for (const [, written] of AsyncStorage.setItem.mock.calls) {
      expect(String(written)).not.toContain('reset-access');
      expect(String(written)).not.toContain('reset-refresh');
    }
  });

  // Lesson carried over from the web's T035a review (fix round 1): `login`'s response can carry
  // `deletionCancelled` when a sign-in cancels a pending account erase, and the caller
  // (`LoginScreen`) reads it to raise its own notice. A reset that signs someone in the exact
  // same way must carry the same field through unchanged, not drop it, so the caller can give
  // the same notice.
  it('passes deletionCancelled through unchanged, the same field login\'s own response carries', async () => {
    const auth = await getAuth();
    reply(200, {
      user: { id: 'u9', email: 'mira@example.com' },
      accessToken: 'reset-access',
      refreshToken: 'reset-refresh',
      deletionCancelled: true,
    });

    let result;
    await act(async () => {
      result = await auth().resetPasswordWithCode('mira@example.com', '123456', 'new-pw-12345');
    });

    expect(result.deletionCancelled).toBe(true);
    expect(auth().isAuthenticated).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// A correct password with two-step on: a challenge, not a session (FR-003). No token is stored
// anywhere, by any path -- not SecureTokenStore, not an ordinary AsyncStorage write either.
// ---------------------------------------------------------------------------

describe('login returning a two-step challenge', () => {
  it('resolves { twoStepRequired: true, challenge }, storing nothing and never signing in', async () => {
    const auth = await getAuth();
    reply(200, { twoStepRequired: true, challenge: 'chal-abc' });

    let result;
    await act(async () => { result = await auth().login('mira@example.com', 'correct-horse'); });

    expect(result).toEqual({ twoStepRequired: true, challenge: 'chal-abc' });
    expect(SecureTokenStore.setTokens).not.toHaveBeenCalled();
    expect(ApiClient.setTokens).not.toHaveBeenCalled();
    // The only AsyncStorage writes a sign-in could make are saveAuth's -- none happened.
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    expect(auth().isAuthenticated).toBe(false);
    expect(auth().user).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// FR-017 fail closed: an old app asking for a two-step account is told to update, not let in
// and not given a broken sign-in. Distinguishable from every ordinary login failure so the
// screen can show its own words rather than a generic "Login failed".
// ---------------------------------------------------------------------------

describe('login against an old-app capability gap (426 update_required)', () => {
  it('throws, carrying the update_required code and the exact update message', async () => {
    const auth = await getAuth();
    reply(426, { errorCode: 'update_required', message: 'Update the app to sign in' });

    const err = await act(async () => auth().login('mira@example.com', 'correct-horse').catch((e) => e));

    expect(err).toBeInstanceOf(Error);
    expect(err.status).toBe(426);
    expect(err.code).toBe('update_required');
    expect(err.message).toContain('Update the app to sign in');
    // Never the generic reason an ordinary 400/401/500 gets -- a caller must be able to tell
    // "the app is too old" apart from every other sign-in failure.
    expect(err.message).not.toBe('Login failed');
    expect(SecureTokenStore.setTokens).not.toHaveBeenCalled();
    expect(auth().isAuthenticated).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// loginSecondStep: the code step itself.
// ---------------------------------------------------------------------------

describe('loginSecondStep posts the challenge and the proof', () => {
  it('sends { challenge, code } to auth/login/second-step', async () => {
    const auth = await getAuth();
    reply(200, { user: { id: 'u1', email: 'a@b.com' }, accessToken: 'at', refreshToken: 'rt' });

    await act(async () => { await auth().loginSecondStep('chal-abc', { code: '123456' }); });

    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toMatch(/\/api\/v1\/auth\/login\/second-step$/);
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({ challenge: 'chal-abc', code: '123456' });
  });

  it('sends { challenge, spareCode } instead, when given a spare code', async () => {
    const auth = await getAuth();
    reply(200, { user: { id: 'u1', email: 'a@b.com' }, accessToken: 'at', refreshToken: 'rt' });

    await act(async () => { await auth().loginSecondStep('chal-abc', { spareCode: 'ab12-cd34' }); });

    const [, options] = global.fetch.mock.calls[0];
    expect(JSON.parse(options.body)).toEqual({ challenge: 'chal-abc', spareCode: 'ab12-cd34' });
  });
});

describe('a right code signs in exactly like an ordinary login', () => {
  it('calls saveAuth: SecureTokenStore.setTokens, user set, isAuthenticated true', async () => {
    const auth = await getAuth();
    reply(200, {
      user: { id: 'u9', email: 'mira@example.com' },
      accessToken: 'second-step-access',
      refreshToken: 'second-step-refresh',
    });

    let result;
    await act(async () => { result = await auth().loginSecondStep('chal-abc', { code: '123456' }); });

    expect(SecureTokenStore.setTokens).toHaveBeenCalledWith(
      expect.objectContaining({ accessToken: 'second-step-access', refreshToken: 'second-step-refresh' }),
    );
    expect(auth().isAuthenticated).toBe(true);
    expect(auth().user).toEqual({ id: 'u9', email: 'mira@example.com' });
    expect(result.accessToken).toBe('second-step-access');
    // Never written into the plaintext blob -- FR-012, the same choke point T050/T051 pinned.
    for (const [, written] of AsyncStorage.setItem.mock.calls) {
      expect(String(written)).not.toContain('second-step-access');
      expect(String(written)).not.toContain('second-step-refresh');
    }
  });
});

// ---------------------------------------------------------------------------
// Whole-branch review fix (Important 2): these fixtures now carry `code`, the field the real
// Auth service actually sends. `Footprint.Auth.Contracts.AuthErrorResponse` is
// `{ required string Code; required string Message; }`, and
// `AuthController.LoginSecondStep` builds exactly `new AuthErrorResponse { Code = ex.Code,
// Message = ex.Message }` for every one of its answers -- so the body is `{"code":...}` over
// the wire, and there is no `errorCode` anywhere in it. Built with `errorCode`, this block
// pinned a contract the server does not use: `loginSecondStep` read `data.errorCode`, the suite
// agreed with itself, and against the real backend `error.code` came back `undefined` for all
// three failures, collapsing them into one generic message. The last test below keeps the
// `errorCode`/`error` fallback honest for any other caller or proxy that does send one.
// ---------------------------------------------------------------------------

describe('FR-017: a wrong code on the code step is a sign-in failure, never a session failure', () => {
  it('a 401 invalid_code never clears a token, never signs anyone out, and never retries', async () => {
    const auth = await getAuth();
    reply(401, { code: 'invalid_code', message: 'That code was not accepted. Please try again.' });

    const err = await act(async () => auth().loginSecondStep('chal-abc', { code: '000000' }).catch((e) => e));

    expect(err.code).toBe('invalid_code');
    expect(err.message).toBe('That code was not accepted. Please try again.');
    // There was no session to end: nobody signed in yet, so nothing here may act as if there
    // was one.
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(SecureTokenStore.clearTokens).not.toHaveBeenCalled();
    expect(ApiClient.clearTokens).not.toHaveBeenCalled();
    expect(auth().isAuthenticated).toBe(false);
  });

  it('a locked account (429 too_many_attempts) carries Retry-After and a distinct message', async () => {
    const auth = await getAuth();
    reply(429, { code: 'too_many_attempts', message: 'Too many attempts. Try again later.' }, { 'Retry-After': '900' });

    const err = await act(async () => auth().loginSecondStep('chal-abc', { code: '000000' }).catch((e) => e));

    expect(err.code).toBe('too_many_attempts');
    expect(err.message).toBe('Too many attempts. Try again later.');
    expect(err.retryAfter).toBe('900');
    expect(SecureTokenStore.clearTokens).not.toHaveBeenCalled();
  });

  it('an expired or forged challenge (401 challenge_expired) carries its own distinct message', async () => {
    const auth = await getAuth();
    reply(401, { code: 'challenge_expired', message: 'This code has expired. Please log in again.' });

    const err = await act(async () => auth().loginSecondStep('chal-abc', { code: '000000' }).catch((e) => e));

    expect(err.code).toBe('challenge_expired');
    expect(err.message).toBe('This code has expired. Please log in again.');
    expect(SecureTokenStore.clearTokens).not.toHaveBeenCalled();
  });

  it('the three failure messages are all distinct from one another', async () => {
    const auth = await getAuth();
    const messages = new Set();

    reply(401, { code: 'invalid_code', message: 'That code was not accepted. Please try again.' });
    messages.add((await act(async () => auth().loginSecondStep('c', { code: '0' }).catch((e) => e))).message);

    reply(429, { code: 'too_many_attempts', message: 'Too many attempts. Try again later.' }, { 'Retry-After': '60' });
    messages.add((await act(async () => auth().loginSecondStep('c', { code: '0' }).catch((e) => e))).message);

    reply(401, { code: 'challenge_expired', message: 'This code has expired. Please log in again.' });
    messages.add((await act(async () => auth().loginSecondStep('c', { code: '0' }).catch((e) => e))).message);

    expect(messages.size).toBe(3);
  });

  it('still reads a legacy `errorCode` body, and an `error` body, when one arrives', async () => {
    const auth = await getAuth();

    reply(401, { errorCode: 'invalid_code', message: 'That code was not accepted. Please try again.' });
    let err = await act(async () => auth().loginSecondStep('chal-abc', { code: '000000' }).catch((e) => e));
    expect(err.code).toBe('invalid_code');

    reply(401, { error: 'challenge_expired', message: 'This code has expired. Please log in again.' });
    err = await act(async () => auth().loginSecondStep('chal-abc', { code: '000000' }).catch((e) => e));
    expect(err.code).toBe('challenge_expired');
  });

  it('prefers `code` over a `errorCode` that disagrees with it', async () => {
    const auth = await getAuth();
    reply(401, { code: 'challenge_expired', errorCode: 'invalid_code', message: 'This code has expired. Please log in again.' });

    const err = await act(async () => auth().loginSecondStep('chal-abc', { code: '000000' }).catch((e) => e));

    expect(err.code).toBe('challenge_expired');
  });
});

// ---------------------------------------------------------------------------
// Whole-branch review fix (Important 8): the token-less-200 guard, the same one
// `resetPasswordWithCode` already carries thirty lines away in the same file (its own describe
// block is above). `loginSecondStep` called `saveAuth` unconditionally on any 2xx, and nothing
// downstream catches a missing token -- `getExpiresInSeconds(undefined)` defaults to 3600 and
// `SecureTokenStore.setTokens` swallows an undefined write -- so a 2xx with no `accessToken`
// signed the person in with no credential at all.
// ---------------------------------------------------------------------------

describe('loginSecondStep guards against a token-less 200 (review fix, Important 8)', () => {
  it('throws rather than signing in when a 200 carries no accessToken', async () => {
    const auth = await getAuth();
    reply(200, { user: { id: 'u9', email: 'mira@example.com' } });

    const err = await act(async () => auth().loginSecondStep('chal-abc', { code: '123456' }).catch((e) => e));

    expect(err).toBeInstanceOf(Error);
    expect(err.code).toBe('NO_SESSION_RETURNED');
    // Never reached saveAuth: no token written anywhere, and nobody is signed in.
    expect(SecureTokenStore.setTokens).not.toHaveBeenCalled();
    expect(ApiClient.setTokens).not.toHaveBeenCalled();
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    expect(auth().isAuthenticated).toBe(false);
    expect(auth().user).toBeNull();
  });

  it('throws on an empty 200 body too (parses to {}, which has no accessToken either)', async () => {
    const auth = await getAuth();
    global.fetch = jest.fn(async () => ({
      ok: true, status: 200, text: async () => '', json: async () => ({}),
      headers: { get: () => null },
    }));

    const err = await act(async () => auth().loginSecondStep('chal-abc', { code: '123456' }).catch((e) => e));

    expect(err).toBeInstanceOf(Error);
    expect(err.code).toBe('NO_SESSION_RETURNED');
    expect(SecureTokenStore.setTokens).not.toHaveBeenCalled();
    expect(auth().isAuthenticated).toBe(false);
  });
});
