/**
 * 098 follow-up (098-Q1): where a guess came from, worked out only from what the Hub sends --
 * the guess's `fromEntryId`/`minutesApart`, this memory's own `timeOfDay`, and the lending
 * memory's `timeOfDay` or `location.capturedAt`. `minutesApart` carries no sign, so "earlier" or
 * "later" is said only when the two times really are that far apart.
 */
import { locationGuessSource } from '../locationGuessSource';

const GUESS = { fromEntryId: 'e1', minutesApart: 80 };

describe('locationGuessSource', () => {
  it('reads the lending entry\'s own time of day, and says it was earlier', () => {
    expect(locationGuessSource(GUESS, { timeOfDay: '11:40' }, { timeOfDay: '10:20' }))
      .toEqual({ time: { hour: 10, minute: 20 }, minutesApart: 80, direction: 'earlier' });
  });

  it('says later when the lending entry came after', () => {
    expect(locationGuessSource(GUESS, { timeOfDay: '09:00' }, { timeOfDay: '10:20' }))
      .toEqual({ time: { hour: 10, minute: 20 }, minutesApart: 80, direction: 'later' });
  });

  it('falls back to the moment the lending position was taken, on the phone\'s own clock', () => {
    const capturedAt = new Date(2027, 2, 4, 10, 20).toISOString();
    expect(locationGuessSource(GUESS, { timeOfDay: '11:40' }, { location: { capturedAt } }))
      .toEqual({ time: { hour: 10, minute: 20 }, minutesApart: 80, direction: 'earlier' });
  });

  it('gives the time alone when the two times do not match the server\'s gap', () => {
    expect(locationGuessSource(GUESS, { timeOfDay: '18:00' }, { timeOfDay: '10:20' }))
      .toEqual({ time: { hour: 10, minute: 20 }, minutesApart: null, direction: null });
    expect(locationGuessSource(GUESS, {}, { timeOfDay: '10:20' }))
      .toEqual({ time: { hour: 10, minute: 20 }, minutesApart: null, direction: null });
  });

  it('says nothing when the lending entry has no time at all', () => {
    expect(locationGuessSource(GUESS, { timeOfDay: '11:40' }, {})).toBeNull();
    expect(locationGuessSource(GUESS, { timeOfDay: '11:40' }, { timeOfDay: '00:00' })).toBeNull();
    expect(locationGuessSource(GUESS, { timeOfDay: '11:40' }, null)).toBeNull();
  });
});
