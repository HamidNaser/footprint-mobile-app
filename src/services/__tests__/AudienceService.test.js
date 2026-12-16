import { listGroups, groupPeople } from '../AudienceService';

const ok = (body) => ({ ok: true, status: 200, json: async () => body });
const fail = (status, body = {}) => ({ ok: false, status, json: async () => body });

beforeEach(() => { global.fetch = jest.fn(); });

describe('listGroups', () => {
  it('GETs the Users groups with the bearer token and returns id, name, memberCount', async () => {
    fetch.mockResolvedValue(ok({ groups: [{ id: 'g1', name: 'Close', members: [{}], memberCount: 3 }] }));
    const out = await listGroups('tok');
    expect(fetch.mock.calls[0][0]).toMatch(/\/api\/v1\/users\/me\/groups$/);
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer tok');
    expect(out).toEqual([{ id: 'g1', name: 'Close', memberCount: 3 }]);
  });
  it('returns an empty list when the person has no groups', async () => {
    fetch.mockResolvedValue(ok({ groups: [] }));
    expect(await listGroups('t')).toEqual([]);
  });
  it('throws on a failed request', async () => {
    fetch.mockResolvedValue(fail(503));
    await expect(listGroups('t')).rejects.toMatchObject({ status: 503 });
  });
  it('throws on a malformed answer', async () => {
    fetch.mockResolvedValue(ok({ nope: 1 }));
    await expect(listGroups('t')).rejects.toMatchObject({ code: 'malformed_response' });
  });
  it('throws when the request itself fails', async () => {
    fetch.mockRejectedValue(new Error('offline'));
    await expect(listGroups('t')).rejects.toThrow('offline');
  });
});

describe('groupPeople', () => {
  it('POSTs the group selection to the Hub preview and returns the user ids', async () => {
    fetch.mockResolvedValue(ok({ people: [{ userId: 'a', displayName: 'A' }, { userId: 'b' }] }));
    const out = await groupPeople('g1', 'tok');
    const [url, opts] = fetch.mock.calls[0];
    expect(url).toMatch(/\/api\/v1\/journals\/audience\/preview$/);
    expect(opts.method).toBe('POST');
    expect(JSON.parse(opts.body)).toEqual({ selections: [{ kind: 'group', groupId: 'g1' }] });
    expect(opts.headers.Authorization).toBe('Bearer tok');
    expect(out).toEqual(['a', 'b']);
  });
  it('throws nobody_in_group when the group means nobody', async () => {
    fetch.mockResolvedValue(ok({ people: [] }));
    await expect(groupPeople('g1', 't')).rejects.toMatchObject({ code: 'nobody_in_group' });
  });
  it('throws on a failed request, never returning an empty list', async () => {
    fetch.mockResolvedValue(fail(503, { code: 'audience_unavailable' }));
    await expect(groupPeople('g1', 't')).rejects.toMatchObject({ status: 503, code: 'audience_unavailable' });
  });
  it.each([{}, { people: null }, { people: [{}] }, { people: [{ userId: '' }] }])('throws on malformed %j', async (b) => {
    fetch.mockResolvedValue(ok(b));
    await expect(groupPeople('g1', 't')).rejects.toMatchObject({ code: 'malformed_response' });
  });
  it('refuses a missing group id without calling the network', async () => {
    await expect(groupPeople('', 't')).rejects.toBeTruthy();
    expect(fetch).not.toHaveBeenCalled();
  });
});
