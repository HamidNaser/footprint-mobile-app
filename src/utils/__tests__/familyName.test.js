/**
 * 078 final review: a household's name, "Layla's Family" -- one helper in `src/utils/`, used by
 * the households (Branch and List), the household journal's title and its group name
 * (`familyTapRouting`). A blank name gives "Family", as on the web, never "'s Family".
 */
import { familyNameOf } from '../familyName';

describe('familyNameOf', () => {
  it('names a household after its head\'s first name', () => {
    expect(familyNameOf('Layla Hassan')).toBe("Layla's Family");
    expect(familyNameOf('Omar')).toBe("Omar's Family");
  });

  it('says "Family" when there is no name', () => {
    expect(familyNameOf('')).toBe('Family');
    expect(familyNameOf(null)).toBe('Family');
    expect(familyNameOf(undefined)).toBe('Family');
  });
});
