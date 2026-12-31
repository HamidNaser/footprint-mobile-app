/**
 * Feature 074 (T056, RED, US1): the Settings screen's Account group gains a "Two-step sign-in"
 * row, right after "Change password" (`a-p-2fa-row.jpg` / `a-p-2fa-on.jpg`).
 *
 * - Off: "Two-step sign-in" / "Off" with a "Turn on" action on the right.
 * - On: "Two-step sign-in" / "On" (no action on that row itself), followed by two separate rows,
 *   "Make new spare codes" and "Turn off" (their own turn-off/new-codes flow is T056a/T058's
 *   `SecondStepManageScreen.js`, not this task -- here only that tapping them opens the right
 *   place is tested).
 * - Hidden entirely for an account with no password (spec.md's edge case, contracts/api.md's
 *   `hasPassword` on `GET second-step`).
 *
 * `SettingsScreen.js` does not read the account's two-step state yet, so this whole file is RED:
 * every test fails because "Two-step sign-in" (and friends) render nowhere today. T056a/T058
 * (not this task) wire the real rows and build `SecondStepSetupScreen.js`/`SecondStepManageScreen.js`.
 *
 * **Assumptions pinned here, for T058 to confirm or adjust:**
 * - `SettingsScreen.js` learns the state via `SecondStepApi.getStatus()` (074 T053,
 *   `src/api/SecondStepApi.js`) -- the same `{ enabled, sparesLeft, hasPassword }` shape the web
 *   equivalent's `GET second-step` uses (`foot-print-web/src/components/Security/SecondStepBlock.test.jsx`,
 *   074 T036), and the same self-loading convention this screen already uses for
 *   `SettingsApi.getLocationSettings()`/`getSuggestionSettings()`. Mocked for both the named and
 *   the default-export shape below, since there's no existing call site in this screen to confirm
 *   which one a future implementation will pick.
 * - "Turn on" opens a route named `SecondStepSetup` (built as `SecondStepSetupScreen.js` per
 *   plan.md) -- the same "drop the trailing `Screen`" convention already used for every other
 *   Settings row (`ChangePasswordScreen.js` -> `navigate('ChangePassword')`, `DeleteAccountScreen.js`
 *   -> `navigate('DeleteAccount')`).
 * - "Make new spare codes" and "Turn off" both open a route named `SecondStepManage` (same
 *   convention, for `SecondStepManageScreen.js`, which tasks.md's T056a says handles both), each
 *   passing a param to say which of the two the person asked for: `{ action: 'newSpareCodes' }`
 *   and `{ action: 'turnOff' }`. If T058 instead gives these two rows their own separate routes,
 *   or a different param shape, this file's navigation assertions (only those three) need
 *   updating alongside it -- the shown/hidden assertions do not depend on this choice.
 *
 * `pressByText` below presses the innermost pressable containing the given text, so these tests
 * pass unchanged whether a future row makes the *whole* row pressable (like "Change password"
 * today) or nests the action in its own button inside the row (closer to the prototype's drawn
 * "Turn on" button).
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

// 074 T053's SecondStepApi (GET second-step) -- see the file header for why this is the assumed
// source of the account's two-step state. Mocked for both the named and default-export shape.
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

/**
 * Whole-branch review fix (Important 4): a `navigation` stand-in that records its `focus`
 * listeners so a test can fire one, the way React Navigation does on return-to-screen. Kept
 * beside `renderScreen` rather than folded into it -- every test above deliberately mounts with
 * a navigation object carrying no `addListener` at all, which is itself worth keeping: the
 * screen must not require one (eight `SettingsScreen.*.test.js` suites mount it with a bare
 * `{ goBack, navigate }`).
 */
const renderScreenWithFocus = async (navigate = jest.fn()) => {
  const focusHandlers = [];
  const navigation = {
    goBack: jest.fn(),
    navigate,
    addListener: jest.fn((event, handler) => {
      if (event === 'focus') focusHandlers.push(handler);
      return jest.fn();
    }),
  };
  let tree;
  await act(async () => {
    tree = renderer.create(<SettingsScreen navigation={navigation} />);
  });
  const fireFocus = async () => {
    await act(async () => { await Promise.all(focusHandlers.map((h) => h())); });
  };
  return { tree, navigation, fireFocus };
};

