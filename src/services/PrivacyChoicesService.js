/**
 * Privacy Choices Service (054 T018)
 *
 * The caller's own answers to "Let relatives find you?", where they live, and
 * whether hidden details may help find relatives (contracts/api.md). Every call
 * acts for the caller only. Errors carry `status` and `code`
 * (503 privacy_unavailable, 400 unknown_place, 400 invalid_request); a failure to
 * reach the server at all has `offline: true` and no status.
 */

import { API_CONFIG } from '../config/api.config';
import { WORDING_VERSION } from '../screens/PrivacyQuestions/wording';

const BASE = `${API_CONFIG.HUB_BASE_URL}${API_CONFIG.API_VERSION}/users/me/privacy`;

async function request(path, accessToken, options = {}) {
  let response;
  try {
    response = await fetch(`${BASE}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...options.headers,
      },
    });
  } catch (e) {
    const err = new Error('Could not reach the server');
    err.offline = true;
    err.status = null;
    err.code = null;
    throw err;
  }

  if (response.ok) {
    if (response.status === 204) return null;
    return response.json().catch(() => ({}));
  }

  const data = await response.json().catch(() => ({}));
  const err = new Error(data?.message || `Request failed (${response.status})`);
  err.status = response.status;
  err.code = data?.code ?? null;
  err.offline = false;
  throw err;
}

const send = (method, path, body, accessToken) =>
  request(path, accessToken, { method, body: JSON.stringify(body) });

/** The caller's answers and what is due: `{ findable, useHiddenDetails, livesIn, heldBack, due, checkLocation, wording }`. */
export const getPrivacy = (accessToken) => request('', accessToken);

/** The catalog of places: `[{ code, name }]`. */
export const getPlaces = (accessToken) => request('/places', accessToken);

/** Each write resolves with the new `getPrivacy` body. */
export const setFindability = (answer, accessToken) =>
  send('PUT', '/findability', { answer, wording: WORDING_VERSION }, accessToken);

export const setLivesIn = (code, accessToken) => send('PUT', '/lives-in', { code }, accessToken);

export const setHiddenDetails = (use, accessToken) =>
  send('PUT', '/hidden-details', { use, wording: WORDING_VERSION }, accessToken);

/** The code is never stored by the server. Rejects `unknown_place` for an unknown code. */
export const locationCheck = (code, accessToken) => send('POST', '/location-check', { code }, accessToken);
