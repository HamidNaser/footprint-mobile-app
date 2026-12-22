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
