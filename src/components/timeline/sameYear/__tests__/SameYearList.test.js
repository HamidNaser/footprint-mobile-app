/**
 * 036 T017 -- `sy/SameYearList.js`: the memory list under Same year's photo area. Highlights
 * under month headings January to December with "Sometime in {year}" last, each wrapped with its
 * owner's face and name; a count line for a group in which a person has memories and no
 * highlight; "<name>: and N more" opening that person's own full list, plain, with "Back to
 * highlights"; each person's loading, failed and gap parts; and what tapping a row does
 * (FR-013 to FR-016, FR-018, FR-026).
 *
 * <p>
 * Every test here is <b>delegate-and-verify</b>: the expected answer is computed by calling
 * T003/T004's own function ({@link listGroups}, {@link andMoreOffers}, {@link personFullList},
 * {@link tapRow}, {@link gapWording}) and compared with what the component drew or reported. That
 * is deliberate, and it is the whole point of the suite: this component must <i>render</i> those
 * answers, never re-decide grouping, highlight selection, "beyond those shown" or what a tap does.
 * A test that restated the rule here would pass against a second implementation of it, which is
 * exactly the thing these tests exist to prevent.
 * </p>
 *
 * <p>
 * The rows themselves (`MomentRow`, `TripRow`, `LifeEventRow`) and `ShowAllList` are rendered for
 * real, never stubbed -- FR-016's "no reason labels and no 'Not for me'" is a property of what the
 * real `ShowAllList` is handed, and a stub could not show it. Their own leaf dependencies
 * (`DerivativeImage`, `LifelineApi`, `JournalApi`, `AudioPlayer`, `isOwnMemory`) are mocked
 * exactly as `ShowAllList.test.js` and `HighlightList.test.js` already mock them.
 * </p>
 */

