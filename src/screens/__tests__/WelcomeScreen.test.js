/**
 * WelcomeScreen (074 T061, RED, US4, FR-010, FR-011, SC-005).
 *
 * `src/screens/WelcomeScreen.js` does not exist yet -- it is built in T062. Every test below is
 * expected to fail with "Cannot find module '../WelcomeScreen'" until then. The sibling file,
 * `navigation/__tests__/AppNavigator.welcome.test.js`, covers the gate wired into `AppNavigator.js`
 * (placement beside `PrivacyQuestionsGate`, the real round trip to the real `Capture` screen, and
 * the underlying app staying mounted) -- this file is the screen's own deep behaviour in isolation,
 * the same split `DownloadMemoriesScreen.test.js`/`AppNavigator.capture.test.js` already use for T059/T030.
 *
 * Covers spec.md User Story 4's Acceptance Scenarios 1-5, FR-010, FR-011, SC-005, and the Edge
 * Case ("Welcome step 3's email box rejects an address that is not an email and a person's own
 * address, and says why; the request follows the same blocking rules as the Family page").
 *
 * **Assumptions about the component's shape, flagged for T062 to confirm or adjust (the same
 * disclaimer convention `DownloadMemoriesScreen.test.js`/`WelcomeSteps.test.jsx` (web, T043) already
 * carry for their own shape assumptions):**
 *
 *   - Unlike web, where the gate (`WelcomeGate.jsx`) and the three steps (`WelcomeSteps.jsx`) are
 *     two files, `tasks.md`'s own file list for this task names exactly one file,
 *     `screens/WelcomeScreen.js` -- so this platform's version owns both jobs itself, the same way
 *     `PrivacyQuestionsGate.js` owns both "read what is due" and "show the right question" in one
 *     component. `WelcomeScreen` reads its own pending status on mount (`WelcomeApi.getStatus()`)
 *     and renders nothing at all until it knows the answer -- never a guessed default.
 *   - **Fails open (shows nothing) when the status cannot be read at all** (`getStatus()` rejects) --
 *     not in spec.md, which says nothing about this failure mode; a judgement call for consistency
 *     with the general principle of never showing a guessed default: an unreadable status is
 *     withheld, the same as an unresolved one, rather than risking a welcome shown to someone it was
 *     already marked done for. Flagged here alongside the other assumptions for T062 to confirm or
 *     adjust.
 *   - It is rendered unconditionally authenticated-only, as a sibling overlay beside
 *     `PrivacyQuestionsGate` (`plan.md`: "welcome gate beside PrivacyQuestionsGate"), never a
 *     registered `Stack.Screen` and never wrapping the app's own routes -- the same reason
 *     `AppNavigator.js`'s own comment gives, immediately above where `PrivacyQuestionsGate` is
 *     rendered (`:506`): "Over the app, not instead of it". (Not `PrivacyQuestionsGate.js`'s own
 *     doc comment -- corrected here; the claim itself still holds.) It therefore needs no
 *     `navigation` prop for itself (it never calls `goBack`/pushes itself anywhere) -- see below for
 *     the one thing it *does* need navigation for.
 *   - It takes a `navigationRef` prop: the same ref `useNavigationContainerRef()` already produces
 *     in `AppNavigator.js` (passed to `NavigationContainer`'s own `ref` and already threaded into
 *     `useStaleLinkRefresh` for an unrelated reason -- see that hook's own JSDoc for the existing
 *     convention of a non-screen component reading/listening on this ref from outside the tree).
 *     Two things ride on it:
 *       (a) **Choose photos** (step 2) calls `navigationRef.current.navigate('Capture', { mode: 'new' })`
 *           -- the exact call this app already uses for every other route into the real add-memory
 *           screen (`CaptureFab.js:37`, `JournalScreen.js:1891`), confirmed by reading those call
 *           sites rather than guessed. This is a real, separate registered screen
 *           (`AppNavigator.js`'s `Capture` route, `presentation: 'fullScreenModal'`), not a stub or
 *           an inline composer -- unlike the web equivalent, which needed a purpose-built
 *           `notifyComposerClosed` bridge (074 T044 fix round, a Critical review finding) precisely
 *           *because* its composer is an overlay with no navigation event of its own. The phone has
 *           no such gap: `CaptureScreen.js` already calls `navigation?.goBack?.()` on every one of
 *           its own close paths (closing with no edit, closing after a save, discarding, deleting
 *           -- read directly at `CaptureScreen.js:1768`, `:2023`, `:1814`, `:1735`), so popping it
 *           off the stack is a real, observable navigation-state change, not a convention this
 *           component has to invent. (Correction: `CaptureScreen.js:2322` also has a
 *           `navigation.navigate(STORY_BACKLOG_ROUTE)` fallback inside `handleBackToList` -- gated
 *           behind `isWriteMode`, which requires `route.params.writeMode === true`. This feature's
 *           own entry path, `{ mode: 'new' }`, is never write mode, so that call is unreachable from
 *           here; it does not contradict the close-path finding above.)
 *       (b) **Resuming at step 3** subscribes once, in an effect, via
 *           `navigationRef.current.addListener('state', handler)` (a real, documented
 *           `NavigationContainerRef` event -- fires on every navigation-state change). The handler
 *           checks `navigationRef.current.getCurrentRoute()?.name`: once "Choose photos" has been
 *           pressed (so this component knows it sent the person to `Capture`) and the current route
 *           is no longer `Capture`, it resumes directly at step 3 -- never step 1 or step 2 --
 *           mirroring web's own two-stage `requestedPhotos`/`reachedJournal` flags
 *           (`WelcomeSteps.jsx`) rather than a single boolean, for the same reason given there: the
 *           away flag is set by the press itself (optimistic), and the return is only recognised
 *           once the state has actually reported leaving `Capture`.
 *           **Flagged explicitly as a judgement call, for T062 to confirm or adjust:**
 *           `navigationRef.addListener('state', ...)` -- a persistent subscription to every
 *           navigation-state change -- has **no exact precedent anywhere else in this app** (checked
 *           directly: nothing else calls `addListener('state', ...)` on this ref). The closest
 *           existing use of the same ref from outside the tree, `useStaleLinkRefresh.js`, is similar
 *           in spirit -- it also reads `navigationRef` imperatively from a non-screen component --
 *           but not identical: it is a one-off poll, calling `navigationRef.getRootState()` once
 *           inside an `AppState` `'change'` listener, not a persistent `navigationRef` event
 *           subscription. Treat this as a specific choice among a few plausible ones, not as the
 *           same primitive this app already uses elsewhere.
 *     This file exercises (a) and (b) directly against a lightweight `navigationRef` stand-in built
 *     from exactly this documented shape (`navigate`, `addListener`, `getCurrentRoute`);
 *     `AppNavigator.welcome.test.js` exercises the same resume with the real navigator and a
 *     `Capture` stand-in whose close button is grounded in the real screen's own `goBack()` call, so
 *     the mechanism is checked from both ends.
 *   - It reads `accessToken` from `useAuth()` directly (`PrivacyQuestionsGate.js`'s own convention),
 *     not a prop, and sends the family request through `RequestsService.sendFamily` -- the exact
 *     call `AddSomeoneSheet.js` already makes for the Family page's own email path -- with no
 *     `relationship`/`customLabel` field, since spec.md's step 3 is "a box 'Add someone by email'"
 *     alone, the same simplification web's `WelcomeSteps.jsx` already made for the identical reason.
 *   - **The task line's own two-case split, read literally (the brief's own wording, not web's
 *     broader one):** (a) a box that is not a parseable email is refused *client-side*, on the
 *     page: `sendFamily` is never called, `markDone` is never called, Start stays enabled and step
 *     3 stays open so the person can fix it. (b) anything `sendFamily` itself rejects with --
 *     including the person's own address, which this platform (unlike web's T043 judgement call)
 *     does **not** pre-check client-side, since neither `AddSomeoneSheet.js` nor
 *     `RequestsService.js` has ever had a client-side self-check here; `self` is already one of
 *     `sendFamily`'s own documented server codes -- is a *server* refusal: shown as a reason
 *     (`sendErrorText`, the Family page's own wording, reused unchanged) but `markDone` still fires
 *     and the welcome still finishes. This is the brief's literal framing ("a bad/invalid email
 *     address is refused client-side... a SERVER-side refusal of a validly-formatted email... shows
 *     the reason... AND the welcome still finishes"), not an invented widening of scope.
 *   - The not-an-email message is pinned as "Enter a valid email address." -- the same judgement
 *     call web's `WelcomeSteps.test.jsx` already made (no quoted wording exists upstream for this),
 *     kept identical cross-platform for no reason stronger than consistency.
 *   - **"Sits after `PrivacyQuestionsGate`"** is read here as more than file placement: while
 *     anything is due on `usePrivacyStatus()` (the same context `PrivacyQuestionsGate.js` itself
 *     reads, already provided by `PrivacyStatusProvider` wrapping the whole tree in
 *     `AppNavigator.js`), `WelcomeScreen` shows nothing at all, even if its own `getStatus()` says
 *     pending -- so the two full-screen overlays, which would otherwise be indistinguishable
 *     siblings at the same `zIndex`, never actually compete for the same frame. This is a
 *     judgement call (plan.md only says "beside", not this precedence), flagged for T062 to
 *     confirm or adjust; `AppNavigator.welcome.test.js` exercises the same thing with the real
 *     `PrivacyQuestionsGate` mounted alongside. This file's own unit tests mount `WelcomeScreen`
 *     with no `PrivacyStatusContext.Provider` above it at all, which is a legitimate standalone
 *     mount (`usePrivacyStatus()` reads `createContext`'s own default value, `{ due: [] }`) --
 *     exactly nothing due, so it never interferes with any test below that isn't about this
 *     specific precedence rule.
 *   - TestIDs pinned here (for T062), following this feature's own `<screen>-<element>` convention
 *     (`download-memories-prepare`, `second-step-setup-continue`): `welcome-overlay` (the outer
 *     container, present only while shown), `welcome-skip`, `welcome-next`, `welcome-back`,
 *     `welcome-start`, `welcome-choose-photos`, `welcome-email` (the `TextInput`), `welcome-error`
 *     (the error line), `welcome-step1-points` (wraps step 1's three-point list), `welcome-dot`
 *     (three of them, `accessibilityState={{ selected: ... }}` marking the active one -- nothing in
 *     spec.md fixes a shape for these, so this is a judgement call like the dots in
 *     `WelcomeSteps.test.jsx`).
 *   - Step 1's three-point list is asserted only by count (three children under
 *     `welcome-step1-points`), not exact wording -- spec.md fixes no literal copy for it, the same
 *     status `WelcomeSteps.test.jsx`'s own step-1 list has.
 *   - The three "who sees" lines are asserted by their leading word (`Only me`/`Family`/`Friends`),
 *     matching `WelcomeSteps.test.jsx`'s own convention, and are checked to carry no `onPress` and
 *     no `accessibilityRole` of `radio`/`checkbox`/`switch` -- the spec's own override of the
 *     picture ("these three... are PLAIN TEXT lines, not interactive radio-button inputs").
 */

