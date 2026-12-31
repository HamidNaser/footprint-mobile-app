/**
 * 094 T019 (FR-015, FR-017, FR-018, FR-020, FR-026, SC-003, SC-004, US3-1, US3-2, US3-3): the year
 * and age pages inside the New palette.
 *
 * The real New Timeline (`NewTimelineScreen`: `PaletteOverride` with `newTimelinePalette(look,
 * cover)` around the variant provider around today's `TimelineScreen`) is mounted with the data
 * endpoints mocked, White and Dark, with two cover colours (#5a3a26, #0066ad). On each page drawn:
 *
 * - nothing unreadable (`lookKit.unreadable`, 3:1 against what is drawn behind it);
 * - on White, no colour in any style or icon is a Classic dark-blue Timeline value (the set the
 *   palette guard in `theme/__tests__/newTimelinePalette.test.js` uses);
 * - on Dark, no light surface (`lookKit.whiteLeft`, plus any opaque fill brighter than the card);
 * - every control of the brief's "What opens after choosing" that today's page has is present.
 *
 * Drawn through the whole screen: the Generations year page (header with back / previous / next /
 * year, caption, photos with the Photos / Map tabs, Highlights, a memory row with star and Hide,
 * the "and N more" Show all link), the open memory (MemoryPanel with "Open in Journal"), Show all,
 * the "Jump to a year" sheet, the Same year page and its calendar (year form), the Same age page and
 * its calendar (age form). "Not for me" and Undo need someone else's gathering in a highlight list,
 * which the reader's own Generations page never has, so `HighlightList` is drawn on its own for
 * them, inside the same palette and variant.
 *
 * The mark (FR-015, US3-3): previous / next, the sideways swipe and "Jump to a year" on a year page
 * leave the list's mark on the year opened FROM THE LIST; back on the list it is marked and the
 * list is scrolled back to where it was.
 *
 * Not drawn here: the maps' tiles (media, FR-019; the map tab is pressed, its panel scanned), the
 * full-screen viewer (media).
 */
jest.setTimeout(60000);

let mockCover = '#5a3a26';
const mockNav = { navigate: jest.fn() };

jest.mock('@expo/vector-icons', () => {
  const { IconStub } = require('../../../theme/testing/lookKit');
  return { Ionicons: IconStub, MaterialIcons: IconStub, FontAwesome: IconStub, MaterialCommunityIcons: IconStub, Feather: IconStub };
});
jest.mock('../../../context/AuthContext', () => ({
  __esModule: true,
  useAuth: () => ({
    user: { id: 'viewer-1', name: 'Maria', birthDate: '1985-03-01', _etag: 'e1' },
    isAuthenticated: true,
    fetchProfile: () => Promise.resolve({}),
  }),
}));
jest.mock('../../../api/LifelineApi', () => ({
  getLifeline: jest.fn(),
  getLifelineChain: jest.fn(() => Promise.resolve(null)),
  getLifelineYear: jest.fn(),
  setTimelineMark: jest.fn(() => Promise.resolve()),
  clearTimelineMark: jest.fn(() => Promise.resolve()),
  hideTrip: jest.fn(),
  unhideTrip: jest.fn(),
  dismissCandidate: jest.fn(() => Promise.resolve()),
  restoreCandidate: jest.fn(() => Promise.resolve()),
}));
jest.mock('../../../api/JournalApi', () => ({ JournalApi: { getEntry: jest.fn() } }));
jest.mock('../../../components/journal/JournalEntryCard', () => ({
  __esModule: true,
  isOwnMemory: (entry, currentUserId) => !!currentUserId && (entry?.userId === currentUserId || entry?.authorId === currentUserId),
}));
jest.mock('../../../components/media/AudioPlayer', () => {
  const R = require('react');
  return { __esModule: true, AudioPlayer: (props) => R.createElement('AudioPlayer', props) };
});
jest.mock('../../../components/media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});
jest.mock('../../../components/media/VideoThumbnail', () => {
  const R = require('react');
  return { __esModule: true, VideoThumbnail: (props) => R.createElement('VideoThumbnail', props) };
});
jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNav, useFocusEffect: () => {} }));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => mockCover }));
jest.mock('../../../theme/scriptFont', () => ({ useScriptFont: () => 'DancingScript' }));
jest.mock('../../../services/CoverColourService', () => ({ CoverColourService: { refresh: jest.fn() } }));
jest.mock('../../../components/Avatar', () => () => null);

