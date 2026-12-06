/**
 * 041 T007 (FR-002, FR-003): Same age's own face row/chooser and list of ages.
 *
 * <p>
 * Mocks follow `TimelineScreen.sameYear.test.js`'s own set, for the reason its own header gives.
 * The fixture is `spec.md`'s own worked example -- Nadia (the reader, born 1992), her father Sami
 * (born 1963) and her grandfather Yusuf (born 1936) -- so that a reviewer can check a number
 * against the spec directly rather than trusting an invented one. All three have something at age
 * 30, in their own different year (2022 / 1993 / 1966, spec's own numbers); Nadia, Sami and Yusuf
 * also each have one age nobody else does (34, 27 and 24 respectively), so the list has to show
 * more than one row and more than one card shape (content, and a gap for someone chosen who has
 * nothing at that particular age).
 * </p>
 */

// T008: a profile birth *date*, born late in the year -- Nadia turns 30 on 20 Nov 2022, so a
// memory dated earlier that year (the January one the fixture below already carries) is exactly
// `data-model.md`'s own late-birthday edge case: it must still show at age 30, with 2022 beside
// it, because `yearForAge` is calendar-year arithmetic and never reads a birth *day*. The month
// (`1992-11-20`) parses to the same birth *year* (1992) the fixture's own `birthYear: 1992`
// already assumed, so every pre-existing assertion below is unaffected.
//
// 041 T015 (FR-014): `useAuth` is now a `jest.fn()`, not a fixed arrow function, so the reader's
// own notice tests further down can override what it returns (no profile at all, or one with no
// birth date) and restore this default afterwards -- every test above that section, and every one
// after it, gets this one unchanged.
//
// Fix round 2 (review, Important): `fetchProfile` is new here -- `TimelineScreen.js` now calls it
// once, proactively, whenever Same age is used and `_etag` is not yet set (so `readerProfileStatus`
// can actually resolve for a reader who never opens Profile; see that file's own comment). Every
// test below that goes to Same age at all now exercises that call, so every mocked `useAuth()`
// return value needs a callable `fetchProfile`, even one that does nothing -- this default's own
// `_etag`-less user would otherwise throw "fetchProfile is not a function" the moment any test
// below switches to Same age.
const DEFAULT_SAME_AGE_AUTH = {
  user: { id: 'viewer-1', name: 'Nadia', birthDate: '1992-11-20' },
  isAuthenticated: true,
  isLoading: false,
  fetchProfile: jest.fn(() => Promise.resolve({})),
};
jest.mock('../../context/AuthContext', () => ({
  __esModule: true,
  useAuth: jest.fn(),
}));
jest.mock('../../api/LifelineApi', () => ({
  getLifeline: jest.fn(),
  getLifelineChain: jest.fn(() => Promise.resolve(null)),
  getLifelineYear: jest.fn(() => Promise.resolve({ moments: [], hiddenTrips: [] })),
  setTimelineMark: jest.fn(() => Promise.resolve()),
  clearTimelineMark: jest.fn(() => Promise.resolve()),
  hideTrip: jest.fn(),
  unhideTrip: jest.fn(),
  dismissCandidate: jest.fn(() => Promise.resolve()),
  restoreCandidate: jest.fn(() => Promise.resolve()),
}));
jest.mock('../../api/JournalApi', () => ({
  JournalApi: { getEntry: jest.fn() },
}));
// 041 T009: real ownership, not a hard-coded `false` -- T007/T008 never expanded a memory or
// pressed a row's own star/Hide/"Not for me" (`isOwnMemory`'s only two callers,
// `MomentRow.js`/`MemoryPanel.js`), so a constant answer was invisible to every test written so
// far. T009's whole job is exercising exactly those controls through Same age's own wiring, which
// this constant would silently fail for every one of them -- so it is replaced with the same real
// rule `TimelineScreen.sameYear.test.js`/`SameYear.memory.test.js` already use: the fixture's own
// `authorId`/`userId` decides, matched against the signed-in reader (`viewer-1`).
jest.mock('../../components/journal/JournalEntryCard', () => ({
  __esModule: true,
  isOwnMemory: (entry, currentUserId) => (
    !!currentUserId && (entry?.userId === currentUserId || entry?.authorId === currentUserId)
  ),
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
import { Dimensions, FlatList, Modal, PanResponder, ScrollView, StyleSheet, Text } from 'react-native';

import { useAuth } from '../../context/AuthContext';
import {
  getLifeline, getLifelineChain, getLifelineYear, setTimelineMark, dismissCandidate,
  restoreCandidate,
} from '../../api/LifelineApi';
import { JournalApi } from '../../api/JournalApi';
import TimelineScreen from '../TimelineScreen';
// 041 T015 fix round 1: `ReaderNotice`'s own FAILED wording, confirmed directly (see that
// describe block's own header for why).
import { ReaderNotice } from '../../components/timeline/sameAge/SameAgeNotices';
import { SameAgeReaderState } from '../../components/timeline/sameAge/sameAgeModel';
// 041 T019 (FR-019): the large photo's own short-screen clamp -- confirmed, not forked. See the
// describe block below for why Same age needs no wiring of its own for this.
import {
  SAME_YEAR_LARGE_MAX_HEIGHT, SAME_YEAR_LARGE_MIN_HEIGHT, sameYearLargeHeight,
} from '../../components/timeline/sameYear/SameYearPhotos';
import { monthKey } from '../../utils/calendarModel';
import {
  TIMELINE_SAME_AGE_TAB_TEXT,
  TIMELINE_AT_LEAST_ONE_CHOSEN_TEXT,
  TIMELINE_FACE_CHOOSES_PERSON_HINT_TEXT,
  TIMELINE_OPEN_IN_JOURNAL_TEXT,
  // 041 T020 (FR-011's "a way back to **the whole age**"): Same age's own words for the way back
  // from a picked month, in place of Same year's own "See whole year" -- which named a year this
  // page does not have. `TIMELINE_SEE_WHOLE_YEAR_TEXT` is imported beside it so the two can be
  // told apart here, rather than one being asserted for the other.
  TIMELINE_SAME_AGE_SEE_WHOLE_TEXT,
  TIMELINE_SEE_WHOLE_YEAR_TEXT,
  TIMELINE_TRAVEL_TO_AN_AGE_TEXT,
  TIMELINE_TRAVEL_TO_A_YEAR_TEXT,
  // 041 T013 (FR-012, FR-015, SC-003): the rest of the honest-states wording.
  TIMELINE_SAME_AGE_NOTHING_YET_TEXT,
  TIMELINE_NOT_BORN_YET_TEXT,
  // 041 T016 (FR-012, FR-016): loading, beside "Couldn't load · Try again" (already imported
  // below as `TIMELINE_SAME_AGE_LOAD_ERROR_TEXT`, which this task's own tests reuse too).
  TIMELINE_SAME_AGE_LOADING_TEXT,
  // 041 T015 (FR-014): the reader's own "no birth year" notice.
  TIMELINE_SAME_AGE_NEEDS_BIRTH_YEAR_TEXT,
  TIMELINE_SAME_AGE_LOAD_ERROR_TEXT,
  TIMELINE_ADD_BIRTH_YEAR_TEXT,
  timelineSameAgeDiedAtText,
  timelineSameAgeNotYetText,
  timelineSameAgeNothingSavedAtText,
  timelineSameAgeMonthHeadingText,
  timelineSameAgeWholeOfAgeText,
  timelineShowAllChosenText,
  // 041 T014 (FR-013): the dropped-person notice.
  timelineSameAgeDroppedText,
  // Final review fix (Important, FR-007): a content row with no photos must still say so,
  // Same year's own note -- see the describe block that pins it, below.
  TIMELINE_SAME_YEAR_NO_PHOTOS_TEXT,
} from '../../components/timeline/timelineWording';

// 041 T012 (FR-009): the sideways swipe's own `PanResponder.create` is mocked to hand its
// configuration straight back as `panHandlers`, the same technique
// `sameYear/__tests__/SameYear.months.test.js` and `screens/__tests__/TimelineScreen.moving.test.js`
// use for the same reason -- the real handlers track a touch history this environment cannot
// fabricate, so the claim and release decisions are called directly with a synthetic gesture
// state. No test below this one reads a real touch, and nothing above it exercises a swipe at
// all, so this is safe for the whole file.
jest.spyOn(PanResponder, 'create').mockImplementation((config) => ({ panHandlers: config }));

// ---------------------------------------------------------------------------------------------
// The fixture: Nadia (reader), Sami (father), Yusuf (grandfather) -- `spec.md`'s own example.
// ---------------------------------------------------------------------------------------------

const NADIA = { personId: 'p1', isSelf: true, name: 'Nadia', avatar: null, birthYear: 1992 };
const SAMI = { personId: 'p2', isSelf: false, name: 'Sami', avatar: null, birthYear: 1963, relationship: 'father' };
const YUSUF = { personId: 'p4', isSelf: false, name: 'Yusuf', avatar: null, birthYear: 1936, relationship: 'grandfather' };

const PEOPLE = { p1: NADIA, p2: SAMI, p4: YUSUF };

/** `{ column: 0 => Nadia, 1 => Sami, 2 => Yusuf }`, shared-age-30 year plus one age only this
 * person has: Nadia also at 34 (2026), Sami also at 27 (1990), Yusuf also at 24 (1960). */
const ROWS_OF = {
  p1: [
    { year: 2022, momentCount: 3, previewMedia: [{ id: 'n-2022', thumbnailUrl: 'https://x.test/n30.jpg' }], milestones: [] },
    { year: 2026, momentCount: 1, previewMedia: [{ id: 'n-2026', thumbnailUrl: 'https://x.test/n34.jpg' }], milestones: [] },
  ],
  p2: [
    { year: 1993, momentCount: 5, previewMedia: [{ id: 's-1993', thumbnailUrl: 'https://x.test/s30.jpg' }], milestones: [] },
    { year: 1990, momentCount: 1, previewMedia: [{ id: 's-1990', thumbnailUrl: 'https://x.test/s27.jpg' }], milestones: [] },
  ],
  p4: [
    { year: 1966, momentCount: 1, previewMedia: [{ id: 'y-1966', thumbnailUrl: 'https://x.test/y30.jpg' }], milestones: [] },
    { year: 1960, momentCount: 1, previewMedia: [{ id: 'y-1960', thumbnailUrl: 'https://x.test/y24.jpg' }], milestones: [] },
  ],
};

function overviewFor(personId) {
  const key = personId ?? 'p1';
  const person = PEOPLE[key];
  return {
    person,
    years: ROWS_OF[key],
    // A relative's own lineage restarts at them, as the real endpoint answers it.
    lineage: personId === null ? [NADIA, SAMI, YUSUF] : [PEOPLE[key]],
  };
}

// ---------------------------------------------------------------------------------------------
// T008: each person's own real memory at age 30, in their own year -- what the opened age page
// itself reads (`GET .../year/{year}`), as distinct from the overview rows above (which only
// the list of ages reads). Each carries a photo and a real place with coordinates, so the large
// photo, the rows, the highlights list and the Photos | Map choice all have something to draw.
// ---------------------------------------------------------------------------------------------

const photoItem = (id) => ({
  id, url: `https://x.test/${id}.jpg`, thumbnailUrl: `https://x.test/${id}-t.jpg`, kind: 'photo',
});

/** Nadia's own age-30 memory is dated in January 2022 -- months before her own birthday (20
 * Nov) -- which is the late-birthday edge case itself (spec.md's Edge Cases): a memory before a
 * person's birthday in the year they turn N must still show at N, with that real year beside it. */
const AGE_30_MEMORY_OF = {
  p1: {
    entryId: 'e-n-2022',
    title: 'New Year breakfast',
    date: '2022-01-08',
    datePrecision: 'day',
    media: [photoItem('n-2022-a')],
    authorId: 'viewer-1',
    location: { name: 'Amman', lat: 31.95, lng: 35.93 },
  },
  p2: {
    entryId: 'e-s-1993',
    title: 'New Year call',
    date: '1993-01-13',
    datePrecision: 'day',
    media: [photoItem('s-1993-a')],
    location: { name: 'Zarqa', lat: 32.07, lng: 36.09 },
  },
  p4: {
    entryId: 'e-y-1966',
    title: 'New Year with the family',
    date: '1966-01-18',
    datePrecision: 'day',
    media: [photoItem('y-1966-a')],
    location: { name: 'Salt', lat: 32.04, lng: 35.73 },
  },
};

/** The calendar year each person's own age-30 memory above is dated in -- `spec.md`'s own worked
 * example (birth year + 30), used by the mock below to answer only the right `(person, year)`. */
const AGE_30_YEAR_OF = { p1: 2022, p2: 1993, p4: 1966 };

/** Routes `getLifelineYear` to each person's own age-30 memory, at their own year, and to nothing
 * for any other year -- so a column read at the wrong year (a bug this task's whole point is to
 * avoid) would show up as a missing memory rather than silently finding somebody else's. */
function withAge30Memories() {
  getLifelineYear.mockImplementation((personId, year, options = {}) => {
    const key = personId ?? 'p1';
    const memory = AGE_30_MEMORY_OF[key];
    if (!memory || year !== AGE_30_YEAR_OF[key]) {
      return Promise.resolve(
        options.view === 'all'
          ? { moments: [], hiddenTrips: [] }
          : { highlights: [], moreCount: 0, caption: null, gateway: [] },
      );
    }
    if (options.view === 'all') {
      return Promise.resolve({ moments: [memory], hiddenTrips: [] });
    }
    return Promise.resolve({
      highlights: [{ kind: 'moment', moment: memory, reason: null }],
      moreCount: 0,
      caption: null,
      gateway: [],
    });
  });
}

// ---------------------------------------------------------------------------------------------
// Helpers -- the same shapes `TimelineScreen.sameYear.test.js` already uses.
// ---------------------------------------------------------------------------------------------

const flush = () => act(async () => {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
});

// 041 T018 (FR-018): `addListener`/`emit` now actually track the 'focus' callback, the same
// shape `TimelineScreen.sameYear.test.js`'s own `fakeNavigation` already uses, so a test can fire
// the Timeline tab regaining focus (a "switching tabs away and back" round trip that never
// touches `tabMode` at all, unlike the internal Generations/Same year/Same age switch) the way
// React Navigation does. Purely additive: every existing call site here only ever called
// `navigate`/`addListener` themselves, never `emit`, so nothing above this line is affected.
function fakeNavigation() {
  const listeners = { focus: [] };
  return {
    navigate: jest.fn(),
    addListener: jest.fn((event, callback) => {
      (listeners[event] = listeners[event] || []).push(callback);
      return () => {
        listeners[event] = listeners[event].filter((one) => one !== callback);
      };
    }),
    emit: async (event) => {
      await act(async () => {
        (listeners[event] || []).forEach((callback) => callback());
      });
      await flush();
      await flush();
    },
  };
}

const mounted = [];
function keep(tree) {
  mounted.push(tree);
  return tree;
}

async function mount(navigation = fakeNavigation()) {
  let tree;
  await act(async () => {
    tree = create(<TimelineScreen navigation={navigation} />);
  });
  await flush();
  await flush();
  return keep(tree);
}

afterEach(() => {
  act(() => {
    mounted.forEach((tree) => tree.unmount());
  });
  mounted.length = 0;
});

const nodeFor = (root, testID) => root.findAllByProps({ testID })[0] || null;
const has = (root, testID) => root.findAllByProps({ testID }).length > 0;

const generations = (tree) => nodeFor(tree.root, 'timeline-generations-pane');
const sameAge = (tree) => nodeFor(tree.root, 'timeline-same-age-pane');
// 041 T018 (FR-018): Same year's own pane, scoped the same way `sameAge`/`generations` already
// are -- needed once a test presses a `people-rail-face-*`/`timeline-mode-*` control that exists
// once per pane: pressing it unscoped against `tree.root` would find more than one match once
// both Same year and Same age have been mounted, and `press`'s own `findByProps` (not
// `findAllByProps`) throws on exactly that.
const sameYear = (tree) => nodeFor(tree.root, 'timeline-same-year-pane');

async function press(root, testID) {
  await act(async () => {
    root.findByProps({ testID }).props.onPress();
  });
  await flush();
  await flush();
}

function textsIn(node) {
  return node.findAllByType(Text).map((found) => {
    const children = Array.isArray(found.props.children)
      ? found.props.children.flat(3)
      : [found.props.children];
    return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
  });
}

const shows = (node, pattern) => textsIn(node).some((text) => pattern.test(text));

function hidden(node) {
  const style = node.props.style;
  const flat = (Array.isArray(style) ? style : [style]).filter(Boolean);
  return flat.some((one) => one && one.display === 'none');
}

/** A style prop flattened to one object, whether it is one style, an array or a nested array --
 * `PeopleRail.test.js`'s own helper, for the same reason: checking a face's own opacity directly
 * (041 T014 fix round 1) rather than inferring "faded" from the tick alone. */
function flatStyle(node) {
  const flatten = (style) => {
    if (Array.isArray(style)) return style.reduce((acc, one) => ({ ...acc, ...flatten(one) }), {});
    return style || {};
  };
  return flatten(node.props.style);
}

/** Same age's own list of ages, as row numbers, newest/highest first. */
function sameAgeRows(root) {
  return root
    .findAll((n) => typeof n.type === 'string' && /^same-age-row-\d+$/.test(n.props?.testID || ''))
    .map((n) => Number(n.props.testID.replace('same-age-row-', '')));
}

function chosenColumns(root) {
  const columns = [];
  for (let column = 0; column < 3; column += 1) {
    if (has(root, `people-rail-tick-${column}`)) columns.push(column);
  }
  return columns;
}

async function goToSameAge(tree) {
  await press(tree.root, 'timeline-mode-same-age');
}

async function goToGenerations(tree) {
  await press(tree.root, 'timeline-mode-generations');
}

// 041 T018 (FR-018): the third leg of the switch, needed for the Same year/Same age independence
// tests below -- `timeline-mode-same-year` is drawn once, above both panes, same as the other two
// mode buttons, so pressing it unscoped against `tree.root` is safe.
async function goToSameYear(tree) {
  await press(tree.root, 'timeline-mode-same-year');
}

// ---------------------------------------------------------------------------------------------
// T017 (`contracts/kept-place.md`): the two scroll offsets -- the same helpers and the same
// `FlatList.prototype.scrollToOffset` spy technique `TimelineScreen.sameYear.test.js` already
// uses, for the reason that file's own comment gives: `react-test-renderer` never fires a native
// `onScroll`/`onContentSizeChange` itself, so these are simulated directly.
// ---------------------------------------------------------------------------------------------

/** Simulates a native list reporting a scroll offset. */
function reportScroll(node, y) {
  act(() => {
    node.props.onScroll({ nativeEvent: { contentOffset: { x: 0, y } } });
  });
}

/** Simulates a native list reporting its content size. */
function reportContentSize(node) {
  act(() => {
    node.props.onContentSizeChange?.(390, 1200);
  });
}

/** Same age's own list of ages: the `FlatList` `SameAgeAges.js` now forwards a ref to. */
const sameAgeAgesList = (root) => nodeFor(root, 'same-age-ages');

/** Same age's own age page: the `ScrollView` the highlights list scrolls in. */
const sameAgeYearScroll = (root) => nodeFor(root, 'same-age-year-scroll');

/** 041 T012: Same age, opened on age 30 with every person's own age-30 memory
 * (`withAge30Memories`, T008's own fixture) -- the shared starting point for the stepping,
 * swipe and month-picking tests below, the same shape the T011 describe block's own
 * (block-scoped) `openSameAgeAt30` already uses for the calendar. */
async function openAge30Page() {
  withAge30Memories();
  const tree = await mount();
  await goToSameAge(tree);
  await flush();
  const pane = sameAge(tree);
  await press(pane, 'same-age-row-30');
  await flush();
  return pane;
}

// ---------------------------------------------------------------------------------------------
// T009: helpers for controls whose own testID is not unique across three people's rows at
// once -- the same shapes `TimelineScreen.sameYear.test.js` and `SameYear.memory.test.js` already
// use for exactly this reason.
// ---------------------------------------------------------------------------------------------

/** Every memory row on the page, as its own wrapper node. */
function memoryRowWrappers(root) {
  return root.findAll((n) => n.props?.testID === 'moment-row-wrapper', { deep: false });
}

/** The one memory row whose own words carry this title. */
function rowForTitle(root, title) {
  return memoryRowWrappers(root).find((wrapper) => textsIn(wrapper).some((t) => t.includes(title)));
}

/** A pressable control inside one row's own wrapper, by its testID. */
function controlIn(wrapper, testID) {
  if (!wrapper) return undefined;
  return wrapper.findAll(
    (n) => n.props?.testID === testID && typeof n.props?.onPress === 'function',
    { deep: false },
  )[0];
}

async function pressFound(found) {
  if (!found) throw new Error('no such control');
  await act(async () => { await found.props.onPress(); });
  await flush();
  await flush();
}

/** Every node under `root` with exactly this `testID`, without descending further into a match's
 * own subtree -- `{ deep: false }` is what stops a composite component and the host element it
 * renders (both carrying the same forwarded `testID`) from being counted twice, the same reason
 * `SameYear.memory.test.js`'s own `panels()`/`node()` helpers use it. Plain `findAllByProps` does
 * not take that option, which is why this exists rather than calling it directly. */
function findAllTestID(root, testID) {
  return root.findAll((n) => n.props?.testID === testID, { deep: false });
}

beforeEach(() => {
  getLifeline.mockReset();
  getLifeline.mockImplementation((personId) => Promise.resolve(overviewFor(personId ?? null)));
  getLifelineChain.mockReset();
  getLifelineChain.mockResolvedValue(null); // not deployed: both sides degrade to the lineage
  // 041 T015: the default every test above and below the reader-notice section relies on --
  // reset here so a test that overrides it (`useAuth.mockReturnValue(...)`) can never leak into
  // the next one, whatever order they run in.
  useAuth.mockReturnValue(DEFAULT_SAME_AGE_AUTH);
});

// ---------------------------------------------------------------------------------------------
// FR-001: Same age is reachable from the switch, and switching to it shows its own content.
// ---------------------------------------------------------------------------------------------

describe('041 T007 (FR-001/FR-002/FR-003): switching to Same age', () => {
  it('shows the list of ages, not Generations or Same year', async () => {
    const tree = await mount();
    await goToSameAge(tree);

    expect(hidden(generations(tree))).toBe(true);
    const pane = sameAge(tree);
    expect(pane).not.toBeNull();
    expect(hidden(pane)).toBe(false);

    await flush();
    expect(has(pane, 'same-age-ages')).toBe(true);
    expect(shows(pane, new RegExp(`^${TIMELINE_TRAVEL_TO_AN_AGE_TEXT}$`))).toBe(true);
    // Not Same year's own heading, and not Same year's list at all.
    expect(shows(pane, new RegExp(`^${TIMELINE_TRAVEL_TO_A_YEAR_TEXT}$`))).toBe(false);
    expect(has(tree.root, 'timeline-same-year-pane')).toBe(false); // never mounted
  });

  it('reads Same age\'s own overviews only once it is chosen, same as Same year', async () => {
    const tree = await mount();
    getLifeline.mockClear();
    expect(has(tree.root, 'timeline-same-age-pane')).toBe(false);

    await goToSameAge(tree);
    await flush();

    // One read per column that holds a person -- the reader, the father, the grandfather.
    expect(getLifeline.mock.calls.map(([id]) => id ?? 'me').sort()).toEqual(['me', 'p2', 'p4'].sort());
  });
});

// ---------------------------------------------------------------------------------------------
// FR-002: the face row, exactly as Same year's.
// ---------------------------------------------------------------------------------------------

describe('041 T007 (FR-002): the face row and father/mother switch', () => {
  it('offers the same father/mother switch Same year does', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    expect(has(pane, 'people-rail')).toBe(true);
    expect(has(pane, 'people-rail-father-0')).toBe(true);
    expect(has(pane, 'people-rail-mother-0')).toBe(true);
  });

  it('tells a screen reader that a tap chooses, not that it opens years', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();

    expect(sameAge(tree).findByProps({ testID: 'people-rail-face-p2' }).props.accessibilityHint)
      .toBe(TIMELINE_FACE_CHOOSES_PERSON_HINT_TEXT);
  });

  it('lets any one, two or all three be chosen, and the list of ages follows', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    // All three chosen at first (FR-003): ages 34 (Nadia only), 30 (everyone), 27 (Sami only),
    // 24 (Yusuf only).
    expect(sameAgeRows(pane)).toEqual([34, 30, 27, 24]);

    // Leave Yusuf out: his own exclusive age (24) drops off the list entirely (FR-004's analogue
    // for Same age -- an age nobody shown has anything in is not listed).
    await press(pane, 'people-rail-face-p4');
    expect(chosenColumns(pane)).toEqual([0, 1]);
    expect(sameAgeRows(pane)).toEqual([34, 30, 27]);

    // And tapping again brings him back.
    await press(pane, 'people-rail-face-p4');
    expect(sameAgeRows(pane)).toEqual([34, 30, 27, 24]);
  });

  it('keeps the last chosen person chosen, with the same note Same year uses', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    expect(has(pane, 'people-rail-note')).toBe(false);

    await press(pane, 'people-rail-face-p4');
    await press(pane, 'people-rail-face-p2');

    expect(chosenColumns(pane)).toEqual([0]);
    expect(textsIn(pane.findByProps({ testID: 'people-rail-note' })))
      .toEqual([TIMELINE_AT_LEAST_ONE_CHOSEN_TEXT]);

    // The refused tap: the last chosen person stays chosen.
    await press(pane, 'people-rail-face-p1');
    expect(chosenColumns(pane)).toEqual([0]);
    expect(sameAgeRows(pane)).toEqual([34, 30]); // Nadia's own two ages only
  });
});

