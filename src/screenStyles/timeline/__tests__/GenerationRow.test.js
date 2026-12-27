// 094 T007 (FR-010, FR-011, FR-013, US1-3, US1-4; research R3): one Generations year in New.
// `GenerationRow` wraps T006's `RailRow` (pill = the year, chip = momentCount, chosen) and puts the
// year's pictures in the card: up to three `DerivativeImage`s in three equal columns, unused ones
// blank, no face mark and no count badge. No picture: one full-width slot, quill + "Written, no
// photos". Exactly one picture that reports unavailable / loadFailed / failed: its slot widens to
// the card's width without remounting the image, and a failed one shows today's words (and for the
// owner the reason, "Try again", "Download original" and the retry error, through `FailedTile`).
// testID `year-row-Y`, label and tap exactly as today's `YearList` row.
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { screenStyleColours } from '../../../theme/screenStyleColours';
import { PHOTO_UNAVAILABLE } from '../../../components/media/DerivativeImage';

let mockLook = 'white';
const mockCover = '#0066ad';
const mockMounts = [];

jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: mockLook, palette: require('../../../theme/palettes').palettes[mockLook] }),
}));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => mockCover }));
// A bare host element that keeps its props (as YearList.test.js does), and records each mount so
// a test can tell a restyle from a remount.
jest.mock('../../../components/media/DerivativeImage', () => {
  const actual = jest.requireActual('../../../components/media/DerivativeImage');
  const R = require('react');
  function MockDerivativeImage(props) {
    R.useEffect(() => { mockMounts.push(props.media?.id); }, []);
    return R.createElement('DerivativeImage', props);
  }
  return { __esModule: true, ...actual, default: MockDerivativeImage };
});

const { GenerationRow } = require('../GenerationRow');

const media = (id, extra) => ({ id, thumbnailUrl: `https://example.test/${id}.jpg`, ...extra });
const row = (overrides) => ({ year: 2018, momentCount: 2, previewMedia: [media('a'), media('b')], ...overrides });

const mount = (el) => { let t; act(() => { t = renderer.create(el); }); return t; };
const styleOf = (node) => StyleSheet.flatten(node.props.style) || {};
const hosts = (t, id) => t.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const one = (t, id) => { const found = hosts(t, id); expect(found).toHaveLength(1); return found[0]; };
const images = (t) => t.root.findAllByType('DerivativeImage');
const texts = (t) => t.root.findAll((n) => n.type === Text).map((n) => [].concat(n.props.children).join(''));
const te = () => screenStyleColours(mockLook, mockCover).te;
const report = (t, status, index = 0) => act(() => { images(t)[index].props.onStateChange(status); });
// The innermost element with the row's testID and onPress: the Pressable (RailRow, its parent, also matches).
const pressable = (t) => t.root.findAll((n) => n.props.testID === 'year-row-2018' && typeof n.props.onPress === 'function').pop();

beforeEach(() => { mockMounts.length = 0; });
afterEach(() => { mockLook = 'white'; });

describe('the row (as today)', () => {
  it('testID year-row-Y, today\'s label, the year in the pill and momentCount in the chip (US1-3)', () => {
    const t = mount(<GenerationRow row={row({ momentCount: 87 })} />);
    const node = pressable(t);
    expect(node.props.accessibilityLabel).toBe('2018, 87 memories');
    expect(node.props.accessibilityRole).toBe('button');
    expect(one(t, 'timeline-period-label').props.children).toBe('2018');
    expect(one(t, 'timeline-count-chip-label').props.children).toBe('87');
  });

  it('one memory: the label says "memory"', () => {
    const t = mount(<GenerationRow row={row({ momentCount: 1, previewMedia: [] })} />);
    expect(pressable(t).props.accessibilityLabel).toBe('2018, 1 memory');
  });

  it('tapping the row calls onSelectYear with the year', () => {
    const onSelectYear = jest.fn();
    const t = mount(<GenerationRow row={row()} onSelectYear={onSelectYear} />);
    act(() => { pressable(t).props.onPress(); });
    expect(onSelectYear).toHaveBeenCalledWith(2018);
  });

  it('chosen and first/last pass through to the rail row', () => {
    const t = mount(<GenerationRow row={row()} chosen isFirst isLast />);
    expect(styleOf(one(t, 'timeline-period-pill')).backgroundColor).toBe(te().filledPill);
    expect(hosts(t, 'timeline-rail-segment')).toHaveLength(0);
  });
});

