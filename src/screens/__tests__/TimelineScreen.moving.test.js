/**
 * 033 T025 -- the sideways swipe between listed years on the year page (FR-005), the third way
 * listed years are reached alongside `YearHeader.js`'s own previous/next arrows and
 * `JumpToYear.js` (Task 24).
 *
 * <p>
 * <b>What this file can and cannot prove.</b> `TimelineScreen.js`'s swipe is a `PanResponder`
 * attached directly to the list region (`year-swipe-region`), not a separate, prop-driven
 * component the way `DateSwipeContainer.js` is. This repo's own existing `PanResponder` feature
 * (`DateSwipeContainer.js`, used by `JournalScreen.js`/`PersonJournalScreen.js`/
 * `FamilySummaryScreen.js`) is itself never unit-tested at the gesture level anywhere in this
 * repo -- `JournalScreen.calendar.test.js` only ever reaches through to the *props*
 * `DateSwipeContainer` receives (`onNextDate`/`onPreviousDate`/`hasNext`/`hasPrevious`) and
 * calls those directly, never simulating an actual finger drag. There is no component here to
 * reach through to the same way, and real `PanResponder.panHandlers` (`onMoveShouldSetResponder`/
 * `onResponderRelease`) compute their own `gestureState` internally from a touch's recorded
 * history (`TouchHistoryMath`, inside `node_modules/react-native/Libraries/Interaction/
 * PanResponder.js`) rather than accepting one as an argument -- so even reaching through to
 * those two real, wrapped handlers would still need a fabricated touch history, not a plain
 * `{ dx, dy }`. `react-test-renderer` has no synthetic touch/pan event system the way it does
 * for `onPress`, so an end-to-end "finger moves 80px left" test is not available here either way.
 * </p>
 * <p>
 * This file mocks `react-native`'s own `PanResponder.create` to return its *config* object
 * verbatim as `panHandlers` (every other export of `react-native` is the real module -- see the
 * mock below), so the `View` found by `testID: 'year-swipe-region'` carries the exact
 * `onMoveShouldSetPanResponder`/`onPanResponderRelease` functions `TimelineScreen.js` wrote,
 * under their own names, callable directly with a synthetic `gestureState` (`{ dx, dy }`) --
 * exactly the shape real gesture tracking would hand them, without needing a fabricated touch
 * history to get there. That proves the *decision logic* -- the claim rule, the thresholds, the
 * direction, which year is landed on -- correctly and exactly as written. It does not and cannot
 * prove that a real finger's horizontal drag actually reaches this responder before the list's
 * own native vertical scroll responder claims it first, or that 60px/10px *feel* right on a real
 * screen -- `plan.md`'s own "Not provable by the builder" list names the swipe by name for
 * exactly this reason. That is left unverified here, deliberately, rather than faked.
 * </p>
 * <p>
 * <b>Mechanism:</b> `PanResponder.create` itself is spied on (not `react-native` wholesale --
 * re-requiring the real module under this project's `jest-expo` preset throws, see the
 * `DevMenu`/`TurboModuleRegistry` error that was hit while writing this file) so it returns its
 * own `config` object verbatim as `panHandlers`. `TimelineScreen.js`'s `View` at
 * `testID: 'year-swipe-region'` then carries `onMoveShouldSetPanResponder`/`onPanResponderRelease`
 * under their own names, straight off that `config`, callable directly with a synthetic
 * `gestureState`.
 * </p>
 */

jest.mock('../../context/AuthContext', () => ({
  __esModule: true,
  useAuth: () => ({ user: { id: 'viewer-1', name: 'Viewer' }, isAuthenticated: true }),
}));
jest.mock('../../api/LifelineApi', () => ({
  getLifeline: jest.fn(),
  getLifelineChain: jest.fn(() => Promise.resolve(null)),
  getLifelineYear: jest.fn(),
}));
jest.mock('../../api/JournalApi', () => ({
  JournalApi: { getEntry: jest.fn() },
}));
jest.mock('../../components/journal/JournalEntryCard', () => ({
  __esModule: true,
  isOwnMemory: (entry, currentUserId) =>
    !!currentUserId && (entry?.userId === currentUserId || entry?.authorId === currentUserId),
}));
jest.mock('../../components/media/AudioPlayer', () => {
  const R = require('react');
  return { __esModule: true, AudioPlayer: (props) => R.createElement('AudioPlayer', props) };
});
jest.mock('../../components/media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});
jest.mock('../../components/media/VideoThumbnail', () => {
  const R = require('react');
  return { __esModule: true, VideoThumbnail: (props) => R.createElement('VideoThumbnail', props) };
});

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text, PanResponder } from 'react-native';
import { getLifeline, getLifelineChain, getLifelineYear } from '../../api/LifelineApi';
import TimelineScreen from '../TimelineScreen';

