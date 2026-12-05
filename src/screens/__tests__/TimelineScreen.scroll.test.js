/**
 * 033 scroll follow-up (FR-022, question 033-Q1, approved by the owner on 2026-12-04): capturing
 * and restoring the years list's and the open year's highlights list's own scroll offsets -- the
 * one piece of `data-model.md`'s `scroll` row left unbuilt when 033 originally finished (see
 * this feature's own `spec.md`, "Changes during build"). `TimelineScreen.js`'s own header, "033
 * scroll follow-up", is the implementation this file exercises.
 *
 * Covers, per the approved answer: the years list, a year's highlights list, returning from an
 * opened memory, and returning from another person's Timeline.
 *
 * `react-test-renderer` never fires `onScroll`/`onContentSizeChange` itself (there is no real
 * native layout pass under Jest) -- both are called directly here, the same way
 * `TimelineScreen.memory.test.js` calls a row's own `onLayout` directly rather than simulating a
 * real layout pass. `FlatList.prototype.scrollToOffset`/`ScrollView.prototype.scrollTo` are
 * spied on the same way `TimelineScreen.memory.test.js` already spies on `ScrollView.prototype.
 * scrollTo` for the row-into-view mechanism.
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
import { FlatList, ScrollView } from 'react-native';
import { getLifeline, getLifelineChain, getLifelineYear } from '../../api/LifelineApi';
import TimelineScreen from '../TimelineScreen';

const flush = () => act(async () => {
  await Promise.resolve();
  await Promise.resolve();
});

async function mount(props) {
  let tree;
  await act(async () => {
    tree = create(<TimelineScreen navigation={{ navigate: jest.fn() }} {...props} />);
  });
  await flush();
  return tree;
}

function tapYearRow(tree, year) {
  act(() => {
    tree.root.findByProps({ testID: `year-row-${year}` }).props.onPress();
  });
}

async function openYear(tree, year) {
  tapYearRow(tree, year);
  await flush();
}

function yearsList(tree) {
  return tree.root.findByProps({ testID: 'year-list' });
}

function highlightsScroll(tree) {
  return tree.root.findByProps({ testID: 'year-highlights-scroll' });
}

/** Simulates the native list reporting a scroll offset -- the same `nativeEvent.contentOffset`
 * shape a real `onScroll` event carries. */
function reportScroll(node, y) {
  act(() => {
    node.props.onScroll({ nativeEvent: { contentOffset: { x: 0, y } } });
  });
}

/** Simulates the native list reporting its content size -- fired by both `FlatList` and
 * `ScrollView` whenever their content changes, including right after mounting with real rows. */
function reportContentSize(node) {
  act(() => {
    node.props.onContentSizeChange?.(390, 1200);
  });
}

const OVERVIEW = {
  person: { personId: 'p1', isSelf: true, name: 'Maria', birthYear: 1985 },
  years: [
    { year: 2019, momentCount: 7, isBirthYear: false, previewMedia: [] },
    { year: 2018, momentCount: 3, isBirthYear: false, previewMedia: [] },
  ],
  lineage: [
    { personId: 'p1', isSelf: true, name: 'Maria', avatar: null },
    { personId: 'p2', isSelf: false, name: 'Karim', avatar: null },
  ],
};

const OVERVIEW_FOR_FATHER = {
  person: { personId: 'p2', isSelf: false, name: 'Karim', birthYear: 1960 },
  years: [{ year: 1995, momentCount: 3, isBirthYear: false, previewMedia: [] }],
  lineage: OVERVIEW.lineage,
};

const HIGHLIGHTS_YEAR = {
  highlights: [
    {
      kind: 'moment',
      event: null,
      tripMembers: null,
      moment: { entryId: 'm1', date: '2019-01-03', text: 'A quiet afternoon', media: [] },
      reason: { kind: 'story' },
    },
  ],
  moreCount: 0,
  caption: null,
  gateway: [],
};

function mockYearCalls() {
  getLifelineYear.mockResolvedValue(HIGHLIGHTS_YEAR);
}

beforeEach(() => {
  getLifeline.mockReset();
  getLifelineChain.mockReset();
  getLifelineChain.mockResolvedValue(null);
  getLifelineYear.mockReset();
  getLifeline.mockResolvedValue(OVERVIEW);
  mockYearCalls();
});

describe('033 scroll follow-up: the years list', () => {
  it('restores its own scroll offset after leaving a year page and going back', async () => {
    const scrollToOffset = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
    const tree = await mount();

    reportScroll(yearsList(tree), 240);
    await openYear(tree, 2019);

    act(() => {
      tree.root.findByProps({ testID: 'year-header-back' }).props.onPress();
    });
    await flush();

    reportContentSize(yearsList(tree));

    expect(scrollToOffset).toHaveBeenCalledWith({ offset: 240, animated: false });
    scrollToOffset.mockRestore();
  });

  it('never restores more than once per mount, so a user already scrolling again is not fought', async () => {
    const scrollToOffset = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
    const tree = await mount();

    reportScroll(yearsList(tree), 240);
    await openYear(tree, 2019);
    act(() => { tree.root.findByProps({ testID: 'year-header-back' }).props.onPress(); });
    await flush();

    reportContentSize(yearsList(tree));
    expect(scrollToOffset).toHaveBeenCalledTimes(1);

    // More rows settling (a second content-size-change on the very same mount) must not restore
    // again -- the user may already have scrolled elsewhere by then.
    reportContentSize(yearsList(tree));
    expect(scrollToOffset).toHaveBeenCalledTimes(1);
    scrollToOffset.mockRestore();
  });
});

