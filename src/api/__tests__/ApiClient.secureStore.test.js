/**
 * T050 (US5, feature 074) -- RED phase. Pins the future wiring (T051) of `ApiClient.js` to
 * `SecureTokenStore`: every path that signs a person in, refreshes their session, or signs them
 * out must go through `SecureTokenStore`, never write a token value to AsyncStorage directly
 * (FR-012, SC-006).
 *
 * `ApiClient.js` today still reads/writes `@footprint/access_token`, `@footprint/refresh_token`
 * and `@footprint/token_expiry` straight to AsyncStorage, in `initialize()` / `setTokens()` /
 * `clearTokens()` -- none of it calls `SecureTokenStore`, which this file does not even import
 * yet. Every test below is RED until T051 rewires it.
 *
 * `SecureTokenStore` is mocked wholesale here -- its own behaviour (migration, the memory-only
 * fallback, retries) is T049's job and is already pinned by `SecureTokenStore.test.js`. This
 * file only pins that `ApiClient.js` *calls* it, on every path, instead of touching AsyncStorage
 * for the token values.
 */

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
  removeItem: jest.fn(async () => {}),
}));

jest.mock('../../sync/NetworkMonitor', () => ({
  NetworkMonitor: { isOffline: () => false, initialize: jest.fn(async () => {}) },
}));

// Self-contained (the mock object is built *inside* the factory, not closed over an
// out-of-scope variable): `ApiClient.js` itself now imports `SecureTokenStore` statically, and a
// static `import` is hoisted above every other top-level statement in this file -- including a
// `const mockSecureTokenStore = {...}` declared textually above it. Closing over such a variable
// would have the factory run (triggered by `import { ApiClient } from '../ApiClient'` pulling in
// `SecureTokenStore` transitively) before that const is ever assigned, capturing `undefined`.
// Defining the mock entirely within the factory sidesteps the ordering question: the factory
// runs once (jest caches the module after first access), yielding the same object to every
// importer, this file's own `require()` below included.
jest.mock('../../storage/SecureTokenStore', () => {
  const store = {
    migrate: jest.fn(async () => {}),
    getAccessToken: jest.fn(async () => null),
    getRefreshToken: jest.fn(async () => null),
    setTokens: jest.fn(async () => {}),
    clearTokens: jest.fn(async () => {}),
    isMemoryOnly: jest.fn(() => false),
  };
  return {
    __esModule: true,
    SecureTokenStore: store,
    default: store,
    SECURE_KEYS: {
      ACCESS_TOKEN: 'footprint_access_token',
      REFRESH_TOKEN: 'footprint_refresh_token',
      TOKEN_EXPIRY: 'footprint_token_expiry',
    },
  };
});

import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiClient } from '../ApiClient';
// A plain require, not a static `import`: babel hoists every `import` declaration (and the
// `jest.mock()` calls above) above all other top-level statements, so a static import here
// would resolve `SecureTokenStore` -- running the mock factory above -- before the engine has
// even reached the lines above it in source order. The factory itself has no ordering problem
// any more (the mock object is built entirely inside it, not closed over an outer `const`), but
// a plain `require()`, left exactly where it is written, keeps this line unaffected by Babel's
// import hoisting either way.
const { SecureTokenStore } = require('../../storage/SecureTokenStore');

/** No AsyncStorage.setItem call's value carries this literal token string, under any key. */
function assertNeverWrittenToAsyncStorage(value) {
  for (const [, written] of AsyncStorage.setItem.mock.calls) {
    expect(String(written)).not.toContain(value);
  }
}

beforeEach(() => {
  jest.clearAllMocks();
  ApiClient._accessToken = null;
  ApiClient._refreshToken = null;
  ApiClient._tokenExpiry = null;
  ApiClient._initialized = false;
  ApiClient._isRefreshing = false;
  ApiClient._refreshPromise = null;
  ApiClient._tokenListeners = new Set();
  ApiClient._tokenVersion = 0;
});

