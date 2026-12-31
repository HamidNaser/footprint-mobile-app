/**
 * DownloadMemoriesScreen (feature 074, specs/074-settings-rest, User Story 3: "Download my
 * memories").
 *
 * 074 T059 (RED), fix round 1. `DownloadMemoriesScreen.js` does not exist yet -- it is built in
 * T060. Every test below is expected to fail with "Cannot find module" until then.
 *
 * Covers FR-007 ("...prepare a zip of the person's own memories...inside the app, with no email,
 * kept for one day, one at a time"), FR-009 ("A person MUST be able to leave the download page
 * while it is prepared and find its state when they return"), FR-016 (the password gate, with its
 * no-password/15-minute carve-out) and SC-003 (`a-p-dl-page`, `a-p-dl-preparing`, `a-p-dl-ready` --
 * `a-p-dl-row` now belongs to `SettingsScreen.downloadMemories.test.js`, see below).
 *
 * ## Fix round 1: a registered screen, like every sibling T058 already built -- not a
 *    self-contained row+page toggle
 *
 * The original version of this file modelled `DownloadMemoriesScreen` as one component owning its
 * own open/closed state -- rendering the Settings row AND the full page internally, mounted with
 * no `navigation` prop, closing via internal state -- following the web-only inline-panel shape of
 * `DownloadMemoriesPanel.jsx`. Independent review (Critical finding) found this contradicts
 * `tasks.md`'s own T060 line ("Create `DownloadMemoriesScreen.js`, the Settings row and its
 * registration" -- "its registration" meaning a `Stack.Screen` entry in `AppNavigator.js`, exactly
 * parallel to T058's "...add the rows to `SettingsScreen.js` (add lines only) and register the
 * screens in `AppNavigator.js`"), and contradicts every sibling screen this feature has already
 * built: `SecondStepSetupScreen.js`, `SpareCodesScreen.js` and `SecondStepManageScreen.js` are all
 * real, registered `Stack.Screen`s, each taking a `navigation` prop, each with a "‹ Settings"
 * header wired to `navigation.goBack()`, each reached from a plain `SettingsRow` in
 * `SettingsScreen.js` via `navigation.navigate(...)` -- none of them render their own Settings row
 * internally. The web panel's inline shape is a web-specific pattern that does not transfer to
 * phone: `SecondStepSetupScreen.js`/`SpareCodesScreen.js` are real registered screens despite their
 * own web counterparts (`SecondStepSetup.jsx`/`SpareCodes.jsx`) being inline panels --
 * "inline-on-web becomes a registered separate screen on phone" has been this feature's own rule
 * throughout.
 *
 * This file is rewritten to that conventional shape:
 * - `DownloadMemoriesScreen` takes a `navigation` prop and renders ONLY the full "Download my
 *   memories" page (the offer page, preparing/ready/failed states, the password-first flow) -- it
 *   does not render the Settings row itself. It needs no `route` params: unlike
 *   `SecondStepManageScreen.js`, it has no variant modes.
 * - A "‹ Settings" header/back-link (testID `back`) wired to `navigation.goBack()`, matching
 *   `SecondStepSetupScreen.test.js`'s own `back` convention (itself matching
 *   `ChangePasswordScreen.js`/`SpareCodesScreen.js`).
 * - The row's own content/position tests move to the new, separate
 *   `SettingsScreen.downloadMemories.test.js`, mirroring `SettingsScreen.secondStep.test.js`'s own
 *   pattern: it tests that `SettingsScreen.js` shows the row (after "Two-step sign-in", before
 *   "Log Out", per `a-p-dl-row.jpg`) and that tapping it calls
 *   `navigation.navigate('DownloadMemories')` -- the same "drop the trailing `Screen`"
 *   route-naming convention `AppNavigator.js` already uses for `SecondStepSetupScreen.js` ->
 *   `'SecondStepSetup'`.
 * - Everything else below -- the password gate, `DownloadsApi`'s plain-`Error` shape,
 *   `Linking.openURL`, no live polling, the exact wording -- carries over unchanged from the
 *   original RED file; only the mount mechanics (a `navigation` prop instead of an internal row
 *   press) and the "leave and return" test changed, the latter now a real unmount/remount of the
 *   screen instance, since a registered screen's state is not preserved locally -- it must
 *   re-fetch via `getCurrent` on every mount, never a cache carried between instances.
 *
 * ## FR-016's password gate is read via `useAuth().getPasswordState()`
 *
 * (`{ hasPassword, signInWith }`) -- this platform's own existing convention for the identical
 * question (`ChangePasswordScreen.js`, `SecondStepManageScreen.js`), not `authService.getPasswordState()`
 * the way the web panel reads it, and not a second way of asking invented for this screen.
 *
 * ## Resolving "Before You Begin": no client-side 15-minute check
 *
 * The brief asks to check whether a no-password account's "signed in within 15 minutes" rule is
 * decided on the phone or the server. It is entirely server-side: `authTime` is a JWT claim
 * stamped by Auth at every real sign-in (plan.md, research.md R6a) and is read by the **Hub**, off
 * the caller's own token, when it handles `POST downloads` -- it is never decoded or exposed to
 * either client. `AuthContext.js` has no `authTime` field of any kind (checked). So this screen
 * does the same thing the already-reviewed-clean web panel does: for a no-password account,
 * pressing "Prepare my download" calls `requestDownload({ password: undefined })` directly, with
 * no client-side clock check at all, and the *only* thing that distinguishes "recent enough" from
 * "too long ago" is whether the Hub answers 202 or 403 `recent_sign_in_required`. That 403 is
 * surfaced here as a "sign in again" message, never an automatic redirect (same reasoning the web
 * panel's own header gives: redirecting through navigation is a bigger architectural choice than a
 * RED test file should assume).
 *
 * ## DownloadsApi's errors are plain `Error`s, not a class
 *
 * Unlike the web's `services/downloadsService.js` (which wraps failures in a named `DownloadsError`
 * class), this platform's `api/DownloadsApi.js` throws a plain `Error` carrying `.status`, `.code`
 * (from the Hub's `reason` field), `.data` (the whole body, so a 409's `state` is reachable at
 * `.data.state`) and `.retryAfter` (the passed-through header) -- confirmed by reading
 * `DownloadsApi.js` and its own test file. The `apiError` helper below builds exactly that shape;
 * there is no class to import or mock.
 *
 * ## Download opens through `Linking.openURL`, not `window.open`
 *
 * This platform's own existing "open a link" convention (`SecondStepSetupScreen.js`'s "Open
 * authenticator app", `HelpScreen.js`, `SettingsScreen.js`'s privacy/terms links), asserted the
 * same way those screens' own tests do (`jest.spyOn(Linking, 'openURL')`).
 *
 * ## No in-page live polling is pinned here
 *
 * FR-009 only requires finding the *real* state again on return, not an auto-refreshing timer
 * while the page stays open in the foreground (the web panel adds one anyway, as a UX nicety, but
 * tasks.md's own line for this task does not ask for it on the phone, and nothing in FR-009's text
 * requires it). The "leave and return" test below covers FR-009 directly: unmount the screen (the
 * back link, then the stack discarding this instance), change what `getCurrent` would now report,
 * mount a fresh instance (as a fresh navigation to the same route would) and check the new real
 * state is what shows -- never a timer. T060 remains free to add a poll; this suite neither
 * requires nor forbids one.
 *
 * ## Wording
 *
 * `spec.md`'s own Acceptance Scenarios fix two exact phrases verbatim: "We're getting it ready"
 * (Scenario 2) and "Your download is ready" (Scenario 3) -- used in regex form below only to
 * tolerate a straight vs. curly apostrophe, not because the wording itself is uncertain. The
 * task line itself fixes two more: `try_later` -> "try again in 10 minutes", `too_many_attempts`
 * -> "Try again in a few minutes" -- these must stay distinguishable (never collapsed into one
 * generic "try again" string). Every other message
 * (`WRONG_PASSWORD_MESSAGE`, the no-password "sign in again" wording, the failed-download message)
 * reuses the web panel's own exact wording verbatim where nothing forces the two platforms to
 * disagree, the same convention `SecondStepSetupScreen.test.js` already follows for its own
 * `SETUP_MESSAGES` -- a reasonable implementation choice of different exact wording for these
 * particular strings would not itself be a defect, so they are matched loosely (`toMatch`, not
 * `toContain`) except where the task line itself fixes the words.
 *
 * ## TestIDs pinned here (for T060)
 *
 * `back` (the page's "‹ Settings" link, matching `SecondStepSetupScreen.js`/`ChangePasswordScreen.js`/
 * `SpareCodesScreen.js`'s own `back` convention), `download-memories-prepare` (the one "Prepare my
 * download" call-to-action -- opens the password form for an account with a password, or calls
 * `requestDownload` directly for one without), `download-memories-password` (the password
 * `TextInput`, shown only for an account with a password), `download-memories-submit` (the
 * password form's own "Prepare my download" button), `download-memories-cancel`,
 * `download-memories-download` (the ready state's Download button), `download-memories-prepare-again`
 * (the failed state's retry button). `download-memories-row` is dropped from this file -- it is now
 * `SettingsScreen.downloadMemories.test.js`'s own concern, asserted by text, not testID, matching
 * `SettingsScreen.secondStep.test.js`'s own convention for its Settings rows.
 */
