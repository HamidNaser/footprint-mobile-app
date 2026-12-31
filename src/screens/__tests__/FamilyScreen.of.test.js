/**
 * 038 T013 -- `FamilyOf` mode on the Family screen (FR-008, FR-009, FR-012, FR-013, SC-001).
 *
 * The same `FamilyScreen` component is both routes of the Family tab's stack (T008). At
 * `FamilyHome` it draws the viewer's own family, exactly as before. At `FamilyOf` it draws
 * somebody else's, handed over in memory by T012 -- and this file is about that second mode:
 *
 * - **Somebody else's family, not the viewer's.** The tree owner heads her own card, with her
 *   husband beside her and her children listed (FR-008, prototype `salma-family`). The viewer's
 *   own family -- `useFamilyTree`'s cache -- is not drawn, not read for this, and not written
 *   (FR-007).
 * - **Read-only.** No + badge on a card, no add button on a row, and no ⋮ on whichever person in
 *   this tree is the signed-in viewer (FR-013): in Salma's family Hamid is a child, marked `isMe`
 *   by `linkedUserId`, so his row carries no ⋮ while everybody else's does.
 * - **The bar.** *"Viewing Salma's family · as Salma recorded it · shared as Close family"*, with
 *   "← Back" (one step -- the two-or-more-steps label is T015's) and "My family" (FR-009).
 * - **The tab is kept** (FR-012): whichever of List / Me / Members the viewer was on is the tab
 *   this mode opens on, because the tab lives in `FamilyViewContext` above the stack.
 * - **Taps are unchanged** (FR-006): a card still opens that household's summary, a name still
 *   opens that person's journal. (`treeOwnerId` on those routes is T014's.)
 *
 * The tree fixture is built by the **real** `toBranchData` / `toListData` / `toMembersData`
 * (T003) from the prototype's `salma-family` members, so what these tests assert is what
 * `getFamilyOf` actually hands over, not a hand-drawn copy of it that could drift.
 */
jest.setTimeout(30000);

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children),
    SafeAreaProvider: ({ children }) => children,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text } = require('react-native');
  const Icon = ({ name }) => ReactLib.createElement(Text, { testID: `icon-${name}` }, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});

jest.mock('../../hooks/useFamilyTree', () => ({ useFamilyTree: jest.fn() }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));
// The two requests are stood in; the transforms (T003) are the real ones -- see the header.
jest.mock('../../services/FamilyService', () => {
  const actual = jest.requireActual('../../services/FamilyService');
  return { ...actual, getFamilyAccess: jest.fn(), getFamilyOf: jest.fn(), getEveryone: jest.fn() };
});

import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import FamilyScreen from '../FamilyScreen';
import { useFamilyTree } from '../../hooks/useFamilyTree';
import { useAuth } from '../../context/AuthContext';
import { getFamilyAccess, getFamilyOf, getEveryone } from '../../services/FamilyService';
import { putFamilyOfData, takeFamilyOfData } from '../familyOfHandoff';
import { FamilyViewProvider } from '../../context/FamilyViewContext';
import { openHouseholds } from './fixtures/openHouseholds';

const {
  adaptMember, toBranchData, toListData, toMembersData,
} = jest.requireActual('../../services/FamilyService');

global.IS_REACT_ACT_ENVIRONMENT = true;

// ---------------------------------------------------------------------------
// Salma's own family, as the prototype's `salma-family` state draws it: Salma with her husband
// Karim and their children Hamid (the signed-in viewer) and Rana; her father Yusuf with Huda and
// their son Omar; his father Ibrahim with Zeina.
// ---------------------------------------------------------------------------

const RAW_SALMA_TREE = [
  { id: 'ibrahim', name: 'Ibrahim Nasser', gender: 'male', birthYear: 1908, deathYear: 1979, spouseId: 'zeina' },
  { id: 'zeina', name: 'Zeina Nasser', gender: 'female', birthYear: 1912, spouseId: 'ibrahim' },
  { id: 'yusuf', name: 'Yusuf Nasser', gender: 'male', birthYear: 1938, spouseId: 'huda', parentIds: ['ibrahim', 'zeina'], linkedUserId: 'u-yusuf' },
  { id: 'huda', name: 'Huda Nasser', gender: 'female', birthYear: 1940, spouseId: 'yusuf' },
  { id: 'karim', name: 'Karim Nasser', gender: 'male', birthYear: 1960, spouseId: 'salma', linkedUserId: 'u-karim' },
  { id: 'salma', name: 'Salma Nasser', gender: 'female', birthYear: 1962, isOwner: true, linkedUserId: 'u-salma', spouseId: 'karim', parentIds: ['yusuf', 'huda'] },
  { id: 'omar', name: 'Omar Nasser', gender: 'male', birthYear: 1965, parentIds: ['yusuf', 'huda'], linkedUserId: 'u-omar' },
  { id: 'hamid', name: 'Hamid Nasser', gender: 'male', birthYear: 1990, parentIds: ['salma', 'karim'], linkedUserId: 'u-hamid' },
  { id: 'rana', name: 'Rana Nasser', gender: 'female', birthYear: 2015, parentIds: ['salma', 'karim'] },
];