describe('pictures (FR-013)', () => {
  it.each([[1], [2], [3]])('%i preview(s): that many images in three equal columns, the rest blank', (n) => {
    const previews = ['a', 'b', 'c'].slice(0, n).map((id) => media(id));
    const t = mount(<GenerationRow row={row({ previewMedia: previews })} />);
    expect(images(t).map((i) => i.props.media.id)).toEqual(previews.map((m) => m.id));
    [0, 1, 2].forEach((i) => {
      const cell = one(t, `year-2018-cell-${i}`);
      expect(styleOf(cell)).toMatchObject({ flex: 1, height: 64, borderRadius: 8 });
      expect(cell.findAllByType('DerivativeImage')).toHaveLength(i < n ? 1 : 0);
      if (i >= n) {
        expect(styleOf(cell).backgroundColor).toBeUndefined();
        expect(styleOf(cell).borderWidth).toBeUndefined();
      }
    });
    expect(styleOf(one(t, 'year-2018-cells'))).toMatchObject({ flexDirection: 'row', gap: 4 });
  });

  it('more than three previews: only the first three', () => {
    const t = mount(<GenerationRow row={row({ previewMedia: ['a', 'b', 'c', 'd'].map((id) => media(id)) })} />);
    expect(images(t).map((i) => i.props.media.id)).toEqual(['a', 'b', 'c']);
  });

  it('no face mark and no count badge on the pictures; the image fills its cell', () => {
    const t = mount(<GenerationRow row={row()} />);
    expect(hosts(t, 'year-2018-count')).toHaveLength(0);
    expect(t.root.findAll((n) => n.props.avatar !== undefined || n.props.src !== undefined)).toHaveLength(0);
    images(t).forEach((i) => expect(styleOf(i)).toMatchObject({ width: '100%', height: 64 }));
  });

  it.each(['white', 'dark'])('%s, US1-4: no preview: one full-width slot, quill + "Written, no photos", opens on tap', (look) => {
    mockLook = look;
    const onSelectYear = jest.fn();
    const t = mount(<GenerationRow row={row({ previewMedia: [] })} onSelectYear={onSelectYear} />);
    expect(images(t)).toHaveLength(0);
    expect(hosts(t, 'year-2018-cell-0')).toHaveLength(0);
    const slot = one(t, 'year-2018-written');
    expect(styleOf(slot)).toMatchObject({
      flex: 1, minHeight: 44, borderRadius: 8, borderWidth: 1, borderColor: te().border,
      backgroundColor: te().emptySlot, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center',
    });
    expect(slot.findAll((n) => n.props.testID === 'icon-quill').length).toBeGreaterThan(0);
    const words = slot.findAllByType(Text)[0];
    expect(words.props.children).toBe('Written, no photos');
    expect(styleOf(words)).toMatchObject({ color: te().quiet, fontSize: 13 });
    act(() => { pressable(t).props.onPress(); });
    expect(onSelectYear).toHaveBeenCalledWith(2018);
  });

  it('previewMedia missing altogether reads as written', () => {
    const t = mount(<GenerationRow row={row({ previewMedia: undefined })} />);
    one(t, 'year-2018-written');
  });
});

describe('exactly one preview: picture states (research R3)', () => {
  it.each(['unavailable', 'loadFailed', 'failed'])('%s widens the slot to the card width without remounting the image', (status) => {
    const t = mount(<GenerationRow row={row({ previewMedia: [media('a')] })} />);
    expect(hosts(t, 'year-2018-cell-1')).toHaveLength(1);
    report(t, status);
    expect(hosts(t, 'year-2018-cell-1')).toHaveLength(0);
    expect(hosts(t, 'year-2018-cell-2')).toHaveLength(0);
    const cell = one(t, 'year-2018-cell-0');
    expect(styleOf(cell)).toMatchObject({
      flex: 1, minHeight: 64, borderRadius: 8, borderWidth: 1, borderColor: te().border, backgroundColor: te().emptySlot,
    });
    expect(styleOf(cell).height).toBeUndefined();
    expect(cell.findAllByType('DerivativeImage')).toHaveLength(1);
    expect(mockMounts).toEqual(['a']);
  });

  it.each(['pending', 'uploadFailed', 'loading', 'loaded'])('%s keeps its column', (status) => {
    const t = mount(<GenerationRow row={row({ previewMedia: [media('a')] })} />);
    report(t, status);
    expect(styleOf(one(t, 'year-2018-cell-0'))).toMatchObject({ flex: 1, height: 64 });
    expect(hosts(t, 'year-2018-cell-1')).toHaveLength(1);
    expect(hosts(t, 'year-2018-cell-2')).toHaveLength(1);
  });

  it('a retry that goes back to pending narrows it again, still without remounting', () => {
    const t = mount(<GenerationRow row={row({ previewMedia: [media('a')] })} />);
    report(t, 'failed');
    report(t, 'pending');
    expect(styleOf(one(t, 'year-2018-cell-0')).height).toBe(64);
    expect(hosts(t, 'year-2018-cell-1')).toHaveLength(1);
    expect(mockMounts).toEqual(['a']);
  });

  it('review fix 1: [A] fails, refresh to [B, A] (B loads), then [B]: cell 0 is narrow, not stale', () => {
    const t = mount(<GenerationRow row={row({ previewMedia: [media('a')] })} />);
    report(t, 'failed');
    act(() => { t.update(<GenerationRow row={row({ previewMedia: [media('b'), media('a')] })} />); });
    report(t, 'loaded', 0);
    act(() => { t.update(<GenerationRow row={row({ previewMedia: [media('b')] })} />); });
    expect(styleOf(one(t, 'year-2018-cell-0'))).toMatchObject({ flex: 1, height: 64 });
    expect(hosts(t, 'year-2018-cell-1')).toHaveLength(1);
  });

  it('review fix 1, reverse: [A] loads, refresh to [B, A] (B fails), then [B]: cell 0 widens', () => {
    const t = mount(<GenerationRow row={row({ previewMedia: [media('a')] })} />);
    report(t, 'loaded');
    act(() => { t.update(<GenerationRow row={row({ previewMedia: [media('b'), media('a')] })} />); });
    report(t, 'failed', 0);
    expect(styleOf(one(t, 'year-2018-cell-0')).height).toBe(64);
    act(() => { t.update(<GenerationRow row={row({ previewMedia: [media('b')] })} />); });
    expect(styleOf(one(t, 'year-2018-cell-0')).minHeight).toBe(64);
    expect(hosts(t, 'year-2018-cell-1')).toHaveLength(0);
  });

  it('with two or three previews a failed one keeps its column (only a lone picture can widen)', () => {
    const t = mount(<GenerationRow row={row()} />);
    report(t, 'failed', 0);
    expect(images(t)[1].props.onStateChange).toBeUndefined();
    images(t).forEach((i) => expect(typeof i.props.renderFailed).toBe('function'));
    [0, 1, 2].forEach((i) => expect(styleOf(one(t, `year-2018-cell-${i}`))).toMatchObject({ flex: 1, height: 64 }));
  });
});

