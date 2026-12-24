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
import { contrastRatio } from '../../theme/journalLook';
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

/**
 * A household's name, "Layla's Family": the family name the phone already shows -- the household
 * journal's title and group name (`familyTapRouting.householdRouteParams`, the FamilySummary title).
 * One expression, used by all three.
 */
export function familyNameOf(name) {
  return `${String(name ?? '').split(' ')[0]}'s Family`;
}

export const peopleCount = (n) => (n === 1 ? '1 person' : `${n} people`);

/**
 * @param {Array} units Branch `branches` or List `families` ({ id, name, spouse, children })
 * @param {{primary: string, surface: string, text: string}} palette the look in force
 * @returns {Array<{key, name, head, spouse, children, people, index, colour, tint, writing, selected}>}
 */
export function householdsOf(units, palette) {
  const list = Array.isArray(units) ? units : [];
  return list.map((unit, index) => {
    const colour = householdColour(palette.primary, index, palette.surface);
    const children = Array.isArray(unit.children) ? unit.children : [];
    const tint = householdTint(colour, palette.surface);
    return {
      key: unit.id,
      name: familyNameOf(unit.name),
      head: unit,
      spouse: unit.spouse || null,
      children,
      people: [unit, ...(unit.spouse ? [unit.spouse] : []), ...children],
      index,
      colour,
      tint,
      writing: householdTintWriting(colour, palette),
      selected: selectedOnTint(colour, tint, palette),
    };
  });
}

/** A couple or a parent: a unit with a partner or children (the web's `isRealFamily`). */
const isHousehold = (unit) => !!unit?.spouse || (Array.isArray(unit?.children) && unit.children.length > 0);

/**
 * 078 final review (P3, FR-005, FR-014): the List's colours, one entry per List card, in order.
 *
 * The phone's List lists every unit `toListData` builds, a person on their own included, exactly
 * as release/1.0 did (FR-015: who is shown, and in what order, is unchanged). Only couples and
 * parents are households: they are numbered among themselves, in list order, so they get the same
 * colours as the web's List, which lists exactly those. A person on their own takes no household
 * colour (else seven children and siblings ahead of the couples used up the colours and the
 * viewer's couple came out purple): a plain card from the look's own panel and line colours.
 *
 * @returns {Array} `householdsOf` entries for couples and parents; `{ key, index: null, ... }` for
 *   a person on their own
 */
export function listHouseholdsOf(units, palette) {
  const list = Array.isArray(units) ? units : [];
  const households = householdsOf(list.filter(isHousehold), palette);
  let next = 0;
  return list.map((unit) => {
    if (isHousehold(unit)) {
      next += 1;
      return households[next - 1];
    }
    return {
      key: unit.id,
      index: null,
      colour: palette.lineGrey,
      tint: palette.surface,
      writing: palette.text,
      selected: selectedOnTint(palette.primary, palette.surface, palette),
    };
  });
}

const FILL_STEP = 1.15; // a fill that shows against what is behind it (the look tests' rule)
const MARK_CONTRAST = 3; // an outline, a non-text mark

/**
 * 078 FR-004/FR-019: how the selected row is marked on a household's tint, from the look's own
 * values. The fill is the panel (`surface`) where it shows on the tint (White), else the lifted
 * `segmentActive` (Dark, where the panel all but vanishes into the dark tint). The outline is the
 * household colour where it reads at 3:1 on the tint (White), else `primaryText`.
 */
export function selectedOnTint(colour, tint, palette) {
  const backgroundColor = contrastRatio(palette.surface, tint) >= FILL_STEP ? palette.surface : palette.segmentActive;
  const borderColor = contrastRatio(colour, tint) >= MARK_CONTRAST ? colour : palette.primaryText;
  return { backgroundColor, borderColor };
}

/** The key of the household a person is drawn in, or null. */
export function householdKeyOf(households, personId) {
  if (personId == null) return null;
  const found = households.find((h) => h.people.some((p) => p?.id === personId));
  return found ? found.key : null;
}
