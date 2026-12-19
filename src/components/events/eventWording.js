/**
 * 069 -- every text event invitations add on the phone (marks, Cancelled by, the Invite guests
 * page, the not-for-you message, the cancel confirm). Facts only (constitution Principle I):
 * nothing about what an occasion meant or how anyone feels. `__tests__/eventWording.test.js`
 * sweeps every export. Later screens import from here rather than writing their own text.
 */

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const count = (n) => (Number.isInteger(n) && n > 0 ? n : 0);

// ---- Marks on an event (FR-007, FR-013) ------------------------------------
export const EVENT_MARK_NEW = 'New';
export const EVENT_MARK_CHANGED = 'Changed';
export const EVENT_MARK_CANCELLED = 'Cancelled';

/** "Cancelled by <host>"; only "Cancelled" when the host's name is not known. */
export const cancelledByText = (host) => (
  typeof host === 'string' && host.trim() ? `${EVENT_MARK_CANCELLED} by ${host.trim()}` : EVENT_MARK_CANCELLED
);

// ---- The answers (FR-009); the stored values stay going / maybe / declined ----
export const ANSWER_GOING = 'Going';
export const ANSWER_MAYBE = 'Maybe';
export const ANSWER_CANT_GO = "Can't go";
export const ANSWER_NOT_SENT_TEXT = 'Not sent yet. It will be tried again.';

// ---- A link that is not for the person (FR-010) ----------------------------
export const EVENT_NOT_FOR_YOU_TEXT = 'This invitation isn’t available — it may not be for you, or it was removed';

// ---- An event that could not be opened ------------------------------------
export const EVENT_LOAD_NEEDS_CONNECTION = 'A connection is needed to open this event.';
export const EVENT_LOAD_FAILED_TEXT = 'This event could not be loaded. Try again.';

// ---- Cancelling (FR-013) ---------------------------------------------------
export const CANCEL_CONFIRM_TITLE = 'Cancel this event?';
export const CANCEL_CONFIRM_MESSAGE = 'Guests will see it marked Cancelled with your name. Nobody can answer it any more.';
export const CANCEL_CONFIRM_YES = 'Cancel event';
export const CANCEL_CONFIRM_NO = 'Keep event';
export const CANCEL_NEEDS_CONNECTION = 'A connection is needed to cancel an event. Nothing was changed.';
export const DELETE_NEEDS_CONNECTION = 'A connection is needed to delete an event. Nothing was changed.';

// ---- The Invite guests page (FR-001 to FR-005) -----------------------------
export const GUESTS_TITLE = 'Invite guests';
export const GUESTS_SEARCH_PLACEHOLDER = 'Search by name';
/** In order: All, Favorites, Family, Friends, Groups. */
export const GUESTS_TAB_LABELS = ['All', '★ Favorites', 'Family', 'Friends', 'Groups'];
export const GUEST_KIND_FAMILY = 'Family';
export const GUEST_KIND_FRIEND = 'Friend';

/** The label on a group row: "Group · 3 people". */
export const groupRowLabel = (n) => `Group · ${plural(count(n), 'person', 'people')}`;

/** The button, counting each person once: "Invite 5 people"; plain "Invite" while nobody is chosen. */
export const inviteButtonText = (n) => (count(n) > 0 ? `Invite ${plural(count(n), 'person', 'people')}` : 'Invite');

/** The button once every current guest is unticked: saving takes them all off. */
export const GUESTS_TAKE_ALL_OFF_TEXT = 'Take everyone off';

/** The same save when a guest the page does not offer stays on the event. */
export const GUESTS_SAVE_CHANGES_TEXT = 'Save changes';

/** The line naming who is chosen: "Chosen: Cousins, Sami"; empty when nobody is. */
export const chosenLineText = (names) => (
  Array.isArray(names) && names.length > 0 ? `Chosen: ${names.filter((n) => typeof n === 'string').join(', ')}` : ''
);

export const GUESTS_OFFLINE_TEXT = 'A connection is needed to save guests. Nothing was saved.';
export const GUESTS_LOAD_FAILED_TEXT = 'Family, friends and groups could not be loaded.';
export const GUESTS_GROUP_EMPTY_TEXT = 'This group has nobody in it right now.';
export const GUESTS_GROUP_READ_FAILED_TEXT = 'This group could not be read. It was not added.';
export const GUESTS_NOBODY_TEXT = 'Nobody matches.';
export const GUESTS_RETRY_TEXT = 'Try again';
