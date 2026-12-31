/**
 * T050 (US5, feature 074) -- RED phase. Pins the future wiring (T051) of `AuthContext.js` (and,
 * through the real `logout` it hands to `wipeLocalAccount`, `AccountWipe.js`) to
 * `SecureTokenStore`.
 *
 * Every path that signs a person in here ends up calling `saveAuth` -- `login`, `register`,
 * `loginWithGoogle`, `loginWithApple` and `loginWithFacebook` all funnel through it, and so does
 * `changePassword`'s own "a 200 is a brand-new sign-in, replace the session the same way login
 * does" branch. `saveAuth` today writes `accessToken`/`refreshToken` straight into the
 * `@footprint_auth` JSON blob in AsyncStorage, in plaintext -- exactly what FR-012 forbids. The
 * `onTokensChanged` bridge (the AuthContext-side half of a token *refresh*) does the same thing
 * when ApiClient rotates the pair. T051 moves every one of these onto `SecureTokenStore`.
 *
 * ## The "two-step challenge completion" path -- not testable yet, and said so rather than guessed
 *
 * The task line also names "the challenge step" as a sign-in path. It is not its own code yet:
 * tasks.md places T048-T051 (this feature's US5, the secure-storage work) *before every other
 * phone task* ("WEB (Phase 3) and APP (Phase 4) ... On the phone T048 to T051 (US5) come before
 * every other phone task"), and it is T054/T055 -- two tasks after this one -- that add
 * `AuthContext.login`'s challenge-handling and `SecondStepSignInScreen.js`. T055's own task line
 * says tokens there are "stored only after the code step succeeds", i.e. through the very
 * `saveAuth` choke point this file already pins; T035 (the web equivalent) is described the same
 * way ("tokens are stored only after the code step succeeds"). Rather than invent a call shape
 * for code two tasks away, this suite covers every sign-in entry point that exists today, plus
 * the shared choke point (`saveAuth`) they all go through -- T055 inherits this coverage once it
 * lands on top of it. Recorded as an assumption in the T050 build-plan report, not asserted here
 * on a guess.
 *
 * `SecureTokenStore` is mocked wholesale, as T051's own named target ("Change ApiClient.js,
 * AuthContext.js and AccountWipe.js to use SecureTokenStore on every path"); its own behaviour is
 * pinned separately by `SecureTokenStore.test.js` (T048/T049).
 */

import React from 'react';
import { act, create } from 'react-test-renderer';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
  removeItem: jest.fn(async () => {}),
  getAllKeys: jest.fn(async () => []),
  multiRemove: jest.fn(async () => {}),
}));

// Self-contained (the mock object is built *inside* the factory, not closed over an
// out-of-scope variable): `AuthContext.js` itself now imports `SecureTokenStore` statically, and
// a static `import` is hoisted above every other top-level statement in this file -- including a
// `const mockSecureTokenStore = {...}` declared textually above it. Closing over such a variable
// would have the factory run (triggered by `import { AuthProvider, useAuth } from '../AuthContext'`
// pulling in `SecureTokenStore` transitively) before that const is ever assigned, capturing
// `undefined`. Defining the mock entirely within the factory sidesteps the ordering question: the
// factory runs once (jest caches the module after first access), yielding the same object to
// every importer, this file's own `require()` below included.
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

// Only needed for the AccountWipe describe block below, which calls the real wipeLocalAccount:
// these three keep its file/db steps from touching anything real, mirroring the established
// convention in services/__tests__/AccountWipe.test.js (FileService/SettingsService/
// CaptureDraftStore themselves are left real there too).
jest.mock('../../database', () => ({ getDatabase: jest.fn(async () => ({ runAsync: jest.fn(async () => {}) })) }));
jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///doc/',
  cacheDirectory: 'file:///cache/',
  getInfoAsync: jest.fn(async () => ({ exists: false })),
  makeDirectoryAsync: jest.fn(async () => {}),
  deleteAsync: jest.fn(async () => {}),
  readDirectoryAsync: jest.fn(async () => []),
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiClient } from '../../api/ApiClient';
// Plain requires, not static imports: babel hoists `import` declarations (and the jest.mock()
// calls above) above every other top-level statement, including `const mockSecureTokenStore =
// {...}` above -- a static import here would resolve the module (running its factory) before
// that const exists, capturing `undefined`. A plain `require()` runs exactly where it is
// written, after the const has already run. (Same issue and fix as ApiClient.secureStore.test.js.)
const { SecureTokenStore } = require('../../storage/SecureTokenStore');
const { wipeLocalAccount } = require('../../services/AccountWipe');
import { AuthProvider, useAuth } from '../AuthContext';