const OFF_STATE = { enabled: false, sparesLeft: 0, hasPassword: true };
const ON_STATE = { enabled: true, sparesLeft: 6, hasPassword: true };
const NO_PASSWORD_OFF = { enabled: false, sparesLeft: 0, hasPassword: false };
const NO_PASSWORD_ON = { enabled: true, sparesLeft: 3, hasPassword: false };

beforeEach(() => {
  jest.clearAllMocks();
  mockGetStatus.mockResolvedValue(OFF_STATE);
});

describe('SettingsScreen: Two-step sign-in row, off (074 T056, US1, a-p-2fa-row)', () => {
  it('shows "Two-step sign-in", "Off" and a "Turn on" action in the Account group', async () => {
    mockGetStatus.mockResolvedValue(OFF_STATE);
    const tree = await renderScreen();

    const texts = allText(tree);
    expect(texts).toContain('Two-step sign-in');
    expect(texts).toContain('Off');
    expect(texts).toContain('Turn on');
  });

  it('does not show "Make new spare codes" or "Turn off" while off', async () => {
    mockGetStatus.mockResolvedValue(OFF_STATE);
    const tree = await renderScreen();

    const texts = allText(tree);
    expect(texts).not.toContain('Make new spare codes');
    expect(texts).not.toContain('Turn off');
  });

  it('sits after "Change password" and before "Log Out" in the Account group', async () => {
    mockGetStatus.mockResolvedValue(OFF_STATE);
    const tree = await renderScreen();

    const texts = allText(tree);
    const changePasswordIndex = texts.indexOf('Change password');
    const twoStepIndex = texts.indexOf('Two-step sign-in');
    const logOutIndex = texts.indexOf('Log Out');
    expect(changePasswordIndex).toBeGreaterThan(-1);
    expect(twoStepIndex).toBeGreaterThan(changePasswordIndex);
    expect(twoStepIndex).toBeLessThan(logOutIndex);
  });

  it('"Turn on" opens the two-step setup flow (assumed route: SecondStepSetup)', async () => {
    mockGetStatus.mockResolvedValue(OFF_STATE);
    const navigate = jest.fn();
    const tree = await renderScreen(navigate);

    await pressByText(tree, 'Turn on');

    expect(navigate).toHaveBeenCalledWith('SecondStepSetup');
  });
});

describe('SettingsScreen: Two-step sign-in row, on (074 T056, US1, a-p-2fa-on)', () => {
  it('shows "Two-step sign-in" and "On", with no "Turn on" action on that row', async () => {
    mockGetStatus.mockResolvedValue(ON_STATE);
    const tree = await renderScreen();

    const texts = allText(tree);
    expect(texts).toContain('Two-step sign-in');
    // Whole-branch review fix (Important 3): the row's own second line now carries the
    // spare-codes-left count as well (see its own describe block below), so this is the
    // subtitle's full text rather than the bare 'On' it was before.
    expect(texts).toContain('On. 6 spare codes left.');
    expect(texts).not.toContain('Turn on');
  });

  it('shows separate "Make new spare codes" and "Turn off" rows (see T056a)', async () => {
    mockGetStatus.mockResolvedValue(ON_STATE);
    const tree = await renderScreen();

    const texts = allText(tree);
    expect(texts).toContain('Make new spare codes');
    expect(texts).toContain('Turn off');
  });

  it('"Make new spare codes" and "Turn off" each navigate to the manage screen (assumed route: SecondStepManage) -- only that this opens the right place is tested; the flow itself is T056a\'s', async () => {
    const navigate = jest.fn();
    mockGetStatus.mockResolvedValue(ON_STATE);
    const tree = await renderScreen(navigate);

    await pressByText(tree, 'Make new spare codes');
    expect(navigate).toHaveBeenCalledWith('SecondStepManage', { action: 'newSpareCodes' });

    navigate.mockClear();
    await pressByText(tree, 'Turn off');
    expect(navigate).toHaveBeenCalledWith('SecondStepManage', { action: 'turnOff' });
  });

  it('sits after "Change password" and before "Log Out" in the Account group', async () => {
    mockGetStatus.mockResolvedValue(ON_STATE);
    const tree = await renderScreen();

    const texts = allText(tree);
    const changePasswordIndex = texts.indexOf('Change password');
    const twoStepIndex = texts.indexOf('Two-step sign-in');
    const logOutIndex = texts.indexOf('Log Out');
    expect(changePasswordIndex).toBeGreaterThan(-1);
    expect(twoStepIndex).toBeGreaterThan(changePasswordIndex);
    expect(twoStepIndex).toBeLessThan(logOutIndex);
  });
});

