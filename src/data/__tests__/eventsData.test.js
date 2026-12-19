/**
 * eventsData (feature 069 T058): the server's event error codes read as plain facts.
 */
import { eventErrorMessage } from '../eventsData';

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
