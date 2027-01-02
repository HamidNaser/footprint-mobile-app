/**
 * 102 T011 (FR-013, FR-014, FR-015, FR-019; US1 scenarios 3-5, SC-002): the card's optional
 * `journalLook={ colours, kindColours }`, given only by the New Journal.
 *
 * - The header shows the memory's own date by its precision (`formatMemoryDate`), not the time
 *   since saving.
 * - My own memories: no picture, no name, no sync mark when safely sent; the warning marks
 *   (waiting, conflict, phone-only) stay; an audience chip opening today's "Who can see it?" and
 *   the pencil opening today's edit screen.
 * - Other people's memories: picture, name and relationship line, no chip or pencil.
 * - No three-dot menu, bookmarks, timeline lines, empty circles or gradient.
 * - The status lines are today's, word for word.
 * - The number markers take the content type's own colour from `kindColours`.
 *
 * Without the prop the card is today's (the Classic files cover that; one case here confirms the
 * header still shows the time since saving).
 */
jest.setTimeout(30000);
jest.mock('react-native-maps', () => ({
  __esModule: true,
  default: 'MapView',
  Marker: 'Marker',
  Polyline: 'Polyline',
  PROVIDER_GOOGLE: 'google',
}));
jest.mock('../../../api/MediaApi', () => ({ MediaApi: { retry: jest.fn() } }));
jest.mock('../../../services/mediaStatusPoller', () => {
  const poller = { watch: jest.fn(), unwatch: jest.fn() };
  return { mediaStatusPoller: poller, default: poller };
});
jest.mock('../../media/AudioPlayer', () => ({ AudioPlayer: () => null }));
jest.mock('../EngagementSection', () => ({ EngagementSection: jest.fn(() => null) }));
jest.mock('../../../services/LookService', () => {
  const svc = { getCachedLookSync: jest.fn(), addListener: jest.fn(() => () => {}) };
  return { LookService: svc, default: svc };
});
jest.mock('../../../theme/fonts', () => ({
  isFontAvailable: jest.fn(() => true),
  useFontsReady: () => 0,
}));
jest.mock('@expo/vector-icons', () => ({
  Ionicons: require('../../../theme/testing/lookKit').IconStub,
}));

import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { act } from 'react-test-renderer';

import { JournalEntryCard } from '../JournalEntryCard';
import Avatar from '../../Avatar';
import SaveAudienceSheet from '../../capture/SaveAudienceSheet';
import { Gradient } from '../../../screenStyles/frame/Gradient';
import { SHARE_LINES } from '../shareLabels';
import { ShareState } from '../../../database/schema';
import { timeOfDayFromWire } from '../../../utils/timeOfDay';
import { screenStyleColours } from '../../../theme/screenStyleColours';
import { contrastRatio } from '../../../theme/journalLook';
import { LookService } from '../../../services/LookService';
import { renderLook, unmountAll } from '../../../theme/testing/lookKit';

global.IS_REACT_ACT_ENVIRONMENT = true;

const NEVER_CHOSEN = Object.freeze({
  journalType: null, backgroundId: null, font: null, textSize: null, textColour: null,
});
const COVER = '#0066ad';
const ME = { id: 'u1', name: 'Mira Sample' };
const LAYLA = { id: 'u2', name: 'Layla Example' };
const SPOT = { lat: 51.5001, lng: -0.1401 };
const OTHER_SPOT = { lat: 51.502, lng: -0.1401 };

const entryWith = (overrides = {}) => ({
  localId: 'local-1',
  id: 'local-1',
  serverId: 'server-1',
  userId: 'u1',
  visibility: 'family',
  syncStatus: 'synced',
  createdAt: Date.UTC(2019, 5, 3, 12, 0, 0),
  date: '2026-03-14',
  datePrecision: 'day',
  time: '19:42',
  contentBlocks: [{ type: 'text', content: 'Picnic at the lake' }],
  ...overrides,
});

const lookFor = (look = 'white', cover = COVER) => {
  const colours = screenStyleColours(look);
  return { colours, kindColours: colours.kinds };
};

const render = (props = {}, look = 'white', journalLook = lookFor(look)) => renderLook(
  <JournalEntryCard
    entry={entryWith()}
    user={ME}
    currentUserId="u1"
    onEdit={jest.fn()}
    onChangeAudience={jest.fn()}
    {...(journalLook ? { journalLook } : null)}
    {...props}
  />,
  look,
);

const texts = (tree) => tree.root
  .findAllByType(Text)
  .flatMap((t) => (Array.isArray(t.props.children) ? t.props.children.flat(3) : [t.props.children]))
  .filter((v) => typeof v === 'string');
const icons = (tree) => tree.root.findAll((n) => n.type === 'Icon').map((n) => n.props.name);
const byId = (tree, id) => tree.root.findAll((n) => n.props.testID === id && typeof n.type === 'string')[0];
// The control itself (the composite TouchableOpacity), whose `onPress` is the card's handler.
const control = (tree, id) => tree.root.findAll((n) => n.props.testID === id && typeof n.props.onPress === 'function')[0];
const press = async (node) => { await act(async () => { node.props.onPress(); }); };
// `Avatar` is a memo: the rendered node's type is the function inside it.
const avatars = (tree) => tree.root.findAll((n) => n.type === Avatar || n.type === Avatar.type);

beforeEach(() => LookService.getCachedLookSync.mockReturnValue(NEVER_CHOSEN));
// 102 T020: the card reads the phone's 12/24-hour setting (`phoneUses12Hour`); pin it to 12-hour so
// the expected "7:42 PM" never depends on the test machine's locale. Cases below override it.
const RealDateTimeFormat = Intl.DateTimeFormat;
beforeEach(() => {
  jest.spyOn(Intl, 'DateTimeFormat').mockImplementation((...args) => {
    const real = new RealDateTimeFormat(...args);
    return { ...real, format: real.format.bind(real), resolvedOptions: () => ({ ...real.resolvedOptions(), hourCycle: 'h12' }) };
  });
});
afterEach(() => jest.restoreAllMocks());
afterEach(unmountAll);

describe('102 T011: the memory date in the header', () => {
  it.each([
    [{ datePrecision: 'day', time: '19:42' }, 'Mar 14, 2026 · 7:42 PM'],
    [{ datePrecision: 'day', time: undefined }, 'Mar 14, 2026'],
    [{ datePrecision: 'month', time: undefined }, 'March 2026'],
    [{ datePrecision: 'year', time: undefined }, '2026'],
  ])('%o reads %s', async (fields, expected) => {
    const tree = await render({ entry: entryWith(fields) });
    const date = byId(tree, 'memory-date');
    expect(date).toBeDefined();
    expect(date.props.children).toBe(expected);
  });

  // 102 review fix: real entries carry `time` as `{ hour, minute }`, mapped from the stored
  // 'HH:mm' by the same helper the repositories use (timeOfDayFromWire).
  it('shows the time of a real entry, whose time is { hour, minute }', async () => {
    const time = timeOfDayFromWire('19:42');
    expect(time).toEqual({ hour: 19, minute: 42 });
    const tree = await render({ entry: entryWith({ datePrecision: 'day', time }) });
    expect(byId(tree, 'memory-date').props.children).toBe('Mar 14, 2026 · 7:42 PM');
  });

  it('does not show the time since saving', async () => {
    const tree = await render();
    expect(texts(tree).some((t) => /ago$|^Jun 3, 2019$|2019/.test(t))).toBe(false);
  });

  it('without journalLook the header is today\'s (name, time since saving, no memory date)', async () => {
    const tree = await render({}, 'white', null);
    expect(byId(tree, 'memory-date')).toBeUndefined();
    expect(texts(tree)).toContain('Mira Sample');
  });
});

