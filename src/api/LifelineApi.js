/**
 * LifelineApi - API service for the Timeline (Lifeline) feature.
 *
 * Serves a person's year-by-year, generation-by-generation life story live from
 * the Hub API (GET /api/v1/lifeline...), projected from journal entries + family
 * tree — the same source the web app uses.
 *
 * It used to fall back to local mock data whenever the backend was unreachable or
 * the user was signed out, "so the screen always renders". What it rendered was a
 * father called Omar who died in 2019 and a grandfather called Ali who emigrated
 * across the sea, with stock portraits of strangers — shown to somebody opening
 * their own family timeline, with nothing to say it was not theirs.
 *
 * The candidates call below already had the right answer written next to it:
 * inventing a suggestion would mean asking somebody about an afternoon that never
 * happened. Inventing a father is the same mistake, further along.
 *
 * These now return null on failure and let the screen say so.
 *
 * 033 (contracts/server-calls.md) sharpens that further for the three reads
 * (overview, chain, year): null is returned ONLY for a 404 ("not there" -- the
 * person, or that year, does not exist for the caller). Every other failure now
 * throws instead of being folded into the same null, because a caller that
 * cannot tell "the network is down" from "there is nothing here" cannot decide
 * whether to say so or to render an empty state -- the same reasoning ROADMAP.md
 * applies to a share's audience applies here to a read's result.
 *
 * The writes below (marks, trip hides, captions, dismiss/restore) always throw on
 * any failure, 404 included: there is no "not found" reading of a write that
 * would be safe to swallow, and a caller that cannot tell a write failed cannot
 * retry it or report it.
 */

import { ApiClient } from './ApiClient';
import { API_CONFIG, buildUrl } from '../config/api.config';

/**
 * Shared shape for the three reads: return the parsed body, null for a 404,
 * throw everything else. `ApiClient` throws an `ApiError` (see ApiClient.js)
 * whose `.status` carries the HTTP status code for exactly this purpose.
 */
async function readOrNullOn404(url) {
  try {
    return (await ApiClient.get(url)) ?? null;
  } catch (err) {
    if (err?.status === 404) return null;
    throw err;
  }
}

/** `path` travels as a single comma-joined query value, one step per generation. */
function withPath(url, path) {
  if (!Array.isArray(path) || path.length === 0) return url;
  return `${url}?path=${path.map(encodeURIComponent).join(',')}`;
}

/**
 * Get a person's Lifeline overview (years + lineage). Pass no id for the current
 * user.
 *
 * A real timeline with no years in it is returned as it is, not treated as a
 * failure. Somebody who has recorded nothing yet has an empty timeline, and that
 * is the truth about their timeline — it was previously the trigger for replacing
 * them with an invented family.
 */
export const getLifeline = async (personId = null) => {
  const endpoint = personId ? `/lifeline/${encodeURIComponent(personId)}` : '/lifeline';
  const url = buildUrl(API_CONFIG.HUB_BASE_URL, endpoint);
  return readOrNullOn404(url);
};

/**
 * The lineage above somebody along a chosen path -- what the lane's chips switch
 * to, and the parent each step actually resolved to (a path shorter than the
 * family is deep is normal; the server fills the rest with whichever parent was
 * recorded first).
 *
 * @param {string|null} personId - a person id, or null/omitted for the current user
 *   (sent to the server as the literal string "me", which it treats as self).
 * @param {string[]} [path] - one step per generation, e.g. ['father', 'mother'].
 */
export const getLifelineChain = async (personId = null, path = []) => {
  const segment = personId ? encodeURIComponent(personId) : 'me';
  const base = buildUrl(API_CONFIG.HUB_BASE_URL, `/lifeline/${segment}/chain`);
  return readOrNullOn404(withPath(base, path));
};

/**
 * Get the detail for a single year of a person's Lifeline.
 *
 * `view` and `path` are both optional. Omitting the options object entirely sends
 * neither -- the backend's own default -- so the old TimelineScreen call site,
 * which never passed a third argument, keeps asking for exactly what it always
 * asked for.
 *
 * @param {string} personId
 * @param {number} year
 * @param {object} [options]
 * @param {'highlights'|'all'} [options.view] - sent as `?view=`; omitted sends no `view`.
 * @param {string[]} [options.path] - lineage for "At my age", same shape as
 *   {@link getLifelineChain}'s `path`. Sent as `path=father,mother`.
 */
export const getLifelineYear = async (personId, year, { view, path } = {}) => {
  let url = buildUrl(API_CONFIG.HUB_BASE_URL, `/lifeline/${encodeURIComponent(personId)}/year/${year}`);
  const query = [];
  if (view) query.push(`view=${encodeURIComponent(view)}`);
  if (Array.isArray(path) && path.length) query.push(`path=${path.map(encodeURIComponent).join(',')}`);
  if (query.length) url += `?${query.join('&')}`;
  return readOrNullOn404(url);
};