// See this file's own header, "Mechanism": returns the real `config` object straight back as
// `panHandlers`, so the swipe region's `onMoveShouldSetPanResponder`/`onPanResponderRelease` are
// directly callable with a synthetic `gestureState`, bypassing the real (wrapped) handlers'
// internal touch-history tracking, which this test environment cannot fabricate.
jest.spyOn(PanResponder, 'create').mockImplementation((config) => ({ panHandlers: config }));

function texts(tree) {
  return tree.root.findAllByType(Text).map((node) => {
    const children = Array.isArray(node.props.children) ? node.props.children.flat(3) : [node.props.children];
    return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
  });
}

const shows = (tree, pattern) => texts(tree).some((t) => pattern.test(t));

const flush = () => act(async () => {
  await Promise.resolve();
  await Promise.resolve();
});

// Three listed years, so the middle one has a neighbour on both sides and each end has exactly
// one (the cases "the step" below needs).
const OVERVIEW = {
  person: { personId: 'p1', isSelf: true, name: 'Maria', birthYear: 1985 },
  years: [
    { year: 2019, momentCount: 7, isBirthYear: false, previewMedia: [] },
    { year: 2018, momentCount: 3, isBirthYear: false, previewMedia: [] },
    { year: 2017, momentCount: 2, isBirthYear: false, previewMedia: [] },
  ],
  lineage: [{ personId: 'p1', isSelf: true, name: 'Maria', avatar: null }],
};

const HIGHLIGHTS_YEAR = {
  highlights: [],
  // Fix (review finding on T025): a nonzero `moreCount` so `HighlightList.js` actually renders
  // "and N more memories" as a tappable `highlight-list-show-all` button (FR-015) -- with 0 the
  // button never renders at all (`timelineMoreMemoriesText` returns `''`), which is exactly what
  // left the "Show all mode too" claim-rule test below unable to ever reach Show all.
  moreCount: 2,
  caption: null,
  gateway: [],
};

// Fix (review finding on T025): `view=all`'s own shape (`moments`, never `highlights`) -- see
// `TimelineScreen.years.test.js`'s own `ALL_YEAR`, read for precedent. Needed so `allYear`'s
// fetch actually resolves to something `ShowAllList.js` renders once `mode` becomes `'all'`,
// rather than reusing `HIGHLIGHTS_YEAR`'s shape for both views.
const ALL_YEAR = {
  moments: [
    { entryId: 'm1', date: '2018-05-01', text: 'A quiet afternoon', media: [] },
  ],
  hiddenTrips: [],
};

function mockYearCalls() {
  getLifelineYear.mockImplementation((personId, year, options = {}) =>
    Promise.resolve(options?.view === 'all' ? ALL_YEAR : HIGHLIGHTS_YEAR));
}

async function mount() {
  let tree;
  await act(async () => {
    tree = create(<TimelineScreen navigation={{ navigate: jest.fn() }} />);
  });
  await flush();
  return tree;
}

function tapYearRow(tree, year) {
  act(() => {
    tree.root.findByProps({ testID: `year-row-${year}` }).props.onPress();
  });
}

async function openYearPage(tree, year) {
  tapYearRow(tree, year);
  await flush();
}

function swipeRegion(tree) {
  return tree.root.findByProps({ testID: 'year-swipe-region' });
}

/** Calls the region's own `onMoveShouldSetPanResponder` with a synthetic gesture state -- the
 * claim decision, exercised directly (see this file's own header for why). */
function claim(tree, gestureState) {
  return swipeRegion(tree).props.onMoveShouldSetPanResponder({}, gestureState);
}

/** Calls the region's own `onPanResponderRelease` with a synthetic gesture state -- the step
 * decision. Callers wrap this in `act`/`flush` themselves since it may trigger a state update
 * (`openYear`). */
function release(tree, gestureState) {
  swipeRegion(tree).props.onPanResponderRelease({}, gestureState);
}

beforeEach(() => {
  getLifeline.mockReset();
  getLifelineChain.mockReset();
  getLifelineChain.mockResolvedValue(null);
  getLifelineYear.mockReset();
  getLifeline.mockResolvedValue(OVERVIEW);
  mockYearCalls();
});

