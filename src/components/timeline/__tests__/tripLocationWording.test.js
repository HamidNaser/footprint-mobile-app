/**
 * 098 T032 (constitution Principle I "Ask, Don't Assert"; FR-014) -- every new string this
 * feature introduced lives in `tripLocationWording.js` and is swept here for a forbidden
 * occasion or feeling word, the same way `eventWording.test.js` (069 T062) sweeps
 * `eventWording.js`. The sweep machinery below (`FORBIDDEN`, `SAMPLE_ARGS`, `isPlainObject`,
 * `stringsFrom`, `EXPORTS`, the four `it(...)` blocks) is copied from that file exactly, so one
 * rule is enforced with one vocabulary across both modules.
 *
 * `LOCATION_PERMISSION_PURPOSE_TEXT` is swept here too, as a literal copy of `app.json`'s own
 * iOS purpose string -- see `tripLocationWording.js`'s own header for why this is a copy, not
 * an import, and what the sweep does and does not prove about `app.json` itself.
 */

import * as wording from '../tripLocationWording';

const FORBIDDEN = [
  'celebration', 'party', 'wedding', 'funeral', 'special',
  'happy', 'sad', 'wonderful', 'memorable',
  'celebrat', 'birthday', 'anniversary', 'graduation', 'christmas', 'holiday',
  'reunion', 'joy', 'grief', 'tragic', 'beautiful', 'lovely', 'amazing',
  'unforgettable', 'precious',
  'sorry', 'unfortunately', 'excited', 'hope', 'love', 'enjoy', 'fun', 'great',
];

const SAMPLE_ARGS = [
  [], [undefined], [null], [''], [{}], [0], [1], [2], [5], [200],
  ['Rana'], ['Rana Haddad'], [['Sami']], [['Cousins', 'Sami']], [['Cousins', 'Sami', 'Lina']],
  // A civil-day range and a guess's source, so the two formatters that need them say something.
  ['2027-03-03', '2027-03-07'],
  [{ time: { hour: 10, minute: 20 }, minutesApart: 80, direction: 'earlier' }],
];

const isPlainObject = (v) => Boolean(v) && typeof v === 'object'
  && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);

function stringsFrom(value) {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(stringsFrom);
  if (typeof value === 'function') {
    return SAMPLE_ARGS.flatMap((args) => {
      let produced;
      try { produced = value(...args); } catch { return []; }
      return stringsFrom(produced);
    });
  }
  if (isPlainObject(value)) return Object.values(value).flatMap(stringsFrom);
  return [];
}

const EXPORTS = Object.entries(wording).filter(([name, value]) => name !== '__esModule' && value !== undefined);

describe('every new string this feature introduced (Principle I, FR-014)', () => {
  it('has texts to sweep at all', () => {
    expect(EXPORTS.length).toBeGreaterThan(0);
  });

  it('contains no forbidden occasion or feeling word', () => {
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
      if (!stringsFrom(value).some((t) => t.trim().length > 0)) throw new Error(`export ${name} produced no text`);
    });
  });

  it('every exported function tolerates every sample and answers a string', () => {
    EXPORTS.filter(([, value]) => typeof value === 'function').forEach(([name, fn]) => {
      SAMPLE_ARGS.forEach((args) => {
        let out;
        try { out = fn(...args); } catch { throw new Error(`export ${name} threw on ${JSON.stringify(args)}`); }
        if (typeof out !== 'string') throw new Error(`export ${name} did not answer a string`);
      });
    });
  });
});

describe('the lines, exactly as earlier tasks bound them', () => {
  it('the guess row: the word, the "only you" line, and the three action labels (Task 14/T028)', () => {
    expect(wording.LOCATION_GUESS_WORD).toBe('guess');
    expect(wording.LOCATION_GUESS_ONLY_YOU_TEXT).toBe('Only you see this. Others see the note with no place.');
    expect(wording.LOCATION_GUESS_CONFIRM_LABEL).toBe('Confirm place');
    expect(wording.LOCATION_GUESS_CHANGE_LABEL).toBe('Change place');
    expect(wording.LOCATION_GUESS_REMOVE_LABEL).toBe('Remove place');
  });

  it('the legs toggle and the leg words "on the way"/"on the way back" (Task 15/T030, FR-011)', () => {
    expect(wording.TIMELINE_TRIP_SHOW_WAY_TEXT).toBe('Show the way');
    expect(wording.TIMELINE_TRIP_HIDE_WAY_TEXT).toBe('Hide the way');
    expect(wording.TIMELINE_TRIP_LEG_WAY_THERE_TEXT).toBe('On the way.');
    expect(wording.TIMELINE_TRIP_LEG_WAY_BACK_TEXT).toBe('On the way back.');
  });

  it('a stop\'s date, count, guess tag and the home-entries footnote, as the approved drawing words them', () => {
    expect(wording.tripLegDatesText('2027-03-03', '2027-03-03')).toBe('Wed 3 March');
    expect(wording.tripLegDatesText('2027-03-04', '2027-03-06')).toBe('Thu 4 – Sat 6 March');
    expect(wording.tripLegDatesText(undefined, undefined)).toBe('');
    expect(wording.tripLegEntryCountText(1)).toBe('1 entry');
    expect(wording.tripLegEntryCountText(3)).toBe('3 entries');
    expect(wording.tripLegGuessTagText(1)).toBe('1 placed by guess · only you see it');
    expect(wording.TIMELINE_TRIP_HOME_ENTRIES_NOTE_TEXT)
      .toBe('Entries at home before and after are not part of the trip.');
  });

  it('where a guess came from, as the approved drawing words it', () => {
    const time = { hour: 10, minute: 20 };
    expect(wording.locationGuessSourceText({ time, minutesApart: 80, direction: 'earlier' }))
      .toBe('Placed from your entry at 10:20 am (about 1 h 20 min earlier).');
    expect(wording.locationGuessSourceText({ time: { hour: 13, minute: 5 }, minutesApart: 45, direction: 'later' }))
      .toBe('Placed from your entry at 1:05 pm (about 45 min later).');
    expect(wording.locationGuessSourceText({ time, minutesApart: 120, direction: 'earlier' }))
      .toBe('Placed from your entry at 10:20 am (about 2 h earlier).');
    expect(wording.locationGuessSourceText({ time, minutesApart: null, direction: null }))
      .toBe('Placed from your entry at 10:20 am.');
    expect(wording.locationGuessSourceText(null)).toBe('');
  });

  it('the Settings row "Save where you are with each entry" and its two subtitles (Task 9/T016, FR-006/FR-003)', () => {
    expect(wording.LOCATION_CAPTURE_TITLE).toBe('Save where you are with each entry');
    expect(wording.LOCATION_CAPTURE_SUBTITLE)
      .toBe('Many features, like your trips and your Timeline, work best with it.');
    expect(wording.LOCATION_CAPTURE_BLOCKED_SUBTITLE).toBe(
      "Location is blocked on this phone. Entries save with no place. To allow it, open this "
      + "phone's own Settings and turn Location on for FootPrint.",
    );
  });

  it('the app.json purpose text, copied exactly (Task 10/T017, FR-001) -- checked against app.json by inspection, not by this test', () => {
    expect(wording.LOCATION_PERMISSION_PURPOSE_TEXT).toBe(
      'Save where you are with each entry. Many features, like your trips and your Timeline, '
      + 'work best with it. You choose who sees it. FootPrint also uses your location to check '
      + 'whether a local privacy rule applies, and does not keep it for that check.',
    );
  });
});
