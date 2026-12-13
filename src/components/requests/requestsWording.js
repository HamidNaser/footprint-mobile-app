/**
 * 039 T022 -- every visible line of "Request and confirm" on the phone lives here.
 *
 * Rules: no he/she/her/his/him about anyone (FR-017); Block is never described as total (FR-023b);
 * nothing tells a person they were declined or blocked (FR-025). A family word is the person's
 * own choice: a stored custom word wins, otherwise one lower-case word per relationship
 * (never gendered). Later tasks add their lines here, and requestsWording.test.js sweeps every export.
 */

export const WAITING_FOR_YOU_TITLE = 'Waiting for you';
export const REQUESTS_TITLE = 'Requests';
export const CONFIRM_BUTTON = 'Confirm';
export const DECLINE_BUTTON = 'Decline';
export const WITHDRAW_BUTTON = 'Withdraw';
export const TOO_MANY_WAITING_TEXT = 'You have 50 requests waiting. Please wait for some to be answered, then try again.';
export const SEE_ALL_TEXT = 'See all';
export const DECLINED_EMAIL_LINE = 'A request sent to your email address leaves this list 37 days after it was sent.';
export const BLOCK_ACTION = 'Block';
export const BLOCK_NOTE = 'Blocking stops new requests from this person. What was already shared stays visible.';

const RELATIONSHIP_WORDS = {
  parent: 'parent',
  child: 'child',
  sibling: 'sibling',
  spouse: 'spouse',
  grandparent: 'grandparent',
  grandchild: 'grandchild',
  aunt: 'aunt',
  uncle: 'uncle',
  niece: 'niece',
  nephew: 'nephew',
  cousin: 'cousin',
  inlaw: 'in-law',
  stepparent: 'step-parent',
  stepchild: 'step-child',
  stepsibling: 'step-sibling',
  halfsibling: 'half-sibling',
  other: 'relative',
};
// FamilyRelationship numbers, in the order the server defines them (append only).
const RELATIONSHIP_BY_NUMBER = [
  'parent', 'child', 'sibling', 'spouse', 'grandparent', 'grandchild', 'aunt', 'uncle',
  'niece', 'nephew', 'cousin', 'inlaw', 'stepparent', 'stepchild', 'stepsibling', 'halfsibling', 'other',
];

/**
 * The one word for a family relationship, as people say it, lower case.
 * A stored custom word wins ("grandmother"); then the relationship's word; then "relative".
 * @param {string|number|null|undefined} relationship enum name or number
 * @param {string|null|undefined} [customLabel]
 */
export function familyWord(relationship, customLabel) {
  if (typeof customLabel === 'string' && customLabel.trim()) return customLabel.trim().toLowerCase();
  const key = typeof relationship === 'number'
    ? RELATIONSHIP_BY_NUMBER[relationship]
    : typeof relationship === 'string' ? relationship.replace(/[\s_-]/g, '').toLowerCase() : null;
  return (key && RELATIONSHIP_WORDS[key]) || RELATIONSHIP_WORDS.other;
}

/** "Karim confirmed. Karim is now your father." (US1.2); a friend has no word. */
export function confirmedNote(name, word) {
  return word ? `${name} confirmed. ${name} is now your ${word}.` : `${name} confirmed. You are now friends.`;
}

/** "See all 5" */
export function seeAll(count) {
  return `${SEE_ALL_TEXT} ${count}`;
}

/** The line on a request card: who is asking and, for family, the word they chose. */
export function requestLine(name, kind, word) {
  if (kind === 'family') return word ? `${name} says you are their ${word}.` : `${name} would like to connect as family.`;
  return `${name} would like to be your friend.`;
}
