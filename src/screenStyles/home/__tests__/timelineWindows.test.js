/**
 * 086 T002: the windows the New Home walks back through, and the time text on a card.
 * Strings only -- run in three time zones by hand (see the report), nothing here may move a day.
 */
import { planTimelineWindows, memoryTimeText } from '../timelineWindows';

jest.mock('../../../components/journal/JournalEntryCard', () => ({
  formatRelativeTime: (t) => `rel:${t}`,
}));

describe('planTimelineWindows', () => {
  it('returns nothing for no days', () => {
    expect(planTimelineWindows([])).toEqual([]);
    expect(planTimelineWindows(undefined)).toEqual([]);
    expect(planTimelineWindows({})).toEqual([]);
  });

  it('puts a few days in one window, newest end first as to', () => {
    const days = [
      { date: '2026-01-01', count: 2 },
      { date: '2026-03-05', count: 3 },
      { date: '2026-02-10', count: 1 },
    ];
    expect(planTimelineWindows(days)).toEqual([{ from: '2026-01-01', to: '2026-03-05' }]);
  });

  it('sums rows of one date', () => {
    const days = [
      { date: '2026-05-02', count: 300 },
      { date: '2026-05-02', count: 150 },
      { date: '2026-05-01', count: 60 },
    ];
    expect(planTimelineWindows(days)).toEqual([
      { from: '2026-05-02', to: '2026-05-02' },
      { from: '2026-05-01', to: '2026-05-01' },
    ]);
  });

  it('closes a window at about 500 memories, newest window first', () => {
    const days = [
      { date: '2026-06-03', count: 250 },
      { date: '2026-06-02', count: 250 },
      { date: '2026-06-01', count: 1 },
    ];
    expect(planTimelineWindows(days)).toEqual([
      { from: '2026-06-02', to: '2026-06-03' },
      { from: '2026-06-01', to: '2026-06-01' },
    ]);
  });

  it('never splits a day, even one over the target', () => {
    const days = [{ date: '2026-06-03', count: 900 }, { date: '2026-06-02', count: 1 }];
    expect(planTimelineWindows(days)).toEqual([
      { from: '2026-06-03', to: '2026-06-03' },
      { from: '2026-06-02', to: '2026-06-02' },
    ]);
  });

  it('closes a window at 365 days, counting both end days', () => {
    // 2026-12-31 back to 2026-01-01 is 365 days: fits. 2025-12-31 would make 366: does not.
    const fits = [{ date: '2026-12-31', count: 1 }, { date: '2026-01-01', count: 1 }];
    expect(planTimelineWindows(fits)).toEqual([{ from: '2026-01-01', to: '2026-12-31' }]);
    const over = [{ date: '2026-12-31', count: 1 }, { date: '2025-12-31', count: 1 }];
    expect(planTimelineWindows(over)).toEqual([
      { from: '2026-12-31', to: '2026-12-31' },
      { from: '2025-12-31', to: '2025-12-31' },
    ]);
  });

  it('reads the day from a full timestamp string, ignores unusable rows, counts a zero as one', () => {
    const days = [
      { date: '2026-04-02T00:00:00Z', count: 0 },
      { date: 'nonsense', count: 5 },
      null,
      { date: '2026-04-01', count: 1 },
    ];
    expect(planTimelineWindows(days)).toEqual([{ from: '2026-04-01', to: '2026-04-02' }]);
  });

  it('covers every day exactly once across windows', () => {
    const days = Array.from({ length: 40 }, (_, i) => ({
      date: `2025-${String((i % 12) + 1).padStart(2, '0')}-${String(i < 12 ? 1 : i < 24 ? 2 : 3).padStart(2, '0')}`,
      count: 60,
    }));
    const windows = planTimelineWindows(days);
    const keys = [...new Set(days.map((d) => d.date))].sort();
    const covered = keys.filter((k) => windows.filter((w) => w.from <= k && k <= w.to).length === 1);
    expect(covered).toEqual(keys);
  });
});

describe('memoryTimeText', () => {
  const today = '2026-12-28';

  it('uses the time since saving only for a memory dated today', () => {
    expect(memoryTimeText('2026-12-28', 1234, today)).toBe('rel:1234');
  });

  it('shows "Dec 25" in the same year', () => {
    expect(memoryTimeText('2026-12-25', 1234, today)).toBe('Dec 25');
    expect(memoryTimeText('2026-01-05', 1234, today)).toBe('Jan 5');
  });

  it('shows "Dec 25, 2025" in another year, including a 2019 import', () => {
    expect(memoryTimeText('2025-12-25', 1234, today)).toBe('Dec 25, 2025');
    expect(memoryTimeText('2019-06-30', 1234, today)).toBe('Jun 30, 2019');
  });

  it('shows month-only as "Aug 2025" and year-only as "2025"', () => {
    expect(memoryTimeText('2025-08', 1234, today)).toBe('Aug 2025');
    expect(memoryTimeText('2026-12', 1234, today)).toBe('Dec 2026');
    expect(memoryTimeText('2025', 1234, today)).toBe('2025');
  });

  it('ignores a time part and returns an empty string for an unreadable date', () => {
    expect(memoryTimeText('2026-12-25T23:30:00Z', 1, today)).toBe('Dec 25');
    expect(memoryTimeText('', 1, today)).toBe('');
    expect(memoryTimeText(undefined, 1, today)).toBe('');
    expect(memoryTimeText('soon', 1, today)).toBe('');
  });
});
