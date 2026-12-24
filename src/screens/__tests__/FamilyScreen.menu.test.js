/**
 * 038 T011 -- the ⋮ on the Family screen's own family (FR-001, FR-006).
 *
 * Prototype `my-family`: a ⋮ beside every person but the signed-in one, on all three tabs.
 * Prototype `menu-mother`: tapping ⋮ beside the mother opens `PersonSheet` with the rows
 * `menuFor` computes, `getFamilyAccess` called for her (she has an account) and its answer
 * feeding back into the sheet once it resolves.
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

jest.mock('../../hooks/useFamilyTree', () => ({ useFamilyTree: jest.fn(), clearFamilyTreeCache: jest.fn(() => Promise.resolve()) }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));
jest.mock('../../services/FamilyService', () => ({ getJoins: jest.fn(async () => []), settledJoinIds: () => new Map(), getFamilyAccess: jest.fn(), getFamilyOf: jest.fn(), getEveryone: jest.fn(), getMemoryCounts: jest.fn(async () => ({})) }));
jest.mock('../../services/RequestsService', () => ({ block: jest.fn(), getSent: jest.fn() }));

import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import FamilyScreen from '../FamilyScreen';
import { useFamilyTree, clearFamilyTreeCache } from '../../hooks/useFamilyTree';
import { useAuth } from '../../context/AuthContext';
import { getFamilyAccess, getFamilyOf, getEveryone } from '../../services/FamilyService';
import { block, getSent } from '../../services/RequestsService';
import { putFamilyOfData, takeFamilyOfData } from '../familyOfHandoff';
import { FamilyViewProvider } from '../../context/FamilyViewContext';

global.IS_REACT_ACT_ENVIRONMENT = true;

// ---------------------------------------------------------------------------
// The prototype's `my-family` family: Hamid (signed in) with his wife Maya (no account);
// his father Karim (an account) with wife Salma (an account) and child Rana (no account);
// his grandfather Layth (no account), alone.
// ---------------------------------------------------------------------------

const maya = { id: 'n-maya', name: 'Maya Nasser', avatar: null, linkedUserId: null, gender: 'female' };
const salma = { id: 'n-salma', name: 'Salma Nasser', avatar: null, linkedUserId: 'u-salma', gender: 'female' };
const rana = { id: 'n-rana', name: 'Rana Nasser', avatar: null, linkedUserId: null };

const hamidHead = {
  id: 'n-hamid', name: 'Hamid Nasser', birthYear: 1990, avatar: null, linkedUserId: 'u-hamid',
  isMe: true, spouse: maya, children: [], linksDown: true,
};
const karimHead = {
  id: 'n-karim', name: 'Karim Nasser', birthYear: 1960, avatar: null, linkedUserId: 'u-karim',
  spouse: salma, children: [rana], linksDown: true,
};
const laythHead = {
  id: 'n-layth', name: 'Layth Nasser', birthYear: 1932, avatar: null, linkedUserId: null,
  spouse: null, children: [], linksDown: false,
};

const branchData = { branches: [hamidHead, karimHead, laythHead] };

const listData = {
  families: [
    { id: 'n-hamid', name: 'Hamid Nasser', avatar: null, linkedUserId: 'u-hamid', isMe: true, spouse: { ...maya, role: 'wife' }, children: [] },
    { id: 'n-karim', name: 'Karim Nasser', avatar: null, linkedUserId: 'u-karim', spouse: { ...salma, role: 'wife' }, children: [rana] },
    { id: 'n-layth', name: 'Layth Nasser', avatar: null, linkedUserId: null, spouse: null, children: [] },
  ],
};

const peopleData = {
  people: [
    { id: 'n-layth', name: 'Layth Nasser', birthYear: 1932, avatar: null, linkedUserId: null },
    { id: 'n-karim', name: 'Karim Nasser', birthYear: 1960, avatar: null, linkedUserId: 'u-karim' },
    { id: 'n-salma', name: 'Salma Nasser', birthYear: 1962, avatar: null, linkedUserId: 'u-salma' },
    { id: 'n-hamid', name: 'Hamid Nasser', birthYear: 1990, avatar: null, linkedUserId: 'u-hamid', isMe: true },
    { id: 'n-maya', name: 'Maya Nasser', birthYear: 1991, avatar: null, linkedUserId: null },
    { id: 'n-rana', name: 'Rana Nasser', birthYear: 2015, avatar: null, linkedUserId: null },
  ],
};

let navigation;

beforeEach(() => {
  jest.clearAllMocks();
  useAuth.mockReturnValue({ user: { id: 'u-hamid', firstName: 'Hamid', lastName: 'Nasser', avatarUrl: null }, accessToken: 'tok' });
  useFamilyTree.mockReturnValue({
    branchData, listData, peopleData, isLoading: false, isLive: true, error: null, refresh: jest.fn(),
  });
  getFamilyAccess.mockResolvedValue({ status: 'ok', canViewProfile: true, canOpenFamily: true, familyReason: null });
  getFamilyOf.mockReset();
  // 065: the Everyone tab is the merged list; here, the tree's people (not the viewer) with no links.
  getEveryone.mockImplementation(async () => peopleData.people.filter((p) => !p.isMe).map((p) => ({ key: p.linkedUserId || p.id, name: p.name, avatar: p.avatar, relationship: null, notSet: false, group: 'other', note: null, count: null, canSetRelationship: false, userId: p.linkedUserId, boxId: p.id, linkId: null })));
  block.mockReset(); block.mockResolvedValue(undefined);
  getSent.mockReset(); getSent.mockResolvedValue([]);
  navigation = { navigate: jest.fn(), push: jest.fn() };
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

/** 078 FR-003/FR-004: on Branch the households after the first start closed; open each by tapping its row (selects nobody). */
const openHouseholds = async (root) => {
  const closed = root.root.findAll((n) => n.props?.testID === 'household-toggle' && typeof n.props.onPress === 'function'
    && !(n.parent && n.parent.props?.onPress === n.props.onPress) && !n.props.accessibilityState?.expanded);
  for (const t of closed) await act(async () => { t.props.onPress(); });
};
async function mount(view) {
  let root;
  await act(async () => { root = renderer.create(<FamilyScreen navigation={navigation} />); });
  await flush();
  if (!view) await openHouseholds(root);
  if (view) {
    const toggle = root.root.findAll((n) => n.type === Text && n.props.children === view)[0];
    await act(async () => { parentTouchable(toggle).props.onPress(); });
  }
  return root;
}

