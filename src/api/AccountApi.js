/**
 * Account deletion API (feature 042).
 *
 * POST api/v1/Auth/account-deletion on the Auth service the app already uses for login.
 * Resolves (never throws) to { ok, result, ... } so the screen can tell every outcome apart.
 */

import { API_CONFIG } from '../config/api.config';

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
 * @param {{accessToken: string, timeZone: string,
 *          proof: {password?: string, provider?: string, providerToken?: string}}} args
 */
export async function requestAccountDeletion({ accessToken, timeZone, proof }) {
  const body = { confirmation: 'DELETE', timeZone, ...proof };

  let response;
  try {
    response = await fetch(`${API_CONFIG.AUTH_BASE_URL}/api/${API_VERSION}/Auth/account-deletion`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(body),
    });
  } catch {
    return { ok: false, result: AccountDeletionResult.NETWORK };
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (response.status === 202 || response.status === 200) {
    return {
      ok: true,
      result: AccountDeletionResult.PENDING,
      dueAt: data?.dueAt,
      dueDateLocal: data?.dueDateLocal,
    };
  }

  const code = data?.code ?? data?.errorCode ?? data?.error;
  const known = KNOWN_CODES.find((c) => c === code);
  return { ok: false, result: known ?? AccountDeletionResult.UNKNOWN };
}

/**
 * How this person can prove who they are: GET api/v1/Auth/account-deletion/proof.
 * Resolves (never throws) to { ok: true, password, providers } or { ok: false }.
 */
export async function getDeletionProofOptions({ accessToken }) {
  try {
    const response = await fetch(
      `${API_CONFIG.AUTH_BASE_URL}/api/${API_VERSION}/Auth/account-deletion/proof`,
      { method: 'GET', headers: { Authorization: `Bearer ${accessToken}` } },
    );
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
