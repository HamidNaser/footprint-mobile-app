/**
 * 028 final-review fix 1 -- a token renewal never blanks the open book.
 *
 * Access tokens last fifteen minutes and background sync renews them, so `useAuth().accessToken`
 * changes under a reader who is doing nothing. A renewal alone must not reset a ready index or a
 * ready page to loading, nor re-read them. It *is* the one thing that heals a read that failed on
 * an expired token (`authFetch` does not renew on a 401), so a renewal re-reads exactly what
 * failed and nothing else. Signing in from no token still opens the book.
 *
 * Kept in its own file because 019's suite mocks one fixed token and stays unedited.
 */

let mockToken = 'token-1';

jest.mock('../../services/JournalCalendarService', () => ({
  getCalendar: jest.fn(),
  getPeriod: jest.fn(),
}));

jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ accessToken: mockToken }),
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

const row = (date, precision = 'day', count = 1) => ({ date, precision, count });

const entry = (overrides = {}) => ({
  localId: 'e-1',
  serverId: 'e-1',
  userId: 'u1',
  date: '2026-12-02',
  datePrecision: 'day',
  createdAt: 1000,
  contentBlocks: [],
  ...overrides,
});

function calendarReturns(byIds, fallback = []) {
  getCalendar.mockImplementation(async (token, ids) => {
    const key = [...ids].sort().join(',');
    const answer = Object.prototype.hasOwnProperty.call(byIds, key) ? byIds[key] : fallback;
    if (answer instanceof Error) throw answer;
    return { authorIds: ids, days: answer };
  });
}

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
    mount: async () => {
      await act(async () => {
        tree = renderer.create(<Probe o={props} />);
      });
      await flush();
    },
    /** The auth context handing down a different token: a re-render with the same inputs. */
    renewTo: async (token) => {
      mockToken = token;
      props = { ...props };
      await act(async () => {
        tree.update(<Probe o={props} />);
      });
      await flush();
    },
    run: async (fn) => {
      await act(async () => {
        fn(out.current);
      });
      await flush();
    },
  };
}

const FAKE_DATE_ONLY = {
  doNotFake: [
    'hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame',
    'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback', 'setImmediate',
    'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout',
  ],
};

beforeEach(() => {
  mockToken = 'token-1';
  getCalendar.mockReset();
  getPeriod.mockReset();
  calendarReturns({ 'u1,u2': [row('2026-12-02')], u1: [row('2026-12-02')] });
  getPeriod.mockImplementation(async () => []);
  jest.useFakeTimers(FAKE_DATE_ONLY);
  jest.setSystemTime(new Date(2026, 11, 2, 12, 0)); // Wednesday 2 December 2026, midday
});

afterEach(() => {
  jest.useRealTimers();
});

describe('028: a token renewal never blanks the open book', () => {
  it("keeps a ready page ready, with the same entries and no new reads (openOn 'today')", async () => {
    const loadDay = jest.fn(async () => [entry()]);
    const { result, mount, renewTo } = setup({
      people: PEOPLE, chosen: [], loadDay, openOn: 'today',
    });
    await mount();
    expect(result.current.pageStatus).toBe('ready');
    expect(result.current.indexStatus).toBe('ready');
    const entriesBefore = result.current.pageEntries;
    expect(entriesBefore).toHaveLength(1);
    const calendarCalls = getCalendar.mock.calls.length;
    const dayCalls = loadDay.mock.calls.length;

    await renewTo('token-2');

    expect(result.current.pageStatus).toBe('ready');
    expect(result.current.indexStatus).toBe('ready');
    expect(result.current.loading).toBe(false);
    expect(result.current.pageEntries).toEqual(entriesBefore);
    expect(getCalendar.mock.calls.length).toBe(calendarCalls);
    expect(loadDay.mock.calls.length).toBe(dayCalls);
  });

  it('keeps a ready chosen index ready, with no new reads', async () => {
    const { result, mount, renewTo } = setup({ people: PEOPLE, chosen: ['u1'], openOn: 'today' });
    await mount();
    expect(result.current.indexStatus).toBe('ready');
    const calendarCalls = getCalendar.mock.calls.length;

    await renewTo('token-2');

    expect(result.current.indexStatus).toBe('ready');
    expect(getCalendar.mock.calls.length).toBe(calendarCalls);
  });

  it('reads with the renewed token on the next refresh', async () => {
    const { mount, renewTo, run } = setup({ people: PEOPLE, chosen: [], openOn: 'today' });
    await mount();
    await renewTo('token-2');
    getCalendar.mockClear();

    await run((hook) => hook.refresh());

    expect(getCalendar).toHaveBeenCalledWith('token-2', ['u1', 'u2']);
  });

  it('re-reads a page that failed, once the token is renewed', async () => {
    let fail = true;
    const loadDay = jest.fn(async () => {
      if (fail) throw new Error('401');
      return [entry()];
    });
    const { result, mount, renewTo } = setup({
      people: PEOPLE, chosen: [], loadDay, openOn: 'today',
    });
    await mount();
    expect(result.current.pageStatus).toBe('failed');
    const calendarCalls = getCalendar.mock.calls.length;

    fail = false;
    await renewTo('token-2');

    expect(result.current.pageStatus).toBe('ready');
    expect(result.current.pageEntries).toHaveLength(1);
    // Only what failed is read again: the ready index is left alone.
    expect(getCalendar.mock.calls.length).toBe(calendarCalls);
  });

  it('re-reads a book index that failed, with the renewed token', async () => {
    calendarReturns({ 'u1,u2': new Error('401') });
    const { result, mount, renewTo } = setup({ people: PEOPLE, chosen: [] });
    await mount();
    expect(result.current.openFailed).toBe(true);

    calendarReturns({ 'u1,u2': [row('2026-03-05')] });
    getCalendar.mockClear();
    await renewTo('token-2');

    expect(getCalendar).toHaveBeenCalledWith('token-2', ['u1', 'u2']);
    expect(result.current.openFailed).toBe(false);
    expect(result.current.selectedDay).toBe('2026-03-05');
  });

  it('re-reads a chosen index that failed, with the renewed token', async () => {
    calendarReturns({ 'u1,u2': [row('2026-12-02')], u1: new Error('401') });
    const { result, mount, renewTo } = setup({ people: PEOPLE, chosen: ['u1'], openOn: 'today' });
    await mount();
    expect(result.current.indexStatus).toBe('failed');

    calendarReturns({ 'u1,u2': [row('2026-12-02')], u1: [row('2026-12-02')] });
    getCalendar.mockClear();
    await renewTo('token-2');

    expect(getCalendar).toHaveBeenCalledTimes(1);
    expect(getCalendar).toHaveBeenCalledWith('token-2', ['u1']);
    expect(result.current.indexStatus).toBe('ready');
  });

  it('opens the book when the reader signs in from no token', async () => {
    mockToken = null;
    const loadDay = jest.fn(async () => [entry()]);
    const { result, mount, renewTo } = setup({
      people: PEOPLE, chosen: [], loadDay, openOn: 'today',
    });
    await mount();
    getCalendar.mockClear();
    loadDay.mockClear();

    await renewTo('token-1');

    expect(getCalendar).toHaveBeenCalledWith('token-1', ['u1', 'u2']);
    expect(loadDay).toHaveBeenCalledWith('2026-12-02');
    expect(result.current.pageStatus).toBe('ready');
    expect(result.current.pageEntries).toHaveLength(1);
  });
});
