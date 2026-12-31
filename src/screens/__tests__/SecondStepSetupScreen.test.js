/**
 * SecondStepSetupScreen (feature 074, specs/074-settings-rest, User Story 1: two-step sign-in).
 *
 * 074 T057 (RED). `SecondStepSetupScreen.js` does not exist yet -- it is built in T058, alongside
 * `SpareCodesScreen.js` (its own `SpareCodesScreen.test.js`, this same task). Every test below is
 * expected to fail with "Cannot find module" until then.
 *
 * Covers FR-001 ("A signed-in person MUST be able to turn two-step sign-in on from Settings, on
 * web and phone, only after entering a correct 6-digit code from their authenticator app."),
 * FR-002 ("Turning it on MUST show ten spare codes exactly once, with Copy and Download, and MUST
 * require the person to confirm they saved them" -- the hand-off half; the codes themselves are
 * `SpareCodesScreen.test.js`'s job), FR-013 (`a-p-2fa-setup`), and the task line's own text: a
 * password box; a note beside Copy that other apps may read the clipboard; the picture drawn from
 * the link with an SVG QR component; the key typed with Copy and "Open authenticator app" (opens
 * the link; not in the picture, an owner-visible addition); a 6-digit box; wrong code message.
 *
 * ## This is the exact phone mirror of the already-built, reviewed-clean web pair
 *
 * `foot-print-web/src/components/Security/SecondStepSetup.jsx` (074 T038) resolved the same
 * spec/prototype tension this screen has: `a-p-2fa-setup.jpg` draws every field on one screen at
 * once, but `POST second-step/setup` (contracts/api.md) requires the real password in its body to
 * mint a secret (wrong password -> 403 `wrong_password`) -- so the picture and key cannot exist
 * before a correct password has been given. This screen therefore follows the web's resolved
 * shape: **two steps inside one screen**, not two separate routes:
 *   1. password only, with "Continue" (testID `second-step-setup-continue`), which calls
 *      `SecondStepApi.setup({ password })` and, on success, reveals step 2;
 *   2. the picture, the typed key with Copy, "Open authenticator app", the 6-digit code box and
 *      "Turn on" (testID `second-step-setup-turn-on`), which calls
 *      `SecondStepApi.enable({ password, code })` using the password already captured in step 1
 *      -- the person is not asked for it twice.
 * The back link "‹ Settings" is present on both steps (`ChangePasswordScreen.js`'s own
 * testID="back" + "‹ Settings" convention, not re-invented here).
 *
 * ## Calling `SecondStepApi` directly, not through `useAuth()` -- departs from
 * `SecondStepSignInScreen.js`, follows `SecondStepManageScreen.js`
 *
 * `SecondStepSignInScreen.js`'s own header explains its `useAuth().loginSecondStep` choice as
 * "this screen's one deliberate platform-specific departure from the web" -- forced by
 * `AuthContext`'s existing login flow needing to own the session that results. Turning two-step
 * *on* from Settings is not part of that login flow: `SecondStepManageScreen.test.js` (T056a,
 * already built) mocks `../../api/SecondStepApi`'s `disable`/`refreshSpareCodes` directly for the
 * exact same kind of settings action, and this screen is assumed to follow that same precedent
 * for `setup`/`enable` -- the mock below mirrors T056a's own mock shape exactly (named exports
 * plus a `default` object, both forwarding to the same jest.fn()s).
 *
 * ## The QR picture -- a testID+prop wrapper, not a pinned library
 *
 * `react-native-svg` is not in `package.json` today (checked); tasks.md's own Primary Dependencies
 * note says this feature adds "a QR component with `react-native-svg`" -- that choice belongs to
 * T058, not this RED task. Rather than mock an as-yet-uninstalled npm package, this test mirrors
 * the web test's own trick for asserting a picture's *content* with no accessible DOM to read:
 * `SecondStepSetup.test.jsx` queries `data-testid="second-step-qr-picture"` and reads a
 * `data-otpauth-url` attribute the component's wrapper `<div>` carries, never inspecting the SVG
 * `QRCodeSVG` child itself. The RN equivalent here is a wrapper element with
 * `testID="second-step-setup-qr-picture"` carrying a custom `otpauthUrl` prop with the exact link
 * -- whatever QR-rendering child T058 puts inside it (a `react-native-qrcode-svg` `<QRCode
 * value={otpauthUrl} />`, most likely, matching `qrcode.react`'s `QRCodeSVG value={...}` on web) is
 * free to vary without this test caring, exactly as the web test's own comment documents for the
 * analogous choice.
 *
 * ## Clipboard and "Open authenticator app" -- this repo's own existing conventions, not invented
 *
 * Copy: `expo-clipboard`'s `Clipboard.setStringAsync`, the same call
 * `ShareMemorySheet.js`/`ShareMemorySheet.test.js` already use for a copy-to-clipboard action in
 * this app (`expo-clipboard` is already a dependency; no new one needed). "Open authenticator
 * app": `Linking.openURL(otpauthUrl)` from `react-native`, the same call
 * `HelpScreen.js`/`SettingsScreen.js` already use to open a link, tested the same way those
 * screens' own tests do (`jest.spyOn(Linking, 'openURL')`).
 *
 * ## Wording -- assumed, reusing existing strings where this platform already has one
 *
 * spec.md says these messages must be shown, not what they say. `WRONG_PASSWORD_MESSAGE`,
 * `ALREADY_ON_MESSAGE` and `NO_PASSWORD_MESSAGE` below reuse the web's own `SETUP_MESSAGES`
 * wording verbatim (`SecondStepSetup.jsx`) so the two platforms agree where nothing forces them
 * not to; `WRONG_CODE_MESSAGE` reuses this *platform's* own existing wording for the same failure
 * (`SecondStepSignInScreen.js`'s `GENERIC_MESSAGE` / `SecondStepManageScreen.test.js`'s
 * `WRONG_CODE_MESSAGE`), rather than importing the web's different wording for the same idea. A
 * reasonable implementation choice of different exact wording is not itself a defect, matched
 * loosely below; `role="alert"`'s DOM equivalent doesn't exist in RN, so these assertions check
 * for the message text itself, mirroring `SecondStepManageScreen.test.js`'s own `texts(r)` style.
 *
 * `wrong_password`/`already_on`/`no_password` are tested only on the `setup` call (step 1), where
 * the password is actually submitted -- matching the web test's own scope; `enable` (step 2) is
 * tested only for `invalid_code`, the one failure that can only happen there. This is a scope
 * choice, not a claim that `enable` could never also see `wrong_password`/`no_password` --
 * `SecondStepApi.js`'s own doc comment lists both as possible there too.
 *
 * ## TestIDs
 *
 * `back` (matches `ChangePasswordScreen.js`'s own testID), then `second-step-setup-` prefixed for
 * everything specific to this screen, mirroring `SecondStepManageScreen.test.js`'s own
 * `second-step-manage-` prefix convention (kept distinct from `SecondStepSignInScreen.js`'s own
 * unprefixed `second-step-code`/`second-step-continue` ids, should both ever be mounted at once):
 * `second-step-setup-password`, `-continue`, `-qr-picture`, `-copy`, `-open-app`, `-code`,
 * `-turn-on`.
 */
