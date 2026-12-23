/**
 * PlacesApi - API service for Places feature
 *
 * The places LIST is served live from the Hub API (GET /api/v1/places),
 * derived from the user's journal entries + family locations — the same source
 * the web app uses. Rich detail features that the backend does not yet provide
 * (per-year memories, interviews, memory requests) still use local data.
 */

import { ApiClient } from './ApiClient';
import { API_CONFIG, buildUrl, buildUrlWithQuery } from '../config/api.config';

const PLACE_STATUSES = ['named', 'pending', 'none'];
// Read-time situation of a place; null when an older Hub sends none (or something unknown).
const adaptStatus = (s) => (PLACE_STATUSES.includes(s) ? s : null);

const adaptGeography = (g) =>
  g
    ? {
        countryCode: g.countryCode ?? null,
        country: g.country ?? null,
        region: g.region ?? null,
        city: g.city ?? null,
      }
    : null;

const adaptPerson = (p) => ({
  userId: p.userId,
  avatar: p.avatar ?? null,
  // 077: display name resolved by the Hub; null when the person has no profile.
  name: p.name ?? null,
  relations: p.relations || [],
  memoryCount: p.memoryCount || 0,
});

/**
 * Adapt a backend PlaceResponse to the shape the Places screen renders.
 * Fields the backend doesn't provide yet (photos carousel, map coords,
 * "untold story") get safe defaults so the UI never crashes. Memory counts are
 * provided (per person, in `people`) and carried through by adaptPerson.
 */
const adaptCovers = (covers, image) => ({
  // Older Hubs send no covers: everyone falls back to the plain image, the rest to null.
  everyone: covers?.everyone ?? image ?? null,
  family: covers?.family ?? null,
  friends: covers?.friends ?? null,
});

const adaptPlace = (place) => {
  const years = (place.years || []).map((y) => {
    const people = (y.people || []).map(adaptPerson);
    return {
      year: y.year,
      people,
      // Derived from people, never the server's years[].avatars (FR-023). Kept only because
      // the detail sheet and year modal render the list place before getPlace merges (R10).
      avatars: people.map((p) => p.avatar).filter(Boolean),
      memoryCount: people.reduce((sum, p) => sum + p.memoryCount, 0),
      hasUntoldStory: false,
    };
  });

  return {
    id: place.id,
    name: place.name,
    subtitle: place.subtitle || '',
    // Null when nobody has photographed it. The card draws a monogram; this used to
    // be an Unsplash travel shot, so an unphotographed place in Amman showed a
    // stranger's picture of somewhere else beside a real family memory.
    image: place.image || null,
    // 077: a cover per audience chip (each a URL or null; null fails closed).
    covers: adaptCovers(place.covers, place.image || null),
    geography: adaptGeography(place.geography),
    status: adaptStatus(place.status),
    // PlaceResponse (list) carries no IWasHere — only PlaceDetailResponse does.
    iWasHere: false,
    // Detail-view fields with no backend source yet — safe defaults.
    photos: place.image ? [place.image] : [],  // media item (contracts/media-item.md)
    // Lat/Lng *are* on PlaceResponse; 0/0 means unknown. Same rule as
    // adaptPlaceDetail, so the list and detail views agree.
    location: place.lat || place.lng ? { lat: place.lat, lng: place.lng } : null,
    // 077: when the latest visible memory here was made; the Everyone "Most recent" tie-break.
    lastVisited: place.lastVisited ?? null,
    years,
  };
};

/**
 * Get all places with memories plus the approved place pictures (077) the response carries.
 * Takes no arguments: the tree filters and searches locally.
 * @returns {Promise<{places: Place[], pictures: Object[]}>}
 */
export const getPlacesWithPictures = async () => {
  const url = buildUrl(API_CONFIG.HUB_BASE_URL, '/places');
  let data;
  try {
    data = await ApiClient.get(url);
  } catch (err) {
    // FR-019: the server could not determine the viewer's family and friends. Mark it so the
    // screen can show "Couldn't load your places" instead of an empty list. The same error
    // object is rethrown (still an ApiError); every other failure passes through untouched.
    if (err?.status === 503 && err?.data?.reason === 'connections_unavailable') {
      err.code = 'CONNECTIONS_UNAVAILABLE';
    }
    throw err;
  }
  return {
    places: (data?.places || []).map(adaptPlace),
    pictures: Array.isArray(data?.pictures) ? data.pictures : [],
  };
};

