/**
 * 077 T034 -- the Places screen on the phone after the redesign (US6, FR-026), changed by 079 T028
 * (the calm look, FR-001, FR-002, FR-015).
 *
 * The panel top (082 T005: ONE line -- switch, search, sort menu, avatar; was title, line, search, chips and sort), group
 * rows as slim text rows (the country keeps its flag; no state, city or landmark picture, although
 * getPlacesWithPictures still hands them over), an open city's places with no "Places in <city>"
 * heading and no sort of its own, the row arrow that toggles without selecting, chips that
 * recompute without a request, the credits link listing only pictures still shown, and a selected
 * place hidden by a chip.
 */

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children),
    SafeAreaProvider: ({ children }) => children,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text } = require('react-native');
  const Icon = ({ name }) => ReactLib.createElement(Text, null, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});

jest.mock('../../api/PlacesApi', () => {
  const getPlaces = jest.fn();
  return {
    getPlaces,
    getPlace: jest.fn(),
    getPlacesWithPictures: jest.fn(),
  };
});

jest.mock('../../services/MemoryQuestionsService', () => ({
  getReceivedMemoryQuestions: jest.fn().mockResolvedValue([]),
  updateMemoryQuestion: jest.fn(),
}));

jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'me', name: 'Nadia', avatarUrl: null } }),
}));

jest.mock('../../components/map/PlaceMapPreview', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { __esModule: true, default: () => ReactLib.createElement(View, { testID: 'map-preview' }) };
});

jest.mock('../../components/media/DerivativeImage', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  // The media item's id, so a test can tell which cover is drawn.
  return {
    __esModule: true,
    default: (props) => ReactLib.createElement(View, { testID: `media-${props.media?.id}`, style: props.style }),
  };
});

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => {
  const ReactForMock = require('react');
  return {
    useNavigation: () => ({ navigate: mockNavigate }),
    useFocusEffect: (effect) => {
      ReactForMock.useEffect(() => effect(), [effect]);
    },
  };
});

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { ActivityIndicator, Image, Linking, Modal, StyleSheet, Text, TextInput } from 'react-native';

import PlacesScreen from '../PlacesScreen';
import { placeDrawing } from '../../assets/places';
import { getPlaces, getPlace, getPlacesWithPictures } from '../../api/PlacesApi';
import { YearMemoriesModal } from '../../components/places';
import { ScreenStylesService } from '../../services/ScreenStylesService';
import { registerPlacesStyle, unregisterPlacesStyle } from '../../components/places/styles/registry';

global.IS_REACT_ACT_ENVIRONMENT = true;

const me = (n) => ({ userId: 'me', name: 'Nadia', avatar: 'https://example.test/me.jpg', relations: ['self'], memoryCount: n });
const sami = (n) => ({ userId: 'sami', name: 'Sami', avatar: null, relations: ['family'], memoryCount: n });
const omar = (n) => ({ userId: 'omar', name: 'Omar', avatar: 'https://example.test/omar.jpg', relations: ['friend'], memoryCount: n });
const year = (y, people) => ({
  year: y, people, avatars: people.map((p) => p.avatar).filter(Boolean),
  memoryCount: people.reduce((s, p) => s + p.memoryCount, 0), hasUntoldStory: false,
});
const place = (id, name, geography, years, covers = { everyone: null, family: null, friends: null }) => ({
  id, name, subtitle: [geography?.city, geography?.region].filter(Boolean).join(', '), image: null,
  covers, geography, status: null, iWasHere: false, photos: [], location: null, years,
});
const US_KS = (city) => ({ country: 'United States', countryCode: 'US', region: 'Kansas', city });