jest.setTimeout(30000);

// Mocked explicitly, the same way `ShareMemorySheet.test.js` already mocks this native module
// for a copy-to-clipboard action in this app -- there is no built-in automock for it.
jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn().mockResolvedValue(undefined),
}));

const mockSetup = jest.fn();
const mockEnable = jest.fn();
jest.mock('../../api/SecondStepApi', () => ({
  __esModule: true,
  setup: (...args) => mockSetup(...args),
  enable: (...args) => mockEnable(...args),
  default: {
    setup: (...args) => mockSetup(...args),
    enable: (...args) => mockEnable(...args),
  },
}));

import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Linking } from 'react-native';
import * as Clipboard from 'expo-clipboard';

import SecondStepSetupScreen from '../SecondStepSetupScreen';

const leaves = (n) => (n == null ? [] : typeof n === 'string' ? [n]
  : Array.isArray(n) ? n.flatMap(leaves) : leaves(n.children));
const texts = (r) => leaves(r.toJSON()).join('');
const byId = (r, id) => r.root.findByProps({ testID: id });
const tryById = (r, id) => { try { return byId(r, id); } catch { return null; } };
const isDisabled = (node) => !!(node.props.disabled || node.props.accessibilityState?.disabled);

const SECRET = 'JBSWY3DPEHPK3PXP';
const OTPAUTH_URL = 'otpauth://totp/FootPrint:mira%40example.test?secret=JBSWY3DPEHPK3PXP&issuer=FootPrint';

