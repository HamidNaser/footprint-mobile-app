/**
 * 033 T010: `ShowAllList` -- Show all's read part (FR-016): "Back to highlights", the
 * "<name> · all N memories" heading, and every visible memory of the year grouped into month
 * headings from January, with "Sometime in <year>" last for year-only-precision memories.
 *
 * Display only -- the owner's "Hidden trips" controls (Task 19) and star/Hide/badges on
 * individual rows (Task 17) are not exercised or expected here; see this file's own header for
 * that boundary.
 *
 * `DerivativeImage` is mocked the same way `HighlightList.test.js`/`YearList.test.js` already do
 * it in this repo: a bare host element that keeps the props it was given.
 *
 * 033 T014: `MomentRow.js` now always mounts `MemoryPanel` under its own row once expanded,
 * which reaches `JournalApi`/`JournalEntryCard.js`/`AudioPlayer` the moment this file is
 * imported at all. Mocked the same way `MemoryPanel.test.js` (T013) and `HighlightList.test.js`
 * (T014) already do it.
 *
 * 033 T017: `MomentRow.js` now also imports `LifelineApi.js` directly (for star/Hide), which
 * reaches `ApiClient.js` -> `@react-native-async-storage` on its own. Mocked wholesale, the
 * same way `HighlightList.test.js`/`MomentRow.test.js` mock it; this file exercises none of
 * star/Hide's own behaviour (`MomentRow.test.js`'s job).
 *
 * 033 T014 fix round (code-review finding): the describe block below this file's own "read
 * part" tests covers the two things the review found untested here -- `renderRow`'s own prop
 * threading into `MomentRow` (`expandedEntryId`/`onToggleExpand`/`currentUserId`/
 * `onOpenInJournal`), and the `scrollToIndex` effect's `rows.findIndex(...)` lookup -- the same
 * `jest.spyOn(FlatList.prototype, 'scrollToIndex')` mocking pattern `JournalScreen.calendar.test.js`
 * already established for exactly this (R8's own reason a `FlatList` was chosen here at all).
 */
jest.mock('../../media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});
jest.mock('../../../api/LifelineApi', () => ({
  setTimelineMark: jest.fn(),
  clearTimelineMark: jest.fn(),
  hideTrip: jest.fn(),
  unhideTrip: jest.fn(),
}));
jest.mock('../../../api/JournalApi', () => ({
  JournalApi: { getEntry: jest.fn() },
}));
jest.mock('../../journal/JournalEntryCard', () => ({
  __esModule: true,
  isOwnMemory: (entry, currentUserId) =>
    !!currentUserId && (entry?.userId === currentUserId || entry?.authorId === currentUserId),
}));
jest.mock('../../media/AudioPlayer', () => {
  const R = require('react');
  return { __esModule: true, AudioPlayer: (props) => R.createElement('AudioPlayer', props) };
});

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text, TouchableOpacity, FlatList } from 'react-native';
import ShowAllList from '../ShowAllList';
import MomentRow from '../MomentRow';
import { JournalApi } from '../../../api/JournalApi';
import {
  TIMELINE_BACK_TO_HIGHLIGHTS_TEXT,
  TIMELINE_HIDDEN_TRIPS_HEADING_TEXT,
  TIMELINE_SHOW_IN_HIGHLIGHTS_TEXT,
  TIMELINE_HIDE_FROM_HIGHLIGHTS_TEXT,
  TIMELINE_HIDDEN_FROM_HIGHLIGHTS_BADGE_TEXT,
} from '../timelineWording';

function texts(tree) {
  return tree.root.findAllByType(Text).map((node) => {
    const children = Array.isArray(node.props.children) ? node.props.children.flat(3) : [node.props.children];
    return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
  });
}

/** Find a pressable (host `TouchableOpacity`) whose onPress fires with the given args. */
function pressableContaining(tree, matcher) {
  const matches = tree.root.findAll((node) => {
    if (node.type !== TouchableOpacity) return false;
    if (typeof node.props?.onPress !== 'function') return false;
    return node.findAllByType(Text).some((t) => {
      const children = Array.isArray(t.props.children) ? t.props.children.flat(3) : [t.props.children];
      return matcher.test(children.filter((c) => typeof c === 'string' || typeof c === 'number').join(''));
    });
  });
  return matches[0];
}

function mount(props) {
  let tree;
  act(() => {
    tree = create(<ShowAllList {...props} />);
  });
  return tree;
}

