/**
 * useFinishedClosing (052) -- tells `onClosed` once a sheet (a Modal) has *finished* closing, so
 * whatever comes next (an alert, another sheet) is never raised while it is still sliding away: iOS
 * can silently drop an alert or a second Modal presented then.
 *
 * On iOS the sheet stays mounted, hidden (`lingering`), until the Modal's own `onDismiss` (or,
 * should that never come, a short fallback); elsewhere it is taken away at once and `onClosed`
 * follows after that. Told exactly once. Opened again or taken away first: never told. Without
 * `onClosed`, closed means gone at once.
 *
 * @param {boolean} visible
 * @param {(() => void) | undefined} onClosed
 * @returns {{ lingering: boolean, onDismiss: () => void }} keep the Modal mounted (hidden) while
 *   `lingering`, and pass `onDismiss` to it.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

/** iOS: if the Modal never says it has gone, `onClosed` is told after this long anyway. */
const DISMISS_FALLBACK_MS = 1000;

export default function useFinishedClosing(visible, onClosed) {
  // Closing, but not yet finished closing (only when someone waits for it). Set in the same render
  // that hides the sheet, so on iOS the very same Modal stays mounted to say when it has gone.
  const [closing, setClosing] = useState(false);
  const [prevVisible, setPrevVisible] = useState(visible);
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    setClosing(!visible && typeof onClosed === 'function');
  }
  const onClosedRef = useRef(onClosed);
  onClosedRef.current = onClosed;
  const finishClosing = useRef(null);
  useEffect(() => {
    if (!closing) return undefined;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      setClosing(false);
      onClosedRef.current?.();
    };
    finishClosing.current = finish;
    const timer = setTimeout(finish, Platform.OS === 'ios' ? DISMISS_FALLBACK_MS : 0);
    return () => {
      done = true;
      clearTimeout(timer);
      if (finishClosing.current === finish) finishClosing.current = null;
    };
  }, [closing]);

  const onDismiss = useCallback(() => finishClosing.current?.(), []);
  return { lingering: !visible && closing && Platform.OS === 'ios', onDismiss };
}