// ---------------------------------------------------------------------------------------------
// FR-003: one row per age, a card per chosen person with a picture, a count and their own year.
// ---------------------------------------------------------------------------------------------

describe('041 T007 (FR-003): the list of ages\' own cards', () => {
  it('shows each chosen person\'s own real year on their card at a shared age', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    const row30 = pane.findByProps({ testID: 'same-age-row-30' });
    // Spec's own worked example: age 30 is 2022 for Nadia, 1993 for Sami, 1966 for Yusuf.
    expect(shows(row30, /^2022$/)).toBe(true);
    expect(shows(row30, /^1993$/)).toBe(true);
    expect(shows(row30, /^1966$/)).toBe(true);

    expect(has(row30, 'same-age-30-count-0')).toBe(true);
    expect(textsIn(row30.findByProps({ testID: 'same-age-30-count-0' }))).toEqual(['3']);
    expect(textsIn(row30.findByProps({ testID: 'same-age-30-count-1' }))).toEqual(['5']);
    expect(textsIn(row30.findByProps({ testID: 'same-age-30-count-2' }))).toEqual(['1']);
  });

  it('draws a card, not an empty slot, for a chosen person with nothing at that particular age', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    // Age 34 is Nadia's own exclusive age; Sami and Yusuf are still chosen, so their slots are
    // drawn (a gap card, with their own year on it), never left empty the way an unchosen
    // person's slot would be.
    const row34 = pane.findByProps({ testID: 'same-age-row-34' });
    expect(has(row34, 'same-age-34-slot-0')).toBe(true);
    expect(has(row34, 'same-age-34-slot-1')).toBe(true);
    expect(has(row34, 'same-age-34-slot-2')).toBe(true);
    expect(has(row34, 'same-age-34-picture-0')).toBe(true); // Nadia's own content
    expect(has(row34, 'same-age-34-picture-1')).toBe(false); // Sami: a gap, no picture
    // Sami's own year for 34 (1963 + 34) is still on the card.
    expect(shows(row34, /^1997$/)).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------
// FR-003: tapping the age, and tapping one card.
// ---------------------------------------------------------------------------------------------

describe('041 T007/T008 (FR-003): tapping an age, and tapping one person\'s card', () => {
  // T008 replaced the minimal placeholder age-open view with the real page, built from 036's own
  // `SameYearHeader`/`SameYearPhotos`/`SameYearList` -- so the back control and the heading are
  // now those components' own testIDs (`same-year-header-back`/`same-year-header-year`), not the
  // placeholder's `same-age-back`/`same-age-heading`. `same-age-show-everyone` is this file's own
  // wrapper, carried over unchanged.
  //
  // `toContain`, not `toEqual`: since T011 wired the calendar (FR-010), the age carries a chevron
  // of its own beside the number -- `SameYearHeader.js` draws it exactly when the year (here, the
  // age) is tappable -- the same reason `TimelineScreen.sameYear.test.js`'s own equivalent
  // assertion already reads `toContain` rather than `toEqual`.
  it('opens the chosen people when the age itself is tapped', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    await press(pane, 'same-age-row-30');
    await flush();

    expect(has(pane, 'same-year-header-year')).toBe(true);
    expect(textsIn(pane.findByProps({ testID: 'same-year-header-year' }))).toContain('Age 30');
    // The brand/switch are hidden over an open age -- the same rule Same year's year page keeps.
    expect(has(tree.root, 'timeline-mode-switch')).toBe(false);
    // All three chosen people's own years are still on screen (the line of years, FR-005).
    const yearsLine = pane.findByProps({ testID: 'same-year-header-years-line' });
    expect(shows(yearsLine, /You 2022/)).toBe(true);
    expect(shows(yearsLine, /Sami 1993/)).toBe(true);
    expect(shows(yearsLine, /Yusuf 1966/)).toBe(true);
    // Nobody has been narrowed to, so there is no "Show all three" to offer.
    expect(has(pane, 'same-age-show-everyone')).toBe(false);

    // The way back.
    await press(pane, 'same-year-header-back');
    expect(has(pane, 'same-age-ages')).toBe(true);
    expect(has(tree.root, 'timeline-mode-switch')).toBe(true);
  });

  it('opens that age showing only the tapped card\'s person, with the others\' rows dimmed, not gone (FR-017)', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    // Sami's own card at age 30 -- column 1.
    await press(pane, 'same-age-30-tap-1');
    await flush();

    expect(textsIn(pane.findByProps({ testID: 'same-year-header-year' }))).toContain('Age 30');
    // The header's own line of years narrows to the one person shown, exactly as the large photo
    // and the highlights list do.
    let yearsLine = pane.findByProps({ testID: 'same-year-header-years-line' });
    expect(shows(yearsLine, /Sami 1993/)).toBe(true);
    expect(shows(yearsLine, /You 2022/)).toBe(false);
    expect(shows(yearsLine, /Yusuf 1966/)).toBe(false);
    // But the photo *rows* are Same year's own FR-017: every chosen person's row is still drawn,
    // dimmed rather than removed -- so Nadia's and Yusuf's own rows (and years) are still there.
    expect(has(pane, 'same-year-photos-row-0')).toBe(true);
    expect(has(pane, 'same-year-photos-row-1')).toBe(true);
    expect(has(pane, 'same-year-photos-row-2')).toBe(true);
    expect(shows(pane, /2022/)).toBe(true);
    expect(shows(pane, /1966/)).toBe(true);

    // FR-006's own "way back to everyone chosen", carried over.
    expect(has(pane, 'same-age-show-everyone')).toBe(true);
    expect(textsIn(pane.findByProps({ testID: 'same-age-show-everyone' })))
      .toEqual([timelineShowAllChosenText(3)]);

    await press(pane, 'same-age-show-everyone');
    yearsLine = pane.findByProps({ testID: 'same-year-header-years-line' });
    expect(shows(yearsLine, /You 2022/)).toBe(true);
    expect(shows(yearsLine, /Yusuf 1966/)).toBe(true);
  });

  it('tapping a card from the list goes straight to that one person, not the whole age first', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    await press(pane, 'same-age-30-tap-2'); // Yusuf's own card
    await flush();

    expect(textsIn(pane.findByProps({ testID: 'same-year-header-year' }))).toContain('Age 30');
    const yearsLine = pane.findByProps({ testID: 'same-year-header-years-line' });
    expect(shows(yearsLine, /Yusuf 1966/)).toBe(true);
    expect(shows(yearsLine, /You 2022/)).toBe(false);
    expect(shows(yearsLine, /Sami 1993/)).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// T008 (FR-004-FR-007, SC-001, SC-005): the opened age's own real page, built from 036's parts.
// ---------------------------------------------------------------------------------------------

describe('041 T008: the age page itself', () => {
  beforeEach(() => {
    withAge30Memories();
  });

  it('labels the large photo with its owner, age and year (FR-005)', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    await press(pane, 'same-age-row-30');
    await flush();

    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-owner' })))
      .toContain('You · Nadia · 30 · 2022');
  });

  it('reads each row as "age · year", with the real count beside it (FR-005)', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    await press(pane, 'same-age-row-30');
    await flush();

    expect(shows(pane.findByProps({ testID: 'same-year-photos-row-0' }), /^30 · 2022 · 1 memory$/)).toBe(true);
    expect(shows(pane.findByProps({ testID: 'same-year-photos-row-1' }), /^30 · 1993 · 1 memory$/)).toBe(true);
    expect(shows(pane.findByProps({ testID: 'same-year-photos-row-2' }), /^30 · 1966 · 1 memory$/)).toBe(true);
  });

  it('offers Photos | Map, each map place carrying its own owner\'s year (FR-005, FR-007)', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    await press(pane, 'same-age-row-30');
    await flush();

    expect(has(pane, 'same-year-photos-tabs')).toBe(true);
    await press(pane, 'same-year-photos-tab-map');

    expect(has(pane, 'same-year-map')).toBe(true);
    // Each of the three places carries its own owner's own year beside it -- not one shared year.
    expect(shows(pane.findByProps({ testID: 'same-year-map' }), /^2022$/)).toBe(true);
    expect(shows(pane.findByProps({ testID: 'same-year-map' }), /^1993$/)).toBe(true);
    expect(shows(pane.findByProps({ testID: 'same-year-map' }), /^1966$/)).toBe(true);
  });

  it('lists each person\'s own January memory, each with its own real date (FR-006, FR-007)', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    await press(pane, 'same-age-row-30');
    await flush();

    const list = pane.findByProps({ testID: 'same-year-list' });
    expect(shows(list, /New Year breakfast/)).toBe(true);
    expect(shows(list, /8 Jan 2022/)).toBe(true);
    expect(shows(list, /New Year call/)).toBe(true);
    expect(shows(list, /13 Jan 1993/)).toBe(true);
    expect(shows(list, /New Year with the family/)).toBe(true);
    expect(shows(list, /18 Jan 1966/)).toBe(true);
  });

  // spec.md's Edge Cases: "A person born late in the year: a memory before their birthday in the
  // year they turn N shows at N; the real year beside the age makes this plain." Nadia's own
  // profile birth date is 20 Nov 1992 (mocked `useAuth` above); her age-30 memory is dated 8 Jan
  // 2022, nine months *before* that birthday in the year she turns 30. `yearForAge` is calendar-
  // year arithmetic and never reads a birth day, so this already shows correctly by construction
  // -- this test is what pins that it actually does.
  it('shows a memory dated before a birthday in the year someone turns N, at N, with that real year (FR-006 edge case)', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    await press(pane, 'same-age-row-30');
    await flush();

    const list = pane.findByProps({ testID: 'same-year-list' });
    expect(shows(list, /New Year breakfast/)).toBe(true);
    expect(shows(list, /8 Jan 2022/)).toBe(true);
    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-owner' })))
      .toContain('You · Nadia · 30 · 2022');
  });

  // SC-005: "In a check with three people born in different years, every memory shown at an age
  // belongs to that person's year for it, and none is missing."
  it('shows all three people\'s own memories at age 30, each in their own year, none missing (SC-005)', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    await press(pane, 'same-age-row-30');
    await flush();

    const list = pane.findByProps({ testID: 'same-year-list' });
    // Each memory's own date carries its own person's own year -- 2022, 1993 and 1966 -- never
    // the wrong one and never missing.
    expect(shows(list, /8 Jan 2022/)).toBe(true);
    expect(shows(list, /13 Jan 1993/)).toBe(true);
    expect(shows(list, /18 Jan 1966/)).toBe(true);
    // Confirmed with the reads themselves: each person was read at their own year, and never at
    // the wrong one.
    const calls = getLifelineYear.mock.calls.map(([id, year]) => `${id ?? 'me'}:${year}`);
    calls.forEach((call) => expect(call).toMatch(/^(me:2022|p2:1993|p4:1966)$/));
    expect(calls).toContain('me:2022');
    expect(calls).toContain('p2:1993');
    expect(calls).toContain('p4:1966');
  });

  it('words a count line with that person\'s own year (FR-007)', async () => {
    const tree = await mount();

    // Sami has a second, un-highlighted memory in March of his own age-30 year (1993) -- which
    // `listGroups` draws as a count line, not a row of its own.
    const samiExtra = {
      entryId: 'e-s-1993-extra',
      title: 'Birthday lunch',
      date: '1993-03-02',
      datePrecision: 'day',
      media: [],
      location: { name: 'Zarqa' },
    };
    getLifelineYear.mockImplementation((personId, year, options = {}) => {
      const key = personId ?? 'p1';
      const memory = AGE_30_MEMORY_OF[key];
      if (!memory || year !== AGE_30_YEAR_OF[key]) {
        return Promise.resolve(
          options.view === 'all'
            ? { moments: [], hiddenTrips: [] }
            : { highlights: [], moreCount: 0, caption: null, gateway: [] },
        );
      }
      if (options.view === 'all') {
        return Promise.resolve({
          moments: key === 'p2' ? [memory, samiExtra] : [memory],
          hiddenTrips: [],
        });
      }
      return Promise.resolve({
        highlights: [{ kind: 'moment', moment: memory, reason: null }],
        moreCount: 0,
        caption: null,
        gateway: [],
      });
    });

    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    await press(pane, 'same-age-row-30');
    await flush();

    const list = pane.findByProps({ testID: 'same-year-list' });
    // Never a bare "Sami: 1 memory →" with no period at all -- his own year (1993) is on it.
    expect(shows(list, /Sami: 1 memory · March 1993 →/)).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------
// T011 (FR-010, SC-002): tapping "Age N ▾" opens the Journal's calendar sheet in its own age
// form (`SameYearCalendar.js`'s `ageForm` mode, wired through at last -- T008 left it deliberately
// unwired, this file's own header explains why). Picking a tile is SC-002's second tap: "a reader
// can reach any age with something in at most two taps from any age page -- the age, then a
// tile."
// ---------------------------------------------------------------------------------------------

describe('041 T011 (FR-010, SC-002): the age opens the calendar', () => {
  beforeEach(() => {
    withAge30Memories();
  });

  async function openSameAgeAt30() {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    await press(pane, 'same-age-row-30');
    await flush();
    return pane;
  }

  const monthTileId = (age, month) => `calendar-month-tile-${monthKey(age, month)}`;
  const ageTileId = (age) => `calendar-year-tile-${age}`;

  it('is not tappable, and the sheet is absent, before this task\'s own wiring', async () => {
    // A guard against the reader-facing claim this whole task makes: there must be a real route
    // to the sheet, not merely a chevron drawn beside the number.
    const pane = await openSameAgeAt30();
    expect(has(pane, 'calendar-sheet')).toBe(false);
  });

  it('opens Month and Age (never Date), on the Month view of the open age, with its own year line', async () => {
    const pane = await openSameAgeAt30();

    await press(pane, 'same-year-header-year');

    expect(has(pane, 'calendar-sheet')).toBe(true);
    expect(has(pane, 'calendar-view-month')).toBe(true);
    expect(has(pane, 'calendar-view-year')).toBe(true); // "Age", under the hood the same tab key
    expect(has(pane, 'calendar-view-date')).toBe(false);

    // Month view opens straight away (`startView`), heading "Age 30" -- never a bare year number.
    expect(textsIn(pane.findByProps({ testID: 'calendar-age-header' }))).toContain('Age 30');

    // FR-010's own "each person's year under the age" line, for whichever age the sheet itself is
    // showing -- the same words `same-year-header-years-line` already carries on the page beneath.
    const yearLine = pane.findByProps({ testID: 'calendar-age-year-line' });
    expect(shows(yearLine, /You 2022/)).toBe(true);
    expect(shows(yearLine, /Sami 1993/)).toBe(true);
    expect(shows(yearLine, /Yusuf 1966/)).toBe(true);
  });

  it('offers "The whole of age 30", worded by the same function the page footer uses', async () => {
    const pane = await openSameAgeAt30();
    await press(pane, 'same-year-header-year');

    expect(has(pane, 'calendar-age-whole')).toBe(true);
    expect(textsIn(pane.findByProps({ testID: 'calendar-age-whole' })))
      .toEqual([timelineSameAgeWholeOfAgeText(30)]);
  });

  it('picks a month tile, navigates there, and closes the sheet (SC-002\'s second tap)', async () => {
    const pane = await openSameAgeAt30();
    await press(pane, 'same-year-header-year');

    // Every person's real age-30 memory is dated in January -- a month with something, never
    // faded, under 041 T005's own permissive counting (no 035 `monthCounts` in this fixture).
    await press(pane, monthTileId(30, 1));

    // `CalendarSheetBody`'s own contract: a pick closes nothing itself, so this page's own
    // handler is what took the sheet down.
    expect(has(pane, 'calendar-sheet')).toBe(false);
    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-period' })))
      .toEqual(['January · Age 30']);
  });

  it('picks an age tile from the Age view, navigating straight to that age whole', async () => {
    const pane = await openSameAgeAt30();
    await press(pane, 'same-year-header-year');
    await press(pane, 'calendar-view-year'); // the "Age" tab -- ages 24-35 (windowStartFor(30))

    // Age 34 is Nadia's own exclusive age (FR-003's own fixture) -- something, never faded.
    await press(pane, ageTileId(34));

    expect(has(pane, 'calendar-sheet')).toBe(false);
    expect(textsIn(pane.findByProps({ testID: 'same-year-header-year' }))).toContain('Age 34');
  });

  it('picks the open age again from the Age view as the whole of it, not a re-open (mirrors Same year\'s own rule)', async () => {
    const pane = await openSameAgeAt30();
    await press(pane, 'same-year-header-year');
    await press(pane, monthTileId(30, 1)); // pick January first, closing the sheet
    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-period' })))
      .toEqual(['January · Age 30']);

    // Reopen, and pick 30 itself from the Age view -- `openYear(30)` alone would keep January
    // (`useSameYearPlace.openedYear`'s own rule for the year already open), which is exactly why
    // `SameYearCalendar.js` routes the open age picked again through `onSeeWholeAge` instead.
    await press(pane, 'same-year-header-year');
    await press(pane, 'calendar-view-year');
    await press(pane, ageTileId(30));

    expect(has(pane, 'calendar-sheet')).toBe(false);
    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-period' })))
      .toEqual([timelineSameAgeWholeOfAgeText(30)]);
  });

  it('closes with nothing picked from the ✕, leaving the age exactly as it was', async () => {
    const pane = await openSameAgeAt30();
    await press(pane, 'same-year-header-year');

    await press(pane, 'calendar-sheet-close');

    expect(has(pane, 'calendar-sheet')).toBe(false);
    expect(textsIn(pane.findByProps({ testID: 'same-year-header-year' }))).toContain('Age 30');
    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-period' })))
      .toEqual([timelineSameAgeWholeOfAgeText(30)]);
  });

  it('closes the calendar on leaving the age, so it does not reappear uninvited on another one', async () => {
    const pane = await openSameAgeAt30();
    await press(pane, 'same-year-header-year');
    expect(has(pane, 'calendar-sheet')).toBe(true);

    await press(pane, 'same-year-header-back');
    expect(has(pane, 'same-age-ages')).toBe(true);
    expect(has(pane, 'calendar-sheet')).toBe(false);

    await press(pane, 'same-age-row-30');
    await flush();
    expect(has(pane, 'calendar-sheet')).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// T009 (Acceptance Scenario 5): a thoroughness pass -- everything 036 gives a Same year page
// also genuinely works on the age page, confirmed through Same age's own wiring rather than
// trusted from Same year's own tests. `withAge30Memories` (T008's own fixture, above) is reused
// wherever a test does not need to change it; several of these build their own `getLifelineYear`
// mock instead, exactly as T008's own "words a count line" test already does, so each stays
// readable as what it is testing rather than threading a shared builder through unrelated cases.
// ---------------------------------------------------------------------------------------------

describe('041 T009 (Acceptance Scenario 5): the large photo\'s own ‹ › and full screen', () => {
  it('steps between one person\'s own photos, and opens/closes full screen scoped to them alone', async () => {
    getLifelineYear.mockImplementation((personId, year, options = {}) => {
      const key = personId ?? 'p1';
      const memory = AGE_30_MEMORY_OF[key];
      if (!memory || year !== AGE_30_YEAR_OF[key]) {
        return Promise.resolve(
          options.view === 'all'
            ? { moments: [], hiddenTrips: [] }
            : { highlights: [], moreCount: 0, caption: null, gateway: [] },
        );
      }
      // Nadia's own moment carries a second photo, so her large photo can actually step.
      const withExtra = key === 'p1'
        ? { ...memory, media: [...memory.media, photoItem('n-2022-b')] }
        : memory;
      if (options.view === 'all') return Promise.resolve({ moments: [withExtra], hiddenTrips: [] });
      return Promise.resolve({
        highlights: [{ kind: 'moment', moment: withExtra, reason: null }],
        moreCount: 0,
        caption: null,
        gateway: [],
      });
    });

    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);
    await press(pane, 'same-age-row-30');
    await flush();

    // Nadia (the reader) is the default large photo (FR-010), with two of her own now.
    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-position' }))).toEqual(['1 of 2']);

    await press(pane, 'same-year-photos-next');
    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-position' }))).toEqual(['2 of 2']);

    await press(pane, 'same-year-photos-previous');
    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-position' }))).toEqual(['1 of 2']);

    // Full screen: opens scoped to Nadia's own two photos of the period, nobody else's.
    await press(pane, 'same-year-photos-current');
    expect(textsIn(pane.findByProps({ testID: 'full-screen-media-viewer-counter' })))
      .toEqual(['1 / 2']);

    const modal = pane.findByType(Modal);
    expect(modal.props.visible).toBe(true);
    await act(async () => { modal.props.onRequestClose(); });
    await flush();

    expect(pane.findAllByProps({ testID: 'full-screen-media-viewer-counter' })).toHaveLength(0);
  });
});

describe('041 T009 (Acceptance Scenario 5): each row keeps its own selection', () => {
  it('a tap in one row never moves another row\'s own selected tile', async () => {
    getLifelineYear.mockImplementation((personId, year, options = {}) => {
      const key = personId ?? 'p1';
      const memory = AGE_30_MEMORY_OF[key];
      if (!memory || year !== AGE_30_YEAR_OF[key]) {
        return Promise.resolve(
          options.view === 'all'
            ? { moments: [], hiddenTrips: [] }
            : { highlights: [], moreCount: 0, caption: null, gateway: [] },
        );
      }
      const withExtra = (key === 'p1' || key === 'p2')
        ? { ...memory, media: [...memory.media, photoItem(`${key}-extra`)] }
        : memory;
      if (options.view === 'all') return Promise.resolve({ moments: [withExtra], hiddenTrips: [] });
      return Promise.resolve({
        highlights: [{ kind: 'moment', moment: withExtra, reason: null }],
        moreCount: 0,
        caption: null,
        gateway: [],
      });
    });

    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);
    await press(pane, 'same-age-row-30');
    await flush();

    // Sami (column 1) picks his own second tile.
    await press(pane, 'same-year-photos-tile-1-1');
    expect(pane.findByProps({ testID: 'same-year-photos-tile-1-1' }).props.accessibilityState.selected)
      .toBe(true);
    expect(pane.findByProps({ testID: 'same-year-photos-tile-1-0' }).props.accessibilityState.selected)
      .toBe(false);

    // Nadia (column 0) then picks her own second tile -- she becomes the large photo.
    await press(pane, 'same-year-photos-tile-0-1');
    expect(pane.findByProps({ testID: 'same-year-photos-tile-0-1' }).props.accessibilityState.selected)
      .toBe(true);

    // Sami's own row is untouched by that: still his own second tile, never reset to the first.
    expect(pane.findByProps({ testID: 'same-year-photos-tile-1-1' }).props.accessibilityState.selected)
      .toBe(true);
    expect(pane.findByProps({ testID: 'same-year-photos-tile-1-0' }).props.accessibilityState.selected)
      .toBe(false);
  });
});

describe('041 T009 (Acceptance Scenario 5): "and N more" opens one person\'s own full list', () => {
  it('opens scoped to that one person alone, with a way back to the highlights', async () => {
    const samiExtra = {
      entryId: 'e-s-1993-more',
      title: 'Picnic day',
      date: '1993-07-01',
      datePrecision: 'day',
      media: [],
      location: { name: 'Zarqa' },
    };
    getLifelineYear.mockImplementation((personId, year, options = {}) => {
      const key = personId ?? 'p1';
      const memory = AGE_30_MEMORY_OF[key];
      if (!memory || year !== AGE_30_YEAR_OF[key]) {
        return Promise.resolve(
          options.view === 'all'
            ? { moments: [], hiddenTrips: [] }
            : { highlights: [], moreCount: 0, caption: null, gateway: [] },
        );
      }
      if (options.view === 'all') {
        return Promise.resolve({
          moments: key === 'p2' ? [memory, samiExtra] : [memory],
          hiddenTrips: [],
        });
      }
      return Promise.resolve({
        highlights: [{ kind: 'moment', moment: memory, reason: null }],
        moreCount: key === 'p2' ? 1 : 0,
        caption: null,
        gateway: [],
      });
    });

    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);
    await press(pane, 'same-age-row-30');
    await flush();

    expect(has(pane, 'same-year-list-more-1')).toBe(true);
    await press(pane, 'same-year-list-more-1');

    expect(has(pane, 'same-year-list-show-all')).toBe(true);
    // The *list* region is scoped to Sami alone -- nobody else's own memory is a row in it. (The
    // large photo above is unaffected by "and N more": that is `only`'s own job, FR-006's card
    // and FR-017's face in the list, neither of which this offer sets -- so it is deliberately not
    // checked here.)
    const list = pane.findByProps({ testID: 'same-year-list' });
    expect(shows(list, /New Year call/)).toBe(true);
    expect(shows(list, /Picnic day/)).toBe(true);
    expect(shows(list, /New Year breakfast/)).toBe(false);
    expect(shows(list, /New Year with the family/)).toBe(false);

    await press(pane, 'show-all-back');

    const listAgain = pane.findByProps({ testID: 'same-year-list' });
    expect(has(pane, 'same-year-list-show-all')).toBe(false);
    expect(shows(listAgain, /New Year breakfast/)).toBe(true);
    expect(shows(listAgain, /New Year with the family/)).toBe(true);
  });
});

describe('041 T009 (Acceptance Scenario 5): one person only, from a card', () => {
  it('narrows the memory list to that one person too, not only the photos', async () => {
    withAge30Memories();
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    await press(pane, 'same-age-30-tap-1'); // Sami's own card
    await flush();

    const list = pane.findByProps({ testID: 'same-year-list' });
    expect(shows(list, /New Year call/)).toBe(true);
    expect(shows(list, /New Year breakfast/)).toBe(false);
    expect(shows(list, /New Year with the family/)).toBe(false);

    await press(pane, 'same-age-show-everyone');

    const listAgain = pane.findByProps({ testID: 'same-year-list' });
    expect(shows(listAgain, /New Year breakfast/)).toBe(true);
    expect(shows(listAgain, /New Year with the family/)).toBe(true);
  });
});

describe('041 T009 (Acceptance Scenario 5): a memory opens in place', () => {
  const RAW_ENTRY_OF = {
    'e-n-2022': {
      id: 'e-n-2022', journalId: 'j1', userId: 'viewer-1', date: '2022-01-08', datePrecision: 'day',
      createdAt: '2022-01-08T09:00:00.000Z', visibility: 'family',
      location: { lat: 31.95, lng: 35.93, name: 'Amman' },
      contentBlocks: [{ id: 'b1', type: 'text', content: 'Breakfast, just us.' }],
      commentsCount: 0,
    },
    'e-s-1993': {
      id: 'e-s-1993', journalId: 'j2', userId: 'p2', date: '1993-01-13', datePrecision: 'day',
      createdAt: '1993-01-13T09:00:00.000Z', visibility: 'family',
      location: { lat: 32.07, lng: 36.09, name: 'Zarqa' },
      contentBlocks: [{ id: 'b1', type: 'text', content: 'A call home.' }],
      commentsCount: 0,
    },
  };

  beforeEach(() => {
    withAge30Memories();
    JournalApi.getEntry.mockImplementation((entryId) => Promise.resolve(RAW_ENTRY_OF[entryId]));
  });

  it('opens the panel in place with that memory\'s own place, date and words, shrinking the large photo', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);
    await press(pane, 'same-age-row-30');
    await flush();

    const full = StyleSheet.flatten(
      pane.findByProps({ testID: 'same-year-photos-large' }).props.style,
    ).height;

    await pressFound(controlIn(rowForTitle(pane, 'New Year breakfast'), 'moment-row-expand'));

    const panelWords = textsIn(pane.findByProps({ testID: 'memory-panel-memory' }));
    expect(panelWords.some((t) => t.includes('Amman'))).toBe(true);
    expect(panelWords.some((t) => t.includes('8 Jan 2022'))).toBe(true);
    expect(panelWords.some((t) => t.includes('Breakfast, just us.'))).toBe(true);

    const shrunk = StyleSheet.flatten(
      pane.findByProps({ testID: 'same-year-photos-large' }).props.style,
    ).height;
    expect(shrunk).toBe(Math.round(full / 2));

    // Closing it restores the full height.
    await pressFound(controlIn(rowForTitle(pane, 'New Year breakfast'), 'moment-row-expand'));
    expect(findAllTestID(pane, 'memory-panel-memory')).toHaveLength(0);
    expect(StyleSheet.flatten(
      pane.findByProps({ testID: 'same-year-photos-large' }).props.style,
    ).height).toBe(full);
  });

  it('opening a relative\'s memory closes the reader\'s own -- one at a time across three people', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);
    await press(pane, 'same-age-row-30');
    await flush();

    await pressFound(controlIn(rowForTitle(pane, 'New Year breakfast'), 'moment-row-expand'));
    expect(findAllTestID(pane, 'memory-panel-memory')).toHaveLength(1);

    await pressFound(controlIn(rowForTitle(pane, 'New Year call'), 'moment-row-expand'));

    expect(findAllTestID(pane, 'memory-panel-memory')).toHaveLength(1);
    expect(findAllTestID(rowForTitle(pane, 'New Year call'), 'memory-panel-memory')).toHaveLength(1);
    expect(findAllTestID(rowForTitle(pane, 'New Year breakfast'), 'memory-panel-memory'))
      .toHaveLength(0);
  });
});

