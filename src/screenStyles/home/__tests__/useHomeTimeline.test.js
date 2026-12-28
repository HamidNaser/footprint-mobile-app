/**
 * 086 T004: the New Home's For You history (research R2) -- one list, newest first, loaded a
 * window at a time from the calendar index, refreshed on focus.
 */
import React from 'react';
import renderer, { act } from 'react-test-renderer';

jest.mock('../../../services/JournalCalendarService', () => ({
  getCalendar: jest.fn(),
  getPeriod: jest.fn(),
}));
jest.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ accessToken: 'tok' }),
}));
const mockFocus = { cb: null };
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (cb) => {
    mockFocus.cb = cb;
  },
}));

const { getCalendar, getPeriod } = require('../../../services/JournalCalendarService');
const { useHomeTimeline, timelineSortKey } = require('../useHomeTimeline');

let latest;
function Probe({ ids }) {
  latest = useHomeTimeline(ids);
  return null;
}

const flush = () => act(async () => {
  for (let i = 0; i < 10; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await Promise.resolve();
  }
});

async function mount(ids) {
  let root;
  await act(async () => {
    root = renderer.create(<Probe ids={ids} />);
  });
  await flush();
  return root;
}

/** Simulates React Navigation focusing the screen (the first call is the mount's own focus). */
async function focus() {
  await act(async () => {
    mockFocus.cb();
  });
  await flush();
}

const entry = (serverId, date, createdAt, extra = {}) => ({
  serverId, localId: serverId, date, datePrecision: 'day', createdAt, ...extra,
});

/** Two windows: 500 memories on 2026-12-20 alone, then one more on 2026-06-01. */
const TWO_WINDOW_DAYS = {
  authorIds: ['a'],
  days: [
    { date: '2026-12-20', precision: 'day', count: 500 },
    { date: '2026-06-01', precision: 'day', count: 1 },
  ],
};

