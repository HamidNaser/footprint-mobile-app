/** 054 T018 -- the privacy words: exact text, version 1, no company or technology names. */
import * as W from '../wording';

const strings = (v) => (typeof v === 'string' ? [v]
  : Array.isArray(v) ? v.flatMap(strings)
  : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []);

describe('wording', () => {
  it('is version 1', () => {
    expect(W.WORDING_VERSION).toBe(1);
  });

  it('first-open screens use the contract words', () => {
    expect(W.FINDABILITY.title).toBe('Let relatives find you?');
    expect(W.FINDABILITY.yes).toBe('Yes, let them find me');
    expect(W.FINDABILITY.no).toBe('No');
    expect(W.FINDABILITY.text).toContain('You can change this in My privacy.');
    expect(W.LIVES_IN.title).toBe('Which state or country do you live in?');
    expect(W.LIVES_IN.text).toBe('Some places have extra privacy rules. This is not shown to anyone.');
    expect(W.HIDDEN_DETAILS.title).toBe('May FootPrint use your hidden details to help find relatives?');
    expect(W.HIDDEN_DETAILS.text).toContain(
      'We don\'t show them, but a suggestion may tell someone you have one in common, like "Went to the same school".');
    expect(W.CONTINUE).toBe('Continue');
    expect(W.SIGN_OUT).toBe('Sign out');
    expect(W.SAVE_FAILED).toBe('Couldn\'t save \u2014 try again');
    expect(W.LOAD_FAILED).toBe('Couldn\'t load this setting \u2014 try again');
  });

  it('My privacy suggestions group uses the contract words', () => {
    expect(W.MY_PRIVACY.findableLabel).toBe('Let relatives find you?');
    expect(W.MY_PRIVACY.hiddenLabel).toBe(
      'Use my hidden details to help find relatives. We don\'t show them, but a suggestion may tell someone you have one in common, like "Went to the same school".');
    expect(W.MY_PRIVACY.notUsed).toBe('Not used until you choose.');
    expect(W.MY_PRIVACY.familyNotUsed).toBe('Where your family comes from is not used until you choose.');
    expect(W.MY_PRIVACY.livesInLabel).toBe('Where you live');
    expect(W.MY_PRIVACY.change).toBe('Change');
  });

  it('never says "They are never shown"', () => {
    for (const s of strings(W)) expect(s).not.toMatch(/never shown/i);
  });

  it('names no company or technology', () => {
    const banned = /\b(Apple|Google|Facebook|Meta|Amazon|AWS|Microsoft|iPhone|iOS|Android|GPS|MongoDB|Expo|React|OpenStreetMap|Nominatim)\b/i;
    const all = strings(W);
    expect(all.length).toBeGreaterThan(10);
    for (const s of all) expect(s).not.toMatch(banned);
  });
});
