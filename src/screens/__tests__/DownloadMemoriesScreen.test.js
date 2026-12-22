/**
 * DownloadMemoriesScreen (feature 074, specs/074-settings-rest, User Story 3: "Download my
 * memories").
 *
 * 074 T059 (RED). `DownloadMemoriesScreen.js` does not exist yet -- it is built in T060. Every
 * test below is expected to fail with "Cannot find module" until then.
 *
 * Covers FR-007 ("...prepare a zip of the person's own memories...inside the app, with no email,
 * kept for one day, one at a time"), FR-009 ("A person MUST be able to leave the download page
 * while it is prepared and find its state when they return"), FR-016 (the password gate, with its
 * no-password/15-minute carve-out) and SC-003 (`a-p-dl-row`, `a-p-dl-page`, `a-p-dl-preparing`,
 * `a-p-dl-ready`).
 *
 * ## This is the exact phone mirror of the already-built, reviewed-clean web pair
 *
 * `foot-print-web/src/components/privacy/DownloadMemoriesPanel.jsx` (074 T042) resolved the same
 * spec/prototype shape question this screen has, and its own test file
 * (`DownloadMemoriesPanel.test.jsx`, T041) is the closest model for this one's coverage. This file
 * follows its resolved shape rather than inventing a new one:
 *
 * - **One self-contained component, no navigation prop.** `tasks.md` assigns this feature exactly
 *   one phone file (`DownloadMemoriesScreen.js`), and the task line names "the row in the Account
 *   group" as part of *this* task's own coverage -- not `SettingsScreen.secondStep.test.js`
 *   territory, and this task must not modify `SettingsScreen.js` or its own already-reviewed test
 *   files. So, like the web panel, this component owns an internal row<->page toggle itself
 *   (`SettingsScreen.js`'s other Settings screens -- `SecondStepSetupScreen`, `SpareCodesScreen` --
 *   are separate full-screen routes reached by `navigation.navigate`; this one is not, the same
 *   deliberate departure the web panel already made from `SecondStepSetup`/`SpareCodes` there).
 *   T060 is expected to mount it inline in `SettingsScreen.js`'s Account group, after "Two-step
 *   sign-in" and before "Log Out" (a-p-dl-row.jpg) -- but proving that exact DOM order against the
 *   real neighbouring rows means rendering inside `SettingsScreen.js`, which this task does not
 *   touch. That ordering is therefore left for T060 to satisfy and a future `SettingsScreen` test
 *   to confirm; this file only pins the row's own content and behaviour in isolation.
 * - **The row never reads anything on mount** -- static text and a press target -- matching
 *   `a-p-dl-row.jpg` exactly. Only pressing it triggers a read, and nothing renders (never a
 *   guessed default) until both `getCurrent()` (FR-009 -- is one already prepared or preparing?)
 *   and `getPasswordState()` (FR-016's gate) resolve.
 * - **FR-016's password gate is read via `useAuth().getPasswordState()`** (`{ hasPassword,
 *   signInWith }`) -- this platform's own existing convention for the identical question
 *   (`ChangePasswordScreen.js`, `SecondStepManageScreen.js`), not `authService.getPasswordState()`
 *   the way the web panel reads it, and not a second way of asking invented for this screen.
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
 * requires it). The "leave and return" tests below cover FR-009 directly: close the page (the back
 * link), change what `getCurrent` would now report, reopen, and check the new real state is what
 * shows -- never a timer. T060 remains free to add a poll; this suite neither requires nor forbids
 * one.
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
 * `download-memories-row` (the closed row, press to open), `back` (the open page's "‹ Settings"
 * link, matching `ChangePasswordScreen.js`/`SpareCodesScreen.js`'s own `back` convention),
 * `download-memories-prepare` (the one "Prepare my download" call-to-action -- opens the password
 * form for an account with a password, or calls `requestDownload` directly for one without),
 * `download-memories-password` (the password `TextInput`, shown only for an account with a
 * password), `download-memories-submit` (the password form's own "Prepare my download" button),
 * `download-memories-cancel`, `download-memories-download` (the ready state's Download button),
 * `download-memories-prepare-again` (the failed state's retry button).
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

async function mount() {
  let r;
  await act(async () => {
    r = TestRenderer.create(<DownloadMemoriesScreen />);
  });
  return r;
}

const typeInto = async (r, id, value) => {
  await act(async () => { byId(r, id).props.onChangeText(value); });
};
const press = async (r, id) => {
  await act(async () => { await byId(r, id).props.onPress(); });
};

/** Opens the page from the closed row and settles the two reads `handleOpen` kicks off. */
async function openPage(r) {
  await press(r, 'download-memories-row');
  await flush();
}

