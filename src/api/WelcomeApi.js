/**
 * WelcomeApi — `GET /api/v1/auth/welcome` and `POST /api/v1/auth/welcome/done`
 * (contracts/api.md), 074 T053.
 *
 * Neither route's own contract line documents an error code or a 429/503 case (unlike the
 * second-step and downloads routes, which share a wrong-code counter and a key-setting check
 * these two have no part of), so neither is fabricated here — see SecondStepApi.js and
 * DownloadsApi.js for those. What still matters is that a failure of any kind is forwarded
 * rather than swallowed into a default "nothing pending"/"done" result — a welcome step
 * silently skipped because a network blip read as success would leave step 3 (the family
 * request) never made.
 *
 * Both go through `ApiClient.get`/`ApiClient.post`, the same as every other simple Hub/Auth read
 * or write in this app (SettingsApi, EventsApi) — neither needs response-header access, so there
 * is no reason to go around it the way SecondStepApi.js/DownloadsApi.js do.
 */

import { ApiClient } from './ApiClient';
import { API_CONFIG, buildUrl } from '../config/api.config';

const WELCOME_URL = buildUrl(API_CONFIG.AUTH_BASE_URL, '/auth/welcome');

/**
 * Whether the welcome step is still pending for this account.
 * @returns {Promise<{ pending: boolean }>}
 */
export async function getStatus() {
  return ApiClient.get(WELCOME_URL);
}

/**
 * Mark the welcome step done. No body to send; resolves to `true` on the Hub's 204.
 * @returns {Promise<true>}
 */
export async function markDone() {
  await ApiClient.post(`${WELCOME_URL}/done`);
  return true;
}

export default { getStatus, markDone };
