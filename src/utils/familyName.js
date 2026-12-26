/**
 * 078: a household's name, "Layla's Family" -- the family name the phone already shows: the
 * household cards (`components/family/households`), the household journal's title and its group
 * name (`screens/familyTapRouting`, the FamilySummary title). One expression, used by all of them,
 * the same as the web's `familyNameOf` (`src/utils/familyHouseholds.js`): a blank name is "Family".
 */
export function familyNameOf(name) {
  const first = String(name ?? '').split(' ')[0];
  return first ? `${first}'s Family` : 'Family';
}