jest.mock('../../../media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});
jest.mock('../../../../api/LifelineApi', () => ({
  setTimelineMark: jest.fn(),
  clearTimelineMark: jest.fn(),
  hideTrip: jest.fn(),
  unhideTrip: jest.fn(),
  dismissCandidate: jest.fn(),
  restoreCandidate: jest.fn(),
}));
jest.mock('../../../../api/JournalApi', () => ({
  JournalApi: { getEntry: jest.fn() },
}));
jest.mock('../../../journal/JournalEntryCard', () => ({
  __esModule: true,
  isOwnMemory: (entry, currentUserId) =>
    !!currentUserId && (entry?.userId === currentUserId || entry?.authorId === currentUserId),
}));
jest.mock('../../../media/AudioPlayer', () => {
  const R = require('react');
  return { __esModule: true, AudioPlayer: (props) => R.createElement('AudioPlayer', props) };
});

import React from 'react';
import { act, create } from 'react-test-renderer';
import { FlatList, StyleSheet, Text } from 'react-native';

import SameYearList, { sameYearFullListOpen } from '../SameYearList';
import { dismissCandidate } from '../../../../api/LifelineApi';
import Avatar from '../../../Avatar';
import MomentRow, { reasonChipText } from '../../MomentRow';
import TripRow from '../../TripRow';
import LifeEventRow from '../../LifeEventRow';
import ShowAllList from '../../ShowAllList';
import {
  EMPTY_SELECTION,
  SOMETIME,
  SameYearStatus,
  andMoreOffers,
  gapWording,
  listGroups,
  personFullList,
  personMedia,
  tapRow,
} from '../sameYearModel';
import {
  TIMELINE_BACK_TO_HIGHLIGHTS_TEXT,
  TIMELINE_MONTH_SHOWN_ABOVE_TEXT,
  TIMELINE_NOT_FOR_ME_TEXT,
  TIMELINE_SAME_YEAR_NO_PHOTOS_TEXT,
  TIMELINE_SHOW_MONTH_ABOVE_TEXT,
} from '../../timelineWording';

global.IS_REACT_ACT_ENVIRONMENT = true;

// ---------------------------------------------------------------------------------------------
// Fixtures -- the shapes `useSameYearData` (T006) and `useSameYearPlace` (T007) actually hand out.
// ---------------------------------------------------------------------------------------------

const YEAR = 2019;

const person = (id, name, extra) => ({
  personId: id, name, avatar: null, isSelf: false, ...extra,
});

const NADIA = person('p1', 'Nadia', { isSelf: true, birthYear: 1992 });
const SAMI = person('p2', 'Sami', { birthYear: 1963 });
const YUSUF = person('p3', 'Yusuf', { birthYear: 1936 });

const photo = (id) => ({ id, url: `https://cdn/${id}.jpg`, kind: 'photo' });

const memory = (entryId, date, mediaItems, title, datePrecision) => ({
  entryId,
  title,
  date,
  datePrecision: datePrecision || 'day',
  media: mediaItems,
});

/** One shown person, as `shownColumns` hands them out. */
const at = (column, who) => ({ column, person: who });

/** One column's ready overview read, the shape `useSameYearData().overviewByColumn` holds. */
const ready = (who, years) => ({
  status: SameYearStatus.READY,
  overview: { person: who, years },
  error: null,
});

const yearRow = (year, momentCount) => ({
  year, momentCount, previewMedia: [], isBirthYear: false, milestones: [],
});

// --- Nadia (column 0): a starred January highlight, an October memory with no highlight of its
// own, and a December highlight with no photos at all.
const N1 = memory('n1', '2019-01-08', [photo('n1a'), photo('n1b')], 'New Year breakfast');
const N2 = memory('n2', '2019-10-04', [photo('n2a')], 'Sorting the photos');
const N3 = memory('n3', '2019-12-02', [], 'First winter in the flat');
const N1_REASON = { kind: 'starred', dismissKey: 'n1-starred' };

// --- Sami (column 1): a June trip highlight, and two August memories with no highlight -- the
// approved `quiet-month` state's own "Sami: 2 memories ->".
const S2 = memory('s2', '2019-06-23', [photo('s2a')], 'Fishing at Aqaba');
const S1 = memory('s1', '2019-08-05', [photo('s1a')], 'New shop sign');
const S3 = memory('s3', '2019-08-20', [], 'A long phone call');
const S_TRIP_REASON = { kind: 'trip', dismissKey: 'trip-aqaba' };
// The one reason shape that makes a *memory* row dismissable (`MomentRow.js`'s own
// `dismissEligible`): a gathering, or a "Trip"-reason memory, with a dismiss key.
const S_GATHERING_REASON = { kind: 'gathering', dismissKey: 's1-gathering' };
const N_GATHERING_REASON = { kind: 'gathering', dismissKey: 'n1-gathering' };

// --- Yusuf (column 2): a year-precision highlight (the `sometime` state), a declared life event
// in March, and a December memory with no highlight.
const Y1 = memory('y1', '2019-01-01', [photo('y1a')], 'The year the shop was painted', 'year');
const Y3 = memory('y3', '2019-12-30', [photo('y3a')], 'Old photos sorted');
const Y_EVENT = { type: 'life_event', title: 'Moved house', date: '2019-03-05', precision: 'day' };

function threePeople() {
  return {
    shown: [at(0, NADIA), at(1, SAMI), at(2, YUSUF)],
    byColumn: {
      0: {
        highlights: [
          { kind: 'moment', moment: N1, reason: N1_REASON },
          { kind: 'moment', moment: N3, reason: { kind: 'story', dismissKey: 'n3-story' } },
        ],
        moreCount: 1,
        moments: [N1, N2, N3],
      },
      1: {
        highlights: [
          {
            event: { type: 'trip', title: 'Aqaba', date: '2019-06-23', precision: 'day' },
            tripMembers: [S2],
            reason: S_TRIP_REASON,
          },
        ],
        moreCount: 2,
        moments: [S2, S1, S3],
      },
      2: {
        highlights: [
          { kind: 'moment', moment: Y1, reason: { kind: 'first_visit', dismissKey: 'y1-first' } },
          { event: Y_EVENT, reason: { kind: 'life_event' } },
        ],
        moreCount: 1,
        moments: [Y1, Y3],
      },
    },
    overviewByColumn: {
      0: ready(NADIA, [yearRow(YEAR, 3)]),
      1: ready(SAMI, [yearRow(YEAR, 3)]),
      2: ready(YUSUF, [yearRow(YEAR, 2)]),
    },
    statusByColumn: {
      0: SameYearStatus.READY, 1: SameYearStatus.READY, 2: SameYearStatus.READY,
    },
  };
}

const baseProps = (overrides) => ({
  ...threePeople(),
  year: YEAR,
  month: null,
  selection: EMPTY_SELECTION,
  showAllFor: null,
  ...overrides,
});

const render = (props) => {
  let tree;
  act(() => {
    tree = create(<SameYearList {...props} />);
  });
  return tree;
};

const update = (tree, props) => {
  act(() => {
    tree.update(<SameYearList {...props} />);
  });
};

// ---------------------------------------------------------------------------------------------
// Helpers -- the same ones `SameYearPhotos.test.js` (T014) uses, for the same reasons.
// ---------------------------------------------------------------------------------------------

const byTestID = (tree, testID) =>
  tree.root.findAll((n) => n.props?.testID === testID, { deep: false })[0];

const pressable = (tree, testID) =>
  tree.root.findAll(
    (n) => n.props?.testID === testID && typeof n.props?.onPress === 'function',
    { deep: false },
  )[0];

const press = (tree, testID) => {
  act(() => {
    pressable(tree, testID).props.onPress();
  });
};

/** The one pressable with this `testID` *inside* one node -- Same Year draws three people's rows
 * at once, so a row control's own `testID` ("trip-row-hide", "moment-row-not-for-me") is not
 * unique across the whole tree the way it is on a person's own year page. */
const pressableIn = (node, testID) =>
  node.findAll(
    (n) => n.props?.testID === testID && typeof n.props?.onPress === 'function',
    { deep: false },
  )[0];

/** A control whose handler writes: `MomentRow`/`TripRow` both `await` the API call. */
const pressAsync = async (node) => {
  await act(async () => {
    await node.props.onPress();
  });
};

const texts = (treeOrNode) => {
  const root = treeOrNode?.root || treeOrNode;
  if (!root) return [];
  return root
    .findAll((n) => n.type === Text || n.type === 'Text')
    .map((node) => {
      const children = Array.isArray(node.props.children)
        ? node.props.children.flat(3)
        : [node.props.children];
      return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
    })
    .filter((word) => word !== '');
};

/** The words of one node, once -- `texts` collects both the composite `Text` and the host element
 * it renders to, so the same string appears twice and only the first is wanted here. */
const wordsOf = (node) => texts(node)[0];

/** The rendered `Avatar` instances under a node, found by `displayName` the way
 * `PeopleRail.test.js`/`SameYearPhotos.test.js` already find them -- `Avatar` is a `memo`, which
 * `findByType` does not match. */
const avatars = (node) => node.findAll((n) => n.type && n.type.displayName === 'Avatar');

/** Every node whose own `testID` starts with a prefix, outermost only, in render order. */
const allStarting = (tree, prefix) =>
  tree.root.findAll(
    (n) => typeof n.props?.testID === 'string' && n.props.testID.startsWith(prefix),
    { deep: false },
  );

/** T004's own answer for a fixture -- what the component must be drawing. */
const groupsOf = (props) =>
  listGroups({ shown: props.shown, byColumn: props.byColumn, year: props.year });

const itemsOf = (props) => groupsOf(props).flatMap((group) => group.items);

/** One listed item's own wrapper, which is where that row and its controls live. */
const wrapperFor = (tree, item) => byTestID(tree, `same-year-list-item-${item.key}`);

/** The row component drawn for one listed item, whichever of the three kinds it is. */
const rowFor = (tree, item) => {
  const wrapper = wrapperFor(tree, item);
  return wrapper.findAllByType(MomentRow)[0]
    || wrapper.findAllByType(TripRow)[0]
    || wrapper.findAllByType(LifeEventRow)[0];
};

const highlightsOf = (props) => itemsOf(props).filter((item) => item.type === 'highlight');

const itemWithMoment = (props, entryId) =>
  highlightsOf(props).find((item) => item.highlight?.moment?.entryId === entryId);

const itemWithTripIn = (props, column) =>
  highlightsOf(props).find(
    (item) => item.column === column && item.highlight?.event?.type === 'trip',
  );

/** `ShowAllList` rendered inside this component, as a composite node (so its props can be read). */
const showAll = (tree) => tree.root.findAllByType(ShowAllList)[0];

// A `FlatList` in react-test-renderer has no scrollable host behind it; `ShowAllList`'s own
// `initialGroupKey` effect (T015) calls `scrollToIndex` on mount, so it is stood down here the
// same way `ShowAllList.test.js`/`JournalScreen.calendar.test.js` stand it down.
let scrollSpy;
beforeEach(() => {
  scrollSpy = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => {});
});
afterEach(() => {
  scrollSpy.mockRestore();
  jest.clearAllMocks();
});