import React from 'react';
import { FlatList, PanResponder, StyleSheet, Text } from 'react-native';
import { act } from 'react-test-renderer';

import {
  renderLook, unmountAll, scan, unreadable, whiteLeft, parseColour, contrast, norm,
} from '../../../theme/testing/lookKit';
import { palettes } from '../../../theme/palettes';
import { screenStyleColours } from '../../../theme/screenStyleColours';
import { relativeLuminance } from '../../../theme/journalLook';
import { newTimelinePalette, NEW_TIMELINE_FACE_INITIALS, NEW_TIMELINE_UNCHANGED } from '../../../theme/newTimelinePalette';
import { classicTimelineDarkBlue } from '../../../theme/testing/timelineDarkBlue';
import { PaletteOverride } from '../../../theme/LookProvider';
import { getLifeline, getLifelineChain, getLifelineYear } from '../../../api/LifelineApi';
import { JournalApi } from '../../../api/JournalApi';
import NewTimelineScreen, { PARTS } from '../NewTimelineScreen';
import TimelineScreen from '../../../screens/TimelineScreen';
import { GenerationRow } from '../GenerationRow';
import { CompareRow } from '../CompareRow';
import { TimelineTabs } from '../NewHeaderAndTabs';
import { TimelineVariantProvider } from '../../../components/timeline/TimelineVariant';
import HighlightList from '../../../components/timeline/HighlightList';

global.IS_REACT_ACT_ENVIRONMENT = true;

const COVERS = ['#5a3a26', '#0066ad'];
const LOOKS = ['white', 'dark'];
const CASES = LOOKS.flatMap((look) => COVERS.map((c) => [look, c]));

// ---- The world: Maria (the reader, 1985), her father Karim (1960), his father Khaled (1935) ----

const MARIA = { personId: 'p1', isSelf: true, name: 'Maria', avatar: null, birthYear: 1985 };
const KARIM = { personId: 'p2', isSelf: false, name: 'Karim', avatar: null, birthYear: 1960 };
const KHALED = { personId: 'p4', isSelf: false, name: 'Khaled', avatar: null, birthYear: 1935 };
const PEOPLE = { p1: MARIA, p2: KARIM, p4: KHALED };
const YEARS = [2019, 2018, 2015];

const photoItem = (id) => ({ id, url: `https://x.test/${id}.jpg`, thumbnailUrl: `https://x.test/${id}-t.jpg`, kind: 'photo', location: { lat: 31.95, lng: 35.93, name: 'Amman' } });
const yearRow = (personId, year) => ({
  year, momentCount: 3, isBirthYear: false, milestones: [],
  previewMedia: [{ id: `${personId}-${year}`, thumbnailUrl: 'https://x.test/a.jpg' }],
});
const overviewFor = (personId) => {
  const person = personId == null ? MARIA : PEOPLE[personId];
  return {
    person,
    years: YEARS.map((y) => yearRow(person.personId, y)),
    lineage: personId == null ? [MARIA, KARIM, KHALED] : [person],
  };
};
const memoryOf = (key, year) => ({
  entryId: `m-${key}-${year}`,
  title: `${PEOPLE[key].name} in ${year}`,
  text: `${PEOPLE[key].name} in ${year}`,
  date: `${year}-03-04`,
  datePrecision: 'day',
  media: [photoItem(`m-${key}-${year}-a`), photoItem(`m-${key}-${year}-b`)],
  place: { name: 'Amman', lat: 31.95, lng: 35.93 },
  authorId: key === 'p1' ? 'viewer-1' : `user-${key}`,
});
const extraOf = (key, year) => ({ ...memoryOf(key, year), entryId: `m-${key}-${year}-x`, title: `${PEOPLE[key].name} later in ${year}`, text: `${PEOPLE[key].name} later in ${year}`, date: `${year}-08-02` });

