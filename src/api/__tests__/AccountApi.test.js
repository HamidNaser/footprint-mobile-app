import { requestAccountDeletion, getDeletionProofOptions, AccountDeletionResult } from '../AccountApi';

jest.mock('../../config/api.config', () => ({
  API_CONFIG: { AUTH_BASE_URL: 'https://auth.test' },
}));

// ApiClient is the one holder of the live token and the only refresher (I-1). By default it
// holds nothing and the token is not expired, so the caller's token is used as before.
const mockApiClient = {
  token: null,
  isTokenExpired: jest.fn(() => false),
  refreshAccessToken: jest.fn(async () => false),
  getAccessToken: jest.fn(() => mockApiClient.token),
};
jest.mock('../ApiClient', () => ({ get ApiClient() { return mockApiClient; } }));

beforeEach(() => {
  mockApiClient.token = null;
  mockApiClient.isTokenExpired.mockReset().mockReturnValue(false);
  mockApiClient.refreshAccessToken.mockReset().mockResolvedValue(false);
  mockApiClient.getAccessToken.mockClear();
});

const refreshTo = (token) => async () => { mockApiClient.token = token; return true; };
const bearer = (i) => global.fetch.mock.calls[i][1].headers.Authorization;

const reply = (status, body) =>
  Promise.resolve({ status, ok: status >= 200 && status < 300, json: () => Promise.resolve(body) });

describe('AccountApi.requestAccountDeletion', () => {
  beforeEach(() => { global.fetch = jest.fn(); });

  it('POSTs to api/v1/Auth/account-deletion with the bearer token and a password proof', async () => {
    global.fetch.mockReturnValue(reply(202, { status: 'pending', dueAt: '2026-12-27T10:00:00Z', dueDateLocal: '27 December 2026' }));
    const r = await requestAccountDeletion({ accessToken: 'tok', timeZone: 'Europe/London', proof: { password: 'pw' } });
    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toBe('https://auth.test/api/v1/Auth/account-deletion');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer tok');
    expect(JSON.parse(init.body)).toEqual({ confirmation: 'DELETE', timeZone: 'Europe/London', password: 'pw' });
    expect(r).toEqual({ ok: true, result: AccountDeletionResult.PENDING, dueAt: '2026-12-27T10:00:00Z', dueDateLocal: '27 December 2026' });
  });

  it('sends a provider proof', async () => {
    global.fetch.mockReturnValue(reply(200, { status: 'pending', dueAt: 'x', dueDateLocal: 'y' }));
    const r = await requestAccountDeletion({ accessToken: 't', timeZone: 'UTC', proof: { provider: 'google', providerToken: 'g' } });
    expect(JSON.parse(global.fetch.mock.calls[0][1].body)).toEqual({ confirmation: 'DELETE', timeZone: 'UTC', provider: 'google', providerToken: 'g' });
    expect(r.ok).toBe(true);
    expect(r.dueDateLocal).toBe('y');
  });

  it.each([
    [400, 'ConfirmationMismatch', AccountDeletionResult.CONFIRMATION_MISMATCH],
    [400, 'ProofMissing', AccountDeletionResult.PROOF_MISSING],
    [400, 'ProofAmbiguous', AccountDeletionResult.PROOF_AMBIGUOUS],
    [401, 'ProofFailed', AccountDeletionResult.PROOF_FAILED],
    [503, 'HideFailed', AccountDeletionResult.HIDE_FAILED],
  ])('maps %s %s', async (status, code, expected) => {
    global.fetch.mockReturnValue(reply(status, { code }));
    expect(await requestAccountDeletion({ accessToken: 't', timeZone: 'UTC', proof: { password: 'p' } })).toEqual({ ok: false, result: expected });
  });

  it('maps the error code from an errorCode or error field too', async () => {
    global.fetch.mockReturnValue(reply(401, { errorCode: 'ProofFailed' }));
    expect((await requestAccountDeletion({ accessToken: 't', timeZone: 'UTC', proof: { password: 'p' } })).result).toBe(AccountDeletionResult.PROOF_FAILED);
  });

  it('maps a thrown fetch to a network result', async () => {
    global.fetch.mockRejectedValue(new TypeError('Network request failed'));
    expect(await requestAccountDeletion({ accessToken: 't', timeZone: 'UTC', proof: { password: 'p' } })).toEqual({ ok: false, result: AccountDeletionResult.NETWORK });
  });

  it('maps an unrecognised failure to unknown', async () => {
    global.fetch.mockReturnValue(reply(500, {}));
    expect((await requestAccountDeletion({ accessToken: 't', timeZone: 'UTC', proof: { password: 'p' } })).result).toBe(AccountDeletionResult.UNKNOWN);
  });

  describe('session (I-1)', () => {
    const args = { accessToken: 'stale', timeZone: 'UTC', proof: { password: 'p' } };

    it('refreshes an expired token before sending, and sends the fresh one', async () => {
      mockApiClient.token = 'stale';
      mockApiClient.isTokenExpired.mockReturnValue(true);
      mockApiClient.refreshAccessToken.mockImplementation(refreshTo('fresh'));
      global.fetch.mockReturnValue(reply(202, { dueAt: 'a', dueDateLocal: 'b' }));
      const r = await requestAccountDeletion(args);
      expect(mockApiClient.refreshAccessToken).toHaveBeenCalledTimes(1);
      expect(bearer(0)).toBe('Bearer fresh');
      expect(r.ok).toBe(true);
    });

    it('prefers the token ApiClient holds over the one passed in', async () => {
      mockApiClient.token = 'live';
      global.fetch.mockReturnValue(reply(202, {}));
      await requestAccountDeletion(args);
      expect(bearer(0)).toBe('Bearer live');
    });

    it('a 401 without ProofFailed is a session problem: refresh once and retry', async () => {
      mockApiClient.refreshAccessToken.mockImplementation(refreshTo('fresh'));
      global.fetch
        .mockReturnValueOnce(reply(401, null))
        .mockReturnValueOnce(reply(202, { dueAt: 'a', dueDateLocal: '27 December 2026' }));
      const r = await requestAccountDeletion(args);
      expect(global.fetch).toHaveBeenCalledTimes(2);
      expect(bearer(1)).toBe('Bearer fresh');
      expect(JSON.parse(global.fetch.mock.calls[1][1].body)).toEqual({ confirmation: 'DELETE', timeZone: 'UTC', password: 'p' });
      expect(r).toEqual({ ok: true, result: AccountDeletionResult.PENDING, dueAt: 'a', dueDateLocal: '27 December 2026' });
    });

    it('a 401 ProofFailed is never retried and is never a session problem', async () => {
      global.fetch.mockReturnValue(reply(401, { code: 'ProofFailed' }));
      const r = await requestAccountDeletion(args);
      expect(mockApiClient.refreshAccessToken).not.toHaveBeenCalled();
      expect(global.fetch).toHaveBeenCalledTimes(1);
      expect(r.result).toBe(AccountDeletionResult.PROOF_FAILED);
    });

    it('a refused refresh after a 401 is not ProofFailed and is not retried', async () => {
      global.fetch.mockReturnValue(reply(401, null));
      const r = await requestAccountDeletion(args);
      expect(mockApiClient.refreshAccessToken).toHaveBeenCalledTimes(1);
      expect(global.fetch).toHaveBeenCalledTimes(1);
      expect(r).toEqual({ ok: false, result: AccountDeletionResult.UNKNOWN });
    });

    it('retries only once', async () => {
      mockApiClient.refreshAccessToken.mockImplementation(refreshTo('fresh'));
      global.fetch.mockReturnValue(reply(401, null));
      const r = await requestAccountDeletion(args);
      expect(global.fetch).toHaveBeenCalledTimes(2);
      expect(r.result).toBe(AccountDeletionResult.UNKNOWN);
    });

    it('does not send when an expired token cannot be refreshed', async () => {
      mockApiClient.isTokenExpired.mockReturnValue(true);
      const r = await requestAccountDeletion(args);
      expect(global.fetch).not.toHaveBeenCalled();
      expect(r).toEqual({ ok: false, result: AccountDeletionResult.UNKNOWN });
    });
  });
});