// ---------------------------------------------------------------------------------------------

describe('highlights under month headings, January to December (FR-013, FR-015)', () => {
  it('draws exactly `listGroups`\' own groups, in its own order, with its own labels', () => {
    const props = baseProps();
    const expected = groupsOf(props);
    const tree = render(props);

    const headings = allStarting(tree, 'same-year-list-heading-');
    expect(headings.map((node) => node.props.testID))
      .toEqual(expected.map((group) => `same-year-list-heading-${group.key}`));
    expect(headings.map((node) => wordsOf(node)))
      .toEqual(expected.map((group) => group.label));

    // The fixture is only worth anything if it actually spans the year and ends at "Sometime".
    expect(expected[0].label).toBe('January');
    expect(expected[expected.length - 1].key).toBe(SOMETIME);
  });

  it('wraps every listed highlight with its owner\'s face and name (FR-013, SC-001)', () => {
    const props = baseProps();
    const tree = render(props);

    const highlights = itemsOf(props).filter((item) => item.type === 'highlight');
    expect(highlights.length).toBeGreaterThan(3);

    for (const item of highlights) {
      const owner = byTestID(tree, `same-year-list-owner-${item.key}`);
      expect(owner).toBeTruthy();
      expect(avatars(owner)[0].props.name).toBe(item.person.name);
      expect(texts(owner)).toContain(item.person.name);
    }
  });

  it('dispatches each highlight to its own row kind, as `HighlightList` does', () => {
    const props = baseProps();
    const tree = render(props);

    expect(tree.root.findAllByType(MomentRow).map((row) => row.props.moment.entryId))
      .toEqual(['n1', 'n3', 'y1']);
    expect(tree.root.findAllByType(TripRow)).toHaveLength(1);
    expect(tree.root.findAllByType(TripRow)[0].props.highlight.event.title).toBe('Aqaba');
    expect(tree.root.findAllByType(LifeEventRow)).toHaveLength(1);
    expect(tree.root.findAllByType(LifeEventRow)[0].props.event).toBe(Y_EVENT);
  });

  it('keeps the highlights\' own reason labels -- which is what the full list must not have', () => {
    const tree = render(baseProps());
    expect(texts(tree)).toContain(reasonChipText(N1_REASON));
  });
});

describe('count lines (FR-014)', () => {
  it('draws the count line `listGroups` produced, with that person\'s face', () => {
    const props = baseProps();
    const tree = render(props);

    const counts = itemsOf(props).filter((item) => item.type === 'count');
    // The approved `quiet-month` state: August is Sami's, with no highlight of his in it.
    expect(counts.map((item) => item.text)).toContain('Sami: 2 memories →');

    for (const item of counts) {
      const node = byTestID(tree, `same-year-list-count-${item.column}-${item.monthKey}`);
      expect(node).toBeTruthy();
      expect(texts(node)).toContain(item.text);
      expect(avatars(node)[0].props.name).toBe(item.person.name);
    }
  });

  it('opens that person\'s full list at that month', () => {
    const onShowAllForPerson = jest.fn();
    const props = baseProps({ onShowAllForPerson });
    const tree = render(props);

    const august = itemsOf(props).find(
      (item) => item.type === 'count' && item.column === 1 && item.monthKey === 8,
    );
    expect(august).toBeTruthy();

    press(tree, `same-year-list-count-1-8`);
    expect(onShowAllForPerson).toHaveBeenCalledWith(1, 8);
  });

  it('opens a "Sometime in {year}" count line at that group, never at a month', () => {
    const onShowAllForPerson = jest.fn();
    // Sami gains a year-only memory and still has no highlight there.
    const props = baseProps({ onShowAllForPerson });
    props.byColumn[1] = {
      ...props.byColumn[1],
      moments: [...props.byColumn[1].moments, memory('s4', '2019-01-01', [], 'Some year', 'year')],
    };
    const tree = render(props);

    press(tree, `same-year-list-count-1-${SOMETIME}`);
    expect(onShowAllForPerson).toHaveBeenCalledWith(1, SOMETIME);
  });
});

