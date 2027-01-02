// 088 T021 (FR-023, US4, SC-002): the three dots open today's person actions inline under the
// person in New Family, Branch and Everyone, through the real FamilyScreen. One at a time (the key
// is household plus person); the dots again or Android Back (only while focused, only when open)
// close; rows, rules and greyed reasons equal Classic's `PersonSheet` rows for the same person;
// every navigation equals Classic's; remove sends Classic's request, clears the tree and refreshes;
// details, word and block open in place; no `Modal` and no `PersonSheet` in New. White and Dark.
jest.setTimeout(30000);

let mockLook = 'white';
let mockNav;
// A focus model like React Navigation's: effects run on focus, their clean-up on blur.
const mockFocus = { focused: true, subs: new Set() };

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children),
    SafeAreaProvider: ({ children }) => children,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null, MaterialIcons: () => null, FontAwesome: () => null }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useFocusEffect: (effect) => {
    const ReactLib = require('react');
    ReactLib.useEffect(() => {
      let cleanup;
      const sub = {
        focus: () => { if (typeof cleanup === 'function') cleanup(); cleanup = effect(); },
        blur: () => { if (typeof cleanup === 'function') cleanup(); cleanup = undefined; },
      };
      mockFocus.subs.add(sub);
      if (mockFocus.focused) sub.focus();
      return () => { mockFocus.subs.delete(sub); sub.blur(); };
    }, [effect]);
  },
}));
jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: mockLook, palette: require('../../../theme/palettes').palettes[mockLook] }),
}));
jest.mock('../../../theme/scriptFont', () => ({ useScriptFont: () => 'DancingScript' }));
jest.mock('../../../components/Avatar', () => () => null);
jest.mock('../../../hooks/useFamilyTree', () => ({ useFamilyTree: jest.fn(), clearFamilyTreeCache: jest.fn(() => Promise.resolve()) }));
jest.mock('../../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));
jest.mock('../../../hooks/useWaitingCount', () => ({ useWaitingCount: () => null }));
jest.mock('../../../services/FamilyOfferService', () => ({ getFamilyOffers: jest.fn(() => Promise.resolve([])), refreshLocalMemories: jest.fn() }));
jest.mock('../../../services/FamilyService', () => ({
  getJoins: jest.fn(async () => []), settledJoinIds: () => new Map(),
  getFamilyAccess: jest.fn(), getFamilyOf: jest.fn(), getEveryone: jest.fn(), getMemoryCounts: jest.fn(),
}));
jest.mock('../../../services/RequestsService', () => ({
  block: jest.fn(), getSent: jest.fn(), findFamilyLink: jest.fn(), proposeRelationship: jest.fn(), withdrawProposal: jest.fn(),
}));
jest.mock('../../../services/ProfileService', () => ({ deleteFamilyLink: jest.fn() }));

import React from 'react';
import { BackHandler, Modal, ScrollView, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import FamilyScreen from '../../../screens/FamilyScreen';
import NewFamilyView from '../NewFamilyView';
import PersonSheet from '../../../components/family/PersonSheet';
import { useFamilyTree, clearFamilyTreeCache } from '../../../hooks/useFamilyTree';
import { useAuth } from '../../../context/AuthContext';
import { getFamilyAccess, getFamilyOf, getJoins, getEveryone, getMemoryCounts } from '../../../services/FamilyService';
import { block, findFamilyLink, getSent } from '../../../services/RequestsService';
import { deleteFamilyLink } from '../../../services/ProfileService';
import { FamilyViewProvider } from '../../../context/FamilyViewContext';

global.IS_REACT_ACT_ENVIRONMENT = true;

// The New view, keeping the model the screen hands it, so a test can read the screen's menu state.
let lastModel;
function CapturingNewFamilyView(props) {
  lastModel = props.model;
  return <NewFamilyView {...props} />;
}

const ME = {
  id: 'me', name: 'Hamid Naser', birthYear: 1994, avatar: null, linkedUserId: 'u-me', isMe: true,
  spouse: { id: 'sp', name: 'Sarah Naser', gender: 'female', avatar: null, linkedUserId: 'u-sarah' },
  children: [
    { id: 'c1', name: 'Zain Naser', avatar: null, linkedUserId: 'u-zain' },
    { id: 'c2', name: 'Layla Naser', avatar: null, linkedUserId: null, addedByHand: true, ownerId: 'u-me', birthYear: 2015 },
  ],
  linksDown: true,
};
const PARENTS = {
  id: 'dad', name: 'Mahmoud Awad', birthYear: 1960, avatar: null, linkedUserId: 'u-dad',
  spouse: { id: 'mum', name: 'Mona Awad', gender: 'female', avatar: null, linkedUserId: null, addedByHand: true, ownerId: 'u-omar', addedByName: 'Omar', birthYear: 1962 },
  children: [{ id: 'sis', name: 'Rana Awad', gender: 'female', avatar: null, linkedUserId: 'u-rana' }],
  linksDown: true,
};
// Rana again, heading her own household: the same person, another key.
const RANA = { id: 'sis', name: 'Rana Awad', gender: 'female', avatar: null, linkedUserId: 'u-rana', children: [], linksDown: false };

const SARAH_LINK = { id: 'l-sarah', proposedRelationship: 'Spouse' };
const ACCESS = {
  'u-sarah': { status: 'ok', canViewProfile: true, canOpenFamily: true, familyReason: null },
  'u-zain': { status: 'ok', canViewProfile: false, canOpenFamily: false, familyReason: 'private' },
  'u-dad': { status: 'notFound' },
  'u-rana': { status: 'ok', canViewProfile: true, canOpenFamily: true, familyReason: null },
};
const JOIN = { id: 'j1', result: { id: 'mum' }, keep: { id: 'k1' }, absorbed: { id: 'a1' } };
const EVERYONE = [
  { key: 'a', name: 'Sarah Naser', userId: 'u-sarah', boxId: 'sp', group: 'close', relationship: 'wife', avatar: null },
  { key: 'b', name: 'Mahmoud Awad', userId: 'u-dad', boxId: 'dad', group: 'close', relationship: 'father', avatar: null },
];

const flush = () => act(async () => { for (let i = 0; i < 10; i += 1) await Promise.resolve(); });
const textOf = (node) => [].concat(node.props.children).flat(3).filter((c) => typeof c === 'string').join('');
const hosts = (root, id) => root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const comps = (root, pred) => root.findAll((n) => typeof n.type !== 'string' && typeof n.props.onPress === 'function' && pred(n));
const byId = (root, id) => comps(root, (n) => n.props.testID === id)[0];
const press = async (node) => { await act(async () => { node.props.onPress(); }); await flush(); };

const rowsOf = (root) => hosts(root, 'new-person-row');
const rowsNamed = (root, name) => rowsOf(root).filter((r) => hosts(r, 'new-person-name').some((t) => textOf(t).startsWith(name)));
// What sits under a person: the row itself, or for a child the child item holding the row and its actions.
const underOf = (row) => {
  for (let n = row; n; n = n.parent) if (n.props?.testID === 'new-branch-child-item' && typeof n.type === 'string') return n;
  return row;
};
const under = (root, name, index = 0) => underOf(rowsNamed(root, name)[index]);
const dotsIn = (row) => comps(row, (n) => n.props.testID === 'new-person-dots')[0];
const openAreas = (root) => hosts(root, 'person-actions');
const anyArea = (root) => ['person-actions', 'person-actions-details', 'inline-remove', 'inline-block', 'inline-change-word', 'inline-remove-done']
  .flatMap((id) => hosts(root, id));

/** One entry per kind, in order (a touchable can appear as more than one composite). */
const uniqueKinds = (rows) => rows.filter((r, i) => rows.findIndex((x) => x.kind === r.kind) === i);
/** The rows a person's actions draw: kind, label, greyed, reason. */
const newRows = (root) => uniqueKinds(hosts(root, 'person-actions')[0]
  .findAll((n) => typeof n.type !== 'string' && typeof n.props.onPress === 'function' && /^person-actions-row-/.test(n.props.testID || ''))
  .map((n) => {
    const kind = n.props.testID.replace('person-actions-row-', '');
    const reason = hosts(root, `person-actions-row-${kind}-reason`).map(textOf)[0] ?? null;
    return { kind, label: n.props.accessibilityLabel, disabled: !!n.props.disabled, reason };
  }));
const classicRows = (root) => uniqueKinds(root
  .findAll((n) => typeof n.type !== 'string' && typeof n.props.onPress === 'function' && /^person-sheet-row-/.test(n.props.testID || '')
    && !/-reason$/.test(n.props.testID))
  .map((n) => {
    const kind = n.props.testID.replace('person-sheet-row-', '');
    const reason = hosts(root, `person-sheet-row-${kind}-reason`).map(textOf)[0] ?? null;
    return { kind, label: n.props.accessibilityLabel, disabled: !!n.props.disabled, reason };
  }));

describe.each(['white', 'dark'])('New Family inline actions (%s)', (look) => {
  let tree;
  let backListeners;
  let treeState;

  const pressBack = () => {
    let handled = false;
    act(() => {
      for (const entry of [...backListeners].reverse()) {
        if (entry.handler()) { handled = true; break; }
      }
    });
    return handled;
  };
  const blur = () => act(() => { mockFocus.focused = false; mockFocus.subs.forEach((s) => s.blur()); });
  const focus = () => act(() => { mockFocus.focused = true; mockFocus.subs.forEach((s) => s.focus()); });

  beforeEach(() => {
    jest.clearAllMocks();
    mockLook = look;
    mockFocus.focused = true;
    mockFocus.subs.clear();
    backListeners = [];
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((event, handler) => {
      const entry = { event, handler };
      backListeners.push(entry);
      return { remove: () => { backListeners = backListeners.filter((e) => e !== entry); } };
    });
    mockNav = {
      navigate: jest.fn(), push: jest.fn(), goBack: jest.fn(), popToTop: jest.fn(),
      addListener: jest.fn(() => () => {}), getState: () => ({ routes: [{ key: 'k-home', name: 'FamilyHome' }] }),
    };
    useAuth.mockReturnValue({ user: { id: 'u-me', firstName: 'Hamid', lastName: 'Naser', name: 'Hamid Naser', avatarUrl: null }, accessToken: 'tok' });
    treeState = {
      branchData: { branches: [ME, PARENTS, RANA] }, listData: { families: [] },
      peopleData: { people: [{ id: 'me', name: 'Hamid Naser', isMe: true }, { id: 'sp', name: 'Sarah Naser' }] },
      unplacedData: [], truncated: false, isLoading: false, isLive: true, error: null,
      refresh: jest.fn(), clearTree: jest.fn(() => Promise.resolve()),
    };
    useFamilyTree.mockReturnValue(treeState);
    getJoins.mockResolvedValue([JOIN]);
    getFamilyAccess.mockImplementation(async (_t, userId) => ACCESS[userId] ?? 'cannotCheck');
    findFamilyLink.mockImplementation(async (userId) => (userId === 'u-sarah' ? SARAH_LINK : null));
    getFamilyOf.mockResolvedValue({
      status: 'ok', ownerUserId: 'u-rana', ownerName: 'Rana Awad', sharedAs: null, members: [],
      branch: { branches: [] }, list: { families: [] }, people: { people: [] }, truncated: false,
    });
    getEveryone.mockResolvedValue(EVERYONE);
    getMemoryCounts.mockResolvedValue({});
    getSent.mockResolvedValue([]);
    deleteFamilyLink.mockResolvedValue({ stillConnected: null });
    block.mockResolvedValue(undefined);
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => { act(() => tree?.unmount()); tree = null; jest.restoreAllMocks(); });

  const mount = async ({ newLook = CapturingNewFamilyView, view = 'me', route = { name: 'FamilyHome', key: 'k-home' } } = {}) => {
    await act(async () => {
      tree = renderer.create(
        <FamilyViewProvider initialView={view}>
          <FamilyScreen navigation={mockNav} route={route} newLook={newLook || undefined} />
        </FamilyViewProvider>,
      );
    });
    await flush();
    return tree.root;
  };
  const mountClassic = (view = 'me') => mount({ newLook: null, view });

  /** Opens every closed New household, so Rana's own household shows too. */
  const openAllNew = async (root) => {
    for (const t of comps(root, (n) => n.props.testID === 'new-household-toggle')) {
      if (!t.props.accessibilityState.expanded) await press(t);
    }
  };
  const openAllClassic = async (root) => {
    for (const t of comps(root, (n) => n.props.testID === 'household-toggle')) {
      if (t.props.accessibilityState?.expanded === false) await press(t);
    }
  };
  const newDots = async (root, name, index = 0) => { await openAllNew(root); await press(dotsIn(rowsNamed(root, name)[index])); };
  const classicDots = async (root, name) => {
    await openAllClassic(root);
    const button = comps(root, (n) => n.props.testID === 'person-menu-button' && n.props.accessibilityLabel === `More options for ${name}`)[0];
    await press(button);
  };
  const rowButton = (root, kind) => byId(root, `person-actions-row-${kind}`);

  describe('opening and closing', () => {
    it('the dots open the actions under that person, in the row itself', async () => {
      const root = await mount();
      await newDots(root, 'Sarah');
      const row = under(root, 'Sarah');
      expect(hosts(row, 'person-actions')).toHaveLength(1);
      expect(openAreas(root)).toHaveLength(1);
      expect(getFamilyAccess).toHaveBeenCalledWith('tok', 'u-sarah');
    });

    it('one open at a time: opening another closes the first', async () => {
      const root = await mount();
      await newDots(root, 'Sarah');
      await newDots(root, 'Zain');
      expect(openAreas(root)).toHaveLength(1);
      expect(hosts(under(root, 'Zain', 0), 'person-actions')).toHaveLength(1);
      expect(hosts(under(root, 'Sarah', 0), 'person-actions')).toHaveLength(0);
    });

    it('the key is household plus person: the same person in two households is two keys', async () => {
      const root = await mount();
      await openAllNew(root);
      const ranas = rowsNamed(root, 'Rana');
      expect(ranas).toHaveLength(2);
      await newDots(root, 'Rana', 0);
      expect(hosts(under(root, 'Rana', 0), 'person-actions')).toHaveLength(1);
      expect(hosts(under(root, 'Rana', 1), 'person-actions')).toHaveLength(0);
      await newDots(root, 'Rana', 1);
      expect(hosts(under(root, 'Rana', 0), 'person-actions')).toHaveLength(0);
      expect(hosts(under(root, 'Rana', 1), 'person-actions')).toHaveLength(1);
      expect(openAreas(root)).toHaveLength(1);
    });

    it('the dots again close it', async () => {
      const root = await mount();
      await newDots(root, 'Sarah');
      await newDots(root, 'Sarah');
      expect(anyArea(root)).toHaveLength(0);
    });

    it('Cancel closes it', async () => {
      const root = await mount();
      await newDots(root, 'Sarah');
      await press(byId(root, 'person-actions-cancel'));
      expect(anyArea(root)).toHaveLength(0);
    });

    it('Android Back closes it while focused, and is then not handled', async () => {
      const root = await mount();
      await newDots(root, 'Sarah');
      expect(pressBack()).toBe(true);
      await flush();
      expect(anyArea(root)).toHaveLength(0);
      expect(pressBack()).toBe(false);
    });

    it('Android Back closes an expanded part too (Remove)', async () => {
      const root = await mount();
      await newDots(root, 'Sarah');
      await press(rowButton(root, 'removeFamily'));
      expect(hosts(root, 'inline-remove')).toHaveLength(1);
      expect(pressBack()).toBe(true);
      await flush();
      expect(anyArea(root)).toHaveLength(0);
    });

    it('Android Back does nothing when nothing is open', async () => {
      await mount();
      expect(pressBack()).toBe(false);
    });

    it('Android Back does nothing while the screen is not focused, and works again on return', async () => {
      const root = await mount();
      await newDots(root, 'Sarah');
      blur();
      expect(pressBack()).toBe(false);
      expect(openAreas(root)).toHaveLength(1);
      focus();
      expect(pressBack()).toBe(true);
      await flush();
      expect(anyArea(root)).toHaveLength(0);
    });

    // 126 T009: rewritten from "in Everyone too, one at a time, dots and Back close", which found the
    // actions under the row. On Everyone they are in the bottom sheet (FR-015); the rest is unchanged.
    const sheetTitled = (root, name) => hosts(root, 'everyone-actions-sheet')
      .filter((s) => s.findAllByType(Text).some((t) => textOf(t) === name));
    it('in Everyone too, in the sheet, one at a time, dots and Back close', async () => {
      const root = await mount({ view: 'members' });
      await newDots(root, 'Sarah');
      expect(hosts(sheetTitled(root, 'Sarah Naser')[0], 'person-actions')).toHaveLength(1);
      expect(hosts(under(root, 'Sarah', 0), 'person-actions')).toHaveLength(0);
      await newDots(root, 'Mahmoud');
      expect(openAreas(root)).toHaveLength(1);
      expect(hosts(root, 'everyone-actions-sheet')).toHaveLength(1);
      expect(hosts(sheetTitled(root, 'Mahmoud Awad')[0], 'person-actions')).toHaveLength(1);
      await newDots(root, 'Mahmoud');
      expect(anyArea(root)).toHaveLength(0);
      await newDots(root, 'Sarah');
      expect(pressBack()).toBe(true);
      await flush();
      expect(anyArea(root)).toHaveLength(0);
    });

    const tabNamed = (root, label) => root.findAll((n) => typeof n.type !== 'string' && typeof n.props.onPress === 'function'
      && n.findAllByType(Text).some((t) => textOf(t) === label)).pop();

    it('switching tab closes what is open, the screen\'s menu too; nothing is open back on Branch', async () => {
      const root = await mount();
      await newDots(root, 'Sarah');
      expect(lastModel.menu.menuPerson?.id).toBe('sp');
      await press(tabNamed(root, 'Everyone'));
      expect(pressBack()).toBe(false);
      expect(lastModel.menu.menuPerson).toBeNull();
      await press(tabNamed(root, 'Branch'));
      expect(rowsNamed(root, 'Sarah')).toHaveLength(1);
      expect(anyArea(root)).toHaveLength(0);
      expect(pressBack()).toBe(false);
    });

    it('collapsing the household holding the open actions closes them, the screen\'s menu too', async () => {
      const root = await mount();
      await newDots(root, 'Zain');
      expect(lastModel.menu.menuPerson?.id).toBe('c1');
      const own = comps(root, (n) => n.props.testID === 'new-household-toggle')[0];
      await press(own);
      expect(rowsNamed(root, 'Zain')).toHaveLength(0);
      expect(pressBack()).toBe(false);
      expect(lastModel.menu.menuPerson).toBeNull();
      await press(comps(root, (n) => n.props.testID === 'new-household-toggle')[0]);
      expect(anyArea(root)).toHaveLength(0);
    });

    it('a household reset on return closes the actions in a household it closes', async () => {
      const root = await mount();
      await newDots(root, 'Mona');
      expect(openAreas(root)).toHaveLength(1);
      // Leaving and coming back: the households go back to today's rule (only the first open).
      const fire = (event) => mockNav.addListener.mock.calls.filter(([e]) => e === event).forEach(([, fn]) => fn());
      await act(async () => { fire('blur'); fire('focus'); });
      await flush();
      expect(rowsNamed(root, 'Mona')).toHaveLength(0);
      expect(pressBack()).toBe(false);
      expect(lastModel.menu.menuPerson).toBeNull();
    });

    // 126 T009: rewritten from "on someone else's family (Everyone): the actions open under the person,
    // one at a time", which found them under the row with no Modal. They are in the sheet now (FR-015).
    it("on someone else's family (Everyone): the actions open in the sheet, one at a time", async () => {
      getFamilyOf.mockResolvedValue({
        status: 'ok', ownerUserId: 'u-omar', ownerName: 'Omar Awad', sharedAs: null, members: [],
        branch: { branches: [] }, list: { families: [] }, truncated: false,
        people: { people: [
          { id: 'o', name: 'Omar Awad', avatar: null, linkedUserId: 'u-omar' },
          { id: 'me', name: 'Hamid Naser', avatar: null, linkedUserId: 'u-me', isMe: true },
          { id: 'z', name: 'Zed Awad', avatar: null, linkedUserId: null },
        ] },
      });
      const root = await mount({ view: 'members', route: { name: 'FamilyOf', key: 'k-of', params: { userId: 'u-omar', firstName: 'Omar' } } });
      expect(dotsIn(rowsNamed(root, 'Hamid')[0])).toBeUndefined();
      await press(dotsIn(rowsNamed(root, 'Omar')[0]));
      expect(hosts(sheetTitled(root, 'Omar Awad')[0], 'person-actions')).toHaveLength(1);
      expect(hosts(under(root, 'Omar'), 'person-actions')).toHaveLength(0);
      expect(getFamilyAccess).toHaveBeenCalledWith('tok', 'u-omar');
      await press(dotsIn(rowsNamed(root, 'Zed')[0]));
      expect(openAreas(root)).toHaveLength(1);
      expect(hosts(sheetTitled(root, 'Zed Awad')[0], 'person-actions')).toHaveLength(1);
      expect(hosts(under(root, 'Zed'), 'person-actions')).toHaveLength(0);
      expect(root.findAllByType(Modal)).toHaveLength(1);
      expect(pressBack()).toBe(true);
      await flush();
      expect(anyArea(root)).toHaveLength(0);
    });

    it('the host list keeps taps with the keyboard up', async () => {
      const root = await mount();
      const scroll = root.findAllByType(ScrollView)[0];
      expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
    });
  });

  describe('rows, rules and greyed reasons equal Classic\'s', () => {
    // What Classic offers each, so the comparison covers every kind and greyed reasons.
    const KINDS = {
      'Sarah Naser': ['viewProfile', 'showFamily', 'changeWord', 'removeFamily', 'block'],
      'Zain Naser': ['viewProfile', 'showFamily', 'block'],
      'Layla Naser': ['viewDetails', 'editBox', 'showFamily'],
      'Mahmoud Awad': ['viewProfile', 'showFamily', 'block'],
      'Mona Awad': ['viewDetails', 'suggestBox', 'joinedInto', 'showFamily'],
    };
    const people = Object.keys(KINDS);
    it.each(people)('%s', async (name) => {
      const classic = await mountClassic();
      await classicDots(classic, name);
      const expected = classicRows(classic);
      expect(expected.map((r) => r.kind)).toEqual(KINDS[name]);
      if (name === 'Zain Naser') expect(expected.filter((r) => r.disabled && r.reason)).toHaveLength(2);
      act(() => tree.unmount());
      tree = null;

      const root = await mount();
      await newDots(root, name.split(' ')[0]);
      expect(newRows(root)).toEqual(expected);
    });

    it('a greyed row does nothing', async () => {
      const root = await mount();
      await newDots(root, 'Zain');
      const view = rowButton(root, 'viewProfile');
      expect(view.props.disabled).toBe(true);
      await press(view);
      expect(mockNav.navigate).not.toHaveBeenCalled();
      expect(openAreas(root)).toHaveLength(1);
    });
  });

  describe('navigations equal Classic\'s', () => {
    const cases = [
      ['View profile', 'Sarah Naser', 'viewProfile'],
      ['Show family', 'Sarah Naser', 'showFamily'],
      ['Edit details', 'Layla Naser', 'editBox'],
      ['Suggest a correction', 'Mona Awad', 'suggestBox'],
      ['Joined into one person', 'Mona Awad', 'joinedInto'],
    ];
    it.each(cases)('%s', async (_label, name, kind) => {
      const classic = await mountClassic();
      await classicDots(classic, name);
      await press(byId(classic, `person-sheet-row-${kind}`));
      const classicCalls = { navigate: mockNav.navigate.mock.calls, push: mockNav.push.mock.calls };
      expect(classicCalls.navigate.length + classicCalls.push.length).toBe(1);
      act(() => tree.unmount());
      tree = null;
      mockNav.navigate = jest.fn();
      mockNav.push = jest.fn();

      const root = await mount();
      await newDots(root, name.split(' ')[0]);
      await press(rowButton(root, kind));
      const expected = {
        navigate: classicCalls.navigate.map(([route, params]) => [route === 'AddRelative' ? 'NewAddRelative' : route, params]),
        push: classicCalls.push,
      };
      expect({ navigate: mockNav.navigate.mock.calls, push: mockNav.push.mock.calls }).toEqual(expected);
      expect(anyArea(root)).toHaveLength(0);
    });

    it('Edit details goes to NewAddRelative', async () => {
      const root = await mount();
      await newDots(root, 'Layla');
      await press(rowButton(root, 'editBox'));
      expect(mockNav.navigate.mock.calls[0][0]).toBe('NewAddRelative');
    });
  });

  describe('details, word, remove and block open in place', () => {
    it('View details: today\'s content and Close, under the person', async () => {
      const root = await mount();
      await newDots(root, 'Layla');
      await press(rowButton(root, 'viewDetails'));
      const row = under(root, 'Layla');
      expect(hosts(row, 'person-actions-details')).toHaveLength(1);
      expect(textOf(hosts(row, 'person-actions-details-years')[0])).toBe('Born 2015');
      expect(textOf(hosts(row, 'person-actions-details-recorded-by')[0])).toBe('Recorded by Hamid');
      await press(byId(root, 'person-actions-details-close'));
      expect(anyArea(root)).toHaveLength(0);
    });

    it('Change my word: under the person, with the link\'s waiting word', async () => {
      const root = await mount();
      await newDots(root, 'Sarah');
      await press(rowButton(root, 'changeWord'));
      const row = under(root, 'Sarah');
      expect(hosts(row, 'inline-change-word')).toHaveLength(1);
      expect(textOf(hosts(row, 'inline-word-waiting')[0])).toContain('spouse');
      await press(byId(root, 'inline-word-cancel'));
      expect(anyArea(root)).toHaveLength(0);
    });

    it.each([
      ['End the connection', ['inline-remove-ended'], 'remove-sheet-ended', 'ended'],
      ['I added the wrong person', ['inline-remove-wrong', 'inline-remove-yes'], 'remove-sheet-yes', 'wrong_person'],
    ])('Remove (%s): Classic\'s request, the tree cache cleared, a refresh', async (_l, newSteps, classicLast, reason) => {
      const classic = await mountClassic();
      await classicDots(classic, 'Sarah Naser');
      await press(byId(classic, 'person-sheet-row-removeFamily'));
      if (reason === 'wrong_person') await press(byId(classic, 'remove-sheet-wrong'));
      await press(byId(classic, classicLast));
      const classicCall = deleteFamilyLink.mock.calls[0];
      expect(classicCall).toEqual(['tok', 'l-sarah', reason]);
      const classicFollowUp = [treeState.clearTree.mock.calls.length, treeState.refresh.mock.calls.length];
      expect(classicFollowUp).toEqual([1, 1]);
      act(() => tree.unmount());
      tree = null;
      deleteFamilyLink.mockClear();
      treeState.clearTree.mockClear();
      treeState.refresh.mockClear();

      const root = await mount();
      await newDots(root, 'Sarah');
      await press(rowButton(root, 'removeFamily'));
      expect(hosts(under(root, 'Sarah', 0), 'inline-remove')).toHaveLength(1);
      for (const step of newSteps) await press(byId(root, step));
      expect(deleteFamilyLink.mock.calls).toEqual([classicCall]);
      // The result stays to be read: "Removed." and Done under the person, the follow-up held.
      const done = hosts(under(root, 'Sarah', 0), 'inline-remove-done');
      expect(done).toHaveLength(1);
      expect(done[0].findAllByType(Text).map(textOf).join(' ')).toMatch(/^Removed\./);
      expect(byId(root, 'inline-remove-done-button')).toBeTruthy();
      expect(treeState.clearTree).not.toHaveBeenCalled();
      expect(treeState.refresh).not.toHaveBeenCalled();
      await press(byId(root, 'inline-remove-done-button'));
      expect(anyArea(root)).toHaveLength(0);
      expect([treeState.clearTree.mock.calls.length, treeState.refresh.mock.calls.length]).toEqual(classicFollowUp);
      expect(treeState.clearTree.mock.invocationCallOrder[0]).toBeLessThan(treeState.refresh.mock.invocationCallOrder[0]);
      expect(deleteFamilyLink.mock.calls).toEqual([classicCall]);
    });

    it.each([
      ['Android Back', async (root) => { pressBack(); await flush(); }],
      ['a tab switch', async (root) => { await press(root.findAll((n) => typeof n.type !== 'string' && typeof n.props.onPress === 'function'
        && n.findAllByType(Text).some((t) => textOf(t) === 'Everyone')).pop()); }],
      ['collapsing the household', async (root) => { await press(comps(root, (n) => n.props.testID === 'new-household-toggle')[0]); }],
      ['the screen going away', async () => { act(() => tree.unmount()); tree = null; }],
    ])('Remove: the held follow-up runs once when the result leaves by %s', async (_l, leave) => {
      const root = await mount();
      await newDots(root, 'Sarah');
      await press(rowButton(root, 'removeFamily'));
      await press(byId(root, 'inline-remove-ended'));
      expect(hosts(root, 'inline-remove-done')).toHaveLength(1);
      expect(treeState.refresh).not.toHaveBeenCalled();
      await leave(root);
      await flush();
      expect(treeState.clearTree).toHaveBeenCalledTimes(1);
      expect(treeState.refresh).toHaveBeenCalledTimes(1);
    });

    it('Remove: a failed request holds nothing back and refreshes nothing', async () => {
      deleteFamilyLink.mockRejectedValueOnce(new Error('offline'));
      const root = await mount();
      await newDots(root, 'Sarah');
      await press(rowButton(root, 'removeFamily'));
      await press(byId(root, 'inline-remove-ended'));
      expect(hosts(root, 'inline-remove-failed')).toHaveLength(1);
      await press(byId(root, 'inline-remove-cancel'));
      expect(treeState.clearTree).not.toHaveBeenCalled();
      expect(treeState.refresh).not.toHaveBeenCalled();
    });

    it('Block: under the person, blocks the account, clears the tree cache, refreshes, closes', async () => {
      const root = await mount();
      await newDots(root, 'Sarah');
      await press(rowButton(root, 'block'));
      expect(hosts(under(root, 'Sarah', 0), 'inline-block')).toHaveLength(1);
      await press(byId(root, 'inline-block-confirm'));
      expect(block).toHaveBeenCalledWith('u-sarah', 'tok');
      expect(clearFamilyTreeCache).toHaveBeenCalled();
      expect(treeState.refresh).toHaveBeenCalled();
      expect(anyArea(root)).toHaveLength(0);
    });
  });

  describe('no Modal and no PersonSheet in New (SC-002)', () => {
    it('in every state', async () => {
      const root = await mount();
      const none = () => {
        expect(root.findAllByType(Modal)).toHaveLength(0);
        expect(root.findAllByType(PersonSheet)).toHaveLength(0);
      };
      none();
      for (const kind of ['list', 'removeFamily', 'block', 'changeWord']) {
        await newDots(root, 'Sarah');
        if (kind !== 'list') await press(rowButton(root, kind));
        none();
        if (anyArea(root).length) pressBack();
        await flush();
      }
      await newDots(root, 'Layla');
      await press(rowButton(root, 'viewDetails'));
      none();
    });

    it('Classic still draws its PersonSheet (unchanged)', async () => {
      const classic = await mountClassic();
      await classicDots(classic, 'Sarah Naser');
      expect(classic.findAllByType(PersonSheet)[0].props.visible).toBe(true);
    });
  });
});