function parentTouchable(node) {
  let at = node.parent;
  while (at && at.type !== TouchableOpacity) at = at.parent;
  return at;
}

const menuButtons = (root) => root.root.findAll(
  (n) => n.type === TouchableOpacity && n.props.testID === 'person-menu-button',
);
const menuLabels = (root) => menuButtons(root).map((b) => b.props.accessibilityLabel).sort();
const menuButtonFor = (root, name) => menuButtons(root).find((b) => b.props.accessibilityLabel.includes(name));

// A `Text`'s children are not always a bare string -- the Members tab's name/`(you)` runs two
// JSX expressions together, which React turns into an array of children. Flattened here so a
// substring check (e.g. "is this name still on screen?") works the same either way.
const textOf = (node) =>
  [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
const includesText = (root, needle) =>
  root.root.findAll((n) => n.type === Text).some((n) => textOf(n).includes(needle));

const EVERYONE_BUT_HAMID = [
  'More options for Karim Nasser',
  'More options for Layth Nasser',
  'More options for Maya Nasser',
  'More options for Rana Nasser',
  'More options for Salma Nasser',
].sort();

describe('FamilyScreen menu: a ⋮ beside every person but the signed-in one (FR-001, prototype my-family)', () => {
  it('Me tab: every person but Hamid has a ⋮, and Hamid has none', async () => {
    const root = await mount();
    expect(menuLabels(root)).toEqual(EVERYONE_BUT_HAMID);
    expect(menuButtonFor(root, 'Hamid Nasser')).toBeUndefined();
  });

  it('List tab: every visible person but Hamid has a ⋮; expanding reveals the child\'s too', async () => {
    const root = await mount('List');
    expect(menuLabels(root)).toEqual([
      'More options for Karim Nasser',
      'More options for Layth Nasser',
      'More options for Maya Nasser',
      'More options for Salma Nasser',
    ]);

    // Karim's card starts collapsed (he is not the signed-in person) -- Rana is hidden until
    // expanded, same as the existing chevron behaviour this task must not change.
    const chevron = parentTouchable(
      root.root.findAll((n) => n.type === Text && n.props.testID === 'icon-chevron-down')[0],
    );
    await act(async () => { chevron.props.onPress(); });
    expect(menuLabels(root)).toEqual(EVERYONE_BUT_HAMID);
  });

  it('Members tab: every person but Hamid has a ⋮', async () => {
    const root = await mount('Everyone');
    expect(menuLabels(root)).toEqual(EVERYONE_BUT_HAMID);
  });

  it('does not change what tapping a card or name does', async () => {
    const root = await mount();
    // 078: a head is a row now, showing the whole short name (was "Karim" over "Nasser").
    const karimCard = parentTouchable(root.root.findAll((n) => n.type === Text && n.props.children === 'Karim Nasser')[0]);
    act(() => { karimCard.props.onPress(); });
    expect(navigation.navigate).toHaveBeenCalledWith('FamilySummary', expect.objectContaining({ memberId: 'n-karim' }));
  });
});

describe('FamilyScreen menu: tapping ⋮ opens PersonSheet with menuFor\'s rows (prototype menu-mother)', () => {
  it('opens the sheet for Salma with her name, and calls getFamilyAccess for her account', async () => {
    const root = await mount();
    await act(async () => { menuButtonFor(root, 'Salma Nasser').props.onPress(); });

    expect(root.root.findAll((n) => n.props?.testID === 'person-sheet').length).toBeGreaterThan(0);
    expect(root.root.findAll((n) => n.props?.testID === 'person-sheet-name')[0].props.children).toBe('Salma Nasser');
    expect(getFamilyAccess).toHaveBeenCalledWith('tok', 'u-salma');
  });

  it('offers View profile and Show Salma\'s family, both enabled once access resolves ok', async () => {
    const root = await mount();
    await act(async () => { menuButtonFor(root, 'Salma Nasser').props.onPress(); });
    await flush();

    const viewProfile = root.root.findAll((n) => n.props?.testID === 'person-sheet-row-viewProfile')[0];
    const showFamily = root.root.findAll((n) => n.props?.testID === 'person-sheet-row-showFamily')[0];
    expect(viewProfile.props.disabled).toBe(false);
    expect(showFamily.props.disabled).toBe(false);
    expect(root.root.findAll((n) => n.props?.testID === 'person-sheet-row-viewProfile-reason')).toHaveLength(0);
    expect(root.root.findAll((n) => n.props?.testID === 'person-sheet-row-showFamily-reason')).toHaveLength(0);
  });

  // 038 T019 (FR-024, SC-004, research R4/R6): `menuFor`'s own unit tests
  // (personMenuRules.test.js) already pin that `cannotCheck` keeps both choices enabled --
  // this is the same rule confirmed end-to-end through the real screen, so a future change to
  // `handleMenuPress` that stopped passing `getFamilyAccess`'s raw answer through would be
  // caught here even if the pure function were untouched.
  it('cannotCheck (503/offline on family/access): both choices stay enabled, the real request decides (R6)', async () => {
    getFamilyAccess.mockResolvedValue({ status: 'cannotCheck' });

    const root = await mount();
    await act(async () => { menuButtonFor(root, 'Salma Nasser').props.onPress(); });
    await flush();

    expect(getFamilyAccess).toHaveBeenCalledWith('tok', 'u-salma');
    const viewProfile = root.root.findAll((n) => n.props?.testID === 'person-sheet-row-viewProfile')[0];
    const showFamily = root.root.findAll((n) => n.props?.testID === 'person-sheet-row-showFamily')[0];
    expect(viewProfile.props.disabled).toBe(false);
    expect(showFamily.props.disabled).toBe(false);
    expect(root.root.findAll((n) => n.props?.testID === 'person-sheet-row-viewProfile-reason')).toHaveLength(0);
    expect(root.root.findAll((n) => n.props?.testID === 'person-sheet-row-showFamily-reason')).toHaveLength(0);
  });

  it('does not call getFamilyAccess for a person with no account', async () => {
    const root = await mount();
    await act(async () => { menuButtonFor(root, 'Rana Nasser').props.onPress(); });

    expect(getFamilyAccess).not.toHaveBeenCalled();
    expect(root.root.findAll((n) => n.props?.testID === 'person-sheet-row-viewDetails').length).toBeGreaterThan(0);
    expect(root.root.findAll((n) => n.props?.testID === 'person-sheet-row-showFamily')[0].props.disabled).toBe(true);
  });

  it('closes on Cancel, with nothing navigated', async () => {
    const root = await mount();
    await act(async () => { menuButtonFor(root, 'Salma Nasser').props.onPress(); });
    const cancel = root.root.findAll((n) => n.props?.testID === 'person-sheet-cancel-button')[0];
    await act(async () => { cancel.props.onPress(); });

    expect(root.root.findAll((n) => n.props?.testID === 'person-sheet')).toHaveLength(0);
    expect(navigation.navigate).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// "View profile" (038 T021, FR-016): wired to `PersonProfile`, with `from: 'Family'`. `menuFor`
// offers a `viewProfile` row only to an account holder (`hasAccount` in personMenuRules.js), so
// the row's callback always has a real account id in hand -- `person.linkedUserId`, never the
// tree-node `person.id` (`familyTapRouting.js`'s own comments already warn that sending a
// tree-node id to the server in place of an account id silently answers about the wrong person).
// ---------------------------------------------------------------------------

describe('FamilyScreen menu: View profile (038 T021, FR-016)', () => {
  it('tapping View profile navigates to PersonProfile with the account id, the name, and from: Family', async () => {
    const root = await mount();
    await act(async () => { menuButtonFor(root, 'Salma Nasser').props.onPress(); });
    await flush();

    const viewProfile = root.root.findAll((n) => n.props?.testID === 'person-sheet-row-viewProfile')[0];
    await act(async () => { viewProfile.props.onPress(); });

    // The failure Notice (PersonProfileScreen) renders this name as "Can't show
    // ${name}'s profile right now" before the profile loads (FR-025 / phone-screens.md's
    // wording contract) -- it must be the first name only ("Salma"), matching every sibling
    // failure notice in this feature, not the full name menuButtonFor found the row by.
    expect(navigation.navigate).toHaveBeenCalledWith('PersonProfile', {
      userId: 'u-salma',
      name: 'Salma',
      from: 'Family',
    });
    expect(navigation.push).not.toHaveBeenCalled();
  });

  it('closes the sheet the moment View profile is tapped', async () => {
    const root = await mount();
    await act(async () => { menuButtonFor(root, 'Salma Nasser').props.onPress(); });
    await flush();

    const viewProfile = root.root.findAll((n) => n.props?.testID === 'person-sheet-row-viewProfile')[0];
    await act(async () => { viewProfile.props.onPress(); });

    expect(root.root.findAll((n) => n.props?.testID === 'person-sheet')).toHaveLength(0);
  });

  it('on the Members tab, tapping View profile leaves the tab -- and everything else on the screen -- undisturbed, so a goBack pop returns here exactly as left (US2-4)', async () => {
    const root = await mount('Everyone');
    await act(async () => { menuButtonFor(root, 'Salma Nasser').props.onPress(); });
    await flush();

    const viewProfile = root.root.findAll((n) => n.props?.testID === 'person-sheet-row-viewProfile')[0];
    await act(async () => { viewProfile.props.onPress(); });

    expect(navigation.navigate).toHaveBeenCalledWith('PersonProfile', expect.objectContaining({ from: 'Family' }));
    // Nothing about this screen's own state was touched by the navigate call -- the Members
    // tab's own rows (Rana would not be drawn on List's collapsed card, nor without expanding
    // on Me) are still there, proving the tab itself was never reset.
    expect(includesText(root, 'Rana Nasser')).toBe(true);
  });
});

describe('FamilyScreen menu: View profile in FamilyOf mode, with returning preserving whose family and tab (038 T021, FR-016, US2-4)', () => {
  const familyOfResult = {
    status: 'ok',
    ownerUserId: 'u-salma',
    ownerName: 'Salma Nasser',
    sharedAs: 'Close family',
    members: [
      { id: 'salma', name: 'Salma Nasser', gender: 'female', linkedUserId: 'u-salma' },
      { id: 'karim', name: 'Karim Nasser', gender: 'male', linkedUserId: 'u-karim' },
    ],
    branch: {
      branches: [{
        id: 'salma', name: 'Salma Nasser', birthYear: 1962, avatar: null, linkedUserId: 'u-salma',
        isMe: false,
        spouse: { id: 'karim', name: 'Karim Nasser', avatar: null, linkedUserId: 'u-karim', gender: 'male' },
        children: [], linksDown: false,
      }],
    },
    list: { families: [] },
    people: {
      people: [
        { id: 'salma', name: 'Salma Nasser', avatar: null, linkedUserId: 'u-salma' },
        { id: 'karim', name: 'Karim Nasser', avatar: null, linkedUserId: 'u-karim' },
      ],
    },
  };

  async function mountFamilyOf(view) {
    putFamilyOfData('u-salma', familyOfResult);
    let root;
    await act(async () => {
      root = renderer.create(
        <FamilyViewProvider initialView={view}>
          <FamilyScreen
            navigation={navigation}
            route={{ name: 'FamilyOf', params: { userId: 'u-salma', firstName: 'Salma' } }}
          />
        </FamilyViewProvider>,
      );
    });
    await flush();
    return root;
  }

  it('tapping View profile on somebody in somebody else\'s family also navigates to PersonProfile with from: Family', async () => {
    const root = await mountFamilyOf('me');
    await act(async () => { menuButtonFor(root, 'Karim Nasser').props.onPress(); });
    await flush();

    const viewProfile = root.root.findAll((n) => n.props?.testID === 'person-sheet-row-viewProfile')[0];
    await act(async () => { viewProfile.props.onPress(); });

    // Same wording-contract rule as above: the pre-load failure notice needs Karim's first
    // name only, not the full name shown on the row that was tapped.
    expect(navigation.navigate).toHaveBeenCalledWith('PersonProfile', {
      userId: 'u-karim',
      name: 'Karim',
      from: 'Family',
    });
  });

  it('leaves whose family and which tab are shown untouched -- the ViewingBar (whose family) and the Members tab\'s own content both still there after the tap, so a goBack pop lands back on exactly this FamilyOf screen, on the same tab (US2-4)', async () => {
    const root = await mountFamilyOf('members');
    await act(async () => { menuButtonFor(root, 'Karim Nasser').props.onPress(); });
    await flush();

    const viewProfile = root.root.findAll((n) => n.props?.testID === 'person-sheet-row-viewProfile')[0];
    await act(async () => { viewProfile.props.onPress(); });

    // Whose family: the bar naming Salma is still drawn.
    expect(root.root.findAll((n) => n.props?.testID === 'viewing-bar-text').length).toBeGreaterThan(0);
    // Which tab: the Members tab's row for Karim (drawn only there, not by Me/List as a lone
    // boxed row with no card chrome) is still on screen.
    expect(includesText(root, 'Karim Nasser')).toBe(true);
    // The sheet itself is closed.
    expect(root.root.findAll((n) => n.props?.testID === 'person-sheet')).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// "Show X's family" (038 T012, FR-007/FR-024/FR-025, prototype cannot-check): getFamilyOf is
// called before any navigation; only an `ok` answer pushes `FamilyOf` and hands the loaded tree
// through the in-memory handoff (`familyOfHandoff`) -- never through navigation params and
// never cached. Anything else leaves the screen exactly where it was, with a notice.
// ---------------------------------------------------------------------------

async function tapShowFamilyFor(root, name) {
  await act(async () => { menuButtonFor(root, name).props.onPress(); });
  await flush();
  const row = root.root.findAll((n) => n.props?.testID === 'person-sheet-row-showFamily')[0];
  await act(async () => { row.props.onPress(); });
  await flush();
}

function stillShowsOwnFamily(root) {
  expect(root.root.findAll((n) => n.type === Text && n.props.children === 'Karim Nasser').length)
    .toBeGreaterThan(0);
}

function expectNoticeFor(root, name) {
  expect(root.root.findAll(
    (n) => n.type === Text && n.props.children === `Can't show ${name}'s family right now`,
  ).length).toBeGreaterThan(0);
}

describe('FamilyScreen menu: "Show X\'s family" (FR-007, FR-024, FR-025, prototype cannot-check)', () => {
  it('200/ok: calls getFamilyOf first, then pushes FamilyOf with {userId, firstName} and hands the data through the in-memory handoff', async () => {
    const okResult = {
      status: 'ok',
      ownerUserId: 'u-salma',
      ownerName: 'Salma Nasser',
      sharedAs: 'Close family',
      members: [],
      branch: { branches: [] },
      list: { families: [] },
      people: { people: [] },
    };
    getFamilyOf.mockResolvedValue(okResult);

    const root = await mount();
    await tapShowFamilyFor(root, 'Salma Nasser');

    expect(getFamilyOf).toHaveBeenCalledWith('tok', 'u-salma', 'u-hamid');
    expect(navigation.push).toHaveBeenCalledWith('FamilyOf', { userId: 'u-salma', firstName: 'Salma' });
    expect(takeFamilyOfData('u-salma')).toEqual(okResult);
    // Read-once: a second read (e.g. a remount) finds nothing left behind.
    expect(takeFamilyOfData('u-salma')).toBeUndefined();
  });

  it('403/private: stays on screen, shows the real reason -- her own setting, by name and gender (038-Q2/038-Q3)', async () => {
    getFamilyOf.mockResolvedValue({ status: 'private' });

    const root = await mount();
    await tapShowFamilyFor(root, 'Salma Nasser');

    expect(navigation.push).not.toHaveBeenCalled();
    expect(navigation.navigate).not.toHaveBeenCalled();
    expect(includesText(root, 'Salma keeps her family private')).toBe(true);
    stillShowsOwnFamily(root);
  });

  it('404/notFound: stays on screen, shows the real reason -- not on FootPrint (038-Q2/038-Q3)', async () => {
    getFamilyOf.mockResolvedValue({ status: 'notFound' });

    const root = await mount();
    await tapShowFamilyFor(root, 'Salma Nasser');

    expect(navigation.push).not.toHaveBeenCalled();
    expect(includesText(root, "Salma isn't on FootPrint")).toBe(true);
    stillShowsOwnFamily(root);
  });

  it('503/cannotCheck: stays on screen, shows the notice, keeps the family on screen', async () => {
    getFamilyOf.mockResolvedValue({ status: 'cannotCheck' });

    const root = await mount();
    await tapShowFamilyFor(root, 'Salma Nasser');

    expect(navigation.push).not.toHaveBeenCalled();
    expectNoticeFor(root, 'Salma');
    stillShowsOwnFamily(root);
  });

  it('thrown fetch (offline): stays on screen, shows the notice, keeps the family on screen', async () => {
    getFamilyOf.mockRejectedValue(new Error('offline'));

    const root = await mount();
    await tapShowFamilyFor(root, 'Salma Nasser');

    expect(navigation.push).not.toHaveBeenCalled();
    expectNoticeFor(root, 'Salma');
    stillShowsOwnFamily(root);
  });

  // 038 T019 (FR-024, FR-025, SC-004), updated by 038-Q2/038-Q3: the one combination the cases
  // above don't pin. The advisory `family/access` check came back `cannotCheck` -- both rows
  // stayed enabled and the sheet explained nothing at all (research R6's whole justification for
  // one generic notice is that the sheet already said why; here it did not). The real
  // `family/of` request then comes back `private` ("not allowed", not "could not check"). The
  // screen now says the real reason once it's known, exactly as a `private` result does when the
  // advisory check already knew it too -- the advisory check's own uncertainty does not carry
  // over into the real request's answer.
  it('cannotCheck advisory, then private on the real request: the real reason, not the generic notice (038-Q2/038-Q3)', async () => {
    getFamilyAccess.mockResolvedValue({ status: 'cannotCheck' });
    getFamilyOf.mockResolvedValue({ status: 'private' });

    const root = await mount();
    await tapShowFamilyFor(root, 'Salma Nasser');

    expect(navigation.push).not.toHaveBeenCalled();
    expect(navigation.navigate).not.toHaveBeenCalled();
    expect(includesText(root, 'Salma keeps her family private')).toBe(true);
    stillShowsOwnFamily(root);
  });
});

describe('FamilyScreen menu: Block (039 T034, FR-022)', () => {
  const byTestId = (root, id) => root.root.findAll((n) => n.props?.testID === id);

  it('a person with an account has Block in the sheet; a person with none does not', async () => {
    const root = await mount();
    await act(async () => { menuButtonFor(root, 'Salma Nasser').props.onPress(); });
    await flush();
    expect(byTestId(root, 'person-sheet-row-block').length).toBeGreaterThan(0);
    await act(async () => { byTestId(root, 'person-sheet-cancel-button')[0].props.onPress(); });
    await act(async () => { menuButtonFor(root, 'Maya Nasser').props.onPress(); });
    await flush();
    expect(byTestId(root, 'person-sheet-row-block')).toHaveLength(0);
  });

  it('Block closes the sheet and asks for confirmation (not total); confirming blocks the account and reloads the family', async () => {
    const refresh = jest.fn();
    useFamilyTree.mockReturnValue({ branchData, listData, peopleData, isLoading: false, isLive: true, error: null, refresh });
    const root = await mount();
    await act(async () => { menuButtonFor(root, 'Salma Nasser').props.onPress(); });
    await flush();
    await act(async () => { byTestId(root, 'person-sheet-row-block')[0].props.onPress(); });
    await flush();
    expect(byTestId(root, 'person-sheet')).toHaveLength(0);
    expect(includesText(root, 'Block Salma Nasser?')).toBe(true);
    expect(includesText(root, 'stays visible')).toBe(false);
    expect(block).not.toHaveBeenCalled();
    await act(async () => { byTestId(root, 'block-sheet-confirm')[0].props.onPress(); });
    await flush();
    expect(block).toHaveBeenCalledWith('u-salma', 'tok');
    expect(refresh).toHaveBeenCalled();
    expect(byTestId(root, 'block-sheet-confirm')).toHaveLength(0);
  });

  it('048 T027: a successful block clears the saved family tree; a failed one does not', async () => {
    useFamilyTree.mockReturnValue({ branchData, listData, peopleData, isLoading: false, isLive: true, error: null, refresh: jest.fn() });
    clearFamilyTreeCache.mockClear();
    const root = await mount();
    await act(async () => { menuButtonFor(root, 'Salma Nasser').props.onPress(); });
    await flush();
    await act(async () => { byTestId(root, 'person-sheet-row-block')[0].props.onPress(); });
    await flush();
    block.mockRejectedValueOnce(Object.assign(new Error('x'), { status: 503 }));
    await act(async () => { byTestId(root, 'block-sheet-confirm')[0].props.onPress(); });
    await flush();
    expect(clearFamilyTreeCache).not.toHaveBeenCalled();
    await act(async () => { byTestId(root, 'block-sheet-confirm')[0].props.onPress(); });
    await flush();
    expect(clearFamilyTreeCache).toHaveBeenCalledTimes(1);
  });

  it('Cancel on the confirmation blocks nobody', async () => {
    const root = await mount();
    await act(async () => { menuButtonFor(root, 'Salma Nasser').props.onPress(); });
    await flush();
    await act(async () => { byTestId(root, 'person-sheet-row-block')[0].props.onPress(); });
    await flush();
    await act(async () => { byTestId(root, 'block-sheet-cancel')[0].props.onPress(); });
    expect(block).not.toHaveBeenCalled();
    expect(byTestId(root, 'block-sheet-confirm')).toHaveLength(0);
  });
});
