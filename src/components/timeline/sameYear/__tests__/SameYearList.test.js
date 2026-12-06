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

import SameYearList, { sameYearFullListOpen, sameYearOpenMemoryShown } from '../SameYearList';
import { useSameYearPlace } from '../useSameYearPlace';
import {
  dismissCandidate,
  hideTrip,
  restoreCandidate,
  setTimelineMark,
} from '../../../../api/LifelineApi';
import { JournalApi } from '../../../../api/JournalApi';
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
  TIMELINE_CAPTION_SAVE_ERROR_TEXT,
  TIMELINE_HIDDEN_TRIPS_HEADING_TEXT,
  TIMELINE_MEMORY_LOAD_ERROR_TEXT,
  TIMELINE_MEMORY_UNAVAILABLE_TEXT,
  TIMELINE_MONTH_SHOWN_ABOVE_TEXT,
  TIMELINE_NOT_FOR_ME_TEXT,
  TIMELINE_OPEN_IN_JOURNAL_TEXT,
  TIMELINE_RETRY_BUTTON_TEXT,
  TIMELINE_SAME_YEAR_NO_PHOTOS_TEXT,
  TIMELINE_SHOW_IN_HIGHLIGHTS_TEXT,
  TIMELINE_SHOW_MONTH_ABOVE_TEXT,
  TIMELINE_SHOW_ONLY_PERSON_HINT_TEXT,
  TIMELINE_UNDO_TEXT,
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

/** The reader's own id -- `useAuth().user.id`, which T025 hands down as `currentUserId`. Nadia is
 * the reader (`isSelf: true`), so her memories are the ones `isOwnMemory` answers "yours" about;
 * every other memory below is authored by the person whose row it is. */
const VIEWER_ID = 'viewer-1';

/** 036 T030 fix round 1: a resolved place, the shape every surface of this feature reads
 * (`item.location?.name` -- `SameYearPhotos.js`'s captions, `MemoryPanel`'s place line). */
const place = (name) => ({ lat: 31.9, lng: 35.9, name });