jest.setTimeout(30000);

const mockRequestDownload = jest.fn();
const mockGetCurrent = jest.fn();
const mockGetDownloadLink = jest.fn();
jest.mock('../../api/DownloadsApi', () => ({
  __esModule: true,
  requestDownload: (...args) => mockRequestDownload(...args),
  getCurrent: (...args) => mockGetCurrent(...args),
  getDownloadLink: (...args) => mockGetDownloadLink(...args),
  default: {
    requestDownload: (...args) => mockRequestDownload(...args),
    getCurrent: (...args) => mockGetCurrent(...args),
    getDownloadLink: (...args) => mockGetDownloadLink(...args),
  },
}));

const mockGetPasswordState = jest.fn();
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ getPasswordState: mockGetPasswordState }),
}));

import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Linking } from 'react-native';

import DownloadMemoriesScreen from '../DownloadMemoriesScreen';

const leaves = (n) => (n == null ? [] : typeof n === 'string' ? [n]
  : Array.isArray(n) ? n.flatMap(leaves) : leaves(n.children));
const texts = (r) => leaves(r.toJSON()).join('');
const byId = (r, id) => r.root.findByProps({ testID: id });
const tryById = (r, id) => { try { return byId(r, id); } catch { return null; } };
const isDisabled = (node) => !!(node.props.disabled || node.props.accessibilityState?.disabled);
const progressBars = (r) => r.root.findAll((node) => node.props?.accessibilityRole === 'progressbar');

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

