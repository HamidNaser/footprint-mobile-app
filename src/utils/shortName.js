/**
 * 027 FR-012 -- the short form of a recorded name for the Me tab's cards and boxes.
 *
 * Mirrors `foot-print-web`'s `cardName` (021): the two must change together.
 *
 *   "Reem"                       -> { first: 'Reem',    rest: '' }
 *   "Mahmoud Naser"              -> { first: 'Mahmoud', rest: 'Naser' }
 *   "Adila Zuhdi Murar"          -> { first: 'Adila',   rest: 'Z. Murar' }
 *   "Mahmoud Abdelrahman Naser Awad" -> { first: 'Mahmoud', rest: 'A. Awad' }
 */
export function shortName(name) {
  const parts = String(name ?? '').split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first: '', rest: '' };
  const first = parts[0];
  if (parts.length === 1) return { first, rest: '' };
  const last = parts[parts.length - 1];
  if (parts.length === 2) return { first, rest: last };
  return { first, rest: `${Array.from(parts[1])[0]}. ${last}` };
}
