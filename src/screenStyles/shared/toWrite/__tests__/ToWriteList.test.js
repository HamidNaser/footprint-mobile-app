/**
 * 086 T018 (FR-024 to FR-028, FR-030, FR-034 to FR-036, FR-042, FR-044; US3 scenarios 1, 2, 4;
 * research R7): the shared phone To write list.
 *
 * Drawn from `useStoryBacklog`'s result: the intro line, countries (flag), states or regions (seal
 * or the Places state drawing), Unknown location (pin) and Skipped, as cards that open and close
 * on their header. The newest country, its newest state and the newest memory start open, and the
 * open cards are kept across re-reads. A memory's arrow shows up to three photos; the row or a
 * photo opens today's writing page. Put back on skipped memories, no Skip. Loading, error, empty
 * and notices; the seal credits link; FR-042's sizes; White and Dark.
 * 104 T008 (FR-007, FR-008) overrides 086's "no connecting lines": thin lines with dots join each
 * group to its shown children.
 */
let mockLook = 'white';

jest.mock('../../../../theme/LookProvider', () => ({
  useLook: () => ({ look: mockLook, palette: require('../../../../theme/palettes').palettes[mockLook] }),
}));
jest.mock('../../../../api/StoryBacklogApi', () => ({ unskipStory: jest.fn(), getStoryBacklog: jest.fn() }));
jest.mock('../../../../services/openMemoryToWrite', () => ({ openMemoryToWrite: jest.fn() }));
jest.mock('../../../../components/media/DerivativeImage', () => () => null);

