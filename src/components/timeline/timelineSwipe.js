/**
 * 036 T022 -- the Timeline tab's sideways swipe between years, as one rule shared by both sides
 * (FR-024, and 033's own FR-005).
 *
 * <p>
 * <b>This file is a move, not a new behaviour.</b> Everything in it was `screens/TimelineScreen.js`'s
 * own: `isClearlyHorizontalDrag` and the three thresholds were declared there by 033 T025 and are
 * reproduced here unchanged, down to the numbers and the comparisons. `tasks.md` asks for exactly
 * that move ("move `isClearlyHorizontalDrag` and the swipe distances from `screens/TimelineScreen.js`
 * to `tl/timelineSwipe.js` and use them for a sideways swipe on the list to the neighbouring year"),
 * and names the acceptance bar for it: <b>`screens/__tests__/TimelineScreen.moving.test.js` passes
 * unchanged.</b> That file exercises the rule through the screen's own swipe region, so it can only
 * keep passing if the move really changed nothing.
 * </p>
 * <p>
 * The reason to share rather than copy is the one FR-024 creates: Same year's open year page now has
 * a sideways swipe of its own ("‹ › beside the year, <b>and a sideways swipe on the list</b>, MUST
 * go to the previous or next year in which a chosen person has something"). Two copies of a
 * threshold are two gestures that feel different on the same screen, and nothing would ever fail to
 * say so -- the same argument `SameYearHeader.js` makes for its arrows stepping by the very
 * functions `stepYear` steps by.
 * </p>
 *
 * <h3>The judgment calls, which are 033 T025's and are kept</h3>
 * <p>
 * Reproduced from `TimelineScreen.js`'s own header, because they are the reason the numbers are
 * what they are:
 * </p>
 * <ul>
 *   <li><b>The claim threshold.</b> Neither `spec.md` nor `plan.md` names a pixel value.
 *   {@link isClearlyHorizontalDrag} borrows `DateSwipeContainer.js`'s own claim check (`dx > 10`, a
 *   minimum travel before a gesture is even considered) but tightens the horizontal-dominance test
 *   from "`abs(dx) > abs(dy)`" to "`abs(dx) > abs(dy) * 1.5`" -- `DateSwipeContainer`'s own list is
 *   a day's worth of entries, short and rarely the whole screen, where both of this rule's callers
 *   are routinely taller than the screen. An accidental claim there costs more (a scroll the finger
 *   meant to be vertical silently changes the year instead) and is worth guarding a little harder
 *   against a merely-diagonal drag.</li>
 *   <li><b>Claim early, commit late.</b> `onMoveShouldSetPanResponder` claims the gesture the moment
 *   it is clearly horizontal (so it does not lose the responder race to the list's own native
 *   vertical scroll by waiting too long), but `onPanResponderRelease` only acts once the released
 *   gesture also travelled {@link SWIPE_STEP_MIN_DISTANCE} -- a claimed drag let go almost
 *   immediately (a touch that wobbled a few pixels sideways before the finger lifted) changes
 *   nothing.</li>
 *   <li><b>Direction.</b> A leftward swipe (negative `dx`) moves to the <i>next</i> year, a
 *   rightward swipe (positive `dx`) to the <i>previous</i> one -- the content follows the finger.
 *   Both callers pass the same pair of callbacks in the same two slots, so the two sides can never
 *   swipe opposite ways.</li>
 *   <li><b>Not provable by the builder.</b> `plan.md`'s own "Not provable by the builder" list names
 *   the swipe by name: whether 60px reads as a deliberate swipe rather than a flick or a stutter
 *   cannot be settled by a unit test. Both this file's tests and `TimelineScreen.moving.test.js`
 *   exercise the decision functions with synthetic gesture state, never a simulated finger.</li>
 * </ul>
 *
 * <h3>⚠ This file does not call `PanResponder.create`, deliberately</h3>
 * <p>
 * {@link yearSwipePanConfig} returns the plain configuration object, and each caller passes it to
 * `PanResponder.create` itself. Two reasons, both load-bearing:
 * </p>
 * <ul>
 *   <li>a `PanResponder` built here would be built at import time or per call with no view to
 *   attach to, and the caller is the only one that knows <i>when</i> it may be rebuilt --
 *   `PanResponder`'s handlers are plain closures, so rebuilding them on every render reads a stale
 *   year the moment a sibling state update re-renders mid-gesture. Both callers therefore hold their
 *   own responder in a ref and keep its closures current their own way (`TimelineScreen.js` rebuilds
 *   on a guard string; `SameYear.js` builds once and reads through a ref);</li>
 *   <li><b>the existing tests depend on it.</b> `TimelineScreen.moving.test.js` mocks
 *   `PanResponder.create` to hand the config object straight back as `panHandlers`, so that the
 *   claim and release decisions are directly callable with a synthetic `gestureState`. Creating the
 *   responder in here instead of at the call site would still be mocked (same module), but moving
 *   the call out of the screen is a change that file has no reason to tolerate -- and "passes
 *   unchanged" is this task's own bar.</li>
 * </ul>
 */

