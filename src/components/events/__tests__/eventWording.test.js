/**
 * 069 T062 (constitution Principle I; FR-003, FR-007, FR-010, FR-013) -- every text event
 * invitations add on the phone lives in `eventWording.js`, is quoted as the spec binds it, and
 * states facts only: no word about what an occasion meant or how anyone feels. The word list is
 * the one `homeScreenWording.test.js` uses, so one rule is enforced with one vocabulary.
 */

import * as wording from '../eventWording';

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

describe('every text event invitations add on the phone (Principle I)', () => {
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

describe('the lines, exactly as the spec binds them', () => {
  it('the marks: New, Changed, Cancelled, and Cancelled by the host', () => {
    expect(wording.EVENT_MARK_NEW).toBe('New');
    expect(wording.EVENT_MARK_CHANGED).toBe('Changed');
    expect(wording.EVENT_MARK_CANCELLED).toBe('Cancelled');
    expect(wording.cancelledByText('Rana Haddad')).toBe('Cancelled by Rana Haddad');
    expect(wording.cancelledByText('')).toBe('Cancelled');
    expect(wording.cancelledByText(null)).toBe('Cancelled');
  });

  it('the button counts people: "Invite N people"', () => {
    expect(wording.inviteButtonText(5)).toBe('Invite 5 people');
    expect(wording.inviteButtonText(2)).toBe('Invite 2 people');
    expect(wording.inviteButtonText(1)).toBe('Invite 1 person');
    expect(wording.inviteButtonText(0)).toBe('Invite');
  });

  it('the chosen line names who is chosen', () => {
    expect(wording.chosenLineText(['Cousins', 'Sami'])).toBe('Chosen: Cousins, Sami');
    expect(wording.chosenLineText([])).toBe('');
  });

  it('the not-for-you message is the same for an unknown, removed or not-invited event', () => {
    expect(wording.EVENT_NOT_FOR_YOU_TEXT)
      .toBe('This invitation isn’t available — it may not be for you, or it was removed');
  });

  it('the cancel confirm states what happens', () => {
    expect(wording.CANCEL_CONFIRM_TITLE).toBe('Cancel this event?');
    expect(wording.CANCEL_CONFIRM_MESSAGE).toBe(
      'Guests will see it marked Cancelled with your name. Nobody can answer it any more.',
    );
    expect(wording.CANCEL_CONFIRM_YES).toBe('Cancel event');
    expect(wording.CANCEL_CONFIRM_NO).toBe('Keep event');
  });

  it('the Invite guests page: title, search, tabs, row labels', () => {
    expect(wording.GUESTS_TITLE).toBe('Invite guests');
    expect(wording.GUESTS_SEARCH_PLACEHOLDER).toBe('Search by name');
    expect(wording.GUESTS_TAB_LABELS).toEqual(['All', '★ Favorites', 'Family', 'Friends', 'Groups']);
    expect(wording.GUEST_KIND_FAMILY).toBe('Family');
    expect(wording.GUEST_KIND_FRIEND).toBe('Friend');
    expect(wording.groupRowLabel(3)).toBe('Group · 3 people');
    expect(wording.groupRowLabel(1)).toBe('Group · 1 person');
  });

  it('the picker failures say what happened and that nothing was saved', () => {
    expect(wording.GUESTS_OFFLINE_TEXT).toBe('A connection is needed to save guests. Nothing was saved.');
    expect(wording.GUESTS_LOAD_FAILED_TEXT).toBe('Family, friends and groups could not be loaded.');
    expect(wording.GUESTS_GROUP_EMPTY_TEXT).toBe('This group has nobody in it right now.');
    expect(wording.GUESTS_NOBODY_TEXT).toBe('Nobody matches.');
    expect(wording.GUESTS_GROUP_READ_FAILED_TEXT).toBe('This group could not be read. It was not added.');
  });
});
