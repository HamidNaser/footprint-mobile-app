/**
 * WelcomeApi (074 T052, RED; getStatus's shape updated in a T062 fix round) — `GET
 * /api/v1/auth/welcome` and `POST /api/v1/auth/welcome/done` (contracts/api.md).
 *
 * Neither route's own contract line documents an error code or a 429/503 case (unlike the
 * second-step and downloads routes, which share a wrong-code counter and a key-setting check
 * these two have no part of), so this file does not fabricate ones — see SecondStepApi.test.js
 * and DownloadsApi.test.js for those. What is still worth pinning here is that a failure of any
 * kind is forwarded rather than swallowed into a default "nothing pending"/"done" result — a
 * welcome step silently skipped because a network blip read as success would leave step 3
 * (the family request) never made.
 *
 * `getStatus` is pinned to a raw `fetch` with a bearer token from `ApiClient.getAccessToken()` —
 * see `WelcomeApi.js`'s own file header for why (the same `ApiClient`/`NetworkMonitor`/`NetInfo`
 * trap `SecondStepApi.js`'s `getStatus` hit in 074 T058). `markDone` has no such mount-time call
 * site and stays on `ApiClient.post`, so its mock and assertions are unchanged.
 */

import { ApiClient } from '../ApiClient';
import { API_CONFIG } from '../../config/api.config';
import { getStatus, markDone } from '../WelcomeApi';

jest.mock('../ApiClient', () => ({
  ApiClient: { getAccessToken: jest.fn(), post: jest.fn() },
}));

const AUTH = `${API_CONFIG.AUTH_BASE_URL}${API_CONFIG.API_VERSION}/auth`;

/** A `fetch` reply: status and JSON body. */
const reply = (status, body = null) => Promise.resolve({
  status,
  ok: status >= 200 && status < 300,
  json: () => Promise.resolve(body),
});

beforeEach(() => {
  jest.clearAllMocks();
  ApiClient.getAccessToken.mockReturnValue('tok');
  global.fetch = jest.fn();
});

describe('getStatus', () => {
  it('GETs welcome with the bearer token and returns pending as it came', async () => {
    global.fetch.mockReturnValue(reply(200, { pending: true }));

    await expect(getStatus()).resolves.toEqual({ pending: true });

    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toBe(`${AUTH}/welcome`);
    expect(init.headers.Authorization).toBe('Bearer tok');
  });

  it('returns pending:false as-is, not treated as an absent value', async () => {
    global.fetch.mockReturnValue(reply(200, { pending: false }));

    await expect(getStatus()).resolves.toEqual({ pending: false });
  });

  it('forwards a failure rather than reporting nothing pending by default', async () => {
    global.fetch.mockReturnValue(reply(503, { message: 'down' }));

    await expect(getStatus()).rejects.toMatchObject({ status: 503 });
  });

  it('never touches ApiClient.get — this call must not route through ApiClient/NetworkMonitor', async () => {
    global.fetch.mockReturnValue(reply(200, { pending: false }));

    await getStatus();

    expect(ApiClient.get).toBeUndefined();
  });
});

describe('markDone', () => {
  it('POSTs welcome/done with no body needed, and resolves on 204', async () => {
    ApiClient.post.mockResolvedValue(null);

    await expect(markDone()).resolves.toBe(true);
    expect(ApiClient.post).toHaveBeenCalledWith(`${AUTH}/welcome/done`);
  });

  it('forwards a failure rather than reporting done when it is not', async () => {
    const err = Object.assign(new Error('down'), { status: 500 });
    ApiClient.post.mockRejectedValue(err);

    await expect(markDone()).rejects.toBe(err);
  });
});
