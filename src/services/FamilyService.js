/**
 * Family Service
 *
 * Fetches the current user's family tree from the Footprint Hub API and adapts
 * the flat backend member list into the shapes the Family screen expects:
 *   - branch (BranchView)  { branches: [...] }  (the owner's line: one card per generation up)
 *   - list   (ListView)    { families: [...] }  (all units)
 *
 * Mirrors the web app's familyService transform so web and mobile show the same tree.
 */

import { API_CONFIG } from '../config/api.config';

const FAMILY_ENDPOINT = `${API_CONFIG.HUB_BASE_URL}${API_CONFIG.API_VERSION}/family`;

/**
 * Normalize a backend FamilyMemberResponse into the flat member shape.
 */
export function adaptMember(m) {
  return {
    id: m.id,
    name: m.name,
    birthYear: m.birthYear ?? null,
    // Omitted by the Hub when stored as 0 (living or unknown) -- absent reads as null,
    // same as every other field here (hub-family-of.md).
    deathYear: m.deathYear ?? null,
    avatar: m.avatarUrl ?? null,
    gender: m.gender ?? null,
    spouseId: m.spouseId ?? null,
    parentIds: Array.isArray(m.parentIds) ? m.parentIds : [],
    isMe: m.isOwner === true,
    // The user account this tree node is linked to (null if unclaimed). Used to
    // open that person's live journal from the Family screen.
    linkedUserId: m.linkedUserId ?? null,
    location: m.location?.name ?? null,
    lat: m.location?.lat ?? null,
    lng: m.location?.lng ?? null,
  };
}

function childrenOf(members, parentIds) {
  const idSet = new Set(parentIds.filter(Boolean));
  return members
    .filter((m) => (m.parentIds || []).some((p) => idSet.has(p)))
    .map((c) => ({ id: c.id, name: c.name, avatar: c.avatar, linkedUserId: c.linkedUserId ?? null }));
}

/**
 * Build "family units" from the flat list: a couple (male first) or a single
 * person. Each member is processed once.
 */
function buildUnits(members) {
  const byId = new Map(members.map((m) => [m.id, m]));
  const seen = new Set();
  const units = [];

  for (const member of members) {
    if (seen.has(member.id)) continue;
    seen.add(member.id);

    const spouse = member.spouseId ? byId.get(member.spouseId) : null;
    if (spouse) {
      seen.add(spouse.id);
      const head = member.gender === 'male' ? member : spouse;
      const partner = member.gender === 'male' ? spouse : member;
      units.push({ head, spouse: partner });
    } else {
      units.push({ head: member, spouse: null });
    }
  }
  return units;
}

function orderUnits(units) {
  return [...units].sort((a, b) => {
    if (a.head.isMe !== b.head.isMe) return a.head.isMe ? -1 : 1;
    return (b.head.birthYear ?? 0) - (a.head.birthYear ?? 0);
  });
}

/**
 * Convert the flat normalized member list into BranchView's shape: the owner's direct line.
 * Owner first, then father (else mother) up, one card per person on the chain, each with its spouse and children.
 */
export function toBranchData(members) {
  const owner = (members || []).find((m) => m.isMe);
  if (!owner) return { branches: [] };

  const spouseOf = (p) =>
    (p.spouseId && members.find((m) => m.id === p.spouseId)) ||
    members.find((m) => m.spouseId === p.id) ||
    null;

  const byId = new Map(members.map((m) => [m.id, m]));

  // Father, else mother, else the first parent that resolves to a member.
  const nextUp = (p) => {
    const parents = (p.parentIds || []).map((id) => byId.get(id)).filter(Boolean);
    return (
      parents.find((x) => x.gender === 'male') ||
      parents.find((x) => x.gender === 'female') ||
      parents[0] ||
      null
    );
  };

  const chain = [];
  const seen = new Set();
  for (let p = owner; p && !seen.has(p.id); p = nextUp(p)) {
    seen.add(p.id);
    chain.push(p);
  }

  // Everyone with a card is already shown; each spouse or child kept joins them, so no
  // person is listed twice across the tab (FR-006).
  const listed = new Set(chain.map((p) => p.id));

  const branches = chain.map((p, i) => {
    const rawSpouse = spouseOf(p);
    const spouse = rawSpouse && !listed.has(rawSpouse.id) ? rawSpouse : null;
    if (spouse) listed.add(spouse.id);
    const children = childrenOf(members, [p.id, spouse?.id]).filter((c) => !listed.has(c.id));
    children.forEach((c) => listed.add(c.id));
    const next = chain[i + 1];
    return {
      id: p.id,
      name: p.name,
      birthYear: p.birthYear,
      avatar: p.avatar,
      linkedUserId: p.linkedUserId ?? null,
      ...(i === 0 ? { isMe: true } : {}),
      spouse: spouse
        ? { id: spouse.id, name: spouse.name, avatar: spouse.avatar, linkedUserId: spouse.linkedUserId ?? null, gender: spouse.gender ?? null }
        : null,
      children,
      linksDown: !!next && (p.parentIds || []).includes(next.id),
    };
  });
  return { branches };
}

/**
 * Convert the flat normalized member list into ListView's shape.
 * All units are listed (couples, singles, childless).
 */
