/**
 * 094 T005 -- the memory total a New Same year / Same age row shows in its count chip (FR-011,
 * FR-012, research R2). Pure: no React, no colour.
 *
 * Callers (`SameYearYears`, `SameAgeAges`) compute `total` with this and hand it to the row:
 *
 *   rowTotal(cards, { statuses, readerPending })
 *
 * - `cards`: the row's cards as today's builders make them (`{ count }`; a left-out or dropped
 *   column is `null`/blank, a gap card has `count: null`). Only `count` is read; a card without a
 *   positive whole count adds 0.
 * - `statuses`: the read status (`'ready' | 'loading' | 'failed'`, the same strings
 *   `SameYearStatus` and `SameAgeStatus` use) of every chosen, not-dropped column. Pass none for
 *   left-out or dropped columns. Anything but `'ready'` (including a missing status) holds every
 *   total back.
 * - `readerPending`: Same age only -- the reader is chosen and `readerState` is LOADING or FAILED,
 *   so a person with no birth year yet would be silently missing from the sum. Same year omits it.
 *
 * Returns the sum, or `null` when the sum is 0 or the totals are not ready (no chip).
 * `rowSum(cards)` and `totalsReady(statuses, readerPending)` are the two halves, exported too.
 */

/** Sum of the whole, positive `count`s on a row's cards. */
export function rowSum(cards) {
  if (!Array.isArray(cards)) return 0;
  let sum = 0;
  for (const card of cards) {
    const count = card?.count;
    if (Number.isInteger(count) && count > 0) sum += count;
  }
  return sum;
}

/** True when every chosen, not-dropped column's read is ready and the reader is not pending. */
export function totalsReady(statuses, readerPending = false) {
  if (readerPending) return false;
  return (statuses || []).every((status) => status === 'ready');
}

/** The row's total, or `null` for no chip. */
export function rowTotal(cards, { statuses = [], readerPending = false } = {}) {
  if (!totalsReady(statuses, readerPending)) return null;
  const sum = rowSum(cards);
  return sum > 0 ? sum : null;
}