describe('102 T011: my own memories', () => {
  it('safely sent: no picture, no name, no sync mark', async () => {
    const tree = await render();
    expect(avatars(tree)).toHaveLength(0);
    expect(texts(tree)).not.toContain('Mira Sample');
    expect(icons(tree).filter((n) => n.startsWith('cloud'))).toEqual([]);
  });

  it.each([
    ['pending', 'cloud-offline-outline'],
    ['conflict', 'warning-outline'],
    ['local_only', 'phone-portrait-outline'],
  ])('%s keeps its warning mark', async (syncStatus, icon) => {
    const tree = await render({ entry: entryWith({ syncStatus }) });
    expect(icons(tree)).toContain(icon);
  });

  // 102 review fix: a memory that failed to send kept a mark before this feature; it keeps one
  // on the premium card (SyncStatusBadge's own icon for it, unchanged).
  it('failed (not sent) keeps a warning mark', async () => {
    const tree = await render({ entry: entryWith({ syncStatus: 'failed' }) });
    expect(icons(tree)).toContain('cloud-outline');
  });

  it('shows the audience chip with its label, and tapping it opens "Who can see it?"', async () => {
    const onChangeAudience = jest.fn();
    const entry = entryWith();
    const tree = await render({ entry, onChangeAudience });
    const chip = byId(tree, 'memory-audience-local-1');
    expect(chip).toBeDefined();
    expect(chip.props.accessibilityLabel).toBe('Change who can see this memory');
    const chipTexts = chip.findAllByType(Text).map((t) => t.props.children);
    expect(chipTexts).toContain('All family');
    await press(control(tree, 'memory-audience-local-1'));
    expect(onChangeAudience).toHaveBeenCalledWith(entry);
  });

  it('the pencil opens the edit screen', async () => {
    const onEdit = jest.fn();
    const entry = entryWith();
    const tree = await render({ entry, onEdit });
    const pencil = byId(tree, 'memory-edit-local-1');
    expect(pencil.props.accessibilityLabel).toBe('Edit memory');
    await press(control(tree, 'memory-edit-local-1'));
    expect(onEdit).toHaveBeenCalledWith(entry);
  });

  it('chip and pencil reach 44 points', async () => {
    const tree = await render();
    ['memory-audience-local-1', 'memory-edit-local-1'].forEach((id) => {
      const node = byId(tree, id);
      const s = StyleSheet.flatten(node.props.style);
      const slop = node.props.hitSlop || { top: 0, bottom: 0 };
      expect((s.minHeight || s.height || 0) + slop.top + slop.bottom).toBeGreaterThanOrEqual(44);
    });
  });
});

describe('102 T024: large text and a narrow phone (FR-021)', () => {
  it('the header date wraps in the room the chip and pencil leave, never cut', async () => {
    const tree = await render();
    const date = byId(tree, 'memory-date');
    expect(date.props.numberOfLines).toBeUndefined();
    expect(date.props.allowFontScaling).not.toBe(false);
    // date row -> date cell: the cell takes what is left (flex 1) and its row wraps.
    const row = date.parent.type === 'View' ? date.parent : date.parent.parent;
    expect(StyleSheet.flatten(row.props.style).flexWrap).toBe('wrap');
    const cell = tree.root.findAll((n) => typeof n.type === 'string' && n.findAll((m) => m === date).length > 0
      && StyleSheet.flatten(n.props.style)?.flex === 1);
    expect(cell.length).toBeGreaterThan(0);
    // The chip gives way before the pencil, which keeps its 44.
    expect(StyleSheet.flatten(byId(tree, 'memory-audience-local-1').props.style).flexShrink).toBe(1);
    expect(StyleSheet.flatten(byId(tree, 'memory-edit-local-1').props.style).minWidth).toBeGreaterThanOrEqual(44);
  });

  it('the Gallery icon is named "Open gallery" and reaches 44', async () => {
    const tree = await render({
      entry: entryWith({ contentBlocks: [{ type: 'photos', media: [{ id: 'm1', localUri: 'file:///a.jpg' }] }] }),
      showEngagement: false,
      onGalleryPress: jest.fn(),
    });
    const icon = byId(tree, 'memory-open-gallery');
    expect(icon.props.accessibilityLabel).toBe('Open gallery');
    const s = StyleSheet.flatten(icon.props.style);
    expect(s.minWidth).toBeGreaterThanOrEqual(44);
    expect(s.minHeight).toBeGreaterThanOrEqual(44);
  });
});

describe('102 T011: other people\'s memories', () => {
  const theirs = entryWith({ userId: 'u2', syncStatus: undefined });

  it('show their picture, name and relationship line, and no chip or pencil', async () => {
    const tree = await render({ entry: theirs, user: LAYLA, relationLabel: 'Sister' });
    expect(avatars(tree)).toHaveLength(1);
    expect(texts(tree)).toEqual(expect.arrayContaining(['Layla Example', 'Sister']));
    expect(byId(tree, 'memory-audience-local-1')).toBeUndefined();
    expect(byId(tree, 'memory-edit-local-1')).toBeUndefined();
    expect(byId(tree, 'memory-date').props.children).toBe('Mar 14, 2026 · 7:42 PM');
  });
});

describe('102 T011: what the card does not draw', () => {
  it('no three-dot menu, bookmarks, timeline lines, empty circles or gradient', async () => {
    const tree = await render({
      entry: entryWith({ contentBlocks: [{ type: 'text', content: 'A', location: SPOT }] }),
      isVisible: false,
    });
    const names = icons(tree);
    expect(names.filter((n) => /ellipsis|bookmark|ellipse|radio-button-off/.test(n))).toEqual([]);
    expect(tree.root.findAll((n) => /timeline/i.test(String(n.props.testID || '')))).toHaveLength(0);
    expect(tree.root.findAllByType(Gradient)).toHaveLength(0);
  });

  it('draws a solid card: the panel card, a thin line, 14 corners', async () => {
    const look = lookFor('white');
    const tree = await render({}, 'white', look);
    const s = StyleSheet.flatten(tree.toJSON().props.style);
    expect(s.backgroundColor).toBe(look.colours.panel.card[0]);
    expect(s.borderWidth).toBe(1);
    expect(s.borderColor).toBe(look.colours.panel.line);
    expect(s.borderRadius).toBe(14);
  });
});

// 102 T023: the 090 `frame={{ colors, border }}` had one caller left, the picker preview, which now
// draws a `journalLook` card. The frame is retired; these cases replace `JournalEntryCard.frame.test.js`
// one for one, on the `journalLook` path.
describe('102 T023: the card surface (replaces the retired 090 frame cases)', () => {
  it('draws the line, corners, shadow and spacing from journalLook', async () => {
    const look = lookFor('white');
    const tree = await render({}, 'white', look);
    const s = StyleSheet.flatten(tree.toJSON().props.style);
    expect(s.borderWidth).toBe(1);
    expect(s.borderColor).toBe(look.colours.panel.line);
    expect(s.borderRadius).toBe(14);
    expect(s).toMatchObject(look.colours.shadow);
    // 103 T006 (FR-012): 12 between New Journal cards (was 10).
    expect(s.marginBottom).toBe(12);
  });

  it('draws a solid surface from colours.panel.card, and no gradient', async () => {
    const look = lookFor('white');
    const tree = await render({}, 'white', look);
    expect(tree.root.findAllByType(Gradient)).toHaveLength(0);
    expect(StyleSheet.flatten(tree.toJSON().props.style).backgroundColor).toBe(look.colours.panel.card[0]);
  });

  it('leaves the contents unchanged', async () => {
    const tree = await render({ entry: entryWith({ contentBlocks: [{ type: 'text', content: 'Picnic at the lake' }] }) });
    expect(JSON.stringify(tree.toJSON())).toContain('Picnic at the lake');
  });

  it('absent, is today: no border, corners, spacing or gradient', async () => {
    const tree = await render({}, 'white', null);
    const s = StyleSheet.flatten(tree.toJSON().props.style);
    expect(s.borderWidth).toBeUndefined();
    expect(s.borderRadius).toBeUndefined();
    expect(s.marginBottom).toBeUndefined();
    expect(tree.root.findAll((n) => n.props.testID === 'frame-gradient')).toHaveLength(0);
  });

  it('a retired frame given by a screen draws nothing: today\'s card', async () => {
    const tree = await render({ frame: { colors: ['#111111', '#222222'], border: '#333333' } }, 'white', null);
    const s = StyleSheet.flatten(tree.toJSON().props.style);
    expect(s.borderWidth).toBeUndefined();
    expect(s.borderRadius).toBeUndefined();
    expect(tree.root.findAll((n) => n.props.testID === 'frame-gradient')).toHaveLength(0);
  });
});

