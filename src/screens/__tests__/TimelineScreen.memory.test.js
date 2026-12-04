/**
 * 033 T012 -- row-tap focus (FR-008) wired across `TimelineScreen.js`, `YearMedia.js` and
 * `HighlightList.js`: tapping a memory or trip row in the highlights list focuses the photo
 * area above on that row's own photos, marks the tapped row, and "All of <year>" returns to the
 * default highlight-order gallery -- all without the highlights list below reordering or losing
 * any row.
 *
 * Mocking follows `TimelineScreen.years.test.js`: `LifelineApi` is mocked so this file controls
 * what the year page shows, and `DerivativeImage`/`VideoThumbnail` are stood in for the same way
 * `YearMedia.test.js`/`HighlightList.test.js` already do it in this repo.
 */

jest.mock('../../api/LifelineApi', () => ({
  getLifeline: jest.fn(),
  getLifelineYear: jest.fn(),
}));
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
import { Text, TouchableOpacity } from 'react-native';
import { getLifeline, getLifelineYear } from '../../api/LifelineApi';
import TimelineScreen from '../TimelineScreen';

function texts(tree) {
  return tree.root.findAllByType(Text).map((node) => {
    const children = Array.isArray(node.props.children) ? node.props.children.flat(3) : [node.props.children];
    return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
  });
}

const flush = () => act(async () => {
  await Promise.resolve();
  await Promise.resolve();
});

async function mount(props) {
  let tree;
  await act(async () => {
    tree = create(<TimelineScreen navigation={{ navigate: jest.fn() }} {...props} />);
  });
  await flush();
  return tree;
}

function tapYearRow(tree, year) {
  act(() => {
    tree.root.findByProps({ testID: `year-row-${year}` }).props.onPress();
  });
}

async function openYear(tree, year = 2019) {
  tapYearRow(tree, year);
  await flush();
}

/** Every gallery item's own id currently shown by `YearMedia`'s strip, in order -- the same
 * `findAllByType(TouchableOpacity)` pattern `YearMedia.test.js` already uses for strip items,
 * since a plain testID predicate also matches the same testID forwarded onto the underlying
 * host node, double-counting each item. */
function galleryIds(tree) {
  const items = tree.root.findAllByType(TouchableOpacity).filter(
    (node) => typeof node.props.testID === 'string' && node.props.testID.startsWith('year-media-strip-item-'),
  );
  return items.map((item) => {
    const tile = item.findAll((n) => n.type === 'DerivativeImage' || n.type === 'VideoThumbnail')[0];
    return tile ? tile.props.media.id : null;
  });
}

const OVERVIEW = {
  person: { personId: 'p1', isSelf: true, name: 'Maria', birthYear: 1985 },
  years: [{ year: 2019, momentCount: 7, isBirthYear: false, previewMedia: [] }],
  lineage: [{ personId: 'p1', isSelf: true, name: 'Maria', avatar: null }],
};

const HIGHLIGHTS_YEAR = {
  highlights: [
    {
      kind: 'moment',
      event: null,
      tripMembers: null,
      moment: {
        entryId: 'm1',
        date: '2019-01-03',
        text: 'Grandma told me how she met Grandpa',
        media: [{ id: 'mp1', url: 'https://cdn/mp1.jpg', kind: 'photo' }],
      },
      reason: { kind: 'story' },
    },
    {
      kind: 'event',
      moment: null,
      event: { type: 'trip', date: '2019-09-09', precision: 'day', title: 'Lisbon' },
      tripMembers: [
        { entryId: 't1', date: '2019-09-10', media: [{ id: 'tp1', url: 'https://cdn/tp1.jpg', kind: 'photo' }] },
      ],
      reason: { kind: 'life_event', lifeEventType: 'trip', tripTitle: 'Lisbon', dismissKey: 'trip:2019-09-09' },
    },
  ],
  moreCount: 0,
  caption: { text: 'Married · Moved to Amman', source: 'auto' },
  gateway: [],
};

beforeEach(() => {
  getLifeline.mockReset();
  getLifelineYear.mockReset();
  getLifeline.mockResolvedValue(OVERVIEW);
  getLifelineYear.mockResolvedValue(HIGHLIGHTS_YEAR);
});