const mockGetStatus = jest.fn();
const mockMarkDone = jest.fn();
jest.mock('../../api/WelcomeApi', () => ({
  getStatus: (...args) => mockGetStatus(...args),
  markDone: (...args) => mockMarkDone(...args),
}));

jest.mock('../../services/RequestsService', () => ({ sendFamily: jest.fn() }));

const mockUseAuth = jest.fn();
jest.mock('../../context/AuthContext', () => ({ useAuth: (...args) => mockUseAuth(...args) }));

import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { TextInput } from 'react-native';
import WelcomeScreen from '../WelcomeScreen';
import { sendFamily } from '../../services/RequestsService';
import {
  TOO_MANY_WAITING_TEXT,
  SEND_FAILED_TEXT,
} from '../../components/requests/requestsWording';

const INVALID_EMAIL_TEXT = 'Enter a valid email address.';

const leaves = (n) => (n == null ? [] : typeof n === 'string' ? [n]
  : Array.isArray(n) ? n.flatMap(leaves) : leaves(n.children));
const texts = (r) => leaves(r.toJSON()).join('');
const byId = (r, id) => r.root.findByProps({ testID: id });
const tryById = (r, id) => { try { return byId(r, id); } catch { return null; } };
const allById = (r, id) => r.root.findAllByProps({ testID: id });
const isDisabled = (node) => !!(node.props.disabled || node.props.accessibilityState?.disabled);
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

