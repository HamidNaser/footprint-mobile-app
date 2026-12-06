/**
 * 033 T005: the Timeline tab's own data layer -- three focused hooks over `LifelineApi.js`
 * (T004), each owning exactly one of the three reads `contracts/server-calls.md` lists:
 *
 *   - `useTimelineOverview(personId)`           -- `GET /lifeline[/{personId}]`
 *   - `useLifelineChain(personId, lineage)`     -- `GET /lifeline/{personId|me}/chain?path=`
 *   - `useTimelineYear(personId, year, opts)`   -- `GET /lifeline/{personId}/year/{y}?...`
 *
 * None of them touch the UI-only state `data-model.md` lists (`mode`, `focus`, `openEntryId`,
 * `mediaTab`/`mediaIndex`, `scroll`) -- that belongs to `TimelineScreen` (T011), which is the one
 * place that knows what is on screen. What belongs here is the *cache* row of that table ("year
 * answers by person, year and view"), and the loading/ready/failed shape every read needs.
 *
 * <h3>Why three hooks and not one `useTimelineData()`</h3>
 * A screen does not always need all three at once (a year panel alone needs only the third), and
 * each has its own reset/race-guard rules that are easier to read kept apart. T011 is free to call
 * all three side by side.
 *
 * <h3>loading / ready / failed (FR-023, FR-026)</h3>
 * Every read here starts `'loading'`, and FR-023 means a caller must render a loading state for
 * it, never a stand-in row. A read ends `'ready'` (with real data, or `null` for the API's own
 * "not there" answer -- see `LifelineApi.js`'s `readOrNullOn404`: a 404 means *the person or year
 * genuinely does not exist for this caller*, not a failure) or `'failed'` (the promise threw --
 * network, 500, anything else). FR-026 is this file's whole reason for keeping the two apart: a
 * `'failed'` read must never be rendered as an empty list, year or memory, so a thrown error is
 * never folded into `'ready'` with empty data the way the old mock-data fallback used to.
 *
 * <h3>The race guard</h3>
 * Every fetch below is guarded by an epoch counter captured when the fetch starts and compared
 * again when it resolves, the same pattern `usePeopleCalendar.js` and `useMediaDerivative.js`
 * already use in this app: if the counter has moved on by the time a response lands, that
 * response belongs to a request this hook no longer cares about and is dropped silently rather
 * than overwriting state for whatever is current now. `useTimelineYear` keeps one counter *per
 * cache key* (person+year+view), because two different keys are two different cache slots and a
 * late answer for one must not be read as an answer for the other.
 *
 * <h3>Judgment calls</h3>
 * <ul>
 *   <li><b>`useLifelineChain` never reports `'failed'`.</b> This is a direct port of the web's
 *   `useLifelineChain` (`foot-print-web` `origin/main` `src/hooks/useLifelineChain.js`), and the
 *   task brief's own words for it are "falling back to the overview's lineage with switching
 *   off" -- a deliberate, silent degrade, not a user-facing failure, exactly as the web hook
 *   behaves (it never surfaces its catch to the caller either). So a chain call that is unusable
 *   for *any* reason -- a 404 because the endpoint is not deployed, or a thrown network error --
 *   lands the same way: the overview's own lineage, one path with no alternatives, switching
 *   turned off. FR-026 is not in tension with this: nothing the chain would have added is being
 *   hidden, because the overview's lineage is itself real, already-fetched data, not an invented
 *   stand-in.</li>
 *   <li><b>The year cache key is `person+year+view`, not `+path`</b>, exactly as `data-model.md`
 *   lists it. `path` still travels with every fetch (so "At my age" against a parent's lineage
 *   keeps working), but it is not part of the cache slot: asking for the same person/year/view
 *   again with a *different* path overwrites that one slot rather than opening a fourth
 *   dimension of cache the spec does not call for. In this feature `path` only ever changes
 *   together with `personId` (switching parent means looking at a different person's year), so
 *   this does not leave a stale answer on screen in practice; it is written down here because it
 *   is the one place this hook's behaviour is narrower than "cache every input combination".</li>
 *   <li><b>A write's effect is named `dropAndRefetchYear`, not a general "invalidate".</b> The
 *   brief is explicit that a successful write "drops and refetches", never patches locally, so
 *   the function does both in one call: the caller (a future task's mark/trip-hide/caption
 *   control) calls it once, for the year the write was about, right after its own `LifelineApi`
 *   call resolves. Both views of that year are dropped, because a mark or a caption can show on
 *   either.</li>
 *   <li><b>Fix (final whole-branch review, C2/I1): "drops" no longer means "deletes the cache
 *   slot outright" for a key that already has a ready answer.</b> The original shape deleted the
 *   slot synchronously, so the very next render read `status === 'loading'` for that key -- and
 *   every caller in this codebase gates its own "is there a subtree to show" on `status ===
 *   'ready'`, so that one `delete` tore down and unmounted whatever was mounted for the stale
 *   answer, mid-write, before the fresh one had even started loading. `HighlightList.js`'s own
 *   `dismissedByKey` Map (the second layer that keeps "Not for me · Undo" on screen once a
 *   dismissed trip has left the fetched `highlights` array entirely, FR-014) was exactly the kind
 *   of state that lived nowhere else, so it died with the unmount -- Undo never showed (C2). The
 *   same unmount also dropped the highlights scroll position, Show all's list position, any open
 *   `MemoryPanel`, and closed the caption editor by unmount rather than by its own state (I1).
 *   `dropAndRefetchYear` now keeps serving the last-ready `yearData` for such a key (status stays
 *   `'ready'`), flagging it `isRefreshing: true` while the new fetch is in flight, and only swaps
 *   in the fresh answer once it lands. A key with no ready answer yet (still loading, or failed)
 *   has nothing worth preserving, so it is still dropped outright and reads as `'loading'`, the
 *   original behaviour -- this only changes what happens to a key that had something on screen to
 *   begin with. <b>Judgment call:</b> a refresh that itself fails keeps the stale `yearData` on
 *   screen rather than surfacing a `'failed'` state over it (silently preferring "slightly stale
 *   but real" to "a write might not be reflected yet"); this file does not add a user-facing
 *   toast for that case, since the task this fix answers is the unmount, not refresh-failure UX --
 *   flagged here as the narrower-than-ideal half of the fix.</li>
 *   <li><b>036 T005 (research R7/R8): `useTimelineYear` also refetches on a `timelineChanges`
 *   announcement, not only on its own `dropAndRefetchYear`.</b> Generations and Same Year
 *   (Task 6) each keep their own cache of a person's year data; a write made on one side has no
 *   way, on its own, to reach the other side's cache. `timelineChanges.js`'s
 *   `announceTimelineChange()` is the fix a write's own screen calls once it succeeds, and every
 *   `useTimelineYear` instance currently mounted anywhere subscribes and reacts by marking every
 *   key it has ever cached stale -- the exact same "keep serving the ready answer, flagged
 *   `isRefreshing`" treatment `dropAndRefetchYear` already gives the one key it knows about (see
 *   `markKeyStaleAndNeedsFetch`, shared by both paths). The one difference from
 *   `dropAndRefetchYear`: an announcement does not know, and does not need to know, which year
 *   the write was about, so it marks *every* cached key, not just one -- "every year it currently
 *   has cached", per the task brief. A key that is not the one currently rendered has nothing to
 *   refetch for yet (the fetch effect only ever runs for the active `key`); it is picked up the
 *   next time this hook is asked for it again, the same "comes back around" mechanism that
 *   already covers the view not on screen when a direct `dropAndRefetchYear` runs.</li>
 * </ul>
 */

