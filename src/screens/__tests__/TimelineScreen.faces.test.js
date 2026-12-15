/**
 * 036 T010 -- Generations' own line, rooted at the reader, with a chosen depth (FR-002, FR-033,
 * FR-035, research R14, `data-model.md`'s `depth` row).
 *
 * <p>
 * <b>The defect these tests exist for</b> (research R14, "Why faces disappear today, and the
 * fix"): `TimelineScreen.js` passed the <i>tapped</i> person as `personId` to `useLifelineChain`,
 * and the server builds the line upward from whoever it is asked about -- so tapping your father
 * rebuilt the row as father and grandfather and you dropped off the row you had just tapped in.
 * Tapping the grandfather left one face where there had been three. Every tap removed the people
 * below the one it chose.
 * </p>
 * <p>
 * The fix is R14's: the line is <b>always the reader's</b> (`useLifelineChain(null, ...)`, with
 * the reader's own overview's lineage as its fallback), and Generations keeps a chosen
 * <b>depth</b> in it -- which place of that one line is chosen. The person there supplies
 * `personId` for the overview and the year reads, and the path handed to their year reads is the
 * part above them (`path.slice(depth)`). So the row is a place to stand, not a result: choosing
 * somebody changes whose years are underneath it, never who is on it.
 * </p>
 * <p>
 * The one assertion that pins the root cause rather than its symptom:
 * <b>`getLifelineChain` is only ever asked about the reader (`null`)</b>, whatever is tapped. A
 * future change that re-roots the line would pass a person id there and fail here, even if the
 * row happened to look right for the fixture in front of it.
 * </p>
 * <p>
 * The fixtures deliberately make the old bug visible in the degraded path too: a <i>relative's</i>
 * own overview carries a lineage that restarts at them (which is what the real endpoint answers
 * for a relative), so a screen that fed the chain whichever overview was on screen would restart
 * the row even with the chain endpoint unavailable.
 * </p>
 *
 * Mocks follow `TimelineScreen.years.test.js`'s own set (`LifelineApi`, `JournalApi`,
 * `JournalEntryCard`, the media components and `useAuth`) for exactly the reasons its own header
 * gives.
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
import { Text } from 'react-native';
import { getLifeline, getLifelineChain, getLifelineYear } from '../../api/LifelineApi';
import TimelineScreen from '../TimelineScreen';
import YearList from '../../components/timeline/YearList';
import { FATHER, MOTHER } from '../../components/timeline/PeopleRail';

// ---------------------------------------------------------------------------------------------
// The reader's own line: Maria -> Karim -> Khaled -> Sami on the father side, Maria -> Lina on
// the mother side (two deep, which is what the "a switch leaves the chosen place with nobody"
// edge case needs).
// ---------------------------------------------------------------------------------------------

const MARIA = { personId: 'p1', isSelf: true, name: 'Maria', avatar: null, birthYear: 1985 };
const KARIM = { personId: 'p2', isSelf: false, name: 'Karim', avatar: null, birthYear: 1960 };
const LINA = { personId: 'p3', isSelf: false, name: 'Lina', avatar: null, birthYear: 1962 };
const KHALED = { personId: 'p4', isSelf: false, name: 'Khaled', avatar: null, birthYear: 1935 };
const SAMI = { personId: 'p5', isSelf: false, name: 'Sami', avatar: null, birthYear: 1910 };
/** Khaled's mother -- the parent the FR-035 Critical case is offered at depth 2 (fix round 1). */
const NADIA = { personId: 'p6', isSelf: false, name: 'Nadia', avatar: null, birthYear: 1912 };

const PEOPLE = { p1: MARIA, p2: KARIM, p3: LINA, p4: KHALED, p5: SAMI, p6: NADIA };

/** One listed year each, so "whose years are these?" is answerable by the year number alone. */
const YEARS_OF = { p1: 2019, p2: 1995, p3: 1960, p4: 1955, p5: 1930, p6: 1933 };