const reply = (status, body) => {
  global.fetch = jest.fn(async () => ({
    ok: status < 400,
    status,
    text: async () => JSON.stringify(body),
    json: async () => body,
  }));
};

async function getAuth() {
  let auth;
  const Probe = () => { auth = useAuth(); return null; };
  await act(async () => { create(<AuthProvider><Probe /></AuthProvider>); });
  return () => auth;
}

/** No AsyncStorage.setItem call's value carries this literal token string, under any key. */
function assertTokenNeverWrittenOrdinarily(value) {
  for (const [, written] of AsyncStorage.setItem.mock.calls) {
    expect(String(written)).not.toContain(value);
  }
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

// ---------------------------------------------------------------------------
// login / register / social: every one calls saveAuth.
// ---------------------------------------------------------------------------

describe('login writes tokens only through SecureTokenStore', () => {
  it('calls SecureTokenStore.setTokens with the new pair, and never writes them into AsyncStorage', async () => {
    const auth = await getAuth();
    reply(200, { user: { id: 'u1', email: 'a@b.com' }, accessToken: 'login-access', refreshToken: 'login-refresh' });

    await act(async () => { await auth().login('a@b.com', 'pw'); });

    expect(SecureTokenStore.setTokens).toHaveBeenCalledWith(
      expect.objectContaining({ accessToken: 'login-access', refreshToken: 'login-refresh' }),
    );
    assertTokenNeverWrittenOrdinarily('login-access');
    assertTokenNeverWrittenOrdinarily('login-refresh');
  });
});

describe('register writes tokens only through SecureTokenStore', () => {
  it('calls SecureTokenStore.setTokens with the new pair, and never writes them into AsyncStorage', async () => {
    const auth = await getAuth();
    reply(200, { user: { id: 'u2', email: 'c@d.com' }, accessToken: 'register-access', refreshToken: 'register-refresh' });

    await act(async () => { await auth().register('c@d.com', 'pw', 'Name'); });

    expect(SecureTokenStore.setTokens).toHaveBeenCalledWith(
      expect.objectContaining({ accessToken: 'register-access', refreshToken: 'register-refresh' }),
    );
    assertTokenNeverWrittenOrdinarily('register-access');
    assertTokenNeverWrittenOrdinarily('register-refresh');
  });
});

describe('social sign-in writes tokens only through SecureTokenStore', () => {
  it.each([
    ['loginWithGoogle', (a) => a.loginWithGoogle('g-token')],
    ['loginWithApple', (a) => a.loginWithApple('id-token', 'auth-code')],
    ['loginWithFacebook', (a) => a.loginWithFacebook('fb-token')],
  ])('%s calls SecureTokenStore.setTokens, and never writes the tokens into AsyncStorage', async (name, call) => {
    const auth = await getAuth();
    reply(200, { user: { id: 'u3', email: 'e@f.com' }, accessToken: `${name}-access`, refreshToken: `${name}-refresh` });

    await act(async () => { await call(auth()); });

    expect(SecureTokenStore.setTokens).toHaveBeenCalledWith(
      expect.objectContaining({ accessToken: `${name}-access`, refreshToken: `${name}-refresh` }),
    );
    assertTokenNeverWrittenOrdinarily(`${name}-access`);
    assertTokenNeverWrittenOrdinarily(`${name}-refresh`);
  });
});

// ---------------------------------------------------------------------------
// refresh: the AuthContext-side half -- the onTokensChanged bridge that reacts to ApiClient
// rotating the pair. (ApiClient's own half -- that a refresh calls SecureTokenStore.setTokens
// and never AsyncStorage directly -- is pinned in api/__tests__/ApiClient.secureStore.test.js.)
// ---------------------------------------------------------------------------

describe('a refresh bridged from ApiClient does not persist the new tokens ordinarily', () => {
  it('receiving a refreshed pair through onTokensChanged never writes it into the @footprint_auth blob', async () => {
    let bridgeListener;
    ApiClient.onTokensChanged.mockImplementation((listener) => { bridgeListener = listener; return () => {}; });
    AsyncStorage.getItem.mockResolvedValue(
      JSON.stringify({ user: { id: 'u1', email: 'a@b.com' }, accessToken: 'old-a', refreshToken: 'old-r' }),
    );

    await getAuth();
    await act(async () => {
      await bridgeListener({ accessToken: 'refreshed-access-2', refreshToken: 'refreshed-refresh-2' });
    });

    assertTokenNeverWrittenOrdinarily('refreshed-access-2');
    assertTokenNeverWrittenOrdinarily('refreshed-refresh-2');
  });
});

// ---------------------------------------------------------------------------
// a person already signed in under the old scheme stays signed in after the move.
// ---------------------------------------------------------------------------

describe('a person already signed in under the old scheme stays signed in after the move', () => {
  it('restores the session from SecureTokenStore once the stored blob no longer carries the tokens (already migrated)', async () => {
    // Shape left by a completed migration: the blob's token fields were stripped (the same
    // stripping SecureTokenStore.migrate() does to @footprint_auth), but the person is not
    // asked to sign in again -- the pair now lives in secure storage instead.
    AsyncStorage.getItem.mockResolvedValue(JSON.stringify({ user: { id: 'u1', email: 'a@b.com' } }));
    SecureTokenStore.getAccessToken.mockResolvedValueOnce('migrated-access');
    SecureTokenStore.getRefreshToken.mockResolvedValueOnce('migrated-refresh');

    const auth = await getAuth();

    expect(SecureTokenStore.getAccessToken).toHaveBeenCalled();
    expect(auth().accessToken).toBe('migrated-access');
  });
});

// ---------------------------------------------------------------------------
// logging out, and AccountWipe, clear SecureTokenStore.
// ---------------------------------------------------------------------------

describe('logging out clears SecureTokenStore', () => {
  it('calls SecureTokenStore.clearTokens()', async () => {
    const auth = await getAuth();
    reply(200, { user: { id: 'u1', email: 'a@b.com' }, accessToken: 'logout-access', refreshToken: 'logout-refresh' });
    await act(async () => { await auth().login('a@b.com', 'pw'); });

    await act(async () => { await auth().logout(); });

    expect(SecureTokenStore.clearTokens).toHaveBeenCalled();
  });
});

describe('AccountWipe clears SecureTokenStore via the real logout it runs', () => {
  it('wipeLocalAccount, given the real AuthContext logout, ends by calling SecureTokenStore.clearTokens()', async () => {
    const auth = await getAuth();
    reply(200, { user: { id: 'u1', email: 'a@b.com' }, accessToken: 'wipe-access', refreshToken: 'wipe-refresh' });
    await act(async () => { await auth().login('a@b.com', 'pw'); });
    SecureTokenStore.clearTokens.mockClear();

    let result;
    await act(async () => { result = await wipeLocalAccount({ logout: auth().logout }); });

    expect(result.complete).toBe(true);
    expect(SecureTokenStore.clearTokens).toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Whole-branch review fix (Important 7, FR-012 / US5 Acceptance Scenario 3): "Given the
// protected storage cannot be used (the phone refuses it), Then the app does not fall back to
// ordinary storage: it asks the person to sign in each time **and says why**."
//
// `SecureTokenStore.js`'s own header already said `isMemoryOnly()` "tells the screens why a
// fresh sign-in is being asked for", and `isMemoryOnly()` reported it correctly -- but nothing
// outside the store's own tests ever read it (`git grep isMemoryOnly -- src` found only test
// mocks and JSDoc). So the "does not fall back" half of FR-012 was built and the "says why" half
// was not: a person on a phone whose Keychain/Keystore is refused was signed out on every launch
// with no explanation at all.
//
// Surfaced through the auth context rather than read straight from the store in the screen: the
// flag is only meaningful once `migrate()` has run (its own step 1 re-checks
// `isAvailableAsync()` purely to keep this accurate for the process), and `loadStoredAuth` is
// where that happens. Screens get a plain boolean that is already settled, and every suite that
// mocks `useAuth` keeps working untouched.
// ---------------------------------------------------------------------------

describe('FR-012 / US5 AS-3: the context says when protected storage could not be used', () => {
  it('reports protectedStorageUnavailable false on a phone whose secure storage works', async () => {
    SecureTokenStore.isMemoryOnly.mockReturnValue(false);

    const auth = await getAuth();

    expect(auth().protectedStorageUnavailable).toBe(false);
  });

  it('reports protectedStorageUnavailable true once migrate() has found secure storage refused', async () => {
    SecureTokenStore.isMemoryOnly.mockReturnValue(true);

    const auth = await getAuth();

    expect(auth().protectedStorageUnavailable).toBe(true);
    // Read after migrate(), never before: migrate()'s own step 1 re-checks availability purely
    // to keep this flag accurate for the process.
    expect(SecureTokenStore.migrate).toHaveBeenCalled();
  });

  it('reports it even when the stored-auth read itself throws -- the flag is not collateral of a failed restore', async () => {
    SecureTokenStore.isMemoryOnly.mockReturnValue(true);
    AsyncStorage.getItem.mockRejectedValue(new Error('unreadable'));

    const auth = await getAuth();

    expect(auth().protectedStorageUnavailable).toBe(true);
  });
});