import React from 'react';
import { ActivityIndicator, Image, Linking, Modal, ScrollView, StyleSheet, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import ToWriteListDefault, {
  ToWriteList, isolatePlaceLine, INTRO, LOAD_ERROR, NOTHING_IMPORTED, NOTHING_LEFT, OPEN_FAILED, PUT_BACK_FAILED,
} from '../ToWriteList';
import { buildToWriteTree, todayCivil } from '../toWriteTree';
import { REFRESH_FAILED } from '../useStoryBacklog';
import { unskipStory } from '../../../../api/StoryBacklogApi';
import { openMemoryToWrite } from '../../../../services/openMemoryToWrite';
import { writeParams } from '../../../../services/storyBacklogSession';
import { screenStyleColours } from '../../../../theme/screenStyleColours';
import PlacePicture from '../../../../components/places/PlacePicture';
import { flagImage } from '../../../../utils/flagImages';

global.IS_REACT_ACT_ENVIRONMENT = true;

const mem = (entryId, date, geo, extra = {}) => ({
  entryId,
  date,
  datePrecision: 'day',
  photoCount: 3,
  placeName: geo.city || null,
  thumbnailUrls: [`https://cdn.test/${entryId}-1.jpg`, `https://cdn.test/${entryId}-2.jpg`, `https://cdn.test/${entryId}-3.jpg`],
  ...geo,
  ...extra,
});
const US = { countryCode: 'US', country: 'United States' };
const JO = { countryCode: 'JO', country: 'Jordan' };

const KANSAS_SEAL = {
  kind: 'state', key: 'US/Kansas', role: 'seal',
  imageUrl: 'https://upload.wikimedia.org/kansas.png', thumbnailUrl: 'https://upload.wikimedia.org/kansas-t.png',
  creator: 'Kansas Artist', licenseName: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:Kansas.png',
};

const backlogData = (extra = {}) => ({
  count: 6,
  skippedCount: 1,
  latestImportId: 'imp-1',
  places: [{
    placeId: 'p1',
    placeName: 'Lenexa',
    memories: [
      mem('e1', '2026-11-28', { ...US, region: 'Kansas', city: 'Lenexa' }, { photoCount: 12 }),
      mem('e2', '2026-10-11', { ...US, region: 'Kansas', city: 'Kansas City' }, { thumbnailUrls: ['https://cdn.test/e2-1.jpg'] }),
      mem('e3', '2025-08-01', { ...US, region: 'Illinois', city: 'Chicago' }, { datePrecision: 'month' }),
      mem('e4', '2023-06-01', { ...JO, region: 'Amman', city: 'Amman' }),
      mem('e5', '2026-03-03', {}, { placeName: null }),
    ],
  }],
  skipped: [mem('e6', '2026-02-09', { ...US, region: 'Kansas', city: 'Lenexa' })],
  pictures: [KANSAS_SEAL],
  ...extra,
});

const makeBacklog = (overrides = {}) => ({
  status: 'ready',
  data: backlogData(),
  count: 6,
  notice: null,
  retry: jest.fn(),
  reload: jest.fn(async () => undefined),
  ...overrides,
});

const navigation = () => ({ navigate: jest.fn(), addListener: jest.fn(() => () => {}) });

let tree;
async function draw(backlog, nav = navigation(), returnTo = 'Home') {
  await act(async () => {
    tree = renderer.create(<ToWriteList backlog={backlog} navigation={nav} returnTo={returnTo} />);
  });
  return { root: tree.root, nav };
}
async function redraw(backlog, nav, returnTo = 'Home') {
  await act(async () => {
    tree.update(<ToWriteList backlog={backlog} navigation={nav} returnTo={returnTo} />);
  });
}
afterEach(() => {
  if (tree) act(() => tree.unmount());
  tree = null;
  mockLook = 'white';
  jest.clearAllMocks();
});

const byId = (root, id) => root.findAll((n) => n.props.testID === id && typeof n.type !== 'string');
const one = (root, id) => {
  const found = byId(root, id);
  if (found.length === 0) throw new Error(`no ${id}`);
  // The drawn element (with its style), not a wrapper component that only passes the testID on.
  return found.find((n) => n.props.style) || found[0];
};
const has = (root, id) => byId(root, id).length > 0;
const texts = (root) => root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
const photoIds = (strip, id) => [...new Set(strip.findAll((n) => new RegExp(`^to-write-photo-${id}-`).test(n.props.testID || ''))
  .map((n) => n.props.testID))];
const icon = (node, id) => byId(node, id).length > 0;
const flat = (node) => StyleSheet.flatten(node.props.style) || {};
const press = async (node) => { await act(async () => { await node.props.onPress(); }); };

const KANSAS = 'country:US/region:Kansas';
const ILLINOIS = 'country:US/region:Illinois';
const AMMAN = 'country:JO/region:Amman';

describe('ToWriteList: states', () => {
  it('shows a spinner while loading, and nothing else', async () => {
    const { root } = await draw(makeBacklog({ status: 'loading', data: null, count: null }));
    expect(root.findAllByType(ActivityIndicator)).toHaveLength(1);
    expect(texts(root)).not.toContain(INTRO);
  });

  it('shows "Couldn\'t load your list." with Try again on a failed read, never "nothing left"', async () => {
    const backlog = makeBacklog({ status: 'error', data: null, count: null });
    const { root } = await draw(backlog);
    expect(LOAD_ERROR).toBe("Couldn't load your list.");
    expect(texts(root)).toContain(LOAD_ERROR);
    expect(texts(root)).not.toContain(NOTHING_LEFT);
    expect(texts(root)).not.toContain(NOTHING_IMPORTED);
    const retry = one(root, 'to-write-retry');
    expect(retry.props.accessibilityLabel).toBe('Try again');
    await press(retry);
    expect(backlog.retry).toHaveBeenCalledTimes(1);
  });

  it('says "You haven\'t imported any photos yet." when nothing was ever imported', async () => {
    const data = { count: 0, skippedCount: 0, latestImportId: null, places: [], skipped: [], pictures: [] };
    const { root } = await draw(makeBacklog({ data, count: null }));
    expect(NOTHING_IMPORTED).toBe("You haven't imported any photos yet.");
    expect(texts(root)).toContain(NOTHING_IMPORTED);
    expect(texts(root)).not.toContain(NOTHING_LEFT);
  });

  it('says "Nothing left to write." when all is written, and still shows Skipped', async () => {
    const data = backlogData({ count: 0, places: [] });
    const { root } = await draw(makeBacklog({ data, count: null }));
    expect(texts(root)).toContain(NOTHING_LEFT);
    expect(texts(root)).not.toContain(NOTHING_IMPORTED);
    expect(has(root, 'to-write-group-skipped')).toBe(true);
  });

  it("shows the hook's notice (a re-read that failed) above the list", async () => {
    const { root } = await draw(makeBacklog({ notice: REFRESH_FAILED }));
    expect(texts(root)).toContain(REFRESH_FAILED);
    expect(has(root, 'to-write-group-country:US')).toBe(true);
  });

  it('scrolls itself and draws no header or tabs', async () => {
    const { root } = await draw(makeBacklog());
    expect(root.findAllByType(ScrollView).length).toBeGreaterThanOrEqual(1);
    expect(texts(root)).not.toContain('Aqrava');
    expect(texts(root)).not.toContain('To write');
  });

  it('is the default export too', () => {
    expect(ToWriteListDefault).toBe(ToWriteList);
  });
});

describe('ToWriteList: the tree', () => {
  it('opens with the intro line, then countries newest first, Unknown location, then Skipped', async () => {
    const { root } = await draw(makeBacklog());
    expect(INTRO).toBe('Tap a memory to write its story.');
    expect(texts(root)[0]).toBe(INTRO);
    const tops = root.findAll((n) => typeof n.type !== 'string' && /^to-write-card-/.test(n.props.testID || '')
      && n.props.accessibilityLabel === undefined)
      .map((n) => n.props.testID);
    const order = ['country:US', 'country:JO', 'unknown', 'skipped'].map((k) => tops.indexOf(`to-write-card-${k}`));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('draws the country with its flag, name and "N memories • M states"', async () => {
    const { root } = await draw(makeBacklog());
    const header = one(root, 'to-write-group-country:US');
    expect(header.findAllByType(Text).map((t) => t.props.children)).toEqual(
      expect.arrayContaining(['United States', '3 memories • 2 states']),
    );
    // 104 (FR-009): the flag built into the app, shown whole; no emoji, no request.
    const images = one(root, 'to-write-picture-country:US').findAllByType(Image);
    expect(images).toHaveLength(1);
    expect(images[0].props.source).toBe(flagImage('US'));
    expect(images[0].props.resizeMode).toBe('contain');
  });

  it('draws a state with its seal, else its initials tile; never the Places state drawing', async () => {
    const { root } = await draw(makeBacklog());
    // 104 (FR-010, FR-012): the seal as today (its thumbnail first), shown whole.
    const seal = one(root, `to-write-picture-${KANSAS}`).findAllByType(Image);
    expect(seal).toHaveLength(1);
    expect(seal[0].props.source).toEqual({ uri: KANSAS_SEAL.thumbnailUrl });
    expect(seal[0].props.resizeMode).toBe('contain');
    const illinois = one(root, `to-write-picture-${ILLINOIS}`);
    expect(illinois.findAllByType(Image)).toHaveLength(0);
    expect(illinois.findAllByType(Text).map((t) => t.props.children)).toEqual(['IL']);
    expect(has(root, `to-write-initials-${ILLINOIS}`)).toBe(true);
    expect(root.findAllByType(PlacePicture.type)).toHaveLength(0);
    expect(one(root, `to-write-group-${KANSAS}`).findAllByType(Text).map((t) => t.props.children))
      .toEqual(expect.arrayContaining(['Kansas', '2 memories']));
  });

  it('draws a memory with its thumbnail, date and "City · N photos"', async () => {
    const { root } = await draw(makeBacklog());
    const node = buildToWriteTree(backlogData(), { today: todayCivil() })[0].children[0].children[0];
    const row = one(root, 'to-write-memory-e1');
    expect(row.findAllByType(Text).map((t) => t.props.children)).toEqual([node.dateText, '\u2068Lenexa\u2069 · 12 photos']);
    const thumb = one(root, 'to-write-thumb-e1');
    expect(thumb.props.source).toEqual({ uri: 'https://cdn.test/e1-1.jpg' });
  });

  // 104 T010 (FR-016; US4 scenario 1)
  it('isolates an Arabic city in its own direction, the line left-to-right and at the left', async () => {
    const data = backlogData({ places: [{ placeId: 'p9', placeName: 'عمّان', memories: [mem('e9', '2026-11-28', { ...JO, region: 'Amman', city: 'عمّان' })] }], skipped: [], count: 1 });
    const { root } = await draw(makeBacklog({ data, count: 1 }));
    const place = one(root, 'to-write-memory-e9').findAllByType(Text)[1];
    const text = place.props.children;
    expect(text.startsWith('\u2068')).toBe(true);
    expect(text).toContain('عمّان\u2069 · 3 photos');
    expect(flat(place)).toMatchObject({ writingDirection: 'ltr', textAlign: 'left' });
    expect(one(root, 'to-write-memory-e9').props.accessibilityLabel).not.toMatch(/[\u2068\u2069]/);
  });

  it('keeps an English place line\'s wording and a line with no place part', () => {
    expect(isolatePlaceLine('Lenexa · 12 photos').replace(/[\u2068\u2069]/g, '')).toBe('Lenexa · 12 photos');
    expect(isolatePlaceLine('A · B · 2 photos')).toBe('\u2068A · B\u2069 · 2 photos');
    expect(isolatePlaceLine('3 photos')).toBe('3 photos');
    expect(isolatePlaceLine('')).toBe('');
  });

  it('draws Unknown location with a pin and no flag', async () => {
    const { root } = await draw(makeBacklog());
    const header = one(root, 'to-write-group-unknown');
    expect(byId(header, 'to-write-pin')).toHaveLength(1);
    expect(header.findAllByType(PlacePicture.type)).toHaveLength(0);
    expect(header.findAllByType(Text).map((t) => t.props.children)).toEqual(['Unknown location', '1 memory']);
  });

  it('opens the newest country, its newest state and the newest memory first, and nothing else', async () => {
    const { root } = await draw(makeBacklog());
    expect(one(root, 'to-write-group-country:US').props.accessibilityState).toEqual({ expanded: true });
    expect(one(root, `to-write-group-${KANSAS}`).props.accessibilityState).toEqual({ expanded: true });
    expect(has(root, 'to-write-strip-e1')).toBe(true);
    expect(has(root, 'to-write-memory-e2')).toBe(true);
    expect(has(root, 'to-write-strip-e2')).toBe(false);
    expect(one(root, `to-write-group-${ILLINOIS}`).props.accessibilityState).toEqual({ expanded: false });
    expect(has(root, 'to-write-memory-e3')).toBe(false);
    expect(has(root, `to-write-group-${AMMAN}`)).toBe(false);
    expect(has(root, 'to-write-memory-e5')).toBe(false);
    expect(has(root, 'to-write-memory-e6')).toBe(false);
  });

  it('opens a memory that sits directly under the newest country (no state) first', async () => {
    const data = backlogData();
    data.places[0].memories.unshift(mem('e7', '2026-12-10', { ...US, city: 'Denver' }));
    const { root } = await draw(makeBacklog({ data }));
    expect(one(root, 'to-write-group-country:US').props.accessibilityState).toEqual({ expanded: true });
    expect(has(root, 'to-write-strip-e7')).toBe(true);
    expect(one(root, 'to-write-arrow-e7').props.accessibilityState).toEqual({ expanded: true });
    expect(has(root, 'to-write-strip-e1')).toBe(false);
  });

  it('seeds the open cards from the first data that has memories, not from an empty first read', async () => {
    const backlog = makeBacklog({ data: backlogData({ count: 0, skippedCount: 0, places: [], skipped: [], pictures: [] }), count: 0 });
    const { root, nav } = await draw(backlog);
    expect(texts(root)).toContain(NOTHING_LEFT);
    await redraw({ ...backlog, data: backlogData(), count: 6 }, nav);
    expect(one(root, 'to-write-group-country:US').props.accessibilityState).toEqual({ expanded: true });
    expect(one(root, `to-write-group-${KANSAS}`).props.accessibilityState).toEqual({ expanded: true });
    expect(has(root, 'to-write-strip-e1')).toBe(true);
  });

  it('opens and closes a card on its header; several may be open', async () => {
    const { root } = await draw(makeBacklog());
    await press(one(root, 'to-write-group-country:JO'));
    expect(has(root, `to-write-group-${AMMAN}`)).toBe(true);
    expect(has(root, `to-write-group-${KANSAS}`)).toBe(true);
    await press(one(root, `to-write-group-${ILLINOIS}`));
    expect(has(root, 'to-write-memory-e3')).toBe(true);
    await press(one(root, 'to-write-group-country:US'));
    expect(has(root, `to-write-group-${KANSAS}`)).toBe(false);
    expect(has(root, `to-write-group-${AMMAN}`)).toBe(true);
    expect(one(root, 'to-write-group-country:US').props.accessibilityLabel).toBe('United States, 3 memories • 2 states');
  });

  it('keeps the open cards across re-reads', async () => {
    const backlog = makeBacklog();
    const { root, nav } = await draw(backlog);
    await press(one(root, 'to-write-group-country:JO'));
    await press(one(root, `to-write-group-${KANSAS}`));
    const newer = backlogData();
    newer.places[0].memories.unshift(mem('e0', '2026-12-01', { ...JO, region: 'Irbid', city: 'Irbid' }));
    await redraw({ ...backlog, data: newer }, nav);
    expect(one(root, 'to-write-group-country:JO').props.accessibilityState).toEqual({ expanded: true });
    expect(one(root, `to-write-group-${KANSAS}`).props.accessibilityState).toEqual({ expanded: false });
    // A new card is closed: first showing is over.
    expect(one(root, 'to-write-group-country:JO/region:Irbid').props.accessibilityState).toEqual({ expanded: false });
    expect(has(root, 'to-write-strip-e1')).toBe(false); // hidden with Kansas closed
  });

});

describe('ToWriteList: memories', () => {
  it('the arrow opens and closes a strip of up to three photos; it is named and 44 or more to touch', async () => {
    const { root } = await draw(makeBacklog());
    const arrow = one(root, 'to-write-arrow-e2');
    expect(arrow.props.accessibilityLabel).toMatch(/^Show photos/);
    expect(arrow.props.accessibilityRole).toBe('button');
    const s = flat(arrow);
    const slop = arrow.props.hitSlop;
    expect(s.width + slop.left + slop.right).toBeGreaterThanOrEqual(44);
    expect(s.height + slop.top + slop.bottom).toBeGreaterThanOrEqual(44);
    expect(icon(arrow, 'icon-chevron-down')).toBe(true);
    expect(icon(arrow, 'icon-chevron-up')).toBe(false);

    await press(arrow);
    expect(has(root, 'to-write-strip-e2')).toBe(true);
    expect(photoIds(one(root, 'to-write-strip-e2'), 'e2')).toEqual(['to-write-photo-e2-0']);
    expect(icon(one(root, 'to-write-arrow-e2'), 'icon-chevron-up')).toBe(true);
    expect(one(root, 'to-write-arrow-e2').props.accessibilityLabel).toMatch(/^Hide photos/);

    const strip = one(root, 'to-write-strip-e1');
    expect(photoIds(strip, 'e1')).toEqual(['to-write-photo-e1-0', 'to-write-photo-e1-1', 'to-write-photo-e1-2']);

    await press(one(root, 'to-write-arrow-e2'));
    expect(has(root, 'to-write-strip-e2')).toBe(false);
    expect(openMemoryToWrite).not.toHaveBeenCalled();
  });

  it("tapping the row opens today's writing page, coming back to `returnTo`", async () => {
    openMemoryToWrite.mockResolvedValue({ localId: 'local-2' });
    const { root, nav } = await draw(makeBacklog(), navigation(), 'Journal');
    await press(one(root, 'to-write-memory-e2'));
    expect(openMemoryToWrite).toHaveBeenCalledWith('e2');
    const memory = buildToWriteTree(backlogData(), { today: todayCivil() })[0].children[0].children[1].memory;
    expect(nav.navigate).toHaveBeenCalledWith('Capture', { ...writeParams({ localId: 'local-2' }, memory), writeReturnTo: 'Journal' });
  });

  it('tapping a photo in the strip opens the writing page too', async () => {
    openMemoryToWrite.mockResolvedValue({ localId: 'local-1' });
    const { root, nav } = await draw(makeBacklog());
    await press(one(root, 'to-write-photo-e1-2'));
    expect(openMemoryToWrite).toHaveBeenCalledWith('e1');
    expect(nav.navigate).toHaveBeenCalledWith('Capture', expect.objectContaining({
      mode: 'edit', entryLocalId: 'local-1', writeMode: true, serverEntryId: 'e1', writeReturnTo: 'Home',
    }));
  });

  it("shows today's message when a memory could not be opened", async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    openMemoryToWrite.mockRejectedValue(new Error('gone'));
    const { root, nav } = await draw(makeBacklog());
    await press(one(root, 'to-write-memory-e1'));
    expect(nav.navigate).not.toHaveBeenCalled();
    expect(OPEN_FAILED).toBe('Couldn’t open that memory. Try again.');
    expect(texts(root)).toContain(OPEN_FAILED);
    console.warn.mockRestore();
  });

  it('has no Skip on rows; a skipped memory has Put back, which returns it and re-reads', async () => {
    unskipStory.mockResolvedValue(undefined);
    const backlog = makeBacklog();
    const { root } = await draw(backlog);
    await press(one(root, 'to-write-group-skipped'));
    expect(texts(root)).not.toContain('Skip');
    expect(has(root, 'to-write-put-back-e1')).toBe(false);
    const putBack = one(root, 'to-write-put-back-e6');
    expect(putBack.findAllByType(Text).map((t) => t.props.children)).toEqual(['Put back']);
    await press(putBack.findByProps({ testID: 'frame-pill' }));
    expect(unskipStory).toHaveBeenCalledWith('e6');
    expect(backlog.reload).toHaveBeenCalledTimes(1);
    expect(openMemoryToWrite).not.toHaveBeenCalled();
  });

  it("shows today's message when Put back fails, and does not re-read", async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    unskipStory.mockRejectedValue(new Error('offline'));
    const backlog = makeBacklog();
    const { root } = await draw(backlog);
    await press(one(root, 'to-write-group-skipped'));
    await press(one(root, 'to-write-put-back-e6').findByProps({ testID: 'frame-pill' }));
    expect(PUT_BACK_FAILED).toBe('Couldn’t put that memory back. It is still under Skipped.');
    expect(texts(root)).toContain(PUT_BACK_FAILED);
    expect(backlog.reload).not.toHaveBeenCalled();
    console.warn.mockRestore();
  });
});

describe('ToWriteList: Put back re-read', () => {
  it('a re-read that fails after Put back is caught, not left unhandled', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    unskipStory.mockResolvedValue(undefined);
    const backlog = makeBacklog({ reload: jest.fn(async () => { throw new Error('offline'); }) });
    const { root } = await draw(backlog);
    await press(one(root, 'to-write-group-skipped'));
    await expect(press(one(root, 'to-write-put-back-e6').findByProps({ testID: 'frame-pill' }))).resolves.toBeUndefined();
    expect(backlog.reload).toHaveBeenCalledTimes(1);
    expect(texts(root)).not.toContain(PUT_BACK_FAILED);
    console.warn.mockRestore();
  });
});

