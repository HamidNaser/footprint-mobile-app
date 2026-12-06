import { privacyRows, sharedAsLabel } from '../privacyRows';

/**
 * `privacyRows` and `sharedAsLabel` (038 T007, research R7, FR-021/FR-022).
 *
 * Rows are drawn from a fixed list — `livesIn`, `birthday`, `education`, `work`, `origins` —
 * in a fixed display order, and a row only appears when its key is actually present in
 * `profileVisibility`. That is the one rule worth guarding: the server sends four members
 * today and will send a fifth (`origins`) once 037 ships, and the screen must show exactly
 * what the server holds, never a guessed fifth row and never a missing one.
 *
 * `sharedAsLabel` feeds the `ViewingBar`'s "shared as …" text (T010) and is tested here
 * because it belongs to the same contract (`data-model.md`'s `sharedAs` → label mapping).
 */
describe('privacyRows', () => {
  const FOUR = {
    livesIn: 'CloseFamily',
    birthday: 'OnlyMe',
    education: 'CloseFamily',
    work: 'FamilyAndFriends',
  };

  it('returns the four rows in fixed order with their labels, when only four keys are present', () => {
    expect(privacyRows(FOUR)).toEqual([
      { key: 'livesIn', label: 'Lives in', value: 'CloseFamily' },
      { key: 'birthday', label: 'Birthday', value: 'OnlyMe' },
      { key: 'education', label: 'Education', value: 'CloseFamily' },
      { key: 'work', label: 'Work', value: 'FamilyAndFriends' },
    ]);
  });

  it('adds the fifth row, "Where you and your family come from", only when origins is present', () => {
    const five = { ...FOUR, origins: 'CloseFamily' };

    expect(privacyRows(five)).toEqual([
      { key: 'livesIn', label: 'Lives in', value: 'CloseFamily' },
      { key: 'birthday', label: 'Birthday', value: 'OnlyMe' },
      { key: 'education', label: 'Education', value: 'CloseFamily' },
      { key: 'work', label: 'Work', value: 'FamilyAndFriends' },
      { key: 'origins', label: 'Where you and your family come from', value: 'CloseFamily' },
    ]);
  });

  it('ignores unknown or extra keys — they produce no row of their own', () => {
    const withExtra = { ...FOUR, somethingElse: 'CloseFamily', anotherUnknown: 'OnlyMe' };

    expect(privacyRows(withExtra)).toEqual([
      { key: 'livesIn', label: 'Lives in', value: 'CloseFamily' },
      { key: 'birthday', label: 'Birthday', value: 'OnlyMe' },
      { key: 'education', label: 'Education', value: 'CloseFamily' },
      { key: 'work', label: 'Work', value: 'FamilyAndFriends' },
    ]);
  });

  it('keeps the fixed order even when the input object lists keys out of order', () => {
    const outOfOrder = {
      work: 'FamilyAndFriends',
      origins: 'OnlyMe',
      livesIn: 'CloseFamily',
      birthday: 'OnlyMe',
      education: 'CloseFamily',
    };

    expect(privacyRows(outOfOrder).map((row) => row.key)).toEqual([
      'livesIn',
      'birthday',
      'education',
      'work',
      'origins',
    ]);
  });

  it('returns no rows for an empty object', () => {
    expect(privacyRows({})).toEqual([]);
  });

  it('tolerates a missing profileVisibility without throwing', () => {
    expect(privacyRows(undefined)).toEqual([]);
    expect(privacyRows(null)).toEqual([]);
  });
});

describe('sharedAsLabel', () => {
  it('reads CloseFamily as "shared as Close family"', () => {
    expect(sharedAsLabel('CloseFamily')).toBe('shared as Close family');
  });

  it('reads AllConfirmedFamily as "shared as All my confirmed family"', () => {
    expect(sharedAsLabel('AllConfirmedFamily')).toBe('shared as All my confirmed family');
  });
});
