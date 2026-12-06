/**
 * 036 T027 -- Same year's open year page with <b>one person shown alone</b> (FR-006, FR-017;
 * prototype state `one-person`).
 *
 * <p>
 * `only` is one field reached from two places -- a tapped card on the list of years (FR-006,
 * T011/T019) and a tapped face beside a listed memory (FR-017, this task) -- so everything here
 * is asserted <b>for both routes</b>. What each of them must produce is the same page:
 * </p>
 * <ul>
 *   <li><b>the list limited to that person</b> (FR-017: "list and photos limited to that person"),
 *   which is `shownColumns`' own collapsing, already true before this task;</li>
 *   <li><b>every chosen person's photo row still drawn, the others dimmed</b> (FR-017: "the other
 *   rows MUST be dimmed") -- a dimmed row keeps its own photos, which is what the approved
 *   `one-person` state shows and what the rows collapsing to one person destroyed. <b>This is the
 *   cross-task flag T007 recorded and T019 confirmed</b> ("setting `only` via a card tap currently
 *   collapses `SameYearPhotos`'s rows to one person rather than dimming the other two ... T027 owns
 *   the dimming"), and it is fixed in one place for both routes;</li>
 *   <li><b>the way back</b> -- T019's own **Show all three** control, reused rather than rebuilt,
 *   which must appear on the face-tap route too and must put every row back undimmed.</li>
 * </ul>
 * <p>
 * It is driven through `SameYear` itself with nothing in `sy/` stubbed -- the mock boundary is the
 * network and the native media only, exactly as `SameYear.memory.test.js` and
 * `SameYear.months.test.js` keep it. That is the point of this file rather than the two component
 * suites: the dimming is a join between `useSameYearData` (whose year it reads),
 * `useSameYearPlace` (`only`) and two components, and no component test can see it whole.
 * </p>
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
import {
  getLifeline,
  getLifelineChain,
  getLifelineYear,
} from '../../../../api/LifelineApi';
import { timelineShowAllChosenText } from '../../timelineWording';

// ---------------------------------------------------------------------------------------------
// Fixtures -- `SameYear.memory.test.js`'s own family and shared year: three people, one memory
// each in 2019, each memory titled with its owner's name and carrying one photo. The photo is
// what makes "a dimmed row keeps its own photos" assertable at all.
// ---------------------------------------------------------------------------------------------

const VIEWER_ID = 'viewer-1';

const MARIA = { personId: 'p1', isSelf: true, name: 'Maria', avatar: null, birthYear: 1985 };
const KARIM = { personId: 'p2', isSelf: false, name: 'Karim', avatar: null, birthYear: 1960 };
const KHALED = { personId: 'p4', isSelf: false, name: 'Khaled', avatar: null, birthYear: 1935 };
const PEOPLE = { p1: MARIA, p2: KARIM, p4: KHALED };

const SHARED_YEAR = 2019;

/** Column order is the line's own: the reader, her father, his father. */
const COLUMN_OF = { p1: 0, p2: 1, p4: 2 };
const TITLE_OF = { p1: 'Maria in March', p2: 'Karim in June', p4: 'Khaled in October' };

const photoItem = (id) => ({
  id,
  url: `https://x.test/${id}.jpg`,
  thumbnailUrl: `https://x.test/${id}-t.jpg`,
  kind: 'photo',
});

const MEMORY_OF = {
  p1: {
    entryId: 'm-p1',
    title: TITLE_OF.p1,
    date: '2019-03-04',
    datePrecision: 'day',
    media: [photoItem('m-p1-a')],
    authorId: VIEWER_ID,
  },
  p2: {
    entryId: 'm-p2',
    title: TITLE_OF.p2,
    date: '2019-06-11',
    datePrecision: 'day',
    media: [photoItem('m-p2-a')],
    authorId: 'p2',
  },
  p4: {
    entryId: 'm-p4',
    title: TITLE_OF.p4,
    date: '2019-10-20',
    datePrecision: 'day',
    media: [photoItem('m-p4-a')],
    authorId: 'p4',
  },
};

const yearRow = (year) => ({
  year,
  momentCount: 1,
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
});

// ---------------------------------------------------------------------------------------------
// Harness -- `SameYear.memory.test.js`'s own.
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

const has = (tree, testID) => node(tree, testID) !== undefined;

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

/** Same year, mounted on its list of years. */
async function mountOnYears(props) {
  let tree;
  await act(async () => {
    tree = create(<SameYear visible currentUserId={VIEWER_ID} {...props} />);
  });
  mounted.push(tree);
  await flush();
  await flush();
  return tree;
}