const mockGoBack = jest.fn();
const mockNavigate = jest.fn();

/** Mounts the screen as the navigator would, with a real `navigation` prop, and settles the two
 *  reads mount kicks off (`getCurrent` for FR-009, `getPasswordState` for FR-016's gate). */
async function mount() {
  let r;
  await act(async () => {
    r = TestRenderer.create(
      <DownloadMemoriesScreen navigation={{ goBack: mockGoBack, navigate: mockNavigate }} />,
    );
  });
  await flush();
  return r;
}

const typeInto = async (r, id, value) => {
  await act(async () => { byId(r, id).props.onChangeText(value); });
};
const press = async (r, id) => {
  await act(async () => { await byId(r, id).props.onPress(); });
};

/** Mounts, then (for an account with a password) presses "Prepare my download" to reveal the
 *  password form -- mirrors `DownloadMemoriesPanel.test.jsx`'s own `openPrepareForm`. */
async function openPrepareForm() {
  const r = await mount();
  await press(r, 'download-memories-prepare');
  return r;
}

/** Builds the exact error shape `DownloadsApi.js`'s `throwForFailure` throws: a plain `Error`
 *  with `.status`, `.code` (the Hub's `reason`), `.data` (the whole body) and, when given,
 *  `.retryAfter` (the passed-through header). */