/** getPeriod answers by window `to` and precision from a table. */
function periodTable(table) {
  getPeriod.mockImplementation(async (_token, { to, precision }) => {
    const answer = table[`${to}|${precision}`];
    if (answer instanceof Error) throw answer;
    return answer || [];
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockFocus.cb = null;
  latest = undefined;
});

describe('useHomeTimeline', () => {
  it('makes no request at all for an empty list of people', async () => {
    await mount([]);
    expect(getCalendar).not.toHaveBeenCalled();
    expect(getPeriod).not.toHaveBeenCalled();
    expect(latest.status).toBe('ready');
    expect(latest.entries).toEqual([]);
    expect(latest.hasOlder).toBe(false);
  });

  it('reads the calendar once, then month and year for the newest window only', async () => {
    getCalendar.mockResolvedValue(TWO_WINDOW_DAYS);
    periodTable({ '2026-12-20|month': [entry('m1', '2026-12-20', 10)] });
    await mount(['a', 'b']);

    expect(getCalendar).toHaveBeenCalledTimes(1);
    expect(getCalendar).toHaveBeenCalledWith('tok', ['a', 'b']);
    expect(getPeriod).toHaveBeenCalledTimes(2);
    expect(getPeriod).toHaveBeenCalledWith('tok', {
      authorIds: ['a', 'b'], from: '2026-12-20', to: '2026-12-20', precision: 'month',
    });
    expect(getPeriod).toHaveBeenCalledWith('tok', {
      authorIds: ['a', 'b'], from: '2026-12-20', to: '2026-12-20', precision: 'year',
    });
    expect(latest.status).toBe('ready');
    expect(latest.entries.map((e) => e.serverId)).toEqual(['m1']);
    expect(latest.hasOlder).toBe(true);
  });

  it('is loading until the first window arrives', async () => {
    getCalendar.mockReturnValue(new Promise(() => {}));
    await mount(['a']);
    expect(latest.status).toBe('loading');
    expect(latest.entries).toEqual([]);
  });

  it('orders by civil date, then by when saved, newest first; month and year sort at their start', async () => {
    getCalendar.mockResolvedValue({
      authorIds: ['a'], days: [{ date: '2026-12-20', precision: 'day', count: 3 }],
    });
    periodTable({
      '2026-12-20|month': [
        entry('old', '2026-03-02', 50),
        entry('monthOnly', '2026-03-09', 99, { datePrecision: 'month' }),
        entry('sameDayEarly', '2026-03-01', 10),
        entry('sameDayLate', '2026-03-01', 20),
        entry('newest', '2026-12-20', 1),
      ],
      '2026-12-20|year': [
        entry('yearOnly', '2026-07-04', 500, { datePrecision: 'year' }),
        entry('newYearDay', '2026-01-01', 400),
      ],
    });
    await mount(['a']);
    expect(latest.entries.map((e) => e.serverId)).toEqual([
      'newest',
      'old',
      // month-only sorts on 2026-03-01, saved latest of that day
      'monthOnly',
      'sameDayLate',
      'sameDayEarly',
      // year-only sorts on 2026-01-01, saved later than the real New Year's Day memory
      'yearOnly',
      'newYearDay',
    ]);
  });

  it('sort key handles month-only and year-only strings without a Date', () => {
    expect(timelineSortKey({ date: '2025-08' })).toBe('2025-08-01');
    expect(timelineSortKey({ date: '2025' })).toBe('2025-01-01');
    expect(timelineSortKey({ date: '2025-08-17T00:00:00Z' })).toBe('2025-08-17');
    expect(timelineSortKey({ date: '2025-08-17', datePrecision: 'month' })).toBe('2025-08-01');
    expect(timelineSortKey({ date: null })).toBe('');
  });

  it('loads the next window on loadOlder, once at a time, with no duplicate serverId', async () => {
    getCalendar.mockResolvedValue(TWO_WINDOW_DAYS);
    periodTable({
      '2026-12-20|month': [entry('n1', '2026-12-20', 10)],
    });
    await mount(['a']);

    let release;
    getPeriod.mockImplementation((_t, { precision }) => (precision === 'month'
      ? new Promise((resolve) => {
        release = () => resolve([entry('o1', '2026-06-01', 5), entry('n1', '2026-12-20', 10)]);
      })
      : Promise.resolve([])));

    await act(async () => {
      latest.loadOlder();
      latest.loadOlder();
    });
    expect(latest.loadingOlder).toBe(true);
    // one window = one month + one year call; the second loadOlder asked for nothing
    expect(getPeriod).toHaveBeenCalledTimes(4);
    expect(getPeriod).toHaveBeenLastCalledWith('tok', {
      authorIds: ['a'], from: '2026-06-01', to: '2026-06-01', precision: 'year',
    });

    await act(async () => {
      release();
    });
    await flush();
    expect(latest.loadingOlder).toBe(false);
    expect(latest.entries.map((e) => e.serverId)).toEqual(['n1', 'o1']);
    expect(latest.hasOlder).toBe(false);

    // Nothing older left: loadOlder asks for nothing.
    getPeriod.mockClear();
    await act(async () => {
      latest.loadOlder();
    });
    expect(getPeriod).not.toHaveBeenCalled();
  });

  it('a failed first load is the error state, and retry loads again', async () => {
    getCalendar.mockRejectedValueOnce(new Error('503'));
    await mount(['a']);
    expect(latest.status).toBe('error');
    expect(latest.entries).toEqual([]);

    getCalendar.mockResolvedValue(TWO_WINDOW_DAYS);
    periodTable({ '2026-12-20|month': [entry('n1', '2026-12-20', 10)] });
    await act(async () => {
      latest.retry();
    });
    await flush();
    expect(latest.status).toBe('ready');
    expect(latest.entries.map((e) => e.serverId)).toEqual(['n1']);
  });

  it('a failed first window is the error state too (never a partial list)', async () => {
    getCalendar.mockResolvedValue(TWO_WINDOW_DAYS);
    periodTable({
      '2026-12-20|month': [entry('n1', '2026-12-20', 10)],
      '2026-12-20|year': new Error('500'),
    });
    await mount(['a']);
    expect(latest.status).toBe('error');
    expect(latest.entries).toEqual([]);
  });

  it('a failed older load keeps the list, offers a retry, and the retry appends', async () => {
    getCalendar.mockResolvedValue(TWO_WINDOW_DAYS);
    periodTable({
      '2026-12-20|month': [entry('n1', '2026-12-20', 10)],
      '2026-06-01|month': new Error('500'),
    });
    await mount(['a']);
    await act(async () => {
      latest.loadOlder();
    });
    await flush();
    expect(latest.status).toBe('ready');
    expect(latest.olderFailed).toBe(true);
    expect(latest.loadingOlder).toBe(false);
    expect(latest.entries.map((e) => e.serverId)).toEqual(['n1']);
    expect(latest.hasOlder).toBe(true);

    periodTable({
      '2026-12-20|month': [entry('n1', '2026-12-20', 10)],
      '2026-06-01|month': [entry('o1', '2026-06-01', 5)],
    });
    await act(async () => {
      latest.loadOlder();
    });
    await flush();
    expect(latest.olderFailed).toBe(false);
    expect(latest.entries.map((e) => e.serverId)).toEqual(['n1', 'o1']);
  });

  it('on a later focus re-reads the index and every loaded window, then swaps at once', async () => {
    getCalendar.mockResolvedValue(TWO_WINDOW_DAYS);
    periodTable({
      '2026-12-20|month': [entry('n1', '2026-12-20', 10), entry('n2', '2026-12-20', 20)],
      '2026-06-01|month': [entry('o1', '2026-06-01', 5)],
    });
    await mount(['a']);
    await act(async () => {
      latest.loadOlder();
    });
    await flush();
    expect(latest.entries.map((e) => e.serverId)).toEqual(['n2', 'n1', 'o1']);

    // The first focus is the mount's own: nothing is asked.
    getCalendar.mockClear();
    getPeriod.mockClear();
    await focus();
    expect(getCalendar).not.toHaveBeenCalled();

    // n2 was deleted elsewhere. The list stays as it was until the whole re-read lands.
    let releaseCalendar;
    getCalendar.mockImplementation(() => new Promise((resolve) => {
      releaseCalendar = () => resolve(TWO_WINDOW_DAYS);
    }));
    periodTable({
      '2026-12-20|month': [entry('n1', '2026-12-20', 10)],
      '2026-06-01|month': [entry('o1', '2026-06-01', 5)],
    });
    await focus();
    expect(getCalendar).toHaveBeenCalledTimes(1);
    expect(latest.status).toBe('ready');
    expect(latest.entries.map((e) => e.serverId)).toEqual(['n2', 'n1', 'o1']);

    await act(async () => {
      releaseCalendar();
    });
    await flush();
    // Both windows re-read (month + year each).
    expect(getPeriod).toHaveBeenCalledTimes(4);
    expect(latest.entries.map((e) => e.serverId)).toEqual(['n1', 'o1']);
    expect(latest.status).toBe('ready');
  });

  it('a failed focus refresh keeps what is shown', async () => {
    getCalendar.mockResolvedValue(TWO_WINDOW_DAYS);
    periodTable({ '2026-12-20|month': [entry('n1', '2026-12-20', 10)] });
    await mount(['a']);
    await focus();

    getCalendar.mockRejectedValueOnce(new Error('503'));
    await focus();
    expect(latest.status).toBe('ready');
    expect(latest.entries.map((e) => e.serverId)).toEqual(['n1']);
  });

  it('a focus after a failed first load tries again', async () => {
    getCalendar.mockRejectedValueOnce(new Error('503'));
    await mount(['a']);
    await focus();
    expect(latest.status).toBe('error');

    getCalendar.mockResolvedValue(TWO_WINDOW_DAYS);
    periodTable({ '2026-12-20|month': [entry('n1', '2026-12-20', 10)] });
    await focus();
    expect(latest.status).toBe('ready');
    expect(latest.entries.map((e) => e.serverId)).toEqual(['n1']);
  });

  it('update(serverId, patch) changes one memory in place', async () => {
    getCalendar.mockResolvedValue(TWO_WINDOW_DAYS);
    periodTable({
      '2026-12-20|month': [
        entry('n1', '2026-12-20', 10, { likeSummary: { likes: 0, likedByMe: false } }),
        entry('n2', '2026-12-20', 20),
      ],
    });
    await mount(['a']);
    const before = latest.entries;

    await act(async () => {
      latest.update('n1', { likeSummary: { likes: 1, likedByMe: true } });
    });
    expect(latest.entries.map((e) => e.serverId)).toEqual(['n2', 'n1']);
    expect(latest.entries[1].likeSummary).toEqual({ likes: 1, likedByMe: true });
    expect(latest.entries[1].date).toBe('2026-12-20');
    expect(latest.entries[0]).toBe(before[0]);

    // A function patch reads the current memory.
    await act(async () => {
      latest.update('n1', (e) => ({ likeSummary: { ...e.likeSummary, likes: e.likeSummary.likes + 1 } }));
    });
    expect(latest.entries[1].likeSummary).toEqual({ likes: 2, likedByMe: true });

    // An unknown id changes nothing.
    const now = latest.entries;
    await act(async () => {
      latest.update('nope', { likeSummary: null });
    });
    expect(latest.entries).toBe(now);
  });

  it('a heart change survives a later loadOlder', async () => {
    getCalendar.mockResolvedValue(TWO_WINDOW_DAYS);
    periodTable({
      '2026-12-20|month': [entry('n1', '2026-12-20', 10, { likeSummary: { likes: 0, likedByMe: false } })],
      '2026-06-01|month': [entry('o1', '2026-06-01', 5)],
    });
    await mount(['a']);
    await act(async () => {
      latest.update('n1', { likeSummary: { likes: 1, likedByMe: true } });
    });
    await act(async () => {
      latest.loadOlder();
    });
    await flush();
    expect(latest.entries[0].likeSummary).toEqual({ likes: 1, likedByMe: true });
  });

  it('a heart or comment made while a focus refresh is in flight is still there when it lands', async () => {
    getCalendar.mockResolvedValue(TWO_WINDOW_DAYS);
    periodTable({
      '2026-12-20|month': [
        entry('n1', '2026-12-20', 10, { likeSummary: { likes: 0, likedByMe: false }, commentsCount: 0 }),
        entry('n2', '2026-12-20', 20),
      ],
    });
    await mount(['a']);
    await focus();

    // The refresh reads the server before the heart is sent: its copy has no heart.
    let releaseCalendar;
    getCalendar.mockImplementation(() => new Promise((resolve) => {
      releaseCalendar = () => resolve(TWO_WINDOW_DAYS);
    }));
    await focus();

    await act(async () => {
      latest.update('n1', { likeSummary: { likes: 1, likedByMe: true } });
      latest.update('n1', (e) => ({ commentsCount: e.commentsCount + 1 }));
    });
    expect(latest.entries[1].likeSummary).toEqual({ likes: 1, likedByMe: true });

    await act(async () => {
      releaseCalendar();
    });
    await flush();
    expect(latest.entries.map((e) => e.serverId)).toEqual(['n2', 'n1']);
    expect(latest.entries[1].likeSummary).toEqual({ likes: 1, likedByMe: true });
    expect(latest.entries[1].commentsCount).toBe(1);

    // Once landed, the patch is not applied again over a later server copy.
    getCalendar.mockResolvedValue(TWO_WINDOW_DAYS);
    periodTable({
      '2026-12-20|month': [
        entry('n1', '2026-12-20', 10, { likeSummary: { likes: 0, likedByMe: false }, commentsCount: 0 }),
        entry('n2', '2026-12-20', 20),
      ],
    });
    await focus();
    expect(latest.entries[1].likeSummary).toEqual({ likes: 0, likedByMe: false });
    expect(latest.entries[1].commentsCount).toBe(0);
  });

  it('an older window loaded while a focus refresh is in flight is not undone when it lands', async () => {
    getCalendar.mockResolvedValue(TWO_WINDOW_DAYS);
    periodTable({
      '2026-12-20|month': [entry('n1', '2026-12-20', 10)],
      '2026-06-01|month': [entry('o1', '2026-06-01', 5)],
    });
    await mount(['a']);
    await focus();

    let releaseCalendar;
    getCalendar.mockImplementation(() => new Promise((resolve) => {
      releaseCalendar = () => resolve(TWO_WINDOW_DAYS);
    }));
    await focus();

    await act(async () => {
      latest.loadOlder();
    });
    await flush();
    expect(latest.entries.map((e) => e.serverId)).toEqual(['n1', 'o1']);

    await act(async () => {
      releaseCalendar();
    });
    await flush();
    expect(latest.entries.map((e) => e.serverId)).toEqual(['n1', 'o1']);
    expect(latest.hasOlder).toBe(false);
  });

  it('a new list of people loads afresh and drops the old answer', async () => {
    getCalendar.mockResolvedValue(TWO_WINDOW_DAYS);
    periodTable({ '2026-12-20|month': [entry('n1', '2026-12-20', 10)] });
    const root = await mount(['a']);

    getCalendar.mockResolvedValue({ authorIds: ['b'], days: [] });
    await act(async () => {
      root.update(<Probe ids={['b']} />);
    });
    await flush();
    expect(getCalendar).toHaveBeenLastCalledWith('tok', ['b']);
    expect(latest.status).toBe('ready');
    expect(latest.entries).toEqual([]);
    expect(latest.hasOlder).toBe(false);
  });

  it('the same people in a new array do not reload', async () => {
    getCalendar.mockResolvedValue(TWO_WINDOW_DAYS);
    periodTable({ '2026-12-20|month': [entry('n1', '2026-12-20', 10)] });
    const root = await mount(['a', 'b']);
    await act(async () => {
      root.update(<Probe ids={['a', 'b']} />);
    });
    await flush();
    expect(getCalendar).toHaveBeenCalledTimes(1);
  });
});
