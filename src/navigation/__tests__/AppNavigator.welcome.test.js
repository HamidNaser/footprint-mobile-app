/**
 * The welcome gate wired into `AppNavigator.js` (074 T061, RED, US4, FR-010, FR-011, SC-005,
 * `a-p-welcome-1` to `3`).
 *
 * `screens/WelcomeScreen.js` does not exist yet, and `AppNavigator.js` does not import or render
 * it yet -- both land in T062. Every test below is expected to fail: either a mocked module that
 * is never actually rendered (because `AppNavigator.js` has no line that renders it), or an
 * assertion against content that simply is not there yet. Nothing here should fail with a setup
 * error (a missing mock, a crash unrelated to the welcome gate) -- that would be a RED test file
 * bug, not the RED this task asks for.
 *
 * This file is the integration half of T061; `screens/__tests__/WelcomeScreen.test.js` is the
 * screen's own deep behaviour in isolation (the same split `AppNavigator.capture.test.js` /
 * `DownloadMemoriesScreen.test.js` already use for T030/T059-T060). Three things only make sense
 * to check here, against the *real* navigator and a *real* round trip:
 *
 *   1. **Placement, "after `PrivacyQuestionsGate`".** `plan.md`'s Project Structure note says
 *      "welcome gate beside `PrivacyQuestionsGate`" (`navigation/AppNavigator.js`). Read together
 *      with `AppNavigator.js` today -- `{isAuthenticated ? <PrivacyQuestionsGate /> : null}` is a
 *      plain sibling overlay after `</NavigationContainer>`, never a registered `Stack.Screen` and
 *      never wrapping the routed app underneath -- "after" is read here as more than file order:
 *      while anything is due on `usePrivacyStatus()` (the context `PrivacyQuestionsGate.js` itself
 *      reads, already provided by the real `PrivacyStatusProvider` wrapping the whole tree), the
 *      welcome shows nothing at all, even if its own status says pending, so the two full-screen
 *      overlays never actually compete for the same frame. This is a judgement call -- plan.md
 *      only says "beside" -- flagged for T062 to confirm or adjust (`WelcomeScreen.test.js`'s own
 *      header carries the same flag for its matching unit-level test).
 *   2. **The real round trip to the real `Capture` screen.** `screens/__tests__/WelcomeScreen.test.js`
 *      exercises the same resume mechanism against a lightweight `navigationRef` stand-in built
 *      from the documented shape of `useNavigationContainerRef()`'s own ref. This file instead
 *      mounts the *real* navigator (real `@react-navigation/native-stack` and `bottom-tabs`, only
 *      leaf screens replaced -- the same technique `AppNavigator.capture.test.js`'s first describe
 *      block already uses) and a `Capture` stand-in whose "close" button is grounded directly in
 *      `CaptureScreen.js`'s own real behaviour: every one of its own close paths --
 *      `handleClose` (closing with no edit, `CaptureScreen.js:1768`), after a save
 *      (`:2023`), `handleDiscardConfirmed` (`:1814`), `handleDeleteConfirmed` (`:1735`) -- ends in
 *      exactly `navigation?.goBack?.()` and nothing else, unlike the web composer whose web-T044
 *      review found it needed a purpose-built close signal (`notifyComposerClosed`) precisely
 *      because it is an overlay with no navigation event of its own. The phone has no such gap, so
 *      the stand-in below calls `navigation.goBack()` on its own close button and nothing else --
 *      not a `navigate()` to any route -- matching the real screen's close behaviour, not a
 *      convenient invention (the exact mistake 074 T044's web review caught). (Correction:
 *      `CaptureScreen.js` does have one other `navigate()` call, `:2322`'s
 *      `navigation.navigate(STORY_BACKLOG_ROUTE)` fallback in `handleBackToList`, gated behind
 *      `isWriteMode` -- unreachable from this feature's own `{ mode: 'new' }` entry path, so it
 *      does not contradict the close-path claim above, which is about the four close paths named,
 *      not the whole file.)
 *      **The resume mechanism's own precedent, flagged as a judgement call for T062 to confirm or
 *      adjust:** `navigationRef.addListener('state', ...)` has no exact precedent anywhere else in
 *      this app -- nothing else subscribes to it. `useStaleLinkRefresh.js` (used two lines above
 *      this gate's own wiring point, `AppNavigator.js:200`) reads the same `navigationRef` from
 *      outside the tree, but only as a one-off `navigationRef.getRootState()` poll inside an
 *      `AppState` `'change'` listener -- similar in spirit, not the same primitive. Treat this as a
 *      specific choice among a few plausible ones, the same hedge
 *      `screens/__tests__/WelcomeScreen.test.js`'s own header gives.
 *   3. **The underlying app is never swallowed.** Because the gate is a sibling, not a wrapper, the
 *      routed app underneath stays mounted and interactive the entire time -- checked here the
 *      same way `PrivacyQuestionsGate.test.js`'s own "keeps the app... mounted underneath" test
 *      does, by looking for the current tab's own stand-in text alongside the welcome overlay's.
 *   4. **The saved event-link destination is not swallowed either.** `navigation/eventLink.js`'s
 *      `useSavedEventLink` (069 T061, wired at `AppNavigator.js:206`, just above this gate's own
 *      wiring point) opens a saved `footprint://events/<id>` link once sign-in completes, by calling
 *      `navigationRef.navigate('EventDetail', { eventId })` directly on the Stack's own state --
 *      an imperative call on the ref, entirely independent of whatever this gate renders. Read
 *      together with point 1 above (the gate is a sibling overlay, never a wrapper around the
 *      routed app), the two mechanisms cannot conflict: the destination navigation is a real state
 *      change on the Stack underneath, and the welcome -- when due -- is drawn over whatever the
 *      Stack is currently showing, not instead of it. So the saved destination is not swallowed: it
 *      is still the current route once the welcome is skipped or finished, exactly as it would be
 *      if the welcome were not due at all. This reading is grounded in the code, not assumed --
 *      see the dedicated describe block below, and compare
 *      `AppNavigator.linking.test.js`'s own "signed out and started by the link: shows sign-in,
 *      then opens the event after sign-in" test, which already pins the destination-navigates-on-
 *      sign-in half of this mechanism with no welcome gate in the picture at all.
 *
 * `welcome-next`/`welcome-back`/`welcome-start`/`welcome-skip`/`welcome-choose-photos`/
 * `welcome-overlay` are the exact testIDs `WelcomeScreen.test.js`'s own header pins for T062 --
 * reused here verbatim so both files describe the same contract.
 */

