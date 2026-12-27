/**
 * 033 T006 -- `YearList`: the years list body of the Timeline tab's years page (FR-003,
 * FR-026). Mirrors the shapes `useTimelineOverview` (T005, `useTimelineData.js`) and
 * `LifelineYearResponse` (backend `LifelineDtos.cs`) actually produce: a year row is
 * `{ year, age, momentCount, previewMedia, isBirthYear, milestones }`.
 *
 * 036 T009 adds the new look FR-034 binds: every row draws three places of one size through
 * `YearCard.js`, pictures filling them from the left and never stretching, the first place
 * carrying the person's face mark and the year's memory count even when that year has no
 * picture, and the year circle taking its colour from the row's position in the list. The
 * loading, failed and empty states and the row tap are unchanged, and their tests below are the
 * 033 ones untouched. `YearCard`'s own tests (the empty box's optional words and action, which
 * Same Year's list of years will use) are the second `describe` at the foot of this file.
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
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import YearList from '../YearList';
import { TimelineVariantProvider } from '../TimelineVariant';
import YearCard, {
  YEAR_CARD_WIDTH,
  YEAR_CARD_HEIGHT,
  YEAR_CIRCLE_COLORS,
  YEAR_PLACES_PER_ROW,
  yearCircleColor,
} from '../YearCard';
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

/** Every string a tree (or one node of one) renders. Takes either, so a test can ask what one
 * place says as easily as what the whole list does. */
function texts(treeOrNode) {
  const root = treeOrNode.root || treeOrNode;
  return root.findAllByType(Text).map((node) => {
    const children = Array.isArray(node.props.children) ? node.props.children.flat(3) : [node.props.children];
    return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
  });
}

function tiles(tree) {
  return tree.root.findAllByType('DerivativeImage');
}

/** A `testID` is on the component that was given it *and* on the host element it renders, so
 * every lookup by one here asks for the host element alone -- the one carrying the real style. */
const isHost = (node) => typeof node.type === 'string';

function byTestId(tree, matches) {
  const root = tree.root || tree;
  return root.findAll((node) => isHost(node) && typeof node.props?.testID === 'string' && matches(node.props.testID));
}

/** The three places of one year's row, in order (036 T009, FR-034). */
function placesOf(tree, year) {
  return byTestId(tree, (id) => id.startsWith(`year-${year}-place-`));
}

function place(tree, year, index) {
  return byTestId(tree, (id) => id === `year-${year}-place-${index}`)[0];
}

/** The rendered `Avatar` instances (the face mark), found by `displayName` the way
 * `PeopleRail.test.js` already does it. */
function faceMarks(node) {
  return node.findAll((n) => n.type && n.type.displayName === 'Avatar');
}

function circleColour(tree, year) {
  const circle = byTestId(tree, (id) => id === `year-${year}-circle`)[0];
  return StyleSheet.flatten(circle.props.style).backgroundColor;
}

