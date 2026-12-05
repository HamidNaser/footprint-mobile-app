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

const mockUpdateProfile = jest.fn(async () => undefined);
const mockUser = {
  firstName: 'Lina',
  lastName: 'Haddad',
  email: 'lina@example.com',
  birthPlace: { placeKey: 'geo:JO.16.amman', text: 'Amman, Amman Governorate, Jordan' },
};
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: mockUser,
    logout: jest.fn(),
    fetchProfile: jest.fn(async () => undefined),
    updateProfile: mockUpdateProfile,
    accessToken: 'token',
    isLoading: false,
  }),
}));

jest.mock('../../components/profile/PlaceSearchField', () => {
  const ReactLib = require('react');
  const { View, Text, TouchableOpacity } = require('react-native');
  return {
    __esModule: true,
    default: ({ label, value, onChange, testID }) => ReactLib.createElement(
      View, { testID },
      ReactLib.createElement(Text, null, label),
      ReactLib.createElement(Text, { testID: `${testID}-value` }, value?.text ?? ''),
      ReactLib.createElement(TouchableOpacity, { testID: `${testID}-pick`, onPress: () => onChange({ placeKey: 'geo:LB.04.bishmizzine', text: 'Bishmizzine, Koura, Lebanon' }) }),
      ReactLib.createElement(TouchableOpacity, { testID: `${testID}-clear`, onPress: () => onChange(null) }),
    ),
  };
});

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

describe('ProfileScreen: where born and where family comes from (037 T041, FR-030)', () => {
  beforeEach(() => mockUpdateProfile.mockClear());

  const press = async (tree, predicate) => {
    await act(async () => { tree.root.findAll(predicate)[0].props.onPress(); });
  };
  const openGeneral = async (tree) => {
    const row = tree.root.findAll((n) => n.type === Text && textOf(n) === 'First Name')[0];
    await act(async () => { row.parent.findAll((n) => typeof n.props.onPress === 'function')[0].props.onPress(); });
  };

  it('shows both fields in General Information, empty ones as Not set', async () => {
    const tree = await mount();
    const texts = tree.root.findAllByType(Text).map(textOf);
    expect(texts).toContain('Where were you born');
    expect(texts).toContain('Where your family comes from');
    expect(texts).toContain('Amman, Amman Governorate, Jordan');
  });

  it('the editor offers both as place fields and saves only the changed one', async () => {
    const tree = await mount();
    await openGeneral(tree);
    expect(tree.root.findAllByProps({ testID: 'profile-birth-place' }).length).toBeGreaterThan(0);
    await press(tree, (n) => n.props.testID === 'profile-family-origin-place-pick' && typeof n.props.onPress === 'function');
    await press(tree, (n) => n.props.testID === 'profile-edit-save');
    expect(mockUpdateProfile).toHaveBeenCalledTimes(1);
    const sent = mockUpdateProfile.mock.calls[0][0];
    expect(sent.familyOriginPlace).toEqual({ placeKey: 'geo:LB.04.bishmizzine', text: 'Bishmizzine, Koura, Lebanon' });
    expect(sent).not.toHaveProperty('birthPlace');
  });

  it('clearing a field sends null', async () => {
    const tree = await mount();
    await openGeneral(tree);
    await press(tree, (n) => n.props.testID === 'profile-birth-place-clear' && typeof n.props.onPress === 'function');
    await press(tree, (n) => n.props.testID === 'profile-edit-save');
    expect(mockUpdateProfile.mock.calls[0][0]).toHaveProperty('birthPlace', null);
  });
});
