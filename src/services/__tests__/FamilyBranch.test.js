/**
 * 027 -- toBranchData builds the Me tab's chain of cards (contract C1, data-model *Chain card*).
 */
import { toBranchData } from '../FamilyService';
import { exampleFamily, marriedBrotherFamily, handoverFamily, adapted } from '../testFixtures/familyFixtures';

const person = (id, name, extra = {}) => ({
  id, name, gender: null, birthYear: null, avatarUrl: null, spouseId: null,
  parentIds: [], isOwner: false, linkedUserId: null, ...extra,
});

describe('toBranchData: the owner always has the first card (FR-001)', () => {
  it('puts the owner first for the example family', () => {
    const { branches } = toBranchData(adapted(exampleFamily()));
    expect(branches[0].isMe).toBe(true);
    expect(branches[0].id).toBe('owner');
  });

  it('gives an owner alone in the tree one card with no spouse and no children', () => {
    const { branches } = toBranchData(adapted([person('me', 'Sami Haddad', { isOwner: true })]));
    expect(branches).toHaveLength(1);
    expect(branches[0]).toMatchObject({ id: 'me', isMe: true, spouse: null, children: [] });
  });

  it('shows the wife and the son on the owner\'s card', () => {
    const { branches } = toBranchData(adapted([
      person('me', 'Sami Haddad', { isOwner: true, gender: 'male', spouseId: 'wife' }),
      person('wife', 'Nour Haddad', { gender: 'female', spouseId: 'me' }),
      person('son', 'Adam Haddad', { gender: 'male', parentIds: ['me', 'wife'] }),
    ]));
    expect(branches[0].spouse).toMatchObject({ id: 'wife', name: 'Nour Haddad', gender: 'female' });
    expect(branches[0].children.map((c) => c.id)).toEqual(['son']);
  });

  it('gives no cards for an empty member list', () => {
    expect(toBranchData([])).toEqual({ branches: [] });
  });

  it('gives no cards when no member is the owner', () => {
    expect(toBranchData(adapted([person('a', 'A B'), person('b', 'C D')]))).toEqual({ branches: [] });
  });
});

const idsOf = (members) => toBranchData(adapted(members)).branches.map((b) => b.id);
const everyone = (branches) =>
  branches.flatMap((b) => [b.id, b.spouse?.id, ...b.children.map((c) => c.id)]).filter(Boolean);