describe('"<name>: and N more", and the plain list it opens (FR-016)', () => {
  it('offers exactly `andMoreOffers`\' own lines', () => {
    const props = baseProps();
    const offers = andMoreOffers({ shown: props.shown, byColumn: props.byColumn });
    expect(offers).toHaveLength(3);

    const tree = render(props);
    const lines = allStarting(tree, 'same-year-list-more-');
    expect(lines.map((node) => node.props.testID))
      .toEqual(offers.map((offer) => `same-year-list-more-${offer.column}`));
    expect(lines.map((node) => wordsOf(node)))
      .toEqual(offers.map((offer) => offer.text));
  });

  it('opens that person\'s full list, from the top', () => {
    const onShowAllForPerson = jest.fn();
    const tree = render(baseProps({ onShowAllForPerson }));

    press(tree, 'same-year-list-more-2');
    expect(onShowAllForPerson).toHaveBeenCalledWith(2);
  });

  it('hands `ShowAllList` exactly `personFullList`\'s own answer', () => {
    const props = baseProps({ showAllFor: { column: 1, month: 8 } });
    const full = personFullList({
      shown: props.shown, byColumn: props.byColumn, year: props.year, showAllFor: props.showAllFor,
    });
    const tree = render(props);

    const list = showAll(tree);
    expect(list).toBeTruthy();
    expect(list.props.moments).toBe(full.moments);
    expect(list.props.person).toBe(full.person);
    expect(list.props.year).toBe(full.year);
    expect(list.props.initialGroupKey).toBe(full.startKey);
    expect(texts(tree)).toContain(TIMELINE_BACK_TO_HIGHLIGHTS_TEXT);
  });

  it('that list is plain: no reason labels and no "Not for me" (FR-016)', () => {
    const props = baseProps({ showAllFor: { column: 1, month: null } });
    const tree = render(props);
    const list = showAll(tree);

    // The property, not an example: what is handed over is the `view=all` read's own array,
    // by identity -- nothing wrapped in a `kind`/`event`/`reason`/`tripMembers` highlight shape,
    // which is the only shape that can carry a reason label or "Not for me" at all.
    expect(list.props.moments).toBe(props.byColumn[1].moments);
    for (const moment of list.props.moments) {
      expect(moment).not.toHaveProperty('reason');
      expect(moment).not.toHaveProperty('kind');
      expect(moment).not.toHaveProperty('event');
      expect(moment).not.toHaveProperty('tripMembers');
    }
    // ... and the owner's "Hidden trips" section is not part of this list either.
    expect(list.props.isOwnTimeline).toBeFalsy();
    expect(list.props.hiddenTrips).toBeFalsy();

    // Every row it actually drew carries no reason, so no chip and no "Not for me" exist to draw.
    const rows = tree.root.findAllByType(MomentRow);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(row.props.reason).toBeNull();
    expect(tree.root.findAllByType(TripRow)).toHaveLength(0);

    const words = texts(tree);
    expect(words).not.toContain(TIMELINE_NOT_FOR_ME_TEXT);
    expect(words).not.toContain(reasonChipText(S_TRIP_REASON));
    expect(words).not.toContain(reasonChipText(N1_REASON));
  });

  it('the month-grouped highlights are not drawn while a full list is open', () => {
    const tree = render(baseProps({ showAllFor: { column: 1, month: null } }));
    expect(allStarting(tree, 'same-year-list-heading-')).toHaveLength(0);
    expect(allStarting(tree, 'same-year-list-more-')).toHaveLength(0);
  });

  it('"Back to highlights" reports, and returns to the month-grouped view', () => {
    const onBackToHighlights = jest.fn();
    const open = baseProps({ showAllFor: { column: 1, month: 8 }, onBackToHighlights });
    const tree = render(open);

    act(() => {
      showAll(tree).props.onBack();
    });
    expect(onBackToHighlights).toHaveBeenCalled();

    // T007's `backToHighlights` clears `showAllFor`; drawn again without it, the month groups
    // are back exactly as they were.
    const closed = baseProps({ onBackToHighlights });
    update(tree, closed);
    expect(tree.root.findAllByType(ShowAllList)).toHaveLength(0);
    expect(allStarting(tree, 'same-year-list-heading-').map((n) => wordsOf(n)))
      .toEqual(groupsOf(closed).map((group) => group.label));
  });
});

