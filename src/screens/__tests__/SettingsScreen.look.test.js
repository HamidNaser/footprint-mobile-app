/** 059 T010: Settings has one White / Dark control under APPEARANCE (FR-001, FR-005, FR-009). */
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
      setTheme: jest.fn(async () => {}),
      addListener: jest.fn(() => () => {}),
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
import { LookProvider, useLook } from '../../theme/LookProvider';
import SettingsService from '../../services/SettingsService';

const textOf = (node) =>
  [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');

let seenLook;
const Probe = () => {
  seenLook = useLook().look;
  return null;
};

const option = (tree, title) =>
  tree.root.findAll(
    (n) => n.props.accessibilityRole === 'radio' && n.findAllByType(Text).some((t) => textOf(t) === title),
  )[0];

const render = async (initialLook) => {
  let tree;
  await act(async () => {
    tree = renderer.create(
      <LookProvider initialLook={initialLook}>
        <Probe />
        <SettingsScreen navigation={{ goBack: jest.fn(), navigate: jest.fn() }} />
      </LookProvider>,
    );
  });
  return tree;
};

describe('SettingsScreen: White / Dark control (059 T010)', () => {
  beforeEach(() => SettingsService.setTheme.mockClear());

  it('offers exactly White and Dark under APPEARANCE, White marked by default', async () => {
    const tree = await render(undefined);
    const radios = tree.root.findAll((n) => n.props.accessibilityRole === 'radio' && typeof n.type === 'string');
    expect(radios).toHaveLength(2);
    expect(option(tree, 'White')).toBeDefined();
    expect(option(tree, 'Dark')).toBeDefined();
    expect(option(tree, 'White').props.accessibilityState).toEqual({ selected: true });
    expect(option(tree, 'Dark').props.accessibilityState).toEqual({ selected: false });
    const texts = tree.root.findAllByType(Text).map(textOf);
    expect(texts).not.toContain('System');
    expect(texts).not.toContain('Theme');
  });

  it('pressing Dark repaints at once, moves the mark and saves @footprint/theme as dark', async () => {
    const tree = await render(undefined);
    await act(async () => { option(tree, 'Dark').props.onPress(); });
    expect(seenLook).toBe('dark');
    expect(option(tree, 'Dark').props.accessibilityState).toEqual({ selected: true });
    expect(option(tree, 'White').props.accessibilityState).toEqual({ selected: false });
    expect(SettingsService.setTheme).toHaveBeenCalledWith('dark');
  });

  it('shows Dark marked when the phone is on Dark, and pressing White returns', async () => {
    const tree = await render('dark');
    expect(option(tree, 'Dark').props.accessibilityState).toEqual({ selected: true });
    await act(async () => { option(tree, 'White').props.onPress(); });
    expect(seenLook).toBe('white');
    expect(SettingsService.setTheme).toHaveBeenCalledWith('white');
  });
});
