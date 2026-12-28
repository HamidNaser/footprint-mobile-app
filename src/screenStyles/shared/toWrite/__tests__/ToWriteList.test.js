/**
 * 086 T018 (FR-024 to FR-028, FR-030, FR-034 to FR-036, FR-042, FR-044; US3 scenarios 1, 2, 4;
 * research R7): the shared phone To write list.
 *
 * Drawn from `useStoryBacklog`'s result: the intro line, countries (flag), states or regions (seal
 * or the Places state drawing), Unknown location (pin) and Skipped, as cards that open and close
 * on their header. The newest country, its newest state and the newest memory start open, and the
 * open cards are kept across re-reads. A memory's arrow shows up to three photos; the row or a
 * photo opens today's writing page. Put back on skipped memories, no Skip. Loading, error, empty
 * and notices; the seal credits link; no connecting lines; FR-042's sizes; White and Dark.
 */
let mockLook = 'white';
let mockCover = '#0066ad';

jest.mock('../../../../theme/LookProvider', () => ({
  useLook: () => ({ look: mockLook, palette: require('../../../../theme/palettes').palettes[mockLook] }),
}));
jest.mock('../../../../hooks/useCoverColour', () => ({ useCoverColour: () => mockCover }));
jest.mock('../../../../api/StoryBacklogApi', () => ({ unskipStory: jest.fn(), getStoryBacklog: jest.fn() }));
jest.mock('../../../../services/openMemoryToWrite', () => ({ openMemoryToWrite: jest.fn() }));
jest.mock('../../../../components/media/DerivativeImage', () => () => null);

