/**
 * Feature 074 (T059 fix round 1, RED, US3): the Settings screen's Account group gains a
 * "Download my memories" row (`a-p-dl-row.jpg`), after "Two-step sign-in" and before "Log Out".
 *
 * `SettingsScreen.js` does not render this row yet, so this whole file is RED: every test fails
 * because "Download my memories" renders nowhere today. T060 (not this task) adds the row and
 * builds `DownloadMemoriesScreen.js`.
 *
 * ## Split out of `DownloadMemoriesScreen.test.js` (T059 fix round 1)
 *
 * This file exists because `DownloadMemoriesScreen.test.js`'s original version modelled the whole
 * feature -- row and page both -- as one self-contained component mounted with no `navigation`
 * prop, which independent review found contradicts both `tasks.md`'s own T060 line ("...the
 * Settings row and its registration") and every sibling screen this feature has already built
 * (`SecondStepSetupScreen.js`, `SpareCodesScreen.js`, `SecondStepManageScreen.js`: each a real,
 * registered `Stack.Screen` reached from a plain `SettingsRow` in `SettingsScreen.js`, none
 * rendering its own row internally). `DownloadMemoriesScreen.test.js` is rewritten to pin that
 * conventional shape -- a registered screen, taking a `navigation` prop, page content only -- and
 * this file takes over the row's own content/position/navigation coverage, mirroring
 * `SettingsScreen.secondStep.test.js`'s own pattern (same mocking boilerplate, same
 * `pressByText`/row-content/ordering-assertion style) exactly as `SettingsScreen.secondStep.test.js`
 * does for the "Two-step sign-in" row it pins.
 *
 * **Assumption pinned here, for T060 to confirm or adjust:** the row opens a route named
 * `DownloadMemories` -- the same "drop the trailing `Screen`" convention already used for every
 * other Settings row that opens a full screen (`SecondStepSetupScreen.js` -> `navigate('SecondStepSetup')`,
 * `ChangePasswordScreen.js` -> `navigate('ChangePassword')`, `DeleteAccountScreen.js` ->
 * `navigate('DeleteAccount')`), for the file this task's own brief names: `DownloadMemoriesScreen.js`.
 *
 * Unlike the "Two-step sign-in" row (which reads `SecondStepApi.getStatus()` to decide what to
 * show), this row is static -- per `a-p-dl-row.jpg` and `DownloadMemoriesScreen.test.js`'s own
 * header, it is plain text and a press target that never reads anything on its own; only pressing
 * it opens the registered screen, which does the reading. So this file mocks `SecondStepApi` only
 * because `SettingsScreen.js` already needs it for the neighbouring "Two-step sign-in" row (so that
 * row renders at all, for the ordering assertion below) -- it does not mock `DownloadsApi` or
 * `AuthContext`'s `getPasswordState`, since this row never calls either.
 */
jest.setTimeout(30000);

jest.mock('../../config/web.config', () => ({
  privacyPolicyUrl: () => 'https://web.test/privacy.html',
  termsUrl: () => 'https://web.test/terms.html',
}));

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

jest.mock('../../services/SettingsService', () => {
  const StorageMode = { CLOUD_SYNC: 'cloud_sync', WIFI_ONLY: 'wifi_only', LOCAL_ONLY: 'local_only' };
  const Theme = { SYSTEM: 'system', LIGHT: 'light', DARK: 'dark' };
  return {
    __esModule: true,
    default: {
      getStorageMode: jest.fn(async () => 'cloud_sync'),
      getTheme: jest.fn(async () => 'system'),
      areNotificationsEnabled: jest.fn(async () => true),
      isAutoBackupEnabled: jest.fn(async () => true),
      getLastSyncStatus: jest.fn(async () => ''),
    },
    StorageMode,
    Theme,
  };
});

jest.mock('../../api', () => ({
  SettingsApi: {
    getLocationSettings: jest.fn(async () => null),
    getSuggestionSettings: jest.fn(async () => null),
  },
  LOCATION_PRECISION_OPTIONS: [],
}));

jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u-owner', firstName: 'Sami', lastName: 'Haddad' }, logout: jest.fn() }),
}));

jest.mock('../../context', () => ({
  useSync: () => ({ pendingCount: 0, failedCount: 0, isSyncing: false, triggerSync: jest.fn() }),
}));

// `SettingsScreen.js` already reads this for the neighbouring "Two-step sign-in" row (see this
// file's own header) -- mocked the same way `SettingsScreen.secondStep.test.js` (T056) does, so
// that row renders and the ordering assertion below has something real to order against.
const mockGetStatus = jest.fn();
jest.mock('../../api/SecondStepApi', () => ({
  __esModule: true,
  getStatus: (...args) => mockGetStatus(...args),
  default: { getStatus: (...args) => mockGetStatus(...args) },
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';

import SettingsScreen from '../SettingsScreen';

const textOf = (node) =>
  [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');

const allText = (tree) =>
  tree.root.findAllByType(Text).map((t) =>
    [].concat(t.props.children).filter((c) => typeof c === 'string').join('')
  );

// Presses the innermost pressable (an element carrying `onPress`) whose rendered subtree
// contains the given exact text -- works whether the action is the whole row's own `onPress`
// (today's "Change password" convention) or a button nested inside the row.
const pressByText = async (tree, text) => {
  const matches = tree.root.findAll(
    (n) => n.props.onPress && n.findAllByType(Text).some((t) => textOf(t) === text)
  );
  const node = matches[matches.length - 1];
  if (!node) throw new Error(`No pressable found containing text "${text}"`);
  await act(async () => { node.props.onPress(); });
};

const renderScreen = async (navigate = jest.fn()) => {
  let tree;
  await act(async () => {
    tree = renderer.create(<SettingsScreen navigation={{ goBack: jest.fn(), navigate }} />);
  });
  return tree;
};

beforeEach(() => {
  jest.clearAllMocks();
  // Any status with hasPassword: true is enough to make "Two-step sign-in" render, for the
  // ordering assertion -- the row under test here does not depend on this value at all.
  mockGetStatus.mockResolvedValue({ enabled: false, sparesLeft: 0, hasPassword: true });
});

describe('SettingsScreen: "Download my memories" row (074 T059 fix round 1, US3, a-p-dl-row)', () => {
  it('shows "Download my memories" and what it is for', async () => {
    const tree = await renderScreen();

    const texts = allText(tree);
    expect(texts).toContain('Download my memories');
    expect(texts.some((t) => /get a copy of everything you saved/i.test(t))).toBe(true);
  });

  it('sits after "Two-step sign-in" and before "Log Out" in the Account group', async () => {
    const tree = await renderScreen();

    const texts = allText(tree);
    const twoStepIndex = texts.indexOf('Two-step sign-in');
    const downloadIndex = texts.indexOf('Download my memories');
    const logOutIndex = texts.indexOf('Log Out');
    expect(twoStepIndex).toBeGreaterThan(-1);
    expect(downloadIndex).toBeGreaterThan(twoStepIndex);
    expect(downloadIndex).toBeLessThan(logOutIndex);
  });

  it('tapping it opens the download screen (assumed route: DownloadMemories)', async () => {
    const navigate = jest.fn();
    const tree = await renderScreen(navigate);

    await pressByText(tree, 'Download my memories');

    expect(navigate).toHaveBeenCalledWith('DownloadMemories');
  });
});