/** Minimum horizontal travel, in px, before a drag is even considered -- `DateSwipeContainer.js`'s
 * own claim check uses the same number. */
export const SWIPE_CLAIM_MIN_DISTANCE = 10;

/** How far horizontal travel must exceed vertical travel before a drag is claimed as the swipe,
 * rather than a vertical (or diagonal) scroll of the list underneath. */
export const SWIPE_CLAIM_HORIZONTAL_MARGIN = 1.5;

/** How far a released gesture must have travelled, beyond the claim threshold above, before it
 * actually changes the year -- "claim early, commit late" (see this file's header). */
export const SWIPE_STEP_MIN_DISTANCE = 60;

/**
 * Whether `gestureState` is a clearly horizontal drag -- the one rule both the claim
 * (`onMoveShouldSetPanResponder`) and the release (`onPanResponderRelease`) checks share, so they
 * can never disagree about what counts as "sideways".
 *
 * @param {{dx?: number, dy?: number}} [gestureState]
 * @returns {boolean}
 */
export function isClearlyHorizontalDrag(gestureState) {
  const dx = Math.abs(gestureState?.dx ?? 0);
  const dy = Math.abs(gestureState?.dy ?? 0);
  return dx > SWIPE_CLAIM_MIN_DISTANCE && dx > dy * SWIPE_CLAIM_HORIZONTAL_MARGIN;
}

/**
 * The `PanResponder` configuration for a sideways swipe between years, for the caller to hand to
 * `PanResponder.create` (see this file's header for why it is not created here).
 *
 * <p>
 * Neither callback is given a direction or a year: resolving which year "next" actually is belongs
 * to whoever owns the list of years -- `YearHeader.neighboursOf` on Generations,
 * `sameYearModel`'s own `previousYearWithSomething`/`nextYearWithSomething` on Same year, which is
 * a genuinely different rule (`SameYearHeader.js`'s own header says why). Resolving it inside the
 * callback, at release, is also what keeps a swipe from acting on the year that was open when the
 * responder was built.
 * </p>
 *
 * @param {object} [handlers]
 * @param {() => void} [handlers.onPrevious] a rightward swipe: the previous year.
 * @param {() => void} [handlers.onNext] a leftward swipe: the next year.
 * @returns {object} a `PanResponder.create` configuration object.
 */
export function yearSwipePanConfig(handlers) {
  const { onPrevious, onNext } = handlers || {};
  return {
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_evt, gestureState) => isClearlyHorizontalDrag(gestureState),
    onPanResponderRelease: (_evt, gestureState) => {
      if (!isClearlyHorizontalDrag(gestureState)) return;
      if (Math.abs(gestureState.dx) < SWIPE_STEP_MIN_DISTANCE) return;
      if (gestureState.dx < 0) onNext?.();
      else onPrevious?.();
    },
  };
}

export default {
  SWIPE_CLAIM_MIN_DISTANCE,
  SWIPE_CLAIM_HORIZONTAL_MARGIN,
  SWIPE_STEP_MIN_DISTANCE,
  isClearlyHorizontalDrag,
  yearSwipePanConfig,
};
