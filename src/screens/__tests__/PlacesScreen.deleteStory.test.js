/**
 * 053 T024 (US3 scenario 8): once `MemoryDetailModal` reports a recorded story deleted,
 * `PlacesScreen` has to reload the place -- not just close the modal -- or the removed story
 * keeps showing in the grid/feed and in Then & Now until the next unrelated refresh.
 *
 * This checks the wiring PlacesScreen owns (`onDeleted` -> `enrichSelectedPlace` ->
 * `getPlace` again), not the delete mechanics themselves -- those are
 * `MemoryDetailModal.deleteStory.test.js`'s job. `MemoryCard`'s `onPress` and
 * `MemoryDetailModal`'s `onDeleted` are invoked directly (found by component type, not by a
 * tap path through several nested modals), which is the stable part of this contract: whatever
 * `MemoryCard`'s own markup does, `PlacesScreen` must still react to the callback the same way.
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
  getReceivedMemoryQuestions: jest.fn().mockResolvedValue([]),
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
import renderer, { act } from 'react-test-renderer';
import PlacesScreen from '../PlacesScreen';
import { getPlaces, getPlace } from '../../api/PlacesApi';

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
    people: [{ userId: 'sara', avatar: null, relations: ['friends'], memoryCount: 1 }],
    avatars: [],
    memoryCount: 1,
    hasUntoldStory: false,
  }],
};

const memory = {
  id: 'e1',
  placeId: 'niagara',
  journalId: 'j1',
  entryId: 'e1',
  year: 2019,
  date: '2019-06-01',
  author: { id: 'sara', name: 'Sara', firstName: 'Sara', avatar: null },
  type: 'photo',
  media: [],
  caption: "Omar's story, recorded by Sara",
  isCurrentUser: false,
  readOnly: false,
  needsStory: false,
  addedLater: false,
  storyOf: { id: 'omar', name: 'Omar', isMe: true },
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
  years: [{ year: 2019, avatars: [], people: [memory.author], memoryCount: 1, memories: [memory], hasUntoldStory: false }],
  ...overrides,
});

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

describe('PlacesScreen: reloading the place after a story is deleted', () => {
  it('calls getPlace again once MemoryDetailModal reports onDeleted', async () => {
    const tree = await render();

    /* 077 final-review fix: Canada, the path to the first place, opens on first load (US1 sc.1), so it is not tapped open. */
    /* 079 (FR-006): only the selected place shows its years -- select Niagara first, then close its sheet. */
    act(() => { pressable(tree, 'place-card-niagara').props.onPress(); });
    await flush();
    act(() => { tree.root.findAll((n) => n.props?.presentationStyle === 'pageSheet' && n.props?.visible && typeof n.props?.onRequestClose === 'function')[0]?.props.onRequestClose(); });
    act(() => { pressable(tree, 'place-year-niagara-2019').props.onPress(); });
    await flush();

    // Selecting the place and then its year each load it once (079: the year needs the place selected).
    expect(getPlace).toHaveBeenCalledTimes(2);

    // Open the memory reader, same as a real tap on the card -- found by its own props rather
    // than a testID MemoryCard does not carry on every one of its touchables, or a type match:
    // Babel's loose-mode destructuring transform here renames the component's parameter and
    // its function loses the name React would otherwise infer from `const MemoryCard = ...`,
    // so neither `findAllByType(MemoryCard)` (reference) nor a `.name` lookup finds it. This
    // opens through YearMemoriesModal's own handler, which shows its own inline reader --
    // exactly one (review fix, whole-branch review Important 1: this used to also forward up to
    // PlacesScreen's own, mounting a second, hidden `MemoryDetailModal` for the same tap; see
    // `PlacesScreen.yearMemoryDetailMount.test.js`).
    const memoryCardNode = tree.root.findAll(
      (n) => n.props && n.props.variant === 'grid' && n.props.memory?.entryId === 'e1'
    )[0];

    act(() => { memoryCardNode.props.onPress(memory); });
    await flush();

    const modals = tree.root.findAll(
      (n) => n.props && n.props.memory?.entryId === 'e1' && typeof n.props.onDeleted === 'function'
        && typeof n.props.onAsk === 'function'
    );
    expect(modals).toHaveLength(1);

    await act(async () => { modals[0].props.onDeleted('e1'); });
    await flush();

    expect(getPlace).toHaveBeenCalledTimes(3);
    expect(getPlace).toHaveBeenLastCalledWith('niagara');
  });
});