describe('setTokens (login / challenge step / social / register / a password change all land here)', () => {
  it('calls SecureTokenStore.setTokens with the new pair', async () => {
    await ApiClient.setTokens({ accessToken: 'secure-a1', refreshToken: 'secure-r1', expiresIn: 3600 });

    expect(SecureTokenStore.setTokens).toHaveBeenCalledWith(
      expect.objectContaining({ accessToken: 'secure-a1', refreshToken: 'secure-r1', expiresIn: 3600 }),
    );
  });

  it('never writes the access or refresh token value to AsyncStorage directly', async () => {
    await ApiClient.setTokens({ accessToken: 'secure-a2', refreshToken: 'secure-r2', expiresIn: 3600 });

    assertNeverWrittenToAsyncStorage('secure-a2');
    assertNeverWrittenToAsyncStorage('secure-r2');
  });
});

describe('a successful token refresh persists only through SecureTokenStore', () => {
  const jsonResponse = (status, body = {}) => ({
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    json: async () => body,
  });

  it('writes the refreshed pair via SecureTokenStore.setTokens, never to AsyncStorage', async () => {
    ApiClient._accessToken = 'old-access';
    ApiClient._refreshToken = 'old-refresh';
    global.fetch = jest.fn().mockResolvedValue(
      jsonResponse(200, { accessToken: 'refreshed-access', refreshToken: 'refreshed-refresh', expiresIn: 3600 }),
    );

    const result = await ApiClient.refreshAccessToken();

    expect(result).toBe(true);
    expect(SecureTokenStore.setTokens).toHaveBeenCalledWith(
      expect.objectContaining({ accessToken: 'refreshed-access', refreshToken: 'refreshed-refresh' }),
    );
    assertNeverWrittenToAsyncStorage('refreshed-access');
    assertNeverWrittenToAsyncStorage('refreshed-refresh');
  });
});

describe('clearTokens (logout) clears SecureTokenStore', () => {
  it('calls SecureTokenStore.clearTokens()', async () => {
    ApiClient._accessToken = 'to-clear-access';
    ApiClient._refreshToken = 'to-clear-refresh';

    await ApiClient.clearTokens();

    expect(SecureTokenStore.clearTokens).toHaveBeenCalled();
  });
});

describe('initialize() loads the session from SecureTokenStore, not AsyncStorage', () => {
  it('runs SecureTokenStore.migrate() before reading the access and refresh tokens', async () => {
    await ApiClient.initialize();

    expect(SecureTokenStore.migrate).toHaveBeenCalled();
    expect(SecureTokenStore.getAccessToken).toHaveBeenCalled();
    expect(SecureTokenStore.getRefreshToken).toHaveBeenCalled();

    const migrateOrder = SecureTokenStore.migrate.mock.invocationCallOrder[0];
    const readOrder = SecureTokenStore.getAccessToken.mock.invocationCallOrder[0];
    expect(migrateOrder).toBeLessThan(readOrder);
  });

  it(
    'a person already signed in under the old AsyncStorage scheme stays signed in: migrate() '
    + 'has already moved their pair into secure storage, with nothing left under the old keys',
    async () => {
      // The old @footprint/* keys are already gone (an earlier start's migrate() removed them);
      // the pair now lives only in secure storage. AsyncStorage.getItem's default mock (null)
      // stands in for "the old keys are empty".
      SecureTokenStore.getAccessToken.mockResolvedValueOnce('migrated-access');
      SecureTokenStore.getRefreshToken.mockResolvedValueOnce('migrated-refresh');

      await ApiClient.initialize();

      expect(ApiClient.isAuthenticated()).toBe(true);
      expect(ApiClient.getAccessToken()).toBe('migrated-access');
      expect(ApiClient._refreshToken).toBe('migrated-refresh');
    },
  );
});