/** The documented shape of `useNavigationContainerRef()`'s own ref: `navigate`, `addListener`
 *  ('state'), `getCurrentRoute()` -- the same primitives `useStaleLinkRefresh.js` already reads
 *  (`navigationRef.getRootState()`/`.isReady()`) from outside the navigation tree. */
function makeNavigationRef(initialRouteName = 'MainTabs') {
  const stateListeners = [];
  let currentRoute = { name: initialRouteName };
  const current = {
    navigate: jest.fn((name, params) => { currentRoute = { name, params }; }),
    addListener: jest.fn((type, cb) => {
      if (type === 'state') stateListeners.push(cb);
      return jest.fn();
    }),
    getCurrentRoute: jest.fn(() => currentRoute),
    isReady: jest.fn(() => true),
  };
  return {
    current,
    // Test-only helpers, not part of the real ref's API.
    __setRoute: (route) => { currentRoute = route; },
    __fireState: () => { stateListeners.forEach((cb) => cb()); },
  };
}

async function mount(props = {}) {
  const navigationRef = props.navigationRef ?? makeNavigationRef();
  let r;
  await act(async () => {
    r = TestRenderer.create(<WelcomeScreen navigationRef={navigationRef} {...props} />);
  });
  await flush();
  return { r, navigationRef };
}