const RAW_ENTRY = {
  id: 'm-p1-2019', journalId: 'journal-1', userId: 'viewer-1', date: '2019-03-04', datePrecision: 'day',
  createdAt: '2019-03-04T10:00:00.000Z', visibility: 'family', location: { lat: 31.9, lng: 35.9, name: 'Zarqa' },
  contentBlocks: [{ id: 'b1', type: 'text', content: 'She was waiting for a bus that never came.' }],
};

function yearFor(personId, year, options = {}) {
  const key = personId ?? 'p1';
  if (options.view === 'all') return Promise.resolve({ moments: [memoryOf(key, year), extraOf(key, year)], hiddenTrips: [] });
  return Promise.resolve({
    highlights: [{ kind: 'moment', event: null, tripMembers: null, moment: memoryOf(key, year), reason: { kind: 'starred' } }],
    moreCount: 1,
    caption: { text: 'Married · Moved to Amman', source: 'auto' },
    gateway: [],
  });
}

beforeEach(() => {
  mockNav.navigate.mockClear();
  getLifeline.mockReset();
  getLifeline.mockImplementation((personId) => Promise.resolve(overviewFor(personId ?? null)));
  getLifelineYear.mockReset();
  getLifelineYear.mockImplementation(yearFor);
  JournalApi.getEntry.mockReset();
  JournalApi.getEntry.mockResolvedValue(RAW_ENTRY);
});
afterEach(unmountAll);

// ---- Helpers ----

const flush = () => act(async () => { for (let i = 0; i < 8; i += 1) await Promise.resolve(); });
const settle = async () => { await flush(); await flush(); };
const hosts = (tree, id) => tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const has = (tree, id) => hosts(tree, id).length > 0;
const pressable = (tree, id) => tree.root.findAll((n) => n.props.testID === id && typeof n.props.onPress === 'function')[0];
async function press(tree, id) {
  const node = pressable(tree, id);
  if (!node) throw new Error(`nothing pressable with testID ${id}`);
  await act(async () => { node.props.onPress(); });
  await settle();
}
const textOf = (node) => [].concat(node.props.children).flat(3).filter((c) => typeof c === 'string' || typeof c === 'number').join('');
const texts = (tree) => tree.root.findAllByType(Text).map(textOf);
const labelled = (tree, label) => tree.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityLabel === label).length > 0;

async function mountNew(look, cover) {
  mockCover = cover;
  const navigation = { navigate: jest.fn(), addListener: jest.fn(() => () => {}) };
  const tree = await renderLook(<NewTimelineScreen navigation={navigation} />, look);
  await settle();
  return { tree, navigation };
}
async function openGenerationsYear(look, cover) {
  const got = await mountNew(look, cover);
  await press(got.tree, 'year-row-2019');
  return got;
}
const chooseTab = async (tree, id) => {
  await act(async () => { tree.root.findByType(TimelineTabs).props.onChange(id); });
  await settle();
};

// ---- What "in the New colours" means, per page ----

/** Classic's dark-blue Timeline values on White, as the palette guard defines them (one shared
 * definition), less the media roles kept on purpose (FR-019: `timelineMedia`, the dark stage behind
 * a photo), as the guard leaves out NEW_TIMELINE_UNCHANGED. */
const DARK_BLUE = classicTimelineDarkBlue({ except: NEW_TIMELINE_UNCHANGED });
const COLOUR_KEYS = ['color', 'backgroundColor', 'borderColor', 'borderTopColor', 'borderBottomColor',
  'borderLeftColor', 'borderRightColor', 'tintColor', 'textDecorationColor'];

/** Every colour any host element is drawn with: its style's colours and a `color` prop (icons). */
function coloursDrawn(tree) {
  const out = [];
  tree.root.findAll((n) => typeof n.type === 'string').forEach((n) => {
    const style = StyleSheet.flatten(n.props.style) || {};
    COLOUR_KEYS.forEach((k) => { if (typeof style[k] === 'string') out.push({ where: n.props.testID || n.type, key: k, colour: style[k] }); });
    if (typeof n.props.color === 'string') out.push({ where: n.props.name || n.props.testID || n.type, key: 'color', colour: n.props.color });
  });
  return out;
}
const darkBlueLeft = (tree) => coloursDrawn(tree)
  .filter((c) => DARK_BLUE.has(norm(c.colour)))
  .map((c) => `${c.where}.${c.key} = ${c.colour}`);

