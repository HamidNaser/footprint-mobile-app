/**
 * 064 T007 -- country headings carry their flag; state, city and No location headings do not.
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

const mockNavigate = jest.fn();

/** As HomeScreen.test.js mocks it, plus useNavigation. `__refocus()` re-runs every focus effect. */
jest.mock('@react-navigation/native', () => {
  const ReactForMock = require('react');
  const focused = new Map();
  return {
    useNavigation: () => ({ navigate: mockNavigate }),
    useFocusEffect: (effect) => {
      ReactForMock.useEffect(() => {
        focused.set(effect, effect());
        return () => {
          const cleanup = focused.get(effect);
          focused.delete(effect);
          if (typeof cleanup === 'function') cleanup();
        };
      }, [effect]);
    },
    __refocus: () => {
      focused.forEach((cleanup, effect) => {
        if (typeof cleanup === 'function') cleanup();
        focused.set(effect, effect());
      });
    },
  };
});

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { ActivityIndicator, Image, Modal, RefreshControl, Text, TextInput } from 'react-native';
import { __refocus } from '@react-navigation/native';

import PlacesScreen from '../PlacesScreen';
import Avatar from '../../components/Avatar';
import { getPlaces, getPlace } from '../../api/PlacesApi';
import { YearMemoriesModal } from '../../components/places';

// `Avatar` is a plain `memo(...)` component: React gives a simple memo component's fiber the
// inner render function as its type, so `findAllByType` needs the inner function, not this
// wrapper object (055 T013).
const AvatarType = Avatar.type ?? Avatar;

const { prototypePlaces, expectedCountryTotals, edgePlaces, expectedEdge } = require('../../utils/__tests__/fixtures/placesRegionsFixture');

global.IS_REACT_ACT_ENVIRONMENT = true;

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

// Unmounted after each test, so __refocus() reaches only the screen under test.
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

/** Every pressable carrying a testID with this prefix, once each, in screen order. */
const pressables = (tree, prefix) => {
  const seen = [];
  tree.root
    .findAll((n) => typeof n.type !== 'string' && typeof n.props.testID === 'string'
      && n.props.testID.startsWith(prefix) && typeof n.props.onPress === 'function')
    .forEach((n) => { if (!seen.includes(n.props.testID)) seen.push(n.props.testID); });
  return seen;
};

// Headings listen only when no search is active, so match them by role rather than by onPress.
const groupKeys = (tree) => {
  const seen = [];
  tree.root
    .findAll((n) => typeof n.type !== 'string' && typeof n.props.testID === 'string'
      && n.props.testID.startsWith('places-group-') && n.props.accessibilityRole)
    .forEach((n) => { if (!seen.includes(n.props.testID)) seen.push(n.props.testID); });
  return seen.map((id) => id.slice('places-group-'.length));
};
const cardIds = (tree) => pressables(tree, 'place-card-').map((id) => id.slice('place-card-'.length));

/** The innermost pressable with this testID: the touchable itself, not the component wrapping it. */
const byTestID = (tree, id) =>
  tree.root.findAll((n) => typeof n.type !== 'string' && n.props.testID === id && typeof n.props.onPress === 'function').pop();

// A heading by testID whether or not it listens: while a search is active it carries no onPress.
const headingNode = (tree, id) =>
  tree.root.findAll((n) => typeof n.type !== 'string' && n.props.testID === id && n.props.accessibilityRole).pop();

const tap = async (tree, id) => {
  await act(async () => {
    byTestID(tree, id).props.onPress();
  });
};

const ITALY = 'c:IT';
const LAZIO = 'c:IT/r:Lazio';
const ROME = 'c:IT/r:Lazio/t:Rome';

afterEach(() => {
  act(() => {
    mounted.forEach((t) => t.unmount());
  });
  mounted = [];
});

beforeEach(() => {
  jest.clearAllMocks();
  getPlaces.mockImplementation(async () => prototypePlaces);
  getPlace.mockImplementation(() => new Promise(() => {}));
});

const IT_FLAG = '\u{1F1EE}\u{1F1F9}';
const JO_FLAG = '\u{1F1EF}\u{1F1F4}';

/** The text of every Text node inside one heading. */
const headingTexts = (tree, id) =>
  byTestID(tree, id).findAllByType(Text).map((t) => [].concat(t.props.children).join(''));

describe('PlacesScreen country flags (064 US1)', () => {
  it('shows the flag before the name on country headings, none on No location (FR-001, SC-001)', async () => {
    const tree = await render();
    const italy = headingTexts(tree, `places-group-${ITALY}`);
    expect(italy.indexOf(IT_FLAG)).toBeGreaterThanOrEqual(0);
    expect(italy.indexOf(IT_FLAG)).toBeLessThan(italy.indexOf('Italy'));
    expect(headingTexts(tree, 'places-group-c:JO')).toContain(JO_FLAG);
    const none = headingTexts(tree, 'places-group-none');
    expect(none.some((t) => /\p{Regional_Indicator}/u.test(t))).toBe(false);
  });

  it('keeps the screen reader label unchanged (FR-005)', async () => {
    const tree = await render();
    expect(byTestID(tree, `places-group-${ITALY}`).props.accessibilityLabel).toBe('Italy, 37 memories');
  });

  it('an opened country shows no flag on its state or city (US1.3, FR-003)', async () => {
    const tree = await render();
    await tap(tree, `places-group-${ITALY}`);
    await tap(tree, `places-group-${LAZIO}`);
    for (const key of [LAZIO, 'c:IT/r:Tuscany', ROME]) {
      const texts = headingTexts(tree, `places-group-${key}`);
      expect(texts.some((t) => /\p{Regional_Indicator}/u.test(t))).toBe(false);
    }
  });
});
