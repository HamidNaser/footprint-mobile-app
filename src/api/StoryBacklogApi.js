/**
 * StoryBacklogApi (046) -- imported memories still waiting for words, and Skip / Put back.
 *
 * `GET /journals/story-backlog?after={entryId}` answers
 * `{ count, skippedCount, latestImportId, next, places: [{placeId, placeName, memories}], skipped }`,
 * each memory `{ entryId, journalId, placeName, date, datePrecision, photoCount, thumbnailUrl }`.
 * Ids are SERVER ids. `placeName: null` is "Unknown place".
 *
 * **A failure throws, and is never an empty list** (FR-016). "Nothing left to write" and "could
 * not load the list" mean different things to the person, so a body that is not a backlog is
 * an error too.
 */

import { ApiClient } from './ApiClient';
import {
  API_CONFIG,
  STORY_BACKLOG_ENDPOINTS,
  buildUrl,
  buildUrlWithQuery,
} from '../config/api.config';

const baseUrl = () => API_CONFIG.HUB_BASE_URL;

/**
 * The list, with `next` after `after` when given.
 * @param {{after?: string|null}} [options]
 */
export async function getStoryBacklog({ after = null } = {}) {
  const url = buildUrl(baseUrl(), STORY_BACKLOG_ENDPOINTS.BACKLOG);
  const response = await ApiClient.get(after ? buildUrlWithQuery(url, { after }) : url);
  if (!response || typeof response !== 'object' || !Array.isArray(response.places)) {
    throw new Error('The story backlog could not be read: the server sent no list');
  }
  return {
    ...response,
    skipped: Array.isArray(response.skipped) ? response.skipped : [],
  };
}

const skipUrl = (entryId) => {
  if (!entryId) throw new Error('A story skip needs the memory’s server id');
  return buildUrl(baseUrl(), STORY_BACKLOG_ENDPOINTS.SKIP, { id: entryId });
};

/** Skip: the memory moves to the skipped list on every device. 204; throws on failure. */
export async function skipStory(entryId) {
  const url = skipUrl(entryId);
  await ApiClient.put(url);
}

/** Put back: the memory returns to the list. 204; throws on failure. */
export async function unskipStory(entryId) {
  const url = skipUrl(entryId);
  await ApiClient.delete(url);
}

export const StoryBacklogApi = { getStoryBacklog, skipStory, unskipStory };
export default StoryBacklogApi;
