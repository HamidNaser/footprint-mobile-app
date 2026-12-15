/**
 * 038 T020 -- `PersonProfileScreen`, the real screen behind the root stack's `PersonProfile`
 * route (FR-016, FR-017, FR-018, FR-025, SC-006). T008 registered the route with a "Coming soon"
 * placeholder; this is the screen that replaces it.
 *
 * Covers the prototype's three states (`docs/sskit/038-family-recentre-phone/prototype/`):
 * `profile-salma` (every section the server can return, all present), `profile-friend` (name and
 * photo only -- no empty headings for the sections a friend's server response omits), and
 * `profile-cannot` (the notice, with Try again, and only ← Back -- nothing else on screen).
 *
 * `getPersonProfile` is stood in; `formatBirthday` and `locationText` are the real functions
 * (T004's own formatters, already used by `adaptFriend`), so the dates and places asserted here
 * are what the screen actually renders through them, not a second copy of that formatting logic.
 */
jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children),
  };
});

jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text } = require('react-native');
  const Icon = ({ name }) => ReactLib.createElement(Text, null, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});

jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));

jest.mock('../../services/SocialService', () => {
  const actual = jest.requireActual('../../services/SocialService');
  return { ...actual, getPersonProfile: jest.fn() };
});

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text, TextInput, TouchableOpacity } from 'react-native';

