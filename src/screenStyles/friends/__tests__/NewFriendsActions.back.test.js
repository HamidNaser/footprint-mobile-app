// 092 T013 (FR-017): Android Back closes the open person actions in New Friends, through the real
// FriendsScreen, while the screen is focused; with nothing open it passes through. Also from the
// Remove and Block steps. (NewFriendsView.test.js stubs useFocusEffect out, so this lives apart.)
jest.setTimeout(30000);

let mockNav;
const mockFocus = { focused: true, subs: new Set() };

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children),
    SafeAreaProvider: ({ children }) => children,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null, MaterialIcons: () => null, FontAwesome: () => null }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useFocusEffect: (effect) => {
    const ReactLib = require('react');
    ReactLib.useEffect(() => {
      let cleanup;
      const sub = {
        focus: () => { if (typeof cleanup === 'function') cleanup(); cleanup = effect(); },
        blur: () => { if (typeof cleanup === 'function') cleanup(); cleanup = undefined; },
      };
      mockFocus.subs.add(sub);
      if (mockFocus.focused) sub.focus();
      return () => { mockFocus.subs.delete(sub); sub.blur(); };
    }, [effect]);
  },
}));
jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: 'white', palette: require('../../../theme/palettes').palettes.white }),
}));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => '#0066ad' }));
jest.mock('../../../theme/scriptFont', () => ({ useScriptFont: () => 'DancingScript' }));
jest.mock('../../../services/CoverColourService', () => ({ CoverColourService: { refresh: jest.fn() } }));
jest.mock('../../../components/Avatar', () => () => null);
jest.mock('../../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../../services/SocialService', () => ({ getFriends: jest.fn() }));
jest.mock('../../../services/RequestsService', () => ({ block: jest.fn(), getSent: jest.fn(async () => []), findFriendLinkId: jest.fn() }));
jest.mock('../../../services/ProfileService', () => ({ removeFriend: jest.fn() }));
jest.mock('../../../hooks/useFamilyTree', () => ({ clearFamilyTreeCache: jest.fn(() => Promise.resolve()) }));
jest.mock('../../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));
jest.mock('../../../hooks/useWaitingCount', () => ({ useWaitingCount: () => null }));

import React from 'react';
import { BackHandler } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import FriendsScreen from '../../../screens/FriendsScreen';
import NewFriendsView from '../NewFriendsView';
import { useAuth } from '../../../context/AuthContext';
import { getFriends } from '../../../services/SocialService';

global.IS_REACT_ACT_ENVIRONMENT = true;

const PRIYA = { id: 'u-priya', name: 'Priya Shah', avatar: null, location: 'Seattle', birthday: null, education: 'MIT', work: null };

const flush = () => act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); });
const hostsById = (t, id) => t.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const pressable = (t, pred) => t.root.findAll((n) => typeof n.type !== 'string' && typeof n.props.onPress === 'function' && pred(n))[0];
const press = async (node) => { await act(async () => { node.props.onPress(); }); await flush(); };
const anyArea = (t) => ['person-actions', 'inline-remove', 'inline-block'].flatMap((id) => hostsById(t, id));

describe('New Friends inline actions: Android Back', () => {
  let tree;
  let backListeners;
  const pressBack = () => {
    let handled = false;
    act(() => {
      for (const entry of [...backListeners].reverse()) {
        if (entry.handler()) { handled = true; break; }
      }
    });
    return handled;
  };
  const openDots = () => press(pressable(tree, (n) => n.props.accessibilityLabel === 'More options for Priya Shah'));

  beforeEach(async () => {
    jest.clearAllMocks();
    mockFocus.focused = true;
    mockFocus.subs.clear();
    backListeners = [];
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((event, handler) => {
      const entry = { event, handler };
      backListeners.push(entry);
      return { remove: () => { backListeners = backListeners.filter((e) => e !== entry); } };
    });
    jest.spyOn(console, 'log').mockImplementation(() => {});
    mockNav = { navigate: jest.fn(), push: jest.fn(), goBack: jest.fn(), addListener: jest.fn(() => () => {}) };
    useAuth.mockReturnValue({ user: { id: 'u-me', name: 'Hamid Naser', avatarUrl: null }, accessToken: 'tok' });
    getFriends.mockResolvedValue([PRIYA]);
    await act(async () => {
      tree = renderer.create(<FriendsScreen navigation={mockNav} route={{ name: 'FriendsHome', key: 'k' }} newLook={NewFriendsView} />);
    });
    await flush();
  });
  afterEach(() => { act(() => tree.unmount()); jest.restoreAllMocks(); });

  it('passes through when nothing is open', () => {
    expect(pressBack()).toBe(false);
  });

  it('closes the open list and handles the press', async () => {
    await openDots();
    expect(hostsById(tree, 'person-actions')).toHaveLength(1);
    expect(pressBack()).toBe(true);
    expect(anyArea(tree)).toHaveLength(0);
    expect(pressBack()).toBe(false);
  });

  it.each([['removeFriend', 'inline-remove'], ['block', 'inline-block']])('closes from the %s step', async (kind, id) => {
    await openDots();
    await press(pressable(tree, (n) => n.props.testID === `person-actions-row-${kind}`));
    expect(hostsById(tree, id)).toHaveLength(1);
    expect(pressBack()).toBe(true);
    expect(anyArea(tree)).toHaveLength(0);
  });

  it('is not handled while the screen is blurred', async () => {
    await openDots();
    act(() => { mockFocus.focused = false; mockFocus.subs.forEach((s) => s.blur()); });
    expect(pressBack()).toBe(false);
    expect(hostsById(tree, 'person-actions')).toHaveLength(1);
  });
});