/** On Dark: White-only surfaces (`whiteLeft`) and any opaque fill lighter than the New card. */
function lightOnDark(found, cover) {
  const card = parseColour(newTimelinePalette('dark', cover).timelinePanel);
  const cardLum = relativeLuminance({ r: card[0], g: card[1], b: card[2] });
  // 094-Q1 (FR-024): a face with no picture stands in for a photograph and is the same brown
  // gradient on both looks, so its fill is not a White surface left on Dark.
  const faceFill = norm(NEW_TIMELINE_FACE_INITIALS.middle);
  const light = found.fills
    .filter((f) => norm(f.colour) !== faceFill)
    // 103 T002: Dark's accent is a light fill by design (buttons, the chosen mark), not a card.
    .filter((f) => norm(f.colour) !== norm(screenStyleColours('dark', cover).te.filledPill))
    .filter((f) => relativeLuminance({ r: f.rgb[0], g: f.rgb[1], b: f.rgb[2] }) > Math.max(0.15, cardLum * 2))
    .map((f) => `fill ${f.colour}`);
  return [...whiteLeft(found), ...light];
}

/** The three checks every page gets. */
function expectNewColours(tree, look, cover) {
  const found = scan(tree, look);
  expect(found.texts.length).toBeGreaterThan(0);
  // A disabled control (the year arrow with no further year) is deliberately dim: timelineDisabled,
  // the quiet colour at half strength, as Classic's own disabled arrow is (WCAG exempts it).
  const disabled = norm(newTimelinePalette(look, cover).timelineDisabled);
  expect(unreadable(found, 3).filter((m) => !m.includes(`: ${disabled} on`))).toEqual([]);
  if (look === 'white') expect(darkBlueLeft(tree)).toEqual([]);
  else expect(lightOnDark(found, cover)).toEqual([]);
  // The New page and its cards, not Classic's dark blue, on both looks.
  const pal = newTimelinePalette(look, cover);
  expect(coloursDrawn(tree).some((c) => norm(c.colour) === norm(pal.timelinePage))).toBe(true);
}

// ---- The pages ----

