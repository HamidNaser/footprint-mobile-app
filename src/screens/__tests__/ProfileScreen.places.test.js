/**
 * 037 T059 -- school and job place fields, and the work arrangement (FR-034, FR-035).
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
  firstName: 'Lina', lastName: 'Haddad', email: 'lina@example.com',
  education: [
    { id: 'ed1', institution: 'Sacred Heart School', startYear: 2004, endYear: 2008, place: { placeKey: 'geo:LB.07.beirut', text: 'Beirut, Lebanon' } },
    { id: 'ed2', institution: 'No Town College' },
  ],
  employment: [
    { id: 'em1', company: 'Acme', title: 'Engineer', arrangement: 'remote', place: { placeKey: null, text: 'Irbid, Jordan' } },
    { id: 'em2', company: 'Plain Co', title: 'Clerk' },
    { id: 'em3', company: 'Old Shop', title: 'Baker', location: 'Zahle' },
    { id: 'em4', company: 'Blank Shop', title: 'Cook', location: '   ' },
  ],
};
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: mockUser, logout: jest.fn(), fetchProfile: jest.fn(async () => undefined),
    updateProfile: jest.fn(), accessToken: 'token', isLoading: false,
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
const mockUpdateEducation = jest.fn(async () => undefined);
const mockUpdateEmployment = jest.fn(async () => undefined);
jest.mock('../../services/ProfileService', () => ({
  __esModule: true,
  default: {
    updateEducation: (...a) => mockUpdateEducation(...a),
    updateEmployment: (...a) => mockUpdateEmployment(...a),
  },
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import ProfileScreen from '../ProfileScreen';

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
const texts = (tree) => tree.root.findAllByType(Text).map(textOf);
const press = async (tree, predicate) => {
  await act(async () => { tree.root.findAll(predicate)[0].props.onPress(); });
};
const pressId = (tree, id) => press(tree, (n) => n.props.testID === id && typeof n.props.onPress === 'function');
const editCard = async (tree, title) => {
  const t = tree.root.findAll((n) => n.type === Text && textOf(n) === title)[0];
  let card = t.parent;
  while (card && card.findAll((n) => n.props.testID === undefined && typeof n.props.onPress === 'function').length < 2) card = card.parent;
  await act(async () => { card.findAll((n) => typeof n.props.onPress === 'function')[0].props.onPress(); });
};

beforeEach(() => { mockUpdateEducation.mockClear(); mockUpdateEmployment.mockClear(); });

describe('ProfileScreen: school and job places (FR-034, FR-035)', () => {
  it('the profile shows the school town and the job town with its arrangement', async () => {
    const all = texts(await mount());
    expect(all).toContain('Beirut, Lebanon');
    expect(all).toContain('Irbid, Jordan');
    expect(all).toContain('Remote');
  });

  it('shows nothing extra when a school or job has none', async () => {
    const all = texts(await mount());
    expect(all.filter((t) => /On-site|Hybrid/.test(t))).toHaveLength(0);
    expect(all.filter((t) => t === 'Remote')).toHaveLength(1);
  });

  it('the school editor offers "City and state" and saves the picked place', async () => {
    const tree = await mount();
    await editCard(tree, 'No Town College');
    expect(texts(tree)).toContain('City and state');
    await pressId(tree, 'profile-education-place-pick');
    await pressId(tree, 'profile-edit-save');
    expect(mockUpdateEducation).toHaveBeenCalledTimes(1);
    expect(mockUpdateEducation.mock.calls[0][2].place).toEqual({ placeKey: 'geo:LB.04.bishmizzine', text: 'Bishmizzine, Koura, Lebanon' });
  });

  it('clearing the school place sends null', async () => {
    const tree = await mount();
    await editCard(tree, 'Sacred Heart School');
    await pressId(tree, 'profile-education-place-clear');
    await pressId(tree, 'profile-edit-save');
    expect(mockUpdateEducation.mock.calls[0][2].place).toBeNull();
  });

  it('the job editor offers Remote, On-site and Hybrid and saves the choice', async () => {
    const tree = await mount();
    await editCard(tree, 'Plain Co');
    expect(texts(tree)).toEqual(expect.arrayContaining(['How do you work', 'Remote', 'On-site', 'Hybrid']));
    await pressId(tree, 'profile-employment-arrangement-onSite');
    await pressId(tree, 'profile-edit-save');
    expect(mockUpdateEmployment.mock.calls[0][2].arrangement).toBe('onSite');
  });

  it('tapping the chosen arrangement again clears it', async () => {
    const tree = await mount();
    await editCard(tree, 'Acme');
    await pressId(tree, 'profile-employment-arrangement-remote');
    await pressId(tree, 'profile-edit-save');
    expect(mockUpdateEmployment.mock.calls[0][2].arrangement).toBeNull();
  });

  it('for a remote job the place label says it is where you work from, not headquarters', async () => {
    const tree = await mount();
    await editCard(tree, 'Acme');
    expect(texts(tree)).toContain('Where you work from (your own city, not the company\'s headquarters)');
  });

  it('for a job that is not remote the place label is plain', async () => {
    const tree = await mount();
    await editCard(tree, 'Plain Co');
    expect(texts(tree)).not.toContain('Where you work from (your own city, not the company\'s headquarters)');
    expect(texts(tree)).toContain('City and state');
  });

  it('an old job with only a location opens with that town in the place field', async () => {
    const tree = await mount();
    await editCard(tree, 'Old Shop');
    const v = tree.root.findAll((n) => n.props.testID === 'profile-employment-place-value')[0];
    expect(textOf(v)).toBe('Zahle');
  });

  it('clearing the place of an old job also clears its location', async () => {
    const tree = await mount();
    await editCard(tree, 'Old Shop');
    await pressId(tree, 'profile-employment-place-clear');
    await pressId(tree, 'profile-edit-save');
    const sent = mockUpdateEmployment.mock.calls[0][2];
    expect(sent.place).toBeNull();
    expect(sent.location).toBeNull();
  });

  it('an old job whose location is only spaces opens and saves with no place', async () => {
    const tree = await mount();
    await editCard(tree, 'Blank Shop');
    await pressId(tree, 'profile-edit-save');
    const sent = mockUpdateEmployment.mock.calls[0][2];
    expect(sent.place ?? null).toBeNull(); // the service sends an absent place as null
    expect(sent.location).toBeNull();
  });

  it('picking a place saves location equal to the place text', async () => {
    const tree = await mount();
    await editCard(tree, 'Old Shop');
    await pressId(tree, 'profile-employment-place-pick');
    await pressId(tree, 'profile-edit-save');
    const sent = mockUpdateEmployment.mock.calls[0][2];
    expect(sent.place.text).toBe('Bishmizzine, Koura, Lebanon');
    expect(sent.location).toBe('Bishmizzine, Koura, Lebanon');
  });
});
