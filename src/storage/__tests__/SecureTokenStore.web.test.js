/**
 * @jest-environment jsdom
 */
/**
 * 076 T020a (FR-007, FR-014): on the phone version in a browser there is no expo-secure-store,
 * so `SecureTokenStore.web.js` keeps the sign-in in the browser's own storage (localStorage),
 * under the same keys and API as the native module. A sign-in survives a reload; log out and
 * AccountWipe clear it; the native module still uses only secure storage. A token is never
 * logged or shown.
 */
const mockSecure = {
  isAvailableAsync: jest.fn(async () => false),
  getItemAsync: jest.fn(async () => {
    throw new Error('expo-secure-store must not be used on web');
  }),
  setItemAsync: jest.fn(async () => {
    throw new Error('expo-secure-store must not be used on web');
  }),
  deleteItemAsync: jest.fn(async () => {
    throw new Error('expo-secure-store must not be used on web');
  }),
};
jest.mock('expo-secure-store', () => mockSecure);
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
  removeItem: jest.fn(async () => {}),
  getAllKeys: jest.fn(async () => []),
  multiRemove: jest.fn(async () => {}),
}));

const ACCESS = 'web-access-token-SECRET-1';
const REFRESH = 'web-refresh-token-SECRET-2';

// A fresh module instance, as after a page reload: nothing survives but the browser's storage.
const freshWeb = () => {
  let mod;
  jest.isolateModules(() => {
    mod = require('../SecureTokenStore.web');
  });
  return mod;
};

const everythingStored = () => {
  const out = [];
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const k = window.localStorage.key(i);
    out.push(`${k}=${window.localStorage.getItem(k)}`);
  }
  return out.join('\n');
};

describe('SecureTokenStore.web', () => {
  beforeEach(() => {
    window.localStorage.clear();
    jest.clearAllMocks();
  });

  it('keeps the pair in the browser storage and reads it back', async () => {
    const { SecureTokenStore, SECURE_KEYS } = freshWeb();
    await SecureTokenStore.setTokens({ accessToken: ACCESS, refreshToken: REFRESH, expiresIn: 900 });
    expect(window.localStorage.getItem(SECURE_KEYS.ACCESS_TOKEN)).toBe(ACCESS);
    expect(window.localStorage.getItem(SECURE_KEYS.REFRESH_TOKEN)).toBe(REFRESH);
    expect(Number(window.localStorage.getItem(SECURE_KEYS.TOKEN_EXPIRY))).toBeGreaterThan(Date.now());
    expect(await SecureTokenStore.getAccessToken()).toBe(ACCESS);
    expect(await SecureTokenStore.getRefreshToken()).toBe(REFRESH);
    expect(SecureTokenStore.isMemoryOnly()).toBe(false);
  });

  it('a sign-in survives a reload', async () => {
    await freshWeb().SecureTokenStore.setTokens({ accessToken: ACCESS, refreshToken: REFRESH, expiresIn: 900 });
    const reloaded = freshWeb().SecureTokenStore; // new module instance, empty memory
    await reloaded.migrate();
    expect(await reloaded.getAccessToken()).toBe(ACCESS);
    expect(await reloaded.getRefreshToken()).toBe(REFRESH);
  });

  it('is signed out when nothing is stored', async () => {
    const store = freshWeb().SecureTokenStore;
    await store.migrate();
    expect(await store.getAccessToken()).toBeNull();
    expect(await store.getRefreshToken()).toBeNull();
  });

  it('log out clears it, also after a reload', async () => {
    await freshWeb().SecureTokenStore.setTokens({ accessToken: ACCESS, refreshToken: REFRESH, expiresIn: 900 });
    const store = freshWeb().SecureTokenStore;
    await store.clearTokens();
    expect(window.localStorage.length).toBe(0);
    expect(await store.getAccessToken()).toBeNull();
    expect(await freshWeb().SecureTokenStore.getRefreshToken()).toBeNull();
  });

  it('leaves a stored refresh token alone when a write has none, like the native store', async () => {
    const { SecureTokenStore } = freshWeb();
    await SecureTokenStore.setTokens({ accessToken: ACCESS, refreshToken: REFRESH, expiresIn: 900 });
    await SecureTokenStore.setTokens({ accessToken: 'next-access', refreshToken: undefined, expiresIn: 900 });
    expect(await SecureTokenStore.getAccessToken()).toBe('next-access');
    expect(await SecureTokenStore.getRefreshToken()).toBe(REFRESH);
  });

  it('never touches expo-secure-store', async () => {
    const { SecureTokenStore } = freshWeb();
    await SecureTokenStore.migrate();
    await SecureTokenStore.setTokens({ accessToken: ACCESS, refreshToken: REFRESH, expiresIn: 900 });
    await SecureTokenStore.getAccessToken();
    await SecureTokenStore.clearTokens();
    expect(mockSecure.isAvailableAsync).not.toHaveBeenCalled();
    expect(mockSecure.getItemAsync).not.toHaveBeenCalled();
    expect(mockSecure.setItemAsync).not.toHaveBeenCalled();
    expect(mockSecure.deleteItemAsync).not.toHaveBeenCalled();
  });

  it('never logs or shows a token', async () => {
    const spies = ['log', 'warn', 'error', 'info', 'debug'].map((m) => jest.spyOn(console, m).mockImplementation(() => {}));
    const { SecureTokenStore } = freshWeb();
    await SecureTokenStore.migrate();
    await SecureTokenStore.setTokens({ accessToken: ACCESS, refreshToken: REFRESH, expiresIn: 900 });
    await SecureTokenStore.getAccessToken();
    await SecureTokenStore.clearTokens();
    for (const s of spies) {
      expect(JSON.stringify(s.mock.calls)).not.toMatch(/SECRET/);
      s.mockRestore();
    }
  });

  it('a failed write drops the old stored token, so the fresh one is read (full but readable storage)', async () => {
    const { SecureTokenStore, SECURE_KEYS } = freshWeb();
    await SecureTokenStore.setTokens({ accessToken: 'old-access', refreshToken: 'old-refresh', expiresIn: 900 });
    const spy = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    await SecureTokenStore.setTokens({ accessToken: ACCESS, refreshToken: REFRESH, expiresIn: 900 });
    spy.mockRestore();
    expect(window.localStorage.getItem(SECURE_KEYS.ACCESS_TOKEN)).toBeNull();
    expect(await SecureTokenStore.getAccessToken()).toBe(ACCESS);
    expect(await SecureTokenStore.getRefreshToken()).toBe(REFRESH);
  });

  it('migrate clears tokens left under the older web keys, and exports MIGRATION_KEYS', async () => {
    const mod = freshWeb();
    expect(mod.MIGRATION_KEYS).toEqual(expect.objectContaining({ DONE: expect.any(String) }));
    for (const k of ['@footprint/access_token', '@footprint/refresh_token', '@footprint/token_expiry']) {
      window.localStorage.setItem(k, 'legacy-SECRET');
    }
    await mod.SecureTokenStore.migrate();
    expect(window.localStorage.length).toBe(0);
  });

  describe('when the browser refuses its storage (private mode, full)', () => {
    afterEach(() => jest.restoreAllMocks());

    it('keeps the pair in memory for this page only, and says so', async () => {
      jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('QuotaExceededError');
      });
      jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('SecurityError');
      });
      const { SecureTokenStore } = freshWeb();
      await SecureTokenStore.setTokens({ accessToken: ACCESS, refreshToken: REFRESH, expiresIn: 900 });
      expect(await SecureTokenStore.getAccessToken()).toBe(ACCESS);
      expect(await SecureTokenStore.getRefreshToken()).toBe(REFRESH);
      expect(SecureTokenStore.isMemoryOnly()).toBe(true);
    });
  });
});

