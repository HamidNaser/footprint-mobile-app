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
 * `getStatus` originally went through `ApiClient.get`, the same as every other simple Hub/Auth
 * read in this app — until `WelcomeScreen.js` (074 T062) called it on every authenticated mount,
 * which `AppNavigator.staleLinks.test.js`/`AppNavigator.linking.test.js` (both mount the real
 * `AppNavigator` with a real `accessToken` and never mock `WelcomeApi`/`ApiClient`/
 * `@react-native-community/netinfo`) hit: `ApiClient.request()` awaits `this.initialize()` on
 * first use, which calls `NetworkMonitor.initialize()` -> a real `NetInfo` call, crashing with
 * `TypeError: Cannot read properties of undefined (reading 'isInternetReachable')` in this Jest
 * environment. This is the exact same trap `SecondStepApi.js`'s own `getStatus` hit one task
 * earlier (074 T058) — see that file's header for the full account. Moving `getStatus` onto a raw
 * `fetch`, reading the bearer token from `ApiClient.getAccessToken()` (a plain synchronous
 * getter, never `ApiClient.request()`'s `initialize()` path), removes the dependency on
 * `ApiClient`/`NetworkMonitor` entirely.
 *
 * `markDone` is only ever called from a button press (Skip/Start), never on mount, so it does not
 * hit this trap and stays on `ApiClient.post` — no response-header access is needed for either
 * route, so there is no reason to go around `ApiClient` beyond what each call actually needs.
 */

import { ApiClient } from './ApiClient';
import { API_CONFIG, buildUrl } from '../config/api.config';

const WELCOME_URL = buildUrl(API_CONFIG.AUTH_BASE_URL, '/auth/welcome');

/** Read a response's JSON body, never throwing — a failure response may still carry none. */
async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/** Build and throw a normalized error for a non-2xx response: status, code and data. */
function throwForFailure(response, data) {
  const error = new Error(data?.message || `Request failed with status ${response.status}`);
  error.status = response.status;
  error.code = data?.code ?? null;
  error.data = data;
  throw error;
}

/**
 * Whether the welcome step is still pending for this account.
 *
 * A plain GET with the bearer token — see the file header for why this went around `ApiClient`.
 * @returns {Promise<{ pending: boolean }>}
 */
export async function getStatus() {
  const token = ApiClient.getAccessToken();
  const response = await fetch(WELCOME_URL, {
    headers: { Authorization: `Bearer ${token}` },
  });

  const data = await readJson(response);
  if (!response.ok) throwForFailure(response, data);
  return data;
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
