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

/**
 * 041 T015 (FR-014): Same age's own "Add your birth year" offer calls
 * `navigation.navigate('Profile', { edit: 'birthDate' })`. This screen must read that parameter,
 * open its existing general edit form with the birth date field focused, then clear the
 * parameter -- the same shape `JournalScreen.js`'s own `route.params.openMemory` handling already
 * uses, so navigating back to Profile normally does not reopen the form.
 */
describe('ProfileScreen: route.params.edit === "birthDate" (041 T015, FR-014)', () => {
  beforeEach(() => mockUpdateProfile.mockClear());

  const mountWithEditParam = async () => {
    let tree;
    const navigation = { goBack: jest.fn(), navigate: jest.fn(), setParams: jest.fn() };
    await act(async () => {
      tree = renderer.create(
        <ProfileScreen navigation={navigation} route={{ params: { edit: 'birthDate' } }} />,
      );
    });
    return { tree, navigation };
  };

  // The real `TextInput` host node, never the `ModalInput` wrapper around it -- the wrapper's own
  // composite props carry `autoFocus`/`testID` too (whatever was passed to it as JSX), which is
  // what this test is checking, but only the host node actually carries `onChangeText`.
  const textInputFor = (tree, testID) => tree.root
    .findAllByProps({ testID })
    .find((n) => typeof n.props.onChangeText === 'function');

  it('opens the general edit form, with the birth date field alone carrying autoFocus', async () => {
    const { tree } = await mountWithEditParam();

    // The general form is open: its own Save control is on screen.
    expect(tree.root.findAllByProps({ testID: 'profile-edit-save' }).length).toBeGreaterThan(0);

    const birthDateInput = textInputFor(tree, 'profile-birth-date');
    expect(birthDateInput.props.autoFocus).toBe(true);

    // Nothing else in the same form asks for focus -- this is the one field the offer names.
    // (`TextInput` itself is a composite wrapping a native host node, both forwarding the very
    // same props -- so this set is deduplicated by `testID` rather than counting raw matches.)
    const autoFocusedTestIDs = new Set(
      tree.root
        .findAll((n) => n.props && typeof n.props.onChangeText === 'function' && n.props.autoFocus === true)
        .map((n) => n.props.testID),
    );
    expect([...autoFocusedTestIDs]).toEqual(['profile-birth-date']);
  });

  it('clears the parameter, so navigating back to Profile normally does not reopen the form', async () => {
    const { navigation } = await mountWithEditParam();
    expect(navigation.setParams).toHaveBeenCalledWith({ edit: undefined });
  });

  it('saves a typed birth date through the very same editor the other general fields use', async () => {
    const { tree } = await mountWithEditParam();

    await act(async () => {
      textInputFor(tree, 'profile-birth-date').props.onChangeText('1990-05-14');
    });
    await act(async () => {
      tree.root.findByProps({ testID: 'profile-edit-save' }).props.onPress();
    });

    expect(mockUpdateProfile).toHaveBeenCalledTimes(1);
    expect(mockUpdateProfile.mock.calls[0][0]).toHaveProperty('birthDate', '1990-05-14');
  });

  it('does not reopen the form on an ordinary mount with no such parameter', async () => {
    const tree = await mount();
    expect(tree.root.findAllByProps({ testID: 'profile-edit-save' })).toHaveLength(0);
  });

  // 041 T015 fix round 1 (review, Important): a malformed birth date must be caught locally,
  // with a clear message, rather than round-tripping to the server's own opaque 400 -- the one
  // field this task exists to make editable.
  it('refuses a bare year with a clear message, and never calls updateProfile', async () => {
    const { tree } = await mountWithEditParam();

    await act(async () => {
      textInputFor(tree, 'profile-birth-date').props.onChangeText('1990');
    });
    await act(async () => {
      tree.root.findByProps({ testID: 'profile-edit-save' }).props.onPress();
    });

    expect(mockUpdateProfile).not.toHaveBeenCalled();
    expect(tree.root.findAllByProps({ testID: 'profile-birth-date-error' }).length).toBeGreaterThan(0);
  });

  it('refuses a day/month-first date the same way', async () => {
    const { tree } = await mountWithEditParam();

    await act(async () => {
      textInputFor(tree, 'profile-birth-date').props.onChangeText('14/05/1990');
    });
    await act(async () => {
      tree.root.findByProps({ testID: 'profile-edit-save' }).props.onPress();
    });

    expect(mockUpdateProfile).not.toHaveBeenCalled();
    expect(tree.root.findAllByProps({ testID: 'profile-birth-date-error' }).length).toBeGreaterThan(0);
  });

  it('clears the message once the field is corrected, and then saves', async () => {
    const { tree } = await mountWithEditParam();

    await act(async () => {
      textInputFor(tree, 'profile-birth-date').props.onChangeText('1990');
    });
    await act(async () => {
      tree.root.findByProps({ testID: 'profile-edit-save' }).props.onPress();
    });
    expect(tree.root.findAllByProps({ testID: 'profile-birth-date-error' }).length).toBeGreaterThan(0);

    await act(async () => {
      textInputFor(tree, 'profile-birth-date').props.onChangeText('1990-05-14');
    });
    expect(tree.root.findAllByProps({ testID: 'profile-birth-date-error' })).toHaveLength(0);

    await act(async () => {
      tree.root.findByProps({ testID: 'profile-edit-save' }).props.onPress();
    });
    expect(mockUpdateProfile).toHaveBeenCalledTimes(1);
    expect(mockUpdateProfile.mock.calls[0][0]).toHaveProperty('birthDate', '1990-05-14');
  });

  it('allows leaving the field blank -- it is optional, not a format to satisfy', async () => {
    const { tree } = await mountWithEditParam();

    await act(async () => {
      textInputFor(tree, 'profile-birth-date').props.onChangeText('');
    });
    await act(async () => {
      tree.root.findByProps({ testID: 'profile-edit-save' }).props.onPress();
    });

    expect(tree.root.findAllByProps({ testID: 'profile-birth-date-error' })).toHaveLength(0);
    expect(mockUpdateProfile).toHaveBeenCalledTimes(1);
  });
});