const places = [
  place('p-house', 'Willow house', US_KS('Lenexa'), [year(2025, [me(3), sami(2)]), year(2024, [omar(1)])],
    // Covers are media items, as `image` is (contracts/media-item.md).
    { everyone: { id: 'house-everyone', thumbnailUrl: 'https://cdn.test/house-everyone-t.jpg' },
      family: { id: 'house-family', thumbnailUrl: 'https://cdn.test/house-family-t.jpg' }, friends: null }),
  place('p-shops', 'Shopping and activities', US_KS('Lenexa'), [year(2023, [me(1), sami(1)])]),
  place('p-zoo', 'Aardvark Zoo', US_KS('Olathe'), [year(2022, [sami(9)])]),
  place('p-cafe', 'Café Roma', { country: 'Italy', countryCode: 'IT', region: 'Lazio', city: 'Rome' }, [year(2019, [omar(2)])]),
];
const wiki = (kind, key, role, creator) => ({
  kind, key, role, imageUrl: `https://cdn.test/${key}-${role}.jpg`, thumbnailUrl: `https://cdn.test/${key}-${role}-t.jpg`,
  creator, licenseName: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  sourceUrl: `https://commons.wikimedia.org/wiki/File:${creator}.jpg`,
});
const pictures = [
  wiki('country', 'US', 'banner', 'Liberty'),
  // A Wikipedia-hosted source page is credited too.
  { ...wiki('country', 'IT', 'banner', 'Colosseo'), sourceUrl: 'https://en.wikipedia.org/wiki/File:Colosseo.jpg' },
  wiki('city', 'US/Kansas/Lenexa', 'banner', 'Kelseyneth'),
  // Not from Wikimedia: shown, but not listed in the credits.
  { kind: 'state', key: 'US/Kansas', role: 'seal', imageUrl: 'https://cdn.test/ks-seal.png', thumbnailUrl: null, creator: 'State of Kansas', licenseName: 'Public domain', licenseUrl: null, sourceUrl: 'https://kansas.example/seal' },
];

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};
let mounted = [];
const render = async () => {
  let tree;
  await act(async () => {
    tree = renderer.create(<PlacesScreen />);
  });
  mounted.push(tree);
  await flush();
  return tree;
};
afterEach(() => {
  act(() => mounted.forEach((t) => t.unmount()));
  mounted = [];
});
beforeEach(() => {
  jest.clearAllMocks();
  getPlacesWithPictures.mockImplementation(async () => ({ places, pictures }));
  getPlace.mockImplementation(() => new Promise(() => {}));
});

const textOf = (t) => [].concat(t.props.children).join('');
const allText = (tree) => tree.root.findAllByType(Text).map(textOf);
const byTestID = (tree, id) =>
  tree.root.findAll((n) => typeof n.type !== 'string' && n.props.testID === id && typeof n.props.onPress === 'function').pop();
const nodeById = (tree, id) => tree.root.findAll((n) => typeof n.type !== 'string' && n.props.testID === id).pop();
const tap = async (tree, id) => {
  await act(async () => { byTestID(tree, id).props.onPress(); });
};
const groupKeys = (tree) => {
  const seen = [];
  tree.root
    .findAll((n) => typeof n.type !== 'string' && typeof n.props.testID === 'string'
      && n.props.testID.startsWith('places-group-') && n.props.accessibilityRole)
    .forEach((n) => { if (!seen.includes(n.props.testID)) seen.push(n.props.testID); });
  return seen.map((id) => id.slice('places-group-'.length));
};
const cardIds = (tree) => {
  const seen = [];
  tree.root
    .findAll((n) => typeof n.type !== 'string' && typeof n.props.testID === 'string'
      && n.props.testID.startsWith('place-card-') && typeof n.props.onPress === 'function')
    .forEach((n) => { const id = n.props.testID.slice('place-card-'.length); if (!seen.includes(id)) seen.push(id); });
  return seen;
};

const US = 'c:US';
const KANSAS = 'c:US/r:Kansas';
const LENEXA = 'c:US/r:Kansas/t:Lenexa';
// 077 final-review fix (US1 sc.1): the first load opens the path to the first place, which here is
// United States > Kansas > Olathe (Aardvark Zoo, 9 memories, sorts first), so a heading is tapped
// only when it is still closed, and openLenexa closes Olathe so only Lenexa's cards are drawn.
const OLATHE = 'c:US/r:Kansas/t:Olathe';
const ensureOpen = async (tree, key) => {
  if (!byTestID(tree, `places-group-${key}`).props.accessibilityState?.expanded) await tap(tree, `places-group-${key}`);
};
const openLenexa = async (tree) => {
  await ensureOpen(tree, US);
  await ensureOpen(tree, KANSAS);
  await ensureOpen(tree, LENEXA);
  if (byTestID(tree, `places-group-${OLATHE}`).props.accessibilityState?.expanded) await tap(tree, `places-group-${OLATHE}`);
};

const SORT_LABELS = { memories: 'Most memories', recent: 'Recently visited', name: 'A to Z' };
// 082 T005: the one-line top. Icons are drawn (Ionicons), so a test reads them by name, never by
// a typed glyph. The icon mock above renders each icon as a Text holding its name.
const iconNames = (node) => node.findAllByType(Text).map(textOf);
const openSearch = async (tree) => { await tap(tree, 'places-search-toggle'); };
const search = async (tree, text) => {
  if (!nodeById(tree, 'places-search-input')) await openSearch(tree);
  await act(async () => { nodeById(tree, 'places-search-input').props.onChangeText(text); });
};
const openSortMenu = async (tree) => { await tap(tree, 'places-sort-toggle'); };
const pickSort = async (tree, key) => {
  if (!nodeById(tree, 'places-sort-menu')) await openSortMenu(tree);
  await tap(tree, `places-sort-option-${key}`);
};
const imageSources = (node) => node.findAllByType(Image).map((i) => i.props.source);