describe('041 T009 (Acceptance Scenario 5): star, Hide, and "Not for me" with Undo', () => {
  it('stars the reader\'s own memory, and the write reaches every shown person\'s own year', async () => {
    withAge30Memories();
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);
    await press(pane, 'same-age-row-30');
    await flush();
    getLifelineYear.mockClear();

    await pressFound(controlIn(rowForTitle(pane, 'New Year breakfast'), 'moment-row-star'));

    expect(setTimelineMark).toHaveBeenCalledWith('e-n-2022', 'starred');
    // `onAfterWrite` -> `announceTimelineChange` -> every shown person's own year, re-read.
    expect(getLifelineYear).toHaveBeenCalled();
    const asked = new Set(getLifelineYear.mock.calls.map(([id]) => id ?? 'me'));
    expect(asked).toEqual(new Set(['me', 'p2', 'p4']));
  });

  it('hides the reader\'s own memory from the highlights', async () => {
    withAge30Memories();
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);
    await press(pane, 'same-age-row-30');
    await flush();

    await pressFound(controlIn(rowForTitle(pane, 'New Year breakfast'), 'moment-row-hide'));

    expect(setTimelineMark).toHaveBeenCalledWith('e-n-2022', 'hidden');
  });

  it('offers no star or Hide on a relative\'s own memory (FR-020)', async () => {
    withAge30Memories();
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);
    await press(pane, 'same-age-row-30');
    await flush();

    const samiRow = rowForTitle(pane, 'New Year call');
    expect(controlIn(samiRow, 'moment-row-star')).toBeUndefined();
    expect(controlIn(samiRow, 'moment-row-hide')).toBeUndefined();
  });

  it('offers "Not for me" on a relative\'s memory, with Undo that restores it', async () => {
    getLifelineYear.mockImplementation((personId, year, options = {}) => {
      const key = personId ?? 'p1';
      const memory = AGE_30_MEMORY_OF[key];
      if (!memory || year !== AGE_30_YEAR_OF[key]) {
        return Promise.resolve(
          options.view === 'all'
            ? { moments: [], hiddenTrips: [] }
            : { highlights: [], moreCount: 0, caption: null, gateway: [] },
        );
      }
      if (options.view === 'all') return Promise.resolve({ moments: [memory], hiddenTrips: [] });
      const reason = key === 'p2' ? { kind: 'gathering', dismissKey: 'g-s-1993' } : null;
      return Promise.resolve({
        highlights: [{ kind: 'moment', moment: memory, reason }],
        moreCount: 0,
        caption: null,
        gateway: [],
      });
    });

    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);
    await press(pane, 'same-age-row-30');
    await flush();

    await pressFound(controlIn(rowForTitle(pane, 'New Year call'), 'moment-row-not-for-me'));

    expect(dismissCandidate).toHaveBeenCalledWith('g-s-1993', 'p2');
    expect(has(pane, 'highlight-list-dismissed-placeholder')).toBe(true);
    expect(has(pane, 'moment-row-not-for-me')).toBe(false);

    await pressFound(pane.findByProps({ testID: 'highlight-list-dismissed-undo' }));

    expect(restoreCandidate).toHaveBeenCalledWith('g-s-1993');
    expect(has(pane, 'highlight-list-dismissed-placeholder')).toBe(false);
    expect(rowForTitle(pane, 'New Year call')).toBeTruthy();
  });
});