function apiError(status, code, extra = {}) {
  const err = new Error(code || `Request failed with status ${status}`);
  err.status = status;
  err.code = code ?? null;
  err.data = { reason: code, ...extra };
  if (extra.retryAfter !== undefined) err.retryAfter = extra.retryAfter;
  return err;
}

const WITH_PASSWORD = { hasPassword: true, signInWith: [] };
const NO_PASSWORD = { hasPassword: false, signInWith: ['google'] };

// A whole number of binary MB, so the size assertion doesn't depend on T060's rounding rule --
// the same trick `DownloadMemoriesPanel.test.jsx` already uses for its own size fixture.
const READY_SIZE_BYTES = 500 * 1024 * 1024;

const READY_STATE = {
  id: 'dl-1', state: 'ready', size: READY_SIZE_BYTES, expiresAt: '2027-01-02T00:00:00Z',
};
const PREPARING_STATE = { id: 'dl-1', state: 'preparing' };
const FAILED_STATE = { id: 'dl-1', state: 'failed', error: 'could_not_prepare' };

const WRONG_PASSWORD_MESSAGE = 'That is not your current password.';

beforeEach(() => {
  jest.clearAllMocks();
  mockGetPasswordState.mockResolvedValue(WITH_PASSWORD);
  mockGetCurrent.mockResolvedValue(null);
});

describe('the back link (a-p-dl-page)', () => {
  it('shows "‹ Settings" and calls navigation.goBack()', async () => {
    const r = await mount();

    expect(texts(r)).toContain('‹ Settings');
    await press(r, 'back');

    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });
});

describe('mounting: reads the account state before showing anything (never guesses a default)', () => {
  it('shows nothing conclusive while getCurrent is still in flight', async () => {
    mockGetCurrent.mockReturnValue(new Promise(() => {})); // never resolves
    const r = await mount();

    expect(texts(r)).not.toMatch(/what is included/i);
    expect(tryById(r, 'download-memories-prepare')).toBeNull();
    expect(texts(r)).not.toMatch(/getting it ready/i);
  });
});

describe('the page, nothing prepared yet (a-p-dl-page, Acceptance Scenario 1)', () => {
  it('says what is included (all three facts) and offers "Prepare my download"', async () => {
    const r = await mount();

    expect(texts(r)).toMatch(/what is included/i);
    expect(texts(r)).toMatch(/your memories, with their words/i);
    expect(texts(r)).toMatch(/your photos and videos/i);
    expect(texts(r)).toMatch(/people and places/i);
    expect(() => byId(r, 'download-memories-prepare')).not.toThrow();
  });

  it('calls getCurrent exactly once per mount', async () => {
    await mount();
    expect(mockGetCurrent).toHaveBeenCalledTimes(1);
  });
});

describe('"Prepare my download" asks for the password first (FR-016, an account with a password)', () => {
  it('shows a password box before anything is requested', async () => {
    const r = await openPrepareForm();

    expect(() => byId(r, 'download-memories-password')).not.toThrow();
    expect(mockRequestDownload).not.toHaveBeenCalled();
  });

  it('is disabled until a password is typed, and submits it to requestDownload', async () => {
    mockRequestDownload.mockResolvedValue({ id: 'dl-1', state: 'preparing' });
    const r = await openPrepareForm();

    expect(isDisabled(byId(r, 'download-memories-submit'))).toBe(true);

    await typeInto(r, 'download-memories-password', 'hunter2');
    expect(isDisabled(byId(r, 'download-memories-submit'))).toBe(false);

    await press(r, 'download-memories-submit');

    expect(mockRequestDownload).toHaveBeenCalledTimes(1);
    expect(mockRequestDownload).toHaveBeenCalledWith({ password: 'hunter2' });
  });

  it('a wrong password (403 wrong_password) shows a message and stays on the form', async () => {
    mockRequestDownload.mockRejectedValue(apiError(403, 'wrong_password'));
    const r = await openPrepareForm();

    await typeInto(r, 'download-memories-password', 'nope');
    await press(r, 'download-memories-submit');

    expect(texts(r)).toContain(WRONG_PASSWORD_MESSAGE);
    expect(() => byId(r, 'download-memories-password')).not.toThrow();
  });

  it('"Cancel" returns to the offer view without calling requestDownload', async () => {
    const r = await openPrepareForm();
    await typeInto(r, 'download-memories-password', 'hunter2');

    await press(r, 'download-memories-cancel');

    expect(tryById(r, 'download-memories-password')).toBeNull();
    expect(() => byId(r, 'download-memories-prepare')).not.toThrow();
    expect(mockRequestDownload).not.toHaveBeenCalled();
  });
});