describe('toBranchData: the walk up the line (FR-002 to FR-005)', () => {
  it('gives the example family three cards: owner, father, grandfather', () => {
    expect(idsOf(exampleFamily())).toEqual(['owner', 'father', 'grandfather']);
  });

  it('gives a married brother no card and shows his wife and son nowhere', () => {
    const { branches } = toBranchData(adapted(marriedBrotherFamily()));
    expect(branches.map((b) => b.id)).toEqual(['owner', 'father', 'grandfather']);
    const shown = everyone(branches);
    expect(shown).not.toContain('brother-wife');
    expect(shown).not.toContain('nephew');
  });

  it('follows the mother, then her father, when no father is recorded', () => {
    const members = [
      person('me', 'Sami Haddad', { isOwner: true, parentIds: ['mum'] }),
      person('mum', 'Lina Haddad', { gender: 'female', parentIds: ['gf'] }),
      person('gf', 'Yusuf Haddad', { gender: 'male' }),
    ];
    expect(idsOf(members)).toEqual(['me', 'mum', 'gf']);
  });

  it('still picks the father when the mother is listed first', () => {
    const members = [
      person('me', 'Sami Haddad', { isOwner: true, parentIds: ['mum', 'dad'] }),
      person('mum', 'Lina Haddad', { gender: 'female' }),
      person('dad', 'Karim Haddad', { gender: 'male' }),
    ];
    expect(idsOf(members)).toEqual(['me', 'dad']);
  });

  it('takes the first resolved parent when parents have no gender', () => {
    const members = [
      person('me', 'Sami Haddad', { isOwner: true, parentIds: ['p1', 'p2'] }),
      person('p1', 'Pat One'),
      person('p2', 'Pat Two'),
    ];
    expect(idsOf(members)).toEqual(['me', 'p1']);
  });

  it('ignores a parent id that points at no member', () => {
    const members = [
      person('me', 'Sami Haddad', { isOwner: true, parentIds: ['ghost', 'dad'] }),
      person('dad', 'Karim Haddad', { gender: 'male' }),
    ];
    expect(idsOf(members)).toEqual(['me', 'dad']);
  });

  it('ends the chain when the only parent id points at no member', () => {
    const members = [person('me', 'Sami Haddad', { isOwner: true, parentIds: ['ghost'] })];
    const { branches } = toBranchData(adapted(members));
    expect(branches.map((b) => b.id)).toEqual(['me']);
    expect(branches[0].linksDown).toBe(false);
  });

  it('finishes on a loop and shows each person once', () => {
    const members = [
      person('me', 'Sami Haddad', { isOwner: true, parentIds: ['a'] }),
      person('a', 'Aa Bb', { gender: 'male', parentIds: ['b'] }),
      person('b', 'Cc Dd', { gender: 'male', parentIds: ['a'] }),
    ];
    const ids = idsOf(members);
    expect(ids).toEqual(['me', 'a', 'b']);
    expect(new Set(ids).size).toBe(ids.length);
    // The last card has a recorded parent (a) but no next card, so nothing links down from it.
    expect(toBranchData(adapted(members)).branches.map((b) => b.linksDown)).toEqual([true, true, false]);
  });

  it('finishes when the owner is their own parent', () => {
    expect(idsOf([person('me', 'Sami Haddad', { isOwner: true, parentIds: ['me'] })])).toEqual(['me']);
  });

  it('sets linksDown true on the owner and the father, false on the grandfather', () => {
    const { branches } = toBranchData(adapted(exampleFamily()));
    expect(branches.map((b) => b.linksDown)).toEqual([true, true, false]);
  });

  it('sets linksDown false on the last card, and true on a card whose next is a recorded parent', () => {
    const members = [
      person('me', 'Sami Haddad', { isOwner: true, parentIds: ['a'] }),
      person('a', 'Aa Bb', { gender: 'male' }),
    ];
    const { branches } = toBranchData(adapted(members));
    expect(branches.map((b) => b.linksDown)).toEqual([true, false]);
  });

  it('gives Hamid, Mahmoud, Abdelrahman for the handover family', () => {
    expect(idsOf(handoverFamily())).toEqual(['hamid', 'mahmoud', 'abdelrahman']);
  });
});

const repeated = (ids) => ids.filter((id, i) => ids.indexOf(id) !== i);

describe('toBranchData: the boxes list nobody twice (FR-006, SC-002)', () => {
  it('lists the mother, then the brother and the sister, but not the owner, in the father box', () => {
    const { branches } = toBranchData(adapted(exampleFamily()));
    const father = branches.find((b) => b.id === 'father');
    expect(father.spouse.id).toBe('mother');
    expect(father.children.map((c) => c.id)).toEqual(['brother', 'sister']);
  });

  it('gives a wife whose only child is the next card down a spouse and no children', () => {
    const members = [
      person('me', 'Sami Haddad', { isOwner: true, parentIds: ['dad', 'mum'] }),
      person('dad', 'Karim Haddad', { gender: 'male', spouseId: 'mum' }),
      person('mum', 'Lina Haddad', { gender: 'female', spouseId: 'dad' }),
    ];
    const dad = toBranchData(adapted(members)).branches[1];
    expect(dad.spouse).toMatchObject({ id: 'mum' });
    expect(dad.children).toEqual([]);
  });

  it('gives the grandfather no spouse and no children', () => {
    const grandfather = toBranchData(adapted(exampleFamily())).branches[2];
    expect(grandfather.spouse).toBeNull();
    expect(grandfather.children).toEqual([]);
  });

  it('lists every person at most once for the example family and the married brother', () => {
    for (const fam of [exampleFamily(), marriedBrotherFamily()]) {
      const shown = everyone(toBranchData(adapted(fam)).branches);
      expect(repeated(shown)).toEqual([]);
    }
  });

  it('lists a child recorded under two generations once, in the lower box', () => {
    const members = [
      ...exampleFamily(),
      person('cousin', 'Zed Haddad', { gender: 'male', parentIds: ['father', 'grandfather'] }),
    ];
    const { branches } = toBranchData(adapted(members));
    expect(repeated(everyone(branches))).toEqual([]);
    expect(branches.find((b) => b.id === 'father').children.map((c) => c.id)).toContain('cousin');
    expect(branches.find((b) => b.id === 'grandfather').children).toEqual([]);
  });

  it('does not list a dropped spouse\'s children in the box (the spouse is de-duplicated first)', () => {
    // The father's recorded spouse is the grandfather, who already has a card, so no spouse is
    // shown on the father's card -- and the grandfather's other child must stay out of that box.
    const members = [
      person('me', 'Sami Haddad', { isOwner: true, parentIds: ['dad'] }),
      person('dad', 'Karim Haddad', { gender: 'male', spouseId: 'gf', parentIds: ['gf'] }),
      person('gf', 'Yusuf Haddad', { gender: 'male' }),
      person('uncle', 'Omar Haddad', { gender: 'male', parentIds: ['gf'] }),
    ];
    const { branches } = toBranchData(adapted(members));
    const dad = branches.find((b) => b.id === 'dad');
    expect(dad.spouse).toBeNull();
    expect(dad.children.map((c) => c.id)).not.toContain('uncle');
    expect(branches.find((b) => b.id === 'gf').children.map((c) => c.id)).toEqual(['uncle']);
  });

  it('finds a spouse recorded only on the spouse side', () => {
    const members = [
      person('me', 'Sami Haddad', { isOwner: true, spouseId: null }),
      person('wife', 'Nour Haddad', { gender: 'female', spouseId: 'me' }),
    ];
    expect(toBranchData(adapted(members)).branches[0].spouse).toMatchObject({ id: 'wife' });
  });

  it('gives the spouse a gender and no role', () => {
    const { branches } = toBranchData(adapted(exampleFamily()));
    const spouse = branches.find((b) => b.id === 'father').spouse;
    expect(spouse.gender).toBe('female');
    expect(spouse).not.toHaveProperty('role');
  });
});

