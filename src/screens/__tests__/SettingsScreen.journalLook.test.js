/**
 * 073 T012 (FR-009, US3 AS1): Settings gains a "Journal look" row under White and Dark, in the
 * APPEARANCE section, navigating to the new 'JournalLook' route. Mocking follows
 * `SettingsScreen.help.test.js` exactly -- no `LookProvider` needed, since `useLook()` outside one
 * defaults to White.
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

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';

import SettingsScreen from '../SettingsScreen';

const textOf = (node) =>
  [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');

const pressRow = async (tree, title) => {
  const row = tree.root.findAll((n) => n.props.onPress && n.findAllByType(Text).some((t) => textOf(t) === title))[0];
  await act(async () => { row.props.onPress(); });
};

describe('SettingsScreen: Journal look row (073 T012)', () => {
  it('shows "Journal look" under White and Dark, in APPEARANCE', async () => {
    let tree;
    await act(async () => {
      tree = renderer.create(<SettingsScreen navigation={{ goBack: jest.fn(), navigate: jest.fn() }} />);
    });
    const texts = tree.root.findAllByType(Text).map(textOf);
    const whiteIndex = texts.indexOf('White');
    const darkIndex = texts.indexOf('Dark');
    const journalLookIndex = texts.indexOf('Journal look');
    expect(whiteIndex).toBeGreaterThan(-1);
    expect(darkIndex).toBeGreaterThan(whiteIndex);
    expect(journalLookIndex).toBeGreaterThan(darkIndex);
  });

  it('opens the JournalLook route on press', async () => {
    const navigate = jest.fn();
    let tree;
    await act(async () => {
      tree = renderer.create(<SettingsScreen navigation={{ goBack: jest.fn(), navigate }} />);
    });
    await pressRow(tree, 'Journal look');
    expect(navigate).toHaveBeenCalledWith('JournalLook');
  });
});