/**
 * `GET /lifeline[/{personId}]` for one person. <b>A relative's own lineage restarts at them</b> --
 * the real endpoint's answer, and the shape that made the old bug: anything that fed the chain
 * the overview currently on screen would rebuild the row from the chosen person. `isSelf` is
 * carried exactly as the backend carries it (`LifelineService.ToPerson`: `depth == 0` against the
 * *reader's* tree), which is what tells the screen whose overview this is.
 */
function overviewFor(personId) {
  const person = personId === null ? MARIA : PEOPLE[personId];
  const year = YEARS_OF[person.personId];
  return {
    person,
    years: [{ year, momentCount: 4, isBirthYear: false, previewMedia: [] }],
    lineage: personId === null
      ? [MARIA, KARIM, KHALED, SAMI]
      : [person],
  };
}

/** Whose parents are recorded, so the switches have somewhere to point. */
const PARENTS_OF = {
  p1: { father: KARIM, mother: LINA },
  p2: { father: KHALED, mother: null },
  p3: { father: null, mother: null },
  p4: { father: SAMI, mother: NADIA },
  p5: { father: null, mother: null },
  p6: { father: null, mother: null },
};

/**
 * A real (non-fallback) chain, answered the way `LifelineService.GetChainAsync` answers it.
 *
 * <p>
 * <b>Asked about somebody other than the reader, it answers the line from <i>them</i> upward</b>
 * -- which is what the real endpoint does, and the whole reason R14's fix exists: ask it about the
 * father and the reader is no longer on the row at all. This is what makes the tests below able to
 * fail for the right reason rather than merely passing on a mock that was kind.
 * </p>
 * <p>
 * <b>Fix round 1 (code review, Critical): it answers a <i>resolved</i> path, never an echo of the
 * request.</b> This file's first version echoed the `path` it was handed straight back, which is
 * the one thing the real endpoint never does: `GetChainAsync` appends one entry per step that has
 * a next, so `path.length` is always `steps.length - 1` -- full length from the very first call,
 * whatever was asked for. A whole class of defect is invisible under an echo, because an echo
 * makes the server's path and the client's own chosen path identical, and that is exactly the
 * confusion the Critical finding was: a padding loop that compared a *short* internal path against
 * the *full* resolved one and so never ran at all against the real backend. The walk below is a
 * port of `BuildChain` + its `resolved` list, including `Choose`'s `preferred ?? father ?? mother`
 * fallback, so the line it answers is the line the backend would answer.
 * </p>
 */
function mockResolvedChain() {
  getLifelineChain.mockImplementation((personId, path = []) => {
    const walked = [];
    const resolved = [];
    let current = personId === null ? MARIA : PEOPLE[personId];
    let depth = 0;
    while (current && !walked.some((person) => person.personId === current.personId)) {
      walked.push(current);
      const { father, mother } = PARENTS_OF[current.personId];
      const wanted = depth < path.length ? path[depth] : null;
      // `LifelineService.Choose`: the named parent if they exist, then the father, then the mother.
      const preferred = wanted === MOTHER ? mother : (wanted === FATHER ? father : null);
      const next = preferred || father || mother || null;
      // "The step that led to the next link, named by who was actually followed rather than by
      // what was requested" -- `GetChainAsync`, verbatim.
      if (next) resolved.push(mother && next.personId === mother.personId ? MOTHER : FATHER);
      current = next;
      depth += 1;
    }
    const steps = walked.map((person) => ({
      person,
      father: PARENTS_OF[person.personId].father,
      mother: PARENTS_OF[person.personId].mother,
    }));
    return Promise.resolve({ steps, path: resolved });
  });
}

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

const ALL_YEAR = { moments: [], hiddenTrips: [] };

/** `gatewayByPerson` is keyed by the person the year page belongs to (`null` for the reader) --
 * the server's own "start of a life" signal travels with that person's own highlights read. */
function mockYearCalls({ gatewayByPerson = {} } = {}) {
  getLifelineYear.mockImplementation((personId, year, options = {}) => {
    if (options.view === 'all') return Promise.resolve(ALL_YEAR);
    const gateway = gatewayByPerson[personId ?? 'me'] || [];
    return Promise.resolve({ ...HIGHLIGHTS_YEAR, gateway });
  });
}

