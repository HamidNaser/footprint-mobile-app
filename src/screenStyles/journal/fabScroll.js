/**
 * 103 T010 (FR-014): whether the New Journal "+" is showing, driven by the list's scroll. The button
 * lives in AppNavigator, outside the screen, so the two talk through this module.
 *
 * Shown at open; hidden once the list moves down past a small distance; shown again on a scroll up,
 * near the top, or at the end of the list. Stopping never changes it.
 */
const THRESHOLD = 24; // from the top: at or above this it is always shown
const JITTER = 4; // moves of this size or less are ignored
const END_SLACK = 24; // within this of the end counts as the end

let visible = true;
let lastY = 0;
const listeners = new Set();

function setVisible(next) {
  if (next === visible) return;
  visible = next;
  listeners.forEach((cb) => cb(visible));
}

export function getFabVisible() {
  return visible;
}

/** Calls `cb(visible)` on each change; returns the unsubscribe function. */
export function onFabVisible(cb) {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

/**
 * The Journal opened or was returned to: shown. `offset` is where the list is now (0 when it
 * opens); the next move is measured from it, so scrolling up from a kept place never reads as a
 * big move down.
 */
export function resetFab(offset = 0) {
  lastY = offset;
  setVisible(true);
}

/** The Journal list's `onScroll`. */
export function onJournalScroll(event) {
  const { contentOffset, contentSize, layoutMeasurement } = event?.nativeEvent || {};
  if (!contentOffset) return;
  const y = contentOffset.y;
  const dy = y - lastY;
  const atEnd = !!contentSize && !!layoutMeasurement
    && y + layoutMeasurement.height >= contentSize.height - END_SLACK;
  if (y <= THRESHOLD || atEnd) {
    setVisible(true);
  } else if (dy > JITTER) {
    setVisible(false);
  } else if (dy < -JITTER) {
    setVisible(true);
  }
  // Remember the offset only after a real move, so slow drift still adds up.
  if (Math.abs(dy) > JITTER || y <= THRESHOLD) lastY = y;
}
