/**
 * 033 T002: every word the phone's Timeline says, in one place, and the sweep that holds it to
 * the constitution's Principle I (Ask, Don't Assert) and FR-025 (wording shared with the web
 * MUST be the same as the web's).
 *
 * Modelled directly on `src/components/home/__tests__/homeScreenWording.test.js` (028 T012),
 * word list and sweep shape alike -- and, for the ported half of the module, on the web's own
 * `src/pages/Timeline/timelineWording.test.js` (029), whose `FORBIDDEN` list and per-export
 * sweep this file carries over so one constitutional rule is enforced with one vocabulary on
 * both clients.
 */

import * as wording from '../timelineWording';

/** The web's `timelineWording.test.js` list, copied verbatim (itself a copy of
 * `homeWording.test.js`'s/`calendarWording.test.js`'s). */
const FORBIDDEN = [
  'celebration', 'party', 'wedding', 'funeral', 'special',
  'happy', 'sad', 'wonderful', 'memorable',
  'celebrat', 'birthday', 'anniversary', 'graduation', 'christmas', 'holiday',
  'reunion', 'joy', 'grief', 'tragic', 'beautiful', 'lovely', 'amazing',
  'unforgettable', 'precious',
];

/** Argument tuples every exported function is called with -- the web test's own tuples, plus
 * the string/number shapes `homeScreenWording.test.js` already exercises for this repo's
 * functions, so every ported and every new function sees the same spread. */
const SAMPLE_ARGS = [
  [],
  [undefined],
  [null],
  [''],
  [{}],
  [0],
  [1],
  [9],
  [12],
  [2019],
  ['Nadia'],
  ['Nadia', 9],
  [9, 2019],
  [2019, 'Nadia'],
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

describe('every word the Timeline says (Principle I, FR-025)', () => {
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
        } catch {
          throw new Error(`export ${name} threw on ${JSON.stringify(args)}`);
        }
        if (typeof out !== 'string') throw new Error(`export ${name} did not answer a string`);
      });
    });
  });
});

