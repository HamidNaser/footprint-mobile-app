/**
 * Feature 055 (specs/055-settings-and-account, User Story 2, T011, FR-009/FR-010): the phone's
 * Help screen, reached from Settings' About group.
 *
 * Same seven questions and answers as the web `HelpPage` (055 T006/T008) -- they must read
 * identically on both platforms. `config/support.js`'s `SUPPORT_EMAIL` is the one place the
 * support address lives; "Still stuck?" and "Email us" show only when it is a non-empty string
 * (Acceptance Scenario 1 of US2), never a button pointing at no address.
 */
jest.setTimeout(30000);

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children),
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

// A plain mutable object, mutated per-test below -- `SUPPORT_EMAIL` is read at render time
// (every call of HelpScreen()), so changing this property before each render is enough; no
// module reset is needed.
jest.mock('../../config/support', () => ({ SUPPORT_EMAIL: '' }));

/**
 * 074 T069a (US6, FR-018, SC-008, R17): the replay trigger this task pins for T069 to match (see
 * the describe block below for the full reasoning).
 *
 * This was originally registered with `{ virtual: true }`, from when T069 had not yet created
 * `src/services/welcomeReplayBridge.js` and Jest's resolver would have refused to register a mock
 * for a path it could not find. T069 has since built the real module, and the `{ virtual: true }`
 * flag was then not merely redundant but actively wrong: a virtual mock is keyed separately from
 * the resolved real module, so as soon as any *other* suite in the same Jest worker process had
 * already loaded the real `welcomeReplayBridge`, this registration stopped taking effect here.
 * `onPress` then resolved to the real `requestWelcomeReplay` (which iterates an empty listener
 * set and records nothing), and the press test below saw 0 calls instead of 1 -- a pass or a
 * failure decided by whatever happened to run before it in the same worker. Removed; the module
 * is real now, so an ordinary mock registration is both sufficient and order-independent.
 */
const mockRequestWelcomeReplay = jest.fn();
jest.mock('../../services/welcomeReplayBridge', () => ({
  requestWelcomeReplay: (...args) => mockRequestWelcomeReplay(...args),
  onWelcomeReplayRequested: jest.fn(() => jest.fn()),
}));

/** Proves the "Getting started" row's own visibility, and tapping its button, never themselves
 * reach the network -- see the describe block below for why this matters (FR-018's "unconditional"
 * wording). `HelpScreen.js` has no reason to import this today and should have none after T069
 * either, but mocking it here means a regression that *did* wire it in for some other reason would
 * be caught rather than silently passing. */
