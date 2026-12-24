/**
 * 078 (FR-003, FR-008, US5): the households Family draws, worked out each render from the family
 * the screen already loaded -- nothing here is stored or fetched (Principle II).
 *
 * A household is one Branch card as the screen already groups it: a head, their partner and their
 * children (`toBranchData`'s `branches`, in that order), or one List card (`toListData`'s
 * `families`). `index` is its position in the list shown, and its colour comes from
 * `householdColour(palette.primary, index, palette.surface)`, so the same family gives the same
 * households in the same order, coloured by the same steps, as the web.
 */
import { householdColour, householdTint, householdTintWriting } from '../../theme/householdColours';
import { shortName } from '../../utils/shortName';

/**
 * The one id a person's drawn face is picked by, in every view: their account id when they have
 * one, else their box id. The account id comes first because Everyone has people with an account
 * and no box at all; a person with both gets the account id everywhere, so their face never changes
 * between Branch, List and Everyone.
 */
export function faceIdOf(person) {
  return person?.linkedUserId || person?.userId || person?.id || person?.boxId || null;
}

/** A name as Family shows it on a row: "Lina Y. Barakat" (the 027 short-name rule). */
export function displayName(name) {
  const { first, rest } = shortName(name);
  return [first, rest].filter(Boolean).join(' ');
}

const surnameOf = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  return parts.length > 1 ? parts[parts.length - 1] : null;
};

/** "Hassan household"; the head's name when two households share a surname, or there is none. */
function householdNames(heads) {
  const surnames = heads.map((h) => surnameOf(h?.name));
  return heads.map((h, i) => {
    const surname = surnames[i];
    const shared = surname && surnames.filter((s) => s === surname).length > 1;
    const base = surname && !shared ? surname : displayName(h?.name) || 'Unknown';
    return `${base} household`;
  });
}

export const peopleCount = (n) => (n === 1 ? '1 person' : `${n} people`);

/**
 * @param {Array} units Branch `branches` or List `families` ({ id, name, spouse, children })
 * @param {{primary: string, surface: string, text: string}} palette the look in force
 * @returns {Array<{key, name, head, spouse, children, people, index, colour, tint, writing}>}
 */
export function householdsOf(units, palette) {
  const list = Array.isArray(units) ? units : [];
  const names = householdNames(list);
  return list.map((unit, index) => {
    const colour = householdColour(palette.primary, index, palette.surface);
    const children = Array.isArray(unit.children) ? unit.children : [];
    return {
      key: unit.id,
      name: names[index],
      head: unit,
      spouse: unit.spouse || null,
      children,
      people: [unit, ...(unit.spouse ? [unit.spouse] : []), ...children],
      index,
      colour,
      tint: householdTint(colour, palette.surface),
      writing: householdTintWriting(colour, palette),
    };
  });
}

/** The key of the household a person is drawn in, or null. */
export function householdKeyOf(households, personId) {
  if (personId == null) return null;
  const found = households.find((h) => h.people.some((p) => p?.id === personId));
  return found ? found.key : null;
}
