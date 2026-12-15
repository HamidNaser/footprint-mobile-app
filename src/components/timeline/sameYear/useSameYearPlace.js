/**
 * 036 T007: Same Year's own place -- `data-model.md`'s "Held while the app is open" table, for the
 * Same Year side, and every transition between those states (FR-006, FR-017, FR-019, FR-023,
 * FR-024, FR-029).
 *
 * <p>
 * It is the third of `sy/`'s three non-visual files and the only one that <i>decides</i> anything:
 * `sameYearModel.js` (T003/T004) holds the rules as pure functions, `useSameYearData.js` (T006)
 * holds the reads, and this holds the one thing neither of them may -- what the reader has done so
 * far. Nothing here fetches, and nothing here draws: `SameYear.js` (T012) mounts it once and hands
 * `window`, `chosen`, `only` and `year` down to `useSameYearData`, which is <i>told</i> all four.
 * </p>
 *
 * <h3>⚠ How T012 wires the two hooks: `columns` comes back through a ref, one render behind</h3>
 * <p>
 * Read as a pair, the two hooks look circular, and T012 should not have to discover that for
 * itself. This hook takes `columns` and hands out `chosen`/`only`/`year`; `useSameYearData` takes
 * `chosen`/`only`/`openYear` and <b>derives `columns` itself</b> (from `line` and `window`). So
 * neither can be called first on a fresh render and be given the other's finished answer.
 * </p>
 * <p>
 * <b>The wiring that resolves it, and the one T012 must use:</b> call `useSameYearPlace` first with
 * the <i>previous</i> render's `columns`, held in a ref that the holder writes after
 * `useSameYearData` has run:
 * </p>
 * <pre>
 *   const columnsRef = useRef([]);                                  // the holder's own ref
 *   const place = useSameYearPlace({ columns: columnsRef.current }); // last render's columns
 *   const data  = useSameYearData({ window, chosen: place.chosen, only: place.only,
 *                                   openYear: place.year, ... });
 *   columnsRef.current = data.columns;                              // during render, for the next
 * </pre>
 * <p>
 * The one-render lag is benign, and deliberately so. `columns` changes only when the line or the
 * window changes -- never on a tap -- so a tap is always applied against the columns the reader was
 * looking at when they tapped. And both places this hook reads `columns` fail safe on a
 * one-render-stale array: {@link normalizeChosen} re-answers every render, so a column that has just
 * gained or lost a person is corrected on the very next one (which the new `columns` itself
 * triggers), and {@link holdsPerson} refusing a column that is stale-empty means a tap does nothing
 * rather than storing an `only` pointing at nobody. What must <b>not</b> be done is to close the
 * loop with an effect that writes `columns` into state: that is the reset-while-mounted failure
 * FR-029 forbids (below).
 * </p>
 *
 * <h3>What it holds, and what it deliberately does not</h3>
 * <p>
 * Exactly `data-model.md`'s rows that belong to Same Year: `chosen`, `year`, `month`, `only`,
 * `showAllFor`, `openEntryId`, `selection`, `dismissed` and the two scroll offsets. Four
 * rows of that table are <b>not</b> here, each for its own reason:
 * </p>
 * <ul>
 *   <li><b>`tab`</b> (`photos` or `map`) is `SameYearPhotos`' own `useState`, and that is the
 *   whole of it. T030 settled this deliberately -- FR-029's list of what must survive does not
 *   name it, the survival it does owe holds anyway because that component stays mounted, and
 *   Generations' own `YearMedia.js` keeps the same choice locally -- and recorded that
 *   `data-model.md`'s row owed a one-line correction rather than the behaviour changing, which
 *   docsync 036-Q1.1 applied.
 *   <b>This file implemented it as well</b>, as a `tab` field, a `setTab` case and three
 *   accessors, and nothing ever called any of them: the screen was driven entirely by the
 *   component's own copy. Fix round 1 (final review, Minor 7) removed the unused half, which
 *   finishes T030's decision rather than reversing it -- two sources of truth for one documented
 *   row is a trap for whoever touches this next, and the dead one is the trap.</li>
 *   <li><b>`mode`</b> (`generations` or `sameYear`) is the switch between the two sides, above both
 *   of them -- `TimelineScreen` owns it, and owning it here would make Same Year the thing that
 *   decides whether Same Year is on screen.</li>
 *   <li><b>`lineage`</b> is `useLifelineChain`'s own (033 T005), reached through
 *   `useSameYearData().line` -- a second copy here could disagree with the line actually read.</li>
 *   <li><b>`window`</b> -- which three steps of the line are the columns -- is `PeopleRail`'s own
 *   (T008), shared with Generations' rail and passed into `useSameYearData` beside `chosen`.
 *   It is held by whoever mounts this hook, which is the same component and therefore the same
 *   lifetime; FR-029 keeps it for exactly the same reason this file's own state is kept (R11,
 *   below).</li>
 *   <li><b>`depth`</b> is Generations' alone (`data-model.md` says so in the row itself).</li>
 * </ul>
 *
 * <h3>Every rule that already exists is called, never restated</h3>
 * <p>
 * The choosing rules (FR-003) are T003's, and the selection rules (FR-010, FR-018) are T004's.
 * This file holds the state they act on and applies their answers -- it re-derives none of them:
 * </p>
 * <ul>
 *   <li>{@link toggleChosen} / {@link normalizeChosen} / {@link isLastChosenPerson} -- "any one,
 *   two or three", "the last chosen person stays chosen", "if no column that has a person is
 *   chosen, all are". `chosen` is held raw and read through `normalizeChosen`, so a line that
 *   changes under a held state (a mother/father switch, the window moving back) is corrected on
 *   the next render rather than by an effect that writes state back and has to settle.</li>
 *   <li>{@link stepSelection}, {@link selectMedia}, {@link focusPerson},
 *   {@link reconcileSelection} -- the large photo's ‹ ›, a tapped photo, a tapped face, and the
 *   selection made to fit the period now on screen.</li>
 *   <li>{@link previousYearWithSomething} / {@link nextYearWithSomething} -- which year ‹ › and a
 *   sideways swipe move to (FR-024). The caller passes `listedYears`' own answer in, so this file
 *   needs no reads of its own.</li>
 *   <li>{@link pickedMonth} -- what counts as a month at all. `tapRow`'s answer (FR-018) is
 *   <i>applied</i> through {@link applyRowTap}, rather than recomputed here: a row tap moves the
 *   selection and the shown month together, and T004 is where that is decided.</li>
 * </ul>
 *
 * <h3>FR-029: how the place survives, and why there is no persistence code here</h3>
 * <p>
 * `research.md` R11 settles it: "The Timeline tab stays mounted, and `033` keeps its place in
 * `TS` state. <b>Decision:</b> `SameYear` is mounted on first use and then only hidden, so each
 * side keeps its state and scroll (FR-029). Nothing is written to disk." `AppNavigator.js`'s
 * `MainTabs` sets no `unmountOnBlur` on any tab, which is the same property 033 T016 already
 * leans on in `TimelineScreen.js`'s own header ("FR-022 needs no restore code here, because there
 * is nothing to restore"). So plain `useReducer`/`useRef` state in a component that is hidden
 * rather than unmounted <i>is</i> the mechanism, and this hook adds nothing to it.
 * </p>
 * <p>
 * <b>What that leaves this file responsible for is the opposite failure</b>: resetting its own
 * state when nothing asked it to. A hook that re-derives `chosen` in an effect, or clears the
 * selection when its inputs change identity, loses the place while staying perfectly mounted --
 * which is why there is no `useEffect` in this file at all, and why
 * `__tests__/useSameYearPlace.test.js` pins both "nothing is reset by a re-render" and "it does
 * not re-render itself once it has settled".
 * </p>
 * <p>
 * The two scroll offsets are a `useRef`, not state, for the reason `TimelineScreen.js`'s own
 * `scrollRef` is one: a list reporting its own position must never itself cause a render. They are
 * mutated in place, never replaced, so the `scroll` object handed out by the last render stays the
 * live one between renders.
 * </p>
 *
 * <h3>Judgment calls</h3>
 * <ul>
 *   <li><b>"Open one card" (FR-006) and "show one person" (FR-017) are the same `only` field.</b>
 *   `data-model.md` has exactly one row for it -- "`only`: one column shown alone, or none" -- and
 *   both requirements describe that one state reached from two places: a card on the list of years
 *   (which also opens the year, {@link openCard}) and a face beside a listed memory on the year
 *   page already open ({@link showOnlyPerson}). FR-006's "a way back to everyone chosen" and
 *   FR-017's "Show all three, or the equivalent for two chosen" are likewise one move,
 *   {@link showEveryoneChosen}, which clears `only` and nothing else -- `chosen` was never touched
 *   on the way in, so the set it returns to is exactly the set that was chosen before.</li>
 *   <li><b>⚠ `only` is not "draw one row": FR-017's dimmed rows are drawn from `chosen`, not from
 *   `shownColumns`.</b> The two readings of `only` are different, and T027 built the second one as
 *   `sameYearModel.js`'s {@link chosenColumns} -- handed out by `useSameYearData` as
 *   `chosenPeople`, drawn by `SameYearPhotos`' rows, and read for, so a dimmed row has its own
 *   photos to show.
 *   <ul>
 *     <li>The <b>list, the photos and the map</b> do collapse to the one person:
 *     `shownColumns(columns, chosen, only)` answers with exactly that one column while `only` is
 *     set, which is FR-017's "the map limited to that person" and the limited list.</li>
 *     <li>The <b>photo rows</b> do not. FR-017 and US6-4 say "the other <i>chosen</i> rows are
 *     dimmed", and T027 says "other photo rows dimmed" -- a dimmed row is still a drawn row, and
 *     `shownColumns` having answered with one column leaves nothing to dim. So <b>draw a row per
 *     column of `chosen`</b> (the hook's own already-normalised `chosen`, not the raw state), and
 *     use `only` to say which single one of them is <i>not</i> dimmed. `only === null` is "none
 *     dimmed". T027 built it this way, and a dimmed row is live: a tap in one makes that person
 *     the one shown alone, through {@link showOnlyPerson} again.</li>
 *   </ul>
 *   Both values are handed out for exactly this reason: nothing further is held, but the renderer
 *   must read the right one of the two.</li>
 *   <li><b>‹ Years clears `only` -- a requirement, not a judgment.</b> FR-004's list of years shows
 *   a card per chosen person, and `shownColumns` would collapse that to a single column for as long
 *   as `only` survived the close. So {@link closeYear} clears it, and the list of years is always
 *   the chosen people's. (The way back <i>within</i> an open year is {@link showEveryoneChosen},
 *   which is the same clearing without leaving the year.)</li>
 *   <li><b>Leaving the person shown alone out of the chosen people clears `only`.</b> Otherwise a
 *   face tapped off in the rail would stay the one person on screen (`shownColumns` reads `only`
 *   first), which is a state no tap asked for. The reverse is deliberately not done: a `showAllFor`
 *   whose person is left out is kept, because {@link personFullList} already answers `null` for it
 *   and choosing that person again then returns their open list, which is what FR-029 is for.</li>
 *   <li><b>A different year opens on its whole year (FR-024) is implemented as a property of
 *   changing the year, not of the ‹ › buttons.</b> Every route to another year -- a tapped year, a
 *   tapped card, ‹ ›, a sideways swipe, a month of another year picked in the calendar -- goes
 *   through {@link openYear}, so there is one place the rule lives and no route can miss it. The
 *   exception the requirement names ("unless a month of it was picked") is the explicit
 *   `{ month }`, which is how FR-022's "picking a month of another year MUST open that year and
 *   then that month" arrives.</li>
 *   <li><b>A year change closes the open memory and the full list, empties the dismissals and
 *   starts the year's list at the top; it keeps `only` and the selection.</b> The first four
 *   belong to the year that was open (033's `HighlightList` clears its own `dismissedByKey` on a
 *   year change for the same reason, and an `openEntryId` from another year has no row to open
 *   under). The last two are the reader's own standing choices -- who they are reading, and whose
 *   photo is large -- and FR-024 asks for a different year, not a different
 *   reader. {@link reconcileSelection} is what makes a kept selection fit the new year's photos,
 *   and since fix round 1 (final review, Important) it is actually <b>called</b>:
 *   {@link reconcilePhotos} is reported from `SameYearPhotos`, which is the one place that knows
 *   which photos the new period holds. Before that it was built, documented, tested and dead, and
 *   the price was the first ‹ or › after any year or month change moving nothing on screen.</li>
 *   <li><b>Going back to the list of years clears the month.</b> A month belongs to the year it was
 *   picked of, and FR-004's list of years is not limited by one; re-opening the year then gets
 *   FR-024's safe default, its whole year. <b>The year's scroll offset is the one thing ‹ Years does
 *   not take with it</b>: it is reset when the year actually <i>changes</i>, and "changes" is
 *   measured against the last year that was <i>opened</i> ({@link noteYearChange}), never against
 *   `state.year` -- which passes through `null` on every close, and would make ‹ Years and straight
 *   back into the same year count as a year change and lose the reader's place. That matches 033,
 *   whose `useTimelineYear` holds no cache entry for a closed year at all and so restores the stored
 *   offset when the same year is drawn again. A <i>genuinely</i> different year does start at the
 *   top -- <b>a judgment, since `data-model.md` states no reset rule for the scroll offsets at
 *   all</b> (033's own table resets them only "when person changes", and `TimelineScreen.js`
 *   accordingly keeps the year's offset across a year-to-year move) -- because a year opening
 *   part-way down a list belonging to the year before it is the worse of the two. The list of
 *   years' own offset, the one FR-029's "going back to the list" is actually about, is never
 *   touched by any of this.</li>
 *   <li><b>`dismissed` is `Map<dismissKey, entryId|null>`</b>, the same shape (and the same
 *   `prev`-identity contract) as `HighlightList.js`'s own `dismissedByKey`. It is held here rather
 *   than in a list because FR-020 binds it: "A 'Not for me' or its Undo MUST apply to every row on
 *   the page showing the same pick" -- and Same Year's page has three people's lists on it.
 *   <b>T026 wired it</b>: `SameYear.js` hands this map, {@link dismiss} and {@link restore} to
 *   `SameYearList`, which draws `DismissedPlaceholder` in place of <i>every</i> row whose
 *   `reason.dismissKey` is in it, in whichever column, and appends one for a key no row shows any
 *   more. A row reports only once its own write has landed, so a failed "Not for me" records
 *   nothing here and no row moves (FR-028).</li>
 * </ul>
 */

