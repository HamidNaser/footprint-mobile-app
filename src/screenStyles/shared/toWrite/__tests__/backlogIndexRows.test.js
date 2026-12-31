import { backlogIndexRows } from '../backlogIndexRows';
import { buildIndex } from '../../../../utils/calendarModel';

const m = (entryId, date, datePrecision) => ({ entryId, date, datePrecision });

describe('backlogIndexRows', () => {
  const data = {
    places: [
      { placeId: 'p1', memories: [m('a', '2025-08-14', 'day'), m('b', '2025-08-14', 'day'), m('c', '2025-08-01', 'month')] },
      { placeId: 'p2', memories: [m('d', '2024-01-01', 'year'), m('e', '2025-08-20', undefined)] },
    ],
    skipped: [m('s', '2023-03-03', 'day')],
  };

  it('gives one row per waiting memory, shaped for buildIndex', () => {
    const rows = backlogIndexRows(data);
    expect(rows).toHaveLength(5);
    expect(rows[0]).toEqual({ day: '2025-08-14', precision: 'day', count: 1 });
    expect(rows[4]).toEqual({ day: '2025-08-20', precision: 'day', count: 1 });
  });

  it('feeds buildIndex: day, month and year counts', () => {
    const index = buildIndex(backlogIndexRows(data));
    expect(index.days.get('2025-08-14')).toBe(2);
    expect(index.days.get('2025-08-20')).toBe(1);
    expect(index.days.has('2025-08-01')).toBe(false);
    expect(index.months.get('2025-08')).toBe(4);
    expect(index.roughMonths.get('2025-08')).toBe(1);
    expect(index.years.get('2025')).toBe(4);
    expect(index.years.get('2024')).toBe(1);
    expect(index.roughYears.get('2024')).toBe(1);
  });

  it('leaves skipped items out', () => {
    const index = buildIndex(backlogIndexRows(data));
    expect(index.years.has('2023')).toBe(false);
  });

  it('leaves out unreadable dates and tolerates empty input', () => {
    expect(backlogIndexRows({ places: [{ memories: [m('x', 'nope', 'day'), null] }] })).toEqual([]);
    expect(backlogIndexRows(null)).toEqual([]);
    expect(backlogIndexRows({})).toEqual([]);
  });

  it('reads a date carrying a time part as its civil day', () => {
    expect(backlogIndexRows({ places: [{ memories: [m('x', '2025-08-14T23:30:00Z', 'day')] }] }))
      .toEqual([{ day: '2025-08-14', precision: 'day', count: 1 }]);
  });
});
