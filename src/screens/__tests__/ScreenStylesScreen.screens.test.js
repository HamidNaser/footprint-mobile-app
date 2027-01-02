/**
 * 084 T018 -- Settings -> "Screen styles" with the per-screen sections (FR-001, FR-002, SC-001,
 * US1 acceptance 1-2; plan section 3; research R9).
 *
 * - Nothing registered: the screen exactly as today (082), its footer button included.
 * - Once any New is registered: the description "Choose how each screen is shown. ...", one
 *   section per registered screen plus Places, in the order Home, Journal, Family, Friends,
 *   Places, Timeline, Events; Places keeps its rows and gets its own "Use this style" inside its
 *   section; every "Use this style" is off while the pick equals what is in use, or while saving.
 * - A saved `new` for a screen this app has no New version of is not offered.
 * - Saving Home sends `{ home: 'new' }` only and leaves every other choice as it was.
 * - Refresh on focus keeps using `fetchPlacesStyle`; no cover colour is loaded (103).
 *
 * The real `ScreenStylesService` is used (as in ScreenStylesScreen.test.js), with the network,
 * storage and current-user lookups below it mocked, so "sends `{home:'new'}` only" is checked at
 * the request.
 */
jest.unmock('../../services/ScreenStylesService');

// 088 T024: the six screen stubs stay empty here, so a screen feature filling one never edits this test.
jest.mock('../../screenStyles/screens/home', () => ({ __esModule: true, default: null }));
jest.mock('../../screenStyles/screens/journal', () => ({ __esModule: true, default: null }));
jest.mock('../../screenStyles/screens/family', () => ({ __esModule: true, default: null }));
jest.mock('../../screenStyles/screens/friends', () => ({ __esModule: true, default: null }));
jest.mock('../../screenStyles/screens/timeline', () => ({ __esModule: true, default: null }));
jest.mock('../../screenStyles/screens/events', () => ({ __esModule: true, default: null }));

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

jest.mock('../../components/media/DerivativeImage', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { __esModule: true, default: (props) => ReactLib.createElement(View, { style: props.style }) };
});

jest.mock('@react-navigation/native', () => {
  const ReactForMock = require('react');
  return {
    useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
    useFocusEffect: (effect) => {
      ReactForMock.useEffect(() => effect(), [effect]);
    },
  };
});

jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u-owner', firstName: 'Layla' } }),
}));

const mockStore = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k) => (k in mockStore ? mockStore[k] : null)),
    setItem: jest.fn(async (k, v) => { mockStore[k] = v; }),
    removeItem: jest.fn(async (k) => { delete mockStore[k]; }),
  },
}));

const mockGetAppearance = jest.fn();
const mockUpdateScreenStyles = jest.fn();
const mockUpdateScreenStyle = jest.fn();
jest.mock('../../api/SettingsApi', () => ({
  SettingsApi: {
    getAppearance: (...a) => mockGetAppearance(...a),
    updateScreenStyles: (...a) => mockUpdateScreenStyles(...a),
    updateScreenStyle: (...a) => mockUpdateScreenStyle(...a),
  },
}));

jest.mock('../../services/SettingsService', () => {
  const service = {
    getUserId: async () => 'u-owner',
    getTheme: async () => null,
    setTheme: async () => {},
    addListener: () => () => {},
  };
  return { __esModule: true, SettingsService: service, default: service };
});

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { StyleSheet, Text } from 'react-native';

import ScreenStylesScreen from '../ScreenStylesScreen';
import { ScreenStylesService } from '../../services/ScreenStylesService';
import { registerNewScreenForTests, resetNewScreensForTests, SCREEN_IDS } from '../../screenStyles/registry';
import { LookProvider } from '../../theme/LookProvider';
import { palettes } from '../../theme/palettes';
import { screenStyleColours } from '../../theme/screenStyleColours';

global.IS_REACT_ACT_ENVIRONMENT = true;

const NEW_DESCRIPTION = 'Choose how each screen is shown. It changes the look only, and follows you to your other devices.';
const TODAY_DESCRIPTION = 'Choose how your places are shown. It changes the look only, and follows you to your other devices.';
const ORDER = ['HOME SCREEN', 'JOURNAL SCREEN', 'FAMILY SCREEN', 'FRIENDS SCREEN', 'PLACES SCREEN', 'TIMELINE SCREEN', 'EVENTS SCREEN'];
const HEADING = /^[A-Z]+ SCREEN$/;

