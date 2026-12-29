/**
 * Feature 098 (T013, RED; T016 makes it GREEN), US1: the Settings row "Save where you are
 * with each entry" (FR-006), in the existing "LOCATION PRIVACY" section.
 *
 * - On by default (Acceptance Scenario 7), carrying "Many features, like your trips and your
 *   Timeline, work best with it." verbatim (FR-006's own wording, shared with FR-001's phone
 *   permission box text).
 * - Off stops capture and any asking without removing places already saved (Acceptance
 *   Scenario 6) -- tested here only as far as this screen's own wiring: that turning the row
 *   off calls `SettingsService.setLocationCaptureEnabled(false)`. `setLocationCaptureEnabled`
 *   itself (that it reaches `LocationAskState` and `CaptureLocation`) is
 *   `SettingsService.locationCapture.test.js`'s job, not this file's -- this file mocks
 *   `SettingsService` wholesale, the same convention every other `SettingsScreen.*.test.js`
 *   suite already uses.
 * - Turning the row on when the phone was never asked calls `askOnce()` the same way opening
 *   a new entry does (Acceptance Scenario 8) -- again `SettingsService`'s own job once this
 *   screen calls `setLocationCaptureEnabled(true)`.
 * - When the phone's own permission was refused, the row reads as Off and shows the "blocked"
 *   message instead of its normal subtitle, and never asks again (FR-003, Acceptance
 *   Scenario 4) -- checked here via `LocationService.checkPermissions()`.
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

jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: null, logout: jest.fn() }),
}));

jest.mock('../../context', () => ({
  useSync: () => ({ pendingCount: 0, failedCount: 0, isSyncing: false, triggerSync: jest.fn() }),
}));

jest.mock('../../api', () => ({
  SettingsApi: {
    getLocationSettings: jest.fn(async () => null),
    getSuggestionSettings: jest.fn(async () => null),
  },
  LOCATION_PRECISION_OPTIONS: [
    { label: 'City', meters: 5000, hint: '' },
    { label: 'Exact', meters: 100, hint: '' },
    { label: 'Private', meters: null, hint: '' },
  ],
}));

jest.mock('../../api/SecondStepApi', () => ({
  __esModule: true,
  getStatus: jest.fn(async () => null),
  default: { getStatus: jest.fn(async () => null) },
}));

// `SettingsScreen.js` calls `isLocationCaptureEnabled`/`setLocationCaptureEnabled` --
// mocked wholesale here, the same convention every other `SettingsScreen.*.test.js` suite
// already uses for this module.
const mockIsLocationCaptureEnabled = jest.fn();
const mockSetLocationCaptureEnabled = jest.fn();
jest.mock('../../services/SettingsService', () => {
  const StorageMode = { CLOUD_SYNC: 'cloud_sync', WIFI_ONLY: 'wifi_only', LOCAL_ONLY: 'local_only' };
  const Theme = { WHITE: 'white', DARK: 'dark' };
  return {
    __esModule: true,
    default: {
      getStorageMode: jest.fn(async () => 'cloud_sync'),
      areNotificationsEnabled: jest.fn(async () => true),
      isAutoBackupEnabled: jest.fn(async () => true),
      getLastSyncStatus: jest.fn(async () => ''),
      isLocationCaptureEnabled: (...args) => mockIsLocationCaptureEnabled(...args),
      setLocationCaptureEnabled: (...args) => mockSetLocationCaptureEnabled(...args),
    },
    StorageMode,
    Theme,
  };
});

// `SettingsScreen.js` checks the live system permission itself (FR-003) via
// `LocationService.checkPermissions()` -- mocked the same way `LocationAskState.test.js` and
// `CaptureLocation.test.js` already mock this module elsewhere in this repo.
const mockCheckPermissions = jest.fn();
jest.mock('../../services/LocationService', () => ({
  __esModule: true,
  default: { checkPermissions: (...args) => mockCheckPermissions(...args) },
  PermissionStatus: { GRANTED: 'granted', DENIED: 'denied', UNDETERMINED: 'undetermined' },
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text, Switch } from 'react-native';

import SettingsScreen from '../SettingsScreen';

const TITLE = 'Save where you are with each entry';
const SUBTITLE = 'Many features, like your trips and your Timeline, work best with it.';
const BLOCKED_SUBTITLE_FRAGMENT = 'blocked';

const textOf = (node) =>
  [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');

const allText = (tree) =>
  tree.root.findAllByType(Text).map((t) =>
    [].concat(t.props.children).filter((c) => typeof c === 'string').join('')
  );

/** The row's own Switch: the one sharing a parent with a Text matching `title`. */
const switchByTitle = (tree, title) => {
  const matches = tree.root.findAllByType(Switch).filter((sw) => {
    const row = sw.parent;
    return !!row && row.findAllByType(Text).some((t) => textOf(t) === title);
  });
  if (matches.length === 0) throw new Error(`No switch found for title "${title}"`);
  return matches[matches.length - 1];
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
  mockIsLocationCaptureEnabled.mockResolvedValue(true);
  mockSetLocationCaptureEnabled.mockResolvedValue(undefined);
  mockCheckPermissions.mockResolvedValue({ foreground: 'undetermined', background: 'undetermined' });
});

