/**
 * 036 T005 (research R7): `timelineChanges.js` -- the tiny in-app pub/sub a write announces
 * itself through, so every Timeline cache (Generations today, Same Year from Task 6) can hear
 * "something changed" and refetch what it holds. These are direct unit tests of the three
 * primitives themselves (announce/subscribe/unsubscribe); `useTimelineData.test.js` covers the
 * integration -- what a real `useTimelineYear` cache does once it hears an announcement.
 */

import {
  announceTimelineChange,
  subscribeToTimelineChanges,
  unsubscribeFromTimelineChanges,
} from '../timelineChanges';

describe('timelineChanges', () => {
  it('calls every subscribed listener, with no arguments, on announce', () => {
    const a = jest.fn();
    const b = jest.fn();
    subscribeToTimelineChanges(a);
    subscribeToTimelineChanges(b);

    announceTimelineChange();

    expect(a).toHaveBeenCalledTimes(1);
    expect(a).toHaveBeenCalledWith();
    expect(b).toHaveBeenCalledTimes(1);

    unsubscribeFromTimelineChanges(a);
    unsubscribeFromTimelineChanges(b);
  });

  it('stops calling a listener once it has been unsubscribed', () => {
    const a = jest.fn();
    subscribeToTimelineChanges(a);
    unsubscribeFromTimelineChanges(a);

    announceTimelineChange();

    expect(a).not.toHaveBeenCalled();
  });

  it('subscribing the same listener twice still calls it once per announce, not twice', () => {
    const a = jest.fn();
    subscribeToTimelineChanges(a);
    subscribeToTimelineChanges(a);

    announceTimelineChange();

    expect(a).toHaveBeenCalledTimes(1);
    unsubscribeFromTimelineChanges(a);
  });

  it('unsubscribing a listener that was never subscribed is a harmless no-op', () => {
    const a = jest.fn();
    expect(() => unsubscribeFromTimelineChanges(a)).not.toThrow();
  });

  it('announcing with no subscribers at all does nothing and does not throw', () => {
    expect(() => announceTimelineChange()).not.toThrow();
  });
});