describe('ToWriteList: screen readers (FR-044)', () => {
  // On iOS an accessible element hides everything inside it from VoiceOver, so a button nested in
  // another button cannot be reached. Every button must sit outside any other accessible element.
  const insideAccessible = (node) => {
    for (let up = node.parent; up; up = up.parent) {
      const p = up.props || {};
      // (A wrapper component such as Pill passes onPress down; only what is drawn as accessible counts.)
      if (p.accessible === true || p.accessibilityRole) return true;
    }
    return false;
  };

  it("a memory's arrow and Put back are not inside the row's own button; the row still opens the writing page", async () => {
    openMemoryToWrite.mockResolvedValue({ localId: 'local-6' });
    const { root, nav } = await draw(makeBacklog());
    await press(one(root, 'to-write-group-skipped'));
    for (const id of ['e1', 'e2', 'e6']) {
      expect(insideAccessible(byId(root, `to-write-arrow-${id}`)[0])).toBe(false);
    }
    expect(insideAccessible(one(root, 'to-write-put-back-e6').findByProps({ testID: 'frame-pill' }))).toBe(false);
    const row = byId(root, 'to-write-memory-e6')[0];
    expect(row.props.accessibilityRole).toBe('button');
    expect(row.props.accessibilityLabel).toMatch(/^Write /);
    expect(row.findAll((n) => n.props.testID === 'to-write-arrow-e6')).toHaveLength(0);
    expect(row.findAll((n) => n.props.testID === 'frame-pill')).toHaveLength(0);
    await press(row);
    expect(openMemoryToWrite).toHaveBeenCalledWith('e6');
    expect(nav.navigate).toHaveBeenCalledTimes(1);
  });

  it('group headers hold no button inside their own button', async () => {
    const { root } = await draw(makeBacklog());
    await press(one(root, 'to-write-group-skipped'));
    for (const header of root.findAll((n) => typeof n.type !== 'string' && /^to-write-group-/.test(n.props.testID || '') && n.props.accessibilityRole)) {
      const inner = header.findAll((n) => n !== header && (typeof n.props.onPress === 'function' || n.props.accessibilityRole));
      expect(inner.filter((n) => n.props.testID !== header.props.testID)).toHaveLength(0);
    }
  });
});

