/**
 * 036 T012 -- the **Generations · Same year** switch, and Same year mounted once and then only
 * hidden (FR-001, FR-002, FR-003, FR-029, SC-005, User Story 1 Scenario 7).
 *
 * <p>
 * This is the first task that puts the two sides of the Timeline tab on screen together, so what
 * is pinned here is mostly about the <i>join</i> rather than about either side's own content
 * (which `SameYearYears.test.js`, `PeopleRail.test.js`, `useSameYearData.test.js` and
 * `useSameYearPlace.test.js` already pin on their own):
 * </p>
 * <ul>
 *   <li><b>FR-001</b>: the switch offers Generations and Same year and nothing else -- "Same age
 *   MUST NOT be offered" -- and the tab still opens on Generations with the reader's own years;</li>
 *   <li><b>FR-003</b>: on Same year a face tap <i>chooses or leaves out</i>, which is a different
 *   meaning from Generations' own tap (it opens that person's years) -- pinned both as behaviour
 *   (their cards and their years leave the list) and as what a screen reader is told, which is
 *   T008's own cross-task flag;</li>
 *   <li><b>FR-029 / SC-005</b>: each side keeps its own place across a switch. <b>The test for
 *   this does not assert that a mount-once-hide pattern is used</b> -- it asserts the property
 *   that pattern exists for, in the one way a remount cannot fake: a remounted `useSameYearData`
 *   starts with an empty cache and re-reads every overview, so <i>counting the reads</i> across a
 *   round trip proves the subtree was never torn down. The chosen people and the chosen depth are
 *   checked alongside it, so a future change that kept the component mounted but reset its state
 *   would still fail.</li>
 *   <li><b>refresh on tab focus</b> (research R8, `useSameYearData`'s own `refresh`): the active
 *   side is re-read and the other side is not. See the judgment call recorded below on what
 *   "refresh" means for Generations, which deliberately is <i>not</i> a reload of its overview.</li>
 * </ul>
 *
 * <h3>Why the reads are counted by person rather than by call count alone</h3>
 * <p>
 * Both sides read `GET /lifeline` for the reader, so "was `getLifeline` called again?" cannot by
 * itself say <i>which</i> side did the reading. Same year reads an overview per column -- the
 * reader, the father and the grandfather -- while Generations reads only the one person whose
 * years it is showing. So a call for `p2`/`p4` is Same year's, and only Same year's, which is what
 * every assertion below leans on.
 * </p>
 *
 * Mocks follow `TimelineScreen.faces.test.js`'s own set, for the reasons its header gives.
 */

