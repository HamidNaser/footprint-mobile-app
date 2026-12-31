/**
 * 059 T016 (part 2): family, friends and a person's profile follow the look.
 *
 * FamilyScreen, FriendsScreen, PersonProfileScreen, PersonSheet and ViewingBar are drawn inside
 * `<LookProvider initialLook="white">` and `"dark"`. On Dark the whole tree is scanned
 * (`../testing/lookKit`): nothing below 3:1 against what is behind it, no White-only surface left,
 * no fill lost against its panel. On White the same nodes still resolve to White palette values;
 * `whiteUnchanged.test.js` separately checks every colour of every file.
 *
 * A person's avatar is drawn by `components/Avatar` (not in this task): its initials tint is
 * generated per person (hsl) and is kept, so those hsl colours are allowed on White below.
 */
jest.setTimeout(30000);

jest.mock('@expo/vector-icons', () => {
  const { IconStub } = require('../testing/lookKit');
  return { Ionicons: IconStub, MaterialIcons: IconStub, FontAwesome: IconStub };
});
jest.mock('react-native-safe-area-context', () => {
  const R = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children, ...rest }) => R.createElement(View, rest, children),
    SafeAreaProvider: ({ children }) => children,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));
jest.mock('../../hooks/useFamilyTree', () => ({ useFamilyTree: jest.fn(), clearFamilyTreeCache: jest.fn(() => Promise.resolve()) }));
// The requests components belong to the next task (T017), and still draw their own white.
jest.mock('../../components/requests/RequestsBanner', () => ({ __esModule: true, default: () => null }));
jest.mock('../../components/requests/AddSomeoneSheet', () => ({ __esModule: true, default: () => null, InviteButton: () => null }));
jest.mock('../../components/requests/BlockPersonSheet', () => ({ __esModule: true, default: () => null }));
jest.mock('../../components/requests/ChangeWordSheet', () => ({ __esModule: true, default: () => null }));
jest.mock('../../components/requests/RemoveSheet', () => ({ __esModule: true, default: () => null }));
jest.mock('../../components/requests/InviteLinkSheet', () => ({ __esModule: true, default: () => null }));
jest.mock('../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u-owner', name: 'Sami Haddad', firstName: 'Sami', lastName: 'Haddad', avatarUrl: null }, accessToken: 'tok' }),
}));
jest.mock('../../services/SocialService', () => {
  const actual = jest.requireActual('../../services/SocialService');
  return {
    ...actual,
    getFriends: jest.fn(async () => ([
      { id: 'bare', name: 'Bare Name', avatar: null, location: null, birthday: null, education: null, work: null },
      { id: 'full', name: 'Full Card', avatar: null, location: 'Amman', birthday: 'March 12', education: 'UJ', work: 'NHS' },
    ])),
    getPersonProfile: jest.fn(async () => ({
      id: 'u-salma', name: 'Salma Nasser', avatarUrl: null, location: 'Amman, Jordan', birthDate: '1962-03-12T00:00:00.000Z',
      education: [{ id: 'edu-1', institution: 'University of Jordan', degree: 'BA', field: 'English Literature', startYear: 1980, endYear: 1984 }],
      employment: [{ id: 'emp-1', company: 'Al-Ahliyya School', title: 'Teacher', isCurrent: true }],
    })),
  };
});
jest.mock('../../services/HomeService', () => ({
  getConnections: jest.fn(async () => ({ self: 'u-owner', family: [], friends: [] })),
  getFavourites: jest.fn(async () => []),
  setFavourite: jest.fn(),
  subscribeFavourites: jest.fn(() => () => {}),
}));

import React from 'react';
import { act } from 'react-test-renderer';
import { renderLook, unmountAll, faintFills, scan, unreadable, whiteLeft, norm, faintPlaceholders } from '../testing/lookKit';
import { palettes } from '../palettes';
import { householdColour, householdTint } from '../householdColours';
import { useFamilyTree } from '../../hooks/useFamilyTree';
import { toBranchData, toListData } from '../../services/FamilyService';
import { exampleFamily, adapted } from '../../services/testFixtures/familyFixtures';

import FamilyScreen from '../../screens/FamilyScreen';
import FriendsScreen from '../../screens/FriendsScreen';
import PersonProfileScreen from '../../screens/PersonProfileScreen';
import PersonSheet from '../../components/family/PersonSheet';
import ViewingBar from '../../components/family/ViewingBar';

global.IS_REACT_ACT_ENVIRONMENT = true;

const noop = () => {};
const nav = { goBack: noop, navigate: noop, setOptions: noop, addListener: () => noop };
const tree = () => {
  const fam = adapted(exampleFamily());
  return { branchData: toBranchData(fam), listData: toListData(fam), peopleData: null, isLoading: false, isLive: true, error: null, refresh: noop };
};

const PERSON = { name: 'Salma Haddad', avatar: null, linkedUserId: 'user-1', gender: 'female' };
const ROWS = [
  { kind: 'viewProfile', enabled: true, reason: null },
  { kind: 'showFamily', enabled: false, reason: 'Salma keeps her family private' },
];