function textsIn(node) {
  return node.findAllByType(Text).map((found) => {
    const children = Array.isArray(found.props.children) ? found.props.children.flat(3) : [found.props.children];
    return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
  });
}

function texts(tree) {
  return textsIn(tree.root);
}

const shows = (tree, pattern) => texts(tree).some((t) => pattern.test(t));

const flush = () => act(async () => {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
});

async function mount() {
  let tree;
  await act(async () => {
    tree = create(<TimelineScreen navigation={{ navigate: jest.fn() }} />);
  });
  await flush();
  await flush();
  return tree;
}

const has = (tree, testID) => tree.root.findAllByProps({ testID }).length > 0;

async function press(tree, testID) {
  await act(async () => {
    tree.root.findByProps({ testID }).props.onPress();
  });
  await flush();
  await flush();
}

/** Every face currently drawn on the row, by person id -- the row's own population, which is what
 * must not change when a face is tapped. */
function facesOnRow(tree) {
  return Object.keys(PEOPLE).filter((id) => has(tree, `people-rail-face-${id}`));
}

/** The name and life years below the row (FR-033's own line), or `[]` when it is not drawn. */
function caption(tree) {
  const node = tree.root.findAllByProps({ testID: 'people-rail-caption' })[0];
  return node ? textsIn(node) : [];
}

/** Which column carries the ring and tick, or `null` with nobody chosen (FR-033). */
function chosenColumn(tree) {
  for (let column = 0; column < 3; column += 1) {
    if (has(tree, `people-rail-tick-${column}`)) return column;
  }
  return null;
}

beforeEach(() => {
  getLifeline.mockReset();
  getLifeline.mockImplementation((personId) => Promise.resolve(overviewFor(personId ?? null)));
  getLifelineChain.mockReset();
  mockResolvedChain();
  getLifelineYear.mockReset();
  mockYearCalls();
});

// ---------------------------------------------------------------------------------------------
// The defect itself (research R14, FR-002, SC-008).
// ---------------------------------------------------------------------------------------------