jest.mock('../../context/AuthContext', () => ({
  __esModule: true,
  // 041 T015 fix round 2: `fetchProfile` is new -- `TimelineScreen.js` now calls it once,
  // proactively, whenever Same age is used (this file's own switch-order test does) and `_etag`
  // is not yet set, so Same age's own reader-state notice can resolve for a reader who never
  // opens Profile. Harmless here (this suite is not about that notice at all), but omitting it
  // would throw "fetchProfile is not a function" the moment that one test switches to Same age.
  useAuth: () => ({
    user: { id: 'viewer-1', name: 'Viewer' },
    isAuthenticated: true,
    fetchProfile: () => Promise.resolve({}),
  }),
}));
jest.mock('../../api/LifelineApi', () => ({
  getLifeline: jest.fn(),
  getLifelineChain: jest.fn(() => Promise.resolve(null)),
  getLifelineYear: jest.fn(),
  // 036 T019: the year page renders the real `MomentRow`/`TripRow`/`ShowAllList`, which import
  // these at module load. Never called by any test here (nothing writes), but a module mock
  // replaces the whole module, so leaving them out would hand those files `undefined`.
  setTimelineMark: jest.fn(),
  clearTimelineMark: jest.fn(),
  hideTrip: jest.fn(),
  unhideTrip: jest.fn(),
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
import { FlatList, ScrollView, Text } from 'react-native';

import {
  dismissCandidate,
  getLifeline,
  getLifelineChain,
  getLifelineYear,
  setTimelineMark,
} from '../../api/LifelineApi';
// 036 T025: one test opens a memory in place, on both sides, and `MemoryPanel` reads the entry.
import { JournalApi } from '../../api/JournalApi';
import TimelineScreen from '../TimelineScreen';
// 036 T019: one test renders this side on its own, to hand it the `visible` prop the screen
// cannot currently reach while a year is open -- see that test's own comment.
import SameYear from '../../components/timeline/sameYear/SameYear';
import {
  TIMELINE_AT_LEAST_ONE_CHOSEN_TEXT,
  TIMELINE_BACK_TO_HIGHLIGHTS_TEXT,
  TIMELINE_FACE_CHOOSES_PERSON_HINT_TEXT,
  TIMELINE_FACE_OPENS_YEARS_HINT_TEXT,
  TIMELINE_GENERATIONS_TAB_TEXT,
  TIMELINE_OPEN_IN_JOURNAL_TEXT,
  TIMELINE_SAME_AGE_TAB_TEXT,
  TIMELINE_SAME_YEAR_BACK_TO_YEARS_TEXT,
  TIMELINE_SAME_YEAR_TAB_TEXT,
  timelineShowAllChosenText,
  timelineWholeOfYearText,
} from '../../components/timeline/timelineWording';

// ---------------------------------------------------------------------------------------------
// The reader's own line: Maria -> Karim -> Khaled, each with one listed year of their own, so
// "whose years are these?" is answerable by the year number alone -- and a year leaves the Same
// year list the moment its one person is left out.
// ---------------------------------------------------------------------------------------------

const MARIA = { personId: 'p1', isSelf: true, name: 'Maria', avatar: null, birthYear: 1985 };
const KARIM = { personId: 'p2', isSelf: false, name: 'Karim', avatar: null, birthYear: 1960 };
const KHALED = { personId: 'p4', isSelf: false, name: 'Khaled', avatar: null, birthYear: 1935 };

const PEOPLE = { p1: MARIA, p2: KARIM, p4: KHALED };

/** One listed year each, all of them after everybody's birth year, so no card is a gap card. */
const YEAR_OF = { p1: 2019, p2: 2018, p4: 2015 };

function overviewFor(personId) {
  const person = personId === null ? MARIA : PEOPLE[personId];
  const year = YEAR_OF[person.personId];
  return {
    person,
    years: [{
      year,
      momentCount: 3,
      isBirthYear: false,
      previewMedia: [{ id: `${person.personId}-${year}`, thumbnailUrl: 'https://x.test/a.jpg' }],
      milestones: [],
    }],
    // A relative's own lineage restarts at them, as the real endpoint answers it.
    lineage: personId === null ? [MARIA, KARIM, KHALED] : [PEOPLE[personId]],
  };
}

const HIGHLIGHTS_YEAR = {
  highlights: [],
  moreCount: 0,
  caption: null,
  gateway: [],
};

// ---------------------------------------------------------------------------------------------
// 036 T019 -- one year all three of them have something in, so a year page can be opened for
// everybody at once (User Story 2 Scenario 1). Each person's memory is titled with their own
// name, so "whose row, whose photo, whose memory is this?" is answerable from the words alone --
// which is the whole of FR-007's assertion.
// ---------------------------------------------------------------------------------------------

const SHARED_YEAR = 2019;

const photoItem = (id) => ({
  id,
  url: `https://x.test/${id}.jpg`,
  thumbnailUrl: `https://x.test/${id}-t.jpg`,
  kind: 'photo',
});

const MEMORY_OF = {
  p1: {
    entryId: 'm-p1',
    title: 'Maria in March',
    date: '2019-03-04',
    datePrecision: 'day',
    media: [photoItem('m-p1-a'), photoItem('m-p1-b')],
    // 036 T025: the reader is Maria, so this one memory is hers to star, hide and open in the
    // Journal -- `authorId` is the field `isOwnMemory` reads.
    authorId: 'viewer-1',
  },
  p2: {
    entryId: 'm-p2',
    title: 'Karim in June',
    date: '2019-06-11',
    datePrecision: 'day',
    media: [photoItem('m-p2-a')],
  },
  p4: {
    entryId: 'm-p4',
    title: 'Khaled in October',
    date: '2019-10-20',
    datePrecision: 'day',
    media: [photoItem('m-p4-a')],
  },
};

/** Karim alone has memories beyond his highlights, so exactly one "and N more" offer is drawn --
 * which makes "whose full list opened?" unambiguous. */
const KARIM_EXTRA = {
  entryId: 'm-p2-x',
  title: 'Karim in August',
  date: '2019-08-02',
  datePrecision: 'day',
  media: [photoItem('m-p2-x')],
};
const MORE_OF = { p1: 0, p2: 1, p4: 0 };

const SHARED_YEAR_ROW = {
  year: SHARED_YEAR,
  momentCount: 2,
  isBirthYear: false,
  previewMedia: [{ id: `shared-${SHARED_YEAR}`, thumbnailUrl: 'https://x.test/a.jpg' }],
  milestones: [],
};

/** The same overview as above, with {@link SHARED_YEAR} added to whoever has not got it already. */
function overviewWithSharedYear(personId) {
  const base = overviewFor(personId);
  if (base.years.some((row) => row.year === SHARED_YEAR)) return base;
  return { ...base, years: [SHARED_YEAR_ROW, ...base.years] };
}

/** Switches both endpoints over to the shared-year world above. Called inside a test, after the
 * default `beforeEach` mocks, so the tests that are about the list of years keep their own
 * one-year-each line (where "whose year is this?" is answerable from the year number alone). */
function withSharedYear() {
  getLifeline.mockImplementation(
    (personId) => Promise.resolve(overviewWithSharedYear(personId ?? null)),
  );
  getLifelineYear.mockImplementation((personId, year, options = {}) => {
    const key = personId ?? 'p1'; // `null` is the reader, who is Maria
    const memory = MEMORY_OF[key];
    if (year !== SHARED_YEAR || !memory) {
      return Promise.resolve(
        options.view === 'all' ? { moments: [], hiddenTrips: [] } : HIGHLIGHTS_YEAR,
      );
    }
    if (options.view === 'all') {
      return Promise.resolve({
        moments: key === 'p2' ? [memory, KARIM_EXTRA] : [memory],
        hiddenTrips: [],
      });
    }
    return Promise.resolve({
      highlights: [{
        kind: 'moment',
        moment: memory,
        reason: { kind: 'starred', dismissKey: `${key}-starred` },
      }],
      moreCount: MORE_OF[key],
      caption: null,
      gateway: [],
    });
  });
}

// ---------------------------------------------------------------------------------------------
// Helpers.
// ---------------------------------------------------------------------------------------------

const flush = () => act(async () => {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
});

/** A navigation object that records its focus listeners, so a test can fire the tab regaining
 * focus the way React Navigation does. */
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

/**
 * Every tree a test has mounted, so {@link afterEach} can take them down again.
 *
 * <p>
 * 036 T019: without this, a tree left mounted goes on answering `VirtualizedList`'s own timers and
 * any late promise during the <i>next</i> test -- and since both sides' lists share the
 * `FlatList`/`ScrollView` prototypes, a spy installed by that next test records the old tree's
 * scrolls as though they were its own. Found while writing T019's scroll tests, which passed when
 * run alone and failed in the suite for exactly that reason. Unmounting closes most of it; a timer
 * already queued cannot be cancelled from here, so the one test that counts <i>zero</i> calls also
 * clears its spy immediately before doing so (see its own comment).
 * </p>
 */
const mounted = [];

function keep(tree) {
  mounted.push(tree);
  return tree;
}

async function mount(navigation) {
  let tree;
  await act(async () => {
    tree = create(<TimelineScreen navigation={navigation || fakeNavigation()} />);
  });
  await flush();
  await flush();
  return keep(tree);
}

const nodeFor = (root, testID) => root.findAllByProps({ testID })[0] || null;
const has = (root, testID) => root.findAllByProps({ testID }).length > 0;

const generations = (tree) => nodeFor(tree.root, 'timeline-generations-pane');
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

/** Which column of a rail carries the ring and tick. */
function chosenColumns(root) {
  const columns = [];
  for (let column = 0; column < 3; column += 1) {
    if (has(root, `people-rail-tick-${column}`)) columns.push(column);
  }
  return columns;
}

/** Whether a pane is the hidden one -- `display: 'none'`, and shut to touches and to a screen
 * reader with it. Read from the pane's own props rather than from the mode, so a pane that is
 * merely off-screen but still interactive would fail. */
function hidden(node) {
  const style = node.props.style;
  const flat = (Array.isArray(style) ? style : [style]).filter(Boolean);
  return flat.some((one) => one && one.display === 'none');
}

/** Same year's own list of years, as row numbers. */
function sameYearRows(root) {
  return root
    .findAll((n) => typeof n.type === 'string' && /^same-year-row-\d+$/.test(n.props?.testID || ''))
    .map((n) => Number(n.props.testID.replace('same-year-row-', '')));
}

/** Which people an overview read was asked for since the last `mockClear`. */
const overviewsRead = () => getLifeline.mock.calls.map(([personId]) => personId ?? 'me');

/** Each side's own list of years, as a test node. */
const generationsYearsList = (root) => nodeFor(root, 'year-list');
const sameYearYearsList = (root) => nodeFor(root, 'same-year-years');

/** Simulates a native list reporting a scroll offset -- the same `nativeEvent.contentOffset`
 * shape a real `onScroll` carries. `react-test-renderer` never fires these itself (there is no
 * native layout pass under Jest), exactly as `TimelineScreen.scroll.test.js` already notes. */
function reportScroll(node, y) {
  act(() => {
    node.props.onScroll({ nativeEvent: { contentOffset: { x: 0, y } } });
  });
}

/** Simulates a native list reporting its content size -- fired whenever its content changes,
 * including right after being laid out again from zero size. */
function reportContentSize(node) {
  act(() => {
    node.props.onContentSizeChange?.(390, 1200);
  });
}

/** Same year's own year page: the `ScrollView` the memory list scrolls in (036 T019). */
const sameYearYearScroll = (root) => nodeFor(root, 'same-year-year-scroll');

/** Every ancestor's type, nearest first -- for asserting what a node is drawn *inside*, which is
 * what the highlights-versus-full-list split is actually about (T017's own cross-task flag). */
function ancestorTypes(node) {
  const types = [];
  let parent = node.parent;
  while (parent) {
    types.push(parent.type);
    parent = parent.parent;
  }
  return types;
}

async function goToSameYear(tree) {
  await press(tree.root, 'timeline-mode-same-year');
}

async function goToGenerations(tree) {
  await press(tree.root, 'timeline-mode-generations');
}

beforeEach(() => {
  getLifeline.mockReset();
  getLifeline.mockImplementation((personId) => Promise.resolve(overviewFor(personId ?? null)));
  getLifelineChain.mockReset();
  // The chain endpoint answers "not there": both sides degrade to the reader's own lineage, which
  // is enough line for three columns and keeps this file about the join rather than about
  // switching parents (`TimelineScreen.faces.test.js` owns that).
  getLifelineChain.mockResolvedValue(null);
  getLifelineYear.mockReset();
  getLifelineYear.mockImplementation((_personId, _year, options = {}) => Promise.resolve(
    options.view === 'all' ? { moments: [], hiddenTrips: [] } : HIGHLIGHTS_YEAR,
  ));
});

afterEach(() => {
  // See `mounted` above: a tree left standing keeps scrolling other tests' spies.
  act(() => {
    mounted.forEach((tree) => tree.unmount());
  });
  mounted.length = 0;
});

// ---------------------------------------------------------------------------------------------
// FR-001: the switch, and what the tab opens on.
// ---------------------------------------------------------------------------------------------

describe('036 T012 / 041 T006 (FR-001): the Generations · Same year · Same age switch', () => {
  // 041 T006: FR-001 now reads "Generations, Same year and Same age" -- Same age is added here,
  // offered third/last, on purpose. This replaces the 036-era test that asserted the opposite
  // ("Same age MUST NOT be offered"), which was correct for 036 and is wrong now.
  it('offers Generations, Same year and Same age, in that order, Same age selectable and last', async () => {
    const tree = await mount();

    const theSwitch = nodeFor(tree.root, 'timeline-mode-switch');
    expect(theSwitch).not.toBeNull();
    expect(textsIn(theSwitch)).toEqual([
      TIMELINE_GENERATIONS_TAB_TEXT,
      TIMELINE_SAME_YEAR_TAB_TEXT,
      TIMELINE_SAME_AGE_TAB_TEXT,
    ]);

    // Selectable: tapping it marks it, and only it, selected -- Generations and Same year's own
    // options are untouched by this (FR-008).
    expect(has(tree.root, 'timeline-mode-same-age')).toBe(true);
    await press(tree.root, 'timeline-mode-same-age');
    expect(nodeFor(tree.root, 'timeline-mode-same-age').props.accessibilityState).toEqual({ selected: true });
    expect(nodeFor(tree.root, 'timeline-mode-generations').props.accessibilityState).toEqual({ selected: false });
    expect(nodeFor(tree.root, 'timeline-mode-same-year').props.accessibilityState).toEqual({ selected: false });
  });

  it('opens on Generations, with the reader\'s own years (033 FR-001)', async () => {
    const tree = await mount();

    expect(tree.root.findByProps({ testID: 'timeline-mode-generations' })
      .props.accessibilityState).toEqual({ selected: true });
    expect(tree.root.findByProps({ testID: 'timeline-mode-same-year' })
      .props.accessibilityState).toEqual({ selected: false });

    // Generations' own list of years is what is on screen...
    expect(has(generations(tree), 'year-row-2019')).toBe(true);
    // ...and Same year has not been mounted at all yet: nothing is read for anybody else.
    expect(sameYear(tree)).toBeNull();
    expect(overviewsRead()).toEqual(['me']);
  });

  it('shows Same year\'s own faces and its own list of cards once it is chosen', async () => {
    const tree = await mount();
    await goToSameYear(tree);

    const pane = sameYear(tree);
    expect(pane).not.toBeNull();
    // Every chosen person's years, newest first (FR-004), one card per column on each row.
    expect(sameYearRows(pane)).toEqual([2019, 2018, 2015]);
    expect(has(pane, 'same-year-2019-card-0')).toBe(true);
    expect(has(pane, 'same-year-2018-card-1')).toBe(true);
    expect(has(pane, 'same-year-2015-card-2')).toBe(true);
    // All three chosen at first (FR-003).
    expect(chosenColumns(pane)).toEqual([0, 1, 2]);
  });

  it('draws Same year as loading on first use, never as "There is nothing yet" (FR-027)', async () => {
    // Same year mounts with an empty cache of its own, whatever Generations has already read, so
    // its very first render has no line and no columns at all. SC-004: an empty list must never
    // be shown as a real emptiness while anything is still in flight.
    const tree = await mount();

    const pending = [];
    getLifeline.mockImplementation((personId) => new Promise((resolve) => {
      pending.push(() => resolve(overviewFor(personId ?? null)));
    }));

    await goToSameYear(tree);

    expect(has(sameYear(tree), 'same-year-years-loading')).toBe(true);
    expect(has(sameYear(tree), 'same-year-years-empty')).toBe(false);

    getLifeline.mockImplementation((personId) => Promise.resolve(overviewFor(personId ?? null)));
    await act(async () => { pending.forEach((land) => land()); });
    await flush();
    await flush();
    await flush();

    expect(sameYearRows(sameYear(tree))).toEqual([2019, 2018, 2015]);
  });
});

// ---------------------------------------------------------------------------------------------
// FR-003: a face tap on Same year chooses or leaves out -- T008's own cross-task flag.
// ---------------------------------------------------------------------------------------------

describe('036 T012 (FR-003): tapping a face on Same year chooses or leaves that person out', () => {
  it('takes the person out of the list, and reads nothing new for them', async () => {
    const tree = await mount();
    await goToSameYear(tree);
    const pane = sameYear(tree);
    getLifeline.mockClear();

    await press(pane, 'people-rail-face-p4');

    expect(chosenColumns(pane)).toEqual([0, 1]);
    // 2015 was Khaled's year alone, so it is no longer a listed year at all (FR-004).
    expect(sameYearRows(pane)).toEqual([2019, 2018]);
    // A tap here means "leave out", never "open their years": nothing is read for anybody.
    expect(overviewsRead()).toEqual([]);

    // And tapping again brings them back -- "any one, two or three" (FR-003).
    await press(pane, 'people-rail-face-p4');
    expect(chosenColumns(pane)).toEqual([0, 1, 2]);
    expect(sameYearRows(pane)).toEqual([2019, 2018, 2015]);
  });

  it('tells a screen reader that a tap chooses, not that it opens years (T008 flag)', async () => {
    const tree = await mount();
    await goToSameYear(tree);

    expect(sameYear(tree).findByProps({ testID: 'people-rail-face-p2' }).props.accessibilityHint)
      .toBe(TIMELINE_FACE_CHOOSES_PERSON_HINT_TEXT);
    // Generations' own rail keeps its own meaning, which is the rail's default.
    expect(generations(tree).findByProps({ testID: 'people-rail-face-p2' }).props.accessibilityHint)
      .toBe(TIMELINE_FACE_OPENS_YEARS_HINT_TEXT);
  });

  it('keeps the last chosen person chosen, and says at least one stays selected', async () => {
    const tree = await mount();
    await goToSameYear(tree);
    const pane = sameYear(tree);

    // More than one chosen: nothing to explain, so no note.
    expect(has(pane, 'people-rail-note')).toBe(false);

    await press(pane, 'people-rail-face-p4');
    await press(pane, 'people-rail-face-p2');

    expect(chosenColumns(pane)).toEqual([0]);
    expect(textsIn(pane.findByProps({ testID: 'people-rail-note' })))
      .toEqual([TIMELINE_AT_LEAST_ONE_CHOSEN_TEXT]);

    // The refused tap: the last chosen person stays chosen, and the list does not empty.
    await press(pane, 'people-rail-face-p1');
    expect(chosenColumns(pane)).toEqual([0]);
    expect(sameYearRows(pane)).toEqual([2019]);
  });

  it('does not show Same year a name-and-life-years caption (prototype years / years-one)', async () => {
    const tree = await mount();
    await goToSameYear(tree);

    expect(has(sameYear(tree), 'people-rail-caption')).toBe(false);
    // Generations keeps its own (FR-033).
    expect(has(generations(tree), 'people-rail-caption')).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------
// FR-029 / SC-005: each side keeps its own place, because neither is ever unmounted.
// ---------------------------------------------------------------------------------------------

describe('036 T012 (FR-029, SC-005): each side keeps its own place across the switch', () => {
  it('keeps both sides in the tree once Same year has been used, hiding the one not shown', async () => {
    const tree = await mount();
    await goToSameYear(tree);

    expect(hidden(generations(tree))).toBe(true);
    expect(hidden(sameYear(tree))).toBe(false);
    // Hidden means shut to touches and to a screen reader too, not merely invisible.
    expect(generations(tree).props.pointerEvents).toBe('none');
    expect(generations(tree).props.accessibilityElementsHidden).toBe(true);

    await goToGenerations(tree);

    // The Same year subtree is still there -- this is the whole of FR-029's mechanism.
    expect(sameYear(tree)).not.toBeNull();
    expect(hidden(sameYear(tree))).toBe(true);
    expect(hidden(generations(tree))).toBe(false);
  });

  it('keeps Generations\' chosen person and its reads across a round trip (Scenario 7)', async () => {
    const tree = await mount();
    await press(generations(tree), 'people-rail-face-p2'); // the father: his years, depth 1
    expect(has(generations(tree), 'year-row-2018')).toBe(true);
    expect(chosenColumns(generations(tree))).toEqual([1]);

    await goToSameYear(tree);
    getLifeline.mockClear();
    await goToGenerations(tree);

    // The person chosen there and the years underneath are as they were left...
    expect(chosenColumns(generations(tree))).toEqual([1]);
    expect(has(generations(tree), 'year-row-2018')).toBe(true);
    expect(has(generations(tree), 'year-row-2019')).toBe(false);
    // ...and nothing was read again, which a remount could not have avoided.
    expect(overviewsRead()).toEqual([]);
  });

  it('keeps Same year\'s own chosen people across a round trip, and never re-reads them', async () => {
    const tree = await mount();
    await goToSameYear(tree);
    await press(sameYear(tree), 'people-rail-face-p4'); // leave the grandfather out
    expect(sameYearRows(sameYear(tree))).toEqual([2019, 2018]);

    getLifeline.mockClear();
    await goToGenerations(tree);
    await goToSameYear(tree);

    // The chosen people are exactly as they were left (FR-029)...
    expect(chosenColumns(sameYear(tree))).toEqual([0, 1]);
    expect(sameYearRows(sameYear(tree))).toEqual([2019, 2018]);
    // ...and a freshly mounted `useSameYearData` would have re-read every column's overview here,
    // so an empty call list is the proof that the subtree was hidden rather than torn down.
    expect(overviewsRead()).toEqual([]);
  });

  it('keeps each side\'s own place separately -- choosing on one does not touch the other', async () => {
    const tree = await mount();
    await press(generations(tree), 'people-rail-face-p2'); // Generations: depth 1

    await goToSameYear(tree);
    await press(sameYear(tree), 'people-rail-face-p2');    // Same year: leave the father out

    expect(chosenColumns(sameYear(tree))).toEqual([0, 2]);
    // Generations is untouched by Same year's own choosing, and vice versa.
    expect(chosenColumns(generations(tree))).toEqual([1]);
    expect(has(generations(tree), 'year-row-2018')).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------
// FR-029, fix round 1 (review Important 1): the scroll offset of a list inside a hidden pane.
// ---------------------------------------------------------------------------------------------

describe('036 T012 (FR-029): each side\'s list scroll survives being hidden and shown again', () => {
  // Why these tests exist at all: a `display: 'none'` pane is laid out at zero size and its
  // children are not laid out, so whether the *native* `FlatList` keeps its own scroll offset
  // across a switch needs a real device to answer. What can be pinned here is the safety net --
  // that the stored offset is re-applied every time a pane comes back into view, and not merely
  // once on the mount that happened long before the reader ever switched. Both sides store the
  // offset correctly either way (nothing unmounts); the bug this guards against is nobody ever
  // re-applying it.
  //
  // `FlatList.prototype.scrollToOffset` is spied on the way `TimelineScreen.scroll.test.js`
  // already spies on it. Both sides' lists share that prototype, so each test scrolls only one
  // side and leaves the other at 0, where the restore is skipped entirely -- the offset in the
  // assertion is therefore unambiguously the side under test.

  it('re-applies Same year\'s own list offset every time that pane comes back into view', async () => {
    const scrollToOffset = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
    const tree = await mount();
    await goToSameYear(tree);

    // This mount's own one restore, spent with nothing scrolled yet: a no-op, as it should be.
    reportContentSize(sameYearYearsList(tree.root));
    expect(scrollToOffset).not.toHaveBeenCalled();

    reportScroll(sameYearYearsList(tree.root), 320);
    await goToGenerations(tree);
    scrollToOffset.mockClear();
    await goToSameYear(tree);

    // Coming back re-applies the stored offset directly...
    expect(scrollToOffset).toHaveBeenCalledWith({ offset: 320, animated: false });

    // ...and the one-shot guard was cleared on the way out, so the first content-size-change after
    // the pane is laid out again restores as well. That second path is the one that matters if
    // `display: 'none'` really does drop the native offset: the list comes back from zero size,
    // which is itself a content-size change.
    scrollToOffset.mockClear();
    reportContentSize(sameYearYearsList(tree.root));
    expect(scrollToOffset).toHaveBeenCalledWith({ offset: 320, animated: false });

    // Still only once per return, though: more rows settling must never fight a reader who has
    // already started scrolling somewhere else.
    scrollToOffset.mockClear();
    reportContentSize(sameYearYearsList(tree.root));
    expect(scrollToOffset).not.toHaveBeenCalled();

    scrollToOffset.mockRestore();
  });

  it('re-applies Generations\' years list offset every time that pane comes back into view', async () => {
    const scrollToOffset = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
    const tree = await mount();

    reportContentSize(generationsYearsList(tree.root)); // this mount's one restore, nothing scrolled
    expect(scrollToOffset).not.toHaveBeenCalled();

    reportScroll(generationsYearsList(tree.root), 240);
    await goToSameYear(tree);
    scrollToOffset.mockClear();
    await goToGenerations(tree);

    expect(scrollToOffset).toHaveBeenCalledWith({ offset: 240, animated: false });

    scrollToOffset.mockClear();
    reportContentSize(generationsYearsList(tree.root));
    expect(scrollToOffset).toHaveBeenCalledWith({ offset: 240, animated: false });

    scrollToOffset.mockClear();
    reportContentSize(generationsYearsList(tree.root));
    expect(scrollToOffset).not.toHaveBeenCalled();

    scrollToOffset.mockRestore();
  });

  it('scrolls nothing at all when a side comes back with nothing ever scrolled', async () => {
    const scrollToOffset = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
    const tree = await mount();

    await goToSameYear(tree);
    await goToGenerations(tree);
    await goToSameYear(tree);

    // A list already at the top is restored by doing nothing -- no pointless native scroll-to-zero
    // on every switch, on either side.
    expect(scrollToOffset).not.toHaveBeenCalled();
    scrollToOffset.mockRestore();
  });

  it('keeps each side\'s stored offset to itself across a switch', async () => {
    const scrollToOffset = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
    const tree = await mount();

    reportScroll(generationsYearsList(tree.root), 240);
    await goToSameYear(tree);
    reportContentSize(sameYearYearsList(tree.root));
    reportScroll(sameYearYearsList(tree.root), 320);

    scrollToOffset.mockClear();
    await goToGenerations(tree);
    // Generations' own 240, never Same year's 320.
    expect(scrollToOffset.mock.calls.map(([arg]) => arg.offset)).toEqual([240]);

    scrollToOffset.mockClear();
    await goToSameYear(tree);
    expect(scrollToOffset.mock.calls.map(([arg]) => arg.offset)).toEqual([320]);

    scrollToOffset.mockRestore();
  });

  // Fix round 2 (review): the one way the safety net above could be silently defeated. Yoga lays a
  // `display: 'none'` node out at zero size and does not lay its children out at all, so the
  // hidden list's content size can collapse to nothing; a platform that then clamps its
  // `contentOffset` to 0 reports that as an ordinary `onScroll` with `y: 0` -- **while hidden**. A
  // handler that stored it unconditionally would overwrite the reader's real offset with zero
  // before the restore above ever got to use it, and every test above would still pass, because
  // the restore itself is working perfectly: it would simply be restoring 0.
  //
  // These two tests pin the guard directly, one per side: a scroll reported while a pane is hidden
  // is discarded, so what comes back is still the offset the reader left behind.

  it('ignores a scroll reported while Same year is hidden, keeping the offset the reader left', async () => {
    const scrollToOffset = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
    const tree = await mount();
    await goToSameYear(tree);

    reportScroll(sameYearYearsList(tree.root), 320);
    await goToGenerations(tree);
    expect(hidden(sameYear(tree))).toBe(true);

    // The platform clamping the hidden, zero-sized list back to the top.
    reportScroll(sameYearYearsList(tree.root), 0);

    scrollToOffset.mockClear();
    await goToSameYear(tree);
    // 320, not 0: the clamp report was discarded rather than stored.
    expect(scrollToOffset).toHaveBeenCalledWith({ offset: 320, animated: false });

    // And the content-size-change path behind it restores the same value, not 0.
    scrollToOffset.mockClear();
    reportContentSize(sameYearYearsList(tree.root));
    expect(scrollToOffset).toHaveBeenCalledWith({ offset: 320, animated: false });

    scrollToOffset.mockRestore();
  });

  it('ignores a scroll reported while Generations is hidden, keeping the offset the reader left', async () => {
    const scrollToOffset = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
    const tree = await mount();

    reportScroll(generationsYearsList(tree.root), 240);
    await goToSameYear(tree);
    expect(hidden(generations(tree))).toBe(true);

    reportScroll(generationsYearsList(tree.root), 0);

    scrollToOffset.mockClear();
    await goToGenerations(tree);
    expect(scrollToOffset).toHaveBeenCalledWith({ offset: 240, animated: false });

    scrollToOffset.mockClear();
    reportContentSize(generationsYearsList(tree.root));
    expect(scrollToOffset).toHaveBeenCalledWith({ offset: 240, animated: false });

    scrollToOffset.mockRestore();
  });
});

// ---------------------------------------------------------------------------------------------
// Refresh when the tab regains focus (research R8).
// ---------------------------------------------------------------------------------------------

describe('036 T012: the tab regaining focus re-reads the side that is showing', () => {
  it('quietly re-reads every column Same year holds, when Same year is showing', async () => {
    const navigation = fakeNavigation();
    const tree = await mount(navigation);
    await goToSameYear(tree);
    getLifeline.mockClear();
    getLifelineYear.mockClear();

    await navigation.emit('focus');

    // Same year's own `refresh()`: the line's overviews, every column of it.
    expect(overviewsRead().sort()).toEqual(['me', 'p2', 'p4']);
    // ...and its place is kept: the list is still there, still all three.
    expect(sameYearRows(sameYear(tree))).toEqual([2019, 2018, 2015]);
    expect(chosenColumns(sameYear(tree))).toEqual([0, 1, 2]);
  });

  it('re-reads the open year on Generations, and does not touch the hidden Same year', async () => {
    const navigation = fakeNavigation();
    const tree = await mount(navigation);
    await goToSameYear(tree);      // mount Same year, so "does not touch it" means something
    await goToGenerations(tree);
    await press(generations(tree), 'year-row-2019');
    getLifeline.mockClear();
    getLifelineYear.mockClear();

    await navigation.emit('focus');

    expect(getLifelineYear).toHaveBeenCalledWith(
      null, 2019, expect.objectContaining({ view: 'highlights' }),
    );
    // Same year is hidden, so none of its columns is re-read.
    expect(overviewsRead()).toEqual([]);
  });

  it('leaves Generations\' list of years exactly where it is (FR-029: no reload, no spinner)', async () => {
    // Judgment call pinned here: `useTimelineOverview.reload` drops to `loading` first, which
    // would unmount the years list and lose the reader's scroll position -- the very thing FR-029
    // requires survive a tab switch. So the list of years is deliberately not re-read on focus.
    const navigation = fakeNavigation();
    const tree = await mount(navigation);
    getLifeline.mockClear();

    await navigation.emit('focus');

    expect(overviewsRead()).toEqual([]);
    expect(has(generations(tree), 'year-row-2019')).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------
// 036 T019: the open year page -- header, photos and the list scrolling beneath (FR-006, FR-007,
// FR-008, FR-029).
//
// What these pin that no component test can: a year opened from the list and a year opened from
// one card land on the *same* page, built out of T018's header, T014's photos and T017's list,
// with the chosen people applying to all three at once. The two cross-task flags the ledger left
// for this task are pinned here as behaviour rather than as shape:
//   * T012's flag -- a tapped card collapsed the page to one person with no way back. The way
//     back is asserted to be on screen, to say the right words for three and for two, and to
//     actually return.
//   * T017's flag -- `sameYearFullListOpen` must branch the two list modes as siblings, because
//     `ShowAllList` brings its own `FlatList` and a `FlatList` inside a same-orientation
//     `ScrollView` renders blank. That is asserted structurally (what each list is drawn
//     *inside*), which is the only form the failure actually has.
// ---------------------------------------------------------------------------------------------

/** Same year, with every person having {@link SHARED_YEAR}, still on its list of years. */
async function mountOnSameYear() {
  withSharedYear();
  const tree = await mount();
  await goToSameYear(tree);
  await flush();
  return tree;
}

/** Opens the shared year from the row itself (FR-006's "Tapping a year"). */
async function openTheYear(tree) {
  await press(sameYear(tree), `same-year-row-${SHARED_YEAR}`);
  await flush();
  await flush();
}

/** Opens the shared year from one person's card (FR-006's "Tapping a card"). */
async function openTheCard(tree, column) {
  await press(sameYear(tree), `same-year-${SHARED_YEAR}-tap-${column}`);
  await flush();
  await flush();
}

describe('036 T019 (FR-006, FR-008): a year opened from the list of years', () => {
  it('draws the header, the photos and the list, for every chosen person', async () => {
    const tree = await mountOnSameYear();
    await openTheYear(tree);
    const pane = sameYear(tree);

    // FR-008's own parts, in order: "Years" back, the year with the two arrows, the photo area,
    // the shown period, and the list.
    // `toContain`: the back control draws its own arrow glyph beside the word.
    expect(textsIn(nodeFor(pane, 'same-year-header-back')))
      .toContain(TIMELINE_SAME_YEAR_BACK_TO_YEARS_TEXT);
    // `toContain`: since 036 T022 wired the calendar (FR-021), the year carries a chevron of its
    // own beside the number -- `SameYearHeader.js` draws it exactly when the year is tappable.
    expect(textsIn(nodeFor(pane, 'same-year-header-year'))).toContain(String(SHARED_YEAR));
    expect(has(pane, 'same-year-photos')).toBe(true);
    expect(has(pane, 'same-year-list')).toBe(true);

    // A row per chosen person (User Story 2 Scenario 1), and the shown period beneath them.
    expect(has(pane, 'same-year-photos-row-0')).toBe(true);
    expect(has(pane, 'same-year-photos-row-1')).toBe(true);
    expect(has(pane, 'same-year-photos-row-2')).toBe(true);
    expect(textsIn(nodeFor(pane, 'same-year-photos-period')))
      .toEqual([timelineWholeOfYearText(SHARED_YEAR)]);

    // All three people's memories are in the list, each one owned by its own person.
    const list = nodeFor(pane, 'same-year-list');
    expect(shows(list, /Maria in March/)).toBe(true);
    expect(shows(list, /Karim in June/)).toBe(true);
    expect(shows(list, /Khaled in October/)).toBe(true);

    // ...and the list of years it was opened from has given the page its place.
    expect(has(pane, 'same-year-years')).toBe(false);
  });

  it('takes the brand and the Generations/Same year switch off the year page (T012 flag)', async () => {
    const tree = await mountOnSameYear();
    expect(has(tree.root, 'timeline-mode-switch')).toBe(true);

    await openTheYear(tree);

    // FR-001: the switch belongs to a list of years. Same year must report its own view up for
    // this to hold -- otherwise the switch is drawn over the new year page.
    expect(has(tree.root, 'timeline-mode-switch')).toBe(false);

    await press(sameYear(tree), 'same-year-header-back');
    expect(has(tree.root, 'timeline-mode-switch')).toBe(true);
  });

  it('goes back to the list of years, with the chosen people as they were', async () => {
    const tree = await mountOnSameYear();
    await press(sameYear(tree), 'people-rail-face-p4'); // leave the grandfather out
    await openTheYear(tree);

    await press(sameYear(tree), 'same-year-header-back');

    const pane = sameYear(tree);
    expect(has(pane, 'same-year-years')).toBe(true);
    expect(has(pane, 'same-year-photos')).toBe(false);
    expect(chosenColumns(pane)).toEqual([0, 1]);
  });

  it('steps back to the nearest year with something, and offers nothing past the newest', async () => {
    const tree = await mountOnSameYear();
    await openTheYear(tree);
    getLifelineYear.mockClear();

    // 2019 is the newest year anybody shown has anything in, so the forward arrow goes nowhere.
    expect(nodeFor(sameYear(tree), 'same-year-header-next').props.accessibilityState)
      .toEqual({ disabled: true });

    await press(sameYear(tree), 'same-year-header-previous');
    await flush();

    // Karim's 2018 is the nearest year before it -- `previousYearWithSomething`'s own answer.
    expect(textsIn(nodeFor(sameYear(tree), 'same-year-header-year'))).toContain('2018');
    expect(getLifelineYear).toHaveBeenCalledWith('p2', 2018, { view: 'highlights' });
  });

  // 036 T022 replaced T019's own "does not draw a dead calendar button before the calendar
  // exists" with its opposite, which is what that test was waiting for: the calendar is wired now
  // (FR-021), so the year is a real control rather than deliberately none. The rule it was
  // guarding -- "nothing listening means nothing tappable" -- is unchanged and still pinned, by
  // `SameYearHeader.test.js` for a header given no `onOpenCalendar` at all.
  it('makes the year a real control that opens the calendar (FR-021, T022)', async () => {
    const tree = await mountOnSameYear();
    await openTheYear(tree);

    const year = nodeFor(sameYear(tree), 'same-year-header-year');
    expect(typeof year.props.onPress).toBe('function');

    await press(sameYear(tree), 'same-year-header-year');

    // The Journal's own sheet, on the Month view of the year being read. What it offers, and every
    // way out of it, is `sy/__tests__/SameYear.months.test.js`'s and `SameYearCalendar.test.js`'s;
    // what is pinned here is that the screen route to it exists at all.
    expect(has(sameYear(tree), 'calendar-sheet')).toBe(true);
  });
});

describe('036 T019 (FR-006, User Story 1 Scenario 5): a year opened from one card', () => {
  it('opens showing only that person, with the way back to everyone chosen', async () => {
    const tree = await mountOnSameYear();
    await openTheCard(tree, 1); // Karim's own card

    const pane = sameYear(tree);
    // The same page, so the header is there...
    expect(textsIn(nodeFor(pane, 'same-year-header-year'))).toContain(String(SHARED_YEAR));
    // ...showing him alone: his row is there, and his memory is the only memory listed.
    expect(has(pane, 'same-year-photos-row-1')).toBe(true);
    // 036 T027 has since landed, and with it the half this test deliberately left unasserted:
    // the other two chosen people's rows are **dimmed, not removed** (FR-017 -- one `only` field,
    // so the card-tap route gets the dimming the face-tap route asks for). The property itself,
    // over every column and both routes into `only`, is
    // `sy/__tests__/SameYear.onePerson.test.js`'s; what is pinned here is only that the screen
    // route still reaches it.
    expect(has(pane, 'same-year-photos-row-0')).toBe(true);
    expect(has(pane, 'same-year-photos-row-2')).toBe(true);
    const list = nodeFor(pane, 'same-year-list');
    expect(shows(list, /Karim in June/)).toBe(true);
    expect(shows(list, /Maria in March/)).toBe(false);
    expect(shows(list, /Khaled in October/)).toBe(false);

    // T012's flag: the way back is on screen and says so (FR-006, FR-017).
    expect(textsIn(nodeFor(pane, 'same-year-show-everyone')))
      .toEqual([timelineShowAllChosenText(3)]);
  });

  it('returns to the three, and then offers no way back it has no need for', async () => {
    const tree = await mountOnSameYear();
    await openTheCard(tree, 1);

    await press(sameYear(tree), 'same-year-show-everyone');

    const pane = sameYear(tree);
    expect(has(pane, 'same-year-photos-row-0')).toBe(true);
    expect(has(pane, 'same-year-photos-row-1')).toBe(true);
    expect(has(pane, 'same-year-photos-row-2')).toBe(true);
    expect(shows(nodeFor(pane, 'same-year-list'), /Maria in March/)).toBe(true);
    // Nothing is collapsed any more, so there is nothing to go back from.
    expect(has(pane, 'same-year-show-everyone')).toBe(false);
  });

  it('says "Show both" when two are chosen, not "Show all three"', async () => {
    const tree = await mountOnSameYear();
    await press(sameYear(tree), 'people-rail-face-p4'); // two chosen
    await openTheCard(tree, 1);

    expect(textsIn(nodeFor(sameYear(tree), 'same-year-show-everyone')))
      .toEqual([timelineShowAllChosenText(2)]);
    expect(timelineShowAllChosenText(2)).toBe('Show both');
  });

  it('opens from the list with nobody shown alone, so there is no way back to offer', async () => {
    const tree = await mountOnSameYear();
    await openTheYear(tree);

    expect(has(sameYear(tree), 'same-year-show-everyone')).toBe(false);
  });

  it('leaves nobody shown alone after going back to the years and in again (FR-004)', async () => {
    const tree = await mountOnSameYear();
    await openTheCard(tree, 1);
    await press(sameYear(tree), 'same-year-header-back');

    // `closeYear` clears `only`, so the list of years is the chosen people's again...
    expect(sameYearRows(sameYear(tree))).toEqual([2019, 2018, 2015]);
    await openTheYear(tree);
    // ...and the year re-opened from it is everybody's.
    expect(has(sameYear(tree), 'same-year-photos-row-0')).toBe(true);
    expect(has(sameYear(tree), 'same-year-show-everyone')).toBe(false);
  });
});

describe('036 T019 (FR-007): the chosen people apply to the whole year page', () => {
  it('opens for the two chosen only -- rows, photos and memories (Scenario 4)', async () => {
    const tree = await mountOnSameYear();
    await press(sameYear(tree), 'people-rail-face-p2'); // the father left out
    await openTheYear(tree);

    const pane = sameYear(tree);
    expect(has(pane, 'same-year-photos-row-0')).toBe(true);
    expect(has(pane, 'same-year-photos-row-2')).toBe(true);
    expect(has(pane, 'same-year-photos-row-1')).toBe(false);

    const list = nodeFor(pane, 'same-year-list');
    expect(shows(list, /Maria in March/)).toBe(true);
    expect(shows(list, /Khaled in October/)).toBe(true);
    expect(shows(list, /Karim in June/)).toBe(false);

    // Nothing of his was even read for the open year -- the page is scoped at the read, not
    // merely at the draw (FR-007, and the waste T012's flag named).
    expect(getLifelineYear.mock.calls.map(([personId]) => personId ?? 'me'))
      .not.toContain('p2');
  });
});

describe('036 T019 (FR-008, T017 flag): the list scrolls while the rest stays', () => {
  it('scrolls the list alone -- the header and the photos are outside the scroller', async () => {
    const tree = await mountOnSameYear();
    await openTheYear(tree);
    const pane = sameYear(tree);

    const scroll = sameYearYearScroll(pane);
    expect(scroll).not.toBeNull();
    // The list is inside it...
    expect(scroll.findAllByProps({ testID: 'same-year-list' }).length).toBeGreaterThan(0);
    // ...and nothing else on the page is (FR-008: "the list beneath, which scrolls while the
    // rest stays").
    expect(scroll.findAllByProps({ testID: 'same-year-photos' })).toEqual([]);
    expect(scroll.findAllByProps({ testID: 'same-year-header-back' })).toEqual([]);
  });

  it('draws the open full list as a sibling branch, never a FlatList inside a ScrollView', async () => {
    const tree = await mountOnSameYear();
    await openTheYear(tree);

    // Karim's own "and N more" (FR-016).
    await press(sameYear(tree), 'same-year-list-more-1');
    await flush();
    const pane = sameYear(tree);

    expect(has(pane, 'same-year-list-show-all')).toBe(true);
    // The scrolling branch is gone entirely rather than wrapping the full list: this is the
    // whole of T017's cross-task flag.
    expect(sameYearYearScroll(pane)).toBeNull();
    expect(has(pane, 'same-year-year-fill')).toBe(true);

    // And structurally: `ShowAllList`'s own `FlatList` has no `ScrollView` above it, which is
    // what would measure it to zero height and draw the list blank.
    const inner = nodeFor(pane, 'same-year-list-show-all').findAllByType(FlatList)[0];
    expect(inner).toBeDefined();
    expect(ancestorTypes(inner)).not.toContain(ScrollView);

    // The header and the photos stay: a full list is still the same year page.
    expect(has(pane, 'same-year-photos')).toBe(true);
    expect(textsIn(nodeFor(pane, 'same-year-header-year'))).toContain(String(SHARED_YEAR));
  });

  it('comes back to the scrolling highlights from Back to highlights', async () => {
    const tree = await mountOnSameYear();
    await openTheYear(tree);
    await press(sameYear(tree), 'same-year-list-more-1');
    await flush();

    expect(shows(nodeFor(sameYear(tree), 'same-year-list'),
      new RegExp(TIMELINE_BACK_TO_HIGHLIGHTS_TEXT))).toBe(true);

    await press(sameYear(tree), 'show-all-back');

    const pane = sameYear(tree);
    expect(has(pane, 'same-year-list-show-all')).toBe(false);
    expect(sameYearYearScroll(pane)).not.toBeNull();
    expect(shows(nodeFor(pane, 'same-year-list'), /Maria in March/)).toBe(true);
  });
});

describe('036 T019 (FR-029): the year\'s own list keeps its place, and so does the list of years', () => {
  // ⚠ Why this one test renders `SameYear` on its own instead of driving the whole screen.
  //
  // A pane is only ever hidden by the Generations · Same year switch, and FR-001 draws that switch
  // above a list of years only -- so a reader cannot switch sides while a year is open at all: the
  // way off the year page is "Years", which closes it first. That is exactly what
  // `TimelineScreen.js` already records about Generations' own year page ("though today it cannot
  // actually be reached ... It is written anyway rather than left as a gap for whoever draws the
  // switch somewhere else"), and the net is kept here for the same reason and at the same cost:
  // nothing, while the offset is 0 or the native scroller keeps its own place.
  //
  // `visible` is a told prop, so handing it to `SameYear` directly -- which is all
  // `TimelineScreen` itself does with it -- is the one honest way to pin the mechanism. The test
  // above ("takes the brand and the switch off the year page") is what pins the reason the screen
  // route does not exist.
  it('re-applies the year list offset when its own pane comes back into view', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    withSharedYear();
    let tree;
    await act(async () => { tree = keep(create(<SameYear visible />)); });
    await flush();
    await flush();
    await press(tree.root, `same-year-row-${SHARED_YEAR}`);
    await flush();
    await flush();

    // This mount's own one restore, spent with nothing scrolled yet: a no-op, as it should be.
    // ⚠ The spy is cleared immediately before this: `ScrollView.prototype` is shared with every
    // `FlatList` in the process, and `VirtualizedList`'s own timers can land a scroll of their own
    // between two `await`s here (see `mounted` above, which takes the trees down but cannot cancel
    // a timer already queued). Everything from the clear to the assertion is synchronous, so what
    // is counted is only what that one step caused.
    scrollTo.mockClear();
    reportContentSize(sameYearYearScroll(tree.root));
    expect(scrollTo).not.toHaveBeenCalled();

    reportScroll(sameYearYearScroll(tree.root), 420);
    await act(async () => { tree.update(<SameYear visible={false} />); });
    // The platform clamping the hidden, zero-sized scroller back to the top is discarded, not
    // stored -- T012's fix round 2 guard, for this second offset.
    reportScroll(sameYearYearScroll(tree.root), 0);

    scrollTo.mockClear();
    await act(async () => { tree.update(<SameYear visible />); });

    // The same two paths T012 built for the list of years: re-applied directly on coming back...
    expect(scrollTo).toHaveBeenCalledWith({ y: 420, animated: false });

    // ...and again on the first content-size change after the pane is laid out again, which is
    // the path that matters if `display: 'none'` really does drop the native offset.
    scrollTo.mockClear();
    reportContentSize(sameYearYearScroll(tree.root));
    expect(scrollTo).toHaveBeenCalledWith({ y: 420, animated: false });

    // Still only once per return: more rows settling must never fight a reader already scrolling.
    scrollTo.mockClear();
    reportContentSize(sameYearYearScroll(tree.root));
    expect(scrollTo).not.toHaveBeenCalled();

    scrollTo.mockRestore();
  });

  it('restores the list of years where the reader left it, after a year was opened and left', async () => {
    const scrollToOffset = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
    const tree = await mountOnSameYear();

    reportContentSize(sameYearYearsList(tree.root)); // this mount's one restore, nothing scrolled
    expect(scrollToOffset).not.toHaveBeenCalled();

    reportScroll(sameYearYearsList(tree.root), 320);
    await openTheYear(tree);
    // The list of years is not on screen at all now -- it is owed its restore again.
    expect(sameYearYearsList(tree.root)).toBeNull();

    scrollToOffset.mockClear();
    await press(sameYear(tree), 'same-year-header-back');
    reportContentSize(sameYearYearsList(tree.root));

    expect(scrollToOffset).toHaveBeenCalledWith({ offset: 320, animated: false });
    scrollToOffset.mockRestore();
  });

  // Fix round 1 (review Important 2): the *other* half of `yearListDrawn`.
  //
  // The guard is `onYearPage && !fullListOpen`, and the two halves cover two different ways the
  // year's own `ScrollView` is unmounted while the reader is still on Same year: leaving the year
  // page entirely (the `onYearPage` half, pinned by the test above), and opening one person's
  // "and N more" full list -- which replaces the whole scrolling branch with `ShowAllList`'s own
  // bounded `View`, so the `ScrollView` goes too. Only the first half had a test, and dropping the
  // `!fullListOpen` half (`if (!onYearPage) yearRestoredRef.current = false;`) left every other
  // test in this file passing while this exact FR-029 case broke: the one-shot flag would still be
  // spent from before the full list opened, so the freshly mounted scroller -- which is at the top,
  // whatever `scrollRef` still correctly holds -- would never be restored, and a reader who had
  // read down a long year, looked at somebody's full list and come back would be dumped at the top.
  it('restores the year list after one person\'s full list was opened and left (FR-029)', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    const tree = await mountOnSameYear();
    await openTheYear(tree);

    // Spend this mount's own one-shot restore first, with nothing scrolled yet -- otherwise the
    // restore asserted below could be that same unspent one-shot rather than the guard clearing
    // it, and the test would pass with the `!fullListOpen` half deleted.
    // ⚠ The spy is cleared immediately before, and everything to the assertion is synchronous:
    // `ScrollView.prototype` is shared with every `FlatList` in the process (see the test above).
    scrollTo.mockClear();
    reportContentSize(sameYearYearScroll(tree.root));
    expect(scrollTo).not.toHaveBeenCalled();

    reportScroll(sameYearYearScroll(tree.root), 480);

    // Karim's own "and N more" (FR-016): the scrolling branch is replaced, not wrapped.
    await press(sameYear(tree), 'same-year-list-more-1');
    await flush();
    expect(sameYearYearScroll(tree.root)).toBeNull();

    // Back to highlights brings a *freshly mounted* scroller, at the top however the stored offset
    // reads -- so the first content-size change it reports must restore again. `visible` never
    // changed here, so the hidden-to-visible net is not what answers this: the one-shot guard being
    // cleared while the full list was open is the only thing that can.
    await press(sameYear(tree), 'show-all-back');
    scrollTo.mockClear();
    reportContentSize(sameYearYearScroll(tree.root));

    expect(scrollTo).toHaveBeenCalledWith({ y: 480, animated: false });
    scrollTo.mockRestore();
  });

  it('keeps the year list\'s place through the years list and straight back into the same year', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    const tree = await mountOnSameYear();
    await openTheYear(tree);

    reportScroll(sameYearYearScroll(tree.root), 420);
    await press(sameYear(tree), 'same-year-header-back');
    scrollTo.mockClear();
    await openTheYear(tree);
    reportContentSize(sameYearYearScroll(tree.root));

    // T007's own rule: "changes" is measured against the last year *opened*, so going back to
    // the list and straight into the same year is not a year change and keeps the place.
    expect(scrollTo).toHaveBeenCalledWith({ y: 420, animated: false });
    scrollTo.mockRestore();
  });

  it('starts a genuinely different year at the top, with the scroller never unmounting', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    const tree = await mountOnSameYear();
    await openTheYear(tree);

    reportScroll(sameYearYearScroll(tree.root), 420);
    scrollTo.mockClear();

    await press(sameYear(tree), 'same-year-header-previous'); // 2018: another year entirely
    await flush();

    // FR-024/FR-029: another year's list starts at the top. T007 zeroes the stored offset; this
    // is the native scroller, which a step between years never unmounts, so nothing else would
    // move it.
    expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: false });
    scrollTo.mockRestore();
  });
});


// ---------------------------------------------------------------------------------------------
// 036 T025 (FR-029, SC-005): "Open in Journal", from Same year, navigates exactly as Generations
// does.
//
// This is the one assertion that cannot be made anywhere below the screen: the navigation call
// itself belongs to `TimelineScreen.js` (`openInJournal`), and what T025 had to get right is that
// Same year reaches *that* call rather than a second one written to look like it. So the two
// sides are driven one after the other in the same test and their calls compared field for field
// -- a Same year route that drifted (a different route name, a missing `returnTo`, no
// `requestedAt`) would come back to the Journal's own Back on a different screen, which is
// exactly what SC-005 forbids.
// ---------------------------------------------------------------------------------------------

describe('036 T025 (FR-029, SC-005): Open in Journal, from both sides of the tab', () => {
  /** Every memory row on screen, with `wordsOf` to tell whose it is. */
  const memoryRows = (root) => root.findAll(
    (n) => n.props?.testID === 'moment-row-wrapper', { deep: false },
  );

  const rowFor = (root, title) => memoryRows(root).find(
    (wrapper) => textsIn(wrapper).some((t) => t.includes(title)),
  );

  const controlIn = (wrapper, testID) => wrapper.findAll(
    (n) => n.props?.testID === testID && typeof n.props?.onPress === 'function',
    { deep: false },
  )[0];

  const openInJournalControl = (root) => root.findAll(
    (n) => n.props?.accessibilityLabel === TIMELINE_OPEN_IN_JOURNAL_TEXT
      && typeof n.props?.onPress === 'function',
    { deep: false },
  )[0];

  async function pressNode(found) {
    if (!found) throw new Error('no such control');
    await act(async () => { await found.props.onPress(); });
    await flush();
    await flush();
  }

  /** The reader's own memory, as the Journal's own entry read answers it. */
  const rawEntry = () => ({
    id: 'm-p1',
    journalId: 'journal-1',
    userId: 'viewer-1',
    date: '2019-03-04',
    datePrecision: 'day',
    createdAt: '2019-03-04T10:00:00.000Z',
    visibility: 'family',
    location: { lat: 31.9, lng: 35.9, name: 'Amman' },
    contentBlocks: [{ id: 'b1', type: 'text', content: 'The box, at midnight.' }],
    commentsCount: 0,
  });

  it('makes the same navigation call from Same year as it does from Generations', async () => {
    JournalApi.getEntry.mockResolvedValue(rawEntry());
    const navigation = fakeNavigation();
    withSharedYear();
    const tree = await mount(navigation);

    // --- Same year first: open the shared year, open the reader's own memory, navigate.
    // (Same year before Generations, because the switch is only drawn above a list of years --
    // leaving a year page first is what makes the second half of this test reachable at all.)
    await goToSameYear(tree);
    await flush();
    await openTheYear(tree);
    await pressNode(controlIn(rowFor(sameYear(tree), 'Maria in March'), 'moment-row-expand'));
    await pressNode(openInJournalControl(sameYear(tree)));

    expect(navigation.navigate).toHaveBeenCalledTimes(1);
    const fromSameYear = navigation.navigate.mock.calls[0];

    // --- Then Generations: the same reader, the same memory, the other side of the tab.
    navigation.navigate.mockClear();
    await press(sameYear(tree), 'same-year-header-back');
    await flush();
    await goToGenerations(tree);
    await flush();
    await press(generations(tree), `year-row-${SHARED_YEAR}`);
    await flush();
    await pressNode(controlIn(rowFor(generations(tree), 'Maria in March'), 'moment-row-expand'));
    await pressNode(openInJournalControl(generations(tree)));

    expect(navigation.navigate).toHaveBeenCalledTimes(1);
    const fromGenerations = navigation.navigate.mock.calls[0];

    // The same screen, the same memory, the same way back -- field for field, with only the
    // moment it was asked for allowed to differ (`requestedAt` is a timestamp).
    expect(fromSameYear[0]).toBe(fromGenerations[0]);
    expect(fromSameYear[0]).toBe('Journal');
    expect(fromSameYear[1].openMemory.entryId).toBe(fromGenerations[1].openMemory.entryId);
    expect(fromSameYear[1].openMemory.entryId).toBe('m-p1');
    expect(fromSameYear[1].openMemory.returnTo).toBe(fromGenerations[1].openMemory.returnTo);
    expect(fromSameYear[1].openMemory.returnTo).toBe('Timeline');
    expect(typeof fromSameYear[1].openMemory.requestedAt).toBe('number');
    expect(Object.keys(fromSameYear[1].openMemory).sort())
      .toEqual(Object.keys(fromGenerations[1].openMemory).sort());
  });

  it('leaves Same year exactly where it was, so coming back lands in the same place', async () => {
    // FR-029: the navigation call reads and sets none of either side's state (T012 mounts this
    // side once and only hides it), so the open memory and the open year are still there.
    JournalApi.getEntry.mockResolvedValue(rawEntry());
    const navigation = fakeNavigation();
    withSharedYear();
    const tree = await mount(navigation);
    await goToSameYear(tree);
    await flush();
    await openTheYear(tree);

    await pressNode(controlIn(rowFor(sameYear(tree), 'Maria in March'), 'moment-row-expand'));
    await pressNode(openInJournalControl(sameYear(tree)));

    expect(navigation.navigate).toHaveBeenCalled();
    expect(sameYear(tree).findAll(
      (n) => n.props?.testID === 'memory-panel-memory', { deep: false },
    )).toHaveLength(1);
    expect(shows(sameYear(tree), new RegExp(String(SHARED_YEAR)))).toBe(true);
  });

  it("offers it on the reader's own row only, with the three people's rows side by side", async () => {
    const navigation = fakeNavigation();
    withSharedYear();
    const tree = await mount(navigation);
    await goToSameYear(tree);
    await flush();
    await openTheYear(tree);

    const rows = memoryRows(sameYear(tree));
    expect(rows).toHaveLength(3);
    for (const wrapper of rows) {
      const own = textsIn(wrapper).some((t) => t.includes('Maria in March'));
      expect(Boolean(controlIn(wrapper, 'moment-row-star'))).toBe(own);
      expect(Boolean(controlIn(wrapper, 'moment-row-hide'))).toBe(own);
    }
  });
});

// ---------------------------------------------------------------------------------------------
// 036 T026 (FR-020, research R7): writes, across both sides of the tab.
//
// R7 names the problem this describe exists for: "Generations and Same Year each cache years. A
// write in one would leave the other stale. **Decision:** a small in-app notice
// (`tl/timelineChanges.js`): every successful write announces itself, and both caches refetch what
// they hold." Each half is pinned on its own side already -- `useTimelineData.test.js` and
// `useSameYearData.test.js` both pin "an announcement re-reads what I hold", and
// `TimelineScreen.memory.test.js` / `SameYear.memory.test.js` each pin their own side announcing.
// What is pinned nowhere is the join: that a write made on one side of this one screen actually
// reaches the other side's cache, in **both** directions.
//
// Each test below is written as the reader meets it -- a write, a switch, the year opened again --
// and each has a counterpart that does everything except the write, so neither can pass merely
// because re-opening a year always re-reads. The two sides are kept on **different years** so no
// read is ambiguous about whose cache it belongs to.
// ---------------------------------------------------------------------------------------------

describe('036 T026 (research R7): a write on one side is not left stale on the other', () => {
  /** Maria's own quiet year, opened on Generations alone -- Same year's page never reads it, and
   * the Generations side never reads the shared year. */
  const QUIET_YEAR = 2011;

  /** The one guess Karim and Khaled were both offered: one gathering, one dismiss key, two of the
   * three people on screen (FR-020's "every row on the page showing the same pick"). Maria's own
   * row is picked for a different reason, so it is the row that must not move. */
  const GATHERING = { kind: 'gathering', peopleCount: 3, dismissKey: 'eid-lunch-2019' };

  /** What each read answers with, so a test can change what the *next* read would say and then
   * tell a fresh read from a cached one by the words on screen alone. */
  let titles;

  const quietYearRow = {
    year: QUIET_YEAR,
    momentCount: 1,
    isBirthYear: false,
    previewMedia: [{ id: `shared-${QUIET_YEAR}`, thumbnailUrl: 'https://x.test/q.jpg' }],
    milestones: [],
  };

  const mariaQuietMemory = () => ({
    entryId: 'm-p1-2011',
    title: titles.quiet,
    date: '2011-05-02',
    datePrecision: 'day',
    media: [photoItem('m-p1-2011-a')],
    // The reader's own, so it carries the star one of these tests writes with.
    authorId: 'viewer-1',
  });

  /** Maria has the shared year *and* her own quiet one; the other two have the shared year only. */
  function overviewForBothSides(personId) {
    const base = overviewWithSharedYear(personId);
    if (base.person.personId !== 'p1') return base;
    return { ...base, years: [...base.years, quietYearRow] };
  }

  function bothSides() {
    titles = {
      quiet: 'Maria in 2011',
      p1: 'Maria in March',
      p2: 'Karim in June',
      p4: 'Khaled in October',
    };
    getLifeline.mockImplementation(
      (personId) => Promise.resolve(overviewForBothSides(personId ?? null)),
    );
    getLifelineYear.mockImplementation((personId, year, options = {}) => {
      const key = personId ?? 'p1';
      if (year === QUIET_YEAR && key === 'p1') {
        const memory = mariaQuietMemory();
        if (options.view === 'all') return Promise.resolve({ moments: [memory], hiddenTrips: [] });
        return Promise.resolve({
          highlights: [{
            kind: 'moment', moment: memory, reason: { kind: 'starred', dismissKey: 'm-p1-2011-s' },
          }],
          moreCount: 0,
          caption: null,
          gateway: [],
        });
      }
      if (year !== SHARED_YEAR || !MEMORY_OF[key]) {
        return Promise.resolve(
          options.view === 'all' ? { moments: [], hiddenTrips: [] } : HIGHLIGHTS_YEAR,
        );
      }
      const memory = { ...MEMORY_OF[key], title: titles[key] };
      if (options.view === 'all') return Promise.resolve({ moments: [memory], hiddenTrips: [] });
      return Promise.resolve({
        highlights: [{
          kind: 'moment',
          moment: memory,
          // Maria's own row is picked as starred; the two relatives' rows are the *same* gathering.
          reason: key === 'p1' ? { kind: 'starred', dismissKey: 'p1-starred' } : GATHERING,
        }],
        moreCount: 0,
        caption: null,
        gateway: [],
      });
    });
  }

  const rowWrappers = (pane) => pane.findAll(
    (n) => n.props?.testID === 'moment-row-wrapper', { deep: false },
  );

  const rowFor = (pane, title) => rowWrappers(pane).find(
    (wrapper) => textsIn(wrapper).some((t) => t.includes(title)),
  );

  const controlIn = (wrapper, testID) => wrapper.findAll(
    (n) => n.props?.testID === testID && typeof n.props?.onPress === 'function',
    { deep: false },
  )[0];

  async function pressNode(found) {
    if (!found) throw new Error('no such control');
    await act(async () => { await found.props.onPress(); });
    await flush();
    await flush();
  }

  /** Opens Maria's quiet year on Generations, then comes back to her list of years -- which is
   * where the switch is drawn, and so the only place either side can be left from. */
  async function cacheGenerationsQuietYear(tree) {
    await press(generations(tree), `year-row-${QUIET_YEAR}`);
    await flush();
    expect(shows(generations(tree), /Maria in 2011/)).toBe(true);
    await press(generations(tree), 'year-header-back');
    await flush();
  }

  async function cacheSameYearSharedYear(tree) {
    await goToSameYear(tree);
    await flush();
    await openTheYear(tree);
    expect(shows(sameYear(tree), /Karim in June/)).toBe(true);
  }

  beforeEach(() => {
    dismissCandidate.mockReset();
    dismissCandidate.mockResolvedValue({});
    setTimelineMark.mockReset();
    setTimelineMark.mockResolvedValue({});
  });

  it('carries a "Not for me" taken on Same year into Generations\' own cached year', async () => {
    bothSides();
    const tree = await mount();

    // Generations holds Maria's quiet year; Same year holds the shared year, for all three.
    await cacheGenerationsQuietYear(tree);
    await cacheSameYearSharedYear(tree);

    // What the *next* read of Maria's quiet year would answer, which a cache cannot know.
    titles.quiet = 'Maria in 2011, read again';

    // The write: one gathering guess, dismissed on Karim's row.
    await pressNode(controlIn(rowFor(sameYear(tree), 'Karim in June'), 'moment-row-not-for-me'));
    expect(dismissCandidate).toHaveBeenCalledWith(GATHERING.dismissKey, 'p2');

    // T026 on the assembled screen (FR-020): both rows showing that one pick say "Not for me"
    // with Undo, and the row picked for another reason is untouched.
    expect(sameYear(tree).findAll(
      (n) => n.props?.testID === 'highlight-list-dismissed-placeholder', { deep: false },
    )).toHaveLength(2);
    expect(rowFor(sameYear(tree), 'Karim in June')).toBeUndefined();
    expect(rowFor(sameYear(tree), 'Khaled in October')).toBeUndefined();
    expect(rowFor(sameYear(tree), 'Maria in March')).toBeTruthy();

    // ...and the other side of the tab: back to Same year's list of years, over to Generations,
    // into the very year it had already read. It must not be served the answer from before the
    // write.
    await press(sameYear(tree), 'same-year-header-back');
    await flush();
    await goToGenerations(tree);
    await flush();
    await press(generations(tree), `year-row-${QUIET_YEAR}`);
    await flush();

    expect(shows(generations(tree), /Maria in 2011, read again/)).toBe(true);
  });

  it('serves Generations\' cached year unchanged when no write happened (the counterpart)', async () => {
    // Everything the test above does except the write -- so that its evidence is the write and not
    // the round trip. `useTimelineData.js` caches by person+year+view and a cache hit costs no read
    // at all, so the words from before are exactly what comes back.
    bothSides();
    const tree = await mount();
    await cacheGenerationsQuietYear(tree);
    await cacheSameYearSharedYear(tree);

    titles.quiet = 'Maria in 2011, read again';

    await press(sameYear(tree), 'same-year-header-back');
    await flush();
    await goToGenerations(tree);
    await flush();
    await press(generations(tree), `year-row-${QUIET_YEAR}`);
    await flush();

    expect(shows(generations(tree), /Maria in 2011, read again/)).toBe(false);
    expect(shows(generations(tree), /Maria in 2011/)).toBe(true);
  });

  it('carries a star taken on Generations into Same year\'s own cached year', async () => {
    // The same join, the other way round: Same year holds three people's reads of the shared year,
    // and a write made on Generations' own page must leave none of them serving the state before
    // it. The words that change are a *relative's*, which only Same year ever reads.
    bothSides();
    const tree = await mount();

    await cacheSameYearSharedYear(tree);
    await press(sameYear(tree), 'same-year-header-back');
    await flush();
    await goToGenerations(tree);
    await flush();
    await press(generations(tree), `year-row-${QUIET_YEAR}`);
    await flush();

    titles.p2 = 'Karim in June, read again';

    await pressNode(controlIn(rowFor(generations(tree), 'Maria in 2011'), 'moment-row-star'));
    expect(setTimelineMark).toHaveBeenCalledWith('m-p1-2011', 'starred');

    await press(generations(tree), 'year-header-back');
    await flush();
    await goToSameYear(tree);
    await flush();
    await openTheYear(tree);

    expect(shows(sameYear(tree), /Karim in June, read again/)).toBe(true);
  });

  it('serves Same year\'s cached year unchanged when no write happened (the counterpart)', async () => {
    bothSides();
    const tree = await mount();

    await cacheSameYearSharedYear(tree);
    await press(sameYear(tree), 'same-year-header-back');
    await flush();
    await goToGenerations(tree);
    await flush();
    await press(generations(tree), `year-row-${QUIET_YEAR}`);
    await flush();

    titles.p2 = 'Karim in June, read again';

    await press(generations(tree), 'year-header-back');
    await flush();
    await goToSameYear(tree);
    await flush();
    await openTheYear(tree);

    expect(shows(sameYear(tree), /Karim in June, read again/)).toBe(false);
    expect(shows(sameYear(tree), /Karim in June/)).toBe(true);
  });
});