const memory = (entryId, date, mediaItems, title, datePrecision, authorId, location) => ({
  entryId,
  title,
  date,
  datePrecision: datePrecision || 'day',
  media: mediaItems,
  // 036 T025: the field `isOwnMemory` actually reads (`JournalEntryCard.js`), which is what a
  // memory row's own star/Hide is gated on -- authorship, never whose Timeline the row is on.
  authorId,
  // 036 T030 fix round 1: where it was, for the last part of the row's own meta line. Left off
  // deliberately for some of the memories below -- a row with no resolved place must draw none.
  location: location || null,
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
const N1 = memory('n1', '2019-01-08', [photo('n1a'), photo('n1b')], 'New Year breakfast', 'day', VIEWER_ID, place('Amman'));
const N2 = memory('n2', '2019-10-04', [photo('n2a')], 'Sorting the photos', 'day', VIEWER_ID);
// Deliberately no place: a highlight row whose memory has none must draw none (fix round 1).
const N3 = memory('n3', '2019-12-02', [], 'First winter in the flat', 'day', VIEWER_ID);
const N1_REASON = { kind: 'starred', dismissKey: 'n1-starred' };

// --- Sami (column 1): a June trip highlight, and two August memories with no highlight -- the
// approved `quiet-month` state's own "Sami: 2 memories ->".
const S2 = memory('s2', '2019-06-23', [photo('s2a')], 'Fishing at Aqaba', 'day', SAMI.personId, place('Aqaba'));
const S1 = memory('s1', '2019-08-05', [photo('s1a')], 'New shop sign', 'day', SAMI.personId);
const S3 = memory('s3', '2019-08-20', [], 'A long phone call', 'day', SAMI.personId);
const S_TRIP_REASON = { kind: 'trip', dismissKey: 'trip-aqaba' };
// The one reason shape that makes a *memory* row dismissable (`MomentRow.js`'s own
// `dismissEligible`): a gathering, or a "Trip"-reason memory, with a dismiss key.
const S_GATHERING_REASON = { kind: 'gathering', dismissKey: 's1-gathering' };
const N_GATHERING_REASON = { kind: 'gathering', dismissKey: 'n1-gathering' };

// --- Yusuf (column 2): a year-precision highlight (the `sometime` state), a declared life event
// in March, and a December memory with no highlight.
const Y1 = memory('y1', '2019-01-01', [photo('y1a')], 'The year the shop was painted', 'year', YUSUF.personId, place('Salt'));
const Y3 = memory('y3', '2019-12-30', [photo('y3a')], 'Old photos sorted', 'day', YUSUF.personId);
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

/**
 * 036 T026 (FR-020): the list with the <b>page's own</b> dismissed picks behind it, wired exactly
 * as `SameYear.js` wires them -- `useSameYearPlace`'s own `dismissed`/`dismiss`/`restore` (T007).
 *
 * <p>
 * Delegate-and-verify, the same rule as the rest of this file: the state machine that decides what
 * being dismissed <i>means</i> is T007's (a first dismissal of a key wins, a repeat changes
 * nothing, an Undo deletes the key), and nothing here restates it. What {@link renderPage} makes
 * testable is the half that is this component's: a pick dismissed on one row reaching every other
 * row that shows the same pick, and no further.
 * </p>
 */
function Page({ listProps }) {
  const place = useSameYearPlace({ columns: [] });
  return (
    <SameYearList
      {...listProps}
      dismissed={place.dismissed}
      onDismissed={place.dismiss}
      onRestored={place.restore}
    />
  );
}

const renderPage = (props) => {
  let tree;
  act(() => {
    tree = create(<Page listProps={props} />);
  });
  return tree;
};

/** The same two, for a render that opens a memory: `MemoryPanel` fetches on mount, so its own
 * promise (and the state updates chained off it) must be let settle before anything is read. */
const settle = () => act(async () => {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
});

const renderAsync = async (props) => {
  let tree;
  await act(async () => {
    tree = create(<SameYearList {...props} />);
  });
  await settle();
  return tree;
};

const updateAsync = async (tree, props) => {
  await act(async () => {
    tree.update(<SameYearList {...props} />);
  });
  await settle();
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

  /**
   * 036 T030: the face in the gutter, the name on the row's own meta line.
   *
   * <p>
   * T017 drew both in the gutter and flagged the arrangement for this task; every approved state
   * that lists a memory puts the owner's name first on the second line of the row itself ("You ·
   * 8 Jan · Amman", "Sami · 13 Jan · Zarqa"), with nothing but the face beside it. These two
   * tests replace the one that pinned the old arrangement -- the rule being guarded (FR-013's
   * "each with its owner's face and name", SC-001) is now covered by both halves rather than
   * one, and the second half additionally pins that the name is *not* drawn twice.
   * </p>
   */
  it('gives every listed highlight its owner\'s face, by their real name (FR-013)', () => {
    const props = baseProps();
    const tree = render(props);

    const highlights = itemsOf(props).filter((item) => item.type === 'highlight');
    expect(highlights.length).toBeGreaterThan(3);

    for (const item of highlights) {
      const owner = byTestID(tree, `same-year-list-owner-${item.key}`);
      expect(owner).toBeTruthy();
      // The avatar always takes the recorded name -- "You" would give the reader a "Y" initial.
      expect(avatars(owner)[0].props.name).toBe(item.person.name);
      // ...and the name itself is no longer under the face; it is on the row (next test). The
      // only words in the gutter are the avatar's own initials.
      expect(texts(owner).join(' ')).not.toContain(item.person.name);
      expect(texts(owner).join(' ')).not.toContain('You');
    }
  });

  it('names the owner on the row itself, the reader as "You" (FR-013, SC-001)', () => {
    const props = baseProps();
    const tree = render(props);

    const named = (column) => (column === 0 ? 'You' : props.shown[column].person.name);

    const moments = itemsOf(props)
      .filter((item) => item.type === 'highlight' && item.highlight?.kind === 'moment');
    expect(moments.length).toBeGreaterThan(1);
    for (const item of moments) {
      const row = tree.root.findAllByType(MomentRow)
        .find((node) => node.props.moment?.entryId === item.highlight.moment.entryId);
      expect(row.props.ownerName).toBe(named(item.column));
      // Really drawn, not merely handed down: the row puts it on its own meta line.
      expect(texts(row).join(' | ')).toContain(named(item.column));
    }

    // Every row kind carries it, not only a memory's -- a trip and a declared life event sit in
    // the same mixed list and have the same question to answer.
    const trip = tree.root.findAllByType(TripRow)[0];
    expect(trip.props.ownerName).toBe(named(1));
    expect(texts(trip).join(' | ')).toContain(named(1));
    const event = tree.root.findAllByType(LifeEventRow)[0];
    expect(event.props.ownerName).toBe(named(2));
    expect(texts(event).join(' | ')).toContain(named(2));
  });

  /**
   * 036 T030 <b>fix round 1</b> (review Important 1): the other half of the same meta line.
   *
   * <p>
   * T017 deferred the arrangement of this line with a note saying only the <i>name</i> was in
   * question; T030 moved the name and left the place behind, because it read the note instead of
   * the picture. The prototype's own `row()` builds the line as <b>chip, name, date, place</b> --
   * {@code P[m.who].name + ' · ' + dateText(m) + (m.place && !m.life ? ' · ' + PLACES[m.place][0]
   * : '')} -- and eight approved states draw a place on every listed memory: "You · 8 Jan ·
   * Amman", "Sami · 13 Jan · Zarqa", "Yusuf · 18 Jan · Salt", "A gathering of 11 · Sami · 9 Mar ·
   * Zarqa", "Trip · You · 9 Jun · Lisbon".
   * </p>
   */
  it('says where each listed memory was, after its date (FR-013, fix round 1)', () => {
    const props = baseProps();
    const tree = render(props);

    const moments = itemsOf(props)
      .filter((item) => item.type === 'highlight' && item.highlight?.kind === 'moment');
    // The fixture is only worth anything if it carries both cases.
    expect(moments.some((item) => item.highlight.moment.location)).toBe(true);
    expect(moments.some((item) => !item.highlight.moment.location)).toBe(true);

    for (const item of moments) {
      const expected = item.highlight.moment.location?.name || '';
      const row = tree.root.findAllByType(MomentRow)
        .find((node) => node.props.moment?.entryId === item.highlight.moment.entryId);
      expect(row.props.placeName).toBe(expected);

      const words = texts(row).join(' | ');
      if (expected) {
        // Really drawn, off its own node -- and after the date, the prototype's own order.
        const drawn = row.findAll((n) => n.props?.testID === 'moment-row-place', { deep: false });
        expect(drawn).toHaveLength(1);
        expect(wordsOf(drawn[0])).toBe(expected);
        const when = texts(row).find((t) => t && t !== expected && /\d/.test(t));
        expect(words.indexOf(expected)).toBeGreaterThan(words.indexOf(when));
      } else {
        // A memory with no resolved place says nothing where a place would be -- never an empty
        // separator, and never a guess.
        expect(row.findAll((n) => n.props?.testID === 'moment-row-place')).toHaveLength(0);
      }
    }
  });

  it("takes a trip's place from the first member memory that has one (fix round 1)", () => {
    const props = baseProps();
    const tree = render(props);

    const item = itemWithTripIn(props, 1);
    const members = item.highlight.tripMembers;
    // The trip's own `event` carries no place at all -- title, date and precision, and that is
    // all -- so the row's place can only come from its members, the same way its thumbnail does.
    expect(item.highlight.event.location).toBeUndefined();
    expect(members[0].location.name).toBe('Aqaba');

    const trip = tree.root.findAllByType(TripRow)[0];
    expect(trip.props.placeName).toBe('Aqaba');
    // Read off the place's own node, not the row's words: this trip is *titled* "Aqaba" too, so a
    // substring check on the whole row would pass with no place drawn at all.
    const drawn = trip.findAll((n) => n.props?.testID === 'trip-row-place', { deep: false });
    expect(drawn).toHaveLength(1);
    expect(wordsOf(drawn[0])).toBe('Aqaba');
  });

  /**
   * The prototype's own exclusion, not an omission: its `row()` guards the place with
   * {@code m.place && !m.life}, and `phone-relative-actions.png` draws "Life event · You · 4 Mar"
   * with no place, beside "A gathering of 11 · Sami · 9 Mar · Zarqa", which has one.
   */
  it('says no place on a declared life event, as the prototype does not (FR-011)', () => {
    const props = baseProps();
    const tree = render(props);

    const event = tree.root.findAllByType(LifeEventRow)[0];
    // `LifeEventRow` takes no such prop at all, and nothing is passed to it.
    expect(event.props.placeName).toBeUndefined();
    const words = texts(event).join(' | ');
    for (const name of ['Amman', 'Aqaba', 'Salt']) expect(words).not.toContain(name);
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

  // 036 docsync 036-Q1.3 (code review nit): pins the one-line `showOwner={!ownFullList}`
  // hand-off itself, so dropping it would not pass silently -- `ShowAllList.test.js` already
  // covers what `showOwner` does once it arrives there.
  it('sets `showOwner` on `ShowAllList` for a relative\'s full list, never for the reader\'s own', () => {
    const relative = render(baseProps({ showAllFor: { column: 1, month: null } }));
    expect(showAll(relative).props.showOwner).toBe(true);

    const own = render(baseProps({ showAllFor: { column: 0, month: null } }));
    expect(showAll(own).props.showOwner).toBe(false);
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

  /**
   * 036 T030 (SC-001: "a reader can say whose it is without tapping").
   *
   * <p>
   * T017 drew this line as a face and the words alone and flagged it for this task as thinner
   * than SC-001 asks. It is: on a three-person page it asks a reader to tell three unlabelled
   * 24-point faces apart to know whose year failed to load, and it tells a screen reader -- which
   * sees no face at all -- nothing but "Couldn't load · Try again". Every approved state that
   * draws one names the person: "You · Not born yet", "Sami · Couldn't load · Try again", "Sami ·
   * Loading…", "Hana · Died in 2019".
   * </p>
   */
  it('names the person on their own gap line, the reader as "You" (SC-001)', () => {
    const props = quiet();
    const tree = render(props);

    for (const column of [0, 1, 2]) {
      const words = texts(byTestID(tree, `same-year-list-gap-${column}`)).join(' | ');
      expect(words).toContain(column === 0 ? 'You' : props.shown[column].person.name);
    }
    // Nadia is the reader, so her line says "You" and not her recorded name -- the avatar's own
    // initial still comes from that name, which is a different prop.
    expect(texts(byTestID(tree, 'same-year-list-gap-0')).join(' | ')).not.toContain('Nadia');
  });

  it('names the person on a failed line, which is the retry control itself', () => {
    const tree = render(quiet({ onRetryPerson: jest.fn() }));
    const retry = pressable(tree, 'same-year-list-retry-1');

    expect(texts(retry).join(' | ')).toContain('Sami');
    // ...and says both to a screen reader, which cannot see either.
    expect(retry.props.accessibilityLabel).toContain('Sami');
    expect(retry.props.accessibilityLabel)
      .toContain(gapWording({ status: SameYearStatus.FAILED, year: YEAR }).text);
  });

  it('names the person beside "Died in {year}" on a year they do have something in', () => {
    // The `died-dated` state's own line reads "Hana · Died in 2019" with her face beside it --
    // the same line as every other gap, not a bare note with nothing to say whose it is.
    const props = baseProps();
    const gone = person('p3', 'Hana', { birthYear: 1936, deathYear: 2010 });
    props.shown = [at(0, NADIA), at(1, SAMI), at(2, gone)];
    props.overviewByColumn = { ...props.overviewByColumn, 2: ready(gone, [yearRow(YEAR, 2)]) };
    const tree = render(props);

    const line = byTestID(tree, 'same-year-list-gap-2');
    expect(line).toBeTruthy();
    expect(texts(line).join(' | ')).toContain('Hana');
    expect(texts(line)).toContain(
      gapWording({
        status: SameYearStatus.READY, hasSomething: true, deathYear: 2010, year: YEAR,
      }).diedNote,
    );
    expect(avatars(line)[0].props.name).toBe('Hana');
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

describe('036 T026: the page is told about a dismissal, and keeps no dismissed state of its own', () => {
  it('wires `onDismissed`/`onRestored` into every memory row and every trip row', () => {
    // T025 left these unwired on purpose (the page-wide `dismissed` was T026's); now that the
    // page holds the state, every row must report to it -- a row that reported to nobody could
    // only ever dismiss itself, which is the half of FR-020 this task exists for.
    const onDismissed = jest.fn();
    const onRestored = jest.fn();
    const tree = render(baseProps({ onDismissed, onRestored, onToggleMemory: jest.fn() }));

    const rows = [...tree.root.findAllByType(MomentRow), ...tree.root.findAllByType(TripRow)];
    expect(rows.length).toBeGreaterThan(3);
    for (const row of rows) {
      expect(typeof row.props.onDismissed).toBe('function');
      expect(typeof row.props.onRestored).toBe('function');
    }
  });

  it('draws no placeholder at all while the page has dismissed nothing', () => {
    // The state is the page's (T007's `dismissed`), never this component's: given none, nothing
    // is dismissed, whatever a row's own local state might have been.
    const tree = render(baseProps({ onToggleMemory: jest.fn() }));

    expect(tree.root.findAll(
      (n) => n.props?.testID === 'highlight-list-dismissed-placeholder',
    )).toHaveLength(0);
    expect(byTestID(tree, 'same-year-list-dismissed')).toBeUndefined();
  });

  it('shows no star or Hide on a memory row when nobody is reading (no `currentUserId`)', () => {
    // A memory row's own star/Hide is gated on who *wrote* the memory (`MomentRow.js`'s
    // `showOwnControls`), which is a different question from the `isOwnTimeline` above. With no
    // reader named, `isOwnMemory` answers "nobody owns anything" and no row carries either.
    const tree = render(baseProps());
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

// ---------------------------------------------------------------------------------------------
// 036 T025 (FR-019, FR-020): one memory open in place, and own controls that follow who is
// reading.
//
// What these pin that the row components cannot: `MomentRow`/`MemoryPanel` already hold the whole
// of "a memory opens under its row", "star/Hide belong to whoever wrote it", "gone and failed are
// told apart" and "Open in Journal is the owner's" -- each with its own tests on a person's own
// year page. What is this list's own, and only this list's, is that **three different people's
// rows are on one page at once**: so the answer must be per row, the open memory must be one
// across all three of them, and a relative's row must never be handed the reader's own controls.
// ---------------------------------------------------------------------------------------------

/** One raw entry as the server answers `GET /entries/{id}`, for `MemoryPanel`'s own fetch. The
 * real `adaptEntry` runs over it (never mocked), exactly as `MemoryPanel.test.js` does it. */
const rawEntry = (userId) => ({
  id: 'entry-1',
  journalId: 'journal-1',
  userId,
  date: '2019-01-08',
  datePrecision: 'day',
  createdAt: '2019-01-08T10:00:00.000Z',
  visibility: 'family',
  location: { lat: 31.9, lng: 35.9, name: 'Amman' },
  contentBlocks: [
    { id: 'b1', type: 'text', content: 'We carried the last box up at midnight.' },
    {
      id: 'b2',
      type: 'audio',
      duration: 42000,
      waveform: [1, 2, 3],
      media: [{ id: 'm1', url: 'https://example.test/clip.m4a' }],
    },
  ],
  commentsCount: 0,
});

/** Every open `MemoryPanel`, in whichever of its four states -- "one at a time" is a statement
 * about this number, so it is counted rather than looked for by one id. */
const panels = (tree) => tree.root.findAll(
  (n) => typeof n.props?.testID === 'string' && n.props.testID.startsWith('memory-panel-'),
  { deep: false },
);

/** The expand control of one listed item's row. */
const expandControl = (tree, item) => pressableIn(wrapperFor(tree, item), 'moment-row-expand');

describe('036 T025 (FR-019): a memory opens in place under its row, one at a time', () => {
  it('opens nothing until a memory is named, and marks no row as expanded', () => {
    const tree = render(baseProps({ onToggleMemory: jest.fn() }));

    expect(panels(tree)).toHaveLength(0);
    for (const row of tree.root.findAllByType(MomentRow)) expect(row.props.expanded).toBe(false);
  });

  it("reports the tapped row's own entry id -- never a month, a column or a list position", () => {
    const onToggleMemory = jest.fn();
    const props = baseProps({ onToggleMemory });
    const tree = render(props);

    // Two different people's rows, so "it reported *that* row" is not satisfiable by a constant.
    act(() => { expandControl(tree, itemWithMoment(props, 'n1')).props.onPress(); });
    act(() => { expandControl(tree, itemWithMoment(props, 'y1')).props.onPress(); });

    expect(onToggleMemory.mock.calls).toEqual([['n1'], ['y1']]);
  });

  it('draws the panel under exactly the named row, and under no other -- across three people', async () => {
    JournalApi.getEntry.mockResolvedValue(rawEntry(VIEWER_ID));
    const props = baseProps({ openEntryId: 'n1', onToggleMemory: jest.fn() });
    const tree = await renderAsync(props);

    // The property, not an example: every memory row on the page agrees with `openEntryId`.
    const rows = tree.root.findAllByType(MomentRow);
    expect(rows.length).toBeGreaterThan(2);
    for (const row of rows) {
      expect(row.props.expanded).toBe(row.props.moment.entryId === 'n1');
    }

    // ...and exactly one panel exists, inside the named row's own wrapper.
    expect(panels(tree)).toHaveLength(1);
    expect(wrapperFor(tree, itemWithMoment(props, 'n1')).findAll(
      (n) => n.props?.testID === 'memory-panel-memory', { deep: false },
    )).toHaveLength(1);
  });

  it("shows the memory's date, place, text and voice recording (FR-019)", async () => {
    JournalApi.getEntry.mockResolvedValue(rawEntry(VIEWER_ID));
    const tree = await renderAsync(baseProps({ openEntryId: 'n1', onToggleMemory: jest.fn() }));

    expect(JournalApi.getEntry).toHaveBeenCalledWith('n1');
    const words = texts(tree);
    // 036 T030 fix round 1: read inside the panel, not across the whole tree -- the row above it
    // now draws its own place too, and this assertion is about the panel's.
    expect(texts(panels(tree)[0]).some((t) => t.includes('Amman'))).toBe(true);
    expect(words.some((t) => t.includes('8 Jan 2019'))).toBe(true);
    expect(words.some((t) => t.includes('We carried the last box up at midnight.'))).toBe(true);
    // The voice note, playable -- `AudioPlayer` is the probe this suite already mocks.
    const players = tree.root.findAllByType('AudioPlayer');
    expect(players).toHaveLength(1);
    expect(players[0].props.uri).toBe('https://example.test/clip.m4a');
  });

  it("opening another person's memory moves the one panel, never adds a second", async () => {
    JournalApi.getEntry.mockResolvedValue(rawEntry(VIEWER_ID));
    const props = baseProps({ openEntryId: 'n1', onToggleMemory: jest.fn() });
    const tree = await renderAsync(props);
    expect(panels(tree)).toHaveLength(1);

    // T007's `openMemory` holds "one at a time"; what this pins is that the list draws it that
    // way -- a second person's memory open is still one panel, and under their row.
    const next = baseProps({ openEntryId: 'y1', onToggleMemory: jest.fn() });
    await updateAsync(tree, next);

    expect(panels(tree)).toHaveLength(1);
    expect(wrapperFor(tree, itemWithMoment(next, 'y1')).findAll(
      (n) => n.props?.testID === 'memory-panel-memory', { deep: false },
    )).toHaveLength(1);
    expect(wrapperFor(tree, itemWithMoment(next, 'n1')).findAll(
      (n) => typeof n.props?.testID === 'string' && n.props.testID.startsWith('memory-panel-'),
    )).toHaveLength(0);
  });

  it('tapping the open memory again reports it, for T007 to close', async () => {
    JournalApi.getEntry.mockResolvedValue(rawEntry(VIEWER_ID));
    const onToggleMemory = jest.fn();
    const props = baseProps({ openEntryId: 'n1', onToggleMemory });
    const tree = await renderAsync(props);

    act(() => { expandControl(tree, itemWithMoment(props, 'n1')).props.onPress(); });

    // `toggleMemory(entryId)` on the one already open is what closes it (T007's own reducer) --
    // this component reports the tap and decides nothing.
    expect(onToggleMemory).toHaveBeenCalledWith('n1');
  });

  it('a trip row and a declared life event carry no memory panel of their own', () => {
    const props = baseProps({ openEntryId: 'n1', onToggleMemory: jest.fn() });
    const tree = render(props);

    // FR-019 is about a memory. A trip is several, and a life event is none.
    expect(pressableIn(wrapperFor(tree, itemWithTripIn(props, 1)), 'moment-row-expand'))
      .toBeUndefined();
    expect(tree.root.findAllByType(TripRow)[0].props.expanded).toBeUndefined();
    expect(tree.root.findAllByType(LifeEventRow)[0].props.expanded).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------------------------
// Fix round 1 (review Important 1): the page's half-height photo follows the panel that is on
// screen, not the id that is held.
//
// `sameYearOpenMemoryShown` is what the page asks instead of `openEntryId !== null`. Every case
// here is checked **against the component itself** -- the number of panels it actually draws for
// the same props -- because agreeing with the component is the whole of what the function is for:
// the page shrinks the photo above a panel, so an answer the rows disagree with is the bug.
// ---------------------------------------------------------------------------------------------

describe('`sameYearOpenMemoryShown`, so the shrunk photo follows the open panel (fix round 1)', () => {
  const panelsDrawnFor = async (props) => panels(await renderAsync(props)).length;

  /** The function and the component, for one set of props -- asserted as a pair every time. */
  const bothFor = async (props) => ({
    says: sameYearOpenMemoryShown(props),
    panels: await panelsDrawnFor(props),
  });

  beforeEach(() => {
    JournalApi.getEntry.mockResolvedValue(rawEntry(VIEWER_ID));
  });

  it('is `false` when no memory is open at all', async () => {
    expect(await bothFor(baseProps({ onToggleMemory: jest.fn() })))
      .toEqual({ says: false, panels: 0 });
  });

  it('is `true` for a memory with a highlight row of its own on the page', async () => {
    expect(await bothFor(baseProps({ openEntryId: 'n1', onToggleMemory: jest.fn() })))
      .toEqual({ says: true, panels: 1 });
  });

  it('is `false` for a memory the page lists only as a count line -- no row, no panel', async () => {
    // `n2` is one of Nadia's October memories, which has no highlight of its own: the page offers
    // it as a count line, and a count line has no expand control and no panel.
    const props = baseProps({ openEntryId: 'n2', onToggleMemory: jest.fn() });
    expect(itemWithMoment(props, 'n2')).toBeUndefined();

    expect(await bothFor(props)).toEqual({ says: false, panels: 0 });
  });

  it("is `false` once the page switches to another person's full list -- the stuck photo", async () => {
    // ⚠ The route the review found, and the reason this function exists. The reader opens their
    // own memory (`n1`, Nadia's own highlight) and then taps *Sami's* "and N more": the page
    // replaces the month-grouped rows with Sami's own list, where `n1` is not a row at all. The
    // id is still held -- deliberately, so coming back finds the memory still open -- so a page
    // reading `openEntryId !== null` would keep the large photo at half height above nothing.
    const open = baseProps({ openEntryId: 'n1', onToggleMemory: jest.fn() });
    expect(await bothFor(open)).toEqual({ says: true, panels: 1 });

    const switched = { ...open, showAllFor: { column: 1, month: null } };
    expect(sameYearFullListOpen(switched)).toBe(true);
    expect(switched.byColumn[1].moments.some((m) => m.entryId === 'n1')).toBe(false);

    expect(await bothFor(switched)).toEqual({ says: false, panels: 0 });
  });

  it("is `true` in the open full list for a memory that *is* one of its rows", async () => {
    // The counterpart, so the case above is not merely "a full list is open". `n2` has no
    // highlight row, but it is one of Nadia's memories, so her own full list does draw it.
    const props = baseProps({
      openEntryId: 'n2', showAllFor: { column: 0, month: null }, onToggleMemory: jest.fn(),
    });
    expect(await bothFor(props)).toEqual({ says: true, panels: 1 });
  });

  it('is `false` once a re-read brings the open memory\'s row back missing', async () => {
    // The second route one derived flag covers, and the one no transition could clear on:
    // `onAfterWrite` re-reads all three people's year, and hiding the memory that is open (or
    // losing access to it) is a read that comes back without its row.
    const before = baseProps({ openEntryId: 'n1', onToggleMemory: jest.fn() });
    expect(await bothFor(before)).toEqual({ says: true, panels: 1 });

    const after = {
      ...before,
      byColumn: {
        ...before.byColumn,
        0: { highlights: [], moreCount: 0, moments: [] },
      },
    };
    expect(await bothFor(after)).toEqual({ says: false, panels: 0 });
  });

  it('ignores a `showAllFor` naming somebody no longer shown, as the component does', async () => {
    // FR-007 again: `personFullList` answers `null`, so the month-grouped rows are what is drawn
    // and the open memory among them is still open.
    const props = baseProps({
      openEntryId: 'n1', showAllFor: { column: 7, month: null }, onToggleMemory: jest.fn(),
    });
    expect(sameYearFullListOpen(props)).toBe(false);

    expect(await bothFor(props)).toEqual({ says: true, panels: 1 });
  });
});

describe('036 T025 (FR-019): a gone memory and one that failed to load are told apart', () => {
  it('says a gone memory is unavailable, with nothing to retry', async () => {
    // A 404 is "gone, or no longer shared with this reader" -- there is nothing a second attempt
    // could fix, which is why `MemoryPanel` offers none.
    const error = new Error('not found');
    error.status = 404;
    JournalApi.getEntry.mockRejectedValue(error);

    const tree = await renderAsync(baseProps({ openEntryId: 'n1', onToggleMemory: jest.fn() }));

    expect(byTestID(tree, 'memory-panel-memory-gone')).toBeTruthy();
    expect(byTestID(tree, 'memory-panel-memory-error')).toBeUndefined();
    const words = texts(tree);
    expect(words).toContain(TIMELINE_MEMORY_UNAVAILABLE_TEXT);
    expect(words).not.toContain(TIMELINE_RETRY_BUTTON_TEXT);
  });

  it('says a failed one failed, with "Try again" -- a different panel, different words', async () => {
    const error = new Error('offline');
    error.status = 500;
    JournalApi.getEntry.mockRejectedValue(error);

    const tree = await renderAsync(baseProps({ openEntryId: 'n1', onToggleMemory: jest.fn() }));

    expect(byTestID(tree, 'memory-panel-memory-error')).toBeTruthy();
    expect(byTestID(tree, 'memory-panel-memory-gone')).toBeUndefined();
    const words = texts(tree);
    expect(words).toContain(TIMELINE_MEMORY_LOAD_ERROR_TEXT);
    expect(words).toContain(TIMELINE_RETRY_BUTTON_TEXT);
    expect(words).not.toContain(TIMELINE_MEMORY_UNAVAILABLE_TEXT);
  });
});

describe('036 T025 (FR-020, User Story 6 Scenario 2): own controls follow who is reading', () => {
  it("puts star and Hide on exactly the reader's own memory rows, and on no other", () => {
    const props = baseProps({ currentUserId: VIEWER_ID, onToggleMemory: jest.fn() });
    const tree = render(props);

    const rows = highlightsOf(props).filter((item) => item.highlight?.kind === 'moment');
    expect(rows.length).toBeGreaterThan(2);
    // The fixture is only worth anything if it spans both answers -- three people's rows, in one
    // list, with the reader's among them.
    expect(rows.some((item) => item.highlight.moment.authorId === VIEWER_ID)).toBe(true);
    expect(rows.some((item) => item.highlight.moment.authorId !== VIEWER_ID)).toBe(true);

    // The property, not an example: for *every* row on the page, both controls are present
    // exactly when the reader wrote that memory. A relative's memory is written by the relative,
    // so a relative's row never carries either. (`MomentRow.js`'s own header settles why the gate
    // is authorship rather than whose Timeline it is: a memory has one author to ask.)
    for (const item of rows) {
      const own = item.highlight.moment.authorId === VIEWER_ID;
      const wrapper = wrapperFor(tree, item);
      expect(Boolean(pressableIn(wrapper, 'moment-row-star'))).toBe(own);
      expect(Boolean(pressableIn(wrapper, 'moment-row-hide'))).toBe(own);
    }
  });

  it("keeps a trip row's Hide on whose Timeline it is, never on `currentUserId`", () => {
    // The two gates are different questions and must not collapse into one (`MomentRow.js`'s own
    // header): a trip has several members and no single author, so FR-013 keeps it on
    // `isOwnTimeline`, which T017 already wired per row.
    const props = baseProps({ currentUserId: VIEWER_ID, onToggleMemory: jest.fn() });
    const tree = render(props);

    const relative = wrapperFor(tree, itemWithTripIn(props, 1));
    expect(pressableIn(relative, 'trip-row-not-for-me')).toBeTruthy();
    expect(pressableIn(relative, 'trip-row-hide')).toBeUndefined();
  });

  it('"Open in Journal" is drawn in the reader\'s own open memory, and reports its entry id', async () => {
    JournalApi.getEntry.mockResolvedValue(rawEntry(VIEWER_ID));
    const onOpenInJournal = jest.fn();
    const props = baseProps({
      currentUserId: VIEWER_ID, openEntryId: 'n1', onToggleMemory: jest.fn(), onOpenInJournal,
    });
    const tree = await renderAsync(props);

    expect(texts(tree)).toContain(TIMELINE_OPEN_IN_JOURNAL_TEXT);
    const open = byTestID(tree, 'memory-panel-memory').findAll(
      (n) => n.props?.accessibilityLabel === TIMELINE_OPEN_IN_JOURNAL_TEXT
        && typeof n.props?.onPress === 'function',
      { deep: false },
    )[0];
    act(() => { open.props.onPress(); });

    expect(onOpenInJournal).toHaveBeenCalledWith('n1');
  });

  it('a relative\'s open memory carries no "Open in Journal" at all', async () => {
    // The same page, the same reader, a different row: the gate is the fetched memory's own
    // author (`isOwnMemory`), so this is the one that must come out the other way.
    JournalApi.getEntry.mockResolvedValue(rawEntry(SAMI.personId));
    const props = baseProps({
      currentUserId: VIEWER_ID,
      openEntryId: 's1',
      onToggleMemory: jest.fn(),
      onOpenInJournal: jest.fn(),
    });
    props.byColumn = {
      ...props.byColumn,
      1: {
        ...props.byColumn[1],
        highlights: [{ kind: 'moment', moment: S1, reason: S_GATHERING_REASON }],
      },
    };
    const tree = await renderAsync(props);

    expect(byTestID(tree, 'memory-panel-memory')).toBeTruthy();
    expect(texts(tree)).not.toContain(TIMELINE_OPEN_IN_JOURNAL_TEXT);
    // ...and the relative's own row still has none of the reader's controls either.
    const wrapper = wrapperFor(tree, itemWithMoment(props, 's1'));
    expect(pressableIn(wrapper, 'moment-row-star')).toBeUndefined();
    expect(pressableIn(wrapper, 'moment-row-hide')).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------------------------
// 036 T025/T026 (FR-020): "A 'Not for me' or its Undo MUST apply to every row on the page showing
// the same pick, and change nobody else's view."
//
// The requirement has two halves that pull against each other, and a single fixture holds both:
// **three relatives' rows, two of them showing one and the same pick and the third showing a
// different one.** Dismissing the first must carry to the second (the half T026 builds) and must
// not touch the third (the half T025 pinned, and which T026 could break by scoping a shared pick
// too broadly).
//
// ⚠ T025's own version of this file asserted that the *other* person's row did **not** move,
// because at that point there was no page-wide dismissal state at all and a dismissal could only
// ever reach the row it was tapped on. That assertion is inverted here -- it was the statement of
// a boundary, not of the rule -- and its vacuity guard (two different columns, one dismiss key)
// is kept and extended with the third row, which is what now carries "and no further".
// ---------------------------------------------------------------------------------------------

describe('036 T025/T026 (FR-020): a dismissal reaches every row showing that pick, and no other', () => {
  /** One pick two of the people on screen were both offered -- `MomentRow`'s own dismissable
   * shape (a gathering with a key) on a relative's row, twice, with the very same key. */
  const SHARED_PICK = { kind: 'gathering', dismissKey: 'shared-eid-lunch' };

  /** A second, unrelated guess, on a third row -- a relative's again, so it carries its own "Not
   * for me" and could have moved, which is what makes "it did not" worth asserting. */
  const OTHER_PICK = { kind: 'gathering', dismissKey: 'other-gathering' };

  /**
   * Sami's row and one of Yusuf's show {@link SHARED_PICK}; Yusuf's other row shows
   * {@link OTHER_PICK}. Two people, two keys, three rows.
   */
  const samePickOnTwoPeople = () => {
    const props = baseProps({ currentUserId: VIEWER_ID, onToggleMemory: jest.fn() });
    props.byColumn = {
      ...props.byColumn,
      1: {
        ...props.byColumn[1],
        highlights: [{ kind: 'moment', moment: S1, reason: SHARED_PICK }],
      },
      2: {
        ...props.byColumn[2],
        highlights: [
          { kind: 'moment', moment: Y3, reason: SHARED_PICK },
          { kind: 'moment', moment: Y1, reason: OTHER_PICK },
        ],
      },
    };
    return props;
  };

  /** The three rows the fixture is built around, with the guards that stop every test below from
   * passing for a reason that has nothing to do with the rule. */
  const threeRows = (props) => {
    const tapped = itemWithMoment(props, 's1');
    const sharing = itemWithMoment(props, 'y3');
    const unrelated = itemWithMoment(props, 'y1');

    // Two different people's rows, one dismiss key between them...
    expect(tapped.column).not.toBe(sharing.column);
    expect(tapped.highlight.reason.dismissKey).toBe(sharing.highlight.reason.dismissKey);
    // ...and a third row, on one of those same people, showing a different pick.
    expect(unrelated.column).toBe(sharing.column);
    expect(unrelated.highlight.reason.dismissKey)
      .not.toBe(tapped.highlight.reason.dismissKey);

    return { tapped, sharing, unrelated };
  };

  /** The page's own placeholders under a node -- outermost only, so the composite `View` and the
   * host element it renders to count once (the same `{ deep: false }` every other finder here
   * uses). */
  const placeholdersIn = (node) =>
    node.findAll(
      (n) => n.props?.testID === 'highlight-list-dismissed-placeholder', { deep: false },
    );

  /** A row that is showing the page's own "Not for me · Undo" in its place. */
  const expectDismissed = (tree, item) => {
    const wrapper = wrapperFor(tree, item);
    expect(placeholdersIn(wrapper)).toHaveLength(1);
    expect(texts(wrapper)).toContain(TIMELINE_NOT_FOR_ME_TEXT);
    expect(pressableIn(wrapper, 'highlight-list-dismissed-undo')).toBeTruthy();
    // The row itself is gone from its place, which is what "in its place" means.
    expect(wrapper.findAllByType(MomentRow)).toHaveLength(0);
    expect(wrapper.findAllByType(TripRow)).toHaveLength(0);
  };

  /** A row that is exactly as it was: its own row, its own "Not for me", no placeholder. */
  const expectUntouched = (tree, item) => {
    const wrapper = wrapperFor(tree, item);
    expect(placeholdersIn(wrapper)).toHaveLength(0);
    expect(wrapper.findAll((n) => n.props?.testID === 'moment-row-dismissed')).toHaveLength(0);
    expect(wrapper.findAll((n) => n.props?.testID === 'trip-row-dismissed')).toHaveLength(0);
    expect(pressableIn(wrapper, 'moment-row-not-for-me')).toBeTruthy();
  };

  it('draws the placeholder on exactly the rows showing a dismissed pick', () => {
    // The rendering rule on its own, with the page's state handed in rather than tapped into
    // being: every row with that key, whatever column it is in -- and no other row.
    const props = samePickOnTwoPeople();
    const { tapped, sharing, unrelated } = threeRows(props);
    props.dismissed = new Map([[SHARED_PICK.dismissKey, 's1']]);

    const tree = render(props);

    expectDismissed(tree, tapped);
    expectDismissed(tree, sharing);
    expectUntouched(tree, unrelated);
    // Two rows show the pick, so it is already represented twice -- nothing is appended for it.
    expect(byTestID(tree, 'same-year-list-dismissed')).toBeUndefined();
    expect(placeholdersIn(tree.root)).toHaveLength(2);
  });

  it("carries a dismissal made on one person's row to the other person's row showing that pick", async () => {
    dismissCandidate.mockResolvedValue({});
    const props = samePickOnTwoPeople();
    const { tapped, sharing, unrelated } = threeRows(props);

    const tree = renderPage(props);
    await pressAsync(pressableIn(wrapperFor(tree, tapped), 'moment-row-not-for-me'));

    // One write, against the person whose row was tapped -- never a second one for the other's.
    expect(dismissCandidate).toHaveBeenCalledTimes(1);
    expect(dismissCandidate).toHaveBeenCalledWith(SHARED_PICK.dismissKey, SAMI.personId);

    // FR-020, the half T026 builds: both rows showing that pick now say "Not for me", each with
    // its own Undo -- in another person's column, with nothing tapped there.
    expectDismissed(tree, tapped);
    expectDismissed(tree, sharing);

    // FR-020, the half T025 pinned: a row showing a *different* pick is exactly as it was.
    expectUntouched(tree, unrelated);
  });

  it("restores every row sharing the key -- from the row that was never tapped", async () => {
    // The Undo is taken on the *other* person's row, which is the strongest form of "its Undo
    // applies to every row showing the same pick": the row that owns the local state of the
    // dismissal is not the row being undone.
    dismissCandidate.mockResolvedValue({});
    restoreCandidate.mockResolvedValue({});
    const props = samePickOnTwoPeople();
    const { tapped, sharing, unrelated } = threeRows(props);

    const tree = renderPage(props);
    await pressAsync(pressableIn(wrapperFor(tree, tapped), 'moment-row-not-for-me'));
    expectDismissed(tree, sharing);

    await pressAsync(pressableIn(wrapperFor(tree, sharing), 'highlight-list-dismissed-undo'));

    expect(restoreCandidate).toHaveBeenCalledTimes(1);
    expect(restoreCandidate).toHaveBeenCalledWith(SHARED_PICK.dismissKey);

    // Both rows are back, each offering "Not for me" again, and nothing is left dismissed.
    expectUntouched(tree, tapped);
    expectUntouched(tree, sharing);
    expectUntouched(tree, unrelated);
    expect(placeholdersIn(tree.root)).toHaveLength(0);
  });

  it('a trip row dismissed on a relative goes to the placeholder, and comes back from it', async () => {
    // The other dismissable row (`TripRow`), and the case `029`'s own contract says always leaves
    // the fetch: the page's state is what holds the Undo once it does.
    dismissCandidate.mockResolvedValue({});
    restoreCandidate.mockResolvedValue({});
    const props = baseProps({ currentUserId: VIEWER_ID, onToggleMemory: jest.fn() });
    const trip = itemWithTripIn(props, 1);

    const tree = renderPage(props);
    await pressAsync(pressableIn(wrapperFor(tree, trip), 'trip-row-not-for-me'));

    expect(dismissCandidate).toHaveBeenCalledWith(S_TRIP_REASON.dismissKey, SAMI.personId);
    expect(placeholdersIn(wrapperFor(tree, trip))).toHaveLength(1);
    // No other row on the page shows that pick, so no other row moved.
    expect(placeholdersIn(tree.root)).toHaveLength(1);

    await pressAsync(pressableIn(wrapperFor(tree, trip), 'highlight-list-dismissed-undo'));

    expect(restoreCandidate).toHaveBeenCalledWith(S_TRIP_REASON.dismissKey);
    expect(wrapperFor(tree, trip).findAllByType(TripRow)).toHaveLength(1);
    expect(placeholdersIn(tree.root)).toHaveLength(0);
  });

  it('keeps the Undo on the page once the dismissed pick has left every column\'s own fetch', async () => {
    // The second layer `HighlightList.js` keeps for one person, generalised to three: a pick no
    // row shows any more (a dismissed trip, after the re-read) still carries its Undo, appended
    // after the rows rather than spliced back into a place it no longer has.
    restoreCandidate.mockResolvedValue({});
    const onRestored = jest.fn();
    const onAfterWrite = jest.fn();
    const props = baseProps({
      dismissed: new Map([['gone-pick', null]]),
      onRestored,
      onAfterWrite,
      onToggleMemory: jest.fn(),
    });
    expect(highlightsOf(props).some(
      (item) => item.highlight?.reason?.dismissKey === 'gone-pick',
    )).toBe(false);

    const tree = render(props);
    const appended = byTestID(tree, 'same-year-list-dismissed');
    expect(appended).toBeTruthy();
    expect(placeholdersIn(appended)).toHaveLength(1);
    expect(texts(appended)).toContain(TIMELINE_UNDO_TEXT);

    await pressAsync(pressableIn(appended, 'highlight-list-dismissed-undo'));

    expect(restoreCandidate).toHaveBeenCalledWith('gone-pick');
    expect(onRestored).toHaveBeenCalledWith('gone-pick');
    // The Undo is a write like any other, so the page re-reads (research R7).
    expect(onAfterWrite).toHaveBeenCalledTimes(1);
  });

  /**
   * 036 T030 (FR-020: "MUST behave as on a person's own year page").
   *
   * <p>
   * T026 appended its placeholder for any dismissed key no drawn row still <i>shows</i>. A
   * memory that the next fetch picks again under a <b>different</b> reason comes back and draws
   * normally -- so the reader could see the memory listed under February and, at the very bottom
   * of the page, a second orphaned "Not for me · Undo" for the same thing. `HighlightList.js`
   * (and the web's released `LifelineYearPage.jsx` it is ported from) has never had that: it
   * follows a dismissed memory by its own `entryId`, "present even if the reason that re-picked
   * it has changed". The fixture below is exactly that case: the dismissal is tracked against
   * `n1`, whose row is drawn under a reason carrying a different dismiss key.
   * </p>
   */
  it('appends no second Undo for a memory re-picked under another reason (FR-020)', () => {
    const props = baseProps({ onToggleMemory: jest.fn() });
    // Nadia's January row is drawn, under `n1-starred` -- a different key from the one dismissed.
    const drawn = highlightsOf(props)
      .find((item) => item.highlight?.moment?.entryId === 'n1');
    expect(drawn).toBeTruthy();
    expect(drawn.highlight.reason.dismissKey).toBe(N1_REASON.dismissKey);

    const tree = render({
      ...props,
      dismissed: new Map([['n1-gathering', 'n1']]),
    });

    // The row itself is there, as a row, and there is no orphan appended below the list.
    expect(tree.root.findAllByType(MomentRow).map((row) => row.props.moment?.entryId))
      .toContain('n1');
    expect(byTestID(tree, 'same-year-list-dismissed')).toBeUndefined();
  });

  it('still appends a dismissed trip\'s Undo, which has no entry to come back as', () => {
    // The other half of the same rule, and the reason it is not simply "drop every dismissal
    // whose row came back": a trip has no `entryId` of its own (`TripRow` reports `null`), so it
    // is followed by its key, exactly as it was before.
    const props = baseProps({
      dismissed: new Map([['gone-trip', null]]),
      onToggleMemory: jest.fn(),
    });
    const tree = render(props);
    expect(byTestID(tree, 'same-year-list-dismissed')).toBeTruthy();
  });

  it('draws no placeholder at all inside a person\'s open full list (FR-016)', () => {
    // FR-016: a relative's own full list carries "no reason labels and no 'Not for me'" -- so a
    // dismissal of the page's is not drawn there either, whether or not a row would have shown it.
    const props = baseProps({
      showAllFor: { column: 1, month: null },
      dismissed: new Map([[S_GATHERING_REASON.dismissKey, 's1'], ['gone-pick', null]]),
      onToggleMemory: jest.fn(),
    });
    const tree = render(props);

    expect(showAll(tree)).toBeTruthy();
    expect(placeholdersIn(tree.root)).toHaveLength(0);
    expect(byTestID(tree, 'same-year-list-dismissed')).toBeUndefined();
    expect(texts(tree)).not.toContain(TIMELINE_NOT_FOR_ME_TEXT);
  });

  it('the open memory is no longer shown once its own row has gone to a placeholder', async () => {
    // Fix round 1's rule, which this task could have broken: the page's half-height large photo
    // follows the panel that is actually drawn (`sameYearOpenMemoryShown`), and a row replaced by
    // a placeholder draws none. Dismissing *Sami's* row is what takes Yusuf's open memory away.
    const props = samePickOnTwoPeople();
    props.openEntryId = 'y3';
    expect(sameYearOpenMemoryShown(props)).toBe(true);

    const dismissedProps = { ...props, dismissed: new Map([[SHARED_PICK.dismissKey, 's1']]) };
    expect(sameYearOpenMemoryShown(dismissedProps)).toBe(false);

    // ...and the component agrees: no panel is on screen for it.
    const tree = await renderAsync(dismissedProps);
    expect(tree.root.findAll(
      (n) => typeof n.props?.testID === 'string' && n.props.testID.startsWith('memory-panel-'),
    )).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------------------------
// 036 T026 (FR-028): "A star, Hide, 'Not for me' or Undo that fails MUST say so and leave the row
// as it was" -- which on a page with three people's rows on it means the failure must not leave
// *some* rows changed and others not. Nothing is recorded page-wide until the write lands.
// ---------------------------------------------------------------------------------------------

describe('036 T026 (FR-028): a dismissal that fails says so and leaves every row as it was', () => {
  const SHARED_PICK = { kind: 'gathering', dismissKey: 'shared-eid-lunch' };

  const samePickOnTwoPeople = () => {
    const props = baseProps({ currentUserId: VIEWER_ID, onToggleMemory: jest.fn() });
    props.byColumn = {
      ...props.byColumn,
      1: {
        ...props.byColumn[1],
        highlights: [{ kind: 'moment', moment: S1, reason: SHARED_PICK }],
      },
      2: {
        ...props.byColumn[2],
        highlights: [{ kind: 'moment', moment: Y3, reason: SHARED_PICK }],
      },
    };
    return props;
  };

  it('says "Couldn\'t save. Try again" on the row, and dismisses no row anywhere', async () => {
    dismissCandidate.mockRejectedValue(new Error('offline'));
    const props = samePickOnTwoPeople();
    const tapped = itemWithMoment(props, 's1');
    const sharing = itemWithMoment(props, 'y3');

    const tree = renderPage(props);
    await pressAsync(pressableIn(wrapperFor(tree, tapped), 'moment-row-not-for-me'));

    // The prototype's own `save-error` state: said on the row that was tapped.
    const wrapper = wrapperFor(tree, tapped);
    expect(wrapper.findAll((n) => n.props?.testID === 'moment-row-dismiss-error'))
      .not.toHaveLength(0);
    expect(texts(wrapper)).toContain(TIMELINE_CAPTION_SAVE_ERROR_TEXT);

    // The row is as it was -- still its own row, still offering "Not for me" to try again.
    expect(wrapper.findAllByType(MomentRow)).toHaveLength(1);
    expect(pressableIn(wrapper, 'moment-row-not-for-me')).toBeTruthy();

    // And nothing partial: the row sharing the pick is untouched, because nothing was recorded
    // for the page at all. A failure that updated some rows and not others is the one shape this
    // page could fail in that a one-person list could not.
    expect(tree.root.findAll(
      (n) => n.props?.testID === 'highlight-list-dismissed-placeholder',
    )).toHaveLength(0);
    expect(wrapperFor(tree, sharing).findAllByType(MomentRow)).toHaveLength(1);
    expect(pressableIn(wrapperFor(tree, sharing), 'moment-row-not-for-me')).toBeTruthy();
  });

  it('says so on an Undo that fails, and leaves every dismissed row dismissed', async () => {
    dismissCandidate.mockResolvedValue({});
    restoreCandidate.mockRejectedValue(new Error('offline'));
    const props = samePickOnTwoPeople();
    const tapped = itemWithMoment(props, 's1');
    const sharing = itemWithMoment(props, 'y3');

    const tree = renderPage(props);
    await pressAsync(pressableIn(wrapperFor(tree, tapped), 'moment-row-not-for-me'));
    await pressAsync(pressableIn(wrapperFor(tree, sharing), 'highlight-list-dismissed-undo'));

    const wrapper = wrapperFor(tree, sharing);
    expect(wrapper.findAll((n) => n.props?.testID === 'highlight-list-dismissed-error'))
      .not.toHaveLength(0);
    expect(texts(wrapper)).toContain(TIMELINE_CAPTION_SAVE_ERROR_TEXT);

    // Both rows are still dismissed -- an Undo that did not land restores nothing, here or on the
    // other person's row, and the Undo is still there to be tried again.
    expect(tree.root.findAll(
      (n) => n.props?.testID === 'highlight-list-dismissed-placeholder', { deep: false },
    )).toHaveLength(2);
    expect(pressableIn(wrapper, 'highlight-list-dismissed-undo')).toBeTruthy();
    expect(pressableIn(wrapperFor(tree, tapped), 'highlight-list-dismissed-undo')).toBeTruthy();
  });

  it('re-reads the page once a dismissal lands, and not when one fails', async () => {
    // research R7: the refetch (and with it the announcement to the Generations side) is owed by a
    // write that *succeeded*, never by one that did not.
    const onAfterWrite = jest.fn();
    dismissCandidate.mockResolvedValue({});
    const props = samePickOnTwoPeople();
    props.onAfterWrite = onAfterWrite;
    const tapped = itemWithMoment(props, 's1');

    const tree = renderPage(props);
    await pressAsync(pressableIn(wrapperFor(tree, tapped), 'moment-row-not-for-me'));
    expect(onAfterWrite).toHaveBeenCalledTimes(1);

    // The Undo is a write too, and it re-reads as well.
    restoreCandidate.mockResolvedValue({});
    await pressAsync(pressableIn(wrapperFor(tree, tapped), 'highlight-list-dismissed-undo'));
    expect(onAfterWrite).toHaveBeenCalledTimes(2);

    // A failure asks for nothing.
    dismissCandidate.mockRejectedValue(new Error('offline'));
    await pressAsync(pressableIn(wrapperFor(tree, tapped), 'moment-row-not-for-me'));
    expect(onAfterWrite).toHaveBeenCalledTimes(2);
  });
});

describe("036 T025 (FR-016, FR-020): hidden trips in the reader's own full list", () => {
  const HIDDEN_TRIP = {
    tripKey: 'trip-hidden-1',
    forEveryone: true,
    event: { title: 'Petra', date: '2019-05-01', precision: 'day' },
  };

  const withHiddenTrips = (column, overrides) => {
    const props = baseProps({
      showAllFor: { column, month: null }, onToggleMemory: jest.fn(), ...overrides,
    });
    props.byColumn = {
      ...props.byColumn,
      [column]: { ...props.byColumn[column], hiddenTrips: [HIDDEN_TRIP] },
    };
    return props;
  };

  it('offers them, with "Show in highlights", when the open list is the reader\'s own', () => {
    const props = withHiddenTrips(0, { currentUserId: VIEWER_ID });
    expect(props.shown[0].person.isSelf).toBe(true);
    const tree = render(props);

    const list = showAll(tree);
    expect(list.props.isOwnTimeline).toBe(true);
    expect(list.props.hiddenTrips).toBe(props.byColumn[0].hiddenTrips);
    const words = texts(tree);
    expect(words).toContain(TIMELINE_HIDDEN_TRIPS_HEADING_TEXT);
    expect(words).toContain(TIMELINE_SHOW_IN_HIGHLIGHTS_TEXT);
    expect(pressable(tree, 'hidden-trip-show')).toBeTruthy();
  });

  it("offers none of it in a relative's full list, even if the read carries some (FR-016)", () => {
    // Fail-closed: the section is withheld because the list is not the reader's own, never
    // because this particular read happened to be empty.
    const props = withHiddenTrips(1, { currentUserId: VIEWER_ID });
    expect(props.shown[1].person.isSelf).toBe(false);
    expect(props.byColumn[1].hiddenTrips).toHaveLength(1);
    const tree = render(props);

    const list = showAll(tree);
    expect(list.props.isOwnTimeline).toBeFalsy();
    expect(list.props.hiddenTrips).toBeFalsy();
    expect(texts(tree)).not.toContain(TIMELINE_HIDDEN_TRIPS_HEADING_TEXT);
    expect(tree.root.findAll((n) => n.props?.testID === 'hidden-trip-row')).toHaveLength(0);
  });

  it('opens one memory of the full list in place too, by the same `openEntryId`', async () => {
    JournalApi.getEntry.mockResolvedValue(rawEntry(VIEWER_ID));
    const props = baseProps({
      showAllFor: { column: 0, month: null },
      currentUserId: VIEWER_ID,
      openEntryId: 'n2',
      onToggleMemory: jest.fn(),
      onOpenInJournal: jest.fn(),
    });
    const tree = await renderAsync(props);

    const list = showAll(tree);
    expect(list.props.expandedEntryId).toBe('n2');
    expect(list.props.onToggleExpand).toBe(props.onToggleMemory);
    expect(list.props.currentUserId).toBe(VIEWER_ID);
    expect(list.props.onOpenInJournal).toBe(props.onOpenInJournal);
    expect(panels(tree)).toHaveLength(1);
  });
});

describe("036 T025: `onAfterWrite`, so a write that lands is not left stale (T017's own flag)", () => {
  it('is forwarded to every memory row, every trip row and the full list', () => {
    const onAfterWrite = jest.fn();
    const tree = render(baseProps({ onAfterWrite, onToggleMemory: jest.fn() }));

    const rows = [...tree.root.findAllByType(MomentRow), ...tree.root.findAllByType(TripRow)];
    expect(rows.length).toBeGreaterThan(3);
    for (const row of rows) expect(row.props.onAfterWrite).toBe(onAfterWrite);

    const full = render(baseProps({
      onAfterWrite, showAllFor: { column: 0, month: null }, onToggleMemory: jest.fn(),
    }));
    expect(showAll(full).props.onAfterWrite).toBe(onAfterWrite);
  });

  it("calls it once a Hide on the reader's own trip row succeeds", async () => {
    hideTrip.mockResolvedValue({});
    const onAfterWrite = jest.fn();
    const props = baseProps({ onAfterWrite, currentUserId: VIEWER_ID, onToggleMemory: jest.fn() });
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

    await pressAsync(pressableIn(wrapperFor(tree, itemWithTripIn(props, 0)), 'trip-row-hide'));

    expect(hideTrip).toHaveBeenCalledWith('trip-amman');
    expect(onAfterWrite).toHaveBeenCalledTimes(1);
  });

  it("calls it once a star on the reader's own memory row succeeds", async () => {
    setTimelineMark.mockResolvedValue({});
    const onAfterWrite = jest.fn();
    const props = baseProps({ onAfterWrite, currentUserId: VIEWER_ID, onToggleMemory: jest.fn() });
    const tree = render(props);

    await pressAsync(pressableIn(wrapperFor(tree, itemWithMoment(props, 'n1')), 'moment-row-star'));

    expect(setTimelineMark).toHaveBeenCalledWith('n1', 'starred');
    expect(onAfterWrite).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------------------------
// 036 T027 (FR-017, User Story 6 Scenario 4): "Tapping the face beside a listed memory MUST show
// only that person."
//
// T017 drew the face with no handler on it and left the wiring here by name. What this pins is
// the half that belongs to this component: every listed item's own face is a control, it reports
// **its own column** (three people's rows are in one list, so a face reporting the wrong one
// would show the wrong person alone), and with nobody listening it is not a control at all -- the
// same "nothing listening means nothing tappable" rule the rest of this file keeps.
// ---------------------------------------------------------------------------------------------

describe('036 T027 (FR-017): the face beside a listed memory shows only that person', () => {
  const ownerIn = (tree, item) => pressable(tree, `same-year-list-owner-${item.key}`);

  it('reports the tapped item\'s own column, for every listed item of every person', () => {
    const onShowOnlyPerson = jest.fn();
    const props = baseProps({ onShowOnlyPerson });
    const tree = render(props);

    const items = itemsOf(props).filter((item) => item.type === 'highlight');
    expect(items.length).toBeGreaterThan(2);
    // All three people have at least one listed item, so this is a real per-row check rather than
    // one person's rows asserted three times.
    expect(new Set(items.map((item) => item.column)).size).toBe(3);

    for (const item of items) {
      onShowOnlyPerson.mockClear();
      press(tree, `same-year-list-owner-${item.key}`);
      expect(onShowOnlyPerson).toHaveBeenCalledWith(item.column);
    }
  });

  it('says whose face it is, as a button', () => {
    const props = baseProps({ onShowOnlyPerson: jest.fn() });
    const tree = render(props);
    const item = itemsOf(props).find((entry) => entry.type === 'highlight' && entry.column === 1);

    const face = ownerIn(tree, item);
    expect(face.props.accessibilityRole).toBe('button');
    expect(face.props.accessibilityLabel).toContain('Sami');
    expect(face.props.accessibilityHint).toBe(TIMELINE_SHOW_ONLY_PERSON_HINT_TEXT);
  });

  it('is not a control at all with nobody listening', () => {
    const props = baseProps();
    const tree = render(props);
    const item = itemsOf(props).find(
      (entry) => entry.type === 'highlight' && entry.column === 0,
    );

    expect(ownerIn(tree, item)).toBeUndefined();
    // ...but the face is still drawn beside the row, and the row still names its owner
    // (FR-013, SC-001). 036 T030 moved the name from under the face into the row's own meta
    // line, which is where every approved state puts it -- so the gutter is the face alone and
    // the name is found on the row. Nadia is the reader, so it reads "You".
    const owner = byTestID(tree, `same-year-list-owner-${item.key}`);
    expect(owner).toBeDefined();
    expect(owner.findAll((n) => n.type && n.type.displayName === 'Avatar')[0].props.name)
      .toBe('Nadia');
    const row = tree.root.findAllByType(MomentRow)
      .find((node) => node.props.moment?.entryId === item.highlight.moment.entryId);
    expect(row.props.ownerName).toBe('You');
  });
});

// ---------------------------------------------------------------------------------------------
// 041 T004: the caller's own words, per person, once a caller's `year` is not one shared number.
// ---------------------------------------------------------------------------------------------

describe("041 T004: each person's own gap, resolved through `yearFor` (not compared directly)", () => {
  /**
   * Before this task `describePerson` matched an overview's year row with `row.year === year`
   * and handed `year` straight to `gapWording`. That is harmless for every 036 caller, which
   * always passes a plain number -- but the moment a caller passes `yearFor(person)` (041 T001's
   * own shape), `row.year === year` compares a number against a function and can never match, and
   * `Number.isInteger(year)` is `false`, so `gapWording` reads "no open year at all" for
   * *everybody*, whatever they actually have. This fixture pins the repair: each person's own
   * resolved year (age 30: born-year + 30) carries their own content, with nothing in `byColumn`
   * to fall back on, so the gap line can only come out right if each one's own year was actually
   * looked up.
   */
  const AGE = 30;
  const yearForAge = (person) => (
    Number.isInteger(person?.birthYear) ? person.birthYear + AGE : null
  );

  it("finds each person's own content at their own resolved year, so no gap line is drawn", () => {
    const props = baseProps({
      year: yearForAge,
      byColumn: { 0: {}, 1: {}, 2: {} },
      overviewByColumn: {
        0: ready(NADIA, [yearRow(NADIA.birthYear + AGE, 3)]),
        1: ready(SAMI, [yearRow(SAMI.birthYear + AGE, 5)]),
        2: ready(YUSUF, [yearRow(YUSUF.birthYear + AGE, 2)]),
      },
    });
    const tree = render(props);

    // Each one has something at their *own* year -- a gap line would be the bug reaching the
    // screen (it would say "There is nothing yet" for all three, having found no open year).
    for (const column of [0, 1, 2]) {
      expect(byTestID(tree, `same-year-list-gap-${column}`)).toBeUndefined();
    }
  });

  it("still says 'Nothing saved for {year}' for the one person who truly has nothing at theirs", () => {
    const props = baseProps({
      year: yearForAge,
      byColumn: { 0: {}, 1: {}, 2: {} },
      overviewByColumn: {
        0: ready(NADIA, [yearRow(NADIA.birthYear + AGE, 3)]),
        1: ready(SAMI, [yearRow(SAMI.birthYear + AGE, 5)]),
        // Yusuf's own resolved year (1966) is empty; his overview only holds a different year.
        2: ready(YUSUF, [yearRow(YUSUF.birthYear + AGE + 5, 2)]),
      },
    });
    const tree = render(props);

    expect(byTestID(tree, 'same-year-list-gap-0')).toBeUndefined();
    expect(byTestID(tree, 'same-year-list-gap-1')).toBeUndefined();

    const expected = gapWording({
      status: SameYearStatus.READY,
      hasSomething: false,
      birthYear: YUSUF.birthYear,
      year: YUSUF.birthYear + AGE,
    });
    expect(expected.text).toBe(`Nothing saved for ${YUSUF.birthYear + AGE}`);
    expect(texts(byTestID(tree, 'same-year-list-gap-2'))).toContain(expected.text);
  });

  it("says \"Not born yet\" against a person's own year, never a year that happens to be another's", () => {
    // A reader born after everyone else's age-30 year: at age 30 she herself is not yet 30 in
    // calendar terms relative to a shared year, but what must be checked is *her own* resolved
    // year against *her own* birth year -- so give her a resolved year before her own birth.
    const dana = person('p4', 'Dana', { isSelf: true, birthYear: 2000 });
    const props = baseProps({
      shown: [at(0, dana)],
      byColumn: { 0: {} },
      overviewByColumn: { 0: ready(dana, []) },
      statusByColumn: { 0: SameYearStatus.READY },
      year: () => 1999, // before Dana's own 2000 birth year
    });
    const tree = render(props);

    const expected = gapWording({
      status: SameYearStatus.READY, hasSomething: false, birthYear: 2000, year: 1999,
    });
    expect(texts(byTestID(tree, 'same-year-list-gap-0'))).toContain(expected.text);
  });
});

describe('041 T004: "Sometime that year" is the caller\'s own words (sometimeLabel)', () => {
  it('falls back to `listGroups`\' own label when the caller gives nothing (036 unchanged)', () => {
    const props = baseProps();
    const expected = groupsOf(props).find((group) => group.key === SOMETIME);
    const tree = render(props);

    expect(wordsOf(byTestID(tree, `same-year-list-heading-${SOMETIME}`))).toBe(expected.label);
  });

  it('draws exactly the caller\'s own words instead, when given one', () => {
    const props = baseProps({ sometimeLabel: 'Sometime that year' });
    const tree = render(props);

    expect(wordsOf(byTestID(tree, `same-year-list-heading-${SOMETIME}`)))
      .toBe('Sometime that year');
  });

  /**
   * The known issue this task repairs: `listGroups`' own merged label for the `SOMETIME` group is
   * built from "the first shown entry's own resolved year" -- correct for Same year (one shared
   * year, so the placeholder is always right) and wrong once people's years genuinely differ,
   * because the group can hold several people's items at once. This fixture gives Nadia (column
   * 0, first shown) and Yusuf (column 2) different resolved years, each with a year-only
   * highlight landing in the merged group -- so the placeholder, if it reached the screen, would
   * name Nadia's year on a heading that also covers Yusuf's completely different one.
   */
  it('never lets the per-first-person placeholder reach the screen once years differ', () => {
    const yusufYearOnly = memory('y9', '1966-01-01', [photo('y9a')], 'Sometime long ago', 'year', YUSUF.personId);
    const props = baseProps({
      year: (p) => (p?.personId === YUSUF.personId ? 1966 : 2022),
      sometimeLabel: 'Sometime that year',
      byColumn: {
        0: { highlights: [], moreCount: 0, moments: [] },
        1: { highlights: [], moreCount: 0, moments: [] },
        2: { highlights: [], moreCount: 0, moments: [yusufYearOnly] },
      },
      overviewByColumn: {
        0: ready(NADIA, [yearRow(2022, 0)]),
        1: ready(SAMI, [yearRow(2022, 0)]),
        2: ready(YUSUF, [yearRow(1966, 1)]),
      },
    });

    // The fixture is only worth anything if `listGroups` really would have named Nadia's year --
    // the bug this task fixes, pinned directly against the function it would have reached for.
    const wouldHaveShown = groupsOf(props).find((group) => group.key === SOMETIME);
    expect(wouldHaveShown.label).toContain('2022');
    expect(wouldHaveShown.label).not.toContain('1966');

    const tree = render(props);
    const heading = wordsOf(byTestID(tree, `same-year-list-heading-${SOMETIME}`));
    expect(heading).toBe('Sometime that year');
    expect(heading).not.toContain('2022');
    expect(heading).not.toContain('1966');
  });
});

describe('041 T004: a count line\'s own words are the caller\'s (countLineTextOf)', () => {
  it('draws `listGroups`\' own text when the caller gives nothing (036 unchanged)', () => {
    const props = baseProps();
    const tree = render(props);

    const august = itemsOf(props).find(
      (item) => item.type === 'count' && item.column === 1 && item.monthKey === 8,
    );
    expect(texts(byTestID(tree, `same-year-list-count-1-8`))).toContain(august.text);
  });

  it("overrides one count line's own words, leaving its tap and its own identity alone", () => {
    const countLineTextOf = jest.fn((item) => (
      item.column === 1 && item.monthKey === 8 ? 'Sami: 2 memories · Aug 1993 →' : undefined
    ));
    const onShowAllForPerson = jest.fn();
    const props = baseProps({ countLineTextOf, onShowAllForPerson });
    const tree = render(props);

    const node = byTestID(tree, 'same-year-list-count-1-8');
    expect(texts(node)).toContain('Sami: 2 memories · Aug 1993 →');
    expect(node.props.accessibilityLabel).toBe('Sami: 2 memories · Aug 1993 →');

    // Still the same row, reporting the same tap -- the override changes only the words.
    press(tree, 'same-year-list-count-1-8');
    expect(onShowAllForPerson).toHaveBeenCalledWith(1, 8);

    // Called with the whole item, so a caller can build whatever it needs from it.
    const call = countLineTextOf.mock.calls.find(([item]) => item.column === 1 && item.monthKey === 8);
    expect(call[0]).toMatchObject({ type: 'count', column: 1, monthKey: 8, count: 2 });
  });

  it('answering `undefined` for a particular line falls back to its own default text', () => {
    const countLineTextOf = jest.fn(() => undefined);
    const props = baseProps({ countLineTextOf });
    const tree = render(props);

    const august = itemsOf(props).find(
      (item) => item.type === 'count' && item.column === 1 && item.monthKey === 8,
    );
    expect(texts(byTestID(tree, 'same-year-list-count-1-8'))).toContain(august.text);
  });
});