describe('ToWriteList: seal credits (research R7)', () => {
  it('shows "Place pictures: credits" while a seal is drawn, and lists who made it', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const { root } = await draw(makeBacklog());
    const link = one(root, 'to-write-credits-link');
    expect(link.findAllByType(Text).map((t) => t.props.children)).toEqual(['Place pictures: credits']);
    expect(root.findByType(Modal).props.visible).toBe(false);
    await press(link);
    expect(root.findByType(Modal).props.visible).toBe(true);
    expect(texts(root)).toEqual(expect.arrayContaining(['Place pictures', 'Kansas Artist', 'CC BY-SA 4.0', 'Source page']));
    await press(one(root, 'to-write-credit-source-0'));
    expect(openURL).toHaveBeenCalledWith(KANSAS_SEAL.sourceUrl);
    await press(one(root, 'to-write-credits-close'));
    expect(root.findByType(Modal).props.visible).toBe(false);
    openURL.mockRestore();
  });

  // 104 T009 (FR-013): credits name exactly the pictures shown: flag, else seal; never a failed one.
  const credited = (key, role, n, creator) => ({
    kind: 'state', key, role,
    imageUrl: `https://upload.wikimedia.org/${n}.png`, thumbnailUrl: `https://upload.wikimedia.org/${n}-t.png`,
    creator, licenseName: 'Public domain', sourceUrl: `https://commons.wikimedia.org/wiki/File:${n}.png`,
  });
  const KANSAS_FLAG = credited('US/Kansas', 'flag', 'kansas-flag', 'Flag Maker');
  const creditNames = async (root) => {
    await press(one(root, 'to-write-credits-link'));
    return texts(root);
  };

  it('credits the flag, not the seal, when a state has both', async () => {
    const { root } = await draw(makeBacklog({ data: backlogData({ pictures: [KANSAS_SEAL, KANSAS_FLAG] }) }));
    const shown = await creditNames(root);
    expect(shown).toContain('Flag Maker');
    expect(shown).not.toContain('Kansas Artist');
  });

  it('credits the seal when a state has no flag', async () => {
    const { root } = await draw(makeBacklog());
    const shown = await creditNames(root);
    expect(shown).toContain('Kansas Artist');
  });

  it('a failed picture is not credited, and a failed flag does not fall back to the seal', async () => {
    const { root } = await draw(makeBacklog({ data: backlogData({ pictures: [KANSAS_SEAL, KANSAS_FLAG] }) }));
    const image = one(root, `to-write-picture-${KANSAS}`).findByType(Image);
    await act(async () => { image.props.onError({ nativeEvent: { error: 'gone' } }); });
    expect(has(root, `to-write-initials-${KANSAS}`)).toBe(true);
    // Its initials show, so nothing is credited and the link is hidden.
    expect(has(root, 'to-write-credits-link')).toBe(false);
  });

  it('a failed seal leaves the link hidden; another state\'s picture keeps it', async () => {
    const illinoisSeal = credited('US/Illinois', 'seal', 'illinois', 'Illinois Artist');
    const { root } = await draw(makeBacklog({ data: backlogData({ pictures: [KANSAS_SEAL, illinoisSeal] }) }));
    const image = one(root, `to-write-picture-${KANSAS}`).findByType(Image);
    await act(async () => { image.props.onError({ nativeEvent: { error: 'gone' } }); });
    const shown = await creditNames(root);
    expect(shown).toContain('Illinois Artist');
    expect(shown).not.toContain('Kansas Artist');
  });

  it('has no credits link when no seal is drawn', async () => {
    const { root } = await draw(makeBacklog());
    await press(one(root, 'to-write-group-country:US'));
    expect(has(root, 'to-write-credits-link')).toBe(false);
    await redraw(makeBacklog({ data: backlogData({ pictures: [] }) }), navigation());
    expect(has(root, 'to-write-credits-link')).toBe(false);
  });
});

