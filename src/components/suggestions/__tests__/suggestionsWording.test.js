/**
 * 037 T024 -- every line the suggestions cards say lives in `suggestionsWording.js`.
 * FR-012 / SC-009: who a person is, is only ever a possibility ("may be"), never a fact.
 */
import * as wording from '../suggestionsWording';

const RELATIONSHIPS = ['sibling', 'grandparent', 'aunt-or-uncle', 'grandchild', 'niece-or-nephew', 'child', null, undefined, 'cousin', ''];
const VIAS = [null, undefined, '', 'Karim'];
const SAMPLE_ARGS = [
  [], [undefined], [null], [''], [{}], [0], ['family'], ['friend'],
  ...RELATIONSHIPS.flatMap((r) => VIAS.map((v) => [r, v])),
  ...['family', 'friend', 'other', null].flatMap((k) => RELATIONSHIPS.map((r) => [k, r])),
];

const isPlainObject = (v) => Boolean(v) && typeof v === 'object'
  && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);

function stringsFrom(value) {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(stringsFrom);
  if (typeof value === 'function') {
    return SAMPLE_ARGS.flatMap((args) => {
      try { return stringsFrom(value(...args)); } catch { return []; }
    });
  }
  if (isPlainObject(value)) return Object.values(value).flatMap(stringsFrom);
  return [];
}

// "{via} is your parent" states a link the viewer already confirmed about the middle relative,
// never who the suggested person is (FR-012 is about the candidate).
const VIA_CLAUSE = /, and Karim is your (?:parent|child|sibling)$/;
const withoutVia = (text) => text.replace(VIA_CLAUSE, '');

const EXPORTS = Object.entries(wording).filter(([n, v]) => n !== '__esModule' && v !== undefined);

// A statement of fact about who someone is.
const ASSERTIONS = [/\bis your\b/i, /\bis a friend\b/i, /\bis family\b/i, /\bare your\b/i, /\bis (?:the|a|an) \w+ of\b/i, /\byour (?:brother|sister|mother|father|cousin)\b/i];
const NOT_BARE_FACT = /\bmay be\b/i;

describe('every word the suggestions say (Principle I)', () => {
  it('has something to sweep', () => {
    expect(EXPORTS.length).toBeGreaterThan(0);
  });

  it('no string asserts who someone is', () => {
    EXPORTS.forEach(([name, value]) => stringsFrom(value).map(withoutVia).forEach((text) => {
      ASSERTIONS.forEach((re) => {
        if (re.test(text)) throw new Error(`export ${name} says "${text}", which asserts (${re})`);
      });
    }));
  });

  it('every identity line says "may be"', () => {
    EXPORTS.forEach(([name, value]) => stringsFrom(value).map(withoutVia)
      .filter((t) => /\b(family|friend|your)\b/i.test(t) && /\b(be|is)\b/i.test(t))
      .forEach((t) => {
        if (!NOT_BARE_FACT.test(t)) throw new Error(`export ${name} says "${t}" without "may be"`);
      }));
  });

  it('every function tolerates every sample and answers a string', () => {
    EXPORTS.filter(([, v]) => typeof v === 'function').forEach(([name, fn]) => {
      SAMPLE_ARGS.forEach((args) => {
        let out;
        try { out = fn(...args); } catch { throw new Error(`export ${name} threw on ${JSON.stringify(args)}`); }
        if (typeof out !== 'string') throw new Error(`export ${name} did not answer a string for ${JSON.stringify(args)}`);
      });
    });
  });

  it('every export yields some text', () => {
    EXPORTS.forEach(([name, value]) => {
      if (!stringsFrom(value).some((t) => t.trim())) throw new Error(`export ${name} produced no text`);
    });
  });
});

