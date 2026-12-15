/**
 * 036 T006 -- `sy/useSameYearData.js`: Same Year's own data layer.
 *
 * Pinned here, per the task brief, `research.md` R2/R3/R8 and FR-027/FR-030:
 *   - the line comes from `useLifelineChain` (033 T005), rooted at the reader, and the three
 *     columns are a window of three of its steps;
 *   - the reader's overview is read once as `GET /lifeline`, and a column that holds the reader
 *     does not cause a second read of the same thing;
 *   - a status per person, and -- for the open year -- per person, year and view, each movable
 *     without disturbing any other;
 *   - a `null` answer (a 404) counts as **failed**, never "ready with nothing", and drops
 *     everything cached for that person (R2, FR-030: fail closed);
 *   - any other failure of a *refresh* keeps what is already shown (R2, as 033 does);
 *   - retry is per person, not per hook;
 *   - a superseded answer is dropped rather than shown;
 *   - a `timelineChanges` announcement and an explicit `refresh()` both re-read, quietly.
 */

jest.mock('../../../../api/LifelineApi', () => ({
  getLifeline: jest.fn(),
  getLifelineChain: jest.fn(),
  getLifelineYear: jest.fn(),
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';

import { getLifeline, getLifelineChain, getLifelineYear } from '../../../../api/LifelineApi';
import { announceTimelineChange } from '../../timelineChanges';
import { SameYearStatus } from '../sameYearModel';
import { useSameYearData } from '../useSameYearData';

global.IS_REACT_ACT_ENVIRONMENT = true;

// Every root `mount()` creates, so `afterEach` can unmount whichever a test did not -- the hook
// subscribes to the module-level `timelineChanges` channel on mount, so a Probe left mounted
// across tests would react to a *later* test's own `announceTimelineChange()` and inflate that
// test's call counts (the same reason `useTimelineData.test.js` keeps this list).
const mountedRoots = [];

/** Mounts a hook behind a Probe, react-test-renderer style -- this repo's own pattern
 * (`useTimelineData.test.js`, `usePeopleCalendar.token.test.js`). */
function mount(useHook, initialProps) {
  const ref = { current: null };
  let props = initialProps;
  let unmounted = false;
  function Probe({ p }) {
    ref.current = useHook(p);
    return null;
  }
  let root;
  act(() => { root = renderer.create(<Probe p={props} />); });
  mountedRoots.push({ unmount: () => { if (!unmounted) { unmounted = true; act(() => root.unmount()); } } });
  return {
    ref,
    rerender: (nextProps) => { props = nextProps; act(() => root.update(<Probe p={props} />)); },
    unmount: () => { unmounted = true; act(() => root.unmount()); },
  };
}

afterEach(() => {
  while (mountedRoots.length > 0) mountedRoots.pop().unmount();
});

/** Lets every already-resolved promise chain settle, inside `act`. Several turns, because one
 * read's answer is what makes the next read wanted (the reader's overview carries the lineage
 * the line is built from, and the line is what names the columns). */
const flush = () => act(async () => {
  for (let i = 0; i < 6; i += 1) await Promise.resolve(); // eslint-disable-line no-await-in-loop
});

/** A promise plus its resolve/reject, for controlling exactly when a mocked call settles. */
function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  // Nothing in this file leaves a rejected promise unhandled -- the hook always attaches a
  // `.catch` -- but a deferred rejected before the hook has asked for it would, so every
  // `reject` below is only ever called for a read already in flight.
  return { promise, resolve, reject };
}

const READER = { personId: 'p1', name: 'You', isSelf: true, birthYear: 1990 };
const MUM = { personId: 'p2', name: 'Mum', birthYear: 1962 };
const GRAN = { personId: 'p3', name: 'Gran', birthYear: 1934 };
const GREAT = { personId: 'p4', name: 'Great gran', birthYear: 1908 };

/** `useLifelineChain`'s own answer shape, for a line of these people, newest first. */
function chainOf(...people) {
  return { steps: people.map((person) => ({ person, father: null, mother: null })), path: [] };
}

/** An overview with one year in it, plus whatever else a test needs. */
function overviewOf(person, extra) {
  return {
    person,
    lineage: [READER, MUM, GRAN],
    years: [{ year: 2019, momentCount: 2 }],
    ...extra,
  };
}

/**
 * Routes `getLifeline` by the id it is called with -- `'me'` for the reader's own
 * `GET /lifeline` (called with `null`). A value may be a plain body or a function returning a
 * promise, so a test can hold one person's answer open while another's lands.
 */
function overviewsBy(byId) {
  getLifeline.mockImplementation((personId) => {
    const key = personId === null || personId === undefined ? 'me' : personId;
    const answer = byId[key];
    if (answer === undefined) return Promise.reject(new Error(`no overview stubbed for ${key}`));
    return typeof answer === 'function' ? answer() : Promise.resolve(answer);
  });
}

/** Routes `getLifelineYear` by `"<id>::<year>::<view>"`, same conventions as `overviewsBy`. */
function yearsBy(byKey) {
  getLifelineYear.mockImplementation((personId, year, { view } = {}) => {
    const key = `${personId === null || personId === undefined ? 'me' : personId}::${year}::${view}`;
    const answer = byKey[key];
    if (answer === undefined) return Promise.reject(new Error(`no year stubbed for ${key}`));
    return typeof answer === 'function' ? answer() : Promise.resolve(answer);
  });
}

/** How many times `getLifeline` was asked for one person (`'me'` for the reader). */
function overviewCalls(id) {
  return getLifeline.mock.calls.filter(
    ([personId]) => (personId === null || personId === undefined ? 'me' : personId) === id,
  ).length;
}

/** How many times one person's year/view was read. */
function yearCalls(id, year, view) {
  return getLifelineYear.mock.calls.filter(([personId, y, options]) => (
    (personId === null || personId === undefined ? 'me' : personId) === id
    && y === year
    && options?.view === view
  )).length;
}

const THREE_PEOPLE = { me: overviewOf(READER), p2: overviewOf(MUM), p3: overviewOf(GRAN) };

const ALL_SIX_YEARS = {
  'me::2019::highlights': { highlights: [{ kind: 'moment', moment: { entryId: 'a' } }], moreCount: 1 },
  'me::2019::all': { moments: [{ entryId: 'a', date: '2019-03-04' }] },
  'p2::2019::highlights': { highlights: [], moreCount: 0 },
  'p2::2019::all': { moments: [] },
  'p3::2019::highlights': { highlights: [], moreCount: 0 },
  'p3::2019::all': { moments: [] },
};

beforeEach(() => {
  getLifeline.mockReset();
  getLifelineChain.mockReset();
  getLifelineYear.mockReset();
  getLifelineChain.mockResolvedValue(chainOf(READER, MUM, GRAN));
});

// ---------------------------------------------------------------------------------------------
// The line (R3), and the overviews it names.
// ---------------------------------------------------------------------------------------------

describe('the line', () => {
  it('reuses useLifelineChain, rooted at the reader, and makes a window of three columns', async () => {
    overviewsBy(THREE_PEOPLE);
    const { ref } = mount(useSameYearData, {});
    await flush();

    // `useLifelineChain`'s own call: the reader (sent as `null`) with no path chosen yet.
    expect(getLifelineChain).toHaveBeenCalledWith(null, []);
    expect(ref.current.line.steps.map((step) => step.person)).toEqual([READER, MUM, GRAN]);
    expect(ref.current.columns).toEqual([READER, MUM, GRAN]);
    expect(ref.current.line.canSwitch).toBe(true);
  });

  it('moves the window further back without losing the reader s own overview', async () => {
    getLifelineChain.mockResolvedValue(chainOf(READER, MUM, GRAN, GREAT));
    overviewsBy({ ...THREE_PEOPLE, p4: overviewOf(GREAT) });
    const { ref } = mount(useSameYearData, { window: 1 });
    await flush();

    expect(ref.current.columns).toEqual([MUM, GRAN, GREAT]);
    expect(ref.current.maxWindow).toBe(1);
    // The reader is no longer in a column, but the line itself still depends on their overview.
    expect(overviewCalls('me')).toBe(1);
    expect(ref.current.readerOverview.status).toBe(SameYearStatus.READY);
  });

  it('reads the reader s overview once, never a second time for the reader s own column', async () => {
    overviewsBy(THREE_PEOPLE);
    const { ref } = mount(useSameYearData, {});
    await flush();

    expect(overviewCalls('me')).toBe(1);
    expect(overviewCalls('p1')).toBe(0); // never `/lifeline/{reader}` as well as `/lifeline`
    expect(overviewCalls('p2')).toBe(1);
    expect(overviewCalls('p3')).toBe(1);
    expect(ref.current.statusByColumn[0]).toBe(SameYearStatus.READY);
  });
});

// ---------------------------------------------------------------------------------------------
// A status per person (data-model.md's "Per person"), and per person, year and view.
// ---------------------------------------------------------------------------------------------

describe('a status per person', () => {
  it('keeps one person loading while another is ready', async () => {
    const mum = deferred();
    overviewsBy({ me: overviewOf(READER), p2: () => mum.promise, p3: overviewOf(GRAN) });
    const { ref } = mount(useSameYearData, {});
    await flush();

    expect(ref.current.overviewStatus(1)).toBe(SameYearStatus.LOADING);
    expect(ref.current.overviewStatus(2)).toBe(SameYearStatus.READY);
    expect(ref.current.statusByColumn[1]).toBe(SameYearStatus.LOADING);
    expect(ref.current.statusByColumn[2]).toBe(SameYearStatus.READY);

    await act(async () => { mum.resolve(overviewOf(MUM)); await mum.promise; });
    expect(ref.current.overviewStatus(1)).toBe(SameYearStatus.READY);
  });

  it('answers loading, never ready, for a person and year it has never read', async () => {
    overviewsBy(THREE_PEOPLE);
    const { ref } = mount(useSameYearData, {});
    await flush();

    // FR-027: a status this hook cannot determine is a loading one, never an empty ready one.
    expect(ref.current.yearStatus(0, 1999, 'all')).toBe(SameYearStatus.LOADING);
    expect(ref.current.overviewStatus(7)).toBe(SameYearStatus.LOADING);
  });

  it('says loading for a column that holds nobody, by both accessors alike', async () => {
    // A line shorter than three is an allowed state (spec Edge Cases), and FR-027's rule for the
    // empty column is "loading" -- not known yet, never an empty ready. `statusByColumn` and
    // `overviewStatus` must say the same word about it: a caller comparing `statusByColumn[2]`
    // against a status string directly would otherwise see nothing at all there.
    getLifelineChain.mockResolvedValue(chainOf(READER, MUM));
    overviewsBy(THREE_PEOPLE);
    const { ref } = mount(useSameYearData, {});
    await flush();

    expect(ref.current.columns).toEqual([READER, MUM, null]);
    expect(ref.current.overviewStatus(2)).toBe(SameYearStatus.LOADING);
    expect(ref.current.statusByColumn[2]).toBe(SameYearStatus.LOADING);
    expect(ref.current.statusByColumn[1]).toBe(SameYearStatus.READY);
    // Nothing is read for a column with nobody in it, and nothing is drawable for one.
    expect(overviewCalls('p3')).toBe(0);
    expect(ref.current.overviewByColumn[2]).toBeUndefined();
    expect(ref.current.byColumn[2]).toBeUndefined();
  });

  it('fails closed for a person it cannot identify at all', async () => {
    getLifelineChain.mockResolvedValue(chainOf(READER, { name: 'No id' }, GRAN));
    overviewsBy(THREE_PEOPLE);
    const { ref } = mount(useSameYearData, {});
    await flush();

    // FR-030: what may be shown cannot be determined, so nothing partial is shown for them.
    expect(ref.current.overviewStatus(1)).toBe(SameYearStatus.FAILED);
    expect(ref.current.statusByColumn[1]).toBe(SameYearStatus.FAILED);
  });
});

describe('the open year: two reads per person', () => {
  it('reads highlights and all for every shown person, and nothing while no year is open', async () => {
    overviewsBy(THREE_PEOPLE);
    yearsBy(ALL_SIX_YEARS);
    const probe = mount(useSameYearData, {});
    await flush();
    expect(getLifelineYear).not.toHaveBeenCalled();

    probe.rerender({ openYear: 2019 });
    await flush();

    expect(getLifelineYear).toHaveBeenCalledTimes(6);
    expect(yearCalls('me', 2019, 'highlights')).toBe(1);
    expect(yearCalls('me', 2019, 'all')).toBe(1);
    expect(yearCalls('p3', 2019, 'all')).toBe(1);
    expect(probe.ref.current.byColumn[0].highlights).toHaveLength(1);
    expect(probe.ref.current.byColumn[0].moreCount).toBe(1);
    expect(probe.ref.current.byColumn[0].moments).toHaveLength(1);
  });

  it('reads only the chosen people s year, per FR-007', async () => {
    overviewsBy(THREE_PEOPLE);
    yearsBy(ALL_SIX_YEARS);
    const { ref } = mount(useSameYearData, {
      openYear: 2019,
      chosen: [true, true, false],
    });
    await flush();

    expect(getLifelineYear).toHaveBeenCalledTimes(4);
    expect(yearCalls('me', 2019, 'highlights')).toBe(1);
    expect(yearCalls('p2', 2019, 'highlights')).toBe(1);
    expect(yearCalls('p3', 2019, 'highlights')).toBe(0);
    expect(yearCalls('p3', 2019, 'all')).toBe(0);
    expect(ref.current.shown.map((entry) => entry.column)).toEqual([0, 1]);
  });

  /**
   * 036 T027 (FR-017) -- <b>this replaces "reads only the *shown* people's year", which pinned
   * the half T027 inverts.</b>
   *
   * <p>
   * While one person is shown alone, `shown` is that one person and the list, the large photo and
   * the map are limited to them -- but the photo rows draw a row per <i>chosen</i> person with the
   * others dimmed, "each still carrying its own photos and its own count" (the approved
   * `one-person` state). A dimmed row whose year was never read has nothing to draw and, through
   * the card-tap route where no read of theirs was ever started, says "Loading…" for ever. So the
   * read set is the chosen people, not the shown ones; `shown` itself is unchanged, and a person
   * who is actually left out is still never read, which is what the FR-007 test above keeps.
   * </p>
   */
  it('reads every chosen person s year while one of them is shown alone (FR-017)', async () => {
    overviewsBy(THREE_PEOPLE);
    yearsBy(ALL_SIX_YEARS);
    const { ref } = mount(useSameYearData, { openYear: 2019, only: 1 });
    await flush();

    // The one person shown alone is who the list and the large photo are limited to...
    expect(ref.current.shown.map((entry) => entry.column)).toEqual([1]);
    // ...while the rows are drawn for all three, so all three were read.
    expect(ref.current.chosenPeople.map((entry) => entry.column)).toEqual([0, 1, 2]);
    expect(getLifelineYear).toHaveBeenCalledTimes(6);
    expect(yearCalls('p2', 2019, 'highlights')).toBe(1);
    expect(yearCalls('me', 2019, 'highlights')).toBe(1);
    expect(yearCalls('p3', 2019, 'all')).toBe(1);
    // ...and each of them has content to draw in their row, not an empty entry (FR-027).
    for (const column of [0, 1, 2]) {
      expect(ref.current.statusByColumn[column]).toBe(SameYearStatus.READY);
      expect(ref.current.byColumn[column].moments).toBeDefined();
    }
  });

  it('still never reads the year of a person who is left out, whoever is shown alone', async () => {
    overviewsBy(THREE_PEOPLE);
    yearsBy(ALL_SIX_YEARS);
    const { ref } = mount(useSameYearData, {
      openYear: 2019,
      chosen: [true, false, true],
      only: 0,
    });
    await flush();

    expect(ref.current.chosenPeople.map((entry) => entry.column)).toEqual([0, 2]);
    expect(getLifelineYear).toHaveBeenCalledTimes(4);
    expect(yearCalls('p2', 2019, 'highlights')).toBe(0);
    expect(yearCalls('p2', 2019, 'all')).toBe(0);
  });

  it('moves one person s one view without disturbing the others', async () => {
    const mumAll = deferred();
    overviewsBy(THREE_PEOPLE);
    yearsBy({ ...ALL_SIX_YEARS, 'p2::2019::all': () => mumAll.promise });
    const { ref } = mount(useSameYearData, { openYear: 2019 });
    await flush();

    expect(ref.current.yearStatus(1, 2019, 'highlights')).toBe(SameYearStatus.READY);
    expect(ref.current.yearStatus(1, 2019, 'all')).toBe(SameYearStatus.LOADING);
    expect(ref.current.yearStatus(0, 2019, 'all')).toBe(SameYearStatus.READY);
    expect(ref.current.yearStatus(2, 2019, 'all')).toBe(SameYearStatus.READY);
    // R2: a person is ready when both are, so this one is not ready yet.
    expect(ref.current.statusByColumn[1]).toBe(SameYearStatus.LOADING);
    expect(ref.current.statusByColumn[0]).toBe(SameYearStatus.READY);
    // ...and nothing of theirs is offered as content while it is unknown -- not even the half
    // that has landed. The readiness unit is the person (R2), so `byColumn` is empty until both
    // reads are ready: a renderer that forgot to check the status still cannot draw this person
    // as an empty list (FR-027) or as half a person (FR-030).
    expect(ref.current.byColumn[1]).toEqual({});
    expect(ref.current.byColumn[1].highlights).toBeUndefined();
    expect(ref.current.byColumn[1].moreCount).toBeUndefined();
    expect(ref.current.byColumn[1].moments).toBeUndefined();
    // The ready half is still readable on its own read, for a caller that wants it.
    expect(ref.current.yearRead(1, 2019, 'highlights').yearData).toEqual(
      { highlights: [], moreCount: 0 },
    );

    await act(async () => { mumAll.resolve({ moments: [] }); await mumAll.promise; });
    expect(ref.current.statusByColumn[1]).toBe(SameYearStatus.READY);
    // Both landed: now, and only now, the entry carries both halves.
    expect(ref.current.byColumn[1].highlights).toEqual([]);
    expect(ref.current.byColumn[1].moments).toEqual([]);
  });

  it('offers nothing in byColumn for a person whose overview failed but whose year is ready', async () => {
    // The mirror of the test above, and the one FR-030 cares about most: the person's year reads
    // both landed, but their overview did not, so the person is failed -- and a failed person is
    // never handed content to draw, however much of it arrived.
    overviewsBy({
      me: overviewOf(READER),
      p2: () => Promise.reject(new Error('offline')),
      p3: overviewOf(GRAN),
    });
    yearsBy(ALL_SIX_YEARS);
    const { ref } = mount(useSameYearData, { openYear: 2019 });
    await flush();

    expect(ref.current.yearStatus(1, 2019, 'highlights')).toBe(SameYearStatus.READY);
    expect(ref.current.yearStatus(1, 2019, 'all')).toBe(SameYearStatus.READY);
    expect(ref.current.statusByColumn[1]).toBe(SameYearStatus.FAILED);
    expect(ref.current.byColumn[1]).toEqual({});
  });

  it('is ready on the list of years for a person whose year has not been asked for', async () => {
    overviewsBy(THREE_PEOPLE);
    const { ref } = mount(useSameYearData, {});
    await flush();

    // No year is open, so the two year reads do not apply and must not hold the person loading.
    expect(ref.current.statusByColumn[1]).toBe(SameYearStatus.READY);
    expect(ref.current.reads.map((read) => read.status)).toEqual([
      SameYearStatus.READY, SameYearStatus.READY, SameYearStatus.READY,
    ]);
  });
});

// ---------------------------------------------------------------------------------------------
// 041 T002: `openYear` may be `yearFor(person)` -- each shown person read at their own year,
// nobody read at all while their resolved year is `null` (research R4/R5).
// ---------------------------------------------------------------------------------------------

describe('openYear as a function: each person at their own year (041 T002)', () => {
  /** Routes a person to their own year by personId -- `null` means "not read". */
  function yearsForPeople(byPersonId) {
    return (person) => {
      const id = person?.personId;
      return id && Object.prototype.hasOwnProperty.call(byPersonId, id) ? byPersonId[id] : null;
    };
  }

  it('reads three people at three different years, and a null read fails only that one', async () => {
    overviewsBy(THREE_PEOPLE);
    yearsBy({
      'me::2019::highlights': { highlights: [], moreCount: 0 },
      'me::2019::all': { moments: [] },
      'p2::2010::highlights': { highlights: [], moreCount: 0 },
      'p2::2010::all': null, // 404 -> fails Mum, and only Mum
      'p3::1990::highlights': { highlights: [], moreCount: 0 },
      'p3::1990::all': { moments: [] },
    });
    const yearFor = yearsForPeople({ p1: 2019, p2: 2010, p3: 1990 });
    const { ref } = mount(useSameYearData, { openYear: yearFor });
    await flush();

    expect(yearCalls('me', 2019, 'highlights')).toBe(1);
    expect(yearCalls('p2', 2010, 'highlights')).toBe(1);
    expect(yearCalls('p3', 1990, 'all')).toBe(1);
    // Nobody is asked for anybody else's year.
    expect(yearCalls('me', 2010, 'highlights')).toBe(0);
    expect(yearCalls('p3', 2019, 'all')).toBe(0);

    // The null read fails Mum's whole person (R2/R5)...
    expect(ref.current.statusByColumn[1]).toBe(SameYearStatus.FAILED);
    expect(ref.current.overviewByColumn[1].notFound).toBe(false); // the overview itself is fine
    expect(ref.current.yearStatus(1, 2010, 'all')).toBe(SameYearStatus.FAILED);
    // ...and leaves the other two ready, each with their own year's content.
    expect(ref.current.statusByColumn[0]).toBe(SameYearStatus.READY);
    expect(ref.current.statusByColumn[2]).toBe(SameYearStatus.READY);
    expect(ref.current.byColumn[0].moments).toEqual([]);
    expect(ref.current.byColumn[2].moments).toEqual([]);
  });

  it('never reads a person whose resolved year is null, and keeps them ready on their overview alone', async () => {
    overviewsBy(THREE_PEOPLE);
    yearsBy({
      'me::2019::highlights': { highlights: [], moreCount: 0 },
      'me::2019::all': { moments: [] },
      'p3::1990::highlights': { highlights: [], moreCount: 0 },
      'p3::1990::all': { moments: [] },
    });
    // Mum (p2) is not yet that age: her year resolves to null.
    const yearFor = yearsForPeople({ p1: 2019, p3: 1990 });
    const { ref } = mount(useSameYearData, { openYear: yearFor });
    await flush();

    expect(getLifelineYear).not.toHaveBeenCalledWith('p2', expect.anything(), expect.anything());
    expect(yearCalls('me', 2019, 'highlights')).toBe(1);
    expect(yearCalls('p3', 1990, 'highlights')).toBe(1);
    // Her overview is ready, and with no year to read she is ready too, not stuck loading.
    expect(ref.current.overviewStatus(1)).toBe(SameYearStatus.READY);
    expect(ref.current.statusByColumn[1]).toBe(SameYearStatus.READY);
    // But nothing of hers is offered as this year's content -- there is none to offer.
    expect(ref.current.byColumn[1]).toEqual({});
  });

  it('still passes a plain shared number through unchanged (Same year s own case)', async () => {
    overviewsBy(THREE_PEOPLE);
    yearsBy(ALL_SIX_YEARS);
    const { ref } = mount(useSameYearData, { openYear: 2019 });
    await flush();

    expect(getLifelineYear).toHaveBeenCalledTimes(6);
    expect(ref.current.statusByColumn[0]).toBe(SameYearStatus.READY);
    expect(ref.current.byColumn[0].moments).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------------------------
// R2: a null answer (404) is failed, and drops anything cached for that person.
// ---------------------------------------------------------------------------------------------

describe('a 404 fails closed', () => {
  it('counts a null overview as failed, never ready with nothing', async () => {
    overviewsBy({ me: overviewOf(READER), p2: null, p3: overviewOf(GRAN) });
    const { ref } = mount(useSameYearData, {});
    await flush();

    expect(ref.current.overviewStatus(1)).toBe(SameYearStatus.FAILED);
    expect(ref.current.overviewByColumn[1].overview).toBeNull();
    expect(ref.current.overviewByColumn[1].notFound).toBe(true);
    // Nothing of theirs reaches the list of years.
    expect(ref.current.reads[1].status).toBe(SameYearStatus.FAILED);
    expect(ref.current.overviewStatus(2)).toBe(SameYearStatus.READY);
  });

  it('counts a null reader overview as failed, so the line cannot be determined', async () => {
    overviewsBy({ me: null });
    const { ref } = mount(useSameYearData, {});
    await flush();

    expect(ref.current.readerOverview.status).toBe(SameYearStatus.FAILED);
  });

  it('drops everything cached for a person whose year read answers null', async () => {
    overviewsBy(THREE_PEOPLE);
    const mumAll = deferred();
    yearsBy({ ...ALL_SIX_YEARS, 'p2::2019::all': () => mumAll.promise });
    const { ref } = mount(useSameYearData, { openYear: 2019 });
    await flush();

    expect(ref.current.yearStatus(1, 2019, 'highlights')).toBe(SameYearStatus.READY);
    expect(ref.current.overviewStatus(1)).toBe(SameYearStatus.READY);

    await act(async () => { mumAll.resolve(null); await mumAll.promise; });

    // R2: "drops anything cached for that person (fail closed)" -- not just the one read.
    expect(ref.current.yearStatus(1, 2019, 'all')).toBe(SameYearStatus.FAILED);
    expect(ref.current.yearStatus(1, 2019, 'highlights')).toBe(SameYearStatus.FAILED);
    expect(ref.current.overviewStatus(1)).toBe(SameYearStatus.FAILED);
    // Nothing of theirs is left to draw -- FR-027: a failed person is never drawn as empty, so
    // they are never handed data to draw either.
    expect(ref.current.byColumn[1].highlights).toBeUndefined();
    expect(ref.current.byColumn[1].moments).toBeUndefined();
    expect(ref.current.statusByColumn[1]).toBe(SameYearStatus.FAILED);
    // And nobody else is touched.
    expect(ref.current.statusByColumn[0]).toBe(SameYearStatus.READY);
    expect(ref.current.statusByColumn[2]).toBe(SameYearStatus.READY);
  });

  it('drops a person already on screen when a refresh of their read answers null', async () => {
    // R8's own reason for existing, end to end: "This is how a person the viewer may no longer
    // see disappears." Not a first read -- a *refresh* of a person who is ready and drawn. The
    // refresh keeps them on screen while it is in flight (R8: never a loading flash), and then
    // the answer is a 404, which is a statement about access: it drops rather than keeps, which
    // is the one case that does not follow "a failed refresh keeps what is shown" (R2, FR-030).
    const mumOverview = overviewOf(MUM, { years: [{ year: 2019, momentCount: 4 }] });
    const mumAll = { moments: [{ entryId: 'm1', date: '2019-06-01' }] };
    const gone = deferred();
    let turn = 0;
    overviewsBy({
      me: overviewOf(READER),
      p2: () => {
        turn += 1;
        return turn === 1 ? Promise.resolve(mumOverview) : gone.promise;
      },
      p3: overviewOf(GRAN),
    });
    yearsBy({
      ...ALL_SIX_YEARS,
      'p2::2019::highlights': { highlights: [{ kind: 'moment', moment: { entryId: 'm1' } }], moreCount: 0 },
      'p2::2019::all': mumAll,
    });
    const { ref } = mount(useSameYearData, { openYear: 2019 });
    await flush();

    // She is ready, and her content is on screen.
    expect(ref.current.statusByColumn[1]).toBe(SameYearStatus.READY);
    expect(ref.current.byColumn[1].moments).toBe(mumAll.moments);
    expect(ref.current.byColumn[1].highlights).toHaveLength(1);

    await act(async () => { ref.current.refresh(); });

    // Still shown while the re-read is in flight -- the refresh is quiet.
    expect(ref.current.statusByColumn[1]).toBe(SameYearStatus.READY);
    expect(ref.current.overviewByColumn[1].isRefreshing).toBe(true);
    expect(ref.current.byColumn[1].moments).toBe(mumAll.moments);

    // And now the server says she is not there: 404 -> null -> failed, fail closed.
    await act(async () => { gone.resolve(null); await gone.promise; });
    await flush();

    expect(ref.current.overviewStatus(1)).toBe(SameYearStatus.FAILED);
    expect(ref.current.overviewByColumn[1].notFound).toBe(true);
    expect(ref.current.overviewByColumn[1].overview).toBeNull();
    // Her whole person goes, both year views with it -- and with it everything drawable.
    expect(ref.current.yearStatus(1, 2019, 'highlights')).toBe(SameYearStatus.FAILED);
    expect(ref.current.yearStatus(1, 2019, 'all')).toBe(SameYearStatus.FAILED);
    expect(ref.current.statusByColumn[1]).toBe(SameYearStatus.FAILED);
    expect(ref.current.byColumn[1]).toEqual({});
    // This is a drop, not the "keep what is shown" path a thrown refresh takes.
    expect(ref.current.overviewByColumn[1].refreshFailed).toBe(false);
    // Nobody else disappears with her.
    expect(ref.current.statusByColumn[0]).toBe(SameYearStatus.READY);
    expect(ref.current.statusByColumn[2]).toBe(SameYearStatus.READY);
  });
});

// ---------------------------------------------------------------------------------------------
// R2: any other failure of a refresh keeps what is already shown.
// ---------------------------------------------------------------------------------------------

describe('a failed refresh', () => {
  it('keeps what is shown when a thrown refresh fails, and says the refresh failed', async () => {
    const first = overviewOf(MUM, { years: [{ year: 2001, momentCount: 5 }] });
    let turn = 0;
    overviewsBy({
      me: overviewOf(READER),
      p2: () => { turn += 1; return turn === 1 ? Promise.resolve(first) : Promise.reject(new Error('offline')); },
      p3: overviewOf(GRAN),
    });
    const { ref } = mount(useSameYearData, {});
    await flush();
    expect(ref.current.overviewByColumn[1].overview).toBe(first);

    await act(async () => { ref.current.refresh(); });
    await flush();

    expect(ref.current.overviewStatus(1)).toBe(SameYearStatus.READY);
    expect(ref.current.overviewByColumn[1].overview).toBe(first);
    expect(ref.current.overviewByColumn[1].refreshFailed).toBe(true);
    expect(ref.current.overviewByColumn[1].isRefreshing).toBe(false);
  });

  it('reports failed for a first read that throws, with nothing to fall back on', async () => {
    overviewsBy({
      me: overviewOf(READER),
      p2: () => Promise.reject(new Error('offline')),
      p3: overviewOf(GRAN),
    });
    const { ref } = mount(useSameYearData, {});
    await flush();

    expect(ref.current.overviewStatus(1)).toBe(SameYearStatus.FAILED);
    expect(ref.current.overviewByColumn[1].error?.message).toBe('offline');
    expect(ref.current.overviewByColumn[1].notFound).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// Retry, per person.
// ---------------------------------------------------------------------------------------------

describe('retry', () => {
  it('re-reads one person s reads and nobody else s', async () => {
    let mumTurn = 0;
    overviewsBy({
      me: overviewOf(READER),
      p2: () => { mumTurn += 1; return mumTurn === 1 ? Promise.reject(new Error('offline')) : Promise.resolve(overviewOf(MUM)); },
      p3: overviewOf(GRAN),
    });
    const { ref } = mount(useSameYearData, {});
    await flush();
    expect(ref.current.overviewStatus(1)).toBe(SameYearStatus.FAILED);
    expect(overviewCalls('p2')).toBe(1);
    expect(overviewCalls('p3')).toBe(1);

    await act(async () => { ref.current.retryPerson(1); });
    await flush();

    expect(ref.current.overviewStatus(1)).toBe(SameYearStatus.READY);
    expect(overviewCalls('p2')).toBe(2);
    expect(overviewCalls('p3')).toBe(1); // nobody else re-read
    expect(overviewCalls('me')).toBe(1);
  });

  it('re-reads both views of the open year for that person', async () => {
    overviewsBy(THREE_PEOPLE);
    yearsBy(ALL_SIX_YEARS);
    const { ref } = mount(useSameYearData, { openYear: 2019 });
    await flush();

    await act(async () => { ref.current.retryPerson(2); });
    await flush();

    expect(yearCalls('p3', 2019, 'highlights')).toBe(2);
    expect(yearCalls('p3', 2019, 'all')).toBe(2);
    expect(yearCalls('p2', 2019, 'highlights')).toBe(1);
  });

  it('retries the reader s own overview, which is what the line depends on', async () => {
    let turn = 0;
    overviewsBy({
      me: () => { turn += 1; return turn === 1 ? Promise.reject(new Error('offline')) : Promise.resolve(overviewOf(READER)); },
      p2: overviewOf(MUM),
      p3: overviewOf(GRAN),
    });
    const { ref } = mount(useSameYearData, {});
    await flush();
    expect(ref.current.readerOverview.status).toBe(SameYearStatus.FAILED);

    await act(async () => { ref.current.retryPerson(null); });
    await flush();

    expect(ref.current.readerOverview.status).toBe(SameYearStatus.READY);
  });
});

// ---------------------------------------------------------------------------------------------
// Superseded answers.
// ---------------------------------------------------------------------------------------------

describe('a superseded answer', () => {
  it('is dropped when a newer read for the same person has already landed', async () => {
    const slow = deferred();
    const stale = overviewOf(MUM, { years: [{ year: 1970, momentCount: 1 }] });
    const fresh = overviewOf(MUM, { years: [{ year: 2001, momentCount: 9 }] });
    let turn = 0;
    overviewsBy({
      me: overviewOf(READER),
      p2: () => { turn += 1; return turn === 1 ? slow.promise : Promise.resolve(fresh); },
      p3: overviewOf(GRAN),
    });
    const { ref } = mount(useSameYearData, {});
    await flush();
    expect(ref.current.overviewStatus(1)).toBe(SameYearStatus.LOADING);

    // A retry starts a newer read for the same person, which lands first...
    await act(async () => { ref.current.retryPerson(1); });
    await flush();
    expect(ref.current.overviewByColumn[1].overview).toBe(fresh);

    // ...and the first, slower read now answers. It belongs to a request nobody is waiting for.
    await act(async () => { slow.resolve(stale); await slow.promise; });
    expect(ref.current.overviewByColumn[1].overview).toBe(fresh);
  });

  it('is dropped for a year view too', async () => {
    const slow = deferred();
    const fresh = { moments: [{ entryId: 'fresh', date: '2019-05-05' }] };
    let turn = 0;
    overviewsBy(THREE_PEOPLE);
    yearsBy({
      ...ALL_SIX_YEARS,
      'p2::2019::all': () => { turn += 1; return turn === 1 ? slow.promise : Promise.resolve(fresh); },
    });
    const { ref } = mount(useSameYearData, { openYear: 2019 });
    await flush();

    await act(async () => { ref.current.retryPerson(1); });
    await flush();
    expect(ref.current.byColumn[1].moments).toBe(fresh.moments);

    await act(async () => { slow.resolve({ moments: [{ entryId: 'stale' }] }); await slow.promise; });
    expect(ref.current.byColumn[1].moments).toBe(fresh.moments);
  });
});

// ---------------------------------------------------------------------------------------------
// R8: staying current -- an announcement, and an explicit refresh().
// ---------------------------------------------------------------------------------------------

describe('staying current', () => {
  it('re-reads every overview and the open year on a timelineChanges announcement', async () => {
    overviewsBy(THREE_PEOPLE);
    yearsBy(ALL_SIX_YEARS);
    const { ref } = mount(useSameYearData, { openYear: 2019 });
    await flush();
    expect(getLifeline).toHaveBeenCalledTimes(3);
    expect(getLifelineYear).toHaveBeenCalledTimes(6);

    await act(async () => { announceTimelineChange(); });
    await flush();

    expect(getLifeline).toHaveBeenCalledTimes(6);
    expect(getLifelineYear).toHaveBeenCalledTimes(12);
    expect(ref.current.statusByColumn[0]).toBe(SameYearStatus.READY);
  });

  it('re-reads on refresh() and keeps what is shown while it is in flight', async () => {
    const again = deferred();
    let turn = 0;
    overviewsBy({
      me: overviewOf(READER),
      p2: () => { turn += 1; return turn === 1 ? Promise.resolve(overviewOf(MUM)) : again.promise; },
      p3: overviewOf(GRAN),
    });
    const { ref } = mount(useSameYearData, {});
    await flush();
    const shown = ref.current.overviewByColumn[1].overview;

    await act(async () => { ref.current.refresh(); });

    // R8: "quietly re-read ... keeping the place" -- never a loading flash over what is on screen.
    expect(ref.current.overviewStatus(1)).toBe(SameYearStatus.READY);
    expect(ref.current.overviewByColumn[1].overview).toBe(shown);
    expect(ref.current.overviewByColumn[1].isRefreshing).toBe(true);

    await act(async () => { again.resolve(overviewOf(MUM, { years: [] })); await again.promise; });
    expect(ref.current.overviewByColumn[1].overview.years).toEqual([]);
    expect(ref.current.overviewByColumn[1].isRefreshing).toBe(false);
  });

  it('stops listening once unmounted', async () => {
    overviewsBy(THREE_PEOPLE);
    const probe = mount(useSameYearData, {});
    await flush();
    expect(getLifeline).toHaveBeenCalledTimes(3);

    probe.unmount();
    await act(async () => { announceTimelineChange(); });
    await flush();

    expect(getLifeline).toHaveBeenCalledTimes(3);
  });
});
