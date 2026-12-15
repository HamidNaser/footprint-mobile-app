/**
 * MemoryQuestionsService (053 T010, R9) -- the Hub's own memory-request questions
 * (contracts/api.md: `GET memory-requests?type=received`, `PUT memory-requests/{id}`), read with
 * a plain `fetch`, the same shape `RequestsService.js` already uses for the Users side.
 *
 * Deliberately **not** `PlacesApi.js`'s `getMemoryRequests`/`updateMemoryRequest`, which go
 * through `ApiClient` -- and so through `NetworkMonitor.initialize()` -> a real
 * `NetInfo.fetch()` on first use. `PlacesApi.js` is fine for Places, which only loads when a
 * person opens that screen and whose tests already mock the whole module; this service is read
 * by `useWaitingCount` and `useMemoryQuestionsSummary`, which mount on Home, Family and Requests
 * -- screens whose many existing tests never anticipated a Hub call and do not mock NetInfo.
 * Measured 2026-12-14: that combination crashed seven unrelated suites with
 * `TypeError: Cannot read properties of undefined (reading 'isInternetReachable')`. A plain
 * `fetch` -- unmocked, same as `RequestsService.js` already relies on everywhere -- fails fast
 * and is caught, exactly like every other read here; it never touches NetInfo at all.
 *
 * Every call acts for the caller only. Failures reject with `status` and `code`, same as
 * `RequestsService.js`.
 */

import { API_CONFIG, buildUrl, buildUrlWithQuery } from '../config/api.config';

async function request(url, accessToken, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...options.headers,
    },
  });

  if (response.ok) {
    if (response.status === 204) return null;
    return response.json().catch(() => ({}));
  }

  const data = await response.json().catch(() => ({}));
  const err = new Error(data?.message || `Request failed (${response.status})`);
  err.status = response.status;
  err.code = data?.code ?? null;
  throw err;
}

/**
 * Every memory-request question received by the caller: `pending`, `declined` and `fulfilled`
 * together (contracts/api.md). Always an array, never `undefined`.
 * @param {string} accessToken
 * @returns {Promise<Array>}
 */
export async function getReceivedMemoryQuestions(accessToken) {
  const url = buildUrlWithQuery(buildUrl(API_CONFIG.HUB_BASE_URL, '/memory-requests'), { type: 'received' });
  const data = await request(url, accessToken);
  return Array.isArray(data?.requests) ? data.requests : [];
}

/**
 * `PUT memory-requests/{id}` -- recipient only. `{ status: 'declined' }` here (Not now);
 * `{ status: 'fulfilled', memoryId }` is Task 11's own job.
 * @param {string} id
 * @param {{status: 'declined'|'fulfilled', memoryId?: string}} body
 * @param {string} accessToken
 */
export function updateMemoryQuestion(id, body, accessToken) {
  const url = buildUrl(API_CONFIG.HUB_BASE_URL, `/memory-requests/${encodeURIComponent(id)}`);
  return request(url, accessToken, { method: 'PUT', body: JSON.stringify(body) });
}

/**
 * Every question the caller has sent (053 T011 fix, US2 5): `pending`, `declined` and
 * `fulfilled` together, same shape as `getReceivedMemoryQuestions` (contracts/api.md:
 * `GET memory-requests?type=sent`). The asker is never told a question was put off (R9's own
 * privacy rule for the Users side carries over here): a `declined` item reads exactly like a
 * `pending` one to its own caller (`sentMemoryLine`, requestsWording.js), so this returns the
 * raw list and leaves that folding to the caller rather than hiding it here.
 * @param {string} accessToken
 * @returns {Promise<Array>}
 */
export async function getSentMemoryQuestions(accessToken) {
  const url = buildUrlWithQuery(buildUrl(API_CONFIG.HUB_BASE_URL, '/memory-requests'), { type: 'sent' });
  const data = await request(url, accessToken);
  return Array.isArray(data?.requests) ? data.requests : [];
}

/**
 * The caller's sent questions that are `fulfilled` and not yet seen by them (053 T011 fix, US2
 * 5): `GET memory-requests?type=answered` -- contracts/api.md: "sent, fulfilled, not yet seen,
 * answer viewable". This is the Hub's own definition of "not yet seen" (`AskerSeenAt`,
 * data-model.md), not a re-derivation from `getSentMemoryQuestions`: the item shape never
 * exposes `AskerSeenAt` to the phone, so "not yet seen" can only ever come from asking for it
 * this way.
 * @param {string} accessToken
 * @returns {Promise<Array>}
 */
export async function getAnsweredMemoryQuestions(accessToken) {
  const url = buildUrlWithQuery(buildUrl(API_CONFIG.HUB_BASE_URL, '/memory-requests'), { type: 'answered' });
  const data = await request(url, accessToken);
  return Array.isArray(data?.requests) ? data.requests : [];
}

/**
 * `POST memory-requests/{id}/seen` -- requester only, `204` (053 T011 fix, US2 5). Marks one
 * answered question seen, per data-model.md's `AskerSeenAt`, so it leaves `type=answered` and
 * the Home note does not show it again.
 * @param {string} id
 * @param {string} accessToken
 */
export function markMemoryQuestionSeen(id, accessToken) {
  const url = buildUrl(API_CONFIG.HUB_BASE_URL, `/memory-requests/${encodeURIComponent(id)}/seen`);
  return request(url, accessToken, { method: 'POST' });
}

export default {
  getReceivedMemoryQuestions,
  updateMemoryQuestion,
  getSentMemoryQuestions,
  getAnsweredMemoryQuestions,
  markMemoryQuestionSeen,
};
