/**
 * Family Offer Service (066 T018)
 *
 * Older memories the author saved to Family that a relative does not have yet: read the offers,
 * share them, dismiss the card. Nothing here runs unless the author asked for it (FR-012).
 * Contract: specs/066-older-memories-reach-family/contracts/api.md.
 *
 * Failures throw -- a failed read is never an empty list, and a failed share is never "nothing
 * to share". `shareAll` and `shareSome` carry `error.shared`, the number already shared before
 * the failure, so a caller can say so.
 */

import { API_CONFIG } from '../config/api.config';
import { SyncEngine } from '../sync';

const BASE = `${API_CONFIG.HUB_BASE_URL}${API_CONFIG.API_VERSION}/journals/family-offers`;
const BATCH = 100;

async function request(url, accessToken, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
  });
  if (!response.ok) {
    const error = new Error(`Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return response;
}

/** The people with older memories to share: `[{ personId, count, otherCount, dismissed }]`. */
export async function getFamilyOffers(accessToken) {
  const response = await request(BASE, accessToken);
  const data = await response.json().catch(() => null);
  if (!data || !Array.isArray(data.offers)) throw new Error('Unexpected answer from the server');
  return data.offers;
}

/**
 * One page of what to choose from for a person: `{ offered, others, nextCursor }`. A failure throws
 * with `status` (404 not in your family, 503 family cannot be read) -- never an empty page.
 */
export async function getFamilyOfferPage(personId, cursor, accessToken) {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
  const response = await request(`${BASE}/${encodeURIComponent(personId)}${query}`, accessToken);
  const data = await response.json().catch(() => null);
  if (!data || !Array.isArray(data.offered) || !Array.isArray(data.others)) {
    throw new Error('Unexpected answer from the server');
  }
  return { offered: data.offered, others: data.others, nextCursor: data.nextCursor ?? null };
}

async function postShare(personId, accessToken, entryIds) {
  const response = await request(`${BASE}/${encodeURIComponent(personId)}/share`, accessToken, {
    method: 'POST',
    body: JSON.stringify(entryIds ? { entryIds } : {}),
  });
  const data = await response.json().catch(() => null);
  if (!data || typeof data.shared !== 'number' || !Array.isArray(data.failedIds)) {
    throw new Error('Unexpected answer from the server');
  }
  return data;
}

/** Share every offered memory, 100 at a time, until none remain or a call shares nothing. */
export async function shareAll(personId, accessToken) {
  let shared = 0;
  let remaining = 0;
  const failed = new Set();
  try {
    for (;;) {
      const result = await postShare(personId, accessToken);
      shared += result.shared;
      remaining = result.remaining || 0;
      result.failedIds.forEach((id) => failed.add(id));
      if (!result.remaining || result.shared === 0) break;
    }
  } catch (error) {
    error.shared = shared;
    throw error;
  }
  return { shared, failedIds: [...failed], remaining };
}

/** Share exactly these memories (Try again, Choose), 100 at a time. */
export async function shareSome(personId, entryIds, accessToken) {
  let shared = 0;
  const failed = new Set();
  const sharedIds = [];
  try {
    for (let start = 0; start < entryIds.length; start += BATCH) {
      const batch = entryIds.slice(start, start + BATCH);
      const result = await postShare(personId, accessToken, batch);
      shared += result.shared;
      result.failedIds.forEach((id) => failed.add(id));
      sharedIds.push(...batch.filter((id) => !result.failedIds.includes(id)));
    }
  } catch (error) {
    error.shared = shared;
    error.sharedIds = sharedIds; // the batches that did go through, so none is called failed
    throw error;
  }
  return { shared, failedIds: [...failed] };
}

/** "No thanks": the card is gone for good on every device. */
export async function dismissOffer(personId, accessToken) {
  await request(`${BASE}/${encodeURIComponent(personId)}/dismiss`, accessToken, { method: 'POST' });
}

/** Bring the phone's own copy of the memories up to date after sharing. Never throws. */
export async function refreshLocalMemories() {
  try {
    await SyncEngine.sync();
  } catch (error) {
    console.warn('[FamilyOfferService] Could not refresh local memories:', error?.message);
  }
}
