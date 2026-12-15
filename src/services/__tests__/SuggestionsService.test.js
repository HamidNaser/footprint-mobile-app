/** 037 T024 -- the three suggestion calls, and "off" when the server says not yet. */
import { getSuggestions, later, dismiss } from '../SuggestionsService';

const reply = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: () => (body === undefined ? Promise.reject(new Error('no body')) : Promise.resolve(body)),
});

beforeEach(() => { global.fetch = jest.fn(); });

describe('getSuggestions', () => {
  it('asks for the main list by default, with the token', async () => {
    global.fetch.mockResolvedValue(reply(200, { suggestions: [] }));
    await getSuggestions(undefined, 'tok');
    const [url, opts] = global.fetch.mock.calls[0];
    expect(url).toContain('/users/me/suggestions?list=main');
    expect(opts.headers.Authorization).toBe('Bearer tok');
  });

  it('asks for the later list', async () => {
    global.fetch.mockResolvedValue(reply(200, { suggestions: [] }));
    await getSuggestions('later', 'tok');
    expect(global.fetch.mock.calls[0][0]).toContain('list=later');
  });

  it('returns suggestions as sent, tolerating null relationship/via and empty reasons', async () => {
    const s = { userId: 'u1', displayName: 'A', kind: 'friend', relationship: null, via: null, reasons: [] };
    global.fetch.mockResolvedValue(reply(200, { suggestions: [s] }));
    expect(await getSuggestions('later', 'tok')).toEqual({ off: false, suggestions: [s] });
  });

  it('a missing suggestions array is an empty list', async () => {
    global.fetch.mockResolvedValue(reply(200, {}));
    expect(await getSuggestions('main', 'tok')).toEqual({ off: false, suggestions: [] });
  });

  it('404 suggestions_not_available means off', async () => {
    global.fetch.mockResolvedValue(reply(404, { code: 'suggestions_not_available' }));
    expect(await getSuggestions('main', 'tok')).toEqual({ off: true, suggestions: [] });
  });

  it('any other failure throws with status and code', async () => {
    global.fetch.mockResolvedValue(reply(503, { code: 'suggestions_unavailable' }));
    await expect(getSuggestions('main', 'tok')).rejects.toMatchObject({ status: 503, code: 'suggestions_unavailable' });
  });

  it('a 404 with another code is an error, not off', async () => {
    global.fetch.mockResolvedValue(reply(404, {}));
    await expect(getSuggestions('main', 'tok')).rejects.toMatchObject({ status: 404 });
  });
});

describe('later and dismiss', () => {
  it('posts later for the person', async () => {
    global.fetch.mockResolvedValue(reply(204));
    expect(await later('a b', 'tok')).toEqual({ off: false });
    const [url, opts] = global.fetch.mock.calls[0];
    expect(url).toContain('/users/me/suggestions/a%20b/later');
    expect(opts.method).toBe('POST');
  });

  it('posts dismiss for the person', async () => {
    global.fetch.mockResolvedValue(reply(204));
    expect(await dismiss('u1', 'tok')).toEqual({ off: false });
    expect(global.fetch.mock.calls[0][0]).toContain('/users/me/suggestions/u1/dismiss');
  });

  it('off on 404 suggestions_not_available', async () => {
    global.fetch.mockResolvedValue(reply(404, { code: 'suggestions_not_available' }));
    expect(await later('u1', 'tok')).toEqual({ off: true });
  });

  it('409 already_answered throws with its code', async () => {
    global.fetch.mockResolvedValue(reply(409, { code: 'already_answered' }));
    await expect(later('u1', 'tok')).rejects.toMatchObject({ status: 409, code: 'already_answered' });
  });
});
