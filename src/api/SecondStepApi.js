/**
 * SecondStepApi — the signed-in two-step settings routes (contracts/api.md): read status, turn
 * it on (setup+enable), refresh the spare codes, turn it off (074 T053).
 *
 * `getStatus` goes straight through `ApiClient.get`, the same as every other simple Hub/Auth
 * read in this app (LifelineApi, SettingsApi) — no response-header access needed, so no reason
 * to go around it.
 *
 * `setup`/`enable`/`refreshSpareCodes`/`disable` go around `ApiClient` with a raw `fetch`,
 * deliberately: `ApiClient._handleResponse` (ApiClient.js) only ever reads the parsed JSON body
 * into the `ApiError` it throws and never looks at response headers, so a call that must forward
 * the `Retry-After` header on a 429 cannot use `ApiClient.post` and still see it. The bearer
 * token is read from `ApiClient.getAccessToken()`, the same live copy AccountApi.js's raw-fetch
 * calls use. These four do not pre-emptively refresh an expired token or retry on 401 — that is
 * session bookkeeping, orthogonal to this module, which is only "call the right route and
 * forward whatever comes back".
 *
 * A 204 (disable's success case) carries no body — its result is reported as `true` rather than
 * reading `response.json()` on it.
 */

import { ApiClient } from './ApiClient';
import { API_CONFIG, buildUrl } from '../config/api.config';

const SECOND_STEP_URL = buildUrl(API_CONFIG.AUTH_BASE_URL, '/auth/second-step');

/** Read a response's JSON body, never throwing — a 204 has none to read. */
async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/** Build and throw a normalized error for a non-2xx response: status, code, data, and the
 *  `Retry-After` header when the server sent one (429, the shared wrong-code counter). */
function throwForFailure(response, data) {
  const error = new Error(data?.message || `Request failed with status ${response.status}`);
  error.status = response.status;
  error.code = data?.code ?? null;
  error.data = data;
  const retryAfter = response.headers.get('Retry-After');
  if (retryAfter !== null) error.retryAfter = retryAfter;
  throw error;
}

/** POST to a second-step route with the bearer token. Resolves to the parsed body, or `true`
 *  on a bodyless 204 (disable's success case). */
async function post(path, body) {
  const token = ApiClient.getAccessToken();
  const response = await fetch(`${SECOND_STEP_URL}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });

  if (response.status === 204) return true;

  const data = await readJson(response);
  if (!response.ok) throwForFailure(response, data);
  return data;
}

/**
 * Current status: whether two-step is on, how many spare codes are left, and whether this
 * account has a password at all (a no-password account cannot turn it on).
 * @returns {Promise<{ enabled: boolean, sparesLeft: number, hasPassword: boolean }>}
 */
export async function getStatus() {
  return ApiClient.get(SECOND_STEP_URL);
}

/**
 * Start setup: the secret and otpauth URL to show as a QR code. Replaces any pending secret,
 * but never a live (already-enabled) one.
 * @param {{ password: string }} body
 * @returns {Promise<{ secret: string, otpauthUrl: string }>}
 */
export async function setup({ password }) {
  return post('/setup', { password });
}

/**
 * Confirm setup with the first code: turns two-step on and returns the ten spare codes.
 * @param {{ password: string, code: string }} body
 * @returns {Promise<{ spareCodes: string[] }>}
 */
export async function enable({ password, code }) {
  return post('/enable', { password, code });
}

/**
 * Replace the ten spare codes. `code` or `spareCode` — whichever the caller is using.
 * @param {{ password: string, code?: string, spareCode?: string }} body
 * @returns {Promise<{ spareCodes: string[] }>}
 */
export async function refreshSpareCodes(body) {
  return post('/spare-codes', body);
}

/**
 * Turn two-step off. `code` or `spareCode` — whichever the caller is using.
 * @param {{ password: string, code?: string, spareCode?: string }} body
 * @returns {Promise<true>}
 */
export async function disable(body) {
  return post('/disable', body);
}

export default { getStatus, setup, enable, refreshSpareCodes, disable };
