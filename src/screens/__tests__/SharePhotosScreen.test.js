/**
 * 068 T035 -- failing tests for `SharePhotosScreen.js`, the phone equivalent of the web's
 * ShareStep1/ShareStep2/ShareStep3 (FR-003: "On the phone, Share photos MUST be three full
 * screens with the same steps and wording."), but as **one screen with three internal steps**
 * (research.md R8), not three navigator routes. Nothing exists yet; `SharePhotosScreen.js` is
 * built next (T036), against the contract pinned here.
 *
 * <h3>Contract pinned for T036</h3>
 *
 * `SharePhotosScreen({ navigation })` -- a plain prop, the same convention `JournalScreen.js` and
 * `PeopleScreen.js` already use (no `useNavigation()` hook).
 *
 * Internal state, held by the screen itself (no separate hook file, unlike the web's
 * `useShareMaker.js` -- one screen, one component, nothing else imports this state):
 *   - `step`: 1, 2 or 3 -- which of the three screens is showing.
 *   - Step 1: `personIds` (ticked *named-people* ids -- face-recognition `Person` entities from
 *     `PeopleApi.getPeople('named')`, **not** connected-account user ids), `mode`
 *     (`'any'|'all'|'only'`, default `'any'`), the live count from `PhotoShareApi.previewShare`.
 *   - Step 2: `recipientIds` -- connected-*account* user ids, ticked inside the reused
 *     `PeopleChooser` (068 T033/T034). These are a different id space from `personIds` above --
 *     a named face is not necessarily a connected account (a toddler with no login, for
 *     instance) -- matching `PhotoShareApi.sharePhotos`'s own two separate fields
 *     (`personIds`, `recipientIds`).
 *   - Step 3: the share result or error, and `shareId` -- minted once (this app's own
 *     `uuid`/`v4` convention, as `JournalService.js`/`CaptureScreen.js` already use, not a new
 *     mechanism) at the *first real* `sharePhotos` call, and reused unchanged on every "Try
 *     again" of that same attempt (`PhotoShareApi.js`'s own doc comment: a retry only shares
 *     nothing-twice if the identical id comes back from the caller).
 *
 * <h4>testIDs</h4>
 *
 * `share-photos-screen` (root, always present); `share-photos-back` (the header back control,
 * rendered on steps 1 and 2 only -- whole-branch review fix, Important 4, below -- wired to one
 * `back()`: from step 2 it returns to step 1 keeping every choice, from step 1 it calls
 * `navigation.goBack()`, leaving the screen); `share-photos-offline` (replaces step 1 entirely
 * when offline is found *on mount*, before any fetch).
 *
 * <h3>Whole-branch review fix (Important 4): no header chevron on step 3</h3>
 *
 * Step 3 no longer draws `share-photos-back` at all. It used to be present there too and simply
 * call `navigation.goBack()`, the same as Done -- but that let a person discard every choice from
 * a *failed* attempt with one tap, when the only intended ways to act on step 3 are Done
 * (success) and Try again (failure), matching the web exactly. The reviewer's own recommended
 * fix (routing it back to step 2 instead would need `shareIdRef`/idempotency state reset per
 * retry, more risk than the control is worth) is applied here: the header's `View` in that slot
 * becomes an empty, same-size placeholder on step 3, so the centred title does not shift.
 *
 * Step 1: `share-step1-loading` (the initial settings/processing/people fetch in flight);
 * `share-step1` (container); `share-step1-recognition-off` / `-recognition-unavailable`
 * (replace the list); `share-step1-still-processing` (shown as the *only* content when the list
 * would otherwise be empty, and as a note *above* an already-usable list otherwise -- the web's
 * own `ShareStep1.jsx` rule, "shows no empty list" is conditioned on the list actually being
 * empty); `share-step1-person-<id>` (`accessibilityRole="checkbox"`, carries the photo count);
 * `share-step1-mode-any` / `-all` / `-only` (`accessibilityRole="radio"`); `share-step1-count`
 * (the live count line); `share-step1-next` (disabled while `personIds` is empty).
 *
 * Step 2: `share-step2` (container) hosting the **real, unmodified** `PeopleChooser` (its own
 * testIDs: `people-chooser`, `people-row-<userId>`, `people-chip-favorites/family/friends`,
 * `people-search`, `people-save`, `people-back`, `people-chosen-count`, `people-loading`,
 * `people-failed`). Its `people` prop is assembled by the screen from three deps fired once on
 * first entering step 2: `HomeService.getConnections(accessToken)` (the family/friends id union:
 * who may receive at all -- "listing only people who can receive"),
 * `AudienceService.connections(accessToken)` (names, same accepted-friends-and-family read the
 * existing "Specific people" flow already uses), and `HomeService.getFavourites(accessToken)`
 * (the Favorites chip). A name whose id is not in the family/friends union is left off entirely,
 * exactly as the web's `ShareRecipientList.jsx` does with its own three equivalent deps.
 * `showChips` is always on. `PeopleChooser`'s own `onSave` is this step's "Share" action; its own
 * `onBack` is wired to the same `back()` as the header control.
 *
 * <p><b>Fix round 1 (Critical 1/2): FR-003's "same wording" and FR-005's "the number chosen"
 * are carried through `PeopleChooser`'s own new, optional, additive props</b> -- the same
 * precedent `showChips` already set (defaults preserve the existing "Specific people" caller,
 * `SaveAudienceSheet`, unchanged). This screen passes the web's own step 2 strings
 * (`shareMessages.js`) straight through rather than letting `PeopleChooser`'s unrelated 058-era
 * wording stand in for them: `title="Who should get them?"`, `searchPlaceholder="Search people"`,
 * `saveLabel={shareButtonCountText(includedCount)}` (e.g. `"Share 14 photos"`), and
 * `showChosenCount` turned on for FR-005's "N chosen" line (prototype
 * `13-phone-share-who-gets-them.jpg`).</p>
 *
 * Step 3: `share-step3` (container); on success: `share-step3-result` (count + recipient
 * names, "14 photos shared with Lina and Omar." -- the same `joinNames` house style
 * `homeScreenWording.js` already uses), `share-step3-failed` (fix round 1, Important 3 --
 * `result.failed`, a *distinct* channel from `heldBack`: a 200 response can still lose photos,
 * e.g. one was deleted in the meantime, spec.md's own edge case -- shown alongside, never instead
 * of, the result line, the same split the web's `ShareStep3.jsx` fix-round-1 finding already
 * established there), `share-step3-held-back` (FR-008's one named reason,
 * `result.heldBack.notNamed`, shown only when it is greater than zero) with a nested
 * `share-step3-name-them` control that calls `navigation.navigate('People')` (the real,
 * registered route -- `AppNavigator.js`), `share-step3-done` (calls `navigation.goBack()`); on a
 * hard failure (the promise from `sharePhotos` rejects) or an offline refusal at the moment of
 * sharing: `share-step3-error`, `share-step3-try-again` (calls the exact same share action
 * again, with the same `shareId`), `share-step3-done` (also `navigation.goBack()` -- there is
 * nothing to resume). `share-photos-back` is **not** rendered on step 3 at all (whole-branch
 * review fix, Important 4, above) -- Done and Try again are the only controls offered there.
 *
 * <h3>Offline -- the two checkpoints the task brief names</h3>
 *
 * "checked on mount/at the share action": (1) offline *on mount* shows `share-photos-offline`
 * instead of step 1, and **no** fetch is made (`getPeopleSettings`/`getProcessingSummary`/
 * `getPeople` are never called); (2) offline *at the moment "Share" is pressed* (step 2's
 * `PeopleChooser` may already be fully loaded from when the phone was online) refuses the
 * attempt without ever calling `PhotoShareApi.sharePhotos`, surfaced through the same
 * `share-step3-error`/`share-step3-try-again` pair a hard failure uses, with the same
 * connection-needed wording `PhotosSheet.js` already established for this exact edge case
 * ("A connection is needed to share photos."). Offline detection follows that same file's own
 * `useIsOffline()` pattern -- `NetworkMonitor.isOffline()`/`isOnline()`, read through a hook
 * subscribed via `NetworkMonitor.addListener`.
 *
 * <h3>Fix round 1 (Important 5): step 1's own wording is pinned too</h3>
 *
 * FR-003 is the headline requirement of this whole file, so step 1's title, instruction and the
 * three mode labels are asserted against the web's own exact strings (`shareMessages.js`'s
 * `SHARE_STEP1_TEXT`/`SHARE_MODE_LABELS`), not just the recognition-off/unavailable/still-reading
 * messages (already pinned before this fix round).
 *
 * <h3>Deliberate simplification versus the web</h3>
 *
 * The web's `useShareMaker.js` additionally reads `previewShare`'s own per-call `recognition`
 * field and can reach a dedicated `'recognition-off'` phase from *that* signal, distinct from
 * `ShareStep1.jsx`'s up-front settings check. This screen does not: the up-front
 * `getPeopleSettings()` check is the one source of truth for whether recognition is on here --
 * `previewShare`'s response is read only for `included`. This file does not assert anything
 * about `previewShare`'s own `recognition` field for that reason.
 */