/** `mount()` then `openPage()`, the common starting point for most describe blocks below. */
async function mountOpen() {
  const r = await mount();
  await openPage(r);
  return r;
}

/** Opens the page, then (for an account with a password) presses "Prepare my download" to reveal
 *  the password form -- mirrors `DownloadMemoriesPanel.test.jsx`'s own `openPrepareForm`. */
async function openPrepareForm() {
  const r = await mountOpen();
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

describe('the row (a-p-dl-row): the Account group entry, Acceptance Scenario 1', () => {
  it('shows "Download my memories" and what it is for, without reading anything', async () => {
    const r = await mount();

    expect(texts(r)).toMatch(/download my memories/i);
    expect(texts(r)).toMatch(/get a copy of everything you saved/i);
    expect(() => byId(r, 'download-memories-row')).not.toThrow();
    expect(mockGetCurrent).not.toHaveBeenCalled();
    expect(mockGetPasswordState).not.toHaveBeenCalled();
  });

  it('pressing it reads the account state before showing anything (never guesses a default)', async () => {
    mockGetCurrent.mockReturnValue(new Promise(() => {})); // never resolves
    const r = await mount();

    await press(r, 'download-memories-row');

    expect(texts(r)).not.toMatch(/what is included/i);
    expect(tryById(r, 'download-memories-prepare')).toBeNull();
    expect(texts(r)).not.toMatch(/getting it ready/i);
  });
});

describe('the page, nothing prepared yet (a-p-dl-page, Acceptance Scenario 1)', () => {
  it('says what is included (all three facts) and offers "Prepare my download"', async () => {
    const r = await mountOpen();

    expect(texts(r)).toMatch(/what is included/i);
    expect(texts(r)).toMatch(/your memories, with their words/i);
    expect(texts(r)).toMatch(/your photos and videos/i);
    expect(texts(r)).toMatch(/people and places/i);
    expect(() => byId(r, 'download-memories-prepare')).not.toThrow();
  });

  it('calls getCurrent exactly once per Open', async () => {
    await mountOpen();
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
    const r = await mountOpen();

    expect(tryById(r, 'download-memories-password')).toBeNull();
    await press(r, 'download-memories-prepare');

    expect(mockRequestDownload).toHaveBeenCalledTimes(1);
    expect(mockRequestDownload).toHaveBeenCalledWith({ password: undefined });
  });

  it('a stale sign-in (403 recent_sign_in_required) tells the person to sign in again', async () => {
    mockRequestDownload.mockRejectedValue(apiError(403, 'recent_sign_in_required'));
    const r = await mountOpen();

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
    const r = await mountOpen();

    expect(texts(r)).toMatch(/we.?re getting it ready/i);
    expect(tryById(r, 'download-memories-prepare')).toBeNull();
  });

  it('leaving the page and coming back shows "We\'re getting it ready" straight away (FR-009)', async () => {
    const r = await mountOpen(); // offer view first -- nothing prepared yet
    expect(() => byId(r, 'download-memories-prepare')).not.toThrow();

    await press(r, 'back'); // "leaves" the page
    expect(tryById(r, 'download-memories-prepare')).toBeNull();
    expect(() => byId(r, 'download-memories-row')).not.toThrow();

    mockGetCurrent.mockResolvedValue(PREPARING_STATE); // the real state by the time they return
    await openPage(r);

    expect(texts(r)).toMatch(/we.?re getting it ready/i);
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
    const r = await mountOpen();

    expect(texts(r)).toMatch(/your download is ready/i);
    expect(texts(r)).toMatch(/500\s*mb/i);
    expect(texts(r)).toMatch(/one day/i);
    expect(() => byId(r, 'download-memories-download')).not.toThrow();
  });

  it('offers no way to start a second download while one is ready', async () => {
    const r = await mountOpen();

    expect(tryById(r, 'download-memories-prepare')).toBeNull();
    expect(tryById(r, 'download-memories-prepare-again')).toBeNull();
  });

  it('Download asks for a fresh link every press -- never a cached one -- and opens it', async () => {
    jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    mockGetDownloadLink.mockResolvedValueOnce({ url: 'https://cdn.test/signed-1', validMinutes: 15 });
    const r = await mountOpen();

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
    const r = await mountOpen();

    expect(texts(r)).toMatch(/couldn.?t prepare|could not prepare|failed/i);
    expect(() => byId(r, 'download-memories-prepare-again')).not.toThrow();
  });

  it('"Prepare again" returns to the offer view, asking for proof afresh like the first attempt', async () => {
    const r = await mountOpen();

    await press(r, 'download-memories-prepare-again');

    expect(() => byId(r, 'download-memories-prepare')).not.toThrow();
    expect(mockRequestDownload).not.toHaveBeenCalled();
  });
});
