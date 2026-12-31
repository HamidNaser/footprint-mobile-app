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
 *
 * Fix round 2 (re-review of round 1's own fix): the deletion-cancelled notice no longer lives
 * here at all. `AppNavigator` unmounts `LoginScreen` -- and this Modal along with it -- the
 * moment `saveAuth` flips `isAuthenticated`, which drags any `Alert.alert` presented on top of
 * this Modal down with it on iOS regardless of this component's own `close()`/`visible`
 * lifecycle, so no fix confined to this file's own component lifecycle could ever close the gap.
 * The describe blocks below pin the half this modal is actually responsible for now: that it
 * hands the full result/session up through `onDone` (never raising `Alert.alert` itself any
 * more), synchronously, right after calling its own `close()`. The other half -- that
 * `LoginScreen.js` raises the notice once `onDone` reports it, through the exact same
 * `notifyIfDeletionCancelled` its own direct sign-in already uses -- is pinned in
 * `LoginScreen.forgotPasswordDone.test.js`, not here, since a mocked `useAuth()` in this file
 * cannot exercise `LoginScreen.js` at all.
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
  it('closes the modal and hands the result to onDone, with no challenge and no manual sign-in message', async () => {
    const requestPasswordReset = jest.fn().mockResolvedValue({});
    const result = {
      user: { id: 'u1', email: 'someone@example.com' },
      accessToken: 'at', refreshToken: 'rt',
    };
    const resetPasswordWithCode = jest.fn().mockResolvedValue(result);
    const onClose = jest.fn();
    const onDone = jest.fn();
    const r = await reachResetStep({ requestPasswordReset, resetPasswordWithCode }, { onClose, onDone });

    await fillResetForm(r, '123456', 'correct-horse-battery');
    await press(r, 'forgot-submit');

    expect(resetPasswordWithCode).toHaveBeenCalledWith(
      'someone@example.com', '123456', 'correct-horse-battery',
    );
    expect(onClose).toHaveBeenCalledTimes(1);
    // 074 T055a fix round 2: onDone now carries the fact -- see
    // 'hands deletionCancelled to onDone' below for why it is onDone's job, not this modal's own
    // Alert.alert, to raise the notice. Called with the full result, unchanged, so a parent can
    // read whatever field it needs (deletionCancelled among them) without this modal reshaping it.
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith(result);
    // No code step was ever shown for a two-step-off reset.
    expect(tryById(r, 'second-step-code')).toBeNull();
  });

  // Lesson from the web's T035a review (fix round 1), re-landed differently in fix round 2 after
  // a re-review found round 1's fix (gating close() on the alert's own onPress) never addressed
  // the actual cause: AppNavigator unmounts LoginScreen -- and this Modal along with it, on iOS
  // -- the moment saveAuth flips isAuthenticated, regardless of anything this component's own
  // close()/visible lifecycle does. The fix no longer raises any alert from inside this modal at
  // all: it hands the full result (including deletionCancelled, when present) up through onDone,
  // synchronously, right after calling its own close() -- so LoginScreen.js can raise the notice
  // itself, through the exact mechanism (notifyIfDeletionCancelled) that already reliably
  // survives that same unmount for a direct sign-in. See ForgotPasswordModal.js's own header
  // comment and LoginScreen.forgotPasswordDone.test.js for the other half of this wiring.
  it('hands deletionCancelled to onDone unchanged, rather than raising any alert itself, and never leaves onDone waiting on an alert', async () => {
    const requestPasswordReset = jest.fn().mockResolvedValue({});
    const result = {
      user: { id: 'u1', email: 'someone@example.com' },
      accessToken: 'at', refreshToken: 'rt',
      deletionCancelled: true,
    };
    const resetPasswordWithCode = jest.fn().mockResolvedValue(result);
    const onClose = jest.fn();
    const onDone = jest.fn();
    const r = await reachResetStep({ requestPasswordReset, resetPasswordWithCode }, { onClose, onDone });

    await fillResetForm(r, '123456', 'correct-horse-battery');
    await press(r, 'forgot-submit');

    // This modal itself never shows an alert any more -- LoginScreen.js does, once onDone
    // reports the fact (pinned separately in LoginScreen.forgotPasswordDone.test.js).
    expect(Alert.alert).not.toHaveBeenCalled();
    // close() (and therefore onClose) already ran, and onDone(result) ran right after it,
    // synchronously -- not gated on anything an alert would need to dismiss first.
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith(result);
    const closeOrder = onClose.mock.invocationCallOrder[0];
    const doneOrder = onDone.mock.invocationCallOrder[0];
    expect(closeOrder).toBeLessThan(doneOrder);
  });

  it('shows nothing and still calls onDone, unchanged, when deletionCancelled is absent', async () => {
    const requestPasswordReset = jest.fn().mockResolvedValue({});
    const result = {
      user: { id: 'u1', email: 'someone@example.com' },
      accessToken: 'at', refreshToken: 'rt',
    };
    const resetPasswordWithCode = jest.fn().mockResolvedValue(result);
    const onDone = jest.fn();
    const r = await reachResetStep({ requestPasswordReset, resetPasswordWithCode }, { onDone });

    await fillResetForm(r, '123456', 'correct-horse-battery');
    await press(r, 'forgot-submit');

    expect(Alert.alert).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalledWith(result);
  });
});

