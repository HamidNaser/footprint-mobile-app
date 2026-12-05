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
import { FlatList, Text } from 'react-native';

import { getLifeline, getLifelineChain, getLifelineYear } from '../../api/LifelineApi';
import TimelineScreen from '../TimelineScreen';
import {
  TIMELINE_AT_LEAST_ONE_CHOSEN_TEXT,
  TIMELINE_FACE_CHOOSES_PERSON_HINT_TEXT,
  TIMELINE_FACE_OPENS_YEARS_HINT_TEXT,
  TIMELINE_GENERATIONS_TAB_TEXT,
  TIMELINE_SAME_YEAR_TAB_TEXT,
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

async function mount(navigation) {
  let tree;
  await act(async () => {
    tree = create(<TimelineScreen navigation={navigation || fakeNavigation()} />);
  });
  await flush();
  await flush();
  return tree;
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

// ---------------------------------------------------------------------------------------------
// FR-001: the switch, and what the tab opens on.
// ---------------------------------------------------------------------------------------------

describe('036 T012 (FR-001): the Generations · Same year switch', () => {
  it('offers exactly Generations and Same year -- never Same age', async () => {
    const tree = await mount();

    const theSwitch = nodeFor(tree.root, 'timeline-mode-switch');
    expect(theSwitch).not.toBeNull();
    expect(textsIn(theSwitch)).toEqual([
      TIMELINE_GENERATIONS_TAB_TEXT,
      TIMELINE_SAME_YEAR_TAB_TEXT,
    ]);
    expect(shows(tree.root, /Same age/i)).toBe(false);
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