describe('041 T009 (Acceptance Scenario 5, FR-027/FR-028): a failed save is put back', () => {
  it('reverts a failed star to its pre-attempt state, and says so', async () => {
    withAge30Memories();
    setTimelineMark.mockRejectedValueOnce(new Error('boom'));
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);
    await press(pane, 'same-age-row-30');
    await flush();

    const row = rowForTitle(pane, 'New Year breakfast');
    await pressFound(controlIn(row, 'moment-row-star'));

    expect(has(row, 'moment-row-mark-error')).toBe(true);
    // Reverted: not left showing starred, since the moment's own mark was never starred.
    expect(controlIn(row, 'moment-row-star').findByType(Text).props.children).toBe('☆');
  });

  it('reverts a failed "Not for me", leaving it in place rather than Undo', async () => {
    getLifelineYear.mockImplementation((personId, year, options = {}) => {
      const key = personId ?? 'p1';
      const memory = AGE_30_MEMORY_OF[key];
      if (!memory || year !== AGE_30_YEAR_OF[key]) {
        return Promise.resolve(
          options.view === 'all'
            ? { moments: [], hiddenTrips: [] }
            : { highlights: [], moreCount: 0, caption: null, gateway: [] },
        );
      }
      if (options.view === 'all') return Promise.resolve({ moments: [memory], hiddenTrips: [] });
      const reason = key === 'p2' ? { kind: 'gathering', dismissKey: 'g-s-1993' } : null;
      return Promise.resolve({
        highlights: [{ kind: 'moment', moment: memory, reason }],
        moreCount: 0,
        caption: null,
        gateway: [],
      });
    });
    dismissCandidate.mockRejectedValueOnce(new Error('boom'));

    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);
    await press(pane, 'same-age-row-30');
    await flush();

    const row = rowForTitle(pane, 'New Year call');
    await pressFound(controlIn(row, 'moment-row-not-for-me'));

    expect(has(row, 'moment-row-dismiss-error')).toBe(true);
    expect(controlIn(row, 'moment-row-not-for-me')).toBeTruthy();
    expect(has(pane, 'highlight-list-dismissed-placeholder')).toBe(false);
  });
});

describe('041 T009 (Acceptance Scenario 5): Open in Journal', () => {
  it('offers "Open in Journal" on the reader\'s own open memory, and navigates to it', async () => {
    withAge30Memories();
    JournalApi.getEntry.mockResolvedValue({
      id: 'e-n-2022', journalId: 'j1', userId: 'viewer-1', date: '2022-01-08', datePrecision: 'day',
      createdAt: '2022-01-08T09:00:00.000Z', visibility: 'family',
      location: { lat: 31.95, lng: 35.93, name: 'Amman' },
      contentBlocks: [{ id: 'b1', type: 'text', content: 'Breakfast, just us.' }],
      commentsCount: 0,
    });
    const navigation = fakeNavigation();
    const tree = await mount(navigation);
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);
    await press(pane, 'same-age-row-30');
    await flush();

    await pressFound(controlIn(rowForTitle(pane, 'New Year breakfast'), 'moment-row-expand'));

    const openControl = pane.findAll(
      (n) => n.props?.accessibilityLabel === TIMELINE_OPEN_IN_JOURNAL_TEXT
        && typeof n.props?.onPress === 'function',
      { deep: false },
    )[0];
    await pressFound(openControl);

    expect(navigation.navigate).toHaveBeenCalledWith('Journal', {
      openMemory: expect.objectContaining({ entryId: 'e-n-2022', returnTo: 'Timeline' }),
    });
  });

  it('offers no "Open in Journal" on a relative\'s open memory', async () => {
    withAge30Memories();
    JournalApi.getEntry.mockResolvedValue({
      id: 'e-s-1993', journalId: 'j2', userId: 'p2', date: '1993-01-13', datePrecision: 'day',
      createdAt: '1993-01-13T09:00:00.000Z', visibility: 'family',
      location: { lat: 32.07, lng: 36.09, name: 'Zarqa' },
      contentBlocks: [{ id: 'b1', type: 'text', content: 'A call home.' }],
      commentsCount: 0,
    });
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);
    await press(pane, 'same-age-row-30');
    await flush();

    await pressFound(controlIn(rowForTitle(pane, 'New Year call'), 'moment-row-expand'));

    expect(pane.findAll(
      (n) => n.props?.accessibilityLabel === TIMELINE_OPEN_IN_JOURNAL_TEXT,
    )).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------------------------
// T012 (FR-009): ‹ › and a sideways swipe step between ages a chosen person has something in.
// Ages 34 (Nadia), 30 (everyone), 27 (Sami), 24 (Yusuf) -- the fixture's own list, newest first.
// ---------------------------------------------------------------------------------------------

describe('041 T012 (FR-009): the header\'s ‹ › step between ages with something', () => {
  it('steps to the next and the previous age with something, each opened on its whole age', async () => {
    const pane = await openAge30Page();
    expect(textsIn(pane.findByProps({ testID: 'same-year-header-year' }))).toContain('Age 30');

    await press(pane, 'same-year-header-previous');
    expect(textsIn(pane.findByProps({ testID: 'same-year-header-year' }))).toContain('Age 27');
    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-period' })))
      .toEqual([timelineSameAgeWholeOfAgeText(27)]);

    await press(pane, 'same-year-header-next');
    expect(textsIn(pane.findByProps({ testID: 'same-year-header-year' }))).toContain('Age 30');

    await press(pane, 'same-year-header-next');
    expect(textsIn(pane.findByProps({ testID: 'same-year-header-year' }))).toContain('Age 34');
  });

  it('does not step past either end of the list', async () => {
    const pane = await openAge30Page();
    await press(pane, 'same-year-header-previous'); // 27
    await press(pane, 'same-year-header-previous'); // 24, the oldest with something
    expect(textsIn(pane.findByProps({ testID: 'same-year-header-year' }))).toContain('Age 24');

    await press(pane, 'same-year-header-previous');
    expect(textsIn(pane.findByProps({ testID: 'same-year-header-year' }))).toContain('Age 24');
  });
});

describe('041 T012 (FR-009): a sideways swipe on the list', () => {
  const swipeRegion = (pane) => pane.findByProps({ testID: 'same-age-list-region' });

  const release = async (pane, gestureState) => {
    await act(async () => {
      swipeRegion(pane).props.onPanResponderRelease({}, gestureState);
    });
    await flush();
    await flush();
  };

  it('claims a clearly sideways drag and leaves a vertical one to the list', async () => {
    const pane = await openAge30Page();
    const claim = (gestureState) => swipeRegion(pane).props.onMoveShouldSetPanResponder({}, gestureState);

    expect(claim({ dx: -80, dy: 4 })).toBe(true);
    expect(claim({ dx: 2, dy: 120 })).toBe(false);
  });

  it('goes to the previous age with something, opened on its whole age', async () => {
    const pane = await openAge30Page();

    await release(pane, { dx: 90, dy: 4 }); // rightward: back to the previous age

    expect(textsIn(pane.findByProps({ testID: 'same-year-header-year' }))).toContain('Age 27');
    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-period' })))
      .toEqual([timelineSameAgeWholeOfAgeText(27)]);
  });

  it('a different age opens on its whole age, even with a month picked of the age left', async () => {
    const pane = await openAge30Page();
    await press(pane, 'same-year-list-month-1'); // every person's own age-30 memory is in January
    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-period' })))
      .toEqual([timelineSameAgeMonthHeadingText(1, 30)]);

    await release(pane, { dx: 90, dy: 4 });

    expect(textsIn(pane.findByProps({ testID: 'same-year-header-year' }))).toContain('Age 27');
    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-period' })))
      .toEqual([timelineSameAgeWholeOfAgeText(27)]);
    expect(pane.findAllByProps({ testID: 'same-year-see-whole-year' })).toHaveLength(0);
  });

  it('goes forward again the other way', async () => {
    const pane = await openAge30Page();
    await release(pane, { dx: 90, dy: 4 }); // 27
    expect(textsIn(pane.findByProps({ testID: 'same-year-header-year' }))).toContain('Age 27');

    await release(pane, { dx: -90, dy: 4 }); // leftward: on towards 30 again

    expect(textsIn(pane.findByProps({ testID: 'same-year-header-year' }))).toContain('Age 30');
  });

  it('a wobble that never travelled the step distance changes nothing', async () => {
    const pane = await openAge30Page();

    await release(pane, { dx: 40, dy: 2 });

    expect(textsIn(pane.findByProps({ testID: 'same-year-header-year' }))).toContain('Age 30');
  });

  it('wraps the list region only -- the header and the photos are outside it', async () => {
    const pane = await openAge30Page();
    const region = swipeRegion(pane);
    const within = (testID) => region.findAll((n) => n.props?.testID === testID).length > 0;

    expect(within('same-year-list')).toBe(true);
    expect(within('same-year-photos')).toBe(false);
    expect(within('same-year-header-year')).toBe(false);
    expect(has(pane, 'same-year-photos')).toBe(true);
    expect(has(pane, 'same-year-header-year')).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------
// T012 (FR-011): a month picked in the sheet or by tapping a month heading means that month of
// each person's own year, scrolls the list to it, and limits the photos to it, with a way back.
// ---------------------------------------------------------------------------------------------

describe('041 T012 (FR-011): picking a month scrolls the list and limits the photos to it', () => {
  it('limits the photos to the picked month, keeps the whole age listed, and scrolls to it', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    const pane = await openAge30Page();

    // Where January's own heading actually sits, as a native layout pass would report it.
    act(() => {
      pane.findByProps({ testID: 'same-year-list-group-1' }).props.onLayout({
        nativeEvent: { layout: { x: 0, y: 540, width: 390, height: 180 } },
      });
    });

    scrollTo.mockClear();
    await press(pane, 'same-year-list-month-1');

    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-period' })))
      .toEqual([timelineSameAgeMonthHeadingText(1, 30)]);
    // 041 T020: Same age's own words, never Same year's -- this page has no one shared year to
    // offer, so "See whole year" names a thing the screen does not have (the approved `month`,
    // `no-photos` and `nothing-month` states all draw "See whole age" here).
    expect(textsIn(pane.findByProps({ testID: 'same-year-see-whole-year' })))
      .toEqual([TIMELINE_SAME_AGE_SEE_WHOLE_TEXT]);
    expect(shows(pane, new RegExp(TIMELINE_SEE_WHOLE_YEAR_TEXT, 'i'))).toBe(false);
    // The list still holds the whole age -- every person's own January memory is still there.
    const list = pane.findByProps({ testID: 'same-year-list' });
    expect(shows(list, /New Year breakfast/)).toBe(true);
    expect(shows(list, /New Year call/)).toBe(true);
    expect(shows(list, /New Year with the family/)).toBe(true);
    // ...and the list has been scrolled to January.
    expect(scrollTo).toHaveBeenCalledWith({ y: 540, animated: true });
    scrollTo.mockRestore();
  });

  it('scrolls to the month once its place is known, when it is not known yet', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    const pane = await openAge30Page();
    scrollTo.mockClear();

    await press(pane, 'same-year-list-month-1');
    expect(scrollTo).not.toHaveBeenCalled();

    act(() => {
      pane.findByProps({ testID: 'same-year-list-group-1' }).props.onLayout({
        nativeEvent: { layout: { x: 0, y: 410, width: 390, height: 180 } },
      });
    });

    expect(scrollTo).toHaveBeenCalledWith({ y: 410, animated: true });
    // ...once, and not again every time that group is laid out afresh.
    scrollTo.mockClear();
    act(() => {
      pane.findByProps({ testID: 'same-year-list-group-1' }).props.onLayout({
        nativeEvent: { layout: { x: 0, y: 410, width: 390, height: 180 } },
      });
    });
    expect(scrollTo).not.toHaveBeenCalled();
    scrollTo.mockRestore();
  });

  it('restores the whole age from "See whole age"', async () => {
    const pane = await openAge30Page();
    await press(pane, 'same-year-list-month-1');

    await press(pane, 'same-year-see-whole-year');

    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-period' })))
      .toEqual([timelineSameAgeWholeOfAgeText(30)]);
    expect(pane.findAllByProps({ testID: 'same-year-see-whole-year' })).toHaveLength(0);
  });

  it('restores the whole age from the picked month\'s own heading, tapped again', async () => {
    const pane = await openAge30Page();
    await press(pane, 'same-year-list-month-1');

    await press(pane, 'same-year-list-month-1');

    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-period' })))
      .toEqual([timelineSameAgeWholeOfAgeText(30)]);
    expect(pane.findAllByProps({ testID: 'same-year-see-whole-year' })).toHaveLength(0);
  });

  it('picks a month from the calendar sheet exactly as a month heading does', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    const pane = await openAge30Page();
    act(() => {
      pane.findByProps({ testID: 'same-year-list-group-1' }).props.onLayout({
        nativeEvent: { layout: { x: 0, y: 300, width: 390, height: 180 } },
      });
    });
    scrollTo.mockClear();

    await press(pane, 'same-year-header-year');
    await press(pane, `calendar-month-tile-${monthKey(30, 1)}`);

    expect(has(pane, 'calendar-sheet')).toBe(false);
    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-period' })))
      .toEqual([timelineSameAgeMonthHeadingText(1, 30)]);
    expect(scrollTo).toHaveBeenCalledWith({ y: 300, animated: true });
    scrollTo.mockRestore();
  });

  it('switching to a different age resets any month filter -- it opens on the whole age', async () => {
    const pane = await openAge30Page();
    await press(pane, 'same-year-list-month-1');
    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-period' })))
      .toEqual([timelineSameAgeMonthHeadingText(1, 30)]);

    await press(pane, 'same-year-header-previous'); // Age 27, Sami's own exclusive age

    expect(textsIn(pane.findByProps({ testID: 'same-year-header-year' }))).toContain('Age 27');
    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-period' })))
      .toEqual([timelineSameAgeWholeOfAgeText(27)]);
    expect(pane.findAllByProps({ testID: 'same-year-see-whole-year' })).toHaveLength(0);
  });

  it('tapping the same age again from the list of ages still opens it whole, never still filtered', async () => {
    const pane = await openAge30Page();
    await press(pane, 'same-year-list-month-1');

    await press(pane, 'same-year-header-back'); // ‹ Ages
    await press(pane, 'same-age-row-30'); // re-open the same age

    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-period' })))
      .toEqual([timelineSameAgeWholeOfAgeText(30)]);
  });
});

// ---------------------------------------------------------------------------------------------
// T012, known gap 1 (Task 8's review): a month-filtered row with nothing in that month must say
// so, in the same words the whole age's own gap uses -- never a blank row -- while another
// person's own content in that same month still shows.
// ---------------------------------------------------------------------------------------------

describe('041 T012 (FR-011, known gap 1 fix): a month-filtered row explains an empty month', () => {
  it('says "Nothing saved in {Month} {year}" for a person with nothing that month, while another\'s own content in that month still shows', async () => {
    const NADIA_FEBRUARY_MEMORY = {
      entryId: 'e-n-2022-feb',
      title: 'Valentine breakfast',
      date: '2022-02-10',
      datePrecision: 'day',
      media: [photoItem('n-2022-feb-a')],
      authorId: 'viewer-1',
      location: { name: 'Amman' },
    };
    // Nadia (p1) also has a February memory; Sami (p2) and Yusuf (p4) have only their own
    // January one -- so February is a month in which Nadia has something and the other two do
    // not, which is exactly the case a whole-age-only gap check would get wrong (Sami and Yusuf
    // each *do* have something at age 30, just not in February).
    getLifelineYear.mockImplementation((personId, year, options = {}) => {
      const key = personId ?? 'p1';
      const memory = AGE_30_MEMORY_OF[key];
      if (!memory || year !== AGE_30_YEAR_OF[key]) {
        return Promise.resolve(
          options.view === 'all'
            ? { moments: [], hiddenTrips: [] }
            : { highlights: [], moreCount: 0, caption: null, gateway: [] },
        );
      }
      const moments = key === 'p1' ? [memory, NADIA_FEBRUARY_MEMORY] : [memory];
      if (options.view === 'all') return Promise.resolve({ moments, hiddenTrips: [] });
      return Promise.resolve({
        highlights: [{ kind: 'moment', moment: memory, reason: null }],
        moreCount: 0,
        caption: null,
        gateway: [],
      });
    });

    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);
    await press(pane, 'same-age-row-30');
    await flush();

    await press(pane, 'same-year-list-month-2'); // February: Nadia only

    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-period' })))
      .toEqual([timelineSameAgeMonthHeadingText(2, 30)]);

    // Nadia's own row (column 0) draws her February photo -- content, no gap words at all.
    expect(has(pane, 'same-year-photos-strip-0')).toBe(true);
    expect(has(pane, 'same-year-photos-words-0')).toBe(false);

    // Sami's own row (column 1) has nothing in February, and must say so -- never a blank row,
    // which is what this fix replaces (before it, his own whole-age content made this row read
    // as "has something" and so drew no words at all, even though his photo strip was already
    // correctly empty for February).
    expect(has(pane, 'same-year-photos-strip-1')).toBe(false);
    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-words-1' })))
      .toEqual(['Nothing saved in February 1993']);
  });
});

describe('041 final review fix (Important, FR-007): a column with content but no photos still says so', () => {
  it('says "No photos or videos for this period." on the row, and the other two columns are unaffected', async () => {
    // Yusuf's own age-30 memory, same date as `withAge30Memories`, but with no media at all --
    // SameYearPhotos.js's own case, FR-007's "the age page MUST present Same year's phone page",
    // which Nadia's and Sami's own rows below (both still media-bearing) must keep drawing exactly
    // as `withAge30Memories` already covers.
    getLifelineYear.mockImplementation((personId, year, options = {}) => {
      const key = personId ?? 'p1';
      const memory = AGE_30_MEMORY_OF[key];
      if (!memory || year !== AGE_30_YEAR_OF[key]) {
        return Promise.resolve(
          options.view === 'all'
            ? { moments: [], hiddenTrips: [] }
            : { highlights: [], moreCount: 0, caption: null, gateway: [] },
        );
      }
      const used = key === 'p4' ? { ...memory, media: [] } : memory;
      if (options.view === 'all') return Promise.resolve({ moments: [used], hiddenTrips: [] });
      return Promise.resolve({
        highlights: [{ kind: 'moment', moment: used, reason: null }],
        moreCount: 0,
        caption: null,
        gateway: [],
      });
    });

    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);
    await press(pane, 'same-age-row-30');
    await flush();

    // Yusuf's row (column 2): no strip, and the note this fix restores -- before it, the key was
    // always present (set to `''` by `wordsByColumn`), which silenced `SameYearPhotos.js`'s own
    // fallback and left this row with no words at all.
    expect(has(pane, 'same-year-photos-strip-2')).toBe(false);
    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-words-2' })))
      .toEqual([TIMELINE_SAME_YEAR_NO_PHOTOS_TEXT]);

    // Nadia's and Sami's own rows, both still media-bearing, are untouched by the fix: it only
    // ever omits a key, never changes what a key present for another reason already says.
    expect(has(pane, 'same-year-photos-strip-0')).toBe(true);
    expect(has(pane, 'same-year-photos-words-0')).toBe(false);
    expect(has(pane, 'same-year-photos-strip-1')).toBe(true);
    expect(has(pane, 'same-year-photos-words-1')).toBe(false);
  });

  it('says the same note in the large area when that column is the one shown alone', async () => {
    getLifelineYear.mockImplementation((personId, year, options = {}) => {
      const key = personId ?? 'p1';
      const memory = AGE_30_MEMORY_OF[key];
      if (!memory || year !== AGE_30_YEAR_OF[key]) {
        return Promise.resolve(
          options.view === 'all'
            ? { moments: [], hiddenTrips: [] }
            : { highlights: [], moreCount: 0, caption: null, gateway: [] },
        );
      }
      const used = key === 'p4' ? { ...memory, media: [] } : memory;
      if (options.view === 'all') return Promise.resolve({ moments: [used], hiddenTrips: [] });
      return Promise.resolve({
        highlights: [{ kind: 'moment', moment: used, reason: null }],
        moreCount: 0,
        caption: null,
        gateway: [],
      });
    });

    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    // Straight to Yusuf alone, the large column, as the T007/T008 test above this one already
    // does for the media-bearing case.
    await press(pane, 'same-age-30-tap-2');
    await flush();

    expect(has(pane, 'same-year-photos-current')).toBe(false); // no photo tile -- nothing to open
    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-caption' })))
      .toEqual([TIMELINE_SAME_YEAR_NO_PHOTOS_TEXT]);
  });
});

// ---------------------------------------------------------------------------------------------
// T013 (FR-012, FR-015, SC-003): the rest of the honest-states wording, and the known gap
// (carried forward from Task 8's review, ruled to be this task's) finally enforced -- a person
// who has not reached an age is never read at all, and every one of the six states says
// `sameAgeModel`'s own words everywhere they are drawn (the row/large-photo area and the list's
// own top gap line), never Same year's own cascade and never a blank.
// ---------------------------------------------------------------------------------------------

describe('041 T013 (FR-012, FR-015, SC-003): the rest of the honest states', () => {
  // Nadia (p1, the reader, born 1992) is the youngest of the three by far -- the only one of them
  // whose own year for a shared age can still be in the future while the other two's have already
  // happened, since a later birth year always reaches any given age in a later calendar year.
  // `AGE_NOT_YET` is built from today's own real year (`new Date().getFullYear()`, read once, the
  // same rule `sameAgeModel.js`'s own header keeps for "now"), deliberately, rather than a fixed
  // number -- so this test keeps meaning the same thing whenever it actually runs, never only
  // until a fixed year arrives.
  const REAL_NOW = new Date().getFullYear();
  const AGE_NOT_YET = (REAL_NOW - 1992) + 5; // Nadia's own year at it: REAL_NOW + 5, hers alone.
  const SAMI_YEAR_AT_THAT_AGE = 1963 + AGE_NOT_YET; // REAL_NOW - 24 -- long since past.
  const YUSUF_YEAR_AT_THAT_AGE = 1936 + AGE_NOT_YET; // REAL_NOW - 51 -- long since past.

  const SAMI_FUTURE_AGE_MEMORY = {
    entryId: 'e-s-fy',
    title: 'A visit',
    date: `${SAMI_YEAR_AT_THAT_AGE}-03-05`,
    datePrecision: 'day',
    media: [photoItem('s-fy-a')],
    location: { name: 'Zarqa' },
  };
  const YUSUF_FUTURE_AGE_MEMORY = {
    entryId: 'e-y-fy',
    title: 'A visit',
    date: `${YUSUF_YEAR_AT_THAT_AGE}-04-09`,
    datePrecision: 'day',
    media: [photoItem('y-fy-a')],
    location: { name: 'Salt' },
  };

  /** Nadia's own overview carries no row for her future year (nobody could have fetched one for
   * a year that has not happened); Sami's and Yusuf's each carry one, long since past, so the
   * age is offered on the list at all -- and so a row exists to open. */
  function overviewWithNotYetAge(personId) {
    const key = personId ?? 'p1';
    if (key === 'p2') {
      return {
        person: SAMI,
        years: [...ROWS_OF.p2, {
          year: SAMI_YEAR_AT_THAT_AGE, momentCount: 1,
          previewMedia: [{ id: 's-fy', thumbnailUrl: 'https://x.test/s-fy.jpg' }], milestones: [],
        }],
        lineage: [SAMI],
      };
    }
    if (key === 'p4') {
      return {
        person: YUSUF,
        years: [...ROWS_OF.p4, {
          year: YUSUF_YEAR_AT_THAT_AGE, momentCount: 1,
          previewMedia: [{ id: 'y-fy', thumbnailUrl: 'https://x.test/y-fy.jpg' }], milestones: [],
        }],
        lineage: [YUSUF],
      };
    }
    return overviewFor(personId);
  }

  /** Routes `getLifelineYear` to Sami's and Yusuf's own memory at their own year for this age,
   * and to nothing for anybody else or any other year -- so a read made for Nadia at all (the
   * known gap this task closes) would show up as a memory found for her rather than silently
   * matching nothing. */
  function withNotYetAgeMemories() {
    getLifelineYear.mockImplementation((personId, year, options = {}) => {
      const key = personId ?? 'p1';
      const memory = (key === 'p2' && year === SAMI_YEAR_AT_THAT_AGE) ? SAMI_FUTURE_AGE_MEMORY
        : ((key === 'p4' && year === YUSUF_YEAR_AT_THAT_AGE) ? YUSUF_FUTURE_AGE_MEMORY : null);
      if (!memory) {
        return Promise.resolve(
          options.view === 'all'
            ? { moments: [], hiddenTrips: [] }
            : { highlights: [], moreCount: 0, caption: null, gateway: [] },
        );
      }
      if (options.view === 'all') return Promise.resolve({ moments: [memory], hiddenTrips: [] });
      return Promise.resolve({
        highlights: [{ kind: 'moment', moment: memory, reason: null }],
        moreCount: 0,
        caption: null,
        gateway: [],
      });
    });
  }

  it('reads nobody for an age the reader has not reached, and says "Not N yet" with "—" for her -- never "Nothing saved for {year}"', async () => {
    getLifeline.mockReset();
    getLifeline.mockImplementation((personId) => Promise.resolve(overviewWithNotYetAge(personId ?? null)));
    withNotYetAgeMemories();

    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    // Sami's and Yusuf's own content at this age is enough to offer and list it, even though
    // Nadia (the reader) has not reached it yet.
    expect(sameAgeRows(pane)).toContain(AGE_NOT_YET);

    getLifelineYear.mockClear();
    await press(pane, `same-age-row-${AGE_NOT_YET}`);
    await flush();

    // The known gap itself: her own year (column 0, 'me') is never read, however many of the
    // others are -- `useSameYearData`'s own contract for a `null` resolved year.
    expect(getLifelineYear.mock.calls.length).toBeGreaterThan(0); // Sami's and Yusuf's own reads
    expect(getLifelineYear.mock.calls.every(([id]) => (id ?? 'me') !== 'me')).toBe(true);

    // Her row says "Not N yet", with "—" for her year -- `sameAgeModel`'s own case 3, never Same
    // year's own "Nothing saved for {year}" (which a year this file still fetched would have
    // produced before this task).
    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-words-0' })))
      .toEqual([timelineSameAgeNotYetText(AGE_NOT_YET)]);
    expect(has(pane, 'same-year-photos-strip-0')).toBe(false);
    expect(shows(pane.findByProps({ testID: 'same-year-photos-face-0' }), /—/)).toBe(true);

    // 041 T020 (spec Edge Cases: "An age not yet known for someone must not show a count of 0 or
    // be faded"; the approved `not-yet` state draws no count beside "Not N yet" at all). Her own
    // year at this age is never read -- the very thing asserted three lines up -- so "0 memories"
    // would be a confident statement about data nobody fetched. FR-005's own "{N} · —" stays.
    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-face-0' })))
      .toContain(`${AGE_NOT_YET} · —`);
    expect(shows(pane.findByProps({ testID: 'same-year-photos-face-0' }), /0 memories/)).toBe(false);
    // Sami, at the same age, is ready and read -- his own count is untouched by this.
    expect(shows(pane.findByProps({ testID: 'same-year-photos-face-1' }), /memor/)).toBe(true);

    // The list's own top gap line says the very same thing -- the inconsistency this task closes.
    expect(textsIn(pane.findByProps({ testID: 'same-year-list-words-0' })))
      .toEqual([timelineSameAgeNotYetText(AGE_NOT_YET)]);

    // Sami's and Yusuf's own content, already long past, still shows regardless.
    expect(has(pane, 'same-year-photos-strip-1')).toBe(true);
    expect(has(pane, 'same-year-photos-strip-2')).toBe(true);

    expect(shows(pane, new RegExp(TIMELINE_NOT_BORN_YET_TEXT, 'i'))).toBe(false);
  });
});

describe('041 T013 (FR-012): "Nothing saved at {N} ({year})" for the whole age, not only a picked month', () => {
  it('says so on the row and on the list\'s own top gap line, for a person with nothing at that age', async () => {
    withAge30Memories(); // irrelevant to age 34 itself, but answers every other read safely empty
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);
    // Age 34: Nadia's own exclusive age (2026). Sami (1997) and Yusuf (1970) are each chosen and
    // have nothing of their own that age -- not dead, not in the future, simply nothing saved.
    await press(pane, 'same-age-row-34');
    await flush();

    expect(has(pane, 'same-year-photos-strip-1')).toBe(false);
    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-words-1' })))
      .toEqual([timelineSameAgeNothingSavedAtText(34, 1997)]);
    expect(textsIn(pane.findByProps({ testID: 'same-year-list-words-1' })))
      .toEqual([timelineSameAgeNothingSavedAtText(34, 1997)]);

    expect(has(pane, 'same-year-photos-strip-2')).toBe(false);
    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-words-2' })))
      .toEqual([timelineSameAgeNothingSavedAtText(34, 1970)]);
    expect(textsIn(pane.findByProps({ testID: 'same-year-list-words-2' })))
      .toEqual([timelineSameAgeNothingSavedAtText(34, 1970)]);

    expect(shows(pane, new RegExp(TIMELINE_NOT_BORN_YET_TEXT, 'i'))).toBe(false);
  });
});

