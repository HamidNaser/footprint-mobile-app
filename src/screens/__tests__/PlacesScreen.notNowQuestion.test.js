/**
 * Whole-branch review, Important 2 -- `questionsForMemory`/`questionsForPlace` (`PlacesScreen.js`)
 * used to filter `hubQuestions.pending` only, never reading the hook's separate `notNow` list
 * (the viewer's own put-off questions). Spec US2 Scenario 4: "Given Omar taps Not now, Then it
 * leaves Home and stays in Requests under Not now **and on the place**." The Requests screen side
 * already reads `hub.notNow`; the place/memory view did not, so a put-off question just vanished
 * from the place it was about -- it did not move to a "Not now" state there, it disappeared.
 *
 * Fix: both filters now also read `hubQuestions.notNow`, tagging each with `variant: 'notNow'` so
 * the card renders the same "Not now" label (never offering Not now a second time) while still
 * offering Answer -- the same contract `RequestsScreen`'s own declined section already has.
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
import { getReceivedMemoryQuestions } from '../../services/MemoryQuestionsService';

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
  years: [{
    year: 2019,
    people: [{ userId: 'me', avatar: null, relations: ['self'], memoryCount: 1 }],
    avatars: [],
    memoryCount: 1,
    hasUntoldStory: false,
  }],
};

const Q_PLACE_NOT_NOW = {
  id: 'q1', status: 'declined', placeId: 'niagara', placeName: 'Niagara Falls',
  message: 'Tell me more', requestedBy: { id: 'u9', name: 'Karim' },
};

const myMemory = {
  id: 'e1', placeId: 'niagara', journalId: 'j1', entryId: 'e1', year: 2019, date: '2019-06-01',
  author: { id: 'me', name: 'Nadia', firstName: 'Nadia', avatar: null },
  type: 'photo', media: [], caption: 'My own memory', isCurrentUser: true, readOnly: false,
  needsStory: false, addedLater: false,
};

const Q_MEMORY_NOT_NOW = {
  id: 'q2', status: 'declined', placeId: 'niagara', placeName: 'Niagara Falls',
  about: { entryId: 'e1' }, message: 'What happened here?', requestedBy: { id: 'u9', name: 'Karim' },
};

const detail = (overrides = {}) => ({
  id: 'niagara',
  name: 'Niagara Falls',
  subtitle: 'Canada',
  image: null,
  category: 'everyone',
  location: null,
  photos: [],
  iWasHere: false,
  myYears: [],
  years: [{ year: 2019, avatars: [], people: [myMemory.author], memoryCount: 1, memories: [myMemory], hasUntoldStory: false }],
  ...overrides,
});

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
afterEach(() => { act(() => mounted.forEach((t) => t.unmount())); mounted = []; jest.clearAllMocks(); });

beforeEach(() => {
  getPlaces.mockResolvedValue([place]);
  getPlace.mockResolvedValue(detail());
});

const pressable = (tree, testID) =>
  tree.root.findAll((n) => n.props?.testID === testID && typeof n.props?.onPress === 'function')[0];

/** The nearest ancestor with an onPress, for a real (unmocked) icon like ViewToggle's. */
const iconButton = (tree, iconName) => {
  for (const icon of tree.root.findAll((n) => n.props?.name === iconName)) {
    let node = icon.parent;
    while (node) {
      if (typeof node.props?.onPress === 'function') return node;
      node = node.parent;
    }
  }
  return undefined;
};

it('a put-off ("Not now") place-level question still shows on the place, with Answer still offered', async () => {
  getReceivedMemoryQuestions.mockResolvedValue([Q_PLACE_NOT_NOW]);
  const tree = await render();

  /* 077 final-review fix: Canada, the path to the first place, opens on first load (US1 sc.1), so it is not tapped open. */
  act(() => { pressable(tree, 'place-card-niagara').props.onPress(); });
  await flush();

  expect(texts(tree)).toContain('Questions about this place');
  expect(texts(tree)).toContain('Karim asks about Niagara Falls');
  // Not now, as a label (RequestsScreen's own contract) -- never offered a second time.
  expect(tree.root.findAllByProps({ testID: 'memory-question-notnow-label-q1' }).length).toBeGreaterThan(0);
  expect(tree.root.findAllByProps({ testID: 'memory-question-notnow-q1' })).toHaveLength(0);
  // Answer still offered -- nothing stops answering a question later.
  expect(pressable(tree, 'memory-question-answer-q1')).toBeTruthy();
});

it('a put-off ("Not now") memory-level question still shows at the place, not vanished', async () => {
  getReceivedMemoryQuestions.mockResolvedValue([Q_MEMORY_NOT_NOW]);
  const tree = await render();

  /* 077 final-review fix: Canada, the path to the first place, opens on first load (US1 sc.1), so it is not tapped open. */
  /* 079 (FR-006): only the selected place shows its years -- select Niagara first, then close its sheet. */
  act(() => { pressable(tree, 'place-card-niagara').props.onPress(); });
  await flush();
  act(() => { tree.root.findAll((n) => n.props?.presentationStyle === 'pageSheet' && n.props?.visible && typeof n.props?.onRequestClose === 'function')[0]?.props.onRequestClose(); });
  act(() => { pressable(tree, 'place-year-niagara-2019').props.onPress(); });
  await flush();

  // Grid shows no per-memory question cards at all -- switch to the feed view, same as
  // `YearMemoriesModal.ask.test.js` does for "Ask about this".
  act(() => { iconButton(tree, 'list-outline').props.onPress(); });
  await flush();

  expect(tree.root.findAllByProps({ testID: 'memory-question-card-q2' }).length).toBeGreaterThan(0);
  expect(tree.root.findAllByProps({ testID: 'memory-question-notnow-label-q2' }).length).toBeGreaterThan(0);
  expect(pressable(tree, 'memory-question-answer-q2')).toBeTruthy();
});
