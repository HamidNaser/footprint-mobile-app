/**
 * 088 T021 (FR-023): the person actions under the card in New Family, one at a time.
 *
 * `NewFamilyView` holds the open actions `{ rowKey, view }` (data-model.md "New view local state")
 * and hands them to `NewBranch` and `NewEveryone` through `InlineActionsContext`. `rowKey` is the
 * household plus the person, so the same person in two households is two keys. The rows, their
 * rules and greyed reasons, the details and the link are the screen's own menu state (`model.menu`,
 * Classic's `menuFor` and lookups), never recomputed here: opening calls the screen's own
 * `menu.open(person)` and closing its `menu.close()`.
 *
 * Tapping the same dots again closes, and Android Back closes while the Family screen is focused
 * (the listener is added on focus and removed on blur; it handles the press only while something
 * is open). When the row holding the open actions stops being drawn (a household collapsed or
 * reset, a tab switch, the row gone), the actions close too, so nothing invisible stays open.
 * The unplaced card's change-word area (`menu.wordTarget`, see `NewUnplaced`) counts as open for
 * Back, and closes when actions open.
 *
 * Remove: the request goes at once, but Classic's follow-up (the saved tree cleared, the family read
 * again, `menu.afterRemove`) waits until the result has been read: the actions closing for any
 * reason, or the view going away. A refresh before then could take the row, and the result with it.
 *
 * Without the provider (the picker preview, a body drawn on its own) the dots call the screen's
 * `menu.open` and nothing is drawn inline.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import { NewPersonActions } from '../../components/newLook/NewPersonActions';

export const InlineActionsContext = createContext(null);

export const rowKeyOf = (householdKey, personId) => `${householdKey}:${personId}`;

/** The drawn area; when it leaves the screen while still the open one, it says so. */
function RowArea({ rowKey, onGone, children }) {
  useEffect(() => () => onGone(rowKey), [rowKey, onGone]);
  return children;
}

/** The open actions, their toggle and the drawn area, for `NewFamilyView` to provide. */
export function useInlineActionsState(model) {
  const { menu, tree } = model;
  const [open, setOpen] = useState(null);
  const openRef = useRef(open);
  openRef.current = open;
  const menuClose = menu.close;
  const menuOpen = menu.open;
  // The unplaced card's change-word area (the screen's `wordTarget`): one at a time with the
  // actions, and Android Back closes it as it closes Classic's ChangeWordSheet.
  const wordRef = useRef(null);
  wordRef.current = { target: menu.wordTarget, close: menu.onWordClose };

  // A removal whose follow-up is held until its result has been read.
  const removedRef = useRef(false);
  const afterRemoveRef = useRef(menu.afterRemove);
  afterRemoveRef.current = menu.afterRemove;
  const settleRemove = useCallback(() => {
    if (!removedRef.current) return;
    removedRef.current = false;
    afterRemoveRef.current?.();
  }, []);
  // Whenever the open row changes or closes, and when the view goes away.
  useEffect(() => settleRemove, [open?.rowKey, settleRemove]);

  const close = useCallback(() => {
    setOpen(null);
    menuClose?.();
  }, [menuClose]);

  const onGone = useCallback((rowKey) => {
    if (openRef.current?.rowKey === rowKey) close();
  }, [close]);

  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (openRef.current) {
        close();
        return true;
      }
      if (wordRef.current.target) {
        wordRef.current.close?.();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [close]));

  const dotsFor = useCallback((rowKey, person) => () => {
    if (openRef.current?.rowKey === rowKey) {
      close();
      return;
    }
    if (wordRef.current.target) wordRef.current.close?.();
    setOpen({ rowKey, view: 'list' });
    menuOpen?.(person);
  }, [close, menuOpen]);

  // Each navigation is the screen's own handler (it closes the screen's menu itself).
  const leaveWith = (handler) => () => { setOpen(null); handler?.(); };
  const handlersFor = (rowKey) => ({
    onViewProfile: leaveWith(menu.onViewProfile),
    onShowFamily: leaveWith(menu.onShowFamily),
    onEdit: leaveWith(menu.onEdit),
    onSuggest: leaveWith(menu.onSuggest),
    onJoined: leaveWith(menu.onJoined),
    onRemove: async (reason) => {
      const result = await menu.onRemoveInline(reason);
      removedRef.current = true;
      // Closed while the request was on its way: nothing left to read, so follow up now.
      if (openRef.current?.rowKey !== rowKey) settleRemove();
      return result;
    },
    onBlocked: tree.refresh,
  });

  const panelFor = (rowKey, { sheet = false } = {}) => {
    if (!open || open.rowKey !== rowKey || !menu.actionPerson) return null;
    return (
      <RowArea rowKey={rowKey} onGone={onGone}>
        <NewPersonActions
          person={menu.actionPerson}
          kind="family"
          rows={menu.menuRows}
          view={open.view}
          onView={(view) => setOpen({ rowKey, view })}
          details={menu.menuDetails}
          handlers={handlersFor(rowKey)}
          onClose={close}
          sheet={sheet}
        />
      </RowArea>
    );
  };

  return { open, close, dotsFor, panelFor };
}

/** What a body uses: the provided actions, or the screen's plain menu-open with nothing inline. */
export function useInlineActions(model) {
  const provided = useContext(InlineActionsContext);
  const menuOpen = model.menu?.open;
  const plain = useMemo(() => ({
    dotsFor: (rowKey, person) => () => menuOpen?.(person),
    panelFor: () => null,
  }), [menuOpen]);
  return provided || plain;
}
