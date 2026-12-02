/**
 * 030 T032 -- the GeoNames credit at the foot of the phone's Settings screen (FR-025).
 *
 * The town list is CC BY 4.0 and its licence asks for the credit "Place names: GeoNames", on a
 * page a person can reach from the app. The web Settings page carries the same line; this checks
 * the phone's Settings screen renders it, and that it is the last thing on the screen.
 *
 * `SettingsScreen` is mounted with react-test-renderer. Its services, the auth and sync contexts
 * and the Hub settings API are stood in for; none of them is what this test is about.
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

jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///docs/',
  cacheDirectory: 'file:///cache/',
  writeAsStringAsync: jest.fn(async () => undefined),
  deleteAsync: jest.fn(async () => undefined),
}));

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

global.IS_REACT_ACT_ENVIRONMENT = true;

const CREDIT = 'Place names: GeoNames (geonames.org), CC BY 4.0';

const textOf = (node) =>
  [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');

const mount = async () => {
  let tree;
  await act(async () => {
    tree = renderer.create(<SettingsScreen navigation={{ goBack: jest.fn(), navigate: jest.fn() }} />);
  });
  return tree;
};

describe('SettingsScreen: GeoNames credit (FR-025)', () => {
  it('renders the credit line', async () => {
    const tree = await mount();

    const credits = tree.root.findAll((n) => n.type === Text && textOf(n) === CREDIT);
    expect(credits).toHaveLength(1);
  });

  it('is the last text on the screen', async () => {
    const tree = await mount();

    const texts = tree.root.findAllByType(Text);
    expect(textOf(texts[texts.length - 1])).toBe(CREDIT);
  });
});