describe('the web\'s own texts, ported exactly (FR-025)', () => {
  it('words the "more memories" offer, and gives no offer for zero (FR-008 on the web)', () => {
    expect(wording.timelineMoreMemoriesText(330, 2019)).toBe('and 330 more memories from 2019');
    expect(wording.timelineMoreMemoriesText(1, 2019)).toBe('and 1 more memories from 2019');
    expect(wording.timelineMoreMemoriesText(0, 2019)).toBe('');
  });

  it('names the way back to highlights', () => {
    expect(wording.TIMELINE_BACK_TO_HIGHLIGHTS_TEXT).toBe('Back to highlights');
  });

  it('badges a hidden memory in Show all', () => {
    expect(wording.TIMELINE_HIDDEN_FROM_HIGHLIGHTS_BADGE_TEXT).toBe('hidden from highlights');
  });

  it('offers the way back into highlights for a hidden trip', () => {
    expect(wording.TIMELINE_SHOW_IN_HIGHLIGHTS_TEXT).toBe('Show in highlights');
  });

  it('words the year-precision group', () => {
    expect(wording.timelineSometimeInYearText(2019)).toBe('Sometime in 2019');
  });

  it('names the way to the Journal (FR-021)', () => {
    expect(wording.TIMELINE_OPEN_IN_JOURNAL_TEXT).toBe('Open in Journal');
  });

  it('says a memory is gone, never showing an empty row (FR-018)', () => {
    expect(wording.TIMELINE_MEMORY_UNAVAILABLE_TEXT).toBe("This memory isn't available any more");
  });

  it('says a memory could not load, with a retry (FR-018)', () => {
    expect(wording.TIMELINE_MEMORY_LOAD_ERROR_TEXT).toBe("Couldn't load this memory");
  });

  it('names the retry button', () => {
    expect(wording.TIMELINE_RETRY_BUTTON_TEXT).toBe('Try again');
  });

  it('says a year could not load, never an empty year (FR-026, sharing fails closed)', () => {
    expect(wording.TIMELINE_YEAR_LOAD_ERROR_TEXT).toBe("Couldn't load this year");
  });

  it('warns the owner who sees it while typing their own caption (FR-006)', () => {
    expect(wording.TIMELINE_CAPTION_VISIBILITY_HINT_TEXT)
      .toBe('Everyone who can open your Timeline will see this.');
  });

  it('says a caption save failed, keeping the editor open (FR-027) -- the same text a failed star, Hide, trip Hide, dismiss or Undo uses', () => {
    expect(wording.TIMELINE_CAPTION_SAVE_ERROR_TEXT).toBe("Couldn't save. Try again");
  });

  it('names the viewer\'s own dismissal of an automatic pick (FR-014)', () => {
    expect(wording.TIMELINE_NOT_FOR_ME_TEXT).toBe('Not for me');
  });

  it('marks a trip hidden only for the viewer, not for everyone', () => {
    expect(wording.TIMELINE_HIDDEN_FOR_YOU_ONLY_TEXT).toBe('hidden for you only');
  });

  it('names the undo that replaces "Not for me"', () => {
    expect(wording.TIMELINE_UNDO_TEXT).toBe('Undo');
  });

  it('words a trip row\'s own title from the trip\'s own place name', () => {
    expect(wording.timelineTripToText('Lisbon')).toBe('Trip to Lisbon');
    expect(wording.timelineTripToText('')).toBe('');
    expect(wording.timelineTripToText(null)).toBe('');
  });

  it('names the reason chips exactly, including the gathering count (FR-011)', () => {
    expect(wording.TIMELINE_REASON_CHIP_LABELS.lifeEvent).toBe('Life event');
    expect(wording.TIMELINE_REASON_CHIP_LABELS.trip).toBe('Trip');
    expect(wording.TIMELINE_REASON_CHIP_LABELS.yourStory).toBe('Your story');
    expect(wording.TIMELINE_REASON_CHIP_LABELS.firstVisit).toBe('First visit');
    expect(wording.TIMELINE_REASON_CHIP_LABELS.starred).toBe('★ starred');
    expect(wording.timelineGatheringReasonText(9)).toBe('A gathering of 9');
    expect(wording.timelineGatheringReasonText(0)).toBe('');
  });

  it('names the highlights heading', () => {
    expect(wording.TIMELINE_HIGHLIGHTS_HEADING_TEXT).toBe('Highlights');
  });

  it('words the Show all heading, name and count (FR-016)', () => {
    expect(wording.timelineAllMemoriesHeadingText('Nadia', 337)).toBe('Nadia · all 337 memories');
  });

  it('offers to hide a memory from highlights (FR-012)', () => {
    expect(wording.TIMELINE_HIDE_FROM_HIGHLIGHTS_TEXT).toBe('Hide from highlights');
  });

  it('words the trip media page\'s left-page heading (FR-008)', () => {
    expect(wording.timelineAllOfYearText(2019)).toBe('← All of 2019');
  });

  it('offers to add a caption, and marks the app\'s own line (FR-006)', () => {
    expect(wording.TIMELINE_ADD_CAPTION_TEXT).toBe('Add a caption');
    expect(wording.TIMELINE_CAPTION_FROM_HIGHLIGHTS_TEXT).toBe('From your highlights');
    expect(wording.TIMELINE_EDIT_CAPTION_TEXT).toBe('Edit caption');
    expect(wording.TIMELINE_TURN_OFF_CAPTION_TEXT).toBe('Turn off caption');
    expect(wording.TIMELINE_CAPTION_SAVE_BUTTON_TEXT).toBe('Save');
    expect(wording.TIMELINE_CAPTION_CANCEL_BUTTON_TEXT).toBe('Cancel');
  });

  it('counts the caption\'s characters (FR-006, 1 to 120)', () => {
    expect(wording.timelineCaptionCounterText(12)).toBe('12 / 120');
  });

  it('names the hidden-trips group (FR-016)', () => {
    expect(wording.TIMELINE_HIDDEN_TRIPS_HEADING_TEXT).toBe('Hidden trips');
  });

  it('names the expand control in both states (FR-018)', () => {
    expect(wording.TIMELINE_EXPAND_MEMORY_TEXT).toBe('Expand');
    expect(wording.TIMELINE_COLLAPSE_MEMORY_TEXT).toBe('Collapse');
  });

  it('says a memory is loading (FR-023)', () => {
    expect(wording.TIMELINE_MEMORY_LOADING_TEXT).toBe('Loading…');
  });
});