describe("033 scroll follow-up: returning from another person's Timeline", () => {
  it('resets the years list scroll to the top when a different person is chosen, even though the list itself never unmounts for it', async () => {
    getLifeline.mockImplementation((personId) => Promise.resolve(personId === 'p2' ? OVERVIEW_FOR_FATHER : OVERVIEW));
    const scrollToOffset = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
    const tree = await mount();

    reportScroll(yearsList(tree), 300);

    const fatherFace = tree.root.findByProps({ testID: 'people-rail-face-p2' });
    await act(async () => { fatherFace.props.onPress(); });
    await flush();

    expect(scrollToOffset).toHaveBeenCalledWith({ offset: 0, animated: false });
    scrollToOffset.mockRestore();
  });
});

describe("033 scroll follow-up: a year's highlights list", () => {
  it('restores its own scroll offset after going back to the years list and reopening a year', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    const tree = await mount();

    await openYear(tree, 2019);
    reportScroll(highlightsScroll(tree), 180);

    act(() => { tree.root.findByProps({ testID: 'year-header-back' }).props.onPress(); });
    await flush();

    await openYear(tree, 2018);
    reportContentSize(highlightsScroll(tree));

    expect(scrollTo).toHaveBeenCalledWith({ y: 180, animated: false });
    scrollTo.mockRestore();
  });

  it('restores the remembered offset on a first-ever visit to a different year -- a real cache miss, so the ScrollView genuinely unmounts and remounts for it', async () => {
    // `useTimelineData.js`'s own `useTimelineYear` reports `LOADING` (not `READY`) for a key
    // never fetched before, so the highlights `ScrollView` -- gated on `status === READY` --
    // really does unmount and remount when moving to a year with no cache entry yet, unlike a
    // year already visited this session (see the next test). The restore must still apply here:
    // `data-model.md`'s own rule is "reset when person changes", not "reset on year change".
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    const tree = await mount();

    await openYear(tree, 2019);
    reportScroll(highlightsScroll(tree), 180);

    // The header's own "previous" arrow, to 2018 -- never opened before in this test.
    const prevArrow = tree.root.findByProps({ testID: 'year-header-previous' });
    await act(async () => { prevArrow.props.onPress(); });
    await flush();
    reportContentSize(highlightsScroll(tree)); // 2018's own ScrollView, mounting fresh

    expect(scrollTo).toHaveBeenCalledWith({ y: 180, animated: false });
    scrollTo.mockRestore();
  });

  it('does not force another restore when moving back to an already-visited year, since its ScrollView never unmounts for a cache hit', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    const tree = await mount();

    await openYear(tree, 2019);
    reportScroll(highlightsScroll(tree), 180);

    const prevArrow = tree.root.findByProps({ testID: 'year-header-previous' });
    await act(async () => { prevArrow.props.onPress(); }); // to 2018, first visit -- remounts and restores
    await flush();
    reportContentSize(highlightsScroll(tree));
    scrollTo.mockClear();

    // Back to 2019 -- already cached from the open above, so `status` stays `ready` throughout
    // and the same `ScrollView` instance simply re-renders rather than unmounting.
    const nextArrow = tree.root.findByProps({ testID: 'year-header-next' });
    await act(async () => { nextArrow.props.onPress(); });
    await flush();
    reportContentSize(highlightsScroll(tree));

    expect(scrollTo).not.toHaveBeenCalled();
    scrollTo.mockRestore();
  });

  it('restores its own offset after returning from Show all', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    const HIGHLIGHTS_WITH_MORE = { ...HIGHLIGHTS_YEAR, moreCount: 2 };
    getLifelineYear.mockImplementation((personId, year, options = {}) =>
      Promise.resolve(options?.view === 'all' ? { moments: [], hiddenTrips: [] } : HIGHLIGHTS_WITH_MORE));

    const tree = await mount();
    await openYear(tree, 2019);
    reportScroll(highlightsScroll(tree), 150);

    const showAllBtn = tree.root.findByProps({ testID: 'highlight-list-show-all' });
    await act(async () => { showAllBtn.props.onPress(); });
    await flush();

    const backBtn = tree.root.findByProps({ testID: 'show-all-back' });
    await act(async () => { backBtn.props.onPress(); });
    await flush();

    reportContentSize(highlightsScroll(tree));

    expect(scrollTo).toHaveBeenCalledWith({ y: 150, animated: false });
    scrollTo.mockRestore();
  });
});

describe('033 scroll follow-up: returning from an opened memory', () => {
  it('does not re-apply the remembered offset merely from expanding and collapsing a memory in place', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    const tree = await mount();

    await openYear(tree, 2019);
    reportScroll(highlightsScroll(tree), 180);
    reportContentSize(highlightsScroll(tree)); // consumes this mount's one restore (status stays 'ready' throughout)
    scrollTo.mockClear();

    // Expanding a memory in place re-measures the list (`MemoryPanel` adds height under the
    // row), firing another content-size-change on the very same, still-mounted `ScrollView` --
    // the once-per-mount guard must not treat that as a fresh mount and scroll back to the
    // remembered offset, which would read as the screen fighting the reader's own position.
    reportContentSize(highlightsScroll(tree));

    expect(scrollTo).not.toHaveBeenCalled();
    scrollTo.mockRestore();
  });
});

describe('033 scroll follow-up: a fresh mount with nothing ever scrolled is a no-op', () => {
  it('issues no native scroll call for the years list on its very first mount', async () => {
    const scrollToOffset = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
    const tree = await mount();

    reportContentSize(yearsList(tree));

    expect(scrollToOffset).not.toHaveBeenCalled();
    scrollToOffset.mockRestore();
  });

  it('issues no native scroll call for a year\'s highlights list on its very first mount', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    const tree = await mount();
    await openYear(tree, 2019);

    reportContentSize(highlightsScroll(tree));

    expect(scrollTo).not.toHaveBeenCalled();
    scrollTo.mockRestore();
  });
});
