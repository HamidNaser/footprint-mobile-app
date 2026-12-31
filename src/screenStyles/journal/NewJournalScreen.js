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
 * 090 T009 (FR-003, FR-007 to FR-013): Untold moments is 086's shared To write list, read by one
 * `useStoryBacklog(navigation)` here, so the list and its badge share one read. The hook reads on
 * mount and on every later 'focus' of the Journal tab (coming back from writing, or from another
 * tab); the list adds pull to refresh. The badge is the hook's `count` (memories written on this
 * phone left out; null when unknown or 0, so no badge). The cloud button keeps its own count.
 * The list is `newLook.Untold` (`UntoldList`, a module-level component, so it is never remounted
 * and keeps its open cards across tab switches); the backlog reaches it through
 * `UntoldBacklogContext`, not through `newLook`, so `newLook` stays the same object on a re-read.
 * JournalScreen mounts it from the first show and hides it on Today, outside Today's area, so it
 * has no date bar, no quick bar and no background picture: the plain tinted page.
 *
 * 102 T008/T009: the flags `quietSync` (no sync pill, no "last sync" line, a photo-with-plus
 * header button), `hideQuickCapture` and `hideBackground` are read by JournalScreen. They are set
 * here, once, inside the same memoised object. 102 T013 adds `datebarAbove` there too: the date
 * bar moves above the tabs, so Untold Stories shows it as well.
 *
 * 103 T011 (FR-014): `newLook.onScroll` / `newLook.onFocus` (stable callbacks) tell `fabScroll`
 * about the list's scroll and about coming back to the screen; JournalScreen imports none of it.
 *
 * 102 T015 (research R6a, FR-010): JournalScreen owns the period and reports it with
 * `newLook.onPeriodChange` (a state setter, so `newLook` stays one object). This screen keeps
 * that read-only mirror, narrows the backlog with `filterBacklogByPeriod` (after `withoutWritten`,
 * inside `useStoryBacklog`), and provides the narrowed data (`UntoldBacklogContext`) and its
 * waiting count, Skipped not counted (`UntoldCountContext`, the badge). Until the first period
 * arrives the list waits (spinner) and there is no badge. It never changes the period.
 *
 * 102 T016 (research R7): the Untold calendar index -- `backlogIndexRows` (waiting stories only,
 * Skipped left out) of the whole backlog after `withoutWritten`, through `buildIndex` -- goes
 * through `UntoldIndexContext`, read by JournalScreen with the module-level `useUntoldIndex` hook
 * on `newLook`, so `newLook` stays the same object when the backlog is read again.
 */
import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

import JournalScreen from '../../screens/JournalScreen';
import { NewPage } from '../frame/NewPage';
import { UnderlineTabs } from '../frame/UnderlineTabs';
import { useFrameColours } from '../frame/useFrameColours';
import { ToWriteList } from '../shared/toWrite/ToWriteList';
import { filterBacklogByPeriod } from '../shared/toWrite/filterBacklogByPeriod';
import { backlogIndexRows } from '../shared/toWrite/backlogIndexRows';
import { buildIndex } from '../../utils/calendarModel';
import { useStoryBacklog } from '../shared/toWrite/useStoryBacklog';
import NewJournalHeader from './NewJournalHeader';
import { onJournalScroll, resetFab } from './fabScroll';

export const TAB_TODAY = 'today';
export const TAB_UNTOLD = 'untold';

/** The count of memories still to write, for the Untold moments badge (T009: the list's count). */
export const UntoldCountContext = createContext(null);

/** The one backlog read (`useStoryBacklog`), for the Untold moments list (T009). */
export const UntoldBacklogContext = createContext(null);

/** 102 T016: the Untold calendar index (`calendarModel.buildIndex` shape), or null until read. */
export const UntoldIndexContext = createContext(null);

/** 102 T016: `newLook.useUntoldIndex` -- a stable hook, so `newLook` never changes for it. */
export function useUntoldIndex() {
  return useContext(UntoldIndexContext);
}

/** Untold moments: the shared To write list, coming back to the Journal from writing. */
export function UntoldList({ navigation, period, periodLabel, onShowAll }) {
  const backlog = useContext(UntoldBacklogContext);
  const openImport = useCallback(() => navigation.navigate('Import'), [navigation]);
  return (
    <ToWriteList
      backlog={backlog}
      navigation={navigation}
      returnTo="Journal"
      onImport={openImport}
      period={period}
      periodLabel={periodLabel}
      onShowAll={onShowAll}
    />
  );
}