describe("each person's loading, failed and gap parts (FR-026, FR-027)", () => {
  const quiet = (overrides) => baseProps({
    byColumn: { 0: {}, 1: {}, 2: {} },
    overviewByColumn: {
      0: { status: SameYearStatus.LOADING, overview: null },
      1: { status: SameYearStatus.FAILED, overview: null },
      2: ready(YUSUF, [yearRow(YEAR, 0)]),
    },
    statusByColumn: {
      0: SameYearStatus.LOADING, 1: SameYearStatus.FAILED, 2: SameYearStatus.READY,
    },
    ...overrides,
  });

  it('says `gapWording`\'s own words, per person, beside their face', () => {
    const props = quiet();
    const tree = render(props);

    const expected = [
      gapWording({ status: SameYearStatus.LOADING, hasSomething: false, year: YEAR }),
      gapWording({ status: SameYearStatus.FAILED, hasSomething: false, year: YEAR }),
      gapWording({
        status: SameYearStatus.READY, hasSomething: false, birthYear: 1936, year: YEAR,
      }),
    ];

    for (const column of [0, 1, 2]) {
      const node = byTestID(tree, `same-year-list-gap-${column}`);
      expect(node).toBeTruthy();
      expect(texts(node)).toContain(expected[column].text);
      expect(avatars(node)[0].props.name).toBe(props.shown[column].person.name);
    }
  });

  it('says "Not born yet" for a year before the birth year, with no age', () => {
    const props = quiet();
    props.shown = [at(0, person('p4', 'Dana', { birthYear: 2024 }))];
    props.statusByColumn = { 0: SameYearStatus.READY };
    props.overviewByColumn = { 0: ready(person('p4', 'Dana', { birthYear: 2024 }), []) };
    const tree = render(props);

    const expected = gapWording({
      status: SameYearStatus.READY, hasSomething: false, birthYear: 2024, year: YEAR,
    });
    expect(texts(byTestID(tree, 'same-year-list-gap-0'))).toContain(expected.text);
    expect(texts(tree).join(' ')).not.toMatch(/age/i);
  });

  it('puts "Died in {year}" beside what a person does have, never instead of it (FR-005)', () => {
    const props = baseProps();
    const gone = person('p3', 'Yusuf', { birthYear: 1936, deathYear: 2010 });
    props.shown = [at(0, NADIA), at(1, SAMI), at(2, gone)];
    props.overviewByColumn = { ...props.overviewByColumn, 2: ready(gone, [yearRow(YEAR, 2)]) };
    const tree = render(props);

    const expected = gapWording({
      status: SameYearStatus.READY, hasSomething: true, deathYear: 2010, year: YEAR,
    });
    expect(expected.diedNote).not.toBe('');
    expect(texts(byTestID(tree, 'same-year-list-died-2'))).toContain(expected.diedNote);
    // Their memories are still listed (spec Edge Cases: something dated after a death shows).
    expect(tree.root.findAllByType(MomentRow).map((row) => row.props.moment.entryId))
      .toContain('y1');
  });

  it('a failed person\'s own words retry that person, and nothing else does', () => {
    const onRetryPerson = jest.fn();
    const tree = render(quiet({ onRetryPerson }));

    expect(pressable(tree, 'same-year-list-retry-0')).toBeUndefined();
    press(tree, 'same-year-list-retry-1');
    expect(onRetryPerson).toHaveBeenCalledWith(1);

    // Wired or not, a person's own words are found the same way.
    expect(wordsOf(byTestID(tree, 'same-year-list-words-1')))
      .toBe(gapWording({ status: SameYearStatus.FAILED, year: YEAR }).text);
    expect(byTestID(render(quiet()), 'same-year-list-words-1')).toBeTruthy();
  });

  it('nothing is tappable where nothing is listening', () => {
    const tree = render(quiet());
    expect(pressable(tree, 'same-year-list-retry-1')).toBeUndefined();
    expect(byTestID(tree, 'same-year-list-gap-1')).toBeTruthy();
  });
});

describe('tapping a row (FR-018)', () => {
  const tapMomentRow = (tree, entryId) => {
    const row = tree.root.findAllByType(MomentRow)
      .find((node) => node.props.moment?.entryId === entryId);
    act(() => {
      row.props.onPress();
    });
  };

  it('hands on `tapRow`\'s own whole answer -- nothing decided here', () => {
    const onRowTap = jest.fn();
    const props = baseProps({ onRowTap });
    const tree = render(props);

    tapMomentRow(tree, 'n1');

    const tapped = itemsOf(props).find((item) => item.highlight?.moment?.entryId === 'n1');
    expect(tapped).toBeTruthy();
    expect(onRowTap).toHaveBeenCalledTimes(1);
    expect(onRowTap.mock.calls[0][0]).toEqual(tapRow({
      selection: props.selection,
      row: tapped,
      byColumn: props.byColumn,
      month: props.month,
    }));
  });

  it('selects the row\'s own first photo (FR-018)', () => {
    const onRowTap = jest.fn();
    const props = baseProps({ onRowTap });
    const tree = render(props);

    tapMomentRow(tree, 'n1');

    const first = personMedia({ moments: [N1] })[0];
    const answer = onRowTap.mock.calls[0][0];
    expect(answer.key).toBe(first.key);
    expect(answer.selection.keys[0]).toBe(first.key);
    expect(answer.selection.largeColumn).toBe(0);
  });

  it('changes the shown month when the row is in another one', () => {
    const onRowTap = jest.fn();
    const props = baseProps({ onRowTap, month: 1 });
    const tree = render(props);

    // Sami's trip began in June, with January picked.
    const trip = tree.root.findAllByType(TripRow)[0];
    act(() => {
      trip.props.onPress();
    });

    expect(onRowTap.mock.calls[0][0].month).toBe(6);
  });

  it('a year-only row returns to the whole year', () => {
    const onRowTap = jest.fn();
    const tree = render(baseProps({ onRowTap, month: 1 }));

    tapMomentRow(tree, 'y1');
    expect(onRowTap.mock.calls[0][0].month).toBeNull();
  });

  it('a row with no photos makes its owner current and says there are none', () => {
    const onRowTap = jest.fn();
    const tree = render(baseProps({ onRowTap }));

    tapMomentRow(tree, 'n3');
    const answer = onRowTap.mock.calls[0][0];
    expect(answer.rowHasPhotos).toBe(false);
    expect(answer.noPhotosNote).toBe(TIMELINE_SAME_YEAR_NO_PHOTOS_TEXT);
    expect(answer.selection.largeColumn).toBe(0);
  });

  it('a declared life event is tappable by nothing, exactly as in `HighlightList`', () => {
    const onRowTap = jest.fn();
    const tree = render(baseProps({ onRowTap }));
    const event = tree.root.findAllByType(LifeEventRow)[0];
    expect(event.props.onPress).toBeUndefined();
    expect(onRowTap).not.toHaveBeenCalled();
  });

  it('with nothing listening, a tap is a no-op rather than a crash', () => {
    const tree = render(baseProps());
    expect(() => tapMomentRow(tree, 'n1')).not.toThrow();
  });
});

