/**
 * 033 T012/T014 -- row-tap focus (FR-008) and the expand-to-read control (FR-018, FR-019) wired
 * across `TimelineScreen.js`, `YearMedia.js`, `HighlightList.js` and `MomentRow.js`:
 *
 *   - T012: tapping a memory or trip row in the highlights list focuses the photo area above on
 *     that row's own photos, marks the tapped row, and "All of <year>" returns to the default
 *     highlight-order gallery -- all without the highlights list below reordering or losing any
 *     row.
 *   - T014: every moment row carries an expand control, for any viewer; expanding mounts
 *     `MemoryPanel` under that row, shrinks the photo area to that memory's own photos, and
 *     hides the caption; only one memory is ever open at a time; closing restores both; the
 *     opened row is scrolled into view.
 *
 * Mocking follows `TimelineScreen.years.test.js`: `LifelineApi` is mocked so this file controls
 * what the year page shows, and `DerivativeImage`/`VideoThumbnail` are stood in for the same way
 * `YearMedia.test.js`/`HighlightList.test.js` already do it in this repo. T014 adds `JournalApi`/
 * `JournalEntryCard`/`AudioPlayer`/`useAuth`, the same four `TimelineScreen.years.test.js` now
 * mocks for the same reason: `MomentRow.js` always mounts `MemoryPanel`, which reaches all four
 * the moment this screen is imported.
 */

