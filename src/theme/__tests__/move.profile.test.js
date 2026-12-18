/**
 * 059 T018: profile, settings, privacy, help and suggestions follow the look.
 *
 * ProfileScreen (and its edit forms), SettingsScreen (and its two pick-one sheets), MyPrivacyScreen,
 * BlockedPeopleScreen, HelpScreen, PlaceSearchField, SuggestionsView, SuggestionCard, MaybeLaterList
 * and SendRequestSheet are drawn inside `<LookProvider initialLook="white">` and `"dark"`. On Dark the
 * whole tree is scanned (`../testing/lookKit`): nothing below 3:1 against what is behind it (a Text with
 * no colour is black, so an unmoved one fails), no White-only surface left, no fill lost against its
 * panel. On White the same nodes still resolve to White palette values; `whiteUnchanged.test.js`
 * separately checks every colour of every file. `SettingsScreen.look.test.js` still covers the
 * White / Dark control itself.
 *
 * A person's avatar (components/Avatar) keeps its own generated light tint with dark initials (hsl);
 * the requests components (WaitingForYou, the add-someone sheets) belong to the next task and are
 * stood in by nothing here.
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
jest.mock('../../config/web.config', () => ({
  privacyPolicyUrl: () => 'https://web.test/privacy.html',
  termsUrl: () => 'https://web.test/terms.html',
  getWebBaseUrl: () => 'https://aqrava.com',
}));
jest.mock('../../config/support', () => ({ SUPPORT_EMAIL: 'help@example.com' }));
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'u-owner',
      visibleId: 'FP-1',
      firstName: 'Lina',
      lastName: 'Haddad',
      nameArabic: 'لينا',
      email: 'lina@example.com',
      bio: 'I like old photographs.',
      birthDate: '1990-05-14',
      createdAt: '2025-01-01T00:00:00Z',
      location: { city: 'Amman', country: 'Jordan' },
      birthPlace: { placeKey: 'geo:JO.16.amman', text: 'Amman, Amman Governorate, Jordan' },
      education: [{ id: 'e1', institution: 'University of Jordan', degree: 'BA', field: 'English', startYear: 2008, endYear: 2012, description: 'Four good years.' }],
      employment: [{ id: 'j1', company: 'Al-Ahliyya School', title: 'Teacher', isCurrent: true, startDate: '2013-09-01', description: 'Taught English.' }],
      addresses: [{ id: 'a1', type: 'home', street: '1 Rainbow St', city: 'Amman', country: 'Jordan', isPrimary: true }],
      ethnicityProfile: {
        components: [{ name: 'Levantine', percentage: 70 }, { name: 'Arabian', percentage: 30 }],
        ancestryResults: [{ heritage: 'Levant', percentage: 70, description: 'Eastern Mediterranean.' }],
      },
      profileVisibility: { livesIn: 'CloseFamily', birthday: 'CloseFamily', education: 'Friends', work: 'Everyone' },
    },
    logout: () => {},
    fetchProfile: async () => undefined,
    updateProfile: async () => undefined,
    accessToken: 'token',
    isLoading: false,
  }),
}));
jest.mock('../../services/ProfileService', () => ({ __esModule: true, default: {} }));
jest.mock('../../services/PrivacyService', () => ({
  getFamilyVisibility: jest.fn(async () => ({ status: 'ok', value: 'CloseFamily' })),
  setFamilyVisibility: jest.fn(),
  setProfileVisibility: jest.fn(),
}));
jest.mock('../../services/RequestsService', () => ({
  getBlocks: jest.fn(async () => ([
    { userId: 'u1', name: 'Karim Haddad', avatarUrl: null, blockedAt: '2026-12-05T10:00:00Z' },
    { userId: 'u2', name: 'Tarek Bitar', avatarUrl: null, blockedAt: '2026-11-30T10:00:00Z' },
  ])),
  unblock: jest.fn(),
  getSummary: jest.fn(async () => ({ waitingCount: 0, newest: [], confirmedNotes: [] })),
  getWaiting: jest.fn(async () => []),
  respondFamily: jest.fn(),
  respondFriend: jest.fn(),
  dismissNote: jest.fn(),
}));
jest.mock('../../services/MemoryQuestionsService', () => ({
  getReceivedMemoryQuestions: jest.fn().mockResolvedValue([]),
  updateMemoryQuestion: jest.fn(),
}));
const mockSuggestions = {
  main: [
    { userId: 'u-yusuf', displayName: 'Yusuf Haddad', avatarUrl: null, kind: 'family', relationship: 'sibling', via: 'Karim',
      reasons: [{ clue: 'familyReasoning', text: null }, { clue: 'familyName', text: 'Same family name' }] },
    { userId: 'u-rami', displayName: 'Rami Saleh', avatarUrl: null, kind: 'friend', relationship: null, via: null,
      reasons: [{ clue: 'school', text: 'Sacred Heart School at the same time (2004-2008)' }, { clue: 'sharedConnections', text: '3 friends in common' }] },
  ],
  later: [
    { userId: 'u-omar', displayName: 'Omar Haddad', avatarUrl: null, kind: 'family', relationship: null, via: null,
      reasons: [{ clue: 'familyName', text: 'Same family name' }] },
  ],
};
jest.mock('../../services/SuggestionsService', () => ({
  getSuggestions: jest.fn(async (token, which) => ({ status: 'ok', suggestions: mockSuggestions[which === 'later' ? 'later' : 'main'] })),
  later: jest.fn(),
  dismiss: jest.fn(),
  accept: jest.fn(),
}));
// The requests components belong to the next task (T017) and still draw their own white.
jest.mock('../../components/requests/WaitingForYou', () => ({ __esModule: true, default: () => null }));
jest.mock('../../components/requests/AddSomeoneSheet', () => ({ __esModule: true, default: () => null, InviteButton: () => null }));
jest.mock('../../components/requests/InviteLinkSheet', () => ({ __esModule: true, default: () => null }));
jest.mock('../../services/PlaceSearchService', () => ({
  ...jest.requireActual('../../services/PlaceSearchService'),
  searchPlaces: jest.fn(async () => ({
    places: [
      { key: 'geo:JO.16.amman', name: 'Amman', region: 'Amman Governorate', country: 'Jordan', countryCode: 'JO' },
      { key: 'geo:US.OH.amman', name: 'Amman', region: 'Ohio', country: 'United States', countryCode: 'US' },
    ],
    unavailable: false,
  })),
}));
jest.mock('../../services/SettingsService', () => {
  const StorageMode = { CLOUD_SYNC: 'cloud_sync', WIFI_ONLY: 'wifi_only', LOCAL_ONLY: 'local_only' };
  return {
    __esModule: true,
    default: {
      setTheme: jest.fn(async () => {}),
      addListener: jest.fn(() => () => {}),
      getStorageMode: jest.fn(async () => 'cloud_sync'),
      getTheme: jest.fn(async () => 'white'),
      areNotificationsEnabled: jest.fn(async () => true),
      isAutoBackupEnabled: jest.fn(async () => true),
      getLastSyncStatus: jest.fn(async () => ''),
    },
    StorageMode,
    Theme: { SYSTEM: 'system', LIGHT: 'light', DARK: 'dark' },
  };
});
jest.mock('../../api', () => ({
  SettingsApi: {
    getLocationSettings: jest.fn(async () => null),
    getSuggestionSettings: jest.fn(async () => null),
  },
  LOCATION_PRECISION_OPTIONS: [
    { label: 'Exact', meters: 10, hint: 'They see the exact place' },
    { label: 'City', meters: 5000, hint: 'They see the city only' },
    { label: 'Private', meters: null, hint: 'They see nothing' },
  ],
}));
jest.mock('../../context', () => ({
  useSync: () => ({ pendingCount: 2, failedCount: 1, isSyncing: false, triggerSync: jest.fn() }),
}));

import React from 'react';
import { Text, TextInput, TouchableOpacity } from 'react-native';
import { act } from 'react-test-renderer';
import { renderLook, unmountAll, faintFills, scan, unreadable, whiteLeft, norm, faintPlaceholders } from '../testing/lookKit';
import { palettes } from '../palettes';

import ProfileScreen from '../../screens/ProfileScreen';
import SettingsScreen from '../../screens/SettingsScreen';
import MyPrivacyScreen from '../../screens/MyPrivacyScreen';
import BlockedPeopleScreen from '../../screens/BlockedPeopleScreen';
import HelpScreen from '../../screens/HelpScreen';
import PlaceSearchField, { SEARCH_DEBOUNCE_MS } from '../../components/profile/PlaceSearchField';
import SuggestionsView from '../../components/suggestions/SuggestionsView';
import SuggestionCard from '../../components/suggestions/SuggestionCard';
import MaybeLaterList from '../../components/suggestions/MaybeLaterList';
import SendRequestSheet from '../../components/suggestions/SendRequestSheet';

global.IS_REACT_ACT_ENVIRONMENT = true;

const noop = () => {};
const nav = { goBack: noop, navigate: noop, canGoBack: () => true, setParams: noop, setOptions: noop };
const textOf = (node) => [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
const pressableWith = (tree, label) => tree.root.findAll((n) => typeof n.props.onPress === 'function'
  && n.findAllByType(Text).some((t) => textOf(t).includes(label)))[0];
const nthAdd = (tree, i) => tree.root.findAll((n) => n.type === TouchableOpacity && typeof n.props.onPress === 'function'
  && n.findAll((x) => x.type === 'Icon' && x.props.name === 'add-circle-outline').length > 0)[i];
const press = async (node) => { await act(async () => { node.props.onPress(); }); await act(async () => { await Promise.resolve(); }); };

const yusuf = mockSuggestions.main[0];
const later = mockSuggestions.later[0];

const CASES = {
  'ProfileScreen': { el: () => <ProfileScreen navigation={nav} route={{ params: {} }} />, settle: 4 },
  'ProfileScreen (edit general)': { el: () => <ProfileScreen navigation={nav} route={{ params: {} }} />, settle: 4, after: async (t) => press(nthAdd(t, 0)) },
  'ProfileScreen (edit bio)': { el: () => <ProfileScreen navigation={nav} route={{ params: {} }} />, settle: 4, after: async (t) => press(nthAdd(t, 1)) },
  'ProfileScreen (add education)': { el: () => <ProfileScreen navigation={nav} route={{ params: {} }} />, settle: 4, after: async (t) => press(nthAdd(t, 2)) },
  'ProfileScreen (add job)': { el: () => <ProfileScreen navigation={nav} route={{ params: {} }} />, settle: 4, after: async (t) => press(nthAdd(t, 3)) },
  'ProfileScreen (add address)': { el: () => <ProfileScreen navigation={nav} route={{ params: {} }} />, settle: 4, after: async (t) => press(nthAdd(t, 4)) },
  'ProfileScreen (ethnicity)': { el: () => <ProfileScreen navigation={nav} route={{ params: {} }} />, settle: 4, after: async (t) => press(nthAdd(t, 5)) },
  SettingsScreen: { el: () => <SettingsScreen navigation={nav} />, settle: 6 },
  'SettingsScreen (storage sheet)': { el: () => <SettingsScreen navigation={nav} />, settle: 6, after: async (t) => press(pressableWith(t, 'Storage Mode')) },
  'SettingsScreen (precision sheet)': { el: () => <SettingsScreen navigation={nav} />, settle: 6, after: async (t) => press(pressableWith(t, 'Friends see')) },
  MyPrivacyScreen: { el: () => <MyPrivacyScreen navigation={nav} />, settle: 6 },
  BlockedPeopleScreen: { el: () => <BlockedPeopleScreen navigation={nav} />, settle: 4 },
  HelpScreen: { el: () => <HelpScreen navigation={nav} />, settle: 2 },
  'PlaceSearchField (typed, results)': {
    el: () => <PlaceSearchField label="Where were you born" value={null} onChange={noop} accessToken="tok" />,
    settle: 2,
    after: async (t) => {
      await act(async () => { t.root.findByType(TextInput).props.onChangeText('Amm'); });
      await act(async () => { await new Promise((r) => setTimeout(r, SEARCH_DEBOUNCE_MS + 60)); });
    },
  },
  'SuggestionsView (main)': { el: () => <SuggestionsView accessToken="token-1" senderName="Lina" onAddDetail={noop} onSeeAll={noop} onAnswerQuestion={noop} />, settle: 8 },
  'SuggestionsView (maybe later)': {
    el: () => <SuggestionsView accessToken="token-1" senderName="Lina" onAddDetail={noop} onSeeAll={noop} onAnswerQuestion={noop} />,
    settle: 8,
    after: async (t) => press(t.root.findByProps({ testID: 'suggestions-tab-later' })),
  },
  SuggestionCard: { el: () => (<><SuggestionCard suggestion={yusuf} onYes={noop} onNotNow={noop} onNo={noop} /><SuggestionCard suggestion={later} onYes={noop} onNo={noop} /></>) },
  MaybeLaterList: { el: () => (<><MaybeLaterList suggestions={[later]} onYes={noop} onNo={noop} /><MaybeLaterList suggestions={[]} onYes={noop} onNo={noop} /></>) },
  'SendRequestSheet (family)': { el: () => <SendRequestSheet visible suggestion={yusuf} onSend={noop} onDismiss={noop} /> },
  'SendRequestSheet (friend)': { el: () => <SendRequestSheet visible suggestion={mockSuggestions.main[1]} onSend={noop} onDismiss={noop} /> },
};

async function draw(name, look) {
  const t = await renderLook(CASES[name].el(), look);
  for (let i = 0; i < (CASES[name].settle || 2); i += 1) await act(async () => { await Promise.resolve(); });
  if (CASES[name].after) await CASES[name].after(t);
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
    // A role plus an alpha (`${p.primary}15`, `iconColor + '20'`) is a role.
    ['#4361ee15', '#4361ee10', '#4361ee80'].forEach((v) => values.add(v));
    Object.values(palettes.white).forEach((v) => { if (/^#[0-9a-f]{6}$/i.test(v)) values.add(`${v.toLowerCase()}20`); });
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

  it('the cases that open a form or sheet really opened it (they draw more than the screen alone)', async () => {
    const base = scan(await draw('ProfileScreen', 'dark'), 'dark').texts.length;
    await unmountAll();
    for (const name of ['ProfileScreen (edit general)', 'ProfileScreen (add education)', 'SettingsScreen (storage sheet)', 'SettingsScreen (precision sheet)', 'SuggestionsView (maybe later)']) {
      const plain = name.startsWith('ProfileScreen') ? base : null;
      const found = scan(await draw(name, 'dark'), 'dark');
      if (plain !== null) expect(found.texts.length).toBeGreaterThan(plain);
      await unmountAll();
    }
    const settings = scan(await draw('SettingsScreen', 'dark'), 'dark').texts.length;
    await unmountAll();
    expect(scan(await draw('SettingsScreen (storage sheet)', 'dark'), 'dark').texts.length).toBeGreaterThan(settings);
  });

  it('Settings: grey page and white sections today, the Dark page and panels on Dark', async () => {
    const white = scan(await draw('SettingsScreen', 'white'), 'white').backgrounds.map(norm);
    expect(white).toContain('#f2f2f7');
    expect(white).toContain('#ffffff');
    await unmountAll();
    const dark = scan(await draw('SettingsScreen', 'dark'), 'dark').backgrounds.map(norm);
    expect(dark).toContain(norm(palettes.dark.background));
    expect(dark).toContain(norm(palettes.dark.surface));
    expect(dark).not.toContain('#f2f2f7');
    expect(dark).not.toContain('#ffffff');
  });

  it('the suggestions sheet: white sheet today, a Dark panel on Dark', async () => {
    expect(scan(await draw('SendRequestSheet (family)', 'white'), 'white').backgrounds.map(norm)).toContain('#ffffff');
    await unmountAll();
    const dark = scan(await draw('SendRequestSheet (family)', 'dark'), 'dark').backgrounds.map(norm);
    expect(dark).toContain(norm(palettes.dark.surface));
    expect(dark).not.toContain('#ffffff');
  });
});
