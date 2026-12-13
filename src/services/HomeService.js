/**
 * Home Service (028)
 *
 * Client for the connections and favourites endpoints behind Home.
 *
 * - Connections are read whole or not at all: a 503, any failure, or a malformed 200 throws
 *   `ConnectionsUnavailableError` -- never an empty list (sharing fails closed).
 * - Favourites are a session cache: `null` = unknown, otherwise a list of user ids. A failed read
 *   leaves it `null`; it is changed only after the server answers 204.
 */

import { authFetch } from './SocialService';

export class ConnectionsUnavailableError extends Error {
  constructor(message = "Couldn't load your family and friends") {
    super(message);
    this.name = 'ConnectionsUnavailableError';
  }
}

let favourites = null;
const listeners = new Set();

function notify() {
  const snapshot = favourites ? [...favourites] : favourites;
  listeners.forEach((listener) => listener(snapshot));
}

export async function getConnections(accessToken) {
  let data;
  try {
    data = await authFetch('/home/connections', accessToken);
  } catch {
    throw new ConnectionsUnavailableError();
  }
  if (
    !data ||
    typeof data.self !== 'string' ||
    !Array.isArray(data.family) ||
    !Array.isArray(data.friends)
  ) {
    throw new ConnectionsUnavailableError();
  }
  // 048 T026: people who shared with the reader before the connection ended. Absent, or not a
  // list, is nobody -- never a reason to fail the read.
  const past = Array.isArray(data.past) ? data.past.filter((id) => typeof id === 'string' && id !== '') : [];
  return { self: data.self, family: data.family, friends: data.friends, past };
}

export async function getFavourites(accessToken) {
  if (favourites) return [...favourites];
  const data = await authFetch('/favourites', accessToken);
  if (!data || !Array.isArray(data.favouriteUserIds)) {
    throw new Error('Favourites response was not a list');
  }
  favourites = [...data.favouriteUserIds];
  return [...favourites];
}

export function subscribeFavourites(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** PUT (star) or DELETE (unstar). The cache changes, and subscribers hear, only on 204. */
export async function setFavourite(userId, starred, accessToken) {
  await authFetch(`/favourites/${encodeURIComponent(userId)}`, accessToken, {
    method: starred ? 'PUT' : 'DELETE',
  });
  // An unknown cache stays unknown: one starred person does not make the list known.
  if (favourites) {
    favourites = starred
      ? favourites.includes(userId) ? favourites : [...favourites, userId]
      : favourites.filter((id) => id !== userId);
  }
  notify();
}

export function clearHomeCaches() {
  favourites = null;
}