// 082 T005 (FR-015, FR-009; US2): the top of Places is ONE line in every style. The switch has no
// icons, search and sort are drawn icon buttons, the avatar is the photo or initial; no title,
// tagline, always-visible search box, separate sort line or bell. Written ahead of the screen
// change (T006), so it fails until then.
describe.each(['classic', 'tree'])('PlacesScreen one-line top, style %s (082 FR-015)', (styleId) => {
  // The tree style's List records what it is handed, so order and narrowing are read from its rows.
  let styleProps = null;
  const TreeStub = (props) => { styleProps = props; return null; };
  // The ordered row keys the list shows: Classic's group rows, or the rows handed to the style.
  const listKeys = (tree) => (styleId === 'classic' ? groupKeys(tree) : (styleProps?.rows ?? []).map((r) => r.key ?? r.id));
  beforeEach(() => {
    styleProps = null;
    ScreenStylesService.getCachedPlacesStyle.mockReturnValue(styleId);
    // A style's own list is not what is asked here; an empty one keeps the top on its own.
    if (styleId !== 'classic') registerPlacesStyle({ id: styleId, label: styleId, List: TreeStub });
  });
  afterEach(() => {
    ScreenStylesService.getCachedPlacesStyle.mockReturnValue('classic');
    if (styleId !== 'classic') unregisterPlacesStyle(styleId);
  });

  it('is one line holding the audience switch, a search button, a sort button and the avatar', async () => {
    const tree = await render();
    const top = nodeById(tree, 'places-top');
    expect(top).toBeTruthy();
    for (const id of ['places-audience-switch', 'places-search-toggle', 'places-sort-toggle', 'places-avatar']) {
      expect(top.findAll((n) => n.props.testID === id).length).toBeGreaterThan(0);
    }
    for (const chip of ['everyone', 'family', 'friends']) {
      expect(top.findAll((n) => n.props.testID === `places-filter-${chip}`).length).toBeGreaterThan(0);
    }
  });

  it('has no title line, tagline, separate search box, sort line or bell', async () => {
    const tree = await render();
    const t = allText(tree);
    expect(t).not.toContain('Your Places');
    expect(t).not.toContain("Every place has a story. Explore the memories you've made.");
    expect(t.some((x) => x.startsWith('Sort by'))).toBe(false);
    expect(nodeById(tree, 'places-sort')).toBeFalsy();
    // The search field is not drawn until the search button is tapped.
    expect(tree.root.findAllByType(TextInput)).toHaveLength(0);
    expect(t).not.toContain('Search countries, cities or places...');
    expect(t).not.toContain('notifications-outline');
    expect(nodeById(tree, 'places-decor')).toBeFalsy();
    expect(imageSources(tree.root)).not.toContain(placeDrawing('city'));
  });

  it('keeps the three audience options in the switch, drawn without icons (FR-009)', async () => {
    const tree = await render();
    const sw = nodeById(tree, 'places-audience-switch');
    expect(sw.findAllByType(Text).map(textOf)).toEqual(['Everyone', 'Family', 'Friends']);
    for (const name of ['globe-outline', 'heart-outline', 'people-outline']) expect(iconNames(sw)).not.toContain(name);
    expect(sw.findAllByType(Image)).toHaveLength(0);
  });

  it('draws search and sort as icons, not typed characters (FR-009)', async () => {
    const tree = await render();
    const searchBtn = byTestID(tree, 'places-search-toggle');
    const sortBtn = byTestID(tree, 'places-sort-toggle');
    expect(searchBtn.findAllByType(Text).map(textOf).length).toBe(1);
    expect(searchBtn.findAllByType(Text).map(textOf)[0]).toMatch(/^search/);
    expect(sortBtn.findAllByType(Text).map(textOf).length).toBe(1);
    expect(sortBtn.findAllByType(Text).map(textOf)[0]).toMatch(/^[a-z-]+$/); // an icon name, not a glyph
    expect(sortBtn.props.accessibilityLabel).toBeTruthy();
    expect(searchBtn.props.accessibilityLabel).toBeTruthy();
  });

  it('the audience switch still recomputes without a request', async () => {
    const tree = await render();
    await tap(tree, 'places-filter-family');
    expect(byTestID(tree, 'places-filter-family').props.accessibilityState.selected).toBe(true);
    expect(getPlacesWithPictures).toHaveBeenCalledTimes(1);
  });

  it('tapping the search button opens a full-width field on the same line, with a close control', async () => {
    const tree = await render();
    await openSearch(tree);
    const top = nodeById(tree, 'places-top');
    const input = top.findAll((n) => typeof n.type !== 'string' && n.props.testID === 'places-search-input').pop();
    expect(input).toBeTruthy();
    expect(tree.root.findAllByType(TextInput)).toHaveLength(1);
    // Full width: the audience switch gives way to the field on the line.
    expect(nodeById(tree, 'places-audience-switch')).toBeFalsy();
    expect(top.findAll((n) => n.props.testID === 'places-search-close').length).toBeGreaterThan(0);
    expect(iconNames(byTestID(tree, 'places-search-close'))).toHaveLength(1);
    expect(iconNames(byTestID(tree, 'places-search-close'))[0]).toMatch(/^close/);
  });

  it('searching narrows the list, and the close control clears the text and shows the full list again', async () => {
    const tree = await render();
    styleProps = null; // only what the style receives once the search is typed counts
    await search(tree, 'zzzz-no-such-place');
    // Search reaches the style: it is told it is searching, or (no rows) is not drawn at all.
    if (styleId === 'tree') expect(styleProps === null || styleProps.searching === true).toBe(true);
    expect(allText(tree)).toContain('Nothing matches your search');
    await tap(tree, 'places-search-close');
    expect(nodeById(tree, 'places-search-input')).toBeFalsy();
    expect(tree.root.findAllByType(TextInput)).toHaveLength(0);
    expect(allText(tree)).not.toContain('Nothing matches your search');
    expect(listKeys(tree).length).toBeGreaterThan(0);
    // Opening it again starts empty.
    await openSearch(tree);
    expect(nodeById(tree, 'places-search-input').props.value).toBe('');
  });

  it('tapping the sort button opens a menu of the three orders with a tick on the current one', async () => {
    const tree = await render();
    expect(nodeById(tree, 'places-sort-menu')).toBeFalsy();
    await openSortMenu(tree);
    const menu = nodeById(tree, 'places-sort-menu');
    expect(menu).toBeTruthy();
    for (const [key, label] of Object.entries(SORT_LABELS)) {
      expect(byTestID(tree, `places-sort-option-${key}`).findAllByType(Text).map(textOf)).toContain(label);
    }
    // Today's default order is Most memories, and only that one carries the tick.
    expect(iconNames(byTestID(tree, 'places-sort-option-memories'))).toContain('checkmark');
    expect(iconNames(byTestID(tree, 'places-sort-option-recent'))).not.toContain('checkmark');
    expect(iconNames(byTestID(tree, 'places-sort-option-name'))).not.toContain('checkmark');
  });

  it('each audience option in the one-line top is itself at least 44 high', async () => {
    const tree = await render();
    for (const id of ['everyone', 'family', 'friends']) {
      const style = StyleSheet.flatten(byTestID(tree, `places-filter-${id}`).props.style);
      expect(style.minHeight).toBeGreaterThanOrEqual(44);
    }
  });

  it('082 T013: search, sort, avatar, close and every sort option are at least 44 x 44 (FR-019)', async () => {
    const tree = await render();
    const size = (id) => {
      const style = StyleSheet.flatten(byTestID(tree, id).props.style) || {};
      return [id, Math.max(style.width || 0, style.minWidth || 0) >= 44, Math.max(style.height || 0, style.minHeight || 0) >= 44];
    };
    for (const id of ['places-search-toggle', 'places-sort-toggle', 'places-avatar']) {
      expect(size(id)).toEqual([id, true, true]);
    }
    await openSortMenu(tree);
    for (const key of ['memories', 'recent', 'name']) {
      const style = StyleSheet.flatten(byTestID(tree, `places-sort-option-${key}`).props.style) || {};
      expect(Math.max(style.height || 0, style.minHeight || 0)).toBeGreaterThanOrEqual(44);
    }
    await tap(tree, 'places-sort-backdrop');
    await openSearch(tree);
    expect(size('places-search-close')).toEqual(['places-search-close', true, true]);
  });

  it('the sort menu is an overlay outside the top line: tapping the backdrop closes it and changes nothing', async () => {
    const tree = await render();
    const before = listKeys(tree);
    await openSortMenu(tree);
    expect(tree.root.findAllByType(Modal).some((m) => m.props.visible && m.props.transparent)).toBe(true);
    await tap(tree, 'places-sort-backdrop');
    expect(nodeById(tree, 'places-sort-menu')).toBeFalsy();
    expect(listKeys(tree)).toEqual(before);
    await openSortMenu(tree);
    expect(iconNames(byTestID(tree, 'places-sort-option-memories'))).toContain('checkmark');
  });

  it('picking an order changes the list, moves the tick and closes the menu', async () => {
    const tree = await render();
    const before = listKeys(tree);
    expect(before.length).toBeGreaterThan(0);
    if (styleId === 'classic') expect(before).toEqual([US, KANSAS, OLATHE, LENEXA, 'c:IT']);
    await pickSort(tree, 'name');
    expect(nodeById(tree, 'places-sort-menu')).toBeFalsy();
    // Both styles: the order changed (Italy first by name). Classic also checks the full order.
    expect(listKeys(tree)).not.toEqual(before);
    if (styleId === 'classic') expect(listKeys(tree)).toEqual(['c:IT', US, KANSAS, LENEXA, OLATHE]);
    await openSortMenu(tree);
    expect(iconNames(byTestID(tree, 'places-sort-option-name'))).toContain('checkmark');
    expect(iconNames(byTestID(tree, 'places-sort-option-memories'))).not.toContain('checkmark');
    await tap(tree, 'places-sort-option-recent');
    expect(nodeById(tree, 'places-sort-menu')).toBeFalsy();
    await openSortMenu(tree);
    expect(iconNames(byTestID(tree, 'places-sort-option-recent'))).toContain('checkmark');
  });

  it('shows the person\'s initial when there is no photo, and tapping it opens Profile', async () => {
    const tree = await render();
    const avatar = byTestID(tree, 'places-avatar');
    expect(avatar.findAllByType(Text).map(textOf)).toContain('N');
    await tap(tree, 'places-avatar');
    expect(mockNavigate).toHaveBeenCalledWith('Profile');
  });
});

