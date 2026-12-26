/**
 * 072 T008 -- the phone reads the ONE family (Hub `GET family`, `GET family/of/{id}`): the new
 * member fields, word-only rows (a row and a word, no line, never the root), people the answer
 * could not place (kept out of the drawing, listed apart), and `truncated`.
 */
import {
  adaptMember, toBranchData, toListData, toMembersData, mergeEveryone, unplacedOf, getFamilyTree, getFamilyOf,
} from '../FamilyService';
import fixture from '../testFixtures/family40.json';

jest.mock('../ProfileService', () => ({ getFamilyLinks: jest.fn() }));

const adapted = fixture.members.map(adaptMember);
const unplacedIds = fixture.members.filter((m) => m.connectionKnown === false).map((m) => m.id);
const wordOnly = ['user:aunt', 'user:uncle', 'user:cz1', 'box-cz2'];
const answer = (body) => ({ ok: true, status: 200, json: async () => body });

beforeEach(() => { global.fetch = jest.fn(); });

describe('adaptMember: the 072 fields', () => {
  it('reads every new field', () => {
    expect(adapted.find((m) => m.id === 'user:gp1')).toMatchObject({
      hasAccount: true, hasDied: true, deathYear: 2010, connectionKnown: true, probable: null, joinedFrom: null,
    });
    expect(adapted.find((m) => m.id === 'box-kid1')).toMatchObject({ addedByHand: true, addedByName: 'Mira Nasser', hasAccount: false });
    expect(adapted.find((m) => m.id === 'user:aunt')).toMatchObject({ generation: -1, relationWord: 'Aunt', parentIds: [], spouseId: null });
    expect(adapted.find((m) => m.id === 'box-x2')).toMatchObject({ connectionKnown: false, generation: null });
  });

  it('keeps a probable question as given; an older answer reads as the safe values', () => {
    expect(adaptMember({ id: 'a', name: 'A', probable: { word: 'Grandfather', viaName: 'Omar' } }).probable)
      .toEqual({ word: 'Grandfather', viaName: 'Omar' });
    expect(adaptMember({ id: 'b', name: 'B' })).toMatchObject({
      hasAccount: false, addedByHand: false, addedByName: null, hasDied: false, connectionKnown: true,
      probable: null, joinedFrom: null, generation: null, relationWord: null,
    });
  });

  it('marks me by the Hub owner flag', () => {
    expect(adapted.filter((m) => m.isMe).map((m) => m.id)).toEqual(['box-me']);
  });
});

describe('the builders on the 40-person answer', () => {
  const placed = adapted.filter((m) => m.connectionKnown);
  const inBranch = (branches) => {
    const shown = new Set();
    for (const b of branches) {
      shown.add(b.id);
      if (b.spouse) shown.add(b.spouse.id);
      b.children.forEach((c) => shown.add(c.id));
    }
    return shown;
  };

  it('branch: starts at me on a user:<id> or box id chain; never lists a word-only or unplaced person', () => {
    const { branches } = toBranchData(adapted);
    expect(branches[0].id).toBe('box-me');
    const shown = inBranch(branches);
    [...unplacedIds, ...wordOnly].forEach((id) => expect(shown.has(id)).toBe(false));
    expect(shown.has('box-kid6')).toBe(true);
    expect([...shown].some((id) => id.startsWith('user:'))).toBe(true);
  });

  it('a word-only person is never the root of the line', () => {
    const lonely = adapted.filter((m) => wordOnly.includes(m.id) || m.isMe);
    const { branches } = toBranchData(lonely);
    expect(branches.map((b) => b.id)).toEqual(['box-me']);
  });

  it('list: no unplaced person, nobody twice as head', () => {
    const { families } = toListData(adapted);
    const heads = families.map((f) => f.id);
    expect(new Set(heads).size).toBe(heads.length);
    unplacedIds.forEach((id) => expect(JSON.stringify(families)).not.toContain(id));
  });

  it('members tab: every placed person once, the unplaced left out', () => {
    const { people } = toMembersData(adapted);
    expect(people).toHaveLength(placed.length);
    expect(new Set(people.map((p) => p.id)).size).toBe(people.length);
  });

  it('word-only rows keep their row and word in the members tab; nothing invented for others', () => {
    const { people } = toMembersData(adapted);
    expect(people.find((p) => p.id === 'user:aunt')).toMatchObject({ generation: -1, relationWord: 'Aunt' });
    expect(people.find((p) => p.id === 'box-me').relationWord).toBeUndefined();
  });

  it('unplacedOf lists exactly the unplaced', () => {
    expect(unplacedOf(adapted).map((m) => m.id).sort()).toEqual([...unplacedIds].sort());
  });

  it('everyone list still takes the whole answer, unplaced included, and leaves me out', () => {
    const rows = mergeEveryone(adapted, []);
    expect(rows).toHaveLength(adapted.length - 1);
    expect(rows.find((r) => r.boxId === 'box-x2')).toBeTruthy();
  });

  it('does not crash when nobody is placed', () => {
    const only = adapted.filter((m) => !m.connectionKnown);
    expect(toBranchData(only)).toEqual({ branches: [] });
    expect(toListData(only)).toEqual({ families: [] });
    expect(toMembersData(only)).toEqual({ people: [] });
  });
});

