/**
 * Feature 042, question 042-Q1 item 4 (review fix): a request belongs to whoever was signed in
 * when it was made. If someone else's session takes over while it waits, it is not sent; and a
 * 401 is retried only as the same person, never re-sent under the new person's refreshed token.
 */
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
  removeItem: jest.fn(async () => {}),
}));
jest.mock('../../sync/NetworkMonitor', () => ({
  NetworkMonitor: { isOffline: () => false, initialize: jest.fn(async () => {}) },
}));

import { ApiClient, SESSION_CHANGED_CODE } from '../ApiClient';

const b64url = (o) => Buffer.from(JSON.stringify(o)).toString('base64')
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const tokenFor = (sub) => `${b64url({ alg: 'HS256' })}.${b64url({ sub })}.sig`;
const ok = (body = { ok: true }) => ({
  ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body),
});
const unauthorized = () => ({
  ok: false, status: 401, headers: { get: () => 'application/json' }, json: async () => ({}), text: async () => '{}',
});

beforeEach(() => {
  jest.restoreAllMocks();
  ApiClient._initialized = true;
  ApiClient._accessToken = tokenFor('user-a');
  ApiClient._refreshToken = 'refresh-a';
  ApiClient._tokenExpiry = null;
  ApiClient._isRefreshing = false;
});

it('is not sent when another person signs in while it waits', async () => {
  global.fetch = jest.fn(async () => ok());
  jest.spyOn(ApiClient, 'initialize').mockImplementation(async () => {
    ApiClient._accessToken = tokenFor('user-b');
  });

  await expect(ApiClient.get('https://hub.test/x')).rejects.toMatchObject({ code: SESSION_CHANGED_CODE });
  expect(global.fetch).not.toHaveBeenCalled();
});

it('is sent normally when the same person stays signed in', async () => {
  global.fetch = jest.fn(async () => ok({ v: 1 }));

  await expect(ApiClient.get('https://hub.test/x')).resolves.toEqual({ v: 1 });
  expect(global.fetch.mock.calls[0][1].headers.Authorization).toBe(`Bearer ${tokenFor('user-a')}`);
});

it("does not retry a 401 under someone else's refreshed session", async () => {
  global.fetch = jest.fn(async () => unauthorized());
  jest.spyOn(ApiClient, 'refreshAccessToken').mockImplementation(async () => {
    ApiClient._accessToken = tokenFor('user-b'); // B signed in while A's request was in flight
    return true;
  });

  await expect(ApiClient.post('https://hub.test/x', { mine: 'A' })).rejects.toMatchObject({ status: 401 });
  expect(global.fetch).toHaveBeenCalledTimes(1);
});

it('retries a 401 once after a refresh for the same person', async () => {
  global.fetch = jest.fn()
    .mockResolvedValueOnce(unauthorized())
    .mockResolvedValueOnce(ok({ v: 2 }));
  jest.spyOn(ApiClient, 'refreshAccessToken').mockImplementation(async () => {
    ApiClient._accessToken = `${tokenFor('user-a')}x`; // a new token, same person
    return true;
  });

  await expect(ApiClient.post('https://hub.test/x', {})).resolves.toEqual({ v: 2 });
  expect(global.fetch).toHaveBeenCalledTimes(2);
});

it('does not retry a 401 for a request sent with no sign-in at all', async () => {
  ApiClient._accessToken = null;
  global.fetch = jest.fn(async () => unauthorized());
  const refresh = jest.spyOn(ApiClient, 'refreshAccessToken').mockImplementation(async () => {
    ApiClient._accessToken = tokenFor('user-b');
    return true;
  });

  await expect(ApiClient.get('https://hub.test/x')).rejects.toMatchObject({ status: 401 });
  expect(refresh).not.toHaveBeenCalled();
  expect(global.fetch).toHaveBeenCalledTimes(1);
});

it("keeps the code SyncEngine matches on (SyncEngine uses the literal so its match never depends on this module's mock)", () => {
  expect(SESSION_CHANGED_CODE).toBe('SESSION_CHANGED');
});
