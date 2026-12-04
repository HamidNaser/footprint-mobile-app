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
 */
jest.mock('../../media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});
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
import { Text, TouchableOpacity } from 'react-native';
import ShowAllList from '../ShowAllList';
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
