/**
 * 036 T022 -- `tl/timelineSwipe.js`: the sideways-swipe rule, moved out of
 * `screens/TimelineScreen.js` so that both sides of the Timeline tab step years by the same
 * gesture (FR-024, and 033's own FR-005).
 *
 * <p>
 * <b>This is a move, not a new rule.</b> Everything pinned here was already true of
 * `TimelineScreen.js`'s own `isClearlyHorizontalDrag` and its three thresholds -- and
 * `screens/__tests__/TimelineScreen.moving.test.js`, which exercises exactly that behaviour
 * through the screen, passes unchanged. What this file adds is the rule stated once, directly,
 * where a second caller can read it: the numbers are now a shared contract rather than one
 * screen's private constants, so a change to them is a change to both sides at once and is worth
 * a test of its own.
 * </p>
 *
 * <p>
 * The release half ({@link yearSwipePanConfig}) is pinned as the <i>decision</i> -- which of the
 * two callbacks a given gesture calls -- never as a simulated finger. `plan.md`'s own "Not
 * provable by the builder" list names the swipe by name: whether 60px reads as a deliberate swipe
 * cannot be tested here, only on a device.
 * </p>
 */

import {
  SWIPE_CLAIM_HORIZONTAL_MARGIN,
  SWIPE_CLAIM_MIN_DISTANCE,
  SWIPE_STEP_MIN_DISTANCE,
  isClearlyHorizontalDrag,
  yearSwipePanConfig,
} from '../timelineSwipe';

describe('the thresholds (033 T025 judgment calls, kept exactly)', () => {
  it('keeps the three numbers the screen used, so the moved rule is the same rule', () => {
    expect(SWIPE_CLAIM_MIN_DISTANCE).toBe(10);
    expect(SWIPE_CLAIM_HORIZONTAL_MARGIN).toBe(1.5);
    expect(SWIPE_STEP_MIN_DISTANCE).toBe(60);
  });
});

describe('isClearlyHorizontalDrag', () => {
  it('claims a clearly horizontal drag, either way', () => {
    expect(isClearlyHorizontalDrag({ dx: 80, dy: 4 })).toBe(true);
    expect(isClearlyHorizontalDrag({ dx: -80, dy: 4 })).toBe(true);
  });

  it('does not claim a vertical drag -- the list underneath keeps scrolling', () => {
    expect(isClearlyHorizontalDrag({ dx: 2, dy: 120 })).toBe(false);
  });

  it('does not claim a drag that has not yet travelled the minimum distance', () => {
    expect(isClearlyHorizontalDrag({ dx: SWIPE_CLAIM_MIN_DISTANCE, dy: 0 })).toBe(false);
    expect(isClearlyHorizontalDrag({ dx: SWIPE_CLAIM_MIN_DISTANCE + 1, dy: 0 })).toBe(true);
  });

  it('does not claim a merely-diagonal drag that does not clearly dominate horizontally', () => {
    // 40 sideways against 30 down: horizontal, but not by the 1.5x margin.
    expect(isClearlyHorizontalDrag({ dx: 40, dy: 30 })).toBe(false);
    expect(isClearlyHorizontalDrag({ dx: 60, dy: 30 })).toBe(true);
  });

  it('treats a missing gesture state as no drag at all, rather than throwing', () => {
    expect(isClearlyHorizontalDrag(undefined)).toBe(false);
    expect(isClearlyHorizontalDrag({})).toBe(false);
  });
});

describe('yearSwipePanConfig', () => {
  const build = () => {
    const onPrevious = jest.fn();
    const onNext = jest.fn();
    return { onPrevious, onNext, config: yearSwipePanConfig({ onPrevious, onNext }) };
  };

  it('never claims a gesture on touch down -- only once it is clearly horizontal', () => {
    const { config } = build();

    expect(config.onStartShouldSetPanResponder()).toBe(false);
    expect(config.onMoveShouldSetPanResponder({}, { dx: 80, dy: 4 })).toBe(true);
    expect(config.onMoveShouldSetPanResponder({}, { dx: 2, dy: 120 })).toBe(false);
  });

  it('a leftward swipe goes to the next year, a rightward one to the previous', () => {
    const { onPrevious, onNext, config } = build();

    config.onPanResponderRelease({}, { dx: -80, dy: 4 });
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(onPrevious).not.toHaveBeenCalled();

    config.onPanResponderRelease({}, { dx: 80, dy: 4 });
    expect(onPrevious).toHaveBeenCalledTimes(1);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('claims early and commits late: a wobble past the claim distance changes nothing', () => {
    const { onPrevious, onNext, config } = build();

    const wobble = { dx: SWIPE_STEP_MIN_DISTANCE - 1, dy: 2 };
    expect(config.onMoveShouldSetPanResponder({}, wobble)).toBe(true);
    config.onPanResponderRelease({}, wobble);

    expect(onPrevious).not.toHaveBeenCalled();
    expect(onNext).not.toHaveBeenCalled();
  });

  it('a released vertical drag does nothing, however far it travelled', () => {
    const { onPrevious, onNext, config } = build();

    config.onPanResponderRelease({}, { dx: 4, dy: 400 });

    expect(onPrevious).not.toHaveBeenCalled();
    expect(onNext).not.toHaveBeenCalled();
  });

  it('is safe with neither callback given -- a region that listens for nothing', () => {
    const config = yearSwipePanConfig();
    expect(() => config.onPanResponderRelease({}, { dx: -80, dy: 4 })).not.toThrow();
    expect(() => config.onPanResponderRelease({}, { dx: 80, dy: 4 })).not.toThrow();
  });
});
