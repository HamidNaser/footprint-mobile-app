/**
 * Audience Service (058 T006)
 *
 * Reads the person's groups (Users service) and asks the Hub who a group means right now,
 * and (T010) reads their accepted friends and family for Specific people,
 * so the save sheet can save a memory for exactly those people (FR-002, FR-005).
 * (065) `previewFamily` asks who Close family and All family would reach right now.
 * Both services sit behind the same base URL. A failure or a malformed answer throws --
 * never an empty list. A group that means nobody throws `code: 'nobody_in_group'`.
 */

import { API_CONFIG } from '../config/api.config';
import { getFamilyLinks } from './ProfileService';
import { familyRelationshipName } from '../components/requests/requestsWording';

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

/** One group of a Users answer as `{ id, name, memberIds, memberCount, picture, members }`; a bad shape throws. */
function adaptGroup(g) {
  if (!g || typeof g.id !== 'string' || !g.id || typeof g.name !== 'string') throw malformed();
  if (!Array.isArray(g.members)) throw malformed();
  const members = g.members.map((m) => {
    if (!m || typeof m.id !== 'string' || !m.id) throw malformed();
    return { id: m.id, avatarUrl: typeof m.avatarUrl === 'string' && m.avatarUrl ? m.avatarUrl : null };
  });
  const memberIds = members.map((m) => m.id);
  const memberCount = Number.isInteger(g.memberCount) ? g.memberCount : memberIds.length;
  // (075) `picture` is a key (text) or null; `members` keep each person's photo (null = initials).
  const picture = typeof g.picture === 'string' && g.picture ? g.picture : null;
  return { id: g.id, name: g.name, memberIds, memberCount, picture, members };
}

/** The person's groups: `[{ id, name, memberIds, memberCount, picture, members: [{ id, avatarUrl }] }]`. An empty list means "no groups". */
export async function listGroups(accessToken) {
  const data = await request(`${BASE}/users/me/groups`, accessToken);
  if (!data || !Array.isArray(data.groups)) throw malformed();
  return data.groups.map(adaptGroup);
}

const GROUPS = `${BASE}/users/me/groups`;

/** (071) Makes a group. Throws with the server's message (e.g. a refused name). Returns the group. */
export async function createGroup(name, memberIds, accessToken, picture) {
  const data = await request(GROUPS, accessToken, {
    method: 'POST',
    // (075) `picture` is sent only when one is chosen; a new group otherwise starts on initials.
    body: JSON.stringify({ name, memberUserIds: memberIds, ...(picture ? { picture } : {}) }),
  });
  return adaptGroup(data);
}

/**
 * (071) Renames a group; returns the group. (075) `picture` rides in the same PATCH, so name and
 * picture are written together: missing = unchanged, '' = back to initials, a key = that picture.
 */
export async function renameGroup(groupId, name, accessToken, picture) {
  const data = await request(`${GROUPS}/${encodeURIComponent(groupId)}`, accessToken, {
    method: 'PATCH',
    body: JSON.stringify(picture === undefined ? { name } : { name, picture }),
  });
  return adaptGroup(data);
}

/** (071) Adds people to a group; returns the group. */
export async function addGroupMembers(groupId, userIds, accessToken) {
  const data = await request(`${GROUPS}/${encodeURIComponent(groupId)}/members`, accessToken, {
    method: 'POST',
    body: JSON.stringify({ memberUserIds: userIds }),
  });
  return adaptGroup(data);
}

/** (071) Removes one person from a group; returns the group. */
export async function removeGroupMember(groupId, userId, accessToken) {
  const data = await request(
    `${GROUPS}/${encodeURIComponent(groupId)}/members/${encodeURIComponent(userId)}`,
    accessToken,
    { method: 'DELETE' },
  );
  return adaptGroup(data);
}