describe('the phone-only additions this task names', () => {
  it('names the generations heading over the people rail, as the web has it', () => {
    expect(wording.TIMELINE_WHOSE_STORY_HEADING_TEXT).toBe('Whose story');
  });

  it('names the heading over the year navigator, as the web has it (not the web\'s "At an age" -- FR-028 drops the at-age view)', () => {
    expect(wording.TIMELINE_TRAVEL_TO_A_YEAR_TEXT).toBe('Travel to a year');
  });

  it('names the year-calendar popup\'s own title, exactly as FR-005 binds it', () => {
    expect(wording.TIMELINE_JUMP_TO_A_YEAR_TEXT).toBe('Jump to a year');
  });

  it('says a person with no years yet, never an empty list with no explanation (years list edge case)', () => {
    expect(typeof wording.TIMELINE_YEARS_EMPTY_TEXT).toBe('string');
    expect(wording.TIMELINE_YEARS_EMPTY_TEXT.length).toBeGreaterThan(0);
  });

  it('says the years list could not load, with a retry (years list edge case)', () => {
    expect(typeof wording.TIMELINE_YEARS_LOAD_ERROR_TEXT).toBe('string');
    expect(wording.TIMELINE_YEARS_LOAD_ERROR_TEXT.length).toBeGreaterThan(0);
  });

  it('says nothing was photographed this year, exactly as T008 names it', () => {
    expect(wording.TIMELINE_MEDIA_EMPTY_TEXT).toBe('Nothing was photographed this year.');
  });

  it('says a photo or video could not load', () => {
    expect(typeof wording.TIMELINE_MEDIA_LOAD_ERROR_TEXT).toBe('string');
    expect(wording.TIMELINE_MEDIA_LOAD_ERROR_TEXT.length).toBeGreaterThan(0);
  });

  it('says the parents below highlights could not load (Gateway, FR-017)', () => {
    expect(typeof wording.TIMELINE_GATEWAY_LOAD_ERROR_TEXT).toBe('string');
    expect(wording.TIMELINE_GATEWAY_LOAD_ERROR_TEXT.length).toBeGreaterThan(0);
  });

  it('names Gateway\'s own kicker, title and subtitle (FR-017, 033 T026)', () => {
    expect(wording.TIMELINE_GATEWAY_KICKER_TEXT.length).toBeGreaterThan(0);
    expect(wording.TIMELINE_GATEWAY_TITLE_TEXT.length).toBeGreaterThan(0);
    expect(wording.TIMELINE_GATEWAY_SUBTITLE_TEXT.length).toBeGreaterThan(0);
  });

  it('words a Gateway branch\'s own birth year, and gives no text for a missing one', () => {
    expect(wording.timelineGatewayFromYearText(1938)).toBe('from 1938');
    expect(wording.timelineGatewayFromYearText(null)).toBe('');
    expect(wording.timelineGatewayFromYearText(undefined)).toBe('');
  });

  it('gives no text for birth year 0, the backend\'s own "unknown" sentinel, never "from 0"', () => {
    // LifelinePersonResponse.BirthYear is a non-nullable int; the backend writes the literal 0
    // to mean "unknown". A real year can never be 0, so this must read the same as a missing one.
    expect(wording.timelineGatewayFromYearText(0)).toBe('');
    expect(wording.timelineGatewayFromYearText(0)).toBe(wording.timelineGatewayFromYearText(null));
  });
});
