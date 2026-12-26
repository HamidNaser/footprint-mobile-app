/**
 * 092 T012 (FR-017): which person's actions are open in New Friends, one at a time.
 *
 * The key is `<place>:<friendId>` (data-model.md): place is `card` (the List), a group id (a Tree
 * box) or `ungrouped`, so the same friend in two places is two keys. Opening another closes the
 * first; pressing the same dots again closes; a tab change closes. Android Back closes while the
 * screen is focused (the listener is added on focus and removed on blur) and handles the press
 * only while something is open, otherwise it passes through.
 *
 * 088's `useInlineActionsState` is bound to Family's menu, households and remove follow-up, so it
 * is not reused; this is the small friend-only counterpart, with the same BackHandler and
 * `useFocusEffect` approach. T013 wires it into the view.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

export const openKeyOf = (placeKey, friendId) => `${placeKey}:${friendId}`;

export function useOpenActions(tab) {
  const [openKey, setOpenKey] = useState(null);
  const openRef = useRef(openKey);
  openRef.current = openKey;

  const close = useCallback(() => setOpenKey(null), []);

  const toggle = useCallback((placeKey, friendId) => {
    const key = openKeyOf(placeKey, friendId);
    setOpenKey((current) => (current === key ? null : key));
  }, []);

  const isOpen = useCallback(
    (placeKey, friendId) => openKey === openKeyOf(placeKey, friendId),
    [openKey],
  );

  // A tab change closes whatever is open.
  useEffect(() => { setOpenKey(null); }, [tab]);

  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (openRef.current) {
        setOpenKey(null);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, []));

  return { openKey, isOpen, toggle, close };
}
