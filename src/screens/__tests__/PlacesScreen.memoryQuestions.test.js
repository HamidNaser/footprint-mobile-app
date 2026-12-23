/**
 * 053 T010, US2, R9 -- real Hub questions about a place in general, on the place detail header:
 * "Questions about this place" -- the actual MemoryQuestionCard (Answer / Not now), fed by
 * `questionsForPlace`, independent of the Hub's own failure (never blocks the rest of the
 * screen) and of `getPlaces`/`getPlace`.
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

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
  useFocusEffect: (effect) => {
    const ReactForMock = require('react');
    ReactForMock.useEffect(() => effect(), [effect]);
  },
}));

import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import PlacesScreen from '../PlacesScreen';
import { getPlaces, getPlace } from '../../api/PlacesApi';
import { getReceivedMemoryQuestions, updateMemoryQuestion } from '../../services/MemoryQuestionsService';

global.IS_REACT_ACT_ENVIRONMENT = true;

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

const Q_PLACE = { id: 'q1', status: 'pending', placeId: 'niagara', placeName: 'Niagara Falls', message: 'Tell me more', requestedBy: { id: 'u9', name: 'Karim' } };

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string' || typeof c === 'number').join('');
const texts = (tree) => tree.root.findAllByType(Text).map(textOf);

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

let mounted = [];
const render = async () => {
  let tree;
  await act(async () => { tree = renderer.create(<PlacesScreen />); });
  mounted.push(tree);
  await flush();
  return tree;
};
afterEach(() => { act(() => mounted.forEach((t) => t.unmount())); mounted = []; });

beforeEach(() => {
  jest.clearAllMocks();
  getPlaces.mockResolvedValue([place]);
  getPlace.mockImplementation(() => new Promise(() => {})); // irrelevant to this test
  getReceivedMemoryQuestions.mockResolvedValue([]);
});

const pressable = (tree, testID) =>
  tree.root.findAll((n) => n.props?.testID === testID && typeof n.props?.onPress === 'function')[0];

const openPlaceDetail = async (tree) => {
  /* 077 final-review fix: Canada, the path to the first place, opens on first load (US1 sc.1), so it is not tapped open. */
  act(() => { pressable(tree, 'place-card-niagara').props.onPress(); });
  await flush();
};

it('shows the place-level real Hub question, with Answer and Not now', async () => {
  getReceivedMemoryQuestions.mockResolvedValue([Q_PLACE]);
  const tree = await render();
  await openPlaceDetail(tree);
  expect(tree.root.findAllByProps({ testID: 'memory-question-card-q1' }).length).toBeGreaterThan(0);
  expect(texts(tree)).toContain('Karim asks about Niagara Falls');
  expect(texts(tree)).toContain('Questions about this place');
});

it('a memory-specific question (with "about") does not show at the place level', async () => {
  getReceivedMemoryQuestions.mockResolvedValue([{ ...Q_PLACE, about: { entryId: 'e1' } }]);
  const tree = await render();
  await openPlaceDetail(tree);
  expect(tree.root.findAllByProps({ testID: 'memory-question-card-q1' })).toHaveLength(0);
  expect(texts(tree)).not.toContain('Questions about this place');
});

it('a Hub failure draws no place-level questions, but never blocks the rest of the screen', async () => {
  getReceivedMemoryQuestions.mockRejectedValue(Object.assign(new Error('503'), { status: 503 }));
  const tree = await render();
  await openPlaceDetail(tree);
  expect(tree.root.findAllByProps({ testID: 'memory-question-card-q1' })).toHaveLength(0);
  expect(texts(tree)).toContain('Niagara Falls');
});

it('Not now on a place-level question sends PUT {"status":"declined"}', async () => {
  getReceivedMemoryQuestions.mockResolvedValue([Q_PLACE]);
  updateMemoryQuestion.mockResolvedValue({ status: 'declined' });
  const tree = await render();
  await openPlaceDetail(tree);
  await act(async () => {
    tree.root.findByProps({ testID: 'memory-question-notnow-q1' }).props.onPress();
  });
  expect(updateMemoryQuestion).toHaveBeenCalledWith('q1', { status: 'declined' }, 'tok');
});