describe('SettingsScreen: no two-step rows for an account with no password (hasPassword: false)', () => {
  it('shows none of the two-step text when off and passwordless', async () => {
    mockGetStatus.mockResolvedValue(NO_PASSWORD_OFF);
    const tree = await renderScreen();

    const texts = allText(tree);
    expect(texts).not.toContain('Two-step sign-in');
    expect(texts).not.toContain('Turn on');
  });

  it('stays hidden even if two-step was somehow left enabled on a now-passwordless account', async () => {
    // Defensive: hasPassword false must win regardless of enabled, since a passwordless account
    // has nothing left to protect with a second factor.
    mockGetStatus.mockResolvedValue(NO_PASSWORD_ON);
    const tree = await renderScreen();

    const texts = allText(tree);
    expect(texts).not.toContain('Two-step sign-in');
    expect(texts).not.toContain('Make new spare codes');
    expect(texts).not.toContain('Turn off');
  });
});

// ---------------------------------------------------------------------------
// Whole-branch review fix (Important 3): FR-004's "how many spare codes are left" never reached
// the phone at all. `SecondStepApi.getStatus()` returns `sparesLeft`, `SettingsScreen` stored it
// in `secondStepStatus`, and nothing rendered it -- `git grep sparesLeft -- src` found only tests
// and JSDoc. The web equivalent does show it (`SecondStepBlock.jsx`'s own
// `spareCodesLeftLabel`, "N spare code(s) left"), and that exact content is matched here, carried
// on the "On" row's own second line the way the web carries it in that row's hint.
// ---------------------------------------------------------------------------

describe('SettingsScreen: the "On" row says how many spare codes are left (review fix, FR-004)', () => {
  it('shows the count on the "On" row', async () => {
    mockGetStatus.mockResolvedValue(ON_STATE);
    const tree = await renderScreen();

    expect(allText(tree)).toContain('On. 6 spare codes left.');
  });

  it('says "1 spare code left", singular, when only one is left -- the web\'s own wording', async () => {
    mockGetStatus.mockResolvedValue({ enabled: true, sparesLeft: 1, hasPassword: true });
    const tree = await renderScreen();

    expect(allText(tree)).toContain('On. 1 spare code left.');
  });

  it('says "0 spare codes left" rather than dropping the line when they are all used up', async () => {
    mockGetStatus.mockResolvedValue({ enabled: true, sparesLeft: 0, hasPassword: true });
    const tree = await renderScreen();

    expect(allText(tree)).toContain('On. 0 spare codes left.');
  });

  it('falls back to a bare "On" when the server sent no sparesLeft at all, never "undefined spare codes left"', async () => {
    mockGetStatus.mockResolvedValue({ enabled: true, hasPassword: true });
    const tree = await renderScreen();

    const texts = allText(tree);
    expect(texts).toContain('On');
    expect(texts.join(' ')).not.toMatch(/undefined|NaN|null/);
  });

  it('shows no count on the "Off" row -- there are no spare codes to have left', async () => {
    mockGetStatus.mockResolvedValue(OFF_STATE);
    const tree = await renderScreen();

    const texts = allText(tree);
    expect(texts).toContain('Off');
    expect(texts.join(' ')).not.toContain('spare code');
  });
});