/**
 * Get all places with memories. Callers that only need the list use this; the pictures
 * list is available from getPlacesWithPictures.
 * @returns {Promise<Place[]>}
 */
export const getPlaces = async () => (await getPlacesWithPictures()).places;

/**
 * Adapt a backend PlaceMemoryResponse to the shape the memory cards render.
 */
const adaptMemory = (m, placeId, year) => {
  const name = m.authorName || 'Someone';
  // Media items (contracts/media-item.md), not URL strings. `uri` is kept as the display
  // copy for the older detail views that still read it; it is never the original.
  const photos = (m.photos || []).filter(Boolean);
  return {
    id: m.entryId,
    placeId,
    journalId: m.journalId,
    entryId: m.entryId,
    year,
    date: m.date,
    author: {
      id: m.authorId,
      name,
      firstName: name.split(' ')[0],
      avatar: m.authorAvatar || null,
    },
    type: 'photo',
    media: photos.map((p) => ({ ...p, type: p.kind || 'photo', uri: p.displayUrl || null })),
    caption: m.text || '',
    isCurrentUser: !!m.isCurrentUser,
    // 048 T026: a kept memory of a past connection -- no Like or Comment offered. Absent = false.
    readOnly: m.readOnly === true,
    // Photographs nobody has explained -- no text, no voice. Derived on the backend from
    // the entry's blocks rather than stored, so it cannot drift the way the old mock
    // `hasStory` flag did. That flag is why "Record a story" never appeared on live data:
    // it only ever existed on a handful of seeded records.
    needsStory: !!m.needsStory,
    // 046 FR-013: true when any text or voice piece of this memory was written more than 2 days
    // after its day. The Places views show the memory, not its pieces, so the flag is per memory.
    addedLater: !!m.addedLater,
    // 053 T024 (contracts/screens.md): who this recorded story is about, exactly as
    // PlaceMemoryResponse.StoryOf -- null for a memory nobody recorded, or when this viewer is
    // neither the recorder nor the narrator (the Hub decides that, never this adapter).
    // MemoryDetailModal reads `storyOf?.isMe` to offer Delete this story only to the narrator.
    storyOf: m.storyOf
      ? { id: m.storyOf.id, name: m.storyOf.name ?? null, isMe: !!m.storyOf.isMe }
      : null,
  };
};

/**
 * Adapt a backend PlaceDetailResponse to the detail shape the UI renders.
 * Embeds per-year memories so the modals can read them without extra calls.
 */
const adaptPlaceDetail = (detail) => {
  const years = (detail.years || []).map((y) => {
    const memories = (y.memories || []).map((m) => adaptMemory(m, detail.id, y.year));
    const peopleMap = {};
    memories.forEach((mem) => {
      if (!peopleMap[mem.author.id]) peopleMap[mem.author.id] = mem.author;
    });
    return {
      year: y.year,
      avatars: y.avatars || [],
      people: Object.values(peopleMap),
      memoryCount: memories.length,
      memories,
      // True when any memory this year has photographs nobody has explained. Was hardcoded
      // false, so the year badge could never light up on real data.
      hasUntoldStory: memories.some((mem) => mem.needsStory),
    };
  });

  // Collect a photo carousel from all memories, falling back to the header image.
  // De-duplicated by media id; an unresolved item has no id and is kept as it is.
  const seen = new Set();
  const photos = [];
  years.forEach((y) =>
    y.memories.forEach((m) =>
      m.media.forEach(({ type, uri, ...item }) => {
        if (item.id) {
          if (seen.has(item.id)) return;
          seen.add(item.id);
        }
        photos.push(item);
      })
    )
  );

  return {
    id: detail.id,
    name: detail.name,
    subtitle: detail.subtitle || '',
    image: detail.image || null,
    category: 'everyone',
    location:
      detail.lat || detail.lng ? { lat: detail.lat, lng: detail.lng } : null,
    photos: photos.length ? photos : detail.image ? [detail.image] : [],
    iWasHere: !!detail.iWasHere,
    myYears: detail.myYears || [],
    years,
  };
};