describe('041 T013 (FR-012): "Died in {year}, at {age}" alone, and beside content dated after death', () => {
  const YUSUF_DEATH_YEAR = 1960; // before his own age-30 year (1966) and his age-27 year (1963)
  const YUSUF_DEATH_AGE = YUSUF_DEATH_YEAR - 1936; // 24

  function overviewWithYusufDied(personId) {
    const key = personId ?? 'p1';
    if (key === 'p4') {
      return {
        person: { ...YUSUF, deathYear: YUSUF_DEATH_YEAR }, years: ROWS_OF.p4, lineage: [YUSUF],
      };
    }
    return overviewFor(personId);
  }

  beforeEach(() => {
    getLifeline.mockReset();
    getLifeline.mockImplementation((personId) => Promise.resolve(overviewWithYusufDied(personId ?? null)));
  });

  it('shows content dated after death with the died note beside it (age 30: Yusuf\'s own 1966 memory, after his 1960 death)', async () => {
    withAge30Memories();
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);
    await press(pane, 'same-age-row-30');
    await flush();

    expect(has(pane, 'same-year-photos-strip-2')).toBe(true); // his own content still shows
    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-died-2' })))
      .toEqual([timelineSameAgeDiedAtText(YUSUF_DEATH_YEAR, YUSUF_DEATH_AGE)]);
    expect(textsIn(pane.findByProps({ testID: 'same-year-list-died-2' })))
      .toEqual([timelineSameAgeDiedAtText(YUSUF_DEATH_YEAR, YUSUF_DEATH_AGE)]);

    expect(shows(pane, new RegExp(TIMELINE_NOT_BORN_YET_TEXT, 'i'))).toBe(false);
  });

  it('shows the died note alone for a period with nothing of his own dated after death (age 27: nothing of Yusuf\'s own, after his 1960 death)', async () => {
    withAge30Memories();
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);
    await press(pane, 'same-age-row-27');
    await flush();

    expect(has(pane, 'same-year-photos-strip-2')).toBe(false);
    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-words-2' })))
      .toEqual([timelineSameAgeDiedAtText(YUSUF_DEATH_YEAR, YUSUF_DEATH_AGE)]);
    expect(textsIn(pane.findByProps({ testID: 'same-year-list-words-2' })))
      .toEqual([timelineSameAgeDiedAtText(YUSUF_DEATH_YEAR, YUSUF_DEATH_AGE)]);

    expect(shows(pane, new RegExp(TIMELINE_NOT_BORN_YET_TEXT, 'i'))).toBe(false);
  });
});

