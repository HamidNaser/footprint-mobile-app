/**
 * 039 T022 -- every visible line of "Request and confirm" on the phone lives here.
 *
 * Rules: no he/she/her/his/him about anyone (FR-017); Block is never described as total (FR-023b);
 * nothing tells a person they were declined or blocked (FR-025). A family word is the person's
 * own choice: a stored custom word wins, otherwise one lower-case word per relationship
 * (never gendered). Later tasks add their lines here, and requestsWording.test.js sweeps every export.
 */

export const WAITING_FOR_YOU_TITLE = 'Waiting for you';
export const WAITING_LOAD_FAILED_TEXT = "Requests waiting for you couldn't be loaded right now.";

/** "Waiting for you (4)" -- the Home section's heading with how many wait (US9). */
export function waitingForYouHeading(count) {
  return `${WAITING_FOR_YOU_TITLE} (${Number.isFinite(count) ? count : 0})`;
}
export const REQUESTS_TITLE = 'Requests';
export const CONFIRM_BUTTON = 'Confirm';
export const DECLINE_BUTTON = 'Decline';
export const WITHDRAW_BUTTON = 'Withdraw';
export const TOO_MANY_WAITING_TEXT = 'You have 50 requests waiting. Please wait for some to be answered, then try again.';
export const SEE_ALL_TEXT = 'See all';
export const DECLINED_EMAIL_LINE = 'A request sent to your email address leaves this list 37 days after it was sent.';
export const BLOCK_ACTION = 'Block';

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

// FamilyRelationship enum names, exactly as the server writes them (ruling E-1), and the key of each one's word.
const RELATIONSHIP_KEY_BY_NAME = {
  Parent: 'parent', Child: 'child', Sibling: 'sibling', Spouse: 'spouse', Grandparent: 'grandparent',
  Grandchild: 'grandchild', Aunt: 'aunt', Uncle: 'uncle', Niece: 'niece', Nephew: 'nephew', Cousin: 'cousin',
  InLaw: 'inlaw', StepParent: 'stepparent', StepChild: 'stepchild', StepSibling: 'stepsibling',
  HalfSibling: 'halfsibling', Other: 'other',
};

/**
 * The enum name a server word is ("StepChild"), or null when it is a custom word as the person typed it.
 * Only the exact enum name counts: a typed "step child" is a custom word, as the server treats it.
 */
export function relationshipNameOf(word) {
  if (typeof word !== 'string') return null;
  const w = word.trim();
  return Object.prototype.hasOwnProperty.call(RELATIONSHIP_KEY_BY_NAME, w) ? w : null;
}

const RELATIONSHIP_NAME_BY_KEY = Object.fromEntries(Object.entries(RELATIONSHIP_KEY_BY_NAME).map(([name, key]) => [key, name]));

/**
 * 065: a family link's `relationship` as the enum name ("Parent"), whichever way it arrives. The Users API
 * sends a link's `relationship` as the enum's NUMBER (Parent is 0, Other is 16; `RELATIONSHIP_BY_NUMBER`);
 * only `proposedRelationship` comes as a name. An exact enum name is kept; anything else is null.
 * @param {string|number|null|undefined} value
 * @returns {string|null}
 */
export function familyRelationshipName(value) {
  if (typeof value === 'number') {
    const key = Number.isInteger(value) ? RELATIONSHIP_BY_NUMBER[value] : undefined;
    return (key && RELATIONSHIP_NAME_BY_KEY[key]) || null;
  }
  return relationshipNameOf(value);
}

/**
 * An incoming family word (theirWord, preFilledWord, yourWord, proposedWord, confirmedNotes[].relationship, a Sent
 * item's word) as people say it: an enum name becomes its word ("StepChild" -> "step-child", "Other" -> "relative");
 * anything else is a custom word, shown as typed. Empty when there is no word.
 */
export function wordText(word) {
  const name = relationshipNameOf(word);
  if (name) return RELATIONSHIP_WORDS[RELATIONSHIP_KEY_BY_NAME[name]];
  return typeof word === 'string' ? word.trim() : '';
}

