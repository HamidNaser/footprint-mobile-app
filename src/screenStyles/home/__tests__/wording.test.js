/**
 * 086 T008: the New Home's fixed words (spec FR-006, FR-010, FR-012, FR-015 to FR-019, FR-024,
 * FR-035, FR-036). Each is the spec's own text, and none says what a memory or a day meant or how
 * anyone feels (constitution I, "Ask, don't assert") -- same guard as `newEventsWording.test.js`.
 */
import * as wording from '../wording';

const FORBIDDEN = [
  'celebration', 'party', 'wedding', 'funeral', 'special',
  'happy', 'sad', 'wonderful', 'memorable',
  'celebrat', 'birthday', 'anniversary', 'graduation', 'christmas', 'holiday',
  'reunion', 'joy', 'grief', 'tragic', 'beautiful', 'lovely', 'amazing',
  'unforgettable', 'precious',
  'sorry', 'unfortunately', 'excited', 'hope', 'love', 'enjoy', 'fun', 'great',
];

const stringsFrom = (v) => (typeof v === 'string' ? [v]
  : typeof v === 'function' ? [0, 1, 2, 3, 50].map(v).filter((x) => typeof x === 'string')
  : v && typeof v === 'object' ? Object.values(v).flatMap(stringsFrom) : []);

describe('New Home wording', () => {
  it('Coming up (FR-010)', () => {
    expect(wording.HOME_COMING_UP).toBe('Coming up');
    expect(wording.HOME_ALL_EVENTS).toBe('All events');
  });

  it('load errors and Try again (FR-006, FR-012, FR-036)', () => {
    expect(wording.HOME_OLDER_ERROR).toBe("Couldn't load older memories");
    expect(wording.HOME_EVENTS_ERROR).toBe("Couldn't load events");
    expect(wording.HOME_PEOPLE_ERROR).toBe("Couldn't load your family and friends");
    expect(wording.HOME_TRY_AGAIN).toBe('Try again');
  });

  it('empty choice (FR-035)', () => {
    expect(wording.HOME_NOTHING_FROM_CHOSEN).toBe('Nothing from the people you chose');
  });

  it('Filter panel and Choose people (FR-015 to FR-019)', () => {
    expect(wording.HOME_FILTER_TITLE).toBe('Show memories from');
    expect(wording.HOME_FILTER_OPTIONS).toEqual({
      everyone: 'Everyone', family: 'Family', friends: 'Friends', favorites: 'Favorites',
    });
    expect(wording.HOME_CHOOSE_PEOPLE).toBe('Choose people');
    expect(wording.homeChosenCount(3)).toBe('3 chosen');
    expect(wording.HOME_CLEAR).toBe('Clear');
    expect(wording.HOME_PEOPLE_LIMIT).toBe('Up to 50 people');
    expect(wording.homeShowButton(0)).toBe('Show everyone');
    expect(wording.homeShowButton(1)).toBe('Show 1 person');
    expect(wording.homeShowButton(2)).toBe('Show 2 people');
    expect(wording.homeShowButton(50)).toBe('Show 50 people');
  });

  it('Choose people: its error, back arrow and face names (FR-036, FR-044; T014)', () => {
    expect(wording.HOME_CHOOSE_PEOPLE_ERROR).toBe("We couldn't load your people just now. Try again.");
    expect(wording.HOME_BACK).toBe('Back');
    expect(wording.homeFaceLabel('Sarah Noor', true)).toBe('Sarah Noor, chosen');
    expect(wording.homeFaceLabel('Sarah Noor', false)).toBe('Sarah Noor, not chosen');
  });

  it('the three tabs, For You first (FR-002)', () => {
    expect(wording.HOME_TABS.map((t) => [t.id, t.label])).toEqual([
      ['foryou', 'For You'], ['suggestions', 'Suggestions'], ['towrite', 'To write'],
    ]);
  });

  it('has no To write intro of its own: the shared list (ToWriteList) draws it (FR-024)', () => {
    expect(wording.HOME_TO_WRITE_INTRO).toBeUndefined();
  });

  it('contains no word of meaning or feeling', () => {
    const texts = Object.values(wording).flatMap(stringsFrom);
    expect(texts.length).toBeGreaterThan(15);
    texts.forEach((t) => FORBIDDEN.forEach((w) => expect(t.toLowerCase()).not.toContain(w)));
  });
});
