import { formatMemoryDate } from '../formatMemoryDate';

describe('formatMemoryDate', () => {
  const day = { date: '2026-03-14', datePrecision: 'day' };

  it('day with a time (12-hour)', () => {
    expect(formatMemoryDate({ ...day, time: '19:42' })).toBe('Mar 14, 2026 · 7:42 PM');
    expect(formatMemoryDate({ ...day, time: '19:42' }, { hour12: true })).toBe('Mar 14, 2026 · 7:42 PM');
  });

  it('day with a time (24-hour)', () => {
    expect(formatMemoryDate({ ...day, time: '19:42' }, { hour12: false })).toBe('Mar 14, 2026 · 19:42');
  });

  it('midnight and noon in 12-hour', () => {
    expect(formatMemoryDate({ ...day, time: '00:05' })).toBe('Mar 14, 2026 · 12:05 AM');
    expect(formatMemoryDate({ ...day, time: '12:00' })).toBe('Mar 14, 2026 · 12:00 PM');
  });

  it('day without a time', () => {
    expect(formatMemoryDate(day)).toBe('Mar 14, 2026');
    expect(formatMemoryDate({ ...day, time: null })).toBe('Mar 14, 2026');
    expect(formatMemoryDate({ ...day, time: '' })).toBe('Mar 14, 2026');
  });

  it('month and year precisions, with or without a time, never show the time', () => {
    expect(formatMemoryDate({ date: '2026-03-01', datePrecision: 'month' })).toBe('March 2026');
    expect(formatMemoryDate({ date: '2026-03-01', datePrecision: 'month', time: '19:42' })).toBe('March 2026');
    expect(formatMemoryDate({ date: '2026-01-01', datePrecision: 'year' })).toBe('2026');
    expect(formatMemoryDate({ date: '2026-01-01', datePrecision: 'year', time: '19:42' })).toBe('2026');
  });

  it('a missing precision is a day', () => {
    expect(formatMemoryDate({ date: '2026-03-14' })).toBe('Mar 14, 2026');
    expect(formatMemoryDate({ date: '2026-03-14', time: '07:42' })).toBe('Mar 14, 2026 · 7:42 AM');
  });

  it('a date carrying a time part still reads as its civil day', () => {
    expect(formatMemoryDate({ date: '2026-03-14T00:00:00Z' })).toBe('Mar 14, 2026');
  });

  it('an unreadable time is left off', () => {
    expect(formatMemoryDate({ ...day, time: '25:99' })).toBe('Mar 14, 2026');
    expect(formatMemoryDate({ ...day, time: 'noon' })).toBe('Mar 14, 2026');
  });

  // 102 review fix: real entries carry the time as `{ hour, minute }` (timeOfDayFromWire).
  it('reads the stored { hour, minute } time (12-hour and 24-hour)', () => {
    expect(formatMemoryDate({ ...day, time: { hour: 19, minute: 42 } })).toBe('Mar 14, 2026 · 7:42 PM');
    expect(formatMemoryDate({ ...day, time: { hour: 19, minute: 42 } }, { hour12: false })).toBe('Mar 14, 2026 · 19:42');
    expect(formatMemoryDate({ ...day, time: { hour: 0, minute: 5 } })).toBe('Mar 14, 2026 · 12:05 AM');
    expect(formatMemoryDate({ ...day, time: { hour: 7, minute: 3 } }, { hour12: false })).toBe('Mar 14, 2026 · 07:03');
  });

  it('an unreadable { hour, minute } time is left off', () => {
    for (const time of [
      { hour: 24, minute: 0 }, { hour: 12, minute: 60 }, { hour: -1, minute: 0 },
      { hour: 7.5, minute: 0 }, { hour: '19', minute: '42' }, { hour: 19 }, { minute: 42 }, {},
      { hour: NaN, minute: 0 },
    ]) {
      expect(formatMemoryDate({ ...day, time })).toBe('Mar 14, 2026');
    }
  });

  it('month and year precisions never show a { hour, minute } time', () => {
    expect(formatMemoryDate({ date: '2026-03-01', datePrecision: 'month', time: { hour: 19, minute: 42 } })).toBe('March 2026');
    expect(formatMemoryDate({ date: '2026-01-01', datePrecision: 'year', time: { hour: 19, minute: 42 } })).toBe('2026');
  });

  it('an unreadable date gives null', () => {
    expect(formatMemoryDate(null)).toBeNull();
    expect(formatMemoryDate({})).toBeNull();
    expect(formatMemoryDate({ date: 'soon' })).toBeNull();
    expect(formatMemoryDate({ date: '2026-13-40' })).toBeNull();
    expect(formatMemoryDate({ date: 20260314 })).toBeNull();
  });

  describe('a civil date is a day under any time zone', () => {
    const original = process.env.TZ;
    afterEach(() => { process.env.TZ = original; });

    it.each(['America/Los_Angeles', 'UTC', 'Australia/Brisbane'])('%s', (tz) => {
      process.env.TZ = tz;
      expect(formatMemoryDate({ date: '2026-03-14', datePrecision: 'day' })).toBe('Mar 14, 2026');
      expect(formatMemoryDate({ date: '2026-01-01', datePrecision: 'month' })).toBe('January 2026');
      expect(formatMemoryDate({ date: '2026-01-01', datePrecision: 'year' })).toBe('2026');
      expect(formatMemoryDate({ date: '2026-12-31', datePrecision: 'day', time: '23:59' })).toBe('Dec 31, 2026 · 11:59 PM');
    });
  });
});
