/**
 * SecondStepManageScreen (feature 074, specs/074-settings-rest, User Story 2: two-step sign-in).
 *
 * 074 T056a (RED). `SecondStepManageScreen.js` does not exist yet -- it is built in T058. Every
 * test below is expected to fail with "Cannot find module" until then.
 *
 * Covers FR-004 ("'Make new spare codes' MUST replace the whole set"), FR-005 ("Turning two-step
 * off MUST ask for confirmation and a current code or spare code first"), and tasks.md's US2
 * Acceptance Scenario 5: "Given 'Turn off', Then the app first asks 'Turn off two-step sign-in?'
 * and only on a yes does it ask for the person's password and a current code or a spare code, and
 * turn it off; sign-in then asks for the password only. 'Make new spare codes' asks for the
 * password and a code the same way."
 *
 * ## One screen, two modes -- the shape pinned by T056 (`SettingsScreen.secondStep.test.js`)
 *
 * `SettingsScreen.js`'s "Make new spare codes" and "Turn off" rows both navigate to a single
 * route, `SecondStepManage`, passing `{ action: 'newSpareCodes' }` or `{ action: 'turnOff' }`
 * (T056's own documented assumption, confirmed here rather than re-litigated). This screen is
 * therefore assumed to read its mode off `route.params.action`, following this repo's own
 * `route.params` convention for a screen reached with arguments (`EventDetailScreen.js`:
 * `const { eventId, event: initialEvent } = route.params || {}`) -- `{ navigation, route }` as
 * props, not a destructured custom prop shape.
 *
 * ## Per the task line, only "Turn off" gets a yes/no confirmation
 *
 * `action: 'turnOff'` starts on a confirm step -- the exact words "Turn off two-step sign-in?",
 * a "Yes, turn it off" button and a "Cancel" button (the "Yes, <specific action>" / "Cancel"
 * phrasing already used elsewhere in this codebase for a confirm-first destructive action, and
 * exactly mirrored by the web's own RED test for the same scenario,
 * `foot-print-web/src/components/Security/SecondStepBlock.test.jsx`). Only "Yes, turn it off"
 * moves on to the password+code step; "Cancel" there, and "Cancel" at the password+code step
 * itself, leave two-step exactly as it was and never call the API -- both go back
 * (`navigation.goBack()`), mirroring `ChangePasswordScreen.test.js`'s/`DeleteAccountScreen.js`'s
 * own back-button convention for a screen reached by its own route rather than rendered inline.
 *
 * `action: 'newSpareCodes'` skips straight to the password+code step -- no confirmation -- per the
 * task line ("Make new spare codes asks directly for the password and a code... only 'Turn off'
 * gets the yes/no confirmation").
 *
 * ## The password+code step: mirrors `SecondStepSignInScreen.js`'s own established shape
 *
 * Same field/toggle convention as `SecondStepSignInScreen.js` (FR-003's sign-in challenge,
 * already built): a password field, a "6-digit code" field shown by default, and a
 * "Use a spare code" / "Use the 6-digit code instead" toggle that swaps it for a spare-code
 * field -- not a new shape invented for this screen. The submit button is disabled (and, as a
 * second line of defence, its handler is a no-op) until *both* a password and a code (either
 * kind) are present -- no second-step change can be attempted with an incomplete pair, per the
 * task line.
 *
 * ## Where the new ten spare codes are shown -- revised in fix round 1 (Critical 1 + 2)
 *
 * The first version of this file assumed the finished ten codes were shown **inline**, in a
 * further step of this screen's own local state machine. Review (two independent sources) found
 * that wrong:
 *
 * 1. `specs/074-settings-rest/tasks.md`'s T057/T058 lines name `SpareCodesScreen.js` as its own
 *    separate file (not a sub-part of `SecondStepManageScreen.js` or `SecondStepSetupScreen.js`),
 *    with its own dedicated test file (`SpareCodesScreen.test.js`, a sibling task, not yet built)
 *    that pins "ten codes once with Copy and Download (share sheet or file), the tick and Done
 *    disabled until ticked" -- that Done/tick-gating behavior belongs there, not here.
 * 2. The already-built, reviewed-clean web equivalent confirms the shape directly:
 *    `foot-print-web/src/components/Security/SpareCodes.jsx` is a single, reusable, **stateless**
 *    component (`{ spareCodes, onDone }` props). Neither `SecondStepSetup.jsx` (initial setup) nor
 *    `SecondStepBlock.jsx` (turn off / refresh codes) renders it inline -- both hand the new codes
 *    **up** via a callback (`onEnabled(spareCodes)`, `onNewSpareCodes(spareCodes)`,
 *    `SecondStepBlock.jsx`'s own doc comment explains why: only the page-level component could
 *    actually replace the *whole* Security tab, `SecurityPanel` included, to match the design) to
 *    `SettingsPage.jsx`, the only thing that ever mounts `<SpareCodes spareCodes={...}
 *    onDone={...} />` -- reused identically for both the first-set and the refreshed-set flows
 *    (`foot-print-web/src/pages/Settings/SettingsPage.jsx`, around the `secondStepView ===
 *    'spare-codes'` branch).
 *
 * The phone has no parent that conditionally swaps a sibling in and out the way `SettingsPage.jsx`
 * does, but it does have the exact equivalent of "hand the result to the thing that owns the
 * shared display": navigate to it. tasks.md's T058 builds `SpareCodesScreen.js` as its own
 * registered route, so on a successful `newSpareCodes` submit, this screen is assumed to call
 * `navigation.navigate('SpareCodes', { spareCodes })` exactly once -- `'SpareCodes'`, following
 * this very file's own `navigate('SecondStepManage', { action })` convention (`SecondStepSetup` /
 * `SecondStepManage`, T056/this file: drop the trailing `Screen`), and plain data params, the same
 * shape every other data-carrying `navigate` call in this codebase uses
 * (`EventDetailScreen.js` -> `navigate('EventGuests', { eventId, guests })`,
 * `EventsScreen.js` -> `navigate('EventDetail', { eventId, event })`) -- never a function, which
 * this codebase never passes through `navigate`. This screen does nothing else for that path: no
 * inline rendering of the codes, no screen-local Done/tick-gated button, and no `goBack()` of its
 * own (it is handing off forward to a new screen, not returning) -- all three remain
 * `SpareCodesScreen.js`'s own job, pinned by T057's test file, not re-pinned here. `turnOff` is
 * unaffected by this fix: on success there is nothing further to show, so it still goes back
 * immediately, the same as a successful `ChangePasswordScreen` submit already does.
 *
 * ## Wrong password / wrong code wording -- assumed, not specified
 *
 * spec.md says these must be shown, not what they say. Two distinct, assumed strings are pinned
 * here so the two failures can never be confused for one another: `WRONG_PASSWORD_MESSAGE` for a
 * 403 `wrong_password`, and `WRONG_CODE_MESSAGE` for a 400 `invalid_code` -- the latter reusing
 * `SecondStepSignInScreen.js`'s own existing wording for exactly this failure ("That code was not
 * accepted. Please try again."), rather than inventing new copy for the same idea. A reasonable
 * implementation choice of different exact wording is not itself a defect; what matters, and what
 * these tests actually pin, is that the two cases read differently from one another and that each
 * leaves the form up, pointed at the field it is about, for another try.
 *
 * ## TestIDs
 *
 * Follows `ChangePasswordScreen.test.js`'s/`SecondStepSignInScreen.test.js`'s testID + `byId`
 * convention. All of this screen's own testIDs are prefixed `second-step-manage-` to keep them
 * unambiguous against `SecondStepSignInScreen`'s own `second-step-*` ids, should both ever be
 * mounted in the same tree (they are not today, but the prefixes cost nothing and remove the
 * risk): `second-step-manage-confirm-yes`, `-confirm-cancel`, `-password`, `-code`,
 * `-spare-code`, `-use-spare`, `-submit`, `-cancel`. (No `-done`: that button is
 * `SpareCodesScreen.js`'s own, per the fix above.)
 */