const textOf = (node) =>
  [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
const allText = (node) => node.findAllByType(Text).map(textOf);
const host = (tree, id) => tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id)[0];
const any = (tree, id) => tree.root.findAll((n) => n.props.testID === id)[0];
const styleOf = (node) => StyleSheet.flatten(node.props.style) || {};
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const press = async (node) => { await act(async () => { node.props.onPress(); }); await flush(); };
const disabled = (tree, id) => host(tree, id).props.accessibilityState.disabled;

/** Everything drawn, in reading order: host testIDs and Text strings. */
function readingOrder(tree) {
  const out = [];
  const walk = (node) => {
    if (typeof node === 'string') return;
    if (node.type === Text) { out.push(textOf(node)); return; }
    if (typeof node.type === 'string' && node.props.testID) out.push(`#${node.props.testID}`);
    (node.children || []).forEach(walk);
  };
  walk(tree.root);
  return out;
}

const FakePreview = () => <Text style={{ color: 'black' }}>preview</Text>;
const entry = { Screen: () => null, Preview: FakePreview };

let undos = [];
const register = (...ids) => { ids.forEach((id) => undos.push(registerNewScreenForTests(id, entry))); };

const mounted = [];
const render = async ({ look = 'white', navigation = { goBack: jest.fn(), navigate: jest.fn() } } = {}) => {
  let tree;
  await act(async () => {
    tree = renderer.create(
      <LookProvider initialLook={look}>
        <ScreenStylesScreen navigation={navigation} />
      </LookProvider>,
    );
  });
  await flush();
  mounted.push(tree);
  return tree;
};

const appearance = (screens = {}, placesStyle = null) => ({
  placesStyle,
  ...Object.fromEntries(Object.entries(screens).map(([k, v]) => [`${k}Style`, v])),
});

// Every screen starts with no New version, whatever the real stubs hold (SC-003).
let undoReset;
beforeEach(async () => {
  undoReset = resetNewScreensForTests();
  Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  mockGetAppearance.mockReset();
  mockUpdateScreenStyles.mockReset();
  mockUpdateScreenStyle.mockReset();
  mockGetAppearance.mockResolvedValue(appearance());
  mockUpdateScreenStyles.mockImplementation(async (style) => ({ placesStyle: style }));
  mockUpdateScreenStyle.mockImplementation(async (changes) => appearance(changes));
  await ScreenStylesService.clear();
});

afterEach(() => {
  act(() => { mounted.splice(0).forEach((t) => t.unmount()); });
  undos.splice(0).reverse().forEach((u) => u());
  undoReset();
});

describe('nothing registered: the screen as today (SC-001, US1 acceptance 1)', () => {
  it('shows only Places, with today\'s heading, description and footer button', async () => {
    const tree = await render();
    const texts = allText(tree.root);
    expect(texts).toContain('Places screen');
    expect(texts).toContain(TODAY_DESCRIPTION);
    expect(texts).not.toContain(NEW_DESCRIPTION);
    expect(texts.filter((t) => HEADING.test(t))).toEqual([]);
    expect(host(tree, 'screen-styles-use')).toBeDefined();
    // As today: the button is on until a save starts, even when the pick is the style in use.
    expect(disabled(tree, 'screen-styles-use')).toBe(false);
    expect(tree.root.findAll((n) => /^screen-styles-(home|journal|family|friends|timeline|events)-/.test(n.props.testID ?? ''))).toEqual([]);
  });

  it('does not offer a saved New for a screen this app has no New version of', async () => {
    mockGetAppearance.mockResolvedValue(appearance({ home: 'new', journal: 'new' }));
    const tree = await render();
    expect(ScreenStylesService.getCachedScreenStyle('u-owner', 'home')).toBe('new');
    expect(allText(tree.root).filter((t) => HEADING.test(t))).toEqual([]);
    expect(any(tree, 'screen-styles-home-use')).toBeUndefined();
  });

  it('refreshes with fetchPlacesStyle on focus', async () => {
    const fetch = jest.spyOn(ScreenStylesService, 'fetchPlacesStyle');
    await render();
    expect(fetch).toHaveBeenCalledWith('u-owner');
    fetch.mockRestore();
  });
});

