/**
 * 064 T001: a country's flag emoji from its two-letter code, built from Unicode regional
 * indicators (no package, nothing downloaded). Anything that is not a real country gives null.
 */
import { countryFlag } from '../countryFlag';

describe('countryFlag', () => {
  it('returns the flag for an upper-case code', () => {
    expect(countryFlag('IT')).toBe('\u{1F1EE}\u{1F1F9}');
  });

  it('returns the flag for a lower-case code', () => {
    expect(countryFlag('jo')).toBe('\u{1F1EF}\u{1F1F4}');
  });

  it.each([undefined, null, '', 'ITA', '1A', 'I', 42])('returns null for %p', (code) => {
    expect(countryFlag(code)).toBeNull();
  });

  it.each(['XX', 'ZZ', 'EU', 'UN', 'xx', 'eu'])('returns null for the non-country %s', (code) => {
    expect(countryFlag(code)).toBeNull();
  });
});
