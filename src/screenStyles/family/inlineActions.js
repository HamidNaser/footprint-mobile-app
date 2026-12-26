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
 * is open). Without the provider (the picker preview, a body drawn on its own) the dots call the
 * screen's `menu.open` and nothing is drawn inline.
 */
import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { BackHandler } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import { NewPersonActions } from '../../components/newLook/NewPersonActions';

export const InlineActionsContext = createContext(null);

export const rowKeyOf = (householdKey, personId) => `${householdKey}:${personId}`;

/** The open actions, their toggle and the drawn area, for `NewFamilyView` to provide. */
export function useInlineActionsState(model) {
  const { menu, tree } = model;
  const [open, setOpen] = useState(null);
  const openRef = useRef(open);
  openRef.current = open;
  const menuClose = menu.close;
  const menuOpen = menu.open;

  const close = useCallback(() => {
    setOpen(null);
    menuClose?.();
  }, [menuClose]);

  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!openRef.current) return false;
      close();
      return true;
    });
    return () => sub.remove();
  }, [close]));

  const dotsFor = useCallback((rowKey, person) => () => {
    if (openRef.current?.rowKey === rowKey) {
      close();
      return;
    }
    setOpen({ rowKey, view: 'list' });
    menuOpen?.(person);
  }, [close, menuOpen]);

  // Each navigation is the screen's own handler (it closes the screen's menu itself).
  const leaveWith = (handler) => () => { setOpen(null); handler?.(); };
  const handlers = {
    onViewProfile: leaveWith(menu.onViewProfile),
    onShowFamily: leaveWith(menu.onShowFamily),
    onEdit: leaveWith(menu.onEdit),
    onSuggest: leaveWith(menu.onSuggest),
    onJoined: leaveWith(menu.onJoined),
    onRemove: menu.onRemoveInline,
    onBlocked: tree.refresh,
  };

  const panelFor = (rowKey) => {
    if (!open || open.rowKey !== rowKey || !menu.actionPerson) return null;
    return (
      <NewPersonActions
        person={menu.actionPerson}
        kind="family"
        rows={menu.menuRows}
        view={open.view}
        onView={(view) => setOpen({ rowKey, view })}
        details={menu.menuDetails}
        handlers={handlers}
        onClose={close}
      />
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