import { useCallback, useMemo, useReducer, useRef } from 'react';

import {
  EMPTY_SELECTION,
  SOMETIME,
  focusPerson,
  isLastChosenPerson,
  nextYearWithSomething,
  normalizeChosen,
  pickedMonth,
  previousYearWithSomething,
  reconcileSelection,
  selectMedia,
  stepSelection,
  toggleChosen,
} from './sameYearModel';

/** The two scroll offsets of that table's last row: "the list of years and the year's list". */
export const SAME_YEAR_SCROLLS = Object.freeze({ YEARS: 'years', YEAR: 'year' });

/** `view` is not a held state: the list of years is simply "no year open". Derived rather than
 * stored so the two can never disagree (033 keeps a separate `view`, and has to reset it). */
export const SAME_YEAR_VIEW = Object.freeze({ YEARS: 'years', YEAR: 'year' });

/** Whether a column index exists and holds a person -- the same test `sameYearModel.js`'s own
 * (unexported) `personAt` makes, applied here so that `only` and `showAllFor` are never set to a
 * column with nobody in it. `shownColumns` and `personFullList` both ignore such a value anyway;
 * refusing to store it keeps the two from having to. */
function holdsPerson(columns, column) {
  if (!Array.isArray(columns)) return false;
  if (!Number.isInteger(column) || column < 0 || column >= columns.length) return false;
  return Boolean(columns[column]);
}

