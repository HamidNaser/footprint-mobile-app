/**
 * 090 T005 (FR-003, FR-006, FR-016, FR-018): the New Journal.
 *
 * Today's `JournalScreen` with `newLook`: the frame's tinted `NewPage`, the New header
 * (`NewJournalHeader`), the underline tabs **Today** (first, chosen on opening) and **Untold
 * moments**, and the frame's colours (`useFrameColours`, White and Dark). This wrapper owns the
 * chosen tab; JournalScreen keeps Today mounted and hidden while Untold moments shows, and itself
 * forces Today on a link to a memory, a saved new capture and a tap on the new-entries banner.
 *
 * `newLook` is present for the whole life of this screen and memoised on the tab, so
 * JournalScreen's `useColours` hook is called on every render. `withScreenStyle` draws this or
 * Classic as two different component types, so a change of style remounts the screen rather than
 * flipping `newLook` on a live one. The round add button is the navigator's (084's
 * `StyledCaptureFab`), drawn around this screen whatever the tab.
 *
 * Untold moments' count badge: `UntoldCountContext` (null until T009 supplies the server count;
 * unknown or 0 shows no badge, as `UnderlineTabs` does). T009 also passes its list as
 * `newLook.Untold` (rendered with `{ navigation, active }`).
 */
import React, { createContext, useContext, useMemo, useState } from 'react';

import JournalScreen from '../../screens/JournalScreen';
import { NewPage } from '../frame/NewPage';
import { UnderlineTabs } from '../frame/UnderlineTabs';
import { useFrameColours } from '../frame/useFrameColours';
import NewJournalHeader from './NewJournalHeader';

export const TAB_TODAY = 'today';
export const TAB_UNTOLD = 'untold';

/** The server's count of memories still to write, for the Untold moments badge (T009). */
export const UntoldCountContext = createContext(null);

/** The tab row JournalScreen draws under the header: `{ tab, onTabChange }`. */
export function JournalTabs({ tab, onTabChange }) {
  const untoldCount = useContext(UntoldCountContext);
  const tabs = useMemo(() => [
    { id: TAB_TODAY, label: 'Today' },
    { id: TAB_UNTOLD, label: 'Untold moments', count: untoldCount ?? 0 },
  ], [untoldCount]);
  return <UnderlineTabs tabs={tabs} activeId={tab} onChange={onTabChange} />;
}

export default function NewJournalScreen({ navigation, route }) {
  const [tab, setTab] = useState(TAB_TODAY);
  // T009: the Untold moments list goes in `Untold` and its count in `untoldCount`.
  const untoldCount = null;

  const newLook = useMemo(() => ({
    tab,
    onTabChange: setTab,
    Page: NewPage,
    Header: NewJournalHeader,
    Tabs: JournalTabs,
    Untold: null,
    useColours: useFrameColours,
  }), [tab]);

  return (
    <UntoldCountContext.Provider value={untoldCount}>
      <JournalScreen navigation={navigation} route={route} newLook={newLook} />
    </UntoldCountContext.Provider>
  );
}
