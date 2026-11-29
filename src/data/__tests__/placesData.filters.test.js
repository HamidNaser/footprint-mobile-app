import { PLACE_FILTERS } from '../placesData';

describe('PLACE_FILTERS', () => {
  it('offers exactly Everyone, Family and Friends, in that order (no Following)', () => {
    expect(PLACE_FILTERS.map((f) => f.id)).toEqual(['everyone', 'family', 'friends']);
  });
});
