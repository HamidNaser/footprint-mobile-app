/**
 * SecondStepApi (074 T052, RED) — the signed-in two-step settings routes (contracts/api.md):
 * read status, turn it on (setup+enable), refresh the spare codes, turn it off. Pins the future
 * `SecondStepApi.js` (next task) to these calls, bodies and error-forwarding behaviour. The
 * module does not exist yet — every test here is expected to fail with "Cannot find module".
 *
 * `getStatus`/`setup`/`enable`/`refreshSpareCodes`/`disable` all go around `ApiClient` with a raw
 * `fetch`. `setup`/`enable`/`refreshSpareCodes`/`disable` do it deliberately for their own
 * reason: `ApiClient._handleResponse` (ApiClient.js) only ever reads the parsed JSON body into
 * the `ApiError` it throws and never looks at response headers, so a call that must forward the
 * `Retry-After` header on a 429 cannot use `ApiClient.post` and still see it. Confirmed against
 * the backend (`SecondStepController.cs`'s shared `MapError`): `Retry-After` is header-only — an
 * integer-seconds string — and is never duplicated in the JSON body, on any of these four routes.
 *
 * `getStatus` moved off `ApiClient.get` in 074 T058, after it was wired into `SettingsScreen.js`
 * and crashed eight pre-existing suites that never mock `ApiClient`/`NetInfo`
 * (`ApiClient.request()`'s `initialize()` touches `NetworkMonitor` -> a real `NetInfo` call) —
 * see `SecondStepApi.js`'s own file header for the full account, and
 * `MemoryQuestionsService.js`'s for the identical earlier incident this one repeats.
 *
 * The bearer token for all five is read from `ApiClient.getAccessToken()`, the one live copy
 * (see AccountApi.js for the same convention). None of the five pre-emptively refresh an
 * expired token or retry on 401 — that is session bookkeeping, orthogonal to this task, which is
 * only "call the right route and forward whatever comes back".
 *
 * A 204 (disable's success case) carries no body — `response.json()` is never assumed to work
 * on it.
 */

import { ApiClient } from '../ApiClient';
import { API_CONFIG } from '../../config/api.config';
import { getStatus, setup, enable, refreshSpareCodes, disable } from '../SecondStepApi';

jest.mock('../ApiClient', () => ({
  ApiClient: { getAccessToken: jest.fn() },
}));

const AUTH = `${API_CONFIG.AUTH_BASE_URL}${API_CONFIG.API_VERSION}/auth`;

/** A `fetch` Headers-like object, case-insensitive, over a plain object. */
const makeHeaders = (headers = {}) => ({
  get: (name) => {
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
    return key ? headers[key] : null;
  },
});

/** A raw-fetch reply: status, JSON body (or none for 204), and optional response headers. */
const reply = (status, body = null, headers = {}) => Promise.resolve({
  status,
  ok: status >= 200 && status < 300,
  headers: makeHeaders(headers),
  json: () => Promise.resolve(body),
});

beforeEach(() => {
  jest.clearAllMocks();
  ApiClient.getAccessToken.mockReturnValue('tok');
  global.fetch = jest.fn();
});

describe('getStatus', () => {
  it('GETs second-step with the bearer token and hands back enabled/sparesLeft/hasPassword as they came', async () => {
    global.fetch.mockReturnValue(reply(200, { enabled: true, sparesLeft: 4, hasPassword: true }));

    await expect(getStatus()).resolves.toEqual({ enabled: true, sparesLeft: 4, hasPassword: true });

    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toBe(`${AUTH}/second-step`);
    expect(init.headers.Authorization).toBe('Bearer tok');
  });

  it('answers enabled:false for an account with no two-step, rather than treating it as a failure', async () => {
    global.fetch.mockReturnValue(reply(200, { enabled: false, sparesLeft: 0, hasPassword: true }));

    await expect(getStatus()).resolves.toEqual({ enabled: false, sparesLeft: 0, hasPassword: true });
  });

  it('forwards a failure rather than swallowing it into a default status', async () => {
    global.fetch.mockReturnValue(reply(503, { message: 'down' }));

    await expect(getStatus()).rejects.toMatchObject({ status: 503 });
  });
});

