/** 039 T044 -- the phone's mirror of the backend WordFit (spec: Table: Fitting words). Words arrive as enum names (ruling E-1). */
import { fitsWord, fittingWord } from '../wordFit';

describe('fittingWord (the word that fits the other person\'s word)', () => {
  it.each([
    ['Parent', 'Child'], ['StepParent', 'Child'], ['Child', 'Parent'], ['StepChild', 'Parent'],
    ['Grandparent', 'Grandchild'], ['Grandchild', 'Grandparent'],
    ['Aunt', 'Niece'], ['Uncle', 'Nephew'], ['Niece', 'Aunt'], ['Nephew', 'Uncle'],
    ['Sibling', 'Sibling'], ['HalfSibling', 'HalfSibling'], ['StepSibling', 'StepSibling'],
    ['Spouse', 'Spouse'], ['Cousin', 'Cousin'], ['InLaw', 'InLaw'],
  ])('%s -> %s', (their, rel) => {
    expect(fittingWord(their).relationship).toBe(rel);
  });
  it('has a displayable word', () => {
    expect(fittingWord('Child').word).toBe('parent');
  });
  it('an own label or unknown word has no single fitting word', () => {
    expect(fittingWord('grandmother')).toBeNull();
    expect(fittingWord(null)).toBeNull();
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
