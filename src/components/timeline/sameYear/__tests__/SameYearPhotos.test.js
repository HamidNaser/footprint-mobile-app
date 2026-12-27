/**
 * 036 T014 -- `sy/SameYearPhotos.js`: the large photo or video, a row per shown person, the
 * full-screen viewer and the shown period (FR-008 to FR-011).
 *
 * What is pinned here, and why each one is a test rather than a reading of the component:
 *   - the large area is **sized from the window height, between 140 and 220 points**, and
 *     **half that while a memory is open** (T025's own concern, sized for here and now);
 *   - a **video shows its poster with a play symbol** and never plays inline -- the poster tile,
 *     not a player, is what the large area mounts for one;
 *   - **‹ › move within one person's photos and wrap at the ends** (FR-010, US2-2). Asserted
 *     against `stepSelection`'s own answer rather than a second copy of the wrap rule, so the
 *     arrows and T007's `stepPhoto` can never disagree about where a step lands;
 *   - **each row keeps its own selection** (FR-010, US2-3): two rows, two selected tiles, and
 *     making one person large leaves the other row's own choice exactly where it was;
 *   - **tapping a face or name makes the large photo theirs, or says why they have none**
 *     (FR-010) -- the tap reports through T007's `focusColumn`, and a person with memories but
 *     no photos says T002's own words, which are `focusPerson`'s own `noPhotosNote`;
 *   - **the first large person** is the reader's, else the first chosen person's who has one
 *     (FR-010) -- asserted to be `firstLargeColumn`'s own answer, the T004 function, rather than
 *     a fallback chain written again here;
 *   - **full screen moves only through that person's photos of the shown period** (FR-011): the
 *     viewer never receives another person's item, and **a video opens on its own** -- alone,
 *     with its `url` as `serverUrl` so it can play (FR-032, T013);
 *   - **closing leaves the photo last viewed as the large photo** (FR-011) -- the first real
 *     consumer of T013's own `onIndexChange`;
 *   - the **footer says the shown period**: the whole year, or the picked month.
 *
 * `DerivativeImage`, `VideoThumbnail` and `FullScreenMediaViewer` are stood in for exactly as
 * `YearMedia.test.js` (033 T008) already stands them in: this suite is about which items and
 * props this component hands them, never about the derivative poller, the thumbnail generator or
 * the viewer's own swipe and playback.
 */

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Dimensions, StyleSheet, Text } from 'react-native';

