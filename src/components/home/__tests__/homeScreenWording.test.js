/**
 * 028 T012 -- every line Home says lives in `homeScreenWording.js`, quoted as spec.md and
 * research.md (R4, R8) bind it, and a Principle I sweep (Ask, Don't Assert) reads every string
 * the module can produce. The word list is the web's `homeWording.test.js` copied verbatim, so
 * one constitutional rule is enforced with one vocabulary on both clients.
 */

import * as wording from '../homeScreenWording';

const FORBIDDEN = [
  'celebration', 'party', 'wedding', 'funeral', 'special',
  'happy', 'sad', 'wonderful', 'memorable',
  'celebrat', 'birthday', 'anniversary', 'graduation', 'christmas', 'holiday',
  'reunion', 'joy', 'grief', 'tragic', 'beautiful', 'lovely', 'amazing',
  'unforgettable', 'precious',
];

const SAMPLE_ARGS = [
  [],
  [undefined],
  [null],
  [''],
  ['2026-11-08'],
  [{}],
  [0],
  [1],
  [12],
  ['me'],
  ['event'],
  ['all'],
  ['family'],
  ['friends'],
  ['favorites'],
  ['foryou'],
  ['suggestions'],
  ['following'],
  [['Rana']],
  [['Rana', 'Karim']],
  [['Rana', 'Karim', 'Lina']],
];

const isPlainObject = (value) => Boolean(value)
  && typeof value === 'object'
  && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);

function stringsFrom(value) {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(stringsFrom);
  if (typeof value === 'function') {
    return SAMPLE_ARGS.flatMap((args) => {
      let produced;
      try {
        produced = value(...args);
      } catch {
        return [];
      }
      return stringsFrom(produced);
    });
  }
  if (isPlainObject(value)) return Object.values(value).flatMap(stringsFrom);
  return [];
}

const EXPORTS = Object.entries(wording).filter(([name, value]) => name !== '__esModule' && value !== undefined);
const everyString = () => EXPORTS.flatMap(([, value]) => stringsFrom(value));

describe('every word Home says (Principle I)', () => {
  it('has templates to sweep at all', () => {
    expect(EXPORTS.length).toBeGreaterThan(0);
    expect(everyString().length).toBeGreaterThan(0);
  });

  it('says which template and which word, one template at a time', () => {
    EXPORTS.forEach(([name, value]) => {
      stringsFrom(value).forEach((text) => {
        FORBIDDEN.forEach((word) => {
          if (text.toLowerCase().includes(word)) {
            throw new Error(`export ${name} says "${text}", which contains the forbidden word "${word}"`);
          }
        });
      });
    });
  });

  it('every export is text, or makes text, and yields some', () => {
    EXPORTS.forEach(([name, value]) => {
      const shape = typeof value === 'string' || typeof value === 'function'
        || Array.isArray(value) || isPlainObject(value);
      if (!shape) throw new Error(`export ${name} cannot be swept`);
      if (!stringsFrom(value).some((t) => t.trim().length > 0)) {
        throw new Error(`export ${name} produced no text`);
      }
    });
  });

  it('every exported function tolerates every sample and answers a string', () => {
    EXPORTS.filter(([, value]) => typeof value === 'function').forEach(([name, fn]) => {
      SAMPLE_ARGS.forEach((args) => {
        let out;
        try {
          out = fn(...args);
        } catch (e) {
          throw new Error(`export ${name} threw on ${JSON.stringify(args)}`);
        }
        if (typeof out !== 'string') throw new Error(`export ${name} did not answer a string`);
      });
    });
  });
});

describe('the lines, exactly as spec and research bind them', () => {
  it('the page and failure lines', () => {
    expect(wording.HOME_TODAY_EMPTY_TEXT).toBe('Nothing here yet today.');
    expect(wording.HOME_COMING_SOON_TEXT).toBe('Coming soon');
    expect(wording.HOME_CONNECTIONS_ERROR_TEXT).toBe("Couldn't load your family and friends");
    expect(wording.HOME_EVENTS_ERROR_TEXT).toBe("Couldn't load events");
    expect(wording.HOME_RETRY_BUTTON_TEXT).toBe('Try again');
    expect(wording.HOME_STAR_FAILED_TEXT).toBe("Couldn't save your star — try again");
  });

  it('the view and chip labels', () => {
    expect(Object.values(wording.HOME_VIEW_LABELS)).toEqual(['For You', 'Suggestions', 'Following']);
    expect(Object.values(wording.HOME_CHIP_LABELS)).toEqual(['All', 'Family', 'Friends', '★ Favorites']);
  });

  it('says Following is coming soon, and nothing for For You or an unknown view', () => {
    expect(wording.homeComingSoonLine('following')).toBe('Following is coming soon.');
    expect(wording.homeComingSoonLine('foryou')).toBe('');
    expect(wording.homeComingSoonLine('nope')).toBe('');
  });

  it('keeps the Suggestions line for a server with suggestions switched off (037 T025)', () => {
    // Suggestions now shows the real list; this line is said only when the server answers `off`.
    expect(wording.homeComingSoonLine('suggestions')).toBe('Suggestions is coming soon.');
    expect(wording.HOME_SUGGESTIONS_OFF_TEXT).toBe('Suggestions is coming soon.');
  });

  it("R4's capped notes, per chip (Favorites uses All's)", () => {
    expect(wording.homeCappedNoteFor('all')).toBe('Showing you, your family and your first friends — 50 people');
    expect(wording.homeCappedNoteFor('family')).toBe('Showing your first 50 family members');
    expect(wording.homeCappedNoteFor('friends')).toBe('Showing your first 50 friends');
    expect(wording.homeCappedNoteFor('favorites')).toBe(wording.homeCappedNoteFor('all'));
    expect(wording.homeCappedNoteFor('x')).toBe('');
  });

  it("R4's nobody-in-the-chip lines, per chip", () => {
    expect(wording.homeEmptyLineFor('all')).toBe('No memories or events yet.');
    expect(wording.homeEmptyLineFor('family')).toBe('No memories or events from family yet.');
    expect(wording.homeEmptyLineFor('friends')).toBe('No memories or events from friends yet.');
    expect(wording.homeEmptyLineFor('favorites')).toBe('Star people on Family or Friends to see their memories here.');
    expect(wording.homeEmptyLineFor('x')).toBe('');
  });

  it('the Showing line, as a function of names', () => {
    expect(wording.HOME_SHOW_EVERYONE_TEXT).toBe('Show everyone');
    expect(wording.homeShowingLine(['Rana', 'Karim'])).toBe('Showing Rana and Karim · Show everyone');
    expect(wording.homeShowingLine(['Rana'])).toBe('Showing Rana · Show everyone');
    expect(wording.homeShowingLine(['Rana', 'Karim', 'Lina'])).toBe('Showing Rana, Karim and Lina · Show everyone');
    expect(wording.homeShowingLine([])).toBe('');
    expect(wording.homeShowingLine(undefined)).toBe('');
  });
});
