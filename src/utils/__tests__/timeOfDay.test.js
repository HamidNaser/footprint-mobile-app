/**
 * 067 T025: the hour/minute arithmetic behind the editing calendar's time stepper.
 *
 * Every function here takes and returns plain `{hour, minute}` numbers, never a `Date` -- so
 * these tests need no timezone of their own and run the same wherever `TZ` is set (the project's
 * own three-zone sweep, `scripts/test-tz.mjs`, includes `CalendarSheet.test.js`, which exercises
 * this module through the calendar; this file pins the arithmetic itself, directly, once).
 */
import {
  formatTimeOfDay,
  hour12Of,
  isPmHour,
  stepHour,
  stepMinute,
  toggleAmPmHour,
} from '../timeOfDay';

describe('hour12Of', () => {
  it('reads midnight and noon both as 12', () => {
    expect(hour12Of(0)).toBe(12);
    expect(hour12Of(12)).toBe(12);
  });

  it('reads every other hour as its own 12-hour number', () => {
    expect(hour12Of(1)).toBe(1);
    expect(hour12Of(11)).toBe(11);
    expect(hour12Of(13)).toBe(1);
    expect(hour12Of(23)).toBe(11);
  });
});

describe('isPmHour', () => {
  it('is false for the whole morning, including midnight', () => {
    expect(isPmHour(0)).toBe(false);
    expect(isPmHour(11)).toBe(false);
  });

  it('is true from noon through the whole evening', () => {
    expect(isPmHour(12)).toBe(true);
    expect(isPmHour(23)).toBe(true);
  });
});

describe('stepHour', () => {
  it('moves by one hour inside the day', () => {
    expect(stepHour(10, 1)).toBe(11);
    expect(stepHour(10, -1)).toBe(9);
  });

  it('wraps forward past 23 to 0', () => {
    expect(stepHour(23, 1)).toBe(0);
  });

  it('wraps backward past 0 to 23', () => {
    expect(stepHour(0, -1)).toBe(23);
  });
});

describe('stepMinute', () => {
  it('moves by one five-minute step inside the hour', () => {
    expect(stepMinute(10, 20, 1)).toEqual({ hour: 10, minute: 25 });
    expect(stepMinute(10, 20, -1)).toEqual({ hour: 10, minute: 15 });
  });

  it('carries into the next hour past the top of the hour', () => {
    expect(stepMinute(10, 58, 1)).toEqual({ hour: 11, minute: 3 });
  });

  it('carries back into the previous hour past the bottom of the hour', () => {
    expect(stepMinute(10, 2, -1)).toEqual({ hour: 9, minute: 57 });
  });

  it('wraps the whole day forward, 23:58 landing on 00:03', () => {
    expect(stepMinute(23, 58, 1)).toEqual({ hour: 0, minute: 3 });
  });

  it('wraps the whole day backward, 00:02 landing on 23:57', () => {
    expect(stepMinute(0, 2, -1)).toEqual({ hour: 23, minute: 57 });
  });
});

describe('toggleAmPmHour', () => {
  it('moves a morning hour into its afternoon twin, and back', () => {
    expect(toggleAmPmHour(9)).toBe(21);
    expect(toggleAmPmHour(21)).toBe(9);
  });

  it('moves midnight and noon into each other', () => {
    expect(toggleAmPmHour(0)).toBe(12);
    expect(toggleAmPmHour(12)).toBe(0);
  });
});

describe('formatTimeOfDay', () => {
  it('words midnight and noon by name, not "0" or "24"', () => {
    expect(formatTimeOfDay(0, 0)).toBe('12:00 AM');
    expect(formatTimeOfDay(12, 0)).toBe('12:00 PM');
  });

  it('pads a single-digit minute, and says AM or PM', () => {
    expect(formatTimeOfDay(15, 40)).toBe('3:40 PM');
    expect(formatTimeOfDay(9, 5)).toBe('9:05 AM');
  });
});