jest.mock('../../../media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});
jest.mock('../../../media/VideoThumbnail', () => {
  const R = require('react');
  return { __esModule: true, VideoThumbnail: (props) => R.createElement('VideoThumbnail', props) };
});
jest.mock('../../../journal/FullScreenMediaViewer', () => {
  const R = require('react');
  const Stub = (props) => R.createElement('FullScreenMediaViewerStub', props);
  return { __esModule: true, FullScreenMediaViewer: Stub, default: Stub };
});

import SameYearPhotos, {
  SAME_YEAR_LARGE_MAX_HEIGHT,
  SAME_YEAR_LARGE_MIN_HEIGHT,
  sameYearLargeHeight,
} from '../SameYearPhotos';
import {
  EMPTY_SELECTION,
  SameYearStatus,
  firstLargeColumn,
  focusPerson,
  mapPlaces,
  mediaByColumn,
  personMedia,
  sameYearMediaKey,
  selectMedia,
  stepSelection,
} from '../sameYearModel';
import {
  TIMELINE_MAP_TAB_TEXT,
  TIMELINE_PHOTOS_TAB_TEXT,
  TIMELINE_SAME_YEAR_LOAD_ERROR_TEXT,
  TIMELINE_SAME_YEAR_LOADING_TEXT,
  TIMELINE_SAME_YEAR_NO_PHOTOS_TEXT,
  TIMELINE_SEE_WHOLE_YEAR_TEXT,
  timelineDiedInYearText,
  timelineMonthYearHeadingText,
  timelineNothingSavedText,
  timelineWholeOfYearText,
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
const video = (id) => ({ id, url: `https://cdn/${id}.mp4`, kind: 'video', durationSeconds: 9 });

const memory = (entryId, date, mediaItems, title) => ({
  entryId,
  title: title || `Memory ${entryId}`,
  date,
  datePrecision: 'day',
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

/** The three people of the examples: Nadia with three photos, Sami with two, Yusuf with none. */
function threePeople() {
  return {
    shown: [at(0, NADIA), at(1, SAMI), at(2, YUSUF)],
    byColumn: {
      0: {
        highlights: [],
        moments: [
          memory('n1', '2019-01-08', [photo('n1a'), photo('n1b')], 'New Year breakfast'),
          memory('n2', '2019-06-09', [photo('n2a')], 'Trip to Lisbon'),
        ],
      },
      1: {
        highlights: [],
        moments: [memory('s1', '2019-01-13', [photo('s1a'), video('s1v')], 'New Year call')],
      },
      2: { highlights: [], moments: [memory('y1', '2019-04-09', [], 'A phone call')] },
    },
    overviewByColumn: {
      0: ready(NADIA, [yearRow(YEAR, 2)]),
      1: ready(SAMI, [yearRow(YEAR, 1)]),
      2: ready(YUSUF, [yearRow(YEAR, 1)]),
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
  ...overrides,
});

const render = (props) => {
  let tree;
  act(() => {
    tree = create(<SameYearPhotos {...props} />);
  });
  return tree;
};

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------

/** The outermost node carrying a `testID` -- the component instance, whose props are the ones
 * this component actually passed (a `TouchableOpacity` hands its `testID` down to the view it
 * renders, so the default deep search would also find a host node with no `onPress` on it). */
const byTestID = (tree, testID) =>
  tree.root.findAll((n) => n.props?.testID === testID, { deep: false })[0];

/** A pressable by its own testID: the outermost node carrying the handler. `{ deep: false }`
 * because `TouchableOpacity` passes both `testID` and `onPress` on to what it renders, so the
 * default search finds the same control twice. */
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

/** Every non-blank word drawn under a node, itself included. Both the composite `Text` and the
 * host element it renders to are collected, so this reads the same from the tree's root and from
 * one `Text` found by its own testID; a word counted twice changes no assertion here. */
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

const viewerStub = (tree) => tree.root.findByType('FullScreenMediaViewerStub');

/** The tiles of one person's own row, in order -- the pressables, so a tap can be fired and the
 * selected one read off the same node. `{ deep: false }` for the reason `pressable` gives. */
const rowTiles = (tree, column) =>
  tree.root.findAll(
    (n) => typeof n.props?.testID === 'string'
      && n.props.testID.startsWith(`same-year-photos-tile-${column}-`)
      && typeof n.props?.onPress === 'function',
    { deep: false },
  );

const selectedTileIndex = (tree, column) =>
  rowTiles(tree, column).findIndex((n) => n.props.accessibilityState?.selected === true);

/** `personMedia`'s own answer for one column of a fixture -- the very order the component reads. */
const itemsOf = (props, column) =>
  personMedia({ moments: props.byColumn[column]?.moments, month: props.month ?? null });

// ---------------------------------------------------------------------------------------------

describe('the large photo or video, sized from the window (FR-008)', () => {
  it('sizes between 140 and 220 points, whatever the window height', () => {
    expect(sameYearLargeHeight(400, false)).toBe(SAME_YEAR_LARGE_MIN_HEIGHT);
    expect(sameYearLargeHeight(2000, false)).toBe(SAME_YEAR_LARGE_MAX_HEIGHT);

    for (const height of [320, 568, 667, 844, 1024, 1366]) {
      const answer = sameYearLargeHeight(height, false);
      expect(answer).toBeGreaterThanOrEqual(SAME_YEAR_LARGE_MIN_HEIGHT);
      expect(answer).toBeLessThanOrEqual(SAME_YEAR_LARGE_MAX_HEIGHT);
    }
  });

  it('grows with the window between the two ends', () => {
    expect(sameYearLargeHeight(667, false)).toBeLessThan(sameYearLargeHeight(1024, false));
  });

  it('halves while a memory is open', () => {
    for (const height of [568, 844, 1366]) {
      expect(sameYearLargeHeight(height, true))
        .toBe(Math.round(sameYearLargeHeight(height, false) / 2));
    }
  });

  it('draws the large area at that height, and at half of it while a memory is open', () => {
    const normal = render(baseProps());
    const open = render(baseProps({ memoryOpen: true }));

    const heightOf = (tree) =>
      StyleSheet.flatten(byTestID(tree, 'same-year-photos-large').props.style).height;

    const full = heightOf(normal);
    // The window's own height, which is what the component reads when it is told nothing else.
    expect(full).toBe(sameYearLargeHeight(Dimensions.get('window').height, false));
    expect(full).toBeGreaterThanOrEqual(SAME_YEAR_LARGE_MIN_HEIGHT);
    expect(full).toBeLessThanOrEqual(SAME_YEAR_LARGE_MAX_HEIGHT);
    expect(heightOf(open)).toBe(Math.round(full / 2));
  });
});

describe('a video shows its poster with a play symbol (FR-008)', () => {
  it('mounts the poster tile, with its play symbol, and no player at all', () => {
    const props = baseProps();
    const samiItems = itemsOf(props, 1);
    const samiVideo = samiItems.find((item) => item.kind === 'video');
    const tree = render({
      ...props,
      selection: { keys: { 1: samiVideo.key }, largeColumn: 1 },
    });

    const large = byTestID(tree, 'same-year-photos-large');
    const posters = large.findAllByType('VideoThumbnail');
    expect(posters).toHaveLength(1);
    expect(posters[0].props.media.id).toBe('s1v');
    expect(posters[0].props.showPlayIcon).not.toBe(false);
    // Nothing that plays: a poster, never an inline player.
    expect(large.findAllByType('DerivativeImage')).toHaveLength(0);
    expect(tree.root.findAll((n) => n.type === 'VideoView')).toHaveLength(0);
  });

  it('draws a photo through the ordinary photo tile', () => {
    const tree = render(baseProps());

    const large = byTestID(tree, 'same-year-photos-large');
    expect(large.findAllByType('DerivativeImage')).toHaveLength(1);
    expect(large.findAllByType('VideoThumbnail')).toHaveLength(0);
  });
});

describe('‹ › move within one person\'s photos and wrap (FR-010, US2-2)', () => {
  it('steps forward through the large person\'s own photos', () => {
    const onStepPhoto = jest.fn();
    const props = baseProps({ onStepPhoto });
    const tree = render(props);

    press(tree, 'same-year-photos-next');

    expect(onStepPhoto).toHaveBeenCalledTimes(1);
    const [column, items, step] = onStepPhoto.mock.calls[0];
    expect(column).toBe(0);
    expect(step).toBe(1);
    expect(items.map((item) => item.id)).toEqual(itemsOf(props, 0).map((item) => item.id));
  });

  it('wraps from the last of one person\'s photos to their first', () => {
    const onStepPhoto = jest.fn();
    const props = baseProps({ onStepPhoto });
    const items = itemsOf(props, 0);
    const last = items[items.length - 1];
    const selection = { keys: { 0: last.key }, largeColumn: 0 };
    const tree = render({ ...props, selection });

    press(tree, 'same-year-photos-next');

    const [column, given, step] = onStepPhoto.mock.calls[0];
    // The wrap itself is `stepSelection`'s, the very function T007's `stepPhoto` applies -- this
    // asserts the component hands it what makes it wrap, not a second copy of the rule.
    const next = stepSelection(selection, column, given, step);
    expect(next.keys[0]).toBe(items[0].key);
  });

  it('wraps backwards from the first to the last', () => {
    const onStepPhoto = jest.fn();
    const props = baseProps({ onStepPhoto });
    const items = itemsOf(props, 0);
    const selection = { keys: { 0: items[0].key }, largeColumn: 0 };
    const tree = render({ ...props, selection });

    press(tree, 'same-year-photos-previous');

    const [column, given, step] = onStepPhoto.mock.calls[0];
    expect(step).toBe(-1);
    expect(stepSelection(selection, column, given, step).keys[0])
      .toBe(items[items.length - 1].key);
  });

  it('never steps into another person\'s photos', () => {
    const onStepPhoto = jest.fn();
    const props = baseProps({ onStepPhoto, selection: { keys: {}, largeColumn: 1 } });
    const tree = render(props);

    press(tree, 'same-year-photos-next');

    const [, given] = onStepPhoto.mock.calls[0];
    const samiIds = itemsOf(props, 1).map((item) => item.id);
    expect(given.map((item) => item.id)).toEqual(samiIds);
    for (const item of given) expect(samiIds).toContain(item.id);
  });

  it('says the position within that one person\'s photos', () => {
    const props = baseProps();
    const items = itemsOf(props, 0);
    const tree = render({ ...props, selection: { keys: { 0: items[1].key }, largeColumn: 0 } });

    expect(texts(byTestID(tree, 'same-year-photos-position')))
      .toContain(`2 of ${items.length}`);
  });
});

describe('each row keeps its own selection (FR-010, US2-3)', () => {
  it('marks a different tile in each row', () => {
    const props = baseProps();
    const nadia = itemsOf(props, 0);
    const sami = itemsOf(props, 1);
    const tree = render({
      ...props,
      selection: { keys: { 0: nadia[2].key, 1: sami[1].key }, largeColumn: 0 },
    });

    expect(selectedTileIndex(tree, 0)).toBe(2);
    expect(selectedTileIndex(tree, 1)).toBe(1);
  });

  it('making one person large leaves the other row\'s own choice where it was', () => {
    const props = baseProps();
    const nadia = itemsOf(props, 0);
    const sami = itemsOf(props, 1);
    const selection = { keys: { 0: nadia[2].key, 1: sami[1].key }, largeColumn: 0 };

    // Exactly what tapping Sami's face does, through T004's own `focusPerson`.
    const after = focusPerson(selection, 1, sami).selection;
    const tree = render({ ...props, selection: after });

    expect(after.largeColumn).toBe(1);
    expect(selectedTileIndex(tree, 0)).toBe(2);
    expect(selectedTileIndex(tree, 1)).toBe(1);
    // And the large photo is Sami's own third-of-his-own, not his first.
    expect(texts(byTestID(tree, 'same-year-photos-position'))).toContain(`2 of ${sami.length}`);
  });

  it('a tapped tile becomes its owner\'s selected photo, and theirs the large one', () => {
    const onSelectPhoto = jest.fn();
    const props = baseProps({ onSelectPhoto });
    const sami = itemsOf(props, 1);
    const tree = render(props);

    act(() => {
      rowTiles(tree, 1)[1].props.onPress();
    });

    expect(onSelectPhoto).toHaveBeenCalledWith(1, sami[1].key);
    expect(selectMedia(EMPTY_SELECTION, 1, sami[1].key).largeColumn).toBe(1);
  });
});

describe('tapping a face or a name (FR-010)', () => {
  it('reports the tap with that person\'s own photos', () => {
    const onFocusColumn = jest.fn();
    const props = baseProps({ onFocusColumn });
    const tree = render(props);

    press(tree, 'same-year-photos-face-1');

    expect(onFocusColumn).toHaveBeenCalledTimes(1);
    const [column, items] = onFocusColumn.mock.calls[0];
    expect(column).toBe(1);
    expect(items.map((item) => item.id)).toEqual(itemsOf(props, 1).map((item) => item.id));
  });

  it('says why a person with memories but no photos has none', () => {
    const props = baseProps();
    const tree = render(props);

    const row = byTestID(tree, 'same-year-photos-row-2');
    expect(texts(row)).toContain(TIMELINE_SAME_YEAR_NO_PHOTOS_TEXT);
    // The same words `focusPerson` answers with, so the row and the tap cannot disagree.
    expect(focusPerson(EMPTY_SELECTION, 2, []).noPhotosNote)
      .toBe(TIMELINE_SAME_YEAR_NO_PHOTOS_TEXT);
    expect(rowTiles(tree, 2)).toHaveLength(0);
  });

  it('still reports the tap for a person with no photos at all', () => {
    const onFocusColumn = jest.fn();
    const tree = render(baseProps({ onFocusColumn }));

    press(tree, 'same-year-photos-face-2');

    expect(onFocusColumn).toHaveBeenCalledWith(2, []);
  });

  it('says nothing saved for a period a person has nothing in, and no age before a birth', () => {
    const props = baseProps({
      year: 1950,
      byColumn: { 0: { highlights: [], moments: [] }, 1: { highlights: [], moments: [] }, 2: { highlights: [], moments: [] } },
      overviewByColumn: {
        0: ready(NADIA, []), 1: ready(SAMI, []), 2: ready(YUSUF, [yearRow(1950, 1)]),
      },
    });
    const tree = render(props);

    // Nadia (born 1992) and Sami (born 1963) were not born in 1950; Yusuf (1936) was 14.
    const nadiaRow = texts(byTestID(tree, 'same-year-photos-row-0')).join(' | ');
    expect(nadiaRow).toContain('Not born yet');
    expect(nadiaRow).not.toMatch(/age/i);

    expect(texts(byTestID(tree, 'same-year-photos-row-2')).join(' | ')).toContain('age 14');
  });

  it('says nothing saved for the period, naming it', () => {
    const props = baseProps({
      month: 4,
      overviewByColumn: {
        0: ready(NADIA, [yearRow(YEAR, 2)]),
        1: ready(SAMI, [yearRow(YEAR, 1)]),
        2: ready(YUSUF, [yearRow(YEAR, 1)]),
      },
    });
    const tree = render(props);

    expect(texts(byTestID(tree, 'same-year-photos-row-0')).join(' | '))
      .toContain(timelineNothingSavedText(timelineMonthYearHeadingText(4, YEAR)));
  });

  it('keeps "Died in <year>" beside a row that has something but no photos (FR-005, FR-026)', () => {
    const gone = person('p4', 'Yusuf', { birthYear: 1936, deathYear: 2015 });
    const props = baseProps({
      shown: [at(0, gone)],
      byColumn: { 0: { highlights: [], moments: [memory('g1', '2019-05-05', [], 'Remembered')] } },
      overviewByColumn: { 0: ready(gone, [yearRow(YEAR, 1)]) },
      statusByColumn: { 0: SameYearStatus.READY },
    });
    const tree = render(props);

    const words = texts(byTestID(tree, 'same-year-photos-row-0')).join(' | ');
    expect(words).toContain(timelineDiedInYearText(2015));
    expect(words).toContain(TIMELINE_SAME_YEAR_NO_PHOTOS_TEXT);
  });

  // 036 docsync 036-Q1.5: on a row that *has* photos, the approved `died-dated` state
  // (`phone-died-dated.png`) puts "Died in <year>" right after the name, before the thumbnails --
  // never after them.
  it('puts "Died in <year>" right after the name, before the thumbnails, on a row that has photos', () => {
    const gone = person('p4', 'Hana', { birthYear: 1936, deathYear: 2015 });
    const props = baseProps({
      shown: [at(0, gone)],
      byColumn: { 0: { highlights: [], moments: [memory('h1', '2019-05-05', [photo('h1a')], 'A visit')] } },
      overviewByColumn: { 0: ready(gone, [yearRow(YEAR, 1)]) },
      statusByColumn: { 0: SameYearStatus.READY },
    });
    const tree = render(props);

    const row = byTestID(tree, 'same-year-photos-row-0');
    const order = row.findAll(
      (n) => n.props?.testID === 'same-year-photos-died-0' || n.props?.testID === 'same-year-photos-strip-0',
      { deep: false },
    );
    expect(order.map((n) => n.props.testID)).toEqual([
      'same-year-photos-died-0',
      'same-year-photos-strip-0',
    ]);
  });

  it('gives no memory count for a person who is not ready (FR-027)', () => {
    const props = baseProps({
      byColumn: { 0: {}, 1: {}, 2: { highlights: [], moments: [] } },
      statusByColumn: {
        0: SameYearStatus.LOADING, 1: SameYearStatus.FAILED, 2: SameYearStatus.READY,
      },
    });
    const tree = render(props);

    // "0 memories" beside "Loading…" would be drawing a person who is not known as empty.
    expect(texts(byTestID(tree, 'same-year-photos-row-0')).join(' | ')).not.toMatch(/memor/i);
    expect(texts(byTestID(tree, 'same-year-photos-row-1')).join(' | ')).not.toMatch(/memor/i);
    expect(texts(byTestID(tree, 'same-year-photos-row-2')).join(' | ')).toContain('0 memories');
  });

  it('says the loading word and the failure, never an empty row (FR-026, FR-027)', () => {
    const props = baseProps({
      byColumn: { 0: {}, 1: {}, 2: { highlights: [], moments: [] } },
      statusByColumn: {
        0: SameYearStatus.LOADING, 1: SameYearStatus.FAILED, 2: SameYearStatus.READY,
      },
    });
    const tree = render(props);

    expect(texts(byTestID(tree, 'same-year-photos-row-0')))
      .toContain(TIMELINE_SAME_YEAR_LOADING_TEXT);
    expect(texts(byTestID(tree, 'same-year-photos-row-1')))
      .toContain(TIMELINE_SAME_YEAR_LOAD_ERROR_TEXT);
  });
});

describe('whose photo is large at first (FR-010)', () => {
  it('is the reader\'s, and is `firstLargeColumn`\'s own answer', () => {
    const props = baseProps();
    const tree = render(props);

    const media = mediaByColumn({ shown: props.shown, byColumn: props.byColumn, month: null });
    expect(firstLargeColumn(props.shown, media)).toBe(0);
    // 036 docsync 036-Q1.2: the badge names the reader "You · Nadia" when there is a photo to
    // show, as six approved states draw it (`phone-year.png` among them) -- and the face beside
    // it still takes her own recorded name, which is where its initial comes from ("You" would
    // make it a "Y"). The two must not drift into one.
    expect(texts(byTestID(tree, 'same-year-photos-owner'))).toContain('You · Nadia');
    const face = byTestID(tree, 'same-year-photos-owner')
      .findAll((n) => n.type && n.type.displayName === 'Avatar')[0];
    expect(face.props.name).toBe('Nadia');
  });

  it('falls to the first chosen person who has one when the reader has none', () => {
    const props = baseProps({
      byColumn: {
        0: { highlights: [], moments: [memory('n0', '2019-02-02', [], 'Only words')] },
        1: { highlights: [], moments: [memory('s1', '2019-01-13', [photo('s1a')], 'Call')] },
        2: { highlights: [], moments: [] },
      },
    });
    const tree = render(props);

    const media = mediaByColumn({ shown: props.shown, byColumn: props.byColumn, month: null });
    expect(firstLargeColumn(props.shown, media)).toBe(1);
    expect(texts(byTestID(tree, 'same-year-photos-owner'))).toContain('Sami');
  });

  it('falls to the first chosen person when the reader is not chosen at all', () => {
    const props = baseProps({ shown: [at(1, SAMI), at(2, YUSUF)] });
    const tree = render(props);

    const media = mediaByColumn({ shown: props.shown, byColumn: props.byColumn, month: null });
    expect(firstLargeColumn(props.shown, media)).toBe(1);
    expect(texts(byTestID(tree, 'same-year-photos-owner'))).toContain('Sami');
    expect(byTestID(tree, 'same-year-photos-row-0')).toBeUndefined();
  });

  it('keeps the large place for somebody who says there are none, with nobody holding a photo', () => {
    const props = baseProps({
      byColumn: {
        0: { highlights: [], moments: [memory('n0', '2019-02-02', [], 'Only words')] },
        1: { highlights: [], moments: [] },
        2: { highlights: [], moments: [] },
      },
    });
    const tree = render(props);

    const large = byTestID(tree, 'same-year-photos-large');
    expect(texts(byTestID(tree, 'same-year-photos-owner'))).toContain('You');
    expect(texts(large)).toContain(TIMELINE_SAME_YEAR_NO_PHOTOS_TEXT);
    expect(byTestID(tree, 'same-year-photos-position')).toBeUndefined();
    expect(pressable(tree, 'same-year-photos-next')).toBeUndefined();
  });
});

describe('full screen, over one person\'s photos only (FR-011)', () => {
  it('is closed until the large photo is tapped', () => {
    const tree = render(baseProps());

    expect(viewerStub(tree).props.visible).toBe(false);

    press(tree, 'same-year-photos-current');

    expect(viewerStub(tree).props.visible).toBe(true);
  });

  it('never carries another person\'s photo into the viewer', () => {
    const props = baseProps();
    const tree = render({ ...props, selection: { keys: {}, largeColumn: 1 } });

    press(tree, 'same-year-photos-current');

    const viewer = viewerStub(tree);
    const samiIds = itemsOf(props, 1).map((item) => item.id);
    const othersIds = [...itemsOf(props, 0)].map((item) => item.id);
    for (const item of viewer.props.media) {
      expect(samiIds).toContain(item.id);
      expect(othersIds).not.toContain(item.id);
    }
  });

  it('opens on the photo tapped, at its own place among that person\'s photos', () => {
    const props = baseProps();
    const nadia = itemsOf(props, 0);
    const tree = render({ ...props, selection: { keys: { 0: nadia[2].key }, largeColumn: 0 } });

    press(tree, 'same-year-photos-current');

    const viewer = viewerStub(tree);
    expect(viewer.props.mediaType).toBe('photo');
    expect(viewer.props.media.map((item) => item.id)).toEqual(['n1a', 'n1b', 'n2a']);
    expect(viewer.props.initialIndex).toBe(2);
  });

  it('opens a video on its own, playable, and not steppable into the rest of the gallery', () => {
    const props = baseProps();
    const sami = itemsOf(props, 1);
    const samiVideo = sami.find((item) => item.kind === 'video');
    const tree = render({ ...props, selection: { keys: { 1: samiVideo.key }, largeColumn: 1 } });

    press(tree, 'same-year-photos-current');

    const viewer = viewerStub(tree);
    expect(viewer.props.mediaType).toBe('video');
    expect(viewer.props.media.map((item) => item.id)).toEqual(['s1v']);
    expect(viewer.props.initialIndex).toBe(0);
    // T013/FR-032: a lifeline item carries `url`, and the viewer plays `localPath || serverUrl`.
    expect(viewer.props.media[0].serverUrl).toBe('https://cdn/s1v.mp4');
    // Sami's own photo is in the same period, and must not be reachable from the open video.
    expect(viewer.props.media).toHaveLength(1);
  });

  it('captions the photo with whose it is', () => {
    const props = baseProps();
    const tree = render(props);

    press(tree, 'same-year-photos-current');

    const viewer = viewerStub(tree);
    const caption = viewer.props.captionOf(viewer.props.media[0]);
    // 036 T030: the approved `photo` state's own caption, which reads "You · 8 Jan · Amman" --
    // the reader by their label, and no year, which the page it was opened from already said.
    expect(caption).toContain('You');
    expect(caption).not.toContain('Nadia');
    expect(caption).toContain('8 Jan');
    expect(caption).not.toContain('8 Jan 2019');
  });

  it('closing leaves the photo last viewed as the large photo', () => {
    const onSelectPhoto = jest.fn();
    const props = baseProps({ onSelectPhoto });
    const nadia = itemsOf(props, 0);
    const tree = render(props);

    press(tree, 'same-year-photos-current');
    act(() => {
      viewerStub(tree).props.onIndexChange(2);
    });
    act(() => {
      viewerStub(tree).props.onClose();
    });

    expect(viewerStub(tree).props.visible).toBe(false);
    expect(onSelectPhoto).toHaveBeenCalledWith(0, nadia[2].key);
  });

  it('closing without moving changes nothing', () => {
    const onSelectPhoto = jest.fn();
    const tree = render(baseProps({ onSelectPhoto }));

    press(tree, 'same-year-photos-current');
    act(() => {
      viewerStub(tree).props.onClose();
    });

    expect(onSelectPhoto).not.toHaveBeenCalled();
  });

  it('a person with no photos has nothing to open', () => {
    const props = baseProps({
      byColumn: {
        0: { highlights: [], moments: [memory('n0', '2019-02-02', [], 'Only words')] },
        1: { highlights: [], moments: [] },
        2: { highlights: [], moments: [] },
      },
    });
    const tree = render(props);

    expect(pressable(tree, 'same-year-photos-current')).toBeUndefined();
    expect(viewerStub(tree).props.visible).toBe(false);
  });
});

describe('the shown period (FR-008)', () => {
  it('says the whole year when no month is picked', () => {
    const tree = render(baseProps());

    expect(texts(byTestID(tree, 'same-year-photos-period')))
      .toContain(timelineWholeOfYearText(YEAR));
  });

  it('says the month when one is picked', () => {
    const tree = render(baseProps({ month: 6 }));

    expect(texts(byTestID(tree, 'same-year-photos-period')))
      .toContain(timelineMonthYearHeadingText(6, YEAR));
  });

  // 036 T022 (FR-023): "**See whole year** ... MUST restore the whole year." It lives on this
  // line rather than on one of its own because the approved `month` state puts it immediately
  // beside the period it undoes, and that period is this footer's. The move itself is T007's;
  // what is pinned here is that it is drawn exactly when there is something to restore from, and
  // that -- as everywhere else in this feature -- nothing listening means nothing tappable.
  it('offers See whole year beside a picked month, and nowhere else (T022)', () => {
    const onSeeWholeYear = jest.fn();

    const whole = render(baseProps({ month: null, onSeeWholeYear }));
    expect(pressable(whole, 'same-year-see-whole-year')).toBeUndefined();

    const picked = render(baseProps({ month: 6, onSeeWholeYear }));
    const control = pressable(picked, 'same-year-see-whole-year');
    expect(texts(control)).toContain(TIMELINE_SEE_WHOLE_YEAR_TEXT);

    press(picked, 'same-year-see-whole-year');
    expect(onSeeWholeYear).toHaveBeenCalledTimes(1);
  });

  it('draws no dead See whole year when nothing is listening (T022)', () => {
    const tree = render(baseProps({ month: 6 }));

    expect(byTestID(tree, 'same-year-see-whole-year')).toBeUndefined();
    // ...and the period itself is still said, so this is about the control and not about the row.
    expect(texts(byTestID(tree, 'same-year-photos-period')))
      .toContain(timelineMonthYearHeadingText(6, YEAR));
  });

  it('limits every row to the picked month', () => {
    const props = baseProps({ month: 6 });
    const tree = render(props);

    // Nadia's June photo alone -- her January two are out of the period.
    expect(rowTiles(tree, 0)).toHaveLength(1);
    expect(itemsOf(props, 0).map((item) => item.id)).toEqual(['n2a']);
    expect(rowTiles(tree, 1)).toHaveLength(0);

    // The count TEXT beside each row, not just which tiles are shown: `memoryCount` finds the
    // picked month's own group by `entry.key === month`, which only works while
    // `groupByMonthWithSometime` keys months as numbers (FR-014). Nadia has one June memory
    // ('n2', 2019-06-09) and Sami has none -- so this is also the one place a row with visible
    // photos and a "0 memories" line (the FR-027 "drawn as empty" shape) is pinned for a picked
    // month, not just for the whole year.
    expect(texts(byTestID(tree, 'same-year-photos-row-0')).join(' | ')).toContain('1 memory');
    expect(texts(byTestID(tree, 'same-year-photos-row-1')).join(' | ')).toContain('0 memories');
  });
});

describe('a row says whose it is (FR-009, SC-001)', () => {
  it('shows a face, the name, the age that year and the memory count', () => {
    const tree = render(baseProps());

    const row = byTestID(tree, 'same-year-photos-row-1');
    expect(row.findAll((n) => n.type && n.type.displayName === 'Avatar').length)
      .toBeGreaterThan(0);
    const words = texts(row).join(' | ');
    expect(words).toContain('Sami');
    expect(words).toContain(`age ${YEAR - SAMI.birthYear}`);
    expect(words).toContain('1 memory');
  });

  it('shows no age for a person with no birth year at all', () => {
    const noBirthYear = person('p9', 'Rami', { birthYear: 0 });
    const props = baseProps({
      shown: [at(0, noBirthYear)],
      byColumn: { 0: { highlights: [], moments: [memory('r1', '2019-03-03', [photo('r1a')])] } },
      overviewByColumn: { 0: ready(noBirthYear, [yearRow(YEAR, 1)]) },
      statusByColumn: { 0: SameYearStatus.READY },
    });
    const tree = render(props);

    expect(texts(byTestID(tree, 'same-year-photos-row-0')).join(' | ')).not.toMatch(/age/i);
  });

  it('names the owner of the large photo', () => {
    const props = baseProps();
    const tree = render({ ...props, selection: { keys: {}, largeColumn: 1 } });

    const owner = byTestID(tree, 'same-year-photos-owner');
    expect(texts(owner)).toContain('Sami');
    expect(owner.findAll((n) => n.type && n.type.displayName === 'Avatar').length)
      .toBeGreaterThan(0);
  });

  it('says the memory\'s own title and date under the large photo', () => {
    const tree = render(baseProps());

    const words = texts(byTestID(tree, 'same-year-photos-caption')).join(' | ');
    expect(words).toContain('New Year breakfast');
    // 036 T030: "New Year breakfast · 8 Jan", as the approved `year` state draws it. The year is
    // already the largest thing on the page (the header) and is in the footer besides, so the
    // caption does not repeat it. A date of a *different* year would still carry one -- see
    // `captionDateText`'s own tests.
    expect(words).toContain('8 Jan');
    expect(words).not.toContain('2019');
  });
});

describe('nothing listening, and nothing to draw', () => {
  it('does not throw with no handlers at all', () => {
    const tree = render(baseProps());

    expect(() => {
      press(tree, 'same-year-photos-next');
      press(tree, 'same-year-photos-previous');
      press(tree, 'same-year-photos-face-0');
      act(() => {
        rowTiles(tree, 0)[0].props.onPress();
      });
    }).not.toThrow();
  });

  it('draws nobody\'s row and no large photo when nobody is shown', () => {
    const tree = render(baseProps({ shown: [] }));

    expect(byTestID(tree, 'same-year-photos-row-0')).toBeUndefined();
    expect(pressable(tree, 'same-year-photos-current')).toBeUndefined();
    expect(texts(byTestID(tree, 'same-year-photos-period')))
      .toContain(timelineWholeOfYearText(YEAR));
  });

  it('keys every tile by the model\'s own media key', () => {
    const props = baseProps();
    const nadia = itemsOf(props, 0);

    expect(nadia.map((item) => item.key))
      .toEqual(nadia.map((item) => sameYearMediaKey(item)));
  });
});

// ---------------------------------------------------------------------------------------------
// 041 T003: the row's age segment, the large photo's label and the full-screen caption are now
// the caller's own words, Same year's own default unchanged. The capability this task adds is
// a caller handing over *different* words per person -- Same age's own case, once it exists --
// so each case below gives two columns two different overrides rather than one shared one.
// ---------------------------------------------------------------------------------------------

describe("041 T003: a caller's own age segment for a row (rowAgeTextByColumn)", () => {
  it('overrides one column\'s age segment and leaves another column\'s default alone', () => {
    const tree = render(baseProps({
      rowAgeTextByColumn: { 0: '30 · 2022', 1: '56 · 1993' },
    }));

    const nadiaRow = texts(byTestID(tree, 'same-year-photos-row-0')).join(' | ');
    const samiRow = texts(byTestID(tree, 'same-year-photos-row-1')).join(' | ');
    const yusufRow = texts(byTestID(tree, 'same-year-photos-row-2')).join(' | ');

    expect(nadiaRow).toContain('30 · 2022');
    expect(samiRow).toContain('56 · 1993');
    // Yusuf's column is not in the map at all, so he keeps the file's own "age N" rule.
    expect(yusufRow).toMatch(/age \d+/);
    expect(yusufRow).not.toMatch(/\d{4}/);
  });

  it('keeps today\'s default for every row when nothing is given at all', () => {
    const tree = render(baseProps());

    expect(texts(byTestID(tree, 'same-year-photos-row-1')).join(' | '))
      .toContain(`age ${YEAR - SAMI.birthYear}`);
  });

  it('honours a deliberate override to an empty string, as FR-005\'s "—" will need', () => {
    const tree = render(baseProps({ rowAgeTextByColumn: { 1: '' } }));

    const samiRow = texts(byTestID(tree, 'same-year-photos-row-1')).join(' | ');
    expect(samiRow).not.toMatch(/age/i);
    // The memory count is not part of the override and still shows -- it is not a year display.
    expect(samiRow).toContain('1 memory');
  });
});

describe("041 T003: a caller's own owner-badge text for the large photo (ownerLabelByColumn)", () => {
  it('overrides the large photo\'s own owner label, per column', () => {
    const tree = render({
      ...baseProps(),
      selection: { keys: {}, largeColumn: 1 },
      ownerLabelByColumn: { 0: 'You · 30 · 2022', 1: 'Sami · 56 · 1993' },
    });

    expect(texts(byTestID(tree, 'same-year-photos-owner'))).toContain('Sami · 56 · 1993');
  });

  it('keeps today\'s "You · Nadia" rule when nothing is given', () => {
    const tree = render(baseProps());

    expect(texts(byTestID(tree, 'same-year-photos-owner')).join(' | ')).toContain('Nadia');
  });
});

describe('041 T003: a caller\'s own full-screen caption (captionOf)', () => {
  it('replaces this file\'s own caption builder outright when given', () => {
    const captionOf = jest.fn(() => 'You at 30 · 8 Jan 2022');
    const tree = render(baseProps({ captionOf }));

    press(tree, 'same-year-photos-current');
    const viewer = viewerStub(tree);

    expect(viewer.props.captionOf(viewer.props.media[0])).toBe('You at 30 · 8 Jan 2022');
    expect(captionOf).toHaveBeenCalled();
  });

  it('keeps this file\'s own caption when nothing is given, unchanged from before', () => {
    const tree = render(baseProps());

    press(tree, 'same-year-photos-current');
    const viewer = viewerStub(tree);
    const caption = viewer.props.captionOf(viewer.props.media[0]);

    expect(caption).toContain('You');
    expect(caption).toContain('8 Jan');
    expect(caption).not.toContain('8 Jan 2019');
  });
});

// ---------------------------------------------------------------------------------------------
// 036 T027 (FR-017, User Story 6 Scenario 4): one person shown alone.
//
// The whole of what is pinned here is the difference between the two readings of `only` that
// `useSameYearPlace.js` states: the list, the photos and the map collapse to the one person, and
// **the photo rows do not** -- "the other rows MUST be dimmed", and a dimmed row is a drawn row
// that still carries that person's own photos. It is asserted as a property over every column in
// turn, because the bug it replaces (rows collapsed to one) is invisible in an example that
// happens to name the surviving column.
// ---------------------------------------------------------------------------------------------

/** The three people as `chosenColumns` hands them out -- every chosen person, in column order,
 * whoever is being shown alone. */
const everyoneChosen = () => [at(0, NADIA), at(1, SAMI), at(2, YUSUF)];

/** What `shownColumns` collapses to while one person is shown alone: that person, alone. */
const aloneShown = (only) => [everyoneChosen()[only]];

const rowOpacity = (tree, column) => {
  const row = byTestID(tree, `same-year-photos-row-${column}`);
  const flat = StyleSheet.flatten(row?.props?.style) || {};
  return flat.opacity === undefined ? 1 : flat.opacity;
};

const dimmedColumns = (tree) => [0, 1, 2].filter((column) => rowOpacity(tree, column) < 1);

const onePersonProps = (only, overrides) => baseProps({
  // Exactly what `SameYear.js` hands down: `shown` already has `only` applied, `chosen` has not.
  shown: aloneShown(only),
  chosen: everyoneChosen(),
  only,
  ...overrides,
});

describe('036 T027 (FR-017): the other chosen rows are dimmed, never removed', () => {
  it('draws a row for every chosen person whoever is shown alone, dimming exactly the others', () => {
    for (const only of [0, 1, 2]) {
      const tree = render(onePersonProps(only));

      for (const column of [0, 1, 2]) {
        expect(byTestID(tree, `same-year-photos-row-${column}`)).toBeDefined();
      }
      expect(dimmedColumns(tree)).toEqual([0, 1, 2].filter((column) => column !== only));
      expect(rowOpacity(tree, only)).toBe(1);
    }
  });

  it('leaves a dimmed row its own photos, its own name and its own count', () => {
    const props = onePersonProps(1);
    const tree = render(props);

    // Nadia's row is dimmed and still carries every one of her photos, in her own order.
    expect(rowTiles(tree, 0)).toHaveLength(itemsOf(props, 0).length);
    expect(rowTiles(tree, 0).length).toBeGreaterThan(0);
    const words = texts(byTestID(tree, 'same-year-photos-row-0')).join(' | ');
    // 036 T030: the reader's own row says "You", the approved `year` state's own row label.
    expect(words).toContain('You');
    expect(words).toContain('2 memories');
  });

  it('says which row is the one shown alone, for a reader who cannot see the dimming', () => {
    const tree = render(onePersonProps(2));

    expect(pressable(tree, 'same-year-photos-face-2').props.accessibilityState)
      .toEqual({ selected: true });
    expect(pressable(tree, 'same-year-photos-face-0').props.accessibilityState)
      .toEqual({ selected: false });
    // ...and nothing is announced as selected while nobody is shown alone.
    const everyone = render(baseProps({ chosen: everyoneChosen(), only: null }));
    expect(pressable(everyone, 'same-year-photos-face-0').props.accessibilityState)
      .toBeUndefined();
  });

  it('dims nobody while nobody is shown alone', () => {
    const tree = render(baseProps({ chosen: everyoneChosen(), only: null }));

    expect(dimmedColumns(tree)).toEqual([]);
  });

  it('draws the rows it is given when no chosen list is passed at all', () => {
    // The prop is optional, so a caller that knows nothing of `only` (and every test above) still
    // gets a row per shown person.
    const tree = render(baseProps({ shown: [at(0, NADIA), at(1, SAMI)] }));

    expect(byTestID(tree, 'same-year-photos-row-0')).toBeDefined();
    expect(byTestID(tree, 'same-year-photos-row-1')).toBeDefined();
    expect(byTestID(tree, 'same-year-photos-row-2')).toBeUndefined();
  });

  it('keeps the large photo the shown person\'s, not a dimmed person\'s held one', () => {
    // FR-017's "the photos limited to that person": Nadia was the large one, and Sami is now the
    // one shown alone, so the large photo is his -- dimmed rows are drawn, never made large.
    const tree = render(onePersonProps(1, {
      selection: { keys: {}, largeColumn: 0 },
    }));

    expect(texts(byTestID(tree, 'same-year-photos-owner'))).toContain('Sami');
  });

  it('is the held large person again once everyone chosen is back', () => {
    const tree = render(baseProps({
      chosen: everyoneChosen(),
      only: null,
      selection: { keys: {}, largeColumn: 0 },
    }));

    // 036 docsync 036-Q1.2: `baseProps()`'s reader has a photo, so the badge reads "You · Nadia".
    expect(texts(byTestID(tree, 'same-year-photos-owner'))).toContain('You · Nadia');
  });
});

describe('036 T027: a dimmed row is still live -- tapping one moves who is shown alone', () => {
  it('reports the tapped face as the person to show alone, and focuses them', () => {
    const onShowOnlyPerson = jest.fn();
    const onFocusColumn = jest.fn();
    const tree = render(onePersonProps(1, { onShowOnlyPerson, onFocusColumn }));

    press(tree, 'same-year-photos-face-2');

    expect(onShowOnlyPerson).toHaveBeenCalledWith(2);
    expect(onFocusColumn).toHaveBeenCalledWith(2, []);
  });

  it('reports a tapped tile of a dimmed row the same way', () => {
    const onShowOnlyPerson = jest.fn();
    const onSelectPhoto = jest.fn();
    const props = onePersonProps(1, { onShowOnlyPerson, onSelectPhoto });
    const tree = render(props);

    act(() => {
      rowTiles(tree, 0)[1].props.onPress();
    });

    expect(onShowOnlyPerson).toHaveBeenCalledWith(0);
    expect(onSelectPhoto).toHaveBeenCalledWith(0, itemsOf(props, 0)[1].key);
  });

  it('moves nobody when the undimmed row is the one tapped', () => {
    const onShowOnlyPerson = jest.fn();
    const tree = render(onePersonProps(1, { onShowOnlyPerson }));

    press(tree, 'same-year-photos-face-1');

    expect(onShowOnlyPerson).not.toHaveBeenCalled();
  });

  it('moves nobody while nobody is shown alone', () => {
    const onShowOnlyPerson = jest.fn();
    const tree = render(baseProps({ chosen: everyoneChosen(), only: null, onShowOnlyPerson }));

    press(tree, 'same-year-photos-face-2');

    expect(onShowOnlyPerson).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------------------------
// 036 T029 (FR-012, US5-4): **Photos | Map**, and the map in the large photo's place.
//
// The map itself -- its faces, its place names, its taps, its circle round a rough place -- is
// `SameYearMap.test.js`'s. What is pinned here is only what this component decides: whether the
// choice is offered at all, which half of it is drawn, and **which set of people the map is
// given**. That last one is the whole of FR-017's "the map limited to that person": the rows are
// drawn from the uncollapsed `chosen`, and handing the map that same list would put a dimmed
// person's places on it.
// ---------------------------------------------------------------------------------------------

const LISBON = { name: 'Lisbon', lat: 38.7223, lng: -9.1393, isApproximate: false };
const PORTO = { name: 'Porto', lat: 41.1579, lng: -8.6291, isApproximate: false };

/** `threePeople()` with a place on one of Nadia's photos and one of Sami's -- the fixtures above
 * carry no location at all, which is exactly US5-4's "no place for the shown period". Both are
 * January memories, so a month picked elsewhere has none. */
function withPlaces() {
  const props = threePeople();
  props.byColumn[0].moments[0].media[0].location = LISBON;
  props.byColumn[1].moments[0].media[0].location = PORTO;
  return props;
}

const mapMarkers = (tree) =>
  tree.root.findAll(
    (n) => typeof n.props?.testID === 'string'
      && n.props.testID.startsWith('same-year-map-marker-'),
    { deep: false },
  );

/** `mapPlaces`' own answer for a fixture, through `mediaByColumn` -- the very entries the
 * component's own map is built from, never a second list written out here. */
const placesOf = (props, shown) => {
  const people = shown || props.shown;
  return mapPlaces({
    shown: people,
    media: mediaByColumn({
      shown: props.chosen || people,
      byColumn: props.byColumn,
      month: props.month ?? null,
    }),
  });
};

describe('036 T029: the Photos | Map choice (FR-012)', () => {
  it('offers no map at all when the shown period has no place -- US5-4', () => {
    const tree = render(baseProps());

    expect(byTestID(tree, 'same-year-photos-tab-map')).toBeUndefined();
    expect(byTestID(tree, 'same-year-photos-tab-photos')).toBeUndefined();
    expect(byTestID(tree, 'same-year-map')).toBeUndefined();
  });

  it('offers both, with Photos chosen, as soon as there is a place', () => {
    const tree = render(baseProps(withPlaces()));

    // De-duplicated: `texts` reads both the composite `Text` and the host element it renders to,
    // which is the same word twice -- see its own comment.
    expect([...new Set(texts(byTestID(tree, 'same-year-photos-tabs')))]).toEqual([
      TIMELINE_PHOTOS_TAB_TEXT,
      TIMELINE_MAP_TAB_TEXT,
    ]);
    expect(pressable(tree, 'same-year-photos-tab-photos').props.accessibilityState)
      .toEqual({ selected: true });
    expect(pressable(tree, 'same-year-photos-tab-map').props.accessibilityState)
      .toEqual({ selected: false });
    expect(byTestID(tree, 'same-year-photos-large')).toBeDefined();
    expect(byTestID(tree, 'same-year-map')).toBeUndefined();
  });

  it("puts the map in the large photo's own place, and takes its room", () => {
    const tree = render(baseProps(withPlaces()));

    press(tree, 'same-year-photos-tab-map');

    expect(byTestID(tree, 'same-year-map')).toBeDefined();
    expect(byTestID(tree, 'same-year-photos-large')).toBeUndefined();
    expect(JSON.stringify(byTestID(tree, 'same-year-map').props.style))
      .toContain(String(sameYearLargeHeight(undefined, false)));
  });

  it('shrinks with the photo area while a memory is open (FR-019)', () => {
    const tree = render(baseProps({ ...withPlaces(), memoryOpen: true }));

    press(tree, 'same-year-photos-tab-map');

    expect(JSON.stringify(byTestID(tree, 'same-year-map').props.style))
      .toContain(String(sameYearLargeHeight(undefined, true)));
  });

  it('gives the photos back when Photos is chosen again', () => {
    const tree = render(baseProps(withPlaces()));

    press(tree, 'same-year-photos-tab-map');
    press(tree, 'same-year-photos-tab-photos');

    expect(byTestID(tree, 'same-year-photos-large')).toBeDefined();
    expect(byTestID(tree, 'same-year-map')).toBeUndefined();
  });

  it("draws one marker per place among the shown people's photos", () => {
    const props = baseProps(withPlaces());
    const tree = render(props);

    press(tree, 'same-year-photos-tab-map');

    expect(mapMarkers(tree).map((node) => node.props.testID)).toEqual(
      placesOf(props).map((place) => `same-year-map-marker-${place.key}`),
    );
  });

  it("makes a tapped face's own photo the shown one, as a tapped tile does", () => {
    const onSelectPhoto = jest.fn();
    const props = baseProps({ ...withPlaces(), onSelectPhoto });
    const tree = render(props);

    press(tree, 'same-year-photos-tab-map');
    const places = placesOf(props);
    const sami = places.findIndex((place) => place.column === 1);

    act(() => {
      mapMarkers(tree)[sami].props.onPress();
    });

    expect(onSelectPhoto).toHaveBeenCalledWith(1, places[sami].mediaKey);
  });

  it("marks the shown photo's own place", () => {
    const props = baseProps(withPlaces());
    const tree = render(props);

    press(tree, 'same-year-photos-tab-map');

    // The large photo is the reader's own first one (`firstLargeColumn`), which is at Lisbon.
    expect(placesOf(props).find((place) => place.name === 'Lisbon').column).toBe(0);
    expect(
      tree.root.findAll((n) => n.props?.testID === 'same-year-map-face-current', { deep: false }),
    ).toHaveLength(1);
  });

  // The cross-task rule this task could most easily have got backwards. The rows are drawn from
  // `chosen`; the map must be given `shown`.
  it("limits the map to the one person shown alone, never a dimmed row's places (FR-017)", () => {
    // Only the *memories* of `withPlaces`, so `onePersonProps`' own collapsed `shown` stands --
    // which is the whole point of the test.
    const tree = render(onePersonProps(1, { byColumn: withPlaces().byColumn }));

    press(tree, 'same-year-photos-tab-map');

    // Nadia (column 0) is a dimmed *row* with a place of her own, and her row is drawn...
    expect(rowTiles(tree, 0).length).toBeGreaterThan(0);
    // ...and her place is not on the map.
    expect(mapMarkers(tree).map((node) => node.props.testID))
      .toEqual([`same-year-map-marker-1::${PORTO.lat},${PORTO.lng}`]);
  });

  it('offers no map when the one person shown alone has no place of their own', () => {
    // Nadia has Lisbon; Yusuf (column 2) has nothing at all. The rows still draw Nadia's photos,
    // so an offer read off the rows rather than off the shown set would wrongly appear here.
    const tree = render(onePersonProps(2, { byColumn: withPlaces().byColumn }));

    expect(byTestID(tree, 'same-year-photos-tab-map')).toBeUndefined();
  });

  it('falls back to the photos when the places go away under an open map', () => {
    // A picked month with no place in it: the choice disappears, and the map must not be left
    // drawn with nothing to choose it back with.
    const props = baseProps(withPlaces());
    const tree = render(props);
    press(tree, 'same-year-photos-tab-map');
    expect(byTestID(tree, 'same-year-map')).toBeDefined();

    act(() => {
      tree.update(<SameYearPhotos {...props} month={4} />);
    });

    expect(byTestID(tree, 'same-year-map')).toBeUndefined();
    expect(byTestID(tree, 'same-year-photos-large')).toBeDefined();
    expect(byTestID(tree, 'same-year-photos-tab-map')).toBeUndefined();
  });

  it('offers the map for a picked month that does have a place', () => {
    const props = baseProps(withPlaces());
    const tree = render(props);

    act(() => {
      tree.update(<SameYearPhotos {...props} month={1} />);
    });

    expect(byTestID(tree, 'same-year-photos-tab-map')).toBeDefined();
  });

  it('keeps the period and See whole year beside the choice', () => {
    const tree = render(baseProps({ ...withPlaces(), month: 1, onSeeWholeYear: () => {} }));

    expect(byTestID(tree, 'same-year-photos-period')).toBeDefined();
    expect(byTestID(tree, 'same-year-see-whole-year')).toBeDefined();
    expect(byTestID(tree, 'same-year-photos-tabs')).toBeDefined();
  });
});

/**
 * 094 T018 (FR-017, FR-019): with a variant `MediaTabs`, the Photos / Map switch is that part
 * (same tabs, active id, handler), still only where there is a map; none means today's switch.
 */
let mockVariant = null;
jest.mock('../../TimelineVariant', () => ({ useTimelineVariant: () => mockVariant }));

describe('094 T018: variant MediaTabs', () => {
  const Stub = jest.fn(() => null);
  const last = () => Stub.mock.calls[Stub.mock.calls.length - 1][0];
  beforeEach(() => { Stub.mockClear(); mockVariant = { MediaTabs: Stub }; });
  afterEach(() => { mockVariant = null; });

  it('draws the variant part instead of today\'s two buttons, Photos active', () => {
    const tree = render(baseProps(withPlaces()));
    expect(byTestID(tree, 'same-year-photos-tab-map')).toBeUndefined();
    expect(byTestID(tree, 'same-year-photos-tab-photos')).toBeUndefined();
    expect(last().tabs).toEqual([
      { id: 'photos', label: TIMELINE_PHOTOS_TAB_TEXT },
      { id: 'map', label: TIMELINE_MAP_TAB_TEXT },
    ]);
    expect(last().activeId).toBe('photos');
  });

  it('puts the map in the large photo\'s place through the handler, and back', () => {
    const tree = render(baseProps(withPlaces()));
    act(() => { last().onChange('map'); });
    expect(byTestID(tree, 'same-year-map')).toBeDefined();
    expect(byTestID(tree, 'same-year-photos-large')).toBeUndefined();
    expect(last().activeId).toBe('map');
    act(() => { last().onChange('photos'); });
    expect(byTestID(tree, 'same-year-photos-large')).toBeDefined();
  });

  it('offers nothing when there is no place, even with the part', () => {
    render(baseProps());
    expect(Stub).not.toHaveBeenCalled();
  });

  it('keeps today\'s buttons when the variant has no MediaTabs', () => {
    mockVariant = {};
    const tree = render(baseProps(withPlaces()));
    expect(byTestID(tree, 'same-year-photos-tab-map')).toBeDefined();
  });
});
