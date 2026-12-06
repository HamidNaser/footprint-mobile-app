/**
 * 036 T025 -- Same year's open year page, with one memory opened in place: the large photo
 * shrinks, the panel carries the memory, the controls on each of three people's rows are the ones
 * that belong to whoever is reading, and a write that lands brings the page current (FR-019,
 * FR-020, FR-029; prototype states `memory` and `relative-actions`).
 *
 * <p>
 * Everything here is driven through `SameYear` itself with nothing in `sy/` stubbed -- the mock
 * boundary is the network and the native media only, the same boundary `SameYear.months.test.js`
 * and `SameYear.gaps.test.js` already keep. That is the point of this file rather than
 * `SameYearList.test.js`: three of the four things it pins are <b>joins between components</b>
 * that a list test cannot see at all.
 * </p>
 * <ul>
 *   <li><b>The shrink (FR-019).</b> The flag is `SameYearPhotos`' own `memoryOpen`, the open
 *   memory is `useSameYearPlace`'s own `openEntryId`, and the row that opens it is three
 *   components away from either. Measured as the large photo's actual height, before and after,
 *   rather than as a prop -- `sameYearLargeHeight`'s own halving is already pinned in
 *   `SameYearPhotos.test.js`, and what is unknown is whether a tapped row ever reaches it.</li>
 *   <li><b>One at a time, across three people (FR-019).</b> The rule is T007's; what this adds is
 *   that the page's rows actually share one `openEntryId`, so a second person's memory closes the
 *   first.</li>
 *   <li><b>Own controls, per person (FR-020, User Story 6 Scenario 2).</b> Asserted over every
 *   memory row on the page at once: star and Hide are present exactly on the rows the reader
 *   wrote, which on a three-person page means a relative's row never carries either.</li>
 *   <li><b>`onAfterWrite` (T017's own open flag).</b> Counted as a real re-read of the server,
 *   never as a callback firing: the page closes over `announceTimelineChange`, which
 *   `useSameYearData` subscribes to, and the only evidence that the chain is joined is
 *   `getLifelineYear` being asked again.</li>
 * </ul>
 */