/** The year opened for everybody chosen (FR-006's "Tapping a year"). */
async function openTheYear(tree) {
  await press(tree, `same-year-row-${SHARED_YEAR}`);
}

/** The year opened from one person's card, which shows that person alone (FR-006). */
async function openTheCard(tree, column) {
  await press(tree, `same-year-${SHARED_YEAR}-tap-${column}`);
}

// ---------------------------------------------------------------------------------------------
// Reading the page
// ---------------------------------------------------------------------------------------------

const rowOpacity = (tree, column) => {
  const row = node(tree, `same-year-photos-row-${column}`);
  if (!row) return null;
  const flat = StyleSheet.flatten(row.props.style) || {};
  return flat.opacity === undefined ? 1 : flat.opacity;
};

/** Which chosen people's rows are drawn dimmed -- `null` for a row that is not drawn at all,
 * which is the very failure this task fixes, so the two are kept apart. */
const dimmedColumns = (tree) => [0, 1, 2].filter((column) => {
  const opacity = rowOpacity(tree, column);
  // A row that is not drawn at all is not a dimmed row -- it is the bug this task fixes, so the
  // two are never allowed to look the same to an assertion here.
  return opacity !== null && opacity < 1;
});
const drawnRows = (tree) => [0, 1, 2].filter((column) => rowOpacity(tree, column) !== null);

/** Whose memories the list below is showing, by the titles it draws. */
const listedPeople = (tree) => {
  const words = textsIn(node(tree, 'same-year-list')).join(' | ');
  return Object.keys(TITLE_OF).filter((key) => words.includes(TITLE_OF[key]));
};

/** Every listed item's own wrapper, so a face can be found beside the memory it belongs to. */
const listItems = (tree) => tree.root.findAll(
  (n) => typeof n.props?.testID === 'string'
    && n.props.testID.startsWith('same-year-list-item-'),
  { deep: false },
);

/** The tappable face beside the listed memory with this title (FR-017). */
const faceBeside = (tree, title) => {
  const wrapper = listItems(tree).find((item) => textsIn(item).some((t) => t.includes(title)));
  if (!wrapper) throw new Error(`no listed memory called "${title}"`);
  return wrapper.findAll(
    (n) => typeof n.props?.testID === 'string'
      && n.props.testID.startsWith('same-year-list-owner-')
      && typeof n.props?.onPress === 'function',
    { deep: false },
  )[0];
};

/** Whether one person's own photo strip is drawn -- what tells a dimmed row from an empty one. */
const hasStrip = (tree, column) => has(tree, `same-year-photos-strip-${column}`);

// ---------------------------------------------------------------------------------------------
// FR-017: the face beside a listed memory
// ---------------------------------------------------------------------------------------------

