/**
 * The ⋮ sheet's choices for a person on the Family screen.
 *
 * Pulled out as a plain function with no React Native import, so the rule can be tested
 * directly -- same reason as `familyTapRouting.js` in this directory. Getting this wrong
 * shows (or hides) a button nobody should, or should not, have: offering "View profile" to
 * someone with no connection, or hiding the reason a family is private, is a privacy leak
 * disguised as a UI bug.
 *
 * Mirrors web's `PersonMenu` (032's `contracts/web-profile-view.md`), with two deliberate
 * differences carried by research R4/R6 for this feature:
 * - while `access` is still loading, the phone shows no "Checking…" reason at all --
 *   `contracts/phone-screens.md`'s Wording list has no such string, unlike web's menu;
 * - when `access` answers `cannotCheck`, the phone leaves both choices enabled rather than
 *   greying them: the advisory check could not be done, but the real request still fails
 *   closed (R6), so the menu does not need to guess.
 *
 * @param {object} args
 * @param {object} [args.person] - `{ name, linkedUserId, gender }`; `gender` is `'male'`,
 *   `'female'`, or absent/null for unknown.
 * @param {boolean} args.isCentre - true when `person` is the one heading the family on screen.
 * @param {boolean} args.isSignedIn - true when `person` is the viewer themselves.
 * @param {boolean} [args.canEdit] - 072 T015: the viewer typed this box themselves (adds the `editBox` row).
 * @param {boolean} [args.canSuggest] - 072 T027: the box was typed by someone else (adds the `suggestBox` row, never `editBox`).
 * @param {boolean} [args.joined] - 072 T024: the person is the result of a join the viewer owns a box of (adds the `joinedInto` row).
 * @param {{id: string}|null} [args.link] - 039 T056: the viewer's confirmed family link to `person`, once known;
 *   Change my word and Remove from family are offered only with it (never for a person the viewer is not linked to).
 * @param {('ok'|'notFound'|'cannotCheck')|{status: string, canViewProfile?: boolean,
 *   canOpenFamily?: boolean}|null|undefined} args.access - `FamilyService.getFamilyAccess`'s
 *   result, or `null`/`undefined` while it is still loading.
 * @returns {{kind: 'viewProfile'|'viewDetails'|'showFamily'|'changeWord'|'removeFamily'|'block', enabled: boolean, reason: (string|null)}[]}
 */
export function menuFor({ person, isCentre, isSignedIn, access, link, canEdit = false, canSuggest = false, joined = false }) {
  // FR-001/research R4: the signed-in person's own card gets no ⋮ at all -- a menu with
  // nothing to offer about yourself.
  if (isSignedIn) return [];

  const hasAccount = Boolean(person?.linkedUserId);
  const first = firstName(person?.name);
  const rows = [];

  // FR-003: View profile for an account, View details for none. View details carries no
  // reason to grey it -- there is nothing to connect to without an account.
  if (hasAccount) {
    rows.push(viewProfileRow(first, access));
  } else {
    rows.push({ kind: 'viewDetails', enabled: true, reason: null });
  }

  // 072 T015 (US7.5): the viewer's own hand-added box can be edited; never offered on anyone else's.
  if (canEdit) {
    rows.push({ kind: 'editBox', enabled: true, reason: null });
  }

  // 072 T027 (US7.1): someone else's hand-added box can only be corrected by a suggestion the adder answers.
  if (canSuggest && !canEdit) {
    rows.push({ kind: 'suggestBox', enabled: true, reason: null });
  }

  // 072 T024 (US4.6): a joined person's page keeps the way back to "Joined into one person".
  if (joined) {
    rows.push({ kind: 'joinedInto', enabled: true, reason: null });
  }

  // FR-004: "Show First's family" for anyone other than the centre -- never drawn, not even
  // greyed, for the person already heading the family on screen.
  if (!isCentre) {
    rows.push(showFamilyRow(first, person, hasAccount, access));
  }

  // 039 T056 (FR-015, FR-032): Change my word and Remove from family, for a confirmed family link only.
  if (hasAccount && link?.id) {
    rows.push({ kind: 'changeWord', enabled: true, reason: null });
    rows.push({ kind: 'removeFamily', enabled: true, reason: null });
  }

  // 039 T034 (FR-022): Block, last, for a person with an account -- there is nobody to block without one.
  if (hasAccount) {
    rows.push({ kind: 'block', enabled: true, reason: null });
  }

  return rows;
}

/**
 * The reason "Show First's family" is greyed when the person's own setting does not admit
 * the viewer (FR-004). Exported so the pronoun rule -- "his"/"her" from `gender`, "their"
 * otherwise -- is testable on its own.
 *
 * @param {string} name - the name to use in the sentence (the sheet always passes a first name).
 * @param {('male'|'female')|null|undefined} gender
 * @returns {string}
 */
export function familyPrivateReason(name, gender) {
  return `${name} keeps ${pronoun(gender)} family private`;
}

function pronoun(gender) {
  if (gender === 'male') return 'his';
  if (gender === 'female') return 'her';
  return 'their';
}

/**
 * The reason "View profile" is greyed when the viewer has no confirmed link to the person
 * (`viewProfileRow`). Exported (038-Q3) so the same wording can distinguish a real "View
 * profile"/"Show First's family" request that fails for this reason from one that fails for a
 * technical one, after an advisory `access` check that could not tell in advance.
 *
 * @param {string} name
 * @returns {string}
 */
export function notConnectedReason(name) {
  return `You're not connected to ${name}`;
}

/**
 * The reason "Show First's family" is greyed when the person has no FootPrint account
 * (`showFamilyRow`). Exported (038-Q3) for the same reason as `notConnectedReason`.
 *
 * @param {string} name
 * @returns {string}
 */
export function notOnFootPrintReason(name) {
  return `${name} isn't on FootPrint`;
}

function firstName(name) {
  return (name || '').split(' ')[0] || 'this person';
}

/**
 * While `access` has not yet answered (`null`/`undefined`), both advisory choices are
 * disabled with no reason -- there is nothing to say yet, and nothing wrong either.
 */
function isLoading(access) {
  return access === null || access === undefined;
}

function viewProfileRow(first, access) {
  if (isLoading(access)) {
    return { kind: 'viewProfile', enabled: false, reason: null };
  }

  if (access.status === 'ok' && access.canViewProfile === false) {
    return { kind: 'viewProfile', enabled: false, reason: notConnectedReason(first) };
  }

  // `status === 'ok'` with `canViewProfile` true, or any other status (including
  // `cannotCheck`) -- enabled, and the real request decides (research R6).
  return { kind: 'viewProfile', enabled: true, reason: null };
}

function showFamilyRow(first, person, hasAccount, access) {
  if (!hasAccount) {
    return { kind: 'showFamily', enabled: false, reason: notOnFootPrintReason(first) };
  }

  if (isLoading(access)) {
    return { kind: 'showFamily', enabled: false, reason: null };
  }

  if (access.status === 'ok' && access.canOpenFamily === false) {
    return {
      kind: 'showFamily',
      enabled: false,
      reason: familyPrivateReason(first, person?.gender),
    };
  }

  return { kind: 'showFamily', enabled: true, reason: null };
}

export default menuFor;
