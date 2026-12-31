/**
 * 068 T037 (US3, FR-013) -- failing tests ahead of T038: the Suggestions tab's count moves off
 * the chip label ("Suggestions 3" -> "Suggestions", with a red NotificationBadge carrying the
 * number instead; `HomeFilterBar.test.js`). `suggestionsChipLabel` drops the count entirely --
 * T038 also changes it -- and a screen reader still needs to hear the number the visible label no
 * longer shows, so a new accessibility-label helper carries it instead.
 */
import { suggestionsChipLabel, suggestionsAccessibilityLabel } from '../requestsWording';

describe('suggestionsChipLabel (068 T038: the count moves to a badge, so the label is now always plain)', () => {
  it('is always just the base label now, whatever the count', () => {
    expect(suggestionsChipLabel('Suggestions', 3)).toBe('Suggestions');
    expect(suggestionsChipLabel('Suggestions', 1)).toBe('Suggestions');
    expect(suggestionsChipLabel('Suggestions', 0)).toBe('Suggestions');
    expect(suggestionsChipLabel('Suggestions', null)).toBe('Suggestions');
    expect(suggestionsChipLabel('Suggestions', undefined)).toBe('Suggestions');
  });
});

describe('suggestionsAccessibilityLabel (068 T037, new): what a screen reader hears, carrying the count the visible label no longer shows', () => {
  it('says the count when something is waiting', () => {
    expect(suggestionsAccessibilityLabel('Suggestions', 3)).toBe('Suggestions, 3 waiting');
    expect(suggestionsAccessibilityLabel('Suggestions', 1)).toBe('Suggestions, 1 waiting');
  });

  it('is just the base label at 0, null, or undefined -- "cannot be read" reads the same as "none waiting"', () => {
    expect(suggestionsAccessibilityLabel('Suggestions', 0)).toBe('Suggestions');
    expect(suggestionsAccessibilityLabel('Suggestions', null)).toBe('Suggestions');
    expect(suggestionsAccessibilityLabel('Suggestions', undefined)).toBe('Suggestions');
  });

  it('never reads a negative or non-finite count', () => {
    expect(suggestionsAccessibilityLabel('Suggestions', -1)).toBe('Suggestions');
    expect(suggestionsAccessibilityLabel('Suggestions', NaN)).toBe('Suggestions');
  });
});
