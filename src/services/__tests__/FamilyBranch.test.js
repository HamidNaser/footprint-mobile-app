/**
 * 027 -- toBranchData builds the Me tab's chain of cards (contract C1, data-model *Chain card*).
 */
import { toBranchData } from '../FamilyService';
import { exampleFamily, adapted } from '../testFixtures/familyFixtures';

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