jest.mock('../../context/AuthContext', () => ({
  __esModule: true,
  useAuth: () => ({ user: { id: 'viewer-1', name: 'Viewer' }, isAuthenticated: true }),
}));
jest.mock('../../api/LifelineApi', () => ({
  getLifeline: jest.fn(),
  getLifelineChain: jest.fn(() => Promise.resolve(null)),
  getLifelineYear: jest.fn(),
  setTimelineMark: jest.fn(),
  clearTimelineMark: jest.fn(),
  hideTrip: jest.fn(),
  dismissCandidate: jest.fn(),
  restoreCandidate: jest.fn(),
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
import { Text, TouchableOpacity, ScrollView } from 'react-native';
import { getLifeline, getLifelineYear, setTimelineMark, hideTrip, dismissCandidate, restoreCandidate } from '../../api/LifelineApi';
import { JournalApi } from '../../api/JournalApi';
import TimelineScreen from '../TimelineScreen';
import {
  TIMELINE_EXPAND_MEMORY_TEXT,
  TIMELINE_COLLAPSE_MEMORY_TEXT,
  TIMELINE_OPEN_IN_JOURNAL_TEXT,
  TIMELINE_HIDDEN_FROM_HIGHLIGHTS_BADGE_TEXT,
  TIMELINE_NOT_FOR_ME_TEXT,
  TIMELINE_UNDO_TEXT,
} from '../../components/timeline/timelineWording';
// 036 T005 (research R7): spied on, never mocked outright -- `useTimelineData.js`'s own
// `useTimelineYear` subscribes to this same module, and a full `jest.mock` here would silently
// turn that subscription into a no-op and break the refetch-count assertions already pinned
// above (the whole reason those tests still pass unchanged after this task's wiring).
import * as timelineChanges from '../../components/timeline/timelineChanges';

function texts(tree) {
  return tree.root.findAllByType(Text).map((node) => {
    const children = Array.isArray(node.props.children) ? node.props.children.flat(3) : [node.props.children];
    return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
  });
}

const flush = () => act(async () => {
  await Promise.resolve();
  await Promise.resolve();
});

/** A promise plus its resolve/reject, for controlling exactly when a mocked call settles -- the
 * same shape `TimelineScreen.years.test.js`/`useTimelineData.test.js` already use, needed below
 * to inspect the screen mid-refetch, before a write-triggered refresh has landed. */
function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

// 036 T005: every tree `mount()` creates, so `afterEach` below can unmount it once its own test
// finishes. Needed now that `useTimelineYear` subscribes to `timelineChanges` on mount (R7/R8):
// a screen left mounted across tests (this file never unmounted any of them before) would stay
// subscribed to that module-level channel for the rest of the file's run, and react to a
// *later* test's own write-triggered `announceTimelineChange()` with a `getLifelineYear` call
// that has nothing to do with that later test -- inflating its own call-count assertions.
const mountedTrees = [];

async function mount(props) {
  let tree;
  await act(async () => {
    tree = create(<TimelineScreen navigation={{ navigate: jest.fn() }} {...props} />);
  });
  await flush();
  mountedTrees.push(tree);
  return tree;
}

afterEach(() => {
  while (mountedTrees.length > 0) {
    const tree = mountedTrees.pop();
    act(() => { tree.unmount(); });
  }
});

function tapYearRow(tree, year) {
  act(() => {
    tree.root.findByProps({ testID: `year-row-${year}` }).props.onPress();
  });
}

async function openYear(tree, year = 2019) {
  tapYearRow(tree, year);
  await flush();
}

/** Every gallery item's own id currently shown by `YearMedia`'s strip, in order -- the same
 * `findAllByType(TouchableOpacity)` pattern `YearMedia.test.js` already uses for strip items,
 * since a plain testID predicate also matches the same testID forwarded onto the underlying
 * host node, double-counting each item. */
function galleryIds(tree) {
  const items = tree.root.findAllByType(TouchableOpacity).filter(
    (node) => typeof node.props.testID === 'string' && node.props.testID.startsWith('year-media-strip-item-'),
  );
  return items.map((item) => {
    const tile = item.findAll((n) => n.type === 'DerivativeImage' || n.type === 'VideoThumbnail')[0];
    return tile ? tile.props.media.id : null;
  });
}

const OVERVIEW = {
  person: { personId: 'p1', isSelf: true, name: 'Maria', birthYear: 1985 },
  years: [{ year: 2019, momentCount: 7, isBirthYear: false, previewMedia: [] }],
  lineage: [{ personId: 'p1', isSelf: true, name: 'Maria', avatar: null }],
};

const HIGHLIGHTS_YEAR = {
  highlights: [
    {
      kind: 'moment',
      event: null,
      tripMembers: null,
      moment: {
        entryId: 'm1',
        date: '2019-01-03',
        text: 'Grandma told me how she met Grandpa',
        media: [{ id: 'mp1', url: 'https://cdn/mp1.jpg', kind: 'photo' }],
      },
      reason: { kind: 'story' },
    },
    {
      kind: 'event',
      moment: null,
      event: { type: 'trip', date: '2019-09-09', precision: 'day', title: 'Lisbon' },
      tripMembers: [
        { entryId: 't1', date: '2019-09-10', media: [{ id: 'tp1', url: 'https://cdn/tp1.jpg', kind: 'photo' }] },
      ],
      reason: { kind: 'life_event', lifeEventType: 'trip', tripTitle: 'Lisbon', dismissKey: 'trip:2019-09-09' },
    },
  ],
  moreCount: 0,
  caption: { text: 'Married · Moved to Amman', source: 'auto' },
  gateway: [],
};

/** A second moment highlight, alongside `m1`, for the "only one memory open at a time" test --
 * `HIGHLIGHTS_YEAR` above is left with exactly one so the FR-008 tests' own `galleryIds`
 * assertions (`['mp1', 'tp1']`) stay exact. */
const TWO_MOMENTS_YEAR = {
  ...HIGHLIGHTS_YEAR,
  highlights: [
    HIGHLIGHTS_YEAR.highlights[0],
    {
      kind: 'moment',
      event: null,
      tripMembers: null,
      moment: {
        entryId: 'm2',
        date: '2019-03-05',
        text: 'The day the roof leaked',
        media: [{ id: 'mp2', url: 'https://cdn/mp2.jpg', kind: 'photo' }],
      },
      reason: { kind: 'story' },
    },
  ],
};

/** A raw server entry, shaped the way `MemoryPanel.test.js` (T013) already shapes one --
 * `adaptEntry` (`SocialService.js`, real in this suite) turns it into what `MemoryPanel` reads. */
const rawEntry = (overrides) => ({
  id: 'm1',
  journalId: 'journal-1',
  userId: 'author-1',
  date: '2019-01-03',
  datePrecision: 'day',
  createdAt: '2019-01-03T10:00:00.000Z',
  visibility: 'family',
  location: { lat: 31.9, lng: 35.9, name: 'Zarqa' },
  contentBlocks: [
    { id: 'b1', type: 'text', content: 'She was waiting for a bus that never came.' },
    {
      id: 'b2',
      type: 'audio',
      duration: 108000,
      waveform: [1, 2, 3],
      media: [{ id: 'm1', url: 'https://example.test/clip.m4a' }],
    },
  ],
  commentsCount: 0,
  ...overrides,
});

/** The expand control on a given moment row's own `MomentRow` wrapper -- found by its parent
 * row's thumbnail/text content rather than by a shared testID, since several rows on screen
 * each carry one. */
function expandControlFor(tree, entryText) {
  const wrapper = tree.root.findAll(
    (node) => node.props?.testID === 'moment-row-wrapper'
      && node.findAllByType(Text).some((t) => {
        const children = Array.isArray(t.props.children) ? t.props.children.flat(3) : [t.props.children];
        return children.some((c) => typeof c === 'string' && c.includes(entryText));
      }),
  )[0];
  return wrapper.findByProps({ testID: 'moment-row-expand' });
}

beforeEach(() => {
  getLifeline.mockReset();
  getLifelineYear.mockReset();
  JournalApi.getEntry.mockReset();
  setTimelineMark.mockReset();
  hideTrip.mockReset();
  dismissCandidate.mockReset();
  restoreCandidate.mockReset();
  getLifeline.mockResolvedValue(OVERVIEW);
  getLifelineYear.mockResolvedValue(HIGHLIGHTS_YEAR);
  JournalApi.getEntry.mockResolvedValue(rawEntry());
});

describe('FR-008: by default the photo area holds the year\'s highlight photos', () => {
  it('shows every highlight\'s own photos, in highlight order, and no "All of year" control', async () => {
    const tree = await mount();
    await openYear(tree);

    expect(galleryIds(tree)).toEqual(['mp1', 'tp1']);
    expect(tree.root.findAllByProps({ testID: 'year-media-all-of-year' })).toHaveLength(0);
  });
});

describe('FR-008: tapping a memory row focuses the photo area on it', () => {
  it('shows only that memory\'s own photos, and marks the row -- not the trip row', async () => {
    const tree = await mount();
    await openYear(tree);

    const momentRow = tree.root.findByProps({ testID: 'moment-row' });
    expect(momentRow.props.accessibilityState?.selected).toBeFalsy();

    await act(async () => { momentRow.props.onPress(); });

    expect(galleryIds(tree)).toEqual(['mp1']);
    const momentRowAfter = tree.root.findByProps({ testID: 'moment-row' });
    const tripRowAfter = tree.root.findByProps({ testID: 'trip-row' });
    expect(momentRowAfter.props.accessibilityState?.selected).toBe(true);
    expect(tripRowAfter.props.accessibilityState?.selected).toBeFalsy();
  });
});

describe('FR-008: tapping a trip row focuses the photo area on it', () => {
  it('shows only that trip\'s own photos, and marks the row -- not the memory row', async () => {
    const tree = await mount();
    await openYear(tree);

    const tripRow = tree.root.findByProps({ testID: 'trip-row' });
    await act(async () => { tripRow.props.onPress(); });

    expect(galleryIds(tree)).toEqual(['tp1']);
    const momentRowAfter = tree.root.findByProps({ testID: 'moment-row' });
    const tripRowAfter = tree.root.findByProps({ testID: 'trip-row' });
    expect(tripRowAfter.props.accessibilityState?.selected).toBe(true);
    expect(momentRowAfter.props.accessibilityState?.selected).toBeFalsy();
  });
});

describe('FR-008: "All of <year>" returns to the default highlight-order gallery', () => {
  it('clears the focus and the control itself disappears again', async () => {
    const tree = await mount();
    await openYear(tree);

    const tripRow = tree.root.findByProps({ testID: 'trip-row' });
    await act(async () => { tripRow.props.onPress(); });
    expect(galleryIds(tree)).toEqual(['tp1']);

    const allOfYear = tree.root.findByProps({ testID: 'year-media-all-of-year' });
    expect(allOfYear.props.accessibilityLabel).toBe('← All of 2019');

    await act(async () => { allOfYear.props.onPress(); });

    expect(galleryIds(tree)).toEqual(['mp1', 'tp1']);
    expect(tree.root.findAllByProps({ testID: 'year-media-all-of-year' })).toHaveLength(0);
    const tripRowAfter = tree.root.findByProps({ testID: 'trip-row' });
    expect(tripRowAfter.props.accessibilityState?.selected).toBeFalsy();
  });
});

describe('FR-008: the highlights list below never scrolls or reorders on a tap', () => {
  it('keeps the same rows in the same order before and after focusing one of them', async () => {
    const tree = await mount();
    await openYear(tree);

    const rowTextOf = () => texts(tree).filter(
      (t) => t.includes('Grandma told me how she met Grandpa') || t.includes('Trip to Lisbon'),
    );
    const before = rowTextOf();

    const momentRow = tree.root.findByProps({ testID: 'moment-row' });
    await act(async () => { momentRow.props.onPress(); });

    expect(rowTextOf()).toEqual(before);
    expect(tree.root.findAllByProps({ testID: 'highlight-list' }).length).toBeGreaterThan(0);
    expect(tree.root.findAllByType(TouchableOpacity).filter((n) => n.props.testID === 'moment-row')).toHaveLength(1);
    expect(tree.root.findAllByType(TouchableOpacity).filter((n) => n.props.testID === 'trip-row')).toHaveLength(1);
  });
});

// -------------------------------------------------------------------------------------------
// 033 T014: the expand control (FR-018), and what opening a memory does to the photo area and
// the caption (FR-019).
// -------------------------------------------------------------------------------------------

describe('FR-018: every memory row has an expand control, for any viewer', () => {
  it('shows the expand control on the memory row, labelled "Expand" before it is opened', async () => {
    const tree = await mount();
    await openYear(tree);

    const control = expandControlFor(tree, 'Grandma told me how she met Grandpa');
    expect(control.props.accessibilityLabel).toBe(TIMELINE_EXPAND_MEMORY_TEXT);
    expect(control.props.accessibilityState).toEqual({ expanded: false });
  });

  it('shows no expand control on a trip row -- a trip is not a single memory', async () => {
    const tree = await mount();
    await openYear(tree);

    // Exactly one moment row (`m1`) and one trip row (`t1`'s highlight) are on screen (the
    // `HIGHLIGHTS_YEAR` fixture); exactly one expand control exists too -- proving the trip
    // row contributed none of its own, since only `MomentRow` ever renders one. Filtered by
    // type first, the same way this file's own last FR-008 test already does, since a testID
    // predicate alone also matches the same testID forwarded onto the underlying host node.
    expect(tree.root.findAllByType(TouchableOpacity).filter((n) => n.props.testID === 'moment-row')).toHaveLength(1);
    expect(tree.root.findAllByType(TouchableOpacity).filter((n) => n.props.testID === 'trip-row')).toHaveLength(1);
    expect(tree.root.findAllByType(TouchableOpacity).filter((n) => n.props.testID === 'moment-row-expand')).toHaveLength(1);
  });
});

describe('FR-018: expanding a memory opens MemoryPanel under its row', () => {
  it('fetches the memory and shows its date, place, text and a playable voice note', async () => {
    const tree = await mount();
    await openYear(tree);

    const control = expandControlFor(tree, 'Grandma told me how she met Grandpa');
    await act(async () => {
      control.props.onPress();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(JournalApi.getEntry).toHaveBeenCalledWith('m1');
    const allTexts = texts(tree);
    expect(allTexts.some((t) => t.includes('Zarqa'))).toBe(true);
    expect(allTexts.some((t) => t.includes('3 Jan 2019'))).toBe(true);
    expect(allTexts.some((t) => t.includes('She was waiting for a bus that never came.'))).toBe(true);

    const players = tree.root.findAllByType('AudioPlayer');
    expect(players).toHaveLength(1);
    expect(players[0].props.uri).toBe('https://example.test/clip.m4a');

    const controlAfter = expandControlFor(tree, 'Grandma told me how she met Grandpa');
    expect(controlAfter.props.accessibilityLabel).toBe(TIMELINE_COLLAPSE_MEMORY_TEXT);
    expect(controlAfter.props.accessibilityState).toEqual({ expanded: true });
  });

  it('a relative has the same expand control as the owner (FR-018, "for any viewer")', async () => {
    // `JournalApi.getEntry`'s own entry is authored by 'author-1'; this suite's mocked
    // `useAuth` always answers 'viewer-1' -- a viewer who is never the owner either way, so
    // mounting at all already exercises "for any viewer" without a second mock.
    const tree = await mount();
    await openYear(tree);

    const control = expandControlFor(tree, 'Grandma told me how she met Grandpa');
    await act(async () => {
      control.props.onPress();
      await Promise.resolve();
      await Promise.resolve();
    });

    // Not the owner -- "Open in Journal" (FR-021) does not show -- but the memory itself opened
    // all the same, which is FR-018's own point: expand is for any viewer, not the owner alone.
    expect(texts(tree)).not.toContain('Open in Journal');
    expect(texts(tree).some((t) => t.includes('Zarqa'))).toBe(true);
  });
});

describe('FR-018: only one memory is open at a time', () => {
  it('opening a second memory closes the first', async () => {
    getLifelineYear.mockResolvedValue(TWO_MOMENTS_YEAR);
    JournalApi.getEntry.mockImplementation((entryId) =>
      Promise.resolve(rawEntry({ id: entryId, location: { lat: 1, lng: 1, name: entryId === 'm1' ? 'Zarqa' : 'Amman' } })));

    const tree = await mount();
    await openYear(tree);

    const firstControl = expandControlFor(tree, 'Grandma told me how she met Grandpa');
    await act(async () => {
      firstControl.props.onPress();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(texts(tree).some((t) => t.includes('Zarqa'))).toBe(true);

    const secondControl = expandControlFor(tree, 'The day the roof leaked');
    await act(async () => {
      secondControl.props.onPress();
      await Promise.resolve();
      await Promise.resolve();
    });

    // The second memory's own panel is open, and the first's is gone -- only one at a time.
    expect(texts(tree).some((t) => t.includes('Amman'))).toBe(true);
    expect(texts(tree).some((t) => t.includes('Zarqa'))).toBe(false);

    const firstControlAfter = expandControlFor(tree, 'Grandma told me how she met Grandpa');
    const secondControlAfter = expandControlFor(tree, 'The day the roof leaked');
    expect(firstControlAfter.props.accessibilityState).toEqual({ expanded: false });
    expect(secondControlAfter.props.accessibilityState).toEqual({ expanded: true });
  });
});

describe('FR-019: while a memory is open the photo area shrinks and the caption hides; closing restores both', () => {
  it('hides the caption, shrinks the current photo area, and holds that memory\'s own photos', async () => {
    const tree = await mount();
    await openYear(tree);

    expect(tree.root.findAllByProps({ testID: 'year-caption' }).length).toBeGreaterThan(0);
    const normalHeight = tree.root.findByProps({ testID: 'year-media-current' }).props.style;

    const control = expandControlFor(tree, 'Grandma told me how she met Grandpa');
    await act(async () => { control.props.onPress(); });

    // The caption is gone while the memory is open.
    expect(tree.root.findAllByProps({ testID: 'year-caption' })).toHaveLength(0);

    // The photo area holds only this memory's own photo, and the wrap is shrunk.
    expect(galleryIds(tree)).toEqual(['mp1']);
    const smallStyle = tree.root.findByProps({ testID: 'year-media-current' }).props.style;
    expect(smallStyle).not.toEqual(normalHeight);
    expect(JSON.stringify(smallStyle)).toContain('120');
  });

  it('closing restores the caption and the normal-size, default-order photo area', async () => {
    const tree = await mount();
    await openYear(tree);

    const control = expandControlFor(tree, 'Grandma told me how she met Grandpa');
    await act(async () => { control.props.onPress(); });
    expect(tree.root.findAllByProps({ testID: 'year-caption' })).toHaveLength(0);

    const controlAgain = expandControlFor(tree, 'Grandma told me how she met Grandpa');
    await act(async () => { controlAgain.props.onPress(); });

    expect(tree.root.findAllByProps({ testID: 'year-caption' }).length).toBeGreaterThan(0);
    expect(galleryIds(tree)).toEqual(['mp1', 'tp1']);
    const restoredStyle = tree.root.findByProps({ testID: 'year-media-current' }).props.style;
    expect(JSON.stringify(restoredStyle)).not.toContain('120');
  });
});

describe('FR-018: the opened row is scrolled into view', () => {
  it('scrolls the highlights ScrollView to the row\'s own last-measured position', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});

    const tree = await mount();
    await openYear(tree);

    const wrapper = tree.root.findAll(
      (node) => node.props?.testID === 'moment-row-wrapper'
        && node.findAllByType(Text).some((t) => {
          const children = Array.isArray(t.props.children) ? t.props.children.flat(3) : [t.props.children];
          return children.some((c) => typeof c === 'string' && c.includes('Grandma told me how she met Grandpa'));
        }),
    )[0];

    await act(async () => {
      wrapper.props.onLayout({ nativeEvent: { layout: { x: 0, y: 212, width: 390, height: 64 } } });
    });

    const control = expandControlFor(tree, 'Grandma told me how she met Grandpa');
    await act(async () => { control.props.onPress(); });

    expect(scrollTo).toHaveBeenCalledWith({ y: 212 - 16, animated: true });
    scrollTo.mockRestore();
  });

  it('a row never measured is left where it is, rather than guessed at', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});

    const tree = await mount();
    await openYear(tree);

    const control = expandControlFor(tree, 'Grandma told me how she met Grandpa');
    await act(async () => { control.props.onPress(); });

    expect(scrollTo).not.toHaveBeenCalled();
    scrollTo.mockRestore();
  });
});

// -------------------------------------------------------------------------------------------
// 033 T014 fix round (code-review finding): every test above exercises FR-018/FR-019 only in
// the highlights list -- none of them ever call `showAll()` (tap "and N more memories") to
// switch to Show all at all, so Show all's own share of this task (the expand control
// `ShowAllList.js` forwards into each row, and the shrink/caption rule that applies there too,
// since `openEntryId` and `YearMedia` are both shared across the two lists) had never been
// exercised end to end. These switch to Show all the same way `TimelineScreen.years.test.js`
// already does (tapping "and N more memories" -> `highlight-list-show-all`), then expand a row
// there, through the real `ShowAllList.js` + `MomentRow.js` + `TimelineScreen.js` wiring.
// -------------------------------------------------------------------------------------------

/** `HIGHLIGHTS_YEAR` above has `moreCount: 0`, deliberately, so this file's own FR-008 tests'
 * `galleryIds` assertions stay exact -- `HighlightList.js` only renders "and N more memories"
 * (the one route into Show all) once `moreCount` is above zero, so these tests need their own
 * copy with it raised. */
const HIGHLIGHTS_YEAR_WITH_MORE = { ...HIGHLIGHTS_YEAR, moreCount: 1 };

/** Show all's own `view=all` read -- two memories, each with its own photo (never an empty
 * `media: []`) so a memory opened from this list still has something for `YearMedia` to shrink
 * around; an empty gallery would render `YearMedia`'s own empty state instead, with no
 * `year-media-current` to assert against at all. */
const ALL_YEAR = {
  moments: [
    {
      entryId: 'm1',
      date: '2019-01-03',
      text: 'Grandma told me how she met Grandpa',
      media: [{ id: 'mp1', url: 'https://cdn/mp1.jpg', kind: 'photo' }],
    },
    {
      entryId: 'm2',
      date: '2019-06-04',
      text: "Eid at Aunt Huda's",
      media: [{ id: 'ap2', url: 'https://cdn/ap2.jpg', kind: 'photo' }],
    },
  ],
  hiddenTrips: [],
};

/** Switches to Show all the one way a person can -- tapping "and N more memories"
 * (`highlight-list-show-all`), the same route `TimelineScreen.years.test.js`'s own
 * `openShowAll` already uses. */
async function openShowAll(tree, year = 2019) {
  await openYear(tree, year);
  const showAllBtn = tree.root.findByProps({ testID: 'highlight-list-show-all' });
  await act(async () => { showAllBtn.props.onPress(); });
  await flush();
}

describe('FR-018/FR-019 in Show all: the same expand control, shrink and shared single-open rule apply there too', () => {
  beforeEach(() => {
    getLifelineYear.mockImplementation((personId, year, options = {}) =>
      Promise.resolve(options?.view === 'all' ? ALL_YEAR : HIGHLIGHTS_YEAR_WITH_MORE));
    JournalApi.getEntry.mockImplementation((entryId) =>
      Promise.resolve(rawEntry({ id: entryId, location: { lat: 1, lng: 1, name: entryId === 'm1' ? 'Zarqa' : 'Amman' } })));
  });

  it('expanding a row in Show all opens MemoryPanel under it, same as the highlights list', async () => {
    const tree = await mount();
    await openShowAll(tree);
    expect(tree.root.findAllByProps({ testID: 'show-all-list' }).length).toBeGreaterThan(0);

    const control = expandControlFor(tree, "Eid at Aunt Huda's");
    await act(async () => {
      control.props.onPress();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(JournalApi.getEntry).toHaveBeenCalledWith('m2');
    expect(texts(tree).some((t) => t.includes('Amman'))).toBe(true);
    const controlAfter = expandControlFor(tree, "Eid at Aunt Huda's");
    expect(controlAfter.props.accessibilityState).toEqual({ expanded: true });
  });

  it('opening a second memory in Show all closes the first -- only one open at a time, the same shared openEntryId the highlights list uses', async () => {
    const tree = await mount();
    await openShowAll(tree);

    const first = expandControlFor(tree, 'Grandma told me how she met Grandpa');
    await act(async () => {
      first.props.onPress();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(texts(tree).some((t) => t.includes('Zarqa'))).toBe(true);

    const second = expandControlFor(tree, "Eid at Aunt Huda's");
    await act(async () => {
      second.props.onPress();
      await Promise.resolve();
      await Promise.resolve();
    });

    // The second memory's own panel is open, and the first's is gone -- only one at a time,
    // across both lists, because both read the very same `openEntryId`.
    expect(texts(tree).some((t) => t.includes('Amman'))).toBe(true);
    expect(texts(tree).some((t) => t.includes('Zarqa'))).toBe(false);

    const firstAfter = expandControlFor(tree, 'Grandma told me how she met Grandpa');
    const secondAfter = expandControlFor(tree, "Eid at Aunt Huda's");
    expect(firstAfter.props.accessibilityState).toEqual({ expanded: false });
    expect(secondAfter.props.accessibilityState).toEqual({ expanded: true });
  });

  it('while open in Show all, the photo area still shrinks to that memory\'s own photo (FR-019)', async () => {
    const tree = await mount();
    await openShowAll(tree);

    // The photo area, before anything is expanded, still shows the year's highlight photos --
    // `YearMedia` always reads from the highlights detail, never Show all's own moments, which
    // is this feature's own "the left page's own list always comes from the highlights detail".
    expect(galleryIds(tree)).toEqual(['mp1', 'tp1']);
    const normalStyle = tree.root.findByProps({ testID: 'year-media-current' }).props.style;

    const control = expandControlFor(tree, 'Grandma told me how she met Grandpa');
    await act(async () => {
      control.props.onPress();
      await Promise.resolve();
      await Promise.resolve();
    });

    // Once open, the photo area shrinks to *this* memory's own photo -- Show all's own `m1`,
    // not the highlight-order gallery above -- the same `focus.small` mechanism FR-019 wired
    // for the highlights list, and the same `YearMedia` instance either way (Task 11's "one
    // shared instance" container design).
    expect(galleryIds(tree)).toEqual(['mp1']);
    const smallStyle = tree.root.findByProps({ testID: 'year-media-current' }).props.style;
    expect(smallStyle).not.toEqual(normalStyle);
    expect(JSON.stringify(smallStyle)).toContain('120');
  });
});

// -------------------------------------------------------------------------------------------
// 033 T016: wiring "Open in Journal" (FR-021) and proving the Timeline keeps its place
// (FR-022). `onOpenInJournal` is already threaded from `MemoryPanel` through `MomentRow.js`
// (Task 14) into `HighlightList`/`ShowAllList` -- this task's own job is the handler at this
// screen's own level (`TimelineScreen.js`), per `contracts/journal-open.md`:
//
//   navigation.navigate('Journal', { openMemory: { entryId, returnTo: 'Timeline', requestedAt } })
//
// FR-022 ("the chosen person and line, the year, highlights or Show all, the open memory and
// the scroll positions MUST survive") is not this screen restoring anything on the way back --
// `AppNavigator.js`'s `MainTabs` is a plain `createBottomTabNavigator()` with no
// `unmountOnBlur` on any `Tab.Screen`, so the Timeline tab (and everything mounted under it,
// the ScrollView included) is never torn down by a tab switch at all, by this repo's own
// `withCaptureFab` doc comment ("an inline wrapper recreated on every render... would remount
// the tab and lose its state"). The test below proves the *handler* holds up its own end of
// that bargain: it is a pure navigation call that touches none of this screen's own state, so
// there is nothing for a tab switch to lose in the first place.
// -------------------------------------------------------------------------------------------

describe('FR-021: "Open in Journal" navigates to the Journal tab, asking it to open this exact memory', () => {
  it('calls navigation.navigate(\'Journal\', { openMemory: { entryId, returnTo: \'Timeline\', requestedAt } })', async () => {
    // The owner's own memory ('viewer-1' is this suite's mocked `useAuth` id) -- "Open in
    // Journal" (FR-021) only renders for the viewer's own memories.
    JournalApi.getEntry.mockResolvedValue(rawEntry({ userId: 'viewer-1' }));
    const navigate = jest.fn();
    const tree = await mount({ navigation: { navigate } });
    await openYear(tree);

    const control = expandControlFor(tree, 'Grandma told me how she met Grandpa');
    await act(async () => {
      control.props.onPress();
      await Promise.resolve();
      await Promise.resolve();
    });

    const openButton = tree.root.findByProps({ accessibilityLabel: TIMELINE_OPEN_IN_JOURNAL_TEXT });
    const before = Date.now();
    await act(async () => { openButton.props.onPress(); });
    const after = Date.now();

    expect(navigate).toHaveBeenCalledTimes(1);
    const [screen, params] = navigate.mock.calls[0];
    expect(screen).toBe('Journal');
    expect(params.openMemory.entryId).toBe('m1');
    expect(params.openMemory.returnTo).toBe('Timeline');
    expect(params.openMemory.requestedAt).toBeGreaterThanOrEqual(before);
    expect(params.openMemory.requestedAt).toBeLessThanOrEqual(after);
  });

  it('does the same from a row opened in Show all', async () => {
    getLifelineYear.mockImplementation((personId, year, options = {}) =>
      Promise.resolve(options?.view === 'all' ? ALL_YEAR : HIGHLIGHTS_YEAR_WITH_MORE));
    JournalApi.getEntry.mockResolvedValue(rawEntry({ id: 'm2', userId: 'viewer-1' }));
    const navigate = jest.fn();
    const tree = await mount({ navigation: { navigate } });
    await openShowAll(tree);

    const control = expandControlFor(tree, "Eid at Aunt Huda's");
    await act(async () => {
      control.props.onPress();
      await Promise.resolve();
      await Promise.resolve();
    });

    const openButton = tree.root.findByProps({ accessibilityLabel: TIMELINE_OPEN_IN_JOURNAL_TEXT });
    await act(async () => { openButton.props.onPress(); });

    expect(navigate).toHaveBeenCalledWith('Journal', {
      openMemory: expect.objectContaining({ entryId: 'm2', returnTo: 'Timeline' }),
    });
  });
});

describe('FR-022: tapping "Open in Journal" does not reset the Timeline\'s own state', () => {
  it('leaves the open year, the open memory and the photo area exactly as they were', async () => {
    JournalApi.getEntry.mockResolvedValue(rawEntry({ userId: 'viewer-1' }));
    const navigate = jest.fn();
    const tree = await mount({ navigation: { navigate } });
    await openYear(tree);

    const control = expandControlFor(tree, 'Grandma told me how she met Grandpa');
    await act(async () => {
      control.props.onPress();
      await Promise.resolve();
      await Promise.resolve();
    });

    const galleryBefore = galleryIds(tree);
    const captionCountBefore = tree.root.findAllByProps({ testID: 'year-caption' }).length;

    const openButton = tree.root.findByProps({ accessibilityLabel: TIMELINE_OPEN_IN_JOURNAL_TEXT });
    await act(async () => { openButton.props.onPress(); });

    // Nothing about this screen's own state moved -- `onOpenInJournal` is a pure navigation
    // call, so the year page, the open memory and the photo area are exactly as they were the
    // instant before. Combined with the Timeline tab never being unmounted by a tab switch
    // (see this block's own header), that is what makes FR-022's "survive going back and
    // visiting other screens" hold: there was never anything to lose.
    expect(galleryIds(tree)).toEqual(galleryBefore);
    expect(tree.root.findAllByProps({ testID: 'year-caption' }).length).toBe(captionCountBefore);
    const controlAfter = expandControlFor(tree, 'Grandma told me how she met Grandpa');
    expect(controlAfter.props.accessibilityState).toEqual({ expanded: true });
    expect(navigate).toHaveBeenCalledTimes(1);
  });
});

// -------------------------------------------------------------------------------------------
// Fix (review finding on T017): `onAfterWrite` is now wired at this screen's own level, to both
// `HighlightList` and `ShowAllList` (see TimelineScreen.js's own header, "Fix (review finding on
// T017)"). Before this fix, neither list was ever given a real function: a successful star/
// Hide/trip-Hide write left `MomentRow.js`'s own `markOverride` cleared back to `undefined`,
// which falls back to `moment.mark` -- the pre-write value, since nothing had refetched it -- so
// a star filled in on tap and then visibly emptied again on the very same screen. These tests
// prove the write now triggers a real `getLifelineYear` refetch, and that the row ends up
// showing the refetched (server) answer rather than reverting to the stale one.
//
// Each fixture's own moment carries `userId: 'viewer-1'` -- `MomentRow.js`'s own
// `showOwnControls` (this suite's mocked `isOwnMemory`) is what renders the star/Hide controls
// at all, and they render for none of this file's other fixtures above, which carry no
// `userId`/`authorId`.
// -------------------------------------------------------------------------------------------

const OWN_HIGHLIGHTS_YEAR = {
  ...HIGHLIGHTS_YEAR,
  highlights: [
    {
      ...HIGHLIGHTS_YEAR.highlights[0],
      moment: { ...HIGHLIGHTS_YEAR.highlights[0].moment, userId: 'viewer-1' },
    },
    HIGHLIGHTS_YEAR.highlights[1],
  ],
};

/** The same year, as the server would answer it once the star above has actually landed --
 * this is what the refetch `onAfterWrite` triggers is expected to bring back, never patched in
 * locally (see `useTimelineData.js`'s own header: "it never patches the cache locally"). */
const OWN_HIGHLIGHTS_YEAR_STARRED = {
  ...OWN_HIGHLIGHTS_YEAR,
  highlights: [
    {
      ...OWN_HIGHLIGHTS_YEAR.highlights[0],
      moment: { ...OWN_HIGHLIGHTS_YEAR.highlights[0].moment, mark: 'starred' },
    },
    OWN_HIGHLIGHTS_YEAR.highlights[1],
  ],
};

const OWN_ALL_YEAR = {
  moments: [
    { entryId: 'm1', date: '2019-01-03', text: 'Grandma told me how she met Grandpa', userId: 'viewer-1', media: [{ id: 'mp1', url: 'https://cdn/mp1.jpg', kind: 'photo' }] },
  ],
  hiddenTrips: [],
};

/** The same Show all answer, with `m1` now hidden -- what the refetch is expected to bring back
 * once Hide has actually landed server-side. */
const OWN_ALL_YEAR_HIDDEN = {
  ...OWN_ALL_YEAR,
  moments: [{ ...OWN_ALL_YEAR.moments[0], mark: 'hidden' }],
};

describe('Fix (review finding on T017): a successful write refetches the year instead of reverting to stale pre-write data', () => {
  it('a star in the highlights list drops and refetches the highlights view, and the row ends up showing the server\'s real (refetched) mark, not the stale pre-write one', async () => {
    getLifelineYear.mockReset();
    getLifelineYear
      .mockResolvedValueOnce(OWN_HIGHLIGHTS_YEAR) // the initial open
      .mockResolvedValueOnce(OWN_HIGHLIGHTS_YEAR_STARRED); // the refetch onAfterWrite must trigger
    setTimelineMark.mockResolvedValueOnce();

    const tree = await mount();
    await openYear(tree);

    const starBefore = tree.root.findByProps({ testID: 'moment-row-star' });
    expect(starBefore.findByType(Text).props.children).toBe('☆');

    await act(async () => { starBefore.props.onPress(); });
    await flush();
    await flush();

    expect(setTimelineMark).toHaveBeenCalledWith('m1', 'starred');
    // The refetch actually happened -- a second `getLifelineYear` call, not just the optimistic
    // local override `MomentRow.js` already applies on its own.
    expect(getLifelineYear).toHaveBeenCalledTimes(2);
    // And the row now reflects what that refetch returned (server state), never the reverted
    // pre-write value `setMarkOverride(undefined)` would fall back to with nothing refetching.
    const starAfter = tree.root.findByProps({ testID: 'moment-row-star' });
    expect(starAfter.findByType(Text).props.children).toBe('★');
  });

  it('a Hide in Show all drops and refetches both views, and the row ends up reflecting the refetched (hidden) state', async () => {
    let allCalls = 0;
    getLifelineYear.mockReset();
    getLifelineYear.mockImplementation((personId, year, options = {}) => {
      if (options?.view === 'all') {
        allCalls += 1;
        return Promise.resolve(allCalls === 1 ? OWN_ALL_YEAR : OWN_ALL_YEAR_HIDDEN);
      }
      return Promise.resolve({ ...HIGHLIGHTS_YEAR, moreCount: 1 });
    });
    setTimelineMark.mockResolvedValueOnce();

    const tree = await mount();
    await openShowAll(tree);

    const hideBefore = tree.root.findByProps({ testID: 'moment-row-hide' });
    await act(async () => { hideBefore.props.onPress(); });
    await flush();
    await flush();

    expect(setTimelineMark).toHaveBeenCalledWith('m1', 'hidden');
    // Both views were asked for a second time: Show all's own (`view=all`) and the highlights
    // view too -- a mark can show on either (see `useTimelineData.js`'s own `dropAndRefetchYear`
    // header), and `TimelineScreen.js` now calls both hooks' own `dropAndRefetchYear`, not just
    // the one backing the view currently on screen.
    expect(allCalls).toBe(2);
    // Show all now shows the refetched (hidden) badge for the owner -- the server's own answer
    // after the write, not a stale pre-write read with nothing to show it changed at all.
    expect(texts(tree)).toContain(TIMELINE_HIDDEN_FROM_HIGHLIGHTS_BADGE_TEXT);
  });

  // 036 T005 (research R7): the same star write also announces itself through
  // `timelineChanges.js`, so a Timeline cache elsewhere in the app (Same Year, Task 6) that has
  // no way to see this screen's own two `dropAndRefetchYear` calls still hears that something
  // changed. Spied, not mocked -- see this file's own import comment -- so the refetch behaviour
  // the two tests above already pin keeps exercising the real subscription end to end.
  it('a successful write also announces the change, once, through timelineChanges -- not only refetching this screen\'s own two caches', async () => {
    getLifelineYear.mockReset();
    getLifelineYear
      .mockResolvedValueOnce(OWN_HIGHLIGHTS_YEAR)
      .mockResolvedValueOnce(OWN_HIGHLIGHTS_YEAR_STARRED);
    setTimelineMark.mockResolvedValueOnce();
    const announceSpy = jest.spyOn(timelineChanges, 'announceTimelineChange');

    const tree = await mount();
    await openYear(tree);
    expect(announceSpy).not.toHaveBeenCalled(); // opening a year is a read, never a write

    const starBefore = tree.root.findByProps({ testID: 'moment-row-star' });
    await act(async () => { starBefore.props.onPress(); });
    await flush();
    await flush();

    expect(setTimelineMark).toHaveBeenCalledWith('m1', 'starred');
    expect(announceSpy).toHaveBeenCalledTimes(1);

    announceSpy.mockRestore();
  });
});

// -------------------------------------------------------------------------------------------
// Fix (final whole-branch review, C2/I1): `refreshAfterWrite` -> `dropAndRefetchYear` used to
// delete the cache slot synchronously, so the very next render read `status === 'loading'` --
// exactly the condition this screen gates the whole year body on being mounted at all. Tearing
// that subtree down and remounting it fresh once the refetch landed destroyed anything that
// lived only inside it: `HighlightList.js`'s own `dismissedByKey` Map (C2 -- "Not for me . Undo"
// never actually showed after a dismiss on a relative's Timeline), an open `MemoryPanel`, the
// highlights scroll position and Show all's list position (I1). `useTimelineData.js`'s own
// `useTimelineYear` now keeps the last-ready `yearData` on screen (`status` stays `'ready'`)
// while a write-triggered refetch is in flight; these two tests prove that end to end, through
// the real screen, rather than in `HighlightList.js`/`useTimelineData.js` isolation the way the
// per-task tests already did (and which never caught this, since neither simulated the actual
// unmount a real refetch triggers).
// -------------------------------------------------------------------------------------------

const RELATIVE_OVERVIEW = {
  person: { personId: 'dad-1', isSelf: false, name: 'Dad', birthYear: 1950 },
  years: [{ year: 2019, momentCount: 7, isBirthYear: false, previewMedia: [] }],
  lineage: [{ personId: 'dad-1', isSelf: false, name: 'Dad', avatar: null }],
};

/** `HIGHLIGHTS_YEAR` with its own trip highlight (`dismissKey: 'trip:2019-09-09'`) dropped
 * entirely -- what the refetch is expected to bring back once a dismiss has actually landed
 * server-side (`contracts/lifeline-trips-and-dismissal.md`: a dismissed trip always leaves the
 * fetched `highlights` outright, never kept under a different reason the way a memory can). */
const HIGHLIGHTS_YEAR_TRIP_DISMISSED = {
  ...HIGHLIGHTS_YEAR,
  highlights: [HIGHLIGHTS_YEAR.highlights[0]],
};

describe('Fix (final whole-branch review, C2): Undo survives a dismiss\'s own write-triggered refresh', () => {
  it('a mis-tap on a relative\'s Timeline is not irreversible: "Not for me . Undo" stays on screen through the refetch that drops the trip from `highlights` entirely', async () => {
    getLifeline.mockReset();
    getLifeline.mockResolvedValue(RELATIVE_OVERVIEW);
    dismissCandidate.mockResolvedValueOnce();

    getLifelineYear.mockReset();
    const refetch = deferred();
    let call = 0;
    getLifelineYear.mockImplementation(() => {
      call += 1;
      return call === 1 ? Promise.resolve(HIGHLIGHTS_YEAR) : refetch.promise;
    });

    const tree = await mount();
    await openYear(tree);

    const notForMe = tree.root.findByProps({ testID: 'trip-row-not-for-me' });
    await act(async () => { notForMe.props.onPress(); });
    await flush();

    expect(dismissCandidate).toHaveBeenCalledWith('trip:2019-09-09', 'dad-1');
    expect(getLifelineYear).toHaveBeenCalledTimes(2); // the refetch was actually triggered

    // Mid-flight: the refetch has not landed yet (`refetch` is still pending), but the subtree
    // must never have been torn down to the full-screen spinner for it -- that collapse, and
    // the remount once the refetch lands with the trip gone, is C2's own root cause.
    expect(tree.root.findAllByProps({ testID: 'year-loading' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'highlight-list' }).length).toBeGreaterThan(0);

    await act(async () => { refetch.resolve(HIGHLIGHTS_YEAR_TRIP_DISMISSED); await refetch.promise; });
    await flush();

    // The trip has left `highlights` entirely, yet "Not for me . Undo" is still offered --
    // `HighlightList.js`'s own second-layer `dismissedByKey` Map survived the refetch because
    // `HighlightList` itself was never unmounted (if it had been, a fresh mount's own
    // `useState(() => new Map())` would start empty, and this placeholder could not exist at all).
    expect(tree.root.findAllByProps({ testID: 'year-loading' })).toHaveLength(0);
    expect(tree.root.findByProps({ testID: 'highlight-list-dismissed-placeholder' })).toBeTruthy();
    expect(texts(tree)).toContain(TIMELINE_NOT_FOR_ME_TEXT);
    expect(texts(tree)).toContain(TIMELINE_UNDO_TEXT);

    // And it is a real Undo, not a decorative label: tapping it restores the trip.
    restoreCandidate.mockResolvedValueOnce();
    const undo = tree.root.findByProps({ testID: 'highlight-list-dismissed-undo' });
    await act(async () => { undo.props.onPress(); });
    await flush();

    expect(restoreCandidate).toHaveBeenCalledWith('trip:2019-09-09');
  });
});

describe('Fix (final whole-branch review, I1): a write-triggered refresh never unmounts the highlights subtree', () => {
  it('a star leaves the open memory panel mounted throughout -- no second fetch of the already-open memory, and no full-screen spinner in between', async () => {
    getLifelineYear.mockReset();
    const refetch = deferred();
    let call = 0;
    getLifelineYear.mockImplementation(() => {
      call += 1;
      return call === 1 ? Promise.resolve(OWN_HIGHLIGHTS_YEAR) : refetch.promise;
    });
    setTimelineMark.mockResolvedValueOnce();

    const tree = await mount();
    await openYear(tree);

    // Open the memory panel under m1's own row first -- the state I1 says a write-triggered
    // refresh must not lose.
    const control = expandControlFor(tree, 'Grandma told me how she met Grandpa');
    await act(async () => {
      control.props.onPress();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(JournalApi.getEntry).toHaveBeenCalledTimes(1);
    expect(texts(tree).some((t) => t.includes('Zarqa'))).toBe(true);

    // Star the same row -- triggers `setTimelineMark`, then `onAfterWrite` -> `refreshAfterWrite`
    // -> `dropAndRefetchYear`, the exact path that used to unmount everything below `YearMedia`.
    const star = tree.root.findByProps({ testID: 'moment-row-star' });
    await act(async () => { star.props.onPress(); });
    await flush();

    // Mid-flight (the refetch above is still pending): no full-screen spinner, and the panel
    // opened a moment ago is still exactly where it was -- the subtree was never torn down.
    expect(tree.root.findAllByProps({ testID: 'year-loading' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'highlight-list' }).length).toBeGreaterThan(0);
    expect(texts(tree).some((t) => t.includes('Zarqa'))).toBe(true);
    const controlMidFlight = expandControlFor(tree, 'Grandma told me how she met Grandpa');
    expect(controlMidFlight.props.accessibilityState).toEqual({ expanded: true });

    await act(async () => { refetch.resolve(OWN_HIGHLIGHTS_YEAR_STARRED); await refetch.promise; });
    await flush();

    // The refetch landed: the row shows the server's real (refetched) mark...
    const starAfter = tree.root.findByProps({ testID: 'moment-row-star' });
    expect(starAfter.findByType(Text).props.children).toBe('★');
    // ...and the memory panel is still the SAME mounted instance, proven the way this repo's own
    // `VideoThumbnail.lifecycle.test.js` already proves "no remount" for a different component:
    // by a side-effecting call that only a fresh mount would repeat. A `MemoryPanel` that had
    // unmounted and remounted with the same `entryId` would re-run its own fetch effect and call
    // `JournalApi.getEntry` a second time; it does not.
    expect(JournalApi.getEntry).toHaveBeenCalledTimes(1);
    expect(tree.root.findAllByProps({ testID: 'year-loading' })).toHaveLength(0);
  });
});