describe('102 T011: status lines are today\'s', () => {
  it('refused: "Not shared — tap to choose…", which opens the audience sheet', async () => {
    const tree = await render({ entry: entryWith({ shareState: ShareState.REFUSED }), onReshare: jest.fn() });
    expect(texts(tree)).toContain(SHARE_LINES[ShareState.REFUSED]);
    const line = tree.root.findAll((n) => n.props.accessibilityLabel === SHARE_LINES[ShareState.REFUSED]
      && typeof n.props.onPress === 'function')[0];
    await press(line);
    expect(tree.root.findAllByType(SaveAudienceSheet)).toHaveLength(1);
  });

  it('waiting: "Waiting to share…"', async () => {
    const tree = await render({ entry: entryWith({ shareState: ShareState.WAITING }) });
    expect(texts(tree)).toContain(SHARE_LINES[ShareState.WAITING]);
  });

  it('unfinished edit: "Unfinished edit — continue" continues the edit', async () => {
    const onContinueEdit = jest.fn();
    const entry = entryWith();
    const tree = await render({ entry, hasUnfinishedEdit: true, onContinueEdit });
    expect(texts(tree)).toContain('Unfinished edit — continue');
    const line = tree.root.findAll((n) => n.props.accessibilityLabel === 'Unfinished edit — continue'
      && typeof n.props.onPress === 'function')[0];
    await press(line);
    expect(onContinueEdit).toHaveBeenCalledWith(entry);
  });
});

describe('102 T011: number markers', () => {
  it('take the content type\'s colour from kindColours', async () => {
    const look = lookFor('white');
    const tree = await render({
      entry: entryWith({
        contentBlocks: [
          { type: 'text', content: 'By the lake', location: SPOT },
          {
            type: 'photos',
            media: [{ id: 'p1', localId: 'p1', thumbnailUrl: 'https://cdn/p1.jpg', url: 'https://cdn/p1o.jpg', location: OTHER_SPOT }],
          },
        ],
      }),
      isVisible: false,
    }, 'white', look);
    const badges = tree.root.findAll((n) => /^piece-badge-\d+$/.test(String(n.props.testID)) && typeof n.type === 'string');
    expect(badges).toHaveLength(2);
    const bg = (n) => StyleSheet.flatten(n.props.style).backgroundColor;
    expect(bg(byId(tree, 'piece-badge-1'))).toBe(look.kindColours.text);
    expect(bg(byId(tree, 'piece-badge-2'))).toBe(look.kindColours.photo);
  });
});

// ---------------------------------------------------------------------------
// 102 T012 (FR-019, FR-021): Dark, with two cover colours -- card, header and status lines
// ---------------------------------------------------------------------------

describe('102 T012: Dark, with two cover colours', () => {
  // A blue and a warm red cover: the accent and the card follow the cover, so both are checked.
  const COVERS = ['#0066ad', '#c2185b'];
  const { scan, unreadable, whiteLeft, faintFills } = require('../../../theme/testing/lookKit');

  const darkCard = (cover, props) => render(
    { isVisible: false, ...props },
    'dark',
    lookFor('dark', cover),
  );

  describe.each(COVERS)('cover %s', (cover) => {
    const look = lookFor('dark', cover);

    it('the card is the Dark panel card with its line, and no white is left', async () => {
      const tree = await darkCard(cover, {});
      const s = StyleSheet.flatten(tree.toJSON().props.style);
      expect(s.backgroundColor).toBe(look.colours.panel.card[0]);
      expect(s.borderColor).toBe(look.colours.panel.line);
      expect(tree.root.findAllByType(Gradient)).toHaveLength(0);
      const found = scan(tree, 'dark');
      expect(whiteLeft(found)).toEqual([]);
      expect(faintFills(found)).toEqual([]);
    });

    it('my own header (date, warning mark, chip, pencil) reads on the card', async () => {
      const tree = await darkCard(cover, {
        entry: entryWith({
          syncStatus: 'conflict',
          contentBlocks: [{ type: 'text', content: 'By the lake', location: SPOT }],
        }),
      });
      const found = scan(tree, 'dark');
      expect(found.texts.map((t) => t.text)).toEqual(expect.arrayContaining(['Mar 14, 2026 · 7:42 PM', 'All family']));
      expect(found.icons.map((i) => i.id)).toEqual(expect.arrayContaining(['calendar-outline', 'warning-outline', 'create-outline']));
      expect(unreadable(found)).toEqual([]);
    });

    it('another person\'s header (picture, name, relationship, date) reads on the card', async () => {
      const tree = await darkCard(cover, {
        entry: entryWith({ userId: 'u2', syncStatus: undefined }),
        user: LAYLA,
        relationLabel: 'Sister',
      });
      const found = scan(tree, 'dark');
      expect(found.texts.map((t) => t.text)).toEqual(expect.arrayContaining(['Layla Example', 'Sister']));
      expect(unreadable(found)).toEqual([]);
      expect(whiteLeft(found)).toEqual([]);
    });

    it.each([
      ['refused', { entry: entryWith({ shareState: ShareState.REFUSED }), onReshare: jest.fn() }, SHARE_LINES[ShareState.REFUSED]],
      ['waiting', { entry: entryWith({ shareState: ShareState.WAITING }) }, SHARE_LINES[ShareState.WAITING]],
      ['unfinished edit', { hasUnfinishedEdit: true, onContinueEdit: jest.fn() }, 'Unfinished edit — continue'],
    ])('the %s status line reads on the card', async (_name, props, line) => {
      const tree = await darkCard(cover, props);
      const found = scan(tree, 'dark');
      expect(found.texts.map((t) => t.text)).toContain(line);
      expect(unreadable(found)).toEqual([]);
    });

    it('the number markers use the Dark kind colours, with readable numbers', async () => {
      const tree = await darkCard(cover, {
        entry: entryWith({ contentBlocks: [{ type: 'text', content: 'By the lake', location: SPOT }] }),
      });
      const badge = byId(tree, 'piece-badge-1');
      expect(StyleSheet.flatten(badge.props.style).backgroundColor).toBe(look.kindColours.text);
      expect(unreadable(scan(tree, 'dark'))).toEqual([]);
    });
  });
});

// ---------------------------------------------------------------------------
// 102 T020 (FR-017; US4 scenarios 1-4): the footer on the premium card
// ---------------------------------------------------------------------------