/** The tab row JournalScreen draws under the header: `{ tab, onTabChange }`. */
export function JournalTabs({ tab, onTabChange }) {
  const untoldCount = useContext(UntoldCountContext);
  const tabs = useMemo(() => [
    { id: TAB_TODAY, label: 'My Journal' },
    { id: TAB_UNTOLD, label: 'Untold Stories', count: untoldCount ?? 0 },
  ], [untoldCount]);
  return <UnderlineTabs tabs={tabs} activeId={tab} onChange={onTabChange} quietBadge />;
}

export default function NewJournalScreen({ navigation, route }) {
  const [tab, setTab] = useState(TAB_TODAY);
  // T009: one read for the list and its badge.
  const backlog = useStoryBacklog(navigation);
  // 102 T015: the read-only mirror of JournalScreen's period, and the backlog narrowed to it.
  const [period, setPeriod] = useState(null);
  const ready = backlog.status === 'ready' && !!backlog.data;
  const filtered = useMemo(
    () => (ready && period ? filterBacklogByPeriod(backlog.data, period) : null),
    [ready, backlog.data, period],
  );
  const untoldCount = filtered && filtered.count > 0 ? filtered.count : null;
  // 102 T016: the Untold calendar's marks and arrow steps, from every waiting story.
  const untoldIndex = useMemo(
    () => (ready ? buildIndex(backlogIndexRows(backlog.data)) : null),
    [ready, backlog.data],
  );
  // Memoised (review fix): a new object on every render re-rendered the To write list each time.
  // `useStoryBacklog` returns a fresh object per render, so this keys on its fields, not on it.
  const { status, data, count, notice, retry, reload } = backlog;
  const untoldBacklog = useMemo(() => {
    const base = { status, data, count, notice, retry, reload };
    if (filtered) return { ...base, data: filtered };
    if (ready) return { ...base, status: 'loading', data: null };
    return base;
  }, [status, data, count, notice, retry, reload, filtered, ready]);

  // 103 T011 (FR-014): the list's scroll drives the + button (`fabScroll`). The latest offset is
  // kept so that coming back to the Journal at a kept place measures the next move from there.
  const lastOffset = useRef(0);
  const onScroll = useCallback((event) => {
    const y = event?.nativeEvent?.contentOffset?.y;
    if (typeof y === 'number') lastOffset.current = y;
    onJournalScroll(event);
  }, []);
  const onFocus = useCallback(() => { resetFab(lastOffset.current); }, []);
  // A tab change is not a focus, and the Untold list does not feed `fabScroll`: show the + again so
  // it is never left hidden by a scroll on the other tab. My Journal's offset is kept.
  const onTabChange = useCallback((id) => {
    setTab(id);
    resetFab(lastOffset.current);
  }, []);

  const newLook = useMemo(() => ({
    tab,
    onScroll,
    onFocus,
    onTabChange,
    // 102 T015: the period, reported up by JournalScreen (a setter: stable).
    onPeriodChange: setPeriod,
    // 102 T016: the Untold calendar index, read from `UntoldIndexContext`.
    useUntoldIndex,
    Page: NewPage,
    Header: NewJournalHeader,
    Tabs: JournalTabs,
    Untold: UntoldList,
    useColours: useFrameColours,
    // 102 T008: no sync pill, and the header photo button has no count.
    quietSync: true,
    // 102 T009: no quick capture bar and no background picture (the look setting still applies).
    hideQuickCapture: true,
    hideBackground: true,
    // 102 T013: the date bar above the tabs, on both tabs, with the long day and period arrows.
    datebarAbove: true,
  }), [tab, onScroll, onFocus, onTabChange]);

  return (
    <UntoldBacklogContext.Provider value={untoldBacklog}>
      <UntoldCountContext.Provider value={untoldCount}>
        <UntoldIndexContext.Provider value={untoldIndex}>
          <JournalScreen navigation={navigation} route={route} newLook={newLook} />
        </UntoldIndexContext.Provider>
      </UntoldCountContext.Provider>
    </UntoldBacklogContext.Provider>
  );
}
