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

const firstName = (name) => (typeof name === 'string' && name.trim() ? name.trim().split(/\s+/)[0] : 'This person');

/**
 * The line on a request card under the name: the sender's own word, as they said it (W-1: their
 * word is what the viewer is to them), or the friend line. A family sender with no word has their
 * own line, `requestNoWordLine`.
 */
export function requestLine(name, kind, word) {
  if (kind === 'family') return word ? `${firstName(name)} says: \u201CYou're my ${word}.\u201D` : requestNoWordLine(name);
  return `${firstName(name)} wants to be friends.`;
}

/** FR-012a: the sender chose no word, so none is shown or assumed. */
export function requestNoWordLine(name) {
  return `${name} added you as family. ${firstName(name)} hasn't said how you're related.`;
}

/** "Lina is your:" -- the label of the word picker. */
export function yourWordLabel(name) {
  return `${firstName(name)} is your:`;
}

export const CHOOSE_WORD_PLACEHOLDER = 'Choose\u2026';
export const SOMETHING_ELSE_TEXT = 'Something else\u2026';
export const OWN_WORD_LABEL = 'Your own word';
export const REQUEST_ANSWER_FAILED_TEXT = "Couldn't send your answer \u2014 try again";
export const DISMISS_NOTE_LABEL = 'Dismiss';

// The Requests screen (T024): its three segments, the privacy line and the empty / unreadable states.
export const SEGMENT_SENT = 'Sent';
export const SEGMENT_DECLINED = 'Declined';
export const REQUESTS_PRIVACY_LINE = 'Only you see these. Nobody is told if you decline.';
export const NOTHING_WAITING_TEXT = 'Nothing is waiting for you.';
export const NOTHING_SENT_TEXT = 'Nothing sent yet.';
export const NOTHING_DECLINED_TEXT = 'Nothing declined.';
export const REQUESTS_LOAD_FAILED_TEXT = "Couldn't load your requests \u2014 try again";
export const RETRY_BUTTON = 'Try again';
export const BACK_LABEL = 'Back';

/** "For you (5)" -- the first segment with how many wait. */
export function segmentForYou(count) {
  return `For you (${Number.isFinite(count) ? count : 0})`;
}

/** The family words offered when answering: every relationship, by its own word. */
export const FAMILY_WORD_CHOICES = [
  ['Parent', 'parent'], ['Child', 'child'], ['Sibling', 'sibling'], ['Spouse', 'spouse'],
  ['Grandparent', 'grandparent'], ['Grandchild', 'grandchild'], ['Aunt', 'aunt'], ['Uncle', 'uncle'],
  ['Niece', 'niece'], ['Nephew', 'nephew'], ['Cousin', 'cousin'], ['InLaw', 'inlaw'],
  ['StepParent', 'stepparent'], ['StepChild', 'stepchild'], ['StepSibling', 'stepsibling'], ['HalfSibling', 'halfsibling'],
].map(([relationship, key]) => {
  const word = RELATIONSHIP_WORDS[key];
  return { relationship, word, label: word.charAt(0).toUpperCase() + word.slice(1) };
});
