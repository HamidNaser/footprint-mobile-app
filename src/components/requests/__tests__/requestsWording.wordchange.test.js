/** 039 T056 -- the word-change lines. */
import {
  wordChangeLine, changeWordTitle, askButton, CHANGE_WORD_ROW, REMOVE_FAMILY_ROW, REMOVE_FRIEND_ROW,
  proposalWaitingLine, removeConfirmText,
} from '../requestsWording';

it('the word-change card line reads as the spec, with the old word', () => {
  expect(wordChangeLine('Lina Haddad', 'step-father', 'father')).toBe('Lina now says: \u201CYou\'re my step-father.\u201D (was: father)');
});
it('without an old word it leaves the (was) off', () => {
  expect(wordChangeLine('Lina', 'step-father', null)).toBe('Lina now says: \u201CYou\'re my step-father.\u201D');
});
it('the sheet and menu lines', () => {
  expect(CHANGE_WORD_ROW).toBe('Change my word');
  expect(REMOVE_FAMILY_ROW).toBe('Remove from family');
  expect(REMOVE_FRIEND_ROW).toBe('Remove friend');
  expect(changeWordTitle('Karim Haddad')).toBe('Change my word for Karim');
  expect(askButton('Karim Haddad')).toBe('Ask Karim');
  expect(proposalWaitingLine('Karim Haddad', 'step-father')).toContain('step-father');
  expect(removeConfirmText('family', 'Karim Haddad')).toContain('Karim');
});
