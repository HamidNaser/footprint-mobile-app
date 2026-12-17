/**
 * 064 -- a country's flag before its name on the Places screen.
 *
 * Built from the two Unicode regional-indicator characters for the code's letters, so the phone
 * draws it itself: no package, nothing downloaded.
 *
 *   countryFlag('IT') -> the Italian flag      countryFlag('jo') -> the Jordanian flag
 *   countryFlag('ITA'), ('1A'), ('') or nothing -> null
 *   countryFlag('XX' | 'ZZ' | 'EU' | 'UN')      -> null (not countries)
 */
const NOT_COUNTRIES = new Set(['XX', 'ZZ', 'EU', 'UN']);
const REGIONAL_INDICATOR_A = 0x1f1e6;

export function countryFlag(code) {
  if (typeof code !== 'string' || !/^[A-Za-z]{2}$/.test(code)) return null;
  const upper = code.toUpperCase();
  if (NOT_COUNTRIES.has(upper)) return null;
  return String.fromCodePoint(
    ...[...upper].map((c) => REGIONAL_INDICATOR_A + c.charCodeAt(0) - 65),
  );
}