jest.mock('react-native-safe-area-context', () => {
  const R = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => R.createElement(View, rest, children) };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));

jest.mock('../../api/PeopleApi', () => ({
  getPeopleSettings: jest.fn(),
  getProcessingSummary: jest.fn(),
  getPeople: jest.fn(),
}));

jest.mock('../../api/PhotoShareApi', () => ({
  previewShare: jest.fn(),
  sharePhotos: jest.fn(),
}));

jest.mock('../../services/HomeService', () => ({
  getConnections: jest.fn(),
  getFavourites: jest.fn(),
}));

jest.mock('../../services/AudienceService', () => ({
  connections: jest.fn(),
}));

jest.mock('../../sync/NetworkMonitor', () => ({
  NetworkMonitor: {
    isOffline: jest.fn(() => false),
    isOnline: jest.fn(() => true),
    addListener: jest.fn(() => () => {}),
  },
}));

import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import SharePhotosScreen from '../SharePhotosScreen';
import { useAuth } from '../../context/AuthContext';
import { getPeopleSettings, getProcessingSummary, getPeople } from '../../api/PeopleApi';
import { previewShare, sharePhotos } from '../../api/PhotoShareApi';
import { getConnections, getFavourites } from '../../services/HomeService';
import { connections as getConnectionNames } from '../../services/AudienceService';
import { NetworkMonitor } from '../../sync/NetworkMonitor';