const mockGetStatus = jest.fn();
jest.mock('../../api/WelcomeApi', () => ({
  getStatus: (...args) => mockGetStatus(...args),
  markDone: jest.fn(),
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Linking } from 'react-native';

import HelpScreen from '../HelpScreen';
const supportConfig = require('../../config/support');

const leaves = (n) => (n == null ? [] : typeof n === 'string' ? [n]
  : Array.isArray(n) ? n.flatMap(leaves) : leaves(n.children));
const allText = (r) => leaves(r.toJSON()).join('');

const QA = [
  [
    'How do I add a memory?',
    'Open your Journal and add a memory for the day. On the phone, use the add button.',
  ],
  ['How do I bring in old photos?', 'Open Settings and choose "Import photos".'],
  [
    'Who can see my memories?',
    'Only the people you choose. Each memory shows who can see it. On the web, open Settings, ' +
      'then Sharing, to change it; on the phone, tap the small icon beside the pencil on the ' +
      "memory's card in your Journal. To make or manage groups on the phone, open Settings, " +
      'then Sharing, then Groups.',
  ],
  [
    'How do I add my family?',
    'Open Family and choose "Invite family." Add someone already on FootPrint by their email ' +
      "or FootPrint ID, or send them an invitation if they're not.",
  ],
  ['I forgot my password.', 'On the sign-in screen, choose "Forgot password?" and follow the email.'],
  ['How do I change my password?', 'Settings, then Security (on the phone: Change password).'],
  ['How do I delete my account?', 'Settings, then Privacy (on the phone: Delete my account).'],
];

async function mount(navigation = { goBack: jest.fn() }) {
  let r;
  await act(async () => {
    r = renderer.create(<HelpScreen navigation={navigation} />);
  });
  return r;
}

describe('HelpScreen (055 T011)', () => {
  beforeEach(() => {
    supportConfig.SUPPORT_EMAIL = '';
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('shows the title and all seven questions and answers verbatim', async () => {
    const r = await mount();
    const text = allText(r);

    expect(text).toContain('Help');
    for (const [question, answer] of QA) {
      expect(text).toContain(question);
      expect(text).toContain(answer);
    }
  });

  it('hides "Still stuck?" and "Email us" when no support address is set', async () => {
    const r = await mount();
    const text = allText(r);

    expect(text).not.toContain('Still stuck?');
    expect(text).not.toContain('Email us');
  });

  it('shows "Still stuck?" and an "Email us" button that opens a mailto link when set', async () => {
    supportConfig.SUPPORT_EMAIL = 'help@footprint.app';
    jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const r = await mount();
    const text = allText(r);

    expect(text).toContain('Still stuck?');
    expect(text).toContain('Email us');

    const emailUs = r.root.findByProps({ testID: 'email-us' });
    await act(async () => { emailUs.props.onPress(); });
    expect(Linking.openURL).toHaveBeenCalledWith('mailto:help@footprint.app');
  });

  it('goes back to Settings', async () => {
    const goBack = jest.fn();
    const r = await mount({ goBack });

    const back = r.root.findByProps({ testID: 'back' });
    await act(async () => { back.props.onPress(); });
    expect(goBack).toHaveBeenCalled();
  });
});

/**
 * 074 T069a (RED, US6, FR-018, SC-008, R17): `HelpScreen.js` does not have the "Getting started"
 * row yet -- the next task, T069, adds it. Every test below is expected to fail: either the row's
 * own text/button is simply not there, or (the press case) `r.root.findByProps` throws because
 * `help-show-welcome` does not exist to press in the first place. Nothing here should fail with a
 * setup error -- the two new `jest.mock` calls above exist so a correctly-built T069 passes
 * without this file needing to change again.
 *
 * This is the exact phone mirror of web's T068a
 * (`foot-print-web/src/pages/Help/HelpPage.test.jsx`'s own "Getting started" describe block),
 * read in full before writing this one. That file's own doc comment carries a real,
 * non-obvious architectural finding: the web replay must be mounted as a SIBLING that survives
 * navigation away from the Help *page* -- never as `HelpPage`'s own child -- because step 2's
 * "Choose photos" (`WelcomeSteps.jsx`) navigates away to `/journal?newMemory=1` (the compose
 * flow) and back, and a routed `<Route path="/help">` unmounts its own children the moment the
 * person leaves `/help`, which would silently lose the resume.
 *
 * **That specific risk does not reach the phone, verified by reading `AppNavigator.js` directly
 * (not assumed from the "sibling overlay" label alone).** `WelcomeScreen` (074 T062) is already
 * mounted exactly once, at `AppNavigator.js:516`: `{isAuthenticated ? <WelcomeScreen
 * navigationRef={navigationRef} /> : null}`, as a sibling of the whole `<NavigationContainer>`
 * itself (`:223`-`:509`) -- never inside the `Stack.Navigator` that `Help` (`:283`-`:288`) and
 * `Capture` (`:480`-`:485`) are both registered on. So when the person presses "Choose photos"
 * mid-replay and the stack navigates `Help -> ... -> Capture -> back`, nothing about that
 * round trip ever unmounts `WelcomeScreen` -- it was never a descendant of any route in the first
 * place, unlike web's routed `/help`. This is exactly why `WelcomeScreen.test.js`'s own new
 * replay describe block (074 T069a) can prove the Choose-photos-during-replay round trip survives
 * with nothing more than the existing `navigationRef` stand-in, no `HelpScreen` involvement at
 * all: the resume mechanism (`navigationRef.addListener('state', ...)`) does not care whether
 * `replay` is true, and was never at risk from `Help`'s own screen lifecycle to begin with.
 *
 * **Trigger mechanism pinned here, for T069 to build to match:** a tiny publish/subscribe
 * module, `src/services/welcomeReplayBridge.js` -- `requestWelcomeReplay()` (called by
 * `HelpScreen.js`'s "Show the welcome" button) and `onWelcomeReplayRequested(fn)` (subscribed by
 * whatever T069 adds beside the real `<WelcomeScreen>` line in `AppNavigator.js`, e.g. a second,
 * conditionally-rendered `<WelcomeScreen navigationRef={navigationRef} replay onFinish={...} />`
 * -- mounted only once a replay has actually been requested, never unconditionally, the same way
 * `WelcomeReplayHost.jsx` only renders `WelcomeSteps` once `onWelcomeReplayRequested` has fired).
 * This is the exact mirror of web's own `welcomeReplayBridge.js`/`WelcomeReplayHost.jsx` pair
 * (074 T068) -- chosen deliberately, even though the phone's specific unmount risk does not
 * materialise (see above), because the underlying shape the two platforms share is identical: one
 * already-mounted gate instance that a routed page cannot reach by a prop or a ref of its own.
 * `HelpScreen.js` has no reference to `navigationRef` or to `WelcomeScreen` and should not need
 * one -- it only has to ask.
 *
 * `help-show-welcome` is this task's own new testID, following this feature's own
 * `<screen>-<element>` convention (`WelcomeScreen.test.js`'s header names
 * `download-memories-prepare`/`second-step-setup-continue` as precedent).
 *
 * Deliberately NOT covered in this file, for the same reason web's own T068a doc comment gives
 * for `HelpPage.test.jsx`: `WelcomeScreen`'s own replay-mode behaviour once opened -- showing step
 * 1 immediately with no `getStatus()` call, Skip/finish never calling `markDone()`, and surviving
 * "Choose photos"' round trip to `Capture` and back -- is proven directly on that component, with
 * `replay` passed, in `WelcomeScreen.test.js`'s own new replay describe block. None of that needs
 * `HelpScreen` mounted at all to exercise. This file only pins the Help-side half of the contract:
 * the row shows for every signed-in person, unconditionally, and pressing its button asks for a
 * replay without any network call of its own.
 */
describe('HelpScreen: "Getting started" row and "Show the welcome" replay (074 T069a, US6, FR-018, SC-008)', () => {
  beforeEach(() => {
    mockRequestWelcomeReplay.mockClear();
    mockGetStatus.mockClear();
  });

  it('shows "Show the three first steps again" and a "Show the welcome" button, for every signed-in account -- never gated on welcome status (FR-018: "for any signed-in person")', async () => {
    const r = await mount();
    const text = allText(r);

    expect(text).toContain('Show the three first steps again');
    expect(() => r.root.findByProps({ testID: 'help-show-welcome' })).not.toThrow();
    // FR-018 names the button's own visible wording ("Show the welcome"), not just its
    // testID -- read the found element's own subtree text (the same `leaves` walk `allText`
    // above uses, applied to one TestInstance's `.children` instead of the whole tree's
    // `.toJSON()`) so a button that exists under this testID but reads something else, or
    // nothing, still fails here rather than only at GREEN time against the web equivalent
    // (`HelpPage.test.jsx:161`'s `getByRole('button', { name: 'Show the welcome' })`).
    const showWelcomeButton = r.root.findByProps({ testID: 'help-show-welcome' });
    expect(leaves(showWelcomeButton.children).join('')).toContain('Show the welcome');
    // Unconditional per FR-018: showing the row never itself asks whether the welcome is
    // pending -- that question belongs only to the real WelcomeScreen gate, not to this row.
    expect(mockGetStatus).not.toHaveBeenCalled();
  });

  it('tapping "Show the welcome" asks for a replay via the bridge, with no network call needed first (client-only, FR-018)', async () => {
    const r = await mount();

    const button = r.root.findByProps({ testID: 'help-show-welcome' });
    await act(async () => { button.props.onPress(); });

    expect(mockRequestWelcomeReplay).toHaveBeenCalledTimes(1);
    expect(mockGetStatus).not.toHaveBeenCalled();
  });
});
