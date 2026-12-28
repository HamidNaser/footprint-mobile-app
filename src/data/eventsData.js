/**
 * Events mock data + shapes (mobile).
 *
 * Single source of truth for the Events prototype on mobile. Mirrors the web
 * app's shapes (footprint-web-app/src/data/eventsData.js) so the same Hub API
 * (/api/v1/events) can back both clients. UI components depend only on the
 * shapes below, not on where the data comes from — when authenticated we load
 * from the API, otherwise we fall back to this mock so the screens always
 * render something.
 *
 * Event shape:
 *   {
 *     id: string,
 *     tab: 'my' | 'invites' | 'drafts',
 *     templateId: string,                 // -> EVENT_TEMPLATES[].id (visual theme)
 *     title: string,
 *     subtitle: string,
 *     date: ISO string,
 *     location: { name, address, lat, lng },
 *     host: { id, name, avatar },
 *     coverImage: string,
 *     description: string,
 *     rsvp: 'going' | 'maybe' | 'declined' | null,   // current user's response
 *     guests: Array<{ id, name, avatar, status }>,   // going|maybe|declined|invited
 *   }
 */
import { adaptEntry } from '../services/SocialService';
import { ANSWER_GOING, ANSWER_MAYBE, ANSWER_CANT_GO } from '../components/events/eventWording';
import { toDateKey, parseDateKey } from '../utils/journalDate';


// ---- Tabs ------------------------------------------------------------------
export const EVENT_TABS = [
  { id: 'my', label: 'My events' },
  { id: 'invites', label: 'Invites' },
  { id: 'drafts', label: 'Drafts' },
];

// ---- Invitation templates (visual themes) ----------------------------------
// RN has no CSS gradients, so each template carries an Ionicons `icon` for the theme. Its colours
// (`accent`, `accentSoft`) are app-defined chrome, so they are not stored here as hex: they are
// resolved through the palette by `templateColours(template, palette)` below (059 T019 fix).
export const EVENT_TEMPLATES = [
  {
    id: 'wedding',
    name: 'Wedding Invite',
    tagline: 'Elegant floral invitation',
    icon: 'heart',
    cover: 'https://images.unsplash.com/photo-1519741497674-611481863552?w=800&h=1000&fit=crop',
  },
  {
    id: 'birthday',
    name: 'Birthday Invite',
    tagline: 'Fun & colorful celebration',
    icon: 'gift',
    cover: 'https://images.unsplash.com/photo-1464349095431-e9a21285b5f3?w=800&h=1000&fit=crop',
  },
  {
    id: 'party',
    name: 'Party Invite',
    tagline: 'Modern get-together',
    icon: 'sparkles',
    cover: 'https://images.unsplash.com/photo-1530103862676-de8c9debad1d?w=800&h=1000&fit=crop',
  },
];

export function getTemplate(templateId) {
  return EVENT_TEMPLATES.find((t) => t.id === templateId) || EVENT_TEMPLATES[0];
}

// ---- Events ----------------------------------------------------------------

// ---- Helpers ---------------------------------------------------------------
/** Count guests by status → { going, maybe, declined, invited, total }. */
export function getGuestCounts(event) {
  const counts = { going: 0, maybe: 0, declined: 0, invited: 0, total: 0 };
  (event?.guests || []).forEach((g) => {
    if (counts[g.status] != null) counts[g.status] += 1;
    counts.total += 1;
  });
  return counts;
}

/**
 * e.g. "Sat, Aug 15, 2026".
 * FR-002: reads the event's civil day through parseDateKey, never shifted by timezone.
 */
