/**
 * 104 T004 (FR-011, US2 scenario 4): the initials a region's tile shows when it has no picture.
 * Pure. US states and DC, Canadian provinces and territories, and Australian states and
 * territories give their official short code; any other region gives the first letters of the
 * first two words of its name (skipping of/and/the/de/del/la/al), or the first two letters of a
 * one-word name, in capitals. A missing or blank name gives ''.
 */

const CODES = {
  US: {
    alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA', colorado: 'CO',
    connecticut: 'CT', delaware: 'DE', florida: 'FL', georgia: 'GA', hawaii: 'HI', idaho: 'ID',
    illinois: 'IL', indiana: 'IN', iowa: 'IA', kansas: 'KS', kentucky: 'KY', louisiana: 'LA',
    maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI', minnesota: 'MN',
    mississippi: 'MS', missouri: 'MO', montana: 'MT', nebraska: 'NE', nevada: 'NV',
    'new hampshire': 'NH', 'new jersey': 'NJ', 'new mexico': 'NM', 'new york': 'NY',
    'north carolina': 'NC', 'north dakota': 'ND', ohio: 'OH', oklahoma: 'OK', oregon: 'OR',
    pennsylvania: 'PA', 'rhode island': 'RI', 'south carolina': 'SC', 'south dakota': 'SD',
    tennessee: 'TN', texas: 'TX', utah: 'UT', vermont: 'VT', virginia: 'VA', washington: 'WA',
    'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY',
    'district of columbia': 'DC', 'washington dc': 'DC',
  },
  CA: {
    alberta: 'AB', 'british columbia': 'BC', manitoba: 'MB', 'new brunswick': 'NB',
    'newfoundland and labrador': 'NL', 'nova scotia': 'NS', 'northwest territories': 'NT',
    nunavut: 'NU', ontario: 'ON', 'prince edward island': 'PE', quebec: 'QC',
    saskatchewan: 'SK', yukon: 'YT', 'yukon territory': 'YT',
  },
  AU: {
    'new south wales': 'NSW', victoria: 'VIC', queensland: 'QLD', 'south australia': 'SA',
    'western australia': 'WA', tasmania: 'TAS', 'northern territory': 'NT',
    'australian capital territory': 'ACT',
  },
};

const SKIPPED_WORDS = new Set(['of', 'and', 'the', 'de', 'del', 'la', 'al']);

/** Lower case, accents and punctuation gone, "&" as "and", single spaces. */
function lookupKey(name) {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function regionInitials(countryCode, name) {
  const trimmed = typeof name === 'string' ? name.trim() : '';
  if (!trimmed) return '';

  const country = typeof countryCode === 'string' ? countryCode.trim().toUpperCase() : '';
  const official = CODES[country] && CODES[country][lookupKey(trimmed)];
  if (official) return official;

  const words = trimmed.split(/\s+/);
  const kept = words.filter((w) => !SKIPPED_WORDS.has(w.toLowerCase()));
  if (kept.length >= 2) {
    return Array.from(kept[0])[0].toUpperCase() + Array.from(kept[1])[0].toUpperCase();
  }
  // One real word, or every word skipped: the first two letters of the name's first real word,
  // else of the whole name.
  const single = kept.length === 1 ? kept[0] : words.join('');
  return Array.from(single).slice(0, 2).join('').toUpperCase();
}
