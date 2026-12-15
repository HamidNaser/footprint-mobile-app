/**
 * Account deletion API (feature 042).
 *
 * POST api/v1/Auth/account-deletion on the Auth service the app already uses for login.
 * Resolves (never throws) to { ok, result, ... } so the screen can tell every outcome apart.
 */

import { API_CONFIG } from '../config/api.config';
import { ApiClient } from './ApiClient';

const API_VERSION = 'v1';

export const AccountDeletionResult = {
  PENDING: 'pending',
  CONFIRMATION_MISMATCH: 'ConfirmationMismatch',
  PROOF_MISSING: 'ProofMissing',
  PROOF_AMBIGUOUS: 'ProofAmbiguous',
  PROOF_FAILED: 'ProofFailed',
  HIDE_FAILED: 'HideFailed',
  NETWORK: 'network',
  UNKNOWN: 'unknown',
};

const KNOWN_CODES = [
  AccountDeletionResult.CONFIRMATION_MISMATCH,
  AccountDeletionResult.PROOF_MISSING,
  AccountDeletionResult.PROOF_AMBIGUOUS,
  AccountDeletionResult.PROOF_FAILED,
  AccountDeletionResult.HIDE_FAILED,
];

/**
 * The token to send. ApiClient holds the live copy and is the only refresher, so an expired one
 * is refreshed first (I-1). Resolves to null when it cannot be refreshed: a refusal (401/403)
 * has already fired ApiClient's session-revoked event, which signs the phone out.
 */
async function currentToken(fallback) {
  if (ApiClient.isTokenExpired()) {
    const refreshed = await ApiClient.refreshAccessToken();
    if (!refreshed) return null;
  }
  return ApiClient.getAccessToken() || fallback;
}

/** Refresh after a session 401. Resolves to the new token, or null. */
async function refreshedToken(fallback) {
  const refreshed = await ApiClient.refreshAccessToken();
  return refreshed ? ApiClient.getAccessToken() || fallback : null;
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

const codeOf = (data) => data?.code ?? data?.errorCode ?? data?.error;

/**
 * @param {{accessToken: string, timeZone: string,
 *          proof: {password?: string, provider?: string, providerToken?: string}}} args
 *   accessToken is a fallback only: ApiClient's live token is used when it holds one.
 */
export async function requestAccountDeletion({ accessToken, timeZone, proof }) {
  const body = JSON.stringify({ confirmation: 'DELETE', timeZone, ...proof });
  const send = (token) => fetch(`${API_CONFIG.AUTH_BASE_URL}/api/${API_VERSION}/Auth/account-deletion`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body,
  });

  let response;
  let data;
  try {
    const token = await currentToken(accessToken);
    if (!token) return { ok: false, result: AccountDeletionResult.UNKNOWN };
    response = await send(token);
    data = await readJson(response);

    // Only code ProofFailed is a wrong proof. Any other 401 is the session (an access token
    // that expired while the screen was open): refresh once and send again.
    if (response.status === 401 && codeOf(data) !== AccountDeletionResult.PROOF_FAILED) {
      const fresh = await refreshedToken(accessToken);
      if (!fresh) return { ok: false, result: AccountDeletionResult.UNKNOWN };
      response = await send(fresh);
      data = await readJson(response);
    }
  } catch {
    return { ok: false, result: AccountDeletionResult.NETWORK };
  }

  if (response.status === 202 || response.status === 200) {
    return {
      ok: true,
      result: AccountDeletionResult.PENDING,
      dueAt: data?.dueAt,
      dueDateLocal: data?.dueDateLocal,
    };
  }

  const code = codeOf(data);
  const known = KNOWN_CODES.find((c) => c === code);
  return { ok: false, result: known ?? AccountDeletionResult.UNKNOWN };
}

/**
 * How this person can prove who they are: GET api/v1/Auth/account-deletion/proof.
 * Resolves (never throws) to { ok: true, password, providers } or { ok: false }.
 * A 401 is the session: refreshed once and asked again (I-1).
 */
export async function getDeletionProofOptions({ accessToken }) {
  const ask = (token) => fetch(
    `${API_CONFIG.AUTH_BASE_URL}/api/${API_VERSION}/Auth/account-deletion/proof`,
    { method: 'GET', headers: { Authorization: `Bearer ${token}` } },
  );
  try {
    const token = await currentToken(accessToken);
    if (!token) return { ok: false };
    let response = await ask(token);
    if (response.status === 401) {
      const fresh = await refreshedToken(accessToken);
      if (!fresh) return { ok: false };
      response = await ask(fresh);
    }
    if (response.status !== 200) return { ok: false };
    const data = await response.json();
    if (typeof data?.password !== 'boolean') return { ok: false };
    return {
      ok: true,
      password: data.password,
      providers: Array.isArray(data.providers) ? data.providers : [],
    };
  } catch {
    return { ok: false };
  }
}

export default { requestAccountDeletion, getDeletionProofOptions };