const CASES = {
  'FamilyScreen (tree)': { el: () => { useFamilyTree.mockReturnValue(tree()); return <FamilyScreen navigation={nav} />; }, settle: 4 },
  'FamilyScreen (loading)': { el: () => { useFamilyTree.mockReturnValue({ ...tree(), branchData: null, listData: null, isLoading: true }); return <FamilyScreen navigation={nav} />; }, settle: 2 },
  'FamilyScreen (could not load)': { el: () => { useFamilyTree.mockReturnValue({ ...tree(), branchData: null, listData: null, error: 'x' }); return <FamilyScreen navigation={nav} />; }, settle: 2 },
  FriendsScreen: { el: () => <FriendsScreen navigation={nav} />, settle: 6 },
  'PersonProfileScreen (profile)': { el: () => <PersonProfileScreen navigation={nav} route={{ params: { userId: 'u-salma', name: 'Salma', from: 'Family' } }} />, settle: 6 },
  PersonSheet: { el: () => <PersonSheet visible person={PERSON} rows={ROWS} onViewProfile={noop} onShowFamily={noop} onClose={noop} />, settle: 2 },
  ViewingBar: { el: () => <ViewingBar ownerFirstName="Salma" sharedAs="CloseFamily" backLabel="Back" onBack={noop} onHome={noop} /> },
};

async function draw(name, look) {
  const t = await renderLook(CASES[name].el(), look);
  for (let i = 0; i < (CASES[name].settle || 2); i += 1) await act(async () => { await Promise.resolve(); });
  return t;
}

afterEach(unmountAll);

describe.each(Object.keys(CASES))('%s', (name) => {
  const allowed = CASES[name].allowed || [];
  it('on Dark: no fill is lost against the panel it sits on (under 1.15:1)', async () => {
    expect(faintFills(scan(await draw(name, 'dark'), 'dark'), 1.15, ['#000000', ...allowed])).toEqual([]);
  });

  it('on Dark: everything is readable and no White-only surface is left', async () => {
    const found = scan(await draw(name, 'dark'), 'dark');
    expect(unreadable(found)).toEqual([]);
    expect(faintPlaceholders(found)).toEqual([]);
    expect(whiteLeft(found, ['#000000', 'rgba(0,0,0,0.4)', ...allowed])).toEqual([]);
  });

  it('on White: only White palette values, and it draws as much as Dark', async () => {
    const white = scan(await draw(name, 'white'), 'white');
    const dark = scan(await draw(name, 'dark'), 'dark');
    expect(white.texts.length).toBe(dark.texts.length);
    expect(white.icons.length).toBe(dark.icons.length);
    const values = new Set(Object.values(palettes.white).map(norm));
    // A role plus an alpha (`${p.primary}15`) is a role.
    values.add('#4361ee15');
    // 078 FR-008: Family's household colours and tints are worked out from the White primary by
    // householdColour/householdTint (the same six steps, repeating) -- palette values by derivation.
    for (let i = 0; i < 6; i += 1) {
      const colour = householdColour(palettes.white.primary, i, palettes.white.surface);
      values.add(norm(colour));
      values.add(norm(householdTint(colour, palettes.white.surface)));
    }
    const strays = [...white.backgrounds, ...white.texts.map((t) => t.colour), ...white.icons.map((i) => i.colour)]
      .filter(Boolean)
      // A person's avatar tint (hsl, made from their name) is theirs and stays (FR-011).
      .filter((c) => !values.has(norm(c)) && !/^hsl\(/.test(c));
    expect(strays).toEqual([]);
  });
});

describe('what the tests above cannot see', () => {
  it('draws something on every case', async () => {
    const quiet = [];
    for (const name of Object.keys(CASES)) {
      const found = scan(await draw(name, 'dark'), 'dark');
      if (found.texts.length + found.icons.length + found.backgrounds.length === 0) quiet.push(name);
      await unmountAll();
    }
    expect(quiet).toEqual([]);
  });

  it('the profile page: grey page and white sections today, Dark page and panels on Dark', async () => {
    const white = scan(await draw('PersonProfileScreen (profile)', 'white'), 'white').backgrounds.map(norm);
    expect(white).toContain('#f2f2f7');
    expect(white).toContain('#ffffff');
    await unmountAll();
    const dark = scan(await draw('PersonProfileScreen (profile)', 'dark'), 'dark').backgrounds.map(norm);
    expect(dark).toContain(norm(palettes.dark.background));
    expect(dark).toContain(norm(palettes.dark.surface));
    expect(dark).not.toContain('#f2f2f7');
    expect(dark).not.toContain('#ffffff');
  });

  it('the person sheet: white sheet today, a Dark panel on Dark', async () => {
    expect(scan(await draw('PersonSheet', 'white'), 'white').backgrounds.map(norm)).toContain('#ffffff');
    await unmountAll();
    const dark = scan(await draw('PersonSheet', 'dark'), 'dark').backgrounds.map(norm);
    expect(dark).toContain(norm(palettes.dark.surface));
    expect(dark).not.toContain('#ffffff');
  });
});
