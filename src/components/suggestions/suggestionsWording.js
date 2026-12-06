/**
 * 037 T024 -- every line the suggestions cards say (FR-012, FR-013, SC-009).
 *
 * Who a person may be is only ever a possibility: "may be family", "may be a friend",
 * "may be your sibling". Nothing here states who someone is. A relationship is named only when
 * the server sent one (FR-013); otherwise the card says "may be family".
 * The web's wording module exports the same names.
 */

export const MAYBE_LATER_TEXT = 'Maybe later';
export const SUGGESTIONS_EMPTY_TEXT = 'No suggestions right now.';
export const SUGGESTIONS_EMPTY_INVITE_TEXT = 'If you like, add where your family comes from or a school, and we may find more.';

const RELATIONSHIP_WORDS = {
  sibling: 'sibling',
  grandparent: 'grandparent',
  'aunt-or-uncle': 'aunt or uncle',
  grandchild: 'grandchild',
  'niece-or-nephew': 'niece or nephew',
  child: 'child',
};

const hasWord = (relationship) => typeof relationship === 'string'
  && Object.prototype.hasOwnProperty.call(RELATIONSHIP_WORDS, relationship);

/** "may be family" / "may be a friend" for a card's kind. */
export function mayBeKind(kind) {
  if (kind === 'family') return 'may be family';
  if (kind === 'friend') return 'may be a friend';
  return 'may know you';
}

/** "may be your {relationship}", or "may be family" when the relationship is not known. */
export function mayBeRelationship(relationship) {
  return hasWord(relationship) ? `may be your ${RELATIONSHIP_WORDS[relationship]}` : 'may be family';
}

/**
 * How each relationship follows from two confirmed links (research R6): the middle relative is the
 * viewer's `viaIs`, and the suggested person is the middle relative's `candidateIs`.
 */
const REASONING_PATH = {
  sibling: { candidateIs: 'child', viaIs: 'parent' },
  grandparent: { candidateIs: 'parent', viaIs: 'parent' },
  'aunt-or-uncle': { candidateIs: 'sibling', viaIs: 'parent' },
  grandchild: { candidateIs: 'child', viaIs: 'child' },
  'niece-or-nephew': { candidateIs: 'child', viaIs: 'sibling' },
  child: { candidateIs: 'sibling', viaIs: 'child' },
};

/**
 * The family-reasoning reason, built from relationship + via (the server sends no text for it):
 * "Karim's child, and Karim is your parent". It carries the "how" only -- the card's kind line
 * already says "may be your sibling". Empty when there is no relationship or no via.
 */
export function familyReasoningText(relationship, via) {
  const name = typeof via === 'string' ? via.trim() : '';
  if (!hasWord(relationship) || !name) return '';
  const { candidateIs, viaIs } = REASONING_PATH[relationship];
  return `${name}'s ${candidateIs}, and ${name} is your ${viaIs}`;
}

/* ------------------------------------------------------ the view and the cards (T025) */

/** The switch above the lists: Suggestions | Maybe later. */
export const SUGGESTIONS_TAB_TEXT = 'Suggestions';

/** Under the switch, on each list. */
export const SUGGESTIONS_INTRO_TEXT = 'People who may be your family or friends. Only you see this.';
export const MAYBE_LATER_INTRO_TEXT = 'People you said "Not now" to.';
export const MAYBE_LATER_EMPTY_TEXT = 'Nobody here right now.';

/** The answers on a card (FR-016). Maybe later offers Yes and No only (FR-018). */
export const SUGGESTION_YES_TEXT = 'Yes';
export const SUGGESTION_NOT_NOW_TEXT = 'Not now';
export const SUGGESTION_NO_TEXT = 'No';

/** A list that could not be read: a failure, never an empty list (fails closed). */
export const SUGGESTIONS_ERROR_TEXT = "Couldn't load suggestions";
export const SUGGESTIONS_RETRY_TEXT = 'Try again';

/** An answer that could not be saved: the card is put back and this is said. */
export const SUGGESTION_ANSWER_FAILED_TEXT = "Couldn't save your answer — try again";

const capitalise = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : text);

/**
 * The line under a card's name: "Family · may be your sibling" when the server named a family
 * relationship; otherwise "May be family" / "May be a friend".
 */
export function cardKindLine(kind, relationship) {
  if (kind === 'family' && hasWord(relationship)) return `Family · ${mayBeRelationship(relationship)}`;
  return capitalise(mayBeKind(kind));
}

/* ------------------------------------------------------ Profile -> Suggestions (T029, FR-033) */

/** The Profile section that explains suggestions. There is no switch: everyone can be suggested (FR-024). */
export const PROFILE_SUGGESTIONS_TITLE = 'Suggestions';
export const PROFILE_SUGGESTIONS_EXPLANATION_TEXT = "FootPrint suggests possible relatives and friends. It never shows anyone details you've hidden.";