describe('PlacesScreen panel (077 FR-001, 079 FR-001)', () => {
  it('has ONE sort for the whole panel, even with a city open (079 FR-001)', async () => {
    const tree = await render();
    await openLenexa(tree);
    // Only the top's one sort button -- no per-city sort control.
    const ids = tree.root.findAll((n) => typeof n.type !== 'string' && typeof n.props.testID === 'string'
      && /sort/.test(n.props.testID) && typeof n.props.onPress === 'function').map((n) => n.props.testID);
    expect([...new Set(ids)]).toEqual(['places-sort-toggle']);
    expect(nodeById(tree, `places-city-sort-${LENEXA}`)).toBeFalsy();
  });

  it('reads the places and the approved pictures in one request (FR-021)', async () => {
    await render();
    expect(getPlacesWithPictures).toHaveBeenCalledTimes(1);
    expect(getPlaces).not.toHaveBeenCalled();
  });
});

describe('PlacesScreen group rows (077 FR-003, FR-004; 079 FR-002)', () => {
  it('a country row reads "N memories • N places" with its flag, and no faded landmark (079 FR-002)', async () => {
    const tree = await render();
    const us = byTestID(tree, `places-group-${US}`);
    const t = us.findAllByType(Text).map(textOf);
    expect(t).toContain('United States');
    expect(t).toContain('17 memories • 3 places');
    expect(t).toContain(String.fromCodePoint(0x1f1fa, 0x1f1f8));
    // The approved banner is still loaded, but not drawn.
    expect(us.findAllByType(Image)).toHaveLength(0);
  });

  it('a state row reads "• N cities" and a city its memories, with no picture -- no seal, no photo (079 FR-002)', async () => {
    const tree = await render();
    await ensureOpen(tree, US);
    await ensureOpen(tree, KANSAS);
    const ks = byTestID(tree, `places-group-${KANSAS}`);
    expect(ks.findAllByType(Text).map(textOf)).toContain('17 memories • 2 cities');
    expect(ks.findAllByType(Image)).toHaveLength(0);
    const lenexa = byTestID(tree, `places-group-${LENEXA}`);
    expect(lenexa.findAllByType(Text).map(textOf)).toContain('8 memories');
    expect(lenexa.findAllByType(Image)).toHaveLength(0);
  });

  it('an open city lists its places with no "Places in <city>" heading and no sort of its own (079 FR-001)', async () => {
    const tree = await render();
    await openLenexa(tree);
    expect(allText(tree).some((x) => x.startsWith('Places in'))).toBe(false);
    expect(nodeById(tree, `places-in-${LENEXA}`)).toBeFalsy();
    expect(byTestID(tree, `places-city-sort-${LENEXA}`)).toBeFalsy();
    expect(cardIds(tree)).toEqual(['p-house', 'p-shops']);
  });

  // 079 T034 (FR-003): the places of an open city sit together in one soft tray, under its row.
  it("an open city's places sit together in one soft tray (079 FR-003)", async () => {
    const tree = await render();
    await openLenexa(tree);
    const trays = tree.root.findAll((n) => typeof n.type === 'string' && typeof n.props.testID === 'string'
      && n.props.testID.startsWith('places-tray-'));
    const tray = trays.find((n) => n.props.testID === `places-tray-${LENEXA}`);
    expect(tray).toBeTruthy();
    const inTray = (id) => tray.findAll((n) => n.props.testID === `place-card-${id}`).length > 0;
    expect(inTray('p-house')).toBe(true);
    expect(inTray('p-shops')).toBe(true);
    // One tray for the city, not one per place.
    expect(trays.filter((n) => n.props.testID === `places-tray-${LENEXA}`)).toHaveLength(1);
    // The city's own row is above the tray, not inside it.
    expect(tray.findAll((n) => n.props.testID === `places-group-${LENEXA}`)).toHaveLength(0);
  });

  // 079 T034 fix (FR-003): a place in Kansas with no city sits under the state, beside its cities.
  // It is never put in Lenexa's tray, whether Lenexa is open or closed.
  it("a state's own place (no city) is never in a city's tray, open or closed (079 FR-003)", async () => {
    const prairie = place('p-prairie', 'Prairie spot', US_KS(undefined), [year(2021, [me(4)])]);
    getPlacesWithPictures.mockImplementation(async () => ({ places: [...places, prairie], pictures }));
    const tree = await render();
    const trayOf = (id) => tree.root.findAll((n) => typeof n.type === 'string' && typeof n.props.testID === 'string'
      && n.props.testID.startsWith('places-tray-') && n.findAll((c) => c.props.testID === `place-card-${id}`).length > 0);
    await ensureOpen(tree, US);
    await ensureOpen(tree, KANSAS);
    if (byTestID(tree, `places-group-${OLATHE}`).props.accessibilityState?.expanded) await tap(tree, `places-group-${OLATHE}`);
    // Lenexa closed: the state's place is drawn, in no tray.
    expect(cardIds(tree)).toContain('p-prairie');
    expect(trayOf('p-prairie')).toHaveLength(0);
    expect(tree.root.findAll((n) => n.props.testID === `places-tray-${LENEXA}`)).toHaveLength(0);
    // Lenexa open: its tray holds its own two places only.
    await ensureOpen(tree, LENEXA);
    expect(trayOf('p-prairie')).toHaveLength(0);
    const lenexa = tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === `places-tray-${LENEXA}`);
    expect(lenexa).toHaveLength(1);
    expect(lenexa[0].findAll((n) => n.props.testID === 'place-card-p-house').length).toBeGreaterThan(0);
    expect(lenexa[0].findAll((n) => n.props.testID === 'place-card-p-shops').length).toBeGreaterThan(0);
    expect(lenexa[0].findAll((n) => n.props.testID === 'place-card-p-prairie')).toHaveLength(0);
  });

  // 079 follow-up: replaces a source check for `citySorts` (brittle: it read the file's text).
  // The behaviour it stood for: an open city has no order of its own -- the panel's one sort
  // orders its places, as it orders every other level.
  it("the one panel sort orders an open city's places too; the city has no order of its own (079 FR-001)", async () => {
    const tree = await render();
    await openLenexa(tree);
    // Most memories: Willow house (6) before Shopping and activities (2).
    expect(cardIds(tree)).toEqual(['p-house', 'p-shops']);
    await pickSort(tree, 'recent'); // Recently visited: 2025 before 2023
    expect(cardIds(tree)).toEqual(['p-house', 'p-shops']);
    await pickSort(tree, 'name'); // A to Z
    expect(cardIds(tree)).toEqual(['p-shops', 'p-house']);
  });

  it('the one panel sort orders countries, states and cities', async () => {
    const tree = await render();
    // The first load opens the path to the first place (United States > Kansas > Olathe).
    expect(groupKeys(tree)).toEqual([US, KANSAS, OLATHE, LENEXA, 'c:IT']);
    // Most memories -> Recently visited -> A to Z (the web's wording, FR-026), now picked from the menu.
    await openSortMenu(tree);
    expect(iconNames(byTestID(tree, 'places-sort-option-memories'))).toContain('checkmark');
    await pickSort(tree, 'recent');
    await openSortMenu(tree);
    expect(iconNames(byTestID(tree, 'places-sort-option-recent'))).toContain('checkmark');
    await pickSort(tree, 'name');
    await openSortMenu(tree);
    expect(iconNames(byTestID(tree, 'places-sort-option-name'))).toContain('checkmark');
    await tap(tree, 'places-sort-option-name');
    expect(groupKeys(tree)).toEqual(['c:IT', US, KANSAS, LENEXA, OLATHE]);
    await ensureOpen(tree, US);
    await ensureOpen(tree, KANSAS);
    expect(groupKeys(tree)).toEqual(['c:IT', US, KANSAS, LENEXA, 'c:US/r:Kansas/t:Olathe']);
  });

  it('tapping a row arrow opens and closes, and never selects a place (FR-006)', async () => {
    const tree = await render();
    await openLenexa(tree);
    expect(getPlace).not.toHaveBeenCalled();
    const sheet = tree.root.findAllByType(Modal).find((m) => m.props.presentationStyle === 'pageSheet');
    expect(sheet?.props.visible ?? false).toBe(false);
    expect(nodeById(tree, 'place-card-selected-p-house')).toBeFalsy();
  });
});