describe('102 T020: the footer', () => {
  const { EngagementSection } = require('../EngagementSection');
  const PHOTOS = [{ type: 'photos', media: [{ id: 'p1', url: 'https://cdn/p1.jpg' }] }];
  const VIDEO = [{ type: 'video', media: { id: 'v1', url: 'https://cdn/v1.mp4' } }];
  const footerProps = () => EngagementSection.mock.calls.at(-1)[0];
  const filledCircle = (tree) => tree.root.findAll(
    (n) => n.type === 'Icon' && n.props.name === 'images-outline' && n.props.color !== undefined
      && !/memory-open-gallery/.test(String(n.parent?.props?.testID || '')),
  ).filter((icon) => {
    let p = icon.parent;
    while (p && p.props.testID !== 'memory-open-gallery') p = p.parent;
    return !p;
  });

  beforeEach(() => EngagementSection.mockClear());

  it.each([['photos', PHOTOS], ['a video', VIDEO]])(
    'with %s: the footer has the Gallery icon, which opens today\'s Gallery for this memory',
    async (_name, blocks) => {
      const onGalleryPress = jest.fn();
      const entry = entryWith({ contentBlocks: blocks });
      await render({ entry, onGalleryPress, isVisible: false });
      const { journalFooter } = footerProps();
      expect(typeof journalFooter.onOpenGallery).toBe('function');
      journalFooter.onOpenGallery();
      expect(onGalleryPress).toHaveBeenCalledWith(entry);
    },
  );

  it('with neither photos nor video: no Gallery icon', async () => {
    await render({ onGalleryPress: jest.fn() });
    expect(footerProps().journalFooter).toBeDefined();
    expect(footerProps().journalFooter.onOpenGallery).toBeUndefined();
  });

  it('the filled Gallery circle is gone', async () => {
    const tree = await render({ entry: entryWith({ contentBlocks: PHOTOS }), onGalleryPress: jest.fn(), isVisible: false });
    expect(filledCircle(tree).length).toBe(0);
    expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'Photos and videos')).toHaveLength(0);
  });

  it.each(['white', 'dark'])('the footer is drawn in the cover\'s colours (%s)', async (look) => {
    const { colours } = lookFor(look);
    await render({}, look);
    expect(footerProps().journalFooter).toEqual(expect.objectContaining({
      text: colours.panel.text,
      quiet: colours.calendar.quiet,
    }));
  });

  // 110 final review fix 3: the filled heart and the send button take the card's strong colour
  // (the fixed palette), not primaryColor's iOS-blue fallback on Home.
  it.each(['white', 'dark'])('the footer carries the card\'s strong colour as its accent (%s)', async (look) => {
    const { colours } = lookFor(look);
    await render({}, look);
    expect(footerProps().journalFooter.accent).toBe(colours.panel.strong);
  });

  it('reactions, comments, read-only and offline are handed to the footer as today', async () => {
    const reactions = { heart: [{ id: 'u2', name: 'Layla' }] };
    await render({ entry: entryWith({ reactions, responsesCount: 3, readOnly: true }) });
    const p = footerProps();
    expect(p.reactions).toBe(reactions);
    expect(p.userReaction).toBeFalsy();
    expect(p.commentsCount).toBe(3);
    expect(p.readOnly).toBe(true);
    expect(p.entryId).toBe('server-1');
    expect(p.isOwnMemory).toBe(true);
    expect(typeof p.isOffline).toBe('boolean');
  });

  it('with the footer turned off, a memory with photos still gets the outlined Gallery icon', async () => {
    const onGalleryPress = jest.fn();
    const entry = entryWith({ contentBlocks: PHOTOS });
    const tree = await render({ entry, onGalleryPress, showEngagement: false, isVisible: false });
    const gallery = control(tree, 'memory-open-gallery');
    expect(gallery === undefined).toBe(false);
    expect(gallery.props.accessibilityLabel).toBe('Open gallery');
    expect(gallery.findAll((n) => n.type === 'Icon').map((n) => n.props.name)).toEqual(['images-outline']);
    await press(gallery);
    expect(onGalleryPress).toHaveBeenCalledWith(entry);
  });

  it('a tapped photo opens the viewer on its own group only', async () => {
    const onPhotoPress = jest.fn();
    const first = [{ id: 'a1', url: 'https://cdn/a1.jpg' }];
    const second = [{ id: 'b1', url: 'https://cdn/b1.jpg' }, { id: 'b2', url: 'https://cdn/b2.jpg' }];
    const tree = await render({
      entry: entryWith({ contentBlocks: [{ type: 'photos', media: first }, { type: 'photos', media: second }] }),
      onPhotoPress,
      isVisible: false,
    });
    const block = tree.root.findAll((n) => n.props.testID === 'memory-piece-block-1')[0];
    const tile = block.findAll((n) => typeof n.props.onPress === 'function')[0];
    await act(async () => { tile.props.onPress(); });
    expect(onPhotoPress).toHaveBeenCalledWith(second, 0);
  });

  it('without journalLook the footer is today\'s: no journalFooter, and the filled Gallery circle', async () => {
    const tree = await render({ entry: entryWith({ contentBlocks: PHOTOS }), onGalleryPress: jest.fn(), isVisible: false }, 'white', null);
    expect(footerProps().journalFooter).toBeUndefined();
    expect(filledCircle(tree).length).toBeGreaterThan(0);
    expect(control(tree, 'memory-open-gallery') === undefined).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 102 T020 review follow-ups (T011/T019)
// ---------------------------------------------------------------------------

describe('102 T020 follow-ups: the header chip and the 12/24-hour time', () => {
  it('an unknown audience draws a neutral chip icon, never a three-dot glyph (FR-014)', async () => {
    const tree = await render({ entry: entryWith({ visibility: 'something-new' }) });
    const chip = control(tree, 'memory-audience-local-1');
    const names = chip.findAll((n) => n.type === 'Icon').map((n) => n.props.name);
    expect(names).toEqual(['help-circle-outline']);
    expect(icons(tree).filter((n) => /ellipsis/.test(n))).toEqual([]);
  });

  describe('the memory time follows the phone\'s 12/24-hour setting', () => {
    const RealDTF = Intl.DateTimeFormat;
    const withHourCycle = (options) => {
      jest.spyOn(Intl, 'DateTimeFormat').mockImplementation((...args) => {
        const real = new RealDTF(...args);
        return { ...real, format: real.format.bind(real), resolvedOptions: () => ({ ...real.resolvedOptions(), ...options }) };
      });
    };
    afterEach(() => jest.restoreAllMocks());

    it.each([
      [{ hourCycle: 'h23' }, 'Mar 14, 2026 · 19:42'],
      [{ hourCycle: 'h24' }, 'Mar 14, 2026 · 19:42'],
      [{ hourCycle: 'h12' }, 'Mar 14, 2026 · 7:42 PM'],
      [{ hourCycle: 'h11' }, 'Mar 14, 2026 · 7:42 PM'],
      [{ hourCycle: undefined, hour12: false }, 'Mar 14, 2026 · 19:42'],
      [{ hourCycle: undefined, hour12: undefined }, 'Mar 14, 2026 · 7:42 PM'],
    ])('%o reads %s', async (options, expected) => {
      withHourCycle(options);
      const tree = await render();
      expect(byId(tree, 'memory-date').props.children).toBe(expected);
    });

    it('reads 12-hour when the phone cannot say', async () => {
      jest.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => { throw new Error('no Intl'); });
      const tree = await render();
      expect(byId(tree, 'memory-date').props.children).toBe('Mar 14, 2026 · 7:42 PM');
    });
  });
});

// ---------------------------------------------------------------------------
// 103 T006 (FR-012, FR-003; US4-2): the measured spacing and "Read more" in the accent
// ---------------------------------------------------------------------------

describe('103 T006: the New Journal card\'s spacing', () => {
  const { MEMORY_ROUTE_MAP_GAP, MEMORY_ROUTE_MAP_HEIGHT } = require('../../map/MemoryRouteMap');
  const flat = (node) => StyleSheet.flatten(node.props.style) || {};
  const PHOTO = (id, extra = {}) => ({ id, localId: id, thumbnailUrl: `https://cdn/${id}.jpg`, url: `https://cdn/${id}o.jpg`, ...extra });
  const LONG = 'Lina fed the ducks at the pond for the first time. '.repeat(10);

  it('the header ends 6 above the first piece, with the 12 padding around it', async () => {
    const tree = await render();
    const header = tree.root.findAll((n) => typeof n.type === 'string'
      && flat(n).paddingTop === 12 && flat(n).paddingHorizontal === 12
      && n.findAll((m) => m.props.testID === 'memory-date').length > 0)[0];
    expect(header).toBeDefined();
    expect(flat(header).paddingBottom).toBe(6);
  });

  it('pieces sit 10 apart with no margins of their own; the pieces keep 12 padding', async () => {
    const tree = await render({
      entry: entryWith({
        contentBlocks: [
          { type: 'photos', media: [PHOTO('p1'), PHOTO('p2')] },
          { type: 'text', content: 'By the lake', location: SPOT },
        ],
      }),
      isVisible: false,
    });
    const photos = flat(byId(tree, 'memory-piece-block-0'));
    expect(photos.marginBottom || 0).toBe(0);
    expect(photos.marginTop || 0).toBe(0);
    const note = flat(byId(tree, 'memory-piece-1'));
    expect(note.marginTop).toBe(10);
    expect(note.marginBottom || 0).toBe(0);
    expect(flat(byId(tree, 'memory-pieces')).paddingHorizontal).toBe(12);
  });

  it('the map sits 12 under the last piece and is 180 high', async () => {
    const tree = await render({
      entry: entryWith({ contentBlocks: [{ type: 'text', content: 'By the lake', location: SPOT }] }),
      isVisible: false,
    });
    expect(flat(byId(tree, 'memory-piece-1')).marginBottom || 0).toBe(0);
    expect(flat(byId(tree, 'memory-pieces')).paddingBottom || 0).toBe(0);
    const placeholder = byId(tree, 'memory-route-map-placeholder');
    expect(flat(placeholder).marginTop).toBe(MEMORY_ROUTE_MAP_GAP);
    expect(MEMORY_ROUTE_MAP_GAP).toBe(12);
    expect(MEMORY_ROUTE_MAP_HEIGHT).toBe(180);
    let slot = placeholder.parent;
    while (slot && (typeof slot.type !== 'string' || slot.props.testID === 'memory-route-map-placeholder')) slot = slot.parent;
    expect(flat(slot).marginTop || 0).toBe(0);
    expect(flat(slot).paddingTop || 0).toBe(0);
  });

  it('with no map, 12 is left under the last piece', async () => {
    const tree = await render({ entry: entryWith({ contentBlocks: [{ type: 'text', content: 'By the lake' }] }) });
    expect(flat(byId(tree, 'memory-pieces')).paddingBottom).toBe(12);
  });

  it.each(['white', 'dark'])('"Read more" is in the accent (%s)', async (look) => {
    const { colours } = lookFor(look);
    const tree = await render({ entry: entryWith({ contentBlocks: [{ type: 'text', content: LONG }] }) }, look);
    const readMore = tree.root.findAllByType(Text).find((t) => t.props.children === 'Read more');
    expect(readMore).toBeDefined();
    expect(flat(readMore).color).toBe(colours.panel.strong);
  });

  describe('Classic and Home\'s New card keep today\'s spacing and link colour', () => {
    const blocks = [
      { type: 'photos', media: [PHOTO('p1')] },
      { type: 'text', content: LONG, location: SPOT },
    ];
    it.each([
      ['Classic', {}],
      ['Home\'s New card', { newLook: true }],
    ])('%s', async (_name, props) => {
      const look = lookFor('white');
      const tree = await render({ entry: entryWith({ contentBlocks: blocks }), isVisible: false, ...props }, 'white', null);
      expect(flat(byId(tree, 'memory-piece-block-0')).marginBottom).toBe(12);
      const note = flat(byId(tree, 'memory-piece-1'));
      expect(note.marginTop).toBe(8);
      expect(note.marginBottom).toBe(12);
      const readMore = tree.root.findAllByType(Text).find((t) => t.props.children === 'Read more');
      expect(flat(readMore).color).not.toBe(look.colours.panel.strong);
    });
  });
});

// ---------------------------------------------------------------------------
// 103 T007 (FR-008; US2-3, US2-4, US2-5; research R4): one badge style, inline numbers
// ---------------------------------------------------------------------------

describe('103 T007: one badge style and inline numbers', () => {
  const flat = (node) => StyleSheet.flatten(node.props.style) || {};
  const NOTE = { type: 'text', content: 'Early kite run by the lake', location: SPOT };
  const VOICE = {
    type: 'audio',
    location: SPOT,
    duration: 18,
    media: [{ id: 'a1', localId: 'a1', localPath: 'file:///a1.m4a', location: SPOT }],
  };
  const PHOTO = {
    type: 'photos',
    media: [{ id: 'p1', localId: 'p1', thumbnailUrl: 'https://cdn/p1.jpg', url: 'https://cdn/p1o.jpg', location: OTHER_SPOT }],
  };
  const card = (blocks, look = 'white') => render({ entry: entryWith({ contentBlocks: blocks }), isVisible: false }, look);
  // The nearest host ancestor of a node (skipping the composite wrappers in between).
  const hostParent = (node) => {
    let p = node.parent;
    while (p && typeof p.type !== 'string') p = p.parent;
    return p;
  };
  const hostChildren = (node) => node.children.filter((c) => typeof c !== 'string')
    .flatMap((c) => (typeof c.type === 'string' ? [c] : hostChildren(c)));

  it.each(['white', 'dark'])('every badge is 22 round, in the content colour, 12 bold, 2 edge (%s)', async (look) => {
    const { colours } = lookFor(look);
    const tree = await card([NOTE, PHOTO], look);
    [['1', colours.kinds.text], ['2', colours.kinds.photo]].forEach(([n, colour]) => {
      const s = flat(byId(tree, `piece-badge-${n}`));
      expect(s).toMatchObject({ width: 22, height: 22, borderRadius: 11, borderWidth: 2, backgroundColor: colour });
      const number = byId(tree, `piece-badge-${n}`).findAllByType(Text)[0];
      expect(flat(number)).toMatchObject({ fontSize: 12, fontWeight: '700', color: colours.panel.card[0] });
    });
  });

  it('final review: the number cannot outgrow the fixed 22 circle at large text sizes', async () => {
    const tree = await card([NOTE, PHOTO]);
    ['1', '2'].forEach((n) => {
      expect(byId(tree, `piece-badge-${n}`).findAllByType(Text)[0].props.maxFontSizeMultiplier).toBe(1.15);
    });
  });

  it('a note\'s number is nested first in its text, followed by a non-breaking space', async () => {
    const tree = await card([NOTE]);
    const inline = byId(tree, 'memory-inline-badge-1');
    expect(inline).toBeDefined();
    expect(inline.findAll((n) => n.props.testID === 'piece-badge-1' && typeof n.type === 'string')).toHaveLength(1);
    const words = tree.root.findAllByType(Text).find((t) => [].concat(t.props.children).includes(NOTE.content));
    const children = [].concat(words.props.children).filter((c) => c !== null && c !== false && c !== undefined);
    // The first child is the inline holder: what it renders is `memory-inline-badge-1`.
    const firstHost = words.children[0];
    expect(firstHost.findAll((n) => n.props.testID === 'memory-inline-badge-1' && typeof n.type === 'string')).toHaveLength(1);
    expect(children[0].props.badge).toEqual(expect.objectContaining({ number: 1 }));
    expect(typeof children[1]).toBe('string');
    expect(children[1].startsWith('\u00A0')).toBe(true);
    expect(children[2]).toBe(NOTE.content);
    // A fixed size, so the words wrap after it and later lines start at the content edge.
    expect(flat(byId(tree, 'piece-badge-1'))).toMatchObject({ width: 22, height: 22 });
  });

  it.each([['a note', NOTE], ['a voice clip', VOICE]])('%s: the inline number is hidden from screen readers, so no digit is read glued to the words', async (_n, block) => {
    const tree = await card([block]);
    const holder = byId(tree, 'memory-inline-badge-1');
    expect(holder.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(holder.props.accessibilityElementsHidden).toBe(true);
  });

  it('a note\'s number is nudged down on the phone to sit centred on the first line', async () => {
    const tree = await card([NOTE]);
    const transform = flat(byId(tree, 'memory-inline-badge-1')).transform || [];
    const nudge = transform.find((t) => t.translateY !== undefined);
    expect(nudge.translateY).toBeGreaterThan(0);
    expect(nudge.translateY).toBeLessThanOrEqual(6);
  });

  it('a voice clip\'s number is the first thing in its player row, 8 before the microphone', async () => {
    const tree = await card([VOICE]);
    const inline = byId(tree, 'memory-inline-badge-1');
    expect(inline).toBeDefined();
    const row = hostParent(inline);
    const kids = hostChildren(row);
    expect(kids[0]).toBe(inline);
    expect(flat(inline).marginRight).toBe(8);
    expect(flat(row).flexDirection).toBe('row');
    // The microphone, then the player: today's sizes, and the player takes the rest.
    expect(flat(kids[1])).toMatchObject({ width: 32, height: 32, marginRight: 10 });
    expect(kids[1].findAll((n) => n.type === 'Icon' && n.props.name === 'mic')).toHaveLength(1);
    const FreshVoicePlayer = require('../FreshVoicePlayer').default;
    const player = tree.root.findByType(FreshVoicePlayer);
    expect(player.props.testID).toBe('memory-voice-player-0-0');
    expect(StyleSheet.flatten(player.props.style).flex).toBe(1);
  });

  it('photo numbers stay on the pictures, as today', async () => {
    const tree = await card([NOTE, PHOTO]);
    const badge = byId(tree, 'piece-badge-2');
    expect(flat(badge)).toMatchObject({ position: 'absolute', top: 8, left: 8 });
    expect(byId(tree, 'memory-inline-badge-2')).toBeUndefined();
  });

  it('there is no separate number row above a note or a voice clip', async () => {
    const tree = await card([NOTE, VOICE, PHOTO]);
    const pieceBadges = tree.root.findAll((n) => /^piece-badge-\d+$/.test(String(n.props.testID)) && typeof n.type === 'string');
    expect(pieceBadges).toHaveLength(3);
    // Each note / voice number is inside its inline holder; nothing else draws one.
    ['1', '2'].forEach((n) => {
      const slot = byId(tree, `memory-piece-${n}`);
      expect(hostChildren(slot)[0].props.testID).not.toBe(`piece-badge-${n}`);
      expect(byId(tree, `memory-inline-badge-${n}`).findAll((m) => m.props.testID === `piece-badge-${n}`).length).toBeGreaterThan(0);
    });
  });

  it('Classic keeps the number row above a note and draws no inline number', async () => {
    const tree = await render({ entry: entryWith({ contentBlocks: [NOTE] }), isVisible: false }, 'white', null);
    expect(byId(tree, 'memory-inline-badge-1')).toBeUndefined();
    const slot = byId(tree, 'memory-piece-1');
    expect(hostChildren(slot)[0].props.testID).toBe('piece-badge-1');
  });

  it('Home\'s New card keeps the number row above a note', async () => {
    const tree = await render({ entry: entryWith({ contentBlocks: [NOTE] }), isVisible: false, newLook: true }, 'white', null);
    expect(byId(tree, 'memory-inline-badge-1')).toBeUndefined();
    expect(hostChildren(byId(tree, 'memory-piece-1'))[0].props.testID).toBe('piece-badge-1');
  });
});

// ---------------------------------------------------------------------------
// 103 T008 (FR-007, FR-009, FR-010; US2-1, US2-2, US2-6, SC-002; research R3): the connecting line
// ---------------------------------------------------------------------------

describe('103 T008: the connecting line', () => {
  const flat = (node) => StyleSheet.flatten(node.props.style) || {};
  const at = (lat) => ({ lat, lng: -0.1401 });
  const NOTE = (location = at(51.5001)) => ({ type: 'text', content: 'Early kite run by the lake', location });
  const VOICE = (location = at(51.5003)) => ({
    type: 'audio', location, duration: 18, media: [{ id: 'a1', localId: 'a1', localPath: 'file:///a1.m4a', location }],
  });
  const PHOTOS = (ids, location = at(51.5005)) => ({
    type: 'photos',
    media: ids.map((id) => ({ id, localId: id, thumbnailUrl: `https://cdn/${id}.jpg`, url: `https://cdn/${id}o.jpg`, location })),
  });
  const VIDEOS = (ids) => ({ type: 'video', media: ids.map((id) => ({ id, localId: id, url: `https://cdn/${id}.mp4` })) });
  const UNPLACED_NOTE = { type: 'text', content: 'No place for this one' };
  const card = (blocks, extra = {}, look = 'white', journalLook = lookFor(look)) => render(
    { entry: entryWith({ contentBlocks: blocks }), isVisible: false, ...extra }, look, journalLook,
  );
  const line = (tree) => byId(tree, 'memory-line');
  const hostsMatching = (tree, re) => tree.root.findAll((n) => re.test(String(n.props.testID)) && typeof n.type === 'string');
  const layout = async (node, y, height = 0) => {
    await act(async () => { node.props.onLayout({ nativeEvent: { layout: { x: 0, y, width: 300, height } } }); });
  };
  const hostParent = (node) => {
    let p = node.parent;
    while (p && typeof p.type !== 'string') p = p.parent;
    return p;
  };

  describe('when it is drawn', () => {
    it('two or more pieces draw it; one piece does not', async () => {
      expect(line(await card([NOTE(), PHOTOS(['p1'])]))).toBeDefined();
      expect(line(await card([NOTE()]))).toBeUndefined();
      expect(line(await card([PHOTOS(['p1'])]))).toBeUndefined();
      expect(line(await card([VOICE()]))).toBeUndefined();
    });

    it('two photos in one row are two pieces, so the line is drawn', async () => {
      const tree = await card([PHOTOS(['p1', 'p2'])]);
      expect(line(tree)).toBeDefined();
      expect(byId(tree, 'memory-line-node-0')).toBeDefined();
    });

    it('final review: blocks of an unknown type are counted as pieces but draw no rows, so no line and no crash', async () => {
      const tree = await card([{ type: 'sticker', content: 'a' }, { type: 'sticker', content: 'b' }]);
      expect(line(tree)).toBeUndefined();
      expect(hostsMatching(tree, /^memory-line/)).toHaveLength(0);
    });

    it('pieces without a place still count', async () => {
      expect(line(await card([UNPLACED_NOTE, PHOTOS(['p1'], null)]))).toBeDefined();
    });

    it.each([
      ['Classic', {}],
      ['Home\'s New card', { newLook: true }],
    ])('%s never draws it', async (_name, extra) => {
      const tree = await card([NOTE(), PHOTOS(['p1']), VOICE()], extra, 'white', null);
      expect(line(tree)).toBeUndefined();
      expect(hostsMatching(tree, /^memory-line/)).toHaveLength(0);
    });
  });

  describe('its marks', () => {
    it('a hollow mark per photo/video row and at the map; a dot in the content colour per note/voice number', async () => {
      const look = lookFor('white');
      const tree = await card([PHOTOS(['p1', 'p2']), VOICE(), NOTE(), VIDEOS(['v1', 'v2'])]);
      // Rows: 0 photos, 1 voice, 2 note, 3 video.
      ['memory-line-node-0', 'memory-line-node-3', 'memory-line-node-map'].forEach((id) => {
        const s = flat(byId(tree, id));
        expect(s).toMatchObject({ width: 7, height: 7, borderRadius: 3.5, borderWidth: 1.5, borderColor: look.colours.panel.connector, backgroundColor: look.colours.panel.card[0] });
      });
      expect(byId(tree, 'memory-line-node-1')).toBeUndefined();
      expect(byId(tree, 'memory-line-node-2')).toBeUndefined();
      const dots = hostsMatching(tree, /^memory-line-dot-\d+$/);
      expect(dots).toHaveLength(2);
      dots.forEach((dot) => {
        const n = String(dot.props.testID).replace('memory-line-dot-', '');
        const s = flat(dot);
        expect(s).toMatchObject({ width: 8, height: 8, borderRadius: 4 });
        // The same colour as the number it sits level with.
        expect(s.backgroundColor).toBe(flat(byId(tree, `piece-badge-${n}`)).backgroundColor);
        expect(byId(tree, `memory-inline-badge-${n}`)).toBeDefined();
      });
      expect(dots.map((d) => flat(d).backgroundColor).sort()).toEqual([look.kindColours.audio, look.kindColours.text].sort());
    });

    it('a note without a number gets a hollow mark (there is no number to sit level with)', async () => {
      const tree = await card([UNPLACED_NOTE, PHOTOS(['p1'], null)]);
      expect(byId(tree, 'memory-line-node-0')).toBeDefined();
      expect(byId(tree, 'memory-line-node-1')).toBeDefined();
      expect(byId(tree, 'memory-line-node-map')).toBeUndefined();
      expect(hostsMatching(tree, /^memory-line-dot-/)).toHaveLength(0);
    });

    it('the line is 1.5 wide in the connecting-line colour, centred 6 in, inside the 12 padding (Dark too)', async () => {
      const look = lookFor('dark');
      const tree = await card([NOTE(), PHOTOS(['p1'])], {}, 'dark', look);
      const overlay = flat(line(tree));
      expect(overlay).toMatchObject({ position: 'absolute', left: 0, width: 12 });
      await layout(line(tree), 0);
      await layout(byId(tree, 'memory-pieces'), 40);
      await layout(byId(tree, 'memory-piece-1'), 0, 44);
      await layout(byId(tree, 'memory-piece-block-1'), 54, 200);
      await layout(byId(tree, 'memory-map-slot'), 300, 192);
      const stroke = flat(byId(tree, 'memory-line-stroke'));
      expect(stroke).toMatchObject({ width: 1.5, left: 5.25, backgroundColor: look.colours.panel.connector });
      expect(line(tree).props.pointerEvents).toBe('none');
    });
  });

  describe('content keeps its place and width', () => {
    it.each([
      ['with the line', () => [NOTE(), PHOTOS(['p1'])]],
      ['without it', () => [NOTE()]],
    ])('the pieces keep the 12 padding %s', async (_name, blocks) => {
      const tree = await card(blocks());
      const s = flat(byId(tree, 'memory-pieces'));
      expect(s.paddingHorizontal).toBe(12);
      expect(s.paddingLeft).toBeUndefined();
      expect(s.marginLeft).toBeUndefined();
    });
  });

  describe('where it runs, from the pieces\' layout', () => {
    const top = (tree, id) => flat(byId(tree, id)).top;

    it('from the first piece\'s mark to the map\'s mark', async () => {
      // Rows: 0 photos (pieces 1), 1 note (piece 2); the map under them.
      const tree = await card([PHOTOS(['p1']), NOTE()]);
      await layout(line(tree), 0);
      await layout(byId(tree, 'memory-pieces'), 50);
      await layout(byId(tree, 'memory-piece-block-0'), 0, 200);
      await layout(byId(tree, 'memory-piece-2'), 210, 44);
      await layout(byId(tree, 'memory-map-slot'), 270, 192);
      // Photo row: the mark's top level with the row's top.
      expect(top(tree, 'memory-line-node-0')).toBe(50);
      // Note: level with the number, on the middle of the first 22 line.
      expect(top(tree, 'memory-line-dot-2')).toBe(50 + 210 + 11 - 4);
      // Map: 10 below the map's top (the slot's own 12 above the map).
      expect(top(tree, 'memory-line-node-map')).toBe(270 + 12 + 10 - 3.5);
      const stroke = flat(byId(tree, 'memory-line-stroke'));
      expect(stroke.top).toBe(53.5);
      expect(stroke.top + stroke.height).toBe(292);
    });

    it('measures against its own position in the card', async () => {
      const tree = await card([PHOTOS(['p1']), NOTE()]);
      await layout(line(tree), 1);
      await layout(byId(tree, 'memory-pieces'), 50);
      await layout(byId(tree, 'memory-piece-block-0'), 0, 200);
      await layout(byId(tree, 'memory-piece-2'), 210, 44);
      await layout(byId(tree, 'memory-map-slot'), 270, 192);
      expect(top(tree, 'memory-line-node-0')).toBe(49);
    });

    it('with no map, to the last piece\'s bottom', async () => {
      const tree = await card([PHOTOS(['p1'], null), UNPLACED_NOTE]);
      await layout(line(tree), 0);
      await layout(byId(tree, 'memory-pieces'), 50);
      await layout(byId(tree, 'memory-piece-block-0'), 0, 200);
      const note = hostParent(tree.root.findAllByType(Text).find((t) => [].concat(t.props.children).includes(UNPLACED_NOTE.content)));
      await layout(note, 210, 66);
      const stroke = flat(byId(tree, 'memory-line-stroke'));
      expect(stroke.top).toBe(53.5);
      expect(stroke.top + stroke.height).toBe(50 + 210 + 66);
    });

    it('a memory that starts with a note starts level with the note\'s number', async () => {
      const tree = await card([NOTE(), PHOTOS(['p1'])]);
      await layout(line(tree), 0);
      await layout(byId(tree, 'memory-pieces'), 40);
      await layout(byId(tree, 'memory-piece-1'), 0, 44);
      await layout(byId(tree, 'memory-piece-block-1'), 54, 200);
      await layout(byId(tree, 'memory-map-slot'), 300, 192);
      expect(flat(byId(tree, 'memory-line-stroke')).top).toBe(40 + 11);
    });

    it('a voice clip\'s dot sits level with its number, in the middle of the player row', async () => {
      const tree = await card([VOICE(), PHOTOS(['p1'])]);
      await layout(line(tree), 0);
      await layout(byId(tree, 'memory-pieces'), 40);
      await layout(byId(tree, 'memory-piece-1'), 0, 60);
      await layout(hostParent(byId(tree, 'memory-inline-badge-1')), 0, 48);
      expect(top(tree, 'memory-line-dot-1')).toBe(40 + 24 - 4);
    });

    it('marks not measured yet are not shown', async () => {
      const tree = await card([PHOTOS(['p1']), NOTE()]);
      expect(flat(byId(tree, 'memory-line-node-0')).display).toBe('none');
      expect(byId(tree, 'memory-line-stroke')).toBeUndefined();
    });
  });
});

// ---------------------------------------------------------------------------
// 103 T009 (FR-011; US2-7): right-to-left notes
// ---------------------------------------------------------------------------

describe('103 T009: right-to-left notes', () => {
  const flat = (node) => StyleSheet.flatten(node.props.style) || {};
  // Invented words.
  const ARABIC = 'ذهبنا إلى البحيرة في الصباح الباكر وأطعمنا البط';
  const HEBREW = 'הלכנו לאגם בבוקר והאכלנו את הברווזים';
  const ENGLISH = 'We went to the lake early and fed the ducks';
  const note = (content, location = SPOT) => ({ type: 'text', content, location });
  const card = (blocks, look = 'white', journalLook = lookFor(look), extra = {}) => render(
    { entry: entryWith({ contentBlocks: blocks }), isVisible: false, ...extra }, look, journalLook,
  );
  const wordsOf = (tree, content) => tree.root.findAllByType(Text)
    .find((t) => [].concat(t.props.children).some((c) => typeof c === 'string' && c.startsWith(content.slice(0, 20))));
  const readMoreControl = (tree) => tree.root.findAll((n) => typeof n.props.onPress === 'function'
    && n.findAllByType(Text).some((t) => t.props.children === 'Read more'))[0];

  it.each([['Arabic', ARABIC], ['Hebrew', HEBREW]])('a %s note reads right to left and is right-aligned', async (_name, words) => {
    const tree = await card([note(words)]);
    const s = flat(wordsOf(tree, words));
    expect(s.writingDirection).toBe('rtl');
    expect(s.textAlign).toBe('right');
  });

  it('its number is first in logical order, so it sits at the start on the right', async () => {
    const tree = await card([note(ARABIC)]);
    const text = wordsOf(tree, ARABIC);
    const children = [].concat(text.props.children).filter((c) => c !== null && c !== false && c !== undefined);
    expect(children[0].props.badge).toEqual(expect.objectContaining({ number: 1 }));
    expect(children[1].startsWith('\u00A0')).toBe(true);
    expect(children[2]).toBe(ARABIC);
  });

  it('"Read more" is on the right and in the accent', async () => {
    const look = lookFor('white');
    const tree = await card([note(`${ARABIC} `.repeat(12))], 'white', look);
    const control = readMoreControl(tree);
    expect(control).toBeDefined();
    expect(flat(control).alignSelf).toBe('flex-end');
    const label = control.findAllByType(Text).find((t) => t.props.children === 'Read more');
    expect(flat(label).color).toBe(look.colours.panel.strong);
  });

  it('keeps the person\'s own font, size and text colour', async () => {
    const tree = await card([note(ARABIC), note(ENGLISH, OTHER_SPOT)]);
    const rtl = flat(wordsOf(tree, ARABIC));
    const ltr = flat(wordsOf(tree, ENGLISH));
    ['fontFamily', 'fontSize', 'lineHeight', 'color'].forEach((k) => expect(rtl[k]).toBe(ltr[k]));
  });

  it('a left-to-right note is unchanged', async () => {
    const tree = await card([note(`${ENGLISH} `.repeat(12))]);
    const s = flat(wordsOf(tree, ENGLISH));
    expect(s.writingDirection).toBeUndefined();
    expect(s.textAlign).toBeUndefined();
    expect(flat(readMoreControl(tree)).alignSelf).toBeUndefined();
  });

  it.each([
    ['Classic', {}],
    ['Home\'s New card', { newLook: true }],
  ])('%s does not change an Arabic note', async (_name, extra) => {
    const tree = await card([note(`${ARABIC} `.repeat(12))], 'white', null, extra);
    const s = flat(wordsOf(tree, ARABIC));
    expect(s.writingDirection).toBeUndefined();
    expect(s.textAlign).toBeUndefined();
    expect(flat(readMoreControl(tree)).alignSelf).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// 103 T015 (US5-2, FR-017): the person's own memory text colour is not overridden
// ---------------------------------------------------------------------------

describe('103 T015: the person\'s own memory text colour on the New Journal card', () => {
  const NOTE_WORDS = 'Walk to the harbour';
  const wordsStyle = (tree) => {
    const t = tree.root.findAllByType(Text).find((n) => [].concat(n.props.children).includes(NOTE_WORDS));
    return StyleSheet.flatten(t.props.style);
  };
  const withColour = (textColour) => LookService.getCachedLookSync.mockReturnValue({ ...NEVER_CHOSEN, textColour });
  const draw = (look) => render({ entry: entryWith({ contentBlocks: [{ type: 'text', content: NOTE_WORDS }] }), isVisible: false }, look);

  it('Light: exactly the colour the person chose', async () => {
    withColour('#2255aa');
    expect(wordsStyle(await draw('white')).color).toBe('#2255aa');
  });

  it('Dark: a chosen colour that already reads is exactly as chosen', async () => {
    withColour('#ffcc00');
    expect(wordsStyle(await draw('dark')).color).toBe('#ffcc00');
  });

  it('Dark: a chosen colour that does not read is lightened to 4.5:1 on the card, as today -- never replaced by the default', async () => {
    withColour('#1a237e');
    const { colours } = lookFor('dark');
    const colour = wordsStyle(await draw('dark')).color;
    expect(colour).not.toBe('#1a237e');
    expect(colour).not.toBe(colours.panel.text);
    expect(contrastRatio(colour, colours.panel.card[0])).toBeGreaterThanOrEqual(4.5);
  });

  it.each([[null, 'dark'], ['#333333', 'white']])('with %s chosen (the automatic colour) on %s the card\'s own text colour is used', async (chosen, look) => {
    withColour(chosen);
    expect(wordsStyle(await draw(look)).color).toBe(lookFor(look).colours.panel.text);
  });
});

// ---------------------------------------------------------------------------
// 103 T015 fix round 1 (FR-017, SC-005): the status lines read 4.5:1 on the New Journal card
// ---------------------------------------------------------------------------

describe('103 T015 fix: status-line text and icons on the New Journal card', () => {
  const { palettes } = require('../../../theme/palettes');
  const LINES = [
    ['waiting', { shareState: ShareState.WAITING }, SHARE_LINES[ShareState.WAITING]],
    ['refused', { shareState: ShareState.REFUSED }, SHARE_LINES[ShareState.REFUSED]],
  ];
  const lineText = (tree, words) => StyleSheet.flatten(
    tree.root.findAllByType(Text).find((t) => [].concat(t.props.children).includes(words)).props.style,
  ).color;
  const lineIcon = (tree, name) => tree.root.findAll((n) => n.type === 'Icon' && n.props.name === name)[0].props.color;

  describe.each(['white', 'dark'])('%s', (look) => {
    it.each(LINES)('%s: the text reads 4.5:1 and the icon 3:1 on the card', async (_n, fields, words) => {
      const card = lookFor(look).colours.panel.card[0];
      const tree = await render({ entry: entryWith(fields), onReshare: jest.fn() }, look);
      expect(contrastRatio(lineText(tree, words), card)).toBeGreaterThanOrEqual(4.5);
      const icon = fields.shareState === ShareState.REFUSED ? 'eye-off-outline' : 'time-outline';
      expect(contrastRatio(lineIcon(tree, icon), card)).toBeGreaterThanOrEqual(3);
    });

    it('the unfinished-edit line reads 4.5:1 on the card', async () => {
      const card = lookFor(look).colours.panel.card[0];
      const tree = await render({ hasUnfinishedEdit: true, onContinueEdit: jest.fn() }, look);
      expect(contrastRatio(lineText(tree, 'Unfinished edit — continue'), card)).toBeGreaterThanOrEqual(4.5);
    });

    // Home's New card (newLook) is a New screen too: FR-017 holds there as well.
    it.each(LINES)('Home\'s New card: the %s text reads 4.5:1 and the icon 3:1 on its card', async (_n, fields, words) => {
      const card = screenStyleColours(look).panel.card[0];
      const tree = await render({ entry: entryWith(fields), onReshare: jest.fn(), newLook: true }, look, null);
      expect(contrastRatio(lineText(tree, words), card)).toBeGreaterThanOrEqual(4.5);
      const icon = fields.shareState === ShareState.REFUSED ? 'eye-off-outline' : 'time-outline';
      expect(contrastRatio(lineIcon(tree, icon), card)).toBeGreaterThanOrEqual(3);
    });

    it.each(LINES)('Classic keeps today\'s colour for the %s line', async (name, fields, words) => {
      const tree = await render({ entry: entryWith(fields), onReshare: jest.fn() }, look, null);
      const expected = name === 'waiting' ? palettes[look].textMuted : palettes[look].textAmber;
      expect(lineText(tree, words)).toBe(expected);
    });
  });
});