describe("whose row it is, answered per row (fix round 1)", () => {
  it("gives every row its own owner's `isOwnTimeline`/`personId`, never one answer for the list", () => {
    const props = baseProps();
    const tree = render(props);

    const highlights = highlightsOf(props);
    expect(highlights.length).toBeGreaterThan(3);

    // The fixture is only worth anything if it actually spans both answers.
    expect(highlights.some((item) => item.person.isSelf === true)).toBe(true);
    expect(highlights.some((item) => item.person.isSelf === false)).toBe(true);

    for (const item of highlights) {
      const row = rowFor(tree, item);
      expect(row).toBeTruthy();

      if (row.type === LifeEventRow) {
        // FR-011: "A life event has no picture and no controls" -- it takes neither prop.
        expect(row.props.isOwnTimeline).toBeUndefined();
        expect(row.props.personId).toBeUndefined();
        continue;
      }

      expect(row.props.isOwnTimeline).toBe(item.person.isSelf !== false);
      expect(row.props.personId).toBe(item.person.personId);
    }
  });

  it("a person whose data says nothing about `isSelf` is assumed to be the reader, never a stranger", () => {
    // The direction `HighlightList.js` pins for its own prop: "nothing said -> assume it's mine".
    const props = baseProps();
    const unknown = { personId: 'p9', name: 'Rami', avatar: null, birthYear: 1970 };
    expect(unknown.isSelf).toBeUndefined();
    props.shown = [at(0, unknown)];
    props.byColumn = { 0: props.byColumn[0] };
    const tree = render(props);

    const row = rowFor(tree, itemWithMoment(props, 'n1'));
    expect(row.props.isOwnTimeline).toBe(true);
    expect(row.props.personId).toBe('p9');
  });

  it("draws Hide on the reader's own trip row and \"Not for me\" on a relative's", () => {
    const props = baseProps();
    props.byColumn = {
      ...props.byColumn,
      0: {
        ...props.byColumn[0],
        highlights: [{
          event: { type: 'trip', title: 'Amman', date: '2019-01-08', precision: 'day' },
          tripMembers: [N1],
          reason: { kind: 'trip', dismissKey: 'trip-amman' },
        }],
      },
    };
    const tree = render(props);

    // Nadia is `isSelf: true`; Sami is not.
    const own = wrapperFor(tree, itemWithTripIn(props, 0));
    expect(pressableIn(own, 'trip-row-hide')).toBeTruthy();
    expect(pressableIn(own, 'trip-row-not-for-me')).toBeUndefined();

    const relative = wrapperFor(tree, itemWithTripIn(props, 1));
    expect(pressableIn(relative, 'trip-row-not-for-me')).toBeTruthy();
    expect(pressableIn(relative, 'trip-row-hide')).toBeUndefined();
  });

  it("a relative's trip row dismisses against that person's own id, not `null`", async () => {
    dismissCandidate.mockResolvedValue({});
    const props = baseProps();
    const tree = render(props);

    const item = itemWithTripIn(props, 1);
    await pressAsync(pressableIn(wrapperFor(tree, item), 'trip-row-not-for-me'));

    expect(dismissCandidate).toHaveBeenCalledWith(S_TRIP_REASON.dismissKey, SAMI.personId);
    // ... and the write landed, so the row shows the dismissal rather than "Couldn't save".
    const after = wrapperFor(tree, item);
    expect(after.findAll(
      (n) => n.props?.testID === 'trip-row-dismissed', { deep: false },
    )).toHaveLength(1);
    expect(after.findAll((n) => n.props?.testID === 'trip-row-dismiss-error')).toHaveLength(0);
  });

  it("a gathering-reason memory row on a relative dismisses against that person's own id", async () => {
    // `MomentRow`'s own dismiss gate, which no other test here reaches: a memory highlight with a
    // gathering (or "Trip") reason and a dismiss key, shown to anybody but its owner.
    dismissCandidate.mockResolvedValue({});
    const props = baseProps();
    props.byColumn = {
      ...props.byColumn,
      1: {
        ...props.byColumn[1],
        highlights: [{ kind: 'moment', moment: S1, reason: S_GATHERING_REASON }],
      },
    };
    const tree = render(props);

    const item = itemWithMoment(props, 's1');
    expect(item.person.isSelf).toBe(false);
    const wrapper = wrapperFor(tree, item);
    expect(rowFor(tree, item).props.isOwnTimeline).toBe(false);

    const control = pressableIn(wrapper, 'moment-row-not-for-me');
    expect(control).toBeTruthy();
    expect(texts(control)).toContain(TIMELINE_NOT_FOR_ME_TEXT);

    await pressAsync(control);
    expect(dismissCandidate).toHaveBeenCalledWith(S_GATHERING_REASON.dismissKey, SAMI.personId);
    expect(wrapperFor(tree, item).findAll(
      (n) => n.props?.testID === 'moment-row-dismiss-error',
    )).toHaveLength(0);
  });

  it("the same gathering-reason memory on the reader's own row offers no \"Not for me\" at all", () => {
    const props = baseProps();
    props.byColumn = {
      ...props.byColumn,
      0: {
        ...props.byColumn[0],
        highlights: [{ kind: 'moment', moment: N1, reason: N_GATHERING_REASON }],
      },
    };
    const tree = render(props);

    const item = itemWithMoment(props, 'n1');
    expect(item.person.isSelf).toBe(true);
    const wrapper = wrapperFor(tree, item);
    expect(rowFor(tree, item).props.isOwnTimeline).toBe(true);
    expect(pressableIn(wrapper, 'moment-row-not-for-me')).toBeUndefined();
    expect(texts(wrapper)).not.toContain(TIMELINE_NOT_FOR_ME_TEXT);
    expect(dismissCandidate).not.toHaveBeenCalled();
  });
});

