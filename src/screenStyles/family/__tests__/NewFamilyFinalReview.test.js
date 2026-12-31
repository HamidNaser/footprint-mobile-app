// 088 final review: through the real FamilyScreen, the two paths that did nothing in New.
// 1. The three dots on a "placed by a word" row open the person actions inline under it, with
//    Classic's PersonSheet rows for that person, on your own family and on someone else's; one at
//    a time with every other row's actions, Android Back closes, and they close when the row goes.
// 2. "Place in the tree" for a person with an account on the unplaced card: when the link is found,
//    the change-word area opens inline under that unplaced row (Classic opens ChangeWordSheet) and
//    sends Classic's request; Cancel and Android Back close it as Classic's sheet closes.
// 3. The Family scroll view lifts the inline own-word fields above the keyboard.
jest.setTimeout(30000);

let mockLook = 'white';
const mockCover = '#0066ad';
let mockNav;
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
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => mockCover }));
jest.mock('../../../theme/scriptFont', () => ({ useScriptFont: () => 'DancingScript' }));
jest.mock('../../../components/Avatar', () => () => null);
jest.mock('../../../hooks/useFamilyTree', () => ({ useFamilyTree: jest.fn(), clearFamilyTreeCache: jest.fn(() => Promise.resolve()) }));
jest.mock('../../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));
jest.mock('../../../hooks/useWaitingCount', () => ({ useWaitingCount: () => null }));
jest.mock('../../../services/FamilyOfferService', () => ({ getFamilyOffers: jest.fn(() => Promise.resolve([])), refreshLocalMemories: jest.fn() }));
jest.mock('../../../services/FamilyService', () => ({
  getJoins: jest.fn(async () => []), settledJoinIds: () => new Map(),
  getFamilyAccess: jest.fn(), getFamilyOf: jest.fn(), getEveryone: jest.fn(), getMemoryCounts: jest.fn(), answerProbable: jest.fn(),
}));
jest.mock('../../../services/RequestsService', () => ({
  block: jest.fn(), getSent: jest.fn(), findFamilyLink: jest.fn(), proposeWord: jest.fn(), withdrawProposal: jest.fn(),
}));
jest.mock('../../../services/ProfileService', () => ({ deleteFamilyLink: jest.fn() }));
jest.mock('../../../services/CoverColourService', () => ({
  CoverColourService: { refresh: jest.fn() }, default: { refresh: jest.fn() }, COVER_COLOUR_CACHE_KEY: 'k',
}));

import React from 'react';
import { BackHandler, Modal, ScrollView } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import FamilyScreen from '../../../screens/FamilyScreen';
import NewFamilyView from '../NewFamilyView';
import { useFamilyTree } from '../../../hooks/useFamilyTree';
import { useAuth } from '../../../context/AuthContext';
import { getFamilyAccess, getFamilyOf, getEveryone, getMemoryCounts } from '../../../services/FamilyService';
import { findFamilyLink, getSent, proposeWord } from '../../../services/RequestsService';
import { FamilyViewProvider } from '../../../context/FamilyViewContext';

global.IS_REACT_ACT_ENVIRONMENT = true;

let lastModel;
function CapturingNewFamilyView(props) {
  lastModel = props.model;
  return <NewFamilyView {...props} />;
}

const ME = {
  id: 'me', name: 'Hamid Naser', avatar: null, linkedUserId: 'u-me', isMe: true,
  spouse: { id: 'sp', name: 'Sarah Naser', gender: 'female', avatar: null, linkedUserId: 'u-sarah' },
  children: [], linksDown: false,
};
const BYWORD = [
  { id: 'w1', name: 'Nour Awad', relationWord: 'cousin', avatar: null, linkedUserId: 'u-nour' },
  { id: 'w2', name: 'Tala Hand', relationWord: 'aunt', avatar: null, linkedUserId: null, addedByHand: true, ownerId: 'u-me', birthYear: 1970 },
];
const UNPLACED = [
  { id: 'x1', name: 'Hand Made', addedByHand: true, ownerId: 'u-me', avatar: null },
  { id: 'x2', name: 'Has Account', hasAccount: true, linkedUserId: 'u-acc', avatar: null },
];
const ACCESS = {
  'u-sarah': { status: 'ok', canViewProfile: true, canOpenFamily: true, familyReason: null },
  'u-nour': { status: 'ok', canViewProfile: false, canOpenFamily: false, familyReason: 'private' },
};
const NOUR_LINK = { id: 'l-nour', proposedRelationship: null };
const ACC_LINK = { id: 'l-acc', proposedRelationship: null };
const OMAR_ROUTE = { name: 'FamilyOf', key: 'k-of', params: { userId: 'u-omar', firstName: 'Omar' } };

const flush = () => act(async () => { for (let i = 0; i < 10; i += 1) await Promise.resolve(); });
const textOf = (node) => [].concat(node.props.children).flat(3).filter((c) => typeof c === 'string').join('');
const hosts = (root, id) => root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const comps = (root, pred) => root.findAll((n) => typeof n.type !== 'string' && typeof n.props.onPress === 'function' && pred(n));
const byId = (root, id) => comps(root, (n) => n.props.testID === id)[0];
const press = async (node) => { await act(async () => { node.props.onPress(); }); await flush(); };
const rowsNamed = (root, name) => hosts(root, 'new-person-row').filter((r) => hosts(r, 'new-person-name').some((t) => textOf(t).startsWith(name)));
const dotsIn = (row) => comps(row, (n) => n.props.testID === 'new-person-dots')[0];
const anyArea = (root) => ['person-actions', 'person-actions-details', 'inline-remove', 'inline-block', 'inline-change-word', 'inline-remove-done']
  .flatMap((id) => hosts(root, id));

const uniqueKinds = (rows) => rows.filter((r, i) => rows.findIndex((x) => x.kind === r.kind) === i);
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

describe.each(['white', 'dark'])('New Family final review fixes (%s)', (look) => {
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
      branchData: { branches: [ME], byWord: BYWORD }, listData: { families: [] },
      peopleData: { people: [{ id: 'me', name: 'Hamid Naser', isMe: true }] },
      unplacedData: UNPLACED, truncated: false, isLoading: false, isLive: true, error: null,
      refresh: jest.fn(), clearTree: jest.fn(() => Promise.resolve()),
    };
    useFamilyTree.mockImplementation(() => treeState);
    getFamilyAccess.mockImplementation(async (_t, userId) => ACCESS[userId] ?? 'cannotCheck');
    findFamilyLink.mockImplementation(async (userId) => ({ 'u-nour': NOUR_LINK, 'u-acc': ACC_LINK }[userId] ?? null));
    getFamilyOf.mockResolvedValue({
      status: 'ok', ownerUserId: 'u-omar', ownerName: 'Omar Awad', sharedAs: null, members: [],
      branch: { branches: [], byWord: BYWORD }, list: { families: [] }, people: { people: [] }, truncated: false,
    });
    getEveryone.mockResolvedValue([]);
    getMemoryCounts.mockResolvedValue({});
    getSent.mockResolvedValue([]);
    proposeWord.mockResolvedValue({});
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
  const unmount = () => { act(() => tree.unmount()); tree = null; };
  const classicDots = async (root, name) => {
    const button = comps(root, (n) => n.props.testID === 'person-menu-button' && n.props.accessibilityLabel === `More options for ${name}`)[0];
    await press(button);
  };
  const byWordRow = (root, name) => {
    const card = hosts(root, 'new-by-word')[0];
    return rowsNamed(card, name)[0];
  };

  describe('the dots on a row placed by a word', () => {
    it.each([
      ['your own family', undefined],
      ["someone else's family", OMAR_ROUTE],
    ])('on %s, draw the person actions under the row, with Classic\'s PersonSheet rows', async (_l, route) => {
      for (const name of ['Nour Awad', 'Tala Hand']) {
        const classic = await mount({ newLook: null, route });
        await classicDots(classic, name);
        const expected = classicRows(classic);
        expect(expected.length).toBeGreaterThan(0);
        unmount();

        const root = await mount({ route });
        await press(dotsIn(byWordRow(root, name.split(' ')[0])));
        const row = byWordRow(root, name.split(' ')[0]);
        expect(hosts(row, 'person-actions')).toHaveLength(1);
        expect(newRows(root)).toEqual(expected);
        expect(root.findAllByType(Modal)).toHaveLength(0);
        unmount();
      }
    });

    it('one at a time with every other row; the dots again and Android Back close', async () => {
      const root = await mount();
      await press(dotsIn(byWordRow(root, 'Nour')));
      expect(anyArea(root)).toHaveLength(1);
      await press(dotsIn(rowsNamed(root, 'Sarah')[0]));
      expect(anyArea(root)).toHaveLength(1);
      expect(hosts(rowsNamed(root, 'Sarah')[0], 'person-actions')).toHaveLength(1);
      await press(dotsIn(byWordRow(root, 'Tala')));
      expect(anyArea(root)).toHaveLength(1);
      expect(hosts(byWordRow(root, 'Tala'), 'person-actions')).toHaveLength(1);
      await press(dotsIn(byWordRow(root, 'Tala')));
      expect(anyArea(root)).toHaveLength(0);
      await press(dotsIn(byWordRow(root, 'Nour')));
      expect(pressBack()).toBe(true);
      await flush();
      expect(anyArea(root)).toHaveLength(0);
      expect(lastModel.menu.menuPerson).toBeNull();
      expect(pressBack()).toBe(false);
    });

    it('close when the row goes (a tab switch, or the person no longer placed by a word)', async () => {
      const root = await mount();
      await press(dotsIn(byWordRow(root, 'Nour')));
      await act(async () => { lastModel.tab.setActiveView('members'); });
      await flush();
      expect(anyArea(root)).toHaveLength(0);
      expect(lastModel.menu.menuPerson).toBeNull();
      await act(async () => { lastModel.tab.setActiveView('me'); });
      await flush();
      expect(anyArea(root)).toHaveLength(0);

      await press(dotsIn(byWordRow(root, 'Nour')));
      expect(anyArea(root)).toHaveLength(1);
      treeState = { ...treeState, branchData: { branches: [ME], byWord: [BYWORD[1]] } };
      tree.update(
        <FamilyViewProvider initialView="me">
          <FamilyScreen navigation={mockNav} route={{ name: 'FamilyHome', key: 'k-home' }} newLook={CapturingNewFamilyView} />
        </FamilyViewProvider>,
      );
      await flush();
      expect(anyArea(root)).toHaveLength(0);
      expect(lastModel.menu.menuPerson).toBeNull();
    });
  });

  describe('"Place in the tree" for a person with an account', () => {
    const unplacedRow = (root, name) => rowsNamed(hosts(root, 'unplaced-card')[0], name)[0];

    it('the link found: the change-word area opens under that unplaced row and sends Classic\'s request', async () => {
      const classic = await mount({ newLook: null });
      await press(byId(classic, 'unplaced-place-x2'));
      expect(hosts(classic, 'change-word-sheet')).toHaveLength(1);
      await press(byId(classic, 'change-word-option-Cousin'));
      await press(byId(classic, 'change-word-ask'));
      const classicCalls = proposeWord.mock.calls.slice();
      expect(classicCalls).toEqual([['l-acc', { relationship: 'Cousin' }, 'tok']]);
      unmount();
      proposeWord.mockClear();

      const root = await mount();
      expect(anyArea(root)).toHaveLength(0);
      await press(byId(root, 'unplaced-place-x2'));
      expect(findFamilyLink).toHaveBeenCalledWith('u-acc', 'tok');
      expect(hosts(unplacedRow(root, 'Has'), 'inline-change-word')).toHaveLength(1);
      expect(hosts(unplacedRow(root, 'Hand'), 'inline-change-word')).toHaveLength(0);
      expect(anyArea(root)).toHaveLength(1);
      expect(root.findAllByType(Modal)).toHaveLength(0);
      await press(byId(root, 'inline-word-option-Cousin'));
      await press(byId(root, 'inline-word-ask'));
      expect(proposeWord.mock.calls).toEqual(classicCalls);
      // As Classic's sheet: it stays, now showing the proposal waiting.
      expect(hosts(unplacedRow(root, 'Has'), 'inline-word-waiting')).toHaveLength(1);
    });

    it('a waiting proposal opens straight on it, as Classic', async () => {
      findFamilyLink.mockImplementation(async () => ({ id: 'l-acc', proposedRelationship: 'Sibling' }));
      const root = await mount();
      await press(byId(root, 'unplaced-place-x2'));
      const row = unplacedRow(root, 'Has');
      expect(textOf(hosts(row, 'inline-word-waiting')[0])).toContain('sibling');
    });

    it('Cancel and Android Back close it, as Classic\'s sheet closes', async () => {
      const root = await mount();
      await press(byId(root, 'unplaced-place-x2'));
      expect(anyArea(root)).toHaveLength(1);
      await press(byId(root, 'inline-word-cancel'));
      expect(anyArea(root)).toHaveLength(0);
      expect(lastModel.menu.wordTarget).toBeNull();

      await press(byId(root, 'unplaced-place-x2'));
      expect(anyArea(root)).toHaveLength(1);
      expect(pressBack()).toBe(true);
      await flush();
      expect(anyArea(root)).toHaveLength(0);
      expect(lastModel.menu.wordTarget).toBeNull();
      expect(pressBack()).toBe(false);
    });

    it('one at a time with the person actions', async () => {
      const root = await mount();
      await press(dotsIn(byWordRow(root, 'Nour')));
      await press(byId(root, 'unplaced-place-x2'));
      expect(anyArea(root)).toHaveLength(1);
      expect(hosts(unplacedRow(root, 'Has'), 'inline-change-word')).toHaveLength(1);
      await press(dotsIn(byWordRow(root, 'Nour')));
      expect(anyArea(root)).toHaveLength(1);
      expect(hosts(byWordRow(root, 'Nour'), 'person-actions')).toHaveLength(1);
      expect(lastModel.menu.wordTarget).toBeNull();
    });

    it('the latest tap wins: dots opened while the link is on its way keep the actions, and no word area shows', async () => {
      // Only the Place lookup waits; the menu's own lookup for Nour answers at once.
      let resolveLink;
      findFamilyLink.mockImplementation((userId) => (userId === 'u-acc'
        ? new Promise((r) => { resolveLink = r; })
        : Promise.resolve(userId === 'u-nour' ? NOUR_LINK : null)));
      const root = await mount();
      await press(byId(root, 'unplaced-place-x2'));
      expect(anyArea(root)).toHaveLength(0);
      await press(dotsIn(byWordRow(root, 'Nour')));
      expect(hosts(byWordRow(root, 'Nour'), 'person-actions')).toHaveLength(1);
      await act(async () => { resolveLink(ACC_LINK); });
      await flush();
      expect(anyArea(root)).toHaveLength(1);
      expect(hosts(byWordRow(root, 'Nour'), 'person-actions')).toHaveLength(1);
      expect(hosts(root, 'inline-change-word')).toHaveLength(0);
      expect(lastModel.menu.wordTarget).toBeNull();
      // Closing the actions afterwards does not bring the word area back.
      expect(pressBack()).toBe(true);
      await flush();
      expect(anyArea(root)).toHaveLength(0);
    });

    it('a tab switch closes it, and nothing is open back on Branch', async () => {
      const root = await mount();
      await press(byId(root, 'unplaced-place-x2'));
      await act(async () => { lastModel.tab.setActiveView('members'); });
      await flush();
      expect(lastModel.menu.wordTarget).toBeNull();
      await act(async () => { lastModel.tab.setActiveView('me'); });
      await flush();
      expect(anyArea(root)).toHaveLength(0);
    });

    it('the link not found: nothing opens and the line says so, as before', async () => {
      findFamilyLink.mockResolvedValue(null);
      const root = await mount();
      await press(byId(root, 'unplaced-place-x2'));
      expect(anyArea(root)).toHaveLength(0);
      expect(hosts(root, 'unplaced-link-missing')).toHaveLength(1);
    });
  });

  describe('the keyboard', () => {
    it('the Family scroll view moves its content above the keyboard (iOS), and keeps taps', async () => {
      const root = await mount();
      const scroll = root.findAllByType(ScrollView)[0];
      expect(scroll.props.automaticallyAdjustKeyboardInsets).toBe(true);
      expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
    });
  });
});