/**
 * Fetch the raw backend detail for a place.
 * @param {string} placeId
 * @returns {Promise<Object>} PlaceDetailResponse
 */
const fetchPlaceDetail = async (placeId) => {
  const url = buildUrl(API_CONFIG.HUB_BASE_URL, `/places/${placeId}`);
  return ApiClient.get(url);
};

/**
 * Get place details with all years and per-year memories.
 * @param {string} placeId
 * @returns {Promise<Place>}
 */
export const getPlace = async (placeId) => {
  const detail = await fetchPlaceDetail(placeId);
  if (!detail) {
    throw new Error('Place not found');
  }
  return adaptPlaceDetail(detail);
};

/**
 * Get memories for a specific year at a place
 * @param {string} placeId
 * @param {number} year
 * @returns {Promise<PlaceMemory[]>}
 */
export const getPlaceYearMemories = async (placeId, year) => {
  const detail = await fetchPlaceDetail(placeId);
  const yearEntry = (detail?.years || []).find((y) => y.year === year);
  if (!yearEntry) return [];
  return (yearEntry.memories || []).map((m) => adaptMemory(m, placeId, year));
};

/**
 * Get all memories for a place (all years)
 * @param {string} placeId
 * @returns {Promise<PlaceMemory[]>}
 */
export const getPlaceMemories = async (placeId) => {
  const detail = await fetchPlaceDetail(placeId);
  const memories = [];
  (detail?.years || []).forEach((y) =>
    (y.memories || []).forEach((m) => memories.push(adaptMemory(m, placeId, y.year)))
  );
  return memories;
};

/**
 * Check if current user has been to a place
 * @param {string} placeId
 * @returns {Promise<{iWasHere: boolean, myYears: number[]}>}
 */
export const checkIWasHere = async (placeId) => {
  const detail = await fetchPlaceDetail(placeId);
  return {
    iWasHere: !!detail?.iWasHere,
    myYears: detail?.myYears || [],
  };
};

// ============================================
// INTERVIEW API
// ============================================

/**
 * A Mongo ObjectId as the API renders it. Guards the boundary between seeded mock data and
 * the live backend, which still coexist on the Places screens.
 */
const OBJECT_ID = /^[0-9a-f]{24}$/i;

export const isEntryId = (value) =>
  typeof value === 'string' && OBJECT_ID.test(value);

/**
 * Start a new interview session
 * @param {Object} data
 * @param {string} data.intervieweeId
 * @param {string} [data.intervieweeName]
 * @param {string} [data.intervieweeAvatar]
 * @param {string} [data.placeId]
 * @param {string} [data.placeName]
 * @param {string} [data.targetEntryId] - the memory this interview is about. With it,
 *   completing the interview appends the story to that entry instead of creating a second
 *   one beside it: one afternoon, one memory. Without it the interview stands alone, which
 *   is what "tell me about Swansea" in general should do.
 * @returns {Promise<InterviewSession>}
 */
export const startInterview = async ({
  intervieweeId,
  intervieweeName,
  intervieweeAvatar,
  placeId,
  placeName,
  targetEntryId,
} = {}) => {
  const url = buildUrl(API_CONFIG.HUB_BASE_URL, '/interviews');
  return ApiClient.post(url, {
    intervieweeId,
    intervieweeName,
    intervieweeAvatar,
    placeId,
    placeName,
    // Only a real entry id is sent. Seeded places still supply ids like "m1", and the
    // backend refuses to enrich an entry it cannot find -- which would silently drop the
    // story rather than fall back to creating one.
    targetEntryId: isEntryId(targetEntryId) ? targetEntryId : null,
  });
};

/**
 * Update interview with answers
 * @param {string} interviewId
 * @param {Object} data - { status?, answers? }
 * @returns {Promise<InterviewSession>}
 */