const press = async (r, id) => { await act(async () => { await byId(r, id).props.onPress(); }); };
const typeInto = async (r, id, value) => { await act(async () => { byId(r, id).props.onChangeText(value); }); };
const toStep2 = async (r) => { await press(r, 'welcome-next'); };
const toStep3 = async (r) => { await press(r, 'welcome-next'); await press(r, 'welcome-next'); };

beforeEach(() => {
  jest.clearAllMocks();
  mockUseAuth.mockReturnValue({ accessToken: 'tok' });
  mockGetStatus.mockResolvedValue({ pending: true });
  mockMarkDone.mockResolvedValue(true);
});

describe('shows only when the account says pending (FR-010, SC-005)', () => {
  it('shows nothing conclusive while getStatus is still in flight', async () => {
    mockGetStatus.mockReturnValue(new Promise(() => {})); // never resolves
    const { r } = await mount();

    expect(texts(r)).not.toContain('Welcome to FootPrint');
    expect(tryById(r, 'welcome-overlay')).toBeNull();
  });

  it('shows step 1 when pending is true', async () => {
    const { r } = await mount();

    expect(() => byId(r, 'welcome-overlay')).not.toThrow();
    expect(texts(r)).toContain('Welcome to FootPrint');
    expect(texts(r)).toContain('1 of 3');
  });

  it('shows nothing when pending is false', async () => {
    mockGetStatus.mockResolvedValue({ pending: false });
    const { r } = await mount();

    expect(tryById(r, 'welcome-overlay')).toBeNull();
  });

  it('fails open (shows nothing) when the status cannot be read', async () => {
    mockGetStatus.mockRejectedValue(Object.assign(new Error('x'), { status: 503 }));
    const { r } = await mount();

    expect(tryById(r, 'welcome-overlay')).toBeNull();
  });

  it('reads getStatus exactly once per mount', async () => {
    await mount();
    expect(mockGetStatus).toHaveBeenCalledTimes(1);
  });
});

