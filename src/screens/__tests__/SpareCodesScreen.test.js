/**
 * SpareCodesScreen (feature 074, specs/074-settings-rest, User Story 1: two-step sign-in).
 *
 * 074 T057 (RED). `SpareCodesScreen.js` does not exist yet -- it is built in T058, alongside
 * `SecondStepSetupScreen.js` (its own `SecondStepSetupScreen.test.js`, this same task). Every
 * test below is expected to fail with "Cannot find module" until then.
 *
 * Covers FR-002 ("Turning it on MUST show ten spare codes exactly once, with Copy and Download,
 * and MUST require the person to confirm they saved them"), FR-013 (`a-p-2fa-codes`), and the
 * task line's own text: ten codes once with Copy and Download (share sheet or file), the tick and
 * Done disabled until ticked. Also carries forward tasks.md's Assumption "Copying spare codes
 * puts them on the clipboard, which other apps may read; the page says so beside Copy."
 *
 * ## Where the ten codes come from -- the contract T056a already pinned, not re-invented here
 *
 * `SecondStepManageScreen.test.js` (T056a, already built and reviewed) pins the exact hand-off
 * shape for the "Make new spare codes" flow: `navigate('SpareCodes', { spareCodes: CODES })` --
 * route name `SpareCodes`, plain data params, never a function. This screen is therefore assumed
 * to read its ten codes from `route.params.spareCodes`, following this repo's own
 * `route.params` convention for a screen reached with arguments (`AddRelativeScreen.js`:
 * `const edit = route?.params?.edit ?? null`) -- `{ navigation, route }` as props, not a
 * destructured custom prop shape. `SecondStepSetupScreen.test.js` (this same task) pins the
 * *other* caller of this same route the identical way (`navigate('SpareCodes', { spareCodes })`
 * on a successful "Turn on"), so both flows land here through one single contract -- this screen
 * has no way to tell which flow sent it the codes, and does not need to.
 *
 * ## A plain, stateless presentational screen -- mirrors the web's `SpareCodes.jsx`
 *
 * The already-built, reviewed-clean web equivalent (`foot-print-web/src/components/Security/
 * SpareCodes.jsx`, 074 T038) is deliberately stateless: it takes the ten codes as a prop and has
 * no way to fetch or re-fetch a set, which is the mechanism -- or rather the deliberate absence
 * of one -- behind "leaving the page loses the codes: they are never shown again." This screen
 * follows the same shape: it never calls any `SecondStepApi` function at all. Several tests below
 * assert that absence directly, by mocking the whole module and checking nothing in it is ever
 * called.
 *
 * ## Copy -- this repo's own existing clipboard convention
 *
 * `expo-clipboard`'s `Clipboard.setStringAsync`, the same call `ShareMemorySheet.js` already uses
 * for a copy-to-clipboard action in this app (mocked explicitly below, the same way
 * `ShareMemorySheet.test.js` mocks it -- there is no built-in automock for this native module).
 *
 * ## Download -- assumed to be this app's existing share-sheet convention, not a new file-save path
 *
 * The task line allows "share sheet or file." This app has an established share-sheet
 * convention already (`ShareMemorySheet.js`'s `Share.share({ message: text })`, from
 * `react-native`) and no established "save a file to disk with no further app" path at all -- a
 * phone has no browser-style download folder a `Download` button could silently write into
 * without the OS's own share/save UI standing in. Download is therefore assumed to call
 * `Share.share({ message: <the ten codes as text> })`, the OS share sheet from which the person
 * can choose to save it (e.g. to Files) or send it on -- reusing `ShareMemorySheet.js`'s own
 * mechanism for "hand this content to whatever the person picks" rather than inventing a new
 * one. If T058 instead adds a real file-write path (`expo-file-system` + `expo-sharing`, the
 * pattern `MemoryDetailModal.js`'s "Save photo" uses for a *binary*), the one assertion below
 * that cares about the mechanism (`Share.share` called, not the clipboard) would need updating
 * alongside it; every other assertion here only cares that Download exists and can be used
 * without throwing, which holds either way.
 *
 * ## The tick and Done -- mirrors `AddRelativeScreen.js`'s own `Tick` component convention
 *
 * `AddRelativeScreen.js`'s own `Tick` helper (`TouchableOpacity` with
 * `accessibilityRole="checkbox"` and `accessibilityState={{ checked, disabled }}`) is this
 * repo's existing convention for a tick, not invented here. Done besides it follows
 * `SecondStepManageScreen.test.js`'s own `isDisabled` convention for a gated submit button.
 *
 * ## Where Done goes -- assumed, flagged for T058 to confirm or adjust
 *
 * `SpareCodesScreen` is reached from two different stack positions (straight from
 * `SecondStepSetupScreen` on first turning two-step on, or from `SecondStepManageScreen` on
 * "Make new spare codes") -- a plain `navigation.goBack()` on Done would return to whichever of
 * those screens sent it here, which is the wrong destination in the first-turn-on case (back to
 * the password/code form, not Settings). This app already has a precedent for "end a completed
 * flow by returning all the way to the screen that started it, not one step back":
 * `FamilyScreen.js`'s `onHome={() => navigation.popToTop?.()}`. Done is therefore assumed to call
 * `navigation.popToTop?.()` -- the same optional-chaining form, for the same reason (a parent
 * that stubs `navigation` with only the methods a given test needs should not have to supply
 * every possible one). This is an assumption, not a spec requirement (spec.md and the prototype
 * only say Done exists and is gated on the tick) -- T058 may reasonably implement it differently
 * as long as Done still ends the flow rather than returning to the form that led here.
 *
 * ## TestIDs
 *
 * `spare-codes-` prefixed throughout, mirroring `SecondStepManageScreen.test.js`'s own
 * `second-step-manage-` prefix convention: `spare-codes-copy`, `-download`, `-tick`, `-done`.
 * `back` (matches `ChangePasswordScreen.js`'s own testID) for the "‹ Settings" header link the
 * prototype (`a-p-2fa-codes.jpg`) shows, independent of Done.
 */
