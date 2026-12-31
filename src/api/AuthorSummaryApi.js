/**
 * AuthorSummaryApi (086 T011) -- each person's summary for the signed-in reader: how many
 * memories the reader may open, the newest one's civil date and precision, and the name and
 * picture from it. The same call the website makes (085 server contract S1):
 *
 * `POST /journals/author-summary { userIds }` (one to 200) answers
 * `{ people: { [id]: { count, newestDate, newestDatePrecision, name, avatarUrl } } }`.
 *
 * **Fails closed.** One request per 200 ids, answers merged; if any request fails (a 404 from
 * an older server included) the whole call rejects -- never a partial result.
 */

import { ApiClient } from './ApiClient';
import { API_CONFIG, AUTHOR_SUMMARY_ENDPOINTS, buildUrl } from '../config/api.config';

const CHUNK = 200;

/**
 * @param {string[]} userIds
 * @returns {Promise<Record<string, {count: number, newestDate: string|null,
 *   newestDatePrecision: string|null, name: string|null, avatarUrl: string|null}>>}
 */
export async function getAuthorSummaries(userIds) {
  const ids = Array.isArray(userIds) ? userIds : [];
  const url = buildUrl(API_CONFIG.HUB_BASE_URL, AUTHOR_SUMMARY_ENDPOINTS.SUMMARY);
  const people = {};
  for (let i = 0; i < ids.length; i += CHUNK) {
    const response = await ApiClient.post(url, { userIds: ids.slice(i, i + CHUNK) });
    if (!response || typeof response.people !== 'object' || response.people === null) {
      throw new Error('The people summary could not be read: the server sent no people');
    }
    Object.assign(people, response.people);
  }
  return people;
}

export const AuthorSummaryApi = { getAuthorSummaries };
export default AuthorSummaryApi;
