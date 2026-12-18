import { peopleCountLabel } from '../shareLabels';

describe('peopleCountLabel (058 FR-009)', () => {
  it('says "1 person" for one chosen person', () => {
    expect(peopleCountLabel({ visibility: 'custom', sharedWith: ['a'] })).toBe('1 person');
  });
  it('says "N people" for several', () => {
    expect(peopleCountLabel({ visibility: 'custom', sharedWith: ['a', 'b', 'c'] })).toBe('3 people');
  });
  it('says nothing when the list is unknown or empty', () => {
    expect(peopleCountLabel({ visibility: 'custom', sharedWith: null })).toBeNull();
    expect(peopleCountLabel({ visibility: 'custom' })).toBeNull();
    expect(peopleCountLabel({ visibility: 'custom', sharedWith: 'x' })).toBeNull();
    expect(peopleCountLabel({ visibility: 'custom', sharedWith: [] })).toBeNull();
  });
  it('says nothing for the four words, even with a stray list', () => {
    expect(peopleCountLabel({ visibility: 'family', sharedWith: ['a'] })).toBeNull();
  });
});
