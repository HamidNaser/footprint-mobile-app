/**
 * 036 T006: Same Year's own data layer -- the family line, one overview per person, and, for the
 * open year, the two reads (`highlights` and `all`) each shown person needs, with a status per
 * person, year and view.
 *
 * <p>
 * It is to `sy/` what `tl/useTimelineData.js` (033 T005) is to the Generations side, and it holds
 * exactly the reads `contracts/server-reads.md` lists for this feature -- no new request and no
 * server change:
 * </p>
 * <ul>
 *   <li><b>the line of three</b> -- `GET /lifeline/me/chain?path=`, through 033's own
 *   {@link useLifelineChain}, not a second resolver of its own (tasks.md T006: "the line (reuse
 *   `useLifelineChain`)");</li>
 *   <li><b>the reader's overview, and one per column</b> -- `GET /lifeline` for the reader,
 *   `GET /lifeline/{personId}` for everybody else;</li>
 *   <li><b>the open year, per shown person</b> -- `GET /lifeline/{personId or me}/year/{year}`
 *   with `view=highlights` and again with `view=all` (research R2: "A person is ready when both
 *   are; failed when either failed").</li>
 * </ul>
 *
 * <p>
 * It holds none of the UI state `data-model.md`'s "Held while the app is open" table lists
 * (`chosen`, `year`, `month`, `only`, `selection`, scroll offsets) -- that is T007's
 * `useSameYearPlace.js`. What it holds is the reads and their statuses, and it is <i>told</i>
 * which window, which year and who is chosen.
 * </p>
 *
 * <p>
 * <b>041 T002: "the year" above is each person's own.</b> `options.openYear` now goes through
 * `sameYearModel.js`'s own {@link yearFor} -- a plain number still reads every chosen person at
 * that one shared year (Same year, unchanged), but a function `openYear(person)` reads each
 * chosen person at their own answer (041's Same age: `birthYear + N`, or `null`). The read keys
 * stay `person + year + view` either way (`yearKey`, below), so a `null` from one person's read
 * fails only that person (R2's fail-closed drop), never another's -- and a person whose resolved
 * year is `null` is simply never read at all, which is "not yet that age", not a failure
 * (research R4/R5).
 * </p>
 *
 * <h3>Why its own cache, rather than calling `useTimelineYear` three times over</h3>
 * <p>
 * This is research R2's own decision, in its own words: "`tl/useTimelineData.js`
 * `useTimelineYear` holds one person at a time and cannot be called in a loop. <b>Decision:</b>
 * a new `useSameYearData` with its own cache and a status per person, year and view." Three
 * things make reusing that hook per column the wrong shape here, and all three are the reason the
 * decision was taken rather than a reluctance to reuse:
 * </p>
 * <ul>
 *   <li><b>A 404 means the opposite thing to Same Year.</b> `useTimelineYear` and
 *   `useTimelineOverview` both report the API's own `null` (a 404 -- see `LifelineApi.js`'s
 *   `readOrNullOn404`) as `'ready'` with no data, deliberately: on a person's own Timeline that
 *   genuinely means "no such year for this caller". Same Year's contract says the opposite --
 *   "'Not found' on any read is a failure" (`contracts/server-reads.md`), because here a 404 is
 *   how a relative the viewer may no longer see shows up, and FR-030 forbids showing anything
 *   partial for a person whose access cannot be determined. A `null` therefore counts as
 *   <b>failed</b> and drops everything cached for that person (R2), which is a different rule,
 *   not a different default.</li>
 *   <li><b>A person-less column must read nothing.</b> `useTimelineOverview(null)` reads the
 *   <i>reader's</i> overview, so one instance per column would fire a redundant `GET /lifeline`
 *   for every column of a line shorter than three (spec Edge Cases allows one or two), and a
 *   reader's column would read the same thing twice over. A cache keyed by person means the
 *   reader's own overview is read exactly once however many places they appear in.</li>
 *   <li><b>Retry is per person.</b> Each `useTimelineYear` instance only knows its own fetches;
 *   "try again for Gran" has to reach Gran's overview <i>and</i> both views of her open year,
 *   and nobody else's.</li>
 * </ul>
 * <p>
 * What <i>is</i> reused, rather than rebuilt: {@link useLifelineChain} for the line,
 * `timelineChanges.js` for the announcement channel, `sameYearModel.js` for `SameYearStatus`,
 * `combineStatus` and `shownColumns`, and `LifelineApi.js` for every call. The cache's own shape
 * -- one entry and one epoch per key, a `needsFetch` set, a reducer bump, "mark stale and keep
 * serving the last-ready answer" -- is deliberately the same shape as `useTimelineYear`'s, down
 * to the names, so the two files read the same way; see `useTimelineData.js`'s own header for
 * why each of those pieces is there.
 * </p>
 *
 * <h3>loading / ready / failed, and what each one is allowed to default to</h3>
 * <p>
 * FR-027 ("A failed or still-loading person MUST NOT be drawn as empty anywhere") and FR-030
 * (fail closed) decide every default in this file:
 * </p>
 * <ul>
 *   <li><b>A read nobody has started is `'loading'`</b>, never `'ready'` with nothing. Asking for
 *   a year that has never been read, or a column that holds nobody, answers `'loading'` -- "not
 *   known yet", which is what `gapWording` draws as the loading word. `statusByColumn` says the
 *   same word for a column holding nobody as `overviewStatus` does, rather than leaving it out.</li>
 *   <li><b>`byColumn` carries a person's content only once that whole person is ready</b>, never
 *   the half of them that has landed. The readiness unit is the person, not the read (R2: "A
 *   person is ready when both are"), and every consumer of `byColumn` in `sameYearModel.js` takes
 *   it with no status beside it -- so a per-read fill would draw a loading person as an empty list
 *   (FR-027) or a failed person as half a person (FR-030). See the gate itself, below.</li>
 *   <li><b>A person the line names but cannot identify is `'failed'`</b> -- a step carrying a
 *   person with no `personId` cannot be read at all, so what may be shown for them cannot be
 *   determined, and FR-030 says that is "Couldn't load · Try again", not an empty card.</li>
 *   <li><b>A `null` answer is `'failed'`</b>, and takes the rest of that person's cache with it
 *   (R2, above).</li>
 *   <li><b>A failure of a <i>refresh</i> keeps what is already shown</b> (R2: "Any other failure
 *   of a refresh keeps what is already shown, as `033` does") -- `status` stays `'ready'` over
 *   the last-good answer, with `refreshFailed` true so a caller can offer "try again" without
 *   blanking the page. The one case that does <i>not</i> keep what is shown is the `null` above:
 *   a 404 is a statement about access, so it drops rather than keeps.</li>
 * </ul>
 *
 * <h3>Staying current (R8)</h3>
 * <p>
 * `033` never re-reads a cached year while the app is open; Same Year does, two ways, and both go
 * through the same "mark stale, keep serving, re-read" path:
 * </p>
 * <ul>
 *   <li><b>{@link refresh}</b> -- every key this hook has cached. T012 calls it when the Timeline
 *   tab regains focus ("quietly re-read the line's overviews and the open year, keeping the
 *   place"). This is how a person the viewer may no longer see disappears, and how a memory
 *   edited in the Journal updates.</li>
 *   <li><b>a `timelineChanges` announcement</b> (T005) -- a write made anywhere, including on the
 *   Generations side, which has its own cache this one cannot see.</li>
 * </ul>
 *
 * <h3>Judgment calls</h3>
 * <ul>
 *   <li><b>A `null` from <i>any</i> one of a person's reads fails that whole person</b>, overview
 *   and both year views alike, and the keys it drops are set to `'failed'` rather than deleted --
 *   deleting them would make them "wanted but absent" and start the very reads that just came
 *   back as "you may not see this". R2's words are "drops anything cached for that person (fail
 *   closed)", and this is the loop-free reading of them. It is deliberately strong: a 404 from
 *   one view of one year costs that person their list of years too, until a retry or a refresh.
 *   Fail closed is the side the rule errs on.</li>
 *   <li><b>Overviews are read for every column, year reads for the chosen people.</b> R2 scopes
 *   the year reads to "each chosen person, open year only" -- <b>chosen</b>, which since 036 T027
 *   is deliberately not the same set as "shown": while one person is shown alone (FR-006's card,
 *   FR-017's face) `shownColumns` collapses to them, but the photo rows still draw a row per
 *   chosen person with the others dimmed, each with their own photos and count. So the read set is
 *   {@link chosenColumns}', not `shown`'s -- see {@link chosenPeople} below. A person who is
 *   actually <i>left out</i> is still never read for the year, which is FR-007 at the read rather
 *   than merely at the draw. The overviews drive the cards, the calendar and the list of years,
 *   which FR-029 keeps in place for a person who is only temporarily left out, so leaving them out
 *   of a read would make choosing them again a reload. Three overviews is also what R1 counts on
 *   for the calendar's own counts.</li>
 *   <li><b>No `path` travels with a Same Year read.</b> Generations sends one (its "At my age"
 *   needs the server to know which line it walked); here every column is already a concrete
 *   `personId`, and `contracts/server-reads.md` lists these two reads without one. The chain's
 *   `path` is still returned, for `PeopleRail`'s own switch.</li>
 *   <li><b>A retry re-reads all of that person's reads, not only the failed ones.</b> Simpler to
 *   reason about, and a ready one is re-read exactly as `refresh` would re-read it -- it keeps
 *   showing what it shows. The scope that matters is the person.</li>
 *   <li><b>A failed reader overview does not blank the line by itself.</b> R3: "If the reader's
 *   own overview fails, the line cannot be determined: the screen says so with 'Try again'" --
 *   and `readerOverview.status` is how it says so; the caller gates on it. This hook does not
 *   also throw away `columns`, because the chain call is its own, real read of the line and may
 *   well have succeeded; and each column's own card already says per person what is known about
 *   that person (`gapWording`). Where the chain is unusable too, its own fallback is the
 *   overview's `lineage` -- which a failed overview does not have -- so `steps` is empty and
 *   there are no columns to draw anyway.</li>
 * </ul>
 */