describe.each(CASES)('New %s, cover %s', (look, cover) => {
  it('the Generations year page: New colours and every control', async () => {
    const { tree } = await openGenerationsYear(look, cover);
    expect(texts(tree).some((t) => /Maria in 2019/.test(t))).toBe(true);
    // Header: back, previous / next year, the year that opens "Jump to a year".
    ['year-header-back', 'year-header-previous', 'year-header-next', 'year-header-year'].forEach((id) => expect([id, has(tree, id)]).toEqual([id, true]));
    // Caption, photos with the underline Photos / Map tabs, strip and position.
    expect(texts(tree)).toContain('Married · Moved to Amman');
    ['year-media', 'year-media-mode-toggle', 'underline-tab-photos', 'underline-tab-map', 'year-media-strip', 'year-media-position'].forEach((id) => expect([id, has(tree, id)]).toEqual([id, true]));
    // Highlights with the reader's own controls, expand, and "and N more" (Show all).
    ['highlight-list', 'moment-row-star', 'moment-row-hide', 'moment-row-expand', 'highlight-list-show-all'].forEach((id) => expect([id, has(tree, id)]).toEqual([id, true]));
    expect(has(tree, 'year-swipe-region')).toBe(true);
    expectNewColours(tree, look, cover);
  });

  it('the map tab of the year page', async () => {
    const { tree } = await openGenerationsYear(look, cover);
    await press(tree, 'underline-tab-map');
    expectNewColours(tree, look, cover);
  });

  it('an open memory: MemoryPanel with "Open in Journal"', async () => {
    const { tree, navigation } = await openGenerationsYear(look, cover);
    await press(tree, 'moment-row-expand');
    expect(has(tree, 'memory-panel-memory')).toBe(true);
    expect(texts(tree).some((t) => /waiting for a bus/.test(t))).toBe(true);
    expect(labelled(tree, 'Open in Journal')).toBe(true);
    expectNewColours(tree, look, cover);
    const open = tree.root.findAll((n) => n.props.accessibilityLabel === 'Open in Journal' && typeof n.props.onPress === 'function')[0];
    await act(async () => { open.props.onPress(); });
    expect(navigation.navigate).toHaveBeenCalledWith('Journal', expect.anything());
  });

  it('Show all, with "Back to highlights"', async () => {
    const { tree } = await openGenerationsYear(look, cover);
    await press(tree, 'highlight-list-show-all');
    expect(has(tree, 'show-all-list')).toBe(true);
    expect(has(tree, 'show-all-back')).toBe(true);
    expect(texts(tree).some((t) => /Maria later in 2019/.test(t))).toBe(true);
    expectNewColours(tree, look, cover);
  });

  it('the "Jump to a year" sheet', async () => {
    const { tree } = await openGenerationsYear(look, cover);
    await press(tree, 'year-header-year');
    expect(has(tree, 'jump-to-year-sheet')).toBe(true);
    YEARS.forEach((y) => expect([y, has(tree, `jump-to-year-${y}`)]).toEqual([y, true]));
    expectNewColours(tree, look, cover);
  });

  it('the Same year page and its calendar (year form)', async () => {
    const { tree } = await mountNew(look, cover);
    await chooseTab(tree, 'sameYear');
    await press(tree, 'same-year-row-2019');
    ['same-year-header-back', 'same-year-header-previous', 'same-year-header-next', 'same-year-header-year',
      'same-year-photos', 'same-year-photos-tabs', 'underline-tab-photos', 'underline-tab-map', 'same-year-list']
      .forEach((id) => expect([id, has(tree, id)]).toEqual([id, true]));
    expectNewColours(tree, look, cover);

    await press(tree, 'same-year-header-year');
    expect(has(tree, 'calendar-sheet')).toBe(true);
    expect(has(tree, 'calendar-view-year')).toBe(true);
    expectNewColours(tree, look, cover);
  });

  it('the Same age page and its calendar (age form)', async () => {
    const { tree } = await mountNew(look, cover);
    await chooseTab(tree, 'sameAge');
    // Maria's 2019 is age 34.
    await press(tree, 'same-age-row-34');
    ['same-year-header-back', 'same-year-header-previous', 'same-year-header-next', 'same-year-header-year',
      'same-year-photos', 'same-year-photos-tabs', 'underline-tab-photos', 'underline-tab-map', 'same-year-list']
      .forEach((id) => expect([id, has(tree, id)]).toEqual([id, true]));
    expect(texts(tree)).toContain('Age 34');
    expectNewColours(tree, look, cover);

    await press(tree, 'same-year-header-year');
    expect(has(tree, 'calendar-sheet')).toBe(true);
    expect(has(tree, 'calendar-age-header')).toBe(true);
    expectNewColours(tree, look, cover);
  });

  it('"Not for me" and Undo on someone else\'s gathering (HighlightList on its own)', async () => {
    const pal = newTimelinePalette(look, cover);
    const gathering = { kind: 'moment', event: null, tripMembers: null, moment: memoryOf('p2', 2019), reason: { kind: 'gathering', dismissKey: 'g-1' } };
    const tree = await renderLook(
      <PaletteOverride palette={pal}>
        <TimelineVariantProvider parts={PARTS}>
          <HighlightList highlights={[gathering]} moreCount={0} year={2019} currentUserId="viewer-1" isOwnTimeline={false} personId="p2" />
        </TimelineVariantProvider>
      </PaletteOverride>,
      look,
    );
    await settle();
    expect(has(tree, 'moment-row-not-for-me')).toBe(true);
    const found = scan(tree, look);
    // Drawn on the year page's background, which a lone list does not paint itself.
    found.texts.forEach((t) => { t.bg = parseColour(pal.timelinePage); });
    expect(unreadable(found, 3)).toEqual([]);
    if (look === 'white') expect(darkBlueLeft(tree)).toEqual([]);
    else expect(lightOnDark(found, cover)).toEqual([]);

    await press(tree, 'moment-row-not-for-me');
    expect(has(tree, 'moment-row-undo')).toBe(true);
    if (look === 'white') expect(darkBlueLeft(tree)).toEqual([]);
  });
});

