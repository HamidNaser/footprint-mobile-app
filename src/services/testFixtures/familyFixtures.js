/**
 * Shared test families for feature 027 (Family Branch as a chain).
 *
 * Backend-shaped members, as `/api/v1/family` returns them (`isOwner`, `avatarUrl`, `parentIds`,
 * `spouseId`, `gender`, `birthYear`, `linkedUserId`). Run them through `adapted()` to get what the
 * app holds. Kept outside any `__tests__/` folder: jest runs every file there as a suite.
 *
 * Invented people. Some have no `avatarUrl` and some no `linkedUserId`, on purpose.
 */
import { adaptMember } from '../FamilyService';

const m = (id, name, extra = {}) => ({
  id,
  name,
  gender: null,
  birthYear: null,
  avatarUrl: null,
  spouseId: null,
  parentIds: [],
  isOwner: false,
  linkedUserId: null,
  ...extra,
});

/** The spec's example: owner, brother, sister, father + mother, and the father's father. */
export const exampleFamily = () => [
  m('owner', 'Sami Haddad', { gender: 'male', birthYear: 1994, isOwner: true, linkedUserId: 'u-owner', avatarUrl: 'https://img.test/sami.jpg', parentIds: ['father', 'mother'] }),
  m('father', 'Karim Haddad', { gender: 'male', birthYear: 1968, spouseId: 'mother', linkedUserId: 'u-father', avatarUrl: 'https://img.test/karim.jpg', parentIds: ['grandfather'] }),
  m('mother', 'Lina Haddad', { gender: 'female', spouseId: 'father', parentIds: [] }),
  m('brother', 'Omar Haddad', { gender: 'male', birthYear: 1991, parentIds: ['father', 'mother'] }),
  m('sister', 'Dana Haddad', { gender: 'female', birthYear: 1997, linkedUserId: 'u-sister', parentIds: ['father', 'mother'] }),
  m('grandfather', 'Yusuf Haddad', { gender: 'male', birthYear: 1945, avatarUrl: 'https://img.test/yusuf.jpg' }),
];

/** The example family with the brother married and a son of the two. */
export const marriedBrotherFamily = () => [
  ...exampleFamily().map((p) => (p.id === 'brother' ? { ...p, spouseId: 'brother-wife' } : p)),
  m('brother-wife', 'Rana Haddad', { gender: 'female', birthYear: 1993, spouseId: 'brother' }),
  m('nephew', 'Adam Haddad', { gender: 'male', birthYear: 2020, parentIds: ['brother', 'brother-wife'] }),
];

/** The handover test family (design 5). */
export const handoverFamily = () => [
  m('hamid', 'Hamid Naser', { gender: 'male', birthYear: 1990, isOwner: true, linkedUserId: 'u-owner', parentIds: ['mahmoud', 'adila'] }),
  m('mahmoud', 'Mahmoud Naser', { gender: 'male', birthYear: 1960, spouseId: 'adila', linkedUserId: 'u-mahmoud', parentIds: ['abdelrahman'] }),
  m('adila', 'Adila Naser', { gender: 'female', birthYear: 1965, spouseId: 'mahmoud', avatarUrl: 'https://img.test/adila.jpg' }),
  m('akram', 'Akram Naser', { gender: 'male', birthYear: 1986, parentIds: ['mahmoud', 'adila'] }),
  m('majeda', 'Majeda Naser', { gender: 'female', birthYear: 1988, parentIds: ['mahmoud', 'adila'] }),
  m('abdelrahman', 'Abdelrahman Naser', { gender: 'male', birthYear: 1930 }),
];

/** Maps backend-shaped members through `adaptMember`. */
export const adapted = (backendMembers) => backendMembers.map(adaptMember);
