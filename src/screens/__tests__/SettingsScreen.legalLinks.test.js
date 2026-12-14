/** Feature 042 (T052): Settings opens the web pages /privacy.html and /terms.html. */
jest.mock('../../config/web.config', () => ({
  privacyPolicyUrl: () => 'https://web.test/privacy.html',
  termsUrl: () => 'https://web.test/terms.html',
}));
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
import { Text, Linking } from 'react-native';

import SettingsScreen from '../SettingsScreen';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (node) =>
  [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');

const pressRow = async (tree, title) => {
  const row = tree.root.findAll((n) => n.props.onPress && n.findAllByType(Text).some((t) => textOf(t) === title))[0];
  await act(async () => { row.props.onPress(); });
};

describe('SettingsScreen: legal links (FR-031)', () => {
  let tree;
  beforeEach(async () => {
    jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await act(async () => {
      tree = renderer.create(<SettingsScreen navigation={{ goBack: jest.fn(), navigate: jest.fn() }} />);
    });
  });

  it('opens the privacy page from the configured web address', async () => {
    await pressRow(tree, 'Privacy Policy');
    expect(Linking.openURL).toHaveBeenCalledWith('https://web.test/privacy.html');
  });

  it('opens the terms page from the configured web address', async () => {
    await pressRow(tree, 'Terms of Service');
    expect(Linking.openURL).toHaveBeenCalledWith('https://web.test/terms.html');
  });

  it('opens Blocked people from a row under Storage & Privacy (039 T035)', async () => {
    const navigate = jest.fn();
    let t;
    await act(async () => { t = renderer.create(<SettingsScreen navigation={{ goBack: jest.fn(), navigate }} />); });
    await pressRow(t, 'Blocked people');
    expect(navigate).toHaveBeenCalledWith('BlockedPeople');
  });

  it('opens Faces in your photos (052 T014)', async () => {
    const navigate = jest.fn();
    await act(async () => {
      tree = renderer.create(<SettingsScreen navigation={{ goBack: jest.fn(), navigate }} />);
    });
    await pressRow(tree, 'Faces in your photos');
    expect(navigate).toHaveBeenCalledWith('People');
  });

  it('opens Memories still to write (046, FR-005)', async () => {
    const navigate = jest.fn();
    await act(async () => {
      tree = renderer.create(<SettingsScreen navigation={{ goBack: jest.fn(), navigate }} />);
    });
    await pressRow(tree, 'Memories still to write');
    expect(navigate).toHaveBeenCalledWith('StoryBacklog');
  });
});
