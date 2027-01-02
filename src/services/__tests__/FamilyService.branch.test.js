/** 072 T009: the branch carries what the screen needs: hand boxes, years, and the sibling-line caption. */
import { adaptMember, toBranchData } from '../FamilyService';

jest.mock('../ProfileService', () => ({ getFamilyLinks: jest.fn() }));

const raw = [
  { id: 'hamza', name: 'Hamza Sample', birthYear: 1921, deathYear: 2019, addedByHand: true, hasAccount: false, spouseId: null },
  { id: 'yusuf', name: 'Yusuf Sample', gender: 'male', birthYear: 1952, isOwner: true, hasAccount: true, linkedUserId: 'u-yusuf', parentIds: ['hamza'] },
  { id: 'mira', name: 'Mira Sample', gender: 'female', parentIds: ['yusuf'], spouseId: 'omar', hasAccount: true, linkedUserId: 'u-mira' },
  { id: 'omar', name: 'Omar Sample', gender: 'male', spouseId: 'mira' },
  { id: 'sami', name: 'Sami Sample', parentIds: ['mira', 'omar'] },
  { id: 'lina', name: 'Lina Sample', parentIds: ['mira', 'omar'] },
  { id: 'nadia', name: 'Nadia Sample', parentIds: ['yusuf'] },
];
const members = raw.map(adaptMember);
const first = (branches, id) => branches.find((b) => b.id === id);

describe('branch of someone else (ownTree false)', () => {
  const { branches } = toBranchData(members, { signedInUserId: 'u-mira', ownTree: false });
  const yusuf = first(branches, 'yusuf');
  it('captions a sibling line with the spouse and children', () => {
    expect(yusuf.children.find((c) => c.id === 'mira').with).toBe('Omar, Sami, Lina');
  });
  it('no caption on a child with nobody of their own', () => {
    expect(yusuf.children.find((c) => c.id === 'nadia').with).toBeUndefined();
  });
  it('hand box carries its flags and years', () => {
    expect(first(branches, 'hamza')).toMatchObject({ addedByHand: true, birthYear: 1921, deathYear: 2019 });
  });
});

describe('own branch', () => {
  it('has no caption', () => {
    const { branches } = toBranchData(members);
    expect(first(branches, 'yusuf').children.every((c) => c.with === undefined)).toBe(true);
  });
});

// 111 T010 (FR-011, FR-015): the tree's order and its downward links are today's, whichever design draws them.
// The invented family: Maya Rahman signed in; her line goes up father, else mother; Nadia is placed but is
// not on the line, so she is placed by a word.
describe('the father line and linksDown (111 T010, invented family)', () => {
  const rawFamily = [
    { id: 'maya', name: 'Maya Rahman', gender: 'female', birthYear: 1994, isOwner: true, hasAccount: true, linkedUserId: 'u-maya', spouseId: 'sam', parentIds: ['leila', 'karim'] },
    { id: 'sam', name: 'Sam Rahman', gender: 'male', spouseId: 'maya' },
    { id: 'kid', name: 'Noor Rahman', parentIds: ['maya', 'sam'] },
    { id: 'leila', name: 'Leila Rahman', gender: 'female', spouseId: 'karim' },
    { id: 'karim', name: 'Karim Rahman', gender: 'male', birthYear: 1962, spouseId: 'leila', parentIds: ['zeina'] },
    { id: 'zeina', name: 'Zeina Rahman', gender: 'female', birthYear: 1935 },
    { id: 'omar', name: 'Omar Rahman', gender: 'male', parentIds: ['zeina'] },
    { id: 'nadia', name: 'Nadia Haddad', gender: 'female', birthYear: 1990, relationWord: 'cousin', generation: 0 },
  ].map(adaptMember);
  const data = toBranchData(rawFamily, { signedInUserId: 'u-maya' });

  it('goes up father, else mother, in this order, and stops at the last household', () => {
    // Maya lists her mother first, yet her father is the next one up; Karim has only a mother; she is the last.
    expect(data.branches.map((b) => b.id)).toEqual(['maya', 'karim', 'zeina']);
  });

  it('links a household down to the next one only when that next one is its parent; none below the last', () => {
    expect(data.branches.map((b) => b.linksDown)).toEqual([true, true, false]);
  });

  it('keeps each household\'s spouse and children as today, with nobody listed twice', () => {
    const [maya, karim, zeina] = data.branches;
    expect(maya.spouse.id).toBe('sam');
    expect(maya.children.map((c) => c.id)).toEqual(['kid']);
    expect(karim.spouse.id).toBe('leila');
    expect(karim.children.map((c) => c.id)).toEqual([]); // Maya already heads her own household
    expect(zeina.spouse).toBeNull();
    expect(zeina.children.map((c) => c.id)).toEqual(['omar']);
  });

  it('puts Nadia, placed but not on the line, in byWord, and draws no line to her', () => {
    expect(data.byWord.map((p) => p.id)).toEqual(['nadia']);
    const drawn = data.branches.flatMap((b) => [b.id, b.spouse?.id, ...b.children.map((c) => c.id)]);
    expect(drawn).not.toContain('nadia');
  });
});