import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { getLifeline, getLifelineChain, getLifelineYear } from '../../api/LifelineApi';
import { subscribeToTimelineChanges, unsubscribeFromTimelineChanges } from './timelineChanges';

/** The three states every read in this file can be in (FR-023, FR-026). */
export const TimelineLoadStatus = Object.freeze({
  LOADING: 'loading',
  READY: 'ready',
  FAILED: 'failed',
});

const LOADING_OVERVIEW = { status: TimelineLoadStatus.LOADING, overview: null, error: null };

// ---------------------------------------------------------------------------------------------
// useTimelineOverview -- GET /lifeline[/{personId}]: years, preview media, lineage.
// ---------------------------------------------------------------------------------------------

/**
 * A person's Lifeline overview: years, preview media and lineage.
 *
 * @param {string|null} [personId] a person id, or null/omitted for the signed-in viewer
 * @returns {{status: string, overview: object|null, error: Error|null, reload: () => void}}
 *   `overview` is the parsed body once `status` is `'ready'`, or `null` for the API's own
 *   "not there" answer (a 404) -- which is `'ready'`, not `'failed'` (see file header). `reload`
 *   re-runs the read with the same `personId`; it is not required by anything in this task, but
 *   costs nothing to offer and lets T011 refresh without remounting.
 */
