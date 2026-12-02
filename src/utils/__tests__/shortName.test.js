import { shortName } from '../shortName';

describe('shortName (027 FR-012, contract C3)', () => {
  it.each([
    ['Reem', 'Reem', ''],
    ['Mahmoud Naser', 'Mahmoud', 'Naser'],
    ['Adila Zuhdi Murar', 'Adila', 'Z. Murar'],
    ['Mahmoud Abdelrahman Naser Awad', 'Mahmoud', 'A. Awad'],
    ['  Adila   Zuhdi Murar ', 'Adila', 'Z. Murar'],
    ['Abdel Rahman Naser', 'Abdel', 'R. Naser'],
    ['', '', ''],
    [null, '', ''],
    [undefined, '', ''],
    ['   ', '', ''],
  ])('%p -> first %p, rest %p', (name, first, rest) => {
    expect(shortName(name)).toEqual({ first, rest });
  });

  it('uses the whole surrogate-pair character as the initial', () => {
    expect(shortName('Ann \u{1D4D0}lex Smith')).toEqual({ first: 'Ann', rest: '\u{1D4D0}. Smith' });
  });
});
