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
 * <b>Superseded by 036 T010 (below), and kept for the history.</b> `personId` state, `selectPerson`
 * and `selectedPersonId` are gone: the line is now always the reader's and a tap moves a chosen
 * <em>depth</em> in it. What this section describes -- the reset cascade a person change runs, and
 * the collapse of the viewer's own face to "the signed-in viewer" -- is unchanged; only what is
 * tapped to cause it has moved.
 * </p>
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
 * ⚠ <b>036 T022 moved the rule itself out of this file</b>, to
 * `components/timeline/timelineSwipe.js`, so that Same year's own list swipes exactly the same way
 * (FR-024). `isClearlyHorizontalDrag`, the three thresholds and the claim-early/commit-late shape
 * are all there now, unchanged -- read that file's header for the two judgment calls (the claim
 * threshold, and claiming early while committing late) in full, since they are the reason the
 * numbers are what they are. The move is behaviour-preserving, and
 * `__tests__/TimelineScreen.moving.test.js` passing with no edit at all is what says so.
 * </p>
 * <p>
 * What is still this file's own is <b>which year is the neighbour</b>, resolved at release time by
 * `neighboursOf`: `yearSwipePanConfig`'s two callbacks take no direction and no year, deliberately,
 * because Generations and Same year answer "which year is next?" by genuinely different rules.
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
 * <h3>036 T010 (FR-002, FR-033, FR-035, research R14): the line is the reader's, and Generations
 * keeps a chosen <b>depth</b> in it</h3>
 * <p>
 * <b>The defect this replaces.</b> Until this task, a face tapped in `PeopleRail` set this
 * screen's own `personId` state, and that same `personId` was handed to `useLifelineChain` -- which
 * asks the server for the line <em>above whoever it is asked about</em>. So tapping your father
 * rebuilt the row as father and grandfather and you dropped off the row you had just tapped in;
 * tapping the grandfather left one face where there had been three. Every tap removed the people
 * below the one it chose. Research R14 states it exactly: "`TS` passes the tapped person as
 * `personId` to `useLifelineChain`, and the server builds the line from that person upward, so
 * everyone younger leaves the row."
 * </p>
 * <p>
 * <b>The fix, R14's own:</b> `useLifelineChain(null, readerLineage)` -- <b>always the reader,
 * never the tapped person</b>, the same call `useSameYearData` (036 T006) already makes for Same
 * year's side. What a tap changes instead is `chosenDepth`: which <em>place</em> of that one line
 * is chosen (`data-model.md`'s own `depth` row: "the one chosen place in the line; 0, the reader,
 * at start"). The person standing there supplies `personId` for the overview and the year reads,
 * and the path handed to their year reads is the part of the path above them (`path.slice(depth)`,
 * R14). Nothing a tap does touches `steps`, so no face can move or leave (FR-002's "All faces MUST
 * stay on the row whatever is tapped", SC-008).
 * </p>
 * <p>
 * <b>The reader's own lineage is captured, not re-fetched</b> -- `readerLineage` is set from the
 * overview whenever the overview on screen <em>is</em> the reader's own -- nobody but the reader
 * chosen (`chosenPersonId === null`, which is how the screen loads) <em>and</em> the overview
 * itself saying it is theirs (`overview.person.isSelf`; <b>fix, code review, Important 2</b>: the
 * first test alone passed in the one commit where the chosen depth had returned to 0 but the
 * relative's overview had not yet been replaced, which latched that relative's restarting lineage
 * as the reader's). So the chain's fallback costs no extra request. This is a
 * verbatim port of the web's own fix for the same defect (`foot-print-web`
 * `TimelinePage.jsx`'s `readerLineage`: "Captured while nobody is selected, which is how the screen
 * loads, so it costs no extra request"). <b>Judgment call:</b> a <em>relative's</em> overview
 * carries a lineage that restarts at them, so feeding the chain whichever overview is on screen
 * would restart the row even with the chain endpoint unavailable -- the capture is what keeps the
 * degraded path rooted at the reader too.
 * </p>
 * <p>
 * <b>A switch keeps the depth</b> (FR-033's "Choosing another parent for the chosen person's place
 * MUST show the new person's years"): `chosenDepth` is an index into the line, and a switch only
 * changes <em>who</em> stands at that index, so the newly switched-in person is shown with no
 * extra wiring. <b>The edge case</b> -- "a switch on Generations leaves the chosen place with
 * nobody (the new line is shorter)" -- is `depthOnLine` below: the chosen place is resolved
 * against the line as it is now, stepping back towards the reader to the deepest place that still
 * has a person. <b>Judgment call: it is derived, not stored.</b> `chosenDepth` keeps what was
 * actually chosen and the effective `depth` is computed from it every render, so the chosen place
 * can never point at nobody even for one render (no effect to race, no "fix it afterwards" state
 * update), and switching back to a longer line returns to the place that was chosen rather than
 * leaving the reader stranded one step up.
 * </p>
 * <p>
 * <b>The window is this screen's own</b> (`data-model.md`: "`lineage` and `window` ... Generations
 * and Same year each keep their own"), held here rather than inside `PeopleRail` because FR-035
 * needs to move it (below). Moving it never changes the chosen depth -- an arrow is for looking
 * further back, and changing who is chosen is a tap's job (FR-033) and would fire a fresh overview
 * and year read nobody asked for. On a line deeper than the window the chosen place can therefore
 * be scrolled off the row, and `PeopleRail` rings and dims nobody -- correctly: none of the three
 * faces on screen is the chosen one. <b>Fix (code review, Important 3):</b> the caption below the
 * row is the one part of that which must not follow the window, because it names a person rather
 * than marking a column, and the years listed underneath still belong to whoever is chosen -- it
 * used to name the first face on the row, which said the wrong person's name over the right
 * person's years. It is now handed `captionPerson` explicitly, so it names whoever is actually
 * chosen whether their column is on screen or not.
 * </p>
 * <p>
 * <b>FR-035, a parent offered on a year page</b> (`crossIntoParent` below): "Choosing a parent's
 * life offered on a year page MUST make that parent the chosen face in the same row." A parent
 * already standing on the line is simply chosen where they are -- no path is re-walked, so no
 * deeper choice is discarded. One who is not (the mother, while the father's line is the one
 * walked) is brought onto it by setting the switch at the chosen person's own depth and choosing
 * the place beyond it, and the window is moved only as far as it must be for that place to be on
 * the row. <b>Judgment call:</b> with switching unavailable (`canSwitch` false -- the chain not
 * deployed, or a thrown error; see `useTimelineData.js`'s own degrade) a parent who is not already
 * on the line cannot be placed on it, and the chosen place is left where it is rather than
 * pointing it at whoever the fallback lineage happens to hold at the next depth -- showing the
 * wrong person's years is worse than showing the same person's again.
 * </p>
 *
 * <h3>036 T012: the **Generations · Same year** switch, and Same year mounted once then hidden</h3>
 * <p>
 * FR-001: "The Timeline tab MUST carry a switch **Generations · Same year** at the top of its list
 * of years. Same age MUST NOT be offered. The tab MUST still open on Generations with the reader's
 * own years." `tabMode` below is `data-model.md`'s own `mode` row (`generations` at start),
 * <b>renamed only because 033's `mode` (`highlights`/`all`) already has the name in this file</b>.
 * The switch is drawn once, above both sides, and only while the side on screen is showing a list
 * of years -- Generations' own year page carries `YearHeader` instead, as it always has.
 * </p>
 * <p>
 * <b>Same year is mounted on first use and from then on only hidden.</b> This is research R11's
 * own decision ("`SameYear` is mounted on first use and then only hidden, so each side keeps its
 * state and scroll (FR-029). Nothing is written to disk"), and it is what every piece of state
 * `useSameYearPlace` holds depends on -- that hook deliberately contains no persistence and no
 * restore code, so an unmount loses the reader's place outright. Two things implement it, and
 * both are needed:
 * </p>
 * <ul>
 *   <li><b>`sameYearUsed` only ever goes from `false` to `true`.</b> Nothing sets it back, so the
 *   `{sameYearUsed && ...}` below is a one-way gate rather than a condition that tracks the mode
 *   -- `{tabMode === 'sameYear' && <SameYear/>}` would unmount the subtree on every switch back
 *   to Generations, which is the failure this is written to avoid.</li>
 *   <li><b>Switching sides changes a style, not the tree.</b> Each side sits in its own pane, both
 *   panes stay rendered, and the one not showing gets `display: 'none'` -- plus
 *   `pointerEvents="none"` and `accessibilityElementsHidden`, so "hidden" means hidden to touch
 *   and to a screen reader as well, not merely invisible. React keeps both subtrees and their
 *   state.</li>
 * </ul>
 * <p>
 * <b>The native scroll offsets are the one part of this that cannot be proved here</b> (036 T012
 * fix round 1, review Important 1). Yoga lays a `display: 'none'` node out at zero size and does
 * not lay its children out at all, so whether a `FlatList` inside the hidden pane keeps its own
 * native offset needs a device to answer. Both offsets are still *stored* throughout (`scrollRef`
 * is untouched by a switch, since nothing unmounts), so the fix is to re-apply them when a pane
 * comes back into view rather than only once per mount -- see the effect beside
 * `handleHighlightsContentSizeChange`, and `SameYear.js`'s own equivalent. It costs nothing if the
 * native offset survives on its own, and saves FR-029 if it does not.
 * </p>
 * <p>
 * Generations' own side is unchanged by this, including its early `view === 'years'` split --
 * that split is now a choice of which body goes <i>inside</i> its pane rather than a choice of
 * which screen to return, so a Same year that is mounted is not torn down by Generations opening
 * a year either.
 * </p>
 * <p>
 * <b>Each side keeps its own everything.</b> Generations' chosen depth, window, open year and
 * scroll are this file's own state; Same year's chosen people, window, open year and scroll are
 * `SameYear.js`'s. Neither switch touches the other's, because the switch touches nothing but
 * `tabMode`.
 * </p>
 * <p>
 * <b>Refresh when the tab regains focus</b> (research R8). `navigation.addListener('focus', ...)`
 * is this repo's existing way of noticing it (`EventDetailScreen.js`), used here rather than
 * `useFocusEffect` because that hook throws outside a navigation container and this screen is
 * mounted bare by every one of its own tests. What a focus does depends on which side is showing:
 * </p>
 * <ul>
 *   <li><b>Same year</b>: `useSameYearData().refresh()`, reached through `sameYearRef`. It is
 *   quiet by construction -- a key with a ready answer keeps serving it while the re-read is in
 *   flight -- which is exactly what R8 asks for ("quietly re-read the line's overviews and the
 *   open year, keeping the place").</li>
 *   <li><b>Generations</b>: the open year's own reads, through `dropAndRefetchYear`, which has
 *   been equally quiet since the C2/I1 fix above. <b>Judgment call: its list of years is
 *   deliberately not re-read.</b> The only reload `useTimelineOverview` offers sets its status
 *   back to `loading` first, which unmounts `YearList` and loses the reader's scroll position --
 *   and FR-029 requires that position survive a tab switch. A quiet overview re-read does not
 *   exist yet; adding one is worth its own task, and until it does, leaving the list alone is the
 *   half of the trade that does not break a requirement. 033 did not re-read on focus at all, so
 *   nothing regresses.</li>
 * </ul>
 *
 * <h3>041 T006 (FR-001): Same age added as the switch's third member</h3>
 * <p>
 * FR-001 now reads "The Timeline tab's switch MUST offer Generations, Same year and Same age" --
 * the 036 T012 section above quotes FR-001 as it stood before this task, including "Same age MUST
 * NOT be offered", kept for the history rather than rewritten, since that was a deliberate decision
 * at the time, not a mistake. `TIMELINE_MODES.SAME_AGE` and `MODE_OPTIONS`' third entry are this
 * task's only change: Same age is offered last, exactly as `MODE_OPTIONS`' own order already means
 * "the order they are offered in" for the first two. Selecting it only ever sets `tabMode` --
 * `showingSameYear` (and everything built from it: which pane is hidden, `refreshOnFocus`'s own
 * branch) still only ever distinguishes Same year from "not Same year", so choosing Same age today
 * leaves whichever pane Generations already had on screen visible and does not crash. Drawing Same
 * age's own pane -- the list of ages, mounted once and then only hidden the way `SameYear` is -- is
 * deliberately not built here; that is Tasks 7-9 (`TimelineScreen.sameAge.test.js`), which is also
 * where `showingSameYear`'s two-way split needs to grow a third branch.
 * </p>
 *
 * <h3>041 T007 (FR-002, FR-003): Same age's own pane -- the face row and the list of ages</h3>
 * <p>
 * `showingSameYear`'s two-way split is now three-way: `showingSameAge` and `generationsHidden`
 * (`showingSameYear || showingSameAge`) are what the scroll guards, the restore effect and the
 * generations pane's own hidden style actually need -- see each of their own comments, updated by
 * this task. `sameAgeUsed` mounts `components/timeline/sameAge/SameAge.js` on first use and never
 * unmounts it again, the same rule `sameYearUsed` keeps for `SameYear`; `sameAgeAtList` is its own
 * mirror of `sameYearView`, read only for `showingModeSwitch` (the brand and the switch are drawn
 * over a list of ages, never over an open one, FR-001).
 * </p>
 * <p>
 * <b>Everything Same age itself holds lives inside `SameAge.js`, not here</b> -- the chooser, the
 * window, which age (if any) is open, and for whom. An early draft of this task called
 * `useSameYearData` straight from this function's own body instead, and it fetched Same age's
 * three overviews on every render of this screen, from the very first one, regardless of
 * `tabMode`: a Hook cannot itself be gated the way `{sameAgeUsed && <SameAge/>}` gates a child
 * component's mounting. `TimelineScreen.sameYear.test.js`'s own "Same year has not been mounted at
 * all yet: nothing is read for anybody else" check is what caught it (Same age's three extra reads
 * showed up in a count that was supposed to be Generations' alone). `SameYear.js` already makes
 * exactly this choice, for the same reason; `SameAge.js`'s own header states it in full.
 * </p>
 * <p>
 * <b>Not built here, deliberately:</b> the rich age page (the large photo, Photos | Map,
 * highlights by month) is `tasks.md` T008's own job, built from 036's parts fed with
 * `yearFor = birthYear + N`; Same age's place-tracking hook (T017) and the dropped-person notice
 * (T014) are later tasks too. What tapping an age or a card opens today is deliberately minimal --
 * see `SameAge.js`'s own header for exactly what that is and is not.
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
 * `PeopleRail`'s own face tap already runs (033 T23) -- rather than a second reset path. (036 T010
 * keeps exactly this arrangement, with `chooseDepth` in `selectPerson`'s place and the rest of the
 * paragraph still true of it; what FR-035 adds on top is below.) One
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
import PeopleRail, { FATHER, MOTHER, VISIBLE } from '../components/timeline/PeopleRail';
import Gateway from '../components/timeline/Gateway';
import YearList from '../components/timeline/YearList';
import YearHeader, { neighboursOf } from '../components/timeline/YearHeader';
import YearCaption from '../components/timeline/YearCaption';
import YearMedia from '../components/timeline/YearMedia';
import HighlightList from '../components/timeline/HighlightList';
import ShowAllList from '../components/timeline/ShowAllList';
import JumpToYear from '../components/timeline/JumpToYear';
import SameYear from '../components/timeline/sameYear/SameYear';
import { SAME_YEAR_VIEW } from '../components/timeline/sameYear/useSameYearPlace';
import SameAge, { SAME_AGE_VIEW } from '../components/timeline/sameAge/SameAge';
import { SameAgeStatus } from '../components/timeline/sameAge/sameAgeModel';
import { momentsFromHighlights } from '../components/timeline/timelineModel';
import { useTravelHeadingStyle } from '../components/timeline/timelineStyles';
// 036 T022: 033 T025's own swipe rule, moved out of this file so Same year's list swipes the same
// way -- see `timelineSwipe.js`'s own header, and this file's "033 T025" section.
import { yearSwipePanConfig } from '../components/timeline/timelineSwipe';
import {
  TIMELINE_TRAVEL_TO_A_YEAR_TEXT,
  TIMELINE_HIGHLIGHTS_HEADING_TEXT,
  TIMELINE_YEAR_LOAD_ERROR_TEXT,
  TIMELINE_RETRY_BUTTON_TEXT,
  TIMELINE_REFRESHING_TEXT,
  TIMELINE_GENERATIONS_TAB_TEXT,
  TIMELINE_SAME_YEAR_TAB_TEXT,
  TIMELINE_SAME_AGE_TAB_TEXT,
  timelineAllOfYearText,
} from '../components/timeline/timelineWording';
import { makeStyles } from '../theme/makeStyles';
import { useLook } from '../theme/LookProvider';
import { useTimelineVariant } from '../components/timeline/TimelineVariant';
import { NewPage } from '../screenStyles/frame/NewPage';






/** How far above the opened row's own measured top `toggleMemory` scrolls it to -- enough that
 * the row is not pinned to the very edge of the screen. See this file's own header,
 * "033 T014: `openEntryId`", for the approximation this offset is already part of. */
const ROW_SCROLL_TOP_PADDING = 16;

/**
 * 036 T010 (`data-model.md`'s `depth` row, FR-033's own edge case): the chosen place resolved
 * against the line as it actually is now -- `wanted` while somebody stands there, and otherwise
 * "the deepest place below it that has a person", stepping back towards the reader. 0, the reader,
 * is always the answer of last resort: a line with nobody on it at all (still loading, or a chain
 * and a lineage that both came back empty) has no other place to be.
 *
 * <p>See this file's own header, "036 T010", for why this is derived every render rather than
 * written back into state.</p>
 */
function depthOnLine(steps, wanted) {
  const line = Array.isArray(steps) ? steps : [];
  const asked = Number.isInteger(wanted) && wanted > 0 ? wanted : 0;
  for (let place = Math.min(asked, line.length - 1); place > 0; place -= 1) {
    if (line[place]?.person) return place;
  }
  return 0;
}

/**
 * 036 T012: `data-model.md`'s `mode` row -- the sides of the Timeline tab. Started as exactly two,
 * with FR-001 saying "Same age MUST NOT be offered" and this comment saying so was deliberate; 041
 * T006 is FR-001 naming a third ("Generations, Same year and Same age") and adding it here (see
 * this file's own header, "041 T006").
 */
export const TIMELINE_MODES = Object.freeze({
  GENERATIONS: 'generations',
  SAME_YEAR: 'sameYear',
  SAME_AGE: 'sameAge',
});

/** The order they are offered in, which is the order FR-001 names them: "Generations, Same year
 * and Same age" -- Same age last (041 T006). */
const MODE_OPTIONS = Object.freeze([
  { mode: TIMELINE_MODES.GENERATIONS, text: TIMELINE_GENERATIONS_TAB_TEXT, testID: 'timeline-mode-generations' },
  { mode: TIMELINE_MODES.SAME_YEAR, text: TIMELINE_SAME_YEAR_TAB_TEXT, testID: 'timeline-mode-same-year' },
  { mode: TIMELINE_MODES.SAME_AGE, text: TIMELINE_SAME_AGE_TAB_TEXT, testID: 'timeline-mode-same-age' },
]);

/**
 * 036 T012 (FR-001): the **Generations · Same year** switch at the top of the tab. Presentational
 * -- it reports which side was asked for and decides nothing, in particular nothing about
 * mounting (see this file's own header, "036 T012").
 */
function ModeSwitch({ mode, onChange }) {
  const styles = useStyles();
  return (
    <View style={styles.modeSwitch} testID="timeline-mode-switch">
      {MODE_OPTIONS.map((option) => {
        const selected = mode === option.mode;
        return (
          <TouchableOpacity
            key={option.mode}
            testID={option.testID}
            style={[styles.modeOption, selected && styles.modeOptionSelected]}
            onPress={() => onChange?.(option.mode)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={option.text}
          >
            <Text style={[styles.modeText, selected && styles.modeTextSelected]}>{option.text}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

/** The year page's own "couldn't load this year" + "Try again" (FR-021/FR-026 on the web;
 * prototype state `year-error`) -- shared between the highlights read and the `all` read, since
 * it is one fact ("this read failed") rendered the same way wherever it happens. */
function YearLoadError({ onRetry }) {
  const styles = useStyles();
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
  const styles = useStyles();
  const travelHeadingStyle = useTravelHeadingStyle();
  const { palette } = useLook();
  // 094 T011: New Timeline's header and tabs. `null` (Classic) or a variant without both parts
  // draws exactly today's root, title and switch.
  const variant = useTimelineVariant();
  const newFrame = !!(variant && variant.Header && variant.Tabs);
  // --- data-model.md's own state table -----------------------------------------------------
  // depth (Generations): "the one chosen place in the line; 0, the reader, at start". 036 T010
  // (research R14) replaces 033's own `personId` state with it -- whose life is on screen is now
  // *derived* from which place of the reader's own line is chosen, which is what stops a tap
  // rebuilding the line from the tapped person (see this file's own header, "036 T010").
  // `chosenDepth` is what was chosen; `depth` below is that resolved against the line as it is now.
  const [chosenDepth, setChosenDepth] = useState(0);
  // window: which step of the line the leftmost column is -- data-model.md's own `window` row
  // ("Generations and Same year each keep their own"), held here rather than inside `PeopleRail`
  // because FR-035 has to move it (`bringDepthIntoView` below).
  const [windowStart, setWindowStart] = useState(0);
  // The reader's own lineage, captured from their own overview while it is the one on screen, as
  // the fallback `useLifelineChain` already knows how to use -- never a relative's, which restarts
  // at them (see this file's own header, "036 T010").
  const [readerLineage, setReaderLineage] = useState([]);

  // 036 T012: `data-model.md`'s `mode` row -- `generations` (at start) or `sameYear` (FR-001).
  // Named `tabMode` only because 033's `mode` (highlights/all) below already holds the name.
  const [tabMode, setTabMode] = useState(TIMELINE_MODES.GENERATIONS);
  // Whether Same year has ever been asked for. One-way: nothing sets it back to false, which is
  // what makes the `{sameYearUsed && ...}` below a mount-once gate rather than a condition that
  // would unmount the subtree -- and losing everything `useSameYearPlace` holds with it (FR-029;
  // see this file's own header, "036 T012").
  const [sameYearUsed, setSameYearUsed] = useState(false);
  // 036 T019 (T012's own cross-task flag): which view Same year is on, as `SameYear.js` reports it
  // (`useSameYearPlace().view`). Only the brand and the switch below read it: FR-001 puts both
  // above a list of years, and before T019 Same year had no year page to be on. It is never read
  // *down* into `SameYear` -- which view that side is on is that side's own to decide, the mirror
  // of `tabMode`, which is this screen's.
  const [sameYearView, setSameYearView] = useState(SAME_YEAR_VIEW.YEARS);
  // Same year's own `refresh` (research R8), handed up by `SameYear.js`. `null` until it is
  // mounted, which is the right answer for a focus with nothing cached to re-read.
  const sameYearRef = useRef(null);

  // 041 T007 (FR-001/FR-002/FR-003): Same age's own pane, mounted the same mount-once-hide way as
  // Same year above (`sameAgeUsed`, one-way). Everything Same age itself holds -- the chooser, the
  // window, which age (if any) is open, and for whom -- lives inside `SameAge.js`, its own
  // component, exactly as Same year's own state lives inside `SameYear.js` rather than here. It
  // has to be a component of its own, not a Hook call inlined into this one, because a Hook
  // cannot itself be gated the way a child component's mounting can -- an earlier draft called
  // `useSameYearData` straight from this function body and it fetched Same age's three overviews
  // on every render from the very first one, long before the reader had ever chosen Same age at
  // all; `TimelineScreen.sameYear.test.js`'s own "Same year has not been mounted at all yet:
  // nothing is read for anybody else" check is what caught it.
  const [sameAgeUsed, setSameAgeUsed] = useState(false);
  // 041 T007's own cross-task flag, the mirror of `sameYearView` above: which of Same age's two
  // views it is on, as `SameAge.js` reports it, read only for the brand/switch above (FR-001 puts
  // both over a list, never over an open age).
  const [sameAgeAtList, setSameAgeAtList] = useState(true);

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
  const { user: authUser, isLoading: authUserLoading, fetchProfile } = useAuth();

  // 041 T015 (FR-014): Same age's own `sameAgeModel.readerState` needs to tell a profile read that
  // failed apart from one still in flight -- `SameAge.js` has no network status of its own for the
  // *profile* (as distinct from the family-tree overview it already reads), so this is read here,
  // from the one context that has it.
  //
  // Fix round 1 (review, Important): `authUser` alone is not "the profile was read". Login stores
  // only the auth service's own sparse user (`AuthContext.js`'s own comment: "Login only returns a
  // sparse user (id/email)"), and the *real* profile read (`fetchProfile`, the one that can
  // actually answer "does this person have a birth date") only ever runs from `ProfileScreen.js`'s
  // own mount effect. Reading `authUser` truthy as `READY` (the original version of this line)
  // meant a reader who signed in and went straight to Timeline -- never opening Profile -- read as
  // `READY` off the sparse user alone, so `readerState` said `NEEDS_BIRTH_YEAR` and offered to add
  // a birth year that may already be sitting on their real, unread profile.
  //
  // `_etag` is the fix: `fetchProfile`/`updateProfile` are the only two places that ever set it
  // (`AuthContext.js`'s own `fetchProfile`: "Capture the ETag for optimistic concurrency"), so its
  // presence is an honest "this object came from a real profile read", never the sparse login one.
  // Its absence reads as `LOADING` (not yet known) rather than guessing `READY`, the same fail-safe
  // direction `combineStatus` already takes everywhere else in this feature.
  //
  // Final review fix (Important): a prior version of this comment argued `FAILED` was
  // unreachable dead code, because `authUser` cannot be `null` while this screen is mounted.
  // That reasoning answered the wrong question -- `readerState`'s `FAILED` branch (FR-014,
  // "profile not readable and no node year -> Couldn't load · Try again") is about the *fetch*
  // failing, not about `authUser` being absent, and the fetch effect just below was swallowing
  // that failure (`.catch(() => {})`) without recording it anywhere. `readerProfileFailed`,
  // set there, is what makes this branch real: a reader with no birth year saved anywhere and a
  // profile read that fails now gets the honest "Couldn't load · Try again" `readerState` was
  // already built to say, instead of silence. Deliberately no retry button here either (the
  // fetch effect's own doc says why) -- "never the ask" already applies once `readerState` says
  // `FAILED` at all. Declared here, above `readerProfileStatus`, which reads it -- not beside
  // the fetch effect below that sets it, where this file's own fix once left it, reading it
  // before its own declaration ever ran.
  const [readerProfileFailed, setReaderProfileFailed] = useState(false);
  const readerProfileStatus = authUserLoading
    ? SameAgeStatus.LOADING
    : (authUser?._etag
      ? SameAgeStatus.READY
      : (readerProfileFailed ? SameAgeStatus.FAILED : SameAgeStatus.LOADING));

  // Fix round 2 (review, Important): round 1 made `readerProfileStatus` honest, but left it stuck
  // at `LOADING` forever for a reader who goes straight to Same age without ever opening Profile
  // -- `_etag` is set only inside `AuthContext.fetchProfile`/`updateProfile`, and (confirmed by
  // grep) the *only* call sites for either are `ProfileScreen.js`'s and `MyPrivacyScreen.js`'s own
  // mount effects, neither of which this reader has any reason to have triggered. `ReaderNotice`
  // draws nothing at all for `LOADING` (the fail-safe "not sure yet" default, deliberately), so
  // without this the reader sees no ask and no "Couldn't load" either -- silence, for what is
  // likely the single most common first encounter with this feature: open the app, go straight to
  // Same age.
  //
  // This effect is what makes `LOADING` actually resolve for that path: once Same age has been
  // used at all (`sameAgeUsed`, the very same gate its own three overview reads already wait for,
  // so this adds no network call for a reader who never opens Same age) and the real read has not
  // happened yet (`authUser?._etag` absent), it makes that real read itself -- the very call
  // `ProfileScreen.js`'s own mount effect already makes, triggered here too, for a reader who may
  // never visit that screen at all. `fetchedReaderProfileRef` keeps this to one attempt per mount:
  // once it has fired, it does not fire again even if the fetch fails -- there is nowhere here to
  // show a one-off fetch error, and a silent retry loop is not worth adding for it (opening
  // Profile, or a fresh mount of this screen, is what tries again).
  const fetchedReaderProfileRef = useRef(false);
  // Final review fix (Important): the rejection used to be swallowed with nothing recorded,
  // which is what left `readerProfileStatus` (above) stuck at `LOADING` forever on a failure
  // instead of ever reaching `FAILED`. `readerProfileFailed` itself is declared above, beside
  // `readerProfileStatus` -- set here, not re-thrown or retried -- this effect's own
  // one-attempt-per-mount rule (see its doc above) is otherwise unchanged.
  useEffect(() => {
    if (!sameAgeUsed) return;
    if (authUser?._etag) return;
    if (fetchedReaderProfileRef.current) return;
    fetchedReaderProfileRef.current = true;
    fetchProfile().catch(() => {
      setReaderProfileFailed(true);
    });
  }, [sameAgeUsed, authUser?._etag, fetchProfile]);

  // 041 T015 (FR-014): "Add your birth year" -- Same age's own offer to a reader with no birth
  // year saved, opening this screen's own general edit form at the birth date
  // (`ProfileScreen.js`'s own `route.params.edit` handling, research R8).
  const onAddBirthYear = useCallback(() => {
    navigation?.navigate('Profile', { edit: 'birthDate' });
  }, [navigation]);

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

  // 033 T23 / 036 T010: the generation line -- `chain.path` replaces the old, never-set local
  // `path` state (see this file's own header). Rooted at the reader (`null`), always and
  // whatever is tapped: that one argument is research R14's own fix for the faces that used to
  // disappear, and it is the same call `useSameYearData` makes for Same year's side. An empty
  // `readerLineage` (nothing fetched yet) is what `useLifelineChain`'s own fallback already
  // treats as "no lineage yet" (an empty `steps`), not an error.
  const chain = useLifelineChain(null, readerLineage);
  const { path } = chain;
  const steps = chain.steps || [];

  // 036 T010: the chosen place, and whose life that makes this. `depth` is never left pointing at
  // nobody (`depthOnLine`, FR-033's own edge case), and depth 0 is the reader themselves, who is
  // always addressed as `null` -- "the signed-in viewer" (FR-001), never their own id, exactly as
  // 033's own `selectPerson` collapsed `isSelf` to `null`.
  const depth = depthOnLine(steps, chosenDepth);
  const chosenPerson = depth > 0 ? (steps[depth]?.person || null) : null;
  const chosenPersonId = chosenPerson && !chosenPerson.isSelf
    ? (chosenPerson.personId ?? null)
    : null;

  const { status: overviewStatus, overview, error: overviewError, reload: reloadOverview } =
    useTimelineOverview(chosenPersonId);

  // 036 T010: the reader's own lineage, kept for the chain's fallback. Captured only from the
  // reader's *own* overview -- which is the one the screen loads with, so it costs no extra
  // request (the web's own fix for this defect does exactly this; see this file's own header).
  // Setting the same array again is a no-op in React, so an overview that has not changed does not
  // re-render through here.
  //
  // Fix (036 T010 code review, Important 2): the guard used to be `chosenPersonId === null` alone
  // -- "nobody but the reader is chosen" -- which is not the same thing as "this overview is the
  // reader's". When the chosen depth returns to 0, `useTimelineOverview`'s own effect and this one
  // commit in the same flush, and this one still sees the *previous* (relative's) overview in its
  // closure. A relative's overview carries a lineage that restarts at them, so that one tick
  // latched `[thatRelative]` as the reader's line -- and in the degraded path, which is the only
  // thing `readerLineage` is for, that collapses the whole row to that one person. Normally the
  // reader's own overview lands a moment later and overwrites it, but if that read fails the
  // status stays `failed`, nothing ever overwrites it, and the row stays wrong for good. So the
  // capture asks the overview itself whose it is: `person.isSelf` is the backend's own
  // `depth == 0` on the requested person (`LifelineService.ToPerson`), true on `GET /lifeline`
  // and false on `GET /lifeline/{relative}`.
  useEffect(() => {
    if (chosenPersonId !== null) return;
    if (overview?.person?.isSelf !== true) return;
    const lineage = overview?.lineage;
    if (Array.isArray(lineage) && lineage.length > 0) setReaderLineage(lineage);
  }, [chosenPersonId, overview]);

  // 036 T010 (research R14): "the path passed to their year reads is the part of the path above
  // them" -- the choices made at this person's own place and beyond, never the whole path, which
  // also carries the choices that led *down* to them from the reader.
  const pathAbove = useMemo(() => path.slice(depth), [path, depth]);

  // The highlights view of the open year -- fetched whenever a year is open, regardless of
  // `mode` (see this file's own header: the photo area always reads from this one).
  const highlightsYear = useTimelineYear(chosenPersonId, view === 'year' ? year : null, {
    view: 'highlights',
    path: pathAbove,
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
  const allYear = useTimelineYear(chosenPersonId, mode === 'all' ? year : null, {
    view: 'all',
    path: pathAbove,
  });

  const person = overview?.person || null;

  // 036 T010: the window as `PeopleRail` will actually draw it. It clamps the same way itself (and
  // the same way `useSameYearData` does -- the one arithmetic now written in three places, worth
  // consolidating one day), so clamping here and handing it the result is what lets this screen
  // work out which *column* the chosen depth is standing in: a line that got shorter can leave a
  // stored window pointing past its end.
  const railWindowStart = Math.min(
    Math.max(0, windowStart),
    Math.max(0, steps.length - VISIBLE),
  );
  // FR-033's "exactly one person MUST be chosen", in the shape `PeopleRail` takes it: one boolean
  // per column. The chosen depth scrolled off the row leaves every one of them false, which the
  // rail draws as nobody ringed and nobody dimmed (see this file's own header for that limitation).
  const chosenByColumn = useMemo(
    () => Array.from({ length: VISIBLE }, (_, column) => railWindowStart + column === depth),
    [railWindowStart, depth],
  );
  // Fix (036 T010 code review, Important 3): whose name and life years the row's caption carries.
  // `chosenPerson` above is deliberately null at depth 0 (the reader is addressed as `null`, not by
  // their own id), and the caption needs the person regardless -- and needs them even when the
  // window has scrolled their column off the row, which `chosenByColumn` alone cannot say. Without
  // this, one press of the "older" arrow on a line of four left the caption naming the first face
  // on the row while the years underneath still belonged to the person actually chosen.
  const captionPerson = steps[depth]?.person || null;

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

  // 033 T23 (FR-002, data-model.md), reworked by 036 T010: a face tapped in `PeopleRail` -- the
  // chosen *place* moves (never the line, never the window: FR-033's "without moving or removing
  // any face"), and the full "person changes" reset cascade data-model.md's table chains from that
  // one row runs (year; then mode, which resets on year change; then focus/openEntryId, which
  // reset on mode change; then scroll, whose own row names "person changes" directly). `view` is
  // set to 'years' for `Gateway`'s own caller only; it is already that for `PeopleRail`'s (see
  // below, and this file's own header, "033 T23").
  const chooseDepth = useCallback((nextDepth) => {
    setChosenDepth(nextDepth);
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

  // 036 T010 (FR-035): the window moved only as far as it must be for one place to be on the row
  // -- a place nearer the reader than the row starts brings the row back to it, one past the end
  // brings the row forward so it is the last of the three, and a place already on the row moves
  // nothing. The whole point of FR-035 is that the offered parent becomes visible without the row
  // being rebuilt, so this is a window move and nothing else.
  const bringDepthIntoView = useCallback((targetDepth) => {
    if (targetDepth < railWindowStart) setWindowStart(targetDepth);
    else if (targetDepth > railWindowStart + VISIBLE - 1) setWindowStart(targetDepth - VISIBLE + 1);
  }, [railWindowStart]);

  // 033 T026 (FR-017, FR-022) and 036 T010 (FR-035, User Story 7 Scenario 6): a parent chosen in
  // `Gateway`. "Choosing a parent's life offered on a year page MUST make that parent the chosen
  // face in the same row" -- the same row, so nothing here re-roots the line; it moves the chosen
  // place (and, only if it has to, the window) and runs the very cascade `PeopleRail`'s own face
  // tap runs (`chooseDepth`), reused rather than duplicated. `Gateway` itself carries no reset
  // logic of its own; see its own file header. See this file's own header, "036 T010", for the
  // three cases below and the judgment call on the third.
  const crossIntoParent = useCallback((parent) => {
    const parentId = parent?.personId ?? null;
    // Already standing on the line (the switch beside the chosen person already points at them,
    // or they are the reader themselves -- `Gateway` can offer the viewer, looking at one's own
    // child's "start of a life"): choose them where they are, re-walking nothing, so no deeper
    // choice already made is discarded. Their own place is also what collapses the viewer to
    // "the signed-in viewer" (depth 0) rather than their own id, the same way a face tap does.
    const placeOnLine = parentId
      ? steps.findIndex((step) => step.person?.personId === parentId)
      : -1;
    let nextDepth = placeOnLine;

    if (placeOnLine < 0) {
      const branch = parent?.relationship === MOTHER
        ? MOTHER
        : (parent?.relationship === FATHER ? FATHER : null);
      if (branch && chain.canSwitch) {
        // Not on the line yet (the mother, while the father's line is the one walked): set the
        // switch at the chosen person's own place, which is what puts this parent in the place
        // beyond it.
        //
        // Fix (036 T010 code review, Critical): this used to fill the steps in between itself,
        // with a loop counting up from `path.length`. `path` is `chain.path` -- the path the
        // *server* resolved, which is always one entry shorter than the line is long -- while the
        // short array `choose` actually appends to is the hook's own. So the loop compared against
        // the wrong array, never ran at all against the real endpoint, and the choice landed at
        // the wrong depth: a mother offered above the grandfather asked the server for the
        // reader's mother instead, and the two generations in between vanished from the row --
        // this task's own defect, relocated. The padding now lives in `useLifelineChain.choose`
        // itself, where it can see its own path (and where it also fixes the same thing reachable
        // from a plain `PeopleRail` switch); see that function's own comment.
        chain.choose(depth, branch);
        nextDepth = depth + 1;
      } else {
        // Switching is unavailable, so this parent cannot be put on the line at all: the chosen
        // place stays where it is rather than pointing at whoever the fallback lineage happens to
        // hold one step up (see this file's own header for why that is the safer half).
        nextDepth = depth;
      }
    }

    bringDepthIntoView(nextDepth);
    chooseDepth(nextDepth);
    // `path` is deliberately not a dependency any more: nothing here reads it now that the
    // padding has moved into `useLifelineChain.choose` (above).
  }, [steps, depth, chain, bringDepthIntoView, chooseDepth]);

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

  // 036 T012: which side is showing. Declared here, above the scroll handlers and the effect that
  // both read it, rather than down with the panes it also styles -- a `const` declared further
  // down would still be in its temporal dead zone when a handler's dependency list is built.
  const showingSameYear = tabMode === TIMELINE_MODES.SAME_YEAR;
  // 041 T007: the third side. Generations' own pane is hidden for either of the other two, not
  // only Same year -- `generationsHidden`, below, is what the scroll guards and the restore
  // effect actually need: "is Generations' own pane the one on screen right now?"
  const showingSameAge = tabMode === TIMELINE_MODES.SAME_AGE;
  const generationsHidden = showingSameYear || showingSameAge;

  // 033 scroll follow-up (FR-022): the years list's own `onScroll`/`onContentSizeChange` -- see
  // `scrollRef`'s own comment above for why a ref, not state, and why "once per mount" is the
  // right amount of restoring.
  //
  // 036 T012 fix round 2 (review): **a scroll reported while this side is hidden is discarded.**
  // Without that guard this handler is what would defeat the restore below. Yoga lays a
  // `display: 'none'` node out at zero size and does not lay its children out at all, so the
  // hidden `FlatList`'s content size can collapse; a platform that then clamps `contentOffset` to
  // 0 emits an `onScroll` with `y: 0` **while hidden**, and an unconditional write would overwrite
  // the real stored offset with zero -- erasing it before the hidden-to-visible restore ever ran.
  // The guard costs nothing: while this side is hidden the reader cannot scroll it, so every
  // report arriving then is the platform's, not theirs, and none of them is worth keeping.
  const handleYearsScroll = useCallback((e) => {
    if (generationsHidden) return;
    scrollRef.current.years = e.nativeEvent.contentOffset.y;
  }, [generationsHidden]);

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
  // Fix round 2 guards this the same way, and for the same reason, as `handleYearsScroll` above.
  const handleHighlightsScroll = useCallback((e) => {
    if (generationsHidden) return;
    scrollRef.current.year = e.nativeEvent.contentOffset.y;
  }, [generationsHidden]);

  const handleHighlightsContentSizeChange = useCallback(() => {
    if (yearHighlightsRestoredRef.current) return;
    yearHighlightsRestoredRef.current = true;
    // Same as the years list above: nothing to restore on a fresh mount with offset still 0.
    if (scrollRef.current.year > 0) {
      highlightsScrollRef.current?.scrollTo({ y: scrollRef.current.year, animated: false });
    }
  }, []);

  // 036 T012 fix round 1 (review Important 1, FR-029): the safety net for a pane hidden with
  // `display: 'none'`. Nothing here unmounts for a switch, so React keeps every piece of state and
  // `scrollRef` keeps both offsets -- but Yoga lays a `display: 'none'` node out at zero size and
  // does not lay its children out at all, and whether the native `FlatList`/`ScrollView`
  // underneath keeps its *own* scroll offset across that cannot be settled without a device. If it
  // does not, the offset is still correctly stored and nothing would ever re-apply it: the
  // once-per-mount guards above were spent long before the reader switched sides. So on the way
  // out both guards are cleared (the first content-size-change after this side comes back restores
  // again -- a re-layout from zero size is itself a content-size change), and on the way back in
  // the stored offsets are re-applied directly, for the case where coming back changes no content
  // size at all. The guards are deliberately *not* set by the second path: this effect runs around
  // the commit, possibly before the native view has a size to scroll within, so the
  // content-size-change restore has to stay available behind it. Both paths are exact no-ops if
  // the native offsets survive on their own, and neither can fight the reader: the handlers above
  // keep `scrollRef` up to date for as long as this side is the visible one, so the stored value
  // is wherever the reader last was -- and since fix round 2 those handlers ignore anything
  // reported while this side is hidden, so a clamped-to-zero report cannot erase it first.
  // `SameYear.js` has the same net for its own list, driven by the `visible` prop below.
  //
  // The open year's own highlights `ScrollView` is handled here too, though today it cannot
  // actually be reached: the switch is only drawn while the side on screen is on a list of years
  // (`showingModeSwitch`), so Generations can only be hidden from its years list, never from a
  // year page. It is written anyway rather than left as a gap for whoever draws the switch
  // somewhere else -- and the `scrollRef.current.year > 0` guard makes it a no-op meanwhile.
  useEffect(() => {
    if (generationsHidden) {
      yearsRestoredRef.current = false;
      yearHighlightsRestoredRef.current = false;
      return;
    }
    if (scrollRef.current.years > 0) {
      yearsListRef.current?.scrollToOffset({ offset: scrollRef.current.years, animated: false });
    }
    if (scrollRef.current.year > 0) {
      highlightsScrollRef.current?.scrollTo({ y: scrollRef.current.year, animated: false });
    }
  }, [generationsHidden]);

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

  // 036 T012 (FR-001): the switch. It sets `tabMode` and -- the first time Same year is asked for,
  // and only then -- marks it used, which is what mounts it. Nothing else happens: each side's own
  // place is its own state, and touching any of it here is exactly what FR-029 forbids.
  const chooseMode = useCallback((next) => {
    if (next === TIMELINE_MODES.SAME_YEAR) setSameYearUsed(true);
    // 041 T007: the same one-way mount gate as Same year's own, for Same age's pane.
    if (next === TIMELINE_MODES.SAME_AGE) setSameAgeUsed(true);
    setTabMode(next);
  }, []);

  // 036 T012 (research R8): the tab regaining focus re-reads the side that is showing. Held in a
  // ref so the listener below can be subscribed once per `navigation` rather than re-subscribed on
  // every render -- `highlightsYear`/`allYear` are fresh objects each time, so a plain dependency
  // list would tear the listener down and rebuild it continuously.
  const refreshOnFocus = useCallback(() => {
    if (tabMode === TIMELINE_MODES.SAME_YEAR) {
      sameYearRef.current?.refresh?.();
      return;
    }
    // 041 T007: Same age has no refresh-on-focus of its own yet -- that is `tasks.md` T018's job,
    // alongside the place-tracking hook (T017) it belongs with. Returning here (rather than
    // falling through) matters: without it, Generations' own `view`/`year` below would be read
    // and acted on while Generations' pane is the one actually hidden.
    if (tabMode === TIMELINE_MODES.SAME_AGE) return;
    // Generations. Only the open year, quietly (`dropAndRefetchYear` keeps the ready answer on
    // screen); its list of years is deliberately left alone -- see this file's own header,
    // "036 T012", for why a reload there would break FR-029.
    if (view !== 'year' || !Number.isInteger(year)) return;
    highlightsYear.dropAndRefetchYear(year);
    if (mode === 'all') allYear.dropAndRefetchYear(year);
  }, [tabMode, view, year, mode, highlightsYear, allYear]);

  const refreshOnFocusRef = useRef(refreshOnFocus);
  refreshOnFocusRef.current = refreshOnFocus;

  useEffect(() => {
    // `EventDetailScreen.js`'s own pattern. Optional throughout: this screen is mounted bare by
    // its own tests, with no navigation object or a stub one, and a focus that never fires is
    // simply a screen that is never re-read.
    const unsubscribe = navigation?.addListener?.('focus', () => refreshOnFocusRef.current?.());
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [navigation]);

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
    // 036 T022: the claim rule, the three thresholds and the claim-early/commit-late shape are now
    // `tl/timelineSwipe.js`'s, shared with Same year's own swipe -- moved there unchanged, which is
    // why `__tests__/TimelineScreen.moving.test.js` passes with no edit. What stays here is the one
    // thing that is Generations' own: *which* year is the neighbour, resolved at release by
    // `YearHeader.neighboursOf` (see this file's own header, "033 T025", for why that rule rather
    // than Same year's).
    panResponderRef.current = PanResponder.create(yearSwipePanConfig({
      onNext: () => {
        const { nextYear } = neighboursOf(year, listedYears);
        if (nextYear != null) openYear(nextYear);
      },
      onPrevious: () => {
        const { previousYear } = neighboursOf(year, listedYears);
        if (previousYear != null) openYear(previousYear);
      },
    }));
  }

  // The open year's own content. Read here rather than inside the `view === 'year'` body below,
  // because 036 T012 turned that body from its own `return` into an expression (and a `const`
  // cannot be declared inside one). Every one is `undefined` while no year is open, which is what
  // the `status === READY` gate below already means it never reaches a child as.
  const highlights = highlightsYear.yearData?.highlights;
  const moreCount = highlightsYear.yearData?.moreCount;
  const caption = highlightsYear.yearData?.caption;

  // 036 T012: both sides are drawn into panes of one screen, and switching between them changes a
  // style rather than the tree (see this file's own header). `generationsBody` is 033's own two
  // views, unchanged -- what used to be two `return`s is now a choice of what goes in the pane.
  // (`showingSameYear` itself is declared further up, beside the effect that also reads it.)
  // The brand and the switch belong to a list of years (FR-001), so Generations' year page keeps
  // its own `YearHeader` and nothing above it, exactly as 033 drew it. 036 T019 gave Same year a
  // year page of its own, so each side is asked about its own view: Generations' `view` while
  // Generations is showing, and `sameYearView` -- which `SameYear` reports up as it changes --
  // while Same year is. Reading only `showingSameYear` here, as this did until T019, would draw
  // the brand and the switch over Same year's new year page.
  // 041 T007: a third branch -- the switch sits over Same age's own list of ages too, and is
  // hidden the moment an age is open, the same rule Same year's year page already follows.
  const showingModeSwitch = showingSameYear
    ? sameYearView === SAME_YEAR_VIEW.YEARS
    : showingSameAge
      ? sameAgeAtList
      : view === 'years';

  const generationsBody = view === 'years' ? (
      <>
        <PeopleRail
          steps={steps}
          path={chain.path}
          canSwitch={chain.canSwitch}
          // 036 T010: chosen by column, FR-033's "exactly one" -- never `selectedPersonId`/
          // `onSelectPerson` any more, which were 033's way of saying "whose life is on screen" and
          // were the route by which a tap re-rooted the line (research R14). `onTapFace` reports
          // the *place* that was tapped, and that is all that moves.
          chosen={chosenByColumn}
          onTapFace={(_column, _person, tappedDepth) => chooseDepth(tappedDepth)}
          onChoose={chain.choose}
          window={railWindowStart}
          onWindowChange={setWindowStart}
          // 036 T008 reworked the rail to draw each face's own name always and the chosen
          // person's name *and life years* below the row only when asked for (FR-033, which is
          // Generations' own rule -- Same year's states carry no such line). This is Generations,
          // so it asks for it.
          showLifeYears
          // ...and names the person actually chosen, whether or not a generation arrow has
          // scrolled their column off the row (036 T010 fix round 1, Important 3).
          captionPerson={captionPerson}
        />
        {/* Shared with Same year's own copy of this heading, from `timelineStyles.js`, rather
            than written out twice (fix round 1, review Minor). */}
        <Text style={travelHeadingStyle}>{TIMELINE_TRAVEL_TO_A_YEAR_TEXT}</Text>
        <YearList
          ref={yearsListRef}
          status={overviewStatus}
          years={overview?.years}
          // 036 T009's own cross-task flag (FR-034): "The first place MUST carry the person's face
          // mark ... also when the year has no picture". `YearList` draws it from this, and without
          // it falls back to no mark at all -- deliberately, since it never invents one.
          person={person}
          // 094-Q1 (FR-015): a switch change clears the New look's Generations mark. Held back
          // (null) until the chain has answered, so the line's first arrival is not a change.
          line={chain.status === TimelineLoadStatus.READY ? path : null}
          error={overviewError}
          onRetry={reloadOverview}
          onSelectYear={openYear}
          onScroll={handleYearsScroll}
          onContentSizeChange={handleYearsContentSizeChange}
        />
      </>
  ) : (
      // view === 'year'
      <>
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
            <ActivityIndicator color={palette.primaryText} size="large" />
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
                      <ActivityIndicator color={palette.primaryText} size="large" />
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
      </>
  );

  // 094 T011 (FR-003, FR-004, FR-005): with a New variant the page is the frame's `NewPage`
  // (tinted, top safe area, cover colour refreshed on focus) and the variant's Header and Tabs
  // stand in for the title and the switch, under the same `showingModeSwitch` rule. No add
  // button here in either look: the tab's button is the navigator's (`StyledCaptureFab`), which
  // draws none for New Timeline (FR-006).
  const Root = newFrame ? NewPage : SafeAreaView;
  const rootProps = newFrame ? {} : { style: styles.root, edges: ['top'] };
  const { Header: VariantHeader, Tabs: VariantTabs } = newFrame ? variant : {};

  return (
    <Root {...rootProps}>
      {showingModeSwitch && (newFrame ? (
        <>
          <VariantHeader mode={tabMode} onChange={chooseMode} navigation={navigation} />
          <VariantTabs mode={tabMode} onChange={chooseMode} navigation={navigation} />
        </>
      ) : (
        <>
          <Text style={styles.brand}>Timeline</Text>
          {/* FR-001: "Generations · Same year", and nothing else. Drawn once, above both panes,
              so the two sides can never disagree about which one is showing. */}
          <ModeSwitch mode={tabMode} onChange={chooseMode} />
        </>
      ))}

      {/* 036 T012 (FR-029): two panes, both kept, one hidden. `display: 'none'` -- never a
          conditional render -- is what keeps each side's state, its lists and their scroll
          offsets alive while the other side is being read (see this file's own header). */}
      <View
        testID="timeline-generations-pane"
        style={[styles.pane, generationsHidden && styles.hiddenPane]}
        pointerEvents={generationsHidden ? 'none' : 'auto'}
        accessibilityElementsHidden={generationsHidden}
        importantForAccessibility={generationsHidden ? 'no-hide-descendants' : 'auto'}
      >
        {generationsBody}
      </View>

      {/* Mounted on first use and never unmounted again: `sameYearUsed` is one-way. */}
      {sameYearUsed && (
        <View
          testID="timeline-same-year-pane"
          style={[styles.pane, !showingSameYear && styles.hiddenPane]}
          pointerEvents={showingSameYear ? 'auto' : 'none'}
          accessibilityElementsHidden={!showingSameYear}
          importantForAccessibility={showingSameYear ? 'auto' : 'no-hide-descendants'}
        >
          {/* `visible` is told, never asked: Same year decides nothing about whether Same year is
              on screen. Its only use there is the same `display: 'none'` scroll safety net the
              effect above applies to this side (fix round 1, review Important 1). */}
          {/* `onViewChange` is 036 T019: Same year tells this screen which of its own two views
              it is on, for the brand and the switch above (FR-001). `setSameYearView` is a
              `useState` setter, so it is stable and the effect behind it never re-subscribes. */}
          {/* 036 T025: the two things Same year's own memory rows need and cannot reach from
              inside the pane -- who is reading, and the way into the Journal.
              `currentUserId` is the same `authUser?.id` this screen already gives Generations'
              own lists, read once so the two sides can never disagree about who the reader is;
              `openInJournal` is handed down **by identity**, which is what makes FR-029/SC-005's
              "comes back to the same place" one behaviour rather than two implementations of it
              (see that callback's own comment above). */}
          <SameYear
            ref={sameYearRef}
            visible={showingSameYear}
            onViewChange={setSameYearView}
            currentUserId={authUser?.id}
            onOpenInJournal={openInJournal}
          />
        </View>
      )}

      {/* 041 T007: Same age's own pane, mounted on first use and never unmounted again
          (`sameAgeUsed` is one-way, the same mount-once-hide rule as Same year's). */}
      {sameAgeUsed && (
        <View
          testID="timeline-same-age-pane"
          style={[styles.pane, !showingSameAge && styles.hiddenPane]}
          pointerEvents={showingSameAge ? 'auto' : 'none'}
          accessibilityElementsHidden={!showingSameAge}
          importantForAccessibility={showingSameAge ? 'auto' : 'no-hide-descendants'}
        >
          {/* 041 T008: the opened age page's own memory rows need the same two things Same
              year's own do -- who is reading, and the way into the Journal -- handed down for
              the same reason `SameYear.js`'s own call just above gives them. */}
          <SameAge
            readerBirthDate={authUser?.birthDate}
            // 041 T017 (`contracts/kept-place.md`): the same `visible` prop `SameYear` already
            // takes, and for the same reason -- a scroll report arriving while this pane is
            // `display: 'none'` is the platform's, not the reader's, and the stored offset is
            // re-applied once this pane is the one on screen again.
            visible={showingSameAge}
            onViewChange={(nextView) => setSameAgeAtList(nextView === SAME_AGE_VIEW.AGES)}
            currentUserId={authUser?.id}
            onOpenInJournal={openInJournal}
            readerProfileStatus={readerProfileStatus}
            onAddBirthYear={onAddBirthYear}
          />
        </View>
      )}
    </Root>
  );
}

const useStyles = makeStyles((p) => ({
  root: { flex: 1, backgroundColor: p.timelinePage },
  brand: { color: p.timelineText, fontSize: 24, fontWeight: '800', paddingHorizontal: 18, paddingTop: 12 },
  // `travelHeading` used to live here; it is now `TIMELINE_TRAVEL_HEADING_STYLE` in
  // `components/timeline/timelineStyles.js`, shared with `sameYear/SameYear.js`.
  // 036 T012: one pane per side, both always rendered once Same year has been used. `display:
  // 'none'` takes the hidden one out of the layout entirely while leaving it mounted, which is
  // what FR-029 turns on.
  pane: { flex: 1 },
  hiddenPane: { display: 'none' },
  modeSwitch: {
    flexDirection: 'row',
    marginHorizontal: 18,
    marginTop: 12,
    padding: 3,
    borderRadius: 10,
    backgroundColor: p.timelinePanel,
  },
  modeOption: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  modeOptionSelected: { backgroundColor: p.primary },
  modeText: { color: p.timelineMuted, fontSize: 13, fontWeight: '700' },
  modeTextSelected: { color: p.onPrimary },
  headerWrap: { paddingHorizontal: 18, paddingTop: 8 },
  flexFill: { flex: 1, paddingHorizontal: 18 },
  scroll: { flex: 1, paddingHorizontal: 18 },
  // 033 T025: no padding of its own -- it only wraps the existing `ScrollView`/`View` below,
  // which already carry their own `paddingHorizontal` (see `scroll`/`flexFill` above); adding it
  // here too would double it.
  swipeRegion: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40, gap: 12 },
  errorText: { color: p.timelineMuted, fontSize: 14, textAlign: 'center' },
  // Fix (C2/I1): small and unobtrusive, by design -- this must never read as a loading state
  // that implies anything below it is not really there yet (it is; see this file's own header).
  refreshingText: { color: p.timelineMuted, fontSize: 11, fontWeight: '600', marginTop: 4, marginBottom: -2 },
  retryBtn: { paddingVertical: 10, paddingHorizontal: 22, borderRadius: 20, backgroundColor: p.primary },
  retryText: { color: p.onPrimary, fontSize: 14, fontWeight: '600' },
  sectionHeadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, marginBottom: 6 },
  sectionHeading: { color: p.timelineText, fontSize: 16, fontWeight: '800' },
  sectionCount: {
    color: p.timelineMuted,
    fontSize: 12,
    fontWeight: '700',
    backgroundColor: p.timelinePanel,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 1,
    overflow: 'hidden',
  },
}));