import { useCallback, useEffect, useReducer, useRef } from 'react';

import { getLifeline, getLifelineYear } from '../../../api/LifelineApi';
import { subscribeToTimelineChanges, unsubscribeFromTimelineChanges } from '../timelineChanges';
import { useLifelineChain } from '../useTimelineData';
import {
  SameYearStatus,
  chosenColumns,
  combineStatus,
  shownColumns,
  yearFor,
} from './sameYearModel';

/** The two views of one year a person's year page is made of (research R2). */
export const SAME_YEAR_VIEWS = Object.freeze(['highlights', 'all']);

/** How many columns Same Year shows at once -- `PeopleRail.VISIBLE`'s own three, named here so
 * this module pulls in no React Native component to learn it. */
export const SAME_YEAR_COLUMNS = 3;

/** The reader's own person key: `LifelineApi` sends `null` as the literal `me` segment, and
 * `GET /lifeline` with no id at all for the overview. */
const ME = 'me';

/** A column that holds a person the line could not give an id for. Not a possible `personId`
 * (a `\u0000` cannot reach this app from the server's own ids), so it can never collide. */
const UNIDENTIFIED = '\u0000unidentified';

/** What `LifelineApi`'s `null` means here, as an error a caller can show: the read is not there,
 * which this feature counts as a failure (`contracts/server-reads.md`). */
