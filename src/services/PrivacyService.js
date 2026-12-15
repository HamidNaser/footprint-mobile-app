/**
 * Privacy Service
 *
 * "My privacy" (038, research R7): who may open the caller's family tree, and who may see each
 * section of their own profile. Both routes are already live from 032
 * (`specs/032-family-profiles-web/contracts/hub-family-settings.md`,
 * `users-profile-visibility.md`) -- this wires them for the phone.
 *
 * Fails closed, like every other read in this feature (FR-023): a setting that cannot be read
 * must show no choice selected, disabled, with its own message -- never a guessed or stale
 * value rendered as if it were real. A save that fails must say so and let the screen re-read
 * what is actually stored, never assume the pick took.
 */

import { API_CONFIG } from '../config/api.config';

const BASE = `${API_CONFIG.HUB_BASE_URL}${API_CONFIG.API_VERSION}`;

function authHeaders(accessToken) {
  const headers = { 'Content-Type': 'application/json' };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  return headers;
}

/**
 * "Who can open my family?" (`hub-family-settings.md`). A clean 200 carries the one stored
 * value -- always one of `OnlyMe` / `CloseFamily` / `AllConfirmedFamily`, `"CloseFamily"` when
 * nothing is stored. 503 is the server's *own* fail-closed answer, for when the stored value is
 * outside 1-3 and it must not apply a choice it cannot read back. Every other non-ok status, and
 * a thrown fetch (offline, timeout), read the same way here: the screen only needs "ok" from
 * "cannot read", not which failure it was.
 *
 * @param {string} accessToken
 * @returns {Promise<{status:'ok', value:string} | {status:'cannotRead'}>}
 */
export async function getFamilyVisibility(accessToken) {
  try {
    const response = await fetch(`${BASE}/settings/family`, {
      headers: authHeaders(accessToken),
    });

    if (!response.ok) return { status: 'cannotRead' };

    const data = await response.json().catch(() => ({}));
    return { status: 'ok', value: data.familyVisibility };
  } catch {
    return { status: 'cannotRead' };
  }
}

/**
 * Save "who can open my family?" (`hub-family-settings.md`). Returns the value the server
 * actually stored and read back, not the one sent -- the server is the authority on what took,
 * the same rule `SettingsApi` already holds for the suggestions switches. A 400 (not one of the
 * three names), a 500/503, or a thrown fetch all fail the same way: the screen shows "Couldn't
 * save" and re-reads with `getFamilyVisibility`.
 *
 * @param {string} accessToken
 * @param {string} value - `OnlyMe` | `CloseFamily` | `AllConfirmedFamily`
 * @returns {Promise<{status:'saved', value:string} | {status:'failed'}>}
 */
export async function setFamilyVisibility(accessToken, value) {
  try {
    const response = await fetch(`${BASE}/settings/family`, {
      method: 'PUT',
      headers: authHeaders(accessToken),
      body: JSON.stringify({ familyVisibility: value }),
    });

    if (!response.ok) return { status: 'failed' };

    const data = await response.json().catch(() => ({}));
    return { status: 'saved', value: data.familyVisibility };
  } catch {
    return { status: 'failed' };
  }
}

/**
 * Save "who can see each part of my profile?" (`users-profile-visibility.md`). Sends **every
 * key it is given**, not just the one the person just changed -- the server requires all four
 * members today (and will require a fifth, `origins`, once 037 ships) on every PUT, and
 * assembling the full set from whatever the screen last read is the caller's job (T024), not
 * this function's.
 *
 * Returns the stored settings the server read back, same shape as the request. A 400 (a member
 * missing, or a value that is not one of the three names), a 404/500/503, or a thrown fetch all
 * fail the same way: the screen shows "Couldn't save" and re-reads `GET /users/me`.
 *
 * @param {string} accessToken
 * @param {object} all - every section key the screen currently holds, e.g.
 *   `{ livesIn, birthday, education, work }`, or those four plus `origins` once 037 ships it.
 * @returns {Promise<{status:'saved', values:object} | {status:'failed'}>}
 */
export async function setProfileVisibility(accessToken, all) {
  try {
    const response = await fetch(`${BASE}/users/me/profile-visibility`, {
      method: 'PUT',
      headers: authHeaders(accessToken),
      body: JSON.stringify(all),
    });

    if (!response.ok) return { status: 'failed' };

    const data = await response.json().catch(() => ({}));
    return { status: 'saved', values: data };
  } catch {
    return { status: 'failed' };
  }
}