describe('036 T027 (FR-017, User Story 6 Scenario 4): tapping the face beside a listed memory', () => {
  it('shows only that person, with the other chosen rows dimmed rather than gone', async () => {
    const tree = await mountOnYears();
    await openTheYear(tree);

    // Before: three rows, nobody dimmed, all three people's memories listed.
    expect(drawnRows(tree)).toEqual([0, 1, 2]);
    expect(dimmedColumns(tree)).toEqual([]);
    expect(listedPeople(tree)).toEqual(['p1', 'p2', 'p4']);

    await pressNode(faceBeside(tree, TITLE_OF.p2));

    // The list is limited to Karim (FR-017's "list ... limited to that person")...
    expect(listedPeople(tree)).toEqual(['p2']);
    // ...and every chosen person still has a photo row, with the other two dimmed.
    expect(drawnRows(tree)).toEqual([0, 1, 2]);
    expect(dimmedColumns(tree)).toEqual([0, 2]);
    expect(rowOpacity(tree, 1)).toBe(1);
  });

  it('leaves each dimmed row its own photos and its own name', async () => {
    const tree = await mountOnYears();
    await openTheYear(tree);
    await pressNode(faceBeside(tree, TITLE_OF.p2));

    // A dimmed row is drawn *with its content*, which is what the approved `one-person` state
    // shows -- not an empty row, and not a row saying it is still loading.
    for (const column of [0, 2]) {
      expect(hasStrip(tree, column)).toBe(true);
      const words = textsIn(node(tree, `same-year-photos-row-${column}`)).join(' | ');
      // 036 T030: Maria is the reader, and the approved states label the reader "You"; Khaled is
      // somebody else and keeps his own name.
      expect(words).toMatch(column === 0 ? /You/ : /Khaled/);
      expect(words).toContain('1 memory');
    }
  });

  it('works from any of the three faces -- a property, not one person', async () => {
    for (const key of ['p1', 'p2', 'p4']) {
      const tree = await mountOnYears();
      await openTheYear(tree);

      await pressNode(faceBeside(tree, TITLE_OF[key]));

      const column = COLUMN_OF[key];
      expect(listedPeople(tree)).toEqual([key]);
      expect(drawnRows(tree)).toEqual([0, 1, 2]);
      expect(dimmedColumns(tree)).toEqual([0, 1, 2].filter((c) => c !== column));
    }
  });

  it('offers T019\'s own way back, and restores everyone chosen', async () => {
    const tree = await mountOnYears();
    await openTheYear(tree);
    expect(has(tree, 'same-year-show-everyone')).toBe(false);

    await pressNode(faceBeside(tree, TITLE_OF.p4));

    expect(textsIn(node(tree, 'same-year-show-everyone')))
      .toEqual([timelineShowAllChosenText(3)]);

    await press(tree, 'same-year-show-everyone');

    expect(listedPeople(tree)).toEqual(['p1', 'p2', 'p4']);
    expect(dimmedColumns(tree)).toEqual([]);
    expect(has(tree, 'same-year-show-everyone')).toBe(false);
  });

  it('says "Show both" where two are chosen, and dims only the one other row', async () => {
    const tree = await mountOnYears();
    await press(tree, 'people-rail-face-p4'); // Khaled left out
    await openTheYear(tree);

    await pressNode(faceBeside(tree, TITLE_OF.p2));

    expect(textsIn(node(tree, 'same-year-show-everyone')))
      .toEqual([timelineShowAllChosenText(2)]);
    // FR-007: a person who was left out has no row to dim -- dimming is for the chosen.
    expect(drawnRows(tree)).toEqual([0, 1]);
    expect(dimmedColumns(tree)).toEqual([0]);
  });

  it('moves to another person when a dimmed row\'s own face is tapped', async () => {
    const tree = await mountOnYears();
    await openTheYear(tree);
    await pressNode(faceBeside(tree, TITLE_OF.p2));

    await press(tree, 'same-year-photos-face-2'); // Khaled's dimmed row

    expect(listedPeople(tree)).toEqual(['p4']);
    expect(dimmedColumns(tree)).toEqual([0, 1]);
  });
});

// ---------------------------------------------------------------------------------------------
// FR-006: the same state reached from a card -- the flag T007/T019 left for this task
// ---------------------------------------------------------------------------------------------

describe('036 T027 (FR-006, the T007/T019 flag): a card tap dims the other rows too', () => {
  it('opens the year showing one person, with the other chosen rows dimmed, not removed', async () => {
    const tree = await mountOnYears();

    await openTheCard(tree, 1); // Karim's own card

    // Exactly what the face-tap route produces: one field, one answer.
    expect(listedPeople(tree)).toEqual(['p2']);
    expect(drawnRows(tree)).toEqual([0, 1, 2]);
    expect(dimmedColumns(tree)).toEqual([0, 2]);
    // ...and the dimmed rows carry their own photos, which means their year was read for them.
    expect(hasStrip(tree, 0)).toBe(true);
    expect(hasStrip(tree, 2)).toBe(true);
  });

  it('puts every row back undimmed through the same way back', async () => {
    const tree = await mountOnYears();
    await openTheCard(tree, 2);

    expect(dimmedColumns(tree)).toEqual([0, 1]);

    await press(tree, 'same-year-show-everyone');

    expect(dimmedColumns(tree)).toEqual([]);
    expect(listedPeople(tree)).toEqual(['p1', 'p2', 'p4']);
  });
});

// ---------------------------------------------------------------------------------------------
// FR-007: the people left out are still left out
// ---------------------------------------------------------------------------------------------

describe('036 T027 (FR-007): dimming is for the chosen, and reads follow the chosen', () => {
  it('never reads the year of a person who was left out, however one is shown alone', async () => {
    const tree = await mountOnYears();
    await press(tree, 'people-rail-face-p2'); // Karim left out
    await openTheYear(tree);

    await pressNode(faceBeside(tree, TITLE_OF.p1));

    expect(drawnRows(tree)).toEqual([0, 2]);
    expect(dimmedColumns(tree)).toEqual([2]);
    expect(getLifelineYear.mock.calls.map(([personId]) => personId ?? 'me'))
      .not.toContain('p2');
  });
});
