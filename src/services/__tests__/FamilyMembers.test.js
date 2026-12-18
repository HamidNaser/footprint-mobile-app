import { toMembersData } from '../FamilyService';

/**
 * Every individual, flat (spec 003, User Story 2).
 *
 * The branch and list views both group people into households, so selecting anybody there
 * opens their whole family. This is the one view that reaches a single person, which makes
 * "one row per individual, nobody merged and nobody dropped" its entire contract.
 *
 * The ordering matters for a quieter reason: a family read down the generations is legible,
 * and a family read in whatever order the backend returned is not — but both look fine on a
 * screenshot, so only a test catches the difference.
 */
describe('toMembersData', () => {
  const member = (id, name, birthYear) => ({
    id,
    name,
    birthYear,
    avatar: null,
    location: null,
    lat: null,
    lng: null,
    linkedUserId: null,
  });

  it('returns one row per individual, with nobody grouped into a household', () => {
    const { people } = toMembersData([
      member('m1', 'Akram', 1965),
      member('m2', 'Reem', 1968),
      member('m3', 'Lina', 1996),
    ]);

    expect(people).toHaveLength(3);
    expect(people.map((p) => p.name)).toEqual(['Akram', 'Reem', 'Lina']);
  });

  it('orders oldest first, so a family reads down the generations', () => {
    const { people } = toMembersData([
      member('m3', 'Lina', 1996),
      member('m1', 'Akram', 1965),
      member('m2', 'Reem', 1968),
    ]);

    expect(people.map((p) => p.name)).toEqual(['Akram', 'Reem', 'Lina']);
  });

  it('puts members with no recorded birth year last rather than guessing', () => {
    const { people } = toMembersData([
      member('m9', 'Unknown', null),
      member('m1', 'Akram', 1965),
    ]);

    expect(people.map((p) => p.name)).toEqual(['Akram', 'Unknown']);
  });

  it('marks the signed-in member so the row can say so', () => {
    const { people } = toMembersData([{ ...member('m1', 'Akram', 1965), isMe: true }]);

    expect(people[0].isMe).toBe(true);
  });

  it('omits isMe entirely for everybody else, rather than setting it false', () => {
    const { people } = toMembersData([member('m2', 'Reem', 1968)]);

    expect(people[0]).not.toHaveProperty('isMe');
  });

  it('carries the linked account so a row can open that person\'s journal', () => {
    const { people } = toMembersData([
      { ...member('m1', 'Akram', 1965), linkedUserId: 'user_akram' },
    ]);

    expect(people[0].linkedUserId).toBe('user_akram');
  });

  it('survives an empty or missing family', () => {
    expect(toMembersData([])).toEqual({ people: [] });
    expect(toMembersData(null)).toEqual({ people: [] });
    expect(toMembersData(undefined)).toEqual({ people: [] });
  });

  it('does not mutate the array it was given', () => {
    // It sorts, and sorting in place would reorder the members array the branch and list
    // views are built from.
    const members = [member('m3', 'Lina', 1996), member('m1', 'Akram', 1965)];
    toMembersData(members);

    expect(members.map((m) => m.name)).toEqual(['Lina', 'Akram']);
  });
});

/**
 * 065 T012: the Everyone list. The Hub tree and the confirmed family links are merged into one
 * row per person, matched by account. The merge is a pure function; the loader never returns
 * a partial list (FR-001..FR-004, data-model "Listed family member").
 */
