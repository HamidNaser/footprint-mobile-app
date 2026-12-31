/**
 * 103 T005 (FR-011): `true` when the first strong letter of `text` is Hebrew or Arabic script.
 * Digits, punctuation, spaces and symbols before it are skipped; no letter at all gives `false`.
 */
const LETTER = /\p{L}/u;
const RTL_LETTER = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;

export function isRtlText(text) {
  if (typeof text !== 'string') return false;
  for (const ch of text) {
    if (LETTER.test(ch)) return RTL_LETTER.test(ch);
  }
  return false;
}

export default isRtlText;
