/**
 * JournalBackgroundsApi (073 T010, FR-008, US2, research R5).
 *
 * The two list routes the web itself reads for a person's own uploaded and made-journal
 * backgrounds, reached with the phone's own bearer token through `ApiClient` -- the same
 * client every other domain module here uses (`ApiClient.get` already attaches the token and
 * does the one 401 refresh-and-retry, same as `SettingsApi`).
 *
 * A saved `backgroundId` only reaches here when it is not a built-in (`<type>-<n>`, a plain
 * picture URL from the web site's own static address -- no Hub call at all). Both routes below
 * are `Footprint.Hub.Api.Controllers.V1.JournalBackgroundsController` / `JournalDesignsController`,
 * `[Authorize(AuthenticationSchemes = HubUserAuth.Scheme)]` -- the same scheme
 * `GET /settings/appearance` uses, which this app already calls successfully (`SettingsApi`,
 * T007), so the phone's token reaching these too is a confirmed fact, not an assumption.
 *
 * Neither function throws anything of its own: a non-2xx or network failure is `ApiClient`'s own
 * rejection, passed straight through for the caller (`JournalBackground.js`) to fall back on.
 */

import { ApiClient } from './ApiClient';
import { API_CONFIG, JOURNAL_BACKGROUND_ENDPOINTS, JOURNAL_DESIGN_ENDPOINTS, buildUrl } from '../config/api.config';

/**
 * The signed-in person's own uploaded journal backgrounds. Private to the uploader on the
 * server; there is no shared gallery, so this is never anybody else's.
 * @returns {Promise<Array<{id: string, name: string, category: string, url: string}>>}
 */
export async function listUploadedBackgrounds() {
  const url = buildUrl(API_CONFIG.HUB_BASE_URL, JOURNAL_BACKGROUND_ENDPOINTS.LIST);
  const response = await ApiClient.get(url);
  return response?.backgrounds ?? [];
}

/**
 * The signed-in person's kept ("made") journals. A made journal's `backgroundUrl` is a
 * short-lived presigned link, present only once `backgroundStatus` is `'ready'`.
 * @returns {Promise<Array<{id: string, name: string, backgroundStatus: string|null, backgroundUrl: string|null}>>}
 */
export async function listKeptJournalDesigns() {
  const url = buildUrl(API_CONFIG.HUB_BASE_URL, JOURNAL_DESIGN_ENDPOINTS.LIST_KEPT);
  const response = await ApiClient.get(url);
  return response?.items ?? [];
}

export const JournalBackgroundsApi = { listUploadedBackgrounds, listKeptJournalDesigns };
export default JournalBackgroundsApi;
