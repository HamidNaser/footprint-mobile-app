/**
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
import { ScrollView } from 'react-native';

import PlacesScreen from '../PlacesScreen';
import { ViewportScrollView } from '../../components/media/ViewportLists';
import { getPlace, getPlacesWithPictures } from '../../api/PlacesApi';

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

describe('PlacesScreen with 2,000 places (077 SC-005, FR-025, FR-014)', () => {
  // 077 final-review fix (US1 scenario 1, prototype phone-v2-full, web PlacesPage.openPathTo):
  // the screen now opens with the path to the first place open, so the first draw is the 20
  // countries, that country's 5 states, that state's 5 cities, and that one city's cards only.
  // It still proves FR-025: only open branches are drawn, never the 2,000 places.
  it('opens fast and draws only the open path to the first place, not the 2,000 places', async () => {
    expect(places).toHaveLength(2000);
    const start = Date.now();
    const tree = await render();
    expect(Date.now() - start).toBeLessThan(15000);
    expect(groups(tree)).toBe(COUNTRIES + STATES + CITIES);
    expect(cards(tree)).toBe(PER_CITY);
    expect(getPlacesWithPictures).toHaveBeenCalledTimes(1);
  });

  it('closing the first path leaves only the countries; opening another branch draws only that branch; scrolling does not draw the rest', async () => {
    const tree = await render();
    // The first place in tree order is in Country 0 (code AX); close it again.
    await tap(tree, 'places-group-c:AX');
    expect(groups(tree)).toBe(COUNTRIES);
    expect(cards(tree)).toBe(0);
    await tap(tree, 'places-group-c:BX');
    await tap(tree, 'places-group-c:BX/r:State 0');
    await tap(tree, 'places-group-c:BX/r:State 0/t:City 0');
    expect(cards(tree)).toBe(PER_CITY);
    expect(groups(tree)).toBe(COUNTRIES + STATES + CITIES);

    const scroller = tree.root.findByType(ViewportScrollView).findByType(ScrollView);
    expect(scroller).toBeTruthy();
    const start = Date.now();
    await act(async () => {
      for (let y = 0; y <= 20000; y += 500) {
        scroller.props.onMomentumScrollEnd({
          nativeEvent: { contentOffset: { x: 0, y }, contentSize: { width: 400, height: 30000 }, layoutMeasurement: { width: 400, height: 800 } },
        });
      }
    });
    expect(Date.now() - start).toBeLessThan(15000);
    expect(cards(tree)).toBe(PER_CITY);
    expect(cards(tree)).toBeLessThan(places.length);
  });

  it('a group the person closed stays closed after a refocus refetch (only the first load opens the path)', async () => {
    const tree = await render();
    await tap(tree, 'places-group-c:AX');
    expect(groups(tree)).toBe(COUNTRIES);
    // A second load (as on refocus or pull-to-refresh) must not reopen it.
    const scroller = tree.root.findByType(ViewportScrollView).findByType(ScrollView);
    await act(async () => { scroller.props.refreshControl.props.onRefresh(); });
    await flush();
    expect(getPlacesWithPictures).toHaveBeenCalledTimes(2);
    expect(groups(tree)).toBe(COUNTRIES);
    expect(cards(tree)).toBe(0);
  });

  it('a chip tap re-counts at once with no request', async () => {
    const tree = await render();
    const start = Date.now();
    await tap(tree, 'places-filter-family');
    expect(Date.now() - start).toBeLessThan(5000);
    expect(getPlacesWithPictures).toHaveBeenCalledTimes(1);
    expect(getPlace).not.toHaveBeenCalled();
  });
});
