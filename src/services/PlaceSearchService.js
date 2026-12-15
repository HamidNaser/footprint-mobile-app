/**
 * Place Search Service (037 T040)
 *
 * Hub `GET places/search` (contracts/hub-place-search.md), behind the profile's two place fields.
 * Returns `{ unavailable, places }`: `unavailable` is true on a 503 `places_not_loaded`, any other
 * failure or a network error, so a failure is never shown as "no places". The field keeps the
 * person's typed text either way. Under 2 characters nothing is asked.
 */

import { API_CONFIG } from '../config/api.config';

export const MIN_QUERY_LENGTH = 2;
export const MAX_QUERY_LENGTH = 100; // the Hub answers 400 above this
const DEFAULT_LIMIT = 8;

const BASE = `${API_CONFIG.HUB_BASE_URL}${API_CONFIG.API_VERSION}/places/search`;

/** @returns {Promise<{unavailable: boolean, places: {key:string,name:string,region:string,country:string,countryCode:string}[]}>} */
export async function searchPlaces(text, accessToken, limit = DEFAULT_LIMIT) {
  const q = (text ?? '').trim();
  if (q.length < MIN_QUERY_LENGTH || q.length > MAX_QUERY_LENGTH) return { unavailable: false, places: [] };
  try {
    const response = await fetch(`${BASE}?q=${encodeURIComponent(q)}&limit=${limit}`, {
      headers: {
        'Content-Type': 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
    });
    if (!response.ok) return { unavailable: true, places: [] };
    const data = await response.json().catch(() => ({}));
    return { unavailable: false, places: Array.isArray(data?.places) ? data.places : [] };
  } catch {
    return { unavailable: true, places: [] };
  }
}

/** What the field holds for a picked place: "Amman, Amman Governorate, Jordan". */
export function placeDisplay(place) {
  const parts = [];
  for (const part of [place?.name, place?.region, place?.country]) {
    const p = (part ?? '').trim();
    if (p && !parts.includes(p)) parts.push(p);
  }
  return parts.join(', ');
}