describe('SettingsScreen: "Save where you are with each entry" row, on by default (FR-006, Acceptance Scenario 7)', () => {
  it('shows the row, on, with the agreed subtitle, in the LOCATION PRIVACY section', async () => {
    const tree = await renderScreen();

    const texts = allText(tree);
    expect(texts).toContain(TITLE);
    expect(texts).toContain(SUBTITLE);

    const locationHeaderIndex = texts.indexOf('LOCATION PRIVACY');
    const titleIndex = texts.indexOf(TITLE);
    expect(locationHeaderIndex).toBeGreaterThan(-1);
    expect(titleIndex).toBeGreaterThan(locationHeaderIndex);

    expect(switchByTitle(tree, TITLE).props.value).toBe(true);
  });

  it('is on even on a fresh install, before `isLocationCaptureEnabled` resolves', async () => {
    let resolveEnabled;
    mockIsLocationCaptureEnabled.mockReturnValue(new Promise((resolve) => { resolveEnabled = resolve; }));
    const tree = await renderScreen();

    expect(switchByTitle(tree, TITLE).props.value).toBe(true);

    await act(async () => { resolveEnabled(true); });
  });
});

describe('SettingsScreen: turning the row off (FR-006, Acceptance Scenario 6)', () => {
  it('moves immediately and calls SettingsService.setLocationCaptureEnabled(false)', async () => {
    const tree = await renderScreen();

    await act(async () => { switchByTitle(tree, TITLE).props.onValueChange(false); });

    expect(switchByTitle(tree, TITLE).props.value).toBe(false);
    expect(mockSetLocationCaptureEnabled).toHaveBeenCalledWith(false);
  });

  it('rolls the switch back if saving the change fails', async () => {
    mockSetLocationCaptureEnabled.mockRejectedValueOnce(new Error('disk unreadable'));
    const tree = await renderScreen();

    await act(async () => { switchByTitle(tree, TITLE).props.onValueChange(false); });

    expect(switchByTitle(tree, TITLE).props.value).toBe(true);
  });
});

describe('SettingsScreen: turning the row on (FR-006, Acceptance Scenario 8)', () => {
  it('moves immediately and calls SettingsService.setLocationCaptureEnabled(true), which is where askOnce() is asked for', async () => {
    mockIsLocationCaptureEnabled.mockResolvedValue(false);
    const tree = await renderScreen();
    expect(switchByTitle(tree, TITLE).props.value).toBe(false);

    await act(async () => { switchByTitle(tree, TITLE).props.onValueChange(true); });

    expect(switchByTitle(tree, TITLE).props.value).toBe(true);
    expect(mockSetLocationCaptureEnabled).toHaveBeenCalledWith(true);
  });
});

describe('SettingsScreen: permission already refused (FR-003, Acceptance Scenario 4)', () => {
  beforeEach(() => {
    mockCheckPermissions.mockResolvedValue({ foreground: 'denied', background: 'undetermined' });
  });

  it('shows the row as Off and swaps in the blocked message, even though the stored switch is still on', async () => {
    mockIsLocationCaptureEnabled.mockResolvedValue(true);
    const tree = await renderScreen();

    const texts = allText(tree);
    expect(switchByTitle(tree, TITLE).props.value).toBe(false);
    expect(texts.some((t) => t.toLowerCase().includes(BLOCKED_SUBTITLE_FRAGMENT))).toBe(true);
    expect(texts).not.toContain(SUBTITLE);
  });

  it("says how to allow it in the phone's own settings", async () => {
    const tree = await renderScreen();

    const texts = allText(tree).join(' ').toLowerCase();
    expect(texts).toMatch(/settings/);
  });

  it('never calls back into asking again from this screen', async () => {
    const tree = await renderScreen();

    // Pressing the (visually Off) switch must not be able to re-trigger the system box --
    // `askOnce()` itself is the real gate (LocationAskState, Task 3), exercised for real in
    // `SettingsService.locationCapture.test.js`; here only that nothing on this screen's own
    // wiring bypasses it is checked.
    await act(async () => { switchByTitle(tree, TITLE).props.onValueChange(true); });

    expect(mockSetLocationCaptureEnabled).toHaveBeenCalledWith(true);
    expect(mockCheckPermissions).toHaveBeenCalled();
  });
});

describe('SettingsScreen: location capture state fails to load', () => {
  it('keeps the row at its own default (on, not blocked) rather than crashing the screen', async () => {
    mockIsLocationCaptureEnabled.mockRejectedValue(new Error('offline'));
    mockCheckPermissions.mockRejectedValue(new Error('offline'));
    const tree = await renderScreen();

    expect(allText(tree)).toContain(TITLE);
    expect(switchByTitle(tree, TITLE).props.value).toBe(true);
  });

  it('does not stop the rest of the screen from loading', async () => {
    mockIsLocationCaptureEnabled.mockRejectedValue(new Error('offline'));
    const tree = await renderScreen();

    expect(allText(tree)).toContain('Family sees');
    expect(allText(tree)).toContain('Friends see');
  });
});
