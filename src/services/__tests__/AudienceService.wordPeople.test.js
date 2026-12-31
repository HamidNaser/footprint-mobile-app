import { wordPeople } from '../AudienceService';

const ok = (body) => ({ ok: true, status: 200, json: async () => body });
const fail = (status, body = {}) => ({ ok: false, status, json: async () => body });
const sent = () => JSON.parse(fetch.mock.calls[0][1].body);

beforeEach(() => { global.fetch = jest.fn(); });

describe('wordPeople', () => {
  it.each([
    ['immediate_family', [{ kind: 'immediate_family' }]],
    ['family', [{ kind: 'family' }]],
    ['friends', [{ kind: 'friends' }]],
    ['family_friends', [{ kind: 'family' }, { kind: 'friends' }]],
  ])('asks one preview call for %s', async (choice, selections) => {
    fetch.mockResolvedValue(ok({ people: [{ userId: 'u1' }, { userId: 'u2', displayName: 'B' }] }));
    const out = await wordPeople(choice, 'tok');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toMatch(/\/api\/v1\/journals\/audience\/preview$/);
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer tok');
    expect(sent()).toEqual({ selections });
    expect(out).toEqual(['u1', 'u2']);
  });

  it('returns each person once', async () => {
    fetch.mockResolvedValue(ok({ people: [{ userId: 'u1' }, { userId: 'u1' }] }));
    expect(await wordPeople('family_friends', 't')).toEqual(['u1']);
  });

  it('returns an empty list when the word means nobody now', async () => {
    fetch.mockResolvedValue(ok({ people: [] }));
    expect(await wordPeople('friends', 't')).toEqual([]);
  });

  it('Only me means nobody and makes no call', async () => {
    expect(await wordPeople('private', 't')).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('throws for a word it does not know, without calling', async () => {
    await expect(wordPeople('everyone', 't')).rejects.toMatchObject({ code: 'unknown_choice' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('throws on a failed request', async () => {
    fetch.mockResolvedValue(fail(503));
    await expect(wordPeople('family', 't')).rejects.toMatchObject({ status: 503 });
  });

  it('throws when offline', async () => {
    fetch.mockRejectedValue(new Error('offline'));
    await expect(wordPeople('family', 't')).rejects.toThrow('offline');
  });

  it('throws on a malformed answer', async () => {
    fetch.mockResolvedValue(ok({ people: [{ nope: 1 }] }));
    await expect(wordPeople('family', 't')).rejects.toMatchObject({ code: 'malformed_response' });
    fetch.mockResolvedValue(ok({}));
    await expect(wordPeople('family', 't')).rejects.toMatchObject({ code: 'malformed_response' });
  });
});
