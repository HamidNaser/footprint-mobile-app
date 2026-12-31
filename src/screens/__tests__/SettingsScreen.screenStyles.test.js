/**
 * 082 T011 (FR-001, SC-001): Settings gains a "Screen styles" row in the APPEARANCE section, after
 * "Journal look", navigating to the new 'ScreenStyles' route: the first of the three actions from
 * Settings (tap "Screen styles", pick, "Use this style"). Mocking follows `SettingsScreen.journalLook.test.js`;
 * no `LookProvider` needed, since `useLook()` outside one defaults to White.
 */
jest.setTimeout(30000);

// 088 T024: the six screen stubs stay empty here, so a screen feature filling one never edits this test.
jest.mock('../../screenStyles/screens/home', () => ({ __esModule: true, default: null }));
jest.mock('../../screenStyles/screens/journal', () => ({ __esModule: true, default: null }));
jest.mock('../../screenStyles/screens/family', () => ({ __esModule: true, default: null }));
jest.mock('../../screenStyles/screens/friends', () => ({ __esModule: true, default: null }));
jest.mock('../../screenStyles/screens/timeline', () => ({ __esModule: true, default: null }));
jest.mock('../../screenStyles/screens/events', () => ({ __esModule: true, default: null }));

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

// Two-step sign-in status: off (unstubbed it reaches the network and warns).
jest.mock('../../api/SecondStepApi', () => ({
  __esModule: true,
  getStatus: async () => ({ enabled: false }),
  default: { getStatus: async () => ({ enabled: false }) },
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';

import SettingsScreen from '../SettingsScreen';
import { registerNewScreenForTests, resetNewScreensForTests } from '../../screenStyles/registry';

const textOf = (node) =>
  [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');

const pressRow = async (tree, title) => {
  const row = tree.root.findAll((n) => n.props.onPress && n.findAllByType(Text).some((t) => textOf(t) === title))[0];
  await act(async () => { row.props.onPress(); });
};

// Every screen starts with no New version, whatever the real stubs hold (SC-003).
let undoReset;
beforeEach(() => { undoReset = resetNewScreensForTests(); });
afterEach(() => { undoReset(); });

describe('SettingsScreen: Screen styles row (082 T011)', () => {
  it('shows "Screen styles" in APPEARANCE, after Journal look and before NOTIFICATIONS', async () => {
    let tree;
    await act(async () => {
      tree = renderer.create(<SettingsScreen navigation={{ goBack: jest.fn(), navigate: jest.fn() }} />);
    });
    const texts = tree.root.findAllByType(Text).map(textOf);
    const appearanceIndex = texts.indexOf('APPEARANCE');
    const journalLookIndex = texts.indexOf('Journal look');
    const screenStylesIndex = texts.indexOf('Screen styles');
    const notificationsIndex = texts.indexOf('NOTIFICATIONS');
    expect(appearanceIndex).toBeGreaterThan(-1);
    expect(journalLookIndex).toBeGreaterThan(appearanceIndex);
    expect(screenStylesIndex).toBeGreaterThan(journalLookIndex);
    expect(notificationsIndex).toBeGreaterThan(screenStylesIndex);
  });

  it('opens the ScreenStyles route on press', async () => {
    const navigate = jest.fn();
    let tree;
    await act(async () => {
      tree = renderer.create(<SettingsScreen navigation={{ goBack: jest.fn(), navigate }} />);
    });
    await pressRow(tree, 'Screen styles');
    expect(navigate).toHaveBeenCalledWith('ScreenStyles');
  });
});

describe('SettingsScreen: Screen styles subtitle (084 T020, FR-004, SC-001)', () => {
  const renderTexts = async () => {
    let tree;
    await act(async () => {
      tree = renderer.create(<SettingsScreen navigation={{ goBack: jest.fn(), navigate: jest.fn() }} />);
    });
    const texts = tree.root.findAllByType(Text).map(textOf);
    act(() => tree.unmount());
    return texts;
  };

  it("keeps today's subtitle while no New screen exists", async () => {
    const texts = await renderTexts();
    expect(texts).toContain('How your Places screen looks');
    expect(texts).not.toContain('How your screens look');
  });

  it('reads "How your screens look" once any New screen exists', async () => {
    const undo = registerNewScreenForTests('events', { Screen: () => null, Preview: () => null });
    try {
      const texts = await renderTexts();
      expect(texts).toContain('How your screens look');
      expect(texts).not.toContain('How your Places screen looks');
    } finally {
      undo();
    }
  });
});