describe('getFamilyTree / getFamilyOf on the one-family answer', () => {
  it('own tree: truncated and the unplaced list beside the shapes', async () => {
    global.fetch.mockResolvedValue(answer(fixture));
    const r = await getFamilyTree('t');
    expect(r.truncated).toBe(true);
    expect(r.members).toHaveLength(40);
    expect(r.unplaced.map((m) => m.id).sort()).toEqual([...unplacedIds].sort());
    expect(r.people.people).toHaveLength(38);
  });

  it('truncated is false when the answer does not say so', async () => {
    global.fetch.mockResolvedValue(answer({ members: fixture.members }));
    expect((await getFamilyTree('t')).truncated).toBe(false);
  });

  it("someone else's family: truncated and unplaced too, and the name as the server gave it (US1-6)", async () => {
    global.fetch.mockResolvedValue(answer({
      ownerUserId: 'u-salma', ownerName: 'Salma', sharedAs: 'CloseFamily', truncated: true,
      members: [{ id: 'user:u-yusuf', name: 'Yusuf Ali', linkedUserId: 'u-yusuf', parentIds: [] }, { id: 'box-q', name: 'Q', connectionKnown: false }],
    }));
    const r = await getFamilyOf('t', 'u-salma', 'me');
    expect(r.status).toBe('ok');
    expect(r.truncated).toBe(true);
    expect(r.unplaced.map((m) => m.id)).toEqual(['box-q']);
    expect(r.members[0].name).toBe('Yusuf Ali');
  });
});

describe('final review: word rows and joins', () => {
  const { adaptMember: adapt, toBranchData: branchOf, toListData: listOf, toMembersData: peopleOf } = require('../FamilyService');
  const raw = [
    { id: 'me', name: 'Me', isOwner: true, parentIds: [] },
    { id: 'gp', name: 'Hamza', addedByHand: true, ownerId: 'o1', addedByName: 'Yusuf', birthYear: 1921, deathYear: 2019, hasDied: true, generation: -2, relationWord: 'Grandparent', parentIds: [], joinedFrom: ['b1', 'b2'] },
    { id: 'sib', name: 'Sib', addedByHand: true, ownerId: 'o1', generation: 0, parentIds: [] },
  ];
  const members = raw.map(adapt);

  it('a word row carries the box facts (hand-added, years, owner, adder)', () => {
    const row = branchOf(members).byWord.find((m) => m.id === 'gp');
    expect(row).toMatchObject({ addedByHand: true, hasAccount: false, deathYear: 2019, hasDied: true, ownerId: 'o1', addedByName: 'Yusuf', birthYear: 1921, relationWord: 'Grandparent' });
  });

  it('a placed person with no line and no word is still listed, with their generation', () => {
    const row = branchOf(members).byWord.find((m) => m.id === 'sib');
    expect(row).toMatchObject({ id: 'sib', generation: 0, relationWord: null });
  });

  it('rows carry joinedFrom in the branch, list and members views', () => {
    expect(branchOf(members).byWord.find((m) => m.id === 'gp').joinedFrom).toEqual(['b1', 'b2']);
    expect(peopleOf(members).people.find((m) => m.id === 'gp').joinedFrom).toEqual(['b1', 'b2']);
    const fam = listOf(members).families.find((f) => f.id === 'gp');
    expect(fam.joinedFrom).toEqual(['b1', 'b2']);
  });
});
