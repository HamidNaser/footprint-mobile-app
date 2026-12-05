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

/** The family-reasoning reason, built from relationship + via (the server sends no text for it). */
export function familyReasoningText(relationship, via) {
  const base = mayBeRelationship(relationship);
  if (!hasWord(relationship)) return base;
  return typeof via === 'string' && via.trim() ? `${base}, through ${via.trim()}` : base;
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
