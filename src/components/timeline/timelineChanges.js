/**
 * 036 T005 (research R7): a tiny in-app pub/sub, so a write made against one Timeline cache
 * (Generations today, wired in `TimelineScreen.js`; Same Year from Task 6) can tell every other
 * Timeline cache "something changed, go check again" -- `useTimelineData.js`'s own
 * `useTimelineYear` subscribes and refetches whatever it already has cached (see that file's
 * own header for what "refetch" means there: keep serving the last-ready answer, flagged
 * `isRefreshing`, never drop to a loading flash).
 *
 * <h3>Why this exists (R7)</h3>
 * Generations and Same Year each keep their own cache of a person's year data. A write made on
 * one side (a star, a hide, "Not for me", an edit) has no way to reach the other side's cache --
 * each `useTimelineYear` only ever knows about the fetches it itself made. This module is the
 * fix: a write's own screen calls `announceTimelineChange()` once the write has actually
 * succeeded (never optimistically, before the server has confirmed it), and every cache
 * currently mounted anywhere in the app hears it and refetches what it holds.
 *
 * <h3>Deliberately minimal</h3>
 * Three functions, no payload, no history of past announcements, no priority between listeners.
 * An announcement carries no information beyond "something changed, go check again" -- nothing
 * today needs more than that, since every listener already knows how to re-fetch its own cache
 * without being told which year or which field changed (the same "drop and refetch, never patch
 * locally" rule `useTimelineData.js`'s own `dropAndRefetchYear` already follows, and for the same
 * reason: a write's own response is not assumed to be the whole, current truth the way a fresh
 * read is). This is not an event bus: there is exactly one kind of event, and a listener is a
 * plain callback taking no arguments.
 */

/** Every currently subscribed listener. A plain `Set`, module-level: there is exactly one
 * timeline-wide announcement channel, not one per screen or per hook instance. */
const listeners = new Set();

/**
 * Tell every current subscriber that something changed. Call this once, right after a write has
 * actually succeeded.
 */
export function announceTimelineChange() {
  listeners.forEach((listener) => listener());
}

/**
 * Register `listener` (called with no arguments) on every future `announceTimelineChange()`,
 * until `unsubscribeFromTimelineChanges` is called with that same function. Subscribing the same
 * function twice has no additional effect -- `listeners` is a `Set`, so it is still called once
 * per announcement.
 */
export function subscribeToTimelineChanges(listener) {
  listeners.add(listener);
}

/**
 * Stop `listener` from being called on a future announcement. A harmless no-op if `listener` was
 * never subscribed, or was already unsubscribed.
 */
export function unsubscribeFromTimelineChanges(listener) {
  listeners.delete(listener);
}

export default { announceTimelineChange, subscribeToTimelineChanges, unsubscribeFromTimelineChanges };