describe('PlacesScreen cards and chips (077 FR-005, FR-011, FR-014)', () => {
  it('a card tap selects the place and opens all its memories; a year row opens that year', async () => {
    const tree = await render();
    await openLenexa(tree);
    await tap(tree, 'place-card-p-house');
    expect(getPlace).toHaveBeenCalledWith('p-house');
    expect(nodeById(tree, 'place-card-selected-p-house')).toBeTruthy();
    await tap(tree, 'place-year-p-house-2024');
    const modal = tree.root.findByType(YearMemoriesModal);
    expect(modal.props.visible).toBe(true);
    expect(modal.props.year).toBe(2024);
    expect(modal.props.place).toBe(places[0]);
  });

  it('a chip recomputes counts, faces and the photo from what is loaded, with no request', async () => {
    const tree = await render();
    await openLenexa(tree);
    const photo = () => nodeById(tree, 'place-card-photo-p-house')
      .findAll((n) => typeof n.props.testID === 'string' && n.props.testID.startsWith('media-'))
      .map((n) => n.props.testID)
      .filter((id, i, all) => all.indexOf(id) === i);
    expect(photo()).toEqual(['media-house-everyone']);
    // 079 T027 (FR-004, R5): the number of people is no longer written on the card; it is in the
    // spoken label, and a chip recomputes it there.
    const peopleShown = () => nodeById(tree, 'place-card-p-house').findAllByType(Text).map(textOf).filter((x) => /people|person/.test(x));
    const label = () => byTestID(tree, 'place-card-p-house').props.accessibilityLabel;
    expect(peopleShown()).toEqual([]);
    expect(label()).toMatch(/, 3 people$/);
    await tap(tree, 'places-filter-family');
    expect(tree.root.findAllByType(ActivityIndicator)).toHaveLength(0);
    expect(photo()).toEqual(['media-house-family']);
    expect(peopleShown()).toEqual([]);
    expect(label()).toMatch(/, 2 people$/);
    expect(nodeById(tree, 'place-card-p-house').findAllByType(Text).map(textOf)).toContain('5 memories');
    expect(getPlacesWithPictures).toHaveBeenCalledTimes(1);
  });

  it('a selected place hidden by a chip does not break the screen', async () => {
    const tree = await render();
    await tap(tree, `places-group-c:IT`);
    await tap(tree, 'places-group-c:IT/r:Lazio');
    await tap(tree, 'places-group-c:IT/r:Lazio/t:Rome');
    await tap(tree, 'place-card-p-cafe');
    await tap(tree, 'places-filter-family');
    // Only the United States is left; its first-load path (Kansas, Olathe) is still open.
    expect(groupKeys(tree).filter((k) => !k.includes('/'))).toEqual([US]);
    await tap(tree, 'places-filter-everyone');
    expect(cardIds(tree)).toContain('p-cafe');
  });
});

