/**
 * @jest-environment jsdom
 */
/**
 * 076 T020 (FR-007, FR-008): on the phone version in a browser the sign-in survives a reload,
 * and is never read from a native-only store. Metro swaps SecureTokenStore for its .web.js file
 * on web; this suite maps it the same way, makes expo-secure-store throw if anything touches it,
 * backs AsyncStorage with localStorage as it is on web, and "reloads" by loading every module
 * again from scratch -- only the browser's storage carries over.
 */
const mockThrowNative = () => {
  throw new Error('a native-only store must not be used on web');
};
jest.mock('expo-secure-store', () => ({
  isAvailableAsync: jest.fn(mockThrowNative),
  getItemAsync: jest.fn(mockThrowNative),
  setItemAsync: jest.fn(mockThrowNative),
  deleteItemAsync: jest.fn(mockThrowNative),
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k) => global.localStorage.getItem(k)),
    setItem: jest.fn(async (k, v) => global.localStorage.setItem(k, v)),
    removeItem: jest.fn(async (k) => global.localStorage.removeItem(k)),
    getAllKeys: jest.fn(async () => Object.keys(global.localStorage)),
    multiRemove: jest.fn(async (ks) => ks.forEach((k) => global.localStorage.removeItem(k))),
  },
}));
jest.mock('../../storage/SecureTokenStore', () => jest.requireActual('../../storage/SecureTokenStore.web'));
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


const ACCESS = 'web-session-access-SECRET';
const REFRESH = 'web-session-refresh-SECRET';

const signInReply = () => ({
  ok: true,
  status: 200,
  text: async () => JSON.stringify({ user: { id: 'u1', email: 'a@b.com' }, accessToken: ACCESS, refreshToken: REFRESH }),
  json: async () => ({ user: { id: 'u1', email: 'a@b.com' }, accessToken: ACCESS, refreshToken: REFRESH }),
});

let act; // the renderer's act, from the most recent page load

// One page load: every module fresh, the browser's storage untouched.
async function openPage() {
  jest.resetModules();
  // React and the renderer are loaded again with everything else, so they share one copy.
  const React = require('react');
  const renderer_ = require('react-test-renderer');
  const { create } = renderer_;
  act = renderer_.act;
  const { AuthProvider, useAuth } = require('../AuthContext');
  global.fetch = jest.fn(async () => signInReply()); // after the loads: expo's own fetch is installed by them
  let auth;
  const Probe = () => { auth = useAuth(); return null; };
  let renderer;
  await act(async () => { renderer = create(React.createElement(AuthProvider, null, React.createElement(Probe))); });
  return { auth: () => auth, close: () => act(async () => renderer.unmount()) };
}

beforeEach(() => {
  window.localStorage.clear();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('AuthContext on web', () => {
  it('a sign-in kept in the browser storage survives a reload', async () => {
    const first = await openPage();
    expect(first.auth().isAuthenticated).toBe(false);
    await act(async () => { await first.auth().login('a@b.com', 'pw'); });
    expect(first.auth().isAuthenticated).toBe(true);
    await first.close();

    const second = await openPage(); // the reload
    expect(second.auth().isAuthenticated).toBe(true);
    expect(second.auth().user.email).toBe('a@b.com');
    expect(second.auth().isLoading).toBe(false);
    // the pair ApiClient is given after the reload is the one the browser kept
    const { ApiClient } = require('../../api/ApiClient');
    expect(ApiClient.setTokens).toHaveBeenCalledWith(expect.objectContaining({ accessToken: ACCESS }));
  });

  it('the profile blob in the browser storage never carries a token', async () => {
    const page = await openPage();
    await act(async () => { await page.auth().login('a@b.com', 'pw'); });
    expect(window.localStorage.getItem('@footprint_auth')).not.toContain('SECRET');
  });

  it('never reads or writes a native-only store', async () => {
    const page = await openPage();
    await act(async () => { await page.auth().login('a@b.com', 'pw'); });
    await page.close();
    await openPage();
    const SecureStore = require('expo-secure-store');
    for (const fn of Object.values(SecureStore)) expect(fn).not.toHaveBeenCalled();
  });

  it('log out clears the browser storage, so a reload is signed out', async () => {
    const page = await openPage();
    await act(async () => { await page.auth().login('a@b.com', 'pw'); });
    await act(async () => { await page.auth().logout(); });
    expect(window.localStorage.getItem('footprint_access_token')).toBeNull();
    await page.close();
    const reloaded = await openPage();
    expect(reloaded.auth().isAuthenticated).toBe(false);
  });

  it('never logs a token', async () => {
    const page = await openPage();
    await act(async () => { await page.auth().login('a@b.com', 'pw'); });
    await page.close();
    await openPage();
    for (const m of ['log', 'warn', 'error']) {
      expect(JSON.stringify(console[m].mock.calls)).not.toMatch(/SECRET/);
    }
  });
});
