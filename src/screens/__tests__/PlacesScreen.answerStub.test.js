/**
 * 053 T011 fix (independent review, Critical 1) -- `PlacesScreen.js`'s own "Answer" was left an
 * unwired `console.log` stub (`handleAnswerRealQuestion`) even though T010 built three real
 * places that render a Hub question's Answer button through it: the place-level "Questions
 * about this place" section, a memory card's own question, and `MemoryDetailModal`. This pins
 * the place-level one -- the simplest to reach -- the same way `PlacesScreen.iWasHereToo.test.js`
 * already pins "I was here too": a real navigator and a stub `PlaceMemory` screen that shows the
 * params `navigate` actually carried, since a stood-in `useNavigation` (`navigate: jest.fn()`)
 * cannot check those for free.
 */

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

// 077: the screen reads places and pictures in one call; here it answers with whatever getPlaces does.
jest.mock('../../api/PlacesApi', () => {
  const getPlaces = jest.fn();
  return {
    getPlaces,
    getPlace: jest.fn(),
    getPlacesWithPictures: jest.fn(async () => ({ places: await getPlaces(), pictures: [] })),
  };
});

jest.mock('../../services/MemoryQuestionsService', () => ({
  getReceivedMemoryQuestions: jest.fn(),
  updateMemoryQuestion: jest.fn(),
}));

jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'me', name: 'Nadia', avatarUrl: null }, accessToken: 'tok' }),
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

jest.mock('../../components/places/MemoryRequestCard', () => {
  const ReactLib = require('react');
  return { __esModule: true, default: () => null };
});

import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import PlacesScreen from '../PlacesScreen';
import { getPlaces, getPlace } from '../../api/PlacesApi';
import { getReceivedMemoryQuestions } from '../../services/MemoryQuestionsService';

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
  years: [{ year: 1994, people: [], avatars: [], memoryCount: 0, hasUntoldStory: false }],
};

const Q_PLACE = {
  id: 'q1',
  status: 'pending',
  placeId: 'niagara',
  placeName: 'Niagara Falls',
  message: 'Tell me more',
  requestedBy: { id: 'u9', name: 'Karim' },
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
  getPlace.mockImplementation(() => new Promise(() => {})); // irrelevant to this test
  getReceivedMemoryQuestions.mockResolvedValue([Q_PLACE]);
});

const pressable = (tree, testID) =>
  tree.root.findAll((n) => n.props?.testID === testID && typeof n.props?.onPress === 'function')[0];

describe('PlacesScreen: Answer on a real Hub question', () => {
  it('navigates to PlaceMemory locked to the asker, carrying the request id (memoryAnswerParams)', async () => {
    const tree = await render();

    /* 077 final-review fix: Canada, the path to the first place, opens on first load (US1 sc.1), so it is not tapped open. */
    await act(async () => { pressable(tree, 'place-card-niagara').props.onPress(); });
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });

    await act(async () => {
      pressable(tree, 'memory-question-answer-q1').props.onPress();
    });

    const stub = tree.root.findByProps({ testID: 'place-memory-stub' });
    const params = JSON.parse(stub.props.children);
    expect(params).toEqual({
      place: { id: 'niagara', name: 'Niagara Falls' },
      lockedPerson: { userId: 'u9', name: 'Karim' },
      answersRequestId: 'q1',
    });
  });
});
