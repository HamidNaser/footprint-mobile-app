/**
 * 074 T054 (US2, RED phase). Pins the future `SecondStepSignInScreen.js` (T055) -- the phone's
 * code step of two-step sign-in (`a-p-2fa-signin`: "log-in asks for the 6-digit code, with
 * 'Use a spare code'"). The component does not exist yet; every test below is expected to fail
 * with "Cannot find module" until T055 creates it.
 *
 * ## Props: `{ challenge, onSuccess, onBack }` -- same shape as the web's `SecondStepForm`
 *
 * Mirrors `foot-print-web/src/pages/Login/SecondStepForm.jsx` (T035): the screen is handed the
 * opaque `challenge` `login()` returned, calls back `onSuccess` with the finished session once a
 * code is accepted, and `onBack` when the person asks to go back to the password form --
 * without touching the service at all. `LoginScreen.js` (T055, not this task) is expected to
 * hold the challenge in its own state exactly the way the web's `LoginPage.jsx` holds it, and
 * render this component in its place, the same conditional swap -- but that wiring is T055's to
 * build and verify; this file only has to show that the screen's own contract (what it calls,
 * what it shows, what it hands back) holds in isolation.
 *
 * ## Where the service call comes from: `useAuth().loginSecondStep`, not a prop
 *
 * The web's `SecondStepForm` imports `loginSecondStep` straight from `authService` as a module
 * function, because that is how every other web auth screen already reaches the service
 * (`ForgotPasswordModal` does the same). The phone's own established convention is different --
 * every screen that needs an auth call reads it off `useAuth()` instead (`ChangePasswordScreen.js`
 * reads `getPasswordState`/`changePassword` this way, `LoginScreen.js` reads
 * `login`/`register`/`loginWithGoogle`/etc. this way). `AuthContext.secondStep.test.js` (this same
 * task) pins a new `loginSecondStep(challenge, proof)` on that same context value, so this screen
 * is pinned to call it from there rather than importing a service module of its own -- matching
 * this repo's own convention rather than the web's. Noted here as the one deliberate
 * platform-specific departure from the web's T034 precedent; everything else below mirrors it.
 *
 * ## TestIDs, not placeholder-text matching
 *
 * Follows `ChangePasswordScreen.test.js`'s convention (`testID` + `byId`/`texts` helpers) rather
 * than `LoginScreen.deletion.test.js`'s older label-matching traversal -- the newer, less brittle
 * pattern already established for a form this shape (several inputs, a submit button, inline
 * messages).
 */

import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

const mockLoginSecondStep = jest.fn();
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ loginSecondStep: mockLoginSecondStep }) }));

import SecondStepSignInScreen from '../SecondStepSignInScreen';

const leaves = (n) => (n == null ? [] : typeof n === 'string' ? [n]
  : Array.isArray(n) ? n.flatMap(leaves) : leaves(n.children));
const texts = (r) => leaves(r.toJSON()).join('');
const byId = (r, id) => r.root.findByProps({ testID: id });
const tryById = (r, id) => { try { return byId(r, id); } catch { return null; } };