describe('036 T010 (R14, FR-002): the line is the reader\'s, whatever is tapped', () => {
  it('never asks the chain about anybody but the reader, on mount or after a tap', async () => {
    const tree = await mount();
    await press(tree, 'people-rail-face-p2');
    await press(tree, 'people-rail-face-p4');

    expect(getLifelineChain).toHaveBeenCalled();
    expect(getLifelineChain.mock.calls.every(([personId]) => personId === null)).toBe(true);
  });

  it('keeps every face on the row when one of them is tapped (SC-008)', async () => {
    const tree = await mount();
    expect(facesOnRow(tree)).toEqual(['p1', 'p2', 'p4']); // the window's own three

    await press(tree, 'people-rail-face-p2');
    expect(facesOnRow(tree)).toEqual(['p1', 'p2', 'p4']);

    // The deepest face on the row -- the tap that used to leave one face where there were three.
    await press(tree, 'people-rail-face-p4');
    expect(facesOnRow(tree)).toEqual(['p1', 'p2', 'p4']);
  });

  it('shows the tapped person\'s years, and marks exactly that one face (FR-033)', async () => {
    const tree = await mount();
    expect(shows(tree, /^2019$/)).toBe(true); // the reader's own year, at start
    expect(chosenColumn(tree)).toBe(0); // the reader is chosen at start

    await press(tree, 'people-rail-face-p2');

    expect(getLifeline).toHaveBeenLastCalledWith('p2');
    expect(shows(tree, /^1995$/)).toBe(true); // Karim's own listed year
    expect(shows(tree, /^2019$/)).toBe(false);
    expect(chosenColumn(tree)).toBe(1);
    expect(tree.root.findByProps({ testID: 'people-rail-face-p2' }).props.accessibilityState)
      .toEqual({ selected: true });
    expect(tree.root.findByProps({ testID: 'people-rail-face-p1' }).props.accessibilityState)
      .toEqual({ selected: false });
    // FR-033's "Their name and life years stay below the row".
    expect(shows(tree, /^Karim$/)).toBe(true);
    expect(shows(tree, /1960 – present/)).toBe(true);
  });

  it('hands a chosen person\'s year reads the path above them, not the whole path', async () => {
    const tree = await mount();
    // Walk the father's line twice over, so the path is two deep and slicing is observable.
    await press(tree, 'people-rail-father-0');
    await press(tree, 'people-rail-father-1');
    await press(tree, 'people-rail-face-p2'); // depth 1
    await press(tree, 'year-row-1995');

    // The line is Maria -> Karim -> Khaled -> Sami, so the resolved path is three long and the
    // part *above* Karim (depth 1) is two of it: Khaled, then Sami. (Fix round 1: this expected
    // one entry while the mock echoed the request back, which made the resolved path as short as
    // whatever had been chosen so far rather than as long as the line.)
    expect(getLifelineYear).toHaveBeenCalledWith(
      'p2',
      1995,
      expect.objectContaining({ view: 'highlights', path: [FATHER, FATHER] }),
    );
  });

  it('is tested against a chain that resolves its path, never one that echoes the request', async () => {
    // The guard on the mock itself (fix round 1, Critical). An echoing chain mock makes the
    // server's path and the client's own chosen path identical, which hides every defect that
    // confuses the two -- and the Critical finding was exactly that confusion. If this ever fails,
    // the file's fixtures have gone back to being kind and the tests below stop meaning anything.
    await mount();

    const answers = await Promise.all(
      getLifelineChain.mock.results.map((result) => result.value),
    );
    expect(answers.length).toBeGreaterThan(0);
    answers.forEach((answer, call) => {
      expect(answer.path).toHaveLength(answer.steps.length - 1);
      // ...and that is longer than what was asked for, which is the whole point.
      expect(answer.path.length).toBeGreaterThan(getLifelineChain.mock.calls[call][1].length);
    });
  });
});

// ---------------------------------------------------------------------------------------------
// The chosen depth across a switch (FR-033's last sentence, and `data-model.md`'s edge case).
// ---------------------------------------------------------------------------------------------

describe('036 T010: a switch keeps the chosen depth', () => {
  it('shows the newly switched-in person\'s years, the chosen place unmoved (FR-033)', async () => {
    const tree = await mount();
    await press(tree, 'people-rail-face-p2'); // depth 1: the father
    expect(shows(tree, /^1995$/)).toBe(true);

    await press(tree, 'people-rail-mother-0'); // the mother takes depth 1 instead

    expect(chosenColumn(tree)).toBe(1); // the same place, a different person in it
    expect(facesOnRow(tree)).toEqual(['p1', 'p3']); // Maria and Lina: the mother's line is shorter
    expect(getLifeline).toHaveBeenLastCalledWith('p3');
    expect(shows(tree, /^1960$/)).toBe(true); // Lina's own listed year
    expect(shows(tree, /^Lina$/)).toBe(true);
  });

  it('is not changed by a generation arrow: the window moves, the chosen place does not', async () => {
    // An arrow is for looking further back. Choosing is a tap's job (FR-033), and letting an arrow
    // do it as well would list a person's years -- and read their overview -- without being asked.
    const tree = await mount();
    await press(tree, 'people-rail-face-p4'); // depth 2: the grandfather
    getLifeline.mockClear();

    await press(tree, 'people-rail-older');

    expect(facesOnRow(tree)).toEqual(['p2', 'p4', 'p5']); // the window stepped back by one
    expect(chosenColumn(tree)).toBe(1); // still depth 2 -- Khaled, now the middle column
    expect(shows(tree, /^1955$/)).toBe(true); // still his years
    expect(getLifeline).not.toHaveBeenCalled(); // and no read for anybody else
  });

  it('falls back to the deepest place that still has a person when the new line is too short', async () => {
    const tree = await mount();
    await press(tree, 'people-rail-face-p4'); // depth 2: the grandfather
    expect(shows(tree, /^1955$/)).toBe(true);

    // The mother's line is two deep, so depth 2 has nobody in it at all.
    await press(tree, 'people-rail-mother-0');

    expect(chosenColumn(tree)).toBe(1); // "the deepest place below it that has a person"
    expect(getLifeline).toHaveBeenLastCalledWith('p3');
    expect(shows(tree, /^1960$/)).toBe(true);
    expect(shows(tree, /^Lina$/)).toBe(true);
    // And nothing is left pointing at nobody: no year read for a person who is not on the line.
    expect(getLifelineYear).not.toHaveBeenCalledWith('p4', 1955, expect.anything());
  });
});