describe('toBranchData: re-centred on someone else\'s tree (opts.ownTree:false, FR-008, 038 T003)', () => {
  const salmaTree = () => [
    person('salma', 'Salma Nasser', { isOwner: true, gender: 'female', spouseId: 'karim', parentIds: ['yusuf'] }),
    person('karim', 'Karim Nasser', { gender: 'male', spouseId: 'salma' }),
    person('hamid', 'Hamid Nasser', { gender: 'male', parentIds: ['salma', 'karim'], linkedUserId: 'user_hamid' }),
    person('rana', 'Rana Nasser', { gender: 'female', parentIds: ['salma', 'karim'] }),
    person('yusuf', 'Yusuf Nasser', { gender: 'male', parentIds: ['ibrahim'] }),
    person('ibrahim', 'Ibrahim Nasser', { gender: 'male' }),
  ];

  it('starts the chain at the tree owner (isOwner), not at any isMe flag', () => {
    const { branches } = toBranchData(adapted(salmaTree()), { signedInUserId: 'user_hamid', ownTree: false });
    expect(branches.map((b) => b.id)).toEqual(['salma', 'yusuf', 'ibrahim']);
  });

  it('heads Salma\'s card with Karim beside her ("(husband)" via gender) and her children listed', () => {
    const { branches } = toBranchData(adapted(salmaTree()), { signedInUserId: 'user_hamid', ownTree: false });
    expect(branches[0].spouse).toMatchObject({ id: 'karim', gender: 'male' });
    expect(branches[0].children.map((c) => c.id)).toEqual(['hamid', 'rana']);
  });

  it('marks isMe by linkedUserId === signedInUserId, not by isOwner', () => {
    const { branches } = toBranchData(adapted(salmaTree()), { signedInUserId: 'user_hamid', ownTree: false });
    // Salma heads the chain but is not the signed-in user.
    expect(branches[0]).not.toHaveProperty('isMe');
    expect(branches[0].spouse).not.toHaveProperty('isMe');
    // Hamid, her child, is the signed-in user.
    expect(branches[0].children.find((c) => c.id === 'hamid').isMe).toBe(true);
    expect(branches[0].children.find((c) => c.id === 'rana')).not.toHaveProperty('isMe');
  });

  it('with the option omitted, behaves exactly as today -- byte-for-byte unchanged', () => {
    const { branches } = toBranchData(adapted(exampleFamily()));
    expect(branches[0].isMe).toBe(true);
    expect(branches[0].spouse).toBeNull();
  });
});
