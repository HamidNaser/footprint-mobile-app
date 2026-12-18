/**
 * Audience Service (058 T006)
 *
 * Reads the person's groups (Users service) and asks the Hub who a group means right now,
 * and (T010) reads their accepted friends and family for Specific people,
 * so the save sheet can save a memory for exactly those people (FR-002, FR-005).
 * Both services sit behind the same base URL. A failure or a malformed answer throws --
 * never an empty list. A group that means nobody throws `code: 'nobody_in_group'`.
 */

import { API_CONFIG } from '../config/api.config';

const BASE = `${API_CONFIG.HUB_BASE_URL}${API_CONFIG.API_VERSION}`;

const fail = (message, code, status) => {
  const err = new Error(message);
  err.code = code;
  if (status !== undefined) err.status = status;
  return err;
};

async function request(url, accessToken, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw fail(data?.message || `Request failed (${response.status})`, data?.code ?? null, response.status);
  }
  return data;
}

const malformed = () => fail('Unexpected answer from the server', 'malformed_response');

/** The person's groups: `[{ id, name, memberCount }]`. An empty list means "no groups". */
export async function listGroups(accessToken) {
  const data = await request(`${BASE}/users/me/groups`, accessToken);
  if (!data || !Array.isArray(data.groups)) throw malformed();
  return data.groups.map((g) => {
    if (!g || typeof g.id !== 'string' || !g.id || typeof g.name !== 'string') throw malformed();
    const memberCount = Number.isInteger(g.memberCount)
      ? g.memberCount
      : Array.isArray(g.members) ? g.members.length : null;
    if (memberCount === null) throw malformed();
    return { id: g.id, name: g.name, memberCount };
  });
}

/** The user ids a group means right now. Never empty: nobody throws `nobody_in_group`. */
export async function groupPeople(groupId, accessToken) {
  if (!groupId) throw fail('A group is required', 'group_required');
  const data = await request(`${BASE}/journals/audience/preview`, accessToken, {
    method: 'POST',
    body: JSON.stringify({ selections: [{ kind: 'group', groupId }] }),
  });
  if (!data || !Array.isArray(data.people)) throw malformed();
  const ids = data.people.map((p) => {
    if (!p || typeof p.userId !== 'string' || !p.userId) throw malformed();
    return p.userId;
  });
  if (ids.length === 0) throw fail('This group has nobody in it right now', 'nobody_in_group');
  return ids;
}

/** "First Last", or the person's visible id when they have no name, as the Friends screen shows them. */
function personName(person) {
  const full = [person.firstName, person.lastName].filter(Boolean).join(' ').trim();
  return full || person.visibleId || 'Unknown';
}

/** The links of one accepted-links answer, each as `{ userId, name }`; a bad shape throws. */
function linkedPeople(data, side) {
  if (!data || !Array.isArray(data.links)) throw malformed();
  return data.links.map((link) => {
    const person = link?.[side];
    if (!person || typeof person.id !== 'string' || !person.id) throw malformed();
    return { userId: person.id, name: personName(person) };
  });
}

/**
 * (058 T010) The person's accepted friends and family, `[{ userId, name }]`, each person once
 * (someone who is both appears once), sorted by name -- the list Specific people offers.
 * Read as the website's `connectionsService.getConnections` does (research R3). Both reads must
 * succeed: either failing throws, never a list narrowed to one side (FR-005). An empty list is
 * a real answer: nobody to pick yet. Never cached.
 */
export async function connections(accessToken) {
  const [friendsData, familyData] = await Promise.all([
    request(`${BASE}/users/me/friends?status=Accepted`, accessToken),
    request(`${BASE}/users/me/family?status=Accepted`, accessToken),
  ]);
  const people = new Map();
  for (const p of [...linkedPeople(friendsData, 'friend'), ...linkedPeople(familyData, 'relatedUser')]) {
    people.set(p.userId, p); // family second, so its name wins, as on the website
  }
  return [...people.values()].sort((a, b) => a.name.localeCompare(b.name));
}
