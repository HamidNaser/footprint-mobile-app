/** 048 T024 -- the binding lines of contracts/screens.md, word for word. */
import * as w from '../requestsWording';

it('the menu', () => {
  expect(w.REMOVE_FAMILY_ROW).toBe('Remove');
  expect(w.REMOVE_FRIEND_ROW).toBe('Remove');
  expect(w.BLOCK_ACTION).toBe('Block');
});

it('the why sheet', () => {
  expect(w.removeWhyTitle('Karim Haddad')).toBe('Remove Karim Haddad?');
  expect(w.removeWhyQuestion('Karim Haddad')).toBe("Karim isn't told which you pick.");
  expect(w.CANCEL_BUTTON).toBe('Cancel');
});

it('the two choices', () => {
  expect(w.REMOVE_WRONG_PERSON_CHOICE).toBe('I added the wrong person');
  expect(w.removeWrongPersonDetail('Karim Haddad')).toBe(
    "Karim stops seeing everything you shared, you stop seeing what Karim shared, and Karim's comments on your memories are hidden.");
  expect(w.REMOVE_ENDED_CHOICE).toBe('End the connection');
  expect(w.REMOVE_ENDED_DETAIL).toBe('You both keep what was already shared. Nothing new is shared.');
});

it('the second step', () => {
  expect(w.REMOVE_SURE_TITLE).toBe('Are you sure it was the wrong person?');
  expect(w.removeSureBody('Karim Haddad')).toBe(
    "Karim will no longer see anything you shared, and you won't see Karim's. If you both connect again, it all comes back.");
  expect(w.REMOVE_SURE_YES).toBe('Yes, wrong person');
  expect(w.BACK_LABEL).toBe('Back');
});

it('the done lines', () => {
  expect(w.REMOVED_WRONG_PERSON_DONE).toBe("Removed. You won't see each other's memories.");
  expect(w.REMOVED_ENDED_DONE).toBe('Removed. You both keep what was already shared.');
  expect(w.removedStillConnected('Karim Haddad', 'friend')).toBe('Removed. Karim is still your friend.');
  expect(w.removedStillConnected('Karim Haddad', 'family')).toBe('Removed. Karim is still your family.');
});

it('Chosen people, block confirm, Blocked people', () => {
  expect(w.CHOSEN_PEOPLE_LABEL).toBe('Chosen people');
  expect(w.blockConfirmTitle('Karim Haddad')).toBe('Block Karim Haddad?');
  expect(w.blockConfirmBody('Karim Haddad')).toBe(
    "You won't see each other's memories or comments, and Karim can't find you or send you requests. Karim isn't told.");
  expect(w.BLOCKED_INTRO).toBe(
    "Neither of you sees the other's memories or comments, you can't find or send requests to each other, and they aren't told. Unblocking brings old memories back. It doesn't reconnect you.");
});
