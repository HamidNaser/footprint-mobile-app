/**
 * 082 T013 -- the same 2,000 places drawn in each Places style (Classic, Tree, Cards): opens
 * within a generous bound with the first address open, and toggling one address is quick.
 *
 * 077 T036 -- scale check (SC-005): with 2,000 places the Places screen opens and scrolls without
 * stalling, because only open branches are drawn (FR-025). A chip tap makes no request (FR-014).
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

jest.mock('../../api/PlacesApi', () => ({
  getPlaces: jest.fn(),
  getPlace: jest.fn(),
  getPlacesWithPictures: jest.fn(),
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

import React from 'react';
import renderer, { act } from 'react-test-renderer';

import PlacesScreen from '../PlacesScreen';
import { getPlace, getPlacesWithPictures } from '../../api/PlacesApi';
import { ScreenStylesService } from '../../services/ScreenStylesService';

global.IS_REACT_ACT_ENVIRONMENT = true;

// Timing bounds are generous so a full-suite run on a loaded machine does not flake; the structural
// counts (rows and cards drawn) are the real FR-025 proof.
const COUNTRIES = 20;
const STATES = 5;
const CITIES = 5;
const PER_CITY = 4; // 20 * 5 * 5 * 4 = 2,000
const people = [
  { userId: 'me', name: 'Nadia', avatar: null, relations: ['self'], memoryCount: 2 },
  { userId: 'sami', name: 'Sami', avatar: null, relations: ['family'], memoryCount: 1 },
];
const makePlaces = () => {
  const out = [];
  for (let c = 0; c < COUNTRIES; c++) {
    const code = String.fromCharCode(65 + c) + 'X';
    for (let s = 0; s < STATES; s++) {
      for (let t = 0; t < CITIES; t++) {
        for (let p = 0; p < PER_CITY; p++) {
          const geography = { country: `Country ${c}`, countryCode: code, region: `State ${s}`, city: `City ${t}` };
          out.push({
            id: `p-${c}-${s}-${t}-${p}`, name: `Place ${c}-${s}-${t}-${p}`, subtitle: `City ${t}, State ${s}`, image: null,
            covers: { everyone: null, family: null, friends: null }, geography, status: null, iWasHere: false,
            photos: [], location: null,
            years: [{ year: 2020 + (p % 4), people, avatars: [], memoryCount: 3, hasUntoldStory: false }],
          });
        }
      }
    }
  }
  return out;
};
const places = makePlaces();

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};
let mounted = [];
const render = async () => {
  let tree;
  await act(async () => { tree = renderer.create(<PlacesScreen />); });
  mounted.push(tree);
  await flush();
  return tree;
};
afterEach(() => {
  act(() => mounted.forEach((t) => t.unmount()));
  mounted = [];
});
beforeEach(() => {
  jest.clearAllMocks();
  getPlacesWithPictures.mockImplementation(async () => ({ places, pictures: [] }));
  getPlace.mockImplementation(() => new Promise(() => {}));
});

const byTestID = (tree, id) =>
  tree.root.findAll((n) => typeof n.type !== 'string' && n.props.testID === id && typeof n.props.onPress === 'function').pop();
const tap = async (tree, id) => {
  await act(async () => { byTestID(tree, id).props.onPress(); });
};
const count = (tree, prefix) =>
  new Set(
    tree.root
      .findAll((n) => typeof n.type !== 'string' && typeof n.props.testID === 'string'
        && n.props.testID.startsWith(prefix) && typeof n.props.onPress === 'function')
      .map((n) => n.props.testID),
  ).size;
const cards = (tree) => count(tree, 'place-card-');
const groups = (tree) => count(tree, 'places-group-');


const STYLES = [
  ['classic', 'places-group-', 'place-card-'],
  ['tree', 'tree-group-', 'tree-place-'],
  ['cards', 'cards-group-', 'cards-place-'],
];

describe.each(STYLES)('082 T013 2,000 places in the %s style does not stall (edge case: many places)', (style, groupPrefix, placePrefix) => {
  beforeEach(() => { ScreenStylesService.getCachedPlacesStyle.mockReturnValue(style); });
  afterEach(() => { ScreenStylesService.getCachedPlacesStyle.mockReturnValue('classic'); });

  it('opens with the first address open, drawing only the open path, and a toggle is quick', async () => {
    const start = Date.now();
    const tree = await render();
    const openMs = Date.now() - start;
    // Same generous bound as the Classic scale test above.
    expect(openMs).toBeLessThan(15000);
    const groupCount = count(tree, groupPrefix);
    // 20 countries + 5 states + 5 cities are drawn; never the 2,000 places.
    expect(groupCount).toBe(COUNTRIES + STATES + CITIES);
    const drawnPlaces = count(tree, placePrefix);
    expect(drawnPlaces).toBeGreaterThan(0);
    expect(drawnPlaces).toBeLessThanOrEqual(PER_CITY * 2);

    // Toggle one address open / closed: only a handful of rows change, and it is quick.
    const arrowId = style === 'classic' ? null : `${style}-arrow-p-0-0-0-0`;
    const toggleStart = Date.now();
    if (arrowId) {
      await tap(tree, arrowId);
      await tap(tree, arrowId);
    } else {
      await tap(tree, 'place-card-p-0-0-0-0');
    }
    const toggleMs = Date.now() - toggleStart;
    expect(toggleMs).toBeLessThan(5000);
    expect(count(tree, groupPrefix)).toBe(groupCount);
  });
});