export function toListData(members) {
  const units = orderUnits(buildUnits(members));
  const families = units.map((u) => ({
    id: u.head.id,
    name: u.head.name,
    role: u.spouse ? 'Husband' : '',
    avatar: u.head.avatar,
    linkedUserId: u.head.linkedUserId ?? null,
    ...(u.head.isMe ? { isMe: true } : {}),
    spouse: u.spouse
      ? { id: u.spouse.id, name: u.spouse.name, role: 'wife', avatar: u.spouse.avatar, linkedUserId: u.spouse.linkedUserId ?? null }
      : null,
    children: childrenOf(members, [u.head.id, u.spouse?.id]),
  }));

  return { families };
}

/**
 * Fetch the current user's family tree from the Hub API.
 * @param {string} accessToken - Bearer token from AuthContext.
 * @returns {Promise<{ members, branch, list }>}
 */
/**
 * Every individual, flat, one row each.
 *
 * The branch and list views both group people into households, so selecting anybody there
 * opens their whole family. This is the way to one person on their own.
 *
 * Ordered oldest first, so a family reads down the generations rather than in whatever
 * order the backend happened to return. Members with no recorded birth year sort last,
 * because a guess about where they belong is worse than the end of the list.
 *
 * Ported from `foot-print-web/src/services/familyService.js`. No new request: the members
 * array this flattens is the one `/api/v1/family` already returns and the other two views
 * are already built from.
 *
 * @param {Array} members - adapted members
 * @returns {{people: Array}}
 */
export function toMembersData(members) {
  const people = [...(members || [])]
    .sort((a, b) => (a.birthYear ?? Infinity) - (b.birthYear ?? Infinity))
    .map((m) => ({
      id: m.id,
      name: m.name,
      birthYear: m.birthYear,
      avatar: m.avatar,
      location: m.location ?? null,
      lat: m.lat ?? null,
      lng: m.lng ?? null,
      linkedUserId: m.linkedUserId ?? null,
      ...(m.isMe ? { isMe: true } : {}),
    }));

  return { people };
}

export async function getFamilyTree(accessToken) {
  const headers = { 'Content-Type': 'application/json' };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  const response = await fetch(FAMILY_ENDPOINT, { headers });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.message || `Failed to load family (${response.status})`);
  }

  const data = await response.json();
  const members = (data.members || []).map(adaptMember);

  return {
    members,
    branch: toBranchData(members),
    list: toListData(members),
    people: toMembersData(members),
  };
}

function authHeaders(accessToken) {
  const headers = { 'Content-Type': 'application/json' };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  return headers;
}

/**
 * What the menu may offer for another account (`family/access/{userId}`): advisory, the real
 * requests (`getFamilyOf`, the profile fetch) enforce again. Fails closed (FR-024): 404 is
 * "no such user" and every other non-ok response or a thrown fetch (offline, timeout) is
 * `cannotCheck`, distinguishable from both `ok` and `notFound` so a client never renders a
 * guessed answer as a real one.
 *
 * @param {string} accessToken
 * @param {string} userId - the account id whose family/profile the menu is about.
 * @returns {Promise<{status:'ok', canOpenFamily:boolean, canViewProfile:boolean, familyReason:string|null}
 *   | {status:'notFound'} | {status:'cannotCheck'}>}
 */
export async function getFamilyAccess(accessToken, userId) {
  try {
    const response = await fetch(`${FAMILY_ENDPOINT}/access/${encodeURIComponent(userId)}`, {
      headers: authHeaders(accessToken),
    });

    if (response.status === 404) return { status: 'notFound' };
    if (!response.ok) return { status: 'cannotCheck' };

    const data = await response.json().catch(() => ({}));
    return {
      status: 'ok',
      canOpenFamily: data.canOpenFamily,
      canViewProfile: data.canViewProfile,
      // The Hub omits a null familyReason; absent reads as null, never missing.
      familyReason: data.familyReason ?? null,
    };
  } catch {
    return { status: 'cannotCheck' };
  }
}

/**
 * `{userId}`'s own family tree, as they recorded it (`family/of/{userId}`) -- read live, used
 * by "Show *Name*'s family" (FR-007: nothing copied into the viewer's tree, nothing cached on
 * the phone). Fails closed (FR-024): 403 is "not admitted" (`private`), distinguishable from
 * `notFound` and from `cannotCheck` (503, any other status, or a thrown fetch), so a client
 * never shows a partial family.
 *
 * `branch`/`list`/`people` are built from today's `toBranchData`/`toListData`/`toMembersData`
 * (owner-of-the-caller's-own-tree shape); a later task extends those functions to centre on
 * `{userId}` instead -- this function only wires the three raw server fields and the member
 * list through correctly.
 *
 * @param {string} accessToken
 * @param {string} userId
 * @returns {Promise<{status:'ok', ownerUserId:string|null, ownerName:string|null,
 *   sharedAs:string|null, members:Array, branch:object, list:object, people:object}
 *   | {status:'private'} | {status:'notFound'} | {status:'cannotCheck'}>}
 */
export async function getFamilyOf(accessToken, userId) {
  try {
    const response = await fetch(`${FAMILY_ENDPOINT}/of/${encodeURIComponent(userId)}`, {
      headers: authHeaders(accessToken),
    });

    if (response.status === 403) return { status: 'private' };
    if (response.status === 404) return { status: 'notFound' };
    if (!response.ok) return { status: 'cannotCheck' };

    const data = await response.json().catch(() => ({}));
    const members = (data.members || []).map(adaptMember);

    return {
      status: 'ok',
      ownerUserId: data.ownerUserId ?? null,
      ownerName: data.ownerName ?? null,
      sharedAs: data.sharedAs ?? null,
      members,
      branch: toBranchData(members),
      list: toListData(members),
      people: toMembersData(members),
    };
  } catch {
    return { status: 'cannotCheck' };
  }
}