describe('no password on the account (FR-016 -- skips the password box, server decides recency)', () => {
  beforeEach(() => {
    mockGetPasswordState.mockResolvedValue(NO_PASSWORD);
  });

  it('"Prepare my download" asks for the download directly -- no password field at all', async () => {
    mockRequestDownload.mockResolvedValue({ id: 'dl-1', state: 'preparing' });
    const r = await mount();

    expect(tryById(r, 'download-memories-password')).toBeNull();
    await press(r, 'download-memories-prepare');

    expect(mockRequestDownload).toHaveBeenCalledTimes(1);
    expect(mockRequestDownload).toHaveBeenCalledWith({ password: undefined });
  });

  it('a stale sign-in (403 recent_sign_in_required) tells the person to sign in again', async () => {
    mockRequestDownload.mockRejectedValue(apiError(403, 'recent_sign_in_required'));
    const r = await mount();

    await press(r, 'download-memories-prepare');

    expect(texts(r)).toMatch(/sign in again/i);
  });
});

describe('preparing (a-p-dl-preparing, Acceptance Scenario 2): no progress figures, ever', () => {
  it('shows "We\'re getting it ready", with no email and no progress figures of any kind', async () => {
    mockRequestDownload.mockResolvedValue({ id: 'dl-1', state: 'preparing' });
    const r = await openPrepareForm();
    await typeInto(r, 'download-memories-password', 'hunter2');

    await press(r, 'download-memories-submit');

    expect(texts(r)).toMatch(/we.?re getting it ready/i);
    expect(texts(r)).not.toMatch(/email/i);
    // The picture (a-p-dl-preparing.jpg) draws a progress bar and "Preparing 1,240 photos and 36
    // videos" -- the spec's own override explicitly rules both out (no progress bar, no progress
    // figures): neither a percentage, nor a photo/video count, nor an actual progress-bar element.
    expect(texts(r)).not.toMatch(/%/);
    expect(texts(r)).not.toMatch(/\d[\d,]*\s*(photo|video)/i);
    expect(progressBars(r).length).toBe(0);
  });

  it('no way to start a second download while one is already preparing', async () => {
    mockGetCurrent.mockResolvedValue(PREPARING_STATE);
    const r = await mount();

    expect(texts(r)).toMatch(/we.?re getting it ready/i);
    expect(tryById(r, 'download-memories-prepare')).toBeNull();
  });

  it('leaving the page and coming back shows "We\'re getting it ready" straight away (FR-009)', async () => {
    const r1 = await mount(); // navigated to -- offer view first, nothing prepared yet
    expect(() => byId(r1, 'download-memories-prepare')).not.toThrow();

    await press(r1, 'back'); // "leaves" the page
    expect(mockGoBack).toHaveBeenCalledTimes(1);
    await act(async () => { r1.unmount(); }); // the stack discards this screen instance

    mockGetCurrent.mockResolvedValue(PREPARING_STATE); // the real state by the time they return
    const r2 = await mount(); // navigated to again -- a fresh instance, nothing cached locally

    expect(texts(r2)).toMatch(/we.?re getting it ready/i);
    expect(mockGetCurrent).toHaveBeenCalledTimes(2); // read again on return, never cached
  });

  it('a too-many-attempts refusal (429 too_many_attempts) says to try again in a few minutes', async () => {
    mockRequestDownload.mockRejectedValue(apiError(429, 'too_many_attempts', { retryAfter: '900' }));
    const r = await openPrepareForm();
    await typeInto(r, 'download-memories-password', 'hunter2');

    await press(r, 'download-memories-submit');

    expect(texts(r)).toMatch(/try again in a few minutes/i);
  });

  it('a too-soon retry after a failed one (429 try_later) says to try again in 10 minutes', async () => {
    mockRequestDownload.mockRejectedValue(apiError(429, 'try_later'));
    const r = await openPrepareForm();
    await typeInto(r, 'download-memories-password', 'hunter2');

    await press(r, 'download-memories-submit');

    expect(texts(r)).toMatch(/try again in 10 minutes/i);
  });

  it('try_later and too_many_attempts show genuinely different messages, never one generic string', async () => {
    mockRequestDownload.mockRejectedValueOnce(apiError(429, 'try_later'));
    const r1 = await openPrepareForm();
    await typeInto(r1, 'download-memories-password', 'hunter2');
    await press(r1, 'download-memories-submit');
    const tryLaterText = texts(r1);

    mockRequestDownload.mockRejectedValueOnce(apiError(429, 'too_many_attempts', { retryAfter: '900' }));
    const r2 = await openPrepareForm();
    await typeInto(r2, 'download-memories-password', 'hunter2');
    await press(r2, 'download-memories-submit');
    const tooManyText = texts(r2);

    expect(tryLaterText).toMatch(/try again in 10 minutes/i);
    expect(tryLaterText).not.toMatch(/try again in a few minutes/i);
    expect(tooManyText).toMatch(/try again in a few minutes/i);
    expect(tooManyText).not.toMatch(/try again in 10 minutes/i);
  });

  it('a 409 download_in_progress on submit shows the real in-progress state, not an error', async () => {
    mockRequestDownload.mockRejectedValue(apiError(409, 'download_in_progress', { state: 'preparing' }));
    const r = await openPrepareForm();
    await typeInto(r, 'download-memories-password', 'hunter2');

    await press(r, 'download-memories-submit');

    expect(texts(r)).toMatch(/we.?re getting it ready/i);
    expect(tryById(r, 'download-memories-password')).toBeNull();
  });
});

