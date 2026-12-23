/**
 * 074 T055a (US2, FR-019, owner decision 074-Q1 option A). Pins `ForgotPasswordModal.js`'s
 * wiring of its own reset-password call into the same challenge/token flow `LoginScreen.js`
 * already uses for login (T055): a reset with two-step off signs the person in automatically
 * -- storing the session via `AuthContext.resetPasswordWithCode`'s own `saveAuth` call -- instead
 * of sending them back to the ordinary sign-in form to type their new password by hand; a reset
 * with two-step on shows `SecondStepSignInScreen` for the code step first, then signs in the
 * same way.
 *
 * Mirrors the web's final, fixed `ForgotPasswordModal.jsx` (T035a) wherever the two platforms'
 * architecture agrees:
 *  - `useAuth()` is mocked wholesale (`jest.fn()`), the same convention `LoginScreen.secondStep
 *    .test.js` already uses for this exact mechanism, rather than exercising `AuthContext`'s own
 *    internals (which have their own coverage in `AuthContext.secondStep.test.js`).
 *  - `SecondStepSignInScreen` is rendered for real, unmocked -- the point of this suite is the
 *    wiring between the two, not either's own internals (`SecondStepSignInScreen.test.js`'s job).
 *  - `react-native-safe-area-context` and `@expo/vector-icons` are mocked the same way
 *    `LoginScreen.secondStep.test.js` mocks them, for the same reason: `SecondStepSignInScreen`
 *    reaches the first, this modal's own close button reaches the second.
 *
 * Three real bugs were found and fixed on the web's review of this same task, and are pinned
 * here too (see the describe blocks below): the deletion-cancelled notice, the dead-end "back"
 * from the code step, and a stale error left behind after an abandoned reset. The phone has no
 * global/shared error state the way the web's `AuthContext.error` is (every screen/modal here
 * keeps its own local `error` state, cleared by `close()` already, before this task) -- so the
 * stale-error lesson is pinned here as "closing after a failure never leaves anything behind",
 * the shape that bug actually takes on this platform, rather than a literal port of the web's
 * `clearError()` call, which has no phone equivalent to call.
 */
