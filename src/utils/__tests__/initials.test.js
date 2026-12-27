import { initialsFor } from '../initials';

describe('initialsFor', () => {
  it('first and last initials, upper case; one word gives one; nothing gives "?"', () => {
    expect(initialsFor('Akram Naser')).toBe('AN');
    expect(initialsFor('reem')).toBe('R');
    expect(initialsFor('  Ali  bin  Omar ')).toBe('AO');
    expect(initialsFor('')).toBe('?');
    expect(initialsFor(undefined)).toBe('?');
  });
});