describe('a two-step-on reset shows the real code step, then signs in the same way (US2.6)', () => {
  it('shows SecondStepSignInScreen once resetPasswordWithCode answers a challenge, and signs in once the code succeeds', async () => {
    const requestPasswordReset = jest.fn().mockResolvedValue({});
    const resetPasswordWithCode = jest.fn().mockResolvedValue({
      twoStepRequired: true, challenge: 'chal-reset-1',
    });
    const session = {
      accessToken: 'second-step-access', refreshToken: 'second-step-refresh', user: { id: 'u1' },
    };
    const loginSecondStep = jest.fn().mockResolvedValue(session);
    const onClose = jest.fn();
    const onDone = jest.fn();
    const r = await reachResetStep(
      { requestPasswordReset, resetPasswordWithCode, loginSecondStep },
      { onClose, onDone },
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
    // loginSecondStep's own saveAuth call has already stored the session -- the modal closes,
    // exactly as LoginScreen does for its own second step, and (074 T055a fix round 2) also
    // hands the session up through onDone -- the same as the two-step-off path above -- so a
    // deletionCancelled fact carried on *this* response gets the same notice, not a narrower one.
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith(session);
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
    const onDone = jest.fn();
    const r = await reachResetStep(
      { requestPasswordReset, resetPasswordWithCode, loginSecondStep: jest.fn() },
      { onClose, onDone },
    );
    await fillResetForm(r, '123456', 'correct-horse-battery');
    await press(r, 'forgot-submit');
    expect(tryById(r, 'second-step-code')).not.toBeNull();

    await press(r, 'second-step-back');

    expect(onClose).toHaveBeenCalledTimes(1);
    // Nothing was ever signed in on a "back" -- unlike the success paths above, onDone must not
    // be told anything here.
    expect(onDone).not.toHaveBeenCalled();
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

describe('a token-less 200 (fix round 1, Important 1) shows as a neutral notice, not a red error (fix round 2, lower-severity item b)', () => {
  // AuthContext.resetPasswordWithCode's own guard (Important 1) throws when a 200 carries
  // neither `twoStepRequired` nor a real `accessToken` -- a response shape that means the
  // password change itself genuinely succeeded server-side; only the automatic sign-in
  // continuation is missing. Showing that in the same red/danger box as a wrong code or a
  // rejected request would read as "the reset failed," which is not true. Distinguished by the
  // `code` marker AuthContext attaches to the thrown error, not by matching its message text.
  it('shows the "Your password was changed" message in the neutral notice, not the error box', async () => {
    const requestPasswordReset = jest.fn().mockResolvedValue({});
    const err = new Error('Your password was changed. Please sign in.');
    err.code = 'PASSWORD_CHANGED_NO_SESSION';
    const resetPasswordWithCode = jest.fn().mockRejectedValue(err);
    const onClose = jest.fn();
    const onDone = jest.fn();
    const r = await reachResetStep({ requestPasswordReset, resetPasswordWithCode }, { onClose, onDone });

    await fillResetForm(r, '123456', 'correct-horse-battery');
    await press(r, 'forgot-submit');

    expect(byId(r, 'forgot-notice').props.children).toBe('Your password was changed. Please sign in.');
    expect(tryById(r, 'forgot-code')).not.toBeNull(); // still on the reset form, not closed
    // Nothing else in this modal treats this as success: the modal never closed, and onDone/
    // Alert.alert were never reached.
    expect(onClose).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('clears the neutral notice once the modal is closed, same as an ordinary error', async () => {
    const requestPasswordReset = jest.fn().mockResolvedValue({});
    const err = new Error('Your password was changed. Please sign in.');
    err.code = 'PASSWORD_CHANGED_NO_SESSION';
    const resetPasswordWithCode = jest.fn().mockRejectedValue(err);
    const r = await reachResetStep({ requestPasswordReset, resetPasswordWithCode });

    await fillResetForm(r, '123456', 'correct-horse-battery');
    await press(r, 'forgot-submit');
    expect(tryById(r, 'forgot-notice')).not.toBeNull();

    await press(r, 'forgot-close');

    expect(tryById(r, 'forgot-notice')).toBeNull();
    expect(texts(r)).toContain('Reset your password');
  });
});
