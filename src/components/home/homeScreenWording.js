/**
 * Every line the phone's Home says (028, constitution Principle I: Ask, Don't Assert).
 *
 * One module, so one sweep (`__tests__/homeScreenWording.test.js`) can read every word and check
 * that none describes what a day meant. Nothing here is written inline in a component. Lines are
 * quoted exactly as `spec.md` and `research.md` (R4, R8) bind them, which for the chip notes is
 * the web's own `homeWording.js`.
 */

/* ------------------------------------------------------------ the two view bars */

/** The three views, in order (FR-001). */
export const HOME_VIEW_LABELS = {
  foryou: 'For You',
  suggestions: 'Suggestions',
  following: 'Following',
};

/** The four chips, in order (FR-001). */
export const HOME_CHIP_LABELS = {
  all: 'All',
  family: 'Family',
  friends: 'Friends',
  favorites: '★ Favorites',
};

/**
 * What Following says, and nothing else (FR-003). Since 037 T025 Suggestions shows the real
 * list (`SuggestionsView`) and says this only when the server has suggestions switched off.
 */
export const HOME_COMING_SOON_TEXT = 'Coming soon';

/** "Following is coming soon." for a view the person chose; empty for For You or anything else. */
export const homeComingSoonLine = (view) => {
  const label = typeof view === 'string' && view !== 'foryou' ? HOME_VIEW_LABELS[view] : undefined;
  return label ? `${label} is coming soon.` : '';
};

/** Suggestions with the server's setting off (037: 404 `suggestions_not_available`): today's note. */
export const HOME_SUGGESTIONS_OFF_TEXT = homeComingSoonLine('suggestions');

/* ------------------------------------------------------------------ the page */

/** A today with nothing in it (FR-010). */
export const HOME_TODAY_EMPTY_TEXT = 'Nothing here yet today.';

/** The failure lines (spec Edge Cases, FR-022, FR-023; research R4, R5). */
export const HOME_CONNECTIONS_ERROR_TEXT = "Couldn't load your family and friends";
export const HOME_EVENTS_ERROR_TEXT = "Couldn't load events";
/** The calendar could not be read (FR-023): a failure, never an empty page. As 019's own wording. */
export const HOME_CALENDAR_ERROR_TEXT = "Couldn't load the calendar";
export const HOME_RETRY_BUTTON_TEXT = 'Try again';

/** A star that could not be saved, shown as an alert (FR-021, research R8). */
export const HOME_STAR_FAILED_TEXT = "Couldn't save your star — try again";

/* -------------------------------------------------- R4's notes, per chip */

/** Said when a chip covers more than 50 people (FR-024). ★ Favorites uses All's note. */
const CAPPED_ALL = 'Showing you, your family and your first friends — 50 people';

export const HOME_CAPPED_NOTES = {
  all: CAPPED_ALL,
  family: 'Showing your first 50 family members',
  friends: 'Showing your first 50 friends',
  favorites: CAPPED_ALL,
};

/** Said when nobody is in the chip. */
export const HOME_EMPTY_NOTES = {
  all: 'No memories or events yet.',
  family: 'No memories or events from family yet.',
  friends: 'No memories or events from friends yet.',
  favorites: 'Star people on Family or Friends to see their memories here.',
};

/** The capped note for a chip; empty for a chip that does not exist. */
export const homeCappedNoteFor = (chip) =>
  (typeof chip === 'string' && HOME_CAPPED_NOTES[chip]) || '';

/** The nobody-in-the-chip line for a chip; empty for a chip that does not exist. */
export const homeEmptyLineFor = (chip) =>
  (typeof chip === 'string' && HOME_EMPTY_NOTES[chip]) || '';

/* ------------------------------------------------------------- the faces */

export const HOME_SHOW_EVERYONE_TEXT = 'Show everyone';

const joinNames = (names) => {
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
};

const cleanNames = (names) =>
  Array.isArray(names) ? names.filter((n) => typeof n === 'string' && n.trim().length > 0) : [];

/** "Showing Rana and Karim"; empty when nobody is chosen. */
export const homeShowingText = (names) => {
  const list = cleanNames(names);
  return list.length ? `Showing ${joinNames(list)}` : '';
};

/** "Showing Rana and Karim · Show everyone"; empty when nobody is chosen. */
export const homeShowingLine = (names) => {
  const showing = homeShowingText(names);
  return showing ? `${showing} · ${HOME_SHOW_EVERYONE_TEXT}` : '';
};