describe('renderFailed: today\'s words and the owner\'s actions', () => {
  const failedArgs = (extra) => ({
    style: { width: '100%' },
    media: media('a', { originalUrl: 'https://example.test/a-original.jpg' }),
    tryAgain: jest.fn(),
    retrying: false,
    retryError: null,
    hostTakesActions: false,
    ...extra,
  });
  const renderFailedOf = (t) => images(t)[0].props.renderFailed;

  it('anyone but the owner: "Photo unavailable", no actions', () => {
    const t = mount(<GenerationRow row={row({ previewMedia: [media('a')] })} />);
    const failed = mount(renderFailedOf(t)(failedArgs({ failureReason: undefined })));
    expect(texts(failed)).toEqual([PHOTO_UNAVAILABLE]);
    // Review fix 2: the same fill and text roles as DerivativeImage's own "Photo unavailable" plate.
    const palette = require('../../../theme/palettes').palettes[mockLook];
    expect(styleOf(one(failed, 'media-failed')).backgroundColor).toBe(palette.fillPlateOnPanel);
    expect(styleOf(failed.root.findAllByType(Text)[0])).toMatchObject({ color: palette.textSecondary, fontSize: 12 });
    expect(failed.root.findAll((n) => n.props.accessibilityRole === 'button')).toHaveLength(0);
    failed.root.findAllByType(Text).forEach((n) => expect(styleOf(n).color).toBeTruthy());
  });

  it('the owner: today\'s FailedTile with the reason, Try again, Download original and the retry error', () => {
    const t = mount(<GenerationRow row={row({ previewMedia: [media('a')] })} />);
    const args = failedArgs({ failureReason: 'corrupt', retryError: new Error('x') });
    const failed = mount(renderFailedOf(t)(args));
    const words = texts(failed);
    expect(words).toEqual(expect.arrayContaining([
      "This photo couldn't be prepared", 'file damaged', 'Try again', 'Download original',
      "Couldn't try again just now. Please try later.",
    ]));
    const tryAgain = failed.root.findAll((n) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function')[0];
    act(() => { tryAgain.props.onPress(); });
    expect(args.tryAgain).toHaveBeenCalled();
  });

  it('renderFailed is stable across renders (DerivativeImage is memoised)', () => {
    const t = mount(<GenerationRow row={row({ previewMedia: [media('a')] })} />);
    const first = renderFailedOf(t);
    act(() => { t.update(<GenerationRow row={row({ previewMedia: [media('a')] })} chosen />); });
    expect(renderFailedOf(t)).toBe(first);
  });
});

describe('colours', () => {
  it.each(['white', 'dark'])('%s: every Text sets a colour', (look) => {
    mockLook = look;
    [row(), row({ previewMedia: [] })].forEach((r) => {
      const t = mount(<GenerationRow row={r} />);
      t.root.findAllByType(Text).forEach((n) => expect(styleOf(n).color).toBeTruthy());
    });
  });
});