describe('with New screens registered: sections and order (FR-002)', () => {
  it('shows the description and every registered screen plus Places, in order', async () => {
    register(...SCREEN_IDS);
    const tree = await render();
    const texts = allText(tree.root);
    expect(texts).toContain(NEW_DESCRIPTION);
    expect(texts).not.toContain(TODAY_DESCRIPTION);
    expect(texts.filter((t) => HEADING.test(t))).toEqual(ORDER);
    // The description is above the first section.
    expect(texts.indexOf(NEW_DESCRIPTION)).toBeLessThan(texts.indexOf('HOME SCREEN'));
  });

  it('shows only the registered screens plus Places, and never a saved New it does not have', async () => {
    register('home', 'timeline');
    mockGetAppearance.mockResolvedValue(appearance({ journal: 'new', events: 'new' }));
    const tree = await render();
    expect(allText(tree.root).filter((t) => HEADING.test(t))).toEqual(['HOME SCREEN', 'PLACES SCREEN', 'TIMELINE SCREEN']);
    expect(any(tree, 'screen-styles-journal-use')).toBeUndefined();
    expect(any(tree, 'screen-styles-events-use')).toBeUndefined();
  });

  it('puts the Places rows and its own button inside its section, between Friends and Timeline', async () => {
    register('friends', 'timeline');
    const tree = await render();
    const order = readingOrder(tree);
    const at = (marker) => {
      const i = order.indexOf(marker);
      expect(i).toBeGreaterThan(-1);
      return i;
    };
    const friendsUse = at('#screen-styles-friends-use');
    const places = at('PLACES SCREEN');
    const cards = at('#screen-styles-option-cards');
    const placesUse = at('#screen-styles-use');
    const timeline = at('TIMELINE SCREEN');
    expect(friendsUse).toBeLessThan(places);
    expect(places).toBeLessThan(at('#screen-styles-option-classic'));
    expect(cards).toBeLessThan(placesUse);
    expect(placesUse).toBeLessThan(timeline);
    expect(order.filter((m) => m === '#screen-styles-use')).toHaveLength(1);
    expect(styleOf(host(tree, 'screen-styles-use')).minHeight).toBeGreaterThanOrEqual(44);
  });

  it('refreshes with fetchPlacesStyle on focus (no cover is loaded, 103)', async () => {
    register('home');
    const fetch = jest.spyOn(ScreenStylesService, 'fetchPlacesStyle');
    await render();
    expect(fetch).toHaveBeenCalledWith('u-owner');
    fetch.mockRestore();
  });
});

describe('with New screens registered: saving one screen (FR-002, US1 acceptance 2)', () => {
  it('saving Home sends { home: "new" } only and leaves the others as they were', async () => {
    register('home', 'journal');
    mockGetAppearance.mockResolvedValue(appearance({ journal: 'new' }, 'tree'));
    const tree = await render();
    expect(host(tree, 'screen-styles-journal-in-use-new')).toBeDefined();

    await press(any(tree, 'screen-styles-home-option-new'));
    await press(any(tree, 'screen-styles-home-use'));

    expect(mockUpdateScreenStyle).toHaveBeenCalledTimes(1);
    expect(mockUpdateScreenStyle).toHaveBeenCalledWith({ home: 'new' });
    expect(mockUpdateScreenStyles).not.toHaveBeenCalled();
    expect(host(tree, 'screen-styles-home-in-use-new')).toBeDefined();
    expect(host(tree, 'screen-styles-journal-in-use-new')).toBeDefined();
    expect(host(tree, 'screen-styles-in-use-tree')).toBeDefined();
    expect(ScreenStylesService.getCachedScreenStyle('u-owner', 'journal')).toBe('new');
    expect(ScreenStylesService.getCachedPlacesStyle('u-owner')).toBe('tree');
  });

  it('saving Places from its section saves Places only', async () => {
    register('home');
    const tree = await render();
    await press(any(tree, 'screen-styles-option-cards'));
    await press(any(tree, 'screen-styles-use'));
    expect(mockUpdateScreenStyles).toHaveBeenCalledWith('cards');
    expect(mockUpdateScreenStyle).not.toHaveBeenCalled();
    expect(host(tree, 'screen-styles-in-use-cards')).toBeDefined();
    expect(host(tree, 'screen-styles-home-in-use-classic')).toBeDefined();
  });

  it('a failed Places save says so inside the Places section', async () => {
    register('home', 'timeline');
    mockUpdateScreenStyles.mockRejectedValue(new Error('offline'));
    const tree = await render();
    await press(any(tree, 'screen-styles-option-tree'));
    await press(any(tree, 'screen-styles-use'));
    const message = host(tree, 'screen-styles-message');
    expect(allText(message).pop()).toBe('Your choice could not be saved. Places keeps the Classic style. Please try again.');
    const order = readingOrder(tree);
    expect(order.indexOf('#screen-styles-message')).toBeGreaterThan(order.indexOf('PLACES SCREEN'));
    expect(order.indexOf('#screen-styles-message')).toBeLessThan(order.indexOf('TIMELINE SCREEN'));
    expect(host(tree, 'screen-styles-in-use-classic')).toBeDefined();
  });
});