global.IS_REACT_ACT_ENVIRONMENT = true;

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

// Step 1's named people (face-recognition Person entities) -- `p-nobody` has no photos and must
// never appear (tasks.md: "those with none left out").
const NAMED_PEOPLE = {
  people: [
    { id: 'p-sami', name: 'Sami', photoCount: 14, status: 'named' },
    { id: 'p-lina', name: 'Lina', photoCount: 9, status: 'named' },
    { id: 'p-omar', name: 'Omar', photoCount: 6, status: 'named' },
    { id: 'p-nobody', name: 'Nobody', photoCount: 0, status: 'named' },
  ],
};

const SETTINGS_ON = { enabled: true, available: true, answered: true };
const SETTINGS_OFF = { enabled: false, available: true, answered: true };
const SETTINGS_UNAVAILABLE = { enabled: true, available: false, answered: true };
const PROCESSING_ZEROES = { notScheduled: 0, pending: 0, done: 40, failed: 0 };
const PROCESSING_WORKING = { notScheduled: 2, pending: 1, done: 5, failed: 0 };

// Step 2's connected accounts (a different id space from the named people above).
const HOME_CONNECTIONS = { self: 'me', family: ['u-lina', 'u-sami'], friends: ['u-omar'], past: [] };
// `u-extra` is a defensive case: present in the names read but absent from the family/friends
// union -- must never show up in the chooser (two separate network reads can disagree).
const CONNECTION_NAMES = [
  { userId: 'u-lina', name: 'Lina' },
  { userId: 'u-omar', name: 'Omar' },
  { userId: 'u-sami', name: 'Sami' },
  { userId: 'u-extra', name: 'Extra' },
];
const FAVOURITES = ['u-omar'];

const OFFLINE_TEXT = 'A connection is needed to share photos.';

// ---------------------------------------------------------------------------
// Harness -- the same shape `JournalScreen.photosIcon.test.js` and `PeopleScreen.test.js` use.
// ---------------------------------------------------------------------------

const navigation = { navigate: jest.fn(), goBack: jest.fn() };

let trees = [];
const mount = async () => {
  let tree;
  await act(async () => {
    tree = renderer.create(<SharePhotosScreen navigation={navigation} />);
  });
  trees.push(tree);
  return tree;
};

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
};

const byTestId = (tree, id) => tree.root.findAllByProps({ testID: id })[0];
const allByTestId = (tree, id) => tree.root.findAllByProps({ testID: id });
const has = (tree, id) => allByTestId(tree, id).length > 0;

const pressable = (tree, id) => {
  const node = tree.root.findAllByProps({ testID: id }).find((n) => typeof n.props?.onPress === 'function');
  if (!node) throw new Error(`no pressable control with testID "${id}"`);
  return node;
};

const tap = async (tree, id) => {
  await act(async () => {
    pressable(tree, id).props.onPress();
  });
  await flush();
};

