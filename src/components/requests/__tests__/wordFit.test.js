/** 039 T044 -- the phone's mirror of the backend WordFit (spec: Table: Fitting words). Words arrive as enum names (ruling E-1). */
import { fitsWord, fittingWords } from '../wordFit';

const rels = (their) => fittingWords(their).map((c) => c.relationship);

describe("fittingWords (the words that fit the other person's word; mirrors backend WordFit.FittingChoices)", () => {
  it.each([
    ['Parent', 'Child'], ['StepParent', 'Child'], ['Child', 'Parent'], ['StepChild', 'Parent'],
    ['Grandparent', 'Grandchild'], ['Grandchild', 'Grandparent'],
    ['Sibling', 'Sibling'], ['HalfSibling', 'HalfSibling'], ['StepSibling', 'StepSibling'],
    ['Spouse', 'Spouse'], ['Cousin', 'Cousin'], ['InLaw', 'InLaw'],
  ])('%s -> only %s', (their, rel) => {
    expect(rels(their)).toEqual([rel]);
  });
  it.each([
    ['Aunt', ['Niece', 'Nephew']], ['Uncle', ['Niece', 'Nephew']],
    ['Niece', ['Aunt', 'Uncle']], ['Nephew', ['Aunt', 'Uncle']],
  ])('%s -> a choice of %j, never a guess at gender', (their, expected) => {
    expect(rels(their)).toEqual(expected);
  });
  it('each choice has a displayable word', () => {
    expect(fittingWords('Child')).toEqual([{ relationship: 'Parent', word: 'parent' }]);
    expect(fittingWords('Aunt').map((c) => c.word)).toEqual(['niece', 'nephew']);
  });
  it('an own label or unknown word has no fitting word', () => {
    expect(fittingWords('grandmother')).toEqual([]);
    expect(fittingWords(null)).toEqual([]);
  });
});

describe('fitsWord', () => {
  it('fits per the table', () => {
    expect(fitsWord('Child', 'Parent')).toBe(true);
    expect(fitsWord('Child', 'StepParent')).toBe(true);
    expect(fitsWord('Child', 'Sibling')).toBe(false);
    expect(fitsWord('Sibling', 'HalfSibling')).toBe(true);
    expect(fitsWord('Aunt', 'Nephew')).toBe(true);
    expect(fitsWord('Spouse', 'Cousin')).toBe(false);
  });
  it('an own label fits anything, and anything fits an own label', () => {
    expect(fitsWord('Child', 'Other', 'granddaughter')).toBe(true);
    expect(fitsWord('Child', 'Other')).toBe(true);
    expect(fitsWord('grandmother', 'Sibling')).toBe(true);
  });
});
