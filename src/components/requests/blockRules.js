/**
 * 039 T034 -- when the Block confirmation adds the invitation reminder (FR-023c).
 *
 * The reminder shows when the person blocking still has an invitation that nobody has opened and
 * that has not expired: a `type: invitation` row in Sent by you, not expired, not `notForThem`
 * (opened by somebody else). Blocking never cancels it by itself.
 */
import { getSent } from '../../services/RequestsService';

export function hasUnopenedInvitation(sentItems) {
  return Array.isArray(sentItems)
    && sentItems.some((n) => n?.type === 'invitation' && n.expired !== true && n.notForThem !== true);
}

/** Reads Sent by you; a list that cannot be read adds no reminder (the block itself is unaffected). */
export async function checkInvitation(accessToken) {
  try {
    return hasUnopenedInvitation(await getSent(accessToken));
  } catch {
    return false;
  }
}
