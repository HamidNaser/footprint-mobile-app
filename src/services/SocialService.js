/**
 * Social Service
 *
 * Network-first access to OTHER people's data (friends list + any user's
 * journal feed). Unlike the signed-in user's own journal (offline-first via
 * SQLite + the sync engine), friends'/family's content is fetched live from the
 * Hub/Users API, mirroring the web app. The backend enforces per-entry
 * visibility, so these endpoints only ever return what the viewer is allowed to
 * see — no client-side visibility filtering is required.
 */

import { API_CONFIG } from '../config/api.config';
import { timeOfDayFromWire } from '../utils/timeOfDay';

const BASE = `${API_CONFIG.HUB_BASE_URL}${API_CONFIG.API_VERSION}`;

export async function authFetch(endpoint, accessToken, options = {}) {
  const response = await fetch(`${BASE}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...options.headers,
    },
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const err = new Error(data.message || `Request failed (${response.status})`);
    err.status = response.status;
    throw err;
  }

  if (response.status === 204) return null;
  return response.json();
}

// ============================================================
// Friends
// ============================================================

/** Format an ISO date string as "24 November 1988". */
export function formatBirthday(isoDate) {
  if (!isoDate) return null;
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

/** Pick the most relevant employer: the current job if any, else the first. */
export function pickWork(employment) {
  if (!Array.isArray(employment) || employment.length === 0) return null;
  const current = employment.find((e) => e.isCurrent);
  return (current ?? employment[0]).company ?? null;
}

/** Pick the primary school: the first education entry's institution. */
export function pickEducation(education) {
  if (!Array.isArray(education) || education.length === 0) return null;
  return education[0].institution ?? null;
}

/**
 * A location as a string or null. A withheld location is absent, an object becomes
 * "City, Country", and a blank string is no location (032 FR-027).
 */
export function locationText(value) {
  if (!value) return null;
  if (typeof value === 'string') return value.trim() || null;
  if (typeof value === 'object') {
    const parts = [value.city, value.country]
      .filter((p) => typeof p === 'string' && p.trim())
      .map((p) => p.trim());
    return parts.length ? parts.join(', ') : null;
  }
  return null;
}

/** Merge a friend link and its hydrated public profile into the card shape. */
export function adaptFriend(link, profile) {
  const friend = link.friend || {};
  const fullName = [friend.firstName, friend.lastName].filter(Boolean).join(' ').trim();

  return {
    id: friend.id || link.id,
    name: link.nickname || fullName || friend.visibleId || 'Unknown',
    avatar: friend.avatarUrl || profile?.avatarUrl || null,
    location: locationText(friend.location) || locationText(profile?.location),
    birthday: formatBirthday(profile?.birthDate),
    education: pickEducation(profile?.education),
    work: pickWork(profile?.employment),
  };
}

/**
 * Fetch a single user's public profile. Returns null on any failure so friend
 * hydration degrades gracefully to summary-only fields.
 * @param {string} accessToken
 * @param {string} userId
 */
export async function getUserProfile(accessToken, userId) {
  try {
    return await authFetch(`/users/${encodeURIComponent(userId)}`, accessToken);
  } catch {
    return null;
  }
}

/**
 * Shape the Hub's `UserProfileResponse` into the Profile screen's read-only profile (FR-016).
 *
 * `email` is on the wire -- the Hub includes it in every `UserProfileResponse` -- but is
 * stripped here rather than trusted to the screen: FR-016 says the Profile screen must never
 * show email, phone or an address, and this is the one place that can hold that line regardless
 * of what the screen does with the rest.
 *
 * `location`, `birthDate`, `education` and `employment` are each a *section*, and FR-018 says a
 * section the server does not return must be absent -- no heading, placeholder or hint. So each
 * is an absent key here, not a present-but-null or present-but-empty one, when the server sent
 * nothing for it: an absent key is one presence check (`'education' in profile`) for every
 * section, rather than four different falsy shapes for the screen to special-case. An empty
 * `education`/`employment` list reads the same as the key being missing outright -- a list with
 * no entries is nothing to show, the same as no list at all.
 *
 * `location`, `birthDate`, `education` and `employment` are otherwise passed through exactly as
 * the Hub sent them, the same rule `adaptBlock` holds for a memory's location: the server has
 * already shaped these for this particular viewer, and reshaping them here would be a second,
 * uncoordinated opinion about what the viewer may see.
 */
function adaptPersonProfile(data) {
  const name = [data.firstName, data.lastName].filter(Boolean).join(' ').trim() || null;

  const profile = {
    id: data.id,
    name,
    avatarUrl: data.avatarUrl ?? null,
  };

  if (data.location) profile.location = data.location;
  if (data.birthDate) profile.birthDate = data.birthDate;
  if (Array.isArray(data.education) && data.education.length > 0) profile.education = data.education;
  if (Array.isArray(data.employment) && data.employment.length > 0) profile.employment = data.employment;

  return profile;
}

/**
 * Fetch a single person's read-only profile for the Profile screen (FR-016, research R5).
 *
 * Unlike `getUserProfile` above (null on any failure, used only to hydrate Friends cards with
 * whatever is available), this reports *why* a profile could not be read, so the screen can show
 * the right message (FR-025) instead of guessing. It fails closed ("Sharing fails closed"):
 * anything that is not a clean 200 answers `cannotCheck`, distinguishable from `notAllowed` (403,
 * not connected to this person) and `notFound` (404) -- never a partial or guessed profile.
 *
 * @param {string} accessToken
 * @param {string} userId
 * @returns {Promise<{status:'ok', profile:object}
 *   | {status:'notAllowed'|'notFound'|'cannotCheck'}>}
 */
export async function getPersonProfile(accessToken, userId) {
  try {
    const data = await authFetch(`/users/${encodeURIComponent(userId)}`, accessToken);
    return { status: 'ok', profile: adaptPersonProfile(data || {}) };
  } catch (err) {
    if (err.status === 403) return { status: 'notAllowed' };
    if (err.status === 404) return { status: 'notFound' };
    // 503, any other non-ok status, and a thrown fetch (offline, timeout -- no `.status` at
    // all) all land here: fails closed per "Sharing fails closed", never a guessed profile.
    return { status: 'cannotCheck' };
  }
}

/**
 * Fetch the current user's friends and hydrate each with their public profile.
 * @param {string} accessToken
 * @returns {Promise<Array>} friend cards { id, name, avatar, location, birthday, education, work }
 */
export async function getFriends(accessToken) {
  const data = await authFetch('/users/me/friends?status=Accepted', accessToken);
  const links = data?.links || [];

  return Promise.all(
    links.map(async (link) => {
      const friendId = link.friend?.id;
      const profile = friendId ? await getUserProfile(accessToken, friendId) : null;
      return adaptFriend(link, profile);
    })
  );
}

// ============================================================
// Another user's journal feed
// ============================================================

/** Normalize backend content-block type strings to what JournalEntryCard renders. */
function normalizeBlockType(type) {
  switch ((type || '').toLowerCase()) {
    case 'text':
      return 'text';
    case 'photo':
    case 'photos':
    case 'image':
    case 'images':
      return 'photos';
    case 'video':
    case 'videos':
      return 'video';
    case 'audio':
      return 'audio';
    default:
      return type;
  }
}

/**
 * Map a backend ContentBlockResponse into the mobile card block shape.
 *
 * This is a whitelist, deliberately: a field reaches a card only once it is mapped here.
 *
 * `location` and `capturedAt` are on the list because the map under a memory is drawn from
 * them and its pieces are ordered by them (013 FR-022..FR-029). Without them the map would
 * appear only on the viewer's own memories, which are read from SQLite and never pass through
 * here — and US3 says it appears for anyone allowed to see the memory (research R10).
 *
 * Both are passed through **exactly as the API sent them**. The server has already coarsened
 * every location for this particular viewer, and that is what satisfies FR-026; a phone that
 * rounded or re-shaped the value would either leak precision this viewer may not have or
 * quietly degrade precision they may. A capture moment is not coarsened at all (a time is not
 * a location), and it is kept verbatim because it is a recorded fact (Principle III).
 */
function adaptBlock(block) {
  const media = (block.media || []).map((m) => ({
    id: m.id,
    serverUrl: m.url || m.serverUrl || null,
    thumbnailUrl: m.thumbnailUrl || null,
    width: m.width ?? null,
    height: m.height ?? null,
    duration: m.duration ?? null,
    // Each media item carries its own place and moment: a photo taken a street from the note
    // is a separate pin, and a photos block yields one piece per photo.
    location: m.location ?? null,
    capturedAt: m.capturedAt ?? null,
  }));

  return {
    id: block.id,
    type: normalizeBlockType(block.type),
    content: block.content ?? null,
    media,
    duration: block.duration ?? null,
    waveform: block.waveform || [],
    location: block.location ?? null,
    // Only a block with no media carries its own moment; a media block's is its media's.
    capturedAt: block.capturedAt ?? null,
    // 046: when the words were written (a civil day) and the Hub's "Added later" verdict. Each
    // stays absent when an older Hub sends none, so an absence is never read as "not later".
    ...(block.writtenOn ? { writtenOn: block.writtenOn } : {}),
    ...(typeof block.addedLater === 'boolean' ? { addedLater: block.addedLater } : {}),
  };
}

/**
 * Map a backend JournalEntryResponse into the shape JournalEntryCard expects.
 * Notably: `createdAt` becomes a millisecond timestamp and `localId` is set so
 * FlatList keying works the same as local entries.
 *
 * Two distinct facts are kept distinct, matching `JournalRepository.createFromServer`:
 * `date` is the calendar day the entry is *about*, chosen by the writer, and is what
 * day-grouping reads (`getEntriesByDate` looks entries up by it). `createdAt` is the
 * instant the record was made, and is what time-of-day display reads. Folding the first
 * into the second destroys the time and, because an ISO date-only string parses as UTC
 * midnight while bucketing reads local time, also moves entries a day west of UTC.
 */
export function adaptEntry(entry) {
  const author = entry.author || {};
  // 110 FR-006: Home's premium card header needs the stored time and, for own custom
  // memories, who it is shared with. Both are added only when usable, so the header
  // never invents a time and the chip falls back as the Journal does.
  const time = timeOfDayFromWire(entry.timeOfDay);

  return {
    localId: entry.id,
    serverId: entry.id,
    journalId: entry.journalId,
    userId: entry.userId,
    // Verbatim, never re-parsed: round-tripping a civil day through Date and back to a
    // local calendar day lands on the previous day for every timezone west of UTC.
    date: entry.date ?? null,
    datePrecision: entry.datePrecision ?? 'day',
    // Falls back to the civil day rather than to now: an entry dated last year should not
    // read as recorded today just because the server omitted one field.
    createdAt: new Date(entry.createdAt || entry.date || Date.now()).getTime(),
    updatedAt: entry.updatedAt ? new Date(entry.updatedAt).getTime() : null,
    // The server's own record of the last save, kept verbatim and spelled the way the
    // own-memory path spells it (`server_updated_at` -> `serverUpdatedAt`), so both routes
    // feed the read-time ordering rule one value (research R2, R15 *Field names*).
    //
    // A capture moment later than this, beyond a small tolerance, cannot be true and must not
    // order pieces (FR-029). When the server sends none this stays **undefined**, meaning no
    // threshold at all. `Date.now()` here would make the threshold a fact about when this
    // phone happened to look, so two phones would order the same memory differently (SC-007).
    serverUpdatedAt: entry.updatedAt ?? undefined,
    visibility: entry.visibility,
    // 048 T026: a kept memory of a past connection -- no new like or comment. Absent = false.
    readOnly: entry.readOnly === true,
    syncStatus: 'synced',
    location: entry.location
      ? { lat: entry.location.lat, lng: entry.location.lng, name: entry.location.name }
      : null,
    contentBlocks: (entry.contentBlocks || []).map(adaptBlock),
    reactions: {},
    // The server's like count and whether the viewer liked it; zero and false when absent.
    likeSummary: {
      likes: entry.reactions?.likes ?? 0,
      likedByMe: entry.reactions?.likedByMe === true,
    },
    responses: [],
    responsesCount: entry.commentsCount || 0,
    author: {
      id: author.id || entry.userId,
      name: author.name || null,
      avatarUrl: author.avatar || author.avatarUrl || null,
    },
    ...(time ? { time } : {}),
    ...(Array.isArray(entry.sharedWith) ? { sharedWith: entry.sharedWith } : {}),
  };
}

/**
 * Fetch another user's journal entries as visible to the signed-in viewer.
 * Backend enforces per-entry visibility (family / friends / public), so this
 * only returns what the viewer is actually allowed to see.
 * @param {string} accessToken
 * @param {string} userId - target user's id
 * @returns {Promise<Array>} entries in the mobile card shape
 */
export async function getUserEntries(accessToken, userId) {
  if (!userId) return [];

  const data = await authFetch(`/feed/user/${encodeURIComponent(userId)}`, accessToken);
  const items = data?.items || [];
  return items.map((item) => adaptEntry(item.entry || item));
}

/**
 * One household's journal as the book: who is in the household, and a page of the days
 * they wrote on.
 *
 * The household comes back separately from the days on purpose. Membership is a fact about
 * the family; days are a fact about what was written. Deriving the first from the second --
 * which the per-member-sections shape did -- meant anyone who had written nothing vanished
 * from their own family, and a reader could not tell "quiet" from "not here".
 *
 * Paging is by date cursor rather than entry count: a per-member cap gave every member a
 * different horizon, so reading backwards the household thinned out one person at a time.
 *
 * @param {string} accessToken
 * @param {object} [options]
 * @param {string} [options.memberId] - which family-tree node's household to show. A tree-node
 *   id, not a user id: the server only ever consults the caller's own tree. Omitted means
 *   the caller's own branch.
 * @param {string} [options.before] - date cursor, `YYYY-MM-DD`. Pass the previous response's
 *   `oldestDate` to read further back.
 * @param {number} [options.days] - how many days-with-entries to fetch. The server clamps it.
 * @param {string} [options.treeOwnerId] - re-centres the book on another tree (038, research R8).
 *   Omitted means today's exact request (FR-027): the empty/all-zero `memberId` case this
 *   endpoint already handles reads as the *caller's own* node, so leaving this out cannot be
 *   mistaken for passing it.
 * @returns {Promise<{household: Array, days: Array, oldestDate: string|null, hasMore: boolean}>}
 */
export async function getJournalBook(accessToken, { memberId, before, days, treeOwnerId } = {}) {
  const params = [];
  if (memberId) params.push(`memberId=${encodeURIComponent(memberId)}`);
  if (before) params.push(`before=${encodeURIComponent(before)}`);
  if (days) params.push(`days=${encodeURIComponent(days)}`);
  if (treeOwnerId) params.push(`treeOwnerId=${encodeURIComponent(treeOwnerId)}`);
  const query = params.length ? `?${params.join('&')}` : '';

  const data = await authFetch(`/journal/book${query}`, accessToken);

  return {
    household: (data?.household || []).map((member) => ({
      memberId: member.memberId,
      userId: member.userId ?? null,
      relation: member.relation,
      name: member.name,
      avatarUrl: member.avatarUrl ?? null,
      hasAccount: member.hasAccount,
    })),
    days: (data?.days || []).map((day) => ({
      date: day.date,
      // No civil-date stripping here any more. This used to remove `date` before adapting,
      // because adaptEntry folded it into `createdAt` and collapsed every time to midnight.
      // adaptEntry now keeps the two apart, so the entry can carry its own civil day.
      entries: (day.entries || []).map((item) => ({
        ...adaptEntry(item.entry || {}),
        memberId: item.memberId,
      })),
    })),
    oldestDate: data?.oldestDate ?? null,
    hasMore: Boolean(data?.hasMore),
  };
}
