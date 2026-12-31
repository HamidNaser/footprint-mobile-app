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
import { getFamilyLinks } from './ProfileService';
import { notifyFamilyChanged } from './familyChanged';
import { proposedWordOf, familyRelationshipName } from '../components/requests/requestsWording';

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
    // 072 T015: who typed the box (the viewer's own boxes may be edited; nobody else's).
    ownerId: m.ownerId ?? null,
    avatar: m.avatarUrl ?? null,
    gender: m.gender ?? null,
    spouseId: m.spouseId ?? null,
    parentIds: Array.isArray(m.parentIds) ? m.parentIds : [],
    isMe: m.isOwner === true,
    // The user account this tree node is linked to (null if unclaimed). Used to
    // open that person's live journal from the Family screen.
    linkedUserId: m.linkedUserId ?? null,
    // 072: the one family. All additive; an older answer reads as the safe values.
    hasAccount: m.hasAccount === true,
    addedByHand: m.addedByHand === true,
    addedByName: m.addedByName ?? null,
    hasDied: m.hasDied === true || (m.deathYear ?? 0) > 0,
    // `false` only when the server says so: no placeable connection (never drawn).
    connectionKnown: m.connectionKnown !== false,
    probable: m.probable ?? null,
    joinedFrom: Array.isArray(m.joinedFrom) ? m.joinedFrom : null,
    // A person reached by a word and no line: the row (relative to the root) and the word.
    generation: typeof m.generation === 'number' ? m.generation : null,
    relationWord: m.relationWord ?? null,
    location: m.location?.name ?? null,
    lat: m.location?.lat ?? null,
    lng: m.location?.lng ?? null,
  };
}

/**
 * 072: the members that belong in a drawing, each once. Someone with no placeable connection
 * (`connectionKnown === false`) is left out; they are listed apart (`unplacedOf`).
 */
function placedOf(members, { withProbable = false } = {}) {
  const seen = new Set();
  return (members || []).filter((m) => {
    // 072 FR-006: a "probably" is a question, never a family member: only the branch's question box shows it.
    if (m.connectionKnown === false || seen.has(m.id) || (m.probable && !withProbable)) return false;
    seen.add(m.id);
    return true;
  });
}

/** 072: the people the answer could not place ("Family, connection not known yet"). */
export function unplacedOf(members) {
  return (members || []).filter((m) => m.connectionKnown === false);
}

function childrenOf(members, parentIds) {
  const idSet = new Set(parentIds.filter(Boolean));
  return members
    .filter((m) => (m.parentIds || []).some((p) => idSet.has(p)))
    .map((c) => ({ id: c.id, name: c.name, avatar: c.avatar, linkedUserId: c.linkedUserId ?? null }));
}

/** 072 T009: what a box says about itself beyond the name: years, "Added by hand, no account". Only set when true. */
function boxFacts(m) {
  return {
    ...joinFact(m),
    ...(m.deathYear ? { deathYear: m.deathYear } : {}),
    ...(m.hasDied ? { hasDied: true } : {}),
    ...(m.addedByHand ? { addedByHand: true, hasAccount: false, birthYear: m.birthYear ?? null, ownerId: m.ownerId ?? null, addedByName: m.addedByName ?? null } : {}),
  };
}

/** 072 T024: the boxes this one was joined from, so the person's menu can find its join. Only set when there are some. */
function joinFact(m) {
  return Array.isArray(m?.joinedFrom) && m.joinedFrom.length > 0 ? { joinedFrom: m.joinedFrom } : {};
}

/** The facts a list or members row carries: the hand-added ones only when true, and the join, if any. */
function rowFacts(m) {
  return { ...(m?.addedByHand ? boxFacts(m) : {}), ...joinFact(m) };
}

