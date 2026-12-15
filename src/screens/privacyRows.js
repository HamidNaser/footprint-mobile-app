/**
 * "Who can see each part of my profile?" rows, and the `ViewingBar`'s "shared as …" text
 * (038 T007, research R7, FR-021/FR-022, `data-model.md`).
 *
 * A plain function with no React Native import, same reasoning as `familyTapRouting.js`:
 * this repo has no React Native testing library, so a rule left inline in `MyPrivacyScreen`
 * (T023) would be untestable, and the ordering/presence rule here is exactly the kind of
 * thing worth guarding directly.
 *
 * Rows are drawn from a **fixed list and a fixed order** — `livesIn`, `birthday`,
 * `education`, `work`, `origins` — and a row is shown **only when its key is present** in
 * `profileVisibility` (FR-022). Today the server sends four; 037 adds the fifth (`origins`),
 * and this file does not need to change when it does — the row was always in the fixed list,
 * waiting for its key to show up. Extra or unrecognised keys produce no row of their own.
 */

const ROWS = [
  { key: 'livesIn', label: 'Lives in' },
  { key: 'birthday', label: 'Birthday' },
  { key: 'education', label: 'Education' },
  { key: 'work', label: 'Work' },
  { key: 'origins', label: 'Where you and your family come from' },
];

/**
 * @param {object} profileVisibility - e.g. `{ livesIn, birthday, education, work }`, or those
 *   four plus `origins` once 037 ships it — each value one of `OnlyMe` / `CloseFamily` /
 *   `FamilyAndFriends`, as the server holds it (FR-021).
 * @returns {{key: string, label: string, value: string}[]} rows in the fixed order, one per
 *   key actually present in `profileVisibility`
 */
export function privacyRows(profileVisibility) {
  const values = profileVisibility || {};

  return ROWS
    .filter((row) => Object.prototype.hasOwnProperty.call(values, row.key))
    .map((row) => ({ ...row, value: values[row.key] }));
}

/** `sharedAs` → the `ViewingBar`'s last words, My privacy's own labels (`data-model.md`). */
const SHARED_AS_LABELS = {
  CloseFamily: 'shared as Close family',
  AllConfirmedFamily: 'shared as All my confirmed family',
};

/**
 * `OnlyMe` is never seen by anyone else, since such a family is not opened — callers pass
 * only `CloseFamily` or `AllConfirmedFamily` in practice.
 *
 * @param {string} value - `sharedAs`, as `family/of/{id}` returns it
 * @returns {string|undefined} the bar's text, or `undefined` for anything not in the map
 */
export function sharedAsLabel(value) {
  return SHARED_AS_LABELS[value];
}