const WRONG_PASSWORD_MESSAGE = 'That is not your current password.';
const ALREADY_ON_MESSAGE = 'Two-step sign-in is already on.';
const NO_PASSWORD_MESSAGE = 'There is no password on this account to protect with two-step sign-in.';
const WRONG_CODE_MESSAGE = 'That code was not accepted. Please try again.';

const mockGoBack = jest.fn();
const mockNavigate = jest.fn();

async function mount() {
  let r;
  await act(async () => {
    r = TestRenderer.create(
      <SecondStepSetupScreen navigation={{ goBack: mockGoBack, navigate: mockNavigate }} />,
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

// Carries the screen through step 1 (a correct password) to step 2 (the picture/key/code), and
// hands back the password used so a test can assert `enable` is called with it.
async function mountAtCodeStep({
  secret = SECRET,
  otpauthUrl = OTPAUTH_URL,
  password = 'hunter2',
} = {}) {
  mockSetup.mockResolvedValue({ secret, otpauthUrl });
  const r = await mount();

  await typeInto(r, 'second-step-setup-password', password);
  await press(r, 'second-step-setup-continue');

  return { r, secret, otpauthUrl, password };
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('the back link (a-p-2fa-setup)', () => {
  it('shows "‹ Settings" and calls goBack without calling the API', async () => {
    const r = await mount();

    expect(texts(r)).toContain('‹ Settings');
    await press(r, 'back');

    expect(mockGoBack).toHaveBeenCalledTimes(1);
    expect(mockSetup).not.toHaveBeenCalled();
    expect(mockEnable).not.toHaveBeenCalled();
  });

  it('is still there once the code step is showing', async () => {
    const { r } = await mountAtCodeStep();

    await press(r, 'back');

    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });
});

describe('step 1: the password box (FR-001)', () => {
  it('shows a password box and Continue, and nothing from the code step yet', async () => {
    const r = await mount();

    expect(() => byId(r, 'second-step-setup-password')).not.toThrow();
    expect(() => byId(r, 'second-step-setup-continue')).not.toThrow();
    expect(tryById(r, 'second-step-setup-code')).toBeNull();
    expect(tryById(r, 'second-step-setup-turn-on')).toBeNull();
    expect(tryById(r, 'second-step-setup-qr-picture')).toBeNull();
  });

  it('Continue is disabled until a password is typed', async () => {
    const r = await mount();

    expect(isDisabled(byId(r, 'second-step-setup-continue'))).toBe(true);

    await typeInto(r, 'second-step-setup-password', 'hunter2');

    expect(isDisabled(byId(r, 'second-step-setup-continue'))).toBe(false);
  });

  it('submits the typed password to setup and moves on to the code step on success', async () => {
    const { r, password } = await mountAtCodeStep({ password: 'hunter2' });

    expect(mockSetup).toHaveBeenCalledTimes(1);
    expect(mockSetup).toHaveBeenCalledWith({ password });
    expect(() => byId(r, 'second-step-setup-code')).not.toThrow();
  });

  it('a wrong password (403 wrong_password) shows its own message and stays on the password step', async () => {
    mockSetup.mockRejectedValue(Object.assign(new Error('wrong password'), { status: 403, code: 'wrong_password' }));
    const r = await mount();

    await typeInto(r, 'second-step-setup-password', 'nope');
    await press(r, 'second-step-setup-continue');

    expect(texts(r)).toContain(WRONG_PASSWORD_MESSAGE);
    expect(tryById(r, 'second-step-setup-code')).toBeNull();
    expect(mockEnable).not.toHaveBeenCalled();
  });

  it('already on (409 already_on) shows its own message and stays on the password step', async () => {
    mockSetup.mockRejectedValue(Object.assign(new Error('already on'), { status: 409, code: 'already_on' }));
    const r = await mount();

    await typeInto(r, 'second-step-setup-password', 'hunter2');
    await press(r, 'second-step-setup-continue');

    expect(texts(r)).toContain(ALREADY_ON_MESSAGE);
    expect(tryById(r, 'second-step-setup-code')).toBeNull();
  });

  it('no password on the account (409 no_password) shows its own message and stays on the password step', async () => {
    mockSetup.mockRejectedValue(Object.assign(new Error('no password'), { status: 409, code: 'no_password' }));
    const r = await mount();

    await typeInto(r, 'second-step-setup-password', 'hunter2');
    await press(r, 'second-step-setup-continue');

    expect(texts(r)).toContain(NO_PASSWORD_MESSAGE);
    expect(tryById(r, 'second-step-setup-code')).toBeNull();
  });
});

describe('step 2: the picture, the typed key, Copy and "Open authenticator app" (a-p-2fa-setup)', () => {
  it('draws the picture from the link setup returned, carried as a prop on the testID wrapper', async () => {
    const { r, otpauthUrl } = await mountAtCodeStep();

    const qr = byId(r, 'second-step-setup-qr-picture');
    expect(qr.props.otpauthUrl).toBe(otpauthUrl);
  });

  it('draws a different picture when setup returns a different link (proves it is not a hard-coded placeholder)', async () => {
    const otherUrl = 'otpauth://totp/FootPrint:nadia%40example.test?secret=OTHERSECRET234&issuer=FootPrint';
    const { r } = await mountAtCodeStep({ secret: 'OTHERSECRET234', otpauthUrl: otherUrl });

    expect(byId(r, 'second-step-setup-qr-picture').props.otpauthUrl).toBe(otherUrl);
  });

  it('shows the key typed out somewhere on the page', async () => {
    const { r, secret } = await mountAtCodeStep();

    expect(texts(r).replace(/\s+/g, '')).toContain(secret);
  });

  it('Copy puts the key on the clipboard', async () => {
    Clipboard.setStringAsync.mockResolvedValue(undefined);
    const { r, secret } = await mountAtCodeStep();

    await press(r, 'second-step-setup-copy');

    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(secret);
  });

  it('shows a note beside Copy that other apps on the device may read the clipboard', async () => {
    const { r } = await mountAtCodeStep();

    expect(texts(r)).toMatch(/other apps.*(may|can) read.*clipboard/i);
  });

  it('"Open authenticator app" opens the otpauth link directly', async () => {
    jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const { r, otpauthUrl } = await mountAtCodeStep();

    await press(r, 'second-step-setup-open-app');

    expect(Linking.openURL).toHaveBeenCalledWith(otpauthUrl);
  });
});

describe('step 2: the 6-digit code box and Turn on (FR-001)', () => {
  it('Turn on is disabled until six digits are entered', async () => {
    const { r } = await mountAtCodeStep();

    expect(isDisabled(byId(r, 'second-step-setup-turn-on'))).toBe(true);

    await typeInto(r, 'second-step-setup-code', '12345');
    expect(isDisabled(byId(r, 'second-step-setup-turn-on'))).toBe(true);

    await typeInto(r, 'second-step-setup-code', '123456');
    expect(isDisabled(byId(r, 'second-step-setup-turn-on'))).toBe(false);
  });

  it('Turn on submits the password and code to enable and hands off to SpareCodesScreen with the ten spare codes', async () => {
    const spareCodes = Array.from({ length: 10 }, (_, i) => `CODE${i}-0000`);
    mockEnable.mockResolvedValue({ spareCodes });
    const { r, password } = await mountAtCodeStep({ password: 'hunter2' });

    await typeInto(r, 'second-step-setup-code', '123456');
    await press(r, 'second-step-setup-turn-on');

    expect(mockEnable).toHaveBeenCalledTimes(1);
    expect(mockEnable).toHaveBeenCalledWith({ password, code: '123456' });
    // Hands off to the shared SpareCodesScreen, the same contract SecondStepManageScreen.test.js
    // (T056a) already pinned for the "Make new spare codes" flow: plain data params, never a
    // function, through `navigate`, not rendered inline and not `goBack()`.
    expect(mockNavigate).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledWith('SpareCodes', { spareCodes });
    spareCodes.forEach((code) => expect(texts(r)).not.toContain(code));
    expect(mockGoBack).not.toHaveBeenCalled();
  });

  it('a wrong code (400 invalid_code) shows its own message and leaves two-step off', async () => {
    mockEnable.mockRejectedValue(Object.assign(new Error('invalid code'), { status: 400, code: 'invalid_code' }));
    const { r } = await mountAtCodeStep();

    await typeInto(r, 'second-step-setup-code', '000000');
    await press(r, 'second-step-setup-turn-on');

    expect(texts(r)).toContain(WRONG_CODE_MESSAGE);
    expect(mockNavigate).not.toHaveBeenCalled();
    // Still on the code step, able to retry -- not bounced back to the password step or Settings.
    expect(() => byId(r, 'second-step-setup-code')).not.toThrow();
    expect(() => byId(r, 'second-step-setup-turn-on')).not.toThrow();
  });
});