/** A starting month for a full list: one of twelve, `SOMETIME` (the group a count line under
 * "Sometime in {year}" names), or `null` for the top of the list -- exactly the three things
 * {@link personFullList} reads from `showAllFor.month`. */
function startingMonth(month) {
  if (month === SOMETIME) return SOMETIME;
  return pickedMonth(month);
}

/** The state at first: everything chosen (as `null` read through `normalizeChosen`), no year open.
 * A function, not a constant, so each mounted hook gets its own `dismissed` Map. */
function initialPlace() {
  return {
    // Held raw and read through `normalizeChosen` -- `null` is "nothing chosen by hand yet", which
    // normalises to every column chosen (FR-003's "All MUST be chosen at first") for a line of any
    // width, including the empty one this starts on before the chain has landed.
    chosen: null,
    year: null,
    month: null,
    only: null,
    showAllFor: null,
    openEntryId: null,
    selection: EMPTY_SELECTION,
    dismissed: new Map(),
  };
}

/**
 * Changing the open year, in one place -- FR-024's "A different year MUST open on its whole year
 * unless a month of it was picked", and everything a year change takes with it (see this file's own
 * judgment calls). `month` is the month picked <i>as part of this move</i>, or `null` for "no month
 * was named", which keeps the month only when the year is not actually changing.
 */
