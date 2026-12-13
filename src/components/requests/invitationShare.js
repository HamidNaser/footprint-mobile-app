/**
 * 039 T053 (FR-005a) -- Send invitation on the phone: the device share list with the pre-written message.
 * FootPrint sends nothing; the member sends from their own app and FootPrint never learns to whom.
 * The link opens in the browser (no deep link).
 */

import { Share } from 'react-native';
import { invitationMessage } from './requestsWording';

/** "Lina Haddad" from the signed-in user; empty when unknown. */
export function senderNameOf(user) {
  return [user?.firstName, user?.lastName].filter(Boolean).join(' ');
}

/** Opens the device share list with the message. */
export function shareInvitation(senderName, url) {
  return Share.share({ message: invitationMessage(senderName, url) });
}
