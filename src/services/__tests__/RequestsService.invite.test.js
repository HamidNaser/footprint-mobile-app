/** 039 T048 -- sendFamily / sendFriend (contracts/users-requests-api.md, Sending), against a mocked fetch. */
import { sendFamily, sendFriend } from '../RequestsService';

const reply = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: () => (body === undefined ? Promise.reject(new Error('no body')) : Promise.resolve(body)),
});

beforeEach(() => { global.fetch = jest.fn(); });

describe('sendFamily', () => {
  it('POSTs users/me/family with the body and the token, and returns the answer', async () => {
    const answer = { status: 'sent', invitation: { url: 'u', code: 'c', expiresAt: 'e' } };
    global.fetch.mockResolvedValue(reply(201, answer));
    const body = { relatedUserIdentifier: 'dana.m@example.com', relationship: 'Cousin' };
    expect(await sendFamily(body, 'tok')).toEqual(answer);
    const [url, opts] = global.fetch.mock.calls[0];
    expect(url).toMatch(/\/users\/me\/family$/);
    expect(opts.method).toBe('POST');
    expect(JSON.parse(opts.body)).toEqual(body);
    expect(opts.headers.Authorization).toBe('Bearer tok');
  });
  it.each([[400, 'self'], [409, 'already_connected'], [409, 'too_many_waiting'], [429, 'too_many_requests'], [503, 'relationships_unavailable']])(
    'rejects %s %s with status and code',
    async (status, code) => {
      global.fetch.mockResolvedValue(reply(status, { code }));
      await expect(sendFamily({ relatedUserIdentifier: 'x' }, 't')).rejects.toMatchObject({ status, code });
    },
  );
});

describe('sendFriend', () => {
  it('POSTs users/me/friends with the body', async () => {
    global.fetch.mockResolvedValue(reply(201, { status: 'sent' }));
    expect(await sendFriend({ friendIdentifier: 'FP-123' }, 'tok')).toEqual({ status: 'sent' });
    const [url, opts] = global.fetch.mock.calls[0];
    expect(url).toMatch(/\/users\/me\/friends$/);
    expect(JSON.parse(opts.body)).toEqual({ friendIdentifier: 'FP-123' });
  });
  it('rejects with the code', async () => {
    global.fetch.mockResolvedValue(reply(409, { code: 'too_many_waiting' }));
    await expect(sendFriend({ friendIdentifier: 'x' }, 't')).rejects.toMatchObject({ code: 'too_many_waiting' });
  });
});
