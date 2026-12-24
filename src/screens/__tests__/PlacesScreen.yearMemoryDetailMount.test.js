/**
 * Whole-branch review, Important 1 -- `YearMemoriesModal.handleMemoryPress` both pushes its own
 * `{type:'memory'}` view AND calls `onMemoryPress?.(memory)`, which sets `PlacesScreen`'s own
 * `detailMemory` -- so tapping a memory card in the year view mounted TWO `MemoryDetailModal`s at
 * once. The visible one was always `YearMemoriesModal`'s own; `PlacesScreen`'s sat hidden behind
 * it, un-wired for Then & Now (no `placeMemories`/`onThenNow` threaded down), so the share sheet's
 * "Then & Now" row rendered but did nothing when tapped, and closing the year sheet revealed the
 * other, stale copy underneath.
 *
 * This checks the fix from `PlacesScreen`'s own composition (the only place the double mount was
 * ever observable): opening a memory from the year view mounts exactly one `MemoryDetailModal`-
 * shaped node, and Then & Now works from it.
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
import { Text } from 'react-native';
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

const memory2019 = {
  id: 'e1', placeId: 'niagara', journalId: 'j1', entryId: 'e1', year: 2019, date: '2019-06-01',
  author: { id: 'sara', name: 'Sara', firstName: 'Sara', avatar: null },
  type: 'photo', media: [], caption: 'A day out', isCurrentUser: false, readOnly: false,
  needsStory: false, addedLater: false,
};

// A second era, so the place genuinely spans two -- otherwise Then & Now has no pair to offer.
const memory1994 = { ...memory2019, id: 'e2', entryId: 'e2', year: 1994, date: '1994-06-01', caption: 'Way back' };

const detail = () => ({
  id: 'niagara',
  name: 'Niagara Falls',
  subtitle: 'Canada',
  image: null,
  category: 'everyone',
  location: null,
  photos: [],
  iWasHere: false,
  myYears: [],
  years: [
    { year: 2019, avatars: [], people: [memory2019.author], memoryCount: 1, memories: [memory2019], hasUntoldStory: false },
    { year: 1994, avatars: [], people: [memory1994.author], memoryCount: 1, memories: [memory1994], hasUntoldStory: false },
  ],
});

const textsOf = (root) => root.findAllByType(Text)
  .map((n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children]))
  .flat()
  .filter((c) => typeof c === 'string');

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

const openMemoryFromYearView = async (tree) => {
  /* 077 final-review fix: Canada, the path to the first place, opens on first load (US1 sc.1), so it is not tapped open. */
  /* 079 (FR-006): only the selected place shows its years -- select Niagara first, then close its sheet. */
  act(() => { pressable(tree, 'place-card-niagara').props.onPress(); });
  await flush();
  act(() => { tree.root.findAll((n) => n.props?.presentationStyle === 'pageSheet' && n.props?.visible && typeof n.props?.onRequestClose === 'function')[0]?.props.onRequestClose(); });
  act(() => { pressable(tree, 'place-year-niagara-2019').props.onPress(); });
  await flush();

  // Same lookup `PlacesScreen.deleteStory.test.js` uses: MemoryCard's own props, found by
  // `variant`/`memory` rather than a testID or a type match (Babel's loose-mode destructuring
  // here renames the component's parameter, so neither works).
  const memoryCardNode = tree.root.findAll(
    (n) => n.props && n.props.variant === 'grid' && n.props.memory?.entryId === 'e1',
  )[0];
  act(() => { memoryCardNode.props.onPress(memory2019); });
  await flush();
};

describe('PlacesScreen: opening a memory from the year view mounts one reader, not two (review fix)', () => {
  it('mounts exactly one MemoryDetailModal-shaped node', async () => {
    const tree = await render();
    await openMemoryFromYearView(tree);

    const modals = tree.root.findAll(
      (n) => n.props && n.props.memory?.entryId === 'e1' && typeof n.props.onDeleted === 'function'
        && typeof n.props.onAsk === 'function',
    );
    expect(modals).toHaveLength(1);
  });

  it('Then & Now (reached through the share sheet) actually opens the comparison', async () => {
    const tree = await render();
    await openMemoryFromYearView(tree);

    const shareButton = pressable(tree, 'memory-detail-share-button');
    expect(shareButton).toBeTruthy();
    act(() => { shareButton.props.onPress(); });

    const thenNowButton = pressable(tree, 'then-now-button');
    expect(thenNowButton).toBeTruthy();
    act(() => { thenNowButton.props.onPress(); });

    expect(textsOf(tree.root)).toContain('Then & Now');
    // Both eras are the ones actually compared, not a placeholder.
    expect(textsOf(tree.root)).toContain('Way back');
    expect(textsOf(tree.root)).toContain('A day out');
  });
});
