/**
 * Suggestions Service (037 T024)
 *
 * The caller's own "people you may know" suggestions from the Users API
 * (contracts/users-suggestions-api.md). Every call acts for the caller only.
 * A 404 `suggestions_not_available` means the server has the feature switched
 * off: answered as `{ off: true }` so the screen keeps its "coming soon" state.
 */

import { API_CONFIG } from '../config/api.config';

const BASE = `${API_CONFIG.HUB_BASE_URL}${API_CONFIG.API_VERSION}/users/me/suggestions`;

async function request(path, accessToken, options = {}) {
  const response = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...options.headers,
    },
  });

  if (response.ok) {
    if (response.status === 204) return { off: false, data: null };
    return { off: false, data: await response.json().catch(() => ({})) };
  }

  const data = await response.json().catch(() => ({}));
  if (response.status === 404 && data?.code === 'suggestions_not_available') {
    return { off: true, data: null };
  }
  const err = new Error(data?.message || `Request failed (${response.status})`);
  err.status = response.status;
  err.code = data?.code ?? null;
  throw err;
}

/** @param {'main'|'later'} [list] @returns {Promise<{off: boolean, suggestions: object[]}>} */
export async function getSuggestions(list, accessToken) {
  const which = list === 'later' ? 'later' : 'main';
  const { off, data } = await request(`?list=${which}`, accessToken);
  return { off, suggestions: Array.isArray(data?.suggestions) ? data.suggestions : [] };
}

/** "Not now": moves the person to Maybe later. */
export async function later(suggestedUserId, accessToken) {
  const { off } = await request(`/${encodeURIComponent(suggestedUserId)}/later`, accessToken, { method: 'POST' });
  return { off };
}

/** "No": permanent, allowed from main or later; repeating it is fine. */
export async function dismiss(suggestedUserId, accessToken) {
  const { off } = await request(`/${encodeURIComponent(suggestedUserId)}/dismiss`, accessToken, { method: 'POST' });
  return { off };
}

/**
 * "Yes": sends the relationship request. `body` is `{ kind, relationship?, customLabel?, category? }`.
 * Resolves `{ off, requestId }`; rejects with `status` and `code` (`already_answered`, `link_exists`,
 * `not_suggestable`, `invalid_request`, `suggestions_unavailable`).
 */
export async function accept(suggestedUserId, body, accessToken) {
  const { off, data } = await request(`/${encodeURIComponent(suggestedUserId)}/accept`, accessToken, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return { off, requestId: data?.requestId ?? null };
}
