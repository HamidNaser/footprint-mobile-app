/** 039 T053 -- the pre-written message and the share list (FR-005a, contracts/invitation-link.md). */
import { Share } from 'react-native';
import { invitationMessage } from '../requestsWording';
import { shareInvitation, senderNameOf } from '../invitationShare';

describe('invitationMessage', () => {
  it('names only the sender and FootPrint, with the link', () => {
    expect(invitationMessage('Lina Haddad', 'https://x/invite/AAA')).toBe('Lina Haddad invited you to FootPrint. Join here: https://x/invite/AAA');
  });
  it('has no gendered pronoun', () => {
    expect(invitationMessage('Lina', 'u')).not.toMatch(/\b(he|she|her|hers|his|him)\b/i);
  });
});

describe('senderNameOf', () => {
  it('joins first and last name', () => expect(senderNameOf({ firstName: 'Lina', lastName: 'Haddad' })).toBe('Lina Haddad'));
  it('is empty-safe', () => expect(senderNameOf(null)).toBe(''));
});

describe('shareInvitation', () => {
  it('opens the device share list with the message', async () => {
    const spy = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    await shareInvitation('Lina Haddad', 'https://x/invite/AAA');
    expect(spy).toHaveBeenCalledWith({ message: 'Lina Haddad invited you to FootPrint. Join here: https://x/invite/AAA' });
    spy.mockRestore();
  });
});