describe('step 1: "Welcome to FootPrint", a short list of three points (FR-010)', () => {
  it('shows the title, three points, Skip and Next only -- no Back or Start', async () => {
    const { r } = await mount();

    expect(texts(r)).toContain('Welcome to FootPrint');
    const points = byId(r, 'welcome-step1-points');
    expect(points.children).toHaveLength(3);
    expect(() => byId(r, 'welcome-skip')).not.toThrow();
    expect(() => byId(r, 'welcome-next')).not.toThrow();
    expect(tryById(r, 'welcome-back')).toBeNull();
    expect(tryById(r, 'welcome-start')).toBeNull();
  });

  it('marks the first dot active, of three', async () => {
    const { r } = await mount();

    const dots = allById(r, 'welcome-dot');
    expect(dots).toHaveLength(3);
    expect(dots[0].props.accessibilityState).toEqual({ selected: true });
    expect(dots[1].props.accessibilityState).toEqual({ selected: false });
    expect(dots[2].props.accessibilityState).toEqual({ selected: false });
  });
});

describe('Next/Back move through the three steps', () => {
  it('Next moves to step 2: "Add your first memories", Choose photos, Back appears, no Start', async () => {
    const { r } = await mount();
    await toStep2(r);

    expect(texts(r)).toContain('2 of 3');
    expect(texts(r)).toContain('Add your first memories');
    expect(() => byId(r, 'welcome-choose-photos')).not.toThrow();
    expect(() => byId(r, 'welcome-back')).not.toThrow();
    expect(() => byId(r, 'welcome-next')).not.toThrow();
    expect(tryById(r, 'welcome-start')).toBeNull();
  });

  it('Back from step 2 returns to step 1', async () => {
    const { r } = await mount();
    await toStep2(r);
    await press(r, 'welcome-back');

    expect(texts(r)).toContain('1 of 3');
  });

  it('Next from step 2 moves to step 3: "Add family and friends", Start replaces Next', async () => {
    const { r } = await mount();
    await toStep3(r);

    expect(texts(r)).toContain('3 of 3');
    expect(texts(r)).toContain('Add family and friends');
    expect(() => byId(r, 'welcome-start')).not.toThrow();
    expect(tryById(r, 'welcome-next')).toBeNull();
    expect(() => byId(r, 'welcome-back')).not.toThrow();
  });

  it('Back from step 3 returns to step 2', async () => {
    const { r } = await mount();
    await toStep3(r);
    await press(r, 'welcome-back');

    expect(texts(r)).toContain('2 of 3');
  });
});

describe('step 3 content: email box, and three plain "who sees" lines (FR-011)', () => {
  it('has the email box and the three explanation lines', async () => {
    const { r } = await mount();
    await toStep3(r);

    expect(() => byId(r, 'welcome-email')).not.toThrow();
    expect(texts(r)).toContain('Only me');
    expect(texts(r)).toContain('Family');
    expect(texts(r)).toContain('Friends');
  });

  it('the "who sees" lines are plain text: exactly one TextInput on the whole screen, no radio/checkbox/switch, nothing pressable', async () => {
    const { r } = await mount();
    await toStep3(r);

    expect(r.root.findAllByType(TextInput)).toHaveLength(1);
    const roles = ['radio', 'checkbox', 'switch'];
    roles.forEach((role) => {
      expect(r.root.findAll((n) => n.props.accessibilityRole === role)).toHaveLength(0);
    });
    // Nothing among the three lines carries a press handler -- distinguishing them from the
    // picture's radio buttons is the whole point of the spec's own override.
    const pressable = r.root.findAll((n) => typeof n.props.onPress === 'function');
    const pressableTestIds = pressable.map((n) => n.props.testID).filter(Boolean);
    expect(pressableTestIds).not.toEqual(expect.arrayContaining(['welcome-who-sees-only-me', 'welcome-who-sees-family', 'welcome-who-sees-friends']));
  });
});

