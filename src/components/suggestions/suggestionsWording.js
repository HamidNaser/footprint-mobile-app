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