describe('the binding lines', () => {
  it('kind labels', () => {
    expect(wording.mayBeKind('family')).toBe('may be family');
    expect(wording.mayBeKind('friend')).toBe('may be a friend');
  });

  it('an unknown kind says nothing about who they are', () => {
    expect(wording.mayBeKind('other')).toBe('may know you');
  });

  it('the Maybe later label', () => {
    expect(wording.MAYBE_LATER_TEXT).toBe('Maybe later');
  });

  it('may be your {relationship}, in neutral words', () => {
    expect(wording.mayBeRelationship('sibling')).toBe('may be your sibling');
    expect(wording.mayBeRelationship('grandparent')).toBe('may be your grandparent');
    expect(wording.mayBeRelationship('aunt-or-uncle')).toBe('may be your aunt or uncle');
    expect(wording.mayBeRelationship('grandchild')).toBe('may be your grandchild');
    expect(wording.mayBeRelationship('niece-or-nephew')).toBe('may be your niece or nephew');
    expect(wording.mayBeRelationship('child')).toBe('may be your child');
  });

  it('no relationship falls back to may be family', () => {
    expect(wording.mayBeRelationship(null)).toBe('may be family');
    expect(wording.mayBeRelationship('cousin')).toBe('may be family');
  });
});

describe('familyReasoningText (R6 composition table)', () => {
  it.each([
    ['sibling', "Karim's child, and Karim is your parent"],
    ['grandparent', "Karim's parent, and Karim is your parent"],
    ['aunt-or-uncle', "Karim's sibling, and Karim is your parent"],
    ['grandchild', "Karim's child, and Karim is your child"],
    ['niece-or-nephew', "Karim's child, and Karim is your sibling"],
    ['child', "Karim's sibling, and Karim is your child"],
  ])('%s says how, through the middle relative', (relationship, expected) => {
    expect(wording.familyReasoningText(relationship, 'Karim')).toBe(expected);
  });
  it('trims the via', () => {
    expect(wording.familyReasoningText('sibling', ' Karim ')).toBe("Karim's child, and Karim is your parent");
  });
  it('with no via, no reason line', () => {
    expect(wording.familyReasoningText('grandparent', null)).toBe('');
    expect(wording.familyReasoningText('sibling', '')).toBe('');
  });
  it('without a relationship, no reason line', () => {
    expect(wording.familyReasoningText(null, 'Karim')).toBe('');
    expect(wording.familyReasoningText('cousin', 'Karim')).toBe('');
  });
  it('never repeats the card kind line word for word', () => {
    ['sibling', 'grandparent', 'aunt-or-uncle', 'grandchild', 'niece-or-nephew', 'child'].forEach((r) => {
      expect(wording.cardKindLine('family', r).toLowerCase()).not.toContain(wording.familyReasoningText(r, 'Karim').toLowerCase());
      expect(wording.familyReasoningText(r, 'Karim').toLowerCase()).not.toContain('may be');
    });
  });
});

describe('card text', () => {
  it('has an empty state that never requires anything', () => {
    expect(wording.SUGGESTIONS_EMPTY_TEXT.toLowerCase()).toContain('no suggestions');
    expect(wording.SUGGESTIONS_EMPTY_INVITE_TEXT.toLowerCase()).toContain('if you like');
  });
});

describe('the card and view lines (037 T025)', () => {
  it('a family card with a known relationship says Family · may be your …', () => {
    expect(wording.cardKindLine('family', 'sibling')).toBe('Family · may be your sibling');
  });
  it('otherwise the kind alone, as a possibility', () => {
    expect(wording.cardKindLine('family', null)).toBe('May be family');
    expect(wording.cardKindLine('family', 'cousin')).toBe('May be family');
    expect(wording.cardKindLine('friend', null)).toBe('May be a friend');
    expect(wording.cardKindLine('friend', 'sibling')).toBe('May be a friend');
    expect(wording.cardKindLine('other', null)).toBe('May know you');
  });
  it('the three answers', () => {
    expect(wording.SUGGESTION_YES_TEXT).toBe('Yes');
    expect(wording.SUGGESTION_NOT_NOW_TEXT).toBe('Not now');
    expect(wording.SUGGESTION_NO_TEXT).toBe('No');
  });
  it('the switch, intro, failure and empty lines exist', () => {
    expect(wording.SUGGESTIONS_TAB_TEXT).toBe('Suggestions');
    [
      'SUGGESTIONS_INTRO_TEXT', 'MAYBE_LATER_INTRO_TEXT', 'MAYBE_LATER_EMPTY_TEXT',
      'SUGGESTIONS_ERROR_TEXT', 'SUGGESTION_ANSWER_FAILED_TEXT', 'SUGGESTIONS_RETRY_TEXT',
    ].forEach((name) => expect(typeof wording[name]).toBe('string'));
  });
});
