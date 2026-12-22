/**
 * DownloadsApi — the signed-in "download everything" routes on the Hub (contracts/api.md:
 * `/api/v1/downloads`), 074 T053.
 *
 * `requestDownload` goes around `ApiClient` with a raw `fetch`, same reasoning as
 * SecondStepApi.js: it is the one call here that can answer 429 `too_many_attempts` with a
 * `Retry-After` header (Auth's limiter, passed through as-is per the contract text), and
 * `ApiClient._handleResponse` never looks at response headers — only the parsed JSON body goes
 * into the `ApiError` it throws, so that header would be lost going through `ApiClient.post`.
 * The Hub answers this route's failures with a `reason` field (not `code`), which is normalized
 * onto the thrown error's `.code` here, the same name every other API module in this app uses.
 *
 * `getCurrent`/`getDownloadLink` have no such need and go through `ApiClient.get`, same
 * convention as every other simple Hub read (LifelineApi, SettingsApi, EventsApi) — including
 * the established "404 is not an error" idiom already used in `LifelineApi.readOrNullOn404`:
 * both routes document a 404 as their own "nothing to report" case (no current download; link
 * not ready/expired/not owned), so a 404 resolves to `null` rather than rejecting, while every
 * other status still throws.
 */

import { ApiClient } from './ApiClient';
import { API_CONFIG, buildUrl } from '../config/api.config';

const DOWNLOADS_URL = buildUrl(API_CONFIG.HUB_BASE_URL, '/downloads');

/** Read a response's JSON body, never throwing. */
async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/** Build and throw a normalized error for a non-2xx response: status, code (from the Hub's
 *  `reason` field), the rest of the body as `data`, and the `Retry-After` header when sent. */
function throwForFailure(response, data) {
  const error = new Error(data?.message || `Request failed with status ${response.status}`);
  error.status = response.status;
  error.code = data?.reason ?? null;
  error.data = data;
  const retryAfter = response.headers.get('Retry-After');
  if (retryAfter !== null) error.retryAfter = retryAfter;
  throw error;
}

/**
 * Shared shape for the two reads: return the parsed body, null for a 404, throw everything
 * else — the same idiom as `LifelineApi.readOrNullOn404`.
 */
async function readOrNullOn404(url) {
  try {
    return (await ApiClient.get(url)) ?? null;
  } catch (err) {
    if (err?.status === 404) return null;
    throw err;
  }
}

/**
 * Ask the Hub to start preparing a full download of everything the caller owns.
 * @param {{ password: string }} body
 * @returns {Promise<{ id: string, state: string }>} the freshly-started download's state
 */
export async function requestDownload({ password }) {
  const token = ApiClient.getAccessToken();
  const response = await fetch(DOWNLOADS_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ password }),
  });

  const data = await readJson(response);
  if (!response.ok) throwForFailure(response, data);
  return data;
}

/**
 * The caller's current (or most recent) download, as the Hub reports it — including a failed
 * one's `error` field. Null when there is none to report (404), never a stand-in default.
 * @returns {Promise<{ id: string, state: string, error?: string, size?: number, expiresAt?: string }|null>}
 */
export async function getCurrent() {
  return readOrNullOn404(`${DOWNLOADS_URL}/current`);
}

/**
 * The short-lived link for a finished download. Null when it is not ready, has expired, or does
 * not belong to the caller (404) — every other failure still throws.
 * @param {string} id
 * @returns {Promise<{ url: string, validMinutes: number }|null>}
 */
export async function getDownloadLink(id) {
  return readOrNullOn404(`${DOWNLOADS_URL}/${encodeURIComponent(id)}/link`);
}

export default { requestDownload, getCurrent, getDownloadLink };
