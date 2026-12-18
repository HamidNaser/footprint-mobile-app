/** 039 T022 -- sweep: every exported line, and every function's output for sample names. */
import * as wording from '../requestsWording';

const SAMPLE_ARGS = [
  ['Karim', 'family', 'father'], ['Lina', 'friend', null], ['Karim', 'father'], ['Lina'], [5], [null],
  ['parent', null], [0, null], ['Other', 'grandmother'],
];

function allStrings() {
  const out = [];
  for (const [name, value] of Object.entries(wording)) {
    if (typeof value === 'string') out.push([name, value]);
    else if (typeof value === 'function') {
      for (const args of SAMPLE_ARGS) {
        const r = value(...args);
        if (typeof r === 'string') out.push([`${name}(${args.join(',')})`, r]);
      }
    }
  }
  return out;
}

describe('requestsWording sweep', () => {
  const strings = allStrings();

  it('covers a useful number of lines', () => {
    expect(strings.length).toBeGreaterThan(20);
  });

  it.each(strings)('%s has no gendered pronouns (FR-017)', (_n, text) => {
    expect(text).not.toMatch(/\b(he|she|her|hers|his|him|himself|herself)\b/i);
  });

  // 048: contracts/screens.md allows exactly this one sentence (the "I added the wrong person" choice) to say "everything",
  // and nothing else with those words. Block itself is still never described as total.
  const ALLOWED_EVERYTHING = /^(\S+|This person) stops seeing everything you shared, you stop seeing what (\S+|This person) shared, and (\S+|This person)'s comments on your memories are hidden\.$/;
  it.each(strings)('%s never calls Block total (FR-023b)', (_n, text) => {
    if (ALLOWED_EVERYTHING.test(text)) return;
    expect(text).not.toMatch(/completely|everything|\btotal(ly)?\b/i);
  });

  it('the allowance covers the contract sentence only', () => {
    expect(ALLOWED_EVERYTHING.test(wording.removeWrongPersonDetail('Karim Haddad'))).toBe(true);
    expect(ALLOWED_EVERYTHING.test('Block stops everything.')).toBe(false);
    expect(strings.filter(([, t]) => /everything/i.test(t)).every(([, t]) => ALLOWED_EVERYTHING.test(t))).toBe(true);
  });

  it.each(strings)('%s never says declined or blocked to the person (FR-025)', (_n, text) => {
    if (/Requests you declined|Block/.test(text)) return;
    expect(text).not.toMatch(/\b(you were|has) (declined|blocked)\b/i);
  });
});

describe('familyWord', () => {
  it.each([
    ['Parent', 'parent'], ['StepChild', 'step-child'], ['HalfSibling', 'half-sibling'], ['InLaw', 'in-law'],
    ['Spouse', 'spouse'], ['Nephew', 'nephew'], [0, 'parent'], [13, 'step-child'], ['Other', 'relative'],
    [null, 'relative'], [99, 'relative'], ['Bogus', 'relative'],
  ])('%s is %s', (rel, word) => expect(wording.familyWord(rel)).toBe(word));

  it('a stored custom word wins, lower-cased', () => {
    expect(wording.familyWord('Grandparent', 'Grandmother')).toBe('grandmother');
    expect(wording.familyWord('Other', '  Godfather ')).toBe('godfather');
  });

  it('every mapped word is free of gendered words', () => {
    for (let i = 0; i <= 16; i += 1) expect(wording.familyWord(i)).not.toMatch(/\b(he|she|her|his|him)\b/);
  });
});

describe('lines', () => {
  it('the family request line is the spec form (Ruling P-1)', () => {
    expect(wording.requestLine('Lina Haddad', 'family', 'parent')).toBe('Lina says: \u201CYou\'re my parent.\u201D');
  });
  it('the friend line and the no-word line', () => {
    expect(wording.requestLine('Rami Saleh', 'friend')).toBe('Rami wants to be friends.');
    expect(wording.requestLine('Lina Haddad', 'family', null)).toBe("Lina Haddad added you as family. Lina hasn't said how you're related.");
    expect(wording.yourWordLabel('Lina Haddad')).toBe('Lina is your:');
  });
  it('the confirmed note reads as the spec says', () => {
    expect(wording.confirmedNote('Karim', 'father')).toBe('Karim confirmed. Karim is now your father.');
  });
  it('see all carries the count', () => expect(wording.seeAll(5)).toBe('See all 5'));
});

describe('familyRelationshipName (065): a link relationship, number or name, as the enum name', () => {
  it.each([
    [0, 'Parent'], [1, 'Child'], [2, 'Sibling'], [3, 'Spouse'], [10, 'Cousin'], [11, 'InLaw'],
    [15, 'HalfSibling'], [16, 'Other'],
  ])('number %p is %p (the server order, append only)', (n, name) => {
    expect(wording.familyRelationshipName(n)).toBe(name);
  });
  it('keeps an exact enum name', () => {
    expect(wording.familyRelationshipName('HalfSibling')).toBe('HalfSibling');
    expect(wording.familyRelationshipName('Other')).toBe('Other');
  });
  it.each([[17], [-1], [1.5], [NaN], [null], [undefined], ['step child'], [''], ['0']])('%p is not a relationship (null)', (v) => {
    expect(wording.familyRelationshipName(v)).toBeNull();
  });
});