describe('the page-wide dismissal state is not this task\'s (T026)', () => {
  it('wires no dismissal tracking into its rows and draws no placeholder of its own', () => {
    const tree = render(baseProps());

    for (const row of [...tree.root.findAllByType(MomentRow), ...tree.root.findAllByType(TripRow)]) {
      expect(row.props.onDismissed ?? null).toBeNull();
      expect(row.props.onRestored ?? null).toBeNull();
      expect(row.props.onAfterWrite ?? null).toBeNull();
    }

    // The page-wide dismissal tracking (T007's own `dismissed`, and the placeholder for a row
    // that left the fetch entirely) is T026's: nothing here keeps one or draws one.
    expect(tree.root.findAll(
      (n) => n.props?.testID === 'highlight-list-dismissed-placeholder',
    )).toHaveLength(0);
  });

  it('shows no star, Hide or "hidden from highlights" badge on a memory row -- those are T025\'s', () => {
    const tree = render(baseProps());
    // A memory row's own star/Hide is gated on who *wrote* the memory
    // (`MomentRow.js`'s `showOwnControls`), which needs the `currentUserId` T025 brings -- a
    // different question from the `isOwnTimeline` above.
    for (const row of tree.root.findAllByType(MomentRow)) {
      expect(row.props.currentUserId ?? null).toBeNull();
    }
    expect(tree.root.findAll((n) => n.props?.testID === 'moment-row-star')).toHaveLength(0);
    expect(tree.root.findAll((n) => n.props?.testID === 'moment-row-hide')).toHaveLength(0);
  });
});

describe('`sameYearFullListOpen`, so the page can branch around `ShowAllList` (fix round 1)', () => {
  const componentOpened = (props) => render(props).root.findAllByType(ShowAllList).length > 0;

  it('agrees with the component, in every case the component itself branches on', () => {
    const closed = baseProps();
    expect(sameYearFullListOpen(closed)).toBe(false);
    expect(componentOpened(closed)).toBe(false);

    const open = baseProps({ showAllFor: { column: 1, month: 8 } });
    expect(sameYearFullListOpen(open)).toBe(true);
    expect(componentOpened(open)).toBe(true);
  });

  it('is `false` for a `showAllFor` naming somebody no longer shown -- `personFullList`\'s own rule', () => {
    // FR-007: the choice of people applies to everything. `showAllFor != null` would be the wrong
    // shortcut here, and it is exactly the one the page must not take.
    const props = baseProps({ showAllFor: { column: 7, month: null } });
    expect(props.showAllFor).not.toBeNull();
    expect(personFullList({
      shown: props.shown, byColumn: props.byColumn, year: props.year, showAllFor: props.showAllFor,
    })).toBeNull();

    expect(sameYearFullListOpen(props)).toBe(false);
    expect(componentOpened(props)).toBe(false);
  });

  it('fills a bounded parent in the open branch, rather than collapsing to nothing', () => {
    // `ShowAllList` brings its own `FlatList`; the page gives it a non-scrolling parent (the same
    // branch `TimelineScreen.js` already keeps for Generations), and this root must fill it.
    const open = render(baseProps({ showAllFor: { column: 1, month: 8 } }));
    expect(StyleSheet.flatten(byTestID(open, 'same-year-list').props.style).flex).toBe(1);

    // The month-grouped branch is the opposite: plain content for the page to scroll.
    const closed = render(baseProps());
    expect(StyleSheet.flatten(byTestID(closed, 'same-year-list').props.style).flex)
      .toBeUndefined();
  });
});

// ---------------------------------------------------------------------------------------------
// 036 T022 (FR-023): the month headings carry "show above", and the picked one "shown above".
//
// What these pin that the model cannot: `useSameYearPlace.tapMonthHeading` (T007) already holds
// the whole rule -- pick it, or restore the whole year when it is the one already picked -- so
// nothing here re-decides anything. What is pinned is that the affordance exists on every month
// heading, says which of the two things it is, reports the tap, and that **the list itself keeps
// the whole year** whatever month is picked, which is the half of FR-023 a list is able to get
// wrong on its own.
// ---------------------------------------------------------------------------------------------

