/** 039 T053 -- createLink / sendAgain (contracts/users-requests-api.md, Invitations), against a mocked fetch. */
import { createLink, sendAgain } from '../RequestsService';

const reply = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: () => (body === undefined ? Promise.reject(new Error('no body')) : Promise.resolve(body)),
});

beforeEach(() => { global.fetch = jest.fn(); });

describe('createLink', () => {
  it('POSTs users/me/invitations/link with the body and the token, and returns the link', async () => {
    const answer = { code: '2HT-8WZ-4LN', url: 'https://x/invite/2HT-8WZ-4LN', expiresAt: 'e' };
    global.fetch.mockResolvedValue(reply(201, answer));
    const body = { kind: 'family', relationship: 'Cousin' };
    expect(await createLink(body, 'tok')).toEqual(answer);
    const [url, opts] = global.fetch.mock.calls[0];
    expect(url).toMatch(/\/users\/me\/invitations\/link$/);
    expect(opts.method).toBe('POST');
    expect(JSON.parse(opts.body)).toEqual(body);
    expect(opts.headers.Authorization).toBe('Bearer tok');
  });
  it.each([[409, 'too_many_waiting'], [429, 'too_many_requests'], [503, 'relationships_unavailable']])(
    'rejects %s %s with status and code',
    async (status, code) => {
      global.fetch.mockResolvedValue(reply(status, { code }));
      await expect(createLink({ kind: 'friend' }, 't')).rejects.toMatchObject({ status, code });
    },
  );
});

describe('sendAgain', () => {
  it('POSTs users/me/invitations/{id}/send-again and returns the new link', async () => {
    const answer = { code: 'AAA-BBB-CCC', url: 'https://x/invite/AAA-BBB-CCC', expiresAt: 'e' };
    global.fetch.mockResolvedValue(reply(200, answer));
    expect(await sendAgain('s 2', 'tok')).toEqual(answer);
    const [url, opts] = global.fetch.mock.calls[0];
    expect(url).toMatch(/\/users\/me\/invitations\/s%202\/send-again$/);
    expect(opts.method).toBe('POST');
  });
  it.each([[404, null], [409, 'too_many_waiting']])('rejects %s with status and code', async (status, code) => {
    global.fetch.mockResolvedValue(reply(status, code ? { code } : undefined));
    await expect(sendAgain('x', 't')).rejects.toMatchObject({ status, code });
  });
});
