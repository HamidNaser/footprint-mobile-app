/**
 * TimelineScreen -- the "Timeline" tab. 033 T011: the container that wires together T005-T010
 * (`useTimelineData.js`, `YearList.js`, `YearHeader.js`, `YearCaption.js`, `YearMedia.js`,
 * `HighlightList.js`/`MomentRow.js`/`TripRow.js`/`LifeEventRow.js`, `ShowAllList.js`) and
 * completes User Story 1: open the tab, tap a year, compare the caption and highlights with the
 * web.
 *
 * <p>
 * <b>This is a wholesale rewrite, not a patch.</b> The previous file built an invented "STORY /
 * AXIS / MEDIA" screen (suggestion cards, an audio bar, a world-events line, an at-my-age block,
 * a five-year node axis, a plain photo grid, a "Your Nth year" header) that FR-028 now names and
 * removes outright. None of it is reachable from here any more.
 * </p>
 *
 * <h3>FR-001: opens on the viewer's own years</h3>
 * <p>
 * `view` starts `'years'`, `personId` starts `null` (the signed-in viewer) -- there is no code
 * path that lands anywhere else on mount.
 * </p>
 *
 * <h3>FR-016: Show all keeps the photo area on top, with the caption hidden</h3>
 * <p>
 * `YearMedia` is rendered once, above the `mode`-dependent body, and always reads the
 * <em>highlights</em> view's own data -- never Show all's `moments` -- exactly as the web's
 * `TimelinePage.jsx` keeps its left page fed from the highlights detail regardless of which view
 * the right page shows ("the left page's own list always comes from the highlights detail").
 * `YearCaption` is only rendered in `mode === 'highlights'`.
 * </p>
 *
 * <h3>FR-023: loading is shown as loading</h3>
 * <p>
 * `YearList` already renders its own loading/failed/empty states from `status`. For the year
 * page, this file gates every child that depends on a fetch (`YearCaption`, `YearMedia`, the
 * highlights/Show all body) behind `TimelineLoadStatus` itself -- nothing here ever hands a
 * loading or failed read's `yearData` to a child as if it had arrived.
 * </p>
 *
 * <h3>Judgment call: two `useTimelineYear` calls, one gated by `year === null`</h3>
 * <p>
 * The photo area needs the highlights view's data regardless of `mode`, and Show all needs the
 * `all` view's data only once it is open. Hooks cannot be called conditionally, so the `all` read
 * is always mounted but is handed `year` only when `mode === 'all'` (`null` otherwise) -- which
 * `useTimelineYear`'s own fetch effect already treats as "nothing to fetch for this key right
 * now" (see its own file header). Opening a year never fetches the `all` view nobody asked for;
 * opening Show all fetches it once and the cache (by person+year+view) makes flipping back and
 * forth after that free.
 * </p>
 *
 * <h3>Judgment call: "and N more memories" is the only way into Show all</h3>
 * <p>
 * `HighlightList.js` is extended (additively, this task) with an optional `onShowAll`, mirroring
 * the web's own `LifelineYearPage.jsx`, which wraps the same offer in a button rather than
 * offering a second, separate "Show all" control. There is deliberately no second entry point
 * invented here: FR-008 on the web gates Show all on there being more to show, and the phone
 * follows the same rule.
 * </p>
 *
 * <h3>Judgment call: the state shape, and what is a seam vs. what is wired</h3>
 * <p>
 * `data-model.md`'s table is followed field for field: `person`/`path`, `view`, `year`, `mode`
 * are fully wired (every transition below runs the reset cascade the table's "Reset when" column
 * names -- opening a year resets `mode`/`focus`/`openEntryId`/`mediaIndex`; opening Show all and
 * returning from it do the same). `focus` is now wired too (033 T012, FR-008: see
 * `focusMoment`/`clearFocus` below). `openEntryId`, `mediaTab`, `mediaIndex` and `scroll` are
 * still declared here, carried through the same reset cascade, but nothing yet sets them away
 * from their initial value -- Tasks 13-26 are what populate them (expand-to-read, Photos|Map,
 * scroll restore). `cache` is not a separate field here at all: it is `useTimelineYear`'s own
 * job, by design (see that file's header), so this container does not duplicate it.
 * </p>
 *
 * <h3>033 T012: `focus` (FR-008) -- tapping a memory or trip row</h3>
 * <p>
 * `focusMoment(key, moments)` is handed to `HighlightList` as `onFocusMoment`; tapping a row
 * calls it with that row's own {@link highlightKey `key` (see `HighlightList.js`)} and that
 * row's own moments (a memory's single `moment`, or a trip's `tripMembers`) and sets `focus` to
 * `{ key, moments }`. `focusedKey` (`focus?.key`) travels back down to `HighlightList` so the
 * tapped row can mark itself -- the row that set the focus is the one that reads it back as
 * focused. `YearMedia` is handed `{ moments, label, onClear }` built from that same state: `label`
 * is `timelineAllOfYearText(year)`, and `onClear` is `clearFocus`, which resets `focus` to
 * `null` -- FR-008's "All of &lt;year&gt;" return. Only `focus` changes on a tap; `mode`,
 * `openEntryId` and every other field are untouched, and the highlights list itself is not
 * re-rendered with a different list or order, so it never scrolls or jumps -- only the photo
 * area above it changes.
 * </p>
 *
 * <h3>033 T014: `openEntryId` (FR-018, FR-019) -- expanding a memory row to read it</h3>
 * <p>
 * `toggleMemory(entryId)` is handed to `HighlightList` and `ShowAllList` alike as
 * `onToggleExpand` -- both lists forward it to every moment row's own expand control (never a
 * trip or declared-life-event row; see `MomentRow.js`'s own header), unconditionally, since
 * FR-018's expand control is a MUST for any viewer, not an opt-in affordance the way the row-tap
 * `focus` above is. Tapping it toggles `openEntryId` between that row's own `entryId` and `null`
 * -- the single piece of state both lists read back as `expandedEntryId`, which is how "only one
 * memory MUST be open at a time" holds across the highlights list and Show all alike even though
 * only one of the two is ever on screen at once: opening a second row's control closes whichever
 * was open, anywhere, because there is only ever one `openEntryId`.
 * </p>
 * <p>
 * <b>No second piece of state for which moment's photos to hold (FR-019).</b> `openMoments`
 * below is computed, not stored: it looks `openEntryId` up in whichever list is actually on
 * screen (`momentsFromHighlights(highlights)` in highlights mode, `allYear.yearData.moments` in
 * Show all) -- the same moments already fetched for that list, never a second read invented for
 * the panel. `YearMedia` is handed `{ moments: openMoments, small: true }` in place of the usual
 * `focus`-or-default gallery while a memory is open (`photoFocus` below), and `YearCaption` is
 * skipped entirely -- both FR-019's "the photo area MUST shrink... and the caption MUST be
 * hidden". Closing (`openEntryId` back to `null`) needs no code of its own to "restore" either:
 * `photoFocus` and the caption check both fall back to exactly what they computed before a
 * memory was ever opened.
 * </p>
 * <p>
 * <b>Scrolling the opened row into view</b> is two different mechanisms for two different lists,
 * because they are built two different ways (see each file's own header): `ShowAllList.js`
 * already chose a `FlatList` partly in anticipation of this, so it owns its own `scrollToIndex`
 * effect entirely. The highlights list is a plain `View` per row inside this screen's own
 * `ScrollView` (`year-highlights-scroll`) -- no `scrollToIndex` exists for that, so `onRowLayout`
 * records each row's own last-measured `y` (`rowOffsetsRef`, relative to `HighlightList`'s own
 * `rows` container -- it never nests inside anything else before reaching the `ScrollView`'s own
 * content, so this is the actual offset short one small, constant amount: the "Highlights"
 * heading row above it, left uncorrected as a deliberate, named approximation -- see
 * `toggleMemory` below), and `toggleMemory` calls `scrollTo` with it the moment a row opens.
 * <b>Judgment call:</b> a row never yet measured (laid out) is left where it is rather than
 * guessed at, the same "do nothing rather than guess" rule `JournalScreen.js`'s own
 * `scrollPieceIntoView` follows for an index `FlatList` has not laid out either.
 * </p>
 *
 * <h3>033 T016: "Open in Journal" (FR-021) and keeping the Timeline's own place (FR-022)</h3>
 * <p>
 * `openInJournal(entryId)` is handed to `HighlightList` and `ShowAllList` alike as
 * `onOpenInJournal` -- both already forward it into every `MomentRow`/`MemoryPanel` (Task 14),
 * whose own "Open in Journal" button only ever renders for the viewer's own memories
 * ({@code isOwnMemory}, gated inside `MemoryPanel` itself -- this screen does no gating of its
 * own). It calls `navigation.navigate('Journal', { openMemory: { entryId, returnTo: 'Timeline',
 * requestedAt: Date.now() } })`, exactly as `contracts/journal-open.md` specifies; `JournalScreen`
 * (Task 15) is what opens the memory and, on its own Back, calls `navigation.navigate('Timeline')`
 * to return here.
 * </p>
 * <p>
 * <b>FR-022 needs no restore code here, because there is nothing to restore.</b>
 * `AppNavigator.js`'s `MainTabs` is a plain `createBottomTabNavigator()`, and no `Tab.Screen` in
 * it (Journal's or this one's) sets `unmountOnBlur` -- so switching to the Journal tab and back
 * never unmounts this screen at all; it is only hidden and shown again, exactly the property
 * `withCaptureFab`'s own comment above already leans on ("recreating the wrapper... would
 * remount the tab and lose its state"). Every piece of state this file holds -- `personId`/
 * `path`, `view`, `year`, `mode`, `focus`, `openEntryId`, and the still-unpopulated `mediaTab`/
 * `mediaIndex`/`scroll` -- is therefore exactly where it was the instant before `navigate` was
 * called, the opened year's `ScrollView` included (its native scroll offset is no more reset by
 * this than by any other sibling re-render). `openInJournal` itself touches none of them, so a
 * round trip to the Journal and back changes nothing this screen did not already hold.
 * </p>
 *
 * <h3>Fix (review finding on T017): `onAfterWrite` -- the star/Hide/trip-Hide refetch</h3>
 * <p>
 * Task 17 built `MomentRow`/`TripRow`'s own `onAfterWrite?.()` call, fired once a star/Hide/
 * trip-Hide write resolves, but nothing upstream ever supplied a real function -- neither
 * `<HighlightList ... />` nor `<ShowAllList ... />` below was given one, and `HighlightList.js`
 * itself did not even forward the prop. The visible effect: `MomentRow.js`'s own
 * `setMarkOverride(undefined)` on success falls back to `safeMoment.mark`, the pre-write value,
 * since nothing had refetched it -- a star filled in on tap and then visibly emptied again on
 * the same screen, in both the highlights list and Show all.
 * </p>
 * <p>
 * `refreshAfterWrite` below was originally this: it called <em>both</em> `highlightsYear`'s and
 * `allYear`'s own `dropAndRefetchYear(year)` -- not just one -- because each is its own
 * `useTimelineYear` call with its own private cache (see that file's own header), so a write's
 * effect on "whichever view is actually on screen" only showed up if the hook instance backing
 * that view was the one told to drop and refetch. Passing the real `year` (this screen's own
 * state), never relying on either hook's default argument, mattered specifically for `allYear`:
 * its own `year` argument is `null` whenever `mode !== 'all'` (see below), so its default
 * `targetYear = year` would have resolved to `null`, not the year actually open, and silently
 * dropped nothing. 036 T005 (below) replaces those two direct calls with one; the rest of this
 * paragraph is kept for the history, since the replacement exists for exactly the same reason.
 * </p>
 *
 * <h3>036 T005 (research R7): `refreshAfterWrite` announces the write instead of calling
 * `dropAndRefetchYear` itself</h3>
 * <p>
 * The two direct calls above only ever reached the two `useTimelineYear` instances this screen
 * itself owns. They said nothing to Same Year (Task 6), which keeps its own, entirely separate
 * cache of the same person's years -- so a star set here could sit stale on that side until its
 * own next refetch, with nothing to tell it a write had happened at all.
 * `announceTimelineChange()` (`timelineChanges.js`) is the fix, and `refreshAfterWrite` now calls
 * only that: a one-line, no-payload "something changed" that every `useTimelineYear` instance
 * currently mounted anywhere -- this screen's own two included -- subscribes to and reacts to by
 * refreshing whatever it already has cached (see that hook's own file header, the R7/R8 judgment
 * call). <b>Judgment call: this is a replacement, not an addition, to the two direct calls.</b>
 * Keeping both was tried first and measurably double-fetched: the direct call and the
 * announcement's own reaction to it are two separate paths to the same cache slot, and unlike
 * `dropAndRefetchYear`'s own internal epoch guard (which only ever protects one call site against
 * itself), nothing here serialises the two paths against each other, so both actually issued
 * their own network call rather than the second being silently absorbed. The announcement alone
 * is sufficient: a write's `onAfterWrite` only ever fires from a row that is currently rendered,
 * which means the year it is about is already the active key of whichever hook instance backs
 * that row, so that hook's own announce-reaction refetches it immediately, exactly as the direct
 * call used to -- nothing that mattered is lost, and the announcement's own "every cached year,
 * not just this one" sweep is a strict superset of what the direct calls gave only this screen.
 * </p>
 *
 * <h3>Fix (final whole-branch review, C2/I1): the write-triggered refresh no longer unmounts the
 * year body</h3>
 * <p>
 * `refreshAfterWrite` above drives `dropAndRefetchYear`'s own cache-preserving behaviour on a
 * write's `useTimelineYear` instance (directly, originally; through its own `timelineChanges`
 * subscription, since 036 T005 above -- both paths share the same
 * `markKeyStaleAndNeedsFetch`, see that hook's own file header), and until this fix that path
 * deleted the cache slot synchronously -- so the very next render read
 * `highlightsYear.status === TimelineLoadStatus.LOADING`, which is exactly the condition this
 * file gates the whole year body (`YearCaption`/`YearMedia`/`HighlightList`/`ShowAllList`) on
 * being mounted at all. Tearing that subtree down and remounting it fresh once the refetch landed
 * destroyed anything that lived only inside it: `HighlightList.js`'s own `dismissedByKey` Map (so
 * "Not for me . Undo", FR-014, never actually appeared after a dismiss on a relative's Timeline
 * -- the dismissed trip's row simply vanished, with a full-screen spinner in between and no way
 * back), the highlights `ScrollView`'s scroll position, Show all's `FlatList` position, any open
 * `MemoryPanel`, and the caption editor (closed by the unmount, never by its own state).
 * </p>
 * <p>
 * The actual fix lives in `useTimelineData.js`'s own `useTimelineYear`: `dropAndRefetchYear` now
 * keeps a key's last-ready `yearData` on screen (`status` stays `'ready'`) while the refetch is
 * in flight, flagging it `isRefreshing` instead of deleting it outright (see that file's own
 * header for the judgment call this carries). Nothing below needed to change how it gates the
 * year body -- `highlightsYear.status === TimelineLoadStatus.READY` and the `allYear` equivalent
 * already mean exactly "mount this subtree", and since a write-triggered refresh no longer flips
 * that away from `'ready'`, the subtree simply never unmounts for one. The only change made here
 * is additive: a small, non-blocking {@link TIMELINE_REFRESHING_TEXT} shown alongside the
 * existing content (never in place of it) while `isRefreshing` is true on whichever hook backs
 * the view on screen, so a write in flight is visible without anything disappearing first.
 * </p>
 *
 * <p>
 * <b>Not built here, deliberately:</b> none of the items this note once named remain unbuilt --
 * the Photos|Map toggle and full-screen tap (Task 22), hidden trips (Task 19) and "Jump to a
 * year" (Task 24, below) are all in. Building ahead of a brief that said not to was the thing
 * to avoid; there is no such brief left on this screen.
 * </p>
 *
 * <h3>033 T024: "Jump to a year" (FR-005)</h3>
 * <p>
 * `jumpOpen` is this screen's own, real state -- not part of `data-model.md`'s table, written
 * before this task existed, the same way `mediaTab`/`mediaIndex` already are not either. Opened
 * by `YearHeader`'s own `onTapYear` hook (Task 7's hook point, left unbuilt until now);
 * `JumpToYear.js` itself is presentational, so this screen decides what picking a year means --
 * `jumpToYear` runs the exact same reset cascade `openYear` already runs for the years list and
 * the previous/next arrows, then closes the sheet -- and what a plain dismissal means
 * (`closeJump`, nothing else changes). `listedYearRows` is `listedYears` grouped out one step
 * earlier, before the `.map(row => row.year)`, so `JumpToYear`'s own counts come from the same
 * filtered rows `YearList.js` already uses for its count badge, not a second list invented for
 * the picker.
 * </p>
 *
 * <h3>033 T23: `PeopleRail` (FR-002) -- person switching, for real</h3>
 * <p>
 * `path` is no longer a local, never-set `useState([])`: it is now `useLifelineChain`'s own
 * `path` (`chain.path`), the same hook `PeopleRail` itself reads `steps`/`canSwitch` from and
 * calls `choose` through. `chain` is created from this screen's own `personId` and the
 * overview's own `lineage` -- exactly the two arguments the hook's own file header says it needs
 * -- so it degrades the same way for every caller: a chain that cannot be fetched (not deployed,
 * thrown error, or simply still loading) falls back to the overview's flat lineage with
 * switching turned off, and `PeopleRail` draws that fallback as every switch dimmed and
 * unpressable rather than refusing to render the row at all.
 * </p>
 * <p>
 * `selectPerson` is the one new state transition `data-model.md` asks this task to wire: a face
 * tapped in `PeopleRail` sets `personId` (its own row: "person changes clear the year") and, in
 * the same call, resets `year`, `mode`, `focus`, `openEntryId`, `mediaIndex` and `scroll` --
 * the cascade their own rows chain from "person changes" (year resets on person change; mode on
 * year change; focus on year/mode change; openEntryId on year/mode/focus change; scroll on
 * person change). `view` itself is untouched: `PeopleRail` only ever renders on the years list
 * (`view === 'years'`), so there is never a year page open to leave stranded by a person switch.
 * `onSelectPerson={(p) => selectPerson(p?.isSelf ? null : (p?.personId ?? null))}` is the web's
 * own `switchPerson` call (`TimelinePage.jsx`), ported verbatim: tapping the viewer's own face
 * again goes back to `null` ("the signed-in viewer"), never to their own id, so FR-001's "the
 * viewer's own years" on fresh mount and "the viewer's own years" after switching back read as
 * the same state.
 * </p>
 *
 * <h3>033 T020: `YearCaption`'s own `year`/`isOwnTimeline`/`onAfterWrite`</h3>
 * <p>
 * `YearCaption` (Task 20) now writes as well as reads: it needs the open `year` for its own
 * save/clear/turn-off calls, `isOwnTimeline` to gate those controls (the same
 * `person ? Boolean(person.isSelf) : true` expression already handed to `HighlightList`, see the
 * T18 fix above -- not a second source of truth), and `onAfterWrite` so a successful write
 * refetches, the same `refreshAfterWrite` already wired into `HighlightList`/`ShowAllList`.
 * </p>
 *
 * <h3>Fix (033 T18): `isOwnTimeline`/`personId`, passed to `<HighlightList>`</h3>
 * <p>
 * Task 17's own reviewer flagged that `HighlightList.js` never forwarded `isOwnTimeline` to
 * `TripRow`, so its one-click Hide (FR-013) never actually showed anywhere this screen rendered
 * it. `person.isSelf` is already this screen's own, existing fact about whose Timeline is open
 * (`overview.person`, the same field `YearHeader.js` already reads) -- `isOwnTimeline={person ?
 * Boolean(person.isSelf) : true}` reads it rather than inventing a second source of truth, with
 * `true` only while `person` has not loaded yet (never while it has and names a relative,
 * which `PeopleRail`, Task 23, is still the only thing that could ever cause). `personId`
 * forwards `person?.personId` (the resolved Timeline's own id, never this screen's own
 * `personId` state, which stays `null` for "self" until Task 23 and is not what the dismiss
 * call's own body wants, `contracts/lifeline-trips-and-dismissal.md`).
 * </p>
 *
 * <h3>033 T025: the sideways swipe between listed years (FR-005)</h3>
 * <p>
 * Per `plan.md`'s "How the parts work together": a `PanResponder` on the list region only --
 * the `ScrollView` wrapping `HighlightList` in highlights mode, or the `View` wrapping
 * `ShowAllList` in Show all -- never on the outer `View` that also carries `YearCaption` and
 * `YearMedia` above it. Wrapping only that inner region means the photo strip's own touches
 * (its Photos|Map toggle, full-screen tap) are structurally untouched: they are siblings, not
 * descendants, of the swipe region, so this `PanResponder` is never even asked about a touch
 * that starts there. No nested navigator is introduced either, for the same reason `plan.md`
 * gives: it would fight iOS's own edge swipe-back.
 * </p>
 * <p>
 * <b>Judgment call: the claim threshold.</b> Neither `spec.md` nor `plan.md` names a pixel
 * value. `isClearlyHorizontalDrag` below borrows `DateSwipeContainer.js`'s own claim check
 * (`dx > 10`, i.e. a minimum travel before a gesture is even considered) but tightens the
 * horizontal-dominance test from "`abs(dx) > abs(dy)`" to "`abs(dx) > abs(dy) * 1.5`" --
 * `DateSwipeContainer`'s own list is a day's worth of entries, short and rarely the whole
 * screen; this one is `HighlightList`/`ShowAllList`, routinely taller than the screen, so an
 * accidental claim costs more (a scroll the finger meant to be vertical silently changes the
 * year instead) and is worth guarding a little harder against a merely-diagonal drag.
 * </p>
 * <p>
 * <b>Judgment call: claim early, commit late.</b> `onMoveShouldSetPanResponder` claims the
 * gesture the moment it is clearly horizontal (so it does not lose the responder race to the
 * list's own native vertical scroll by waiting too long), but `onPanResponderRelease` only
 * actually calls `openYear` once the released gesture also travelled `SWIPE_STEP_MIN_DISTANCE`
 * (60px) -- a claimed drag that is let go almost immediately (a touch that wobbled a few pixels
 * sideways before the finger lifted) changes nothing.
 * </p>
 * <p>
 * <b>Direction, and reusing `YearHeader.js`'s own neighbour-finding.</b> A leftward swipe
 * (negative `dx`) moves to the next listed year; a rightward swipe (positive `dx`) moves to the
 * previous one -- the same directions `tasks.md`'s own brief for this task names. `neighboursOf`
 * is imported from `YearHeader.js` (exported there for exactly this), not re-derived here, so
 * the arrows and the swipe can never disagree about which year is "next". At either end of the
 * range `neighboursOf` already returns `null` for the missing side, same as it does for the
 * arrows, so a swipe past either end does nothing -- no wrap, no error.
 * </p>
 * <p>
 * <b>Recreated only when `year`/`listedYears` change, not every render.</b> `PanResponder`'s own
 * handlers are plain closures; rebuilding them on every render would read a stale `year` the
 * moment a sibling state update re-renders this screen mid-gesture. `swipeGuardRef` mirrors
 * `DateSwipeContainer.js`'s own `guardsRef` technique: the `PanResponder` is only rebuilt when
 * the guard string actually changes, so its closures are always the current `year`/`listedYears`
 * without rebuilding on every unrelated re-render.
 * </p>
 * <p>
 * <b>Not provable by the builder.</b> `plan.md`'s own "Not provable by the builder" list names
 * swipe by name -- real-device gesture feel (whether 60px reads as a deliberate swipe rather
 * than a flick or a stutter) cannot be verified by a unit test. The tests below exercise the
 * decision functions directly with synthetic gesture state, not a simulated finger.
 * </p>
 *
 * <h3>033 T026: `Gateway` (FR-017, FR-022) -- completes User Story 5</h3>
 * <p>
 * `Gateway` is rendered below `HighlightList`, inside the same highlights `ScrollView`, handed
 * `highlightsYear.yearData?.gateway` unchanged: the server's own "start of a life" signal (see
 * `Gateway.js`'s own header for why this is not recomputed from the years list), empty every
 * year but the first. It never renders in Show all -- the same `mode === 'highlights'` branch
 * that already gates `YearCaption`/`HighlightList` gates it too.
 * </p>
 * <p>
 * <b>Choosing a parent (`crossIntoParent`) reuses `selectPerson`</b> -- the exact cascade
 * `PeopleRail`'s own face tap already runs (033 T23) -- rather than a second reset path. One
 * line was added to `selectPerson` itself for this: `setView('years')`. A no-op for `PeopleRail`
 * (it only ever renders already on `view === 'years'`), but load-bearing for `Gateway`, whose own
 * caller is on `view === 'year'`: without it, `year` resets to `null` while `view` stays `'year'`,
 * and `useTimelineYear` has nothing to fetch for that key (its own file header) -- the page would
 * sit on `year-loading` forever. Landing back on the years list is also the plain reading of the
 * task brief's own "choosing a parent shows their years".
 * </p>
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, TouchableOpacity, PanResponder } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '../context/AuthContext';
import { useTimelineOverview, useTimelineYear, useLifelineChain, TimelineLoadStatus } from '../components/timeline/useTimelineData';
import { announceTimelineChange } from '../components/timeline/timelineChanges';
import PeopleRail from '../components/timeline/PeopleRail';
import Gateway from '../components/timeline/Gateway';
import YearList from '../components/timeline/YearList';
import YearHeader, { neighboursOf } from '../components/timeline/YearHeader';
import YearCaption from '../components/timeline/YearCaption';
import YearMedia from '../components/timeline/YearMedia';
import HighlightList from '../components/timeline/HighlightList';
import ShowAllList from '../components/timeline/ShowAllList';
import JumpToYear from '../components/timeline/JumpToYear';
import { momentsFromHighlights } from '../components/timeline/timelineModel';
import {
  TIMELINE_TRAVEL_TO_A_YEAR_TEXT,
  TIMELINE_HIGHLIGHTS_HEADING_TEXT,
  TIMELINE_YEAR_LOAD_ERROR_TEXT,
  TIMELINE_RETRY_BUTTON_TEXT,
  TIMELINE_REFRESHING_TEXT,
  timelineAllOfYearText,
} from '../components/timeline/timelineWording';

const PRIMARY = '#4361ee';
const BG = '#0a1424';
const TEXT = '#E8EEF7';
const MUTED = '#8AA0BC';

/** How far above the opened row's own measured top `toggleMemory` scrolls it to -- enough that
 * the row is not pinned to the very edge of the screen. See this file's own header,
 * "033 T014: `openEntryId`", for the approximation this offset is already part of. */