/* ------------------------------------------------------ the send-request sheet (T035, FR-019) */

export const SEND_REQUEST_SEND_TEXT = 'Send';
export const SEND_REQUEST_SENDING_TEXT = 'Sending…';
export const SEND_REQUEST_CANCEL_TEXT = 'Cancel';
export const SEND_REQUEST_CLOSE_LABEL = 'Close without sending';
export const SEND_REQUEST_SOMETHING_ELSE_TEXT = 'Something else…';
export const SEND_REQUEST_OWN_WORD_LABEL = 'Your own word';
export const SEND_REQUEST_KIND_FAMILY_TEXT = 'Family';
export const SEND_REQUEST_KIND_FRIEND_TEXT = 'Friend';
export const SEND_REQUEST_KIND_LABEL = 'Family or friend';
export const SEND_REQUEST_FAILED_TEXT = "Couldn't send the request — try again";

/** "Send Yusuf a request?" -- the first name only. */
export function sendRequestTitle(displayName) {
  return `Send ${firstName(displayName)} a request?`;
}

/** The line under the title: the person confirms in their own words and is not told about the suggestion (FR-021). */
export function sendRequestIntro(displayName) {
  return `${firstName(displayName)} will confirm it in their own words. They aren't told about this suggestion.`;
}

/** "Choose a word for how Yusuf relates to you:" */
export function sendRequestPrompt(displayName) {
  return `Choose a word for how ${firstName(displayName)} relates to you:`;
}

function firstName(displayName) {
  const first = typeof displayName === 'string' ? displayName.trim().split(/\s+/)[0] : '';
  return first || 'this person';
}

/**
 * The everyday words offered for each relationship the server may name (contract: What the apps
 * pre-fill). `relationship` is the `FamilyRelationship` sent; `customLabel` the person's own word.
 * For grandparent, grandchild and child the neutral word comes first and is pre-chosen (no
 * customLabel), as on the web; sibling pre-ticks Brother (spec US2-1).
 * `aunt-or-uncle` and `niece-or-nephew` are two relationships, so the person picks one.
 */
export const RELATIONSHIP_CHOICES = {
  sibling: [
    { label: 'Brother', relationship: 'Sibling', customLabel: 'Brother' },
    { label: 'Sister', relationship: 'Sibling', customLabel: 'Sister' },
    { label: 'Half-brother', relationship: 'Sibling', customLabel: 'Half-brother' },
    { label: 'Half-sister', relationship: 'Sibling', customLabel: 'Half-sister' },
  ],
  grandparent: [
    { label: 'Grandparent', relationship: 'Grandparent' },
    { label: 'Grandfather', relationship: 'Grandparent', customLabel: 'Grandfather' },
    { label: 'Grandmother', relationship: 'Grandparent', customLabel: 'Grandmother' },
  ],
  grandchild: [
    { label: 'Grandchild', relationship: 'Grandchild' },
    { label: 'Grandson', relationship: 'Grandchild', customLabel: 'Grandson' },
    { label: 'Granddaughter', relationship: 'Grandchild', customLabel: 'Granddaughter' },
  ],
  child: [
    { label: 'Child', relationship: 'Child' },
    { label: 'Son', relationship: 'Child', customLabel: 'Son' },
    { label: 'Daughter', relationship: 'Child', customLabel: 'Daughter' },
  ],
  'aunt-or-uncle': [
    { label: 'Aunt', relationship: 'Aunt' },
    { label: 'Uncle', relationship: 'Uncle' },
  ],
  'niece-or-nephew': [
    { label: 'Niece', relationship: 'Niece' },
    { label: 'Nephew', relationship: 'Nephew' },
  ],
};

/** Offered when the server named no relationship: nothing is pre-chosen, the person picks. */
export const GENERAL_RELATIONSHIP_CHOICES = [
  { label: 'Parent', relationship: 'Parent' },
  { label: 'Child', relationship: 'Child' },
  { label: 'Sibling', relationship: 'Sibling' },
  { label: 'Spouse', relationship: 'Spouse' },
  { label: 'Grandparent', relationship: 'Grandparent' },
  { label: 'Grandchild', relationship: 'Grandchild' },
  { label: 'Aunt', relationship: 'Aunt' },
  { label: 'Uncle', relationship: 'Uncle' },
  { label: 'Niece', relationship: 'Niece' },
  { label: 'Nephew', relationship: 'Nephew' },
  { label: 'Cousin', relationship: 'Cousin' },
];

/** Relationship used for "Something else…" when nothing was pre-chosen. */
export const OTHER_RELATIONSHIP = 'Other';
