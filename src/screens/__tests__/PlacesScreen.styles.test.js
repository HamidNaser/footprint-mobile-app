/** 082 T004 -- PlacesScreen picks its list from the registry by the account's Places style. */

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

jest.unmock('../../services/ScreenStylesService');
jest.mock('@react-native-async-storage/async-storage', () => {
  const store = {};
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (k) => (k in store ? store[k] : null)),
      setItem: jest.fn(async (k, v) => { store[k] = v; }),
      removeItem: jest.fn(async (k) => { delete store[k]; }),
    },
  };
});

const mockGetAppearance = jest.fn();
jest.mock('../../api/SettingsApi', () => ({
  SettingsApi: {
    getAppearance: (...a) => mockGetAppearance(...a),
    updateScreenStyles: jest.fn(),
  },
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { TextInput, View } from 'react-native';

import PlacesScreen from '../PlacesScreen';
import { getPlacesWithPictures, getPlace } from '../../api/PlacesApi';
import { ScreenStylesService } from '../../services/ScreenStylesService';
import { registerPlacesStyle, unregisterPlacesStyle } from '../../components/places/styles/registry';
import { SORTS } from '../../utils/placesTree';

global.IS_REACT_ACT_ENVIRONMENT = true;

const person = (userId, n) => ({ userId, name: userId, avatar: null, relations: [userId === 'me' ? 'self' : 'family'], memoryCount: n });
const year = (y, people) => ({
  year: y, people, avatars: [], memoryCount: people.reduce((s, p) => s + p.memoryCount, 0), hasUntoldStory: false,
});
const place = (id, name, city, years) => ({
  id, name, subtitle: city, image: null, covers: { everyone: null, family: null, friends: null },
  geography: { country: 'United States', countryCode: 'US', region: 'Kansas', city },
  status: null, iWasHere: false, photos: [], location: null, years,
});
const places = [
  place('p-house', 'Willow house', 'Lenexa', [year(2025, [person('me', 3), person('sami', 2)])]),
  place('p-zoo', 'Aardvark Zoo', 'Olathe', [year(2022, [person('sami', 9)])]),
];

let lastProps = null;
let renders = 0;
const TestList = (props) => {
  lastProps = props;
  renders += 1;
  return <View testID="test-style-list" />;
};

let mounted = [];
const render = async () => {
  let tree;
  await act(async () => { tree = renderer.create(<PlacesScreen />); });
  mounted.push(tree);
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  return tree;
};
const has = (tree, id) => tree.root.findAll((n) => n.props.testID === id).length > 0;

beforeEach(async () => {
  jest.clearAllMocks();
  lastProps = null;
  renders = 0;
  await ScreenStylesService.clear();
  mockGetAppearance.mockResolvedValue({ placesStyle: null });
  getPlacesWithPictures.mockImplementation(async () => ({ places, pictures: [] }));
  getPlace.mockImplementation(() => new Promise(() => {}));
  registerPlacesStyle({ id: 'tree', label: 'Tree', List: TestList });
});
afterEach(() => {
  act(() => mounted.forEach((t) => t.unmount()));
  mounted = [];
  unregisterPlacesStyle('tree');
});

describe('PlacesScreen style seam (082 T004)', () => {
  it('draws today\'s Classic list when the account never chose', async () => {
    const tree = await render();
    expect(has(tree, 'test-style-list')).toBe(false);
    expect(has(tree, 'places-group-c:US')).toBe(true);
    expect(has(tree, 'places-credits-link')).toBe(true);
  });

  it('draws Classic for a saved style the app has no list for', async () => {
    unregisterPlacesStyle('cards'); // the app has no list for it
    mockGetAppearance.mockResolvedValue({ placesStyle: 'cards' });
    const tree = await render();
    expect(has(tree, 'test-style-list')).toBe(false);
    expect(has(tree, 'places-group-c:US')).toBe(true);
  });

  it('replaces the list with the registered style, passing the data and callbacks', async () => {
    mockGetAppearance.mockResolvedValue({ placesStyle: 'tree' });
    const tree = await render();
    expect(has(tree, 'test-style-list')).toBe(true);
    expect(has(tree, 'places-group-c:US')).toBe(false);
    expect(has(tree, 'places-credits-link')).toBe(true);
    expect(lastProps).toMatchObject({
      searching: false, button: 'everyone', themeName: 'white', viewer: { id: 'me' }, selectedPlaceId: null,
    });
    expect(lastProps.drawnRows.length).toBeGreaterThan(0);
    expect(lastProps.rows.length).toBeGreaterThan(0);
    expect(lastProps.tree.children.length).toBeGreaterThan(0);
    expect(lastProps.openKeys instanceof Set).toBe(true);
    ['onToggleGroup', 'onTogglePlaceOpen', 'onPlacePress', 'onYearPress', 'onShowCredits'].forEach((k) =>
      expect(typeof lastProps[k]).toBe('function'));
    // The card tap opens the detail view as in Classic: the place is selected.
    await act(async () => { lastProps.onPlacePress(places[0]); });
    expect(lastProps.selectedPlaceId).toBe('p-house');
  });

  it('does not use another account\'s cached style', async () => {
    mockGetAppearance.mockResolvedValue({ placesStyle: 'tree' });
    await ScreenStylesService.fetchPlacesStyle('someone-else');
    mockGetAppearance.mockResolvedValue({ placesStyle: null });
    // The screen's own fetch for 'me' answers Classic; the other account's tree is never used.
    const tree = await render();
    expect(has(tree, 'test-style-list')).toBe(false);
  });

  it('follows a style change made elsewhere (listener)', async () => {
    const tree = await render();
    expect(has(tree, 'test-style-list')).toBe(false);
    mockGetAppearance.mockResolvedValue({ placesStyle: 'tree' });
    await act(async () => { await ScreenStylesService.fetchPlacesStyle('me'); });
    expect(has(tree, 'test-style-list')).toBe(true);
  });
});

const press = (tree, id) => tree.root.findAll((n) => typeof n.type !== 'string' && n.props.testID === id && typeof n.props.onPress === 'function').pop().props.onPress();
// 082 T006: the sort is a menu now -- open it, pick an order.
const pickSort = async (tree, key) => {
  await act(async () => { press(tree, 'places-sort-toggle'); });
  await act(async () => { press(tree, `places-sort-option-${key}`); });
};

describe('open addresses (082 FR-010)', () => {
  const open = () => [...lastProps.openPlaceIds].sort();
  beforeEach(() => mockGetAppearance.mockResolvedValue({ placesStyle: 'tree' }));

  it('opens the first address on arrival', async () => {
    await render();
    expect(open()).toEqual(['p-zoo']); // the same place Classic opens the path to
  });

  it('toggles only that address, and does not reopen the first one', async () => {
    const tree = await render();
    await act(async () => { lastProps.onTogglePlaceOpen('p-house'); });
    expect(open()).toEqual(['p-house', 'p-zoo']);
    await act(async () => { lastProps.onTogglePlaceOpen('p-zoo'); });
    expect(open()).toEqual(['p-house']);
    // A refresh (the places arrive again) never reopens the one that was closed.
    await pickSort(tree, SORTS[0]);
    expect(open()).toEqual(['p-house']);
  });

  it('keeps open addresses through an audience, sort or search change', async () => {
    const tree = await render();
    await act(async () => { lastProps.onTogglePlaceOpen('p-house'); });
    await act(async () => { tree.root.findAll((n) => n.props.testID === 'places-filter-family' && typeof n.props.onPress === 'function').pop().props.onPress(); });
    expect(open()).toEqual(['p-house', 'p-zoo']);
    await pickSort(tree, SORTS[SORTS.length - 1]);
    expect(open()).toEqual(['p-house', 'p-zoo']);
    await act(async () => { press(tree, 'places-search-toggle'); });
    await act(async () => { tree.root.findAllByType(TextInput)[0].props.onChangeText('Aardvark'); });
    expect(lastProps.searching).toBe(true);
    expect(open()).toEqual(['p-house', 'p-zoo']);
    await act(async () => { tree.root.findAllByType(TextInput)[0].props.onChangeText(''); });
    expect(open()).toEqual(['p-house', 'p-zoo']);
  });
});
