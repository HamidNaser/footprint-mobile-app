/**
 * 019 T007 -- `usePeopleCalendar`, the hook that holds one open book (data-model; research R6,
 * R7, R10).
 *
 * These cases are the specification of the hook's behaviour, and the ones that matter most are
 * the states that are easy to collapse into each other:
 *
 * - **"could not load" is never "nobody recorded anything"** (CLAUDE.md *Sharing fails closed*,
 *   FR-011). A failed index reports `openFailed`, never `bookEmpty`; a failed page leaves
 *   `presentIds` null so no face is dimmed (FR-010).
 * - **two indexes, not one** (data-model *CalendarIndex*): `bookIndex` covers everyone the book
 *   covers, `index` the chosen people -- and with nobody chosen the second one is `bookIndex`
 *   itself, with no second request (FR-017).
 * - **a page is fetched for everyone, the choice filters on the phone** (R7). Only the index is
 *   re-asked per choice.
 * - **"empty" means no rows at any precision** (`years.size === 0`), never `days.size === 0`:
 *   somebody whose memories are all dated to a month alone has no days and is not empty.
 *
 * The service is mocked (T004's own suite covers it); `calendarModel` and `journalDate` are the
 * real ones, because what is under test here is the hook's behaviour through them, not that it
 * called them.
 */

jest.mock('../../services/JournalCalendarService', () => ({
  getCalendar: jest.fn(),
  getPeriod: jest.fn(),
}));

// The real context pulls in storage, the API client and the token bridge, none of which this
// hook's behaviour depends on: it needs one access token.
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ accessToken: 'token-1' }),
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';

import { getCalendar, getPeriod } from '../../services/JournalCalendarService';
import { usePeopleCalendar } from '../usePeopleCalendar';

global.IS_REACT_ACT_ENVIRONMENT = true;

const PEOPLE = [
  { id: 'u1', name: 'Mother', avatarUrl: null, position: 0 },
  { id: 'u2', name: 'Akram', avatarUrl: null, position: 1 },
];

/** A calendar row as `/journal/calendar` returns it, and `buildIndex` reads it. */
const row = (date, precision = 'day', count = 1) => ({ date, precision, count });

/** An entry as `adaptEntry` returns it -- `localId`, `date`, `datePrecision`, `createdAt`. */
const entry = (overrides = {}) => ({
  localId: 'e-1',
  serverId: 'e-1',
  userId: 'u1',
  date: '2026-03-05',
  datePrecision: 'day',
  createdAt: 1000,
  contentBlocks: [],
  ...overrides,
});

/**
 * The index each list of people gets, keyed by their ids sorted and joined -- so a case can
 * give the book one index and the chosen people another, which is the whole of `bookIndex`
 * against `index`. A value that is an `Error` is thrown instead.
 */
function calendarReturns(byIds, fallback = []) {
  getCalendar.mockImplementation(async (token, ids) => {
    const key = [...ids].sort().join(',');
    const answer = Object.prototype.hasOwnProperty.call(byIds, key) ? byIds[key] : fallback;
    if (answer instanceof Error) throw answer;
    return { authorIds: ids, days: answer };
  });
}