describe('AccountWipe on web', () => {
  it('clears the sign-in from the browser storage', async () => {
    jest.resetModules();
    jest.doMock('../SecureTokenStore', () => require('../SecureTokenStore.web'));
    jest.doMock('../../sync/SyncBootstrap', () => ({ teardownLocalData: jest.fn(async () => {}) }));
    jest.doMock('../../services/FileService', () => ({
      __esModule: true,
      default: { clearAllMedia: jest.fn(async () => {}), clearCache: jest.fn(async () => {}) },
    }));
    jest.doMock('../../services/SettingsService', () => ({
      __esModule: true,
      default: { clearSettings: jest.fn(async () => {}) },
    }));
    jest.doMock('../../services/CaptureDraftStore', () => ({
      __esModule: true,
      default: { clearAllDrafts: jest.fn(async () => {}) },
    }));
    jest.doMock('expo-file-system/legacy', () => ({ documentDirectory: null }));
    const { SecureTokenStore } = require('../SecureTokenStore');
    const { wipeLocalAccount } = require('../../services/AccountWipe');

    await SecureTokenStore.setTokens({ accessToken: ACCESS, refreshToken: REFRESH, expiresIn: 900 });
    expect(everythingStored()).toContain(ACCESS);
    const result = await wipeLocalAccount({ logout: jest.fn(async () => {}) });
    expect(result.complete).toBe(true);
    expect(everythingStored()).not.toContain('SECRET');
    expect(await SecureTokenStore.getAccessToken()).toBeNull();
  });
});

describe('the native store still uses only secure storage', () => {
  it('writes tokens to expo-secure-store and never to the browser storage', async () => {
    jest.dontMock('../SecureTokenStore'); // the AccountWipe case above mapped it to the web file
    window.localStorage.clear();
    mockSecure.isAvailableAsync.mockResolvedValue(true);
    mockSecure.setItemAsync.mockResolvedValue(undefined);
    const setSpy = jest.spyOn(Storage.prototype, 'setItem');
    let native;
    jest.isolateModules(() => {
      native = require('../SecureTokenStore');
    });
    await native.SecureTokenStore.setTokens({ accessToken: ACCESS, refreshToken: REFRESH, expiresIn: 900 });
    expect(mockSecure.setItemAsync).toHaveBeenCalledWith(native.SECURE_KEYS.ACCESS_TOKEN, ACCESS);
    expect(setSpy).not.toHaveBeenCalled();
    expect(everythingStored()).not.toContain('SECRET');
    setSpy.mockRestore();
  });
});
