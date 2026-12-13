/** 039 T044 -- the phone's mirror of the backend WordFit (spec: Table: Fitting words). */
import { fitsWord, fittingWord } from '../wordFit';

describe('fittingWord (the word that fits the other person\'s word)', () => {
  it.each([
    ['child', 'Parent'], ['step-child', 'Parent'], ['parent', 'Child'], ['step-parent', 'Child'],
    ['grandparent', 'Grandchild'], ['grandchild', 'Grandparent'],
    ['aunt', 'Niece'], ['uncle', 'Niece'], ['niece', 'Aunt'], ['nephew', 'Aunt'],
    ['sibling', 'Sibling'], ['half-sibling', 'Sibling'], ['step-sibling', 'Sibling'],
    ['spouse', 'Spouse'], ['cousin', 'Cousin'], ['in-law', 'InLaw'],
  ])('%s -> %s', (their, rel) => {
    expect(fittingWord(their).relationship).toBe(rel);
  });
  it('has a displayable word', () => {
    expect(fittingWord('child').word).toBe('parent');
  });
  it('an own label or unknown word has no single fitting word', () => {
    expect(fittingWord('grandmother')).toBeNull();
    expect(fittingWord(null)).toBeNull();
  });
});

describe('fitsWord', () => {
  it('fits per the table', () => {
    expect(fitsWord('child', 'Parent')).toBe(true);
    expect(fitsWord('child', 'StepParent')).toBe(true);
    expect(fitsWord('child', 'Sibling')).toBe(false);
    expect(fitsWord('sibling', 'HalfSibling')).toBe(true);
    expect(fitsWord('aunt', 'Nephew')).toBe(true);
    expect(fitsWord('spouse', 'Cousin')).toBe(false);
  });
  it('an own label fits anything, and anything fits an own label', () => {
    expect(fitsWord('child', 'Other', 'granddaughter')).toBe(true);
    expect(fitsWord('child', 'Other')).toBe(true);
    expect(fitsWord('grandmother', 'Sibling')).toBe(true);
  });
});