describe('PlacesScreen credits (077 FR-022, 079 FR-015)', () => {
  // The first load opens United States > Kansas > Olathe, so Aardvark Zoo's card is drawn.
  const zooVenue = wiki('venue', 'p-zoo', 'venue', 'ZooKeeper');

  it('a small "Place pictures: credits" link lists creator, licence and source of each shown Wikimedia picture', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    getPlacesWithPictures.mockImplementation(async () => ({ places, pictures: [...pictures, zooVenue] }));
    const tree = await render();
    expect(allText(tree)).toContain('Place pictures: credits');
    await tap(tree, 'places-credits-link');
    const list = nodeById(tree, 'places-credits');
    expect(list).toBeTruthy();
    const t = list.findAllByType(Text).map(textOf);
    expect(t.some((x) => x.includes('ZooKeeper'))).toBe(true);
    expect(t.some((x) => x.includes('CC BY-SA 4.0'))).toBe(true);
    // Only Wikimedia pictures are credited; the seal is not from Wikimedia (and is not drawn).
    expect(t.some((x) => x.includes('State of Kansas'))).toBe(false);
    await tap(tree, 'places-credit-source-0');
    expect(open).toHaveBeenCalledWith(expect.stringContaining('commons.wikimedia.org'));
    open.mockRestore();
  });

  it('lists only pictures still shown: the country, state and city pictures stay loaded but are not credited (079 FR-015)', async () => {
    getPlacesWithPictures.mockImplementation(async () => ({ places, pictures: [...pictures, zooVenue] }));
    const tree = await render();
    await ensureOpen(tree, LENEXA);
    await tap(tree, 'places-credits-link');
    const t = nodeById(tree, 'places-credits').findAllByType(Text).map(textOf);
    expect(t.some((x) => x.includes('ZooKeeper'))).toBe(true);
    // The United States and Italy banners and the Lenexa banner are no longer drawn.
    for (const creator of ['Liberty', 'Colosseo', 'Kelseyneth']) {
      expect(t.some((x) => x.includes(creator))).toBe(false);
    }
  });

  it('with only country, state and city pictures loaded, the credits say none are shown (079 FR-015)', async () => {
    const tree = await render();
    await tap(tree, 'places-credits-link');
    expect(nodeById(tree, 'places-credits').findAllByType(Text).map(textOf))
      .toContain('No Wikimedia pictures are shown right now.');
  });

  it('credits a picture a card falls back to, not only its first choice', async () => {
    getPlacesWithPictures.mockImplementation(async () => ({
      places, pictures: [...pictures, wiki('venue', 'p-house', 'venue', 'VenueMaker')],
    }));
    const tree = await render();
    await openLenexa(tree);
    await tap(tree, 'places-credits-link');
    const t = nodeById(tree, 'places-credits').findAllByType(Text).map(textOf);
    expect(t.some((x) => x.includes('VenueMaker'))).toBe(true);
  });
});