jest.mock('react-native-safe-area-context', () => {
  const R = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => R.createElement(View, rest, children) };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../../../context/AuthContext', () => ({ useAuth: jest.fn() }));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Alert, Platform } from 'react-native';
import ForgotPasswordModal from '../ForgotPasswordModal';
import { useAuth } from '../../../context/AuthContext';

const leaves = (n) => (n == null ? [] : typeof n === 'string' ? [n]
  : Array.isArray(n) ? n.flatMap(leaves) : leaves(n.children));
const texts = (r) => leaves(r.toJSON()).join('');
const byId = (r, id) => r.root.findByProps({ testID: id });
const tryById = (r, id) => { try { return byId(r, id); } catch { return null; } };

async function mount(auth, props = {}) {
  useAuth.mockReturnValue(auth);
  let r;
  await act(async () => {
    r = renderer.create(
      <ForgotPasswordModal visible initialEmail="someone@example.com" {...props} />,
    );
  });
  return r;
}

const typeInto = async (r, id, value) => {
  await act(async () => { byId(r, id).props.onChangeText(value); });
};
const press = async (r, id) => {
  await act(async () => { await byId(r, id).props.onPress(); });
};

// Gets the modal to the "enter the code" form (step === 'reset').
const reachResetStep = async (auth, props = {}) => {
  const r = await mount(auth, props);
  await press(r, 'forgot-send-code');
  return r;
};

const fillResetForm = async (r, code, password, confirm = password) => {
  await typeInto(r, 'forgot-code', code);
  await typeInto(r, 'forgot-password', password);
  await typeInto(r, 'forgot-confirm', confirm);
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('a two-step-off reset signs the person in automatically (FR-019)', () => {
  it('closes the modal once resetPasswordWithCode resolves, with no challenge and no manual sign-in message', async () => {
    const requestPasswordReset = jest.fn().mockResolvedValue({});
    const resetPasswordWithCode = jest.fn().mockResolvedValue({
      user: { id: 'u1', email: 'someone@example.com' },
      accessToken: 'at', refreshToken: 'rt',
    });
    const onClose = jest.fn();
    const onDone = jest.fn();
    const r = await reachResetStep({ requestPasswordReset, resetPasswordWithCode }, { onClose, onDone });

    await fillResetForm(r, '123456', 'correct-horse-battery');
    await press(r, 'forgot-submit');

    expect(resetPasswordWithCode).toHaveBeenCalledWith(
      'someone@example.com', '123456', 'correct-horse-battery',
    );
    expect(onClose).toHaveBeenCalledTimes(1);
    // Not sent back to the ordinary sign-in form by hand -- the session is already stored by
    // AuthContext.resetPasswordWithCode's own saveAuth call, so there is nothing for onDone's
    // old "sign in with your new password" message to do.
    expect(onDone).not.toHaveBeenCalled();
    // No code step was ever shown for a two-step-off reset.
    expect(tryById(r, 'second-step-code')).toBeNull();
  });

  // Lesson from the web's T035a review (fix round 1): `login`'s response can carry
  // `deletionCancelled` when a sign-in cancels a pending account erase, and `LoginScreen`'s own
  // `notifyIfDeletionCancelled` raises a notice for it. A reset that now signs someone in the
  // same way must give the same notice, not silently drop the field the way an earlier draft of
  // the web's `resetPassword` did.
  it('raises the same deletion-cancelled notice LoginScreen raises for an ordinary sign-in, and only closes once it is dismissed (fix round 1, Important 2)', async () => {
    const requestPasswordReset = jest.fn().mockResolvedValue({});
    const resetPasswordWithCode = jest.fn().mockResolvedValue({
      user: { id: 'u1', email: 'someone@example.com' },
      accessToken: 'at', refreshToken: 'rt',
      deletionCancelled: true,
    });
    const onClose = jest.fn();
    const r = await reachResetStep({ requestPasswordReset, resetPasswordWithCode }, { onClose });

    await fillResetForm(r, '123456', 'correct-horse-battery');
    await press(r, 'forgot-submit');

    expect(Alert.alert).toHaveBeenCalledWith(
      'Your account deletion was cancelled',
      expect.stringMatching(/back as it was/i),
      expect.any(Array),
    );
    // Not closed yet: the RN <Modal> must still be fully presented while the alert is up, or
    // iOS can dismiss the alert along with it (074 T055a fix round 1, Important 2) -- so
    // `close()` must not have run before the alert's own button is pressed.
    expect(onClose).not.toHaveBeenCalled();

    // Simulate the person dismissing the alert -- only then does the modal close.
    const [, , buttons] = Alert.alert.mock.calls[0];
    await act(async () => { buttons[0].onPress(); });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows nothing and raises no notice when deletionCancelled is absent', async () => {
    const requestPasswordReset = jest.fn().mockResolvedValue({});
    const resetPasswordWithCode = jest.fn().mockResolvedValue({
      user: { id: 'u1', email: 'someone@example.com' },
      accessToken: 'at', refreshToken: 'rt',
    });
    const r = await reachResetStep({ requestPasswordReset, resetPasswordWithCode });

    await fillResetForm(r, '123456', 'correct-horse-battery');
    await press(r, 'forgot-submit');

    expect(Alert.alert).not.toHaveBeenCalled();
  });
});

describe('a two-step-on reset shows the real code step, then signs in the same way (US2.6)', () => {
  it('shows SecondStepSignInScreen once resetPasswordWithCode answers a challenge, and signs in once the code succeeds', async () => {
    const requestPasswordReset = jest.fn().mockResolvedValue({});
    const resetPasswordWithCode = jest.fn().mockResolvedValue({
      twoStepRequired: true, challenge: 'chal-reset-1',
    });
    const loginSecondStep = jest.fn().mockResolvedValue({
      accessToken: 'second-step-access', refreshToken: 'second-step-refresh', user: { id: 'u1' },
    });
    const onClose = jest.fn();
    const r = await reachResetStep(
      { requestPasswordReset, resetPasswordWithCode, loginSecondStep },
      { onClose },
    );

    await fillResetForm(r, '123456', 'correct-horse-battery');
    await press(r, 'forgot-submit');

    // The real code-entry UI, not a stub and not the password form.
    expect(texts(r)).toContain('Enter the 6-digit code from your app');
    expect(tryById(r, 'second-step-code')).not.toBeNull();
    expect(tryById(r, 'forgot-code')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();

    await typeInto(r, 'second-step-code', '654321');
    await press(r, 'second-step-continue');

    expect(loginSecondStep).toHaveBeenCalledWith('chal-reset-1', { code: '654321' });
    // loginSecondStep's own saveAuth call has already stored the session -- the modal just
    // closes, exactly as LoginScreen does for its own second step.
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('"back"/cancel from the code step closes the modal rather than a dead end', () => {
  // Lesson from the web's T035a review (fix round 1, Important 2): by the time the code step
  // appears on a reset, the backend has ALREADY written the new password and spent the reset
  // code. Going "back" to the "enter the code" form here is a dead end -- the code is already
  // spent -- so it must close the modal (back to the ordinary sign-in form) instead, where the
  // reused SecondStepSignInScreen's own "Back to log in" label actually points.
  it('closes the modal and does not return to a dead-end code-entry form', async () => {
    const requestPasswordReset = jest.fn().mockResolvedValue({});
    const resetPasswordWithCode = jest.fn().mockResolvedValue({
      twoStepRequired: true, challenge: 'chal-reset-2',
    });
    const onClose = jest.fn();
    const r = await reachResetStep(
      { requestPasswordReset, resetPasswordWithCode, loginSecondStep: jest.fn() },
      { onClose },
    );
    await fillResetForm(r, '123456', 'correct-horse-battery');
    await press(r, 'forgot-submit');
    expect(tryById(r, 'second-step-code')).not.toBeNull();

    await press(r, 'second-step-back');

    expect(onClose).toHaveBeenCalledTimes(1);
    // Not left on the spent code's own form.
    expect(tryById(r, 'second-step-code')).toBeNull();
    expect(texts(r)).not.toContain('Enter the code');
    // Reset to the very first step (request), not the dead-end reset step either -- the next
    // time the modal is shown it starts over, rather than resuming on a spent code's form.
    expect(texts(r)).toContain('Reset your password');
  });
});

describe('a failed, then abandoned, reset leaves no stale error behind', () => {
  // The web's equivalent bug (fix round 1, Important 3): routing the reset call through a
  // shared auth context introduced a path whose error landed in global state nothing cleared on
  // close. The phone has no such shared error state to begin with (every screen/modal keeps its
  // own local `error`) -- but the same "closing never leaves a visible error behind" guarantee
  // still has to hold for whatever state this modal itself introduces now that it has a second
  // one (`challenge`), not just the pre-existing `error`.
  it('clears the error and resets the step once the modal is closed after a failed attempt', async () => {
    const requestPasswordReset = jest.fn().mockResolvedValue({});
    const resetPasswordWithCode = jest.fn().mockRejectedValue(
      new Error('That code was not accepted. It may have expired.'),
    );
    const r = await reachResetStep({ requestPasswordReset, resetPasswordWithCode });
    await fillResetForm(r, '000000', 'correct-horse-battery');
    await press(r, 'forgot-submit');
    expect(texts(r)).toContain('That code was not accepted');

    await press(r, 'forgot-close');

    expect(texts(r)).not.toContain('That code was not accepted');
    // Back at the very first step, not stuck on the reset form with its error gone but the
    // stale fields still filled in.
    expect(texts(r)).toContain('Reset your password');
    expect(tryById(r, 'forgot-code')).toBeNull();
  });

  it('also clears a challenge left behind by an abandoned two-step reset', async () => {
    const requestPasswordReset = jest.fn().mockResolvedValue({});
    const resetPasswordWithCode = jest.fn().mockResolvedValue({
      twoStepRequired: true, challenge: 'chal-reset-3',
    });
    const onClose = jest.fn();
    const r = await reachResetStep(
      { requestPasswordReset, resetPasswordWithCode, loginSecondStep: jest.fn() },
      { onClose },
    );
    await fillResetForm(r, '123456', 'correct-horse-battery');
    await press(r, 'forgot-submit');
    expect(tryById(r, 'second-step-code')).not.toBeNull();

    await press(r, 'second-step-back');

    expect(tryById(r, 'second-step-code')).toBeNull();
    expect(texts(r)).toContain('Reset your password');
  });
});

describe('existing error paths still work', () => {
  it('still shows "Could not send the code" when the first step fails', async () => {
    const requestPasswordReset = jest.fn().mockRejectedValue(new Error('Service unavailable'));
    const r = await mount({ requestPasswordReset, resetPasswordWithCode: jest.fn() });

    await press(r, 'forgot-send-code');

    expect(texts(r)).toContain('Service unavailable');
    expect(tryById(r, 'forgot-code')).toBeNull();
  });

  it('still refuses two passwords that do not match, without calling resetPasswordWithCode', async () => {
    const requestPasswordReset = jest.fn().mockResolvedValue({});
    const resetPasswordWithCode = jest.fn();
    const r = await reachResetStep({ requestPasswordReset, resetPasswordWithCode });

    await fillResetForm(r, '123456', 'correct-horse', 'correct-hose');
    await press(r, 'forgot-submit');

    expect(texts(r)).toContain('do not match');
    expect(resetPasswordWithCode).not.toHaveBeenCalled();
  });

  it('still shows the server\'s own message for a wrong or expired code, and stays on the reset form', async () => {
    const requestPasswordReset = jest.fn().mockResolvedValue({});
    const resetPasswordWithCode = jest.fn().mockRejectedValue(
      new Error('Invalid or expired reset code'),
    );
    const onClose = jest.fn();
    const r = await reachResetStep({ requestPasswordReset, resetPasswordWithCode }, { onClose });

    await fillResetForm(r, '000000', 'correct-horse-battery');
    await press(r, 'forgot-submit');

    expect(texts(r)).toContain('Invalid or expired reset code');
    expect(onClose).not.toHaveBeenCalled();
    expect(tryById(r, 'forgot-code')).not.toBeNull();
  });
});