/**
 * Days that might have mattered, offered as questions.
 *
 * Returns an empty list on any failure rather than falling back to mock data. Inventing a
 * suggestion would mean asking somebody about an afternoon that never happened -- the
 * reasoning that has now been applied to the overview above as well.
 *
 * Kept until T027 removes it along with the rest of the candidates flow; nothing about its
 * failure shape changes here.
 */
export const getTimelineCandidates = async (limit = 20) => {
  try {
    const url = buildUrl(API_CONFIG.HUB_BASE_URL, `/lifeline/candidates?limit=${limit}`);
    const data = await ApiClient.get(url);
    return Array.isArray(data) ? data : [];
  } catch (err) {
    console.warn('[LifelineApi] could not load candidates:', err.message);
    return [];
  }
};

/**
 * Never show me this suggestion again.
 *
 * The one call here that must not fail quietly. A lost dismissal means showing the same
 * memory again to somebody who has already asked once to stop seeing it, so this throws
 * and lets the card put itself back.
 */
export const dismissCandidate = async (candidateKey, personId = null) => {
  const url = buildUrl(API_CONFIG.HUB_BASE_URL, '/lifeline/candidates/dismiss');
  await ApiClient.post(url, { candidateKey, personId });
};

/**
 * Undo a dismissal, for a mis-tap.
 *
 * Held to the same rule as dismissing: a lost restore leaves a card dismissed when the
 * person on screen was told the opposite had happened, so this throws rather than
 * swallowing a failure.
 */
export const restoreCandidate = async (candidateKey) => {
  const url = buildUrl(API_CONFIG.HUB_BASE_URL, '/lifeline/candidates/restore');
  await ApiClient.post(url, { candidateKey });
};

/**
 * Star or hide one of the caller's own memories.
 *
 * `state` is exactly `'starred'` or `'hidden'` (the server's `TimelineMarkStates`) -- there
 * is no third "shown" value; showing again is {@link clearTimelineMark}, not a third state.
 */
export const setTimelineMark = async (entryId, state) => {
  const url = buildUrl(API_CONFIG.HUB_BASE_URL, `/lifeline/marks/${encodeURIComponent(entryId)}`);
  await ApiClient.put(url, { state });
};

/** Clear a mark set by {@link setTimelineMark}, returning the memory to unmarked. */
export const clearTimelineMark = async (entryId) => {
  const url = buildUrl(API_CONFIG.HUB_BASE_URL, `/lifeline/marks/${encodeURIComponent(entryId)}`);
  await ApiClient.delete(url);
};

/** Hide a trip from the owner's own highlights and caption, for every viewer. */
export const hideTrip = async (tripKey) => {
  const url = buildUrl(API_CONFIG.HUB_BASE_URL, `/lifeline/trip-hides/${encodeURIComponent(tripKey)}`);
  await ApiClient.put(url);
};

/** Undo {@link hideTrip}. */
export const unhideTrip = async (tripKey) => {
  const url = buildUrl(API_CONFIG.HUB_BASE_URL, `/lifeline/trip-hides/${encodeURIComponent(tripKey)}`);
  await ApiClient.delete(url);
};

/**
 * Write the caller's own words over a year's caption.
 *
 * A 400 (empty, over 120 characters, or an out-of-range year) and a 500 both throw, so the
 * editor the caller is looking at can stay open with what they typed rather than closing on
 * a save that did not happen.
 */
export const setYearCaption = async (year, text) => {
  const url = buildUrl(API_CONFIG.HUB_BASE_URL, `/lifeline/captions/${year}`);
  await ApiClient.put(url, { text });
};

/** Turn a year's caption off: the same endpoint as {@link setYearCaption}, a different body. */
export const turnOffYearCaption = async (year) => {
  const url = buildUrl(API_CONFIG.HUB_BASE_URL, `/lifeline/captions/${year}`);
  await ApiClient.put(url, { off: true });
};

/** Remove the caller's own caption row entirely, returning the year to the app's own line. */
export const clearYearCaption = async (year) => {
  const url = buildUrl(API_CONFIG.HUB_BASE_URL, `/lifeline/captions/${year}`);
  await ApiClient.delete(url);
};

export default {
  getLifeline,
  getLifelineChain,
  getLifelineYear,
  getTimelineCandidates,
  dismissCandidate,
  restoreCandidate,
  setTimelineMark,
  clearTimelineMark,
  hideTrip,
  unhideTrip,
  setYearCaption,
  turnOffYearCaption,
  clearYearCaption,
};
