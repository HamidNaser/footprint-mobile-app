import { requestAccountDeletion, getDeletionProofOptions, AccountDeletionResult } from '../AccountApi';

jest.mock('../../config/api.config', () => ({
  API_CONFIG: { AUTH_BASE_URL: 'https://auth.test' },
}));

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
});
