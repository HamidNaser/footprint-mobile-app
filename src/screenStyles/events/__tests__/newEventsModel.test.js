import {
  eventDayText, eventDateAndPlace, eventTitleText, eventPillText, eventGoingText,
} from '../newEventsModel';

describe('card date and place', () => {
  it('reads the saved day as "Sat, Jan 16" under the suite zone', () => {
    expect(eventDayText('2027-01-16')).toBe('Sat, Jan 16');
  });
  it('an ISO instant is read as the device-local day (the Hub always sends yyyy-MM-dd)', () => {
    const instant = new Date(2027, 0, 16, 12, 0, 0);
    expect(eventDayText(instant.toISOString())).toBe('Sat, Jan 16');
  });
  it('joins date and place with " · "', () => {
    expect(eventDateAndPlace({ date: '2027-01-16', location: { name: 'Cedar Park' } })).toBe('Sat, Jan 16 · Cedar Park');
  });
  it('shows either part alone without "·"', () => {
    expect(eventDateAndPlace({ date: '2027-01-16' })).toBe('Sat, Jan 16');
    expect(eventDateAndPlace({ date: '2027-01-16', location: { name: '' } })).toBe('Sat, Jan 16');
    expect(eventDateAndPlace({ location: { name: 'Cedar Park' } })).toBe('Cedar Park');
    expect(eventDateAndPlace({ date: 'not a date', location: { name: 'Cedar Park' } })).toBe('Cedar Park');
  });
  it('is empty when both are missing or unreadable', () => {
    expect(eventDateAndPlace({})).toBe('');
    expect(eventDateAndPlace({ date: null })).toBe('');
    expect(eventDateAndPlace({ date: 'garbage' })).toBe('');
    expect(eventDateAndPlace(null)).toBe('');
  });
});

describe('card title', () => {
  it('falls back to "Untitled event"', () => {
    expect(eventTitleText({ title: '' })).toBe('Untitled event');
    expect(eventTitleText({ title: '   ' })).toBe('Untitled event');
    expect(eventTitleText({})).toBe('Untitled event');
    expect(eventTitleText({ title: 'Picnic' })).toBe('Picnic');
  });
});

describe('card pill', () => {
  it('host tabs: Published, Draft, none when cancelled', () => {
    expect(eventPillText({ status: 'published' }, 'my')).toBe('Published');
    expect(eventPillText({}, 'my')).toBe('Published');
    expect(eventPillText({ status: 'draft' }, 'drafts')).toBe('Draft');
    expect(eventPillText({ status: 'draft' }, 'my')).toBe('Draft');
    expect(eventPillText({ status: 'cancelled' }, 'my')).toBeNull();
  });
  it('guest tab: the answer, Invited when none', () => {
    expect(eventPillText({ rsvp: 'going' }, 'invites')).toBe('Going');
    expect(eventPillText({ rsvp: 'maybe' }, 'invites')).toBe('Maybe');
    expect(eventPillText({ rsvp: 'declined' }, 'invites')).toBe("Can't go");
    expect(eventPillText({ rsvp: 'invited' }, 'invites')).toBe('Invited');
    expect(eventPillText({}, 'invites')).toBe('Invited');
    expect(eventPillText({ rsvp: null, status: 'cancelled' }, 'invites')).toBe('Invited');
  });
});

describe('going count', () => {
  it('shows only above 0', () => {
    expect(eventGoingText({ guests: [] })).toBeNull();
    expect(eventGoingText({})).toBeNull();
    expect(eventGoingText({ guests: [{ status: 'maybe' }] })).toBeNull();
    expect(eventGoingText({ guests: [{ status: 'going' }, { status: 'going' }, { status: 'maybe' }] })).toBe('2 going');
  });
});
