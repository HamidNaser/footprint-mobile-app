import { ApiClient } from './ApiClient';
import { API_CONFIG, PEOPLE_ENDPOINTS, buildUrl, buildUrlWithQuery } from '../config/api.config';

/**
 * People in your photos (feature 052): the same calls the website makes.
 *
 * Thin on purpose, and nothing is cached or stored on the device. A failed call rejects with
 * the `ApiError` from `ApiClient`, so `error.status` is the HTTP status: callers branch on
 * 404, 409 (turning on while not available), 502 / 503 (forgetting; retrying is safe).
 */
const url = (endpoint, params) => buildUrl(API_CONFIG.HUB_BASE_URL, endpoint, params);

// ---- Settings and progress ----------------------------------------------------------------

/** @returns {Promise<{ enabled: boolean, available: boolean, answered: boolean }>} */
export const getPeopleSettings = () => ApiClient.get(url(PEOPLE_ENDPOINTS.SETTINGS));

/** @returns {Promise<{ enabled: boolean, available: boolean, requeued: number }>} */
export const setPeopleEnabled = (enabled) =>
  ApiClient.put(url(PEOPLE_ENDPOINTS.SETTINGS), { enabled: Boolean(enabled) });

/** @returns {Promise<{ notScheduled: number, pending: number, done: number, failed: number }>} */
export const getProcessingSummary = () => ApiClient.get(url(PEOPLE_ENDPOINTS.PROCESSING));

// ---- People -------------------------------------------------------------------------------

/**
 * @param {string|string[]} [status] 'unnamed' | 'named' | 'ignored', or several. Repeated on
 *   the query string (`?status=a&status=b`), never joined.
 * @returns {Promise<{ people: object[] }>}
 */
export const getPeople = (status) => {
  const base = url(PEOPLE_ENDPOINTS.LIST);
  const statuses = status ? (Array.isArray(status) ? status : [status]) : [];
  if (statuses.length === 0) return ApiClient.get(base);
  const params = new URLSearchParams();
  statuses.forEach((s) => params.append('status', s));
  return ApiClient.get(`${base}?${params.toString()}`);
};

export const getPerson = (personId) => ApiClient.get(url(PEOPLE_ENDPOINTS.PERSON, { id: personId }));

/**
 * Only the fields present are sent.
 * @param {{ name?: string|null, status?: 'ignored'|'active', coverFaceId?: string }} changes
 */
export const updatePerson = (personId, changes) =>
  ApiClient.patch(url(PEOPLE_ENDPOINTS.PERSON, { id: personId }), changes);

/** Join `fromPersonId` into `personId` (which survives). */
export const mergePerson = (personId, fromPersonId) =>
  ApiClient.post(url(PEOPLE_ENDPOINTS.MERGE, { id: personId }), { fromPersonId });

/** Move the ticked faces into a new person. */
export const splitPerson = (personId, faceIds) =>
  ApiClient.post(url(PEOPLE_ENDPOINTS.SPLIT, { id: personId }), { faceIds });

/** @returns {Promise<{ forgottenFaces: number, recognitionEnabled: boolean }>} */
export const forgetPerson = (personId) => ApiClient.delete(url(PEOPLE_ENDPOINTS.PERSON, { id: personId }));

/** @returns {Promise<{ forgotten: { people: number, faces: number }, recognitionEnabled: boolean }>} */
export const forgetAllPeople = () => ApiClient.delete(url(PEOPLE_ENDPOINTS.LIST));

/**
 * @param {{ cursor?: string, limit?: number }} [paging]
 * @returns {Promise<{ photos: object[], nextCursor: string|null }>}
 */
export const getPersonPhotos = (personId, paging = {}) =>
  ApiClient.get(
    buildUrlWithQuery(url(PEOPLE_ENDPOINTS.PHOTOS, { id: personId }), {
      cursor: paging.cursor,
      limit: paging.limit,
    }),
  );

// ---- Faces --------------------------------------------------------------------------------

/** @returns {Promise<{ processing: string, faces: object[] }>} */
export const getMediaFaces = (mediaId) => ApiClient.get(url(PEOPLE_ENDPOINTS.MEDIA_FACES, { mediaId }));

/** @param {{ action: 'confirm'|'reject'|'reassign', personId?: string }} change */
export const updateFace = (faceId, change) =>
  ApiClient.patch(url(PEOPLE_ENDPOINTS.FACE, { faceId }), change);

export const PeopleApi = {
  getPeopleSettings, setPeopleEnabled, getProcessingSummary, getPeople, getPerson, updatePerson,
  mergePerson, splitPerson, forgetPerson, forgetAllPeople, getPersonPhotos, getMediaFaces, updateFace,
};
export default PeopleApi;
