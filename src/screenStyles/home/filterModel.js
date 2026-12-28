/**
 * 086 T012: the Filter's rules (FR-016, FR-018 to FR-021; data-model *State*). Pure.
 *
 * Inputs are what `useHomeBook` reads: `lists` = GET /home/connections
 * ({self, family, friends, past}) and `favourites` = GET /favourites (array, or null while
 * unknown). The option sets follow useHomeBook's rules exactly, but UNCAPPED, so a chosen person
 * past the first 50 still counts. `optionPeople` is the capped list the book itself gives.
 * Fixed strings live in wording.js; this file adds none.
 */
import { PERSON_CAP } from '../../hooks/useHomeBook';
import {
  HOME_FILTER_OPTIONS, homeShowButton,
} from './wording';

export const MAX_CHOSEN = 50;
const UNKNOWN = 'Unknown';

const unique = (list) => [...new Set(list)];

/**
 * The option's whole set of ids, uncapped, in the book's order (self, family, friends, past).
 * null when it cannot be known yet (no connections; Favorites without favourites).
 */
export function optionIds(lists, option, favourites) {
  if (!lists) return null;
  const family = unique(lists.family ?? []);
  const friends = unique(lists.friends ?? []);
  if (option === 'family') return family;
  if (option === 'friends') {
    const inFamily = new Set(family);
    return friends.filter((id) => !inFamily.has(id));
  }
  if (option === 'favorites') {
    if (!Array.isArray(favourites)) return null;
    const starred = new Set(favourites);
    return unique([...family, ...friends]).filter((id) => starred.has(id));
  }
  const book = unique([lists.self, ...family, ...friends]);
  const inBook = new Set(book);
  const past = unique(lists.past ?? []).filter((id) => !inBook.has(id));
  return [...book, ...past];
}

/** The option's people as useHomeBook gives them: first 50, and for Everyone `past` after them. */
export function optionPeople(lists, option, favourites) {
  const all = optionIds(lists, option, favourites);
  if (!all) return null;
  if (option !== 'everyone') return all.slice(0, PERSON_CAP);
  const book = unique([lists.self, ...(lists.family ?? []), ...(lists.friends ?? [])]);
  return [...book.slice(0, PERSON_CAP), ...all.slice(book.length)];
}

/**
 * Whose memories to read. Nobody chosen: the option people. Otherwise the chosen people inside the
 * option's uncapped set, the reader excluded. [] means "Nothing from the people you chose" (read
 * no calendar). null means the option's set is not known yet.
 */
export function memoryAuthors({ lists, option, chosen, favourites }) {
  if (!chosen || chosen.length === 0) return optionPeople(lists, option, favourites);
  const all = optionIds(lists, option, favourites);
  if (!all) return null;
  const inOption = new Set(all);
  return unique(chosen).filter((id) => id !== lists.self && inOption.has(id));
}

/**
 * Tags above the list. `names` maps id -> first name as the grid shows it. Everyone has no tag.
 * @returns {Array<{kind: 'option'|'people', label: string}>}
 */
export function filterTags({ option, chosen, names }) {
  const tags = [];
  if (option && option !== 'everyone') tags.push({ kind: 'option', label: HOME_FILTER_OPTIONS[option] });
  const list = chosen ?? [];
  if (list.length > 0) {
    const label = list.length <= 2
      ? list.map((id) => names?.[id] || UNKNOWN).join(', ')
      : `${list.length} people`;
    tags.push({ kind: 'people', label });
  }
  return tags;
}

/** The panel's bottom button. */
export const showButtonText = (count) => homeShowButton(count);

/**
 * Choose or unchoose one person. A tap that would make a 51st changes nothing and says
 * `limitReached` (the caller shows "Up to 50 people").
 */
export function toggleChosen(chosen, id) {
  if (chosen.includes(id)) return { chosen: chosen.filter((c) => c !== id), limitReached: false };
  if (chosen.length >= MAX_CHOSEN) return { chosen, limitReached: true };
  return { chosen: [...chosen, id], limitReached: false };
}
