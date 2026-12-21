/** Feature 071 (T011): Settings gains a Sharing section with one row, Groups. */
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
  useAuth: () => ({ user: { id: 'u-owner', firstName: 'Mira', lastName: 'Haddad' }, logout: jest.fn() }),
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

const allTexts = (tree) => tree.root.findAllByType(Text).map(textOf);

describe('SettingsScreen: Sharing section (071 T011)', () => {
  let navigate;
  let tree;
  beforeEach(async () => {
    navigate = jest.fn();
    await act(async () => {
      tree = renderer.create(<SettingsScreen navigation={{ goBack: jest.fn(), navigate }} />);
    });
  });

  it('shows a SHARING header between PHOTOGRAPHS and STORAGE & PRIVACY', () => {
    const texts = allTexts(tree);
    const at = (t) => texts.indexOf(t);
    expect(at('SHARING')).toBeGreaterThan(at('PHOTOGRAPHS'));
    expect(at('SHARING')).toBeLessThan(at('STORAGE & PRIVACY'));
  });

  it('has one Groups row that opens the Groups route', async () => {
    const rows = tree.root.findAll(
      (n) => n.props.onPress && n.findAllByType(Text).some((t) => textOf(t) === 'Groups'),
    );
    expect(rows.length).toBeGreaterThan(0);
    await act(async () => { rows[0].props.onPress(); });
    expect(navigate).toHaveBeenCalledWith('Groups');
  });

  it('has no list of memories and who sees them', () => {
    const joined = allTexts(tree).join(' | ');
    expect(joined).not.toMatch(/who sees/i);
  });
});
