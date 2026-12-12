/**
 * Feature 042 (T030): a refresh the server refuses with 401 or 403 means the account is
 * gone or the session revoked. ApiClient publishes that so AuthContext can wipe the phone.
 * A 5xx or a network failure never does: the person stays signed in.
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
  ApiClient._accessToken = 'a';
  ApiClient._refreshToken = 'r';
  ApiClient._sessionRevokedListeners = new Set();
  ApiClient._isRefreshing = false;
});

const refuseWith = (status) => { global.fetch = jest.fn(async () => ({ ok: false, status })); };

describe('onSessionRevoked', () => {
  it.each([401, 403])('fires once when the refresh is refused with %s', async (status) => {
    refuseWith(status);
    const listener = jest.fn();
    ApiClient.onSessionRevoked(listener);

    expect(await ApiClient.refreshAccessToken()).toBe(false);

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it.each([500, 502, 503])('does not fire for a %s, and the tokens are kept', async (status) => {
    refuseWith(status);
    const listener = jest.fn();
    ApiClient.onSessionRevoked(listener);

    expect(await ApiClient.refreshAccessToken()).toBe(false);

    expect(listener).not.toHaveBeenCalled();
    expect(ApiClient._refreshToken).toBe('r');
  });

  it('does not fire when the network fails, and the tokens are kept', async () => {
    global.fetch = jest.fn(async () => { throw new TypeError('Network request failed'); });
    const listener = jest.fn();
    ApiClient.onSessionRevoked(listener);

    expect(await ApiClient.refreshAccessToken()).toBe(false);

    expect(listener).not.toHaveBeenCalled();
    expect(ApiClient._refreshToken).toBe('r');
  });

  it('does not fire when tokens are merely cleared (a normal logout)', async () => {
    const listener = jest.fn();
    ApiClient.onSessionRevoked(listener);
    await ApiClient.clearTokens();
    expect(listener).not.toHaveBeenCalled();
  });

  it('unsubscribes, and one failing listener does not stop the others', async () => {
    refuseWith(401);
    const good = jest.fn();
    ApiClient.onSessionRevoked(() => { throw new Error('boom'); });
    ApiClient.onSessionRevoked(good);
    const off = ApiClient.onSessionRevoked(jest.fn());
    off();
    await ApiClient.refreshAccessToken();
    expect(good).toHaveBeenCalledTimes(1);
  });
});

describe('getAccessToken (042 I-1)', () => {
  it('returns the live access token, and null once cleared', async () => {
    ApiClient._accessToken = 'live';
    expect(ApiClient.getAccessToken()).toBe('live');
    await ApiClient.clearTokens();
    expect(ApiClient.getAccessToken()).toBeNull();
  });
});
