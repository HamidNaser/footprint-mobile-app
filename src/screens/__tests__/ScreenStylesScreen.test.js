/**
 * 082 T011 (RED half of T012) -- Settings -> "Screen styles" (FR-001, FR-002, FR-019, SC-001,
 * US1 acceptance 1-4).
 *
 * Under "Places screen" the screen lists Classic, Tree and Cards, each with a LIVE preview drawn
 * by the real style components (not a picture), exactly one marked "In use", and one action,
 * "Use this style", that applies the picked one. A failed save says so and keeps the old style.
 *
 * The real `ScreenStylesService` is used (jest.setup.js stubs it; this suite opts out), with the
 * network, storage and current-user lookups below it mocked. That way "Places would show it at
 * once" is checked the way PlacesScreen reads it: the service's cache for the owner, and its
 * listeners being told.
 *
 * testIDs T012 provides:
 *   screen-styles-back              the back button (>= 44 x 44)
 *   screen-styles-option-<id>       one style's pressable row (classic | tree | cards), >= 44 tall;
 *                                   accessibilityState.selected tells the picked one
 *   screen-styles-preview-<id>      that style's live preview, pointerEvents="none"
 *   screen-styles-in-use-<id>       the "In use" mark (only on the style in use)
 *   screen-styles-use               the "Use this style" button, >= 44 tall
 *   screen-styles-message           the message shown when saving failed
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
jest.mock('../../api/SettingsApi', () => ({
  SettingsApi: {
    getAppearance: (...a) => mockGetAppearance(...a),
    updateScreenStyles: (...a) => mockUpdateScreenStyles(...a),
  },
}));

// The current user (ScreenStylesService checks an answer still belongs to them) and what
// LookProvider reads for the look.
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
import { resetNewScreensForTests } from '../../screenStyles/registry';
import { LookProvider } from '../../theme/LookProvider';
import { palettes } from '../../theme/palettes';

global.IS_REACT_ACT_ENVIRONMENT = true;

const IDS = ['classic', 'tree', 'cards'];

const textOf = (node) =>
  [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
const allText = (node) => node.findAllByType(Text).map(textOf);
const byId = (tree, id) => tree.root.findAll((n) => n.props.testID === id)[0];
const hostById = (tree, id) => tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id)[0];
const styleOf = (node) => StyleSheet.flatten(node.props.style) || {};
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

const inUseIds = (tree) => IDS.filter((id) => !!byId(tree, `screen-styles-in-use-${id}`));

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

const press = async (node) => {
  await act(async () => { node.props.onPress(); });
  await flush();
};

// Unmounted after each test, so the next test's clear() tells no screen left over from this one.
afterEach(() => {
  act(() => { mounted.splice(0).forEach((t) => t.unmount()); });
});

beforeEach(async () => {
  Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  mockGetAppearance.mockReset();
  mockUpdateScreenStyles.mockReset();
  mockGetAppearance.mockResolvedValue({ placesStyle: null });
  mockUpdateScreenStyles.mockImplementation(async (style) => ({ placesStyle: style }));
  await ScreenStylesService.clear();
});

// 084 review fix: this suite assumes no screen has a New version (Places only); pin that state
// whatever the real stubs hold, so a screen feature filling its stub never edits this file (SC-003).
let undoResetNewScreens;
beforeEach(() => { undoResetNewScreens = resetNewScreensForTests(); });
afterEach(() => { undoResetNewScreens(); });

describe('ScreenStylesScreen: what is on it (FR-001)', () => {
  it('shows "Screen styles", "Places screen" and Classic, Tree, Cards in that order', async () => {
    const tree = await render();
    const texts = allText(tree.root);
    expect(texts).toContain('Screen styles');
    const heading = texts.indexOf('Places screen');
    expect(heading).toBeGreaterThan(-1);
    const classic = texts.indexOf('Classic');
    const treeIdx = texts.indexOf('Tree');
    const cards = texts.indexOf('Cards');
    expect(classic).toBeGreaterThan(heading);
    expect(treeIdx).toBeGreaterThan(classic);
    expect(cards).toBeGreaterThan(treeIdx);
    expect(texts).toContain('Use this style');
  });

  it('gives each style a live preview drawn by the real style components, not tappable', async () => {
    const tree = await render();
    IDS.forEach((id) => {
      const preview = hostById(tree, `screen-styles-preview-${id}`);
      expect(preview).toBeDefined();
      expect(preview.props.pointerEvents).toBe('none');
    });
    const classic = byId(tree, 'screen-styles-preview-classic');
    // Classic has no list component: its preview composes today's group header, tray and card.
    expect(classic.findAll((n) => typeof n.props.testID === 'string' && n.props.testID.startsWith('place-card-')).length)
      .toBeGreaterThan(0);
    expect(classic.findAll((n) => n.props.accessibilityLabel && /memor/.test(n.props.accessibilityLabel)).length)
      .toBeGreaterThan(0);
    expect(byId(tree, 'screen-styles-preview-tree').findAll((n) => n.props.testID === 'tree-list').length).toBeGreaterThan(0);
    expect(byId(tree, 'screen-styles-preview-cards').findAll((n) => n.props.testID === 'cards-list').length).toBeGreaterThan(0);
  });
});

describe('ScreenStylesScreen: "In use" (FR-001, FR-002)', () => {
  it('marks Classic "In use" when no style was ever chosen', async () => {
    const tree = await render();
    expect(inUseIds(tree)).toEqual(['classic']);
    expect(allText(byId(tree, 'screen-styles-in-use-classic')).join(' ')).toMatch(/In use/);
  });

  it('marks Classic "In use" when the saved style is one this app does not know', async () => {
    mockGetAppearance.mockResolvedValue({ placesStyle: 'mosaic' });
    const tree = await render();
    expect(inUseIds(tree)).toEqual(['classic']);
  });

  it('asks the account on focus and marks the saved style "In use"', async () => {
    mockGetAppearance.mockResolvedValue({ placesStyle: 'tree' });
    const tree = await render();
    expect(mockGetAppearance).toHaveBeenCalled();
    expect(inUseIds(tree)).toEqual(['tree']);
    expect(byId(tree, 'screen-styles-option-tree').props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
  });
});

describe('ScreenStylesScreen: choosing a style (US1 acceptance 1-2, SC-001)', () => {
  it('saves the picked style on "Use this style", moves "In use", and Places sees it at once', async () => {
    const heard = [];
    const unsubscribe = ScreenStylesService.addListener((style) => heard.push(style));
    const tree = await render();

    await press(byId(tree, 'screen-styles-option-cards'));
    expect(byId(tree, 'screen-styles-option-cards').props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
    // Picking alone saves nothing.
    expect(mockUpdateScreenStyles).not.toHaveBeenCalled();
    expect(inUseIds(tree)).toEqual(['classic']);

    const save = jest.spyOn(ScreenStylesService, 'savePlacesStyle');
    await press(byId(tree, 'screen-styles-use'));
    expect(save).toHaveBeenCalledWith('u-owner', 'cards');
    expect(mockUpdateScreenStyles).toHaveBeenCalledWith('cards');
    expect(inUseIds(tree)).toEqual(['cards']);
    // What PlacesScreen reads: the owner's cached style, and a listener call.
    expect(ScreenStylesService.getCachedPlacesStyle('u-owner')).toBe('cards');
    expect(heard).toContain('cards');
    expect(byId(tree, 'screen-styles-message')).toBeUndefined();
    save.mockRestore();
    unsubscribe();
  });
});

describe('ScreenStylesScreen: a failed save (US1 acceptance 3)', () => {
  it('says so and keeps the previous style "In use"', async () => {
    mockGetAppearance.mockResolvedValue({ placesStyle: 'tree' });
    const tree = await render();
    mockUpdateScreenStyles.mockRejectedValue(new Error('offline'));

    await press(byId(tree, 'screen-styles-option-cards'));
    await press(byId(tree, 'screen-styles-use'));

    const message = byId(tree, 'screen-styles-message');
    expect(message).toBeDefined();
    expect(allText(message).join(' ').length).toBeGreaterThan(0);
    expect(inUseIds(tree)).toEqual(['tree']);
    expect(ScreenStylesService.getCachedPlacesStyle('u-owner')).toBe('tree');
  });
});

describe('ScreenStylesScreen: White and Dark', () => {
  it.each(['white', 'dark'])('draws on the %s page colour', async (look) => {
    const tree = await render({ look });
    const page = tree.root.findAll((n) => typeof n.type === 'string' && styleOf(n).backgroundColor === palettes[look].background);
    expect(page.length).toBeGreaterThan(0);
    expect(inUseIds(tree)).toEqual(['classic']);
  });
});

describe('ScreenStylesScreen: touch targets (FR-019)', () => {
  it('every row and button is at least 44 points', async () => {
    const tree = await render();
    const tall = (id) => {
      const node = hostById(tree, id);
      expect(node).toBeDefined();
      const s = styleOf(node);
      expect(Math.max(s.minHeight || 0, s.height || 0)).toBeGreaterThanOrEqual(44);
      return s;
    };
    IDS.forEach((id) => tall(`screen-styles-option-${id}`));
    tall('screen-styles-use');
    const back = tall('screen-styles-back');
    expect(Math.max(back.minWidth || 0, back.width || 0)).toBeGreaterThanOrEqual(44);
  });

  it('back returns to Settings', async () => {
    const navigation = { goBack: jest.fn(), navigate: jest.fn() };
    const tree = await render({ navigation });
    await press(byId(tree, 'screen-styles-back'));
    expect(navigation.goBack).toHaveBeenCalled();
  });
});

// ---- 111 T012: Family is "Family tree style", A or B, once New Family is registered (FR-019 to FR-021)

describe('111 T012: the Family section is "Family tree style"', () => {
  const { registerNewScreenForTests } = require('../../screenStyles/registry');
  const { FamilyTreeStyleService } = require('../../screenStyles/family/familyTreeStyle');
  const FakePreview = () => <Text style={{ color: 'black' }}>preview</Text>;
  const entry = { Screen: () => null, Preview: FakePreview };
  let undo = [];
  const register = (...ids) => ids.forEach((id) => undo.push(registerNewScreenForTests(id, entry)));
  const familyRows = (tree) => tree.root
    .findAll((n) => typeof n.type === 'string' && /^screen-styles-family-option-/.test(n.props.testID ?? ''))
    .map((n) => n.props.testID);

  beforeEach(() => { FamilyTreeStyleService.resetForTests(); });
  afterEach(() => { undo.splice(0).reverse().forEach((u) => u()); });

  it('lists exactly two Family rows, "Elegant family cards" and "Open family tree", with their notes', async () => {
    register('family');
    const tree = await render();
    const texts = allText(tree.root);
    expect(texts).toContain('Family tree style');
    // 111-Q1: the page says choices follow you; the Family pick says it stays on this phone.
    expect(texts).toContain('Kept on this phone');
    expect(familyRows(tree)).toEqual(['screen-styles-family-option-cards', 'screen-styles-family-option-open']);
    expect(texts).toEqual(expect.arrayContaining([
      'Elegant family cards', 'Framed family groups', 'Open family tree', 'Unframed groups with separators',
    ]));
  });

  it('offers no Classic or New choice for Family, whatever the account saved', async () => {
    register('family');
    mockGetAppearance.mockResolvedValue({ placesStyle: null, familyStyle: 'classic' });
    const tree = await render();
    expect(byId(tree, 'screen-styles-family-option-classic')).toBeUndefined();
    expect(byId(tree, 'screen-styles-family-option-new')).toBeUndefined();
    expect(byId(tree, 'screen-styles-family-preview-classic')).toBeUndefined();
    const familyTexts = allText(tree.root).filter((t) => t === 'New' || t === "Today's screen");
    expect(familyTexts).toEqual([]);
  });

  it('"Use this style" saves open on the phone, moves "In use", announced as selected', async () => {
    register('family');
    const save = jest.spyOn(FamilyTreeStyleService, 'save');
    const tree = await render();
    expect(hostById(tree, 'screen-styles-family-in-use-cards')).toBeDefined();
    expect(hostById(tree, 'screen-styles-family-option-cards').props.accessibilityState).toEqual({ selected: true });
    await press(byId(tree, 'screen-styles-family-option-open'));
    await press(byId(tree, 'screen-styles-family-use'));
    expect(save).toHaveBeenCalledWith('u-owner', 'open');
    expect(hostById(tree, 'screen-styles-family-in-use-open')).toBeDefined();
    expect(hostById(tree, 'screen-styles-family-in-use-cards')).toBeUndefined();
    expect(hostById(tree, 'screen-styles-family-option-open').props.accessibilityState).toEqual({ selected: true });
    expect(hostById(tree, 'screen-styles-family-option-cards').props.accessibilityState).toEqual({ selected: false });
    // Places is untouched, and nothing went to the server.
    expect(mockUpdateScreenStyles).not.toHaveBeenCalled();
    expect(inUseIds(tree)).toEqual(['classic']);
    save.mockRestore();
  });

  it('the Family rows and button are at least 44 points', async () => {
    register('family');
    const tree = await render();
    ['screen-styles-family-option-cards', 'screen-styles-family-option-open', 'screen-styles-family-use'].forEach((id) => {
      expect(styleOf(hostById(tree, id)).minHeight).toBeGreaterThanOrEqual(44);
    });
  });
});