const ROW_SCROLL_TOP_PADDING = 16;

// 033 T025 (FR-005): the sideways swipe -- see this file's own header, "033 T025", for why these
// two thresholds are judgment calls and where they come from.
/** Minimum horizontal travel, in px, before a drag is even considered -- `DateSwipeContainer.js`'s
 * own claim check uses the same number. */
const SWIPE_CLAIM_MIN_DISTANCE = 10;
/** How far horizontal travel must exceed vertical travel before a drag is claimed as the swipe,
 * rather than a vertical (or diagonal) scroll of the list underneath. */
const SWIPE_CLAIM_HORIZONTAL_MARGIN = 1.5;
/** How far a released gesture must have travelled, beyond the claim threshold above, before it
 * actually changes the year -- "claim early, commit late" (see this file's own header). */
const SWIPE_STEP_MIN_DISTANCE = 60;

/** Whether `gestureState` is a clearly horizontal drag -- the one rule both the claim
 * (`onMoveShouldSetPanResponder`) and the release (`onPanResponderRelease`) checks share, so
 * they can never disagree about what counts as "sideways". */
function isClearlyHorizontalDrag(gestureState) {
  const dx = Math.abs(gestureState?.dx ?? 0);
  const dy = Math.abs(gestureState?.dy ?? 0);
  return dx > SWIPE_CLAIM_MIN_DISTANCE && dx > dy * SWIPE_CLAIM_HORIZONTAL_MARGIN;
}