describe('with New screens registered: when "Use this style" is off', () => {
  it('Places: off while the pick is the style in use, on once it differs', async () => {
    register('home');
    mockGetAppearance.mockResolvedValue(appearance({}, 'tree'));
    const tree = await render();
    expect(disabled(tree, 'screen-styles-use')).toBe(true);
    await press(any(tree, 'screen-styles-option-cards'));
    expect(disabled(tree, 'screen-styles-use')).toBe(false);
    await press(any(tree, 'screen-styles-option-tree'));
    expect(disabled(tree, 'screen-styles-use')).toBe(true);
  });

  it('Places: off while saving, and off again once the pick is in use', async () => {
    register('home');
    let finish;
    mockUpdateScreenStyles.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const tree = await render();
    await press(any(tree, 'screen-styles-option-cards'));
    await press(any(tree, 'screen-styles-use'));
    expect(disabled(tree, 'screen-styles-use')).toBe(true);
    expect(host(tree, 'screen-styles-use').props.accessibilityState.busy).toBe(true);
    await act(async () => { finish({ placesStyle: 'cards' }); });
    await flush();
    expect(host(tree, 'screen-styles-in-use-cards')).toBeDefined();
    expect(disabled(tree, 'screen-styles-use')).toBe(true);
  });

  it('a screen section: off while the pick is in use and while saving', async () => {
    register('home');
    let finish;
    mockUpdateScreenStyle.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const tree = await render();
    expect(disabled(tree, 'screen-styles-home-use')).toBe(true);
    await press(any(tree, 'screen-styles-home-option-new'));
    expect(disabled(tree, 'screen-styles-home-use')).toBe(false);
    await press(any(tree, 'screen-styles-home-use'));
    expect(disabled(tree, 'screen-styles-home-use')).toBe(true);
    // Saving Home does not turn Places' button on or off.
    expect(disabled(tree, 'screen-styles-use')).toBe(true);
    await act(async () => { finish(appearance({ home: 'new' })); });
    await flush();
    expect(host(tree, 'screen-styles-home-in-use-new')).toBeDefined();
    expect(disabled(tree, 'screen-styles-home-use')).toBe(true);
  });
});

describe('both looks', () => {
  it.each(['white', 'dark'])('nothing registered keeps today\'s %s page colour', async (look) => {
    const tree = await render({ look });
    const page = tree.root.findAll((n) => typeof n.type === 'string' && styleOf(n).backgroundColor === palettes[look].background);
    expect(page.length).toBeGreaterThan(0);
  });
});

// ---- 084 T019: the look, once a New screen is registered (FR-010, SC-004; brief "Screen styles picker")

const textNode = (tree, words) => tree.root.findAll((n) => n.type === Text && textOf(n) === words)[0];
const hosts = (tree, predicate) => tree.root.findAll((n) => typeof n.type === 'string' && predicate(n));

