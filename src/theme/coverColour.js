/**
 * 084 T005: which colour a journal cover gives the New screen frame, worked out the way the
 * website does (research R6): `resolveShownBackground` + `getAccentColor` in `JournalContext.jsx`,
 * then `lookColours(accent).button`. Pure; the lists are passed in, so this makes no request.
 *
 * Lives under `src/theme/` because `noStrayColours` refuses hex anywhere else, and not in
 * `journalBackgrounds.js` for the same reason.
 */
import { resolveBackgroundForType, BUILT_IN_ID_PATTERN } from '../components/journal/journalBackgrounds';
import { lookColours, DEFAULT_LOOK_COLOUR } from './lookColours';

/**
 * `accentColor` of each built-in background, in catalogue order (position n is index n-1):
 * the website's `JOURNALS` in `JournalCustomizationSidebar.jsx`, `origin/release/1.0`.
 */
export const BUILT_IN_ACCENTS = Object.freeze([
  '#0066ad', // Blue Leaves
  '#6a2c09', // Fantasy
  '#98582c', // Travel
  '#b97c46', // Underwater
  '#1f4ba0', // Space
  '#8b2008', // Bee
  '#a93b05', // Bee & Yellow
  '#94210a', // Heroes
  '#005cb1', // Sports
  '#0945aa', // Corporate
  '#7a510f', // War
  '#a67103', // Jungle
  '#074b7c', // Future
  '#7b350e', // Voyager
  '#792c10', // Vintage
  '#642103', // Travel (new)
  '#014bac', // Underwater (new)
  '#20397d', // Cupids (r4)
  '#053350', // Cupids
  '#831917', // Bee (option 1)
]);

/** The website's accent for a cover that has none of its own. */
export const FALLBACK_ACCENT = DEFAULT_LOOK_COLOUR;

/** What a phone with no cover colour known at all draws: the website's default button colour. */
export const FALLBACK_COVER_COLOUR = lookColours(FALLBACK_ACCENT).button;

const TYPES = new Set(['events', 'classic']);

function builtInAccent(id, type) {
  const resolved = resolveBackgroundForType(id, type);
  const match = BUILT_IN_ID_PATTERN.exec(resolved || '');
  const n = match ? Number(match[2]) : 1;
  return BUILT_IN_ACCENTS[n - 1] ?? BUILT_IN_ACCENTS[0];
}

/**
 * @param {{journalType?: string|null, backgroundId?: string|null}|null|undefined} look
 * @param {{uploads?: Array|null, made?: Array|null}} [lists] each an array, or null when not loaded
 * @returns {string|null} a hex accent, or `null` when it cannot be known yet
 */
export function coverAccent(look, lists) {
  const { uploads = null, made = null } = lists || {};
  const id = look?.backgroundId;
  if (!look?.journalType || !id) return BUILT_IN_ACCENTS[0];
  const type = TYPES.has(look.journalType) ? look.journalType : 'events';

  if (BUILT_IN_ID_PATTERN.test(id)) return builtInAccent(id, type);

  if (id.startsWith('made-')) {
    if (!Array.isArray(made)) return null;
    const found = made.find((m) => (String(m?.id).startsWith('made-') ? m.id : `made-${m?.id}`) === id);
    if (found) return found.coverColour || FALLBACK_ACCENT;
    return BUILT_IN_ACCENTS[0];
  }

  if (!Array.isArray(uploads)) return null;
  const upload = uploads.find((u) => u?.id === id && u.category === type);
  if (upload) return upload.accentColor || FALLBACK_ACCENT;
  return BUILT_IN_ACCENTS[0];
}

/** The colour the frame uses for a cover, or `null` when the accent cannot be known yet. */
export function coverColourFor(look, lists) {
  const accent = coverAccent(look, lists);
  return accent ? lookColours(accent).button : null;
}