const textOf = (node) =>
  (Array.isArray(node.props.children) ? node.props.children.flat(5) : [node.props.children])
    .filter((c) => typeof c === 'string' || typeof c === 'number')
    .join('');
// Accepts either a mounted tree (uses `.root`) or a single test-instance node (as `byTestId`
// returns) -- a node has no `.root` of its own, only a tree does.
const allText = (nodeOrTree) => (nodeOrTree.root || nodeOrTree).findAllByType(Text).map(textOf).join(' | ');

/** Advances a freshly-mounted, online screen to step 2: ticks `p-sami`, presses Next. */
async function advanceToStep2(tree) {
  await tap(tree, 'share-step1-person-p-sami');
  await tap(tree, 'share-step1-next');
}

// ---------------------------------------------------------------------------

beforeEach(() => {
  jest.clearAllMocks();
  useAuth.mockReturnValue({ accessToken: 'token-1', user: { id: 'me' } });

  getPeopleSettings.mockResolvedValue(SETTINGS_ON);
  getProcessingSummary.mockResolvedValue(PROCESSING_ZEROES);
  getPeople.mockResolvedValue(NAMED_PEOPLE);

  previewShare.mockImplementation(({ mode }) => {
    if (mode === 'all') return Promise.resolve({ included: 5, recognition: 'on' });
    if (mode === 'only') return Promise.resolve({ included: 3, recognition: 'on' });
    return Promise.resolve({ included: 14, recognition: 'on' }); // 'any', the default
  });
  sharePhotos.mockResolvedValue({
    shared: 14,
    recipients: [{ userId: 'u-lina', name: 'Lina' }, { userId: 'u-omar', name: 'Omar' }],
    heldBack: { notNamed: 3, processing: 0, failed: 0 },
    failed: 0,
  });

  getConnections.mockResolvedValue(HOME_CONNECTIONS);
  getConnectionNames.mockResolvedValue(CONNECTION_NAMES);
  getFavourites.mockResolvedValue(FAVOURITES);

  NetworkMonitor.isOffline.mockReturnValue(false);
  NetworkMonitor.isOnline.mockReturnValue(true);
  NetworkMonitor.addListener.mockReturnValue(() => {});
});

afterEach(() => {
  while (trees.length) {
    const tree = trees.pop();
    try {
      act(() => tree.unmount());
    } catch {
      /* already gone */
    }
  }
});

// ---------------------------------------------------------------------------
// Step 1: named people with counts, any/all/only, the live count, recognition-off / still-
// reading messages.
// ---------------------------------------------------------------------------