// ---- Same year's photo arrows: a photo colour in New (fix round 1) ----

const arrowColours = (tree) => ['same-year-photos-previous', 'same-year-photos-next']
  .map((id) => hosts(tree, id)[0].findAll((n) => n.type === 'Icon')[0].props.color);
async function openSameYearPage(look, cover) {
  const { tree } = await mountNew(look, cover);
  await chooseTab(tree, 'sameYear');
  await press(tree, 'same-year-row-2019');
  return tree;
}

describe('Same year photo arrows over the photo', () => {
  // The chevrons sit on `overlay` over the photo stage (`timelineMedia`): under New they are drawn
  // in `onMedia`, as everything else on a photo is, so they read on White as well as Dark.
  it.each(CASES)('New %s %s: drawn in onMedia, at 3:1 or better on the overlay', async (look, cover) => {
    const tree = await openSameYearPage(look, cover);
    const pal = newTimelinePalette(look, cover);
    expect(arrowColours(tree)).toEqual([pal.onMedia, pal.onMedia]);
    const stage = parseColour(pal.timelineMedia);
    const ov = parseColour(pal.overlay);
    const bg = [0, 1, 2].map((i) => Math.round(ov[i] * ov[3] + stage[i] * (1 - ov[3]))).concat([1]);
    arrowColours(tree).forEach((c) => expect(contrast(parseColour(c), bg)).toBeGreaterThanOrEqual(3));
  });

  it.each(LOOKS)('Classic %s: still the Timeline text colour, exactly as today', async (look) => {
    const navigation = { navigate: jest.fn(), addListener: jest.fn(() => () => {}) };
    const tree = await renderLook(<TimelineScreen navigation={navigation} />, look);
    await settle();
    await press(tree, 'timeline-mode-same-year');
    await press(tree, 'same-year-row-2019');
    expect(arrowColours(tree)).toEqual([palettes[look].timelineText, palettes[look].timelineText]);
  });
});

// ---- The list's mark (FR-015, US3-3) ----

const chosenYears = (tree) => tree.root.findAllByType(GenerationRow).filter((r) => r.props.chosen).map((r) => r.props.row.year);