describe('T019: the restyled picker, only once a New is registered', () => {
  it('draws the frame header: back and "Screen styles", no calendar, bell or picture', async () => {
    register('home');
    const navigation = { goBack: jest.fn(), navigate: jest.fn() };
    const tree = await render({ navigation });
    expect(host(tree, 'new-header')).toBeDefined();
    expect(textOf(host(tree, 'new-header-title'))).toBe('Screen styles');
    expect(host(tree, 'new-header-events')).toBeUndefined();
    expect(host(tree, 'new-header-bell')).toBeUndefined();
    expect(host(tree, 'new-header-profile')).toBeUndefined();
    expect(host(tree, 'screen-styles-back')).toBeUndefined();
    await press(any(tree, 'new-header-back'));
    expect(navigation.goBack).toHaveBeenCalled();
  });

  it.each(['white', 'dark'])('sits on the tinted %s page', async (look) => {
    register('home');
    const tree = await render({ look });
    const page = screenStyleColours(look).page;
    expect(hosts(tree, (n) => styleOf(n).backgroundColor === page).length).toBeGreaterThan(0);
  });

  it.each(['white', 'dark'])('draws the %s rows: picked 2px in the accent, others 1px line', async (look) => {
    register('home');
    const tree = await render({ look });
    const k = screenStyleColours(look);
    ['screen-styles-home-option-classic', 'screen-styles-option-classic'].forEach((id) => {
      expect(styleOf(host(tree, id))).toMatchObject({
        backgroundColor: k.picker.row, borderRadius: 12, padding: 9, gap: 14, marginBottom: 8,
        marginHorizontal: 10, borderWidth: 2, borderColor: k.te.chosenEdge,
      });
      expect(styleOf(host(tree, id)).minHeight).toBeGreaterThanOrEqual(44);
    });
    ['screen-styles-home-option-new', 'screen-styles-option-tree', 'screen-styles-option-cards'].forEach((id) => {
      expect(styleOf(host(tree, id))).toMatchObject({ backgroundColor: k.picker.row, borderWidth: 1, borderColor: k.picker.rowLine });
    });
    // White rows are white; Dark rows are the card colour, with the Dark line.
    if (look === 'white') expect(k.picker.row).toBe(palettes.white.surface);
    else expect(k.picker).toMatchObject({ row: k.panel.card[0], rowLine: k.panel.line });
  });

  it('draws 74 x 104 preview boxes with 8px corners, Places included', async () => {
    register('home');
    const tree = await render();
    const k = screenStyleColours('white');
    ['screen-styles-home-preview-classic', 'screen-styles-home-preview-new'].forEach((id) => {
      expect(styleOf(host(tree, id))).toMatchObject({
        width: 74, height: 104, borderRadius: 8, borderWidth: 1,
        borderColor: k.picker.previewLine, backgroundColor: k.picker.previewFill,
      });
    });
    ['classic', 'tree', 'cards'].forEach((id) => {
      expect(styleOf(host(tree, `screen-styles-preview-${id}`))).toMatchObject({
        width: 74, height: 104, borderRadius: 8, borderWidth: 1, borderColor: k.picker.previewLine,
      });
    });
    expect(styleOf(textNode(tree, "Today's screen"))).toMatchObject({ fontSize: 10, color: k.panel.text });
  });

  it('writes the names, "In use", heading and description at the drawn sizes', async () => {
    register('home');
    const tree = await render();
    const k = screenStyleColours('white');
    const name = styleOf(tree.root.findAll((n) => n.type === Text && textOf(n) === 'Classic')[0]);
    expect(name).toMatchObject({ fontSize: 13.5, fontWeight: '700', color: k.panel.text });
    const inUse = tree.root.findAll((n) => n.type === Text && textOf(n) === '\u2713 In use');
    expect(inUse.length).toBe(2); // Home and Places
    expect(styleOf(inUse[0])).toMatchObject({ fontSize: 12.5, fontWeight: '600', color: k.panel.text });
    ['HOME SCREEN', 'PLACES SCREEN'].forEach((words) => {
      const h = styleOf(textNode(tree, words));
      expect(h).toMatchObject({ fontSize: 10.5, fontWeight: '700', opacity: 0.8, color: k.panel.text });
      expect(h.letterSpacing).toBeCloseTo(10.5 * 0.14, 5);
    });
    const d = styleOf(textNode(tree, NEW_DESCRIPTION));
    expect(d.fontSize).toBeGreaterThanOrEqual(11);
    expect(d.fontSize).toBeLessThanOrEqual(13);
    expect(d).toMatchObject({ opacity: 0.72, color: k.panel.text });
  });

  it('fills "Use this style" with the accent, 40% when the pick is not different', async () => {
    register('home');
    const tree = await render();
    const k = screenStyleColours('white');
    ['screen-styles-home-use', 'screen-styles-use'].forEach((id) => {
      expect(styleOf(host(tree, id))).toMatchObject({
        backgroundColor: k.te.chosenEdge, borderRadius: 12, padding: 10, opacity: 0.4, alignSelf: 'stretch',
      });
      expect(styleOf(host(tree, id)).minHeight).toBeGreaterThanOrEqual(44);
      const label = host(tree, id).findAll((n) => n.type === Text)[0];
      expect(styleOf(label)).toMatchObject({ fontSize: 13, fontWeight: '600', color: k.picker.onButton });
    });
    expect(k.picker.onButton).toBe(palettes.white.surface);
    await press(any(tree, 'screen-styles-home-option-new'));
    expect(styleOf(host(tree, 'screen-styles-home-use')).opacity).toBe(1);
    await press(any(tree, 'screen-styles-option-tree'));
    expect(styleOf(host(tree, 'screen-styles-use')).opacity).toBe(1);
  });
});