const NOT_FOUND_MESSAGE = 'Not found';

const LOADING_ENTRY = Object.freeze({
  status: SameYearStatus.LOADING,
  data: null,
  error: null,
  isRefreshing: false,
  notFound: false,
  failedClosed: false,
  refreshFailed: false,
});

function overviewKey(personKey) {
  return `ov::${personKey}`;
}

function yearKey(personKey, year, view) {
  return `yr::${personKey}::${year}::${view}`;
}

/** The person id to read one step's person with: `me` for the reader (the line is rooted at
 * them, so depth 0 is always the reader, and `isSelf` says so again for any other depth they
 * could appear at), their own id otherwise, {@link UNIDENTIFIED} for a person with neither. */
function personKeyOf(person, depth) {
  if (!person) return null;
  if (depth === 0 || person.isSelf === true) return ME;
  const id = person.personId || person.id;
  return id ? String(id) : UNIDENTIFIED;
}

/** `true` for a key that names a person a read can actually be made for. */
function readable(personKey) {
  return typeof personKey === 'string' && personKey !== UNIDENTIFIED;
}

/**
 * Same Year's reads, their statuses, and the line they belong to.
 *
 * @param {object} [options]
 * @param {number} [options.window] which step of the line the leftmost column is -- 0 (the
 *   reader) at first; clamped to the line's own depth, so a window left pointing past a line that
 *   got shorter shows the last three rather than nothing.
 * @param {number|null|((person: object) => number|null)} [options.openYear] the year to read each
 *   chosen person's `highlights` and `all` at, resolved exactly as `sameYearModel.js`'s own
 *   {@link yearFor} resolves it (041 T002, research R4/R5): a plain number reads every chosen
 *   person at that same year -- Same year's own case, unchanged -- or a function of one person,
 *   `openYear(person)`, reads each person at their own answer. `null`/absent, and `null` out of a
 *   function for one person, both mean "no year to read" -- on the list of years, or for a person
 *   not yet that age -- and that person's two reads (`highlights`, `all`) are simply never started;
 *   not an error, and never what fails them. A person past their resolved year (e.g. past death) is
 *   still read, same as any other -- `yearFor` makes no judgment of its own about who may be read,
 *   only what year to read them at.
 * @param {Array<boolean>|null} [options.chosen] one boolean per column (`data-model.md`'s
 *   `chosen`); absent means all chosen, exactly as `shownColumns` reads it.
 * @param {number|null} [options.only] the one column shown alone, or `null`.
 * @param {number} [options.columnCount] how many columns (3; a test or a future layout may ask
 *   for fewer).
 * @returns {object} see the `return` at the end of this file -- the line, the columns, the shown
 *   people, one overview read per column, the open year's two reads per shown person, a status
 *   per person (and per person/year/view on request), `retryPerson` and `refresh`.
 */