describe('Skip: marks the welcome done, on any step, without ever sending a family request (FR-010, SC-005)', () => {
  it('Skip on step 1 marks done and hides the screen', async () => {
    const { r } = await mount();
    await press(r, 'welcome-skip');
    await flush();

    expect(mockMarkDone).toHaveBeenCalledTimes(1);
    expect(sendFamily).not.toHaveBeenCalled();
    expect(tryById(r, 'welcome-overlay')).toBeNull();
  });

  it('Skip on step 3 with a valid email typed still sends nothing: Skip always skips', async () => {
    const { r } = await mount();
    await toStep3(r);
    await typeInto(r, 'welcome-email', 'someone@example.com');
    await press(r, 'welcome-skip');
    await flush();

    expect(mockMarkDone).toHaveBeenCalledTimes(1);
    expect(sendFamily).not.toHaveBeenCalled();
  });
});

describe('Start with an empty box (FR-011): sends nothing, still finishes', () => {
  it('marks done and hides, without calling sendFamily', async () => {
    const { r } = await mount();
    await toStep3(r);
    await press(r, 'welcome-start');
    await flush();

    expect(sendFamily).not.toHaveBeenCalled();
    expect(mockMarkDone).toHaveBeenCalledTimes(1);
    expect(tryById(r, 'welcome-overlay')).toBeNull();
  });
});

describe('Start with a bad address: refused on the page, welcome not finished (Edge Case, FR-011)', () => {
  it('a non-email shows a plain reason, sends nothing, marks nothing done, and stays on step 3', async () => {
    const { r } = await mount();
    await toStep3(r);
    await typeInto(r, 'welcome-email', 'not-an-email');
    await press(r, 'welcome-start');
    await flush();

    expect(texts(r)).toContain(INVALID_EMAIL_TEXT);
    expect(sendFamily).not.toHaveBeenCalled();
    expect(mockMarkDone).not.toHaveBeenCalled();
    expect(texts(r)).toContain('3 of 3');
    expect(isDisabled(byId(r, 'welcome-start'))).toBe(false);
  });
});

describe('Start with a valid, different email (FR-011)', () => {
  it('sends the same confirm-first family request the Family page sends, with no relationship field, then finishes', async () => {
    sendFamily.mockResolvedValue({ status: 'sent' });
    const { r } = await mount();
    await toStep3(r);
    await typeInto(r, 'welcome-email', '  dana@example.com  ');
    await press(r, 'welcome-start');
    await flush();

    expect(sendFamily).toHaveBeenCalledWith({ relatedUserIdentifier: 'dana@example.com' }, 'tok');
    expect(mockMarkDone).toHaveBeenCalledTimes(1);
    expect(tryById(r, 'welcome-overlay')).toBeNull();
  });

  it('disables Start while the request is in flight, so it cannot be sent twice', async () => {
    let resolveSend;
    sendFamily.mockImplementation(() => new Promise((resolve) => { resolveSend = resolve; }));
    const { r } = await mount();
    await toStep3(r);
    await typeInto(r, 'welcome-email', 'dana@example.com');
    await press(r, 'welcome-start');

    expect(isDisabled(byId(r, 'welcome-start'))).toBe(true);
    await act(async () => { resolveSend({ status: 'sent' }); });
  });
});