/** `getPeriod`'s answer, decided per call from its own arguments. */
function periodReturns(answer) {
  getPeriod.mockImplementation(async (token, args) => (
    typeof answer === 'function' ? answer(args) : answer
  ));
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/**
 * Mount the hook inside a probe component and keep its latest return value.
 *
 * `flush` runs several `act` passes: a book opens through two chained awaits (the index, then
 * the period the index decided to open on), and each one's `setState` needs its own pass.
 */
function setup(options) {
  const out = { current: null };
  let props = { loadDay: async () => [], ...options };
  let tree = null;

  const Probe = ({ o }) => {
    out.current = usePeopleCalendar(o);
    return null;
  };

  const flush = async (times = 5) => {
    for (let i = 0; i < times; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await act(async () => {});
    }
  };

  return {
    result: out,
    flush,
    mount: async () => {
      await act(async () => {
        tree = renderer.create(<Probe o={props} />);
      });
      await flush();
    },
    /** What a parent re-render with changed inputs does. */
    update: async (next) => {
      props = { ...props, ...next };
      await act(async () => {
        tree.update(<Probe o={props} />);
      });
      await flush();
    },
    /** A plain re-render with the same inputs, in a brand-new props object. */
    rerender: async () => {
      props = { ...props };
      await act(async () => {
        tree.update(<Probe o={props} />);
      });
      await flush();
    },
    /** Call one of the hook's own callbacks and let everything it starts settle. */
    run: async (fn) => {
      await act(async () => {
        fn(out.current);
      });
      await flush();
    },
  };
}

beforeEach(() => {
  getCalendar.mockReset();
  getPeriod.mockReset();
  calendarReturns({});
  periodReturns([]);
});

// ---------------------------------------------------------------------------
// Opening (R10, data-model *Opening period*)
// ---------------------------------------------------------------------------

describe('opening the book', () => {
  it('opens on the newest day-dated day, not on a 1st that holds only month-dated memories', async () => {
    // 1 April is in the index as a month, so it is reached through April -- never landed on
    // (016 FR-016). The newest day a reader can stand on is 5 March.
    calendarReturns({ 'u1,u2': [row('2026-03-05'), row('2026-04-01', 'month', 2)] });
    const loadDay = jest.fn(async () => []);
    const { result, mount } = setup({ people: PEOPLE, chosen: [], loadDay });
    await mount();

    expect(result.current.selectedDay).toBe('2026-03-05');
    expect(result.current.picked).toBeNull();
    expect(result.current.periodKind).toBe('day');
    expect(loadDay).toHaveBeenCalledWith('2026-03-05');
    expect(result.current.openFailed).toBe(false);
  });

  it('opens a book of only month-dated memories on its newest month, as a month page', async () => {
    calendarReturns({
      'u1,u2': [row('2026-02-01', 'month', 1), row('2026-03-01', 'month', 2)],
    });
    const loadDay = jest.fn(async () => []);
    const { result, mount } = setup({ people: PEOPLE, chosen: [], loadDay });
    await mount();

    expect(result.current.picked).toEqual({ kind: 'month', year: 2026, month: 3 });
    expect(result.current.selectedDay).toBeNull();
    expect(result.current.label).toBe('March 2026');
    expect(loadDay).not.toHaveBeenCalled();
    expect(getPeriod).toHaveBeenCalledWith('token-1', {
      authorIds: ['u1', 'u2'],
      from: '2026-03-01',
      to: '2026-03-31',
      precision: 'month',
    });
  });

  it('opens a book of only year-dated memories on its newest year, as a year page', async () => {
    calendarReturns({ 'u1,u2': [row('2025-06-04', 'year', 3)] });
    const { result, mount } = setup({ people: PEOPLE, chosen: [] });
    await mount();

    expect(result.current.picked).toEqual({ kind: 'year', year: 2025 });
    expect(result.current.label).toBe('2025');
    // The clause this pins (fix round 1, Minor 2): a book of year-dated memories alone has no
    // days and no months, so "empty" read off either map would call this book empty. It is
    // `years.size === 0` and nothing else.
    expect(result.current.bookEmpty).toBe(false);
  });

  it('reports openFailed, and never bookEmpty, when the index fails as the book opens', async () => {
    // Fails closed (CLAUDE.md): with no index there is no day to open on and emptiness cannot
    // be known, so the screen shows its own failure text -- never "nobody has recorded anything".
    calendarReturns({ 'u1,u2': new Error('offline') });
    const loadDay = jest.fn(async () => []);
    const { result, mount } = setup({ people: PEOPLE, chosen: [], loadDay });
    await mount();

    expect(result.current.openFailed).toBe(true);
    expect(result.current.bookEmpty).toBe(false);
    expect(result.current.choiceEmpty).toBe(false);
    expect(result.current.picked).toBeNull();
    expect(result.current.selectedDay).toBeNull();
    expect(result.current.indexStatus).toBe('failed');
    expect(result.current.index).toBeNull();
    expect(loadDay).not.toHaveBeenCalled();
    expect(getPeriod).not.toHaveBeenCalled();
  });

  it('asks nothing at all, and reports bookEmpty, for a book with nobody in it', async () => {
    const { result, mount } = setup({ people: [], chosen: [] });
    await mount();

    expect(getCalendar).not.toHaveBeenCalled();
    expect(getPeriod).not.toHaveBeenCalled();
    expect(result.current.bookEmpty).toBe(true);
    expect(result.current.loading).toBe(false);
  });

  it('is loading, never bookEmpty, while the screen is still reading its people', async () => {
    const { result, mount } = setup({ people: [], chosen: [], peopleLoading: true });
    await mount();

    expect(result.current.loading).toBe(true);
    expect(result.current.bookEmpty).toBe(false);
    expect(getCalendar).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Two indexes (data-model *CalendarIndex*; FR-017, R7)
// ---------------------------------------------------------------------------

describe('the index and the choice', () => {
  it('asks for one index only when nobody is chosen', async () => {
    calendarReturns({ 'u1,u2': [row('2026-03-05')] });
    const { mount } = setup({ people: PEOPLE, chosen: [] });
    await mount();

    expect(getCalendar).toHaveBeenCalledTimes(1);
    expect(getCalendar).toHaveBeenCalledWith('token-1', ['u1', 'u2']);
  });

  it('asks the index for the chosen people and the page for everyone', async () => {
    calendarReturns({
      'u1,u2': [row('2026-03-05'), row('2026-03-09')],
      u1: [row('2026-03-05')],
    });
    const { result, mount, run } = setup({ people: PEOPLE, chosen: ['u1'] });
    await mount();

    expect(getCalendar).toHaveBeenCalledWith('token-1', ['u1', 'u2']);
    expect(getCalendar).toHaveBeenCalledWith('token-1', ['u1']);
    expect(getCalendar).toHaveBeenCalledTimes(2);

    await run((hook) => hook.pick({ kind: 'month', year: 2026, month: 3 }));

    // R7: the page covers everyone the book covers, never the chosen ids.
    expect(getPeriod).toHaveBeenCalledWith('token-1', expect.objectContaining({
      authorIds: ['u1', 'u2'],
    }));
    expect(result.current.picked).toEqual({ kind: 'month', year: 2026, month: 3 });
  });

  it('re-asks only the index when the choice changes, never the page', async () => {
    calendarReturns({
      'u1,u2': [row('2026-03-01', 'month', 2)],
      u1: [row('2026-03-01', 'month', 1)],
    });
    periodReturns([entry()]);
    const { result, mount, update } = setup({ people: PEOPLE, chosen: [] });
    await mount();

    const pagesBefore = getPeriod.mock.calls.length;
    expect(pagesBefore).toBeGreaterThan(0);

    await update({ chosen: ['u1'] });

    expect(getCalendar).toHaveBeenCalledWith('token-1', ['u1']);
    expect(getPeriod).toHaveBeenCalledTimes(pagesBefore);
    expect(result.current.picked).toEqual({ kind: 'month', year: 2026, month: 3 });
  });

  it('never hands back a partial index, and keeps stepping over the book, when the chosen index fails', async () => {
    // FR-011 and *Sharing fails closed*: the sheet must not open on a half-read calendar, and
    // ◄ ► must not stop dead as though the end of the book had been reached.
    calendarReturns({
      'u1,u2': [row('2026-03-05'), row('2026-03-09')],
      u1: new Error('offline'),
    });
    const { result, mount, run } = setup({ people: PEOPLE, chosen: ['u1'] });
    await mount();

    expect(result.current.indexStatus).toBe('failed');
    expect(result.current.index).toBeNull();
    expect(result.current.bookEmpty).toBe(false);
    expect(result.current.choiceEmpty).toBe(false);
    expect(result.current.selectedDay).toBe('2026-03-09');
    expect(result.current.hasPrevious).toBe(true);

    await run((hook) => hook.step(-1));
    expect(result.current.selectedDay).toBe('2026-03-05');
  });

  it('separates bookEmpty from choiceEmpty', async () => {
    calendarReturns({
      'u1,u2': [row('2026-03-05')],
      u2: [],
    });
    const { result, mount, update } = setup({ people: PEOPLE, chosen: [] });
    await mount();

    expect(result.current.bookEmpty).toBe(false);
    expect(result.current.choiceEmpty).toBe(false);

    await update({ chosen: ['u2'] });

    expect(result.current.bookEmpty).toBe(false);
    expect(result.current.choiceEmpty).toBe(true);
    expect(result.current.emptyMessage).toBe('Nothing from Akram yet');
  });

  it('reports bookEmpty, and no calendar, for a book nobody has written in', async () => {
    calendarReturns({ 'u1,u2': [] });
    const { result, mount } = setup({ people: PEOPLE, chosen: [] });
    await mount();

    expect(result.current.bookEmpty).toBe(true);
    expect(result.current.choiceEmpty).toBe(false);
    expect(result.current.picked).toBeNull();
    expect(result.current.selectedDay).toBeNull();
    expect(getPeriod).not.toHaveBeenCalled();
  });

  it('drops a chosen index that arrives after the choice has changed', async () => {
    // The choice has an epoch of its own: without it, the first choice's index would land on
    // top of the second one's and the sheet would fade days for somebody nobody chose.
    const slow = deferred();
    getCalendar.mockImplementation(async (token, ids) => {
      const key = [...ids].sort().join(',');
      if (key === 'u1,u2') return { authorIds: ids, days: [row('2026-03-05'), row('2026-03-09')] };
      if (key === 'u1') return slow.promise;
      return { authorIds: ids, days: [row('2026-03-05')] };
    });
    const { result, mount, update, flush } = setup({ people: PEOPLE, chosen: ['u1'] });
    await mount();

    expect(result.current.indexStatus).toBe('loading');

    await update({ chosen: ['u2'] });
    expect(result.current.indexStatus).toBe('ready');
    expect([...result.current.index.days.keys()]).toEqual(['2026-03-05']);

    await act(async () => {
      slow.resolve({ authorIds: ['u1'], days: [row('2020-01-01')] });
    });
    await flush();

    expect([...result.current.index.days.keys()]).toEqual(['2026-03-05']);
  });

  it('reports both ends unavailable, and not openFailed, when the index fails on a refresh', async () => {
    // The wider cost of failing closed on a refresh, said out loud (fix round 1, Minor 4): with
    // no index there is nothing to step over, so ◄ *and* ► are both unavailable at once. The
    // reader is not moved and is never told the book is empty; Try again is the way out.
    let calls = 0;
    getCalendar.mockImplementation(async (token, ids) => {
      calls += 1;
      if (calls === 1) {
        return { authorIds: ids, days: [row('2026-03-05'), row('2026-03-09')] };
      }
      throw new Error('offline');
    });
    const { result, mount, run } = setup({ people: PEOPLE, chosen: [] });
    await mount();

    expect(result.current.selectedDay).toBe('2026-03-09');
    expect(result.current.hasPrevious).toBe(true);

    await run((hook) => hook.refresh());

    expect(result.current.indexStatus).toBe('failed');
    expect(result.current.index).toBeNull();
    expect(result.current.hasPrevious).toBe(false);
    expect(result.current.hasNext).toBe(false);
    // The period the reader is on is kept, so this is not the opening failure.
    expect(result.current.selectedDay).toBe('2026-03-09');
    expect(result.current.openFailed).toBe(false);
    expect(result.current.bookEmpty).toBe(false);
  });

  it('does not call a chosen person with only month-dated memories empty', async () => {
    // `days.size === 0` and yet there is plenty to read: "empty" is `years.size === 0`.
    calendarReturns({
      'u1,u2': [row('2026-03-05')],
      u1: [row('2026-03-01', 'month', 4)],
    });
    const { result, mount } = setup({ people: PEOPLE, chosen: ['u1'] });
    await mount();

    expect(result.current.index.days.size).toBe(0);
    expect(result.current.choiceEmpty).toBe(false);
    expect(result.current.bookEmpty).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// The page (data-model *PeriodPage*; R7)
// ---------------------------------------------------------------------------

describe('the page', () => {
  it('asks a whole year at both precisions, so a year-only memory stored mid-year is listed', async () => {
    // A year-only memory may be stored on any day of its year, so asking 1 January alone would
    // count it in the index and then fail to list it.
    calendarReturns({ 'u1,u2': [row('2026-07-13', 'year', 1)] });
    periodReturns(({ precision }) => (precision === 'year'
      ? [entry({ localId: 'e-year', date: '2026-07-13', datePrecision: 'year' })]
      : []));
    const { result, mount } = setup({ people: PEOPLE, chosen: [] });
    await mount();

    expect(result.current.picked).toEqual({ kind: 'year', year: 2026 });
    expect(getPeriod).toHaveBeenCalledWith('token-1', {
      authorIds: ['u1', 'u2'],
      from: '2026-01-01',
      to: '2026-12-31',
      precision: 'month',
    });
    expect(getPeriod).toHaveBeenCalledWith('token-1', {
      authorIds: ['u1', 'u2'],
      from: '2026-01-01',
      to: '2026-12-31',
      precision: 'year',
    });
    const keys = result.current.rows.filter((r) => r.kind === 'entry').map((r) => r.key);
    expect(keys).toContain('e-year');
  });

  it('asks a month page for the days that month really has, leap year included', async () => {
    // Built from parts (`daysInMonth`), never from a civil string through `new Date`.
    calendarReturns({ 'u1,u2': [row('2024-02-01', 'month', 1)] });
    const { mount } = setup({ people: PEOPLE, chosen: [] });
    await mount();

    expect(getPeriod).toHaveBeenCalledWith('token-1', {
      authorIds: ['u1', 'u2'],
      from: '2024-02-01',
      to: '2024-02-29',
      precision: 'month',
    });
  });

  it('shows only the chosen people, counts only them, but reads presence from everyone', async () => {
    calendarReturns({
      'u1,u2': [row('2026-03-05', 'day', 2)],
      u1: [row('2026-03-05')],
    });
    const loadDay = jest.fn(async () => [
      entry({ localId: 'mine', userId: 'u1', createdAt: 100 }),
      entry({ localId: 'theirs', userId: 'u2', createdAt: 200 }),
    ]);
    const { result, mount } = setup({ people: PEOPLE, chosen: ['u1'], loadDay });
    await mount();

    expect(result.current.entries.map((e) => e.localId)).toEqual(['mine']);
    expect(result.current.count).toBe(1);
    // FR-010: Akram wrote that day, so his face is not dimmed even though he is not chosen.
    expect([...result.current.presentIds].sort()).toEqual(['u1', 'u2']);
  });

  it('leaves presentIds null while the page is loading, so no face is dimmed', async () => {
    calendarReturns({ 'u1,u2': [row('2026-03-05')] });
    const pending = deferred();
    const loadDay = jest.fn(() => pending.promise);
    const { result, mount, flush } = setup({ people: PEOPLE, chosen: [], loadDay });
    await mount();

    expect(result.current.pageStatus).toBe('loading');
    expect(result.current.presentIds).toBeNull();
    expect(result.current.count).toBeNull();

    await act(async () => {
      pending.resolve([entry({ userId: 'u2' })]);
    });
    await flush();

    expect(result.current.pageStatus).toBe('ready');
    expect([...result.current.presentIds]).toEqual(['u2']);
  });

  it('leaves presentIds null after the page fails, so no face is dimmed', async () => {
    calendarReturns({ 'u1,u2': [row('2026-03-05')] });
    const loadDay = jest.fn(async () => {
      throw new Error('offline');
    });
    const { result, mount } = setup({ people: PEOPLE, chosen: [], loadDay });
    await mount();

    expect(result.current.pageStatus).toBe('failed');
    expect(result.current.pageError).toBeTruthy();
    expect(result.current.presentIds).toBeNull();
    expect(result.current.count).toBeNull();
    expect(result.current.bookEmpty).toBe(false);
  });

  it('drops a response that arrives after the book has changed', async () => {
    const slow = deferred();
    getCalendar.mockImplementation(async (token, ids) => {
      if (ids.length === 2) return slow.promise;
      return { authorIds: ids, days: [row('2026-05-20')] };
    });
    const { result, mount, update, flush } = setup({ people: PEOPLE, chosen: [] });
    await mount();

    expect(result.current.selectedDay).toBeNull();

    // A third member joins: a new book index, which answers first.
    await update({ people: [...PEOPLE, { id: 'u3', name: 'Father', position: 2 }] });
    expect(result.current.selectedDay).toBe('2026-05-20');

    // The first book's answer lands late and must change nothing.
    await act(async () => {
      slow.resolve({ authorIds: ['u1', 'u2'], days: [row('2020-01-01')] });
    });
    await flush();

    expect(result.current.selectedDay).toBe('2026-05-20');
  });
});

// ---------------------------------------------------------------------------
// Order within a day (FR-009; R6, data-model *dayOrder*)
// ---------------------------------------------------------------------------

describe('order within a day', () => {
  const dayFixture = () => {
    calendarReturns({ 'u1,u2': [row('2026-03-05', 'day', 2)] });
    // `getDay`'s own order: the month call's entries first, then the year call's -- the
    // server's precision-first order, which is not the page's.
    return jest.fn(async () => [
      entry({ localId: 'late', userId: 'u2', createdAt: 300, datePrecision: 'month' }),
      entry({ localId: 'early', userId: 'u1', createdAt: 100, datePrecision: 'year' }),
    ]);
  };

  it("'newestFirst' lists a day newest first by createdAt", async () => {
    const loadDay = dayFixture();
    const { result, mount } = setup({
      people: PEOPLE,
      chosen: [],
      loadDay,
      dayOrder: 'newestFirst',
    });
    await mount();

    expect(result.current.entries.map((e) => e.localId)).toEqual(['late', 'early']);
  });

  it("'compareInDay' lists a day in household order", async () => {
    const loadDay = dayFixture();
    const position = (id) => PEOPLE.findIndex((p) => p.id === id);
    const { result, mount } = setup({
      people: PEOPLE,
      chosen: [],
      loadDay,
      dayOrder: 'compareInDay',
      compareInDay: (a, b) => position(a.userId) - position(b.userId)
        || a.createdAt - b.createdAt,
    });
    await mount();

    expect(result.current.entries.map((e) => e.localId)).toEqual(['early', 'late']);
  });
});

// ---------------------------------------------------------------------------
// Picking, stepping and the open months (FR-006, FR-007, FR-014)
// ---------------------------------------------------------------------------

describe('picking and stepping', () => {
  it('steps over days with memories and reports both ends', async () => {
    calendarReturns({ 'u1,u2': [row('2026-03-05'), row('2026-03-09')] });
    const { result, mount, run } = setup({ people: PEOPLE, chosen: [] });
    await mount();

    expect(result.current.selectedDay).toBe('2026-03-09');
    expect(result.current.hasNext).toBe(false);
    expect(result.current.hasPrevious).toBe(true);

    await run((hook) => hook.step(-1));
    expect(result.current.selectedDay).toBe('2026-03-05');
    expect(result.current.hasPrevious).toBe(false);
    expect(result.current.hasNext).toBe(true);

    // A step at the end of the book changes nothing.
    await run((hook) => hook.step(-1));
    expect(result.current.selectedDay).toBe('2026-03-05');
  });

  it('steps over months and years with memories, skipping the empty ones', async () => {
    calendarReturns({
      'u1,u2': [row('2026-03-05'), row('2026-01-11'), row('2024-08-08')],
    });
    const { result, mount, run } = setup({ people: PEOPLE, chosen: [] });
    await mount();

    await run((hook) => hook.pick({ kind: 'month', year: 2026, month: 3 }));
    expect(result.current.picked).toEqual({ kind: 'month', year: 2026, month: 3 });
    expect(result.current.hasNext).toBe(false);

    // February 2026 holds nothing, so ◄ reaches January.
    await run((hook) => hook.step(-1));
    expect(result.current.picked).toEqual({ kind: 'month', year: 2026, month: 1 });
    await run((hook) => hook.step(-1));
    expect(result.current.picked).toEqual({ kind: 'month', year: 2024, month: 8 });
    expect(result.current.hasPrevious).toBe(false);

    await run((hook) => hook.pick({ kind: 'year', year: 2026 }));
    expect(result.current.label).toBe('2026');
    // 2025 holds nothing: ◄ steps to 2024.
    await run((hook) => hook.step(-1));
    expect(result.current.picked).toEqual({ kind: 'year', year: 2024 });
    expect(result.current.hasPrevious).toBe(false);
    expect(result.current.hasNext).toBe(true);
  });

  it('takes a day pick from the sheet, and refuses one it cannot read', async () => {
    calendarReturns({ 'u1,u2': [row('2026-03-05'), row('2026-03-09')] });
    const { result, mount, run } = setup({ people: PEOPLE, chosen: [] });
    await mount();

    await run((hook) => hook.pick({ kind: 'day', date: '2026-03-05' }));
    expect(result.current.selectedDay).toBe('2026-03-05');
    expect(result.current.picked).toBeNull();

    // A two-digit year is a period nothing can be read for: the pick changes nothing at all.
    await run((hook) => hook.pick({ kind: 'month', year: 26, month: 3 }));
    expect(result.current.selectedDay).toBe('2026-03-05');
    expect(result.current.picked).toBeNull();
  });

  it('opens a picked year on its first month heading, and toggleMonth opens and closes one', async () => {
    calendarReturns({ 'u1,u2': [row('2026-03-05'), row('2026-05-20')] });
    periodReturns(({ precision }) => (precision === 'month'
      ? [
        entry({ localId: 'march', date: '2026-03-05' }),
        entry({ localId: 'may', date: '2026-05-20' }),
      ]
      : []));
    const { result, mount, run } = setup({ people: PEOPLE, chosen: [] });
    await mount();

    await run((hook) => hook.pick({ kind: 'year', year: 2026 }));

    const entryKeys = () => result.current.rows
      .filter((r) => r.kind === 'entry')
      .map((r) => r.key);
    expect([...result.current.openMonths]).toEqual(['2026-03']);
    expect(entryKeys()).toEqual(['march']);
    expect(result.current.stickyIndices.length).toBe(2);

    await run((hook) => hook.toggleMonth('2026-05'));
    expect(entryKeys()).toEqual(['march', 'may']);

    await run((hook) => hook.toggleMonth('2026-03'));
    expect(entryKeys()).toEqual(['may']);
  });

  it('opens a second picked year on its own first heading, forgetting the first year’s taps', async () => {
    // The months somebody opened belong to the year they opened them in (016 FR-006). The first
    // year is left with *everything closed*, which is a real answer and not the null state, so
    // this also pins that a tapped `openMonths` is let go of on the next pick.
    calendarReturns({
      'u1,u2': [row('2026-03-05'), row('2025-07-04'), row('2025-09-09')],
    });
    periodReturns(({ precision, from }) => {
      if (precision !== 'month') return [];
      if (from.startsWith('2026')) return [entry({ localId: 'march', date: '2026-03-05' })];
      return [
        entry({ localId: 'july', date: '2025-07-04' }),
        entry({ localId: 'september', date: '2025-09-09' }),
      ];
    });
    const { result, mount, run } = setup({ people: PEOPLE, chosen: [] });
    await mount();

    const entryKeys = () => result.current.rows
      .filter((r) => r.kind === 'entry')
      .map((r) => r.key);

    await run((hook) => hook.pick({ kind: 'year', year: 2026 }));
    expect([...result.current.openMonths]).toEqual(['2026-03']);

    await run((hook) => hook.toggleMonth('2026-03'));
    expect([...result.current.openMonths]).toEqual([]);

    await run((hook) => hook.pick({ kind: 'year', year: 2025 }));
    expect([...result.current.openMonths]).toEqual(['2025-07']);
    expect(entryKeys()).toEqual(['july']);
  });
});

// ---------------------------------------------------------------------------
// Refresh, people changes and the empty message (FR-015, FR-017, FR-018)
// ---------------------------------------------------------------------------

describe('refresh and changes of people', () => {
  it('reloads both indexes and the page, keeping the choice and the picked period', async () => {
    calendarReturns({
      'u1,u2': [row('2026-03-01', 'month', 2)],
      u1: [row('2026-03-01', 'month', 1)],
    });
    periodReturns([entry()]);
    const { result, mount, run } = setup({ people: PEOPLE, chosen: ['u1'] });
    await mount();

    const indexes = getCalendar.mock.calls.length;
    const pages = getPeriod.mock.calls.length;
    expect(indexes).toBe(2);

    await run((hook) => hook.refresh());

    expect(getCalendar.mock.calls.length).toBe(indexes + 2);
    expect(getPeriod.mock.calls.length).toBeGreaterThan(pages);
    expect(result.current.picked).toEqual({ kind: 'month', year: 2026, month: 3 });
  });

  it('does not report loading while a refresh is in flight on a book that is already open', async () => {
    // FR-015's own path (fix round 1, Minor 3): a screen that keys its spinner off `loading`
    // must not blank the list a reader is looking at every time they pull to refresh.
    const second = deferred();
    let calls = 0;
    getCalendar.mockImplementation(async (token, ids) => {
      calls += 1;
      if (calls === 1) return { authorIds: ids, days: [row('2026-03-05')] };
      return second.promise;
    });
    const { result, mount, run, flush } = setup({ people: PEOPLE, chosen: [] });
    await mount();

    expect(result.current.loading).toBe(false);
    expect(result.current.selectedDay).toBe('2026-03-05');

    await run((hook) => hook.refresh());

    // The index really is being read again -- and the page is still the reader's page.
    expect(result.current.indexStatus).toBe('loading');
    expect(result.current.loading).toBe(false);
    expect(result.current.selectedDay).toBe('2026-03-05');

    await act(async () => {
      second.resolve({ authorIds: ['u1', 'u2'], days: [row('2026-03-05')] });
    });
    await flush();

    expect(result.current.loading).toBe(false);
    expect(result.current.selectedDay).toBe('2026-03-05');
  });

  it('does not report loading while a member who has just joined is being read', async () => {
    const joined = deferred();
    getCalendar.mockImplementation(async (token, ids) => {
      if (ids.length === 3) return joined.promise;
      return { authorIds: ids, days: [row('2026-03-05')] };
    });
    const { result, mount, update, flush } = setup({ people: PEOPLE, chosen: [] });
    await mount();

    expect(result.current.selectedDay).toBe('2026-03-05');

    await update({ people: [...PEOPLE, { id: 'u3', name: 'Father', position: 2 }] });

    expect(result.current.indexStatus).toBe('loading');
    expect(result.current.loading).toBe(false);
    expect(result.current.selectedDay).toBe('2026-03-05');

    await act(async () => {
      joined.resolve({ authorIds: ['u1', 'u2', 'u3'], days: [row('2026-03-05'), row('2026-04-02')] });
    });
    await flush();

    expect(result.current.loading).toBe(false);
    // Still the reader's own day: a member joining does not move anybody's page (R10).
    expect(result.current.selectedDay).toBe('2026-03-05');
  });

  it('rebuilds nothing when a screen hands it a freshly built people array', async () => {
    // Minor 6: `people` is a prop, and the natural way to write both screens rebuilds it on
    // every render (`household.map(...)`). Keyed on that array's identity, the chain
    // `bookIds → chosenIds → shown → built` would run `buildRows` over the whole period on
    // every render -- SC-005's 300-memory month. Keyed on the ids themselves, the same people
    // in a new array are the same book, and the rows are the very same rows.
    // With somebody chosen, so that the filter really builds a new list each time it runs --
    // which is what makes this case discriminating. (With nobody chosen `shown` hands back the
    // page's own array, so the rows would survive a rebuilt memo by luck rather than by design.)
    calendarReturns({}, [row('2026-03-01', 'month', 2)]);
    periodReturns([entry(), entry({ localId: 'e-2', date: '2026-03-07' })]);
    const { result, mount, update } = setup({ people: PEOPLE, chosen: ['u1'] });
    await mount();

    expect(result.current.picked).toEqual({ kind: 'month', year: 2026, month: 3 });
    const rowsBefore = result.current.rows;
    expect(rowsBefore.length).toBeGreaterThan(0);

    await update({ people: PEOPLE.map((person) => ({ ...person })) });

    expect(result.current.rows).toBe(rowsBefore);
    // The same two indexes as before, and no third: the same people are the same book.
    expect(getCalendar).toHaveBeenCalledTimes(2);
  });

  it('re-asks the book index when the set of people changes, and keeps the picked period', async () => {
    calendarReturns({}, [row('2026-03-05')]);
    const { result, mount, update, rerender } = setup({ people: PEOPLE, chosen: [] });
    await mount();

    expect(result.current.selectedDay).toBe('2026-03-05');
    expect(getCalendar).toHaveBeenCalledTimes(1);

    await update({ people: [...PEOPLE, { id: 'u3', name: 'Father', position: 2 }] });
    expect(getCalendar).toHaveBeenCalledTimes(2);
    expect(getCalendar).toHaveBeenLastCalledWith('token-1', ['u1', 'u2', 'u3']);
    expect(result.current.selectedDay).toBe('2026-03-05');

    // The same people in another order, and then the same people in a new array: the same
    // book, so nothing is re-asked.
    await update({ people: [PEOPLE[1], PEOPLE[0], { id: 'u3', name: 'Father', position: 2 }] });
    await rerender();
    expect(getCalendar).toHaveBeenCalledTimes(2);
  });

  it('drops a chosen id whose person has left the book', async () => {
    calendarReturns({}, [row('2026-03-05')]);
    const { result, mount, update } = setup({ people: PEOPLE, chosen: ['u2'] });
    await mount();

    expect(getCalendar).toHaveBeenCalledWith('token-1', ['u2']);

    await update({ people: [PEOPLE[0]] });

    // Nobody in the book is chosen any more, so the index is the book's own -- and nothing is
    // ever asked about a person who is no longer here.
    expect(getCalendar).not.toHaveBeenCalledWith('token-1', []);
    expect(result.current.choiceEmpty).toBe(false);
    expect(result.current.emptyMessage).toBeNull();
  });

  it('names the chosen people in the empty message, per period', async () => {
    calendarReturns({}, [row('2026-03-05'), row('2026-03-09')]);
    periodReturns([entry({ userId: 'u2' })]);
    const loadDay = async () => [entry({ userId: 'u2' })];
    const { result, mount, run } = setup({ people: PEOPLE, chosen: ['u1'], loadDay });
    await mount();

    expect(result.current.entries).toEqual([]);
    expect(result.current.emptyMessage).toBe('Nothing from Mother on this day');

    await run((hook) => hook.pick({ kind: 'month', year: 2026, month: 3 }));
    expect(result.current.emptyMessage).toBe('Nothing from Mother in this month');

    await run((hook) => hook.pick({ kind: 'year', year: 2026 }));
    expect(result.current.emptyMessage).toBe('Nothing from Mother in this year');
  });

  it('says nothing about an empty period when nobody is chosen', async () => {
    // With nobody chosen ◄ ► only land on periods with memories, so there is no named
    // message to show -- and the screen's own whole-book text is not this hook's to pick.
    calendarReturns({}, [row('2026-03-05')]);
    const { result, mount } = setup({ people: PEOPLE, chosen: [], loadDay: async () => [] });
    await mount();

    expect(result.current.entries).toEqual([]);
    expect(result.current.emptyMessage).toBeNull();
  });

  it('names two chosen people together', async () => {
    calendarReturns({}, [row('2026-03-05')]);
    const { result, mount } = setup({
      people: PEOPLE,
      chosen: ['u1', 'u2'],
      loadDay: async () => [],
    });
    await mount();

    expect(result.current.emptyMessage).toBe('Nothing from Mother and Akram on this day');
  });
});

// ---------------------------------------------------------------------------
// 028 T005 -- `openOn: 'today'`, `today` and `reopen()` (research R2, data-model *Period and
// calendar*). Only the clock is faked -- `Date` alone -- so `act` and the promises run as normal.
// ---------------------------------------------------------------------------

describe("028: openOn 'today', today and reopen()", () => {
  const FAKE_DATE_ONLY = {
    doNotFake: [
      'hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame',
      'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback', 'setImmediate',
      'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout',
    ],
  };

  /** Local time on a day of December 2026 -- built from calendar parts, never a date string. */
  const setClock = (day, hour = 12, minute = 0) => {
    jest.setSystemTime(new Date(2026, 11, day, hour, minute));
  };

  beforeEach(() => {
    jest.useFakeTimers(FAKE_DATE_ONLY);
    setClock(2); // Wednesday 2 December 2026, midday
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('opens on today when nothing is dated today', async () => {
    calendarReturns({ 'u1,u2': [row('2026-03-05'), row('2026-11-30')] });
    const loadDay = jest.fn(async () => []);
    const { result, mount } = setup({ people: PEOPLE, chosen: [], loadDay, openOn: 'today' });
    await mount();

    expect(result.current.today).toBe('2026-12-02');
    expect(result.current.selectedDay).toBe('2026-12-02');
    expect(result.current.periodKind).toBe('day');
    expect(result.current.picked).toBeNull();
    expect(result.current.entries).toEqual([]);
    expect(result.current.count).toBe(0);
    expect(result.current.loading).toBe(false);
    expect(result.current.openFailed).toBe(false);
    expect(result.current.bookEmpty).toBe(false);
    expect(loadDay).toHaveBeenCalledWith('2026-12-02');
  });

  it('opens on today when today has memories, not on a newer day', async () => {
    calendarReturns({ 'u1,u2': [row('2026-11-30'), row('2026-12-02'), row('2026-12-05')] });
    const loadDay = async (day) => (day === '2026-12-02' ? [entry({ date: day })] : []);
    const { result, mount } = setup({ people: PEOPLE, chosen: [], loadDay, openOn: 'today' });
    await mount();

    expect(result.current.selectedDay).toBe('2026-12-02');
    expect(result.current.count).toBe(1);
  });

  it('is loading, on today, while the index has not answered', async () => {
    const pending = deferred();
    getCalendar.mockImplementation(() => pending.promise);
    const { result, mount, flush } = setup({ people: PEOPLE, chosen: [], openOn: 'today' });
    await mount();

    expect(result.current.selectedDay).toBe('2026-12-02');
    expect(result.current.loading).toBe(true);
    expect(result.current.openFailed).toBe(false);

    await act(async () => {
      pending.resolve({ days: [row('2026-11-30')] });
    });
    await flush();
    expect(result.current.loading).toBe(false);
    expect(result.current.openFailed).toBe(false);
  });

  it('reports openFailed, never an empty today, when the index fails on first open', async () => {
    calendarReturns({ 'u1,u2': new Error('calendar down') });
    const { result, mount } = setup({ people: PEOPLE, chosen: [], openOn: 'today' });
    await mount();

    expect(result.current.openFailed).toBe(true);
    expect(result.current.loading).toBe(false);
    expect(result.current.bookEmpty).toBe(false);
  });

  it('reports openFailed when reopen() is followed by a failing index', async () => {
    calendarReturns({ 'u1,u2': [row('2026-11-30')] });
    const { result, mount, run } = setup({ people: PEOPLE, chosen: [], openOn: 'today' });
    await mount();
    expect(result.current.openFailed).toBe(false);

    calendarReturns({ 'u1,u2': new Error('calendar down') });
    await run((hook) => hook.reopen());

    expect(result.current.selectedDay).toBe('2026-12-02');
    expect(result.current.openFailed).toBe(true);
    expect(result.current.loading).toBe(false);
  });

  it('is loading after reopen() until the index answers, then neither loading nor failed', async () => {
    calendarReturns({ 'u1,u2': new Error('calendar down') });
    const { result, mount, run, flush } = setup({ people: PEOPLE, chosen: [], openOn: 'today' });
    await mount();
    expect(result.current.openFailed).toBe(true);

    const pending = deferred();
    getCalendar.mockImplementation(() => pending.promise);
    await run((hook) => hook.reopen());
    expect(result.current.loading).toBe(true);
    expect(result.current.openFailed).toBe(false);

    await act(async () => {
      pending.resolve({ days: [row('2026-11-30')] });
    });
    await flush();
    expect(result.current.loading).toBe(false);
    expect(result.current.openFailed).toBe(false);
  });

  it('keeps today and the period when the clock passes midnight while mounted', async () => {
    setClock(2, 23, 59);
    calendarReturns({ 'u1,u2': [row('2026-11-30')] });
    const { result, mount, rerender } = setup({ people: PEOPLE, chosen: [], openOn: 'today' });
    await mount();
    expect(result.current.today).toBe('2026-12-02');

    setClock(3, 0, 1);
    await rerender();

    expect(result.current.today).toBe('2026-12-02');
    expect(result.current.selectedDay).toBe('2026-12-02');
  });

  it('goes back to today, and reads the day again, on reopen() after picking an old month', async () => {
    calendarReturns({ 'u1,u2': [row('2026-03-05'), row('2026-11-30')] });
    const loadDay = jest.fn(async () => []);
    const { result, mount, run } = setup({ people: PEOPLE, chosen: [], loadDay, openOn: 'today' });
    await mount();

    await run((hook) => hook.pick({ kind: 'month', year: 2026, month: 3 }));
    expect(result.current.periodKind).toBe('month');
    loadDay.mockClear();

    await run((hook) => hook.reopen());
    expect(result.current.periodKind).toBe('day');
    expect(result.current.picked).toBeNull();
    expect(result.current.selectedDay).toBe('2026-12-02');
    expect(loadDay).toHaveBeenCalledWith('2026-12-02');
    expect(result.current.count).toBe(0);
  });

  it('re-reads today on reopen() after midnight', async () => {
    calendarReturns({ 'u1,u2': [row('2026-11-30')] });
    const loadDay = jest.fn(async () => []);
    const { result, mount, run } = setup({ people: PEOPLE, chosen: [], loadDay, openOn: 'today' });
    await mount();

    setClock(3, 0, 1);
    await run((hook) => hook.reopen());

    expect(result.current.today).toBe('2026-12-03');
    expect(result.current.selectedDay).toBe('2026-12-03');
    expect(loadDay).toHaveBeenCalledWith('2026-12-03');
  });

  it('keeps one reopen across renders, refreshes and reopens', async () => {
    calendarReturns({ 'u1,u2': [row('2026-11-30')] });
    const { result, mount, rerender, run } = setup({ people: PEOPLE, chosen: [], openOn: 'today' });
    await mount();
    const first = result.current.reopen;
    expect(typeof first).toBe('function');

    await rerender();
    await run((hook) => hook.refresh());
    await run((hook) => hook.reopen());

    expect(result.current.reopen).toBe(first);
  });

  it('opens on the newest day, as before, with no openOn', async () => {
    calendarReturns({ 'u1,u2': [row('2026-03-05'), row('2026-11-30')] });
    const { result, mount } = setup({ people: PEOPLE, chosen: [] });
    await mount();

    expect(result.current.selectedDay).toBe('2026-11-30');
    expect(result.current.loading).toBe(false);
    expect(result.current.openFailed).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// 028 T006 -- `extraDays` and the chip change (spec FR-011, FR-011a; research R2, R3;
// data-model *Period and calendar*). Today is Wednesday 2 December 2026; Monday is 30 November,
// Tuesday 1 December, Saturday 5 December.
// ---------------------------------------------------------------------------

describe("028: extraDays and the chip change under openOn 'today'", () => {
  const FAKE_DATE_ONLY = {
    doNotFake: [
      'hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame',
      'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback', 'setImmediate',
      'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout',
    ],
  };

  const FAMILY = [{ id: 'u3', name: 'Sister', avatarUrl: null, position: 0 }];

  beforeEach(() => {
    jest.useFakeTimers(FAKE_DATE_ONLY);
    jest.setSystemTime(new Date(2026, 11, 2, 12, 0));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  /** Opens Home's book on today, for the friends (u1, u2), with `extra` options. */
  async function openHome(byIds, extra = {}) {
    calendarReturns(byIds);
    const harness = setup({ people: PEOPLE, chosen: [], openOn: 'today', ...extra });
    await harness.mount();
    return harness;
  }

  describe('stepping', () => {
    it('steps ◄ from an empty today over an empty Tuesday to Monday (US2.2)', async () => {
      const { result, run } = await openHome({ 'u1,u2': [row('2026-11-30')] });
      expect(result.current.selectedDay).toBe('2026-12-02');
      expect(result.current.hasPrevious).toBe(true);

      await run((hook) => hook.step(-1));
      expect(result.current.selectedDay).toBe('2026-11-30');
    });

    it('stops ► from Monday on the empty today, and goes no further', async () => {
      const { result, run } = await openHome({ 'u1,u2': [row('2026-11-25'), row('2026-11-30')] });
      await run((hook) => hook.step(-1));
      expect(result.current.selectedDay).toBe('2026-11-30');

      await run((hook) => hook.step(1));
      expect(result.current.selectedDay).toBe('2026-12-02');
      expect(result.current.hasNext).toBe(false);
    });

    it('reaches ► from today a Saturday that has only an extra day (US2.3)', async () => {
      const { result, run } = await openHome(
        { 'u1,u2': [row('2026-11-30')] },
        { extraDays: ['2026-12-05'] },
      );
      expect(result.current.hasNext).toBe(true);

      await run((hook) => hook.step(1));
      expect(result.current.selectedDay).toBe('2026-12-05');
      // The extra day is a stop, not a memory.
      expect(result.current.count).toBe(0);
      expect(result.current.hasNext).toBe(false);
    });

    it('steps a month to one with only an extra day, skipping a current month that holds only the empty today, and counts 0 memories there', async () => {
      const { result, run } = await openHome(
        { 'u1,u2': [row('2026-11-30')] },
        { extraDays: ['2027-01-09'] },
      );
      await run((hook) => hook.pick({ kind: 'month', year: 2026, month: 11 }));
      expect(result.current.hasNext).toBe(true);

      await run((hook) => hook.step(1));
      expect(result.current.picked).toEqual({ kind: 'month', year: 2027, month: 1 });
      expect(result.current.count).toBe(0);
      expect(result.current.hasNext).toBe(false);
    });

    it('on Month, has no ► from last month when the current month holds only the empty today', async () => {
      const { result, run } = await openHome({ 'u1,u2': [row('2026-11-30')] });
      await run((hook) => hook.pick({ kind: 'month', year: 2026, month: 11 }));
      expect(result.current.hasNext).toBe(false);
      await run((hook) => hook.step(1));
      expect(result.current.picked).toEqual({ kind: 'month', year: 2026, month: 11 });
    });

    it('on Year, has no ► from last year when the current year holds only the empty today, and reaches a year of only extra days', async () => {
      const { result, run, update } = await openHome({ 'u1,u2': [row('2025-06-01')] });
      await run((hook) => hook.pick({ kind: 'year', year: 2025 }));
      expect(result.current.hasNext).toBe(false);

      await update({ extraDays: ['2027-03-03'] });
      expect(result.current.hasNext).toBe(true);
      await run((hook) => hook.step(1));
      expect(result.current.picked).toEqual({ kind: 'year', year: 2027 });
      expect(result.current.count).toBe(0);
    });

    it('with extraDays, month ◄ still stops on a month that holds only month-dated memories', async () => {
      const { result, run } = await openHome(
        { 'u1,u2': [row('2026-09-01', 'month'), row('2026-11-30')] },
        { extraDays: ['2026-07-07'] },
      );
      await run((hook) => hook.pick({ kind: 'month', year: 2026, month: 11 }));
      await run((hook) => hook.step(-1));
      expect(result.current.picked).toEqual({ kind: 'month', year: 2026, month: 9 });
      await run((hook) => hook.step(-1));
      expect(result.current.picked).toEqual({ kind: 'month', year: 2026, month: 7 });
      await run((hook) => hook.step(1));
      expect(result.current.picked).toEqual({ kind: 'month', year: 2026, month: 9 });
    });

    it('with extraDays, year ◄ still stops on a year that holds only year-dated memories', async () => {
      const { result, run } = await openHome(
        { 'u1,u2': [row('2025-01-01', 'year'), row('2026-11-30')] },
        { extraDays: ['2024-04-04'] },
      );
      await run((hook) => hook.pick({ kind: 'year', year: 2026 }));
      await run((hook) => hook.step(-1));
      expect(result.current.picked).toEqual({ kind: 'year', year: 2025 });
      await run((hook) => hook.step(-1));
      expect(result.current.picked).toEqual({ kind: 'year', year: 2024 });
      await run((hook) => hook.step(1));
      expect(result.current.picked).toEqual({ kind: 'year', year: 2025 });
    });

    it('never passes an extra day through new Date', async () => {
      const RealDate = global.Date;
      const seen = [];
      global.Date = class extends RealDate {
        constructor(...args) {
          if (typeof args[0] === 'string') seen.push(args[0]);
          super(...args);
        }
      };
      try {
        const { result, run } = await openHome(
          { 'u1,u2': [row('2026-11-30')] },
          { extraDays: ['2026-12-05', '2026-11-28'] },
        );
        await run((hook) => hook.step(1));
        expect(result.current.selectedDay).toBe('2026-12-05');
        await run((hook) => hook.step(-1));
        await run((hook) => hook.step(-1));
        await run((hook) => hook.step(-1));
        expect(result.current.selectedDay).toBe('2026-11-28');
      } finally {
        global.Date = RealDate;
      }
      expect(seen.filter((s) => s.startsWith('2026-12-05') || s.startsWith('2026-11-28'))).toEqual([]);
    });
  });

  describe('a chip change (FR-011a)', () => {
    /** Home on Monday 30 November, the friends' only memory day before today. */
    async function onMonday(familyRows, extra = {}) {
      const harness = await openHome({ 'u1,u2': [row('2026-11-30')], u3: familyRows }, extra);
      await harness.run((hook) => hook.step(-1));
      expect(harness.result.current.selectedDay).toBe('2026-11-30');
      return harness;
    }

    it('stays on the day on screen when the new people have something there', async () => {
      const { result, update } = await onMonday([row('2026-11-30'), row('2026-11-20')]);
      await update({ people: FAMILY });
      expect(result.current.selectedDay).toBe('2026-11-30');
    });

    it('moves to the nearest earlier day with something when the day on screen has nothing (US5.6)', async () => {
      const { result, update } = await onMonday([
        row('2026-11-20'), row('2026-11-25'), row('2026-12-01'),
      ]);
      await update({ people: FAMILY });
      expect(result.current.selectedDay).toBe('2026-11-25');
      expect(result.current.periodKind).toBe('day');
    });

    it('moves to the nearest later day when there is nothing earlier', async () => {
      const { result, update } = await onMonday([row('2026-12-01'), row('2026-11-30', 'month')]);
      await update({ people: FAMILY });
      expect(result.current.selectedDay).toBe('2026-12-01');
    });

    it('lands on the next day with something after today, not on the empty today', async () => {
      const { result, update } = await onMonday([row('2026-12-05')]);
      await update({ people: FAMILY });
      expect(result.current.selectedDay).toBe('2026-12-05');
    });

    it('goes to today when the new people have nothing at all', async () => {
      const { result, update } = await onMonday([]);
      await update({ people: FAMILY });
      expect(result.current.selectedDay).toBe('2026-12-02');
      expect(result.current.periodKind).toBe('day');
    });

    it('counts an extra day as something when choosing where to land', async () => {
      const { result, update } = await onMonday([row('2026-11-10')]);
      await update({ people: FAMILY, extraDays: ['2026-11-28'] });
      expect(result.current.selectedDay).toBe('2026-11-28');
    });

    it('stays on today when today is on screen, even with nothing there', async () => {
      const { result, update } = await openHome({ 'u1,u2': [row('2026-11-30')], u3: [row('2026-11-25')] });
      await update({ people: FAMILY });
      expect(result.current.selectedDay).toBe('2026-12-02');
    });

    it('moves a month on screen to the nearest month with something, keeping Month', async () => {
      const { result, run, update } = await openHome({
        'u1,u2': [row('2026-11-30')],
        u3: [row('2026-09-10'), row('2027-02-01')],
      });
      await run((hook) => hook.pick({ kind: 'month', year: 2026, month: 11 }));
      await update({ people: FAMILY });
      expect(result.current.picked).toEqual({ kind: 'month', year: 2026, month: 9 });
    });

    it("moves a month on screen to today's day page when the new people have nothing at all", async () => {
      const { result, run, update } = await openHome({ 'u1,u2': [row('2026-11-30')], u3: [] });
      await run((hook) => hook.pick({ kind: 'month', year: 2026, month: 11 }));
      await update({ people: FAMILY });
      expect(result.current.picked).toBeNull();
      expect(result.current.periodKind).toBe('day');
      expect(result.current.selectedDay).toBe('2026-12-02');
    });

    it('moves a year on screen to the nearest year with something, keeping Year', async () => {
      const { result, run, update } = await openHome({
        'u1,u2': [row('2026-11-30')],
        u3: [row('2024-05-05')],
      });
      await run((hook) => hook.pick({ kind: 'year', year: 2026 }));
      await update({ people: FAMILY });
      expect(result.current.picked).toEqual({ kind: 'year', year: 2024 });
    });

    it("is loading while the new people's index is read (controller ruling, T005 review)", async () => {
      const { result, update, flush } = await onMonday([]);
      const pending = deferred();
      getCalendar.mockImplementation(() => pending.promise);

      await update({ people: FAMILY });
      expect(result.current.loading).toBe(true);
      expect(result.current.openFailed).toBe(false);

      await act(async () => {
        pending.resolve({ days: [row('2026-11-20')] });
      });
      await flush();
      expect(result.current.loading).toBe(false);
      expect(result.current.selectedDay).toBe('2026-11-20');
    });

    it("reports openFailed when the new people's index fails (FR-023, controller ruling)", async () => {
      const { result, update } = await onMonday([]);
      calendarReturns({ u3: new Error('calendar down') });

      await update({ people: FAMILY });
      expect(result.current.openFailed).toBe(true);
      expect(result.current.loading).toBe(false);
    });
  });
});

describe("028: extraDays and a change of people under openOn 'newest'", () => {
  it('steps exactly as before with no extraDays', async () => {
    calendarReturns({ 'u1,u2': [row('2026-03-05'), row('2026-03-09')] });
    const { result, mount, run } = setup({ people: PEOPLE, chosen: [] });
    await mount();
    expect(result.current.hasNext).toBe(false);
    await run((hook) => hook.step(-1));
    expect(result.current.selectedDay).toBe('2026-03-05');
    expect(result.current.hasPrevious).toBe(false);
  });

  it('keeps the period on a change of people, even where the new people have nothing', async () => {
    calendarReturns({ 'u1,u2': [row('2026-03-09')], u3: [row('2026-01-01')] });
    const { result, mount, update } = setup({ people: PEOPLE, chosen: [] });
    await mount();
    expect(result.current.selectedDay).toBe('2026-03-09');

    await update({ people: [{ id: 'u3', name: 'Sister' }] });
    expect(result.current.selectedDay).toBe('2026-03-09');
  });
});

describe('028 T013: pageEntries, the whole period for a screen that builds its own rows', () => {
  it('hands back every memory of a picked year, closed months included', async () => {
    // Home mixes event lines into the rows (R6), so it needs the period's memories, not the
    // rows this hook built: a closed month's memories are in no row at all.
    calendarReturns({ 'u1,u2': [row('2026-02-03'), row('2026-07-13')] });
    periodReturns(({ precision }) => (precision === 'month'
      ? [
        entry({ localId: 'feb', date: '2026-02-03' }),
        entry({ localId: 'jul', date: '2026-07-13' }),
      ]
      : []));
    const { result, mount, run } = setup({ people: PEOPLE, chosen: [] });
    await mount();
    await run((hook) => hook.pick({ kind: 'year', year: 2026 }));

    expect(result.current.rows.filter((r) => r.kind === 'entry')).toHaveLength(1);
    expect(result.current.pageEntries.map((e) => e.localId).sort()).toEqual(['feb', 'jul']);
  });

  it('is empty while the page is loading and after it failed', async () => {
    calendarReturns({ 'u1,u2': [row('2026-03-05')] });
    const loadDay = jest.fn(async () => {
      throw new Error('offline');
    });
    const { result, mount } = setup({ people: PEOPLE, chosen: [], loadDay });
    await mount();

    expect(result.current.pageStatus).toBe('failed');
    expect(result.current.pageEntries).toEqual([]);
  });
});
