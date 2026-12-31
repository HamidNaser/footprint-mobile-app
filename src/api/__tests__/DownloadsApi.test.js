/**
 * DownloadsApi (074 T052, RED) — the signed-in "download everything" routes on the Hub
 * (contracts/api.md: `/api/v1/downloads`). Pins the future `DownloadsApi.js` (next task) to
 * these calls and this error-forwarding behaviour. The module does not exist yet — every test
 * here is expected to fail with "Cannot find module".
 *
 * `requestDownload` goes around `ApiClient` with a raw `fetch`, same reasoning as
 * SecondStepApi.test.js: it is the one call here that can answer 429 `too_many_attempts` with a
 * `Retry-After` header (Auth's limiter, passed through "as-is" per the contract text), and
 * `ApiClient._handleResponse` never looks at response headers — only the parsed JSON body goes
 * into the `ApiError` it throws, so that header would be lost going through `ApiClient.post`.
 *
 * `getCurrent`/`getDownloadLink` have no such need and go through `ApiClient.get`, same
 * convention as every other simple Hub read (LifelineApi, SettingsApi, EventsApi) — including
 * the established "404 is not an error" idiom already used in `LifelineApi.readOrNullOn404`:
 * both routes document a 404 as their own "nothing to report" case (no current download; link
 * not ready/expired/not owned), so a 404 resolves to `null` rather than rejecting, while every
 * other status still throws.
 */

import { ApiClient } from '../ApiClient';
import { API_CONFIG } from '../../config/api.config';
import { requestDownload, getCurrent, getDownloadLink } from '../DownloadsApi';

jest.mock('../ApiClient', () => ({
  ApiClient: { get: jest.fn(), getAccessToken: jest.fn() },
}));

const HUB = `${API_CONFIG.HUB_BASE_URL}${API_CONFIG.API_VERSION}/downloads`;

/** A `fetch` Headers-like object, case-insensitive, over a plain object. */
const makeHeaders = (headers = {}) => ({
  get: (name) => {
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
    return key ? headers[key] : null;
  },
});

/** A raw-fetch reply: status, JSON body, and optional response headers. */
const reply = (status, body = null, headers = {}) => Promise.resolve({
  status,
  ok: status >= 200 && status < 300,
  headers: makeHeaders(headers),
  json: () => Promise.resolve(body),
});

/** An ApiClient-shaped rejection — the only thing getCurrent/getDownloadLink tell a 404 apart by. */
const apiError = (status, message = 'failed') => Object.assign(new Error(message), { status });

beforeEach(() => {
  jest.clearAllMocks();
  ApiClient.getAccessToken.mockReturnValue('tok');
  global.fetch = jest.fn();
});

describe('requestDownload', () => {
  const call = (password = 'pw') => requestDownload({ password });

  it('POSTs downloads with the password and the bearer token, and returns the 202 preparing state', async () => {
    global.fetch.mockReturnValue(reply(202, { id: 'dl-1', state: 'preparing' }));

    await expect(call('pw')).resolves.toEqual({ id: 'dl-1', state: 'preparing' });

    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toBe(HUB);
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer tok');
    expect(JSON.parse(init.body)).toEqual({ password: 'pw' });
  });

  it('forwards 403 wrong_password', async () => {
    global.fetch.mockReturnValue(reply(403, { reason: 'wrong_password' }));
    await expect(call()).rejects.toMatchObject({ status: 403, code: 'wrong_password' });
  });

  it('forwards 403 recent_sign_in_required for a no-password account with no recent sign-in', async () => {
    global.fetch.mockReturnValue(reply(403, { reason: 'recent_sign_in_required' }));
    await expect(call()).rejects.toMatchObject({ status: 403, code: 'recent_sign_in_required' });
  });

  it('forwards 409 download_in_progress together with the in-progress state, not just the code', async () => {
    global.fetch.mockReturnValue(reply(409, { reason: 'download_in_progress', state: 'ready' }));
    await expect(call()).rejects.toMatchObject({ status: 409, code: 'download_in_progress', data: { state: 'ready' } });
  });

  it('forwards 429 try_later — within 10 minutes of a failed download', async () => {
    global.fetch.mockReturnValue(reply(429, { reason: 'try_later' }));
    await expect(call()).rejects.toMatchObject({ status: 429, code: 'try_later' });
  });

  it('forwards 429 too_many_attempts with the Retry-After header passed through as-is', async () => {
    global.fetch.mockReturnValue(reply(429, { reason: 'too_many_attempts' }, { 'Retry-After': '45' }));
    await expect(call()).rejects.toMatchObject({ status: 429, code: 'too_many_attempts', retryAfter: '45' });
  });

  it('forwards a 503 when Auth is unreachable, rather than turning it into a 403', async () => {
    global.fetch.mockReturnValue(reply(503, {}));
    await expect(call()).rejects.toMatchObject({ status: 503 });
  });
});

describe('getCurrent', () => {
  it('GETs downloads/current and returns the state as it came', async () => {
    const current = { id: 'dl-1', state: 'ready', size: 12345, expiresAt: '2026-12-29T00:00:00Z' };
    ApiClient.get.mockResolvedValue(current);

    await expect(getCurrent()).resolves.toEqual(current);
    expect(ApiClient.get).toHaveBeenCalledWith(`${HUB}/current`);
  });

  it('passes a failed download through with its error field', async () => {
    const current = { id: 'dl-1', state: 'failed', error: 'storage_unavailable' };
    ApiClient.get.mockResolvedValue(current);

    await expect(getCurrent()).resolves.toEqual(current);
  });

  it('resolves to null when there is no current download (404) — not an error', async () => {
    ApiClient.get.mockRejectedValue(apiError(404));

    await expect(getCurrent()).resolves.toBeNull();
  });

  it('throws rather than hiding a real failure behind "no current download"', async () => {
    ApiClient.get.mockRejectedValue(apiError(500, 'offline'));

    await expect(getCurrent()).rejects.toThrow('offline');
  });
});

describe('getDownloadLink', () => {
  it('GETs downloads/{id}/link and returns the url and validMinutes', async () => {
    ApiClient.get.mockResolvedValue({ url: 'https://cdn.test/x.zip', validMinutes: 15 });

    await expect(getDownloadLink('dl-1')).resolves.toEqual({ url: 'https://cdn.test/x.zip', validMinutes: 15 });
    expect(ApiClient.get).toHaveBeenCalledWith(`${HUB}/dl-1/link`);
  });

  it('encodes the id in the route', async () => {
    ApiClient.get.mockResolvedValue({ url: 'https://cdn.test/x.zip', validMinutes: 15 });

    await getDownloadLink('a/b');

    expect(ApiClient.get).toHaveBeenCalledWith(`${HUB}/a%2Fb/link`);
  });

  it('resolves to null when the link is not ready, expired, or not owned by the caller (404)', async () => {
    ApiClient.get.mockRejectedValue(apiError(404));

    await expect(getDownloadLink('dl-1')).resolves.toBeNull();
  });

  it('throws rather than hiding a real failure behind "no link"', async () => {
    ApiClient.get.mockRejectedValue(apiError(500, 'offline'));

    await expect(getDownloadLink('dl-1')).rejects.toThrow('offline');
  });
});