const SCREEN_NAMES = [
  'HomeScreen', 'JournalScreen', 'PersonJournalScreen', 'FamilySummaryScreen', 'FamilyOfferScreen',
  'FriendsScreen', 'PlacesScreen', 'TimelineScreen', 'ProfileScreen', 'SettingsScreen',
  'ChangePasswordScreen', 'SecondStepSetupScreen', 'SecondStepManageScreen', 'SpareCodesScreen',
  'DownloadMemoriesScreen', 'HelpScreen', 'RequestsScreen', 'BlockedPeopleScreen',
  'DeleteAccountScreen', 'ImportScreen', 'ChoosePhotosScreen', 'PeopleScreen', 'FacePersonScreen', 'GroupsScreen',
  'GroupEditScreen', 'GroupPictureScreen', 'JournalLookScreen', 'SharePhotosScreen',
  'UndatedPhotosScreen', 'StoryBacklogScreen', 'LoginScreen', 'AccountDeletionDoneScreen',
  'InterviewModeScreen', 'EventsScreen', 'EventDetailScreen', 'EventFormScreen', 'EventGuestsScreen',
  'PersonProfileScreen', 'MyPrivacyScreen', 'PlaceMemoryScreen', 'EventMemoriesScreen', 'AddEventMemoryScreen',
];

function mockPlainLeafScreens() {
  SCREEN_NAMES.forEach((name) => {
    jest.doMock(`../../screens/${name}`, () => {
      const R = require('react');
      const { Text } = require('react-native');
      const Stub = () => R.createElement(Text, null, name);
      Stub.displayName = name;
      return { __esModule: true, default: Stub };
    });
  });
  jest.doMock('../FamilyStack', () => {
    const R = require('react');
    const { Text } = require('react-native');
    return { __esModule: true, default: () => R.createElement(Text, null, 'FamilyStack') };
  });
}

/**
 * `Capture`'s own stand-in, grounded in `CaptureScreen.js`'s real, confirmed close behaviour (see
 * this file's header): a close button that calls `navigation.goBack()` and nothing else. The
 * route's own params are rendered as text so a test can check exactly what `WelcomeScreen`
 * navigated with ({ mode: 'new' }, the same call `CaptureFab.js:37`/`JournalScreen.js:1891`
 * already make for every other route into this screen).
 */