// ---------------------------------------------------------------------------
// Whole-branch review fix (Important 4, reproduced live): the row went stale after turning
// two-step on or off. `useEffect(() => { loadSettings(); }, [])` reads once per mount, and
// Settings is not remounted when a pushed screen on top of it is popped -- so after
// `SecondStepManageScreen` turned two-step off and popped back, the row still said "On" until
// the app was restarted. The second-step status is now re-read on every `focus`, the same
// `navigation.addListener('focus', ...)` pattern `EventDetailScreen.js` and `EventsScreen.js`
// already use in this repo; only `getStatus()` is re-read, not the whole of `loadSettings`,
// since nothing else on the screen is changed from another screen.
// ---------------------------------------------------------------------------

describe('SettingsScreen: the two-step row re-reads on focus, not only on mount (review fix)', () => {
  it('subscribes to the navigator\'s focus event', async () => {
    const { navigation } = await renderScreenWithFocus();

    expect(navigation.addListener).toHaveBeenCalledWith('focus', expect.any(Function));
  });

  it('shows "Off" after turning two-step off and coming back, without being remounted', async () => {
    mockGetStatus.mockResolvedValue(ON_STATE);
    const { tree, fireFocus } = await renderScreenWithFocus();
    expect(allText(tree)).toContain('On. 6 spare codes left.');

    // What `SecondStepManageScreen`'s "Turn off" leaves behind, then the pop back to Settings.
    mockGetStatus.mockResolvedValue(OFF_STATE);
    await fireFocus();

    const texts = allText(tree);
    expect(texts).toContain('Off');
    expect(texts).toContain('Turn on');
    expect(texts).not.toContain('On. 6 spare codes left.');
    expect(texts).not.toContain('Make new spare codes');
  });

  it('shows "On" after turning two-step on and coming back', async () => {
    mockGetStatus.mockResolvedValue(OFF_STATE);
    const { tree, fireFocus } = await renderScreenWithFocus();
    expect(allText(tree)).toContain('Off');

    mockGetStatus.mockResolvedValue(ON_STATE);
    await fireFocus();

    const texts = allText(tree);
    expect(texts).toContain('On. 6 spare codes left.');
    expect(texts).toContain('Make new spare codes');
    expect(texts).not.toContain('Turn on');
  });

  it('picks up a lower spare-codes count after new codes are made', async () => {
    mockGetStatus.mockResolvedValue(ON_STATE);
    const { tree, fireFocus } = await renderScreenWithFocus();

    mockGetStatus.mockResolvedValue({ enabled: true, sparesLeft: 10, hasPassword: true });
    await fireFocus();

    expect(allText(tree)).toContain('On. 10 spare codes left.');
  });

  it('re-reads only the two-step status on focus, never the whole settings load', async () => {
    const SettingsService = require('../../services/SettingsService').default;
    const { SettingsApi } = require('../../api');
    const { fireFocus } = await renderScreenWithFocus();

    expect(mockGetStatus).toHaveBeenCalledTimes(1);
    SettingsService.getStorageMode.mockClear();
    SettingsApi.getLocationSettings.mockClear();
    SettingsApi.getSuggestionSettings.mockClear();

    await fireFocus();

    expect(mockGetStatus).toHaveBeenCalledTimes(2);
    expect(SettingsService.getStorageMode).not.toHaveBeenCalled();
    expect(SettingsApi.getLocationSettings).not.toHaveBeenCalled();
    expect(SettingsApi.getSuggestionSettings).not.toHaveBeenCalled();
  });

  it('keeps whatever it last knew when a focus re-read fails, rather than hiding the row', async () => {
    mockGetStatus.mockResolvedValue(ON_STATE);
    const { tree, fireFocus } = await renderScreenWithFocus();
    expect(allText(tree)).toContain('On. 6 spare codes left.');

    mockGetStatus.mockRejectedValue(new Error('offline'));
    await fireFocus();

    expect(allText(tree)).toContain('On. 6 spare codes left.');
  });

  it('mounts without an addListener at all, the way every other SettingsScreen suite does', async () => {
    mockGetStatus.mockResolvedValue(ON_STATE);
    const tree = await renderScreen();

    expect(allText(tree)).toContain('Two-step sign-in');
  });
});