// ---------------------------------------------------------------------------------------------
// A parent offered on a year page (FR-035, User Story 7 Scenario 6).
// ---------------------------------------------------------------------------------------------

describe('036 T010 (FR-035): a parent offered on a year page becomes the chosen face', () => {
  const LINA_OFFERED = { ...LINA, relationship: 'mother' };
  const SAMI_OFFERED = { ...SAMI, relationship: 'father' };
  const NADIA_OFFERED = { ...NADIA, relationship: 'mother' };

  it('chooses that parent, shows her years, and nobody disappears from the row (Scenario 6)', async () => {
    mockYearCalls({ gatewayByPerson: { me: [LINA_OFFERED] } });

    const tree = await mount();
    await press(tree, 'year-row-2019');
    expect(has(tree, 'timeline-gateway')).toBe(true);

    await press(tree, 'gateway-branch-p3');

    // The switch moved to the mother, and the line is still the reader's own.
    expect(getLifelineChain).toHaveBeenCalledWith(null, [MOTHER]);
    expect(getLifelineChain.mock.calls.every(([personId]) => personId === null)).toBe(true);
    // She is the chosen face, on the same row, with the reader still on it.
    expect(facesOnRow(tree)).toEqual(['p1', 'p3']);
    expect(chosenColumn(tree)).toBe(1);
    expect(shows(tree, /^Lina$/)).toBe(true);
    // ...and it is her years that are listed.
    expect(getLifeline).toHaveBeenLastCalledWith('p3');
    expect(shows(tree, /^1960$/)).toBe(true);
  });

  it('brings a parent beyond the three on screen into view', async () => {
    mockYearCalls({ gatewayByPerson: { p4: [SAMI_OFFERED] } });

    const tree = await mount();
    await press(tree, 'people-rail-face-p4'); // depth 2, the deepest of the first three
    expect(has(tree, 'people-rail-newer')).toBe(false); // the window has not moved yet
    await press(tree, 'year-row-1955');

    await press(tree, 'gateway-branch-p5');

    // The window stepped back by one, so the fourth generation is on the row and chosen.
    expect(facesOnRow(tree)).toEqual(['p2', 'p4', 'p5']);
    expect(chosenColumn(tree)).toBe(2);
    expect(has(tree, 'people-rail-newer')).toBe(true); // the reader is one step away, still there
    expect(getLifeline).toHaveBeenLastCalledWith('p5');
    expect(shows(tree, /^1930$/)).toBe(true);
  });

  it('keeps a parent already on the line where they are, switching nothing', async () => {
    // Karim is already at depth 1 of the father's line: choosing him from the reader's own
    // birth-year page must not re-walk the path, only move the chosen place to him.
    mockYearCalls({ gatewayByPerson: { me: [{ ...KARIM, relationship: 'father' }] } });

    const tree = await mount();
    await press(tree, 'year-row-2019');
    await press(tree, 'gateway-branch-p2');

    expect(getLifelineChain.mock.calls.every(([, path]) => (path || []).length === 0)).toBe(true);
    expect(facesOnRow(tree)).toEqual(['p1', 'p2', 'p4']);
    expect(chosenColumn(tree)).toBe(1);
    expect(getLifeline).toHaveBeenLastCalledWith('p2');
    expect(shows(tree, /^1995$/)).toBe(true);
  });

  // -------------------------------------------------------------------------------------------
  // Fix round 1 (code review, Critical): the switch is set at the chosen person's OWN depth.
  // -------------------------------------------------------------------------------------------
  //
  // The defect: the choice landed at whatever length the hook's own path happened to be (`[]`,
  // until a switch has actually been pressed) rather than at `depth`, because the padding loop
  // that was meant to prevent that compared against the *server's* resolved path instead -- and
  // the server's resolved path is always `steps.length - 1` long, so the loop never ran at all.
  // What a reader saw: tap the grandfather, open his year, choose the mother the page offers, and
  // the row came back as the reader and the reader's own mother. The grandfather, the parent just
  // asked for, and the generation between them were all gone, and somebody else's years were
  // listed. That is this task's own defect, one level down.
  //
  // It only looked right under a chain mock that echoed the path it was asked for; see
  // `mockResolvedChain`'s own note.

  it('sets the switch at the chosen depth, keeping the generations below it (depth 2)', async () => {
    mockYearCalls({ gatewayByPerson: { p4: [NADIA_OFFERED] } });

    const tree = await mount();
    // Nothing switched yet -- so the hook's own path is still empty while the server's resolved
    // one is three long. That gap is the bug.
    await press(tree, 'people-rail-face-p4'); // depth 2, the grandfather
    await press(tree, 'year-row-1955');
    expect(has(tree, 'timeline-gateway')).toBe(true);

    await press(tree, 'gateway-branch-p6'); // his mother, who is not on the line yet

    // The two steps below depth 2 are kept exactly as the server had walked them, and the mother
    // is chosen at depth 2 -- not at depth 0, which is what used to be asked for.
    expect(getLifelineChain).toHaveBeenLastCalledWith(null, [FATHER, FATHER, MOTHER]);
    expect(getLifelineChain.mock.calls.every(([personId]) => personId === null)).toBe(true);
    // Nobody disappeared: the grandfather is still on the row, with his mother now beside him.
    expect(facesOnRow(tree)).toEqual(['p2', 'p4', 'p6']);
    expect(chosenColumn(tree)).toBe(2);
    expect(caption(tree)).toEqual(['Nadia', '1912 – present']);
    // ...and it is her years that are listed, not somebody else's.
    expect(getLifeline).toHaveBeenLastCalledWith('p6');
    expect(shows(tree, /^1933$/)).toBe(true);
    expect(shows(tree, /^2019$/)).toBe(false);
  });

  it('leaves the chosen place where it is when switching is unavailable', async () => {
    // `canSwitch` false (the chain endpoint unavailable -- `useTimelineData.js`'s own degrade), so
    // this parent cannot be put on the line at all. The judgment call this pins: the chosen place
    // stays where it is rather than pointing at whoever the fallback lineage holds one step up --
    // showing the wrong person's years is worse than showing the same person's again.
    getLifelineChain.mockResolvedValue(null);
    mockYearCalls({ gatewayByPerson: { p2: [NADIA_OFFERED] } });

    const tree = await mount();
    await press(tree, 'people-rail-face-p2'); // depth 1 of the fallback lineage
    await press(tree, 'year-row-1995');
    expect(has(tree, 'timeline-gateway')).toBe(true);

    await press(tree, 'gateway-branch-p6');

    // No path was ever asked for (there is nothing to ask), and nothing moved.
    expect(getLifelineChain.mock.calls.every(([, asked]) => (asked || []).length === 0)).toBe(true);
    expect(facesOnRow(tree)).toEqual(['p1', 'p2', 'p4']);
    expect(chosenColumn(tree)).toBe(1);
    expect(caption(tree)).toEqual(['Karim', '1960 – present']);
    expect(getLifeline).toHaveBeenLastCalledWith('p2');
    // It still leaves the year page for the years list, the same as every other branch does.
    expect(shows(tree, /^1995$/)).toBe(true);
    expect(has(tree, 'timeline-gateway')).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// Fix round 1 (code review, Important 2): `readerLineage` is only ever the reader's own.
// ---------------------------------------------------------------------------------------------

describe('036 T010: the chain\'s fallback lineage is the reader\'s, and only the reader\'s', () => {
  it('keeps the degraded row rooted at the reader whoever is chosen', async () => {
    getLifelineChain.mockResolvedValue(null); // not deployed / 404: switching off, lineage only

    const tree = await mount();
    expect(facesOnRow(tree)).toEqual(['p1', 'p2', 'p4']);
    // The degrade itself: both switch halves drawn, dimmed and unpressable.
    expect(tree.root.findByProps({ testID: 'people-rail-father-0' }).props.accessibilityState)
      .toEqual(expect.objectContaining({ disabled: true }));

    // A relative's own overview carries a lineage that restarts at them, which is the shape that
    // would restart the row even in the degraded path.
    await press(tree, 'people-rail-face-p2');
    expect(facesOnRow(tree)).toEqual(['p1', 'p2', 'p4']);
    expect(chosenColumn(tree)).toBe(1);
  });

  it('never latches a relative\'s lineage as the reader\'s, even if the reader\'s own read then fails', async () => {
    // The commit this is about: the chosen depth returns to 0, so "nobody but the reader is
    // chosen" is already true, while the overview in hand is still the relative's. Capturing on
    // that test alone latched `[thatRelative]` as the reader's whole line -- and with the reader's
    // own overview read then failing, nothing ever arrives to overwrite it, so the row would stay
    // collapsed to that one person for good.
    getLifelineChain.mockResolvedValue(null);

    const tree = await mount();
    await press(tree, 'people-rail-face-p2');
    expect(facesOnRow(tree)).toEqual(['p1', 'p2', 'p4']);

    getLifeline.mockImplementation((personId) => (
      personId == null
        ? Promise.reject(new Error('offline'))
        : Promise.resolve(overviewFor(personId))
    ));
    await press(tree, 'people-rail-face-p1'); // back to the reader

    expect(facesOnRow(tree)).toEqual(['p1', 'p2', 'p4']);
    expect(chosenColumn(tree)).toBe(0);
    expect(caption(tree)).toEqual(['You', '1985 – present']);
  });
});

// ---------------------------------------------------------------------------------------------
// Fix round 1 (code review, Important 3): the caption follows the choice, not the window.
// ---------------------------------------------------------------------------------------------

describe('036 T010 (FR-033): the name below the row is whoever is actually chosen', () => {
  it('still names the chosen person once an arrow has scrolled their column off the row', async () => {
    const tree = await mount();
    expect(chosenColumn(tree)).toBe(0);
    expect(caption(tree)).toEqual(['You', '1985 – present']);

    // An arrow moves the window and must never move the choice -- so on a line of four the chosen
    // column can leave the three on screen.
    await press(tree, 'people-rail-older');

    expect(facesOnRow(tree)).toEqual(['p2', 'p4', 'p5']);
    // Nobody on the row is ringed, which is honest: the chosen person is not on it.
    expect(chosenColumn(tree)).toBe(null);
    // The years underneath are still the reader's...
    expect(shows(tree, /^2019$/)).toBe(true);
    // ...so the caption must still be the reader's, not the first face on the row's. It named
    // "Karim" here until this fix -- the wrong person's name over the right person's years.
    expect(caption(tree)).toEqual(['You', '1985 – present']);
  });
});

// ---------------------------------------------------------------------------------------------
// 036 T009's own cross-task flag (FR-034): the list of years draws the chosen person's face mark.
// ---------------------------------------------------------------------------------------------

describe('036 T009 flag (FR-034): the list of years is handed the chosen person', () => {
  it('gives YearList the person whose years they are, at start and after a tap', async () => {
    const tree = await mount();

    expect(tree.root.findByType(YearList).props.person).toEqual(
      expect.objectContaining({ personId: 'p1' }),
    );

    await press(tree, 'people-rail-face-p2');

    expect(tree.root.findByType(YearList).props.person).toEqual(
      expect.objectContaining({ personId: 'p2' }),
    );
  });
});
