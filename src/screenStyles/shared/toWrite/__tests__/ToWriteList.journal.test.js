/**
 * 090 T008 (FR-013, FR-022; edge cases "Nothing imported", "Refresh error"): the shared To write
 * list's additions for the Journal: pull to refresh, and an optional "Import photos" action.
 */
jest.mock('../../../../theme/LookProvider', () => ({
  useLook: () => ({ look: 'white', palette: require('../../../../theme/palettes').palettes.white }),
}));
jest.mock('../../../../api/StoryBacklogApi', () => ({ unskipStory: jest.fn(), getStoryBacklog: jest.fn() }));
jest.mock('../../../../services/openMemoryToWrite', () => ({ openMemoryToWrite: jest.fn() }));
jest.mock('../../../../components/media/DerivativeImage', () => () => null);

import React from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { ToWriteList, NOTHING_IMPORTED } from '../ToWriteList';
import { REFRESH_FAILED } from '../useStoryBacklog';
import { openMemoryToWrite } from '../../../../services/openMemoryToWrite';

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

  // 104 T007 (FR-004): now 48 x 48 with 10pt corners.
  it('a memory thumbnail is 48×48 with 10pt corners (FR-021, 104 FR-004)', async () => {
    const root = await draw({ backlog: makeBacklog() });
    const thumb = StyleSheet.flatten(root.findByProps({ testID: 'to-write-thumb-e1' }).props.style);
    expect(thumb).toEqual(expect.objectContaining({ width: 48, height: 48, borderRadius: 10 }));
  });
});

// ---------------------------------------------------------------------------
// 102 T015 (FR-010; US2 scenarios 4, 5): the list filtered by the chosen period. The New Journal
// hands over `filterBacklogByPeriod`'s output with `period`, `periodLabel` and `onShowAll`.
// ---------------------------------------------------------------------------

const skippedOne = { ...one, entryId: 's1', date: '2025-08-03' };
const filtered = (overrides = {}) => ({
  count: 0, skippedCount: 0, totalCount: 3, latestImportId: 'imp-1', nothingImported: false,
  places: [], skipped: [], pictures: [], ...overrides,
});
const AUG = { kind: 'month', year: 2025, month: 8 };
const showAllButtons = (root) => root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'frame-pill' && n.props.accessibilityRole === 'button'
  && n.findAllByType(Text).some((t) => /^Show all/.test([].concat(t.props.children).join(''))));

function before(root, a, b) {
  let seenA = false;
  let answer = null;
  const walk = (node) => {
    if (answer !== null || !node || typeof node !== 'object') return;
    if (node === a) seenA = true;
    if (node === b) { answer = seenA; return; }
    (node.children || []).forEach(walk);
  };
  walk(root);
  return answer;
}