jest.setTimeout(30000);

const mockDisable = jest.fn();
const mockRefreshSpareCodes = jest.fn();
jest.mock('../../api/SecondStepApi', () => ({
  __esModule: true,
  disable: (...args) => mockDisable(...args),
  refreshSpareCodes: (...args) => mockRefreshSpareCodes(...args),
  default: {
    disable: (...args) => mockDisable(...args),
    refreshSpareCodes: (...args) => mockRefreshSpareCodes(...args),
  },
}));

import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

import SecondStepManageScreen from '../SecondStepManageScreen';

const leaves = (n) => (n == null ? [] : typeof n === 'string' ? [n]
  : Array.isArray(n) ? n.flatMap(leaves) : leaves(n.children));
const texts = (r) => leaves(r.toJSON()).join('');
const byId = (r, id) => r.root.findByProps({ testID: id });
const tryById = (r, id) => { try { return byId(r, id); } catch { return null; } };

const WRONG_PASSWORD_MESSAGE = 'That password was not right. Please try again.';
const WRONG_CODE_MESSAGE = 'That code was not accepted. Please try again.';

const CODES = Array.from({ length: 10 }, (_, i) => `CODE${i}-0000`);

const mockGoBack = jest.fn();
const mockNavigate = jest.fn();

async function mount(action) {
  let r;
  await act(async () => {
    r = TestRenderer.create(
      <SecondStepManageScreen
        navigation={{ goBack: mockGoBack, navigate: mockNavigate }}
        route={{ params: { action } }}
      />,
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
const isDisabled = (node) => !!(node.props.disabled || node.props.accessibilityState?.disabled);

beforeEach(() => {
  jest.clearAllMocks();
});

describe('turnOff: confirmation comes first (FR-005, acceptance scenario 5)', () => {
  it('shows "Turn off two-step sign-in?" with Yes/Cancel, and no password/code fields or API call yet', async () => {
    const r = await mount('turnOff');

    expect(texts(r)).toContain('Turn off two-step sign-in?');
    expect(texts(r)).toContain('Yes, turn it off');
    expect(() => byId(r, 'second-step-manage-confirm-yes')).not.toThrow();
    expect(() => byId(r, 'second-step-manage-confirm-cancel')).not.toThrow();
    expect(tryById(r, 'second-step-manage-password')).toBeNull();
    expect(tryById(r, 'second-step-manage-code')).toBeNull();
    expect(mockDisable).not.toHaveBeenCalled();
  });

  it('"Cancel" at the confirm step goes back, leaving two-step on and calling no API', async () => {
    const r = await mount('turnOff');

    await press(r, 'second-step-manage-confirm-cancel');

    expect(mockGoBack).toHaveBeenCalledTimes(1);
    expect(mockDisable).not.toHaveBeenCalled();
  });

  it('only "Yes, turn it off" moves on to the password+code step, still without calling the API', async () => {
    const r = await mount('turnOff');

    await press(r, 'second-step-manage-confirm-yes');

    expect(texts(r)).not.toContain('Turn off two-step sign-in?');
    expect(() => byId(r, 'second-step-manage-password')).not.toThrow();
    expect(() => byId(r, 'second-step-manage-code')).not.toThrow();
    expect(mockDisable).not.toHaveBeenCalled();
  });
});

describe('newSpareCodes: no confirmation step (task line: only "Turn off" gets one)', () => {
  it('goes straight to the password+code step -- the turn-off confirm question never appears', async () => {
    const r = await mount('newSpareCodes');

    expect(texts(r)).not.toContain('Turn off two-step sign-in?');
    expect(tryById(r, 'second-step-manage-confirm-yes')).toBeNull();
    expect(() => byId(r, 'second-step-manage-password')).not.toThrow();
    expect(() => byId(r, 'second-step-manage-code')).not.toThrow();
    expect(mockRefreshSpareCodes).not.toHaveBeenCalled();
  });
});

describe('both modes: no second-step change without both a password and a code', () => {
  it.each(['turnOff', 'newSpareCodes'])(
    '%s: submit starts disabled, stays disabled with only one of the two, enables with both',
    async (action) => {
      const r = await mount(action);
      if (action === 'turnOff') await press(r, 'second-step-manage-confirm-yes');

      expect(isDisabled(byId(r, 'second-step-manage-submit'))).toBe(true);

      await typeInto(r, 'second-step-manage-password', 'hunter2');
      expect(isDisabled(byId(r, 'second-step-manage-submit'))).toBe(true);

      await typeInto(r, 'second-step-manage-code', '123456');
      expect(isDisabled(byId(r, 'second-step-manage-submit'))).toBe(false);
    },
  );

  it.each(['turnOff', 'newSpareCodes'])(
    '%s: a code with no password still leaves submit disabled',
    async (action) => {
      const r = await mount(action);
      if (action === 'turnOff') await press(r, 'second-step-manage-confirm-yes');

      await typeInto(r, 'second-step-manage-code', '123456');

      expect(isDisabled(byId(r, 'second-step-manage-submit'))).toBe(true);
    },
  );

  it.each(['turnOff', 'newSpareCodes'])(
    '%s: pressing submit with an incomplete pair never calls the API',
    async (action) => {
      const r = await mount(action);
      if (action === 'turnOff') await press(r, 'second-step-manage-confirm-yes');

      await typeInto(r, 'second-step-manage-password', 'hunter2');
      await press(r, 'second-step-manage-submit');

      expect(mockDisable).not.toHaveBeenCalled();
      expect(mockRefreshSpareCodes).not.toHaveBeenCalled();
    },
  );
});

describe('turnOff: submitting turns two-step off (FR-005)', () => {
  it('calls second-step/disable with the password and the 6-digit code, then goes back', async () => {
    mockDisable.mockResolvedValue(true);
    const r = await mount('turnOff');
    await press(r, 'second-step-manage-confirm-yes');
    await typeInto(r, 'second-step-manage-password', 'hunter2');
    await typeInto(r, 'second-step-manage-code', '123456');

    await press(r, 'second-step-manage-submit');

    expect(mockDisable).toHaveBeenCalledTimes(1);
    expect(mockDisable).toHaveBeenCalledWith({ password: 'hunter2', code: '123456' });
    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });

  it('"Use a spare code" swaps the field and submits spareCode instead of code', async () => {
    mockDisable.mockResolvedValue(true);
    const r = await mount('turnOff');
    await press(r, 'second-step-manage-confirm-yes');

    await press(r, 'second-step-manage-use-spare');
    expect(tryById(r, 'second-step-manage-code')).toBeNull();
    await typeInto(r, 'second-step-manage-password', 'hunter2');
    await typeInto(r, 'second-step-manage-spare-code', 'abcd-1234');

    await press(r, 'second-step-manage-submit');

    expect(mockDisable).toHaveBeenCalledTimes(1);
    expect(mockDisable).toHaveBeenCalledWith({ password: 'hunter2', spareCode: 'abcd-1234' });
  });

  it('"Cancel" at the password+code step goes back without calling disable', async () => {
    const r = await mount('turnOff');
    await press(r, 'second-step-manage-confirm-yes');
    await typeInto(r, 'second-step-manage-password', 'hunter2');

    await press(r, 'second-step-manage-cancel');

    expect(mockGoBack).toHaveBeenCalledTimes(1);
    expect(mockDisable).not.toHaveBeenCalled();
  });
});

describe('newSpareCodes: submitting replaces the whole set and hands off to SpareCodesScreen (FR-004)', () => {
  it('calls second-step/spare-codes with the password and the 6-digit code, then navigates to SpareCodes with the new ten codes -- once, and does not render them itself or go back', async () => {
    mockRefreshSpareCodes.mockResolvedValue({ spareCodes: CODES });
    const r = await mount('newSpareCodes');
    await typeInto(r, 'second-step-manage-password', 'hunter2');
    await typeInto(r, 'second-step-manage-code', '123456');

    await press(r, 'second-step-manage-submit');

    expect(mockRefreshSpareCodes).toHaveBeenCalledTimes(1);
    expect(mockRefreshSpareCodes).toHaveBeenCalledWith({ password: 'hunter2', code: '123456' });
    // Hands off to the shared SpareCodesScreen (see file header's fix-round-1 rework) -- plain
    // data params, the same `navigate('Route', { ...data })` shape used everywhere else in this
    // codebase, never a function.
    expect(mockNavigate).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledWith('SpareCodes', { spareCodes: CODES });
    // Does not also render the codes inline, and does not go back itself -- it is handing off
    // forward to a new screen, not returning. Done/tick-gating is SpareCodesScreen's own job.
    CODES.forEach((code) => expect(texts(r)).not.toContain(code));
    expect(tryById(r, 'second-step-manage-done')).toBeNull();
    expect(mockGoBack).not.toHaveBeenCalled();
  });

  it('"Use a spare code" swaps the field and submits spareCode instead of code', async () => {
    mockRefreshSpareCodes.mockResolvedValue({ spareCodes: CODES });
    const r = await mount('newSpareCodes');

    await press(r, 'second-step-manage-use-spare');
    await typeInto(r, 'second-step-manage-password', 'hunter2');
    await typeInto(r, 'second-step-manage-spare-code', 'abcd-1234');

    await press(r, 'second-step-manage-submit');

    expect(mockRefreshSpareCodes).toHaveBeenCalledTimes(1);
    expect(mockRefreshSpareCodes).toHaveBeenCalledWith({ password: 'hunter2', spareCode: 'abcd-1234' });
  });

  it('"Cancel" at the password+code step goes back without calling refreshSpareCodes', async () => {
    const r = await mount('newSpareCodes');
    await typeInto(r, 'second-step-manage-password', 'hunter2');

    await press(r, 'second-step-manage-cancel');

    expect(mockGoBack).toHaveBeenCalledTimes(1);
    expect(mockRefreshSpareCodes).not.toHaveBeenCalled();
  });
});

describe('wrong password and wrong code are shown distinctly, in both modes', () => {
  it.each(['turnOff', 'newSpareCodes'])(
    '%s: a wrong password (403 wrong_password) shows its own message and stays on the form',
    async (action) => {
      const apiMock = action === 'turnOff' ? mockDisable : mockRefreshSpareCodes;
      apiMock.mockRejectedValue(Object.assign(new Error('wrong password'), { status: 403, code: 'wrong_password' }));
      const r = await mount(action);
      if (action === 'turnOff') await press(r, 'second-step-manage-confirm-yes');
      await typeInto(r, 'second-step-manage-password', 'nope');
      await typeInto(r, 'second-step-manage-code', '123456');

      await press(r, 'second-step-manage-submit');

      expect(texts(r)).toContain(WRONG_PASSWORD_MESSAGE);
      expect(texts(r)).not.toContain(WRONG_CODE_MESSAGE);
      expect(() => byId(r, 'second-step-manage-password')).not.toThrow();
      expect(mockGoBack).not.toHaveBeenCalled();
    },
  );

  it.each(['turnOff', 'newSpareCodes'])(
    '%s: a wrong code (400 invalid_code) shows its own, distinct message and lets the person retry',
    async (action) => {
      const apiMock = action === 'turnOff' ? mockDisable : mockRefreshSpareCodes;
      apiMock.mockRejectedValue(Object.assign(new Error('invalid code'), { status: 400, code: 'invalid_code' }));
      const r = await mount(action);
      if (action === 'turnOff') await press(r, 'second-step-manage-confirm-yes');
      await typeInto(r, 'second-step-manage-password', 'hunter2');
      await typeInto(r, 'second-step-manage-code', '000000');

      await press(r, 'second-step-manage-submit');

      expect(texts(r)).toContain(WRONG_CODE_MESSAGE);
      expect(texts(r)).not.toContain(WRONG_PASSWORD_MESSAGE);
      expect(() => byId(r, 'second-step-manage-code')).not.toThrow();
      expect(mockGoBack).not.toHaveBeenCalled();
    },
  );
});
