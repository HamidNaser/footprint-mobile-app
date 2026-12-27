// 096 T011 (FR-004; US3-1, US3-2): the "New event" button opens EventForm {mode:"create"} from
// each tab and in the loading, empty and error states; its touch area is at least 44; the empty
// My events hint names it.
jest.setTimeout(30000);

let mockLook = 'white';
let mockNav;
let mockHandlers;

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
  const Icon = ({ name }) => ReactLib.createElement(Text, { testID: `icon-${name}`, style: { color: 'black' } }, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});
jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNav, useFocusEffect: () => {} }));
jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: mockLook, palette: require('../../../theme/palettes').palettes[mockLook] }),
}));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => '#0066ad' }));
jest.mock('../../../theme/scriptFont', () => ({ useScriptFont: () => 'DancingScript' }));
jest.mock('../../../services/CoverColourService', () => ({ CoverColourService: { refresh: jest.fn() } }));
jest.mock('../../../components/Avatar', () => () => null);
jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', name: 'Hana' } }) }));
jest.mock('../../../hooks/useEvents', () => ({ useEvents: jest.fn() }));

import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import NewEventsScreen from '../NewEventsScreen';
import { useEvents } from '../../../hooks/useEvents';

global.IS_REACT_ACT_ENVIRONMENT = true;


let error;

let loading;
let tree;
const refresh = jest.fn();

function useEventsFake() {
  return {
    events: [],
    isLoading: loading,
    error: error ? { message: 'Down', status: 503 } : null,
    refresh,
  };
}

const textOf = (node) => [].concat(node.props.children).flat(3).filter((c) => typeof c === 'string').join('');
const button = () => tree.root.findAll((n) => n.props.testID === 'round-icon-button' && typeof n.props.onPress === 'function' && n.props.accessibilityLabel === 'New event').slice(0, 1); // the Pressable element itself
const goTab = async (id) => {
  await act(async () => {
    tree.root.findAll((n) => n.props.testID === `underline-tab-${id}` && typeof n.props.onPress === 'function')[0].props.onPress();
  });
};

async function mount(tab) {
  await act(async () => {
    tree = renderer.create(
      <NewEventsScreen navigation={mockNav} route={{ name: 'Events', key: 'k', params: tab ? { initialTab: tab } : undefined }} />,
    );
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockLook = 'white';
  error = false;
  loading = false;
  mockHandlers = {};
  mockNav = {
    navigate: jest.fn(),
    goBack: jest.fn(),
    addListener: jest.fn((name, fn) => { mockHandlers[name] = fn; return () => {}; }),
  };
  useEvents.mockImplementation(useEventsFake);
});
afterEach(() => {
  if (tree) act(() => tree.unmount());
  tree = null;
});

describe('New event button (FR-004, US3-1)', () => {
  it.each(['my', 'invites', 'drafts'])('opens EventForm in create mode from the %s tab', async (tab) => {
    await mount(tab);
    expect(button()).toHaveLength(1);
    await act(async () => { button()[0].props.onPress(); });
    expect(mockNav.navigate).toHaveBeenCalledWith('EventForm', { mode: 'create' });
  });

  it('keeps working after switching tabs', async () => {
    await mount('my');
    await goTab('drafts');
    await act(async () => { button()[0].props.onPress(); });
    expect(mockNav.navigate).toHaveBeenCalledWith('EventForm', { mode: 'create' });
  });

  it('is there while loading', async () => {
    loading = true;
    await mount('my');
    await act(async () => { button()[0].props.onPress(); });
    expect(mockNav.navigate).toHaveBeenCalledWith('EventForm', { mode: 'create' });
  });

  it('is there in the empty state', async () => {
    await mount('invites');
    await act(async () => { button()[0].props.onPress(); });
    expect(mockNav.navigate).toHaveBeenCalledWith('EventForm', { mode: 'create' });
  });

  it('is there in the error state', async () => {
    error = true;
    await mount('drafts');
    expect(tree.root.findAllByType(Text).map(textOf)).toContain('Try again');
    await act(async () => { button()[0].props.onPress(); });
    expect(mockNav.navigate).toHaveBeenCalledWith('EventForm', { mode: 'create' });
  });

  it('has a touch area of at least 44 in both directions', async () => {
    await mount('my');
    const b = button()[0];
    const { width, height } = [b.props.style].flat(3).reduce((a, s) => ({ ...a, ...(s || {}) }), {});
    const slop = b.props.hitSlop;
    expect(width + slop.left + slop.right).toBeGreaterThanOrEqual(44);
    expect(height + slop.top + slop.bottom).toBeGreaterThanOrEqual(44);
  });
});

describe('empty My events hint (US3-2)', () => {
  it('names the New event icon', async () => {
    await mount('my');
    const texts = tree.root.findAllByType(Text).map(textOf);
    expect(texts).toContain('Tap the New event icon above to create your first event.');
  });
});
