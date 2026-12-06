/**
 * A `Date` that is west of Greenwich whatever zone the process is in (036, CI fix for PR #70).
 *
 * <p>
 * Same Year's "civil dates under a negative UTC offset" blocks exist to prove that nothing in
 * `sameYearModel` reads a `Date`'s local fields: west of Greenwich, `new Date('2019-01-01')`
 * reads back as 31 December 2018, which would move a New Year's morning memory into the previous
 * December (root `CLAUDE.md`: "A civil date is a day, not an instant").
 * </p>
 *
 * <p>
 * Those blocks used to get their negative offset from `process.env.TZ = 'America/Los_Angeles'` at
 * the test file's module top. <b>That assignment does nothing</b> -- jest's sandbox gives each
 * file a `process` whose `env` is an ordinary object, so the write never reaches the real
 * environment store whose setter is what drops V8's cached zone (`jest.config.js` has the
 * measurements). The blocks' own guard test caught it, but only on a UTC machine: on a laptop
 * already sitting in `America/Chicago` the guard passed for a reason that had nothing to do with
 * the pin, and on a GitHub runner it failed.
 * </p>
 *
 * <p>
 * The zone is now pinned for real, in the environment, by `jest.config.js`. This double is the
 * second half of the answer: it makes the premise <b>true by construction rather than by
 * ambient configuration</b>, so the blocks keep their teeth under any zone -- including the `UTC`
 * and `Pacific/Auckland` runs `scripts/test-tz.mjs --all` does, which a block depending on the
 * ambient zone would simply fail. It is the same idiom those files already use one block later
 * for `ForbiddenDate`, and the one `periodDate.test.js` chose when it hit this in the first
 * place: substitute `Date`, do not hope for a zone.
 * </p>
 *
 * <p>
 * <b>Its limits, deliberately.</b> Only the local-field getters are shifted -- the ones that can
 * move a civil date. `toString`, `toLocaleDateString` and the local setters are the real ones, so
 * code reading a day out of those is not caught here. The block that follows in each file removes
 * `Date` altogether, which catches any use of it at all; the two together are the complete check,
 * and this half is the one that runs the real code path with a real `Date` present.
 * </p>
 */

/** UTC-8: `America/Los_Angeles` in winter, and the offset the three suites were written for. */
export const WEST_OF_GREENWICH_OFFSET_MINUTES = 8 * 60;

const OFFSET_MS = WEST_OF_GREENWICH_OFFSET_MINUTES * 60 * 1000;

/**
 * Captured at import time -- before any test file swaps `global.Date` -- so the shift is always
 * computed with a real `Date` even inside a block that has replaced the global one.
 */
const RealDate = Date;

export class WestOfGreenwichDate extends RealDate {
  /**
   * The same instant moved back by the offset, so that reading its <i>UTC</i> fields gives the
   * local fields of a place eight hours west. A fixed offset and no DST: these suites care only
   * that the sign is negative.
   */
  atLocalWallClock() {
    return new RealDate(this.getTime() - OFFSET_MS);
  }

  getFullYear() { return this.atLocalWallClock().getUTCFullYear(); }

  getMonth() { return this.atLocalWallClock().getUTCMonth(); }

  getDate() { return this.atLocalWallClock().getUTCDate(); }

  getDay() { return this.atLocalWallClock().getUTCDay(); }

  getHours() { return this.atLocalWallClock().getUTCHours(); }

  getMinutes() { return this.atLocalWallClock().getUTCMinutes(); }

  getSeconds() { return this.atLocalWallClock().getUTCSeconds(); }

  getMilliseconds() { return this.atLocalWallClock().getUTCMilliseconds(); }

  /** Positive minutes for a zone behind UTC, as the real `Date` reports it. */
  getTimezoneOffset() { return WEST_OF_GREENWICH_OFFSET_MINUTES; }
}

/** The real `Date`, for a block that has to put it back. */
export const RealDateConstructor = RealDate;
