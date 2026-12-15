/**
 * 033 T005 -- `useTimelineData.js`: the three hooks that read the Timeline live from the server.
 *
 * Pinned here, per the task brief and FR-023/FR-026:
 *   - each read starts `'loading'` and only ever reaches `'ready'` or `'failed'` -- a thrown
 *     error never lands as an empty `'ready'` answer (FR-026);
 *   - the chain hook falls back to the overview's own lineage, switching off, on anything that
 *     makes the chain call unusable (a 404 or a thrown error alike) -- a direct port of the
 *     web's `useLifelineChain` degrade behaviour;
 *   - a year answer is cached by person+year+view, a cache hit costs no network call, and a
 *     write's `dropAndRefetchYear` drops and re-reads rather than patching locally;
 *   - a stale answer for a request that is no longer current is dropped rather than shown;
 *   - Fix (final whole-branch review, C2/I1): `dropAndRefetchYear`, for a key that already had
 *     a ready answer, keeps serving it (`status` stays `'ready'`, `isRefreshing` becomes `true`)
 *     while the refetch is in flight, rather than dropping to `'loading'` -- the behaviour that
 *     unmounted the subtree a caller had mounted on `status === 'ready'` mid-write.
 */

jest.mock('../../../api/LifelineApi', () => ({
  getLifeline: jest.fn(),
  getLifelineChain: jest.fn(),
  getLifelineYear: jest.fn(),
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';

import { getLifeline, getLifelineChain, getLifelineYear } from '../../../api/LifelineApi';
import { useTimelineOverview, useLifelineChain, useTimelineYear, TimelineLoadStatus } from '../useTimelineData';
import { announceTimelineChange } from '../timelineChanges';

global.IS_REACT_ACT_ENVIRONMENT = true;

// 036 T005: every root this file's `mount()` creates, so `afterEach` below can unmount whichever
// of them a test did not already unmount itself. Needed now that `useTimelineYear` subscribes to
// `timelineChanges` on mount (R7/R8 below): a Probe left mounted across tests would stay
// subscribed to that module-level channel and react to a *later* test's own
// `announceTimelineChange()`, inflating that later test's own `getLifelineYear` call count with
// fetches that have nothing to do with it.
const mountedRoots = [];

/** Mounts a hook behind a Probe component, react-test-renderer style, matching this repo's own
 * `usePeopleCalendar.token.test.js` / `useFavourites.test.js`. */
function mount(useHook, initialProps) {
  const ref = { current: null };
  let props = initialProps;
  let unmounted = false;
  function Probe({ p }) {
    ref.current = useHook(p);
    return null;
  }
  let root;
  act(() => { root = renderer.create(<Probe p={props} />); });
  mountedRoots.push({ unmount: () => { if (!unmounted) { unmounted = true; act(() => root.unmount()); } } });
  return {
    ref,
    rerender: (nextProps) => { props = nextProps; act(() => root.update(<Probe p={props} />)); },
    unmount: () => { unmounted = true; act(() => root.unmount()); },
  };
}

afterEach(() => {
  while (mountedRoots.length > 0) mountedRoots.pop().unmount();
});

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

/** A promise plus its resolve/reject, for controlling exactly when a mocked call settles. */
function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

beforeEach(() => {
  getLifeline.mockReset();
  getLifelineChain.mockReset();
  getLifelineYear.mockReset();
});

describe('useTimelineOverview', () => {
  it('starts loading and becomes ready with the overview', async () => {
    const d = deferred();
    getLifeline.mockReturnValue(d.promise);
    const { ref } = mount(useTimelineOverview, 'me');
    expect(ref.current.status).toBe(TimelineLoadStatus.LOADING);
    expect(ref.current.overview).toBeNull();

    await act(async () => { d.resolve({ years: [{ year: 1995 }] }); await d.promise; });
    expect(ref.current.status).toBe(TimelineLoadStatus.READY);
    expect(ref.current.overview).toEqual({ years: [{ year: 1995 }] });
  });

  it('a thrown failure is reported as failed, never as an empty ready overview (FR-026)', async () => {
    getLifeline.mockRejectedValue(new Error('network down'));
    const { ref } = mount(useTimelineOverview, 'me');
    await flush();
    expect(ref.current.status).toBe(TimelineLoadStatus.FAILED);
    expect(ref.current.overview).toBeNull();
    expect(ref.current.error).toBeInstanceOf(Error);
  });

  it('the API\'s own "not there" (404 -> null) is ready, not failed -- it is a real answer', async () => {
    getLifeline.mockResolvedValue(null);
    const { ref } = mount(useTimelineOverview, 'me');
    await flush();
    expect(ref.current.status).toBe(TimelineLoadStatus.READY);
    expect(ref.current.overview).toBeNull();
  });

  it('reload() re-reads with the same personId', async () => {
    getLifeline.mockResolvedValue({ years: [] });
    const { ref } = mount(useTimelineOverview, 'me');
    await flush();
    getLifeline.mockClear();
    getLifeline.mockResolvedValue({ years: [{ year: 2000 }] });
    await act(async () => { ref.current.reload(); });
    await flush();
    expect(getLifeline).toHaveBeenCalledWith('me');
    expect(ref.current.overview).toEqual({ years: [{ year: 2000 }] });
  });

  it('a stale answer for a personId that is no longer current is ignored', async () => {
    const forAlice = deferred();
    const forBob = deferred();
    getLifeline.mockImplementation((id) => (id === 'alice' ? forAlice.promise : forBob.promise));

    const { ref, rerender } = mount(useTimelineOverview, 'alice');
    rerender('bob');

    await act(async () => { forAlice.resolve({ years: [{ year: 1 }], who: 'alice' }); await forAlice.promise; });
    // Alice's answer landed after Bob became current: it must not be shown as Bob's overview.
    expect(ref.current.overview).not.toEqual({ years: [{ year: 1 }], who: 'alice' });
    expect(ref.current.status).toBe(TimelineLoadStatus.LOADING);

    await act(async () => { forBob.resolve({ years: [{ year: 2 }], who: 'bob' }); await forBob.promise; });
    expect(ref.current.status).toBe(TimelineLoadStatus.READY);
    expect(ref.current.overview).toEqual({ years: [{ year: 2 }], who: 'bob' });
  });
});

describe('useLifelineChain', () => {
  const LINEAGE = [{ name: 'Omar' }, { name: 'Ali' }];

  it('uses the real chain once it loads, with switching on', async () => {
    getLifelineChain.mockResolvedValue({
      steps: [{ person: { name: 'Omar' }, father: { name: 'Khaled' }, mother: { name: 'Lina' } }],
      path: [],
    });
    const { ref } = mount(({ personId, lineage }) => useLifelineChain(personId, lineage), { personId: 'me', lineage: LINEAGE });
    expect(ref.current.canSwitch).toBe(false); // loading: no choice is offered yet
    await flush();
    expect(ref.current.canSwitch).toBe(true);
    expect(ref.current.steps).toEqual([
      { person: { name: 'Omar' }, father: { name: 'Khaled' }, mother: { name: 'Lina' } },
    ]);
  });

  it('falls back to the overview\'s lineage, switching off, when the chain is not usable (404 -> null)', async () => {
    getLifelineChain.mockResolvedValue(null);
    const { ref } = mount(({ personId, lineage }) => useLifelineChain(personId, lineage), { personId: 'me', lineage: LINEAGE });
    await flush();
    expect(ref.current.canSwitch).toBe(false);
    expect(ref.current.steps).toEqual([
      { person: { name: 'Omar' }, father: null, mother: null },
      { person: { name: 'Ali' }, father: null, mother: null },
    ]);
    // The degrade is silent: this is a feature falling back, not a failure to report.
    expect(ref.current.status).toBe(TimelineLoadStatus.READY);
  });

  it('falls back the same way on a thrown error, never reporting failed', async () => {
    getLifelineChain.mockRejectedValue(new Error('down'));
    const { ref } = mount(({ personId, lineage }) => useLifelineChain(personId, lineage), { personId: 'me', lineage: LINEAGE });
    await flush();
    expect(ref.current.canSwitch).toBe(false);
    expect(ref.current.status).toBe(TimelineLoadStatus.READY);
    expect(ref.current.steps).toEqual([
      { person: { name: 'Omar' }, father: null, mother: null },
      { person: { name: 'Ali' }, father: null, mother: null },
    ]);
  });

  it('choose() truncates below the chosen depth, and reset() clears the path', async () => {
    getLifelineChain.mockImplementation((id, path) => Promise.resolve({ steps: [], path }));
    const { ref } = mount(({ personId, lineage }) => useLifelineChain(personId, lineage), { personId: 'me', lineage: LINEAGE });
    await flush();

    act(() => { ref.current.choose(0, 'father'); });
    await flush();
    act(() => { ref.current.choose(1, 'mother'); });
    await flush();
    expect(getLifelineChain).toHaveBeenLastCalledWith('me', ['father', 'mother']);

    act(() => { ref.current.choose(0, 'mother'); }); // truncates the second step
    await flush();
    expect(getLifelineChain).toHaveBeenLastCalledWith('me', ['mother']);

    act(() => { ref.current.reset(); });
    await flush();
    expect(getLifelineChain).toHaveBeenLastCalledWith('me', []);
  });

  // -------------------------------------------------------------------------------------------
  // 036 T010 fix round 1 (code review, Critical): `choose(depth, parent)` pads its OWN path.
  // -------------------------------------------------------------------------------------------
  //
  // The defect: this hook's `path` state starts `[]` and only grows as switches are pressed left
  // to right, while the *server's* resolved path is always one shorter than the line is long
  // (`LifelineService.GetChainAsync` appends one entry per step that has a next). So
  // `choose(2, 'mother')` on an untouched line used to send `['mother']` -- a choice made at
  // depth 0, about the reader's own mother rather than the great-grandmother asked for, which
  // dropped the two people in between off the row. Reachable from a `PeopleRail` switch on any
  // line of four or more after one press of the "older" arrow, and from `TimelineScreen`'s own
  // FR-035 gateway case; fixed here, once, for both.
  //
  // The padding copies the server's resolved path for the steps below `depth`, which is exactly
  // the line already on screen. Where there is none to copy it uses the father, which is the
  // backend's own default for an unchosen step (`LifelineService.Choose`: `preferred ?? father ??
  // mother`, so an explicit "father" at a step with no father recorded resolves the same way an
  // unchosen one does).

  it('choose() pads its own path up to the chosen depth, copying the server\'s resolved path', async () => {
    getLifelineChain.mockImplementation(() => Promise.resolve({
      // A *resolved* answer, not an echo of the request: one entry per step that has a next,
      // which is what the real endpoint always sends for a four-deep line.
      steps: [],
      path: ['father', 'father', 'father'],
    }));
    const { ref } = mount(({ personId, lineage }) => useLifelineChain(personId, lineage), { personId: 'me', lineage: LINEAGE });
    await flush();
    expect(getLifelineChain).toHaveBeenLastCalledWith('me', []);

    // Nothing switched yet, so the internal path is still empty -- the case that used to send
    // `['mother']` and ask about the wrong person entirely.
    act(() => { ref.current.choose(2, 'mother'); });
    await flush();

    expect(getLifelineChain).toHaveBeenLastCalledWith('me', ['father', 'father', 'mother']);
  });

  it('choose() keeps a resolved step that was actually the mother when padding past it', async () => {
    getLifelineChain.mockImplementation(() => Promise.resolve({
      // The father was never recorded at the first step, so the backend walked the mother and
      // says so in its resolved path. Padding must copy that, not overwrite her with a father.
      steps: [],
      path: ['mother', 'father', 'father'],
    }));
    const { ref } = mount(({ personId, lineage }) => useLifelineChain(personId, lineage), { personId: 'me', lineage: LINEAGE });
    await flush();

    act(() => { ref.current.choose(2, 'mother'); });
    await flush();

    expect(getLifelineChain).toHaveBeenLastCalledWith('me', ['mother', 'father', 'mother']);
  });

  it('choose() pads with the father when there is no resolved path to copy', async () => {
    // No usable chain at all: `path` is the hook's own, so there is nothing to copy and the
    // backend's own default for an unchosen step is what gets written.
    getLifelineChain.mockResolvedValue(null);
    const { ref } = mount(({ personId, lineage }) => useLifelineChain(personId, lineage), { personId: 'me', lineage: LINEAGE });
    await flush();

    act(() => { ref.current.choose(2, 'mother'); });
    await flush();

    expect(getLifelineChain).toHaveBeenLastCalledWith('me', ['father', 'father', 'mother']);
  });

  it('a personId change resets the chosen path', async () => {
    getLifelineChain.mockImplementation((id, path) => Promise.resolve({ steps: [], path }));
    const { ref, rerender } = mount(
      ({ personId, lineage }) => useLifelineChain(personId, lineage),
      { personId: 'alice', lineage: LINEAGE },
    );
    await flush();
    act(() => { ref.current.choose(0, 'father'); });
    await flush();
    expect(ref.current.path).toEqual(['father']);

    rerender({ personId: 'bob', lineage: LINEAGE });
    await flush();
    expect(ref.current.path).toEqual([]);
  });

  it('a personId change fetches exactly once, with the already-reset (empty) path -- never twice, and never with the stale path', async () => {
    getLifelineChain.mockImplementation((id, path) => Promise.resolve({ steps: [], path }));
    const { ref, rerender } = mount(
      ({ personId, lineage }) => useLifelineChain(personId, lineage),
      { personId: 'alice', lineage: LINEAGE },
    );
    await flush();
    act(() => { ref.current.choose(0, 'father'); }); // path is now ['father'] for alice
    await flush();
    expect(ref.current.path).toEqual(['father']);

    getLifelineChain.mockClear();
    rerender({ personId: 'bob', lineage: LINEAGE });
    await flush();

    // Exactly one network call for the personId change -- not one with the stale path and a
    // second with the reset one.
    expect(getLifelineChain).toHaveBeenCalledTimes(1);
    // And the one call it does make already carries the reset path, never alice's stale one.
    expect(getLifelineChain).toHaveBeenCalledWith('bob', []);
  });
});

describe('useTimelineYear', () => {
  const opts = (view, path = []) => ({ view, path });

  it('starts loading and becomes ready with the year data', async () => {
    const d = deferred();
    getLifelineYear.mockReturnValue(d.promise);
    const { ref } = mount(
      ({ personId, year, options }) => useTimelineYear(personId, year, options),
      { personId: 'me', year: 1995, options: opts('highlights') },
    );
    expect(ref.current.status).toBe(TimelineLoadStatus.LOADING);

    await act(async () => { d.resolve({ highlights: [] }); await d.promise; });
    expect(ref.current.status).toBe(TimelineLoadStatus.READY);
    expect(ref.current.yearData).toEqual({ highlights: [] });
    expect(getLifelineYear).toHaveBeenCalledWith('me', 1995, opts('highlights'));
  });

  it('a thrown failure is reported as failed, never as an empty ready year (FR-026)', async () => {
    getLifelineYear.mockRejectedValue(new Error('500'));
    const { ref } = mount(
      ({ personId, year, options }) => useTimelineYear(personId, year, options),
      { personId: 'me', year: 1995, options: opts('highlights') },
    );
    await flush();
    expect(ref.current.status).toBe(TimelineLoadStatus.FAILED);
    expect(ref.current.yearData).toBeNull();
    expect(ref.current.error).toBeInstanceOf(Error);
  });

  it('the API\'s own "not there" (404 -> null) is ready, not failed', async () => {
    getLifelineYear.mockResolvedValue(null);
    const { ref } = mount(
      ({ personId, year, options }) => useTimelineYear(personId, year, options),
      { personId: 'me', year: 1901, options: opts('highlights') },
    );
    await flush();
    expect(ref.current.status).toBe(TimelineLoadStatus.READY);
    expect(ref.current.yearData).toBeNull();
  });

  it('a cache hit (switching view away and back) costs no second network call', async () => {
    getLifelineYear.mockResolvedValue({ which: 'highlights' });
    const { ref, rerender } = mount(
      ({ personId, year, options }) => useTimelineYear(personId, year, options),
      { personId: 'me', year: 1995, options: opts('highlights') },
    );
    await flush();
    expect(getLifelineYear).toHaveBeenCalledTimes(1);

    getLifelineYear.mockResolvedValue({ which: 'all' });
    rerender({ personId: 'me', year: 1995, options: opts('all') });
    await flush();
    expect(getLifelineYear).toHaveBeenCalledTimes(2);
    expect(ref.current.yearData).toEqual({ which: 'all' });

    // Back to 'highlights': already cached, no third call, and the first answer is still there.
    rerender({ personId: 'me', year: 1995, options: opts('highlights') });
    await flush();
    expect(getLifelineYear).toHaveBeenCalledTimes(2);
    expect(ref.current.yearData).toEqual({ which: 'highlights' });
  });

  it('dropAndRefetchYear reads again rather than patching locally, without replaying the dismiss/scroll-destroying drop-to-loading', async () => {
    getLifelineYear.mockResolvedValue({ marks: { e1: null } });
    const { ref } = mount(
      ({ personId, year, options }) => useTimelineYear(personId, year, options),
      { personId: 'me', year: 1995, options: opts('highlights') },
    );
    await flush();
    expect(getLifelineYear).toHaveBeenCalledTimes(1);
    expect(ref.current.yearData).toEqual({ marks: { e1: null } });

    // The server now reflects a write (a star was set) -- the hook must re-read rather than
    // being told to merge a local patch in. A controlled (not yet settled) promise lets this
    // test see the stale answer still being served, flagged as refreshing, before the re-read
    // lands.
    //
    // Fix (final whole-branch review, C2/I1): this used to assert `status` became `'loading'`
    // immediately -- that was the bug. Every caller in this codebase gates its own "is there a
    // subtree to show" on `status === 'ready'`, so dropping to `'loading'` here is exactly what
    // tore down and unmounted the highlights list mid-write (taking `HighlightList.js`'s own
    // `dismissedByKey` Map, the thing that keeps "Not for me . Undo" on screen, down with it --
    // FR-014). `status` must now stay `'ready'`, with the previous `yearData` still served, for
    // the whole of a write-triggered refresh.
    const refetch = deferred();
    getLifelineYear.mockReturnValue(refetch.promise);
    act(() => { ref.current.dropAndRefetchYear(); });
    expect(ref.current.status).toBe(TimelineLoadStatus.READY);
    expect(ref.current.yearData).toEqual({ marks: { e1: null } }); // the stale answer, still served
    expect(ref.current.isRefreshing).toBe(true);

    await act(async () => { refetch.resolve({ marks: { e1: 'starred' } }); await refetch.promise; });
    expect(getLifelineYear).toHaveBeenCalledTimes(2);
    expect(ref.current.status).toBe(TimelineLoadStatus.READY);
    expect(ref.current.yearData).toEqual({ marks: { e1: 'starred' } });
    expect(ref.current.isRefreshing).toBe(false);
  });

  it('a first-ever load (nothing ready yet) still shows loading -- the fix only changes a key that already had something on screen', async () => {
    const d = deferred();
    getLifelineYear.mockReturnValue(d.promise);
    const { ref } = mount(
      ({ personId, year, options }) => useTimelineYear(personId, year, options),
      { personId: 'me', year: 1995, options: opts('highlights') },
    );
    expect(ref.current.status).toBe(TimelineLoadStatus.LOADING);
    expect(ref.current.isRefreshing).toBe(false);

    await act(async () => { d.resolve({ marks: {} }); await d.promise; });
    expect(ref.current.status).toBe(TimelineLoadStatus.READY);
  });

  it('a refresh that itself fails keeps the last-ready answer on screen rather than becoming failed (judgment call)', async () => {
    getLifelineYear.mockResolvedValue({ marks: { e1: null } });
    const { ref } = mount(
      ({ personId, year, options }) => useTimelineYear(personId, year, options),
      { personId: 'me', year: 1995, options: opts('highlights') },
    );
    await flush();
    expect(ref.current.yearData).toEqual({ marks: { e1: null } });

    getLifelineYear.mockRejectedValueOnce(new Error('network down'));
    await act(async () => { ref.current.dropAndRefetchYear(); });
    await flush();

    // The refresh failed, but the stale (still real) answer is kept on screen, not swapped for
    // a 'failed' state over the top of it -- see the file header's note on this being the
    // narrower-than-ideal half of the fix (no toast is raised for this case).
    expect(ref.current.status).toBe(TimelineLoadStatus.READY);
    expect(ref.current.yearData).toEqual({ marks: { e1: null } });
    expect(ref.current.isRefreshing).toBe(false);
  });

  it('dropAndRefetchYear clears both views of the year, not only the one on screen', async () => {
    getLifelineYear.mockResolvedValue({ which: 'highlights-1' });
    const { ref, rerender } = mount(
      ({ personId, year, options }) => useTimelineYear(personId, year, options),
      { personId: 'me', year: 1995, options: opts('highlights') },
    );
    await flush();

    getLifelineYear.mockResolvedValue({ which: 'all-1' });
    rerender({ personId: 'me', year: 1995, options: opts('all') });
    await flush();
    expect(getLifelineYear).toHaveBeenCalledTimes(2);

    getLifelineYear.mockResolvedValue({ which: 'all-2' });
    await act(async () => { ref.current.dropAndRefetchYear(1995); });
    await flush();
    expect(getLifelineYear).toHaveBeenCalledTimes(3); // 'all' (on screen) refetched at once

    // 'highlights' was dropped too: switching back to it must read again, not show '-1'.
    getLifelineYear.mockResolvedValue({ which: 'highlights-2' });
    rerender({ personId: 'me', year: 1995, options: opts('highlights') });
    await flush();
    expect(getLifelineYear).toHaveBeenCalledTimes(4);
    expect(ref.current.yearData).toEqual({ which: 'highlights-2' });
  });

  it('a stale answer for a year that is no longer requested is ignored (classic race guard)', async () => {
    const for1995 = deferred();
    const for1996 = deferred();
    getLifelineYear.mockImplementation((id, year) => (year === 1995 ? for1995.promise : for1996.promise));

    const { ref, rerender } = mount(
      ({ personId, year, options }) => useTimelineYear(personId, year, options),
      { personId: 'me', year: 1995, options: opts('highlights') },
    );
    rerender({ personId: 'me', year: 1996, options: opts('highlights') });
    expect(ref.current.status).toBe(TimelineLoadStatus.LOADING);

    // 1995's fetch lands after 1996 is already the one on screen -- must not be shown as 1996's.
    await act(async () => { for1995.resolve({ which: '1995-stale' }); await for1995.promise; });
    expect(ref.current.status).toBe(TimelineLoadStatus.LOADING);
    expect(ref.current.yearData).toBeNull();

    await act(async () => { for1996.resolve({ which: '1996-fresh' }); await for1996.promise; });
    expect(ref.current.status).toBe(TimelineLoadStatus.READY);
    expect(ref.current.yearData).toEqual({ which: '1996-fresh' });
  });

  it('a request superseded by a later request for the SAME key is ignored even once it resolves', async () => {
    const first = deferred();
    const second = deferred();
    let call = 0;
    getLifelineYear.mockImplementation(() => {
      call += 1;
      return call === 1 ? first.promise : second.promise;
    });

    const { ref, rerender } = mount(
      ({ personId, year, options }) => useTimelineYear(personId, year, options),
      { personId: 'me', year: 1995, options: opts('highlights') },
    );
    // Away and back to the same key before the first fetch has settled: a second request for
    // the identical slot is issued (the cache was never populated), and it is the one that must
    // win once both land.
    rerender({ personId: 'me', year: 1996, options: opts('highlights') });
    rerender({ personId: 'me', year: 1995, options: opts('highlights') });
    expect(getLifelineYear).toHaveBeenCalledTimes(3); // 1995 (first), 1996, 1995 again (second)

    await act(async () => { first.resolve({ which: 'first-stale' }); await first.promise; });
    expect(ref.current.status).toBe(TimelineLoadStatus.LOADING);
    expect(ref.current.yearData).toBeNull();

    await act(async () => { second.resolve({ which: 'second-fresh' }); await second.promise; });
    expect(ref.current.status).toBe(TimelineLoadStatus.READY);
    expect(ref.current.yearData).toEqual({ which: 'second-fresh' });
  });

  it('two dropAndRefetchYear calls for the same key before the first refetch settles: the freshest result wins regardless of resolve order', async () => {
    getLifelineYear.mockResolvedValue({ which: 'initial' });
    const { ref } = mount(
      ({ personId, year, options }) => useTimelineYear(personId, year, options),
      { personId: 'me', year: 1995, options: opts('highlights') },
    );
    await flush();
    expect(getLifelineYear).toHaveBeenCalledTimes(1);

    const refetch1 = deferred();
    const refetch2 = deferred();
    let call = 0;
    getLifelineYear.mockImplementation(() => {
      call += 1;
      return call === 1 ? refetch1.promise : refetch2.promise;
    });

    // Two writes land close together: a second dropAndRefetchYear is issued for the same key
    // before the first refetch has resolved. Previously the epoch slot was deleted rather than
    // incremented, so both refetches computed the same epoch and the race guard could not tell
    // them apart -- whichever happened to resolve last won, stale or not.
    act(() => { ref.current.dropAndRefetchYear(); });
    act(() => { ref.current.dropAndRefetchYear(); });
    expect(getLifelineYear).toHaveBeenCalledTimes(3); // initial + refetch #1 + refetch #2

    // Resolve the SECOND (fresher) refetch first, the FIRST (now-stale) one after -- the stale
    // one landing later must not overwrite the fresher result that already won.
    await act(async () => { refetch2.resolve({ which: 'fresh-from-refetch-2' }); await refetch2.promise; });
    expect(ref.current.yearData).toEqual({ which: 'fresh-from-refetch-2' });

    await act(async () => { refetch1.resolve({ which: 'stale-from-refetch-1' }); await refetch1.promise; });
    expect(ref.current.yearData).toEqual({ which: 'fresh-from-refetch-2' });
  });
});

// -------------------------------------------------------------------------------------------
// 036 T005 (research R7/R8): refetch on announce. A write made against one Timeline cache
// (Generations today; Same Year, Task 6) must not leave another cache -- even another year this
// same hook instance already has cached -- showing a stale answer. `timelineChanges.js`'s
// `announceTimelineChange()` is the generic "something changed" signal; these tests pin what a
// real `useTimelineYear` cache does on hearing it: the currently-rendered key refetches right
// away, keeping its last-ready answer on screen meanwhile (never a loading flash -- the same
// contract `dropAndRefetchYear`'s own write path already keeps, see that describe block above);
// a cached key that is NOT the one currently rendered is marked as needing a fresh read and
// refetches the next time it becomes current again, rather than serving its now-stale answer.
// -------------------------------------------------------------------------------------------
describe('useTimelineYear: refetch on announce (timelineChanges, research R7/R8)', () => {
  const opts2 = (view, path = []) => ({ view, path });

  it('an announced change refetches the year on screen, keeping the stale answer visible meanwhile (no flash to loading)', async () => {
    getLifelineYear.mockResolvedValue({ which: 'first' });
    const { ref } = mount(
      ({ personId, year, options }) => useTimelineYear(personId, year, options),
      { personId: 'me', year: 1995, options: opts2('highlights') },
    );
    await flush();
    expect(getLifelineYear).toHaveBeenCalledTimes(1);
    expect(ref.current.yearData).toEqual({ which: 'first' });

    const refetch = deferred();
    getLifelineYear.mockReturnValue(refetch.promise);
    act(() => { announceTimelineChange(); });

    // Mid-flight: the stale (last-ready) answer is still served, flagged refreshing -- never
    // dropped to 'loading', exactly as a write's own dropAndRefetchYear already behaves.
    expect(ref.current.status).toBe(TimelineLoadStatus.READY);
    expect(ref.current.yearData).toEqual({ which: 'first' });
    expect(ref.current.isRefreshing).toBe(true);

    await act(async () => { refetch.resolve({ which: 'refetched' }); await refetch.promise; });
    expect(getLifelineYear).toHaveBeenCalledTimes(2);
    expect(ref.current.status).toBe(TimelineLoadStatus.READY);
    expect(ref.current.yearData).toEqual({ which: 'refetched' });
    expect(ref.current.isRefreshing).toBe(false);
  });

  it('an announced change also marks a year this hook has cached but is not currently showing, so returning to it reads again rather than serving the stale answer', async () => {
    getLifelineYear.mockResolvedValueOnce({ which: '1995-a' });
    const { ref, rerender } = mount(
      ({ personId, year, options }) => useTimelineYear(personId, year, options),
      { personId: 'me', year: 1995, options: opts2('highlights') },
    );
    await flush();

    getLifelineYear.mockResolvedValueOnce({ which: '1996-a' });
    rerender({ personId: 'me', year: 1996, options: opts2('highlights') });
    await flush();
    expect(getLifelineYear).toHaveBeenCalledTimes(2); // 1995, then 1996 -- both now cached

    // The year actually on screen (1996) refetches immediately on the announcement.
    getLifelineYear.mockResolvedValueOnce({ which: '1996-b' });
    act(() => { announceTimelineChange(); });
    await flush();
    expect(getLifelineYear).toHaveBeenCalledTimes(3);
    expect(ref.current.yearData).toEqual({ which: '1996-b' });

    // Switching back to 1995 -- cached, but not the key any fetch effect was running for when
    // the announcement landed -- must not show its now-stale '1995-a' answer. It is served
    // while refreshing (no flash), then replaced once the re-read lands.
    getLifelineYear.mockResolvedValueOnce({ which: '1995-b' });
    rerender({ personId: 'me', year: 1995, options: opts2('highlights') });
    expect(ref.current.status).toBe(TimelineLoadStatus.READY);
    expect(ref.current.yearData).toEqual({ which: '1995-a' });
    expect(ref.current.isRefreshing).toBe(true);

    await flush();
    expect(getLifelineYear).toHaveBeenCalledTimes(4);
    expect(ref.current.yearData).toEqual({ which: '1995-b' });
    expect(ref.current.isRefreshing).toBe(false);
  });

  it('a hook that has unmounted is no longer called on a later announcement', async () => {
    getLifelineYear.mockResolvedValue({ which: 'first' });
    const { unmount } = mount(
      ({ personId, year, options }) => useTimelineYear(personId, year, options),
      { personId: 'me', year: 1995, options: opts2('highlights') },
    );
    await flush();
    expect(getLifelineYear).toHaveBeenCalledTimes(1);

    unmount();
    getLifelineYear.mockClear();

    act(() => { announceTimelineChange(); });
    await flush();

    expect(getLifelineYear).not.toHaveBeenCalled();
  });

  it('an announcement with nothing yet cached for this hook does nothing (no spurious fetch)', async () => {
    const d = deferred();
    getLifelineYear.mockReturnValue(d.promise);
    const { ref } = mount(
      ({ personId, year, options }) => useTimelineYear(personId, year, options),
      { personId: 'me', year: 1995, options: opts2('highlights') },
    );
    expect(ref.current.status).toBe(TimelineLoadStatus.LOADING);

    act(() => { announceTimelineChange(); });
    // Still exactly the one in-flight initial fetch -- nothing settled yet to refetch.
    expect(getLifelineYear).toHaveBeenCalledTimes(1);

    await act(async () => { d.resolve({ which: 'first' }); await d.promise; });
    expect(ref.current.yearData).toEqual({ which: 'first' });
  });
});