describe('ready (a-p-dl-ready, Acceptance Scenario 3)', () => {
  beforeEach(() => {
    mockGetCurrent.mockResolvedValue(READY_STATE);
  });

  it('shows "Your download is ready", its size, that it is kept for one day, and a Download button', async () => {
    const r = await mount();

    expect(texts(r)).toMatch(/your download is ready/i);
    expect(texts(r)).toMatch(/500\s*mb/i);
    expect(texts(r)).toMatch(/one day/i);
    expect(() => byId(r, 'download-memories-download')).not.toThrow();
  });

  it('offers no way to start a second download while one is ready', async () => {
    const r = await mount();

    expect(tryById(r, 'download-memories-prepare')).toBeNull();
    expect(tryById(r, 'download-memories-prepare-again')).toBeNull();
  });

  it('Download asks for a fresh link every press -- never a cached one -- and opens it', async () => {
    jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    mockGetDownloadLink.mockResolvedValueOnce({ url: 'https://cdn.test/signed-1', validMinutes: 15 });
    const r = await mount();

    await press(r, 'download-memories-download');
    expect(mockGetDownloadLink).toHaveBeenCalledTimes(1);
    expect(mockGetDownloadLink).toHaveBeenCalledWith('dl-1');
    expect(Linking.openURL).toHaveBeenCalledWith('https://cdn.test/signed-1');

    mockGetDownloadLink.mockResolvedValueOnce({ url: 'https://cdn.test/signed-2', validMinutes: 15 });
    await press(r, 'download-memories-download');

    expect(mockGetDownloadLink).toHaveBeenCalledTimes(2);
    expect(Linking.openURL).toHaveBeenCalledWith('https://cdn.test/signed-2');
  });
});

