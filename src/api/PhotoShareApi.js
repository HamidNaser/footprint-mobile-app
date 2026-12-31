/**
 * PhotoShareApi (068 T032) -- the closed-journal board's two new Hub routes
 * (specs/068-closed-journal-board/contracts/api.md): "what would sharing these people's photos
 * with this audience look like right now?" (`POST photo-shares/preview`) and "do it"
 * (`POST photo-shares`). Phone-side equivalent of the web's `photoShareService.js` (same
 * feature, Tasks 10-11 in foot-print-web, same backend contract) -- different client: this one
 * goes through `ApiClient.post`, which already throws on a failed response (status, code, and
 * the parsed problem body on `.data`), so there is no need for a module-specific error class
 * here -- same convention as `StoryBacklogApi.js`: nothing here catches, retries or defaults a
 * failure into a resolved value -- a rejection from `ApiClient.post` reaches the caller as-is.
 *
 * `sharePhotos` takes an explicit `shareId` from its caller rather than minting one itself:
 * "sharing partly fails, can try again" (spec.md edge case) means a retry resends the *same*
 * attempt, and the Hub's own "repeating the same shareId shares nothing twice" promise
 * (contracts/api.md) only holds if the identical id comes back from the caller. A module that
 * minted a fresh id per call would make every retry its own, newly-successful share -- double
 * counting `shared` and double-notifying every recipient the first attempt actually reached.
 * Minting the id is the eventual share-flow hook's job, not this module's.
 */

import { ApiClient } from './ApiClient';
import { API_CONFIG, PHOTO_SHARE_ENDPOINTS, buildUrl } from '../config/api.config';

const baseUrl = () => API_CONFIG.HUB_BASE_URL;

/**
 * "What would sharing these people's photos with this audience look like right now?"
 * @param {{personIds: string[], mode: string}} request
 * @returns {Promise<object>} the Hub's preview body, handed back exactly as received
 */
export async function previewShare({ personIds, mode }) {
  const url = buildUrl(baseUrl(), PHOTO_SHARE_ENDPOINTS.PREVIEW);
  return ApiClient.post(url, { personIds, mode });
}

/**
 * Do it. `shareId` must be the same id across every retry of the same attempt -- see module
 * comment above.
 * @param {{shareId: string, personIds: string[], mode: string, recipientIds: string[]}} request
 * @returns {Promise<object>} the Hub's share result, handed back exactly as received
 */
export async function sharePhotos({
  shareId, personIds, mode, recipientIds,
}) {
  const url = buildUrl(baseUrl(), PHOTO_SHARE_ENDPOINTS.SHARE);
  return ApiClient.post(url, {
    shareId, personIds, mode, recipientIds,
  });
}

export const PhotoShareApi = { previewShare, sharePhotos };
export default PhotoShareApi;