/** "Karim confirmed. Karim is now your father." (US1.2); a friend has no word. */
export function confirmedNote(name, word) {
  return word ? `${name} confirmed. ${name} is now your ${word}.` : `${name} confirmed. You are now friends.`;
}

/** A family confirm with no word on the reader's side: none is assumed (FR-012a). */
export function confirmedNoWordNote(name) {
  return `${name} confirmed. You are now connected.`;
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
  const said = wordText(word);
  if (kind === 'family') return said ? `${firstName(name)} says: \u201CYou're my ${said}.\u201D` : requestNoWordLine(name);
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

// Sent and Declined (T028)
export const ACCEPT_BUTTON = 'Accept';
export const REMOVE_BUTTON = 'Remove';
export const SENT_INVITATION_TITLE = 'Invitation';
export const SENT_REQUEST_TITLE = 'Request';
export const SENT_NOT_FOR_THEM_TEXT = "This didn't reach the right person";
export const REQUEST_ACTION_FAILED_TEXT = "Couldn't do that \u2014 try again";

/** "Sent (4)" / "Declined (1)" -- a segment once its list has loaded. */
export function segmentSent(count) {
  return `${SEGMENT_SENT} (${Number.isFinite(count) ? count : 0})`;
}
export function segmentDeclined(count) {
  return `${SEGMENT_DECLINED} (${Number.isFinite(count) ? count : 0})`;
}

const shortDate = (value) => {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

/** The headline of a Sent row: the typed FootPrint ID, "Invitation" or "Request". Never a name or address. */
export function sentTitle(item) {
  if (item?.type === 'id') return item.sentTo || SENT_REQUEST_TITLE;
  return item?.type === 'invitation' ? SENT_INVITATION_TITLE : SENT_REQUEST_TITLE;
}

/** "Family . cousin . sent Dec 3 . expires Dec 12" -- kind, word, dates, and waiting / expired. */
export function sentLine(item) {
  const sent = shortDate(item?.createdAt);
  const expires = shortDate(item?.expiresAt);
  const status = item?.expired ? 'expired' : expires ? `expires ${expires}` : 'waiting';
  return [
    item?.kind === 'family' ? 'Family' : 'Friend',
    wordText(item?.word) || null,
    sent ? `sent ${sent}` : null,
    status,
  ].filter(Boolean).join(' \u00B7 ');
}

/** "Friend . declined Nov 28" under the name on a declined row. */
export function declinedLine(item) {
  const declined = shortDate(item?.declinedAt);
  return [item?.kind === 'family' ? 'Family' : 'Friend', declined ? `declined ${declined}` : 'declined'].join(' \u00B7 ');
}

// Block (T034): the ⋯ on a request card, the bottom sheet and its confirmation (FR-022, FR-023b, FR-023c).
export const CANCEL_BUTTON = 'Cancel';
export const BLOCK_CONFIRM_BUTTON = 'Block';
export const BLOCK_INVITATION_REMINDER = 'Did you send them an invitation? Withdraw it in Sent by you.';
export const BLOCK_FAILED_TEXT = "Couldn't block \u2014 try again";

/** The accessibility label of the ⋯ on a card, and of the ⋮ beside a person. */
export function moreOptionsLabel(name) {
  return `More options for ${name}`;
}

/** 088: the first row of a request card's inline block area, "Block X" with the first name. */
export function blockFirstLabel(name) {
  return `Block ${firstName(name)}`;
}

// Blocked people (T035, FR-024): Settings -> Privacy. Unblocking brings old memories back and reconnects nothing (048).
export const BLOCKED_PEOPLE_TITLE = 'Blocked people';
export const BLOCKED_PEOPLE_ROW_SUBTITLE = 'People you blocked, and Unblock';
export const BLOCKED_INTRO = "Neither of you sees the other's memories or comments, you can't find or send requests to each other, and they aren't told. Unblocking brings old memories back. It doesn't reconnect you.";
export const BLOCKED_NOBODY_TEXT = "You haven't blocked anyone.";
export const BLOCKED_LOAD_FAILED_TEXT = "Couldn't load your blocked people \u2014 try again";
export const UNBLOCK_BUTTON = 'Unblock';
export const UNBLOCK_FAILED_TEXT = "Couldn't unblock \u2014 try again";

/** "Blocked Dec 5" under the name on a blocked row. */
export function blockedLine(item) {
  const blocked = shortDate(item?.blockedAt);
  return blocked ? `Blocked ${blocked}` : 'Blocked';
}

// 053 T010 (US2, R9): the Hub's own memory-request questions, shown beside Family and Friends'
// requests under the same "Waiting for you" heading and combined count (Home and Requests).
export const ANSWER_BUTTON = 'Answer';
export const NOT_NOW_BUTTON = 'Not now';
// Reused for Hub questions that fail to load: the Users half keeps its own wording
// (WAITING_LOAD_FAILED_TEXT / REQUESTS_LOAD_FAILED_TEXT); each source says so on its own (R9),
// so this is deliberately the same words, not a new sentence duplicating the idea.
export const MEMORY_NOT_NOW_FAILED_TEXT = "Couldn't save that — try again";

/**
 * "<name> asks about <place>" (contracts/screens.md's "Question card" row) -- no trailing period:
 * a label inside the composite card, not a standalone sentence (the web's Task 7 correction --
 * the contract's own pattern is that a full toast sentence carries a period, a card label does
 * not).
 */
export function memoryQuestionLine(name, place) {
  const where = typeof place === 'string' && place.trim() ? place.trim() : 'a place';
  return `${firstName(name)} asks about ${where}`;
}

// 053 T011 fix (US2 5, R9): the asker's own view of a sent Hub question, wherever it shows --
// the Requests screen's Sent tab and the Home note.
export const OPEN_BUTTON = 'Open';

/**
 * "Waiting for <name>" / "<name> answered" (contracts/screens.md's "Sender's view" row). A
 * `declined` item (the recipient put it off) reads exactly like `pending` here -- the asker is
 * never told a question was put off, matching the phone's own privacy line for connection
 * requests ("Nobody is told if you decline").
 */
export function sentMemoryLine(item) {
  const name = firstName(item?.requestedFrom?.name);
  return item?.status === 'fulfilled' ? `${name} answered` : `Waiting for ${name}`;
}

/** "<name> answered your question." -- the Home note (contracts/screens.md's "Home note" row). */
export function memoryAnsweredNoteText(name) {
  return `${firstName(name)} answered your question.`;
}

/** "Requests 3 ›" on Family; with none waiting, no number: "Requests ›" (FR-026). */
export function requestsBannerLabel(count) {
  return Number.isFinite(count) && count > 0 ? `${REQUESTS_TITLE} ${count} \u203A` : `${REQUESTS_TITLE} \u203A`;
}

/**
 * The Home chip's visible label for Suggestions -- always just the base word now (068 T038,
 * FR-013): the waiting count moved off this label and onto a red `NotificationBadge` instead
 * (`suggestionsAccessibilityLabel` carries it for a screen reader). Kept as a function, not
 * collapsed to the plain constant, so a caller passing a count is not silently wrong.
 */
export function suggestionsChipLabel(base) {
  return base;
}

/**
 * What a screen reader hears for the Suggestions chip, carrying the waiting count the visible
 * label no longer shows (068 T038, FR-013): "Suggestions, 3 waiting", or just "Suggestions" at
 * 0, null, undefined, or an unreadable (negative/non-finite) count -- "cannot be read" reads the
 * same as "none waiting".
 */
export function suggestionsAccessibilityLabel(base, count) {
  return Number.isFinite(count) && count > 0 ? `${base}, ${count} waiting` : base;
}

// Counter-question (T044, FR-013): the two words do not fit; the sender changes their own or withdraws.
export const WITHDRAW_REQUEST_BUTTON = 'Withdraw request';

/**
 * Spec US3, as the web's: "Karim Haddad \u2014 your words don't match. You said Karim is your father. Karim says: "You're my sister.""
 * Ruling W-1: `yourWord` is what the other person is to you, `theirWord` is what you are to them, in their own voice.
 */
export function counterQuestionLine(fullName, yourWord, theirWord) {
  const first = firstName(fullName);
  const full = typeof fullName === 'string' && fullName.trim() ? fullName.trim() : first;
  return `${full} \u2014 your words don't match. You said ${first} is your ${wordText(yourWord) || RELATIONSHIP_WORDS.other}. `
    + `${first} says: \u201CYou're my ${wordText(theirWord) || RELATIONSHIP_WORDS.other}.\u201D`;
}

/** The mismatch button: "Change my word to parent". */
export function changeMyWordButton(word) {
  return `Change my word to ${word}`;
}

/** After a confirm whose words do not fit: "Lina will be asked to agree". */
export function willBeAskedToAgree(name) {
  return `${firstName(name)} will be asked to agree`;
}

// Invite sheet (T048, FR-001, FR-005b, FR-026c): exact email or FootPrint ID only -- no name search (FR-002).
export const INVITE_FAMILY_BUTTON = 'Invite family';
export const INVITE_FRIEND_BUTTON = 'Invite a friend';
export const SEND_INVITATION_BUTTON = 'Send invitation';
export const ADD_BY_EMAIL_OR_ID_HEADING = 'Already on FootPrint? Add by email or FootPrint ID';
export const IDENTIFIER_LABEL = 'Email or FootPrint ID';
export const THIS_PERSON_IS_MY_LABEL = 'This person is my:';
export const SKIP_WORD_TEXT = 'Skip';
export const SEND_REQUEST_BUTTON = 'Send request';
export const SENDING_TEXT = 'Sending\u2026';
export const REQUEST_SENT_TEXT = 'Request sent.';
export const REQUEST_SENT_EMAIL_TEXT = "Request sent. If they aren't on FootPrint yet, send them your invitation.";
export const DONE_BUTTON = 'Done';
export const SEND_SELF_TEXT = "You can't send a request to yourself.";
export const ALREADY_CONNECTED_TEXT = "You're already connected.";
export const TOO_MANY_REQUESTS_TEXT = "You've sent a lot of requests. Please wait a little, then try again.";
export const SEND_FAILED_TEXT = "Couldn't send the request \u2014 try again";

/** The sheet's title: "Invite family" or "Invite a friend". */
export function inviteTitle(kind) {
  return kind === 'friend' ? INVITE_FRIEND_BUTTON : INVITE_FAMILY_BUTTON;
}

/** The line shown for a send the server refused; any other failure says try again. */
export function sendErrorText(code) {
  switch (code) {
    case 'self': return SEND_SELF_TEXT;
    case 'too_many_waiting': return TOO_MANY_WAITING_TEXT;
    case 'already_connected': return ALREADY_CONNECTED_TEXT;
    case 'too_many_requests': return TOO_MANY_REQUESTS_TEXT;
    default: return SEND_FAILED_TEXT;
  }
}

// Send invitation (T053, FR-005a, FR-006, FR-006b): the link mode, the pre-written message and Send again.
export const THIS_PERSON_IS_MY_OPTIONAL_LABEL = 'This person is my (optional):';
export const FRIEND_CATEGORY_LABEL = 'Friend category (optional):';
export const SEND_AGAIN_BUTTON = 'Send again';
export const INVITATION_ALREADY_OPENED_TEXT = "That invitation was already opened, so it can't be sent again.";
export const INVITE_LINK_RULES_TEXT = 'It works once and lasts 7 days. You confirm who opened it.';
export const FRIEND_CATEGORY_CHOICES = [
  { category: 'Close', label: 'Close friend' },
  { category: 'Work', label: 'Work' },
  { category: 'School', label: 'School' },
  { category: 'Childhood', label: 'Childhood' },
  { category: 'Hobby', label: 'Hobby' },
  { category: 'Online', label: 'Online' },
];

/** The pre-written message: it names only the sender and FootPrint, with the link (contracts/invitation-link.md). */
export function invitationMessage(senderName, url) {
  const name = typeof senderName === 'string' && senderName.trim() ? senderName.trim() : 'Someone';
  return `${name} invited you to FootPrint. Join here: ${url}`;
}

// Claim card (T065, FR-007a): someone opened the sender's invitation link; the sender says whether it is who they meant.
export const CLAIM_YES_BUTTON = "Yes, that's them";
export const CLAIM_NOT_THEM_BUTTON = 'Not them';

/** "Dana M. opened your invitation. Is this who you meant?" */
export function claimLine(name) {
  return `${typeof name === 'string' && name.trim() ? name.trim() : 'Someone'} opened your invitation. Is this who you meant?`;
}

// Change of word (T056, FR-015, FR-032): propose a new word for my side, remove a confirmed relationship.
export const CHANGE_WORD_ROW = 'Change my word';
// 048: the ⋮ row on the phone is just "Remove" (contracts/screens.md); it replaces "Remove from family" / "Remove friend".
export const REMOVE_FAMILY_ROW = 'Remove';
export const REMOVE_FRIEND_ROW = 'Remove';
export const CHANGE_WORD_FAILED_TEXT = "Couldn't send that \u2014 try again";
export const REMOVE_FAILED_TEXT = "Couldn't remove \u2014 try again";
export const REMOVE_CONFIRM_BUTTON = 'Remove';

/** The sheet's title: "Change my word for Karim". */
export function changeWordTitle(name) {
  return `${CHANGE_WORD_ROW} for ${firstName(name)}`;
}

/** The sheet's one button: "Ask Karim". */
export function askButton(name) {
  return `Ask ${firstName(name)}`;
}

/** A proposal that waits for the other person: both current words stay until they confirm (FR-015). */
export function proposalWaitingLine(name, word) {
  return `Waiting for ${firstName(name)} to confirm: \u201CYou're my ${word}.\u201D Until then, both words stay as they are.`;
}

/** The confirmation before removing: both sides go, silently (FR-032). */
export function removeConfirmText(kind, name) {
  return kind === 'friend'
    ? `Remove ${firstName(name)} as a friend? You will no longer be connected, and ${firstName(name)} is not told.`
    : `Remove ${firstName(name)} from your family? You will no longer be connected, and ${firstName(name)} is not told.`;
}

/**
 * The line on a word-change card (US10, ruling W-1): the proposer's new word for the viewer, and the old one.
 * "Lina now says: "You're my step-father." (was: father)"
 */
export function wordChangeLine(name, proposedWord, theirWord) {
  const base = `${firstName(name)} now says: \u201CYou're my ${wordText(proposedWord)}.\u201D`;
  const was = wordText(theirWord);
  return was ? `${base} (was: ${was})` : base;
}

/** The word of the caller's own waiting proposal on a family link (`proposedRelationship` / `proposedCustomLabel`), or null. */
export function proposedWordOf(link) {
  if (typeof link?.proposedCustomLabel === 'string' && link.proposedCustomLabel.trim()) return link.proposedCustomLabel.trim();
  const rel = link?.proposedRelationship;
  if (rel === null || rel === undefined || rel === 'Other') return null;
  return FAMILY_WORD_CHOICES.find((c) => c.relationship === rel)?.word ?? null;
}

// 048 T024: the why sheet, its second step and the done lines (contracts/screens.md). "X" is the first name; no gendered words.
export const REMOVE_WRONG_PERSON_CHOICE = 'I added the wrong person';
export const REMOVE_ENDED_CHOICE = 'End the connection';
export const REMOVE_ENDED_DETAIL = 'You both keep what was already shared. Nothing new is shared.';
export const REMOVE_SURE_TITLE = 'Are you sure it was the wrong person?';
export const REMOVE_SURE_YES = 'Yes, wrong person';
export const REMOVED_WRONG_PERSON_DONE = "Removed. You won't see each other's memories.";
export const REMOVED_ENDED_DONE = 'Removed. You both keep what was already shared.';
export const CHOSEN_PEOPLE_LABEL = 'Chosen people';

const fullNameOf = (name) => (typeof name === 'string' && name.trim() ? name.trim() : 'this person');

/** "Remove Karim Haddad?" */
export function removeWhyTitle(name) {
  return `Remove ${fullNameOf(name)}?`;
}

/** The phone's question under the title: the web's "Why are you removing X?" is not asked here. */
export function removeWhyQuestion(name) {
  return `${firstName(name)} isn't told which you pick.`;
}

export function removeWrongPersonDetail(name) {
  const x = firstName(name);
  return `${x} stops seeing everything you shared, you stop seeing what ${x} shared, and ${x}'s comments on your memories are hidden.`;
}

export function removeSureBody(name) {
  const x = firstName(name);
  return `${x} will no longer see anything you shared, and you won't see ${x}'s. If you both connect again, it all comes back.`;
}

/** "Removed. Karim is still your friend." / "... your family." -- End the connection while the other link remains. */
export function removedStillConnected(name, stillConnected) {
  return `Removed. ${firstName(name)} is still your ${stillConnected === 'family' ? 'family' : 'friend'}.`;
}

/** "Block Karim Haddad?" */
export function blockConfirmTitle(name) {
  return `Block ${fullNameOf(name)}?`;
}

export function blockConfirmBody(name) {
  const x = firstName(name);
  return `You won't see each other's memories or comments, and ${x} can't find you or send you requests. ${x} isn't told.`;
}

// 072 T027 (US7, R10): suggested corrections to a box someone added by hand, in the same Requests lists.
export const SUGGESTION_BUSY_TEXT = 'One moment\u2026';
export const SUGGESTION_FAILED_TEXT = "Couldn't answer \u2014 try again";
export const SUGGESTION_ANSWERED_TEXT = 'This was already answered.';
export const SUGGESTION_NO_LONGER_FITS_TEXT = 'These years no longer fit the box as it is now. You can decline it.';
export const SUGGESTION_BOX_GONE_TEXT = 'That box was deleted, so there is nothing to change.';
export const SUGGESTION_OFFLINE_TEXT = 'A connection is needed to answer.';

/** Plain words for a failed accept or decline (`err.status`, `err.reason`), or `null` when it was just a failure. */
export function suggestionErrorText(err) {
  if (err?.offline) return SUGGESTION_OFFLINE_TEXT;
  if (err?.status === 409) {
    if (err.reason === 'no_longer_fits') return SUGGESTION_NO_LONGER_FITS_TEXT;
    if (err.reason === 'box_gone') return SUGGESTION_BOX_GONE_TEXT;
    if (err.reason === 'answered') return SUGGESTION_ANSWERED_TEXT;
  }
  return SUGGESTION_FAILED_TEXT;
}

const first = (name) => String(name || '').trim() || 'Someone';

/** "Mira suggests a correction to Hamza". */
export function suggestionLine(item) {
  return `${first(item?.fromName)} suggests a correction to ${item?.boxName || 'a box'}`;
}

/** The lines "Born: now 1921, suggested 1923" for each suggested field. `current` (the box now) beats `before` (what the sender saw). */
export function suggestionChangeLines(item) {
  const changes = item?.changes || {};
  const now = item?.current || item?.before || {};
  const shown = (v) => (v === undefined || v === null || v === 0 || v === '' ? 'not set' : String(v));
  const lines = [];
  if (changes.name !== undefined) lines.push(`Name: now ${shown(now.name)}, suggested ${shown(changes.name)}`);
  if (changes.birthYear !== undefined) lines.push(`Born: now ${shown(now.birthYear)}, suggested ${shown(changes.birthYear)}`);
  if (changes.deathYear !== undefined) lines.push(`Died: now ${shown(now.deathYear)}, suggested ${shown(changes.deathYear)}`);
  else if (changes.hasDied !== undefined) lines.push(`Has died: now ${now.hasDied ? 'yes' : 'no'}, suggested ${changes.hasDied ? 'yes' : 'no'}`);
  return lines;
}

/** The sender's view: waiting, or the adder's answer. */
export function sentSuggestionLine(item) {
  const to = first(item?.toName);
  const box = item?.boxName || 'a box';
  if (item?.status === 'accepted') return `${to} accepted your correction to ${box}. The box now shows it.`;
  if (item?.status === 'declined') return `${to} declined your correction to ${box}. The box is unchanged.`;
  return `Waiting for ${to} to answer your correction to ${box}`;
}
