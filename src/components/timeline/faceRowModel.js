/**
 * 094 T010 (T009 review follow-up): the face row's rules, in one pure module that both the
 * Classic `PeopleRail` and the New `screenStyles/timeline/FaceRow` draw from, so the two looks
 * cannot drift apart. No React here. It lives beside `PeopleRail` (not under `screenStyles/`) so
 * `PeopleRail` can import it without an import cycle.
 *
 * The rules are `PeopleRail`'s own, moved here unchanged (see that file's header for why each is
 * the way it is):
 * <ul>
 *   <li>the window is `visible` wide (anything not a positive integer means {@link VISIBLE}),
 *   and the asked-for start is clamped to `[0, steps.length - width]`, so a window left pointing
 *   past a line that got shorter shows the last three rather than nothing;</li>
 *   <li>a line shorter than the window is padded with empty places (`{ person: null }`);</li>
 *   <li>chosen-ness is per column: `chosen[column] === true`, else (no `chosen` array) the column
 *   holding `selectedPersonId`;</li>
 *   <li>with anybody chosen, every other column is dimmed; an `alwaysDimmed` column always is;</li>
 *   <li>the caption names `captionPerson` when given (`null` = nobody; only `undefined` falls
 *   back), else the first chosen person, else the first person on the row;</li>
 *   <li>the joining line starts and ends on the first and last real face's own centre.</li>
 * </ul>
 */

/** How many generations are on screen at once (the web's own `LineageRail.VISIBLE`, and
 * `useSameYearData.SAME_YEAR_COLUMNS`). Depth is not capped; the window moves. */
export const VISIBLE = 3;

/** "1992 – present", or "1940 – 2019" once the server sends a death year (research R12). The
 * backend writes a literal `0` for an unknown year, which `!person?.birthYear` reads as unknown. */
export function lifespan(person) {
  if (!person?.birthYear) return '';
  return person.deathYear
    ? `${person.birthYear} – ${person.deathYear}`
    : `${person.birthYear} – present`;
}

/**
 * Which columns are shown and who is chosen.
 *
 * @param {object} args
 * @param {Array<{person: object|null}>} args.steps the line, newest first.
 * @param {number} [args.visible] how many columns wide.
 * @param {number} args.start the start the caller holds (controlled `window`, or its own).
 * @param {boolean[]} [args.chosen] one boolean per column.
 * @param {boolean[]} [args.alwaysDimmed] one boolean per column, dimmed unconditionally.
 * @param {string|null} [args.selectedPersonId] read only when `chosen` is not an array.
 * @param {object|null} [args.captionPerson] the caller's own answer for the caption.
 * @returns {{start: number, maxStart: number, columns: Array<{column: number, depth: number,
 *   person: object|null, step: object, chosen: boolean, dimmed: boolean}>,
 *   captionPerson: object|null, line: {left: number, right: number}}} `line` is the joining
 *   line's inset from each end, as a fraction of the row's width.
 */
export function faceRowModel({
  steps = [], visible, start: asked, chosen, alwaysDimmed, selectedPersonId, captionPerson,
}) {
  const width = Number.isInteger(visible) && visible > 0 ? visible : VISIBLE;
  const maxStart = Math.max(0, steps.length - width);
  const start = Math.min(Math.max(0, asked), maxStart);
  // Always `width` places wide, padded with empty ones past the end of a shorter line -- the
  // convention `useSameYearData` (036 T006) pads its own `columns` with, so the faces above and
  // the year-cards below stay lined up on a two-person line (036 FR-002, FR-034).
  const inWindow = steps.slice(start, start + width);
  const shown = inWindow.length >= width
    ? inWindow
    : inWindow.concat(Array.from({ length: width - inWindow.length }, () => ({ person: null })));

  // Chosen-ness is kept by column (036 research R3), so a marking stays with its column when the
  // parent or the window changes. 033's caller says it by person (`selectedPersonId`), read as
  // "the column this person stands in", never as a rule about how many may be chosen.
  const isChosen = (column, person) => {
    if (Array.isArray(chosen)) return chosen[column] === true;
    if (selectedPersonId === undefined || selectedPersonId === null) return false;
    return Boolean(person) && person.personId === selectedPersonId;
  };
  const anyChosen = shown.some((step, column) => isChosen(column, step.person));

  const columns = shown.map((step, column) => {
    const person = step.person || null;
    const chosenHere = isChosen(column, person);
    // 041 T014 fix round 1 (FR-013): an `alwaysDimmed` column is dimmed whatever `anyChosen` says,
    // so a permanently unchoosable column never reads as undimmed once nobody else is chosen.
    const forcedDim = Array.isArray(alwaysDimmed) && alwaysDimmed[column] === true;
    return {
      column,
      depth: start + column,
      person,
      step,
      chosen: chosenHere,
      dimmed: forcedDim || (anyChosen && !chosenHere),
    };
  });

  // The caller's answer wins (it alone can name somebody a generation arrow has scrolled off the
  // row -- 036 T010 fix round 1, Important 3); else the first chosen, else the first on the row.
  const captioned = captionPerson !== undefined
    ? captionPerson
    : (columns.find((c) => c.chosen)?.person || columns[0]?.person || null);

  // The line joins faces, so it stops at the last real face rather than running into empty places.
  const count = columns.length;
  const faces = columns.filter((c) => c.person).map((c) => c.column);
  const first = faces.length ? faces[0] : 0;
  const last = faces.length ? faces[faces.length - 1] : count - 1;
  const line = { left: (first + 0.5) / count, right: (count - last - 0.5) / count };

  return {
    start, maxStart, columns, captionPerson: captioned, line,
  };
}

export default faceRowModel;