export const updateInterview = async (interviewId, data = {}) => {
  const url = buildUrl(API_CONFIG.HUB_BASE_URL, `/interviews/${interviewId}`);
  return ApiClient.put(url, data);
};

/**
 * Complete and save interview as a journal entry.
 * @param {string} interviewId
 * @param {{visibility?: string, audience?: {kind: string, groupId?: string, userIds?: string[]}}} [audienceFields] -
 *   053 T016, contracts/api.md: the same two fields and translation the create route takes.
 *   Ignored by the server when completing appends to the recorder's own memory; omitted here
 *   (no body sent) when the caller passes nothing, same as before this parameter existed.
 * @returns {Promise<{interview: InterviewSession, journalEntryId: string|null}>}
 */
export const completeInterview = async (interviewId, audienceFields) => {
  const url = buildUrl(
    API_CONFIG.HUB_BASE_URL,
    `/interviews/${interviewId}/complete`
  );
  return ApiClient.post(url, audienceFields ?? null);
};

// ============================================
// MEMORY REQUEST API
// ============================================

/**
 * Create a memory request (ask someone about a place or, with `aboutEntryId`, a specific
 * memory there).
 * @param {Object} data
 * @param {string} data.placeId
 * @param {string} data.requestedFromId
 * @param {string} [data.placeName]
 * @param {string} data.message
 * @param {string} [data.aboutEntryId] - the memory this question is about, when asked from one.
 * @returns {Promise<MemoryRequest>}
 */
export const createMemoryRequest = async ({
  placeId,
  requestedFromId,
  placeName,
  message,
  aboutEntryId,
}) => {
  const url = buildUrl(API_CONFIG.HUB_BASE_URL, '/memory-requests');
  try {
    return await ApiClient.post(url, { placeId, requestedFromId, placeName, message, aboutEntryId });
  } catch (err) {
    // `404 not_available` (the person may not be asked, or the asker may not see
    // `aboutEntryId` -- contracts/api.md says the two are deliberately not told apart) and
    // `503 connections_unavailable` both mean nothing was stored. The asker's screen treats
    // them the same way (US1 scenario 4: name who it was not sent to, never say "sent" for a
    // question that was not stored), so both get a code a caller can recognise without
    // re-deriving it from status + body.
    if (err?.status === 404 && err?.data?.code === 'not_available') {
      err.code = 'NOT_AVAILABLE';
    } else if (err?.status === 503 && err?.data?.reason === 'connections_unavailable') {
      err.code = 'CONNECTIONS_UNAVAILABLE';
    }
    throw err;
  }
};

/**
 * Get memory requests (sent or received)
 * @param {Object} options
 * @param {'sent' | 'received'} options.type
 * @param {number} [options.limit]
 * @param {number} [options.offset]
 * @returns {Promise<MemoryRequest[]>}
 */
export const getMemoryRequests = async ({
  type = 'received',
  limit,
  offset,
} = {}) => {
  const url = buildUrlWithQuery(
    buildUrl(API_CONFIG.HUB_BASE_URL, '/memory-requests'),
    { type, limit, offset }
  );
  const data = await ApiClient.get(url);
  return data?.requests || [];
};

/**
 * Update memory request status
 * @param {string} requestId
 * @param {Object} data
 * @param {'fulfilled' | 'declined'} data.status
 * @param {string} [data.memoryId] - If fulfilled, the memory that was created
 * @returns {Promise<MemoryRequest>}
 */
export const updateMemoryRequest = async (requestId, { status, memoryId }) => {
  const url = buildUrl(
    API_CONFIG.HUB_BASE_URL,
    `/memory-requests/${requestId}`
  );
  return ApiClient.put(url, { status, memoryId });
};

// ============================================
// EXPORT ALL
// ============================================

export default {
  getPlaces,
  getPlacesWithPictures,
  getPlace,
  getPlaceYearMemories,
  getPlaceMemories,
  checkIWasHere,
  startInterview,
  updateInterview,
  completeInterview,
  createMemoryRequest,
  getMemoryRequests,
  updateMemoryRequest,
};
