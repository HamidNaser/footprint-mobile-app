/**
 * 053 T015 (US4 1) -- PlacesScreen's "I was here too" (the year modal's banner) used to be a
 * fake `Alert` with two buttons that only `console.log`'d. It now opens the real
 * `PlaceMemoryScreen`, preset to the place and year it was opened from.
 *
 * Mounted through a real `@react-navigation/native-stack`, exactly like `PlacesScreen.ask.test.js`
 * but with the real navigator instead of a stood-in `useNavigation`, since what this test is
 * about -- the route name and the params `navigate` actually carries -- is precisely what a
 * stood-in `navigate: jest.fn()` cannot check for free (it would pass whatever was called with).
 */

// Keeps the real module's other exports (`...actual`): `@react-navigation/elements` reads
// `SafeAreaInsetsContext` directly, and a mock with only the three names a screen uses hands it
// `undefined` there (FamilyStack.test.js found this first).
jest.mock('react-native-safe-area-context', () => {
  const actual = jest.requireActual('react-native-safe-area-context');
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    ...actual,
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

jest.mock('../../api/PlacesApi', () => ({
  getPlaces: jest.fn(),
  getPlace: jest.fn(),
}));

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
  return { __esModule: true, default: (props) => ReactLib.createElement(View, { style: props.style }) };
});

// The year modal falls back to the seeded mock data when a year carries no embedded
// `memories` (adaptPlace never attaches any); pinned to "nobody yet" so the banner always shows
// and this test is not at the mercy of what the mock data happens to hold for this id/year.
jest.mock('../../data/placesData', () => ({
  getMemoriesForPlaceYear: jest.fn(() => []),
  PEOPLE: [],
  INTERVIEW_QUESTIONS: [],
  // PlacesScreen's own filter tabs read this; not this test's concern, kept real.
  PLACE_FILTERS: [
    { id: 'everyone', label: 'Everyone', icon: 'globe-outline' },
    { id: 'family', label: 'Family', icon: 'heart-outline' },
    { id: 'friends', label: 'Friends', icon: 'people-outline' },
  ],
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import PlacesScreen from '../PlacesScreen';
import { getPlaces, getPlace } from '../../api/PlacesApi';

global.IS_REACT_ACT_ENVIRONMENT = true;

const Stack = createNativeStackNavigator();

function PlaceMemoryStub({ route }) {
  return React.createElement(Text, { testID: 'place-memory-stub' }, JSON.stringify(route.params));
}

const place = {
  id: 'niagara',
  name: 'Niagara Falls',
  subtitle: 'Canada',
  image: null,
  geography: { countryCode: 'CA', country: 'Canada', region: null, city: null },
  status: 'named',
  iWasHere: false,
  photos: [],
  location: null,
  // A year row only renders when at least one person is `isShown` for the active filter
  // (`placesTree.js` `yearView` drops an empty-`people` year outright) -- a family visit, so it
  // survives the default "Everyone" filter too.
  years: [{
    year: 1994,
    people: [{ userId: 'dad', avatar: null, relations: ['family'], memoryCount: 1 }],
    avatars: [],
    memoryCount: 1,
    hasUntoldStory: false,
  }],
};

let mounted = [];

const render = async () => {
  let tree;
  await act(async () => {
    tree = renderer.create(
      React.createElement(
        NavigationContainer,
        null,
        React.createElement(
          Stack.Navigator,
          { screenOptions: { headerShown: false } },
          React.createElement(Stack.Screen, { name: 'MainTabs', component: PlacesScreen }),
          React.createElement(Stack.Screen, { name: 'PlaceMemory', component: PlaceMemoryStub }),
        ),
      ),
    );
  });
  mounted.push(tree);
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
  return tree;
};

afterEach(() => {
  act(() => { mounted.forEach((t) => t.unmount()); });
  mounted = [];
  jest.clearAllMocks();
});

beforeEach(() => {
  getPlaces.mockResolvedValue([place]);
  getPlace.mockImplementation(() => new Promise(() => {})); // pending: irrelevant to this test
});

const pressable = (tree, testID) =>
  tree.root.findAll((n) => n.props?.testID === testID && typeof n.props?.onPress === 'function')[0];

describe('PlacesScreen: "I was here too" opens PlaceMemoryScreen', () => {
  it('navigates to PlaceMemory with the place and year it was opened from', async () => {
    const tree = await render();

    await act(async () => { pressable(tree, 'places-group-c:CA').props.onPress(); });
    await act(async () => { pressable(tree, 'place-year-niagara-1994').props.onPress(); });

    await act(async () => { pressable(tree, 'year-i-was-here-too-banner').props.onPress(); });

    const stub = tree.root.findByProps({ testID: 'place-memory-stub' });
    const params = JSON.parse(stub.props.children);
    expect(params.year).toBe(1994);
    expect(params.place.id).toBe('niagara');
    expect(params.place.name).toBe('Niagara Falls');
  });
});