function openedYear(state, year, month) {
  if (!Number.isInteger(year)) return state; // not a year: changing nothing beats emptying the page
  const asked = pickedMonth(month);
  const sameYear = state.year === year;
  const nextMonth = asked !== null ? asked : (sameYear ? state.month : null);

  if (sameYear) {
    return nextMonth === state.month ? state : { ...state, month: nextMonth };
  }

  return {
    ...state,
    year,
    month: nextMonth,
    showAllFor: null,
    openEntryId: null,
    dismissed: state.dismissed.size === 0 ? state.dismissed : new Map(),
  };
}

function reducer(state, action) {
  switch (action.type) {
    case 'chooseColumn': {
      const next = toggleChosen(state.chosen, action.columns, action.column);
      // `toggleChosen` answers with the state it was given, unchanged, for every tap that changes
      // nothing: a column that is not there, a column with nobody in it, and the refused tap on the
      // last chosen person (FR-003).
      if (next === state.chosen) return state;
      const only = state.only !== null && next[state.only] !== true ? null : state.only;
      return { ...state, chosen: next, only };
    }

    case 'openYear':
      return openedYear(state, action.year, action.month);

    case 'openCard': {
      const opened = openedYear(state, action.year, action.month);
      if (!holdsPerson(action.columns, action.column)) return opened;
      return opened.only === action.column ? opened : { ...opened, only: action.column };
    }

    case 'closeYear': {
      if (state.year === null
        && state.month === null
        && state.only === null
        && state.showAllFor === null
        && state.openEntryId === null
        && state.dismissed.size === 0) {
        return state;
      }
      return {
        ...state,
        year: null,
        month: null,
        only: null,
        showAllFor: null,
        openEntryId: null,
        dismissed: state.dismissed.size === 0 ? state.dismissed : new Map(),
      };
    }

    case 'pickMonth': {
      const next = pickedMonth(action.month);
      return next === state.month ? state : { ...state, month: next };
    }

    case 'tapMonthHeading': {
      // FR-023: "**See whole year**, or tapping the picked month's heading again, MUST restore the
      // whole year." A heading that is not a month at all ("Sometime in {year}") limits nothing, so
      // tapping it is the whole year too.
      const tapped = pickedMonth(action.month);
      const next = tapped === null || tapped === state.month ? null : tapped;
      return next === state.month ? state : { ...state, month: next };
    }

    case 'showOnly': {
      if (!holdsPerson(action.columns, action.column)) return state;
      return state.only === action.column ? state : { ...state, only: action.column };
    }

    case 'showEveryone':
      return state.only === null ? state : { ...state, only: null };

    case 'showAllFor': {
      if (!holdsPerson(action.columns, action.column)) return state;
      const month = startingMonth(action.month);
      // The same offer tapped twice is the same state, by identity: `personFullList` reads this
      // object, and handing it a fresh one would re-open a list that is already open at that very
      // month -- scrolling it back to `startIndex` under the reader (FR-016).
      if (state.showAllFor?.column === action.column && state.showAllFor.month === month) {
        return state;
      }
      return { ...state, showAllFor: { column: action.column, month } };
    }

    case 'backToHighlights':
      return state.showAllFor === null ? state : { ...state, showAllFor: null };

    case 'openMemory': {
      // FR-019: "A memory MUST open in place under its row, one at a time" -- a new one replaces
      // whichever was open, rather than opening beside it.
      const entryId = action.entryId || null;
      const next = action.toggle && entryId !== null && state.openEntryId === entryId
        ? null
        : entryId;
      return next === state.openEntryId ? state : { ...state, openEntryId: next };
    }

    case 'selection': {
      const next = action.apply(state.selection);
      return next === state.selection ? state : { ...state, selection: next };
    }

    case 'rowTap': {
      // T004's `tapRow` answers with the selection and the shown month together, because FR-018 is
      // one move: "make its first photo its owner's shown photo ... and changing the shown month if
      // needed. A year-only row returns to the whole year."
      const month = pickedMonth(action.month);
      const selection = action.selection || state.selection;
      if (month === state.month && selection === state.selection) return state;
      return { ...state, month, selection };
    }

    case 'dismiss': {
      // `HighlightList.js`'s own `handleDismissed`, to the letter: a first dismissal of a key wins,
      // and a repeat of one already held changes nothing (so an Undo that has not landed yet is
      // never overwritten by a second report of the same dismissal).
      if (!action.key) return state;
      if (state.dismissed.has(action.key)) return state;
      const dismissed = new Map(state.dismissed);
      dismissed.set(action.key, action.entryId ?? null);
      return { ...state, dismissed };
    }

    case 'restore': {
      if (!state.dismissed.has(action.key)) return state;
      const dismissed = new Map(state.dismissed);
      dismissed.delete(action.key);
      return { ...state, dismissed };
    }

    default:
      return state;
  }
}

