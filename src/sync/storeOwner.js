/**
 * Whose data the local store holds (feature 042, question 042-Q1 item 4).
 *
 * A sign-in that simply runs out keeps the phone's data, so the last person's unsent memories can
 * still be in the local store when someone else signs in -- until startSync's account-switch wipe
 * finishes, or for good if it fails. SyncEngine.sync() asks this before every push and pull, so no
 * route into a sync (SyncContext's triggers, SignalR, a save) can send one person's memories under
 * another person's token. It fails closed: an owner it cannot read, or an owner with no readable
 * token to compare against, is "not yours".
 */
import { ApiClient } from '../api/ApiClient';
import { SettingsService } from '../services/SettingsService';
import { subjectOf } from '../utils/jwtSubject';

export { subjectOf };

/**
 * True when the local store may be synced with the signed-in account: it has no recorded owner
 * (a fresh phone, or one wiped at sign-out), or its owner is the signed-in person.
 */
export async function storeBelongsToSignedInPerson() {
  let owner;
  try {
    owner = await SettingsService.getUserId();
  } catch (error) {
    console.warn('[storeOwner] could not read the local store owner:', error?.message);
    return false;
  }
  if (!owner) return true;
  const token = typeof ApiClient.getAccessToken === 'function' ? ApiClient.getAccessToken() : null;
  return subjectOf(token) === owner;
}