describe('033 T025: the claim rule', () => {
  it('claims a clearly horizontal drag', async () => {
    const tree = await mount();
    await openYearPage(tree, 2018);

    expect(claim(tree, { dx: -40, dy: 2 })).toBe(true);
    expect(claim(tree, { dx: 40, dy: -2 })).toBe(true);
  });

  it('does not claim a vertical drag -- the highlights list keeps scrolling normally', async () => {
    const tree = await mount();
    await openYearPage(tree, 2018);

    expect(claim(tree, { dx: 5, dy: 80 })).toBe(false);
  });

  it('does not claim a drag that has not yet travelled the minimum distance', async () => {
    const tree = await mount();
    await openYearPage(tree, 2018);

    expect(claim(tree, { dx: 4, dy: 0 })).toBe(false);
  });

  it('does not claim a merely-diagonal drag that does not clearly dominate horizontally', async () => {
    const tree = await mount();
    await openYearPage(tree, 2018);

    // dx (12) exceeds dy (10) but not by the 1.5x margin the claim rule requires -- a diagonal
    // drag, left for the list's own vertical scroll rather than snatched into a year change.
    expect(claim(tree, { dx: 12, dy: 10 })).toBe(false);
  });

  it("the photo strip's own touches are unaffected -- the region is a sibling, not a parent, of YearMedia", async () => {
    const tree = await mount();
    await openYearPage(tree, 2018);

    const yearMedia = tree.root.findByProps({ testID: 'year-media' });
    expect(yearMedia.props.onMoveShouldSetPanResponder).toBeUndefined();
    expect(yearMedia.props.onPanResponderRelease).toBeUndefined();
  });

  it('is attached to the list region actually on screen in Show all mode too', async () => {
    const tree = await mount();
    await openYearPage(tree, 2018);

    // Fix (review finding on T025): genuinely switch to Show all -- `moreCount: 2` above means
    // this button is actually rendered, and `ALL_YEAR` above means `allYear` actually reaches
    // `TimelineLoadStatus.READY` once tapped, so `mode` really becomes `'all'` rather than this
    // branch being dead code.
    const showAllBtn = tree.root.findByProps({ testID: 'highlight-list-show-all' });
    await act(async () => { showAllBtn.props.onPress(); });
    await flush();

    // Genuinely in Show all now: `show-all-list` is on screen and the highlights list is not.
    expect(tree.root.findAllByProps({ testID: 'show-all-list' }).length).toBeGreaterThan(0);
    expect(tree.root.findAllByProps({ testID: 'highlight-list' })).toHaveLength(0);

    // The swipe region (`TimelineScreen.js`'s own `View` at `testID: 'year-swipe-region'`) wraps
    // `ShowAllList` here the same structural way it wraps `HighlightList` in highlights mode --
    // same `testID`, same `panHandlers` -- so the claim rule must still work identically.
    expect(claim(tree, { dx: -40, dy: 0 })).toBe(true);
  });
});

describe('033 T025: the step', () => {
  it('a leftward swipe moves to the next listed year', async () => {
    const tree = await mount();
    await openYearPage(tree, 2018);

    await act(async () => { release(tree, { dx: -80, dy: 0 }); });
    await flush();

    expect(shows(tree, /^2019$/)).toBe(true);
    expect(getLifelineYear).toHaveBeenCalledWith(null, 2019, expect.objectContaining({ view: 'highlights' }));
  });

  it('a rightward swipe moves to the previous listed year', async () => {
    const tree = await mount();
    await openYearPage(tree, 2018);

    await act(async () => { release(tree, { dx: 80, dy: 0 }); });
    await flush();

    expect(shows(tree, /^2017$/)).toBe(true);
    expect(getLifelineYear).toHaveBeenCalledWith(null, 2017, expect.objectContaining({ view: 'highlights' }));
  });

  it('a release that never passed the step threshold does nothing', async () => {
    const tree = await mount();
    await openYearPage(tree, 2018);
    const callsBefore = getLifelineYear.mock.calls.length;

    // Clearly horizontal (would be claimed), but short of SWIPE_STEP_MIN_DISTANCE -- a wobble,
    // not a swipe.
    await act(async () => { release(tree, { dx: -20, dy: 0 }); });
    await flush();

    expect(shows(tree, /^2018$/)).toBe(true);
    expect(getLifelineYear.mock.calls.length).toBe(callsBefore);
  });

  it('at the newest listed year, a leftward swipe does nothing', async () => {
    const tree = await mount();
    await openYearPage(tree, 2019); // the newest of the three listed years -- no next year
    const callsBefore = getLifelineYear.mock.calls.length;

    await act(async () => { release(tree, { dx: -80, dy: 0 }); });
    await flush();

    expect(shows(tree, /^2019$/)).toBe(true);
    expect(getLifelineYear.mock.calls.length).toBe(callsBefore);
  });

  it('at the oldest listed year, a rightward swipe does nothing', async () => {
    const tree = await mount();
    await openYearPage(tree, 2017); // the oldest of the three listed years -- no previous year
    const callsBefore = getLifelineYear.mock.calls.length;

    await act(async () => { release(tree, { dx: 80, dy: 0 }); });
    await flush();

    expect(shows(tree, /^2017$/)).toBe(true);
    expect(getLifelineYear.mock.calls.length).toBe(callsBefore);
  });

  it('a vertical release (no real horizontal travel) does nothing, even past the step distance in dy', async () => {
    const tree = await mount();
    await openYearPage(tree, 2018);
    const callsBefore = getLifelineYear.mock.calls.length;

    await act(async () => { release(tree, { dx: 5, dy: 200 }); });
    await flush();

    expect(shows(tree, /^2018$/)).toBe(true);
    expect(getLifelineYear.mock.calls.length).toBe(callsBefore);
  });
});
