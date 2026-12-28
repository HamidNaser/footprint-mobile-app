/**
 * 090 T008 (FR-013, FR-022; edge cases "Nothing imported", "Refresh error"): the shared To write
 * list's additions for the Journal: pull to refresh, and an optional "Import photos" action.
 */
jest.mock('../../../../theme/LookProvider', () => ({
  useLook: () => ({ look: 'white', palette: require('../../../../theme/palettes').palettes.white }),
}));
jest.mock('../../../../hooks/useCoverColour', () => ({ useCoverColour: () => '#0066ad' }));
jest.mock('../../../../api/StoryBacklogApi', () => ({ unskipStory: jest.fn(), getStoryBacklog: jest.fn() }));
jest.mock('../../../../services/openMemoryToWrite', () => ({ openMemoryToWrite: jest.fn() }));
jest.mock('../../../../components/media/DerivativeImage', () => () => null);

import React from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { ToWriteList, NOTHING_IMPORTED } from '../ToWriteList';
import { REFRESH_FAILED } from '../useStoryBacklog';

global.IS_REACT_ACT_ENVIRONMENT = true;

const one = {
  entryId: 'e1', date: '2026-11-28', datePrecision: 'day', photoCount: 1, placeName: 'Lenexa',
  thumbnailUrls: ['https://cdn.test/e1.jpg'], countryCode: 'US', country: 'United States', region: 'Kansas', city: 'Lenexa',
};
const withData = { count: 1, skippedCount: 0, latestImportId: 'imp-1', places: [{ placeId: 'p1', placeName: 'Lenexa', memories: [one] }], skipped: [], pictures: [] };
const neverImported = { count: 0, skippedCount: 0, latestImportId: null, places: [], skipped: [], pictures: [] };

const makeBacklog = (overrides = {}) => ({
  status: 'ready', data: withData, count: 1, notice: null, retry: jest.fn(), reload: jest.fn(async () => undefined), ...overrides,
});

let tree;
async function draw(props) {
  await act(async () => {
    tree = renderer.create(<ToWriteList navigation={{ navigate: jest.fn() }} returnTo="Journal" {...props} />);
  });
  return tree.root;
}
afterEach(() => { if (tree) act(() => tree.unmount()); tree = null; });

const importButton = (root) => root.findAll((n) => n.props.testID === 'frame-pill' && n.props.accessibilityRole === 'button'
  && n.findAllByType(Text).some((t) => [].concat(t.props.children).join('') === 'Import photos'));
const texts = (root) => root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));

describe('pull to refresh (FR-013)', () => {
  it('the scroller has a RefreshControl that calls backlog.reload()', async () => {
    const backlog = makeBacklog();
    const root = await draw({ backlog });
    const control = root.findByType(ScrollView).props.refreshControl;
    expect(control.type).toBe(RefreshControl);
    await act(async () => { await control.props.onRefresh(); });
    expect(backlog.reload).toHaveBeenCalledTimes(1);
  });

  it('shows the spinner while refreshing and stops after, even when the read fails', async () => {
    const backlog = makeBacklog({ reload: jest.fn(async () => { throw new Error('offline'); }) });
    const root = await draw({ backlog });
    await act(async () => { await root.findByType(ScrollView).props.refreshControl.props.onRefresh(); });
    expect(root.findByType(ScrollView).props.refreshControl.props.refreshing).toBe(false);
  });

  it('a failed refresh keeps the list and shows the refresh message', async () => {
    const root = await draw({ backlog: makeBacklog({ notice: REFRESH_FAILED }) });
    expect(REFRESH_FAILED).toBe('Couldn’t refresh the list. What you see may be out of date.');
    expect(texts(root)).toContain('Couldn’t refresh the list. What you see may be out of date.');
    expect(texts(root)).toContain('Tap a memory to write its story.');
  });
});

describe('Import photos (edge case: nothing imported)', () => {
  it('shows Import photos under the never-imported line, with a touch area of 44 or more', async () => {
    const onImport = jest.fn();
    const root = await draw({ backlog: makeBacklog({ data: neverImported, count: 0 }), onImport });
    expect(texts(root)).toContain(NOTHING_IMPORTED);
    const buttons = importButton(root);
    expect(buttons.length).toBeGreaterThan(0);
    const p = buttons[0].props;
    const flat = StyleSheet.flatten(p.style) || {};
    const slop = p.hitSlop || {};
    expect((flat.minHeight || 0) + (slop.top || 0) + (slop.bottom || 0)).toBeGreaterThanOrEqual(44);
    expect((flat.minWidth || 0) + (slop.left || 0) + (slop.right || 0)).toBeGreaterThanOrEqual(44);
    await act(async () => { p.onPress(); });
    expect(onImport).toHaveBeenCalledTimes(1);
  });

  it('without onImport nothing new shows', async () => {
    const root = await draw({ backlog: makeBacklog({ data: neverImported, count: 0 }) });
    expect(texts(root)).toContain(NOTHING_IMPORTED);
    expect(importButton(root)).toHaveLength(0);
    expect(texts(root)).not.toContain('Import photos');
  });

  it('with onImport, Import photos is not drawn when something was imported', async () => {
    const root = await draw({ backlog: makeBacklog(), onImport: jest.fn() });
    expect(importButton(root)).toHaveLength(0);
  });
});

describe('look values the Journal spec states and 086 leaves open (090 FR-020, FR-021)', () => {
  it('the hint line sits 8px above the list (FR-020)', async () => {
    const root = await draw({ backlog: makeBacklog() });
    expect(StyleSheet.flatten(root.findByProps({ testID: 'to-write-intro' }).props.style).marginBottom).toBe(8);
  });

  it('a memory thumbnail is 44×40 with about 9px corners (FR-021)', async () => {
    const root = await draw({ backlog: makeBacklog() });
    const thumb = StyleSheet.flatten(root.findByProps({ testID: 'to-write-thumb-e1' }).props.style);
    expect(thumb).toEqual(expect.objectContaining({ width: 44, height: 40, borderRadius: 9 }));
  });
});
