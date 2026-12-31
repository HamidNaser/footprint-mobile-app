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
import { Text } from 'react-native';

import PlacesScreen from '../PlacesScreen';
import { getPlacesWithPictures, getPlace } from '../../api/PlacesApi';
import { ScreenStylesService } from '../../services/ScreenStylesService';
import { getPlacesStyle, unregisterPlacesStyle } from '../../components/places/styles/registry';
import TreeStyleList from '../../components/places/styles/tree/TreeStyleList';
import CardsStyleList from '../../components/places/styles/cards/CardsStyleList';
import YearMemoriesModal from '../../components/places/YearMemoriesModal';

global.IS_REACT_ACT_ENVIRONMENT = true;

const memory = { id: 'm1', caption: 'Barbecue', date: '2025-06-01', type: 'text', media: [], author: { id: 'me' } };
const person = (userId, n) => ({ userId, name: userId, avatar: null, relations: [userId === 'me' ? 'self' : 'family'], memoryCount: n });
const year = (y, people) => ({
  year: y, people, avatars: [], memoryCount: 1, hasUntoldStory: false, memories: [memory],
});
const place = (id, name, city, years) => ({
  id, name, subtitle: city, image: null, covers: { everyone: null, family: null, friends: null },
  geography: { country: 'United States', countryCode: 'US', region: 'Kansas', city },
  status: null, iWasHere: false, photos: [], location: null, years,
});
const places = [place('p-zoo', 'Aardvark Zoo', 'Olathe', [year(2022, [person('sami', 9)])])];
const wiki = (kind, key, role, creator) => ({
  kind, key, role, imageUrl: `https://cdn.test/${key}-${role}.jpg`, thumbnailUrl: `https://cdn.test/${key}-${role}-t.jpg`,
  creator, licenseName: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  sourceUrl: `https://commons.wikimedia.org/wiki/File:${creator}.jpg`,
});
const pictures = [wiki('state', 'US/Kansas', 'seal', 'SealMaker'), wiki('city', 'US/Kansas/Olathe', 'banner', 'CityShooter')];

let mounted = [];
const render = async () => {
  let tree;
  await act(async () => { tree = renderer.create(<PlacesScreen />); });
  mounted.push(tree);
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  return tree;
};
const tap = async (tree, id) => {
  const n = tree.root.findAll((x) => typeof x.type !== 'string' && x.props.testID === id && typeof x.props.onPress === 'function').pop();
  await act(async () => { n.props.onPress(); });
};
const texts = (tree) => tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));

beforeEach(async () => {
  jest.clearAllMocks();
  await ScreenStylesService.clear();
  mockGetAppearance.mockResolvedValue({ placesStyle: null });
  getPlacesWithPictures.mockImplementation(async () => ({ places, pictures }));
  getPlace.mockImplementation(async () => places[0]);
});
afterEach(() => {
  act(() => mounted.forEach((t) => t.unmount()));
  mounted = [];
});

describe('year tap in each new style (082 T010)', () => {
  it.each([['tree', 'tree-year-p-zoo-2022'], ['cards', 'cards-year-p-zoo-2022']])('%s opens the year view for that year with its memories', async (style, yearId) => {
    mockGetAppearance.mockResolvedValue({ placesStyle: style });
    const tree = await render();
    await tap(tree, yearId);
    const modal = tree.root.findByType(YearMemoriesModal);
    expect(modal.props.visible).toBe(true);
    expect(modal.props.year).toBe(2022);
    expect(texts(tree).some((t) => t === '1 Memory')).toBe(true);
  });
});

describe('credits (US4 acceptance 1)', () => {
  const credited = async (style) => {
    mockGetAppearance.mockResolvedValue({ placesStyle: style });
    const tree = await render();
    await tap(tree, 'places-credits-link');
    return tree.root.findAll((n) => n.props.testID === 'places-credits')[0].findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
  };
  it('Cards lists the state and city picture creators it shows', async () => {
    const t = await credited('cards');
    expect(t.some((x) => x.includes('SealMaker'))).toBe(true);
    expect(t.some((x) => x.includes('CityShooter'))).toBe(true);
  });
  it('Classic does not', async () => {
    const t = await credited(null);
    expect(t.some((x) => x.includes('SealMaker') || x.includes('CityShooter'))).toBe(false);
  });
  it('Tree does not', async () => {
    const t = await credited('tree');
    expect(t.some((x) => x.includes('SealMaker') || x.includes('CityShooter'))).toBe(false);
  });
});

// Last: it unregisters a style for the rest of this file.
describe('style registrations (082 T010, FR-004)', () => {
  it('importing the screen registers Tree and Cards with their own lists', () => {
    expect(getPlacesStyle('tree').List).toBe(TreeStyleList);
    expect(getPlacesStyle('cards').List).toBe(CardsStyleList);
  });
  it('removing one style leaves the other working', () => {
    unregisterPlacesStyle('tree');
    expect(getPlacesStyle('tree').List).toBeNull();
    expect(getPlacesStyle('cards').List).toBe(CardsStyleList);
  });
});
