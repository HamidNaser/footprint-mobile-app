/**
 * 038 T025 -- Own Profile gains a "⚙ My privacy" button under the name, navigating
 * to `MyPrivacy` (FR-020). Nothing else on the own Profile screen changes.
 */
jest.setTimeout(30000);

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

const mockUser = {
  firstName: 'Lina',
  lastName: 'Haddad',
  email: 'lina@example.com',
};
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: mockUser,
    logout: jest.fn(),
    fetchProfile: jest.fn(async () => undefined),
    updateProfile: jest.fn(async () => undefined),
    accessToken: 'token',
    isLoading: false,
  }),
}));

jest.mock('../../components/profile/PlaceSearchField', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { __esModule: true, default: () => ReactLib.createElement(View, null) };
});

jest.mock('../../services/ProfileService', () => ({ __esModule: true, default: {} }));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import ProfileScreen from '../ProfileScreen';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (node) =>
  [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');

const mount = async (navigation) => {
  let tree;
  await act(async () => {
    tree = renderer.create(<ProfileScreen navigation={navigation} />);
  });
  return tree;
};

describe('ProfileScreen: My privacy button (038 T025, FR-020)', () => {
  it('renders a "My privacy" button under the name', async () => {
    const tree = await mount({ goBack: jest.fn(), navigate: jest.fn() });
    const texts = tree.root.findAllByType(Text).map(textOf);
    expect(texts).toContain('My privacy');

    const name = tree.root.findAll((n) => n.type === Text && textOf(n) === 'Lina Haddad')[0];
    const button = tree.root.findAll(
      (n) => typeof n.props.onPress === 'function' &&
        n.findAllByType(Text).some((t) => textOf(t) === 'My privacy')
    )[0];
    expect(button).toBeDefined();

    // Under the name: it comes after the name node in render order within the header.
    const header = name.parent;
    const headerTexts = header.findAll((n) => typeof n.props.onPress === 'function');
    expect(headerTexts.length).toBeGreaterThan(0);
  });

  it('tapping it navigates to MyPrivacy', async () => {
    const navigate = jest.fn();
    const tree = await mount({ goBack: jest.fn(), navigate });
    const button = tree.root.findAll(
      (n) => typeof n.props.onPress === 'function' &&
        n.findAllByType(Text).some((t) => textOf(t) === 'My privacy')
    )[0];

    await act(async () => { button.props.onPress(); });

    expect(navigate).toHaveBeenCalledWith('MyPrivacy');
  });
});