describe('a server refusal still finishes the welcome (the task line\'s own named scenario, FR-011)', () => {
  it('shows the Family page\'s own reason, and still marks the welcome done', async () => {
    sendFamily.mockRejectedValue(Object.assign(new Error('x'), { status: 409, code: 'too_many_waiting' }));
    // `markDone` is held pending deliberately, so the assertion below can catch the error text
    // and the attempt to finish in the same render, before any later render (once markDone
    // resolves) could remove the screen out from under this check.
    mockMarkDone.mockReturnValue(new Promise(() => {}));
    const { r } = await mount();
    await toStep3(r);
    await typeInto(r, 'welcome-email', 'dana@example.com');
    await press(r, 'welcome-start');
    await flush();

    expect(texts(r)).toContain(TOO_MANY_WAITING_TEXT);
    expect(mockMarkDone).toHaveBeenCalledTimes(1);
  });

  it('an unrecognised server refusal shows the generic reason, and still marks the welcome done', async () => {
    sendFamily.mockRejectedValue(Object.assign(new Error('x'), { status: 500 }));
    mockMarkDone.mockReturnValue(new Promise(() => {}));
    const { r } = await mount();
    await toStep3(r);
    await typeInto(r, 'welcome-email', 'dana@example.com');
    await press(r, 'welcome-start');
    await flush();

    expect(texts(r)).toContain(SEND_FAILED_TEXT);
    expect(mockMarkDone).toHaveBeenCalledTimes(1);
  });
});

describe('step 2 "Choose photos" leaves for the real Capture screen and resumes at step 3 on return', () => {
  it('navigates to Capture with { mode: "new" } and hides while away', async () => {
    const { r, navigationRef } = await mount();
    await toStep2(r);
    await press(r, 'welcome-choose-photos');

    expect(navigationRef.current.navigate).toHaveBeenCalledWith('Capture', { mode: 'new' });
    // Away at Capture: this screen renders nothing at all, not merely something covered, so the
    // real add-memory screen underneath is fully usable (the same requirement web's T043/T044
    // named: "renders nothing at all here... not just visually covered").
    expect(tryById(r, 'welcome-overlay')).toBeNull();
  });

  it('resumes directly at step 3 once the navigation state reports leaving Capture -- never step 1 or step 2', async () => {
    const { r, navigationRef } = await mount();
    await toStep2(r);
    await press(r, 'welcome-choose-photos');

    // The real navigator would now report Capture as the current route.
    navigationRef.__setRoute({ name: 'Capture' });
    await act(async () => { navigationRef.__fireState(); });

    // Still away: nothing resumes while still on Capture.
    expect(tryById(r, 'welcome-overlay')).toBeNull();

    // Capture calls navigation.goBack() on every one of its own close paths (confirmed by
    // reading CaptureScreen.js directly -- see this file's header comment) -- the root stack's
    // current route becomes whatever was below it again.
    navigationRef.__setRoute({ name: 'MainTabs' });
    await act(async () => { navigationRef.__fireState(); });

    expect(() => byId(r, 'welcome-overlay')).not.toThrow();
    expect(texts(r)).toContain('3 of 3');
    expect(() => byId(r, 'welcome-start')).not.toThrow();
  });
});