import React from 'react';
import { ActivityIndicator, Linking, Modal, ScrollView, StyleSheet, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import ToWriteListDefault, {
  ToWriteList, INTRO, LOAD_ERROR, NOTHING_IMPORTED, NOTHING_LEFT, OPEN_FAILED, PUT_BACK_FAILED,
} from '../ToWriteList';
import { buildToWriteTree, todayCivil } from '../toWriteTree';
import { REFRESH_FAILED } from '../useStoryBacklog';
import { unskipStory } from '../../../../api/StoryBacklogApi';
import { openMemoryToWrite } from '../../../../services/openMemoryToWrite';
import { writeParams } from '../../../../services/storyBacklogSession';
import { screenStyleColours } from '../../../../theme/screenStyleColours';
import PlacePicture from '../../../../components/places/PlacePicture';
import { countryFlag } from '../../../../utils/countryFlag';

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
    const flag = one(root, 'to-write-picture-country:US');
    expect(flag.type).toBe(PlacePicture.type); // memo()
    expect(flag.props.items).toEqual([{ type: 'flag', flag: countryFlag('US'), countryCode: 'US' }]);
  });

  it('draws a state with its seal, falling back to the Places state drawing, or the drawing alone', async () => {
    const { root } = await draw(makeBacklog());
    expect(one(root, `to-write-picture-${KANSAS}`).props.items).toEqual([
      { type: 'picture', url: KANSAS_SEAL.thumbnailUrl },
      { type: 'drawing', drawing: 'state' },
    ]);
    expect(one(root, `to-write-picture-${ILLINOIS}`).props.items).toEqual([{ type: 'drawing', drawing: 'state' }]);
    expect(one(root, `to-write-group-${KANSAS}`).findAllByType(Text).map((t) => t.props.children))
      .toEqual(expect.arrayContaining(['Kansas', '2 memories']));
  });

  it('draws a memory with its thumbnail, date and "City · N photos"', async () => {
    const { root } = await draw(makeBacklog());
    const node = buildToWriteTree(backlogData(), { today: todayCivil() })[0].children[0].children[0];
    const row = one(root, 'to-write-memory-e1');
    expect(row.findAllByType(Text).map((t) => t.props.children)).toEqual([node.dateText, 'Lenexa · 12 photos']);
    const thumb = one(root, 'to-write-thumb-e1');
    expect(thumb.props.source).toEqual({ uri: 'https://cdn.test/e1-1.jpg' });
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

  it('draws no connecting lines', async () => {
    const { root } = await draw(makeBacklog());
    const { connector } = screenStyleColours('white', mockCover).panel;
    const used = root.findAll((n) => typeof n.type !== 'string' && n.props.style)
      .map((n) => flat(n))
      .filter((s) => Object.values(s).includes(connector));
    expect(used).toHaveLength(0);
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

  it('has no credits link when no seal is drawn', async () => {
    const { root } = await draw(makeBacklog());
    await press(one(root, 'to-write-group-country:US'));
    expect(has(root, 'to-write-credits-link')).toBe(false);
    await redraw(makeBacklog({ data: backlogData({ pictures: [] }) }), navigation());
    expect(has(root, 'to-write-credits-link')).toBe(false);
  });
});

describe('ToWriteList: look (FR-042)', () => {
  const colours = () => screenStyleColours(mockLook, mockCover);

  it('cards: 1px line, 11px corners, card gradient, 5px apart; open: 1.5px strong edge, no fill', async () => {
    const { root } = await draw(makeBacklog());
    const { panel, transparent } = colours();
    const closed = one(root, 'to-write-card-country:JO');
    expect(flat(closed)).toMatchObject({ borderWidth: 1, borderRadius: 11, borderColor: panel.line, marginBottom: 5 });
    const gradient = closed.findAll((n) => n.props.testID === 'frame-gradient' && typeof n.type !== 'string');
    expect(gradient.length).toBeGreaterThanOrEqual(1);
    expect(closed.props.children.filter(Boolean)[0].props.colors).toEqual(panel.card);

    const open = one(root, 'to-write-card-country:US');
    expect(flat(open)).toMatchObject({ borderWidth: 1.5, borderRadius: 11, borderColor: panel.strongEdge, backgroundColor: transparent });
    const ownGradient = open.props.children.filter(Boolean).filter((c) => c.props && c.props.colors);
    expect(ownGradient).toHaveLength(0);
  });

  it('header: at least 52 high, 8px 9px padding, 10px gap; title 13 semibold; second line 11 at 72%', async () => {
    const { root } = await draw(makeBacklog());
    const header = one(root, 'to-write-group-country:JO');
    expect(flat(header)).toMatchObject({ minHeight: 52, paddingVertical: 8, paddingHorizontal: 9, gap: 10 });
    const [title, second] = header.findAllByType(Text).slice(-2); // after the flag
    expect(flat(title)).toMatchObject({ fontSize: 13, fontWeight: '600' });
    expect(flat(second)).toMatchObject({ fontSize: 11, opacity: 0.72 });
  });

  it('round 27px arrow in the selected colour, chevron up open and down closed', async () => {
    const { root } = await draw(makeBacklog());
    const { panel } = colours();
    const openArrow = one(root, 'to-write-chevron-country:US');
    expect(flat(openArrow)).toMatchObject({ width: 27, height: 27, borderRadius: 13.5, backgroundColor: panel.selected });
    expect(icon(openArrow, 'icon-chevron-up')).toBe(true);
    expect(icon(one(root, 'to-write-chevron-country:JO'), 'icon-chevron-down')).toBe(true);
    expect(flat(one(root, 'to-write-arrow-e2'))).toMatchObject({ width: 27, height: 27, borderRadius: 13.5, backgroundColor: panel.selected });
  });

  it('flag 30 round, seal 30, thumbnail 44 x 40, strip three columns, 5px gap, 56 high; 6px indent', async () => {
    const { root } = await draw(makeBacklog());
    expect(flat(one(root, 'to-write-picture-country:US'))).toMatchObject({ width: 30, height: 30, borderRadius: 15 });
    expect(flat(one(root, `to-write-picture-${KANSAS}`))).toMatchObject({ width: 30, height: 30 });
    expect(flat(one(root, 'to-write-thumb-e1'))).toMatchObject({ width: 44, height: 40 });
    const strip = one(root, 'to-write-strip-row-e1');
    expect(flat(strip)).toMatchObject({ flexDirection: 'row', gap: 5, height: 56 });
    expect(strip.props.children).toHaveLength(3);
    expect(flat(one(root, 'to-write-children-country:US'))).toMatchObject({ paddingHorizontal: 6 });
  });

  it.each(['white', 'dark'])('%s: colours from the frame, every Text coloured, no light card on Dark', async (look) => {
    mockLook = look;
    const { root } = await draw(makeBacklog());
    const { panel } = colours();
    for (const t of root.findAllByType(Text)) expect(flat(t).color).toBeTruthy();
    const gradients = root.findAll((n) => typeof n.type !== 'string' && Array.isArray(n.props.colors));
    expect(gradients.length).toBeGreaterThan(0);
    for (const g of gradients) expect(g.props.colors).toEqual(panel.card);
    if (look === 'dark') expect(panel.card[0]).toBe(panel.card[1]);
    expect(flat(one(root, 'to-write-card-country:US')).borderColor).toBe(panel.strongEdge);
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