import PersonProfileScreen from '../PersonProfileScreen';
import { useAuth } from '../../context/AuthContext';
import { getPersonProfile, formatBirthday } from '../../services/SocialService';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (node) =>
  [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');

/** Every Text element's content, in tree order. */
const allText = (tree) => tree.root.findAllByType(Text).map(textOf);

/** True when some Text on the screen says `content` (exact, or contains it when `partial`). */
const saysSomething = (tree, content, partial = false) =>
  allText(tree).some((t) => (partial ? t.includes(content) : t === content));

// `{ deep: false }`: TouchableOpacity forwards `testID` through several of its own layers, so a
// deep search reports one logical button several times (the same reason
// AppNavigator.capture.test.js gives for the FAB).
const byTestId = (tree, testID) => tree.root.findAll((n) => n.props.testID === testID, { deep: false });

const navigation = { goBack: jest.fn() };

const SALMA_PROFILE = {
  id: 'u-salma',
  name: 'Salma Nasser',
  avatarUrl: null,
  location: 'Amman, Jordan',
  birthDate: '1962-03-12T00:00:00.000Z',
  education: [
    {
      id: 'edu-1', institution: 'University of Jordan', degree: 'BA', field: 'English Literature', startYear: 1980, endYear: 1984,
    },
  ],
  employment: [
    { id: 'emp-1', company: 'Al-Ahliyya School', title: 'Teacher', isCurrent: true },
  ],
};

const FRIEND_PROFILE = {
  id: 'u-samir',
  name: 'Samir Nasser',
  avatarUrl: null,
};

beforeEach(() => {
  jest.clearAllMocks();
  useAuth.mockReturnValue({ accessToken: 'test-token' });
  navigation.goBack.mockClear();
});

async function mount(params) {
  const route = { params };
  let tree;
  await act(async () => {
    tree = renderer.create(<PersonProfileScreen route={route} navigation={navigation} />);
  });
  return tree;
}

describe('profile-salma -- every section present (FR-016)', () => {
  let tree;

  beforeEach(async () => {
    getPersonProfile.mockResolvedValue({ status: 'ok', profile: SALMA_PROFILE });
    tree = await mount({ userId: 'u-salma', name: 'Salma', from: 'Family' });
  });

  it('asks for this one person\'s profile', () => {
    expect(getPersonProfile).toHaveBeenCalledWith('test-token', 'u-salma');
  });

  it('shows the name and the "Lives in" line under it', () => {
    expect(saysSomething(tree, 'Salma Nasser')).toBe(true);
    expect(saysSomething(tree, 'Amman, Jordan')).toBe(true);
  });

  it('shows General Information with the formatted Birth Date (civil date, not a local re-parse)', () => {
    expect(saysSomething(tree, 'General Information')).toBe(true);
    expect(saysSomething(tree, 'Birth Date')).toBe(true);
    // Matches the prototype (phone-profile-salma.png) exactly, and is the real `formatBirthday`,
    // not a second, hand-rolled date formatter.
    expect(formatBirthday(SALMA_PROFILE.birthDate)).toBe('12 March 1962');
    expect(saysSomething(tree, '12 March 1962')).toBe(true);
  });

  it('shows Education with the institution, degree and years', () => {
    expect(saysSomething(tree, 'Education')).toBe(true);
    expect(saysSomething(tree, 'University of Jordan')).toBe(true);
    expect(saysSomething(tree, 'BA in English Literature')).toBe(true);
    expect(saysSomething(tree, '1980 - 1984')).toBe(true);
  });

  it('shows Employment with the title and company', () => {
    expect(saysSomething(tree, 'Employment')).toBe(true);
    expect(saysSomething(tree, 'Teacher')).toBe(true);
    expect(saysSomething(tree, 'Al-Ahliyya School')).toBe(true);
  });

  it('← Back reads "Back to Family" and calls goBack (FR-017)', async () => {
    const back = byTestId(tree, 'person-profile-back')[0];
    expect(textOf(back)).toContain('Back to Family');
    await act(async () => back.props.onPress());
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });
});

describe('profile-friend -- name and photo only, no empty headings (FR-018)', () => {
  let tree;

  beforeEach(async () => {
    getPersonProfile.mockResolvedValue({ status: 'ok', profile: FRIEND_PROFILE });
    tree = await mount({ userId: 'u-samir', name: 'Samir', from: 'Friends' });
  });

  it('shows the name, nothing else', () => {
    expect(saysSomething(tree, 'Samir Nasser')).toBe(true);
  });

  it('shows none of the sections the server did not return -- no heading at all', () => {
    expect(saysSomething(tree, 'General Information')).toBe(false);
    expect(saysSomething(tree, 'Birth Date')).toBe(false);
    expect(saysSomething(tree, 'Education')).toBe(false);
    expect(saysSomething(tree, 'Employment')).toBe(false);
    expect(saysSomething(tree, 'Lives in', true)).toBe(false);
  });

  it('← Back reads "Back to Friends" (FR-017)', () => {
    const back = byTestId(tree, 'person-profile-back')[0];
    expect(textOf(back)).toContain('Back to Friends');
  });
});

describe('profile-cannot -- cannotCheck: the notice, Try again, and only ← Back (FR-025)', () => {
  let tree;

  beforeEach(async () => {
    getPersonProfile.mockResolvedValue({ status: 'cannotCheck' });
    tree = await mount({ userId: 'u-salma', name: 'Salma', from: 'Family' });
  });

  it('shows the exact notice text', () => {
    expect(saysSomething(tree, "Can't show Salma's profile right now")).toBe(true);
  });

  it('offers Try again, which asks again', async () => {
    const retry = byTestId(tree, 'person-profile-retry');
    expect(retry).toHaveLength(1);

    getPersonProfile.mockResolvedValue({ status: 'ok', profile: SALMA_PROFILE });
    await act(async () => retry[0].props.onPress());

    expect(getPersonProfile).toHaveBeenCalledTimes(2);
    expect(saysSomething(tree, 'Salma Nasser')).toBe(true);
  });

  it('shows nothing from a profile -- no name, no sections', () => {
    expect(saysSomething(tree, 'Nasser', true)).toBe(false);
    expect(saysSomething(tree, 'General Information')).toBe(false);
  });
});

describe('profile-notFound -- the generic notice, and no Try again (FR-025)', () => {
  it('shows the generic notice and no retry button', async () => {
    getPersonProfile.mockResolvedValue({ status: 'notFound' });
    const tree = await mount({ userId: 'u-salma', name: 'Salma', from: 'Family' });

    expect(saysSomething(tree, "Can't show Salma's profile right now")).toBe(true);
    expect(byTestId(tree, 'person-profile-retry')).toHaveLength(0);
  });
});

// 038-Q2/038-Q3: notAllowed is a settled "not allowed" fact, not a technical one -- it now says
// so, reusing the exact words `menuFor`'s advisory check already shows elsewhere, rather than
// the generic words shared with cannotCheck/notFound.
describe('profile-notAllowed -- the real reason, and no Try again (FR-025, 038-Q2/038-Q3)', () => {
  it('shows "You\'re not connected to Salma" and no retry button', async () => {
    getPersonProfile.mockResolvedValue({ status: 'notAllowed' });
    const tree = await mount({ userId: 'u-salma', name: 'Salma', from: 'Family' });

    expect(saysSomething(tree, "You're not connected to Salma")).toBe(true);
    expect(saysSomething(tree, "Can't show Salma's profile right now")).toBe(false);
    expect(byTestId(tree, 'person-profile-retry')).toHaveLength(0);
  });
});

describe('a section without its field: birth year never appears without the birthday (FR-018)', () => {
  it('shows Education and Employment but no General Information when birthDate is absent', async () => {
    const profile = {
      id: 'u-x',
      name: 'No Birthday Person',
      education: SALMA_PROFILE.education,
      employment: SALMA_PROFILE.employment,
    };
    getPersonProfile.mockResolvedValue({ status: 'ok', profile });
    const tree = await mount({ userId: 'u-x', name: 'No Birthday Person', from: 'Family' });

    expect(saysSomething(tree, 'General Information')).toBe(false);
    expect(saysSomething(tree, 'Birth Date')).toBe(false);
    expect(saysSomething(tree, '1962')).toBe(false);
    expect(saysSomething(tree, 'Education')).toBe(true);
    expect(saysSomething(tree, 'Employment')).toBe(true);
  });
});

describe('SC-006: zero editable controls, zero empty headings, zero private fields', () => {
  const cases = [
    ['profile-salma', { status: 'ok', profile: SALMA_PROFILE }],
    ['profile-friend', { status: 'ok', profile: FRIEND_PROFILE }],
    ['profile-cannot', { status: 'cannotCheck' }],
    ['profile-notAllowed', { status: 'notAllowed' }],
    ['profile-notFound', { status: 'notFound' }],
  ];

  it.each(cases)('%s: no TextInput, no edit/settings/privacy icon, no email/phone/address', async (_label, resolved) => {
    getPersonProfile.mockResolvedValue(resolved);
    const tree = await mount({ userId: 'u-salma', name: 'Salma', from: 'Family' });

    // No edit surface of any kind: no text field, and none of the own-Profile screen's edit
    // icons (pencil, camera, add, settings/gear) -- the Ionicons mock renders the icon's `name`
    // as plain text, so these would show up in `allText` if they were ever added.
    expect(tree.root.findAllByType(TextInput)).toHaveLength(0);
    for (const forbidden of ['pencil', 'camera', 'add-circle-outline', 'settings-outline', 'trash', 'cog']) {
      expect(saysSomething(tree, forbidden, true)).toBe(false);
    }

    // Never email, phone or an address, in any of the five states.
    expect(saysSomething(tree, '@', true)).toBe(false);
    expect(saysSomething(tree, 'Phone')).toBe(false);
    expect(saysSomething(tree, 'Email')).toBe(false);
    expect(saysSomething(tree, 'Address')).toBe(false);
  });

  it('never renders a heading with nothing under it, across every case', async () => {
    for (const [, resolved] of cases) {
      getPersonProfile.mockResolvedValue(resolved);
      // eslint-disable-next-line no-await-in-loop
      const tree = await mount({ userId: 'u-salma', name: 'Salma', from: 'Family' });

      // Every section heading on screen must be accompanied by its own content: checked here by
      // the direct, state-specific assertions above (General Information only with Birth Date,
      // Education/Employment only with entries) rather than re-deriving "has content" generically
      // from the render tree -- so this test is a second, cheap pass confirming the two headings
      // that must be absent for a bare friend profile really are.
      if (resolved.status === 'ok' && resolved.profile === FRIEND_PROFILE) {
        expect(saysSomething(tree, 'Education')).toBe(false);
        expect(saysSomething(tree, 'Employment')).toBe(false);
        expect(saysSomething(tree, 'General Information')).toBe(false);
      }
    }
  });
});

describe('US3-5: PersonProfile never shows ⚙ My privacy (T026, FR-020)', () => {
  // Every state this screen can render -- SC-006's own list -- because the button must be
  // absent in all of them, not merely the happy path. `MyPrivacy` is the button's own route
  // name (ProfileScreen.js's `navigation.navigate('MyPrivacy')`); the own Profile screen is the
  // *only* place that is ever asked for.
  const cases = [
    ['profile-salma', { status: 'ok', profile: SALMA_PROFILE }],
    ['profile-friend', { status: 'ok', profile: FRIEND_PROFILE }],
    ['profile-cannot', { status: 'cannotCheck' }],
    ['profile-notAllowed', { status: 'notAllowed' }],
    ['profile-notFound', { status: 'notFound' }],
  ];

  it.each(cases)('%s: no "My privacy" text anywhere on screen', async (_label, resolved) => {
    getPersonProfile.mockResolvedValue(resolved);
    const tree = await mount({ userId: 'u-salma', name: 'Salma', from: 'Family' });

    expect(saysSomething(tree, 'My privacy', true)).toBe(false);
  });

  it('never calls navigation.navigate with MyPrivacy, in the one state that fully renders', async () => {
    const navSpy = { goBack: jest.fn(), navigate: jest.fn() };
    getPersonProfile.mockResolvedValue({ status: 'ok', profile: SALMA_PROFILE });

    await act(async () => {
      renderer.create(
        <PersonProfileScreen
          route={{ params: { userId: 'u-salma', name: 'Salma', from: 'Family' } }}
          navigation={navSpy}
        />,
      );
    });

    expect(navSpy.navigate).not.toHaveBeenCalled();
    expect(navSpy.navigate).not.toHaveBeenCalledWith('MyPrivacy');
  });
});

describe('loading: the back pill is there from the first frame', () => {
  it('shows ← Back immediately, before the request resolves', async () => {
    let resolveFetch;
    getPersonProfile.mockReturnValue(new Promise((resolve) => { resolveFetch = resolve; }));

    let tree;
    await act(async () => {
      tree = renderer.create(
        <PersonProfileScreen route={{ params: { userId: 'u-salma', name: 'Salma', from: 'Family' } }} navigation={navigation} />,
      );
    });

    expect(byTestId(tree, 'person-profile-back')).toHaveLength(1);

    await act(async () => {
      resolveFetch({ status: 'ok', profile: SALMA_PROFILE });
    });
  });
});