/** (071) Deletes a group. The server answers with nothing; a failure throws. */
export async function deleteGroup(groupId, accessToken) {
  await request(`${GROUPS}/${encodeURIComponent(groupId)}`, accessToken, { method: 'DELETE' });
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

/** One `{ userId, displayName? }` per person of a preview answer; a bad shape throws. A missing name stays missing. */
function previewPeople(data) {
  if (!data || !Array.isArray(data.people)) throw malformed();
  return data.people.map((p) => {
    if (!p || typeof p.userId !== 'string' || !p.userId) throw malformed();
    return typeof p.displayName === 'string' && p.displayName.trim()
      ? { userId: p.userId, displayName: p.displayName }
      : { userId: p.userId };
  });
}

/** The preview of one audience kind: `POST /journals/audience/preview`. */
async function previewKind(kind, accessToken) {
  const data = await request(`${BASE}/journals/audience/preview`, accessToken, {
    method: 'POST',
    body: JSON.stringify({ selections: [{ kind }] }),
  });
  return previewPeople(data);
}

/**
 * (065) Who the two family choices would reach for this person right now, so the save sheet can
 * show them before anything is saved (FR-007) and refuse a choice that reaches nobody (FR-012).
 *
 * Returns `{ close, all, notSet }`: `close` is Close family's people, `all` is All family's, each
 * `{ userId, displayName? }` (a name the Hub did not give stays absent, never invented), and
 * `notSet` is the confirmed family links with relationship Other and no custom label, as
 * `{ userId, name }` -- the people Close family leaves out because no relationship is set (FR-011),
 * never anyone the Close family preview includes; `null` when the links could not be read.
 * An empty `close` or `all` is a real answer (nobody). All three reads must succeed: any failure
 * throws, never a partial answer (sharing fails closed). Never cached.
 */
export async function previewFamily(accessToken) {
  // The links only name who is left out; if they cannot be read the two previews still stand and
  // the left-out list is unknown (`null`), never guessed.
  const linksRead = getFamilyLinks(accessToken, 'Accepted').catch(() => null);
  const [close, all, linksData] = await Promise.all([
    previewKind('immediate_family', accessToken),
    previewKind('family', accessToken),
    linksRead,
  ]);
  if (!linksData || !Array.isArray(linksData.links)) return { close, all, notSet: null };
  const inClose = new Set(close.map((p) => p.userId));
  const seen = new Set();
  const notSet = [];
  for (const link of linksData.links) {
    const person = link?.relatedUser;
    // The Users API sends relationship as a number (Other is 16); read it as the enum name.
    if (familyRelationshipName(link?.relationship) !== 'Other' || link?.customLabel) continue;
    if (!person || typeof person.id !== 'string' || !person.id || seen.has(person.id)) continue;
    seen.add(person.id);
    // The Hub matches a link from either side: someone Close family reaches is never "left out".
    if (inClose.has(person.id)) continue;
    notSet.push({ userId: person.id, name: personName(person) });
  }
  return { close, all, notSet };
}

/** The preview selections each of the sheet's words means (Only me means nobody: no selections). */
const WORD_SELECTIONS = {
  private: [],
  immediate_family: [{ kind: 'immediate_family' }],
  family: [{ kind: 'family' }],
  friends: [{ kind: 'friends' }],
  family_friends: [{ kind: 'family' }, { kind: 'friends' }],
};

/**
 * (071) The user ids a word means right now, one `audience/preview` call: Close family is
 * `immediate_family`, All family `family`, Family & Friends the family and friends selections
 * together. Each person once. Only me means nobody and needs no call. An empty list is a real
 * answer. Used to estimate who would lose a memory saved with a word (research R2); any failure
 * or malformed answer throws, never a partial list (sharing fails closed).
 */
export async function wordPeople(choice, accessToken) {
  const selections = WORD_SELECTIONS[choice];
  if (!selections) throw fail(`Unknown audience choice: ${choice}`, 'unknown_choice');
  if (selections.length === 0) return [];
  const data = await request(`${BASE}/journals/audience/preview`, accessToken, {
    method: 'POST',
    body: JSON.stringify({ selections }),
  });
  return [...new Set(previewPeople(data).map((p) => p.userId))];
}
