/**
 * 053 T005 (US1) -- PlacesScreen's "Ask for a memory" on the place header.
 *
 * Repoints the screen's wiring, not the picker itself (covered by MemoryRequestCard.test.js):
 * the place detail's header button opens the real picker, about that place and no memory in
 * particular -- replacing the old fake share sheet that `onAsk` used to open.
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

// 053 T010: the Hub's own pending questions -- not this test's concern, kept empty and settled.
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

jest.mock('../../components/places/MemoryRequestCard', () => {
  const ReactLib = require('react');
  const { Text } = require('react-native');
  return {
    __esModule: true,
    default: ({ visible, place, memory, onClose }) =>
      visible
        ? ReactLib.createElement(Text, { testID: 'stub-ask-card', onPress: onClose },
            `ask:${place?.id}:${memory?.id ?? 'none'}`)
        : null,
  };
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
  years: [{ year: 1994, people: [], avatars: [], memoryCount: 0, hasUntoldStory: false }],
};

const flush = () => act(async () => {
  await Promise.resolve();
  await Promise.resolve();
});

let mounted = [];
const render = async () => {
  let tree;
  await act(async () => {
    tree = renderer.create(<PlacesScreen />);
  });
  mounted.push(tree);
  await flush();
  return tree;
};

afterEach(() => {
  act(() => {
    mounted.forEach((t) => t.unmount());
  });
  mounted = [];
});

beforeEach(() => {
  jest.clearAllMocks();
  getPlaces.mockResolvedValue([place]);
  getPlace.mockImplementation(() => new Promise(() => {})); // pending: irrelevant to this test
});

const pressable = (tree, testID) =>
  tree.root.findAll((n) => n.props?.testID === testID && typeof n.props?.onPress === 'function')[0];
const stubText = (tree) => {
  const found = tree.root.findAll((n) => n.props?.testID === 'stub-ask-card');
  return found[0]?.props?.children;
};

describe('PlacesScreen: Ask for a memory (place header)', () => {
  it('opens the real picker about the place, with no memory in particular', async () => {
    const tree = await render();

    /* 077 final-review fix: Canada, the path to the first place, opens on first load (US1 sc.1), so it is not tapped open. */
    act(() => {
      pressable(tree, 'place-card-niagara').props.onPress();
    });
    expect(stubText(tree)).toBeUndefined();

    act(() => {
      pressable(tree, 'place-ask-for-memory-button').props.onPress();
    });

    expect(stubText(tree)).toBe('ask:niagara:none');
  });

  it('closing it clears it, with nothing else left showing', async () => {
    const tree = await render();

    /* 077 final-review fix: Canada, the path to the first place, opens on first load (US1 sc.1), so it is not tapped open. */
    act(() => {
      pressable(tree, 'place-card-niagara').props.onPress();
    });
    act(() => {
      pressable(tree, 'place-ask-for-memory-button').props.onPress();
    });
    expect(stubText(tree)).toBe('ask:niagara:none');

    act(() => {
      tree.root.findByProps({ testID: 'stub-ask-card' }).props.onPress();
    });
    expect(stubText(tree)).toBeUndefined();
  });
});