/** 072 T009: "Omar, Sami, Lina" -- a sibling's own spouse and children, for the caption on someone else's branch. */
function withNamesOf(list, p) {
  const spouse = (p.spouseId && list.find((m) => m.id === p.spouseId)) || list.find((m) => m.spouseId === p.id) || null;
  const kids = childrenOf(list, [p.id, spouse?.id]);
  return [spouse?.name, ...kids.map((k) => k.name)]
    .filter(Boolean).map((n) => String(n).trim().split(/\s+/)[0]).join(', ');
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
 * Whether `m` is the person the view should mark "me": in the caller's own tree that is
 * whoever the Hub flagged as the owner (today's behaviour, unchanged); in someone else's
 * tree it is whoever's account is the one asking to look, found by `linkedUserId` rather
 * than by the Hub's `isOwner` flag (which there belongs to the tree's *owner*, not the
 * viewer).
 *
 * `signedInUserId == null` (omitted, or explicitly `null`/`undefined` during a transient
 * unauthenticated/loading state) never matches anybody -- without the guard, every member
 * with no account of their own (`linkedUserId: null`, e.g. Ibrahim, Rana) would compare
 * `null === null` and all come back "me" at once.
 */
function isMeFor(m, { signedInUserId, ownTree }) {
  return ownTree ? m.isMe : signedInUserId != null && m.linkedUserId === signedInUserId;
}

/**
 * Convert the flat normalized member list into BranchView's shape: the tree owner's direct
 * line. The chain always starts at the person the Hub flagged `isOwner` (today, that is
 * also the caller; `adaptMember` carries it through as `isMe`) -- father (else mother) up,
 * one card per person on the chain, each with its spouse and children.
 *
 * `opts.ownTree` (default `true`) controls only which person each card's `isMe` marks: the
 * chain itself, and who heads each card, is always the tree owner's -- re-centring on
 * someone else's tree never changes whose line is drawn, only who within it is "me".
 *
 * @param {Array} members - adapted members
 * @param {{signedInUserId?: string, ownTree?: boolean}} [opts] - omit entirely for today's
 *   own-tree behaviour, byte-for-byte.
 */
export function toBranchData(members, { signedInUserId, ownTree = true } = {}) {
  const list = placedOf(members);
  const questions = placedOf(members, { withProbable: true }); // the questions, and the word-placed people, in answer order
  const owner = list.find((m) => m.isMe);
  if (!owner) return { branches: [] };

  const isMe = (m) => isMeFor(m, { signedInUserId, ownTree });

  const spouseOf = (p) =>
    (p.spouseId && list.find((m) => m.id === p.spouseId)) ||
    list.find((m) => m.spouseId === p.id) ||
    null;

  const byId = new Map(list.map((m) => [m.id, m]));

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
    const children = childrenOf(list, [p.id, spouse?.id]).filter((c) => !listed.has(c.id));
    children.forEach((c) => listed.add(c.id));
    const next = chain[i + 1];
    return {
      id: p.id,
      name: p.name,
      birthYear: p.birthYear,
      avatar: p.avatar,
      linkedUserId: p.linkedUserId ?? null,
      ...boxFacts(p),
      ...(isMe(p) ? { isMe: true } : {}),
      spouse: spouse
        ? {
            id: spouse.id,
            name: spouse.name,
            avatar: spouse.avatar,
            linkedUserId: spouse.linkedUserId ?? null,
            gender: spouse.gender ?? null,
            ...boxFacts(spouse),
            ...(isMe(spouse) ? { isMe: true } : {}),
          }
        : null,
      children: children.map((c) => {
        const full = byId.get(c.id);
        const withNames = ownTree ? '' : withNamesOf(list, full);
        return {
          ...c,
          ...boxFacts(full),
          ...(withNames ? { with: withNames } : {}),
          ...(isMe(c) ? { isMe: true } : {}),
        };
      }),
      linksDown: !!next && (p.parentIds || []).includes(next.id),
    };
  });
  // 072 T021: people placed by a word and a row, with no line to anyone (a "probably" question, or a
  // word already ticked). Never a fact before a tick: `probable` stays on them until answered.
  // Everybody placed and not drawn above is here, with a word or without (a hand-added sibling with no shared
  // parents), so nobody the web draws is missing from the tab.
  const byWord = questions.filter((m) => m.probable || (!listed.has(m.id) && !m.isMe))
    .sort((a, b) => (a.generation ?? 0) - (b.generation ?? 0))
    .map((m) => ({
      id: m.id,
      name: m.name,
      birthYear: m.birthYear,
      avatar: m.avatar,
      linkedUserId: m.linkedUserId ?? null,
      generation: m.generation ?? null,
      relationWord: m.relationWord ?? null,
      probable: m.probable ?? null,
      ...boxFacts(m),
      ...(isMe(m) ? { isMe: true } : {}),
    }));
  return byWord.length > 0 ? { branches, byWord } : { branches };
}