describe('AccountApi.getDeletionProofOptions', () => {
  beforeEach(() => { global.fetch = jest.fn(); });

  it('GETs the proof route with the bearer token and returns the options', async () => {
    global.fetch.mockReturnValue(reply(200, { password: false, providers: ['google'] }));
    const r = await getDeletionProofOptions({ accessToken: 'tok' });
    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toBe('https://auth.test/api/v1/Auth/account-deletion/proof');
    expect(init.method).toBe('GET');
    expect(init.headers.Authorization).toBe('Bearer tok');
    expect(r).toEqual({ ok: true, password: false, providers: ['google'] });
  });

  it('defaults a missing providers list to empty', async () => {
    global.fetch.mockReturnValue(reply(200, { password: true }));
    expect(await getDeletionProofOptions({ accessToken: 't' })).toEqual({ ok: true, password: true, providers: [] });
  });

  it('reports not ok on an error status, a malformed body, or a thrown fetch', async () => {
    global.fetch.mockReturnValue(reply(500, {}));
    expect((await getDeletionProofOptions({ accessToken: 't' })).ok).toBe(false);
    global.fetch.mockReturnValue(reply(200, { providers: [] }));
    expect((await getDeletionProofOptions({ accessToken: 't' })).ok).toBe(false);
    global.fetch.mockRejectedValue(new TypeError('Network request failed'));
    expect((await getDeletionProofOptions({ accessToken: 't' })).ok).toBe(false);
  });

  it('refreshes an expired token first (I-1)', async () => {
    mockApiClient.isTokenExpired.mockReturnValue(true);
    mockApiClient.refreshAccessToken.mockImplementation(refreshTo('fresh'));
    global.fetch.mockReturnValue(reply(200, { password: false, providers: ['google'] }));
    const r = await getDeletionProofOptions({ accessToken: 'stale' });
    expect(bearer(0)).toBe('Bearer fresh');
    expect(r).toEqual({ ok: true, password: false, providers: ['google'] });
  });

  it('on a 401 refreshes once and retries, so a Google-only person is not asked for a password (I-1)', async () => {
    mockApiClient.refreshAccessToken.mockImplementation(refreshTo('fresh'));
    global.fetch
      .mockReturnValueOnce(reply(401, null))
      .mockReturnValueOnce(reply(200, { password: false, providers: ['google'] }));
    const r = await getDeletionProofOptions({ accessToken: 'stale' });
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(bearer(1)).toBe('Bearer fresh');
    expect(r).toEqual({ ok: true, password: false, providers: ['google'] });
  });

  it('a 401 whose refresh is refused stays not ok', async () => {
    global.fetch.mockReturnValue(reply(401, null));
    expect((await getDeletionProofOptions({ accessToken: 't' })).ok).toBe(false);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });
});