describe('102 T015: an empty period (FR-010, US2 scenario 5)', () => {
  it('says "No untold stories on August 2025." and offers "Show all N", which calls onShowAll', async () => {
    const onShowAll = jest.fn();
    const root = await draw({ backlog: makeBacklog({ data: filtered(), count: null }), period: AUG, periodLabel: 'August 2025', onShowAll });
    expect(texts(root)).toContain('No untold stories on August 2025.');
    expect(texts(root)).not.toContain(NOTHING_IMPORTED);
    expect(texts(root)).not.toContain('Nothing left to write.');
    expect(texts(root)).not.toContain('Tap a memory to write its story.');
    const buttons = showAllButtons(root);
    expect(buttons).toHaveLength(1);
    expect(texts(buttons[0])).toEqual(['Show all 3']);
    expect(buttons[0].props.accessibilityLabel).toBe('Show all 3 untold stories');
    await act(async () => { buttons[0].props.onClick(); });
    expect(onShowAll).toHaveBeenCalledTimes(1);
  });

  it('writes a large N with a thousands separator, shown and spoken', async () => {
    const root = await draw({ backlog: makeBacklog({ data: filtered({ totalCount: 1248 }) }), period: AUG, periodLabel: 'August 2025', onShowAll: jest.fn() });
    const [button] = showAllButtons(root);
    expect(texts(button)).toEqual(['Show all 1,248']);
    expect(button.props.accessibilityLabel).toBe('Show all 1,248 untold stories');
  });

  it('names a day in the date bar\'s words', async () => {
    const root = await draw({
      backlog: makeBacklog({ data: filtered() }),
      period: { kind: 'day', date: '2026-12-16' },
      periodLabel: 'Wednesday, Dec 16, 2026',
      onShowAll: jest.fn(),
    });
    expect(texts(root)).toContain('No untold stories on Wednesday, Dec 16, 2026.');
  });

  it('a period with only skipped photos shows the message with the Skipped group below it', async () => {
    const root = await draw({
      backlog: makeBacklog({ data: filtered({ skipped: [skippedOne], skippedCount: 1 }) }),
      period: AUG, periodLabel: 'August 2025', onShowAll: jest.fn(),
    });
    expect(texts(root)).toContain('No untold stories on August 2025.');
    const message = root.findByProps({ testID: 'to-write-empty-period' });
    const skippedCard = root.findByProps({ testID: 'to-write-card-skipped' });
    expect(before(root, message, skippedCard)).toBe(true);
    expect(showAllButtons(root)).toHaveLength(1);
  });

  it('when no story is waiting anywhere: no "Show all", today\'s "Nothing left to write." and the period\'s Skipped below', async () => {
    const root = await draw({
      backlog: makeBacklog({ data: filtered({ totalCount: 0, skipped: [skippedOne], skippedCount: 1 }) }),
      period: AUG, periodLabel: 'August 2025', onShowAll: jest.fn(),
    });
    expect(texts(root)).toContain('Nothing left to write.');
    expect(texts(root)).not.toContain('No untold stories on August 2025.');
    expect(showAllButtons(root)).toHaveLength(0);
    expect(before(root, root.findByProps({ testID: 'to-write-empty' }), root.findByProps({ testID: 'to-write-card-skipped' }))).toBe(true);
  });

  it('under All time with nothing waiting: "Nothing left to write.", no "Show all"', async () => {
    const root = await draw({
      backlog: makeBacklog({ data: filtered({ totalCount: 0 }) }),
      period: { kind: 'all' }, periodLabel: 'All time', onShowAll: jest.fn(),
    });
    expect(texts(root)).toContain('Nothing left to write.');
    expect(showAllButtons(root)).toHaveLength(0);
  });

  it('a period with no matches after an import never says "nothing imported", even with no import id', async () => {
    const root = await draw({
      backlog: makeBacklog({ data: filtered({ latestImportId: null, totalCount: 2 }) }),
      period: AUG, periodLabel: 'August 2025', onShowAll: jest.fn(), onImport: jest.fn(),
    });
    expect(texts(root)).not.toContain(NOTHING_IMPORTED);
    expect(importButton(root)).toHaveLength(0);
    expect(texts(root)).toContain('No untold stories on August 2025.');
  });

  it('"You haven\'t imported any photos yet." comes from the nothingImported flag and wins', async () => {
    const root = await draw({
      backlog: makeBacklog({ data: filtered({ latestImportId: null, totalCount: 0, nothingImported: true }) }),
      period: AUG, periodLabel: 'August 2025', onShowAll: jest.fn(), onImport: jest.fn(),
    });
    expect(texts(root)).toContain(NOTHING_IMPORTED);
    expect(texts(root)).not.toContain('No untold stories on August 2025.');
    expect(showAllButtons(root)).toHaveLength(0);
  });

  it('the load error wins over the period', async () => {
    const root = await draw({ backlog: makeBacklog({ status: 'error', data: null }), period: AUG, periodLabel: 'August 2025', onShowAll: jest.fn() });
    expect(texts(root)).toContain("Couldn't load your list.");
    expect(texts(root)).not.toContain('No untold stories on August 2025.');
  });

  it('a period with stories lists them, with no empty-period message', async () => {
    const root = await draw({
      backlog: makeBacklog({ data: filtered({ count: 1, places: [{ placeId: 'p1', placeName: 'Lenexa', memories: [one] }] }) }),
      period: AUG, periodLabel: 'August 2025', onShowAll: jest.fn(),
    });
    expect(texts(root)).toContain('Tap a memory to write its story.');
    expect(texts(root)).not.toContain('No untold stories on August 2025.');
    expect(showAllButtons(root)).toHaveLength(0);
  });
});

// 104 T011 (SC-006; US3 scenario 5): writing from a row or a strip photo on the New Journal comes back to the Journal.
describe('104 T011: writing from the New Journal returns to the Journal (SC-006)', () => {
  const press = async (node) => { await act(async () => { await node.props.onPress(); }); };
  const byTestId = (root, id) => root.findAll((n) => n.props.testID === id && typeof n.type !== 'string')[0];

  it.each([['the row', 'to-write-memory-e1'], ['a strip photo', 'to-write-photo-e1-0']])('%s opens the writing page with writeReturnTo "Journal"', async (_name, id) => {
    openMemoryToWrite.mockResolvedValue({ localId: 'local-1' });
    const navigate = jest.fn();
    tree = null;
    await act(async () => {
      tree = renderer.create(<ToWriteList backlog={makeBacklog()} navigation={{ navigate }} returnTo="Journal" />);
    });
    await press(byTestId(tree.root, id));
    expect(openMemoryToWrite).toHaveBeenCalledWith('e1');
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate.mock.calls[0][0]).toBe('Capture');
    expect(navigate.mock.calls[0][1]).toMatchObject({ writeReturnTo: 'Journal' });
  });
});