describe('step 1 -- whose photos', () => {
  it('shows the initial fetch in flight, then the named people with their photo counts', async () => {
    let resolveSettings;
    getPeopleSettings.mockReturnValue(new Promise((resolve) => { resolveSettings = resolve; }));

    const tree = await mount();
    expect(byTestId(tree, 'share-step1-loading')).toBeDefined();

    await act(async () => {
      resolveSettings(SETTINGS_ON);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(byTestId(tree, 'share-step1-loading')).toBeUndefined();
    expect(byTestId(tree, 'share-step1-person-p-sami')).toBeDefined();
    expect(byTestId(tree, 'share-step1-person-p-lina')).toBeDefined();
    expect(byTestId(tree, 'share-step1-person-p-omar')).toBeDefined();
    // Zero photos -- left out entirely.
    expect(byTestId(tree, 'share-step1-person-p-nobody')).toBeUndefined();
    expect(allText(tree)).toContain('14');
    expect(allText(tree)).toContain('9');
    expect(allText(tree)).toContain('6');

    expect(getPeople).toHaveBeenCalledWith('named');
  });

  it('pins the title, instruction and the three mode labels to the web\'s own wording (FR-003)', async () => {
    const tree = await mount();

    expect(allText(tree)).toContain('Whose photos?');
    expect(allText(tree)).toContain('Tick the people in the photos you want to share.');

    await tap(tree, 'share-step1-person-p-sami');

    expect(allText(byTestId(tree, 'share-step1-mode-any'))).toContain('Photos with any of them');
    expect(allText(byTestId(tree, 'share-step1-mode-all'))).toContain('Photos with all of them');
    expect(allText(byTestId(tree, 'share-step1-mode-only'))).toContain('Only photos of them');
  });

  it('ticking someone asks for the live count and shows it', async () => {
    const tree = await mount();

    expect(pressable(tree, 'share-step1-person-p-sami').props.accessibilityState.checked).toBe(false);

    await tap(tree, 'share-step1-person-p-sami');

    expect(pressable(tree, 'share-step1-person-p-sami').props.accessibilityState.checked).toBe(true);
    expect(previewShare).toHaveBeenCalledWith({ personIds: ['p-sami'], mode: 'any' });
    expect(allText(byTestId(tree, 'share-step1-count'))).toContain('14');
  });

  it('ticking a second person asks again with both ids, in the order ticked', async () => {
    const tree = await mount();
    await tap(tree, 'share-step1-person-p-sami');
    await tap(tree, 'share-step1-person-p-lina');

    expect(previewShare).toHaveBeenLastCalledWith({ personIds: ['p-sami', 'p-lina'], mode: 'any' });
  });

  it('any / all / only each re-ask for the live count with the new mode', async () => {
    const tree = await mount();
    await tap(tree, 'share-step1-person-p-sami');
    expect(allText(byTestId(tree, 'share-step1-count'))).toContain('14');

    await tap(tree, 'share-step1-mode-all');
    expect(previewShare).toHaveBeenLastCalledWith({ personIds: ['p-sami'], mode: 'all' });
    expect(allText(byTestId(tree, 'share-step1-count'))).toContain('5');
    expect(pressable(tree, 'share-step1-mode-all').props.accessibilityState.selected).toBe(true);
    expect(pressable(tree, 'share-step1-mode-any').props.accessibilityState.selected).toBe(false);

    await tap(tree, 'share-step1-mode-only');
    expect(previewShare).toHaveBeenLastCalledWith({ personIds: ['p-sami'], mode: 'only' });
    expect(allText(byTestId(tree, 'share-step1-count'))).toContain('3');
  });

  it('Next is unavailable until somebody is ticked', async () => {
    const tree = await mount();
    const next = () => byTestId(tree, 'share-step1-next');

    expect(next().props.disabled).toBe(true);

    await tap(tree, 'share-step1-person-p-sami');

    expect(next().props.disabled).toBe(false);
  });

  it('recognition off: says so, shows no list, and never asks for a live count', async () => {
    getPeopleSettings.mockResolvedValue(SETTINGS_OFF);

    const tree = await mount();

    expect(byTestId(tree, 'share-step1-recognition-off')).toBeDefined();
    expect(allText(tree)).toContain('Face recognition is off');
    expect(byTestId(tree, 'share-step1-person-p-sami')).toBeUndefined();
    expect(byTestId(tree, 'share-step1-next').props.disabled).toBe(true);
    expect(previewShare).not.toHaveBeenCalled();
  });

  it('recognition unavailable: says so, shows no list', async () => {
    getPeopleSettings.mockResolvedValue(SETTINGS_UNAVAILABLE);

    const tree = await mount();

    expect(byTestId(tree, 'share-step1-recognition-unavailable')).toBeDefined();
    expect(allText(tree)).toContain('not available right now');
    expect(byTestId(tree, 'share-step1-person-p-sami')).toBeUndefined();
  });

  it('still reading: shown as the only content when the list would otherwise be empty', async () => {
    getProcessingSummary.mockResolvedValue(PROCESSING_WORKING);
    getPeople.mockResolvedValue({ people: [] });

    const tree = await mount();

    expect(byTestId(tree, 'share-step1-still-processing')).toBeDefined();
    expect(allText(tree)).toContain('still being read');
    expect(byTestId(tree, 'share-step1-next').props.disabled).toBe(true);
  });

  it('still reading: shown as a note above an already-usable list, which stays', async () => {
    getProcessingSummary.mockResolvedValue(PROCESSING_WORKING);
    // getPeople keeps its default (non-empty) resolution from beforeEach.

    const tree = await mount();

    expect(byTestId(tree, 'share-step1-still-processing')).toBeDefined();
    expect(byTestId(tree, 'share-step1-person-p-sami')).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// Step 2: the reused PeopleChooser, listing only people who can receive.
// ---------------------------------------------------------------------------

describe('step 2 -- who gets them (the reused PeopleChooser)', () => {
  it('fetches the three deps once, and renders the REAL PeopleChooser fed only the family/friends union', async () => {
    const tree = await mount();
    await advanceToStep2(tree);

    expect(getConnections).toHaveBeenCalledWith('token-1');
    expect(getConnectionNames).toHaveBeenCalledWith('token-1');
    expect(getFavourites).toHaveBeenCalledWith('token-1');

    // The real component: its own testID, its own Save/Back, its own chip row.
    expect(byTestId(tree, 'people-chooser')).toBeDefined();
    expect(byTestId(tree, 'people-row-u-lina')).toBeDefined();
    expect(byTestId(tree, 'people-row-u-omar')).toBeDefined();
    expect(byTestId(tree, 'people-row-u-sami')).toBeDefined();
    // Known to AudienceService.connections() but absent from the family/friends union: left out.
    expect(byTestId(tree, 'people-row-u-extra')).toBeUndefined();

    // showChips is on, and genuinely wired from kind/favourite (proves real reuse, not a stub):
    // family <-> u-lina/u-sami, friends <-> u-omar, favorites <-> u-omar (FAVOURITES fixture).
    expect(byTestId(tree, 'people-chip-favorites')).toBeDefined();
    await tap(tree, 'people-chip-family');
    expect(byTestId(tree, 'people-row-u-lina')).toBeDefined();
    expect(byTestId(tree, 'people-row-u-sami')).toBeDefined();
    expect(byTestId(tree, 'people-row-u-omar')).toBeUndefined();

    await tap(tree, 'people-chip-family'); // back off
    await tap(tree, 'people-chip-favorites');
    expect(byTestId(tree, 'people-row-u-omar')).toBeDefined();
    expect(byTestId(tree, 'people-row-u-lina')).toBeUndefined();
  });

  it('is genuinely the real component: its own search narrows the real list', async () => {
    const tree = await mount();
    await advanceToStep2(tree);

    const search = byTestId(tree, 'people-search');
    await act(async () => {
      search.props.onChangeText('zzz-nobody-matches');
    });

    expect(byTestId(tree, 'people-no-match')).toBeDefined();
  });

  // Fix round 1, Critical 1 (FR-003 "the same steps and wording"): PeopleChooser's own 058-era
  // wording ("Specific people" / "Search" / "Save") must NOT leak through here -- this screen
  // passes the web's own step 2 strings (shareMessages.js) through PeopleChooser's new,
  // additive, opt-in props.
  it('passes the web\'s own step 2 wording through, not PeopleChooser\'s own defaults (FR-003)', async () => {
    const tree = await mount();
    await advanceToStep2(tree); // ticks p-sami, mode 'any' -> previewShare resolves included: 14

    expect(allText(tree)).toContain('Who should get them?');
    expect(allText(tree)).not.toContain('Specific people');

    expect(byTestId(tree, 'people-search').props.placeholder).toBe('Search people');

    const save = pressable(tree, 'people-save');
    expect(allText(save)).toBe('Share 14 photos');
    expect(allText(save)).not.toBe('Save');
  });

  // Fix round 1, Critical 2 (FR-005 "the number chosen", prototype 13's "2 chosen").
  it('shows the number chosen, live, via PeopleChooser\'s own showChosenCount (FR-005)', async () => {
    const tree = await mount();
    await advanceToStep2(tree);

    expect(allText(byTestId(tree, 'people-chosen-count'))).toBe('0 chosen');

    await tap(tree, 'people-row-u-lina');
    expect(allText(byTestId(tree, 'people-chosen-count'))).toBe('1 chosen');

    await tap(tree, 'people-row-u-omar');
    expect(allText(byTestId(tree, 'people-chosen-count'))).toBe('2 chosen');
  });
});

// ---------------------------------------------------------------------------
// Step 3: the result, the held-back line, and the link to People.
// ---------------------------------------------------------------------------

describe('step 3 -- the result', () => {
  it('shares, then shows the result and the held-back line with a link to People', async () => {
    const tree = await mount();
    await advanceToStep2(tree);
    await tap(tree, 'people-row-u-lina');
    await tap(tree, 'people-row-u-omar');

    await tap(tree, 'people-save');

    expect(sharePhotos).toHaveBeenCalledTimes(1);
    const call = sharePhotos.mock.calls[0][0];
    expect(call.personIds).toEqual(['p-sami']);
    expect(call.mode).toBe('any');
    expect(call.recipientIds.sort()).toEqual(['u-lina', 'u-omar']);
    expect(typeof call.shareId).toBe('string');
    expect(call.shareId.length).toBeGreaterThan(0);

    expect(byTestId(tree, 'share-step3')).toBeDefined();
    expect(allText(byTestId(tree, 'share-step3-result'))).toBe('14 photos shared with Lina and Omar.');

    expect(byTestId(tree, 'share-step3-held-back')).toBeDefined();
    expect(allText(byTestId(tree, 'share-step3-held-back'))).toContain('3');
    expect(allText(byTestId(tree, 'share-step3-held-back'))).toContain('not named yet');

    await tap(tree, 'share-step3-name-them');
    expect(navigation.navigate).toHaveBeenCalledWith('People');
  });

  it('shows no held-back line when nothing was held back', async () => {
    sharePhotos.mockResolvedValue({
      shared: 14,
      recipients: [{ userId: 'u-lina', name: 'Lina' }],
      heldBack: { notNamed: 0, processing: 0, failed: 0 },
      failed: 0,
    });

    const tree = await mount();
    await advanceToStep2(tree);
    await tap(tree, 'people-row-u-lina');
    await tap(tree, 'people-save');

    expect(byTestId(tree, 'share-step3-held-back')).toBeUndefined();
  });

  // Fix round 1, Important 3. spec.md's own edge case -- "Sharing partly fails: the person is
  // told how many were shared and how many were not" / "a shared photo was deleted in the
  // meantime: it is counted as not shared" -- is a 200 RESPONSE carrying result.failed > 0, a
  // DISTINCT channel from heldBack (contracts/api.md), and is NOT the same thing as the promise
  // rejecting (that is the hard-failure "Try again" describe block below). The web's own
  // ShareStep3.jsx paid for missing exactly this split as a fix-round-1 Critical finding
  // (its own doc comment, "fix round 1, Critical finding") -- pinned here so the phone does not
  // silently reinstate it.
  it('shows how many could not be shared, alongside the result line, on a 200 that still lost photos', async () => {
    sharePhotos.mockResolvedValue({
      shared: 11,
      recipients: [{ userId: 'u-lina', name: 'Lina' }, { userId: 'u-omar', name: 'Omar' }],
      heldBack: { notNamed: 0, processing: 0, failed: 0 },
      failed: 3,
    });

    const tree = await mount();
    await advanceToStep2(tree);
    await tap(tree, 'people-row-u-lina');
    await tap(tree, 'people-row-u-omar');
    await tap(tree, 'people-save');

    // The share itself did not reject -- this is not the hard-failure screen.
    expect(byTestId(tree, 'share-step3-error')).toBeUndefined();
    expect(allText(byTestId(tree, 'share-step3-result'))).toBe('11 photos shared with Lina and Omar.');

    expect(byTestId(tree, 'share-step3-failed')).toBeDefined();
    expect(allText(byTestId(tree, 'share-step3-failed'))).toContain('3');
    expect(allText(byTestId(tree, 'share-step3-failed'))).toContain('could not be shared');
  });

  it('Done leaves the screen', async () => {
    const tree = await mount();
    await advanceToStep2(tree);
    await tap(tree, 'people-row-u-lina');
    await tap(tree, 'people-save');
    expect(byTestId(tree, 'share-step3-result')).toBeDefined();

    await tap(tree, 'share-step3-done');

    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  // Whole-branch review fix (Important 4): the header chevron used to leave the screen from
  // step 3, discarding every choice even on a failed attempt a person might want to retry. It is
  // no longer rendered there at all -- only Done (success) and Try again (failure) act on step 3.
  it('on step 3 after a successful share, there is no header Back control, only Done', async () => {
    const tree = await mount();
    await advanceToStep2(tree);
    await tap(tree, 'people-row-u-lina');
    await tap(tree, 'people-save');
    expect(byTestId(tree, 'share-step3-result')).toBeDefined();

    expect(byTestId(tree, 'share-photos-back')).toBeUndefined();
    expect(byTestId(tree, 'share-step3-done')).toBeDefined();
  });

  it('on step 3 after a failed share, there is still no header Back control, only Try again and Done', async () => {
    sharePhotos.mockRejectedValueOnce(new Error('boom'));
    const tree = await mount();
    await advanceToStep2(tree);
    await tap(tree, 'people-row-u-lina');
    await tap(tree, 'people-save');
    expect(byTestId(tree, 'share-step3-error')).toBeDefined();

    expect(byTestId(tree, 'share-photos-back')).toBeUndefined();
    expect(byTestId(tree, 'share-step3-try-again')).toBeDefined();
    expect(byTestId(tree, 'share-step3-done')).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// A partial failure, Try again on the SAME shareId.
// ---------------------------------------------------------------------------

describe('a share that fails, then Try again', () => {
  it('keeps the exact same shareId on Try again, then succeeds', async () => {
    sharePhotos.mockRejectedValueOnce(new Error('The photos could not be shared.'));
    sharePhotos.mockResolvedValueOnce({
      shared: 14,
      recipients: [{ userId: 'u-lina', name: 'Lina' }, { userId: 'u-omar', name: 'Omar' }],
      heldBack: { notNamed: 3, processing: 0, failed: 0 },
      failed: 0,
    });

    const tree = await mount();
    await advanceToStep2(tree);
    await tap(tree, 'people-row-u-lina');
    await tap(tree, 'people-row-u-omar');

    await tap(tree, 'people-save');

    expect(sharePhotos).toHaveBeenCalledTimes(1);
    expect(byTestId(tree, 'share-step3-error')).toBeDefined();
    expect(byTestId(tree, 'share-step3-try-again')).toBeDefined();

    const firstCall = sharePhotos.mock.calls[0][0];

    await tap(tree, 'share-step3-try-again');

    expect(sharePhotos).toHaveBeenCalledTimes(2);
    const secondCall = sharePhotos.mock.calls[1][0];
    expect(secondCall).toEqual(firstCall); // the identical attempt, not a fresh one

    expect(byTestId(tree, 'share-step3-result')).toBeDefined();
    expect(byTestId(tree, 'share-step3-error')).toBeUndefined();
  });

  // Fix round 1, Important 4.
  it('Done, on the failed screen, leaves without retrying', async () => {
    sharePhotos.mockRejectedValueOnce(new Error('The photos could not be shared.'));

    const tree = await mount();
    await advanceToStep2(tree);
    await tap(tree, 'people-row-u-lina');
    await tap(tree, 'people-save');
    expect(byTestId(tree, 'share-step3-error')).toBeDefined();

    await tap(tree, 'share-step3-done');

    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    expect(sharePhotos).toHaveBeenCalledTimes(1); // Done never retries
  });
});

// ---------------------------------------------------------------------------
// Back goes one step, then leaves, keeping choices.
// ---------------------------------------------------------------------------

describe('Back', () => {
  it('from step 2, returns to step 1 keeping every choice made so far', async () => {
    const tree = await mount();
    await tap(tree, 'share-step1-person-p-sami');
    await tap(tree, 'share-step1-mode-all');
    await tap(tree, 'share-step1-next'); // p-sami is already ticked; do not re-tap it (would untick it)
    expect(byTestId(tree, 'share-step2')).toBeDefined();

    await tap(tree, 'share-photos-back');

    expect(navigation.goBack).not.toHaveBeenCalled();
    expect(byTestId(tree, 'share-step1')).toBeDefined();
    expect(pressable(tree, 'share-step1-person-p-sami').props.accessibilityState.checked).toBe(true);
    expect(pressable(tree, 'share-step1-mode-all').props.accessibilityState.selected).toBe(true);
    expect(byTestId(tree, 'share-step1-next').props.disabled).toBe(false);
  });

  it('from step 1, leaves the screen entirely', async () => {
    const tree = await mount();

    await tap(tree, 'share-photos-back');

    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------
// Offline: a connection is needed, and nothing is shared.
// ---------------------------------------------------------------------------

describe('offline', () => {
  it('on mount: shows that a connection is needed and fetches nothing', async () => {
    NetworkMonitor.isOffline.mockReturnValue(true);
    NetworkMonitor.isOnline.mockReturnValue(false);

    const tree = await mount();

    expect(byTestId(tree, 'share-photos-offline')).toBeDefined();
    expect(allText(tree)).toContain(OFFLINE_TEXT);
    expect(byTestId(tree, 'share-step1')).toBeUndefined();

    expect(getPeopleSettings).not.toHaveBeenCalled();
    expect(getProcessingSummary).not.toHaveBeenCalled();
    expect(getPeople).not.toHaveBeenCalled();
  });

  it('at the share action: refuses, shares nothing, and never calls the network', async () => {
    const tree = await mount();
    await advanceToStep2(tree);
    await tap(tree, 'people-row-u-omar');

    // The phone goes offline while step 2 is already up (it loaded while still online).
    const listener = NetworkMonitor.addListener.mock.calls[0][0];
    NetworkMonitor.isOffline.mockReturnValue(true);
    NetworkMonitor.isOnline.mockReturnValue(false);
    await act(async () => {
      listener();
    });

    await tap(tree, 'people-save');

    expect(sharePhotos).not.toHaveBeenCalled();
    expect(byTestId(tree, 'share-step3-error')).toBeDefined();
    expect(allText(byTestId(tree, 'share-step3-error'))).toContain(OFFLINE_TEXT);
    expect(byTestId(tree, 'share-step3-try-again')).toBeDefined();
  });
});