function size(node) {
  const flat = StyleSheet.flatten(node.props.style) || {};
  return { width: flat.width, height: flat.height };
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

  // ------------------------------------------------------------------------------------------
  // 036 T009 (FR-034, research R15): three places of one size a row, filled from the left.
  // ------------------------------------------------------------------------------------------

  it('draws three places a row whatever the year holds, pictures filling them from the left (FR-034)', async () => {
    const years = [
      yearRow({ year: 2022, momentCount: 2, previewMedia: [media('a1')] }),
      yearRow({ year: 2019, momentCount: 6, previewMedia: [media('b1'), media('b2'), media('b3')] }),
      yearRow({ year: 2015, momentCount: 4, previewMedia: [] }),
    ];
    const tree = await mount({ status: TimelineLoadStatus.READY, years });

    [2022, 2019, 2015].forEach((year) => {
      expect(placesOf(tree, year)).toHaveLength(YEAR_PLACES_PER_ROW);
    });

    // One picture: it sits in the first place, the other two are empty boxes.
    expect(place(tree, 2022, 0).findAllByType('DerivativeImage').map((t) => t.props.media.id)).toEqual(['a1']);
    expect(place(tree, 2022, 1).findAllByType('DerivativeImage')).toHaveLength(0);
    expect(place(tree, 2022, 2).findAllByType('DerivativeImage')).toHaveLength(0);

    // Three pictures: one each, in order.
    expect([0, 1, 2].map((i) => place(tree, 2019, i).findAllByType('DerivativeImage')[0].props.media.id))
      .toEqual(['b1', 'b2', 'b3']);

    // None at all: three empty boxes, no picture anywhere in that row.
    expect([0, 1, 2].every((i) => place(tree, 2015, i).findAllByType('DerivativeImage').length === 0)).toBe(true);
  });

  it('every place is the one card size, whether it holds a picture or is empty (FR-034)', async () => {
    const years = [
      yearRow({ year: 2022, momentCount: 2, previewMedia: [media('a1')] }),
      yearRow({ year: 2019, momentCount: 6, previewMedia: [media('b1'), media('b2'), media('b3')] }),
    ];
    const tree = await mount({ status: TimelineLoadStatus.READY, years });

    const every = [2022, 2019].flatMap((year) => placesOf(tree, year));
    expect(every).toHaveLength(6);
    every.forEach((node) => {
      expect(size(node)).toEqual({ width: YEAR_CARD_WIDTH, height: YEAR_CARD_HEIGHT });
    });
    // Nothing stretches a place to fill the row.
    every.forEach((node) => {
      expect(StyleSheet.flatten(node.props.style).flex).toBeUndefined();
    });
  });

  it('the first place carries the face mark and the count, and no other place does (FR-034)', async () => {
    const person = { name: 'Nadia Karim', avatar: null };
    const years = [yearRow({ year: 2019, momentCount: 6, previewMedia: [media('b1'), media('b2'), media('b3')] })];
    const tree = await mount({ status: TimelineLoadStatus.READY, years, person });

    expect(faceMarks(place(tree, 2019, 0))).toHaveLength(1);
    expect(faceMarks(place(tree, 2019, 0))[0].props.name).toBe('Nadia Karim');
    expect(faceMarks(place(tree, 2019, 1))).toHaveLength(0);
    expect(faceMarks(place(tree, 2019, 2))).toHaveLength(0);

    expect(texts(place(tree, 2019, 0))).toContain('6');
    expect(texts(place(tree, 2019, 1))).not.toContain('6');
  });

  it('a counted year with no preview picture keeps a plain first place with the face mark and count (FR-034)', async () => {
    const person = { name: 'Nadia Karim', avatar: null };
    const years = [yearRow({ year: 2022, momentCount: 7, previewMedia: [] })];
    const tree = await mount({ status: TimelineLoadStatus.READY, years, person });

    expect(tiles(tree)).toHaveLength(0);
    expect(placesOf(tree, 2022)).toHaveLength(YEAR_PLACES_PER_ROW);
    expect(faceMarks(place(tree, 2022, 0))).toHaveLength(1);
    expect(texts(place(tree, 2022, 0))).toContain('7');
  });

  it('a row with no person given still lists the year and its count, with no face mark invented', async () => {
    const years = [yearRow({ year: 2022, momentCount: 7, previewMedia: [] })];
    const tree = await mount({ status: TimelineLoadStatus.READY, years });

    expect(faceMarks(place(tree, 2022, 0))).toHaveLength(0);
    expect(texts(place(tree, 2022, 0))).toContain('7');
  });

  it('year circles take their colour from the row position in the list, not from the year (FR-034)', async () => {
    const years = [2022, 2021, 2020, 2019, 2018, 2017].map((year) => yearRow({ year }));
    const tree = await mount({ status: TimelineLoadStatus.READY, years });

    const colours = [2022, 2021, 2020, 2019, 2018, 2017].map((year) => circleColour(tree, year));
    // Position, newest first -- row n takes colour n of the palette.
    expect(colours.slice(0, YEAR_CIRCLE_COLORS.length)).toEqual(YEAR_CIRCLE_COLORS);
    // The palette repeats once it runs out, so adjacent rows never share a colour.
    expect(colours[YEAR_CIRCLE_COLORS.length]).toBe(yearCircleColor(YEAR_CIRCLE_COLORS.length));
    expect(new Set(colours.slice(0, YEAR_CIRCLE_COLORS.length)).size).toBe(YEAR_CIRCLE_COLORS.length);
  });
});