function mockCaptureStandIn() {
  jest.doMock('../../screens/capture/CaptureScreen', () => {
    const R = require('react');
    const { Text, TouchableOpacity } = require('react-native');
    function CaptureStandIn({ navigation, route }) {
      return R.createElement(
        R.Fragment,
        null,
        R.createElement(Text, null, 'capture/CaptureScreen'),
        R.createElement(Text, { testID: 'capture-stub-params' }, JSON.stringify(route?.params ?? null)),
        R.createElement(
          TouchableOpacity,
          { testID: 'capture-stub-close', onPress: () => navigation?.goBack?.() },
          R.createElement(Text, null, 'close'),
        ),
      );
    }
    CaptureStandIn.displayName = 'capture/CaptureScreen';
    return { __esModule: true, default: CaptureStandIn };
  });
}

describe('the welcome gate wired into AppNavigator.js (074 T061)', () => {
  let React;
  let create;
  let act;
  let AppNavigator;
  let auth;
  let privacySvc;
  let welcomeApi;

  const leaves = (n) => (n == null ? [] : typeof n === 'string' ? [n]
    : Array.isArray(n) ? n.flatMap(leaves) : leaves(n.children));
  const texts = (tree) => leaves(tree.toJSON()).join('');
  const byId = (tree, id) => tree.root.findByProps({ testID: id });
  const tryById = (tree, id) => { try { return byId(tree, id); } catch { return null; } };
  /**
   * Whole-branch review fix (Critical 1): the rendered *text* under a testID, not its instance's
   * `children`. `byId` resolves the outermost match, which for `<Text testID=...>{string}</Text>`
   * is the composite `Text` element whose single child is the inner host element -- so
   * `.children.join('')` stringifies a React test instance and always reads `"[object Object]"`,
   * whatever the real string is. Walking the rendered JSON instead reaches the string leaves,
   * reusing `leaves` above (the same thing `texts` does, narrowed to one subtree).
   */
  const jsonById = (node, id) => {
    if (node == null || typeof node === 'string') return null;
    if (Array.isArray(node)) {
      for (const child of node) { const hit = jsonById(child, id); if (hit) return hit; }
      return null;
    }
    if (node.props?.testID === id) return node;
    return jsonById(node.children, id);
  };
  const textById = (tree, id) => leaves(jsonById(tree.toJSON(), id)).join('');
  const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

  const render = async () => {
    let tree;
    await act(async () => { tree = create(React.createElement(AppNavigator)); });
    await flush();
    return tree;
  };
  const press = async (tree, id) => { await act(async () => { await byId(tree, id).props.onPress(); }); };

  beforeEach(() => {
    jest.resetModules();
    React = require('react');
    ({ create, act } = require('react-test-renderer'));

    mockPlainLeafScreens();
    mockCaptureStandIn();

    auth = { isAuthenticated: true, isLoading: false, accessToken: 'tok', logout: jest.fn() };
    jest.doMock('../../context/AuthContext', () => ({ useAuth: () => auth }));

    jest.doMock('../../services/PrivacyChoicesService', () => ({
      getPrivacy: jest.fn(), getPlaces: jest.fn(), setFindability: jest.fn(), setLivesIn: jest.fn(), setHiddenDetails: jest.fn(),
    }));
    privacySvc = require('../../services/PrivacyChoicesService');
    privacySvc.getPrivacy.mockResolvedValue({ findable: null, due: [] });
    privacySvc.getPlaces.mockResolvedValue([]);

    jest.doMock('../../api/WelcomeApi', () => ({ getStatus: jest.fn(), markDone: jest.fn() }));
    welcomeApi = require('../../api/WelcomeApi');
    welcomeApi.getStatus.mockResolvedValue({ pending: true });
    welcomeApi.markDone.mockResolvedValue(true);

    jest.doMock('../../services/RequestsService', () => ({ sendFamily: jest.fn() }));

    AppNavigator = require('../AppNavigator').default;
  });

  describe('shows when pending, defers to PrivacyQuestionsGate ("after", plan.md)', () => {
    it('shows the welcome when pending and nothing is due on privacy', async () => {
      const tree = await render();

      expect(texts(tree)).toContain('Welcome to FootPrint');
      expect(texts(tree)).toContain('1 of 3');
    });

    it('shows the privacy question instead when both are due, never the welcome at the same time', async () => {
      privacySvc.getPrivacy.mockResolvedValue({ findable: null, due: ['findability'] });
      const tree = await render();

      expect(texts(tree)).toContain('Let relatives find you?');
      expect(texts(tree)).not.toContain('Welcome to FootPrint');
      expect(texts(tree)).not.toContain('1 of 3');
    });

    it('shows the welcome once the privacy question is answered and nothing is left due', async () => {
      privacySvc.getPrivacy.mockResolvedValue({ findable: null, due: ['findability'] });
      privacySvc.setFindability.mockResolvedValue({ findable: false, due: [] });
      const tree = await render();
      expect(texts(tree)).toContain('Let relatives find you?');

      // `PrivacyQuestionsGate.js`'s own "findability" question: two equal buttons, "Yes, let
      // them find me" / "No" (`PrivacyQuestionsGate.test.js`'s own `button()` helper finds them
      // by `accessibilityLabel`) -- not the control under test here, just the way past it.
      const no = tree.root.findAll((n) => n.props.accessibilityLabel === 'No' && n.props.onPress)[0];
      await act(async () => { await no.props.onPress(); });
      await flush();

      expect(texts(tree)).not.toContain('Let relatives find you?');
      expect(texts(tree)).toContain('Welcome to FootPrint');
    });
  });

  describe('never shown when signed out; shown only once pending (FR-010, SC-005)', () => {
    it('never reads welcome status, and shows nothing, when signed out', async () => {
      auth.isAuthenticated = false;
      const tree = await render();

      expect(welcomeApi.getStatus).not.toHaveBeenCalled();
      expect(texts(tree)).not.toContain('Welcome to FootPrint');
    });

    it('Skip marks the welcome done and it does not come back for the rest of this session', async () => {
      const tree = await render();
      expect(texts(tree)).toContain('Welcome to FootPrint');

      await press(tree, 'welcome-skip');
      await flush();

      expect(welcomeApi.markDone).toHaveBeenCalledTimes(1);
      expect(texts(tree)).not.toContain('Welcome to FootPrint');
      expect(welcomeApi.getStatus).toHaveBeenCalledTimes(1);
    });
  });

  describe('the underlying app is never swallowed', () => {
    it('keeps the current tab mounted underneath the welcome overlay', async () => {
      const tree = await render();

      expect(texts(tree)).toContain('Welcome to FootPrint');
      expect(texts(tree)).toContain('HomeScreen');
    });
  });

  describe('step 2 "Choose photos" opens the real Capture screen; returning resumes at step 3', () => {
    it('navigates to Capture with { mode: "new" } and hides the welcome while away', async () => {
      const tree = await render();

      await press(tree, 'welcome-next'); // step 1 -> step 2
      await press(tree, 'welcome-choose-photos');

      expect(texts(tree)).toContain('capture/CaptureScreen');
      expect(textById(tree, 'capture-stub-params')).toBe(JSON.stringify({ mode: 'new' }));
      expect(texts(tree)).not.toContain('2 of 3');
      expect(tryById(tree, 'welcome-overlay')).toBeNull();
    });

    it('resumes directly at step 3 once Capture closes -- never step 1 or step 2', async () => {
      const tree = await render();

      await press(tree, 'welcome-next'); // step 1 -> step 2
      await press(tree, 'welcome-choose-photos');
      expect(texts(tree)).toContain('capture/CaptureScreen');

      // The real CaptureScreen.js's own close path: navigation.goBack() and nothing else
      // (CaptureScreen.js:1768/:2023/:1814/:1735 -- confirmed by reading the source, this file's
      // own header comment).
      await press(tree, 'capture-stub-close');

      expect(texts(tree)).not.toContain('capture/CaptureScreen');
      expect(texts(tree)).toContain('3 of 3');
      expect(() => byId(tree, 'welcome-start')).not.toThrow();
      expect(tryById(tree, 'welcome-next')).toBeNull();
    });
  });

  describe('the saved event-link destination is not swallowed by the welcome gate (tasks.md\'s own named scenario)', () => {
    it('a brand-new, signed-out visitor who followed an event link is taken to it once signed in, with the welcome still showing on top', async () => {
      // `useSavedEventLink` (069 T061, `navigation/eventLink.js`) reads `Linking.getInitialURL()`
      // itself, outside anything this gate renders -- see this file's header, point 4.
      const { Linking } = require('react-native');
      jest.spyOn(Linking, 'getInitialURL').mockResolvedValue('footprint://events/ev123');
      jest.spyOn(Linking, 'addEventListener').mockReturnValue({ remove: () => {} });

      auth.isAuthenticated = false;
      const tree = await render();
      expect(texts(tree)).toContain('LoginScreen');

      // Sign in: `useSavedEventLink`'s own second effect calls
      // `navigationRef.navigate('EventDetail', { eventId })` directly on the Stack's own state,
      // independently of whatever this gate does.
      auth.isAuthenticated = true;
      await act(async () => { tree.update(React.createElement(AppNavigator)); });
      await flush();

      // The saved destination is honoured -- it is the real current route, not lost -- and the
      // welcome (pending, nothing due on privacy) is drawn over it, not instead of it: the two
      // mechanisms coexist rather than competing for the same screen.
      expect(texts(tree)).toContain('EventDetailScreen');
      expect(texts(tree)).toContain('Welcome to FootPrint');
    });
  });

  /**
   * 074 T069 fix round 1 (review finding, Important 1 and 2): the real end-to-end wiring between
   * Help's "Show the welcome" button and `WelcomeReplayGate` -- exercised here against the *real*
   * `AppNavigator`/`AppNavigatorBody`, with both the permanent `WelcomeScreen` instance and
   * `WelcomeReplayGate` mounted, exactly as a person signed in would have them. `HelpScreen` itself
   * is stubbed (`mockPlainLeafScreens`, same as every other leaf screen in this file), so the
   * button press itself is simulated the same way `HelpScreen.js`'s own `onPress` does it: calling
   * `requestWelcomeReplay()` directly, the one real, unmocked module both `HelpScreen.js` and
   * `WelcomeReplayGate` share.
   */
  describe('WelcomeReplayGate never collides with the real, permanently-mounted WelcomeScreen instance (fix round 1)', () => {
    // Counts actual rendered host nodes carrying this testID, via the host-level `toJSON()` tree
    // -- not `findAllByProps`, which (per `WelcomeStepOnePoints`'s own doc comment above) can
    // match a single real `View`'s composite layer and its host layer both, which would make an
    // actual-collision count unreliable in either direction.
    const countOverlayHostNodes = (tree) => {
      const walk = (node) => {
        if (!node || typeof node !== 'object') return 0;
        const own = node.props && node.props.testID === 'welcome-overlay' ? 1 : 0;
        const kids = node.children || [];
        return own + kids.reduce((sum, c) => sum + walk(c), 0);
      };
      const root = tree.toJSON();
      return Array.isArray(root) ? root.reduce((sum, r) => sum + walk(r), 0) : walk(root);
    };

    it('a tap on "Show the welcome" opens the replay overlay once the real instance has resolved hidden (already-seen-welcome account)', async () => {
      welcomeApi.getStatus.mockResolvedValue({ pending: false });
      const tree = await render();

      // The real instance resolved "not pending": nothing shows yet.
      expect(countOverlayHostNodes(tree)).toBe(0);

      const { requestWelcomeReplay } = require('../../services/welcomeReplayBridge');
      await act(async () => { requestWelcomeReplay(); });
      await flush();

      expect(countOverlayHostNodes(tree)).toBe(1);
      expect(texts(tree)).toContain('Welcome to FootPrint');
    });

    it('ignores "Show the welcome" while the real instance is still resolving, and only the real one ends up shown once it resolves pending -- the two are never both mounted at once', async () => {
      let resolveStatus;
      welcomeApi.getStatus.mockReturnValue(new Promise((resolve) => { resolveStatus = resolve; }));
      const tree = await render(); // the real instance's own getStatus() has not resolved yet

      expect(countOverlayHostNodes(tree)).toBe(0);

      const { requestWelcomeReplay } = require('../../services/welcomeReplayBridge');
      await act(async () => { requestWelcomeReplay(); });
      await flush();

      // Pre-fix, this is exactly where the bug lived: `WelcomeReplayGate` had no dependency on
      // the real instance's status at all, so the replay would already be mounted here, before
      // the real instance even knows whether it is pending.
      expect(countOverlayHostNodes(tree)).toBe(0);

      // Now the real instance's status resolves -- a brand-new account, `pending: true`.
      await act(async () => { resolveStatus({ pending: true }); });
      await flush();

      // The real instance alone is shown. Pre-fix, the replay opened above would *also* still be
      // mounted here, giving two simultaneous `welcome-overlay`s -- the double-overlay collision
      // the review finding described.
      expect(countOverlayHostNodes(tree)).toBe(1);
      expect(texts(tree)).toContain('Welcome to FootPrint');
      expect(texts(tree)).toContain('1 of 3');
    });
  });
});