export function formatEventDate(date) {
  if (date == null) return '';
  const dateKey = toDateKey(date);
  if (dateKey == null) return '';
  const d = parseDateKey(dateKey);
  if (d == null || Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** e.g. "6:00 PM". */
export function formatEventTime(date) {
  if (date == null) return '';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

/**
 * Short list-row date, e.g. "Aug 15".
 * FR-004: returns the day only, no time.
 */
export function formatEventShort(date) {
  if (date == null) return '';
  const dateKey = toDateKey(date);
  if (dateKey == null) return '';
  const d = parseDateKey(dateKey);
  if (d == null || Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/**
 * FR-002, FR-014: true once the event's day (a civil day, read in the reader's own zone, the same way the
 * screen shows it) is before today. An event with no readable date is never past. Comparison must be by
 * civil day, not by instant, so both date and now are read through the civil-date path.
 */
export function isEventDayPassed(date, now = new Date()) {
  if (date == null) return false;
  const dateKey = toDateKey(date);
  if (dateKey == null) return false;
  const nowKey = toDateKey(now);
  if (nowKey == null) return false;
  return dateKey < nowKey;
}

// ---- Readable errors (069) -------------------------------------------------
// The Hub answers an event error with `{ code }`; ApiClient puts it on `err.code`. Facts only.
const EVENT_ERROR_MESSAGES = {
  not_a_connection: 'Some of these people are not in your family or friends. Nothing was saved.',
  too_many_guests: 'An event can have at most 200 guests. Nothing was saved.',
  event_cancelled: 'This event is cancelled.',
  event_past: 'This event has already happened.',
  event_draft: 'This event is a draft and has not been published.',
  event_published: 'This event is published, so it cannot be made a draft again.',
  event_has_guests: 'This event has guests, so it cannot be deleted. Cancel it instead.',
  event_changed: 'Someone changed this event meanwhile. Reload it and try again.',
  relationships_unavailable: 'Family and friends could not be checked right now. Nothing was saved.',
};

/** A plain sentence for an event API error; never the raw code or server text. */
export function eventErrorMessage(err) {
  return EVENT_ERROR_MESSAGES[err?.code] || 'Something went wrong. Try again.';
}

// ---- Status display metadata (shared by pills / rings) ---------------------
// Label and icon only; the colours come from the palette through `statusMeta`.
export const RSVP_STATUS_META = {
  going: { label: ANSWER_GOING, icon: 'checkmark-circle' },
  maybe: { label: ANSWER_MAYBE, icon: 'help-circle' },
  declined: { label: ANSWER_CANT_GO, icon: 'close-circle' },
  invited: { label: 'Invited', icon: 'mail' },
};

export function getStatusMeta(status) {
  return RSVP_STATUS_META[status] || RSVP_STATUS_META.invited;
}

/**
 * Status display metadata with its colours resolved through the palette:
 * `{ label, icon, color, soft }` (`color` for text, icons and rings; `soft` for the pill fill).
 * White: going #16a34a on #dcfce7, maybe #d97706 on #fef3c7, declined #dc2626 on #fee2e2,
 * invited #64748b on #e2e8f0 (as before the move).
 */
export function statusMeta(status, palette) {
  const base = getStatusMeta(status);
  switch (status) {
    case 'going':
      return { ...base, color: palette.successDeep, soft: palette.eventSoftGreen };
    case 'maybe':
      return { ...base, color: palette.warningDeep, soft: palette.eventSoftAmber };
    case 'declined':
      return { ...base, color: palette.dangerStrong, soft: palette.eventSoftRed };
    default:
      return { ...base, color: palette.textSlateMuted, soft: palette.eventSoftSlate };
  }
}

/**
 * A template's colours through the palette: `{ accent, accentInk, accentSoft }`: `accent` for fills
 * under white content, `accentInk` for an icon drawn on `accentSoft`.
 * White: wedding #b08968 on #f3ece1, birthday #e0a500 on #fff3d6, party #5b6cff on #e8ecff.
 */
export function templateColours(template, palette) {
  switch (template?.id) {
    case 'birthday':
      return { accent: palette.eventAccentGold, accentInk: palette.eventAccentGold, accentSoft: palette.eventAccentGoldSoft };
    case 'party':
      return { accent: palette.eventAccentBlue, accentInk: palette.eventAccentBlueInk, accentSoft: palette.eventAccentBlueSoft };
    default:
      return { accent: palette.eventAccentWarm, accentInk: palette.eventAccentWarm, accentSoft: palette.eventAccentWarmSoft };
  }
}

// ---- Event memories (070) --------------------------------------------------
const EVENT_AUDIENCES = ['everyone_invited', 'only_me', 'chosen'];

/** The small pictures the "Memories from this day" block shows at most (FR-010). */
export const EVENT_BLOCK_PICTURES = 3;

/**
 * A memory from `GET events/{id}/memories` in the card shape the journal already uses
 * (`adaptEntry`), plus `isMine` and, for the author's own, the event's `eventAudience`
 * (`everyone_invited | only_me | chosen`; anything else is null, never guessed).
 */
export function adaptEventMemory(item) {
  const entry = adaptEntry(item || {});
  return {
    ...entry,
    isMine: item?.isMine === true,
    eventAudience: EVENT_AUDIENCES.includes(item?.eventAudience) ? item.eventAudience : null,
    ...(item?.likesCount != null ? { likesCount: item.likesCount } : {}),
    ...(typeof item?.likedByMe === 'boolean' ? { likedByMe: item.likedByMe } : {}),
  };
}

/** Every photo address of a memory in order (a thumbnail where there is one). Videos and recordings are not photos. */
export function memoryPhotos(memory) {
  return (memory?.contentBlocks || [])
    .filter((b) => b.type === 'photos')
    .flatMap((b) => b.media || [])
    .map((m) => m.thumbnailUrl || m.serverUrl)
    .filter(Boolean);
}

/**
 * The block's small pictures, newest memory first: the first photo of each memory, then, if there are
 * fewer than `max`, the second photos in the same order, and so on. Never more than there are.
 */
export function blockPictures(memories, max = EVENT_BLOCK_PICTURES) {
  const lists = (memories || []).map(memoryPhotos);
  const pictures = [];
  for (let round = 0; pictures.length < max && lists.some((l) => l.length > round); round += 1) {
    for (let i = 0; i < lists.length && pictures.length < max; i += 1) {
      if (lists[i][round]) pictures.push(lists[i][round]);
    }
  }
  return pictures;
}