export function useSameYearData(options) {
  const {
    window: windowStart = 0,
    openYear = null,
    chosen = null,
    only = null,
    columnCount = SAME_YEAR_COLUMNS,
  } = options || {};

  // key -> { status, data, error, isRefreshing, notFound, failedClosed, refreshFailed }.
  // A ref, not state, for the same reason `useTimelineYear`'s own cache is one: it must survive a
  // key no longer being wanted (closing a year and opening it again must not re-read it).
  const cacheRef = useRef(new Map());
  // key -> the epoch of the latest read asked for that key, so an answer that lands after a newer
  // request for the same key has started is told apart from the current one and dropped.
  const epochsRef = useRef(new Map());
  // Keys owed a fresh read: marked by `refresh`, by a `timelineChanges` announcement and by
  // `retryPerson`, and cleared by the fetch effect when it acts on them. A key owed a read while
  // it is not wanted (a year no longer open) stays here until it is wanted again -- the same
  // "comes back around" mechanism `useTimelineYear` relies on for the view not on screen.
  const needsFetchRef = useRef(new Set());
  // key -> the person key it belongs to, so "everything cached for that person" (R2's fail-closed
  // drop, and `retryPerson`'s scope) never has to be worked out by parsing a key back apart.
  const ownerRef = useRef(new Map());
  // Re-renders after the cache ref is mutated, and (through the fetch effect's own dependency on
  // it) re-runs that effect after a key has been marked stale.
  const [version, bump] = useReducer((count) => count + 1, 0);

  const entryOf = (key) => cacheRef.current.get(key);

  /** One key's read, in the shape a caller renders from: `'loading'` for a key nobody has asked
   * for yet, and `data` only ever present on a `'ready'` one (FR-027: a failed or loading read is
   * never drawn as empty, so it is never handed data to draw). */
  const readOf = (key) => {
    const entry = entryOf(key) || LOADING_ENTRY;
    return {
      status: entry.status,
      error: entry.error,
      isRefreshing: !!entry.isRefreshing,
      notFound: !!entry.notFound,
      failedClosed: !!entry.failedClosed,
      refreshFailed: !!entry.refreshFailed,
      data: entry.status === SameYearStatus.READY ? entry.data : null,
    };
  };

  // -------------------------------------------------------------------------------------------
  // The reader's own overview, and the line above them (R3).
  // -------------------------------------------------------------------------------------------

  const readerRead = readOf(overviewKey(ME));
  const readerOverview = { ...readerRead, overview: readerRead.data };

  // 033 T005's own hook, rooted at the reader (`null`), given the reader's own lineage as the
  // fallback it already knows how to use while the chain call is in flight or unusable. R3: "If
  // the reader's own overview fails, the line cannot be determined" -- which is what
  // `readerOverview.status` is for; the chain itself never reports failed (see that hook).
  const chain = useLifelineChain(null, readerOverview.overview?.lineage);
  const steps = chain.steps || [];

  const width = Number.isInteger(columnCount) && columnCount > 0 ? columnCount : SAME_YEAR_COLUMNS;
  const maxWindow = Math.max(0, steps.length - width);
  const asked = Number.isInteger(windowStart) ? windowStart : 0;
  const start = Math.min(Math.max(0, asked), maxWindow);

  const columns = [];
  const columnKeys = [];
  for (let column = 0; column < width; column += 1) {
    const depth = start + column;
    const person = steps[depth]?.person || null;
    columns.push(person);
    columnKeys.push(personKeyOf(person, depth));
  }

  // The latest column keys, for the callbacks below, which must keep one identity for the life of
  // the component (a retry handler sits on a button) while still resolving a column against the
  // line as it is now. A plain derivation of this render's own inputs, the same way
  // `useLifelineChain` compares a person id against a ref during render.
  const columnKeysRef = useRef(columnKeys);
  columnKeysRef.current = columnKeys;

  const shown = shownColumns(columns, chosen, only);
  /**
   * 036 T027 (FR-017) -- <b>the year is read for every chosen person, not only for the one shown
   * alone.</b>
   *
   * <p>
   * `shownColumns` collapses to one person while `only` is set, and the list, the large photo and
   * the map are limited to them. The <b>photo rows are not</b>: FR-017 asks for "the other rows
   * dimmed", and the approved `one-person` state draws each dimmed row with its own photos and its
   * own count -- which this hook has to have read for them. Reading only the shown person's year
   * would leave those rows with an empty `byColumn` entry, and (worse, through the card-tap route
   * of FR-006, where no read of theirs was ever started) saying "Loading…" for ever.
   * </p>
   * <p>
   * FR-007 is untouched by this: a person <i>left out</i> is still never read -- the set is
   * {@link chosenColumns}' own, which is the chosen people and nobody else. With nobody shown
   * alone it is `shown` itself.
   * </p>
   */
  const chosenPeople = only === null ? shown : chosenColumns(columns, chosen, only);
  const readSet = new Set(chosenPeople.map((entry) => entry.column));
  /** 041 T002: one column's own resolved year -- `sameYearModel.js`'s own {@link yearFor}, given
   * this column's person, so a plain shared number (Same year) and a per-person function (Same
   * age) are read exactly the same way everywhere below. `null` means "nothing to read for this
   * person right now", never a failure. */
  const yearAt = (column) => yearFor(openYear, columns[column]);

  // -------------------------------------------------------------------------------------------
  // What is wanted right now, and the reads that answer it.
  // -------------------------------------------------------------------------------------------

  const wanted = [];
  const seen = new Set();
  const want = (key, personKey, read) => {
    if (seen.has(key)) return; // the reader's column and the reader's own overview are one read
    seen.add(key);
    wanted.push({ key, personKey, read });
  };

  // The reader's overview is always wanted, in a column or not: the line is built from it.
  want(overviewKey(ME), ME, () => getLifeline(null));

  columnKeys.forEach((personKey, column) => {
    if (!readable(personKey)) return;
    want(
      overviewKey(personKey),
      personKey,
      () => getLifeline(personKey === ME ? null : personKey),
    );
    if (!readSet.has(column)) return;
    const personYear = yearAt(column);
    if (personYear === null) return; // not yet that age, or not read -- not a failure (R5)
    SAME_YEAR_VIEWS.forEach((view) => {
      want(
        yearKey(personKey, personYear, view),
        personKey,
        () => getLifelineYear(personKey === ME ? null : personKey, personYear, { view }),
      );
    });
  });

  const signature = wanted.map((descriptor) => descriptor.key).join('|');

  // -------------------------------------------------------------------------------------------
  // Marking stale, failing closed, and fetching.
  // -------------------------------------------------------------------------------------------

  /**
   * One key marked stale and owed a fresh read -- the single move `refresh`, an announcement and
   * `retryPerson` all make, kept in one place so they can never drift apart on the rule that
   * matters: a key with a ready answer keeps serving it (flagged `isRefreshing`) rather than
   * dropping to a loading flash, and a key with nothing worth keeping is dropped outright. The
   * same function, for the same reason, as `useTimelineData.js`'s `markKeyStaleAndNeedsFetch`.
   *
   * <p>The epoch is bumped first and unconditionally: that is what invalidates an answer already
   * in flight for this key, however many times this runs before any of them resolve.</p>
   */
  const markStale = useCallback((key) => {
    epochsRef.current.set(key, (epochsRef.current.get(key) || 0) + 1);
    const existing = cacheRef.current.get(key);
    if (existing && existing.status === SameYearStatus.READY) {
      cacheRef.current.set(key, { ...existing, isRefreshing: true, refreshFailed: false });
    } else {
      cacheRef.current.delete(key);
    }
    needsFetchRef.current.add(key);
  }, []);

  /** Every key this hook knows of for one person -- cached or merely owed a read. */
  const keysOf = useCallback((personKey) => {
    const keys = new Set();
    ownerRef.current.forEach((owner, key) => {
      if (owner !== personKey) return;
      if (cacheRef.current.has(key) || needsFetchRef.current.has(key)) keys.add(key);
    });
    return keys;
  }, []);

  /**
   * R2's fail-closed drop: a `null` answer (a 404) for any one of a person's reads fails that
   * person's every read. Each key is <i>set</i> to failed rather than deleted -- see this file's
   * header for why deleting them would immediately re-ask the very reads that just answered "not
   * there" -- and each epoch is bumped, so anything of theirs still in flight is dropped too.
   */
  const failClosed = useCallback((personKey, error) => {
    keysOf(personKey).forEach((key) => {
      epochsRef.current.set(key, (epochsRef.current.get(key) || 0) + 1);
      needsFetchRef.current.delete(key);
      cacheRef.current.set(key, {
        status: SameYearStatus.FAILED,
        data: null,
        error,
        isRefreshing: false,
        notFound: false,
        failedClosed: true,
        refreshFailed: false,
      });
    });
  }, [keysOf]);

  const startRead = useCallback((descriptor) => {
    const { key, personKey, read } = descriptor;
    const owed = needsFetchRef.current.has(key);
    const existing = cacheRef.current.get(key);
    if (existing && !owed) return; // answered already, and nothing owed: no read to make

    ownerRef.current.set(key, personKey);

    let myEpoch;
    if (owed) {
      // The epoch was already bumped, synchronously, by whatever marked this key stale -- reusing
      // it keeps one bump per read rather than invalidating the read this call is about to make.
      needsFetchRef.current.delete(key);
      myEpoch = epochsRef.current.get(key) || 1;
    } else {
      myEpoch = (epochsRef.current.get(key) || 0) + 1;
      epochsRef.current.set(key, myEpoch);
    }

    // A loading entry, written now and without a re-render (a key with no entry already reads as
    // loading), is what stops a second read being started for this key by the next pass of the
    // fetch effect -- which runs again every time any other key answers.
    if (!existing) cacheRef.current.set(key, LOADING_ENTRY);

    read()
      .then((data) => {
        if (epochsRef.current.get(key) !== myEpoch) return; // superseded, or failed closed
        if (data === null || data === undefined) {
          // `LifelineApi` returns null for a 404 only. Here that is a failure, and it takes the
          // rest of this person's cache with it (R2, FR-030).
          const notFound = new Error(NOT_FOUND_MESSAGE);
          failClosed(personKey, notFound);
          // `failClosed` has already failed this key along with the rest of the person's; set it
          // again, explicitly rather than by spreading what it left, so that this key -- the one
          // the server actually answered "not there" for -- carries `notFound` and not merely
          // `failedClosed`, whatever it held before.
          cacheRef.current.set(key, {
            status: SameYearStatus.FAILED,
            data: null,
            error: notFound,
            isRefreshing: false,
            notFound: true,
            failedClosed: false,
            refreshFailed: false,
          });
        } else {
          cacheRef.current.set(key, {
            status: SameYearStatus.READY,
            data,
            error: null,
            isRefreshing: false,
            notFound: false,
            failedClosed: false,
            refreshFailed: false,
          });
        }
        bump();
      })
      .catch((error) => {
        if (epochsRef.current.get(key) !== myEpoch) return;
        const previous = cacheRef.current.get(key);
        if (previous && previous.status === SameYearStatus.READY) {
          // R2: "Any other failure of a refresh keeps what is already shown, as 033 does." The
          // answer stays on screen; `refreshFailed` is how a caller can still offer a retry.
          cacheRef.current.set(key, {
            ...previous, isRefreshing: false, refreshFailed: true, error,
          });
        } else {
          cacheRef.current.set(key, {
            status: SameYearStatus.FAILED,
            data: null,
            error,
            isRefreshing: false,
            notFound: false,
            failedClosed: false,
            refreshFailed: false,
          });
        }
        bump();
      });
  }, [failClosed]);

  useEffect(() => {
    wanted.forEach(startRead);
    // `wanted` is this render's own list, and this effect re-runs whenever either the list itself
    // changes (`signature`) or a key is answered or marked stale (`version`) -- so the list it
    // closes over is never a stale one. Listing `wanted` itself would re-run it on every render,
    // since it is rebuilt each time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, version, startRead]);

  // R8 / T005's R7: a write made anywhere -- this screen's own, or the Generations side's, which
  // keeps its own cache this one cannot see -- announces itself, and everything this hook holds is
  // re-read, keeping what is shown. Subscribed once per mount; the listener closes over refs and
  // the stable `bump` dispatch only.
  useEffect(() => {
    function onTimelineChange() {
      if (cacheRef.current.size === 0) return;
      cacheRef.current.forEach((_entry, key) => markStale(key));
      bump();
    }
    subscribeToTimelineChanges(onTimelineChange);
    return () => unsubscribeFromTimelineChanges(onTimelineChange);
  }, [markStale]);

  // -------------------------------------------------------------------------------------------
  // What the caller gets.
  // -------------------------------------------------------------------------------------------

  /** A column index, a person, a person key, or `null`/omitted for the reader, as a person key.
   * `null` for a column that holds nobody -- which is not a person who failed, it is a question
   * with no subject, and reads as loading below. */
  const keyFor = useCallback((target) => {
    if (target === null || target === undefined) return ME;
    if (Number.isInteger(target)) {
      const keys = columnKeysRef.current;
      return target >= 0 && target < keys.length ? keys[target] : null;
    }
    if (typeof target === 'string') return target;
    if (typeof target === 'object') return personKeyOf(target, null);
    return null;
  }, []);

  /** A status for a key this hook cannot read at all: failed for a person it cannot identify
   * (FR-030 -- what may be shown cannot be determined), loading for no person at all (FR-027 --
   * never an empty ready). */
  const unreadableStatus = (personKey) => (
    personKey === UNIDENTIFIED ? SameYearStatus.FAILED : SameYearStatus.LOADING
  );

  const overviewReadFor = useCallback((target) => {
    const personKey = keyFor(target);
    if (!readable(personKey)) {
      return {
        ...LOADING_ENTRY, status: unreadableStatus(personKey), overview: null, data: null,
      };
    }
    const read = readOf(overviewKey(personKey));
    return { ...read, overview: read.data };
    // `readOf` only reads refs, so this callback is stable for the component's whole life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keyFor, version]);

  const yearReadFor = useCallback((target, whichYear, view) => {
    const personKey = keyFor(target);
    if (!readable(personKey) || !Number.isInteger(whichYear)) {
      return {
        ...LOADING_ENTRY, status: unreadableStatus(personKey), yearData: null, data: null,
      };
    }
    const read = readOf(yearKey(personKey, whichYear, view));
    return { ...read, yearData: read.data };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keyFor, version]);

  const overviewStatus = useCallback(
    (target) => overviewReadFor(target).status, [overviewReadFor],
  );
  const yearStatus = useCallback(
    (target, whichYear, view) => yearReadFor(target, whichYear, view).status, [yearReadFor],
  );

  const overviewByColumn = {};
  const byColumn = {};
  const statusByColumn = {};
  columns.forEach((person, column) => {
    if (!person) {
      // FR-027: "a column that holds nobody is `'loading'`" -- which is what `overviewStatus`
      // already answers for one ({@link unreadableStatus}). Written here too, explicitly, so the
      // two accessors say the same word about the same column: a line shorter than three is an
      // allowed state (spec Edge Cases), and a caller comparing `statusByColumn[column]` against
      // a status string would otherwise read `undefined` here and `'loading'` there.
      statusByColumn[column] = SameYearStatus.LOADING;
      return;
    }
    const overviewRead = overviewReadFor(column);
    overviewByColumn[column] = overviewRead;

    // `data-model.md`'s "Per person": the overview always, and -- only where they apply -- the
    // open year's two views. Combining in a year's two statuses when no year is open, or for a
    // person who is not shown and whose year was never asked for, would hold a person loading
    // for ever on the list of years.
    const parts = [overviewRead.status];
    let highlights = null;
    let all = null;
    const personYear = readSet.has(column) ? yearAt(column) : null;
    if (personYear !== null) {
      highlights = yearReadFor(column, personYear, 'highlights');
      all = yearReadFor(column, personYear, 'all');
      parts.push(highlights.status, all.status);
    }

    const combined = combineStatus(parts);
    statusByColumn[column] = combined;

    // `byColumn` is gated on the <i>person's</i> combined status, not on each read's own, and
    // that gate is the whole point of what follows. R2 makes the person the unit of readiness --
    // "A person is ready when both are; failed when either failed" -- so filling this entry per
    // read would hand out the ready half of a person who is not ready overall: a loading
    // person's `highlights: []` drawn as a real empty list (FR-027: never "drawn as empty"), or a
    // failed person's highlights drawn without their memories (FR-030: nothing partial). Every
    // consumer in `sameYearModel.js` (`listGroups`, `mediaByColumn`, `andMoreOffers`,
    // `personFullList`) takes `byColumn` with no status beside it and trusts it is already gated,
    // so the gate belongs here. Partial is the one failure mode with no safe side.
    const entry = {};
    if (combined === SameYearStatus.READY && highlights?.yearData && all?.yearData) {
      entry.highlights = highlights.yearData.highlights;
      entry.moreCount = highlights.yearData.moreCount;
      entry.caption = highlights.yearData.caption;
      entry.gateway = highlights.yearData.gateway;
      entry.moments = all.yearData.moments;
      entry.hiddenTrips = all.yearData.hiddenTrips;
    }
    byColumn[column] = entry;
  });

  const retryPerson = useCallback((target) => {
    const personKey = keyFor(target);
    if (!readable(personKey)) return; // nobody to re-read, and nothing to clear
    const keys = keysOf(personKey);
    if (keys.size === 0) return;
    keys.forEach(markStale);
    bump();
  }, [keyFor, keysOf, markStale]);

  const refresh = useCallback(() => {
    if (cacheRef.current.size === 0 && needsFetchRef.current.size === 0) return;
    cacheRef.current.forEach((_entry, key) => markStale(key));
    bump();
  }, [markStale]);

  return {
    /** The family line, from 033's own {@link useLifelineChain}: `steps` (newest first), the
     * `path` the server actually walked, whether there is a choice to offer, and the two
     * controls `PeopleRail` drives it with. `status` is the chain's own, which is never failed. */
    line: {
      steps,
      path: chain.path,
      canSwitch: chain.canSwitch,
      choose: chain.choose,
      reset: chain.reset,
      status: chain.status,
    },
    /** The window of the line that is on screen: one entry per column, a person or `null`. */
    columns,
    /** The window actually used, after clamping, and the furthest back it can go. */
    windowStart: start,
    maxWindow,
    /** `shownColumns`' own answer: who is on screen, each with their column (FR-007). While one
     * person is shown alone this is that one person -- the list, the large photo and the map are
     * limited to them (FR-017). */
    shown,
    /** 036 T027 (FR-017): `chosenColumns`' own answer -- every <b>chosen</b> person, in the same
     * shape as {@link shown} and collapsed by nothing. It is what `SameYearPhotos` draws its rows
     * from, so that showing one person dims the others' rows instead of removing them, and it is
     * the set whose year this hook reads. The same array as `shown` whenever nobody is shown
     * alone. */
    chosenPeople,
    /** The reader's own overview -- `GET /lifeline`. R3: if this failed, the line cannot be
     * determined and the screen says so with "Try again". */
    readerOverview,
    /** One overview read per column that holds a person, keyed by column: `{ status, overview,
     * error, isRefreshing, notFound, failedClosed, refreshFailed }`. */
    overviewByColumn,
    /** The same reads for the shown people only, in column order -- what `sameYearModel`'s
     * `listedYears` and `shouldSayNothingYet` take. */
    reads: shown.map((entry) => overviewByColumn[entry.column] || overviewReadFor(entry.column)),
    /** `sameYearModel`'s own `byColumn`: `{ highlights, moreCount, moments }` (plus the
     * `caption`, `gateway` and `hiddenTrips` the same two reads carry) for each shown person
     * whose whole person is ready, and an <b>empty</b> entry for everybody else -- gated on
     * `statusByColumn[column]`, not on each read's own status, so a person half of whose reads
     * have landed is handed out as nothing rather than as half a person (R2, FR-027, FR-030).
     * Safe to render without checking a status first; check one anyway, to say <i>why</i> it is
     * empty (`gapWording`). */
    byColumn,
    /** One combined status per column (`combineStatus`): the overview, plus the open year's two
     * views where they apply. R2: "A person is ready when both are; failed when either failed."
     * A column that holds nobody is `'loading'`, the same answer `overviewStatus` gives for it
     * (FR-027). */
    statusByColumn,
    /** A status, or the whole read, for any person and -- for a year read -- any year and view,
     * asked for by column index, person, person key, or `null` for the reader. A read nobody has
     * started answers `'loading'`, never an empty `'ready'` (FR-027). */
    overviewStatus,
    overviewRead: overviewReadFor,
    yearStatus,
    yearRead: yearReadFor,
    /** Re-read one person's reads, and nobody else's -- what "Couldn't load · Try again" calls. */
    retryPerson,
    /** Re-read everything this hook holds, quietly, keeping what is shown (R8): T012's tab-focus
     * refresh. The same thing a `timelineChanges` announcement does on its own. */
    refresh,
  };
}

export default { useSameYearData, SAME_YEAR_VIEWS, SAME_YEAR_COLUMNS };