jest.setTimeout(30000);

// Mocked explicitly, the same way `ShareMemorySheet.test.js` already mocks this native module.
jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn().mockResolvedValue(undefined),
}));

const mockGetStatus = jest.fn();
const mockSetup = jest.fn();
const mockEnable = jest.fn();
const mockRefreshSpareCodes = jest.fn();
const mockDisable = jest.fn();
jest.mock('../../api/SecondStepApi', () => ({
  __esModule: true,
  getStatus: (...args) => mockGetStatus(...args),
  setup: (...args) => mockSetup(...args),
  enable: (...args) => mockEnable(...args),
  refreshSpareCodes: (...args) => mockRefreshSpareCodes(...args),
  disable: (...args) => mockDisable(...args),
  default: {
    getStatus: (...args) => mockGetStatus(...args),
    setup: (...args) => mockSetup(...args),
    enable: (...args) => mockEnable(...args),
    refreshSpareCodes: (...args) => mockRefreshSpareCodes(...args),
    disable: (...args) => mockDisable(...args),
  },
}));

import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';

import SpareCodesScreen from '../SpareCodesScreen';

const leaves = (n) => (n == null ? [] : typeof n === 'string' ? [n]
  : Array.isArray(n) ? n.flatMap(leaves) : leaves(n.children));
const texts = (r) => leaves(r.toJSON()).join('');
const byId = (r, id) => r.root.findByProps({ testID: id });
const tryById = (r, id) => { try { return byId(r, id); } catch { return null; } };
const isDisabled = (node) => !!(node.props.disabled || node.props.accessibilityState?.disabled);
const isChecked = (node) => !!node.props.accessibilityState?.checked;

const CODES = [
  '4F7K-92QD', 'M3XT-81LB',
  'R6WA-40ZE', 'H9PC-27VN',
  'T2JD-65YU', 'B8GS-13KM',
  'Z5NF-74RQ', 'C1VE-96HX',
  'L7UA-58TW', 'Y4MK-30DJ',
];

const mockGoBack = jest.fn();
const mockPopToTop = jest.fn();
const mockNavigate = jest.fn();

async function mount(spareCodes = CODES) {
  let r;
  await act(async () => {
    r = TestRenderer.create(
      <SpareCodesScreen
        navigation={{ goBack: mockGoBack, popToTop: mockPopToTop, navigate: mockNavigate }}
        route={{ params: { spareCodes } }}
      />,
    );
  });
  return r;
}