/**
 * Convert the flat normalized member list into ListView's shape.
 * All units are listed (couples, singles, childless), the tree owner's unit always first --
 * that ordering (in `orderUnits`) is keyed on the Hub's own `isOwner` flag and never
 * changes with `opts`; only each person's own `isMe` marker does (see `toBranchData`).
 *
 * @param {Array} members - adapted members
 * @param {{signedInUserId?: string, ownTree?: boolean}} [opts] - omit entirely for today's
 *   own-tree behaviour, byte-for-byte.
 */
export function toListData(members, { signedInUserId, ownTree = true } = {}) {
  const list = placedOf(members);
  const isMe = (m) => isMeFor(m, { signedInUserId, ownTree });
  const units = orderUnits(buildUnits(list));
  const families = units.map((u) => ({
    id: u.head.id,
    name: u.head.name,
    role: u.spouse ? 'Husband' : '',
    avatar: u.head.avatar,
    linkedUserId: u.head.linkedUserId ?? null,
    ...rowFacts(u.head),
    ...(isMe(u.head) ? { isMe: true } : {}),
    spouse: u.spouse
      ? {
          id: u.spouse.id,
          name: u.spouse.name,
          role: 'wife',
          avatar: u.spouse.avatar,
          linkedUserId: u.spouse.linkedUserId ?? null,
          ...rowFacts(u.spouse),
          ...(isMe(u.spouse) ? { isMe: true } : {}),
        }
      : null,
    children: childrenOf(list, [u.head.id, u.spouse?.id]).map((c) => {
      const full = list.find((m) => m.id === c.id);
      const withFacts = { ...c, ...rowFacts(full) };
      return isMe(c) ? { ...withFacts, isMe: true } : withFacts;
    }),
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
 * @param {{signedInUserId?: string, ownTree?: boolean}} [opts] - omit entirely for today's
 *   own-tree behaviour, byte-for-byte.
 * @returns {{people: Array}}
 */
export function toMembersData(members, { signedInUserId, ownTree = true } = {}) {
  const isMe = (m) => isMeFor(m, { signedInUserId, ownTree });
  const people = [...placedOf(members)]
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
      ...rowFacts(m),
      // 072: a word and a row, no line (only when true, so older shapes are unchanged).
      ...(m.relationWord ? { generation: m.generation ?? null, relationWord: m.relationWord } : {}),
      ...(isMe(m) ? { isMe: true } : {}),
    }));

  return { people };
}

export async function getFamilyTree(accessToken) {
  const headers = { 'Content-Type': 'application/json' };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  const response = await fetch(FAMILY_ENDPOINT, { headers });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const error = new Error(data.message || `Failed to load family (${response.status})`);
    error.status = response.status;
    error.code = data.code ?? null; // 048: 503 relationships_unavailable must reach the hook
    throw error;
  }

  const data = await response.json();
  const members = (data.members || []).map(adaptMember);

  return {
    members,
    unplaced: unplacedOf(members),
    truncated: data.truncated === true,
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
 * `branch`/`list`/`people` are built from `toBranchData`/`toListData`/`toMembersData` re-centred
 * on `{userId}`'s tree (`ownTree: false`): the chain and every card still head on the tree
 * owner, as that person recorded it, and `isMe` marks `signedInUserId` by `linkedUserId` rather
 * than by the Hub's `isOwner` flag, which here belongs to the tree owner, not the caller
 * (FR-008). Pass `signedInUserId` from the caller's own account (e.g. `AuthContext`'s `user.id`)
 * -- omitted, nobody is marked `isMe` rather than guessing who is asking.
 *
 * @param {string} accessToken
 * @param {string} userId
 * @param {string} [signedInUserId] - the caller's own account id, for `isMe`.
 * @returns {Promise<{status:'ok', ownerUserId:string|null, ownerName:string|null,
 *   sharedAs:string|null, members:Array, branch:object, list:object, people:object}
 *   | {status:'private'} | {status:'notFound'} | {status:'cannotCheck'}>}
 */
export async function getFamilyOf(accessToken, userId, signedInUserId) {
  try {
    const response = await fetch(`${FAMILY_ENDPOINT}/of/${encodeURIComponent(userId)}`, {
      headers: authHeaders(accessToken),
    });

    if (response.status === 403) return { status: 'private' };
    if (response.status === 404) return { status: 'notFound' };
    if (!response.ok) return { status: 'cannotCheck' };

    const data = await response.json().catch(() => ({}));
    const members = (data.members || []).map(adaptMember);
    const opts = { signedInUserId, ownTree: false };

    return {
      status: 'ok',
      ownerUserId: data.ownerUserId ?? null,
      ownerName: data.ownerName ?? null,
      sharedAs: data.sharedAs ?? null,
      members,
      unplaced: unplacedOf(members),
      truncated: data.truncated === true,
      branch: toBranchData(members, opts),
      list: toListData(members, opts),
      people: toMembersData(members, opts),
    };
  } catch {
    return { status: 'cannotCheck' };
  }
}

/** Confirmed link types that make someone close family (065, FR-002). Everything else is other family. */
const CLOSE_RELATIONSHIPS = new Set(['Parent', 'Child', 'Spouse', 'Sibling', 'HalfSibling']);

const personName = (person) =>
  [person?.firstName, person?.lastName].filter(Boolean).join(' ').trim() || person?.visibleId || 'Unknown';

/**
 * 065: one row per person for the Everyone view, from the Hub tree members (`adaptMember` shape)
 * and the viewer's confirmed family links (`GET users/me/family?status=Accepted`), matched by
 * account. Pure; reads nothing and writes no tree box (FR-006).
 *
 * Row: `{ key, name, avatar, relationship, notSet, group: 'close'|'other', note, count, canSetRelationship,
 * userId, boxId, linkId }`. `relationship` is the viewer's own word (the custom label for Other) or
 * null; `notSet` is true for Other with no label. `count` is null here, filled in by a later task.
 * The viewer's own box is left out; boxes sharing one account are one row (first box wins); a box with no
 * linked account stays a typed name keyed by its box id.
 *
 * @param {Array} members - tree members, as `adaptMember` returns them.
 * @param {Array} links - the `links` of the accepted family-links answer.
 * @returns {Array}
 */
export function mergeEveryone(members, links) {
  const linkByUser = new Map();
  for (const l of links || []) {
    const id = l?.relatedUser?.id;
    if (id && !linkByUser.has(id)) linkByUser.set(id, l);
  }

  const rows = [];
  const seen = new Set();

  const build = ({ key, box, link }) => {
    const hasLink = !!link;
    // The Users API sends the link's relationship as a number (Parent is 0); read it as the enum name.
    const linkName = hasLink ? familyRelationshipName(link.relationship) : null;
    const notSet = hasLink && linkName === 'Other' && !link.customLabel;
    const relationship = !hasLink || notSet ? null : (link.customLabel || linkName);
    const userId = box?.linkedUserId ?? link?.relatedUser?.id ?? null;
    let note = null;
    if (!box) note = 'not in the tree yet';
    else if (!userId) note = 'in your tree, no account';
    return {
      key,
      name: box ? box.name : personName(link.relatedUser),
      avatar: box ? (box.avatar ?? null) : (link.relatedUser.avatarUrl ?? null),
      relationship,
      notSet,
      group: hasLink && CLOSE_RELATIONSHIPS.has(linkName) ? 'close' : 'other',
      note,
      count: null,
      canSetRelationship: notSet,
      userId,
      boxId: box ? box.id : null,
      linkId: hasLink ? link.id : null,
      // The viewer's own proposal still waiting for the other person: it is what keeps "sent" showing after a reload.
      proposedWord: hasLink ? proposedWordOf(link) : null,
    };
  };

  for (const box of members || []) {
    if (box.isMe || box.probable) continue; // a question is not a person in the family (FR-006)
    const userId = box.linkedUserId ?? null;
    const key = userId || box.id;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(build({ key, box, link: userId ? linkByUser.get(userId) : null }));
  }
  for (const [userId, link] of linkByUser) {
    if (seen.has(userId)) continue;
    seen.add(userId);
    rows.push(build({ key: userId, box: null, link }));
  }
  return rows;
}

/**
 * 065: loads the tree and the accepted family links and merges them. Both must load: either
 * failing rejects, never a list narrowed to one side.
 *
 * @param {string} accessToken
 * @returns {Promise<Array>} see `mergeEveryone`.
 */
export async function getEveryone(accessToken) {
  const [tree, linksData] = await Promise.all([
    getFamilyTree(accessToken),
    getFamilyLinks(accessToken, 'Accepted'),
  ]);
  if (!linksData || !Array.isArray(linksData.links)) {
    throw new Error('Unexpected answer from the server');
  }
  return mergeEveryone(tree.members, linksData.links);
}

/** The most people one counts request may name (the Hub refuses more than 200). */
const COUNTS_CHUNK = 200;

/**
 * 065: how many memories of each person the viewer may see -- `POST /journals/counts-by-author`,
 * one request per 200 people, never one per person.
 *
 * Fails closed: if ANY chunk fails the whole call throws, so the caller shows no count rather than
 * a partial or invented one. An id the answer leaves out is simply absent from the result.
 *
 * @param {string} accessToken
 * @param {string[]} userIds - account ids (own family only).
 * @returns {Promise<Object<string, number>>} counts by account id.
 */
export async function getMemoryCounts(accessToken, userIds) {
  const unique = [...new Set((userIds || []).filter(Boolean))];
  const counts = {};
  for (let start = 0; start < unique.length; start += COUNTS_CHUNK) {
    const response = await fetch(`${API_CONFIG.HUB_BASE_URL}${API_CONFIG.API_VERSION}/journals/counts-by-author`, {
      method: 'POST',
      headers: authHeaders(accessToken),
      body: JSON.stringify({ userIds: unique.slice(start, start + COUNTS_CHUNK) }),
    });
    if (!response.ok) {
      const error = new Error(`Failed to load memory counts (${response.status})`);
      error.status = response.status;
      throw error;
    }
    const data = await response.json().catch(() => null);
    if (!data || typeof data.counts !== 'object' || data.counts === null) {
      throw new Error('Unexpected answer from the server');
    }
    Object.assign(counts, data.counts);
  }
  return counts;
}

/**
 * 072 T015: add a relative by hand (`POST family`, saved at once; nobody confirms). `fields` is
 * `{ name, birthYear?, hasDied?, deathYear?, relatedToId?, relationship? }`: both of the last two or neither
 * ("connection not known yet"). Resolves with the new member and tells the family tree to read again.
 * Rejects with `status` and, for a 400, `reason` (the server's own words); no `status` and `offline: true`
 * means the request never reached the server.
 */
export async function addRelative(accessToken, fields) {
  const body = { hasAccount: false };
  Object.entries(fields || {}).forEach(([k, v]) => { if (v !== undefined && v !== null) body[k] = v; });
  const data = await sendBox(accessToken, FAMILY_ENDPOINT, 'POST', body);
  notifyFamilyChanged();
  return data;
}

/** 072 T015: edit one's own hand-added box (`PATCH family/{id}`; the adder only). `fields`: name, birthYear, hasDied, deathYear. */
export async function updateRelative(accessToken, id, fields) {
  const data = await sendBox(accessToken, `${FAMILY_ENDPOINT}/${encodeURIComponent(id)}`, 'PATCH', fields);
  notifyFamilyChanged();
  return data;
}

async function sendBox(accessToken, url, method, body) {
  let response;
  try {
    response = await fetch(url, { method, headers: authHeaders(accessToken), ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  } catch (cause) {
    const error = new Error('No connection');
    error.offline = true;
    error.cause = cause;
    throw error;
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data?.error || `Request failed (${response.status})`);
    error.status = response.status;
    error.reason = typeof data?.error === 'string' ? data.error : null;
    error.joinId = typeof data?.joinId === 'string' ? data.joinId : null; // 072 T024: 409 "joined"
    error.detail = typeof data?.message === 'string' ? data.message : null; // 072 T027: a 400 / 409 sentence
    throw error;
  }
  return data;
}

/**
 * 072 T021: tick or cross a "probably" (`POST family/answers`). `answer` is `confirmed` or `dismissed`;
 * `word` only for a tick on a neutral question ("aunt or uncle": which one). Tells the family tree to read
 * again once the server has taken it. Rejects with `status`, or `offline: true` when the request never arrived.
 */
export async function answerProbable(accessToken, personKey, answer, word) {
  const body = { personKey, answer };
  if (answer === 'confirmed' && word) body.word = word;
  const data = await sendBox(accessToken, `${FAMILY_ENDPOINT}/answers`, 'POST', body);
  notifyFamilyChanged();
  return data;
}

/**
 * 072 T024: the joins in the viewer's own family (`GET family/joins`, newest first). Each is
 * `{ id, keep, absorbed, result, joinedAt, kept }`; the notice shows those with `kept: false`, the person's
 * page offers the screen for any. Rejects with `status`, or `offline: true` when nothing arrived.
 */
export async function getJoins(accessToken) {
  const data = await sendBox(accessToken, `${FAMILY_ENDPOINT}/joins`, 'GET');
  return Array.isArray(data?.joins) ? data.joins : [];
}

const settledJoins = new Map(); // joinId -> 'undone' | 'kept'
/** 072 T024: the joins this session has undone or kept (their notice is gone, even if the next read fails). */
export function settledJoinIds() { return settledJoins; }

/** 072 T024: "Undo the join": both boxes show again. Tells the family tree to read again once done. */
export async function undoJoin(accessToken, joinId) {
  const data = await sendBox(accessToken, `${FAMILY_ENDPOINT}/joins/${encodeURIComponent(joinId)}/undo`, 'POST');
  settledJoins.set(joinId, 'undone');
  notifyFamilyChanged();
  return data;
}

/** 072 T024: "Keep it": the notice goes, the join stays. A 409 means the join was already undone. */
export async function keepJoin(accessToken, joinId) {
  const data = await sendBox(accessToken, `${FAMILY_ENDPOINT}/joins/${encodeURIComponent(joinId)}/keep`, 'POST');
  settledJoins.set(joinId, 'kept');
  notifyFamilyChanged();
  return data;
}

/**
 * 072 T027 (US7): suggest a correction to a box someone else added (`POST family/{id}/suggestions`).
 * `{ changes: { name?, birthYear?, deathYear?, hasDied? }, reason? }`. The box is unchanged until the adder accepts, so
 * nothing tells the family tree. Rejects with `status` (400 `detail`; 409 `reason: 'pending'`), or `offline: true`.
 */
export async function suggestCorrection(accessToken, boxId, { changes, reason } = {}) {
  const body = { changes };
  if (typeof reason === 'string' && reason.trim()) body.reason = reason.trim();
  return sendBox(accessToken, `${FAMILY_ENDPOINT}/${encodeURIComponent(boxId)}/suggestions`, 'POST', body);
}

/** 072 T027: the suggestions to answer (as the adder) and the ones sent (with their answer): `{ toAnswer, sent }`. */
export async function getSuggestions(accessToken) {
  const data = await sendBox(accessToken, `${FAMILY_ENDPOINT}/suggestions`, 'GET');
  return {
    toAnswer: Array.isArray(data?.toAnswer) ? data.toAnswer : [],
    sent: Array.isArray(data?.sent) ? data.sent : [],
  };
}

/** 072 T027: the adder accepts: the suggested fields are applied, so the family tree reads again. 409 `reason`: answered, no_longer_fits, box_gone. */
export async function acceptSuggestion(accessToken, suggestionId) {
  const data = await sendBox(accessToken, `${FAMILY_ENDPOINT}/suggestions/${encodeURIComponent(suggestionId)}/accept`, 'POST');
  notifyFamilyChanged();
  return data;
}

/** 072 T027: the adder declines: the box is unchanged. */
export async function declineSuggestion(accessToken, suggestionId) {
  return sendBox(accessToken, `${FAMILY_ENDPOINT}/suggestions/${encodeURIComponent(suggestionId)}/decline`, 'POST');
}
