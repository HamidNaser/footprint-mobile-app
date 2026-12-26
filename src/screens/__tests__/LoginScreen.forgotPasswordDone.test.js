/**
 * 074 T055a fix round 2 (review finding: the deletion-cancelled notice could be dismissed
 * unseen by the Modal's own dismissal). Round 1 tried to fix this from inside
 * `ForgotPasswordModal.js` itself (gating `close()` on the alert's own button `onPress`), which
 * did not touch the actual cause: `LoginScreen.js` -- the component the modal is mounted inside
 * -- is unmounted by `AppNavigator`'s own `isAuthenticated` swap the moment a reset's
 * `saveAuth`/`loginSecondStep` call stores a session, taking this component's RN `<Modal>` (and
 * anything presented on top of it, including an `Alert.alert`) down with it on iOS, regardless
 * of the modal's own lifecycle.
 *
 * The round 2 fix moves the notice out of the modal entirely: `ForgotPasswordModal.js` now hands
 * the full result/session up through `onDone` instead of raising `Alert.alert` itself, and
 * `LoginScreen.js` raises it through its own existing `notifyIfDeletionCancelled` -- the exact
 * function its direct password/Google/Facebook sign-in paths already use (pinned by
 * `LoginScreen.deletion.test.js`/`LoginScreen.googleAndroid.test.js`), not a second, divergent
 * copy of it.
 *
 * This file pins that wiring at the `LoginScreen.js` end: `ForgotPasswordModal` is mocked here
 * (as every other `LoginScreen` test file already mocks it) so this suite can capture the real
 * `onDone` prop `LoginScreen.js` actually passes down, and call it directly -- proving the
 * deletion-cancelled fact, once reported, reaches the same alert-raising code path a direct
 * sign-in already relies on. `ForgotPasswordModal.test.js`'s own suite pins the other half: that
 * the modal calls `close()` then `onDone(result)` synchronously, in that order, with nothing
 * awaited in between.
 */
jest.mock('react-native-safe-area-context', () => {
  const R = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => R.createElement(View, rest, children) };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-auth-session/providers/google', () => ({ useAuthRequest: jest.fn() }));
jest.mock('expo-auth-session/providers/facebook', () => ({ useAuthRequest: () => [null, null, jest.fn()] }));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: jest.fn() }));
jest.mock('../../config/oauth.config', () => ({
  googleAuthConfig: {}, isGoogleOAuthConfigured: () => true, GOOGLE_SCOPES: [],
}));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));

// Captures the real props LoginScreen.js passes to ForgotPasswordModal, instead of discarding
// them the way the other LoginScreen test files' `() => null` stub does -- this suite's whole
// point is to drive `onDone` exactly as the real modal would.
let capturedProps = null;
jest.mock('../../components/auth/ForgotPasswordModal', () => (props) => {
  capturedProps = props;
  return null;
});

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Alert } from 'react-native';
import * as Google from 'expo-auth-session/providers/google';
import LoginScreen from '../LoginScreen';
import { useAuth } from '../../context/AuthContext';

const CANCELLED = 'Your account deletion was cancelled';

async function setup() {
  useAuth.mockReturnValue({ login: jest.fn(), register: jest.fn() });
  Google.useAuthRequest.mockReturnValue([{}, null, jest.fn()]);
  await act(async () => { renderer.create(<LoginScreen />); });
}

beforeEach(() => {
  jest.clearAllMocks();
  capturedProps = null;
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('LoginScreen wires ForgotPasswordModal\'s onDone into its own notifyIfDeletionCancelled', () => {
  it('passes a real onDone function down to ForgotPasswordModal', async () => {
    await setup();
    expect(typeof capturedProps.onDone).toBe('function');
  });

  it('raises the exact same deletion-cancelled notice a direct sign-in raises, once the modal reports it via onDone', async () => {
    await setup();

    // Simulates what the real ForgotPasswordModal does on a two-step-off reset that cancelled a
    // pending deletion: calls its own close() (fires onClose, not exercised by this stub) then
    // onDone(result) with resetPasswordWithCode's full response.
    await act(async () => {
      capturedProps.onDone({
        user: { id: 'u1' }, accessToken: 'at', refreshToken: 'rt', deletionCancelled: true,
      });
    });

    // Same call shape LoginScreen.deletion.test.js/LoginScreen.googleAndroid.test.js already pin
    // for the direct sign-in paths -- including the round 2 { cancelable: false } addition --
    // proving this is the one shared notifyIfDeletionCancelled/showAlert, not a parallel copy.
    expect(Alert.alert).toHaveBeenCalledWith(
      CANCELLED, expect.stringMatching(/back as it was/i), undefined, { cancelable: false },
    );
  });

  it('raises nothing when the reported result carries no deletionCancelled', async () => {
    await setup();

    await act(async () => {
      capturedProps.onDone({ user: { id: 'u1' }, accessToken: 'at', refreshToken: 'rt' });
    });

    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('raises nothing for a two-step-on reset\'s challenge session either, unless that session itself carries deletionCancelled', async () => {
    await setup();

    // loginSecondStep's own raw response (what handleChallengeSuccess in ForgotPasswordModal.js
    // now hands up via the same onDone) -- a session with no deletionCancelled field at all.
    await act(async () => {
      capturedProps.onDone({ user: { id: 'u1' }, accessToken: 'second-step-at' });
    });

    expect(Alert.alert).not.toHaveBeenCalled();
  });
});