const press = async (r, id) => {
  await act(async () => { await byId(r, id).props.onPress(); });
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe('reads its ten codes from route.params.spareCodes (the contract T056a pinned)', () => {
  it('shows all ten codes it was given', async () => {
    const r = await mount();

    CODES.forEach((code) => expect(texts(r)).toContain(code));
  });

  it('shows exactly the codes it was given, not some other fixed set', async () => {
    const otherCodes = CODES.map((c) => `Z${c}`);
    const r = await mount(otherCodes);

    otherCodes.forEach((code) => expect(texts(r)).toContain(code));
  });

  it('never calls any SecondStepApi function -- the codes shown are only ever the ones passed in, never fetched or re-fetched', async () => {
    await mount();

    expect(mockGetStatus).not.toHaveBeenCalled();
    expect(mockSetup).not.toHaveBeenCalled();
    expect(mockEnable).not.toHaveBeenCalled();
    expect(mockRefreshSpareCodes).not.toHaveBeenCalled();
    expect(mockDisable).not.toHaveBeenCalled();
  });
});

describe('the back link (a-p-2fa-codes)', () => {
  it('shows "‹ Settings" and calls goBack without calling the API', async () => {
    const r = await mount();

    expect(texts(r)).toContain('‹ Settings');
    await press(r, 'back');

    expect(mockGoBack).toHaveBeenCalledTimes(1);
    expect(mockRefreshSpareCodes).not.toHaveBeenCalled();
  });
});

describe('Copy (FR-002, tasks.md Assumptions on the clipboard)', () => {
  it('puts all ten codes on the clipboard', async () => {
    const r = await mount();

    await press(r, 'spare-codes-copy');

    expect(Clipboard.setStringAsync).toHaveBeenCalledTimes(1);
    const copied = Clipboard.setStringAsync.mock.calls[0][0];
    CODES.forEach((code) => expect(copied).toContain(code));
  });

  it('shows a note beside Copy that other apps on the device may read the clipboard', async () => {
    const r = await mount();

    expect(texts(r)).toMatch(/other apps.*(may|can) read.*clipboard/i);
  });
});

describe('Download (FR-002, a-p-2fa-codes)', () => {
  it('offers a Download action that can be used without error', async () => {
    jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    const r = await mount();

    await press(r, 'spare-codes-download');

    expect(() => byId(r, 'spare-codes-download')).not.toThrow();
  });

  it('does not put the codes on the clipboard -- Download and Copy are different actions', async () => {
    jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    const r = await mount();

    await press(r, 'spare-codes-download');

    expect(Clipboard.setStringAsync).not.toHaveBeenCalled();
  });
});

describe('"I have saved these" and Done (FR-002)', () => {
  it('the tick starts unticked and Done starts disabled', async () => {
    const r = await mount();

    expect(isChecked(byId(r, 'spare-codes-tick'))).toBe(false);
    expect(isDisabled(byId(r, 'spare-codes-done'))).toBe(true);
  });

  it('ticking "I have saved these" enables Done', async () => {
    const r = await mount();

    await press(r, 'spare-codes-tick');

    expect(isChecked(byId(r, 'spare-codes-tick'))).toBe(true);
    expect(isDisabled(byId(r, 'spare-codes-done'))).toBe(false);
  });

  it('un-ticking disables Done again', async () => {
    const r = await mount();

    await press(r, 'spare-codes-tick');
    await press(r, 'spare-codes-tick');

    expect(isChecked(byId(r, 'spare-codes-tick'))).toBe(false);
    expect(isDisabled(byId(r, 'spare-codes-done'))).toBe(true);
  });

  it('tapping Done (once ticked) ends the flow at Settings', async () => {
    const r = await mount();

    await press(r, 'spare-codes-tick');
    await press(r, 'spare-codes-done');

    // Whole-branch review fix (Important 5), reproduced live. T058's assumed destination was
    // `navigation.popToTop?.()`, borrowed from `FamilyScreen.js`'s `onHome` -- but `Settings`
    // is itself a pushed `Stack.Screen` on the same root stack as the two-step screens
    // (`AppNavigator.js`: `MainTabs` first, then `Settings`, `SecondStepSetup`,
    // `SecondStepManage`, `SpareCodes`), so popping to the *top* pops Settings off too and
    // lands on Home. The destination must be named.
    expect(mockNavigate).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledWith('Settings');
  });

  it('Done never pops to the top of the stack -- that would land on Home, not Settings (review fix)', async () => {
    const r = await mount();

    await press(r, 'spare-codes-tick');
    await press(r, 'spare-codes-done');

    expect(mockPopToTop).not.toHaveBeenCalled();
    // Nor one step back: that is whichever password/code form sent this screen here, which is
    // the whole reason a plain `goBack()` was rejected in the first place.
    expect(mockGoBack).not.toHaveBeenCalled();
  });

  it('Done does nothing while disabled (un-ticked) -- its own handler is a no-op, not relied on only the disabled prop (mirrors SecondStepManageScreen.test.js\'s own "second line of defence" convention for a gated submit)', async () => {
    const r = await mount();

    await press(r, 'spare-codes-done');

    expect(mockNavigate).not.toHaveBeenCalled();
    expect(mockPopToTop).not.toHaveBeenCalled();
    expect(mockGoBack).not.toHaveBeenCalled();
  });
});

describe('the codes are never shown again (tasks.md Assumptions)', () => {
  it('offers no "show again" affordance, and has no code path that could re-fetch a lost set', async () => {
    const r = await mount();

    expect(tryById(r, 'spare-codes-show-again')).toBeNull();
    expect(texts(r)).not.toMatch(/show.*again/i);
    // The service-call assertions above (describe block "reads its ten codes...") are what make
    // this true, not a check performed again here: this screen has no function it could call to
    // get a set of codes other than the one it was handed.
  });
});
