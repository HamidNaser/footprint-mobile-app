import { accept } from '../SuggestionsService';

const reply = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: () => Promise.resolve(body),
});

describe('SuggestionsService.accept (037 T035)', () => {
  beforeEach(() => { global.fetch = jest.fn(); });

  it('POSTs the body to /accept and returns the request id', async () => {
    global.fetch.mockResolvedValue(reply(201, { requestId: 'r1' }));
    const result = await accept('u 1', { kind: 'family', relationship: 'Sibling', customLabel: 'Brother' }, 'tok');
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toMatch(/\/users\/me\/suggestions\/u%201\/accept$/);
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({ kind: 'family', relationship: 'Sibling', customLabel: 'Brother' });
    expect(options.headers.Authorization).toBe('Bearer tok');
    expect(result).toEqual({ off: false, requestId: 'r1' });
  });

  it('maps 404 suggestions_not_available to off', async () => {
    global.fetch.mockResolvedValue(reply(404, { code: 'suggestions_not_available' }));
    expect(await accept('u1', { kind: 'friend' }, 'tok')).toEqual({ off: true, requestId: null });
  });

  it.each([
    [409, 'already_answered'],
    [409, 'link_exists'],
    [404, 'not_suggestable'],
    [400, 'invalid_request'],
    [503, 'suggestions_unavailable'],
  ])('throws %s %s with status and code', async (status, code) => {
    global.fetch.mockResolvedValue(reply(status, { code }));
    await expect(accept('u1', { kind: 'friend' }, 'tok')).rejects.toMatchObject({ status, code });
  });
});