const SIGNED_IN = 'u-hamid';
const OWNER_ID = 'u-salma';

/** Exactly what `getFamilyOf(token, 'u-salma', 'u-hamid')` returns for that body. */
function salmaResult(overrides = {}) {
  const members = RAW_SALMA_TREE.map(adaptMember);
  const opts = { signedInUserId: SIGNED_IN, ownTree: false };
  return {
    status: 'ok',
    ownerUserId: OWNER_ID,
    ownerName: 'Salma Nasser',
    sharedAs: 'CloseFamily',
    members,
    branch: toBranchData(members, opts),
    list: toListData(members, opts),
    people: toMembersData(members, opts),
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// The viewer's OWN family, from `useFamilyTree`. Deliberately a different household (the
// Haddads) with a name that appears nowhere in Salma's tree, so "did this mode fall back to the
// viewer's own family?" is one unambiguous question.
// ---------------------------------------------------------------------------

const ownBranch = {
  branches: [{
    id: 'own-hamid', name: 'Hamid Haddad', birthYear: 1990, avatar: null, linkedUserId: SIGNED_IN,
    isMe: true, spouse: null, children: [], linksDown: false,
  }],
};
const ownList = { families: [{ id: 'own-hamid', name: 'Hamid Haddad', avatar: null, linkedUserId: SIGNED_IN, isMe: true, spouse: null, children: [] }] };
const ownPeople = { people: [{ id: 'own-hamid', name: 'Hamid Haddad', birthYear: 1990, avatar: null, linkedUserId: SIGNED_IN, isMe: true }] };

let navigation;
const route = (params = { userId: OWNER_ID, firstName: 'Salma' }) => ({ name: 'FamilyOf', params });

beforeEach(() => {
  jest.clearAllMocks();
  // Nothing may leak from one test's handoff into the next.
  takeFamilyOfData(OWNER_ID);
  useAuth.mockReturnValue({
    user: { id: SIGNED_IN, firstName: 'Hamid', lastName: 'Haddad', avatarUrl: null },
    accessToken: 'tok',
  });
  useFamilyTree.mockReturnValue({
    branchData: ownBranch, listData: ownList, peopleData: ownPeople,
    isLoading: false, isLive: true, error: null, refresh: jest.fn(),
  });
  getFamilyOf.mockReset();
  getFamilyAccess.mockResolvedValue({ status: 'ok', canViewProfile: true, canOpenFamily: true, familyReason: null });
  navigation = { navigate: jest.fn(), push: jest.fn(), goBack: jest.fn(), popToTop: jest.fn() };
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

/** Mounts the screen at `FamilyOf`, with the tab the viewer was on already chosen. */
async function mountOf({ view = 'me', params, handoff = salmaResult() } = {}) {
  if (handoff) putFamilyOfData(params?.userId ?? OWNER_ID, handoff);
  let root;
  await act(async () => {
    root = renderer.create(
      <FamilyViewProvider initialView={view}>
        <FamilyScreen navigation={navigation} route={route(params)} />
      </FamilyViewProvider>,
    );
  });
  await flush();
  if (view === 'me') await openHouseholds(root);
  return root;
}

const textOf = (node) =>
  [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');

const allTexts = (root) => root.root.findAllByType(Text).map(textOf);

const says = (root, what) => allTexts(root).includes(what);

/**
 * Anything on screen mentioning the viewer's own family. A substring, deliberately: the Me tab
 * splits a head card's name across two `Text`s ("Hamid" / "Haddad") and the List tab runs the
 * name and the role into one, so an exact match would quietly pass whatever was drawn. "Haddad"
 * appears nowhere in Salma's tree, so one question answers all three tabs.
 */
const mentionsOwnFamily = (root) => allTexts(root).some((t) => t.includes('Haddad'));

const menuButtons = (root) => root.root.findAll(
  (n) => n.type === TouchableOpacity && n.props.testID === 'person-menu-button',
);
const menuLabels = (root) => menuButtons(root).map((b) => b.props.accessibilityLabel).sort();

/** Every "+" on screen: the card badge and the row add buttons both draw this one icon. */
const addIcons = (root) => root.root.findAll((n) => n.props?.testID === 'icon-person-add');

function parentTouchable(node) {
  let at = node.parent;
  while (at && at.type !== TouchableOpacity) at = at.parent;
  return at;
}

const textNode = (root, what) => root.root.findAll((n) => n.type === Text && textOf(n) === what)[0];

/**
 * The households' heads' first names, top to bottom. 078: each household is a card whose row
 * reads "<head's first name>'s Family", the phone's family name.
 */
const headFirstNames = (root) => root.root.findAll((n) => n.type === TouchableOpacity && n.props.testID === 'household-toggle')
  .map((n) => n.props.accessibilityLabel.split("'s Family")[0]);

// ---------------------------------------------------------------------------

describe('FamilyOf: the handed-over tree is drawn, re-centred on its owner (FR-008, prototype salma-family)', () => {
  it('Me tab: Salma heads the top card, Karim "(husband)" beside her, Hamid and Rana her children, then Yusuf, then Ibrahim', async () => {
    const root = await mountOf();

    // The chain, in order: Salma's card, her father's, his father's.
    expect(headFirstNames(root)).toEqual(['Salma', 'Yusuf', 'Ibrahim']);
    expect(says(root, 'Born 1962')).toBe(true);

    // Her card's box: husband, then the children.
    expect(says(root, 'Karim Nasser')).toBe(true);
    expect(says(root, '(husband)')).toBe(true);
    expect(says(root, 'Children · 2')).toBe(true);
    expect(says(root, 'Hamid Nasser')).toBe(true);
    expect(says(root, 'Rana Nasser')).toBe(true);

    // Yusuf's household next, Ibrahim's after it.
    expect(says(root, 'Huda Nasser')).toBe(true);
    expect(says(root, 'Omar Nasser')).toBe(true);
    expect(says(root, 'Zeina Nasser')).toBe(true);
  });

  it('does not draw the viewer\'s own family, and never reads the handed-over tree twice', async () => {
    const root = await mountOf();

    expect(mentionsOwnFamily(root)).toBe(false);
    // Already loaded: no second request for a tree the viewer is already looking at.
    expect(getFamilyOf).not.toHaveBeenCalled();
    // The handoff is emptied by the read (T012's read-once contract).
    expect(takeFamilyOfData(OWNER_ID)).toBeUndefined();
  });

  it('List tab: Salma\'s household is drawn with her as "(wife)" beside Karim', async () => {
    const root = await mountOf({ view: 'list' });

    // The List tab runs a person's name and their role into one line.
    expect(says(root, 'Karim Nasser (Husband)')).toBe(true);
    expect(says(root, 'Salma Nasser (wife)')).toBe(true);
    expect(says(root, ' (wife)')).toBe(true);
    expect(mentionsOwnFamily(root)).toBe(false);
  });

  it('Members tab: every person in her tree, oldest first, with the viewer marked "(you)"', async () => {
    const root = await mountOf({ view: 'members' });

    const names = allTexts(root).filter((t) => t.endsWith(' Nasser') || t === 'Hamid Nasser (you)');
    expect(names).toEqual([
      'Ibrahim Nasser', 'Zeina Nasser', 'Yusuf Nasser', 'Huda Nasser',
      'Karim Nasser', 'Salma Nasser', 'Omar Nasser', 'Hamid Nasser (you)', 'Rana Nasser',
    ]);
    expect(mentionsOwnFamily(root)).toBe(false);
  });
});

describe('FamilyOf: the viewing bar (FR-009)', () => {
  it('reads "Viewing Salma\'s family · as Salma recorded it · shared as Close family", with ← Back and My family', async () => {
    const root = await mountOf();

    const bar = root.root.findAll((n) => n.props?.testID === 'viewing-bar-text')[0];
    expect(textOf(bar)).toBe('Viewing Salma\'s family · as Salma recorded it · shared as Close family');
    // One step in: plain "← Back". Naming the family it returns to is T015's.
    expect(textOf(root.root.findAll((n) => n.props?.testID === 'viewing-bar-back-label')[0])).toBe('← Back');
    expect(says(root, 'My family')).toBe(true);
  });

  it('sits under the tabs, above the family', async () => {
    const root = await mountOf();
    const texts = allTexts(root);

    expect(texts.indexOf('Everyone')).toBeLessThan(texts.indexOf('My family'));
    expect(texts.indexOf('My family')).toBeLessThan(texts.indexOf("Salma's Family"));
  });

  it('078 (FR-012, FR-017): no "Your Family" title on Salma\'s family -- the bar already names whose family it is', async () => {
    for (const view of ['me', 'list', 'members']) {
      const root = await mountOf({ view });
      expect(says(root, 'Your Family')).toBe(false);
      expect(says(root, 'Everyone you share your story with.')).toBe(false);
      expect(textOf(root.root.findAll((n) => n.props?.testID === 'viewing-bar-text')[0]))
        .toBe('Viewing Salma\'s family · as Salma recorded it · shared as Close family');
      act(() => root.unmount());
    }
  });

  it('falls back to the pushed first name when the server sent no owner name', async () => {
    const root = await mountOf({ handoff: salmaResult({ ownerName: null }) });

    expect(textOf(root.root.findAll((n) => n.props?.testID === 'viewing-bar-text')[0]))
      .toBe('Viewing Salma\'s family · as Salma recorded it · shared as Close family');
  });

  it('is not drawn at FamilyHome', async () => {
    let root;
    await act(async () => {
      root = renderer.create(
        <FamilyScreen navigation={navigation} route={{ name: 'FamilyHome', params: undefined }} />,
      );
    });
    await flush();

    expect(root.root.findAll((n) => n.props?.testID === 'viewing-bar-text')).toHaveLength(0);
    expect(mentionsOwnFamily(root)).toBe(true);
  });
});

describe('FamilyOf: read-only -- no + anywhere, no ⋮ on the viewer\'s own row (FR-013)', () => {
  it.each([['me'], ['list'], ['members']])('%s tab: no + badge and no add button', async (view) => {
    const root = await mountOf({ view });

    expect(addIcons(root)).toHaveLength(0);
  });

  it('Me tab: a ⋮ beside everybody but Hamid, whose own row has none', async () => {
    const root = await mountOf();

    expect(menuLabels(root)).toEqual([
      'More options for Huda Nasser',
      'More options for Ibrahim Nasser',
      'More options for Karim Nasser',
      'More options for Omar Nasser',
      'More options for Rana Nasser',
      'More options for Salma Nasser',
      'More options for Yusuf Nasser',
      'More options for Zeina Nasser',
    ]);
    expect(menuLabels(root)).not.toContain('More options for Hamid Nasser');
  });

  it('Members tab: a ⋮ beside everybody but Hamid', async () => {
    const root = await mountOf({ view: 'members' });

    expect(menuLabels(root)).toHaveLength(8);
    expect(menuLabels(root)).not.toContain('More options for Hamid Nasser');
  });

  it('List tab: no ⋮ on Hamid wherever he appears', async () => {
    const root = await mountOf({ view: 'list' });

    expect(menuLabels(root)).not.toContain('More options for Hamid Nasser');
    expect(menuLabels(root)).toContain('More options for Salma Nasser');
  });

  it('the own-family screen has no decorative + (039 T048) but does have Invite family', async () => {
    let root;
    await act(async () => {
      root = renderer.create(<FamilyScreen navigation={navigation} />);
    });
    await flush();

    expect(addIcons(root)).toHaveLength(0);
    expect(root.root.findAllByProps({ testID: 'invite-family-button' }).length).toBeGreaterThan(0);
  });

  it('an empty family here is not invited to add anyone -- that hint is about your own tree', async () => {
    const empty = {
      ...salmaResult(), members: [], branch: { branches: [] }, list: { families: [] }, people: { people: [] },
    };
    const root = await mountOf({ view: 'members', handoff: empty });

    expect(says(root, 'No family recorded yet')).toBe(true);
    expect(says(root, 'People you add to your family tree will appear here.')).toBe(false);
  });
});

describe('FamilyOf: the centre is the tree\'s owner, not the viewer', () => {
  // The owner is already the family on screen, so there is nothing to "show" about her -- while
  // on the viewer's own family the centre and the signed-in person are the same person, which is
  // why this only shows up here. (The reasons the other rows carry are T017's.)
  const openSheetFor = async (root, name) => {
    const button = menuButtons(root).find((b) => b.props.accessibilityLabel.includes(name));
    expect(button).toBeTruthy();
    await act(async () => { button.props.onPress(); });
    await flush();
  };

  const hasRow = (root, row) =>
    root.root.findAll((n) => n.props?.testID === `person-sheet-row-${row}`).length > 0;

  it('offers no "Show Salma\'s family" on Salma, whose family is already on screen', async () => {
    const root = await mountOf();
    await openSheetFor(root, 'Salma Nasser');

    expect(hasRow(root, 'viewProfile')).toBe(true);
    expect(hasRow(root, 'showFamily')).toBe(false);
  });

  it('still offers it on everybody else in her family', async () => {
    const root = await mountOf();
    await openSheetFor(root, 'Yusuf Nasser');

    expect(hasRow(root, 'showFamily')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 038 T017 -- the sheet's limit cases (FR-003, FR-004, prototype menu-omar/menu-ibrahim).
//
// Both are drawn from the exact same handed-over Salma tree the describes above already use,
// as children in her father Yusuf's branch card (US5-4: Omar's own greyed "Show family" never
// removes him from the family Salma recorded -- the two are independent).
// ---------------------------------------------------------------------------

describe('FamilyOf: the sheet\'s limit cases -- Omar, Ibrahim (FR-003, FR-004, prototype menu-omar/menu-ibrahim)', () => {
  const openSheetFor = async (root, name) => {
    const button = menuButtons(root).find((b) => b.props.accessibilityLabel.includes(name));
    expect(button).toBeTruthy();
    await act(async () => { button.props.onPress(); });
    await flush();
  };

  const rowFor = (root, kind) =>
    root.root.findAll((n) => n.props?.testID === `person-sheet-row-${kind}`)[0];
  const reasonFor = (root, kind) =>
    root.root.findAll((n) => n.props?.testID === `person-sheet-row-${kind}-reason`)[0];

  it('menu-omar: his own family-private setting does not admit the viewer, and the viewer has no confirmed link to him -- View profile greyed "You\'re not connected to Omar", Show Omar\'s family greyed "Omar keeps his family private"', async () => {
    // Omar has an account, but neither row is admitted: the viewer has no confirmed link to
    // him (FR-003) and his own family setting does not admit the viewer either (FR-004) --
    // the two reasons are independent, and both apply to him at once.
    getFamilyAccess.mockResolvedValue({
      status: 'ok', canViewProfile: false, canOpenFamily: false, familyReason: null,
    });

    const root = await mountOf();
    await openSheetFor(root, 'Omar Nasser');

    expect(getFamilyAccess).toHaveBeenCalledWith('tok', 'u-omar');

    const viewProfile = rowFor(root, 'viewProfile');
    expect(viewProfile.props.disabled).toBe(true);
    expect(reasonFor(root, 'viewProfile').props.children).toBe("You're not connected to Omar");

    const showFamily = rowFor(root, 'showFamily');
    expect(showFamily.props.disabled).toBe(true);
    expect(reasonFor(root, 'showFamily').props.children).toBe('Omar keeps his family private');
  });

  // 038-Q2/038-Q3: the advisory check could not tell in advance (`cannotCheck`), so both rows
  // stay enabled (R6) -- Omar's row itself carries no `gender` (he is a branch-card child, not
  // the Me tab's spouse), so this is the one path that exercises `handleShowFamily`'s
  // `menuFullMember` merge: the real `private` result must still say "his", from the full tree
  // handed over with the family, not fall back to "their" for want of it.
  it('FamilyOf, cannotCheck advisory then private on the real request: "Omar keeps his family private" -- gender merged from the full tree, not lost', async () => {
    getFamilyAccess.mockResolvedValue({ status: 'cannotCheck' });

    const root = await mountOf();
    await openSheetFor(root, 'Omar Nasser');

    const showFamily = rowFor(root, 'showFamily');
    expect(showFamily.props.disabled).toBe(false);

    getFamilyOf.mockResolvedValue({ status: 'private' });
    await act(async () => { showFamily.props.onPress(); });
    await flush();

    expect(navigation.push).not.toHaveBeenCalled();
    expect(says(root, 'Omar keeps his family private')).toBe(true);
  });

  it('menu-ibrahim: no account -- "View details", never "View profile"; Show Ibrahim\'s family greyed "Ibrahim isn\'t on FootPrint"', async () => {
    const root = await mountOf();
    await openSheetFor(root, 'Ibrahim Nasser');

    // Ibrahim carries no `linkedUserId` -- there is nothing for the advisory check to ask
    // about (same rule the own-family menu test already pins for Rana).
    expect(getFamilyAccess).not.toHaveBeenCalled();

    expect(rowFor(root, 'viewDetails')).toBeTruthy();
    expect(rowFor(root, 'viewDetails').props.accessibilityLabel).toBe('View details');
    expect(rowFor(root, 'viewProfile')).toBeUndefined();

    const showFamily = rowFor(root, 'showFamily');
    expect(showFamily.props.disabled).toBe(true);
    expect(reasonFor(root, 'showFamily').props.children).toBe("Ibrahim isn't on FootPrint");
  });

  it('details-ibrahim (T018, FR-019): View details shows his name, photo, "1908 – 1979" and "Recorded by Salma"', async () => {
    const root = await mountOf();
    await openSheetFor(root, 'Ibrahim Nasser');

    const viewDetails = rowFor(root, 'viewDetails');
    await act(async () => { viewDetails.props.onPress(); });
    await flush();

    expect(root.root.findAll((n) => n.props?.testID === 'person-sheet-details-name').length)
      .toBeGreaterThan(0);
    expect(says(root, 'Ibrahim Nasser')).toBe(true);
    expect(says(root, '1908 – 1979')).toBe(true);
    expect(says(root, 'Recorded by Salma')).toBe(true);
    // The details view replaces the menu, not a navigation away from it.
    expect(rowFor(root, 'viewDetails')).toBeUndefined();
  });

  it('US5-4: Omar still appears in Salma\'s family exactly as she recorded him, even though his own "Show Omar\'s family" is greyed', async () => {
    getFamilyAccess.mockResolvedValue({
      status: 'ok', canViewProfile: false, canOpenFamily: false, familyReason: null,
    });

    const root = await mountOf();

    // He is drawn where Salma recorded him -- a child in Yusuf and Huda's household -- before
    // his own sheet is ever opened.
    expect(says(root, 'Omar Nasser')).toBe(true);

    await openSheetFor(root, 'Omar Nasser');
    expect(rowFor(root, 'showFamily').props.disabled).toBe(true);

    // Closing his sheet changes nothing about whether he is still on screen: whose family is
    // shown and whose setting gates opening *his* own family are independent (US5-4).
    const cancel = root.root.findAll((n) => n.props?.testID === 'person-sheet-cancel-button')[0];
    await act(async () => { cancel.props.onPress(); });
    expect(says(root, 'Omar Nasser')).toBe(true);
  });
});

describe('FamilyOf: the centre person offers no "Show … family" row at all, within this same realistic family (FR-004)', () => {
  // T016's US4-4 test already pins this rule in general; this is the same rule, checked
  // specifically against this task's Omar/Ibrahim fixture rather than a synthetic one.
  it('Salma, heading the family on screen, gets no showFamily row even while Omar and Ibrahim, beside her, both do (greyed or not)', async () => {
    const root = await mountOf();

    const openFor = async (name) => {
      const button = menuButtons(root).find((b) => b.props.accessibilityLabel.includes(name));
      await act(async () => { button.props.onPress(); });
      await flush();
    };
    const hasShowFamily = () =>
      root.root.findAll((n) => n.props?.testID === 'person-sheet-row-showFamily').length > 0;

    await openFor('Salma Nasser');
    expect(hasShowFamily()).toBe(false);

    const cancel = () => root.root.findAll((n) => n.props?.testID === 'person-sheet-cancel-button')[0];
    await act(async () => { cancel().props.onPress(); });

    await openFor('Omar Nasser');
    expect(hasShowFamily()).toBe(true);
    await act(async () => { cancel().props.onPress(); });

    await openFor('Ibrahim Nasser');
    expect(hasShowFamily()).toBe(true);
  });
});

describe('FamilyOf: the tab the viewer was on is the tab it opens (FR-012)', () => {
  it.each([
    ['me', 'Salma Nasser'],
    ['list', 'Salma Nasser (wife)'],
    ['members', 'Omar Nasser'],
  ])('opens on %s', async (view, marker) => {
    const root = await mountOf({ view });

    expect(says(root, marker)).toBe(true);
  });

  it('switching tab here stays in this family, not the viewer\'s', async () => {
    const root = await mountOf({ view: 'me' });

    const members = textNode(root, 'Everyone');
    await act(async () => { parentTouchable(members).props.onPress(); });

    expect(says(root, 'Omar Nasser')).toBe(true);
    expect(mentionsOwnFamily(root)).toBe(false);
  });
});

describe('FamilyOf: taps still open the same screens (FR-006)', () => {
  it('a head card opens that household\'s summary', async () => {
    const root = await mountOf();
    const card = parentTouchable(textNode(root, 'Salma Nasser'));

    act(() => { card.props.onPress(); });

    expect(navigation.navigate).toHaveBeenCalledWith(
      'FamilySummary', expect.objectContaining({ memberId: 'salma' }),
    );
  });

  it('a name opens that person\'s journal', async () => {
    const root = await mountOf();
    const row = parentTouchable(textNode(root, 'Rana Nasser'));

    act(() => { row.props.onPress(); });

    expect(navigation.navigate).toHaveBeenCalledWith(
      'PersonJournal', expect.objectContaining({ isGroup: false, userId: null }),
    );
  });
});

// ---------------------------------------------------------------------------
// 038 T014 -- treeOwnerId on these same taps (FR-014, research R8).
// ---------------------------------------------------------------------------

describe('FamilyOf: taps also carry treeOwnerId, the tree owner\'s account id (FR-014)', () => {
  it('a head card\'s FamilySummary carries treeOwnerId', async () => {
    const root = await mountOf();
    const card = parentTouchable(textNode(root, 'Salma Nasser'));

    act(() => { card.props.onPress(); });

    expect(navigation.navigate).toHaveBeenCalledWith(
      'FamilySummary', expect.objectContaining({ memberId: 'salma', treeOwnerId: OWNER_ID }),
    );
  });

  it('a name\'s PersonJournal carries treeOwnerId', async () => {
    const root = await mountOf();
    const row = parentTouchable(textNode(root, 'Rana Nasser'));

    act(() => { row.props.onPress(); });

    expect(navigation.navigate).toHaveBeenCalledWith(
      'PersonJournal', expect.objectContaining({ isGroup: false, userId: null, treeOwnerId: OWNER_ID }),
    );
  });

  it('List tab: the primary row\'s FamilySummary carries treeOwnerId too', async () => {
    const root = await mountOf({ view: 'list' });
    // The List tab's primary row is the household's head (Karim here, labelled "(Husband)") --
    // a different code path (`handleFamilyPress`, shared with the Me tab's non-lone cards) from
    // the Me tab's head-card test above, worth pinning in its own right.
    const row = parentTouchable(textNode(root, 'Karim Nasser (Husband)'));

    act(() => { row.props.onPress(); });

    expect(navigation.navigate).toHaveBeenCalledWith(
      'FamilySummary', expect.objectContaining({ treeOwnerId: OWNER_ID }),
    );
  });
});

describe('FamilyHome: the very same taps carry no treeOwnerId at all (FR-027)', () => {
  // Deliberately NOT `expect.objectContaining` for the negative half of each assertion: that
  // matcher only checks the keys it is given, so it would pass just as happily whether
  // `treeOwnerId` were absent or present. Checking the actual params object's own keys is the
  // only way to prove the key never rides along on the viewer's own family, not even as
  // `treeOwnerId: undefined`.
  const paramsOf = (mockNavigate, routeName) => {
    const call = mockNavigate.mock.calls.find(([name]) => name === routeName);
    expect(call).toBeTruthy();
    return call[1];
  };

  it('a head card\'s FamilySummary carries no treeOwnerId', async () => {
    getEveryone.mockResolvedValue([{
      key: 'b-karim', name: 'Karim Haddad', avatar: null, relationship: null, notSet: false, group: 'other',
      note: 'in your tree, no account', count: null, canSetRelationship: false, userId: null, boxId: 'b-karim', linkId: null,
    }]);
    let root;
    await act(async () => {
      root = renderer.create(
        <FamilyViewProvider initialView="list">
          <FamilyScreen navigation={navigation} route={{ name: 'FamilyHome', params: undefined }} />
        </FamilyViewProvider>,
      );
    });
    await flush();

    const card = parentTouchable(textNode(root, 'Hamid Haddad'));
    act(() => { card.props.onPress(); });

    const params = paramsOf(navigation.navigate, 'FamilySummary');
    expect(Object.prototype.hasOwnProperty.call(params, 'treeOwnerId')).toBe(false);
  });

  it('a name\'s PersonJournal carries no treeOwnerId', async () => {
    let root;
    await act(async () => {
      root = renderer.create(
        <FamilyScreen navigation={navigation} route={{ name: 'FamilyHome', params: undefined }} />,
      );
    });
    await flush();

    // The Me tab's default view: the owner's lone card (no spouse, no children) is reached
    // through `handleChainCardPress`'s own-lone-card branch, a different path from the List
    // tab's head-card tap above -- both carry the same rule, so both are worth pinning. The Me
    // tab splits a head card's name across two `Text`s ("Hamid" / "Haddad"), unlike the List
    // tab's one-line row, so the first name alone is the node to find here.
    // 078: a head is a row now, its whole short name on one line.
    const row = parentTouchable(textNode(root, 'Hamid Haddad'));
    act(() => { row.props.onPress(); });

    const params = paramsOf(navigation.navigate, 'PersonJournal');
    expect(Object.prototype.hasOwnProperty.call(params, 'treeOwnerId')).toBe(false);
  });

  it('an Everyone-tab row\'s PersonJournal carries no treeOwnerId', async () => {
    let root;
    await act(async () => {
      root = renderer.create(
        <FamilyViewProvider initialView="members">
          <FamilyScreen navigation={navigation} route={{ name: 'FamilyHome', params: undefined }} />
        </FamilyViewProvider>,
      );
    });
    await flush();

    const row = parentTouchable(textNode(root, 'Karim Haddad'));
    act(() => { row.props.onPress(); });

    const params = paramsOf(navigation.navigate, 'PersonJournal');
    expect(Object.prototype.hasOwnProperty.call(params, 'treeOwnerId')).toBe(false);
  });
});

describe('FamilyOf: a cold mount with nothing handed over loads the family itself', () => {
  it('asks the server for it, and draws what comes back', async () => {
    getFamilyOf.mockResolvedValue(salmaResult());

    const root = await mountOf({ handoff: null });

    expect(getFamilyOf).toHaveBeenCalledWith('tok', OWNER_ID, SIGNED_IN);
    expect(headFirstNames(root)).toEqual(['Salma', 'Yusuf', 'Ibrahim']);
  });

  it('fails closed: shows nothing of hers and says so when the server cannot answer', async () => {
    getFamilyOf.mockResolvedValue({ status: 'cannotCheck' });

    const root = await mountOf({ handoff: null });

    expect(says(root, 'Can\'t show Salma\'s family right now')).toBe(true);
    expect(allTexts(root).some((t) => t.includes('Nasser'))).toBe(false);
    // Not the viewer's own family either -- nothing is shown rather than the wrong thing.
    expect(mentionsOwnFamily(root)).toBe(false);
  });

  it('keeps the bar, and the way out, with no "undefined" where the sharing setting would be', async () => {
    getFamilyOf.mockResolvedValue({ status: 'cannotCheck' });

    const root = await mountOf({ handoff: null });

    // The stack hides its own header, so this bar is the only way back off a family that could
    // not be read -- it has to stay, and it has to read as English.
    expect(textOf(root.root.findAll((n) => n.props?.testID === 'viewing-bar-text')[0]))
      .toBe('Viewing Salma\'s family · as Salma recorded it');
    expect(allTexts(root).some((t) => t.includes('undefined'))).toBe(false);
    expect(says(root, '← Back')).toBe(true);
    expect(says(root, 'My family')).toBe(true);
  });

  it('fails closed on a thrown fetch too', async () => {
    getFamilyOf.mockRejectedValue(new Error('offline'));

    const root = await mountOf({ handoff: null });

    expect(says(root, 'Can\'t show Salma\'s family right now')).toBe(true);
    expect(mentionsOwnFamily(root)).toBe(false);
  });

  // 038 T019 (FR-024, SC-004), updated by 038-Q2/038-Q3: the describe above already covers
  // `cannotCheck` (503 and any other non-ok status) and a thrown fetch (offline) on a cold
  // `FamilyOf` mount, but not 403 -- `private`, "not allowed" rather than "could not check"
  // (FamilyService's own distinct status; see FamilyOf.test.js). Nothing of Salma's family is
  // ever shown, and the viewer's own family is never substituted in its place, exactly as
  // cannotCheck/thrown -- but the notice now says the real reason: no full member is in hand on
  // a cold mount, so there is no gender, and the pronoun rule's own fallback applies ("their").
  it('fails closed on 403/private too, with the real reason (no gender on a cold mount: "their")', async () => {
    getFamilyOf.mockResolvedValue({ status: 'private' });

    const root = await mountOf({ handoff: null });

    expect(says(root, 'Salma keeps their family private')).toBe(true);
    expect(allTexts(root).some((t) => t.includes('Nasser'))).toBe(false);
    expect(mentionsOwnFamily(root)).toBe(false);
  });

  // notFound is the third non-ok status FamilyService distinguishes (hub-family-of.md); a cold
  // mount must fail closed on it exactly as on private/cannotCheck/thrown, now with its own real
  // reason too (038-Q2/038-Q3).
  it('fails closed on 404/notFound too, with the real reason', async () => {
    getFamilyOf.mockResolvedValue({ status: 'notFound' });

    const root = await mountOf({ handoff: null });

    expect(says(root, "Salma isn't on FootPrint")).toBe(true);
    expect(allTexts(root).some((t) => t.includes('Nasser'))).toBe(false);
    expect(mentionsOwnFamily(root)).toBe(false);
  });
});