describe('setup', () => {
  const call = (password = 'pw') => setup({ password });

  it('POSTs second-step/setup with the password and the bearer token, and returns the secret and otpauthUrl', async () => {
    global.fetch.mockReturnValue(reply(200, { secret: 'ABCD1234', otpauthUrl: 'otpauth://totp/x' }));

    await expect(call('pw')).resolves.toEqual({ secret: 'ABCD1234', otpauthUrl: 'otpauth://totp/x' });

    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toBe(`${AUTH}/second-step/setup`);
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer tok');
    expect(JSON.parse(init.body)).toEqual({ password: 'pw' });
  });

  it('forwards 409 already_on — setup replaces any pending secret, but never a live one', async () => {
    global.fetch.mockReturnValue(reply(409, { code: 'already_on' }));
    await expect(call()).rejects.toMatchObject({ status: 409, code: 'already_on' });
  });

  it('forwards 403 wrong_password', async () => {
    global.fetch.mockReturnValue(reply(403, { code: 'wrong_password' }));
    await expect(call()).rejects.toMatchObject({ status: 403, code: 'wrong_password' });
  });

  it('forwards 409 no_password', async () => {
    global.fetch.mockReturnValue(reply(409, { code: 'no_password' }));
    await expect(call()).rejects.toMatchObject({ status: 409, code: 'no_password' });
  });

  it('forwards 503 second_step_unavailable when the key setting is missing', async () => {
    global.fetch.mockReturnValue(reply(503, { code: 'second_step_unavailable' }));
    await expect(call()).rejects.toMatchObject({ status: 503, code: 'second_step_unavailable' });
  });

  it('forwards a 429 too_many_attempts together with the Retry-After header, not just the status', async () => {
    global.fetch.mockReturnValue(reply(429, { code: 'too_many_attempts' }, { 'Retry-After': '900' }));
    await expect(call()).rejects.toMatchObject({ status: 429, code: 'too_many_attempts', retryAfter: '900' });
  });
});

describe('enable', () => {
  const call = (body = { password: 'pw', code: '123456' }) => enable(body);

  it('POSTs second-step/enable with the password and code, and returns the ten spare codes', async () => {
    const spareCodes = Array.from({ length: 10 }, (_, i) => `code-${i}`);
    global.fetch.mockReturnValue(reply(200, { spareCodes }));

    await expect(call()).resolves.toEqual({ spareCodes });

    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toBe(`${AUTH}/second-step/enable`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ password: 'pw', code: '123456' });
  });

  it('forwards 400 invalid_code', async () => {
    global.fetch.mockReturnValue(reply(400, { code: 'invalid_code' }));
    await expect(call()).rejects.toMatchObject({ status: 400, code: 'invalid_code' });
  });

  it('forwards 403 wrong_password', async () => {
    global.fetch.mockReturnValue(reply(403, { code: 'wrong_password' }));
    await expect(call()).rejects.toMatchObject({ status: 403, code: 'wrong_password' });
  });

  it('forwards 409 no_password', async () => {
    global.fetch.mockReturnValue(reply(409, { code: 'no_password' }));
    await expect(call()).rejects.toMatchObject({ status: 409, code: 'no_password' });
  });

  it('forwards 409 no_pending_setup', async () => {
    global.fetch.mockReturnValue(reply(409, { code: 'no_pending_setup' }));
    await expect(call()).rejects.toMatchObject({ status: 409, code: 'no_pending_setup' });
  });

  it('forwards 503 second_step_unavailable', async () => {
    global.fetch.mockReturnValue(reply(503, { code: 'second_step_unavailable' }));
    await expect(call()).rejects.toMatchObject({ status: 503, code: 'second_step_unavailable' });
  });

  it('forwards a 429 too_many_attempts with Retry-After — the shared wrong-code counter', async () => {
    global.fetch.mockReturnValue(reply(429, { code: 'too_many_attempts' }, { 'Retry-After': '300' }));
    await expect(call()).rejects.toMatchObject({ status: 429, code: 'too_many_attempts', retryAfter: '300' });
  });
});