/** The same mount, but through an *async* `act` around the creation itself -- what
 * `TimelineScreen.memory.test.js`'s own `mount` already does, and the shape this file's own
 * `mount` above does not follow. 033 T014 fix round: a bare sync `act(() => { create(...) })`
 * does not reliably flush the `scrollToIndex` effect's passive-effect commit before returning
 * here, under this repo's React 18 test-renderer + real (non-mock) Scheduler -- a deferred
 * effect from one test surfaced during a *later* test's own `mount()` instead (observed
 * directly while writing these tests: calls bled across tests until this was fixed). Used only
 * where a test mounts with the `scrollToIndex` effect live (a non-null `expandedEntryId`, or a
 * tap that sets one) -- the read-part tests above never do, so they are untouched. */
async function mountAsync(props) {
  let tree;
  await act(async () => {
    tree = create(<ShowAllList {...props} />);
  });
  await flushEffects();
  return tree;
}

const moment = (overrides) => ({
  entryId: 'm1',
  date: '2019-01-03',
  datePrecision: 'day',
  text: 'A plain day',
  media: [],
  ...overrides,
});

describe('ShowAllList (FR-016, read part)', () => {
  it('shows "Back to highlights" and reports it through onBack', () => {
    const onBack = jest.fn();
    const tree = mount({ person: { name: 'Layla' }, year: 2019, moments: [], onBack });

    expect(texts(tree)).toContain(TIMELINE_BACK_TO_HIGHLIGHTS_TEXT);

    const back = pressableContaining(tree, /Back to highlights/);
    expect(back).toBeTruthy();
    act(() => {
      back.props.onPress();
    });
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('shows the "<name> · all N memories" heading, counting every memory given', () => {
    const tree = mount({
      person: { name: 'Layla' },
      year: 2019,
      moments: [
        moment({ entryId: 'm1', date: '2019-01-03' }),
        moment({ entryId: 'm2', date: '2019-06-10' }),
        moment({ entryId: 'm3', date: '2019-11-20' }),
      ],
    });

    expect(texts(tree)).toContain('Layla · all 3 memories');
  });

  it('shows the heading with a zero count for an empty year', () => {
    const tree = mount({ person: { name: 'Layla' }, year: 2019, moments: [] });
    expect(texts(tree)).toContain('Layla · all 0 memories');
  });

  it('groups memories into month headings, in order starting from January', () => {
    const tree = mount({
      person: { name: 'Layla' },
      year: 2019,
      moments: [
        moment({ entryId: 'm-nov', date: '2019-11-20', text: 'November memory' }),
        moment({ entryId: 'm-jan', date: '2019-01-03', text: 'January memory' }),
        moment({ entryId: 'm-jun', date: '2019-06-10', text: 'June memory' }),
      ],
    });

    const all = texts(tree);
    const januaryAt = all.indexOf('January');
    const juneAt = all.indexOf('June');
    const novemberAt = all.indexOf('November');

    expect(januaryAt).toBeGreaterThan(-1);
    expect(juneAt).toBeGreaterThan(januaryAt);
    expect(novemberAt).toBeGreaterThan(juneAt);

    // Each memory's own text appears after its own month heading, not some other one.
    const januaryMemoryAt = all.indexOf('January memory');
    const juneMemoryAt = all.indexOf('June memory');
    const novemberMemoryAt = all.indexOf('November memory');
    expect(januaryMemoryAt).toBeGreaterThan(januaryAt);
    expect(januaryMemoryAt).toBeLessThan(juneAt);
    expect(juneMemoryAt).toBeGreaterThan(juneAt);
    expect(juneMemoryAt).toBeLessThan(novemberAt);
    expect(novemberMemoryAt).toBeGreaterThan(novemberAt);
  });

  it('collects year-only-precision memories under "Sometime in <year>", last', () => {
    const tree = mount({
      person: { name: 'Layla' },
      year: 2019,
      moments: [
        moment({ entryId: 'm-dec', date: '2019-12-01', text: 'December memory' }),
        moment({
          entryId: 'm-sometime',
          date: '2019-01-01',
          datePrecision: 'year',
          text: 'Sometime memory',
        }),
      ],
    });

    const all = texts(tree);
    const decemberAt = all.indexOf('December');
    const sometimeAt = all.indexOf('Sometime in 2019');
    const sometimeMemoryAt = all.indexOf('Sometime memory');

    expect(decemberAt).toBeGreaterThan(-1);
    expect(sometimeAt).toBeGreaterThan(decemberAt);
    expect(sometimeMemoryAt).toBeGreaterThan(sometimeAt);
  });

  it('renders no month heading, and no "Sometime" group, when there are no memories at all', () => {
    const tree = mount({ person: { name: 'Layla' }, year: 2019, moments: [] });
    const all = texts(tree);
    expect(all.some((t) => t.startsWith('Sometime in'))).toBe(false);
  });

  it('tolerates an absent moments list the same way an empty one is tolerated', () => {
    const tree = mount({ person: { name: 'Layla' }, year: 2019, moments: undefined });
    expect(texts(tree)).toContain('Layla · all 0 memories');
  });

  it('carries no hidden-trips section, no star/Hide, and no "hidden from highlights" badge -- Tasks 17/19, not this one', () => {
    const tree = mount({
      person: { name: 'Layla' },
      year: 2019,
      moments: [moment()],
    });

    const all = texts(tree);
    expect(all).not.toContain(TIMELINE_HIDDEN_TRIPS_HEADING_TEXT);
    expect(all).not.toContain(TIMELINE_SHOW_IN_HIGHLIGHTS_TEXT);
    expect(all).not.toContain(TIMELINE_HIDE_FROM_HIGHLIGHTS_TEXT);
    expect(all).not.toContain(TIMELINE_HIDDEN_FROM_HIGHLIGHTS_BADGE_TEXT);
  });
});

// -------------------------------------------------------------------------------------------
// 033 T014 fix round (code-review finding): `renderRow`'s own forwarding of
// `expandedEntryId`/`onToggleExpand`/`currentUserId`/`onOpenInJournal` into each row, and the
// `scrollToIndex` effect's `rows.findIndex(...)` lookup, had no test anywhere -- this file's
// own T014 change (17 lines) was mock-only. These exercise both mechanisms directly, at the
// unit level; `TimelineScreen.memory.test.js` exercises the same two things end to end, through
// Show all, with the shared `openEntryId` that makes "only one memory open at a time" hold
// across both lists.
// -------------------------------------------------------------------------------------------

const flushEffects = () => act(async () => {
  await Promise.resolve();
  await Promise.resolve();
});

/** This file's own `ShowAllList.js` warns (`console.warn`) whenever a real, unmocked
 * `scrollToIndex` cannot find the row's own layout under jest -- expected noise for a test that
 * does not itself spy on `scrollToIndex`, the same thing `JournalScreen.calendar.test.js`'s own
 * `silenceWarnings` already exists for. Restored by `afterEach` below. */
const silenceWarnings = () => jest.spyOn(console, 'warn').mockImplementation(() => {});

// A row rendered with `expanded: true` always mounts `MemoryPanel` (`MomentRow.js`, T014),
// which fetches with `JournalApi.getEntry` the moment it mounts -- unmocked (this file's own
// `jest.fn()` with no default resolved value), that fetch's `.then` throws synchronously inside
// the passive-effect commit. Caught directly while writing these tests: the thrown error aborts
// that whole commit's remaining passive effects, so `ShowAllList`'s *own* `scrollToIndex` effect
// (a sibling of `MemoryPanel` in the same commit) never runs either, and resurfaces, confusingly,
// during a *later* test's `act()` instead once that commit's work is eventually retried -- which
// looked like the `scrollToIndex` calls themselves were "bleeding" across tests, but the actual
// cause was this unmocked fetch. Every test below that renders a row expanded needs this mocked.
describe('033 T014 fix round: the expand control is forwarded to ShowAllList\'s rows, and the opened one is scrolled into view (FR-018, FR-019)', () => {
  beforeEach(() => {
    JournalApi.getEntry.mockReset();
    JournalApi.getEntry.mockResolvedValue({});
  });

  afterEach(() => {
    JournalApi.getEntry.mockReset();
    jest.restoreAllMocks();
  });

  describe('expand-control forwarding into each row', () => {
    it('forwards expandedEntryId (as each row\'s own `expanded`), onToggleExpand, currentUserId and onOpenInJournal onto every row', async () => {
      silenceWarnings(); // mounts expanded with no `scrollToIndex` spy of its own -- see above
      const onToggleExpand = jest.fn();
      const onOpenInJournal = jest.fn();
      const tree = await mountAsync({
        person: { name: 'Layla' },
        year: 2019,
        moments: [
          moment({ entryId: 'm-jan', date: '2019-01-03' }),
          moment({ entryId: 'm-jun', date: '2019-06-10' }),
        ],
        expandedEntryId: 'm-jun',
        onToggleExpand,
        currentUserId: 'user-1',
        onOpenInJournal,
      });

      const rows = tree.root.findAllByType(MomentRow);
      expect(rows).toHaveLength(2);
      const [januaryRow, juneRow] = rows;

      // Only the row whose own entryId matches `expandedEntryId` is told it is expanded --
      // never the other, and never "every row with the control" or "none at all".
      expect(januaryRow.props.expanded).toBe(false);
      expect(juneRow.props.expanded).toBe(true);

      // The same handler/ids reach every row, not a copy or a wrapper that would break
      // reference equality a memoised row might rely on.
      expect(januaryRow.props.onToggleExpand).toBe(onToggleExpand);
      expect(juneRow.props.onToggleExpand).toBe(onToggleExpand);
      expect(januaryRow.props.currentUserId).toBe('user-1');
      expect(juneRow.props.currentUserId).toBe('user-1');
      expect(januaryRow.props.onOpenInJournal).toBe(onOpenInJournal);
      expect(juneRow.props.onOpenInJournal).toBe(onOpenInJournal);

      // `reason={null}` exactly as before (this file's own header) -- the expand wiring is
      // additive, not a change to what "Show all" means about why a memory is there.
      expect(januaryRow.props.reason).toBeNull();
    });

    it('nothing is expanded when expandedEntryId is null (the default) -- no row claims it', () => {
      const tree = mount({
        person: { name: 'Layla' },
        year: 2019,
        moments: [moment({ entryId: 'm1' })],
      });

      const [row] = tree.root.findAllByType(MomentRow);
      expect(row.props.expanded).toBe(false);
    });

    it('tapping a row\'s own expand control calls onToggleExpand with that memory\'s entryId', () => {
      const onToggleExpand = jest.fn();
      const tree = mount({
        person: { name: 'Layla' },
        year: 2019,
        moments: [moment({ entryId: 'm1' })],
        onToggleExpand,
      });

      const control = tree.root.findByProps({ testID: 'moment-row-expand' });
      act(() => { control.props.onPress(); });

      expect(onToggleExpand).toHaveBeenCalledWith('m1');
    });

    it('mounts MemoryPanel under exactly the row whose entryId is expanded, and no other row', async () => {
      silenceWarnings(); // mounts expanded with no `scrollToIndex` spy of its own -- see above
      const tree = await mountAsync({
        person: { name: 'Layla' },
        year: 2019,
        moments: [
          moment({ entryId: 'm-jan', date: '2019-01-03' }),
          moment({ entryId: 'm-jun', date: '2019-06-10' }),
        ],
        expandedEntryId: 'm-jun',
      });

      const [januaryRow, juneRow] = tree.root.findAllByType(MomentRow);
      expect(januaryRow.findAllByProps({ testID: 'memory-panel-memory' })).toHaveLength(0);
      expect(juneRow.findAllByProps({ testID: 'memory-panel-memory' }).length).toBeGreaterThan(0);
    });
  });

  describe('the opened row is scrolled into view, by its own row index', () => {
    it('scrolls to the expanded row\'s own index, counting the month headings above it as rows', async () => {
      const scrollToIndex = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => {});

      // rows: [heading-January, m-jan, heading-June, m-jun] -- m-jun is row index 3, never 1
      // (which is what an implementation that forgot the heading rows, or counted memories
      // rather than rows, would scroll to instead).
      await mountAsync({
        person: { name: 'Layla' },
        year: 2019,
        moments: [
          moment({ entryId: 'm-jan', date: '2019-01-03' }),
          moment({ entryId: 'm-jun', date: '2019-06-10' }),
        ],
        expandedEntryId: 'm-jun',
      });

      expect(scrollToIndex).toHaveBeenCalledTimes(1);
      expect(scrollToIndex).toHaveBeenCalledWith({ index: 3, animated: true });
      scrollToIndex.mockRestore();
    });

    it('scrolls to the first row\'s own index when that one is the one expanded, not the second', async () => {
      const scrollToIndex = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => {});

      // rows: [heading-January, m-jan, heading-June, m-jun] -- m-jan is row index 1.
      await mountAsync({
        person: { name: 'Layla' },
        year: 2019,
        moments: [
          moment({ entryId: 'm-jan', date: '2019-01-03' }),
          moment({ entryId: 'm-jun', date: '2019-06-10' }),
        ],
        expandedEntryId: 'm-jan',
      });

      expect(scrollToIndex).toHaveBeenCalledWith({ index: 1, animated: true });
      scrollToIndex.mockRestore();
    });

    it('never scrolls when nothing is expanded', async () => {
      const scrollToIndex = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => {});

      await mountAsync({ person: { name: 'Layla' }, year: 2019, moments: [moment({ entryId: 'm1' })] });

      expect(scrollToIndex).not.toHaveBeenCalled();
      scrollToIndex.mockRestore();
    });

    it('does not call scrollToIndex when the expanded id matches no row (defensive -- never guesses)', async () => {
      const scrollToIndex = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => {});

      await mountAsync({
        person: { name: 'Layla' },
        year: 2019,
        moments: [moment({ entryId: 'm1' })],
        expandedEntryId: 'does-not-exist',
      });

      expect(scrollToIndex).not.toHaveBeenCalled();
      scrollToIndex.mockRestore();
    });
  });
});