describe('failed (Acceptance Scenario 5 -- "a failed one says so and can be started again")', () => {
  beforeEach(() => {
    mockGetCurrent.mockResolvedValue(FAILED_STATE);
  });

  it('says clearly that it failed and offers to prepare again', async () => {
    const r = await mount();

    expect(texts(r)).toMatch(/couldn.?t prepare|could not prepare|failed/i);
    expect(() => byId(r, 'download-memories-prepare-again')).not.toThrow();
  });

  it('"Prepare again" returns to the offer view, asking for proof afresh like the first attempt', async () => {
    const r = await mount();

    await press(r, 'download-memories-prepare-again');

    expect(() => byId(r, 'download-memories-prepare')).not.toThrow();
    expect(mockRequestDownload).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Whole-branch review fix (Important 6), reproduced live: a failed mount read left a
// permanently blank page. The mount effect awaited `Promise.all([getCurrent(),
// getPasswordState()])` with no `try`/`catch`, so a rejection (offline, a 5xx) skipped
// `setLoading(false)` entirely -- the screen stayed in its loading branch for ever, which
// renders the header and nothing else: no message, no spinner, no way to try again, and no way
// to tell it apart from a read still in flight. Only leaving the screen and coming back could
// clear it.
//
// Handled the way `ChangePasswordScreen.js` already handles its own failed mount read (the
// sibling screen one row up in the same Settings group): its exact `testID="retry"` /
// "Try again" button and the same "couldn't ... just now. Try again." wording shape.
// ---------------------------------------------------------------------------

describe('a failed mount read says so and can be tried again (review fix, Important 6)', () => {
  it('shows a message and a "Try again" button when getCurrent rejects, never a blank page', async () => {
    mockGetCurrent.mockRejectedValue(new Error('offline'));
    const r = await mount();

    expect(texts(r)).toMatch(/couldn't|could not/i);
    expect(texts(r)).toContain('Try again');
    expect(tryById(r, 'retry')).not.toBeNull();
    // Not stuck in the loading branch, which renders the header and nothing else.
    expect(texts(r)).not.toMatch(/what is included/i);
  });

  it('shows the same when getPasswordState rejects -- either read failing is a failed read', async () => {
    mockGetPasswordState.mockRejectedValue(new Error('500'));
    const r = await mount();

    expect(texts(r)).toContain('Try again');
    expect(tryById(r, 'retry')).not.toBeNull();
  });

  it('"Try again" re-reads both, and shows the real page once they succeed', async () => {
    mockGetCurrent.mockRejectedValueOnce(new Error('offline'));
    const r = await mount();
    expect(tryById(r, 'retry')).not.toBeNull();

    mockGetCurrent.mockResolvedValue(null);
    mockGetPasswordState.mockResolvedValue(WITH_PASSWORD);
    await press(r, 'retry');

    expect(mockGetCurrent).toHaveBeenCalledTimes(2);
    expect(mockGetPasswordState).toHaveBeenCalledTimes(2);
    expect(tryById(r, 'retry')).toBeNull();
    expect(texts(r)).toMatch(/what is included/i);
    expect(tryById(r, 'download-memories-prepare')).not.toBeNull();
  });

  it('"Try again" on a still-failing read shows the message again, not a blank page', async () => {
    mockGetCurrent.mockRejectedValue(new Error('offline'));
    const r = await mount();

    await press(r, 'retry');

    expect(mockGetCurrent).toHaveBeenCalledTimes(2);
    expect(texts(r)).toContain('Try again');
    expect(tryById(r, 'retry')).not.toBeNull();
  });

  it('"Try again" finds a download that was already prepared while the read was failing', async () => {
    mockGetCurrent.mockRejectedValueOnce(new Error('offline'));
    const r = await mount();

    mockGetCurrent.mockResolvedValue(READY_STATE);
    await press(r, 'retry');

    expect(texts(r)).toMatch(/your download is ready/i);
    expect(tryById(r, 'download-memories-download')).not.toBeNull();
  });

  it('still shows nothing conclusive, and no error, while the reads are merely slow', async () => {
    mockGetCurrent.mockReturnValue(new Promise(() => {}));
    const r = await mount();

    expect(texts(r)).not.toContain('Try again');
    expect(tryById(r, 'retry')).toBeNull();
  });
});