describe('mergeEveryone', () => {
  const { mergeEveryone, getEveryone } = require('../FamilyService');

  const box = (id, name, linkedUserId = null, extra = {}) => ({
    id, name, avatar: null, linkedUserId, isMe: false, ...extra,
  });
  const link = (id, userId, relationship, extra = {}) => ({
    id,
    relatedUser: { id: userId, firstName: 'First', lastName: userId, avatarUrl: `${userId}.png` },
    relationship,
    customLabel: null,
    status: 'Accepted',
    ...extra,
  });

  it('lists a confirmed cousin with no box under other, noted not in the tree yet', () => {
    const rows = mergeEveryone([], [link('l1', 'u1', 'Cousin')]);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      key: 'u1', name: 'First u1', avatar: 'u1.png', relationship: 'Cousin',
      group: 'other', note: 'not in the tree yet', linkId: 'l1', count: null,
    });
  });

  it('shows a father who is both a box and a link once, under close, named from the box', () => {
    const rows = mergeEveryone([box('b1', 'Dad', 'u2', { avatar: 'dad.png' })], [link('l2', 'u2', 'Parent')]);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      key: 'u2', name: 'Dad', avatar: 'dad.png', relationship: 'Parent', group: 'close', note: null, linkId: 'l2',
    });
  });

  it.each(['Parent', 'Child', 'Spouse', 'Sibling', 'HalfSibling'])('puts %s in close', (rel) => {
    expect(mergeEveryone([], [link('l', 'u', rel)])[0].group).toBe('close');
  });

  it.each(['Cousin', 'StepParent', 'Other', 'Aunt'])('puts %s in other', (rel) => {
    expect(mergeEveryone([], [link('l', 'u', rel)])[0].group).toBe('other');
  });

  it('lists a box with no account, noted in your tree with no account, no relationship', () => {
    const rows = mergeEveryone([box('b3', 'Granny')], []);

    expect(rows).toEqual([expect.objectContaining({
      key: 'b3', name: 'Granny', relationship: null, group: 'other',
      note: 'in your tree, no account', linkId: null, canSetRelationship: false, count: null,
    })]);
  });

  it('lists a box with an account but no confirmed link with no relationship and no note', () => {
    const rows = mergeEveryone([box('b4', 'Uncle', 'u4')], []);

    expect(rows[0]).toMatchObject({
      key: 'u4', relationship: null, group: 'other', note: null, canSetRelationship: false, linkId: null,
    });
  });

  it('says not set for Other with no label, and lets the viewer set it', () => {
    const [row] = mergeEveryone([], [link('l5', 'u5', 'Other')]);

    expect(row).toMatchObject({ relationship: null, notSet: true, canSetRelationship: true, group: 'other' });
  });

  it('uses the custom label of an Other link as the relationship', () => {
    const [row] = mergeEveryone([], [link('l6', 'u6', 'Other', { customLabel: 'Godmother' })]);

    expect(row).toMatchObject({ relationship: 'Godmother', notSet: false, canSetRelationship: false });
  });

  it('carries the waiting proposal of the viewer on the row, so sent survives a reload (065 US4)', () => {
    const [row] = mergeEveryone([], [link('l9', 'u9', 'Other', { proposedRelationship: 'Sibling', proposedCustomLabel: null })]);
    const [custom] = mergeEveryone([], [link('l10', 'u10', 'Other', { proposedRelationship: 'Other', proposedCustomLabel: 'godfather' })]);
    const [none] = mergeEveryone([], [link('l11', 'u11', 'Other')]);

    expect(row).toMatchObject({ notSet: true, relationship: null, proposedWord: 'sibling' });
    expect(custom.proposedWord).toBe('godfather');
    expect(none.proposedWord).toBeNull();
  });

  it('moves a person to close family once the other person has confirmed the word (US4 acceptance 2)', () => {
    const before = mergeEveryone([], [link('l12', 'u12', 'Other', { proposedRelationship: 'Sibling' })])[0];
    const after = mergeEveryone([], [link('l12', 'u12', 'Sibling')])[0];

    expect(before).toMatchObject({ group: 'other', notSet: true });
    expect(after).toMatchObject({ group: 'close', relationship: 'Sibling', notSet: false, canSetRelationship: false });
  });

  it('does not let a typed relationship be set', () => {
    expect(mergeEveryone([], [link('l', 'u', 'Parent')])[0]).toMatchObject({ notSet: false, canSetRelationship: false });
  });

  it('excludes the viewer\'s own box', () => {
    const rows = mergeEveryone([box('me', 'Me', 'uMe', { isMe: true }), box('b', 'Kin')], []);

    expect(rows.map((r) => r.key)).toEqual(['b']);
  });

  it('makes boxes sharing one account one row, the first box winning', () => {
    const rows = mergeEveryone([box('b1', 'First box', 'u7'), box('b2', 'Second box', 'u7')], []);

    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe('First box');
  });

  it('keeps a box the Hub returned unlinked as a typed name with no account', () => {
    const rows = mergeEveryone([box('b8', 'Hidden Person', null)], [link('l8', 'u8', 'Sibling')]);

    expect(rows.map((r) => r.key).sort()).toEqual(['b8', 'u8']);
    expect(rows.find((r) => r.key === 'b8').note).toBe('in your tree, no account');
  });

  describe('the real Users wire shape: relationship is a number', () => {
    const { wireFamilyLink, REL } = require('./fixtures/usersFamilyLinkFixture');
    const { wordText } = require('../../components/requests/requestsWording');

    it('Parent (0) is close family and keeps its word -- 0 is not "no word"', () => {
      const [row] = mergeEveryone([], [wireFamilyLink('l1', 'u1', REL.Parent)]);
      expect(row).toMatchObject({ group: 'close', relationship: 'Parent', notSet: false, canSetRelationship: false });
      expect(wordText(row.relationship)).toBe('parent');
    });
    it('HalfSibling (15) is close family', () => {
      const [row] = mergeEveryone([], [wireFamilyLink('l2', 'u2', REL.HalfSibling)]);
      expect(row).toMatchObject({ group: 'close', relationship: 'HalfSibling' });
      expect(wordText(row.relationship)).toBe('half-sibling');
    });
    it('Cousin (10) is other family with its word', () => {
      const [row] = mergeEveryone([], [wireFamilyLink('l3', 'u3', REL.Cousin)]);
      expect(row).toMatchObject({ group: 'other', relationship: 'Cousin', notSet: false });
    });
    it('Other (16) with no label is not set and offers Set relationship', () => {
      const [row] = mergeEveryone([], [wireFamilyLink('l4', 'u4', REL.Other)]);
      expect(row).toMatchObject({ group: 'other', relationship: null, notSet: true, canSetRelationship: true });
    });
    it('Other (16) with a custom label is other family under that word', () => {
      const [row] = mergeEveryone([], [wireFamilyLink('l5', 'u5', REL.Other, { customLabel: 'Godmother' })]);
      expect(row).toMatchObject({ group: 'other', relationship: 'Godmother', notSet: false, canSetRelationship: false });
    });
    it('reads the waiting proposal, which the wire sends as a name', () => {
      const [row] = mergeEveryone([], [wireFamilyLink('l6', 'u6', REL.Other, { proposedRelationship: 'Sibling' })]);
      expect(row).toMatchObject({ notSet: true, proposedWord: 'sibling' });
    });
    it('matches a numeric link to its box and keeps the box name', () => {
      const [row] = mergeEveryone([box('b7', 'Mum', 'u7')], [wireFamilyLink('l7', 'u7', REL.Parent)]);
      expect(row).toMatchObject({ key: 'u7', name: 'Mum', group: 'close', relationship: 'Parent', linkId: 'l7' });
    });
  });

  it('returns an empty list for nothing, tolerating missing input', () => {
    expect(mergeEveryone([], [])).toEqual([]);
    expect(mergeEveryone(undefined, undefined)).toEqual([]);
  });

  describe('getEveryone', () => {
    const okJson = (body) => ({ ok: true, status: 200, json: async () => body });
    const treeBody = { members: [{ id: 'b1', name: 'Dad', linkedUserId: 'u2', isOwner: false }] };
    const linksBody = { links: [link('l2', 'u2', 'Parent'), link('l9', 'u9', 'Cousin')] };
    const urlFetch = (tree, links) => jest.fn(async (url) => (String(url).includes('/users/me/family') ? links() : tree()));

    afterEach(() => { delete global.fetch; });

    it('fetches both lists and merges them', async () => {
      global.fetch = urlFetch(() => okJson(treeBody), () => okJson(linksBody));

      const rows = await getEveryone('tok');

      expect(rows.map((r) => r.key).sort()).toEqual(['u2', 'u9']);
      const urls = global.fetch.mock.calls.map((c) => String(c[0]));
      expect(urls.some((u) => u.includes('status=Accepted'))).toBe(true);
    });

    it('rejects when the links cannot be loaded, never a partial list', async () => {
      global.fetch = urlFetch(() => okJson(treeBody), () => ({ ok: false, status: 500, json: async () => ({}) }));

      await expect(getEveryone('tok')).rejects.toThrow();
    });

    it('rejects when the tree cannot be loaded, never a partial list', async () => {
      global.fetch = urlFetch(() => ({ ok: false, status: 503, json: async () => ({ code: 'relationships_unavailable' }) }), () => okJson(linksBody));

      await expect(getEveryone('tok')).rejects.toMatchObject({ status: 503 });
    });
  });
});
