/**
 * FamilyViewContext (038 T008, research R2) -- which of the Family screen's three tabs
 * (List / Me / Members) is chosen, shared by every screen in the Family tab's stack.
 *
 * Before this, the chosen tab was `FamilyScreen`'s own `useState`. That is fine while there is
 * one Family screen, and wrong as soon as there are several: `FamilyHome` and each pushed
 * `FamilyOf` are separate instances of the same component, so a person who chose Members and
 * then opened someone else's family would land back on Me, and would land on Me again on the way
 * home. FR-012 says the tab is kept when re-centring, going back and going home -- so it belongs
 * one level up, in state the stack owns and the screens only read.
 *
 * `FamilyStack` provides it *outside* its navigator, so the value survives every push and pop;
 * sign-out unmounts the whole authenticated navigator, which is what resets it (FR-015).
 *
 * Deliberately not exported from `src/context/index.js`: that barrel pulls in `SyncContext`, and
 * through it SQLite and the sync engine. Import this module directly.
 */

import React, { createContext, useContext, useMemo, useState } from 'react';

/** The three tabs, in the order the toggle draws them. */
export const FAMILY_VIEWS = ['list', 'me', 'members'];

/** `me` -- the tab the Family screen has always opened on. */
export const DEFAULT_FAMILY_VIEW = 'me';

const FamilyViewContext = createContext(null);

export function FamilyViewProvider({ children, initialView = DEFAULT_FAMILY_VIEW }) {
  const [activeView, setActiveView] = useState(initialView);
  const value = useMemo(() => ({ activeView, setActiveView }), [activeView]);

  return <FamilyViewContext.Provider value={value}>{children}</FamilyViewContext.Provider>;
}

/**
 * `{ activeView, setActiveView }` -- the shared tab when a `FamilyViewProvider` is above, and the
 * component's own state when there is none.
 *
 * The fallback is not a convenience for tests: it is what makes the Family screen safe to mount
 * anywhere. A hook that threw (or silently refused to change tab) without a provider would turn
 * "this screen was rendered outside the Family tab" into a crash or, worse, a toggle that does
 * nothing. With the fallback, a lone Family screen behaves exactly as it did before this task.
 *
 * Both hooks are called on every render, in the same order, whether or not a provider is
 * present -- a provider appearing or disappearing over a *mounted* screen would be a remount
 * anyway, since it changes the tree above it.
 */
export function useFamilyView() {
  const shared = useContext(FamilyViewContext);
  const [ownView, setOwnView] = useState(DEFAULT_FAMILY_VIEW);
  const own = useMemo(() => ({ activeView: ownView, setActiveView: setOwnView }), [ownView]);

  return shared ?? own;
}

export default FamilyViewContext;