describe('FR-008: by default the photo area holds the year\'s highlight photos', () => {
  it('shows every highlight\'s own photos, in highlight order, and no "All of year" control', async () => {
    const tree = await mount();
    await openYear(tree);

    expect(galleryIds(tree)).toEqual(['mp1', 'tp1']);
    expect(tree.root.findAllByProps({ testID: 'year-media-all-of-year' })).toHaveLength(0);
  });
});

describe('FR-008: tapping a memory row focuses the photo area on it', () => {
  it('shows only that memory\'s own photos, and marks the row -- not the trip row', async () => {
    const tree = await mount();
    await openYear(tree);

    const momentRow = tree.root.findByProps({ testID: 'moment-row' });
    expect(momentRow.props.accessibilityState?.selected).toBeFalsy();

    await act(async () => { momentRow.props.onPress(); });

    expect(galleryIds(tree)).toEqual(['mp1']);
    const momentRowAfter = tree.root.findByProps({ testID: 'moment-row' });
    const tripRowAfter = tree.root.findByProps({ testID: 'trip-row' });
    expect(momentRowAfter.props.accessibilityState?.selected).toBe(true);
    expect(tripRowAfter.props.accessibilityState?.selected).toBeFalsy();
  });
});

describe('FR-008: tapping a trip row focuses the photo area on it', () => {
  it('shows only that trip\'s own photos, and marks the row -- not the memory row', async () => {
    const tree = await mount();
    await openYear(tree);

    const tripRow = tree.root.findByProps({ testID: 'trip-row' });
    await act(async () => { tripRow.props.onPress(); });

    expect(galleryIds(tree)).toEqual(['tp1']);
    const momentRowAfter = tree.root.findByProps({ testID: 'moment-row' });
    const tripRowAfter = tree.root.findByProps({ testID: 'trip-row' });
    expect(tripRowAfter.props.accessibilityState?.selected).toBe(true);
    expect(momentRowAfter.props.accessibilityState?.selected).toBeFalsy();
  });
});

describe('FR-008: "All of <year>" returns to the default highlight-order gallery', () => {
  it('clears the focus and the control itself disappears again', async () => {
    const tree = await mount();
    await openYear(tree);

    const tripRow = tree.root.findByProps({ testID: 'trip-row' });
    await act(async () => { tripRow.props.onPress(); });
    expect(galleryIds(tree)).toEqual(['tp1']);

    const allOfYear = tree.root.findByProps({ testID: 'year-media-all-of-year' });
    expect(allOfYear.props.accessibilityLabel).toBe('← All of 2019');

    await act(async () => { allOfYear.props.onPress(); });

    expect(galleryIds(tree)).toEqual(['mp1', 'tp1']);
    expect(tree.root.findAllByProps({ testID: 'year-media-all-of-year' })).toHaveLength(0);
    const tripRowAfter = tree.root.findByProps({ testID: 'trip-row' });
    expect(tripRowAfter.props.accessibilityState?.selected).toBeFalsy();
  });
});

describe('FR-008: the highlights list below never scrolls or reorders on a tap', () => {
  it('keeps the same rows in the same order before and after focusing one of them', async () => {
    const tree = await mount();
    await openYear(tree);

    const rowTextOf = () => texts(tree).filter(
      (t) => t.includes('Grandma told me how she met Grandpa') || t.includes('Trip to Lisbon'),
    );
    const before = rowTextOf();

    const momentRow = tree.root.findByProps({ testID: 'moment-row' });
    await act(async () => { momentRow.props.onPress(); });

    expect(rowTextOf()).toEqual(before);
    expect(tree.root.findAllByProps({ testID: 'highlight-list' }).length).toBeGreaterThan(0);
    expect(tree.root.findAllByType(TouchableOpacity).filter((n) => n.props.testID === 'moment-row')).toHaveLength(1);
    expect(tree.root.findAllByType(TouchableOpacity).filter((n) => n.props.testID === 'trip-row')).toHaveLength(1);
  });
});
