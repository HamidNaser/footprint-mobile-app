/**
 * 037 T029 -- Profile gains a "Suggestions" section: an explanation, no switches (FR-024, FR-033).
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

jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: { firstName: 'Lina', lastName: 'Haddad', email: 'lina@example.com' },
    logout: jest.fn(),
    fetchProfile: jest.fn(async () => undefined),
    updateProfile: jest.fn(),
    accessToken: 'token',
    isLoading: false,
  }),
}));

jest.mock('../../services/ProfileService', () => ({ __esModule: true, default: {} }));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text, Switch } from 'react-native';
import ProfileScreen from '../ProfileScreen';
import {
  PROFILE_SUGGESTIONS_TITLE,
  PROFILE_SUGGESTIONS_EXPLANATION_TEXT,
} from '../../components/suggestions/suggestionsWording';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (node) =>
  [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');

const mount = async () => {
  let tree;
  await act(async () => {
    tree = renderer.create(<ProfileScreen navigation={{ goBack: jest.fn(), navigate: jest.fn() }} />);
  });
  return tree;
};

describe('ProfileScreen: Suggestions section (FR-033)', () => {
  it('shows a Suggestions heading and the explanation', async () => {
    const tree = await mount();
    const texts = tree.root.findAllByType(Text).map(textOf);

    expect(PROFILE_SUGGESTIONS_TITLE).toBe('Suggestions');
    expect(texts).toContain('Suggestions');
    expect(texts).toContain(PROFILE_SUGGESTIONS_EXPLANATION_TEXT);
    expect(PROFILE_SUGGESTIONS_EXPLANATION_TEXT).toMatch(/suggests possible relatives and friends/);
    expect(PROFILE_SUGGESTIONS_EXPLANATION_TEXT).toMatch(/never shows anyone details you've hidden/);
  });

  it('has no switch of any kind (FR-024: nobody can opt out of being suggested)', async () => {
    const tree = await mount();
    expect(tree.root.findAllByType(Switch)).toHaveLength(0);
  });

  it('adds no add/edit control to the Suggestions section', async () => {
    const tree = await mount();
    const heading = tree.root.findAll((n) => n.type === Text && textOf(n) === 'Suggestions')[0];
    const header = heading.parent;
    expect(header.findAll((n) => typeof n.props.onPress === 'function')).toHaveLength(0);
  });
});