describe('036 T022 (FR-023): a month heading is the way to show that month above', () => {
  const monthKeysOf = (props) =>
    groupsOf(props).map((group) => group.key).filter((key) => key !== SOMETIME);

  it('puts a tappable "show above" on every month heading, and on no other heading', () => {
    const props = baseProps({ onTapMonthHeading: jest.fn() });
    const tree = render(props);

    for (const key of monthKeysOf(props)) {
      expect(pressable(tree, `same-year-list-month-${key}`)).toBeDefined();
      expect(wordsOf(byTestID(tree, `same-year-list-above-${key}`)))
        .toBe(TIMELINE_SHOW_MONTH_ABOVE_TEXT);
    }

    // "Sometime in {year}" is no month, so there is nothing it could show above -- the approved
    // prototype draws it as a plain heading, and "nothing listening means nothing tappable".
    expect(groupsOf(props).some((group) => group.key === SOMETIME)).toBe(true);
    expect(pressable(tree, `same-year-list-month-${SOMETIME}`)).toBeUndefined();
    expect(byTestID(tree, `same-year-list-above-${SOMETIME}`)).toBeUndefined();
  });

  it('reports the tapped month up, and decides nothing itself', () => {
    const onTapMonthHeading = jest.fn();
    const props = baseProps({ onTapMonthHeading });
    const tree = render(props);
    const month = monthKeysOf(props)[1];

    press(tree, `same-year-list-month-${month}`);

    expect(onTapMonthHeading).toHaveBeenCalledTimes(1);
    expect(onTapMonthHeading).toHaveBeenCalledWith(month);
  });

  it('the picked month\'s heading reads "shown above" -- and only that one does', () => {
    const props = baseProps();
    const months = monthKeysOf(props);
    const picked = months[0];
    const tree = render(baseProps({ month: picked, onTapMonthHeading: jest.fn() }));

    expect(wordsOf(byTestID(tree, `same-year-list-above-${picked}`)))
      .toBe(TIMELINE_MONTH_SHOWN_ABOVE_TEXT);
    for (const other of months.filter((key) => key !== picked)) {
      expect(wordsOf(byTestID(tree, `same-year-list-above-${other}`)))
        .toBe(TIMELINE_SHOW_MONTH_ABOVE_TEXT);
    }
  });

  it('tells a screen reader which heading is the month already shown', () => {
    const props = baseProps();
    const months = monthKeysOf(props);
    const picked = months[0];
    const tree = render(baseProps({ month: picked, onTapMonthHeading: jest.fn() }));

    const pickedHeading = pressable(tree, `same-year-list-month-${picked}`);
    expect(pickedHeading.props.accessibilityState).toEqual({ selected: true });
    expect(pickedHeading.props.accessibilityLabel)
      .toContain(TIMELINE_MONTH_SHOWN_ABOVE_TEXT);

    const other = pressable(tree, `same-year-list-month-${months[1]}`);
    expect(other.props.accessibilityState).toEqual({ selected: false });
    expect(other.props.accessibilityLabel).toContain(TIMELINE_SHOW_MONTH_ABOVE_TEXT);
  });

  it('the picked heading is still tappable -- it is the way back to the whole year', () => {
    const onTapMonthHeading = jest.fn();
    const props = baseProps();
    const picked = monthKeysOf(props)[0];
    const tree = render(baseProps({ month: picked, onTapMonthHeading }));

    press(tree, `same-year-list-month-${picked}`);

    // The same call as any other heading: T007's `tapMonthHeading` is what knows that the month
    // already picked means "restore the whole year", and this component must not decide it.
    expect(onTapMonthHeading).toHaveBeenCalledWith(picked);
  });

  it('keeps the whole year listed while a month is picked (FR-023)', () => {
    const props = baseProps();
    const whole = render(props);
    const picked = monthKeysOf(props)[0];
    const narrowed = render(baseProps({ month: picked, onTapMonthHeading: jest.fn() }));

    const headingsOf = (tree) => allStarting(tree, 'same-year-list-heading-')
      .map((node) => node.props.testID);
    // Every group, every row: a picked month limits the photos, the rows and the map above this
    // list, and nothing in the list itself.
    expect(headingsOf(narrowed)).toEqual(headingsOf(whole));
    expect(allStarting(narrowed, 'same-year-list-item-').map((n) => n.props.testID))
      .toEqual(allStarting(whole, 'same-year-list-item-').map((n) => n.props.testID));
  });

  it('draws plain headings with nothing listening, rather than dead buttons', () => {
    // The same rule as everywhere else in this feature (`SameYearYears.js`'s own card): a
    // `Touchable` whose handler does nothing swallows the touch and reads as broken.
    const props = baseProps();
    const tree = render({ ...props, onTapMonthHeading: undefined });

    for (const key of monthKeysOf(props)) {
      expect(pressable(tree, `same-year-list-month-${key}`)).toBeUndefined();
      expect(byTestID(tree, `same-year-list-above-${key}`)).toBeUndefined();
      // ...and the heading's own words are still there, unchanged.
      expect(byTestID(tree, `same-year-list-heading-${key}`)).toBeDefined();
    }
  });

  it('reports every group\'s own place in the list, so the page can scroll to a month', () => {
    const onMonthLayout = jest.fn();
    const props = baseProps({ onTapMonthHeading: jest.fn(), onMonthLayout });
    const tree = render(props);

    // `onLayout` is the only thing that knows where a group actually sits: react-test-renderer
    // never fires it (there is no native layout pass under Jest), so it is called directly here --
    // the same way `TimelineScreen.sameYear.test.js` reports a scroll and a content size.
    const groups = allStarting(tree, 'same-year-list-group-');
    expect(groups.length).toBe(groupsOf(props).length);

    act(() => {
      groups[2].props.onLayout({ nativeEvent: { layout: { y: 540, height: 120 } } });
    });

    expect(onMonthLayout).toHaveBeenCalledWith(groupsOf(props)[2].key, 540);
  });
});