describe('the mark is the year opened from the list', () => {
  // As `TimelineScreen.moving.test.js` does: `PanResponder.create` hands back its config as the
  // handlers, so the swipe region carries TimelineScreen's own `onPanResponderRelease`.
  let pan;
  let scrollToOffset;
  beforeEach(() => {
    pan = jest.spyOn(PanResponder, 'create').mockImplementation((config) => ({ panHandlers: config }));
    scrollToOffset = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
  });
  afterEach(() => { pan.mockRestore(); scrollToOffset.mockRestore(); });

  const shownYear = (tree) => textOf(hosts(tree, 'year-header-year')[0].findAllByType(Text)[0]);

  it.each(LOOKS)('%s: previous, next, swipe and jump leave it; back on the list it shows and the scroll is kept', async (look) => {
    const { tree } = await mountNew(look, COVERS[0]);
    expect(chosenYears(tree)).toEqual([]);

    // The list is scrolled, then 2018 is opened from it.
    act(() => { tree.root.findAllByProps({ testID: 'year-list' })[0].props.onScroll({ nativeEvent: { contentOffset: { x: 0, y: 240 } } }); });
    await press(tree, 'year-row-2018');
    expect(shownYear(tree)).toMatch(/2018/);

    // Previous and next.
    await press(tree, 'year-header-previous');
    expect(shownYear(tree)).not.toMatch(/2018/);
    await press(tree, 'year-header-next');
    await press(tree, 'year-header-next');
    expect(shownYear(tree)).toMatch(/2019/);

    // The sideways swipe (a finger moving right: the year before).
    await act(async () => { hosts(tree, 'year-swipe-region')[0].props.onPanResponderRelease({}, { dx: 200, dy: 0 }); });
    await settle();
    expect(shownYear(tree)).toMatch(/2018/);
    await act(async () => { hosts(tree, 'year-swipe-region')[0].props.onPanResponderRelease({}, { dx: 200, dy: 0 }); });
    await settle();
    expect(shownYear(tree)).toMatch(/2015/);

    // "Jump to a year".
    await press(tree, 'year-header-year');
    await press(tree, 'jump-to-year-2019');
    expect(shownYear(tree)).toMatch(/2019/);

    // Back on the list: 2018, the year opened from it, is marked, and the scroll comes back.
    await press(tree, 'year-header-back');
    act(() => { tree.root.findAllByProps({ testID: 'year-list' })[0].props.onContentSizeChange?.(390, 1200); });
    expect(chosenYears(tree)).toEqual([2018]);
    expect(scrollToOffset).toHaveBeenCalledWith({ offset: 240, animated: false });
  });

  it.each(LOOKS)('%s: 094-Q1 (FR-015) a switch flip on the same person clears it', async (look) => {
    // A real chain: Maria's father Karim and mother Lina are both recorded, so the switch at
    // depth 0 has two sides. The line answered is resolved, as the backend answers it.
    const LINA = { personId: 'p3', isSelf: false, name: 'Lina', avatar: null, birthYear: 1962 };
    const parents = { p1: { father: KARIM, mother: LINA }, p2: { father: KHALED, mother: null }, p3: { father: null, mother: null }, p4: { father: null, mother: null } };
    const everyone = { ...PEOPLE, p3: LINA };
    getLifelineChain.mockImplementation((personId, path = []) => {
      const steps = [];
      const resolved = [];
      let current = personId == null ? MARIA : everyone[personId];
      while (current) {
        const { father, mother } = parents[current.personId];
        steps.push({ person: current, father, mother });
        const wanted = path[steps.length - 1];
        const next = (wanted === 'mother' ? mother : (wanted === 'father' ? father : null)) || father || mother || null;
        if (next) resolved.push(mother && next.personId === mother.personId ? 'mother' : 'father');
        current = next;
      }
      return Promise.resolve({ steps, path: resolved });
    });
    try {
      const { tree } = await mountNew(look, COVERS[0]);
      await press(tree, 'year-row-2018');
      await press(tree, 'year-header-back');
      expect(chosenYears(tree)).toEqual([2018]);
      // Maria is still the one chosen; only the line above her changes.
      await press(tree, 'people-rail-mother-0');
      expect(getLifelineChain).toHaveBeenLastCalledWith(null, ['mother']);
      expect(chosenYears(tree)).toEqual([]);
    } finally {
      getLifelineChain.mockImplementation(() => Promise.resolve(null));
    }
  });

  const chosenPeriods = (tree, mode) => tree.root.findAllByType(CompareRow)
    .filter((r) => r.props.mode === mode && r.props.chosen).map((r) => r.props.period);

  it.each(LOOKS)('%s, Same year: previous and next on the page leave it; back on the list it shows and the scroll is kept', async (look) => {
    const { tree } = await mountNew(look, COVERS[1]);
    await chooseTab(tree, 'sameYear');
    expect(chosenPeriods(tree, 'sameYear')).toEqual([]);

    act(() => { tree.root.findAllByProps({ testID: 'same-year-years' })[0].props.onScroll({ nativeEvent: { contentOffset: { x: 0, y: 180 } } }); });
    await press(tree, 'same-year-row-2018');
    await press(tree, 'same-year-header-previous');
    await press(tree, 'same-year-header-next');
    await press(tree, 'same-year-header-next');
    expect(textOf(hosts(tree, 'same-year-header-year')[0].findAllByType(Text)[0])).toMatch(/2019/);

    scrollToOffset.mockClear();
    await press(tree, 'same-year-header-back');
    act(() => { tree.root.findAllByProps({ testID: 'same-year-years' })[0].props.onContentSizeChange?.(390, 1200); });
    expect(chosenPeriods(tree, 'sameYear')).toEqual([2018]);
    expect(scrollToOffset).toHaveBeenCalledWith({ offset: 180, animated: false });
  });
});
