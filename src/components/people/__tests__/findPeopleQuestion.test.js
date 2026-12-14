import { decideFindPeople, ASK, GO, CANNOT_CHECK } from '../findPeopleQuestion';

describe('052 decideFindPeople', () => {
  it('cannot check when the read failed or there is no answer', () => {
    expect(decideFindPeople({ available: true, answered: false }, true)).toBe(CANNOT_CHECK);
    expect(decideFindPeople(null)).toBe(CANNOT_CHECK);
    expect(decideFindPeople(undefined)).toBe(CANNOT_CHECK);
  });
  it('goes when finding people is not available', () => {
    expect(decideFindPeople({ available: false, answered: false })).toBe(GO);
    expect(decideFindPeople({})).toBe(GO);
  });
  it('goes when already answered, or the server is older and sends no answered field', () => {
    expect(decideFindPeople({ available: true, answered: true, enabled: false })).toBe(GO);
    expect(decideFindPeople({ available: true })).toBe(GO);
  });
  it('asks when available and not yet answered', () => {
    expect(decideFindPeople({ available: true, answered: false })).toBe(ASK);
  });
});
