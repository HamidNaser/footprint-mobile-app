/**
 * 046: the day a typed or spoken piece was written, and whether that is more than 2 calendar
 * days after the memory's day (data-model "Added later": lastDay is the day, the last day of the
 * month, or 31 December, by the memory's precision).
 */

import { writtenOnAt, isWrittenLater } from '../writtenOn';

describe('writtenOnAt', () => {
  it('is the LOCAL calendar day of the instant, never the UTC one', () => {
    // The suite runs in America/Los_Angeles (jest.config.js): 03:00 UTC on the 13th is still
    // the evening of the 12th there.
    expect(writtenOnAt('2026-12-13T03:00:00.000Z')).toBe('2026-12-12');
    expect(writtenOnAt(new Date(2026, 11, 12, 23, 59))).toBe('2026-12-12');
  });

  it('is today for no instant, and null for nonsense', () => {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    expect(writtenOnAt()).toBe(`${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`);
    expect(writtenOnAt('not a time')).toBeNull();
  });
});

describe('isWrittenLater', () => {
  it.each([
    ['2026-12-12', '2026-12-12', 'day', false], // the day itself
    ['2026-12-14', '2026-12-12', 'day', false], // two days after
    ['2026-12-15', '2026-12-12', 'day', true], // three days after
    ['2026-12-12', '2019-03-01', 'day', true], // years after
    ['2026-03-01', '2026-02-27', 'day', false], // across a month end (2026 is not a leap year), two days
    ['2026-03-02', '2026-02-27', 'day', true],
    ['2026-02-02', '2026-01-10', 'month', false], // month: from 31 January
    ['2026-02-03', '2026-01-10', 'month', true],
    ['1999-01-02', '1998-06-14', 'year', false], // year: from 31 December
    ['1999-01-03', '1998-06-14', 'year', true],
  ])('written %s for a memory of %s (%s) -> %s', (writtenOn, date, precision, expected) => {
    expect(isWrittenLater(writtenOn, date, precision)).toBe(expected);
  });

  it('is false when either day is unknown', () => {
    expect(isWrittenLater(null, '2019-03-01', 'day')).toBe(false);
    expect(isWrittenLater('2026-12-12', null, 'day')).toBe(false);
  });

  it('treats a missing precision as a day', () => {
    expect(isWrittenLater('2026-12-15', '2026-12-12')).toBe(true);
  });
});