async function mount(props = {}) {
  let r;
  await act(async () => {
    r = TestRenderer.create(
      <SecondStepSignInScreen challenge="chal-1" onSuccess={jest.fn()} onBack={jest.fn()} {...props} />,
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

beforeEach(() => { jest.clearAllMocks(); });

describe('SecondStepSignInScreen: the copy and controls described in the prototype (a-p-2fa-signin)', () => {
  it('shows the sign-in prompt, the 6-digit code field, Continue, "Use a spare code" and "Back to log in"', async () => {
    const r = await mount();

    expect(texts(r)).toContain('Enter the 6-digit code from your app');
    expect(() => byId(r, 'second-step-code')).not.toThrow();
    expect(() => byId(r, 'second-step-continue')).not.toThrow();
    expect(texts(r)).toContain('Use a spare code');
    expect(texts(r)).toContain('Back to log in');
    // Not yet in spare-code mode.
    expect(tryById(r, 'second-step-spare-code')).toBeNull();
  });
});

describe('submitting the 6-digit code', () => {
  it('calls loginSecondStep with the given challenge and { code }, and hands the session to onSuccess unmodified', async () => {
    const session = { accessToken: 'new-access', refreshToken: 'new-refresh', user: { id: 'u1' } };
    mockLoginSecondStep.mockResolvedValue(session);
    const onSuccess = jest.fn();
    const r = await mount({ challenge: 'chal-9', onSuccess });

    await typeInto(r, 'second-step-code', '123456');
    await press(r, 'second-step-continue');

    expect(mockLoginSecondStep).toHaveBeenCalledWith('chal-9', { code: '123456' });
    expect(onSuccess).toHaveBeenCalledWith(session);
  });

  it('a wrong code (invalid_code) shows the message and stays on the code form', async () => {
    mockLoginSecondStep.mockRejectedValue(
      Object.assign(new Error('That code was not accepted. Please try again.'), { code: 'invalid_code' }),
    );
    const onSuccess = jest.fn();
    const r = await mount({ onSuccess });

    await typeInto(r, 'second-step-code', '000000');
    await press(r, 'second-step-continue');

    expect(texts(r)).toContain('That code was not accepted. Please try again.');
    expect(onSuccess).not.toHaveBeenCalled();
    // Never sent back to the password step on a wrong code -- still the code form.
    expect(() => byId(r, 'second-step-code')).not.toThrow();
    expect(() => byId(r, 'second-step-continue')).not.toThrow();
  });

  it('a locked account (too_many_attempts) shows its own message', async () => {
    mockLoginSecondStep.mockRejectedValue(
      Object.assign(new Error('Too many attempts. Try again later.'), { code: 'too_many_attempts', retryAfter: '900' }),
    );
    const r = await mount();

    await typeInto(r, 'second-step-code', '000000');
    await press(r, 'second-step-continue');

    expect(texts(r)).toContain('Too many attempts. Try again later.');
  });

  it('an expired or forged challenge (challenge_expired) shows its own, distinct message', async () => {
    mockLoginSecondStep.mockRejectedValue(
      Object.assign(new Error('This code has expired. Please log in again.'), { code: 'challenge_expired' }),
    );
    const r = await mount();

    await typeInto(r, 'second-step-code', '000000');
    await press(r, 'second-step-continue');

    expect(texts(r)).toContain('This code has expired. Please log in again.');
  });

  it('the three failure messages shown above are all different from one another', () => {
    const messages = new Set([
      'That code was not accepted. Please try again.',
      'Too many attempts. Try again later.',
      'This code has expired. Please log in again.',
    ]);
    expect(messages.size).toBe(3);
  });
});

describe('"Use a spare code"', () => {
  it('switches to a spare-code field and submits it as spareCode, not code', async () => {
    mockLoginSecondStep.mockResolvedValue({ accessToken: 'a', refreshToken: 'r' });
    const onSuccess = jest.fn();
    const r = await mount({ challenge: 'chal-1', onSuccess });

    await press(r, 'second-step-use-spare');
    expect(texts(r)).toContain('Use the 6-digit code instead');
    expect(tryById(r, 'second-step-code')).toBeNull();

    await typeInto(r, 'second-step-spare-code', 'ab12-cd34');
    await press(r, 'second-step-continue');

    expect(mockLoginSecondStep).toHaveBeenCalledWith('chal-1', { spareCode: 'ab12-cd34' });
    expect(onSuccess).toHaveBeenCalledWith({ accessToken: 'a', refreshToken: 'r' });
  });

  it('switching back to the 6-digit code shows that field again, not the spare one', async () => {
    const r = await mount();

    await press(r, 'second-step-use-spare');
    await press(r, 'second-step-use-spare');

    expect(() => byId(r, 'second-step-code')).not.toThrow();
    expect(tryById(r, 'second-step-spare-code')).toBeNull();
  });
});

describe('"Back to log in"', () => {
  it('calls onBack without calling loginSecondStep', async () => {
    const onBack = jest.fn();
    const r = await mount({ onBack });

    await press(r, 'second-step-back');

    expect(onBack).toHaveBeenCalledTimes(1);
    expect(mockLoginSecondStep).not.toHaveBeenCalled();
  });
});