jest.mock('../../../../context/AuthContext', () => ({
  __esModule: true,
  useAuth: () => ({ user: { id: 'viewer-1', name: 'Viewer' }, isAuthenticated: true }),
}));
jest.mock('../../../../api/LifelineApi', () => ({
  getLifeline: jest.fn(),
  getLifelineChain: jest.fn(() => Promise.resolve(null)),
  getLifelineYear: jest.fn(),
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
jest.mock('../../../media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});
jest.mock('../../../media/VideoThumbnail', () => {
  const R = require('react');
  return { __esModule: true, VideoThumbnail: (props) => R.createElement('VideoThumbnail', props) };
});

import React from 'react';
import { act, create } from 'react-test-renderer';
import { PanResponder, StyleSheet, Text } from 'react-native';

jest.spyOn(PanResponder, 'create').mockImplementation((config) => ({ panHandlers: config }));

import SameYear from '../SameYear';
import { JournalApi } from '../../../../api/JournalApi';
import {
  getLifeline,
  getLifelineChain,
  getLifelineYear,
  setTimelineMark,
} from '../../../../api/LifelineApi';
import { TIMELINE_OPEN_IN_JOURNAL_TEXT } from '../../timelineWording';

// ---------------------------------------------------------------------------------------------
// Fixtures -- `SameYear.months.test.js`'s own family and shared year. Each person's one memory of
// 2019 is titled with their own name and **authored by that person**, which is what makes "whose
// controls are these?" answerable: the reader is Maria.
// ---------------------------------------------------------------------------------------------

const VIEWER_ID = 'viewer-1';

const MARIA = { personId: 'p1', isSelf: true, name: 'Maria', avatar: null, birthYear: 1985 };
const KARIM = { personId: 'p2', isSelf: false, name: 'Karim', avatar: null, birthYear: 1960 };
const KHALED = { personId: 'p4', isSelf: false, name: 'Khaled', avatar: null, birthYear: 1935 };
const PEOPLE = { p1: MARIA, p2: KARIM, p4: KHALED };

const SHARED_YEAR = 2019;

const photoItem = (id) => ({
  id,
  url: `https://x.test/${id}.jpg`,
  thumbnailUrl: `https://x.test/${id}-t.jpg`,
  kind: 'photo',
});

/** Maria's memory is the reader's own (`authorId` is the signed-in id); the other two are their
 * owners'. `authorId` is the field `isOwnMemory` actually reads. */
const MEMORY_OF = {
  p1: {
    entryId: 'm-p1',
    title: 'Maria in March',
    date: '2019-03-04',
    datePrecision: 'day',
    media: [photoItem('m-p1-a')],
    authorId: VIEWER_ID,
  },
  p2: {
    entryId: 'm-p2',
    title: 'Karim in June',
    date: '2019-06-11',
    datePrecision: 'day',
    media: [photoItem('m-p2-a')],
    authorId: 'p2',
  },
  p4: {
    entryId: 'm-p4',
    title: 'Khaled in October',
    date: '2019-10-20',
    datePrecision: 'day',
    media: [photoItem('m-p4-a')],
    authorId: 'p4',
  },
};

/** Which signed-in id each memory belongs to, as the Journal's own entry read answers it -- the
 * same ownership the list rows read off `authorId`, so the panel and the row agree. */
const AUTHOR_OF_ENTRY = {
  'm-p1': VIEWER_ID,
  'm-p2': 'p2',
  'm-p4': 'p4',
};

const rawEntry = (entryId) => ({
  id: entryId,
  journalId: 'journal-1',
  userId: AUTHOR_OF_ENTRY[entryId] || 'someone-else',
  date: '2019-03-04',
  datePrecision: 'day',
  createdAt: '2019-03-04T10:00:00.000Z',
  visibility: 'family',
  location: { lat: 31.9, lng: 35.9, name: 'Amman' },
  contentBlocks: [
    { id: 'b1', type: 'text', content: `The whole of ${entryId}, written out.` },
    {
      id: 'b2',
      type: 'audio',
      duration: 42000,
      waveform: [1, 2, 3],
      media: [{ id: `${entryId}-audio`, url: `https://x.test/${entryId}.m4a` }],
    },
  ],
  commentsCount: 0,
});

const yearRow = (year) => ({
  year,
  momentCount: 3,
  isBirthYear: false,
  previewMedia: [{ id: `preview-${year}`, thumbnailUrl: 'https://x.test/a.jpg' }],
  milestones: [],
});

function overviewFor(personId) {
  const person = personId === null ? MARIA : PEOPLE[personId];
  return {
    person,
    years: [yearRow(SHARED_YEAR)],
    lineage: personId === null ? [MARIA, KARIM, KHALED] : [PEOPLE[personId]],
  };
}

function yearPayload(memory, options, key) {
  if (!memory) {
    return options.view === 'all' ? { moments: [], hiddenTrips: [] } : {
      highlights: [], moreCount: 0, caption: null, gateway: [],
    };
  }
  if (options.view === 'all') return { moments: [memory], hiddenTrips: [] };
  return {
    highlights: [{
      kind: 'moment',
      moment: memory,
      reason: { kind: 'starred', dismissKey: `${key}-s` },
    }],
    moreCount: 0,
    caption: null,
    gateway: [],
  };
}

beforeEach(() => {
  getLifeline.mockReset();
  getLifeline.mockImplementation((personId) => Promise.resolve(overviewFor(personId ?? null)));
  getLifelineChain.mockReset();
  getLifelineChain.mockResolvedValue(null);
  getLifelineYear.mockReset();
  getLifelineYear.mockImplementation((personId, year, options = {}) => {
    const key = personId ?? 'p1';
    return Promise.resolve(
      yearPayload(year === SHARED_YEAR ? MEMORY_OF[key] : null, options, key),
    );
  });
  JournalApi.getEntry.mockReset();
  JournalApi.getEntry.mockImplementation((entryId) => Promise.resolve(rawEntry(entryId)));
  setTimelineMark.mockReset();
  setTimelineMark.mockResolvedValue({});
});

// ---------------------------------------------------------------------------------------------
// Harness -- `SameYear.months.test.js`'s own, trimmed.
// ---------------------------------------------------------------------------------------------

const flush = () => act(async () => {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
});

const mounted = [];

afterEach(() => {
  act(() => {
    mounted.forEach((tree) => {
      try {
        tree.unmount();
      } catch {
        /* already gone */
      }
    });
  });
  mounted.length = 0;
  jest.clearAllMocks();
});

const control = (tree, testID) => tree.root.findAll(
  (node) => node.props?.testID === testID && typeof node.props?.onPress === 'function',
  { deep: false },
)[0];

const node = (tree, testID) => tree.root.findAll(
  (n) => n.props?.testID === testID, { deep: false },
)[0];

async function pressNode(found) {
  if (!found) throw new Error('no such control');
  await act(async () => { await found.props.onPress(); });
  await flush();
  await flush();
}

async function press(tree, testID) {
  const found = control(tree, testID);
  if (!found) throw new Error(`no control with testID "${testID}"`);
  await pressNode(found);
}

function textsIn(found) {
  if (!found) return [];
  return found.findAllByType(Text).map((element) => {
    const children = Array.isArray(element.props.children)
      ? element.props.children.flat(3)
      : [element.props.children];
    return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
  });
}

/**
 * The page, on the shared year. `currentUserId` is given by default because that is how the real
 * call site gives it -- `TimelineScreen.js` reads `useAuth().user.id` once and hands the same
 * value to both sides of the tab (pinned at that call site in
 * `screens/__tests__/TimelineScreen.sameYear.test.js`, so this suite can take it as given).
 */
async function mountYearPage(props) {
  let tree;
  await act(async () => {
    tree = create(<SameYear visible currentUserId={VIEWER_ID} {...props} />);
  });
  mounted.push(tree);
  await flush();
  await flush();
  await press(tree, `same-year-row-${SHARED_YEAR}`);
  return tree;
}

/** Every memory row on the page, as its own wrapper node. */
const memoryRows = (tree) => tree.root.findAll(
  (n) => n.props?.testID === 'moment-row-wrapper', { deep: false },
);

/** The one memory row whose words carry this title -- three people's rows are on screen at once,
 * so a row control's own testID is not unique the way it is on a person's own year page. */
const rowFor = (tree, title) =>
  memoryRows(tree).find((wrapper) => textsIn(wrapper).some((t) => t.includes(title)));

const controlIn = (wrapper, testID) => wrapper.findAll(
  (n) => n.props?.testID === testID && typeof n.props?.onPress === 'function',
  { deep: false },
)[0];

/** Every open `MemoryPanel`, whichever of its four states it is in. */
const panels = (tree) => tree.root.findAll(
  (n) => typeof n.props?.testID === 'string' && n.props.testID.startsWith('memory-panel-'),
  { deep: false },
);

/** The large photo's own height, as the photo area actually laid it out. */
const largeHeight = (tree) =>
  StyleSheet.flatten(node(tree, 'same-year-photos-large').props.style).height;

// ---------------------------------------------------------------------------------------------
// FR-019: the memory opens, and the large photo shrinks.
// ---------------------------------------------------------------------------------------------

describe('036 T025 (FR-019, User Story 6 Scenario 1): a memory opens in place and the photo shrinks', () => {
  it('shrinks the large photo to half while the memory is open, and restores it on closing', async () => {
    const tree = await mountYearPage();
    const full = largeHeight(tree);
    expect(full).toBeGreaterThan(0);
    expect(panels(tree)).toHaveLength(0);

    await pressNode(controlIn(rowFor(tree, 'Maria in March'), 'moment-row-expand'));

    // The approved `memory` state: the panel is open and the photo above it is half the height it
    // was. Measured, not read off a prop -- the point is that a tapped row reaches the photo area.
    expect(panels(tree)).toHaveLength(1);
    expect(largeHeight(tree)).toBe(Math.round(full / 2));

    await pressNode(controlIn(rowFor(tree, 'Maria in March'), 'moment-row-expand'));

    expect(panels(tree)).toHaveLength(0);
    expect(largeHeight(tree)).toBe(full);
  });

  it('carries the memory itself -- its place and date, its words and its voice recording', async () => {
    const tree = await mountYearPage();

    await pressNode(controlIn(rowFor(tree, 'Maria in March'), 'moment-row-expand'));

    expect(JournalApi.getEntry).toHaveBeenCalledWith('m-p1');
    const words = textsIn(node(tree, 'memory-panel-memory'));
    expect(words.some((t) => t.includes('Amman'))).toBe(true);
    expect(words.some((t) => t.includes('4 Mar 2019'))).toBe(true);
    expect(words.some((t) => t.includes('The whole of m-p1, written out.'))).toBe(true);
    expect(tree.root.findAllByType('AudioPlayer')).toHaveLength(1);
  });

  it("opening a relative's memory closes the reader's own -- one at a time across three people", async () => {
    const tree = await mountYearPage();
    await pressNode(controlIn(rowFor(tree, 'Maria in March'), 'moment-row-expand'));
    expect(panels(tree)).toHaveLength(1);

    await pressNode(controlIn(rowFor(tree, 'Karim in June'), 'moment-row-expand'));

    // Still one panel, and it is under the row that was just tapped.
    expect(panels(tree)).toHaveLength(1);
    expect(rowFor(tree, 'Karim in June').findAll(
      (n) => n.props?.testID === 'memory-panel-memory', { deep: false },
    )).toHaveLength(1);
    expect(rowFor(tree, 'Maria in March').findAll(
      (n) => typeof n.props?.testID === 'string' && n.props.testID.startsWith('memory-panel-'),
    )).toHaveLength(0);
    expect(largeHeight(tree)).toBeLessThan(
      StyleSheet.flatten(node(tree, 'same-year-photos-large').props.style).height * 2,
    );
  });
});

// ---------------------------------------------------------------------------------------------
// Fix round 1 (review Important 1): the shrunk photo never outlives the panel under it.
//
// The page holds one `openEntryId` for all three people and clears it only on a year change, so
// the id can outlive the row that opened it. Both routes below are reachable on the page as it
// stands, and in each the panel is simply not drawn (no row matches the id) -- so what is measured
// here is the large photo, which is the only thing that could have been left wrong.
// ---------------------------------------------------------------------------------------------

describe('036 T025 fix round 1 (FR-019): the large photo follows the panel, not the held id', () => {
  /** Karim with a second memory of the year, so his "and N more" is actually offered. */
  const KARIM_SECOND = {
    entryId: 'm-p2-b',
    title: 'Karim in September',
    date: '2019-09-02',
    datePrecision: 'day',
    media: [photoItem('m-p2-b-a')],
    authorId: 'p2',
  };

  const karimHasMore = () => {
    getLifelineYear.mockImplementation((personId, year, options = {}) => {
      const key = personId ?? 'p1';
      if (year !== SHARED_YEAR) return Promise.resolve(yearPayload(null, options, key));
      if (key !== 'p2') return Promise.resolve(yearPayload(MEMORY_OF[key], options, key));
      if (options.view === 'all') {
        return Promise.resolve({ moments: [MEMORY_OF.p2, KARIM_SECOND], hiddenTrips: [] });
      }
      return Promise.resolve({
        highlights: [{
          kind: 'moment',
          moment: MEMORY_OF.p2,
          reason: { kind: 'starred', dismissKey: 'p2-s' },
        }],
        moreCount: 1,
        caption: null,
        gateway: [],
      });
    });
  };

  it("restores it when another person's full list replaces the rows the memory was in", async () => {
    // ⚠ Reachable today, and the route the review found. Maria opens her own memory, then taps
    // *Karim's* "and N more": the page draws Karim's own list, in which her memory is not a row at
    // all, so no panel is open anywhere -- and before this fix the large photo stayed at half
    // height above nothing, with no way back but opening and closing a second memory.
    karimHasMore();
    const tree = await mountYearPage();
    const full = largeHeight(tree);

    await pressNode(controlIn(rowFor(tree, 'Maria in March'), 'moment-row-expand'));
    expect(panels(tree)).toHaveLength(1);
    expect(largeHeight(tree)).toBe(Math.round(full / 2));

    await press(tree, 'same-year-list-more-1');

    // Karim's own list is what is on screen now, and nothing is open on it.
    expect(node(tree, 'same-year-list-show-all')).toBeTruthy();
    expect(panels(tree)).toHaveLength(0);
    expect(largeHeight(tree)).toBe(full);
  });

  it('opens the memory again, still open, when the reader goes back to the highlights', async () => {
    // The other half of the same decision: this side keeps one open memory for the page on
    // purpose (`SameYearList.js`), so the id is *not* cleared on the way out -- coming back finds
    // the memory where it was left rather than closed behind the reader.
    karimHasMore();
    const tree = await mountYearPage();
    const full = largeHeight(tree);

    await pressNode(controlIn(rowFor(tree, 'Maria in March'), 'moment-row-expand'));
    await press(tree, 'same-year-list-more-1');
    expect(largeHeight(tree)).toBe(full);

    await press(tree, 'show-all-back');

    expect(panels(tree)).toHaveLength(1);
    expect(largeHeight(tree)).toBe(Math.round(full / 2));
  });

  it("restores it when a write's own re-read brings the open memory's row back missing", async () => {
    // The second route, which no transition could have cleared on: starring re-reads all three
    // people's year (`onAfterWrite`), and a read can come back without the row that is open --
    // the memory hidden, or no longer shared with the reader.
    const tree = await mountYearPage();
    const full = largeHeight(tree);

    await pressNode(controlIn(rowFor(tree, 'Maria in March'), 'moment-row-expand'));
    expect(largeHeight(tree)).toBe(Math.round(full / 2));

    getLifelineYear.mockImplementation((personId, year, options = {}) => {
      const key = personId ?? 'p1';
      const memory = year === SHARED_YEAR && key !== 'p1' ? MEMORY_OF[key] : null;
      return Promise.resolve(yearPayload(memory, options, key));
    });
    await pressNode(controlIn(rowFor(tree, 'Maria in March'), 'moment-row-star'));

    expect(setTimelineMark).toHaveBeenCalledWith('m-p1', 'starred');
    expect(rowFor(tree, 'Maria in March')).toBeUndefined();
    expect(panels(tree)).toHaveLength(0);
    expect(largeHeight(tree)).toBe(full);
  });
});

// ---------------------------------------------------------------------------------------------
// FR-020, User Story 6 Scenario 2: whose controls are on whose row.
// ---------------------------------------------------------------------------------------------

describe('036 T025 (FR-020, User Story 6 Scenario 2): own controls on own rows only', () => {
  it('draws star and Hide on exactly the rows the reader wrote, on the assembled page', async () => {
    const tree = await mountYearPage();

    const rows = memoryRows(tree);
    expect(rows).toHaveLength(3);

    // The property over every row at once: the fixture has one of the reader's own and two
    // relatives', so both answers are exercised and neither can pass by accident.
    for (const wrapper of rows) {
      const own = textsIn(wrapper).some((t) => t.includes('Maria in March'));
      expect(Boolean(controlIn(wrapper, 'moment-row-star'))).toBe(own);
      expect(Boolean(controlIn(wrapper, 'moment-row-hide'))).toBe(own);
      // The expand control is every row's, for any reader (FR-019 is a MUST for every memory).
      expect(controlIn(wrapper, 'moment-row-expand')).toBeTruthy();
    }
  });

  it('offers "Open in Journal" in the reader\'s own open memory and in no relative\'s', async () => {
    const tree = await mountYearPage();

    await pressNode(controlIn(rowFor(tree, 'Maria in March'), 'moment-row-expand'));
    expect(textsIn(node(tree, 'memory-panel-memory'))).toContain(TIMELINE_OPEN_IN_JOURNAL_TEXT);

    await pressNode(controlIn(rowFor(tree, 'Khaled in October'), 'moment-row-expand'));
    expect(textsIn(node(tree, 'memory-panel-memory')))
      .not.toContain(TIMELINE_OPEN_IN_JOURNAL_TEXT);
  });

  it('hands the page\'s own "Open in Journal" the memory that is open', async () => {
    const onOpenInJournal = jest.fn();
    const tree = await mountYearPage({ onOpenInJournal });

    await pressNode(controlIn(rowFor(tree, 'Maria in March'), 'moment-row-expand'));
    const open = node(tree, 'memory-panel-memory').findAll(
      (n) => n.props?.accessibilityLabel === TIMELINE_OPEN_IN_JOURNAL_TEXT
        && typeof n.props?.onPress === 'function',
      { deep: false },
    )[0];
    await pressNode(open);

    // Navigation itself is `TimelineScreen.js`'s, handed down unchanged -- see
    // `screens/__tests__/TimelineScreen.sameYear.test.js` for the call it actually makes.
    expect(onOpenInJournal).toHaveBeenCalledWith('m-p1');
  });

  it('keeps the open memory while the reader opens it in the Journal (FR-029, SC-005)', async () => {
    // Nothing on the way out touches the page's own state: "Open in Journal" is a navigation call
    // and nothing else, which is what makes coming back land in the same place.
    const tree = await mountYearPage({ onOpenInJournal: jest.fn() });
    await pressNode(controlIn(rowFor(tree, 'Maria in March'), 'moment-row-expand'));
    const before = largeHeight(tree);

    const open = node(tree, 'memory-panel-memory').findAll(
      (n) => n.props?.accessibilityLabel === TIMELINE_OPEN_IN_JOURNAL_TEXT
        && typeof n.props?.onPress === 'function',
      { deep: false },
    )[0];
    await pressNode(open);

    expect(panels(tree)).toHaveLength(1);
    expect(rowFor(tree, 'Maria in March').findAll(
      (n) => n.props?.testID === 'memory-panel-memory', { deep: false },
    )).toHaveLength(1);
    expect(largeHeight(tree)).toBe(before);
  });
});

// ---------------------------------------------------------------------------------------------
// T017's own open flag: a write that lands brings the page current.
// ---------------------------------------------------------------------------------------------

describe('036 T025: a successful write re-reads the year, rather than waiting for a refetch', () => {
  it('re-reads every shown person\'s year once a star on the reader\'s own memory succeeds', async () => {
    const tree = await mountYearPage();
    getLifelineYear.mockClear();

    await pressNode(controlIn(rowFor(tree, 'Maria in March'), 'moment-row-star'));

    expect(setTimelineMark).toHaveBeenCalledWith('m-p1', 'starred');
    // The evidence that `onAfterWrite` is actually joined to anything: the server is asked again.
    // `announceTimelineChange` is what the page calls, and `useSameYearData` subscribes to it, so
    // every read it holds is marked stale -- all three people's, both views.
    expect(getLifelineYear).toHaveBeenCalled();
    const asked = new Set(getLifelineYear.mock.calls.map(([personId]) => personId ?? 'me'));
    expect(asked).toEqual(new Set(['me', 'p2', 'p4']));
  });

  it('asks for nothing when no write has happened', async () => {
    // The counterpart, so the test above is not merely counting the page's ordinary reads.
    const tree = await mountYearPage();
    getLifelineYear.mockClear();

    await pressNode(controlIn(rowFor(tree, 'Maria in March'), 'moment-row-expand'));

    expect(getLifelineYear).not.toHaveBeenCalled();
  });
});
