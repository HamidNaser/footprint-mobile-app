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
const NAME_BASE = `${API_CONFIG.HUB_BASE_URL}${API_CONFIG.API_VERSION}/places/name`;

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

/**
 * Hub `GET places/name` (contracts/067-finish-editing-memories/api.md) -- names a tapped map spot
 * with the configured reverse-lookup provider. Mirrors `searchPlaces`'s never-throw contract:
 * `unavailable: true` on a 503 `naming_unavailable`, any other failure or a network error, never
 * thrown. `name: null` means the provider found nothing there (including 0,0, which the backend
 * treats as a real, nameable spot, not as "missing") -- callers fall back to a typeable-but-empty
 * field for both `unavailable` and `name: null`.
 *
 * @returns {Promise<{unavailable: boolean, name: string|null, city: string|null, region: string|null, country: string|null}>}
 */
export async function nameSpot(lat, lng, accessToken) {
  try {
    const response = await fetch(`${NAME_BASE}?lat=${lat}&lng=${lng}`, {
      headers: {
        'Content-Type': 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
    });
    if (!response.ok) return { unavailable: true, name: null, city: null, region: null, country: null };
    const data = await response.json().catch(() => ({}));
    return {
      unavailable: false,
      name: data?.name ?? null,
      city: data?.city ?? null,
      region: data?.region ?? null,
      country: data?.country ?? null,
    };
  } catch {
    return { unavailable: true, name: null, city: null, region: null, country: null };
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