describe('PlacesScreen empty states (077 US4 scenario 3, FR-015, FR-026)', () => {
  it('a search with no match says "Nothing matches your search" with a hint, not "No places yet"', async () => {
    const tree = await render();
    await search(tree, 'zzzz-no-such-place');
    const t = allText(tree);
    expect(t).toContain('Nothing matches your search');
    expect(t).not.toContain('No places yet');
    expect(t).toContain('Try a different search');
  });

  it('an account with no places still says "No places yet"', async () => {
    getPlacesWithPictures.mockImplementation(async () => ({ places: [], pictures: [] }));
    const tree = await render();
    const t = allText(tree);
    expect(t).toContain('No places yet');
    expect(t).not.toContain('Nothing matches your search');
  });
});

describe('PlacesScreen credits licence link (077 FR-022, CC BY / BY-SA attribution)', () => {
  // 079 FR-015: only place pictures are still shown, so the credited pictures are venue pictures of
  // drawn cards (Aardvark Zoo under Olathe, open on first load; Shopping and activities under Lenexa).
  it('the licence name links to its licence page', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    getPlacesWithPictures.mockImplementation(async () => ({
      places, pictures: [...pictures, wiki('venue', 'p-zoo', 'venue', 'ZooKeeper')],
    }));
    const tree = await render();
    await tap(tree, 'places-credits-link');
    const link = byTestID(tree, 'places-credit-licence-0');
    expect(link).toBeTruthy();
    expect(link.props.accessibilityRole).toBe('link');
    expect(link.findAllByType(Text).map(textOf)).toContain('CC BY-SA 4.0');
    await tap(tree, 'places-credit-licence-0');
    expect(open).toHaveBeenCalledWith('https://creativecommons.org/licenses/by-sa/4.0/');
    open.mockRestore();
  });

  it('the licence name is plain text when its URL is missing or not http(s)', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    getPlacesWithPictures.mockImplementation(async () => ({
      places,
      pictures: [
        { ...wiki('venue', 'p-zoo', 'venue', 'ZooKeeper'), licenseUrl: 'javascript:alert(1)' },
        { ...wiki('venue', 'p-shops', 'venue', 'ShopMaker'), licenseUrl: null },
      ],
    }));
    const tree = await render();
    await ensureOpen(tree, LENEXA);
    await tap(tree, 'places-credits-link');
    expect(byTestID(tree, 'places-credit-licence-0')).toBeFalsy();
    expect(byTestID(tree, 'places-credit-licence-1')).toBeFalsy();
    const t = nodeById(tree, 'places-credits').findAllByType(Text).map(textOf);
    expect(t.filter((x) => x === 'CC BY-SA 4.0')).toHaveLength(2);
    expect(open).not.toHaveBeenCalled();
    open.mockRestore();
  });
});
