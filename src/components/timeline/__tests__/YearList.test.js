/**
 * 033 T006 -- `YearList`: the years list body of the Timeline tab's years page (FR-003,
 * FR-026). Mirrors the shapes `useTimelineOverview` (T005, `useTimelineData.js`) and
 * `LifelineYearResponse` (backend `LifelineDtos.cs`) actually produce: a year row is
 * `{ year, age, momentCount, previewMedia, isBirthYear, milestones }`.
 *
 * `DerivativeImage` is mocked the same way `PieceList.test.js` and
 * `PlacesScreen.regions.test.js` already do it in this repo: a bare host element that keeps
 * the props it was given, so a test can read which `media` item each tile was handed without
 * dragging in the real media-derivative poller.
 */
// `YearList` imports `TimelineLoadStatus` from `useTimelineData.js`, which at module load
// time pulls in `LifelineApi.js` -> `ApiClient.js` -> `@react-native-async-storage`, same as
// `useTimelineData.test.js` already works around.
jest.mock('../../../api/LifelineApi', () => ({
  getLifeline: jest.fn(),
  getLifelineChain: jest.fn(),
  getLifelineYear: jest.fn(),
}));

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text, TouchableOpacity } from 'react-native';
import YearList from '../YearList';
import { TimelineLoadStatus } from '../useTimelineData';
import {
  TIMELINE_YEARS_EMPTY_TEXT,
  TIMELINE_YEARS_LOAD_ERROR_TEXT,
  TIMELINE_RETRY_BUTTON_TEXT,
} from '../timelineWording';

jest.mock('../../media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});

const media = (id) => ({ id, thumbnailUrl: `https://example.test/${id}.jpg` });

const yearRow = (overrides) => ({
  year: 2018,
  age: 30,
  momentCount: 2,
  previewMedia: [media('a'), media('b')],
  isBirthYear: false,
  milestones: [],
  ...overrides,
});

function texts(tree) {
  return tree.root.findAllByType(Text).map((node) => {
    const children = Array.isArray(node.props.children) ? node.props.children.flat(3) : [node.props.children];
    return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
  });
}

function tiles(tree) {
  return tree.root.findAllByType('DerivativeImage');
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

async function mount(props) {
  let tree;
  await act(async () => {
    tree = create(<YearList {...props} />);
  });
  // FlatList schedules a real setTimeout for its own cell-measurement pass.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return tree;
}

describe('YearList', () => {
  it('lists years newest first, each with up to three pictures and its count (FR-003)', async () => {
    const years = [
      yearRow({ year: 2003, momentCount: 5, previewMedia: [media('p1'), media('p2'), media('p3'), media('p4')] }),
      yearRow({ year: 2019, momentCount: 337, previewMedia: [media('q1')] }),
      yearRow({ year: 2017, momentCount: 10, previewMedia: [media('r1'), media('r2')] }),
    ];
    const tree = await mount({ status: TimelineLoadStatus.READY, years });

    const allTexts = texts(tree);
    const order = ['2019', '2017', '2003'].map((y) => allTexts.findIndex((t) => t === y));
    expect(order[0]).toBeGreaterThanOrEqual(0);
    expect(order[0]).toBeLessThan(order[1]);
    expect(order[1]).toBeLessThan(order[2]);

    // 337 and 10 and 5 are each shown somewhere (the count for each year).
    expect(allTexts).toEqual(expect.arrayContaining(['337', '10', '5']));

    // 2003 has four preview items; only three tiles render for it.
    const idsFor2003 = tiles(tree)
      .map((t) => t.props.media?.id)
      .filter((id) => ['p1', 'p2', 'p3', 'p4'].includes(id));
    expect(idsFor2003).toHaveLength(3);
    expect(idsFor2003).toEqual(['p1', 'p2', 'p3']);
  });

  it('excludes a year with zero visible memories (FR-003)', async () => {
    const years = [
      yearRow({ year: 2020, momentCount: 0, previewMedia: [] }),
      yearRow({ year: 2019, momentCount: 1, previewMedia: [media('a')] }),
    ];
    const tree = await mount({ status: TimelineLoadStatus.READY, years });

    expect(texts(tree)).not.toContain('2020');
    expect(texts(tree)).toContain('2019');
  });

  it('shows the empty-years message when there are no years at all, not a bare blank list', async () => {
    const tree = await mount({ status: TimelineLoadStatus.READY, years: [] });

    expect(texts(tree)).toContain(TIMELINE_YEARS_EMPTY_TEXT);
    expect(texts(tree)).not.toContain(TIMELINE_RETRY_BUTTON_TEXT);
  });

  it('a load failure shows a failure message with Try again, never an empty list (FR-026)', async () => {
    const onRetry = jest.fn();
    const tree = await mount({ status: TimelineLoadStatus.FAILED, years: null, onRetry });

    expect(texts(tree)).toContain(TIMELINE_YEARS_LOAD_ERROR_TEXT);
    expect(texts(tree)).not.toContain(TIMELINE_YEARS_EMPTY_TEXT);

    const retryBtn = pressableContaining(tree, /Try again/);
    expect(retryBtn).toBeTruthy();
    await act(async () => {
      retryBtn.props.onPress();
    });
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('a failure with no onRetry still shows the failure message, with no button wired to nothing', async () => {
    const tree = await mount({ status: TimelineLoadStatus.FAILED, years: null });

    expect(texts(tree)).toContain(TIMELINE_YEARS_LOAD_ERROR_TEXT);
    expect(pressableContaining(tree, /Try again/)).toBeUndefined();
  });

  it('a loading status does not render the empty or failure message (FR-023)', async () => {
    const tree = await mount({ status: TimelineLoadStatus.LOADING, years: null });

    expect(texts(tree)).not.toContain(TIMELINE_YEARS_EMPTY_TEXT);
    expect(texts(tree)).not.toContain(TIMELINE_YEARS_LOAD_ERROR_TEXT);
  });

  it('tapping a year row reports the year through onSelectYear, and does not navigate itself', async () => {
    const onSelectYear = jest.fn();
    const years = [yearRow({ year: 2018 })];
    const tree = await mount({ status: TimelineLoadStatus.READY, years, onSelectYear });

    const row = pressableContaining(tree, /2018/);
    await act(async () => {
      row.props.onPress();
    });
    expect(onSelectYear).toHaveBeenCalledWith(2018);
  });

  it('tolerates a year row with no previewMedia at all', async () => {
    const years = [yearRow({ year: 2021, momentCount: 1, previewMedia: undefined })];
    const tree = await mount({ status: TimelineLoadStatus.READY, years });

    expect(texts(tree)).toContain('2021');
    expect(tiles(tree)).toHaveLength(0);
  });

  it('still shows the count for a year with memories but no preview pictures (FR-003)', async () => {
    // A year whose entries are all text-only (or video/audio-only) has momentCount > 0 but an
    // empty previewMedia from the real API -- the count must not be photo-contingent.
    const years = [yearRow({ year: 2022, momentCount: 7, previewMedia: [] })];
    const tree = await mount({ status: TimelineLoadStatus.READY, years });

    expect(texts(tree)).toContain('2022');
    expect(tiles(tree)).toHaveLength(0);
    expect(texts(tree)).toContain('7');
  });
});