describe('ToWriteList: look (FR-042)', () => {
  const colours = () => screenStyleColours(mockLook);

  // 104 (FR-001, SC-002): the groups that are no longer cards.
  const groupKeys = ['country:US', 'country:JO', 'unknown', 'skipped', KANSAS, ILLINOIS];
  const boxed = (s) => !!(s.borderWidth || s.borderTopWidth || s.borderBottomWidth || s.borderLeftWidth || s.borderRightWidth
    || s.borderColor);

  it('draws no border or card around a country, Unknown location, Skipped or a state', async () => {
    const { root } = await draw(makeBacklog());
    await press(one(root, 'to-write-group-skipped'));
    await press(one(root, 'to-write-group-unknown'));
    for (const key of groupKeys) {
      const card = one(root, `to-write-card-${key}`);
      const header = one(root, `to-write-group-${key}`);
      for (const node of [card, header]) {
        expect(boxed(flat(node))).toBe(false);
        // No card gradient of their own either.
        expect([].concat(node.props.children).filter((c) => c && c.props && c.props.colors)).toHaveLength(0);
      }
      expect(flat(card).backgroundColor).toBeUndefined();
      if (key.includes('region:')) continue;
      expect(flat(header).backgroundColor).toBeUndefined();
    }
  });

  it('heading: 17 semibold name in the text colour, 12.5 count in the secondary colour, 40pt picture', async () => {
    const { root } = await draw(makeBacklog());
    const { panel } = colours();
    for (const key of ['country:US', 'country:JO', 'unknown', 'skipped']) {
      const header = one(root, `to-write-group-${key}`);
      const [name, count] = header.findAllByType(Text).slice(-2); // after any tile letters
      expect(flat(name)).toMatchObject({ fontSize: 17, fontWeight: '600', color: panel.text });
      expect(flat(count)).toMatchObject({ fontSize: 12.5, color: panel.secondary });
      expect(flat(header).minHeight).toBeGreaterThanOrEqual(44);
    }
    expect(flat(one(root, 'to-write-picture-country:US'))).toMatchObject({ width: 40, height: 40 });
    expect(flat(one(root, 'to-write-pin'))).toMatchObject({ width: 40, height: 40, borderRadius: 9, backgroundColor: panel.tile });
    // Skipped keeps the 40pt picture space, empty and hidden from screen readers.
    const skipped = one(root, 'to-write-group-skipped');
    const space = one(root, 'to-write-picture-skipped');
    expect(flat(space)).toMatchObject({ width: 40, height: 40 });
    expect(flat(space).backgroundColor).toBeUndefined();
    expect(space.props.accessibilityElementsHidden).toBe(true);
    expect(space.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(space.findAll((n) => n !== space && typeof n.type !== 'string' && n.props.testID)).toHaveLength(0);
    expect(space.findAllByType(Text)).toHaveLength(0);
    expect(skipped.findAll((n) => /^to-write-initials-|^to-write-pin$/.test(n.props.testID || ''))).toHaveLength(0);
    expect(skipped.findAllByType(Image)).toHaveLength(0);
  });

  it('state row: filled in the state-row colour, corner 12, at least 52 high, 36pt picture, 15.5 semibold name', async () => {
    const { root } = await draw(makeBacklog());
    const { panel } = colours();
    for (const key of [KANSAS, ILLINOIS]) {
      const row = one(root, `to-write-group-${key}`);
      expect(flat(row)).toMatchObject({ backgroundColor: panel.region, borderRadius: 12 });
      expect(flat(row).minHeight).toBeGreaterThanOrEqual(52);
      const [name, count] = row.findAllByType(Text).slice(-2);
      expect(flat(name)).toMatchObject({ fontSize: 15.5, fontWeight: '600', color: panel.text });
      expect(flat(count)).toMatchObject({ fontSize: 12.5, color: panel.secondary });
      expect(flat(one(root, `to-write-picture-${key}`))).toMatchObject({ width: 36, height: 36 });
    }
    const tile = one(root, `to-write-initials-${ILLINOIS}`);
    expect(flat(tile)).toMatchObject({ width: 36, height: 36, borderRadius: 9, backgroundColor: panel.tile });
    expect(flat(tile.findByType(Text))).toMatchObject({ fontSize: 13, fontWeight: '700', color: panel.tileInk });
  });

  it('plain 18pt chevron in the secondary colour, in a 44pt box; up open and down closed', async () => {
    const { root } = await draw(makeBacklog());
    const { panel } = colours();
    for (const key of ['country:US', 'country:JO', KANSAS, ILLINOIS]) {
      const box = one(root, `to-write-chevron-${key}`);
      expect(flat(box)).toMatchObject({ width: 44, height: 44 });
      expect(flat(box).backgroundColor).toBeUndefined();
      const open = key === 'country:US' || key === KANSAS;
      const svg = byId(box, open ? 'icon-chevron-up' : 'icon-chevron-down')[0];
      expect(svg).toBeTruthy();
      expect(byId(box, open ? 'icon-chevron-down' : 'icon-chevron-up')).toHaveLength(0);
      // The icon is drawn at 18 in the secondary colour, with no round fill behind it.
      expect(box.findAll((n) => n.props.size === 18 && n.props.color === panel.secondary).length).toBeGreaterThanOrEqual(1);
    }
    // 104 T007 (FR-004): a memory's chevron is plain too: 18pt in the secondary colour, no round fill.
    const arrow = one(root, 'to-write-arrow-e2');
    expect(flat(arrow).backgroundColor).toBeUndefined();
    expect(flat(arrow).borderRadius).toBeUndefined();
    expect(arrow.findAll((n) => n.props.size === 18 && n.props.color === panel.secondary).length).toBeGreaterThanOrEqual(1);
  });

  it('thumbnail 48 x 48, strip three columns, 5px gap, 76 high; states 14 in, their memories 10 more', async () => {
    const { root } = await draw(makeBacklog());
    expect(flat(one(root, 'to-write-thumb-e1'))).toMatchObject({ width: 48, height: 48 });
    const strip = one(root, 'to-write-strip-row-e1');
    expect(flat(strip)).toMatchObject({ flexDirection: 'row', gap: 5, height: 76 });
    expect(strip.props.children).toHaveLength(3);
    // 104 T008: each child's branch carries its indent (the line sits in that gutter).
    expect(flat(one(root, `to-write-branch-${KANSAS}`))).toMatchObject({ paddingLeft: 14 });
    expect(flat(one(root, 'to-write-branch-e2'))).toMatchObject({ paddingLeft: 10 });
  });

  it('content: 12 at the sides and 96 at the bottom; the intro 12.5 in the secondary colour, 8 below it', async () => {
    const { root } = await draw(makeBacklog());
    const { panel } = colours();
    const list = root.findAllByType(ScrollView).find((n) => n.props.testID === 'to-write-list');
    expect(StyleSheet.flatten(list.props.contentContainerStyle)).toMatchObject({ paddingHorizontal: 12, paddingBottom: 96 });
    expect(flat(one(root, 'to-write-intro'))).toMatchObject({ fontSize: 12.5, color: panel.secondary, marginBottom: 8 });
    expect(flat(one(root, 'to-write-intro')).opacity).toBeUndefined();
  });

  it.each(['white', 'dark'])('%s: colours from the frame, every Text coloured, no light card on Dark', async (look) => {
    mockLook = look;
    const { root } = await draw(makeBacklog());
    const { panel } = colours();
    for (const t of root.findAllByType(Text)) expect(flat(t).color).toBeTruthy();
    // Only memory cards still carry the card gradient.
    const gradients = root.findAll((n) => typeof n.type !== 'string' && Array.isArray(n.props.colors));
    for (const g of gradients) expect(g.props.colors).toEqual(panel.card);
    if (look === 'dark') expect(panel.card[0]).toBe(panel.card[1]);
    expect(flat(one(root, `to-write-group-${KANSAS}`)).backgroundColor).toBe(panel.region);
    expect(flat(one(root, 'to-write-pin')).backgroundColor).toBe(panel.tile);
  });
});

// 104 T007 (FR-004, FR-005; US1 scenario 3; edge cases): a closed memory is a row with no card,
// faint dividers between closed neighbours; an open memory is the one card, holding its row and strip.
describe('ToWriteList: memory rows and the open card (104 FR-004, FR-005)', () => {
  const colours = () => screenStyleColours(mockLook);
  const card = (root, id) => one(root, `to-write-card-memory:${id}`);
  const kansasFour = () => backlogData({
    places: [{
      placeId: 'p1',
      placeName: 'Lenexa',
      memories: [
        mem('e1', '2026-11-28', { ...US, region: 'Kansas', city: 'Lenexa' }),
        mem('e2', '2026-11-20', { ...US, region: 'Kansas', city: 'Lenexa' }),
        mem('e7', '2026-11-10', { ...US, region: 'Kansas', city: 'Lenexa' }),
        mem('e8', '2026-11-01', { ...US, region: 'Kansas', city: 'Lenexa' }, { thumbnailUrls: [] }),
      ],
    }],
    skipped: [],
  });
  const dividerOf = (node) => {
    const s = flat(node);
    return s.borderBottomWidth ? { width: s.borderBottomWidth, colour: s.borderBottomColor } : null;
  };

  it.each(['white', 'dark'])('%s: a closed memory is a row with no card: 60 high, 48pt photo, 14.5 date, 12.5 place', async (look) => {
    mockLook = look;
    const { root } = await draw(makeBacklog());
    const { panel } = colours();
    const wrap = card(root, 'e2');
    const s = flat(wrap);
    expect(s.backgroundColor).toBeUndefined();
    expect(s.borderWidth).toBeUndefined();
    expect(s.borderRadius).toBeUndefined();
    expect(s.borderColor).toBeUndefined();
    expect(root.findAll((n) => typeof n.type !== 'string' && Array.isArray(n.props.colors))).toHaveLength(0);
    const row = one(root, 'to-write-row-e2');
    expect(flat(row).minHeight).toBeGreaterThanOrEqual(60);
    expect(flat(row).backgroundColor).toBeUndefined();
    expect(flat(one(root, 'to-write-thumb-e2'))).toMatchObject({ width: 48, height: 48, borderRadius: 10 });
    expect(one(root, 'to-write-thumb-e2').props.resizeMode).toBe('cover');
    const [date, place] = one(root, 'to-write-memory-e2').findAllByType(Text);
    expect(flat(date)).toMatchObject({ fontSize: 14.5, fontWeight: '500', color: panel.text });
    expect(flat(place)).toMatchObject({ fontSize: 12.5, color: panel.secondary });
    expect(flat(place).opacity).toBeUndefined();
  });

  it('a memory with no photo fills its 48pt photo space with the tile colour', async () => {
    const { root } = await draw(makeBacklog({ data: kansasFour() }));
    const { panel } = colours();
    expect(has(root, 'to-write-thumb-e8')).toBe(false);
    const space = one(root, 'to-write-memory-e8').findAll((n) => typeof n.type !== 'string' && n.props.style
      && flat(n).width === 48 && flat(n).height === 48);
    expect(space.length).toBeGreaterThanOrEqual(1);
    expect(flat(space[0])).toMatchObject({ borderRadius: 10, backgroundColor: panel.tile });
  });

  it.each(['white', 'dark'])('%s: dividers, 1pt in the divider colour, only between two closed memories', async (look) => {
    mockLook = look;
    const { root } = await draw(makeBacklog({ data: kansasFour() }));
    const { panel } = colours();
    const line = { width: 1, colour: panel.divider };
    // e1 is open (first showing); e2, e7, e8 closed; e8 is last.
    expect(dividerOf(card(root, 'e1'))).toBeNull();
    expect(dividerOf(card(root, 'e2'))).toEqual(line);
    expect(dividerOf(card(root, 'e7'))).toEqual(line);
    expect(dividerOf(card(root, 'e8'))).toBeNull();
    // Open e7: nothing divides a closed row from an open card.
    await press(one(root, 'to-write-arrow-e7'));
    expect(dividerOf(card(root, 'e2'))).toBeNull();
    expect(dividerOf(card(root, 'e7'))).toBeNull();
    expect(dividerOf(card(root, 'e8'))).toBeNull();
    // Close e1 and e7: e1 and e2 are closed neighbours again.
    await press(one(root, 'to-write-arrow-e1'));
    await press(one(root, 'to-write-arrow-e7'));
    expect(dividerOf(card(root, 'e1'))).toEqual(line);
    expect(dividerOf(card(root, 'e2'))).toEqual(line);
  });

  it.each(['white', 'dark'])('%s: an open memory is a card: card colour, 1pt border, corner 14, 8pt padding, holding its row and strip', async (look) => {
    mockLook = look;
    const { root } = await draw(makeBacklog());
    const { panel } = colours();
    const open = card(root, 'e1');
    expect(flat(open)).toMatchObject({ backgroundColor: panel.solid, borderWidth: 1, borderColor: panel.line, borderRadius: 14 });
    const s = flat(open);
    expect(s.paddingLeft ?? s.paddingHorizontal ?? s.padding).toBe(8);
    expect(s.paddingRight ?? s.paddingHorizontal ?? s.padding).toBe(8);
    expect(s.paddingBottom ?? s.paddingVertical ?? s.padding).toBe(8);
    expect(open.findAll((n) => n.props.testID === 'to-write-row-e1').length).toBeGreaterThan(0);
    expect(open.findAll((n) => n.props.testID === 'to-write-strip-e1').length).toBeGreaterThan(0);
  });

  it('strip photos are 76 high with 5pt gaps; a memory with one photo keeps empty space for the rest', async () => {
    const { root } = await draw(makeBacklog());
    await press(one(root, 'to-write-arrow-e2'));
    for (const id of ['e1', 'e2']) {
      const row = one(root, `to-write-strip-row-${id}`);
      expect(flat(row)).toMatchObject({ flexDirection: 'row', gap: 5, height: 76 });
      expect(row.props.children).toHaveLength(3);
    }
    for (const i of [0, 1, 2]) expect(flat(one(root, `to-write-photo-e1-${i}`))).toMatchObject({ height: 76 });
    const slots = [].concat(one(root, 'to-write-strip-row-e2').props.children);
    expect(slots.map((c) => c.props.testID || null)).toEqual(['to-write-photo-e2-0', undefined, undefined].map((t) => t || null));
    for (const slot of slots) expect(StyleSheet.flatten(slot.props.style)).toMatchObject({ height: 76 });
  });

  it("the chevron keeps a 44pt touch and toggles only the strip; it is never inside the row's button", async () => {
    const { root } = await draw(makeBacklog());
    const arrow = one(root, 'to-write-arrow-e2');
    const s = flat(arrow);
    const slop = arrow.props.hitSlop || { top: 0, bottom: 0, left: 0, right: 0 };
    expect(s.width + slop.left + slop.right).toBeGreaterThanOrEqual(44);
    expect(s.height + slop.top + slop.bottom).toBeGreaterThanOrEqual(44);
    expect(one(root, 'to-write-memory-e2').findAll((n) => n.props.testID === 'to-write-arrow-e2')).toHaveLength(0);
  });
});

// 104 T008 (FR-007, FR-008; US1 scenarios 2 to 4; edge cases; research R4): each shown child draws
// its own 1.5pt segment from its top to its dot (full height when another child follows) and a 6pt dot
// level with its row's middle, in the indent gutter, hidden from screen readers.
describe('ToWriteList: connecting lines (104 FR-007, FR-008)', () => {
  const lineIds = (root) => [...new Set(root.findAll((n) => typeof n.type !== 'string' && /^to-write-line-/.test(n.props.testID || ''))
    .map((n) => n.props.testID))].sort();
  const dotIds = (root) => [...new Set(root.findAll((n) => typeof n.type !== 'string' && /^to-write-dot-/.test(n.props.testID || ''))
    .map((n) => n.props.testID))].sort();
  const line = (root, key) => flat(one(root, `to-write-line-${key}`));
  const dot = (root, key) => flat(one(root, `to-write-dot-${key}`));
  const dotMiddle = (root, key) => dot(root, key).top + 3;

  it('one segment and one dot per shown child, and none for what is hidden', async () => {
    const { root } = await draw(makeBacklog());
    // US open: Kansas and Illinois; Kansas open: e1 (open) and e2. Illinois, Jordan, Unknown, Skipped closed.
    const shown = [KANSAS, ILLINOIS, 'e1', 'e2'];
    expect(lineIds(root)).toEqual(shown.map((k) => `to-write-line-${k}`).sort());
    expect(dotIds(root)).toEqual(shown.map((k) => `to-write-dot-${k}`).sort());
  });

  it('a line starts at the top of each child; the last child\'s ends at its dot, the others run full height', async () => {
    const { root } = await draw(makeBacklog());
    // Kansas is followed by Illinois: full height.
    expect(line(root, KANSAS)).toMatchObject({ position: 'absolute', top: 0, bottom: 0 });
    expect(line(root, KANSAS).height).toBeUndefined();
    // Illinois is the last state: the line stops at its dot (4 above the row + half of 52).
    expect(line(root, ILLINOIS)).toMatchObject({ top: 0, height: 30 });
    expect(line(root, ILLINOIS).bottom).toBeUndefined();
    expect(dotMiddle(root, ILLINOIS)).toBe(30);
    expect(dotMiddle(root, KANSAS)).toBe(30);
    // e1 (open card: 4 margin + 1 border + half the 60 row) is followed by e2 (closed, the last).
    expect(line(root, 'e1')).toMatchObject({ top: 0, bottom: 0 });
    expect(dotMiddle(root, 'e1')).toBe(35);
    expect(line(root, 'e2')).toMatchObject({ top: 0, height: 30 });
    expect(dotMiddle(root, 'e2')).toBe(30);
  });

  it('the lines follow every open and close', async () => {
    const { root } = await draw(makeBacklog());
    await press(one(root, `to-write-group-${KANSAS}`));
    expect(lineIds(root)).toEqual([`to-write-line-${ILLINOIS}`, `to-write-line-${KANSAS}`]);
    await press(one(root, `to-write-group-${ILLINOIS}`));
    expect(lineIds(root)).toContain('to-write-line-e3');
    expect(line(root, 'e3')).toMatchObject({ top: 0, height: 30 });
    // Opening e3's strip moves its dot to the open card's row.
    await press(one(root, 'to-write-arrow-e3'));
    expect(dotMiddle(root, 'e3')).toBe(35);
    expect(line(root, 'e3').height).toBe(35);
    await press(one(root, 'to-write-group-country:US'));
    expect(lineIds(root)).toEqual([]);
    expect(dotIds(root)).toEqual([]);
  });

  it('draws none when a group is closed', async () => {
    const { root } = await draw(makeBacklog());
    for (const key of [AMMAN, 'e3', 'e5', 'e6']) {
      expect(has(root, `to-write-line-${key}`)).toBe(false);
      expect(has(root, `to-write-dot-${key}`)).toBe(false);
    }
  });

  it('lines and dots are hidden from screen readers and take no touches', async () => {
    const { root } = await draw(makeBacklog());
    const drawn = root.findAll((n) => typeof n.type !== 'string' && /^to-write-(line|dot)-/.test(n.props.testID || '') && n.props.style);
    expect(drawn.length).toBeGreaterThanOrEqual(8);
    for (const n of drawn) {
      expect(n.props.pointerEvents).toBe('none');
      expect(n.props.accessibilityElementsHidden).toBe(true);
      expect(n.props.importantForAccessibility).toBe('no-hide-descendants');
      expect(n.props.accessibilityRole).toBeUndefined();
      expect(n.findAllByType(Text)).toHaveLength(0);
    }
  });

  it.each(['white', 'dark'])('%s: 1.5pt lines and 6pt round dots in the connecting-line colour', async (look) => {
    mockLook = look;
    const { root } = await draw(makeBacklog());
    const { connector } = screenStyleColours(look).panel;
    for (const key of [KANSAS, ILLINOIS, 'e1', 'e2']) {
      expect(line(root, key)).toMatchObject({ position: 'absolute', width: 1.5, backgroundColor: connector });
      expect(dot(root, key)).toMatchObject({ position: 'absolute', width: 6, height: 6, borderRadius: 3, backgroundColor: connector });
    }
  });

  it('states sit 14 in with their line at 7; memories under a state 10 more with their line at 4 inside that', async () => {
    const { root } = await draw(makeBacklog());
    for (const key of [KANSAS, ILLINOIS]) {
      expect(flat(one(root, `to-write-branch-${key}`)).paddingLeft).toBe(14);
      expect(line(root, key).left).toBe(7);
      // The dot is centred on the line.
      expect(dot(root, key).left + 3).toBe(7 + 0.75);
    }
    for (const key of ['e1', 'e2']) {
      expect(flat(one(root, `to-write-branch-${key}`)).paddingLeft).toBe(10);
      expect(line(root, key).left).toBe(4);
      expect(dot(root, key).left + 3).toBe(4 + 0.75);
    }
    // Children containers carry no indent of their own now.
    expect(flat(one(root, 'to-write-children-country:US')).paddingLeft).toBeUndefined();
    expect(flat(one(root, `to-write-children-${KANSAS}`)).paddingLeft).toBeUndefined();
  });

  it('lines and dots stay in the indent gutter, clear of text, photos and controls', async () => {
    const { root } = await draw(makeBacklog());
    for (const [key, indent] of [[KANSAS, 14], [ILLINOIS, 14], ['e1', 10], ['e2', 10]]) {
      const l = line(root, key);
      const d = dot(root, key);
      expect(l.left + l.width).toBeLessThanOrEqual(indent);
      expect(d.left).toBeGreaterThanOrEqual(0);
      expect(d.left + d.width).toBeLessThanOrEqual(indent);
    }
  });

  it("a country's memories with no state sit on the country's line, at the state indent", async () => {
    const data = backlogData();
    data.places[0].memories.push(mem('e7', '2026-01-10', { ...US, city: 'Denver' }));
    const { root } = await draw(makeBacklog({ data }));
    expect(flat(one(root, 'to-write-branch-e7')).paddingLeft).toBe(14);
    expect(line(root, 'e7').left).toBe(7);
    const order = lineIds(root);
    expect(order).toContain('to-write-line-e7');
    // Whichever child is last under US ends at its dot; the others run on.
    const usChildren = one(root, 'to-write-children-country:US');
    const keys = usChildren.findAll((n) => typeof n.type !== 'string' && /^to-write-branch-/.test(n.props.testID || '') && n.props.style)
      .map((n) => n.props.testID.replace('to-write-branch-', ''))
      .filter((k) => k === KANSAS || k === ILLINOIS || k === 'e7');
    const last = keys[keys.length - 1];
    for (const k of keys) {
      if (k === last) expect(line(root, k).height).toBe(dotMiddle(root, k));
      else expect(line(root, k).bottom).toBe(0);
    }
  });

  it('Unknown location and Skipped memories sit on their heading\'s line', async () => {
    const { root } = await draw(makeBacklog());
    await press(one(root, 'to-write-group-unknown'));
    await press(one(root, 'to-write-group-skipped'));
    for (const key of ['e5', 'e6']) {
      expect(flat(one(root, `to-write-branch-${key}`)).paddingLeft).toBe(14);
      expect(line(root, key)).toMatchObject({ left: 7, top: 0, height: 30 });
      expect(dotMiddle(root, key)).toBe(30);
    }
  });
});

describe('ToWriteList: pictures (104 FR-009 to FR-012)', () => {
  const pic = (key, role, n) => ({
    kind: 'state', key, role,
    imageUrl: `https://upload.wikimedia.org/${n}.png`, thumbnailUrl: `https://upload.wikimedia.org/${n}-t.png`,
    creator: 'Someone', licenseName: 'Public domain', sourceUrl: `https://commons.wikimedia.org/wiki/File:${n}.png`,
  });
  const hidden = (node) => node.props.accessibilityElementsHidden === true
    && node.props.importantForAccessibility === 'no-hide-descendants';

  it("a state's flag comes before its seal; shown whole", async () => {
    const data = backlogData({ pictures: [KANSAS_SEAL, pic('US/Kansas', 'flag', 'kansas-flag')] });
    const { root } = await draw(makeBacklog({ data }));
    const images = one(root, `to-write-picture-${KANSAS}`).findAllByType(Image);
    expect(images).toHaveLength(1);
    expect(images[0].props.source).toEqual({ uri: 'https://upload.wikimedia.org/kansas-flag-t.png' });
    expect(images[0].props.resizeMode).toBe('contain');
    expect(flat(images[0])).toMatchObject({ width: 36, height: 36 });
  });

  it('a state picture that fails to load becomes the initials tile, in the same 36pt box', async () => {
    const { root } = await draw(makeBacklog());
    const box = () => one(root, `to-write-picture-${KANSAS}`);
    const image = box().findByType(Image);
    expect(has(root, `to-write-initials-${KANSAS}`)).toBe(false);
    await act(async () => { image.props.onError({ nativeEvent: { error: 'gone' } }); });
    expect(box().findAllByType(Image)).toHaveLength(0);
    expect(has(root, `to-write-initials-${KANSAS}`)).toBe(true);
    expect(box().findAllByType(Text).map((t) => t.props.children)).toEqual(['KS']);
    expect(flat(box())).toMatchObject({ width: 36, height: 36 });
    // Other states are untouched, and the failure is kept across a close and open.
    await press(one(root, 'to-write-group-country:US'));
    await press(one(root, 'to-write-group-country:US'));
    expect(has(root, `to-write-initials-${KANSAS}`)).toBe(true);
  });

  it('a re-read bringing a different picture for that state tries it again; the failed one stays a tile', async () => {
    const backlog = makeBacklog();
    const { root, nav } = await draw(backlog);
    const box = () => one(root, `to-write-picture-${KANSAS}`);
    await act(async () => { box().findByType(Image).props.onError({ nativeEvent: { error: 'gone' } }); });
    expect(has(root, `to-write-initials-${KANSAS}`)).toBe(true);
    // Same picture on a re-read: still the tile.
    await redraw({ ...backlog, data: backlogData() }, nav);
    expect(has(root, `to-write-initials-${KANSAS}`)).toBe(true);
    // A new picture for Kansas: shown.
    const newer = { ...KANSAS_SEAL, thumbnailUrl: 'https://upload.wikimedia.org/kansas-new-t.png' };
    await redraw({ ...backlog, data: backlogData({ pictures: [newer] }) }, nav);
    expect(has(root, `to-write-initials-${KANSAS}`)).toBe(false);
    expect(box().findByType(Image).props.source).toEqual({ uri: newer.thumbnailUrl });
    // And the one that failed is still a tile if it comes back.
    await redraw({ ...backlog, data: backlogData() }, nav);
    expect(has(root, `to-write-initials-${KANSAS}`)).toBe(true);
  });

  it('a country code with no built-in flag shows the code in a 40pt tile', async () => {
    const data = backlogData({ places: [{ placeId: 'p', placeName: 'x', memories: [mem('q1', '2026-11-01', { countryCode: 'QQ', country: 'Qland' })] }] });
    const { root } = await draw(makeBacklog({ data }));
    const tile = one(root, 'to-write-initials-country:QQ');
    const { panel } = screenStyleColours(mockLook);
    expect(flat(tile)).toMatchObject({ width: 40, height: 40, borderRadius: 9, backgroundColor: panel.tile });
    expect(tile.findAllByType(Text).map((t) => t.props.children)).toEqual(['QQ']);
    expect(flat(tile.findByType(Text))).toMatchObject({ fontSize: 13, fontWeight: '700', color: panel.tileInk });
    expect(one(root, 'to-write-picture-country:QQ').findAllByType(Image)).toHaveLength(0);
  });

  it('a country with no code shows the first two letters of its name', async () => {
    const data = backlogData({ places: [{ placeId: 'p', placeName: 'x', memories: [mem('n1', '2026-11-01', { country: 'narnia' })] }] });
    const { root } = await draw(makeBacklog({ data }));
    const tile = one(root, 'to-write-initials-country:narnia');
    expect(tile.findAllByType(Text).map((t) => t.props.children)).toEqual(['NA']);
  });

  it('pictures, tiles and the pin are hidden from screen readers; headers keep their names', async () => {
    const { root } = await draw(makeBacklog());
    for (const id of ['to-write-picture-country:US', 'to-write-picture-country:JO', `to-write-picture-${KANSAS}`, `to-write-picture-${ILLINOIS}`, 'to-write-pin']) {
      const node = one(root, id);
      let up = node;
      while (up && !hidden(up)) up = up.parent;
      expect(up).toBeTruthy();
    }
    expect(one(root, `to-write-group-${KANSAS}`).props.accessibilityLabel).toBe('Kansas, 2 memories');
    expect(one(root, 'to-write-group-unknown').props.accessibilityLabel).toBe('Unknown location, 1 memory');
  });
});

// 104 T011 (FR-017; US3): accessibility and large text on the redrawn list: labels and states as today,
// 44pt touch areas, decoration hidden, names that wrap.
describe('ToWriteList: accessibility and text size (104 FR-017)', () => {
  const hiddenUp = (node) => {
    for (let up = node; up; up = up.parent) {
      if (up.props && up.props.accessibilityElementsHidden === true && up.props.importantForAccessibility === 'no-hide-descendants') return true;
    }
    return false;
  };
  const slopOf = (node) => ({ top: 0, bottom: 0, left: 0, right: 0, ...(node.props.hitSlop || {}) });
  const reach = (node) => {
    const s = flat(node);
    const slop = slopOf(node);
    return {
      h: Math.max(s.height || 0, s.minHeight || 0) + slop.top + slop.bottom,
      w: Math.max(s.width || 0, s.minWidth || 0) + slop.left + slop.right,
    };
  };
  const expanded = (node) => node.props.accessibilityState && node.props.accessibilityState.expanded;

  it('every group header is a button named "<name>, <count text>" with an expanded state that follows open and close', async () => {
    const { root } = await draw(makeBacklog());
    const expected = {
      'country:US': 'United States, 3 memories • 2 states',
      'country:JO': null,
      [KANSAS]: 'Kansas, 2 memories',
      unknown: 'Unknown location, 1 memory',
      skipped: null,
    };
    for (const key of Object.keys(expected)) {
      const header = one(root, `to-write-group-${key}`);
      expect(header.props.accessibilityRole).toBe('button');
      const node = buildToWriteTree(backlogData(), { today: todayCivil() });
      const find = (list) => list.reduce((hit, n) => hit || (n.key === key ? n : find(n.children || [])), null);
      const n = find(node);
      expect(header.props.accessibilityLabel).toBe(`${n.label}, ${n.countText}`);
      if (expected[key]) expect(header.props.accessibilityLabel).toBe(expected[key]);
    }
    for (const key of ['country:US', 'unknown', 'skipped', KANSAS]) {
      const was = expanded(one(root, `to-write-group-${key}`));
      expect(typeof was).toBe('boolean');
      await press(one(root, `to-write-group-${key}`));
      expect(expanded(one(root, `to-write-group-${key}`))).toBe(!was);
      await press(one(root, `to-write-group-${key}`));
      expect(expanded(one(root, `to-write-group-${key}`))).toBe(was);
    }
  });

  it('a memory row is named "Write <date>, <place line>"; its chevron "Show photos / Hide photos, <date>" with its expanded state', async () => {
    const { root } = await draw(makeBacklog());
    const node = buildToWriteTree(backlogData(), { today: todayCivil() })[0].children[0].children[1];
    expect(one(root, 'to-write-memory-e2').props.accessibilityLabel).toBe(`Write ${node.dateText}, ${node.metaText}`);
    expect(one(root, 'to-write-memory-e2').props.accessibilityRole).toBe('button');
    let arrow = one(root, 'to-write-arrow-e2');
    expect(arrow.props.accessibilityLabel).toBe(`Show photos, ${node.dateText}`);
    expect(expanded(arrow)).toBe(false);
    await press(arrow);
    arrow = one(root, 'to-write-arrow-e2');
    expect(arrow.props.accessibilityLabel).toBe(`Hide photos, ${node.dateText}`);
    expect(expanded(arrow)).toBe(true);
  });

  it('photos in the strip are named "Write <date>, photo N"', async () => {
    const { root } = await draw(makeBacklog());
    const node = buildToWriteTree(backlogData(), { today: todayCivil() })[0].children[0].children[0];
    for (let i = 0; i < 3; i += 1) {
      const photo = one(root, `to-write-photo-e1-${i}`);
      expect(photo.props.accessibilityRole).toBe('button');
      expect(photo.props.accessibilityLabel).toBe(`Write ${node.dateText}, photo ${i + 1}`);
    }
  });

  it('every header, memory row, chevron and strip photo keeps a touch area of 44pt or more', async () => {
    const { root } = await draw(makeBacklog());
    await press(one(root, 'to-write-group-skipped'));
    await press(one(root, 'to-write-group-unknown'));
    const groups = root.findAll((n) => typeof n.type !== 'string' && /^to-write-group-/.test(n.props.testID || '') && n.props.accessibilityRole);
    expect(groups.length).toBeGreaterThanOrEqual(5);
    for (const g of groups) expect(reach(g).h).toBeGreaterThanOrEqual(44);
    // A memory's button fills its row, which is at least 44 high.
    for (const id of ['e1', 'e2', 'e6']) {
      expect(flat(one(root, `to-write-row-${id}`)).minHeight).toBeGreaterThanOrEqual(44);
      expect(flat(one(root, `to-write-memory-${id}`)).alignSelf).toBe('stretch');
      const arrow = one(root, `to-write-arrow-${id}`);
      expect(reach(arrow).h).toBeGreaterThanOrEqual(44);
      expect(reach(arrow).w).toBeGreaterThanOrEqual(44);
    }
    for (const key of ['country:US', KANSAS, 'unknown', 'skipped']) {
      const box = flat(one(root, `to-write-chevron-${key}`));
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    for (let i = 0; i < 3; i += 1) expect(reach(one(root, `to-write-photo-e1-${i}`)).h).toBeGreaterThanOrEqual(44);
  });

  it('flags, seals, initials tiles and the pin are hidden from screen readers, as are lines and dots', async () => {
    const data = backlogData({ places: [{ placeId: 'p', placeName: 'x', memories: [
      mem('q1', '2026-11-01', { countryCode: 'QQ', country: 'Qland', region: 'Zed', city: 'Zz' }),
      mem('n1', '2026-10-01', { country: 'narnia' }),
      mem('e1', '2026-11-28', { ...US, region: 'Kansas', city: 'Lenexa' }),
      mem('u1', '2026-09-01', {}, { placeName: null }),
    ] }] });
    const { root } = await draw(makeBacklog({ data }));
    await press(one(root, 'to-write-group-unknown'));
    const ids = root.findAll((n) => typeof n.type !== 'string'
      && /^to-write-(picture|initials|pin|line|dot)/.test(n.props.testID || ''));
    const seen = new Set(ids.map((n) => n.props.testID));
    for (const want of ['to-write-picture-country:US', 'to-write-picture-country:QQ', 'to-write-initials-country:QQ',
      'to-write-initials-country:narnia', `to-write-picture-${KANSAS}`, 'to-write-pin', 'to-write-picture-skipped',
      `to-write-line-${KANSAS}`, `to-write-dot-${KANSAS}`, 'to-write-line-e1', 'to-write-dot-e1']) {
      expect(seen.has(want)).toBe(true);
    }
    for (const n of ids) expect(hiddenUp(n)).toBe(true);
    for (const n of root.findAllByType(Image)) {
      if (/^https:\/\/cdn\.test\//.test((n.props.source || {}).uri || '')) continue; // memory photos are inside buttons with names
      expect(hiddenUp(n)).toBe(true);
    }
  });

  it('names, counts, dates and place lines have no line limit, so they wrap at large text sizes', async () => {
    const longState = 'Schleswig-Holstein-Sonderburg-Glücksburg-und-Augustenburg Region with a Very Long Name';
    const longCountry = 'The Democratic Republic of the Extraordinarily Long Country Name';
    const longCity = 'Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch-on-the-Water';
    const data = backlogData({ places: [{ placeId: 'p', placeName: 'x', memories: [
      mem('L1', '2026-11-28', { countryCode: 'ZZ', country: longCountry, region: longState, city: longCity }),
      mem('u1', '2026-09-01', {}, { placeName: null }),
    ] }] });
    const { root } = await draw(makeBacklog({ data }));
    await press(one(root, 'to-write-group-skipped'));
    await press(one(root, 'to-write-group-unknown'));
    const shown = texts(root);
    expect(shown).toContain(longCountry);
    expect(shown).toContain(longState);
    expect(shown.some((t) => t.includes(longCity))).toBe(true);
    // (The one-line "Put back" button label is today's Pill, not a name.)
    const inPill = (t) => { for (let up = t.parent; up; up = up.parent) if (up.props && up.props.testID === 'frame-pill') return true; return false; };
    const inInitials = (t) => { for (let up = t.parent; up; up = up.parent) if (up.props && typeof up.props.testID === 'string' && up.props.testID.startsWith('to-write-initials-')) return true; return false; };
    // The initials tile letters are decoration in a fixed tile: they carry a 1.3 cap so they cannot spill out.
    const tileLetters = root.findAllByType(Text).filter(inInitials);
    expect(tileLetters.length).toBeGreaterThan(0);
    for (const t of tileLetters) expect(t.props.maxFontSizeMultiplier).toBe(1.3);
    for (const t of root.findAllByType(Text).filter((x) => !inPill(x) && !inInitials(x))) {
      expect(t.props.numberOfLines).toBeUndefined();
      expect(t.props.ellipsizeMode).toBeUndefined();
      expect(t.props.adjustsFontSizeToFit).toBeFalsy();
      // Large system text is honoured: no text opts out of scaling or caps it low.
      expect(t.props.allowFontScaling).not.toBe(false);
      if (t.props.maxFontSizeMultiplier !== undefined) expect(t.props.maxFontSizeMultiplier).toBeGreaterThanOrEqual(2);
    }
    // The title containers share the row and shrink, so names wrap; the chevron keeps its own 44pt box.
    const titles = root.findAll((n) => typeof n.type === 'string' && n.type === 'View' && flat(n).flex === 1 && n.findAllByType(Text).length === 2);
    expect(titles.length).toBeGreaterThanOrEqual(2);
    expect(flat(one(root, `to-write-chevron-country:ZZ`)).width).toBe(44);
  });
});

describe('ToWriteList: source', () => {
  it('has no colour literals and no Home-only assumptions', () => {
    const fs = require('fs');
    const path = require('path');
    for (const file of fs.readdirSync(path.join(__dirname, '..')).filter((f) => /^ToWrite.*\.js$/.test(f))) {
      const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
      expect(source).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|'transparent'/i);
      expect(source).not.toMatch(/'Home'|HomeScreen|NewHome/);
    }
  });
});
