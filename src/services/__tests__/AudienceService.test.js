import {
  listGroups, createGroup, renameGroup, addGroupMembers, removeGroupMember, deleteGroup, groupPeople, connections, previewFamily,
} from '../AudienceService';

const ok = (body) => ({ ok: true, status: 200, json: async () => body });
const fail = (status, body = {}) => ({ ok: false, status, json: async () => body });

beforeEach(() => { global.fetch = jest.fn(); });

describe('listGroups', () => {
  it('GETs the Users groups with the bearer token and returns id, name, memberCount', async () => {
    fetch.mockResolvedValue(ok({ groups: [{ id: 'g1', name: 'Close', members: [{ id: 'u1' }, { id: 'u2' }], memberCount: 3 }] }));
    const out = await listGroups('tok');
    expect(fetch.mock.calls[0][0]).toMatch(/\/api\/v1\/users\/me\/groups$/);
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer tok');
    expect(out).toEqual([{ id: 'g1', name: 'Close', memberIds: ['u1', 'u2'], memberCount: 3, picture: null, members: [{ id: 'u1', avatarUrl: null }, { id: 'u2', avatarUrl: null }] }]);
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

describe('listGroups picture and faces (075 T013)', () => {
  it('keeps the picture key and each member avatarUrl, beside memberIds and memberCount', async () => {
    fetch.mockResolvedValue(ok({ groups: [{ id: 'g', name: 'N', picture: 'emoji:house', memberCount: 2,
      members: [{ id: 'a', avatarUrl: 'https://x/a.jpg' }, { id: 'b' }] }] }));
    const [g] = await listGroups('t');
    expect(g.picture).toBe('emoji:house');
    expect(g.memberIds).toEqual(['a', 'b']);
    expect(g.memberCount).toBe(2);
    expect(g.members).toEqual([{ id: 'a', avatarUrl: 'https://x/a.jpg' }, { id: 'b', avatarUrl: null }]);
  });
  it('gives picture null when the server sends none or a non-text value', async () => {
    fetch.mockResolvedValue(ok({ groups: [{ id: 'g', name: 'N', picture: 7, members: [] }, { id: 'h', name: 'M', picture: null, members: [] }] }));
    const out = await listGroups('t');
    expect(out.map((g) => g.picture)).toEqual([null, null]);
  });
});

describe('listGroups member ids', () => {
  it('derives memberCount from the members when the server omits it', async () => {
    fetch.mockResolvedValue(ok({ groups: [{ id: 'g', name: 'N', members: [{ id: 'a' }] }] }));
    expect(await listGroups('t')).toEqual([{ id: 'g', name: 'N', memberIds: ['a'], memberCount: 1, picture: null, members: [{ id: 'a', avatarUrl: null }] }]);
  });
  it('throws when a group has no members list or a member has no id', async () => {
    fetch.mockResolvedValue(ok({ groups: [{ id: 'g', name: 'N', memberCount: 1 }] }));
    await expect(listGroups('t')).rejects.toMatchObject({ code: 'malformed_response' });
    fetch.mockResolvedValue(ok({ groups: [{ id: 'g', name: 'N', members: [{}], memberCount: 1 }] }));
    await expect(listGroups('t')).rejects.toMatchObject({ code: 'malformed_response' });
  });
});

const groupBody = { id: 'g1', name: 'Close', members: [{ id: 'u1' }], memberCount: 1 };
const groupOut = { id: 'g1', name: 'Close', memberIds: ['u1'], memberCount: 1, picture: null, members: [{ id: 'u1', avatarUrl: null }] };

describe('group changes', () => {
  it('createGroup POSTs name and memberUserIds', async () => {
    fetch.mockResolvedValue(ok(groupBody));
    expect(await createGroup('Close', ['u1'], 'tok')).toEqual(groupOut);
    const [url, opts] = fetch.mock.calls[0];
    expect(url).toMatch(/\/api\/v1\/users\/me\/groups$/);
    expect(opts.method).toBe('POST');
    expect(opts.headers.Authorization).toBe('Bearer tok');
    expect(JSON.parse(opts.body)).toEqual({ name: 'Close', memberUserIds: ['u1'] });
  });
  it('renameGroup PATCHes the name', async () => {
    fetch.mockResolvedValue(ok(groupBody));
    expect(await renameGroup('g1', 'Close', 't')).toEqual(groupOut);
    const [url, opts] = fetch.mock.calls[0];
    expect(url).toMatch(/\/users\/me\/groups\/g1$/);
    expect(opts.method).toBe('PATCH');
    expect(JSON.parse(opts.body)).toEqual({ name: 'Close' });
  });
  it('addGroupMembers POSTs memberUserIds', async () => {
    fetch.mockResolvedValue(ok(groupBody));
    expect(await addGroupMembers('g1', ['u1'], 't')).toEqual(groupOut);
    const [url, opts] = fetch.mock.calls[0];
    expect(url).toMatch(/\/users\/me\/groups\/g1\/members$/);
    expect(opts.method).toBe('POST');
    expect(JSON.parse(opts.body)).toEqual({ memberUserIds: ['u1'] });
  });
  it('removeGroupMember DELETEs the member', async () => {
    fetch.mockResolvedValue(ok(groupBody));
    expect(await removeGroupMember('g1', 'u9', 't')).toEqual(groupOut);
    const [url, opts] = fetch.mock.calls[0];
    expect(url).toMatch(/\/users\/me\/groups\/g1\/members\/u9$/);
    expect(opts.method).toBe('DELETE');
  });
  it('deleteGroup DELETEs the group and accepts an empty answer', async () => {
    fetch.mockResolvedValue({ ok: true, status: 204, json: async () => { throw new Error('empty'); } });
    expect(await deleteGroup('g1', 't')).toBeUndefined();
    const [url, opts] = fetch.mock.calls[0];
    expect(url).toMatch(/\/users\/me\/groups\/g1$/);
    expect(opts.method).toBe('DELETE');
  });
  it.each([
    ['createGroup', () => createGroup('x', [], 't')],
    ['renameGroup', () => renameGroup('g1', 'x', 't')],
    ['addGroupMembers', () => addGroupMembers('g1', ['u'], 't')],
    ['removeGroupMember', () => removeGroupMember('g1', 'u', 't')],
    ['deleteGroup', () => deleteGroup('g1', 't')],
  ])('%s throws carrying the server message and status', async (_n, call) => {
    fetch.mockResolvedValue(fail(400, { message: 'Name is not allowed', code: 'bad_name' }));
    await expect(call()).rejects.toMatchObject({ message: 'Name is not allowed', code: 'bad_name', status: 400 });
  });
  it.each([
    ['createGroup', () => createGroup('x', [], 't')],
    ['renameGroup', () => renameGroup('g1', 'x', 't')],
    ['addGroupMembers', () => addGroupMembers('g1', ['u'], 't')],
    ['removeGroupMember', () => removeGroupMember('g1', 'u', 't')],
  ])('%s throws on a malformed answer', async (_n, call) => {
    fetch.mockResolvedValue(ok({ nope: 1 }));
    await expect(call()).rejects.toMatchObject({ code: 'malformed_response' });
  });
});

describe('group picture on create and rename (075 T017)', () => {
  it('createGroup sends picture only when one is given', async () => {
    fetch.mockResolvedValue(ok(groupBody));
    await createGroup('Close', ['u1'], 'tok', 'emoji:house');
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ name: 'Close', memberUserIds: ['u1'], picture: 'emoji:house' });
    await createGroup('Close', ['u1'], 'tok');
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ name: 'Close', memberUserIds: ['u1'] });
  });
  it('renameGroup sends name and picture in one PATCH; "" means initials; missing means unchanged', async () => {
    fetch.mockResolvedValue(ok(groupBody));
    await renameGroup('g1', 'Close', 't', 'icon:paw');
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ name: 'Close', picture: 'icon:paw' });
    await renameGroup('g1', 'Close', 't', '');
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ name: 'Close', picture: '' });
    await renameGroup('g1', 'Close', 't');
    expect(JSON.parse(fetch.mock.calls[2][1].body)).toEqual({ name: 'Close' });
  });
  it('a refused picture (400) throws with the server message', async () => {
    fetch.mockResolvedValue(fail(400, { message: 'Unknown picture' }));
    await expect(renameGroup('g1', 'Close', 't', 'emoji:nope')).rejects.toMatchObject({ status: 400, message: 'Unknown picture' });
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

describe('connections (058 T010)', () => {
  const friend = (id, firstName, lastName, extra = {}) => ({ id: `fl-${id}`, friend: { id, firstName, lastName, ...extra } });
  const family = (id, firstName, lastName, extra = {}) => ({ id: `ml-${id}`, relatedUser: { id, firstName, lastName, ...extra } });
  /** Answers by URL so the order of the two reads does not matter. */
  const answer = (friendsRes, familyRes) => {
    fetch.mockImplementation(async (url) => (url.includes('/users/me/friends') ? friendsRes : familyRes));
  };

  it('reads accepted friends and family with the bearer token', async () => {
    answer(ok({ links: [] }), ok({ links: [] }));
    await connections('tok');
    const urls = fetch.mock.calls.map((c) => c[0]).sort();
    expect(urls[0]).toMatch(/\/api\/v1\/users\/me\/family\?status=Accepted$/);
    expect(urls[1]).toMatch(/\/api\/v1\/users\/me\/friends\?status=Accepted$/);
    fetch.mock.calls.forEach((c) => expect(c[1].headers.Authorization).toBe('Bearer tok'));
  });

  it('returns each person once with a built name, sorted by name', async () => {
    answer(
      ok({ links: [friend('u1', 'Sami', 'Haddad'), friend('u2', 'Lina', null)] }),
      ok({ links: [family('u3', 'Omar', 'Naser'), family('u1', 'Sami', 'Haddad')] }),
    );
    expect(await connections('t')).toEqual([
      { userId: 'u2', name: 'Lina' },
      { userId: 'u3', name: 'Omar Naser' },
      { userId: 'u1', name: 'Sami Haddad' },
    ]);
  });

  it('falls back to the visible id when a person has no name', async () => {
    answer(ok({ links: [friend('u1', '', null, { visibleId: 'sami7' })] }), ok({ links: [] }));
    expect(await connections('t')).toEqual([{ userId: 'u1', name: 'sami7' }]);
  });

  it('returns an empty list when the person has nobody yet', async () => {
    answer(ok({ links: [] }), ok({ links: [] }));
    expect(await connections('t')).toEqual([]);
  });

  it('throws when the friends read fails, never returning family alone', async () => {
    answer(fail(503), ok({ links: [family('u3', 'Omar')] }));
    await expect(connections('t')).rejects.toMatchObject({ status: 503 });
  });

  it('throws when the family read fails, never returning friends alone', async () => {
    answer(ok({ links: [friend('u1', 'Sami')] }), fail(500));
    await expect(connections('t')).rejects.toMatchObject({ status: 500 });
  });

  it('throws when a read cannot reach the server', async () => {
    fetch.mockRejectedValue(new Error('offline'));
    await expect(connections('t')).rejects.toThrow('offline');
  });

  it.each([
    [{}, { links: [] }],
    [{ links: [] }, { links: null }],
    [{ links: [{ id: 'x' }] }, { links: [] }],
    [{ links: [] }, { links: [{ relatedUser: { id: '' } }] }],
  ])('throws malformed_response on %j / %j', async (f, m) => {
    answer(ok(f), ok(m));
    await expect(connections('t')).rejects.toMatchObject({ code: 'malformed_response' });
  });
});

describe('previewFamily (065)', () => {
  const route = ({ close, all, links }) => (url, opts) => {
    if (/audience\/preview$/.test(url)) {
      const kind = JSON.parse(opts.body).selections[0].kind;
      const people = kind === 'immediate_family' ? close : all;
      return Promise.resolve(people instanceof Error ? fail(503) : ok({ people }));
    }
    return Promise.resolve(links instanceof Error ? fail(500) : ok({ links }));
  };
  const person = (id, firstName) => ({ id, firstName, lastName: 'X' });

  it('previews both kinds and names the confirmed Other-with-no-label links', async () => {
    fetch.mockImplementation(route({
      close: [{ userId: 'a', displayName: 'A' }],
      all: [{ userId: 'a', displayName: 'A' }, { userId: 'b' }],
      links: [
        { relationship: 'Other', customLabel: null, relatedUser: person('n1', 'Noor') },
        { relationship: 'Other', customLabel: 'Godmother', relatedUser: person('n2', 'Gigi') },
        { relationship: 'Parent', relatedUser: person('a', 'A') },
      ],
    }));
    const out = await previewFamily('tok');
    const bodies = fetch.mock.calls.filter(([u]) => /preview$/.test(u)).map(([, o]) => JSON.parse(o.body));
    expect(bodies).toEqual(expect.arrayContaining([
      { selections: [{ kind: 'immediate_family' }] },
      { selections: [{ kind: 'family' }] },
    ]));
    expect(fetch.mock.calls.some(([u]) => /users\/me\/family\?status=Accepted$/.test(u))).toBe(true);
    expect(out.close).toEqual([{ userId: 'a', displayName: 'A' }]);
    expect(out.all).toEqual([{ userId: 'a', displayName: 'A' }, { userId: 'b' }]);
    expect(out.notSet).toEqual([{ userId: 'n1', name: 'Noor X' }]);
  });
  it('an empty preview is a real answer, not an error', async () => {
    fetch.mockImplementation(route({ close: [], all: [], links: [] }));
    expect(await previewFamily('t')).toEqual({ close: [], all: [], notSet: [] });
  });
  it('fails whole if either preview fails', async () => {
    fetch.mockImplementation(route({ close: new Error('x'), all: [], links: [] }));
    await expect(previewFamily('t')).rejects.toMatchObject({ status: 503 });
    fetch.mockImplementation(route({ close: [], all: new Error('x'), links: [] }));
    await expect(previewFamily('t')).rejects.toBeDefined();
  });
  it('never names a person Close family includes, even if their own link says Other with no label', async () => {
    fetch.mockImplementation(route({
      close: [{ userId: 'n1', displayName: 'Noor' }],
      all: [{ userId: 'n1', displayName: 'Noor' }],
      links: [
        { relationship: 'Other', customLabel: null, relatedUser: person('n1', 'Noor') },
        { relationship: 'Other', customLabel: null, relatedUser: person('n2', 'Nadia') },
      ],
    }));
    expect((await previewFamily('t')).notSet).toEqual([{ userId: 'n2', name: 'Nadia X' }]);
  });
  it('reads the real Users wire shape, where relationship is a number (Other is 16, Parent is 0)', async () => {
    const { wireFamilyLink, REL } = require('./fixtures/usersFamilyLinkFixture');
    fetch.mockImplementation(route({
      close: [{ userId: 'a', displayName: 'A' }],
      all: [{ userId: 'a', displayName: 'A' }, { userId: 'n1' }, { userId: 'n2' }],
      links: [
        wireFamilyLink('l1', 'n1', REL.Other),
        wireFamilyLink('l2', 'n2', REL.Other, { customLabel: 'Godmother' }),
        wireFamilyLink('l3', 'a', REL.Parent),
        wireFamilyLink('l4', 'c', REL.Cousin),
      ],
    }));
    expect((await previewFamily('t')).notSet).toEqual([{ userId: 'n1', name: 'First n1' }]);
  });
  it('keeps the two good previews when only the links read fails, with the left-out list unknown (null)', async () => {
    fetch.mockImplementation(route({ close: [{ userId: 'a' }], all: [{ userId: 'a' }], links: new Error('x') }));
    expect(await previewFamily('t')).toEqual({
      close: [{ userId: 'a' }], all: [{ userId: 'a' }], notSet: null,
    });
  });
});