/** The year page's own "couldn't load this year" + "Try again" (FR-021/FR-026 on the web;
 * prototype state `year-error`) -- shared between the highlights read and the `all` read, since
 * it is one fact ("this read failed") rendered the same way wherever it happens. */
function YearLoadError({ onRetry }) {
  return (
    <View style={styles.centered} testID="year-load-error">
      <Text style={styles.errorText}>{TIMELINE_YEAR_LOAD_ERROR_TEXT}</Text>
      <TouchableOpacity
        style={styles.retryBtn}
        onPress={onRetry}
        accessibilityRole="button"
        accessibilityLabel={TIMELINE_RETRY_BUTTON_TEXT}
      >
        <Text style={styles.retryText}>{TIMELINE_RETRY_BUTTON_TEXT}</Text>
      </TouchableOpacity>
    </View>
  );
}

export default function TimelineScreen({ navigation } = {}) {
  // --- data-model.md's own state table -----------------------------------------------------
  // person: whose life -- `null` for the viewer's own self, a relative's `personId` once
  // `PeopleRail` (033 T23) sets it. `path`, the generation line, is no longer held here: it is
  // `useLifelineChain`'s own state (see this file's own header, "033 T23"), read below as
  // `chain.path` once `overview` exists to build the hook's `lineage` argument from.
  const [personId, setPersonId] = useState(null);

  // view: 'years' | 'year' (FR-001: starts on 'years').
  const [view, setView] = useState('years');
  // year: the open year; reset (to null) only when person changes -- `selectPerson` below (033
  // T23) is the one caller that exercises that reset.
  const [year, setYear] = useState(null);
  // mode: 'highlights' | 'all'; reset to 'highlights' whenever `year` changes.
  const [mode, setMode] = useState('highlights');

  // focus, openEntryId, mediaTab, mediaIndex, scroll: real state, carried through every reset
  // cascade below exactly as data-model.md's table lists. `openEntryId` is wired now (033 T014,
  // FR-018/FR-019 -- see this file's own header); `mediaTab`/`mediaIndex`/`scroll` are still not
  // yet populated by any interaction -- Task 22 and the scroll-restore work are what will set
  // those away from their initial values.
  const [focus, setFocus] = useState(null);
  const [openEntryId, setOpenEntryId] = useState(null);
  // 033 T024 (FR-005): whether "Jump to a year" (`JumpToYear.js`) is open -- not part of
  // `data-model.md`'s own table (written before this task), the same way `mediaTab`/`mediaIndex`
  // below are real state the table does not enumerate either. Not carried through any reset
  // cascade: it is only ever opened from the year page's own header and this screen always
  // closes it itself, on a pick (`jumpToYear`) or a dismissal (`closeJump`), so there is no other
  // transition that needs to force it shut.
  const [jumpOpen, setJumpOpen] = useState(false);
  const [mediaTab, setMediaTab] = useState('photos'); // eslint-disable-line no-unused-vars
  const [mediaIndex, setMediaIndex] = useState(0); // eslint-disable-line no-unused-vars

  // The viewer's own id, for `MemoryPanel`'s FR-021 "Open in Journal" (own memories only) --
  // the same `authUser?.id` every other screen already reads from this context.
  const { user: authUser } = useAuth();

  // 033 T014: where the highlights list's own rows live, so the opened one can be scrolled into
  // view (see this file's own header). `rowOffsetsRef` is a plain mutable map, not state --
  // a row reporting its own layout must never itself trigger a re-render.
  const highlightsScrollRef = useRef(null);
  const rowOffsetsRef = useRef({});

  // 033 scroll follow-up (FR-022, data-model.md's `scroll` row): the years list's and the open
  // year's highlights list's own scroll offsets. A plain ref, never state -- the same
  // "reporting its own position must never itself trigger a re-render" rule `rowOffsetsRef`
  // above already follows -- continuously updated on every `onScroll`, and read back only at
  // the moment a list (re)mounts. Reset to `{ years: 0, year: 0 }` on a person change
  // (`selectPerson` below), matching data-model.md's own "Reset when: person changes" row --
  // nothing else resets either slot, so a year swapped for another while the highlights list
  // stays mounted (the arrows, "Jump to a year", the sideways swipe) keeps whatever offset is
  // already there, by design, rather than restoring a stored value on top of it.
  const scrollRef = useRef({ years: 0, year: 0 });
  // Whether the years list / the highlights `ScrollView` has already had its one restore applied
  // since its last mount -- `onContentSizeChange` fires every time a list's content resizes
  // (including while rows are still arriving), and restoring on every one of those would fight a
  // user already scrolling. `false` means "the next content-size-change should restore from
  // `scrollRef.current`"; both start `false` so the very first mount's own (0, 0) restore is a
  // harmless no-op.
  const yearsRestoredRef = useRef(false);
  const yearHighlightsRestoredRef = useRef(false);
  const yearsListRef = useRef(null);

  const { status: overviewStatus, overview, error: overviewError, reload: reloadOverview } =
    useTimelineOverview(personId);

  // 033 T23: the generation line -- `chain.path` replaces the old, never-set local `path` state
  // (see this file's own header). `overview?.lineage` is `undefined` until the overview is
  // ready, which `useLifelineChain`'s own fallback already treats as "no lineage yet" (an empty
  // `steps`), not an error.
  const chain = useLifelineChain(personId, overview?.lineage);
  const { path } = chain;

  // The highlights view of the open year -- fetched whenever a year is open, regardless of
  // `mode` (see this file's own header: the photo area always reads from this one).
  const highlightsYear = useTimelineYear(personId, view === 'year' ? year : null, {
    view: 'highlights',
    path,
  });

  // Fix (033 scroll follow-up, code review): the highlights `ScrollView` is only mounted while
  // `highlightsYear.status === TimelineLoadStatus.READY` (below), and `useTimelineData.js`'s own
  // cache (`useTimelineYear`'s file header) means that is NOT the same thing as "the open year
  // changed": a year visited for the first time this session is a genuine cache miss, so
  // `status` actually passes back through `LOADING` before `READY` again -- a real unmount and
  // remount of the `ScrollView` -- while re-opening a year already cached stays `READY`
  // throughout (no transition at all), so the same `ScrollView` instance simply re-renders.
  // `openYear` itself cannot tell these two apart (it has no way to know whether the target
  // year is cached), so the guard is driven from the one signal that actually reflects whether a
  // remount is about to happen: `status` leaving `READY` means the `ScrollView` is about to
  // disappear (or already has), so the next time it reappears must restore again. `status`
  // *staying* `READY` across a year-to-year move (the cache-hit case, and the within-year moves
  // like opening/closing a memory) never re-runs this effect at all -- React's own dependency
  // check sees the same string -- which is exactly "no reset on year change" for that case: the
  // instance never left, so there's nothing to restore.
  useEffect(() => {
    if (highlightsYear.status !== TimelineLoadStatus.READY) {
      yearHighlightsRestoredRef.current = false;
    }
  }, [highlightsYear.status]);

  // The `all` view -- fetched only once Show all is actually open (see this file's own header
  // for why `year` itself, not a third hook argument, is what gates this).
  const allYear = useTimelineYear(personId, mode === 'all' ? year : null, {
    view: 'all',
    path,
  });

  const person = overview?.person || null;
  // Whoever `PeopleRail` should mark as selected: this screen's own `personId` once a relative
  // has been chosen, else the overview's own resolved self (never a hard-coded guess at the
  // viewer's id) -- the same `personId ?? person?.personId` the web's own `TimelinePage.jsx`
  // reads (there `?? readerLineage[0]?.personId ?? person?.personId`; this screen has no second
  // lineage source to fall further back to).
  const selectedPersonId = personId ?? person?.personId ?? null;

  // The years the prev/next arrows, and "Jump to a year" (033 T024), may land on -- FR-003's own
  // "a year with nothing in it is never listed" applies here exactly as it does to `YearList`'s
  // own rows. `listedYearRows` keeps every field a row carries (`momentCount` included, for
  // `JumpToYear`'s own counts -- the same rows `YearList.js` already filters this way for its own
  // count badge, not a parallel "counts" list invented for the picker); `listedYears` stays the
  // plain array of numbers `YearHeader`'s arrows already expect.
  const listedYearRows = useMemo(
    () => (overview?.years || []).filter((row) => Number.isInteger(row?.momentCount) && row.momentCount > 0),
    [overview],
  );
  const listedYears = useMemo(() => listedYearRows.map((row) => row.year), [listedYearRows]);

  // 033 T23 (FR-002, data-model.md): a face tapped in `PeopleRail` -- runs the full "person
  // changes" reset cascade data-model.md's table chains from that one row (year; then mode,
  // which resets on year change; then focus/openEntryId, which reset on mode change; then
  // scroll, whose own row names "person changes" directly). `view` is left alone: `PeopleRail`
  // only ever renders on the years list, so there is no open year page a person switch could
  // leave stranded (see this file's own header, "033 T23").
  const selectPerson = useCallback((nextPersonId) => {
    setPersonId(nextPersonId);
    setYear(null);
    setMode('highlights');
    setFocus(null);
    setOpenEntryId(null);
    setMediaIndex(0);
    // 033 scroll follow-up (data-model.md: scroll resets "when person changes"). `yearsListRef`
    // may already be mounted -- PeopleRail only ever renders on the years list, so this call can
    // arrive while it is already on screen, never unmounting for the switch -- so this scrolls
    // it to the top directly rather than relying on the mount-restore guards below alone, which
    // only run again once something actually remounts. Both guards are also cleared so that
    // whichever of the two next mounts afresh (the years list here, or the highlights list the
    // next time a year is opened) restores from this reset `scrollRef`, not a stale `true` left
    // over from this person's own last visit.
    scrollRef.current = { years: 0, year: 0 };
    yearsRestoredRef.current = false;
    yearHighlightsRestoredRef.current = false;
    yearsListRef.current?.scrollToOffset({ offset: 0, animated: false });
    // 033 T026: also leaves the year page, back to the years list. A no-op for PeopleRail's own
    // caller (it only ever renders on `view === 'years'` already -- see this file's own header,
    // "033 T23"), but load-bearing for Gateway's own caller (`crossIntoParent` below), which runs
    // this same cascade from `view === 'year'`: with `year` just cleared to `null` above, staying
    // on the year view would leave `useTimelineYear` with nothing to fetch for this key right now
    // (its own file header) and the page stuck showing `year-loading` forever. "Choosing a parent
    // shows their years" (FR-017's own task brief) is this, read plainly: the years list for
    // whoever was just chosen, not a year page with no year left to show.
    setView('years');
  }, []);

  // 033 T026 (FR-017, FR-022): a parent chosen in `Gateway` -- the same person-change cascade
  // `PeopleRail`'s own face tap already runs (`selectPerson`), reused rather than duplicated.
  // `Gateway` itself carries no reset logic of its own; see its own file header.
  //
  // `parent?.isSelf ? null : ...` is the exact same collapse `PeopleRail`'s own `onSelectPerson`
  // already does above: `Gateway`'s own list carries the same `LifelinePersonResponse` shape a
  // chain step does (`IsSelf` included), so the signed-in viewer can in principle appear as a
  // gateway branch too (looking at one's own child's "start of a life", where the viewer is the
  // recorded parent) -- the same person must collapse to the same `null`, not a second id for it.
  const crossIntoParent = useCallback((parent) => {
    selectPerson(parent?.isSelf ? null : (parent?.personId ?? null));
  }, [selectPerson]);

  const openYear = useCallback((nextYear) => {
    setYear(nextYear);
    setMode('highlights');
    setFocus(null);
    setOpenEntryId(null);
    setMediaIndex(0);
    setView('year');
  }, []);

  const backToYears = useCallback(() => {
    // 033 scroll follow-up: the years list is about to mount fresh -- let it restore once more.
    yearsRestoredRef.current = false;
    setView('years');
  }, []);

  // 033 T024 (FR-005): "Jump to a year" -- opened from `YearHeader`'s own `onTapYear` hook
  // (Task 7), closed either by a pick or by a plain dismissal (the sheet's own backdrop, grab
  // handle, or Android's back button).
  const openJump = useCallback(() => {
    setJumpOpen(true);
  }, []);

  const closeJump = useCallback(() => {
    setJumpOpen(false);
  }, []);

  // A year picked in the sheet runs the exact same reset cascade `openYear` already runs for the
  // years list and the previous/next arrows -- jumping to a year is "open this year", not a
  // transition of its own -- and closes the sheet so the year page underneath is what is left on
  // screen.
  const jumpToYear = useCallback((nextYear) => {
    setJumpOpen(false);
    openYear(nextYear);
  }, [openYear]);

  const showAll = useCallback(() => {
    setMode('all');
    setFocus(null);
    setOpenEntryId(null);
    setMediaIndex(0);
  }, []);

  const backToHighlights = useCallback(() => {
    // 033 scroll follow-up: the highlights `ScrollView` is about to mount fresh (Show all's own
    // `View` takes its place in the tree while `mode === 'all'`) -- let it restore once more.
    yearHighlightsRestoredRef.current = false;
    setMode('highlights');
    setFocus(null);
    setOpenEntryId(null);
    setMediaIndex(0);
  }, []);

  // 033 T012 (FR-008): tapping a memory or trip row in `HighlightList` focuses the photo area
  // above on that row's own moments; `key` is the same identity `HighlightList.js`'s own
  // `highlightKey` already gives each row, carried back down as `focusedKey` so the tapped row
  // can mark itself. Nothing else resets here -- only the photo area changes, never the list.
  const focusMoment = useCallback((key, moments) => {
    setFocus({ key, moments });
  }, []);

  // FR-008's "All of <year>" -- clears the focus back to the default highlight-order gallery.
  const clearFocus = useCallback(() => {
    setFocus(null);
  }, []);

  // 033 T014 (FR-018/FR-019): the one memory currently open, by `entryId`. Toggling closes
  // whichever was open -- there is only ever one `openEntryId`, so opening a second row's
  // control always closes the first, regardless of which list it was in -- and opens the
  // tapped one instead. In highlights mode only, it also scrolls that row into view from its
  // own last-measured position (`rowOffsetsRef`, reported by `handleRowLayout` below); Show
  // all scrolls itself (`ShowAllList.js`'s own `scrollToIndex` effect). See this file's own
  // header for both mechanisms, and the approximation the highlights one carries.
  const toggleMemory = useCallback((entryId) => {
    const next = openEntryId === entryId ? null : entryId;
    setOpenEntryId(next);
    if (next && mode === 'highlights') {
      const y = rowOffsetsRef.current[next];
      if (typeof y === 'number') {
        highlightsScrollRef.current?.scrollTo({ y: Math.max(y - ROW_SCROLL_TOP_PADDING, 0), animated: true });
      }
    }
  }, [openEntryId, mode]);

  // Each highlights row reports its own last-measured `y` here as it lays out -- a plain
  // mutable ref, never state, so a row merely laying out never itself triggers a re-render.
  const handleRowLayout = useCallback((entryId, y) => {
    rowOffsetsRef.current[entryId] = y;
  }, []);

  // 033 scroll follow-up (FR-022): the years list's own `onScroll`/`onContentSizeChange` -- see
  // `scrollRef`'s own comment above for why a ref, not state, and why "once per mount" is the
  // right amount of restoring.
  const handleYearsScroll = useCallback((e) => {
    scrollRef.current.years = e.nativeEvent.contentOffset.y;
  }, []);

  const handleYearsContentSizeChange = useCallback(() => {
    if (yearsRestoredRef.current) return;
    yearsRestoredRef.current = true;
    // A fresh mount with nothing ever scrolled is already at the top -- skip the native call
    // entirely rather than issuing a harmless-but-pointless scroll-to-zero on every first mount.
    if (scrollRef.current.years > 0) {
      yearsListRef.current?.scrollToOffset({ offset: scrollRef.current.years, animated: false });
    }
  }, []);

  // The year page's own highlights `ScrollView` (`year-highlights-scroll`) -- `highlightsScrollRef`
  // is the same ref `toggleMemory` already scrolls by a measured row offset; this is a second,
  // independent use of it (restoring the year's own remembered offset once per mount, rather
  // than scrolling to a specific row).
  const handleHighlightsScroll = useCallback((e) => {
    scrollRef.current.year = e.nativeEvent.contentOffset.y;
  }, []);

  const handleHighlightsContentSizeChange = useCallback(() => {
    if (yearHighlightsRestoredRef.current) return;
    yearHighlightsRestoredRef.current = true;
    // Same as the years list above: nothing to restore on a fresh mount with offset still 0.
    if (scrollRef.current.year > 0) {
      highlightsScrollRef.current?.scrollTo({ y: scrollRef.current.year, animated: false });
    }
  }, []);

  // 033 T016 (FR-021): "Open in Journal" -- `MemoryPanel`'s own button (gated there, to the
  // viewer's own memories, via `isOwnMemory`; nothing here re-checks that). A pure navigation
  // call per `contracts/journal-open.md` -- it reads and sets none of this screen's own state,
  // which is what makes FR-022's "survive" hold with no restore code of its own (see this
  // file's own header).
  const openInJournal = useCallback((entryId) => {
    navigation?.navigate('Journal', {
      openMemory: { entryId, returnTo: 'Timeline', requestedAt: Date.now() },
    });
  }, [navigation]);

  // Fix (review finding on T017): the real `onAfterWrite` a star/Hide/trip-Hide write calls once
  // it succeeds -- originally two direct `dropAndRefetchYear` calls, one per hook instance (see
  // this file's own header, "Fix (review finding on T017)", for why each needed the real `year`
  // rather than either hook's own default argument). 036 T005 (research R7, this file's own
  // header) replaces those two calls with one announcement: keeping both was tried first and
  // measurably double-fetched, and the announcement alone already reaches both of this screen's
  // own caches (each subscribes to it) with nothing lost.
  const refreshAfterWrite = useCallback(() => {
    announceTimelineChange();
  }, []);

  // FR-019's "that memory's photos" -- looked up in whichever list is actually on screen
  // (highlights' own moments, or Show all's), never a second read invented for the panel.
  const openMoments = useMemo(() => {
    if (!openEntryId) return [];
    const source = mode === 'all'
      ? (allYear.yearData?.moments || [])
      : momentsFromHighlights(highlightsYear.yearData?.highlights);
    const found = source.find((m) => m?.entryId === openEntryId);
    return found ? [found] : [];
  }, [openEntryId, mode, allYear.yearData, highlightsYear.yearData]);

  // 033 T025 (FR-005): the sideways swipe between listed years -- rebuilt only when `year` or
  // `listedYears` actually changes (the guard string below), so its closures are never stale
  // mid-gesture without rebuilding the `PanResponder` on every unrelated re-render. See this
  // file's own header, "033 T025", for the claim-threshold and direction judgment calls.
  const swipeGuard = `${year}:${listedYears.join(',')}`;
  const swipeGuardRef = useRef(null);
  const panResponderRef = useRef(null);
  if (swipeGuardRef.current !== swipeGuard) {
    swipeGuardRef.current = swipeGuard;
    panResponderRef.current = PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_evt, gestureState) => isClearlyHorizontalDrag(gestureState),
      onPanResponderRelease: (_evt, gestureState) => {
        if (!isClearlyHorizontalDrag(gestureState)) return;
        if (Math.abs(gestureState.dx) < SWIPE_STEP_MIN_DISTANCE) return;
        const { previousYear, nextYear } = neighboursOf(year, listedYears);
        if (gestureState.dx < 0) {
          if (nextYear != null) openYear(nextYear);
        } else if (previousYear != null) {
          openYear(previousYear);
        }
      },
    });
  }

  if (view === 'years') {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <Text style={styles.brand}>Timeline</Text>
        <PeopleRail
          steps={chain.steps}
          path={chain.path}
          canSwitch={chain.canSwitch}
          selectedPersonId={selectedPersonId}
          onSelectPerson={(p) => selectPerson(p?.isSelf ? null : (p?.personId ?? null))}
          onChoose={chain.choose}
          // 036 T008 reworked the rail to draw each face's own name always and the chosen
          // person's name *and life years* below the row only when asked for (FR-033, which is
          // Generations' own rule -- Same year's states carry no such line). This is Generations,
          // so it asks for it; everything else about this call site is unchanged, and the
          // chosen-by-column set FR-033's "exactly one chosen" really wants arrives with T010.
          showLifeYears
        />
        <Text style={styles.travelHeading}>{TIMELINE_TRAVEL_TO_A_YEAR_TEXT}</Text>
        <YearList
          ref={yearsListRef}
          status={overviewStatus}
          years={overview?.years}
          error={overviewError}
          onRetry={reloadOverview}
          onSelectYear={openYear}
          onScroll={handleYearsScroll}
          onContentSizeChange={handleYearsContentSizeChange}
        />
      </SafeAreaView>
    );
  }

  // view === 'year'
  const highlights = highlightsYear.yearData?.highlights;
  const moreCount = highlightsYear.yearData?.moreCount;
  const caption = highlightsYear.yearData?.caption;

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.headerWrap}>
        <YearHeader
          person={person}
          year={year}
          listedYears={listedYears}
          onBack={backToYears}
          onPrevYear={openYear}
          onNextYear={openYear}
          onTapYear={openJump}
        />
      </View>

      <JumpToYear
        visible={jumpOpen}
        years={listedYearRows}
        currentYear={year}
        onSelectYear={jumpToYear}
        onDismiss={closeJump}
      />

      {highlightsYear.status === TimelineLoadStatus.LOADING && (
        <View style={styles.centered} testID="year-loading">
          <ActivityIndicator color={PRIMARY} size="large" />
        </View>
      )}

      {highlightsYear.status === TimelineLoadStatus.FAILED && (
        <YearLoadError onRetry={() => highlightsYear.dropAndRefetchYear(year)} />
      )}

      {highlightsYear.status === TimelineLoadStatus.READY && (
        <View style={styles.flexFill}>
          {/* Fix (C2/I1): a write-triggered refresh keeps this whole subtree mounted (see this
              file's own header, "Fix (final whole-branch review, C2/I1)") -- this is the one
              visible sign of it, shown beside the existing content rather than in place of it.
              `allYear.isRefreshing` is included because the same `mode === 'all'` write (star/
              Hide in Show all) refreshes both views at once (`refreshAfterWrite`), and this line
              sits above both bodies. */}
          {(highlightsYear.isRefreshing || allYear.isRefreshing) && (
            <Text style={styles.refreshingText} testID="year-refreshing-indicator">
              {TIMELINE_REFRESHING_TEXT}
            </Text>
          )}

          {/* FR-019: the caption is hidden while a memory is open, same as the shrunk photo
              area below -- both fall back to their normal form the moment `openEntryId`
              clears, with no "restore" code of their own (see this file's own header). */}
          {mode === 'highlights' && !openEntryId && (
            <YearCaption
              caption={caption}
              year={year}
              isOwnTimeline={person ? Boolean(person.isSelf) : true}
              onAfterWrite={refreshAfterWrite}
            />
          )}

          <YearMedia
            highlights={highlights}
            focus={
              openEntryId
                ? { moments: openMoments, small: true }
                : (focus ? { moments: focus.moments, label: timelineAllOfYearText(year), onClear: clearFocus } : null)
            }
          />

          {/* 033 T025 (FR-005): the sideways swipe's own `PanResponder` is attached here, on the
              list region only -- never on the outer `View` above that also carries
              `YearCaption`/`YearMedia`, so the photo strip's own touches are structurally
              outside it (see this file's own header, "033 T025"). */}
          <View style={styles.swipeRegion} testID="year-swipe-region" {...panResponderRef.current.panHandlers}>
            {mode === 'highlights' ? (
              <ScrollView
                ref={highlightsScrollRef}
                style={styles.scroll}
                onScroll={handleHighlightsScroll}
                scrollEventThrottle={16}
                onContentSizeChange={handleHighlightsContentSizeChange}
                testID="year-highlights-scroll"
              >
                <View style={styles.sectionHeadingRow}>
                  <Text style={styles.sectionHeading}>{TIMELINE_HIGHLIGHTS_HEADING_TEXT}</Text>
                  <Text style={styles.sectionCount}>{(highlights || []).length}</Text>
                </View>
                <HighlightList
                  highlights={highlights}
                  moreCount={moreCount}
                  year={year}
                  onShowAll={showAll}
                  onFocusMoment={focusMoment}
                  focusedKey={focus?.key ?? null}
                  onToggleExpand={toggleMemory}
                  expandedEntryId={openEntryId}
                  currentUserId={authUser?.id}
                  onRowLayout={handleRowLayout}
                  onOpenInJournal={openInJournal}
                  onAfterWrite={refreshAfterWrite}
                  isOwnTimeline={person ? Boolean(person.isSelf) : true}
                  personId={person?.personId ?? null}
                />

                {/* 033 T026 (FR-017): below the highlights, at the start of a life only --
                    `Gateway` itself renders nothing when `yearData.gateway` is empty (every
                    other year). Highlights-only, same as the web (see `Gateway.js`'s own
                    header) -- the `mode === 'all'` branch below never reaches here. */}
                <Gateway gateway={highlightsYear.yearData?.gateway} onSelectParent={crossIntoParent} />
              </ScrollView>
            ) : (
              <View style={styles.flexFill}>
                {allYear.status === TimelineLoadStatus.LOADING && (
                  <View style={styles.centered} testID="show-all-loading">
                    <ActivityIndicator color={PRIMARY} size="large" />
                  </View>
                )}

                {allYear.status === TimelineLoadStatus.FAILED && (
                  <YearLoadError onRetry={() => allYear.dropAndRefetchYear(year)} />
                )}

                {allYear.status === TimelineLoadStatus.READY && (
                  <ShowAllList
                    person={person}
                    year={year}
                    moments={allYear.yearData?.moments}
                    onBack={backToHighlights}
                    onToggleExpand={toggleMemory}
                    expandedEntryId={openEntryId}
                    currentUserId={authUser?.id}
                    onOpenInJournal={openInJournal}
                    onAfterWrite={refreshAfterWrite}
                    isOwnTimeline={person ? Boolean(person.isSelf) : true}
                    hiddenTrips={allYear.yearData?.hiddenTrips}
                  />
                )}
              </View>
            )}
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  brand: { color: TEXT, fontSize: 24, fontWeight: '800', paddingHorizontal: 18, paddingTop: 12 },
  travelHeading: {
    color: MUTED,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    paddingHorizontal: 18,
    marginTop: 14,
    marginBottom: 4,
  },
  headerWrap: { paddingHorizontal: 18, paddingTop: 8 },
  flexFill: { flex: 1, paddingHorizontal: 18 },
  scroll: { flex: 1, paddingHorizontal: 18 },
  // 033 T025: no padding of its own -- it only wraps the existing `ScrollView`/`View` below,
  // which already carry their own `paddingHorizontal` (see `scroll`/`flexFill` above); adding it
  // here too would double it.
  swipeRegion: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40, gap: 12 },
  errorText: { color: MUTED, fontSize: 14, textAlign: 'center' },
  // Fix (C2/I1): small and unobtrusive, by design -- this must never read as a loading state
  // that implies anything below it is not really there yet (it is; see this file's own header).
  refreshingText: { color: MUTED, fontSize: 11, fontWeight: '600', marginTop: 4, marginBottom: -2 },
  retryBtn: { paddingVertical: 10, paddingHorizontal: 22, borderRadius: 20, backgroundColor: PRIMARY },
  retryText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  sectionHeadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, marginBottom: 6 },
  sectionHeading: { color: TEXT, fontSize: 16, fontWeight: '800' },
  sectionCount: {
    color: MUTED,
    fontSize: 12,
    fontWeight: '700',
    backgroundColor: '#16263f',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 1,
    overflow: 'hidden',
  },
});