describe('T019: nothing registered keeps today\'s look (SC-001, R9)', () => {
  it('draws no frame header, keeps today\'s back button, rows and footer', async () => {
    const tree = await render();
    expect(host(tree, 'new-header')).toBeUndefined();
    expect(host(tree, 'screen-styles-back')).toBeDefined();
    const k = screenStyleColours('white');
    expect(hosts(tree, (n) => styleOf(n).backgroundColor === k.page)).toEqual([]);
    expect(styleOf(host(tree, 'screen-styles-option-classic'))).toMatchObject({
      padding: 10, marginBottom: 12, borderWidth: 2, borderColor: palettes.white.primary,
    });
    expect(styleOf(host(tree, 'screen-styles-use'))).toMatchObject({ backgroundColor: palettes.white.primary, minHeight: 48 });
    expect(tree.root.findAll((n) => n.type === Text && textOf(n) === '\u2713 In use')).toEqual([]);
  });
});

// ---- 111 T012: Family becomes "Family tree style" (A / B); the other screens keep Classic / New

describe('111 T012: Family tree style beside the other screens (FR-019 to FR-021)', () => {
  const { FamilyTreeStyleService } = require('../../screenStyles/family/familyTreeStyle');
  const rowsOf = (tree, screen) => hosts(tree, (n) => new RegExp(`^screen-styles-${screen}-option-`).test(n.props.testID ?? ''))
    .map((n) => n.props.testID);

  beforeEach(() => { FamilyTreeStyleService.resetForTests(); });

  it('Family shows exactly the two tree styles; Home, Journal, Friends, Timeline and Events keep Classic and New', async () => {
    register(...SCREEN_IDS);
    const tree = await render();
    expect(rowsOf(tree, 'family')).toEqual(['screen-styles-family-option-cards', 'screen-styles-family-option-open']);
    ['home', 'journal', 'friends', 'timeline', 'events'].forEach((screen) => {
      expect(rowsOf(tree, screen)).toEqual([`screen-styles-${screen}-option-classic`, `screen-styles-${screen}-option-new`]);
    });
    // The page's order is kept, with "Family tree style" inside the Family section.
    const texts = allText(tree.root);
    expect(texts.filter((t) => HEADING.test(t))).toEqual(ORDER);
    const at = texts.indexOf('Family tree style');
    expect(at).toBeGreaterThan(texts.indexOf('FAMILY SCREEN'));
    expect(at).toBeLessThan(texts.indexOf('FRIENDS SCREEN'));
  });

  it('no Classic or New choice for Family, even with the account\'s Family saved as New', async () => {
    register('home', 'family');
    mockGetAppearance.mockResolvedValue(appearance({ family: 'new' }));
    const tree = await render();
    expect(any(tree, 'screen-styles-family-option-classic')).toBeUndefined();
    expect(any(tree, 'screen-styles-family-option-new')).toBeUndefined();
    expect(any(tree, 'screen-styles-family-in-use-new')).toBeUndefined();
    // "Classic" appears only on Home's row and Places' row; Family has none.
    expect(tree.root.findAll((n) => n.type === Text && textOf(n) === 'Classic')).toHaveLength(2); // Home and Places
  });

  it('"Use this style" on Family saves open on the phone only and moves "In use"; Home is untouched', async () => {
    register('home', 'family');
    const save = jest.spyOn(FamilyTreeStyleService, 'save');
    const tree = await render();
    expect(disabled(tree, 'screen-styles-family-use')).toBe(true);
    await press(any(tree, 'screen-styles-family-option-open'));
    expect(disabled(tree, 'screen-styles-family-use')).toBe(false);
    await press(any(tree, 'screen-styles-family-use'));
    expect(save).toHaveBeenCalledWith('u-owner', 'open');
    expect(host(tree, 'screen-styles-family-in-use-open')).toBeDefined();
    expect(host(tree, 'screen-styles-family-in-use-cards')).toBeUndefined();
    expect(host(tree, 'screen-styles-family-option-open').props.accessibilityState).toEqual({ selected: true });
    expect(mockUpdateScreenStyle).not.toHaveBeenCalled();
    expect(mockUpdateScreenStyles).not.toHaveBeenCalled();
    expect(host(tree, 'screen-styles-home-in-use-classic')).toBeDefined();
    expect(disabled(tree, 'screen-styles-family-use')).toBe(true);
    save.mockRestore();
  });
});
