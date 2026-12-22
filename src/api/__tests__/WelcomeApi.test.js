/**
 * WelcomeApi (074 T052, RED) — `GET /api/v1/auth/welcome` and `POST /api/v1/auth/welcome/done`
 * (contracts/api.md). Pins the future `WelcomeApi.js` (next task) to these two calls. The module
 * does not exist yet — every test here is expected to fail with "Cannot find module".
 *
 * Neither route's own contract line documents an error code or a 429/503 case (unlike the
 * second-step and downloads routes, which share a wrong-code counter and a key-setting check
 * these two have no part of), so this file does not fabricate ones — see SecondStepApi.test.js
 * and DownloadsApi.test.js for those. What is still worth pinning here is that a failure of any
 * kind is forwarded rather than swallowed into a default "nothing pending"/"done" result — a
 * welcome step silently skipped because a network blip read as success would leave step 3
 * (the family request) never made.
 *
 * Both go through `ApiClient.get`/`ApiClient.post`, the same as every other simple Hub/Auth read
 * or write in this app (SettingsApi, EventsApi) — neither needs response-header access, so there
 * is no reason to go around it the way the other two files in this task do.
 */

import { ApiClient } from '../ApiClient';
import { API_CONFIG } from '../../config/api.config';
import { getStatus, markDone } from '../WelcomeApi';

jest.mock('../ApiClient', () => ({
  ApiClient: { get: jest.fn(), post: jest.fn() },
}));

const AUTH = `${API_CONFIG.AUTH_BASE_URL}${API_CONFIG.API_VERSION}/auth`;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('getStatus', () => {
  it('GETs welcome and returns pending as it came', async () => {
    ApiClient.get.mockResolvedValue({ pending: true });

    await expect(getStatus()).resolves.toEqual({ pending: true });
    expect(ApiClient.get).toHaveBeenCalledWith(`${AUTH}/welcome`);
  });

  it('returns pending:false as-is, not treated as an absent value', async () => {
    ApiClient.get.mockResolvedValue({ pending: false });

    await expect(getStatus()).resolves.toEqual({ pending: false });
  });

  it('forwards a failure rather than reporting nothing pending by default', async () => {
    const err = Object.assign(new Error('down'), { status: 503 });
    ApiClient.get.mockRejectedValue(err);

    await expect(getStatus()).rejects.toBe(err);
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
