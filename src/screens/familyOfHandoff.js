/**
 * familyOfHandoff (038 T012) -- carries `FamilyService.getFamilyOf`'s loaded tree from "Show
 * *X*'s family" (`FamilyScreen`) to the `FamilyOf` screen (T013) without two things the task
 * explicitly rules out:
 *
 * - navigation params, which stay small (`{userId, firstName}` only) -- the loaded tree (members,
 *   branch, list, people) does not belong there;
 * - AsyncStorage or any other persistent cache (FR-007: nothing of another person is ever cached
 *   on the phone).
 *
 * A module-scoped map, keyed by `userId`, is the handoff: `FamilyHome` and `FamilyOf` are the
 * same screen component rendered by two routes on the same stack (`FamilyStack.js`), so this
 * module is already loaded once for both by the time a push happens, and the data placed here
 * just before the push is there the instant the pushed screen reads for it.
 *
 * `take` removes the entry as it returns it -- read exactly once, per the task brief. A second
 * read of the same `userId` (a remount, pressing "Show *X*'s family" again) finds nothing and
 * must ask the server again, never a stale copy. Nothing here is written to disk, and nothing
 * survives an app restart.
 */

const pending = new Map();

/** Stores `data` for `userId`, overwriting whatever was already pending for that user. */
export function putFamilyOfData(userId, data) {
  pending.set(userId, data);
}

/** Returns and removes whatever is pending for `userId` -- `undefined` if there is none. */
export function takeFamilyOfData(userId) {
  const data = pending.get(userId);
  pending.delete(userId);
  return data;
}