export function useTimelineOverview(personId) {
  const [state, setState] = useState(LOADING_OVERVIEW);
  const epochRef = useRef(0);

  const load = useCallback(() => {
    epochRef.current += 1;
    const myEpoch = epochRef.current;
    setState(LOADING_OVERVIEW);
    getLifeline(personId)
      .then((overview) => {
        if (myEpoch !== epochRef.current) return; // a newer request has started; drop this one
        setState({ status: TimelineLoadStatus.READY, overview, error: null });
      })
      .catch((error) => {
        if (myEpoch !== epochRef.current) return;
        setState({ status: TimelineLoadStatus.FAILED, overview: null, error });
      });
  }, [personId]);

  useEffect(() => {
    load();
    // `load` already depends on `personId`; re-running it when `personId` changes is the point.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [personId]);

  return { ...state, reload: load };
}

// ---------------------------------------------------------------------------------------------
// useLifelineChain -- GET /lifeline/{personId|me}/chain?path=: port of the web's useLifelineChain.
// ---------------------------------------------------------------------------------------------

/** Turns the overview's flat lineage into the chain's shape, with no alternatives to switch to --
 * the honest translation of a line that was never offered any (see the web hook this ports). */
function stepsFromLineage(lineage) {
  return (lineage || []).map((person) => ({ person, father: null, mother: null }));
}

/** The branch a step nobody has chosen is walked down. Deliberately the same literal
 * `PeopleRail.FATHER` carries -- the string the `path` query travels as -- written out here rather
 * than imported, because a hook reaching into a component for a constant ties the two together for
 * good. It matches the backend's own default (`LifelineService.Choose`: `preferred ?? father ??
 * mother`), so writing it at a step where no father is recorded resolves exactly the way leaving
 * that step unchosen does. */
const DEFAULT_BRANCH = 'father';

/**
 * The line of ancestors above somebody, and the choice at each step -- a port of the web's
 * `useLifelineChain` (see file header for exactly how it degrades, and why that is by design,
 * not a gap in FR-026).
 *
 * @param {string|null} personId family-node id, or null for the signed-in viewer
 * @param {Array|null} lineage the overview's own lineage, used verbatim while the chain is
 *   loading and whenever it cannot be used
 */
export function useLifelineChain(personId, lineage) {
  const [path, setPath] = useState([]);
  const [chainState, setChainState] = useState({ status: TimelineLoadStatus.LOADING, chain: null });
  const epochRef = useRef(0);

  // A path chosen while looking at one person means nothing once the subject changes: "his
  // mother" is a different woman once "he" is somebody else. This reset happens during render --
  // not in its own effect -- so the fetch effect below (which depends on `path`) sees the reset
  // value on its very first run after a `personId` change, rather than firing once with the
  // stale path and a second time with the reset one. React's own pattern for "adjust state when
  // a prop changes": comparing against a ref during render and calling `setState` bails out of
  // this render and re-renders with the new state before any effect for this commit runs, so
  // only one, already-settled, (personId, path) pair ever reaches the fetch effect.
  const previousPersonIdRef = useRef(personId);
  if (previousPersonIdRef.current !== personId) {
    previousPersonIdRef.current = personId;
    if (path.length > 0) setPath([]);
  }

  useEffect(() => {
    epochRef.current += 1;
    const myEpoch = epochRef.current;
    setChainState((previous) => ({ ...previous, status: TimelineLoadStatus.LOADING }));

    getLifelineChain(personId, path)
      .then((chain) => {
        if (myEpoch !== epochRef.current) return;
        // `chain` is `null` for the API's own "not there" (chain not deployed / no such person) --
        // handled identically to a thrown error below: fall back, switching off.
        setChainState({ status: TimelineLoadStatus.READY, chain });
      })
      .catch(() => {
        if (myEpoch !== epochRef.current) return;
        // Degrade silently, exactly as the web hook does: this is a feature falling back to data
        // that is already on screen, not a failure to report (see file header).
        setChainState({ status: TimelineLoadStatus.READY, chain: null });
      });
  }, [personId, path]);

  const steps = chainState.chain?.steps ?? stepsFromLineage(lineage);

  // The path as the backend actually walked it, kept where `choose` can read it at the moment it
  // runs. Written during render, the same way `previousPersonIdRef` above is -- it is a cache of a
  // rendered value, not state, and nothing re-renders because of it.
  const resolvedPath = chainState.chain?.path ?? path;
  const resolvedPathRef = useRef(resolvedPath);
  resolvedPathRef.current = resolvedPath;

  /**
   * A parent chosen at one step of the line: the choices below `depth` are kept, everything above
   * it is discarded (it described a different family), and `parent` becomes the choice at `depth`.
   *
   * <p>
   * <b>Fix (036 T010 code review, Critical): this pads its own path up to `depth` first.</b> The
   * path state starts empty and only grows as switches are pressed, newest generation first, while
   * the backend's resolved path is always one entry shorter than the line is long -- so
   * `['x'].slice(0, 2)` is still one long, and appending to it landed the choice at depth 1 rather
   * than 2. The symptom was the one 036 T010 exists to fix, relocated: the line came back rebuilt
   * from a different person, so the generations in between vanished from the row. It was reachable
   * from a plain `PeopleRail` switch (any line of four or more, after one press of the "older"
   * arrow) as well as from `TimelineScreen`'s own FR-035 gateway case, which is why the padding
   * lives here rather than in either caller.
   * </p>
   * <p>
   * What it pads <i>with</i>: the backend's own resolved path for those steps, which is precisely
   * the line already on screen -- including a step it walked down the mother because no father was
   * recorded. Only where there is no resolved entry to copy does it fall back to
   * {@link DEFAULT_BRANCH}.
   * </p>
   */
  const choose = useCallback((depth, parent) => {
    setPath((previous) => {
      const resolved = resolvedPathRef.current || [];
      const next = [];
      for (let place = 0; place < depth; place += 1) {
        next.push(previous[place] ?? resolved[place] ?? DEFAULT_BRANCH);
      }
      next.push(parent);
      return next;
    });
  }, []);

  const reset = useCallback(() => setPath([]), []);

  return {
    /** One entry per generation, each carrying whichever parents are recorded. */
    steps,
    /** The path as the backend actually walked it, which is not always what was asked. */
    path: resolvedPath,
    /**
     * Whether there is genuinely a choice to offer: false while loading, false with no usable
     * chain (not deployed, no such person, or a thrown error) -- all three mean the same thing to
     * the screen, exactly as the web hook's own `canSwitch` does.
     */
    canSwitch: chainState.status === TimelineLoadStatus.READY && chainState.chain !== null,
    /** `'loading'` or `'ready'` -- this read never reports `'failed'`; see the file header. */
    status: chainState.status,
    choose,
    reset,
  };
}

// ---------------------------------------------------------------------------------------------
// useTimelineYear -- GET /lifeline/{personId}/year/{y}?view=&path=, cached by person+year+view.
// ---------------------------------------------------------------------------------------------

const DEFAULT_PATH = [];

function yearCacheKey(personId, year, view) {
  return `${personId ?? 'me'}::${year}::${view}`;
}

/**
 * One year's answer, cached by person, year and view (`data-model.md`'s *cache* row), with the
 * same loading/ready/failed shape as the other two hooks.
 *
 * @param {string} personId
 * @param {number} year
 * @param {{view?: 'highlights'|'all', path?: string[]}} [options]
 * @returns {{
 *   status: string,
 *   yearData: object|null,
 *   error: Error|null,
 *   isRefreshing: boolean,
 *   dropAndRefetchYear: (targetYear?: number) => void,
 * }}
 *   `yearData` is `null` both while loading and for the API's own "not there" `'ready'` answer
 *   (see file header) -- `status` is what tells the two apart. `dropAndRefetchYear` drops the
 *   cached entry for both views of a year (default: the year currently requested) and, if that
 *   is the year on screen, refetches it; call it once a write for that year (`setTimelineMark`,
 *   `hideTrip`, `setYearCaption`, dismiss/restore -- any of Task 4's throwing mutations) has
 *   resolved. It never patches the cache locally, per the brief: a write's own response is not
 *   assumed to be the whole, current truth about the year the way a fresh read is.
 *
 *   <p><b>Fix (C2/I1): `isRefreshing`.</b> For a key that already had a ready answer,
 *   `dropAndRefetchYear` keeps `status` at `'ready'` and `yearData` at the last-known answer
 *   while the new fetch is in flight, rather than dropping to `'loading'` -- see the file
 *   header's judgment-call note. `isRefreshing` is `true` for exactly that window, so a caller
 *   that wants to show a subtle "updating" indicator can, without needing to unmount anything to
 *   do it; a caller that ignores it sees no visible change at all beyond the data updating once
 *   the refetch lands. It is `false` on every other read, including the very first load (nothing
 *   to refresh from yet -- that one is a plain `'loading'`, as before).</p>
 */
export function useTimelineYear(personId, year, { view = 'highlights', path = DEFAULT_PATH } = {}) {
  // key -> { status: 'ready'|'failed', yearData, error, isRefreshing }. A ref, not state: this
  // cache must survive a key no longer being the current one (switching view and back must not
  // re-fetch), so it cannot be reset the way per-render state would be.
  const cacheRef = useRef(new Map());
  // key -> epoch of the latest fetch asked for that key, so a late answer for a key that has
  // since been asked for again (or dropped) is told apart from the current one.
  const epochsRef = useRef(new Map());
  // Fix (C2/I1): keys a write-triggered `dropAndRefetchYear` has marked for refetch but whose
  // cache slot was deliberately *not* deleted (because it had a ready answer worth keeping on
  // screen -- see the file header). The fetch effect below only fires for the key it is actually
  // rendering this pass; a key dropped while some *other* key is the one currently requested
  // (e.g. the `all` view while `highlights` is on screen) has to wait for its own key to come
  // back around, and this is how it remembers a fetch is still owed it when it does.
  const needsFetchRef = useRef(new Set());
  // Forces a re-render after the cache ref is mutated outside of React state, and (via the
  // dependency array below) re-runs the fetch effect after `dropAndRefetchYear` clears a slot --
  // a plain `useState` counter would do the same job; a reducer avoids ever reading its own
  // previous value by mistake.
  const [cacheVersion, bump] = useReducer((count) => count + 1, 0);

  const key = yearCacheKey(personId, year, view);

  // 036 T005 (research R7/R8): marks one cache slot as stale and owed a fresh read -- the one
  // move both a write's own `dropAndRefetchYear` below and a `timelineChanges` announcement make
  // -- kept in one place so the two ways a refetch gets requested can never drift apart on the
  // "keep the last-ready answer on screen, flagged refreshing, rather than deleting it outright"
  // rule (see this file's own header, the C2/I1 judgment call). Only ever touches refs, so it
  // needs no dependencies and is safe to call from a listener registered once, on mount.
  const markKeyStaleAndNeedsFetch = useCallback((k) => {
    // Bump (never delete) the epoch first and unconditionally -- see `dropAndRefetchYear`'s own
    // comment on why this must happen before the cache entry itself is touched: it is what lets
    // an answer already in flight for this key be told apart from the one this call is about to
    // ask for, however many times this runs for the same key before any of them resolve.
    epochsRef.current.set(k, (epochsRef.current.get(k) || 0) + 1);
    const existing = cacheRef.current.get(k);
    if (existing && existing.status === TimelineLoadStatus.READY) {
      cacheRef.current.set(k, { ...existing, isRefreshing: true });
    } else {
      // Nothing ready was on screen for this key (still loading, or failed, or never fetched at
      // all) -- there is nothing worth preserving, so this is the original behaviour.
      cacheRef.current.delete(k);
    }
    needsFetchRef.current.add(k);
  }, []);

  // 036 T005 (research R7): a write made anywhere -- this screen's own, or another Timeline
  // surface's (Same Year, Task 6) -- announces itself through `timelineChanges.js`, and every
  // cache slot this hook instance has ever populated is marked stale by it, exactly as a write's
  // own `dropAndRefetchYear` marks the one slot it already knows about. The key currently being
  // rendered refetches right away (the fetch effect below reacts to `cacheVersion`); a cached key
  // that is not the one on screen right now has nothing to re-render for yet, so it is left
  // marked `needsFetch` and picked up the next time this hook is asked for it again (the same
  // "comes back around" mechanism `dropAndRefetchYear` already relies on for the view not
  // currently on screen -- see this file's own header). Subscribed once per mount, unsubscribed
  // on unmount: the listener only closes over refs and the stable `bump` dispatch, so one
  // instance, created on the first render, is correct for the component's whole lifetime.
  useEffect(() => {
    function onTimelineChange() {
      if (cacheRef.current.size === 0) return; // nothing cached yet for this hook -- nothing to do
      cacheRef.current.forEach((_entry, k) => markKeyStaleAndNeedsFetch(k));
      bump();
    }
    subscribeToTimelineChanges(onTimelineChange);
    return () => unsubscribeFromTimelineChanges(onTimelineChange);
  }, [markKeyStaleAndNeedsFetch]);

  useEffect(() => {
    if (year === null || year === undefined) return;
    const hasEntry = cacheRef.current.has(key);
    const pendingRefresh = needsFetchRef.current.has(key);
    if (hasEntry && !pendingRefresh) return; // cache hit, nothing owed: nothing to fetch right now

    let myEpoch;
    if (pendingRefresh) {
      // `dropAndRefetchYear` already bumped this key's epoch itself, synchronously, the moment
      // it was called -- see that function's own comment for why that must happen there and not
      // here (invalidating whatever was already in flight before this effect even runs). Reusing
      // that value, rather than bumping again, keeps one bump per refetch.
      needsFetchRef.current.delete(key);
      myEpoch = epochsRef.current.get(key) || 1;
    } else {
      myEpoch = (epochsRef.current.get(key) || 0) + 1;
      epochsRef.current.set(key, myEpoch);
    }

    getLifelineYear(personId, year, { view, path })
      .then((yearData) => {
        if (epochsRef.current.get(key) !== myEpoch) return; // superseded, or dropped meanwhile
        cacheRef.current.set(key, {
          status: TimelineLoadStatus.READY, yearData, error: null, isRefreshing: false,
        });
        bump();
      })
      .catch((error) => {
        if (epochsRef.current.get(key) !== myEpoch) return;
        // Fix (C2/I1), judgment call: a refresh that fails keeps the last-ready answer on screen
        // rather than replacing it with a 'failed' state -- see the file header's note on why
        // this is the narrower half of the fix. A key with nothing ready to fall back on (the
        // first-ever load, or a previous failure) still reports 'failed' exactly as before.
        const previous = cacheRef.current.get(key);
        if (previous && previous.status === TimelineLoadStatus.READY) {
          cacheRef.current.set(key, { ...previous, isRefreshing: false });
        } else {
          cacheRef.current.set(key, {
            status: TimelineLoadStatus.FAILED, yearData: null, error, isRefreshing: false,
          });
        }
        bump();
      });
    // `path` deliberately is not a dependency here, for the same reason it is not part of the
    // cache key -- see the file header's judgment-call note. `view` and `personId` are read
    // through `key`, which already changes with either.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, year, cacheVersion]);

  const entry = cacheRef.current.get(key);

  const dropAndRefetchYear = useCallback((targetYear = year) => {
    // Marking a slot stale here, rather than inlining the same steps, is what lets a
    // `timelineChanges` announcement (below) reach every slot a write already knows how to
    // reach -- see `markKeyStaleAndNeedsFetch`'s own comment for why the epoch bump must happen
    // before the cache entry itself is touched, and why the ready-vs-not split matters (C2/I1).
    ['highlights', 'all'].forEach((v) => {
      markKeyStaleAndNeedsFetch(yearCacheKey(personId, targetYear, v));
    });
    bump(); // re-render now, and re-run the fetch effect for whichever key is current this pass
  }, [personId, year, markKeyStaleAndNeedsFetch]);

  return {
    status: entry ? entry.status : TimelineLoadStatus.LOADING,
    yearData: entry ? entry.yearData : null,
    error: entry ? entry.error : null,
    isRefreshing: entry ? !!entry.isRefreshing : false,
    dropAndRefetchYear,
  };
}

export default { useTimelineOverview, useLifelineChain, useTimelineYear, TimelineLoadStatus };