describe('YearCard', () => {
  async function mountCard(props) {
    let tree;
    await act(async () => {
      tree = create(<YearCard {...props} />);
    });
    return tree;
  }

  it('a place with no picture and no words is a plain empty box of the one size', async () => {
    const tree = await mountCard({ testID: 'card' });
    const box = byTestId(tree, (id) => id === 'card')[0];

    expect(size(box)).toEqual({ width: YEAR_CARD_WIDTH, height: YEAR_CARD_HEIGHT });
    expect(box.findAllByType('DerivativeImage')).toHaveLength(0);
    expect(texts(tree)).toEqual([]);
  });

  it('an empty box says the words it is given and offers its action', async () => {
    const onPress = jest.fn();
    const tree = await mountCard({
      testID: 'card',
      words: 'Not born yet',
      action: { label: 'Try again', onPress },
    });

    expect(texts(tree)).toContain('Not born yet');
    const button = pressableContaining(tree, /Try again/);
    expect(button).toBeTruthy();
    await act(async () => {
      button.props.onPress();
    });
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('an empty box with words but no action offers no button wired to nothing', async () => {
    const tree = await mountCard({ testID: 'card', words: 'Not born yet' });

    expect(texts(tree)).toContain('Not born yet');
    expect(pressableContaining(tree, /Not born yet/)).toBeUndefined();
  });

  it('a picture place hands the media item to DerivativeImage and never grows with it', async () => {
    const tree = await mountCard({ testID: 'card', media: media('p1') });
    const box = byTestId(tree, (id) => id === 'card')[0];

    expect(size(box)).toEqual({ width: YEAR_CARD_WIDTH, height: YEAR_CARD_HEIGHT });
    expect(tiles(tree)).toHaveLength(1);
    expect(tiles(tree)[0].props.media.id).toBe('p1');
  });

  it('a card carries its face mark and count with or without a picture', async () => {
    const face = { name: 'Sami Karim', avatar: null };
    const withPicture = await mountCard({ testID: 'card', media: media('p1'), face, count: 6 });
    const without = await mountCard({ testID: 'card', face, count: 6 });

    [withPicture, without].forEach((tree) => {
      expect(faceMarks(tree.root)).toHaveLength(1);
      expect(faceMarks(tree.root)[0].props.name).toBe('Sami Karim');
      expect(texts(tree)).toContain('6');
    });
  });

  it('words belong to the empty box alone -- a place with a picture never says them', async () => {
    const tree = await mountCard({ testID: 'card', media: media('p1'), words: 'Not born yet' });

    expect(texts(tree)).not.toContain('Not born yet');
  });

  it('yearCircleColor cycles the palette and tolerates an odd position', () => {
    expect(YEAR_CIRCLE_COLORS.length).toBeGreaterThan(1);
    expect(yearCircleColor(0)).toBe(YEAR_CIRCLE_COLORS[0]);
    expect(yearCircleColor(YEAR_CIRCLE_COLORS.length)).toBe(YEAR_CIRCLE_COLORS[0]);
    expect(yearCircleColor(-1)).toBe(YEAR_CIRCLE_COLORS[YEAR_CIRCLE_COLORS.length - 1]);
    expect(yearCircleColor(undefined)).toBe(YEAR_CIRCLE_COLORS[0]);
    expect(yearCircleColor(1.5)).toBe(YEAR_CIRCLE_COLORS[1]);
  });
});

describe('YearList with a variant (094 T008)', () => {
  const seen = [];
  const GenerationRow = (props) => {
    seen.push(props);
    return (
      <TouchableOpacity testID={`fake-row-${props.row.year}`} onPress={() => props.onSelectYear(props.row.year)}>
        <Text style={{ color: 'x' }}>{`fake ${props.row.year} ${props.chosen}`}</Text>
      </TouchableOpacity>
    );
  };
  const parts = { GenerationRow };
  let api;
  const Spy = ({ children }) => {
    const { useTimelineVariant } = require('../TimelineVariant');
    api = useTimelineVariant();
    return children;
  };
  const mountV = async (props) => {
    let tree;
    await act(async () => {
      tree = create(
        <TimelineVariantProvider parts={parts}>
          <Spy>
            <YearList {...props} />
          </Spy>
        </TimelineVariantProvider>,
      );
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    return tree;
  };
  const years = [yearRow({ year: 2019 }), yearRow({ year: 2017 })];

  beforeEach(() => {
    seen.length = 0;
  });

  it('draws each row through the variant, newest first, with first/last flags', async () => {
    await mountV({ status: TimelineLoadStatus.READY, years, person: { personId: 'p1' } });
    const last = {};
    seen.forEach((p) => { last[p.row.year] = p; });
    expect(Object.keys(last)).toEqual(['2017', '2019']);
    expect(last[2019]).toMatchObject({ chosen: false, isFirst: true, isLast: false });
    expect(last[2017]).toMatchObject({ chosen: false, isFirst: false, isLast: true });
  });

  it('a tap marks the year opened, then calls the old handler; chosen follows', async () => {
    const onSelectYear = jest.fn();
    const tree = await mountV({ status: TimelineLoadStatus.READY, years, onSelectYear, person: { personId: 'p1' } });
    const row = tree.root.findAll((n) => n.props.testID === 'fake-row-2017').find((n) => typeof n.props.onPress === 'function');
    await act(async () => { row.props.onPress(); });
    expect(onSelectYear).toHaveBeenCalledWith(2017);
    expect(api.lastOpened('generations')).toBe(2017);
    const latest = {};
    seen.forEach((p) => { latest[p.row.year] = p; });
    expect(latest[2017].chosen).toBe(true);
    expect(latest[2019].chosen).toBe(false);
  });

  it('syncs the line with the person id once ready: a different person clears the mark', async () => {
    const el = (props) => (
      <TimelineVariantProvider parts={parts}>
        <Spy>
          <YearList {...props} />
        </Spy>
      </TimelineVariantProvider>
    );
    let tree;
    await act(async () => {
      tree = create(el({ status: TimelineLoadStatus.READY, years, person: { personId: 'p1' } }));
    });
    await act(async () => { api.markOpened('generations', 2019); });
    expect(api.lastOpened('generations')).toBe(2019);
    await act(async () => {
      tree.update(el({ status: TimelineLoadStatus.READY, years, person: { personId: 'p1' } }));
    });
    expect(api.lastOpened('generations')).toBe(2019);
    await act(async () => {
      tree.update(el({ status: TimelineLoadStatus.READY, years, person: { personId: 'p2' } }));
    });
    expect(api.lastOpened('generations')).toBe(null);
  });

  it('094-Q1 (FR-015): a switch change on the same person clears the mark', async () => {
    const el = (props) => (
      <TimelineVariantProvider parts={parts}>
        <Spy>
          <YearList {...props} />
        </Spy>
      </TimelineVariantProvider>
    );
    let tree;
    await act(async () => {
      tree = create(el({ status: TimelineLoadStatus.READY, years, person: { personId: 'p1' }, line: ['father'] }));
    });
    await act(async () => { api.markOpened('generations', 2019); });
    await act(async () => {
      tree.update(el({ status: TimelineLoadStatus.READY, years, person: { personId: 'p1' }, line: ['father'] }));
    });
    expect(api.lastOpened('generations')).toBe(2019);
    await act(async () => {
      tree.update(el({ status: TimelineLoadStatus.READY, years, person: { personId: 'p1' }, line: ['father', 'mother'] }));
    });
    expect(api.lastOpened('generations')).toBe(null);
  });

  it('094-Q1: line null (not loaded yet) leaves the line as it was', async () => {
    const el = (props) => (
      <TimelineVariantProvider parts={parts}>
        <Spy>
          <YearList {...props} />
        </Spy>
      </TimelineVariantProvider>
    );
    let tree;
    await act(async () => {
      tree = create(el({ status: TimelineLoadStatus.READY, years, person: { personId: 'p1' }, line: null }));
    });
    await act(async () => { api.markOpened('generations', 2019); });
    await act(async () => {
      tree.update(el({ status: TimelineLoadStatus.READY, years, person: { personId: 'p1' }, line: ['father'] }));
    });
    expect(api.lastOpened('generations')).toBe(2019);
    await act(async () => {
      tree.update(el({ status: TimelineLoadStatus.READY, years, person: { personId: 'p1' }, line: ['mother'] }));
    });
    expect(api.lastOpened('generations')).toBe(null);
  });

  it('keeps the old message states under a variant', async () => {
    const failed = await mountV({ status: TimelineLoadStatus.FAILED, years: [], onRetry: jest.fn() });
    expect(texts(failed)).toContain(TIMELINE_YEARS_LOAD_ERROR_TEXT);
    expect(texts(failed)).toContain(TIMELINE_RETRY_BUTTON_TEXT);
    const empty = await mountV({ status: TimelineLoadStatus.READY, years: [] });
    expect(texts(empty)).toContain(TIMELINE_YEARS_EMPTY_TEXT);
  });
});