/**
 * Same Year's place: what the reader has done, and the transitions that change it.
 *
 * @param {object} [options]
 * @param {Array<object|null>} [options.columns] the three columns now on screen, each a person or
 *   `null` -- `useSameYearData().columns`. Only ever read: this hook holds no line of its own, and
 *   the columns are what the choosing rules are applied against (research R3 keeps chosen-ness by
 *   column, not by person, so a column that gains a person gains them already chosen).
 * @returns {object} see the `return` at the end of this file.
 */
export function useSameYearPlace(options) {
  const { columns = [] } = options || {};

  const [state, dispatch] = useReducer(reducer, undefined, initialPlace);

  // The live `columns` and the live state, for the transitions below -- so every one of them is a
  // stable callback (`[]`) reading the latest render's own values, rather than the ones the render
  // that created it closed over. The same during-render ref assignment `useSameYearData.js` makes
  // for `columnKeysRef`. What this is not is a view of a dispatch that has not been rendered yet:
  // two transitions fired in one tick both read the state as of the last render, which is why the
  // only things read through it are a year comparison and a selection, and why every rule that
  // depends on the state it changes lives in the reducer instead.
  const columnsRef = useRef(columns);
  columnsRef.current = columns;
  const stateRef = useRef(state);
  stateRef.current = state;

  // The list of years' and the open year's own scroll offsets (`data-model.md`'s last row). A ref,
  // never state: see this file's header, and `TimelineScreen.js`'s own `scrollRef`. Mutated in
  // place, so the object handed out by the last render is always the live one.
  const scrollRef = useRef({ years: 0, year: 0 });

  /** What is on screen, per FR-003 and research R3 -- the held state made to fit the columns. Keyed
   * on which columns hold a person rather than on the `columns` array's identity, so that a holder
   * re-rendering with a fresh array of the same people hands out the same `chosen` array it did
   * before (an unstable identity here would reach `useSameYearData` and every memo below it). */
  const columnsKey = (Array.isArray(columns) ? columns : [])
    .map((person) => (person ? (person.personId || person.id || 'person') : ''))
    .join('|');
  const chosen = useMemo(
    () => normalizeChosen(state.chosen, columnsRef.current),
    // `columnsRef.current` is what is read, and `columnsKey` is what says it changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.chosen, columnsKey],
  );

  // -------------------------------------------------------------------------------------------
  // Choosing by column (FR-003).
  // -------------------------------------------------------------------------------------------

  const toggleColumn = useCallback((column) => {
    dispatch({ type: 'chooseColumn', columns: columnsRef.current, column });
  }, []);

  const isLastChosen = useCallback(
    (column) => isLastChosenPerson(state.chosen, columns, column),
    [state.chosen, columns],
  );

  // -------------------------------------------------------------------------------------------
  // The open year, and moving between years (FR-006, FR-022, FR-024).
  // -------------------------------------------------------------------------------------------

  /** The last year that was <i>opened</i>, which is not the same as the year that is open: a close
   * sets `state.year` to `null` and leaves this alone. It is what {@link noteYearChange} compares
   * against, so that ‹ Years and straight back into the same year is not counted as a year change.
   */
  const lastOpenedYearRef = useRef(null);

  /** Resets the open year's own scroll offset when the year actually changes -- a different year's
   * list starts at the top, where the one left stays where it was (FR-029). The list of years'
   * offset is never touched here: it is the place ‹ Years returns to.
   *
   * <p>Measured against the last year <b>opened</b>, never against `state.year`. ‹ Years sets
   * `state.year` to `null`, so comparing with it would make going back to the list of years and
   * straight into the same year a year change, and throw away an offset the reader is about to
   * return to -- where 033 keeps it (its `useTimelineYear` holds no cache entry for a closed year,
   * so the stored offset is restored when that year is drawn again). A genuinely different year
   * still resets, which is the part of the rule that is wanted.</p>
   */
  const noteYearChange = useCallback((year) => {
    if (!Number.isInteger(year)) return;
    if (lastOpenedYearRef.current === year) return;
    lastOpenedYearRef.current = year;
    scrollRef.current.year = 0;
  }, []);

  const openYear = useCallback((year, opts) => {
    if (!Number.isInteger(year)) return;
    noteYearChange(year);
    dispatch({ type: 'openYear', year, month: opts?.month ?? null });
  }, [noteYearChange]);

  const openCard = useCallback((year, column, opts) => {
    if (!Number.isInteger(year)) return;
    noteYearChange(year);
    dispatch({
      type: 'openCard',
      year,
      column,
      columns: columnsRef.current,
      month: opts?.month ?? null,
    });
  }, [noteYearChange]);

  const closeYear = useCallback(() => {
    dispatch({ type: 'closeYear' });
  }, []);

  /**
   * FR-024's ‹ ›, and the sideways swipe that does the same thing: the nearest year before or after
   * the open one in which a shown person has something. `years` is `listedYears`' own answer, which
   * the caller already has -- this hook reads nothing itself.
   *
   * @param {Array<number>} years
   * @param {number} step `1` for › (a later year), `-1` for ‹
   * @returns {number|null} the year moved to, or `null` at the end of the list (nothing changes)
   */
  const stepYear = useCallback((years, step) => {
    const from = stateRef.current.year;
    const next = step > 0
      ? nextYearWithSomething(years, from)
      : previousYearWithSomething(years, from);
    if (next === null) return null;
    noteYearChange(next);
    // No month travels with a step: FR-024's "unless a month of it was picked" is about a month
    // picked *of the year being opened*, which only the calendar can do (FR-022).
    dispatch({ type: 'openYear', year: next, month: null });
    return next;
  }, [noteYearChange]);

  const goToPreviousYear = useCallback((years) => stepYear(years, -1), [stepYear]);
  const goToNextYear = useCallback((years) => stepYear(years, 1), [stepYear]);

  // -------------------------------------------------------------------------------------------
  // The picked month (FR-023).
  // -------------------------------------------------------------------------------------------

  const pickMonth = useCallback((month) => {
    dispatch({ type: 'pickMonth', month });
  }, []);

  const tapMonthHeading = useCallback((month) => {
    dispatch({ type: 'tapMonthHeading', month });
  }, []);

  const seeWholeYear = useCallback(() => {
    dispatch({ type: 'pickMonth', month: null });
  }, []);

  // -------------------------------------------------------------------------------------------
  // One person alone, and the way back (FR-006, FR-017).
  // -------------------------------------------------------------------------------------------

  const showOnlyPerson = useCallback((column) => {
    dispatch({ type: 'showOnly', column, columns: columnsRef.current });
  }, []);

  const showEveryoneChosen = useCallback(() => {
    dispatch({ type: 'showEveryone' });
  }, []);

  // -------------------------------------------------------------------------------------------
  // "and N more" (FR-016).
  // -------------------------------------------------------------------------------------------

  const showAllForPerson = useCallback((column, month) => {
    dispatch({ type: 'showAllFor', column, month, columns: columnsRef.current });
  }, []);

  const backToHighlights = useCallback(() => {
    dispatch({ type: 'backToHighlights' });
  }, []);

  // -------------------------------------------------------------------------------------------
  // The one open memory (FR-019).
  // -------------------------------------------------------------------------------------------

  // Fix round 1 (final review, Minor 7): there was an `openMemory(entryId)` and a `closeMemory()`
  // here as well, each a one-line wrapper on this same reducer case, and neither was ever called by
  // anything but their own tests. The page opens and closes a memory by exactly one route -- a tap
  // on the row, which is a toggle (FR-019's "one at a time", and tapping the open one closes it) --
  // so `toggleMemory` is the whole of what this state needs, and two more names for the same
  // transition were only ever three places for it to drift.
  const toggleMemory = useCallback((entryId) => {
    dispatch({ type: 'openMemory', entryId, toggle: true });
  }, []);

  // -------------------------------------------------------------------------------------------
  // The selection (FR-010, FR-011, FR-012, FR-018) -- T004's own functions, applied.
  // -------------------------------------------------------------------------------------------

  /** FR-010's ‹ › on the large photo: one step within one person's own photos, wrapping. */
  const stepPhoto = useCallback((column, items, step) => {
    dispatch({
      type: 'selection',
      apply: (selection) => stepSelection(selection, column, items, step),
    });
  }, []);

  /** One named photo becomes its owner's selected one, and its owner the large one -- a tapped
   * photo in a row, a tapped map pin (FR-012), and the viewer's own closing photo (FR-011). */
  const selectPhoto = useCallback((column, key) => {
    dispatch({ type: 'selection', apply: (selection) => selectMedia(selection, column, key) });
  }, []);

  /**
   * FR-010: "Tapping a face or name in a row MUST make the large photo theirs, or say why they
   * have none."
   *
   * @returns {{hasPhotos: boolean, noPhotosNote: string}} `focusPerson`'s own answer about the
   *   person, for the caller to draw. Both read `items` alone, so they are the same answer the
   *   dispatched change is made from.
   */
  const focusColumn = useCallback((column, items) => {
    dispatch({
      type: 'selection',
      apply: (selection) => focusPerson(selection, column, items).selection,
    });
    const answer = focusPerson(stateRef.current.selection, column, items);
    return { hasPhotos: answer.hasPhotos, noPhotosNote: answer.noPhotosNote };
  }, []);

  /** The selection made to fit the period now on screen (FR-010's "survives a month change").
   * Safe to call from an effect on every change of the shown people or the shown period:
   * `reconcileSelection` answers with the selection it was given, by identity, when nothing needed
   * changing, and this dispatch then changes no state at all. */
  const reconcilePhotos = useCallback((shown, media) => {
    dispatch({
      type: 'selection',
      apply: (selection) => reconcileSelection(selection, shown, media),
    });
  }, []);

  /** Applies T004's {@link tapRow} answer: FR-018's selection and shown month, as one change. */
  const applyRowTap = useCallback((answer) => {
    if (!answer) return;
    dispatch({ type: 'rowTap', selection: answer.selection, month: answer.month });
  }, []);

  // -------------------------------------------------------------------------------------------
  // Photos | Map (FR-008, FR-012) -- deliberately NOT here. See this file's header.
  // -------------------------------------------------------------------------------------------

  // -------------------------------------------------------------------------------------------
  // Dismissed picks, by dismiss key (FR-020).
  // -------------------------------------------------------------------------------------------

  const dismiss = useCallback((key, entryId) => {
    dispatch({ type: 'dismiss', key, entryId });
  }, []);
  const restore = useCallback((key) => {
    dispatch({ type: 'restore', key });
  }, []);
  // Fix round 1 (final review, Minor 7): an `isDismissed(key)` lived here too, called by nothing.
  // `SameYearList` is handed the `dismissed` map itself and reads it directly -- which it must, since
  // FR-020 makes it draw a placeholder for *every* row whose key is in the map, so it iterates the
  // map rather than asking about one key at a time. A second way to ask the same question is just a
  // second thing to keep in step with the first.

  // -------------------------------------------------------------------------------------------
  // Scroll offsets (FR-029).
  // -------------------------------------------------------------------------------------------

  /** Records one list's own position. Never state, so a scroll cannot cause a render; mutated in
   * place, so the `scroll` object the last render handed out is the live one. */
  const setScrollOffset = useCallback((which, offset) => {
    if (which !== SAME_YEAR_SCROLLS.YEARS && which !== SAME_YEAR_SCROLLS.YEAR) return;
    if (typeof offset !== 'number' || !Number.isFinite(offset)) return;
    scrollRef.current[which] = offset;
  }, []);

  return {
    // --- what is held (`data-model.md`, "Held while the app is open") --------------------------
    /** One boolean per column, `normalizeChosen`'s own answer -- never the raw held state, so what
     * a caller reads is always what is actually on screen (FR-003's floor already applied). */
    chosen,
    /** The open year, or `null` on the list of years. */
    year: state.year,
    /** The picked month (1-12), or `null` for the whole year. */
    month: state.month,
    /** The one column shown alone, or `null` -- a tapped card (FR-006) or a tapped face beside a
     * listed memory (FR-017); the same state either way. `shownColumns(columns, chosen, only)` is
     * what turns it into who is on screen. */
    only: state.only,
    /** `{ column, month }` -- whose full list is open and where it opens, or `null`. What
     * `personFullList` takes. */
    showAllFor: state.showAllFor,
    /** The one open memory's entry id, or `null` (FR-019). */
    openEntryId: state.openEntryId,
    /** `{ keys, largeColumn }` -- per person the chosen photo, and whose photo is large. What
     * `selectedMedia`, `mediaByColumn` and the T004 selection functions take. */
    selection: state.selection,
    /** `Map<dismissKey, entryId|null>` -- the picks dismissed on this page (FR-020). */
    dismissed: state.dismissed,
    /** `{ years, year }`, live: the two scroll offsets. The same object as `scrollRef.current`,
     * mutated in place, so reading it after a scroll needs no render. */
    scroll: scrollRef.current,
    /** The offsets' own ref, for a restore effect that must read them without closing over a
     * render's value ({@link SAME_YEAR_SCROLLS}). */
    scrollRef,
    /** Derived, never held: `years` while no year is open, `year` once one is
     * ({@link SAME_YEAR_VIEW}). */
    view: state.year === null ? SAME_YEAR_VIEW.YEARS : SAME_YEAR_VIEW.YEAR,

    // --- choosing by column (FR-003) ----------------------------------------------------------
    toggleColumn,
    /** Whether this column is the one chosen person left -- where the "at least one stays
     * selected" note belongs, and the one tap {@link toggleColumn} refuses. */
    isLastChosen,

    // --- the open year (FR-006, FR-022, FR-024) -----------------------------------------------
    /** Opens a year for the chosen people. `{ month }` is FR-024's own exception -- a month picked
     * as part of opening it (FR-022's month of another year); without one, a *different* year
     * opens on its whole year and the same year keeps whatever month was picked of it. */
    openYear,
    /** FR-006's tapped card: the same year opening, showing only that person. */
    openCard,
    /** ‹ Years: back to the list of years, for the chosen people. */
    closeYear,
    stepYear,
    goToPreviousYear,
    goToNextYear,

    // --- the picked month (FR-023) ------------------------------------------------------------
    /** The calendar's own pick, and `null` for the whole year. */
    pickMonth,
    /** A tapped month heading: picks it, or -- tapped again on the one already picked, or on
     * "Sometime in {year}", which is no month -- restores the whole year. */
    tapMonthHeading,
    /** The **See whole year** control. */
    seeWholeYear,

    // --- one person alone, and the way back (FR-006, FR-017) ----------------------------------
    showOnlyPerson,
    /** FR-006's "a way back to everyone chosen" and FR-017's **Show all three**: clears `only` and
     * nothing else, so the chosen set it returns to is the one that was chosen all along. */
    showEveryoneChosen,

    // --- "and N more" (FR-016) ----------------------------------------------------------------
    /** Opens one person's full list, at a month, at "Sometime in {year}" ({@link SOMETIME}), or --
     * with no month -- at the top. */
    showAllForPerson,
    /** **Back to highlights**. */
    backToHighlights,

    // --- the one open memory (FR-019) ---------------------------------------------------------
    /** A tapped row opens its memory, and a tap on the one already open closes it. The only
     * route the page has, and so the only one handed out (fix round 1, Minor 7). */
    toggleMemory,

    // --- the selection (FR-010 to FR-012, FR-018) ---------------------------------------------
    stepPhoto,
    selectPhoto,
    focusColumn,
    reconcilePhotos,
    applyRowTap,

    // --- dismissed picks (FR-020) -------------------------------------------------------------
    dismiss,
    restore,

    // --- scroll offsets (FR-029) --------------------------------------------------------------
    setScrollOffset,
  };
}

export default { useSameYearPlace, SAME_YEAR_SCROLLS, SAME_YEAR_VIEW };