describe('041 T013 (FR-012 Edge Case): "There is nothing here yet" once everyone shown has loaded with nothing', () => {
  it('says so only once every chosen person\'s overview is ready and none has any age with anything in it', async () => {
    getLifeline.mockReset();
    getLifeline.mockImplementation((personId) => {
      const key = personId ?? 'p1';
      const person = PEOPLE[key];
      return Promise.resolve({
        person, years: [], lineage: personId === null ? [NADIA, SAMI, YUSUF] : [person],
      });
    });

    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    expect(sameAgeRows(pane)).toEqual([]);
    expect(has(pane, 'same-age-ages-empty')).toBe(true);
    expect(textsIn(pane.findByProps({ testID: 'same-age-ages-empty' })))
      .toEqual([TIMELINE_SAME_AGE_NOTHING_YET_TEXT]);

    expect(shows(pane, new RegExp(TIMELINE_NOT_BORN_YET_TEXT, 'i'))).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// T013 (FR-015, SC-003): the whole-screen sweep -- "Not born yet" appears nowhere in Same age,
// across every one of the six states, the same discipline `timelineWording.test.js`'s own sweep
// keeps for the whole Timeline tab's vocabulary. Same age's family of words is deliberately a
// different module (`sameAgeModel.js`'s own header explains why), so this is the test that
// actually proves the two families never mix on screen, rather than merely by code inspection.
// ---------------------------------------------------------------------------------------------

describe('041 T013 (FR-015, SC-003): whole-screen sweep for "Not born yet"', () => {
  const NOT_BORN_YET = new RegExp(TIMELINE_NOT_BORN_YET_TEXT, 'i');

  it('never appears: not yet, nothing saved, died alone, died beside content, or nothing here yet', async () => {
    // 1. Not yet (the known gap's own state).
    getLifeline.mockReset();
    getLifeline.mockImplementation((personId) => Promise.resolve(overviewFor(personId ?? null)));
    withAge30Memories();
    let tree = await mount();
    await goToSameAge(tree);
    await flush();
    let pane = sameAge(tree);
    await press(pane, 'same-age-row-34'); // Sami/Yusuf: nothing saved; Nadia: content
    await flush();
    expect(shows(tree.root, NOT_BORN_YET)).toBe(false);

    // 2. Died, alone and beside content.
    getLifeline.mockReset();
    getLifeline.mockImplementation((personId) => {
      const key = personId ?? 'p1';
      if (key === 'p4') {
        return Promise.resolve({ person: { ...YUSUF, deathYear: 1960 }, years: ROWS_OF.p4, lineage: [YUSUF] });
      }
      return Promise.resolve(overviewFor(personId));
    });
    withAge30Memories();
    tree = await mount();
    await goToSameAge(tree);
    await flush();
    pane = sameAge(tree);
    await press(pane, 'same-age-row-30'); // Yusuf: content beside "Died in 1960, at 24"
    await flush();
    expect(shows(tree.root, NOT_BORN_YET)).toBe(false);
    await press(pane, 'same-year-header-back'); // ‹ Ages, back to the list
    await flush();
    await press(pane, 'same-age-row-27'); // Yusuf: "Died in 1960, at 24" alone
    await flush();
    expect(shows(tree.root, NOT_BORN_YET)).toBe(false);

    // 3. Nothing here yet, for everyone shown.
    getLifeline.mockReset();
    getLifeline.mockImplementation((personId) => {
      const key = personId ?? 'p1';
      const person = PEOPLE[key];
      return Promise.resolve({
        person, years: [], lineage: personId === null ? [NADIA, SAMI, YUSUF] : [person],
      });
    });
    tree = await mount();
    await goToSameAge(tree);
    await flush();
    expect(shows(tree.root, NOT_BORN_YET)).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// 041 T014 (FR-013): "A relative with no birth year saved MUST NOT be shown; one line MUST name
// them and say why; their face MUST be faded; ages and counts MUST come only from the people
// shown." Yusuf (p4) is given no birth year (`0`, the backend's own sentinel for unknown);
// Nadia and Sami are untouched, so their own content is the control that proves nothing of
// theirs is disturbed by his being dropped.
// ---------------------------------------------------------------------------------------------

describe('041 T014 (FR-013): the dropped person -- the notice, the faded/unchoosable face, and shown-only counts', () => {
  const YUSUF_DROPPED = { ...YUSUF, birthYear: 0 };
  const DROPPED_TEXT = timelineSameAgeDroppedText(YUSUF.relationship, 'Yusuf');

  function overviewWithYusufDropped(personId) {
    const key = personId ?? 'p1';
    if (key === 'p1') {
      return { person: NADIA, years: ROWS_OF.p1, lineage: [NADIA, SAMI, YUSUF_DROPPED] };
    }
    if (key === 'p4') {
      return { person: YUSUF_DROPPED, years: ROWS_OF.p4, lineage: [YUSUF_DROPPED] };
    }
    return overviewFor(personId);
  }

  beforeEach(() => {
    getLifeline.mockReset();
    getLifeline.mockImplementation((personId) => Promise.resolve(overviewWithYusufDropped(personId ?? null)));
  });

  it('names him with one line, on the list of ages -- FR-013\'s own words, quoted by spec\'s acceptance scenario', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    expect(has(pane, 'same-age-notices')).toBe(true);
    expect(textsIn(pane.findByProps({ testID: 'same-age-notice-text-2' }))).toEqual([DROPPED_TEXT]);
  });

  it('fades his face and refuses to let it be chosen', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    // Nadia and Sami are chosen (FR-003's own "all chosen at first"); Yusuf's own column never
    // carries a tick, however the underlying state defaults it.
    expect(chosenColumns(pane)).toEqual([0, 1]);

    // The refused tap: nothing about the chooser or the list changes.
    const rowsBefore = sameAgeRows(pane);
    await press(pane, 'people-rail-face-p4');
    expect(chosenColumns(pane)).toEqual([0, 1]);
    expect(sameAgeRows(pane)).toEqual(rowsBefore);
  });

  it('fix round 1 (independent review): stays faded even once every other face has been tapped off, when nobody else on the row is chosen either', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    // The reviewer's own trace: ordinary, FR-003-permitted taps (only the dropped column's own
    // tap is refused) leave the *real* `chosen` state with only column 2 (Yusuf, dropped) true --
    // `isLastChosenPerson`/`toggleChosen` (sameYearModel.js) do not know about droppedness, so his
    // column counts as valid "company" for "at least one stays selected" and the taps on Nadia's
    // and Sami's own faces are not refused.
    await press(pane, 'people-rail-face-p1');
    await press(pane, 'people-rail-face-p2');
    expect(chosenColumns(pane)).toEqual([]); // nobody reads as chosen any more (0 and 1 untick;
    // 2 was never tickable at all, per the test above)

    // The bug this fix closes: without it, `anyChosen` is now false, so `PeopleRail`'s own
    // relative "the rest are dimmed" rule (`anyChosen && !isChosen`) dims nobody at all -- the
    // dropped face would render at full strength here, indistinguishable from an ordinary
    // unchosen one. `alwaysDimmed` must keep it faded regardless.
    expect(flatStyle(pane.findByProps({ testID: 'people-rail-ring-2' })).opacity).toBeLessThan(1);
    // His own column still contributes nothing, even in this state.
    expect(sameAgeRows(pane)).toEqual([]);
  });

  it('excludes his own exclusive age from the list, and never gives his column a card or a count on a shared age', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    // Nadia's (34) and Sami's (27) own exclusive ages are still offered; Yusuf's own (24) is not.
    expect(sameAgeRows(pane)).toEqual([34, 30, 27]);

    const row30 = pane.findByProps({ testID: 'same-age-row-30' });
    expect(textsIn(row30.findByProps({ testID: 'same-age-30-count-0' }))).toEqual(['3']);
    expect(textsIn(row30.findByProps({ testID: 'same-age-30-count-1' }))).toEqual(['5']);
    // No card, and in particular no count, for his own column -- his own `momentCount: 1` at
    // 1966 must never surface here.
    expect(has(row30, 'same-age-30-count-2')).toBe(false);
    expect(has(row30, 'same-age-30-picture-2')).toBe(false);
  });

  it('the age page: FR-013\'s line is said once, in the list, and he gets no row of his own at all', async () => {
    withAge30Memories();
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    getLifelineYear.mockClear();
    await press(pane, 'same-age-row-30');
    await flush();

    // 041 T020 fix round 1 (independent review, Important -- FR-013: "A relative with no birth
    // year saved MUST NOT be shown; **one** line MUST name them and say why"). `SameYearPhotos.js`
    // draws a row per *chosen* column (036 T027: a dimmed row is a drawn row), and both
    // `shownColumns`/`chosenColumns` know nothing of droppedness -- so until this fix Yusuf got a
    // whole second row in the photo area, repeating the very notice the list already carries. The
    // approved `phone-no-birth-year.png` draws no such row: only You and Sami have one.
    expect(has(pane, 'same-year-photos-row-2')).toBe(false);
    expect(has(pane, 'same-year-photos-face-2')).toBe(false);
    expect(has(pane, 'same-year-photos-words-2')).toBe(false);
    expect(has(pane, 'same-year-photos-strip-2')).toBe(false);

    // FR-013's own words, never Same year's "Nothing saved for {year}" cascade (T014's own fix),
    // and now in exactly one place on the whole page.
    expect(textsIn(pane.findByProps({ testID: 'same-year-list-words-2' }))).toEqual([DROPPED_TEXT]);
    expect(textsIn(pane).filter((text) => text === DROPPED_TEXT)).toHaveLength(1);

    // Nadia's and Sami's own rows are untouched by his being dropped -- the fix takes out his
    // column alone, never the dimming or the drawing of anybody else's.
    expect(has(pane, 'same-year-photos-row-0')).toBe(true);
    expect(has(pane, 'same-year-photos-row-1')).toBe(true);
    expect(has(pane, 'same-year-photos-strip-0')).toBe(true);
    expect(has(pane, 'same-year-photos-strip-1')).toBe(true);

    // He is never read at all -- FR-013's own "MUST NOT be shown" reaches the network too, the
    // same floor T013 already keeps for a not-yet-reached age.
    expect(getLifelineYear.mock.calls.some(([id]) => id === 'p4')).toBe(false);
  });

  it('fix round 1: the row fix is display-only -- the chooser still draws him, faded and unchoosable, and the one notice stays', async () => {
    withAge30Memories();
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    // 041 T020 fix round 1: taking his *row* out of the photo area is a display-only filter local
    // to `SameYearPhotos`'s own two people props -- the real `place.chosen` is never written. So
    // the face row on the list of ages still draws him, still faded, still refusing a tap (T014 /
    // T014 fix round 1), and the list of ages still carries FR-013's one line. Asserted here
    // beside the row fix so a later change cannot quietly trade one for the other.
    expect(flatStyle(pane.findByProps({ testID: 'people-rail-ring-2' })).opacity).toBeLessThan(1);
    expect(textsIn(pane.findByProps({ testID: 'same-age-notice-text-2' }))).toEqual([DROPPED_TEXT]);

    const rowsBefore = sameAgeRows(pane);
    await press(pane, 'people-rail-face-p4');
    expect(chosenColumns(pane)).toEqual([0, 1]);
    expect(sameAgeRows(pane)).toEqual(rowsBefore);

    // ...and opening an age from there still leaves him without a row of his own.
    await press(pane, 'same-age-row-30');
    await flush();
    expect(has(pane, 'same-year-photos-row-2')).toBe(false);
  });

  it('"Show all" never counts him -- narrowed to Sami alone, it offers "Show both", not "Show all three"', async () => {
    withAge30Memories();
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    await press(pane, 'same-age-30-tap-1'); // Sami's own card
    await flush();

    expect(has(pane, 'same-age-show-everyone')).toBe(true);
    expect(textsIn(pane.findByProps({ testID: 'same-age-show-everyone' })))
      .toEqual([timelineShowAllChosenText(2)]);
  });
});

// ---------------------------------------------------------------------------------------------
// 041 T015 (FR-014): the reader with no birth year saved -- Same age says it needs one and offers
// "Add your birth year", which navigates to Profile's edit form; a reader whose profile cannot be
// read, with no node year either, is told the read failed instead, never the ask (R1). Nadia (the
// reader, p1) is given no node birth year the same way T014 drops Yusuf (`birthYear: 0`); Sami and
// Yusuf are untouched, so age 30 (and their own exclusive ages) are still offered, with Nadia
// simply missing from every card and count -- `sameAgeModel.agePeople`'s own floor, never
// `isDropped` (which excludes the reader by construction, FR-013's own notice is not hers).
//
// Fix round 1 (review, Important): a mocked `user` object with no `_etag` is the sparse login
// user, never a real profile read (`AuthContext.js`'s own `fetchProfile` is the only thing that
// ever sets `_etag`) -- so every test below that wants `readerState` to answer
// `NEEDS_BIRTH_YEAR` now carries one, the same way a reader who actually opened Profile once
// would.
//
// Final review fix (Important): the paragraph that used to be here argued the real-session case
// this suite could exercise was only "never wrongly asks while uncertain", because
// `TimelineScreen.js` had no way left to produce `FAILED` from `useAuth()` -- the proactive
// `fetchProfile()` call's own rejection was swallowed with nothing recorded. That was the defect:
// `readerProfileFailed` (set in that same `.catch`) is what makes `FAILED` reachable through the
// real wiring now, not only directly against `ReaderNotice` (still confirmed below, since that
// is the one piece this task owns). The describe block right after this one exercises the real
// wiring end to end.
// ---------------------------------------------------------------------------------------------

describe('041 T015 (FR-014): the reader with no birth year', () => {
  const NADIA_NO_BIRTH_YEAR = { ...NADIA, birthYear: 0 };
  // A real profile read: present, but with no birth date of its own -- the shape that must
  // produce `NEEDS_BIRTH_YEAR`, never a sparse login user mistaken for one.
  const NADIA_PROFILE_NO_BIRTH_DATE = { id: 'viewer-1', name: 'Nadia', _etag: '"1"' };

  function overviewWithNadiaNoBirthYear(personId) {
    const key = personId ?? 'p1';
    if (key === 'p1') {
      return { person: NADIA_NO_BIRTH_YEAR, years: ROWS_OF.p1, lineage: [NADIA_NO_BIRTH_YEAR, SAMI, YUSUF] };
    }
    return overviewFor(personId);
  }

  beforeEach(() => {
    getLifeline.mockReset();
    getLifeline.mockImplementation((personId) => Promise.resolve(overviewWithNadiaNoBirthYear(personId ?? null)));
  });

  it('says it needs the birth year, and offers "Add your birth year", on the list of ages', async () => {
    useAuth.mockReturnValue({
      user: NADIA_PROFILE_NO_BIRTH_DATE, isAuthenticated: true, isLoading: false,
      fetchProfile: jest.fn(() => Promise.resolve({})),
    });
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    expect(has(pane, 'same-age-notices')).toBe(true);
    expect(textsIn(pane.findByProps({ testID: 'same-age-reader-notice-text' })))
      .toEqual([TIMELINE_SAME_AGE_NEEDS_BIRTH_YEAR_TEXT]);
    expect(has(pane, 'same-age-add-birth-year')).toBe(true);
    expect(pane.findByProps({ testID: 'same-age-add-birth-year' }).props.accessibilityLabel)
      .toBe(TIMELINE_ADD_BIRTH_YEAR_TEXT);

    // Sami's and Yusuf's own ages are still listed -- only Nadia's own column is missing from
    // them (FR-013's floor applies here too, never FR-013's own dropped-person notice, which is
    // not about the reader).
    expect(sameAgeRows(pane)).toEqual([30, 27, 24]);
  });

  it('tapping "Add your birth year" opens Profile\'s edit form at the birth date', async () => {
    useAuth.mockReturnValue({
      user: NADIA_PROFILE_NO_BIRTH_DATE, isAuthenticated: true, isLoading: false,
      fetchProfile: jest.fn(() => Promise.resolve({})),
    });
    const navigation = fakeNavigation();
    const tree = await mount(navigation);
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    await press(pane, 'same-age-add-birth-year');

    expect(navigation.navigate).toHaveBeenCalledWith('Profile', { edit: 'birthDate' });
  });

  it('says the same thing on the age page, without redrawing anybody else\'s dropped notice twice', async () => {
    useAuth.mockReturnValue({
      user: NADIA_PROFILE_NO_BIRTH_DATE, isAuthenticated: true, isLoading: false,
      fetchProfile: jest.fn(() => Promise.resolve({})),
    });
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    await press(pane, 'same-age-row-30'); // Sami's and Yusuf's own shared age
    await flush();

    expect(has(pane, 'same-age-reader-notice')).toBe(true);
    expect(textsIn(pane.findByProps({ testID: 'same-age-reader-notice-text' })))
      .toEqual([TIMELINE_SAME_AGE_NEEDS_BIRTH_YEAR_TEXT]);
    expect(has(pane, 'same-age-add-birth-year')).toBe(true);
    // Nobody is dropped in this fixture (Sami and Yusuf both carry a real birth year), so there is
    // only the one notice -- never a second, dropped-person-shaped one drawn alongside it.
    expect(pane.findAll((n) => n.props?.testID?.startsWith?.('same-age-notice-'))).toHaveLength(0);
  });

  // Final review fix (Important): drives `FAILED` through the real wiring -- the sparse login
  // user (no `_etag`, never read), a node birth year that is also unknown, and a `fetchProfile`
  // that rejects, the one path `TimelineScreen.js`'s own proactive-read effect used to swallow
  // silently. `readerState` already knew what to say for this combination (Task 5's own
  // `sameAgeModel.test.js`); this is the wiring that used to never tell it.
  it('says "Couldn\'t load · Try again" -- never the ask -- when the proactive profile read fails', async () => {
    useAuth.mockReturnValue({
      user: { id: 'viewer-1', name: 'Nadia' }, // sparse login user: no `_etag` at all
      isAuthenticated: true,
      isLoading: false,
      fetchProfile: jest.fn(() => Promise.reject(new Error('network'))),
    });
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    await flush(); // the rejection's own `.catch` lands a tick after `goToSameAge`'s own flush
    const pane = sameAge(tree);

    expect(has(pane, 'same-age-reader-notice')).toBe(true);
    expect(textsIn(pane.findByProps({ testID: 'same-age-reader-notice-text' })))
      .toEqual([TIMELINE_SAME_AGE_LOAD_ERROR_TEXT]);
    // R1's own rule: a failed read is never offered "Add your birth year" -- there may already be
    // a birth year saved that simply could not be read just now.
    expect(has(pane, 'same-age-add-birth-year')).toBe(false);
  });

  // Fix round 1 (review, Important, required test (a)): `authUser` present but `_etag` absent --
  // the sparse login user, never actually read via `fetchProfile` -- must never be mistaken for a
  // real "no birth date" answer. Before the fix this mocked shape (no `_etag`) read straight as
  // `READY`, so `readerState` wrongly said `NEEDS_BIRTH_YEAR` and offered to add a birth year the
  // reader's real, unread profile might already carry. `fetchProfile` here never resolves within
  // this test (a pending promise), so the proactive fetch fix round 2 adds does not itself answer
  // the question for this one -- keeping this test about the instant *before* any read lands,
  // which is `TimelineScreen.sameAge.test.js`'s own next test's job (fix round 2, immediately
  // below).
  it('never wrongly offers the ask from the sparse login user alone -- it is not a real profile read', async () => {
    useAuth.mockReturnValue({
      user: { id: 'viewer-1', name: 'Nadia' }, isAuthenticated: true, isLoading: false,
      fetchProfile: jest.fn(() => new Promise(() => {})), // deliberately never resolves
    });
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    // `readerState` reads this as `LOADING` (not sure yet), the fail-safe default -- never the
    // ask, and never "Couldn't load" either, both of which would be guesses from a user object
    // that never actually answered whether this reader has a birth date.
    expect(has(pane, 'same-age-reader-notice')).toBe(false);
  });

  // Fix round 2 (review, Important): round 1 made `readerProfileStatus` honest, but left a reader
  // who goes straight to Same age without ever opening Profile stuck at `LOADING` forever --
  // `ReaderNotice` draws nothing for `LOADING`, so that reader saw no ask and no "Couldn't load"
  // either, silently, for what is likely the single most common first encounter with this
  // feature. `TimelineScreen.js`'s own fix is to trigger the real profile read itself, once Same
  // age is used, when `_etag` is not yet set.
  //
  // This test is the one place in the suite that needs `useAuth()` to behave like the *real*
  // context rather than a fixed mocked value -- the proactive `fetchProfile()` call has to
  // actually change what the next render of `TimelineScreen` reads back from it, the same way the
  // real `AuthContext.fetchProfile`'s own `setUser(...)` does. `useAuth.mockImplementation` here
  // closes over a real `React.useState` (legal: React does not care that the state lives inside a
  // mocked hook rather than `AuthContext`'s own component, only that the same function is called
  // on every render of the one component using it) so that calling the returned `fetchProfile`
  // schedules a state update -- `TimelineScreen` re-renders with a now-`_etag`-bearing user,
  // exactly as the real context would hand it down.
  it('eventually sees the ask once the proactively triggered profile fetch resolves', async () => {
    useAuth.mockImplementation(() => {
      const [value, setValue] = React.useState({
        user: { id: 'viewer-1', name: 'Nadia' }, // sparse: no `_etag`, no birth date
        isAuthenticated: true,
        isLoading: false,
      });
      return {
        ...value,
        fetchProfile: () => Promise.resolve().then(() => {
          // The real read landing: still no birth date on the profile, but now genuinely read.
          setValue((prev) => ({ ...prev, user: { ...prev.user, _etag: '"1"' } }));
        }),
      };
    });

    const tree = await mount();
    await goToSameAge(tree);
    // `mount`/`goToSameAge` already flush several microtask rounds on their own (enough for the
    // triggered `fetchProfile()`'s own `.then()` to land) -- so by the time this reads the pane,
    // the state update it scheduled has already applied. That is the point of this test: the
    // reader is never left waiting on a read nothing ever triggered, the way round 1 alone left
    // them.
    await flush();
    const pane = sameAge(tree);

    expect(has(pane, 'same-age-reader-notice')).toBe(true);
    expect(textsIn(pane.findByProps({ testID: 'same-age-reader-notice-text' })))
      .toEqual([TIMELINE_SAME_AGE_NEEDS_BIRTH_YEAR_TEXT]);
    expect(has(pane, 'same-age-add-birth-year')).toBe(true);
  });

  it('says nothing at all once the reader\'s own birth year resolves from the profile, as always (FR-008 for this task)', async () => {
    // The ordinary fixture (`DEFAULT_SAME_AGE_AUTH`, every other test in this file): a reader with
    // a real profile birth date is never shown this notice, in this same overview shape.
    useAuth.mockReturnValue(DEFAULT_SAME_AGE_AUTH);
    getLifeline.mockReset();
    getLifeline.mockImplementation((personId) => Promise.resolve(overviewFor(personId ?? null)));
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    expect(has(pane, 'same-age-reader-notice')).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// 041 T015 fix round 1 (review, Important): `ReaderNotice`'s own `FAILED` wording ("Couldn't load
// · Try again", with no "Add your birth year" offer at all), confirmed directly against the
// component rather than through `TimelineScreen.js` -- which, after this same fix round, has no
// way left to *produce* `FAILED` from `useAuth()` (see `TimelineScreen.js`'s own comment: a
// `FAILED` fallback there was already dead code, now removed in favour of the honest `LOADING`
// default). `sameAgeModel.readerState` itself already proves `FAILED` is the right answer for
// `{profileStatus: 'failed', nodeBirthYear: unknown}` (Task 5's own `sameAgeModel.test.js`); this
// confirms the one piece that is this task's own: that `ReaderNotice` draws the right words, and
// no button, for that state.
// ---------------------------------------------------------------------------------------------

describe('041 T015 fix round 1: ReaderNotice\'s own FAILED wording', () => {
  it('says "Couldn\'t load · Try again", with no "Add your birth year" offer', async () => {
    let tree;
    await act(async () => {
      tree = create(
        <ReaderNotice state={SameAgeReaderState.FAILED} onAddBirthYear={jest.fn()} />,
      );
    });

    expect(textsIn(tree.root.findByProps({ testID: 'same-age-reader-notice-text' })))
      .toEqual([TIMELINE_SAME_AGE_LOAD_ERROR_TEXT]);
    expect(tree.root.findAllByProps({ testID: 'same-age-add-birth-year' })).toHaveLength(0);

    await act(async () => { tree.unmount(); });
  });
});

// ---------------------------------------------------------------------------------------------
// 041 T016 (FR-012, FR-016, FR-017): loading and "Couldn't load · Try again" per person, on both
// screens -- the list of ages and the age page -- with the other two people drawn completely
// normally: never faded, drawn empty or counted as 0 because of the one who is loading or
// failed. A successful retry keeps the current age and month.
//
// Two gaps this task closes, both ledgered by earlier reviews:
//  - Task 13's review: the age page's own loading/failed wording (`pageColumnOf`'s LOADING/FAILED
//    branches, and SC-003's "a failed load is never shown as 'Nothing saved'") had never been
//    pinned at the screen level -- only by code reading and `sameAgeModel.test.js`'s own unit
//    tests of `ageGapWording` in isolation.
//  - Task 15's review: no test exercised `readerProfileStatus === LOADING` drawing nothing on
//    the reader's own notice.
//
// The plumbing itself (`ageGapWording`'s FAILED/LOADING cases, `statusByColumn` preference from
// T012) is unchanged by this task -- every test below passed on the first run, which is the
// point: this task's job was to prove the existing wiring actually reaches both screens, not to
// invent new behaviour.
// ---------------------------------------------------------------------------------------------

describe('041 T016 (FR-012, FR-016): a person still loading, on the list of ages', () => {
  function samiStillLoading() {
    getLifeline.mockImplementation((personId) => {
      const key = personId ?? 'p1';
      if (key === 'p2') return new Promise(() => {}); // never lands
      return Promise.resolve(overviewFor(personId ?? null));
    });
  }

  it('says "Loading…" on his card, while Nadia\'s and Yusuf\'s own cards draw normally', async () => {
    samiStillLoading();
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    // Age 27 was only ever Sami's own exclusive age -- with him never resolving, it is not known
    // to be his at all, so it drops off the list the same way an unchosen person's exclusive age
    // does (FR-004's analogue for Same age, already pinned above for a genuinely unchosen person).
    expect(sameAgeRows(pane)).toEqual([34, 30, 24]);

    const row30 = pane.findByProps({ testID: 'same-age-row-30' });
    expect(shows(row30, new RegExp(TIMELINE_SAME_AGE_LOADING_TEXT))).toBe(true);
    // Never drawn as empty: no picture, no count -- and never a silent "0" either.
    expect(has(row30, 'same-age-30-picture-1')).toBe(false);
    expect(has(row30, 'same-age-30-count-1')).toBe(false);

    // The other two still draw their own content, completely unaffected.
    expect(has(row30, 'same-age-30-picture-0')).toBe(true);
    expect(has(row30, 'same-age-30-picture-2')).toBe(true);
    expect(textsIn(row30.findByProps({ testID: 'same-age-30-count-0' }))).toEqual(['3']);
    expect(textsIn(row30.findByProps({ testID: 'same-age-30-count-2' }))).toEqual(['1']);
  });

  it('a loading card falls through to opening the whole age, never a retry', async () => {
    samiStillLoading();
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    // `SameAgeRow`'s own rule: a loading card has nothing of theirs to open yet, so it carries no
    // tap wrapper of its own at all -- a tap on the row reaches `onOpenAge` instead.
    expect(has(pane, 'same-age-30-tap-1')).toBe(false);

    await press(pane, 'same-age-row-30');
    expect(textsIn(pane.findByProps({ testID: 'same-year-header-year' }))).toContain('Age 30');
  });
});

describe('041 T016 (FR-012, FR-016, Scenario: one failed beside two loaded): the list of ages', () => {
  function samiFailed() {
    getLifeline.mockImplementation((personId) => {
      const key = personId ?? 'p1';
      if (key === 'p2') return Promise.reject(new Error('boom'));
      return Promise.resolve(overviewFor(personId ?? null));
    });
  }

  it('says "Couldn\'t load · Try again" on his card, with the other two drawn normally', async () => {
    samiFailed();
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    expect(sameAgeRows(pane)).toEqual([34, 30, 24]); // his own exclusive age (27) is not known

    const row30 = pane.findByProps({ testID: 'same-age-row-30' });
    expect(shows(row30, new RegExp(TIMELINE_SAME_AGE_LOAD_ERROR_TEXT))).toBe(true);
    expect(has(row30, 'same-age-30-picture-1')).toBe(false);
    expect(has(row30, 'same-age-30-count-1')).toBe(false);

    // Nadia and Yusuf, unaffected.
    expect(has(row30, 'same-age-30-picture-0')).toBe(true);
    expect(has(row30, 'same-age-30-picture-2')).toBe(true);
    expect(textsIn(row30.findByProps({ testID: 'same-age-30-count-0' }))).toEqual(['3']);
    expect(textsIn(row30.findByProps({ testID: 'same-age-30-count-2' }))).toEqual(['1']);

    // Never the whole-list failure -- the other two have ages to show (the same R3-shaped
    // distinction Same year's own list keeps for its own "Try again").
    expect(has(pane, 'same-age-ages-error')).toBe(false);
  });

  it('retrying his card fills him in, without disturbing the other two', async () => {
    samiFailed();
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    expect(has(pane, 'same-age-30-tap-1')).toBe(true);

    // The network comes back; the reader presses the failed card itself (FR-012: the words
    // themselves are the retry, the same convention the age page's own row and list keep).
    getLifeline.mockImplementation((personId) => Promise.resolve(overviewFor(personId ?? null)));
    await press(pane, 'same-age-30-tap-1');

    const row30 = pane.findByProps({ testID: 'same-age-row-30' });
    expect(has(row30, 'same-age-30-picture-1')).toBe(true);
    expect(textsIn(row30.findByProps({ testID: 'same-age-30-count-1' }))).toEqual(['5']);
    // His own exclusive age (27) is offered again too, now that he has landed.
    expect(sameAgeRows(pane)).toEqual([34, 30, 27, 24]);
    // Nadia and Yusuf were never disturbed by any of this.
    expect(textsIn(row30.findByProps({ testID: 'same-age-30-count-0' }))).toEqual(['3']);
    expect(textsIn(row30.findByProps({ testID: 'same-age-30-count-2' }))).toEqual(['1']);
  });
});

describe('041 T016 (FR-012, FR-016, FR-017): loading and failed on the age page itself', () => {
  // Both the overview *and* the open age's own year reads are hung/rejected for Sami here --
  // unlike the list of ages, the age page's per-column status is the *combined* one
  // (`statusByColumn`, T012's own fix round 1), so a test that broke only the overview would
  // leave his year reads free to resolve and his column would read content, not loading/failed.
  function samiOnPage(mode) {
    const broken = () => (mode === 'hang' ? new Promise(() => {}) : Promise.reject(new Error('boom')));
    getLifeline.mockImplementation((personId) => {
      const key = personId ?? 'p1';
      if (key === 'p2') return broken();
      return Promise.resolve(overviewFor(personId ?? null));
    });
    getLifelineYear.mockImplementation((personId, year, options = {}) => {
      const key = personId ?? 'p1';
      if (key === 'p2') return broken();
      const memory = AGE_30_MEMORY_OF[key];
      if (!memory || year !== AGE_30_YEAR_OF[key]) {
        return Promise.resolve(
          options.view === 'all'
            ? { moments: [], hiddenTrips: [] }
            : { highlights: [], moreCount: 0, caption: null, gateway: [] },
        );
      }
      if (options.view === 'all') return Promise.resolve({ moments: [memory], hiddenTrips: [] });
      return Promise.resolve({
        highlights: [{ kind: 'moment', moment: memory, reason: null }],
        moreCount: 0,
        caption: null,
        gateway: [],
      });
    });
  }

  // Ledgered gap (Task 13's review): never pinned at the screen level before this task.
  it('says "Loading…" on his row and in the list, with Nadia\'s and Yusuf\'s own rows drawn normally', async () => {
    samiOnPage('hang');
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);
    await press(pane, 'same-age-row-30');
    await flush();

    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-words-1' })))
      .toEqual([TIMELINE_SAME_AGE_LOADING_TEXT]);
    expect(textsIn(pane.findByProps({ testID: 'same-year-list-words-1' })))
      .toEqual([TIMELINE_SAME_AGE_LOADING_TEXT]);
    // Never a retry while merely loading -- there is nothing yet to retry.
    expect(has(pane, 'same-year-photos-retry-1')).toBe(false);
    expect(has(pane, 'same-year-list-retry-1')).toBe(false);
    // Never "Nothing saved" either, which SC-003 forbids for anything but a genuine gap.
    expect(shows(pane.findByProps({ testID: 'same-year-photos-words-1' }), /Nothing saved/))
      .toBe(false);

    // The other two: their photos and their memories, completely unaffected.
    expect(has(pane, 'same-year-photos-strip-0')).toBe(true);
    expect(has(pane, 'same-year-photos-strip-2')).toBe(true);
    expect(shows(pane, /New Year breakfast/)).toBe(true);
    expect(shows(pane, /New Year with the family/)).toBe(true);
    // Sami himself is never drawn as empty: no photo strip of his own either.
    expect(has(pane, 'same-year-photos-strip-1')).toBe(false);
  });

  // Ledgered gap (Task 13's review) and SC-003's own "a failed load is never shown as 'Nothing
  // saved'" clause -- also never pinned at the screen level before this task. Also this task's own
  // required case: one failure beside two loaded people.
  it('says "Couldn\'t load · Try again" on his row and in the list, with a working retry on both', async () => {
    samiOnPage('throw');
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);
    await press(pane, 'same-age-row-30');
    await flush();

    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-words-1' })))
      .toEqual([TIMELINE_SAME_AGE_LOAD_ERROR_TEXT]);
    expect(textsIn(pane.findByProps({ testID: 'same-year-list-words-1' })))
      .toEqual([TIMELINE_SAME_AGE_LOAD_ERROR_TEXT]);
    expect(has(pane, 'same-year-photos-retry-1')).toBe(true);
    expect(has(pane, 'same-year-list-retry-1')).toBe(true);

    // The other two, unaffected.
    expect(has(pane, 'same-year-photos-strip-0')).toBe(true);
    expect(has(pane, 'same-year-photos-strip-2')).toBe(true);
    expect(shows(pane, /New Year breakfast/)).toBe(true);
    expect(shows(pane, /New Year with the family/)).toBe(true);
    expect(has(pane, 'same-year-photos-strip-1')).toBe(false);
  });

  it('a successful retry fills him in without moving the open age or the picked month', async () => {
    samiOnPage('throw');
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);
    await press(pane, 'same-age-row-30');
    await flush();
    await press(pane, 'same-year-list-month-1'); // every real memory here is dated in January

    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-words-1' })))
      .toEqual([TIMELINE_SAME_AGE_LOAD_ERROR_TEXT]);
    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-period' })))
      .toEqual([timelineSameAgeMonthHeadingText(1, 30)]);

    // The network comes back, and the reader presses the words -- FR-012's own retry.
    withAge30Memories();
    getLifeline.mockImplementation((personId) => Promise.resolve(overviewFor(personId ?? null)));
    await press(pane, 'same-year-photos-retry-1');

    // His part fills in...
    expect(has(pane, 'same-year-photos-strip-1')).toBe(true);
    expect(shows(pane, /New Year call/)).toBe(true);
    // ...and the age and the picked month stay exactly where they were -- a successful retry is
    // not a reset to the whole-age/default view.
    expect(textsIn(pane.findByProps({ testID: 'same-year-header-year' }))).toContain('Age 30');
    expect(textsIn(pane.findByProps({ testID: 'same-year-photos-period' })))
      .toEqual([timelineSameAgeMonthHeadingText(1, 30)]);
  });

  it('withholds the age tile\'s own count, and fades none of them, while Sami is loading', async () => {
    samiOnPage('hang');
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);
    await press(pane, 'same-age-row-30');
    await flush();

    await press(pane, 'same-year-header-year');
    await press(pane, 'calendar-view-year'); // the "Age" tab -- ages 24-35

    // `sameAgeModel.ageCalendarCounts`' own global gate: known only once every shown person is
    // ready, never a confident lower number summed from the two who landed (FR-016/FR-017 --
    // "everything shown or counted MUST come only from memories the viewer may see", and a
    // partial audience is the one failure mode with no safe side). So no age tile shows a count
    // at all while Sami is still loading, not even Nadia's and Yusuf's own age 30.
    expect(textsIn(pane.findByProps({ testID: 'calendar-year-tile-30' }))).toEqual(['30']);
    expect(pane.findByProps({ testID: 'calendar-year-tile-30' }).props.accessibilityState.disabled)
      .toBe(false);
    // Nor is anything faded -- nothing is known to be empty while he is still loading, including
    // his own exclusive age (27), not currently listed but not known to be empty either.
    expect(pane.findByProps({ testID: 'calendar-year-tile-27' }).props.accessibilityState.disabled)
      .toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// 041 T016 (ledgered gap, Task 15's review): `readerProfileStatus === LOADING` draws nothing on
// the reader's own notice -- on either screen. Distinct from the existing T015 coverage (which
// exercises the same `LOADING` branch only indirectly, through a sparse login user with no
// `_etag`): this pins it directly, through `useAuth().isLoading`, the other route
// `TimelineScreen.js` reads the same status from.
// ---------------------------------------------------------------------------------------------

describe('041 T016 (ledgered gap): readerProfileStatus === LOADING draws nothing', () => {
  const NADIA_NO_BIRTH_YEAR = { ...NADIA, birthYear: 0 };

  function overviewWithNadiaNoBirthYear(personId) {
    const key = personId ?? 'p1';
    if (key === 'p1') {
      return {
        person: NADIA_NO_BIRTH_YEAR, years: ROWS_OF.p1, lineage: [NADIA_NO_BIRTH_YEAR, SAMI, YUSUF],
      };
    }
    return overviewFor(personId);
  }

  beforeEach(() => {
    getLifeline.mockReset();
    getLifeline.mockImplementation(
      (personId) => Promise.resolve(overviewWithNadiaNoBirthYear(personId ?? null)),
    );
    useAuth.mockReturnValue({
      user: { id: 'viewer-1', name: 'Nadia' }, // no `_etag`, no birth date: nothing resolved yet
      isAuthenticated: true,
      isLoading: true, // the profile read itself is in flight -- `TimelineScreen.js`'s own LOADING
      fetchProfile: jest.fn(() => new Promise(() => {})),
    });
  });

  it('draws no reader notice on the list of ages', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    expect(has(pane, 'same-age-reader-notice')).toBe(false);
    // Never the ask, and never "Couldn't load" either -- both would be guesses about a read that
    // has not landed yet (the same fail-safe direction `combineStatus` always takes).
    expect(shows(pane, new RegExp(TIMELINE_SAME_AGE_NEEDS_BIRTH_YEAR_TEXT))).toBe(false);
    expect(shows(pane, new RegExp(TIMELINE_SAME_AGE_LOAD_ERROR_TEXT))).toBe(false);
  });

  it('draws no reader notice on the age page either', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    await press(pane, 'same-age-row-30'); // Sami's and Yusuf's own shared age
    await flush();

    expect(has(pane, 'same-age-reader-notice')).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// T017 (`contracts/kept-place.md`): the two scroll offsets -- "the list of ages' and the age
// page's scroll", default top, otherwise kept across a tab switch (FR-018) and Same year's own
// place left untouched.
// ---------------------------------------------------------------------------------------------

describe('041 T017 (contracts/kept-place.md): the list of ages\' own scroll position', () => {
  it('re-applies the list of ages\' own offset every time the Same age pane comes back into view', async () => {
    const scrollToOffset = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
    const tree = await mount();
    await goToSameAge(tree);
    await flush();

    // This mount's own one restore, spent with nothing scrolled yet: a no-op.
    reportContentSize(sameAgeAgesList(tree.root));
    expect(scrollToOffset).not.toHaveBeenCalled();

    reportScroll(sameAgeAgesList(tree.root), 320);
    await goToGenerations(tree);
    scrollToOffset.mockClear();
    await goToSameAge(tree);

    // Coming back re-applies the stored offset directly (the `visible`-based safety net)...
    expect(scrollToOffset).toHaveBeenCalledWith({ offset: 320, animated: false });

    // ...and the one-shot guard was cleared on the way out, so the first content-size-change
    // after the pane is laid out again restores as well.
    scrollToOffset.mockClear();
    reportContentSize(sameAgeAgesList(tree.root));
    expect(scrollToOffset).toHaveBeenCalledWith({ offset: 320, animated: false });

    // Still only once per return.
    scrollToOffset.mockClear();
    reportContentSize(sameAgeAgesList(tree.root));
    expect(scrollToOffset).not.toHaveBeenCalled();

    scrollToOffset.mockRestore();
  });

  it('scrolls nothing when the pane comes back with nothing ever scrolled', async () => {
    const scrollToOffset = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
    const tree = await mount();

    await goToSameAge(tree);
    await goToGenerations(tree);
    await goToSameAge(tree);

    expect(scrollToOffset).not.toHaveBeenCalled();
    scrollToOffset.mockRestore();
  });

  it('never touches Same year\'s own list offset, and vice versa', async () => {
    const scrollToOffset = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
    const tree = await mount();

    await goToSameAge(tree);
    reportScroll(sameAgeAgesList(tree.root), 150);
    await goToGenerations(tree);
    await press(tree.root, 'timeline-mode-same-year');
    await flush();
    scrollToOffset.mockClear();

    // Same year's own list, never scrolled, restores to nothing -- Same age's own 150 never
    // leaked across (041 T017's own "Switching between Same year and Same age leaves each
    // side's place as it was.").
    expect(scrollToOffset).not.toHaveBeenCalled();
    scrollToOffset.mockRestore();
  });
});

describe('041 T017 (contracts/kept-place.md): the age page\'s own scroll position', () => {
  // ⚠ Not tested here: `visible` toggling false-then-true while an age page is open. `SameAge.js`'s
  // own mode switch (`timeline-mode-*`) is drawn only while `openAge === null` (the same rule
  // `SameYear.js` keeps for its own switch -- `showingModeSwitch`'s own T007 comment states it),
  // so `tabMode` -- and so `showingSameAge`/`visible` -- cannot change while an age page is on
  // screen: there is nothing left to press. `TimelineScreen.sameYear.test.js` does not test this
  // path for the year page either, for the identical reason (its own "keeps the year list's
  // place" test says so explicitly: "`visible` never changed here"). The `visible`-based restore
  // wiring is still built, to match that file's own structure and for the same "builds for
  // symmetry/completeness" reason -- see this task's own report.

  it('keeps the age page\'s own place through "Back to ages" and straight back into the same age', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);
    await press(pane, 'same-age-row-30');
    await flush();

    reportScroll(sameAgeYearScroll(tree.root), 420);
    await press(pane, 'same-year-header-back');
    scrollTo.mockClear();
    await press(pane, 'same-age-row-30');
    await flush();
    reportContentSize(sameAgeYearScroll(tree.root));

    // T017's own rule, read off `useSameYearPlace.js`'s existing one: "changes" is measured
    // against the last age *opened*, so going back to the list and straight into the same age is
    // not an age change and keeps the place.
    expect(scrollTo).toHaveBeenCalledWith({ y: 420, animated: false });
    scrollTo.mockRestore();
  });

  it('opens a genuinely different age at the top of its own list', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);
    await press(pane, 'same-age-row-30');
    await flush();

    reportScroll(sameAgeYearScroll(tree.root), 300);
    scrollTo.mockClear();

    // `SameYearHeader.js`'s own shared control, reused verbatim here (see `SameAge.js`'s header).
    await press(pane, 'same-year-header-next');
    await flush();

    // A genuinely different age (34, Nadia's own) starts at the top, even though nothing told
    // this `ScrollView` to unmount.
    expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: false });

    scrollTo.mockRestore();
  });
});

// ---------------------------------------------------------------------------------------------
// T017 (`contracts/kept-place.md`): "A value that cannot be honoured is dropped silently: a
// dropped person as `only`..."
// ---------------------------------------------------------------------------------------------

describe('041 T017 (contracts/kept-place.md): a dropped person can never be shown alone', () => {
  const YUSUF_DROPPED = { ...YUSUF, birthYear: 0 };

  // 041 T020 fix round 1 (independent review, Important) rewrote this test's own route.
  //
  // Until that fix, `SameYearPhotos.js` drew a row -- and so a `same-year-photos-face-{column}`
  // control -- for every *chosen* column, dropped or not, and tapping a dropped person's own face
  // there reached `place.showOnlyPerson` unguarded. That was the route this test used. It is gone:
  // FR-013's "MUST NOT be shown" now keeps a dropped column out of the photo area altogether
  // (`SameAge.js`'s own `shownForPhotos`/`chosenForPhotos`), which is a strictly better answer
  // than catching the tap afterwards -- there is no longer a control to tap.
  //
  // So every *direct* route to `only = <a dropped column>` is now closed by construction: the list
  // of ages gives a dropped column no card (`buildAgeRows` draws an untappable `emptyCard` for it),
  // the photo area gives it no row, and `SameYearList` gives it no memory row to tap a face on
  // (its year is never read, so it has no memories). The effect under test is therefore no longer
  // a catcher of taps but a guard on the one path left: a column that *becomes* dropped while
  // `only` already names it. `closeYear` clears `only`, so that cannot happen across a trip back
  // to the list -- it needs the line to change while the age is still open, which is exactly the
  // in-flight switch the next describe block below pins as genuinely reachable.
  it('clears `only` when the column it names becomes dropped under an open age', async () => {
    let resolveSwitch;
    getLifelineChain.mockImplementation((personId, path) => {
      if (Array.isArray(path) && path.length > 0) {
        // The switch's own fetch, left pending so it can resolve only once an age is open and
        // narrowed to the very column it is about to drop.
        return new Promise((resolve) => { resolveSwitch = resolve; });
      }
      return Promise.resolve({
        steps: [
          { person: NADIA, father: SAMI, mother: YUSUF },
          { person: SAMI, father: null, mother: null },
        ],
        path: ['father'],
      });
    });

    withAge30Memories();
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    // The switch starts, still on the list of ages; its fetch does not resolve yet.
    await press(pane, 'people-rail-mother-0');

    // Sami's own card at the shared age narrows to him alone -- `only` is now column 1.
    await press(pane, 'same-age-30-tap-1');
    await flush();
    expect(has(pane, 'same-age-show-everyone')).toBe(true); // genuinely narrowed, not vacuous
    expect(has(pane, 'same-year-photos-row-1')).toBe(true);

    // The switch resolves, and the person now standing in column 1 has no birth year at all --
    // `only` names a dropped column, the state `contracts/kept-place.md` says must be dropped
    // silently.
    await act(async () => {
      resolveSwitch({
        steps: [
          { person: NADIA, father: SAMI, mother: YUSUF },
          { person: YUSUF_DROPPED, father: null, mother: null },
        ],
        path: ['mother'],
      });
      await flush();
    });

    // Back to everyone chosen. The sharpest signal is the **list**, which is deliberately given
    // the unfiltered `data.shown` (so FR-013's one line still has somewhere to be drawn): with
    // `only` still naming column 1, `shownColumns` collapses that list to the dropped person
    // alone -- a page whose every memory has vanished, which is exactly the partial state
    // `contracts/kept-place.md` forbids. Cleared, the list is the reader's own again.
    //
    // Verified discriminating: with the `isDropped(...)` guard in `SameAge.js` disabled, this
    // assertion fails while the two below still pass (the photo rows are drawn from `chosen`,
    // which keeps the reader either way, and "Show all" words itself to `''` for a lone chosen
    // person either way) -- so it is the one that actually pins the guard.
    expect(shows(pane.findByProps({ testID: 'same-year-list' }), /New Year breakfast/)).toBe(true);

    expect(has(pane, 'same-age-show-everyone')).toBe(false);
    expect(has(pane, 'same-year-photos-row-0')).toBe(true);
    expect(has(pane, 'same-year-photos-row-1')).toBe(false);
  });

  it('gives a dropped column no face to tap in the photo area at all (T020 fix round 1)', async () => {
    getLifeline.mockReset();
    getLifeline.mockImplementation((personId) => {
      const key = personId ?? 'p1';
      if (key === 'p1') {
        return Promise.resolve({ person: NADIA, years: ROWS_OF.p1, lineage: [NADIA, SAMI, YUSUF_DROPPED] });
      }
      if (key === 'p4') {
        return Promise.resolve({ person: YUSUF_DROPPED, years: ROWS_OF.p4, lineage: [YUSUF_DROPPED] });
      }
      return Promise.resolve(overviewFor(personId));
    });

    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);
    await press(pane, 'same-age-row-30'); // Nadia's and Sami's own shared age
    await flush();

    // The route this test used before the fix. There is now nothing there to press -- which is
    // why the guard above is a guard and no longer a catcher.
    expect(has(pane, 'same-year-photos-face-2')).toBe(false);
    expect(has(pane, 'same-age-show-everyone')).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// T017 (`contracts/kept-place.md`): the father/mother switch's own "keeps `age`, otherwise opens
// the nearest lower age with something" -- see this task's own report for why today's UI (the
// switch only ever renders while `openAge === null`, the same structural choice `SameYear.js`
// makes for its own rail) leaves the "otherwise" branch untriggerable through a rendered tap;
// `sameAgeModel.test.js`'s own `ageAfterLineChange`/`everyChosenPersonReady` suites cover the
// rule itself in full. This is the one case that *is* reachable today: a real switch while
// nothing is open must never misbehave.
// ---------------------------------------------------------------------------------------------

describe('041 T017 (contracts/kept-place.md): a real father/mother switch while nothing is open', () => {
  it('changes the columns and opens nothing -- there was no open age for the line change to move', async () => {
    getLifelineChain.mockImplementation((personId, path) => {
      const branch = Array.isArray(path) ? path[0] : undefined;
      const second = branch === 'mother' ? YUSUF : SAMI;
      return Promise.resolve({
        steps: [
          { person: NADIA, father: SAMI, mother: YUSUF },
          { person: second, father: null, mother: null },
        ],
        path: (Array.isArray(path) && path.length > 0) ? path : ['father'],
      });
    });

    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    // The father branch, resolved by default: Nadia and Sami.
    expect(sameAgeRows(pane)).toEqual([34, 30, 27]);

    await press(pane, 'people-rail-mother-0');
    await flush();

    // The line changed to Nadia and (this fixture's stand-in) Yusuf -- the columns genuinely
    // moved, which is what makes this a real switch and not a no-op.
    expect(sameAgeRows(pane)).toEqual([34, 30, 24]);

    // Still on the list of ages: nothing was open when the switch was pressed, so the kept-place
    // rule has nothing to move, and nothing opened on its own.
    expect(has(pane, 'same-age-ages')).toBe(true);
    expect(has(pane, 'same-age-year-scroll')).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// T017 fix round 1 (independent review, Important): the one genuinely racy path -- a switch
// started while on the list, resolving only after a row has since been tapped and an age is
// open under it -- must never close that age on the strength of a vacuously "ready" empty set.
// ---------------------------------------------------------------------------------------------

describe('041 T017 fix round 1 (independent review): the racy in-flight-switch path', () => {
  it('never closes the open age when the new line resolves to nobody with a known birth year', async () => {
    let resolveSwitch;
    getLifelineChain.mockImplementation((personId, path) => {
      if (Array.isArray(path) && path.length > 0) {
        // The switch's own fetch -- deliberately left pending, so it can be resolved only once
        // an age is already open under it (the race).
        return new Promise((resolve) => { resolveSwitch = resolve; });
      }
      return Promise.resolve({
        steps: [
          { person: NADIA, father: SAMI, mother: YUSUF },
          { person: SAMI, father: null, mother: null },
        ],
        path: ['father'],
      });
    });

    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    // Still on the list: the switch starts the fetch, which does not resolve yet.
    await press(pane, 'people-rail-mother-0');
    expect(has(pane, 'same-age-ages')).toBe(true);

    // An age is opened while that switch is still in flight -- the race.
    await press(pane, 'same-age-row-30');
    await flush();
    expect(has(pane, 'same-age-year-scroll')).toBe(true);

    // The switch now resolves, to a line whose only shown person has no birth year at all --
    // `agePeople` excludes them, leaving nobody to check. Before this fix,
    // `everyChosenPersonReady` read `[].every(...)` as vacuously `true`, the gate passed,
    // `ageAfterLineChange` found no age anywhere and answered `null`, and the settle effect
    // called `place.closeYear()` -- closing the age the reader had open on the strength of a
    // statement that was only true because there was nobody to check.
    await act(async () => {
      resolveSwitch({
        steps: [{ person: { ...SAMI, birthYear: 0, isSelf: false }, father: null, mother: null }],
        path: ['mother'],
      });
    });
    await flush();
    await flush();

    // Still on the age page: the gate never passed, so the kept-place rule never acted at all.
    expect(has(pane, 'same-age-year-scroll')).toBe(true);
    expect(has(pane, 'same-age-ages')).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// T018 (FR-018): "Switching tabs, opening something in the Journal, or going back to the list of
// ages MUST return to the same age, month, people and open memory; Same year and Same age MUST
// each keep their own place; closing the app MUST start fresh."
//
// T017 already pins the two scroll offsets across the internal Generations/Same year/Same age
// switch (above) and the father/mother switch. What this task adds is the three things that
// switch alone cannot exercise, plus the one thing nothing here has pinned at all yet:
//
//   1. "Switching tabs" in FR-018's own sense is the bottom tab bar (Journal, Profile, ...), not
//      the Generations/Same year/Same age switch -- and unlike that switch, it can happen with an
//      age genuinely open (the switch itself is hidden the moment one is, so there is nothing to
//      press). `TimelineScreen.js` never unmounts on it (`AppNavigator.js`'s `MainTabs` sets no
//      `unmountOnBlur`, see that file's own header, "033 T016"), and `refreshOnFocus` deliberately
//      returns early for Same age (that function's own comment: "Same age has no refresh-on-focus
//      of its own yet") -- so the proof that this returns to the same place is that firing the
//      tab's own 'focus' event touches nothing at all.
//   2. "Opening something in the Journal" was already proven to navigate correctly (041 T009's
//      own "Open in Journal" describe block, above); what was missing is the other half FR-018
//      itself states -- confirming the screen is left exactly as it was, the way
//      `TimelineScreen.sameYear.test.js`'s own "leaves Same year exactly where it was" test
//      already pins for Same year.
//   3. "Same year and Same age MUST each keep their own place" is already structurally true
//      (each is its own `useSameYearPlace()` instance, per this task's own brief) and T017's own
//      scroll test ("never touches Same year's own list offset, and vice versa") already proves
//      it for scroll -- but nothing before this task pinned it for the chosen people themselves.
//   4. "Closing the app MUST start fresh" has no code of its own to test (nothing here is
//      persisted -- `SameAge.js`'s own `useSameYearPlace` holds no storage) -- so the test is the
//      absence of any carry-over: tear a tree down, mount a fresh one, and check it is back to
//      the defaults.
// ---------------------------------------------------------------------------------------------

describe('041 T018 (FR-018): switching tabs (the bottom tab bar) away from Same age and back', () => {
  it('keeps the open age, the chosen people and the scroll offset when the Timeline tab regains focus', async () => {
    withAge30Memories();
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    const navigation = fakeNavigation();
    const tree = await mount(navigation);
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    // Leave Yusuf out -- only Nadia and Sami chosen -- so a bleed back to "everyone" after the
    // focus event would be visible, not just a scroll number.
    await press(pane, 'people-rail-face-p4');
    expect(chosenColumns(pane)).toEqual([0, 1]);

    await press(pane, 'same-age-row-30');
    await flush();
    reportScroll(sameAgeYearScroll(tree.root), 250);

    getLifeline.mockClear();
    getLifelineYear.mockClear();
    scrollTo.mockClear();

    // The bottom tab bar's own equivalent of switching away (to Journal, to Profile) and back:
    // React Navigation fires 'focus' on return, and nothing here ever unmounts.
    await navigation.emit('focus');

    expect(textsIn(pane.findByProps({ testID: 'same-year-header-year' }))).toContain('Age 30');
    // Yusuf (column 2) is still left out -- a row for him at all, even dimmed, would mean the
    // chosen set silently reverted to "everyone".
    expect(has(pane, 'same-year-photos-row-0')).toBe(true);
    expect(has(pane, 'same-year-photos-row-1')).toBe(true);
    expect(has(pane, 'same-year-photos-row-2')).toBe(false);
    // Nothing was read again and nothing was scrolled -- Same age simply did not react to the
    // focus event, which is why there was nothing that could have moved it off this place.
    expect(getLifeline).not.toHaveBeenCalled();
    expect(getLifelineYear).not.toHaveBeenCalled();
    expect(scrollTo).not.toHaveBeenCalled();

    scrollTo.mockRestore();
  });
});

describe('041 T018 (FR-018): "Open in Journal" leaves Same age exactly where it was', () => {
  it('keeps the open age, the open memory panel and the chosen people after the navigation call', async () => {
    withAge30Memories();
    JournalApi.getEntry.mockResolvedValue({
      id: 'e-n-2022', journalId: 'j1', userId: 'viewer-1', date: '2022-01-08', datePrecision: 'day',
      createdAt: '2022-01-08T09:00:00.000Z', visibility: 'family',
      location: { lat: 31.95, lng: 35.93, name: 'Amman' },
      contentBlocks: [{ id: 'b1', type: 'text', content: 'Breakfast, just us.' }],
      commentsCount: 0,
    });
    const navigation = fakeNavigation();
    const tree = await mount(navigation);
    await goToSameAge(tree);
    await flush();
    const pane = sameAge(tree);

    await press(pane, 'people-rail-face-p4'); // leave Yusuf out before the age is even opened
    await press(pane, 'same-age-row-30');
    await flush();

    await pressFound(controlIn(rowForTitle(pane, 'New Year breakfast'), 'moment-row-expand'));
    const openControl = pane.findAll(
      (n) => n.props?.accessibilityLabel === TIMELINE_OPEN_IN_JOURNAL_TEXT
        && typeof n.props?.onPress === 'function',
      { deep: false },
    )[0];
    await pressFound(openControl);

    expect(navigation.navigate).toHaveBeenCalledWith('Journal', {
      openMemory: expect.objectContaining({ entryId: 'e-n-2022', returnTo: 'Timeline' }),
    });

    // FR-018: the navigation call itself reads and sets none of this screen's own state (the
    // same pure-navigation `openInJournal` Generations and Same year already share, see
    // `TimelineScreen.js`'s own header, "033 T016") -- so the open age, the open memory panel and
    // the chosen people are all exactly as they were left, with nothing to restore on return.
    expect(textsIn(pane.findByProps({ testID: 'same-year-header-year' }))).toContain('Age 30');
    expect(findAllTestID(pane, 'memory-panel-memory')).toHaveLength(1);
    expect(has(pane, 'same-year-photos-row-2')).toBe(false); // Yusuf: still left out
  });
});

describe('041 T018 (FR-018): Same year and Same age keep each one\'s own place independently', () => {
  it('a choice made on Same age never touches Same year\'s own chosen people, and vice versa', async () => {
    const tree = await mount();
    await goToSameAge(tree);
    await flush();
    await press(sameAge(tree), 'people-rail-face-p4'); // Same age: leave Yusuf out
    expect(chosenColumns(sameAge(tree))).toEqual([0, 1]);

    await goToSameYear(tree);
    await flush();
    await press(sameYear(tree), 'people-rail-face-p2'); // Same year: leave the father out instead
    expect(chosenColumns(sameYear(tree))).toEqual([0, 2]);

    // Same age is untouched by Same year's own choosing...
    expect(chosenColumns(sameAge(tree))).toEqual([0, 1]);

    // ...and the reverse round trip shows neither side moved the other.
    await goToSameAge(tree);
    await flush();
    expect(chosenColumns(sameAge(tree))).toEqual([0, 1]);
    expect(chosenColumns(sameYear(tree))).toEqual([0, 2]);
  });
});

describe('041 T018 (FR-018): closing the app starts fresh', () => {
  it('a fresh mount of Same age starts back at the list of ages, with everyone chosen and nothing scrolled', async () => {
    withAge30Memories();
    const scrollToOffset = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
    const firstTree = await mount();
    await goToSameAge(firstTree);
    await flush();
    const firstPane = sameAge(firstTree);
    await press(firstPane, 'people-rail-face-p4'); // leave Yusuf out
    await press(firstPane, 'same-age-row-30');
    await flush();
    reportScroll(sameAgeYearScroll(firstTree.root), 500);

    // Nothing here is written to disk -- `SameAge.js`'s own `useSameYearPlace` holds no
    // persistence of its own, the same as `SameYear.js`'s (see this file's own T017 header) --
    // so tearing this tree down (the in-memory equivalent of closing the app) and mounting a
    // brand new one is the whole test: there is no code path that could carry state across it.
    act(() => { firstTree.unmount(); });
    const keptIndex = mounted.indexOf(firstTree);
    if (keptIndex >= 0) mounted.splice(keptIndex, 1); // already unmounted; afterEach must not repeat it

    const secondTree = await mount();
    await goToSameAge(secondTree);
    await flush();
    const secondPane = sameAge(secondTree);

    expect(has(secondPane, 'same-age-ages')).toBe(true); // the list, not the age page left open before
    expect(sameAgeRows(secondPane)).toEqual([34, 30, 27, 24]); // everyone chosen again, Yusuf included

    scrollToOffset.mockClear();
    reportContentSize(sameAgeAgesList(secondTree.root));
    expect(scrollToOffset).not.toHaveBeenCalled(); // nothing to restore -- a genuinely fresh start

    scrollToOffset.mockRestore();
  });
});

// ---------------------------------------------------------------------------------------------
// 041 T019 (FR-019): a short iPhone -- the large photo shrinks exactly as Same year's own does.
// ---------------------------------------------------------------------------------------------

/** 041 T019: Same age's own age page reuses `SameYearPhotos.js` directly (T008's own doc), which
 * reads `Dimensions.get('window').height` itself, at render time, through its own
 * `sameYearLargeHeight` -- `SameAge.js` passes it no `windowHeight` prop (there is none to pass:
 * that component takes none, by design, the same as every 036 caller). So there is nothing for
 * this task to wire; what it has to do instead is confirm the inheritance is real, by actually
 * mocking the window's own height and rendering Same age's real page -- not `SameYearPhotos.js`
 * in isolation, which its own suite (`SameYearPhotos.test.js`) already covers for every window
 * height, and not a plain call to `sameYearLargeHeight` on its own, which would prove the
 * function works but say nothing about whether `SameAge.js` actually reaches it. */
describe('041 T019 (FR-019): the large photo shrinks on a short screen, inherited from Same year', () => {
  let getSpy;

  afterEach(() => {
    getSpy?.mockRestore();
    getSpy = undefined;
  });

  // The real implementation, captured once before any test in this block replaces it -- so a
  // call for a dimension other than 'window' (there are none today, but a stub that only ever
  // answers 'window' would be a silent trap for the next caller) still gets a real answer.
  const originalDimensionsGet = Dimensions.get.bind(Dimensions);

  function mockWindowHeight(height) {
    getSpy = jest.spyOn(Dimensions, 'get').mockImplementation((dim) => (
      dim === 'window' ? { width: 320, height } : originalDimensionsGet(dim)
    ));
  }

  function largePhotoHeight(pane) {
    return StyleSheet.flatten(
      pane.findByProps({ testID: 'same-year-photos-large' }).props.style,
    ).height;
  }

  it("is clamped near the short end on an iPhone SE's own height, and matches Same year's own formula", async () => {
    mockWindowHeight(568); // iPhone SE (1st gen) -- the shortest iPhone this feature still targets
    const pane = await openAge30Page();

    const height = largePhotoHeight(pane);
    expect(height).toBe(sameYearLargeHeight(568, false));
    expect(height).toBeGreaterThanOrEqual(SAME_YEAR_LARGE_MIN_HEIGHT);
    expect(height).toBeLessThan(SAME_YEAR_LARGE_MAX_HEIGHT); // short enough that the clamp bites
  });

  it('is taller on a tall screen than on a short one -- the same shrink Same year already has', async () => {
    mockWindowHeight(568);
    const shortPane = await openAge30Page();
    const shortHeight = largePhotoHeight(shortPane);

    getSpy.mockRestore();
    mockWindowHeight(1024); // a tall iPad-sized window -- iPad layout itself is out of scope
    // (FR-019's own text), but the formula must still respond to a tall *phone* window the same
    // way, and 1024 is comfortably past where the clamp maxes out.
    const tallPane = await openAge30Page();
    const tallHeight = largePhotoHeight(tallPane);

    expect(tallHeight).toBeGreaterThan(shortHeight);
    expect(tallHeight).toBe(SAME_YEAR_LARGE_MAX_HEIGHT);
  });

  it('still halves for an open memory on a short screen -- the two shrinks compose', async () => {
    mockWindowHeight(568);
    withAge30Memories();
    JournalApi.getEntry.mockImplementation((entryId) => Promise.resolve({
      id: entryId, journalId: 'j1', userId: 'viewer-1', date: '2022-01-08', datePrecision: 'day',
      createdAt: '2022-01-08T09:00:00.000Z', visibility: 'family',
      contentBlocks: [{ id: 'b1', type: 'text', content: 'Breakfast, just us.' }],
      commentsCount: 0,
    }));
    const pane = await openAge30Page();
    const full = largePhotoHeight(pane);

    await pressFound(controlIn(rowForTitle(pane, 'New Year breakfast'), 'moment-row-expand'));

    expect(largePhotoHeight(pane)).toBe(Math.round(full / 2));
  });
});

// ---------------------------------------------------------------------------------------------
// FR-008: Generations and Same year keep their own switch label and tab.
// ---------------------------------------------------------------------------------------------

describe('041 T007 (FR-008): Generations and Same year are untouched', () => {
  it('still offers the Same age tab, last, from Generations', async () => {
    const tree = await mount();
    expect(has(tree.root, 'timeline-mode-same-age')).toBe(true);
    expect(textsIn(tree.root.findByProps({ testID: 'timeline-mode-same-age' })))
      .toEqual([TIMELINE_SAME_AGE_TAB_TEXT]);
  });

  it('opens on Generations, with its own years, and never reads Same age\'s extra columns', async () => {
    const tree = await mount();
    expect(getLifeline.mock.calls.map(([id]) => id ?? 'me')).toEqual(['me']);
  });
});
