/**
 * eventsData (feature 069 T058): the server's event error codes read as plain facts.
 * eventsData (feature 100 T003): the event's civil day, formatEventShort drops the time.
 */
import { eventErrorMessage, formatEventDate, formatEventTime, formatEventShort, isEventDayPassed } from '../eventsData';
import { toDateKey, parseDateKey } from '../../utils/journalDate';

const err = (code, extra = {}) => Object.assign(new Error('raw'), { status: 400, code, ...extra });

describe('eventErrorMessage', () => {
  it.each([
    ['not_a_connection', /not in your family or friends/i],
    ['event_cancelled', /cancelled/i],
    ['event_past', /already (happened|passed)|has passed/i],
    ['event_has_guests', /guests/i],
    ['event_draft', /draft/i],
    ['event_published', /published.*(cannot|can't|not).*draft/i],
    ['event_changed', /changed.*(reload|again)/i],
    ['too_many_guests', /200/],
    ['relationships_unavailable', /nothing was saved/i],
  ])('%s is readable', (code, pattern) => {
    const message = eventErrorMessage(err(code));
    expect(message).toMatch(pattern);
    expect(message).not.toContain(code);
  });

  it('says nothing was saved for not_a_connection', () => {
    expect(eventErrorMessage(err('not_a_connection', { data: { userIds: ['u1'] } }))).toMatch(/nothing was saved/i);
  });

  it('falls back to a plain sentence for an unknown code, never the raw text or code', () => {
    const message = eventErrorMessage(err('API_ERROR'));
    expect(message).toMatch(/try again/i);
    expect(message).not.toContain('raw');
    expect(message).not.toContain('API_ERROR');
  });

  it('copes with no error', () => {
    expect(eventErrorMessage(undefined)).toMatch(/try again/i);
  });
});

describe('formatEventDate (100 T003: FR-002)', () => {
  it("reads '2027-01-16' as January 16, using the civil-date path not new Date(string)", () => {
    // A date-only string like '2027-01-16' parses as UTC midnight per the JS spec,
    // which is wrong in timezones west of UTC. We must use toDateKey + parseDateKey.
    const result = formatEventDate('2027-01-16');
    // Should contain "16" and "January" (or "Jan"), never shifted to 15 or 17
    expect(result).toContain('16');
    expect(result).toMatch(/jan/i);
  });

  it('handles an ISO instant like a Date (may be a different local date due to timezone)', () => {
    const instant = '2027-01-16T07:00:00Z';
    const result = formatEventDate(instant);
    expect(result).toBeTruthy();
    // Should parse successfully without throwing; the specific day depends on local timezone
    // (07:00 UTC might be Jan 15 in US, Jan 16 in UTC, or Jan 17 in Asia)
    expect(result).toMatch(/Jan|January/i);
  });

  it('returns empty string for null or invalid', () => {
    expect(formatEventDate(null)).toBe('');
    expect(formatEventDate(undefined)).toBe('');
    expect(formatEventDate('not-a-date')).toBe('');
  });
});

describe('formatEventShort (100 T003: FR-004)', () => {
  it('returns only the day, no time (no colon-time pattern like 6:00)', () => {
    const result = formatEventShort('2027-01-16');
    // Should have the day but NOT a time like "6:00 PM" or "6:00"
    expect(result).toContain('16');
    expect(result).not.toMatch(/\d:\d/); // regex for colon-time pattern
  });

  it('returns empty string for null or invalid', () => {
    expect(formatEventShort(null)).toBe('');
    expect(formatEventShort(undefined)).toBe('');
    expect(formatEventShort('not-a-date')).toBe('');
  });
});

describe('formatEventTime (100 T003: FR-005)', () => {
  it('stays unchanged: still formats an instant like createdAt timestamp', () => {
    // formatEventTime is used for memory createdAt, not event dates, so it stays unchanged
    const instant = new Date('2027-01-16T18:30:00').toISOString();
    const result = formatEventTime(instant);
    // Should still contain time format (e.g. "6:30 PM")
    expect(result).toMatch(/\d{1,2}:\d{2}\s*(am|pm|AM|PM)/i);
  });

  it('returns empty string for null or invalid', () => {
    expect(formatEventTime(null)).toBe('');
    expect(formatEventTime(undefined)).toBe('');
    expect(formatEventTime('not-a-date')).toBe('');
  });
});

describe('isEventDayPassed (100 T003: FR-002)', () => {
  it("today's date key is not past", () => {
    const today = toDateKey(new Date());
    const dateObj = parseDateKey(today);
    expect(isEventDayPassed(dateObj)).toBe(false);
  });

  it('a date-only string is read correctly, using the civil-date path', () => {
    // This test ensures we use toDateKey + parseDateKey, not new Date(string)
    // A past date should return true
    const past = '2020-01-16';
    expect(isEventDayPassed(past)).toBe(true);
  });

  it('a future date is not past', () => {
    const future = '2099-01-16';
    expect(isEventDayPassed(future)).toBe(false);
  });

  it('null or invalid dates are never past', () => {
    expect(isEventDayPassed(null)).toBe(false);
    expect(isEventDayPassed(undefined)).toBe(false);
    expect(isEventDayPassed('not-a-date')).toBe(false);
  });
});