describe('refreshSpareCodes', () => {
  it('POSTs second-step/spare-codes with a code, and returns the replacement ten', async () => {
    const spareCodes = Array.from({ length: 10 }, (_, i) => `new-${i}`);
    global.fetch.mockReturnValue(reply(200, { spareCodes }));

    await expect(refreshSpareCodes({ password: 'pw', code: '654321' })).resolves.toEqual({ spareCodes });

    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toBe(`${AUTH}/second-step/spare-codes`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ password: 'pw', code: '654321' });
  });

  it('also accepts a spareCode in place of a code, and sends it unchanged', async () => {
    global.fetch.mockReturnValue(reply(200, { spareCodes: [] }));

    await refreshSpareCodes({ password: 'pw', spareCode: 'abcd-1234' });

    expect(JSON.parse(global.fetch.mock.calls[0][1].body)).toEqual({ password: 'pw', spareCode: 'abcd-1234' });
  });

  it('forwards 400 invalid_code', async () => {
    global.fetch.mockReturnValue(reply(400, { code: 'invalid_code' }));
    await expect(refreshSpareCodes({ password: 'pw', code: 'x' })).rejects.toMatchObject({ status: 400, code: 'invalid_code' });
  });

  it('forwards 403 wrong_password', async () => {
    global.fetch.mockReturnValue(reply(403, { code: 'wrong_password' }));
    await expect(refreshSpareCodes({ password: 'pw', code: 'x' })).rejects.toMatchObject({ status: 403, code: 'wrong_password' });
  });

  it('forwards 409 no_password', async () => {
    global.fetch.mockReturnValue(reply(409, { code: 'no_password' }));
    await expect(refreshSpareCodes({ password: 'pw', code: 'x' })).rejects.toMatchObject({ status: 409, code: 'no_password' });
  });

  it('forwards 409 not_on', async () => {
    global.fetch.mockReturnValue(reply(409, { code: 'not_on' }));
    await expect(refreshSpareCodes({ password: 'pw', code: 'x' })).rejects.toMatchObject({ status: 409, code: 'not_on' });
  });

  it('forwards 503 second_step_unavailable', async () => {
    global.fetch.mockReturnValue(reply(503, { code: 'second_step_unavailable' }));
    await expect(refreshSpareCodes({ password: 'pw', code: 'x' })).rejects.toMatchObject({ status: 503, code: 'second_step_unavailable' });
  });

  it('forwards a 429 too_many_attempts with Retry-After', async () => {
    global.fetch.mockReturnValue(reply(429, { code: 'too_many_attempts' }, { 'Retry-After': '120' }));
    await expect(refreshSpareCodes({ password: 'pw', code: 'x' })).rejects.toMatchObject({ status: 429, code: 'too_many_attempts', retryAfter: '120' });
  });
});

describe('disable', () => {
  it('POSTs second-step/disable with a code, and resolves on 204 with nothing to read', async () => {
    global.fetch.mockReturnValue(reply(204));

    await expect(disable({ password: 'pw', code: '111111' })).resolves.toBe(true);

    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toBe(`${AUTH}/second-step/disable`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ password: 'pw', code: '111111' });
  });

  it('also accepts a spareCode in place of a code', async () => {
    global.fetch.mockReturnValue(reply(204));

    await disable({ password: 'pw', spareCode: 'ef12-3456' });

    expect(JSON.parse(global.fetch.mock.calls[0][1].body)).toEqual({ password: 'pw', spareCode: 'ef12-3456' });
  });

  it('forwards 400 invalid_code', async () => {
    global.fetch.mockReturnValue(reply(400, { code: 'invalid_code' }));
    await expect(disable({ password: 'pw', code: 'x' })).rejects.toMatchObject({ status: 400, code: 'invalid_code' });
  });

  it('forwards 403 wrong_password', async () => {
    global.fetch.mockReturnValue(reply(403, { code: 'wrong_password' }));
    await expect(disable({ password: 'pw', code: 'x' })).rejects.toMatchObject({ status: 403, code: 'wrong_password' });
  });

  it('forwards 409 no_password', async () => {
    global.fetch.mockReturnValue(reply(409, { code: 'no_password' }));
    await expect(disable({ password: 'pw', code: 'x' })).rejects.toMatchObject({ status: 409, code: 'no_password' });
  });

  it('forwards 409 not_on', async () => {
    global.fetch.mockReturnValue(reply(409, { code: 'not_on' }));
    await expect(disable({ password: 'pw', code: 'x' })).rejects.toMatchObject({ status: 409, code: 'not_on' });
  });

  it('forwards 503 second_step_unavailable', async () => {
    global.fetch.mockReturnValue(reply(503, { code: 'second_step_unavailable' }));
    await expect(disable({ password: 'pw', code: 'x' })).rejects.toMatchObject({ status: 503, code: 'second_step_unavailable' });
  });

  it('forwards a 429 too_many_attempts with Retry-After', async () => {
    global.fetch.mockReturnValue(reply(429, { code: 'too_many_attempts' }, { 'Retry-After': '600' }));
    await expect(disable({ password: 'pw', code: 'x' })).rejects.toMatchObject({ status: 429, code: 'too_many_attempts', retryAfter: '600' });
  });
});