/**
 * 074 T069a (US6, FR-018, SC-008, R17): `replay` was accepted by `WelcomeScreen.js` from the
 * start (T062, this file's own header, "`replay` (R17) is accepted from the start for a later
 * task (T069) to reuse from Help") but -- per that same header -- "Neither test file exercises
 * `replay` (grep confirms no RED test names it)". These cases close that gap: a real mount with
 * `replay` passed, exercised the same way every other behaviour in this file already is (`mount`,
 * `press`, `texts`, `byId`), not merely read off the source.
 *
 * **Expected to already be GREEN.** T062's own implementation (read directly, `WelcomeScreen.js`)
 * already does everything these cases check: `status` initialises to `'shown'` when `replay` is
 * true (never `'checking'`, so nothing is gated on a read that never happens), the status-reading
 * effect returns immediately when `replay` is true (before it would even look at `accessToken`),
 * and `finish()` skips `markDone()` entirely when `replay` is true, calling `onFinish?.()`
 * unconditionally in both modes. This task's own new behaviour is Help's side of the trigger
 * (`HelpScreen.test.js`'s own new "Getting started" describe block, RED there), not this.
 *
 * The step-2 case below is this task's own explicit request (see `HelpScreen.test.js`'s matching
 * describe block header for the full reasoning): proving that "Choose photos" during a *replay*
 * still resumes at step 3 once `Capture` is left, the same way the ordinary non-replay path two
 * describe blocks above already does. The resume mechanism (`navigationRef.addListener('state',
 * ...)`) reads only `requestedPhotosRef`/`reachedCaptureRef` and the current route name -- never
 * `replay` -- so this is expected to already hold, not a new mechanism being pinned.
 */
describe('replay mode (074 T069a, US6, FR-018, SC-008, R17): exercises `replay` end-to-end for the first time', () => {
  it('shows step 1 immediately with replay, with no getStatus call at all (client-only, FR-018)', async () => {
    const { r } = await mount({ replay: true });

    expect(() => byId(r, 'welcome-overlay')).not.toThrow();
    expect(texts(r)).toContain('Welcome to FootPrint');
    expect(texts(r)).toContain('1 of 3');
    expect(mockGetStatus).not.toHaveBeenCalled();
  });

  it('shows even with no accessToken at all -- replay never reads the real session to decide whether to show', async () => {
    mockUseAuth.mockReturnValue({ accessToken: null });
    const { r } = await mount({ replay: true });

    expect(() => byId(r, 'welcome-overlay')).not.toThrow();
    expect(mockGetStatus).not.toHaveBeenCalled();
  });

  it('Skip ends the replay (calls onFinish) without ever marking the welcome done', async () => {
    const onFinish = jest.fn();
    const { r } = await mount({ replay: true, onFinish });

    await press(r, 'welcome-skip');
    await flush();

    expect(mockMarkDone).not.toHaveBeenCalled();
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(tryById(r, 'welcome-overlay')).toBeNull();
  });

  it('finishing all three steps (Start, email box left empty) also ends without marking done', async () => {
    const onFinish = jest.fn();
    const { r } = await mount({ replay: true, onFinish });
    await toStep3(r);
    await press(r, 'welcome-start');
    await flush();

    expect(sendFamily).not.toHaveBeenCalled();
    expect(mockMarkDone).not.toHaveBeenCalled();
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(tryById(r, 'welcome-overlay')).toBeNull();
  });

  it('step 2 "Choose photos" during a replay still resumes at step 3 on return -- the resume mechanism does not care whether this is a replay', async () => {
    const { r, navigationRef } = await mount({ replay: true });
    await toStep2(r);
    await press(r, 'welcome-choose-photos');

    expect(navigationRef.current.navigate).toHaveBeenCalledWith('Capture', { mode: 'new' });
    expect(tryById(r, 'welcome-overlay')).toBeNull();

    // Still away: nothing resumes while still on Capture.
    navigationRef.__setRoute({ name: 'Capture' });
    await act(async () => { navigationRef.__fireState(); });
    expect(tryById(r, 'welcome-overlay')).toBeNull();

    // Capture's own goBack() close path reports the stack's current route as whatever was below
    // it again -- the same real signal the non-replay case above relies on.
    navigationRef.__setRoute({ name: 'MainTabs' });
    await act(async () => { navigationRef.__fireState(); });

    expect(() => byId(r, 'welcome-overlay')).not.toThrow();
    expect(texts(r)).toContain('3 of 3');
    expect(mockGetStatus).not.toHaveBeenCalled();
  });
});
