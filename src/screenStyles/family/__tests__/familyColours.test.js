// 088 T022 (FR-024, SC-005): the colours of the New Family pages (Branch, Add a relative, Invite, Requests)
// for White and Dark, with two different cover colours, are the frame's own colour function's values
// (`screenStyleColours(look, cover)`), and Dark never shows a light card or field.
jest.setTimeout(60000);

let mockLook = 'white';
let mockCover = '#0066ad';

jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: mockLook, palette: require('../../../theme/palettes').palettes[mockLook] }),
}));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => mockCover }));
jest.mock('../../../theme/scriptFont', () => ({ useScriptFont: () => 'DancingScript' }));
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
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }), useFocusEffect: () => {} }));
jest.mock('../../../services/busyRegistry', () => ({ useBusyWhile: jest.fn() }));
jest.mock('../../../services/CoverColourService', () => ({ CoverColourService: { refresh: jest.fn() } }));
jest.mock('../../../components/Avatar', () => () => null);
jest.mock('../../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));
jest.mock('../../../hooks/useRequestsLists', () => ({ useRequestsLists: jest.fn() }));
jest.mock('../../../services/familyTreeCache', () => ({ readCachedFamilyPeople: jest.fn(async () => []) }));
jest.mock('../../../services/FamilyService', () => ({
  addRelative: jest.fn(), updateRelative: jest.fn(), getJoins: jest.fn(async () => []),
}));
jest.mock('../../../services/RequestsService', () => ({ sendFamily: jest.fn(), sendFriend: jest.fn(), createLink: jest.fn() }));

import React from 'react';
import { StyleSheet } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import NewBranch from '../NewBranch';
import NewAddRelativeScreen from '../NewAddRelativeScreen';
import NewInviteScreen from '../../../screens/NewInviteScreen';
import NewRequestsScreen from '../../../screens/NewRequestsScreen';
import { screenStyleColours } from '../../../theme/screenStyleColours';
import { palettes } from '../../../theme/palettes';
import { useAuth } from '../../../context/AuthContext';
import { useRequestsLists } from '../../../hooks/useRequestsLists';

global.IS_REACT_ACT_ENVIRONMENT = true;

const kid = (id, name) => ({ id, name, avatar: null, linkedUserId: null });
const ME = {
  id: 'me', name: 'Hamid Naser', birthYear: 1994, avatar: null, linkedUserId: 'u-me', isMe: true,
  spouse: { id: 'sp', name: 'Sarah Naser', gender: 'female', avatar: null, linkedUserId: 'u-sarah' },
  children: [kid('c1', 'Zain Naser'), kid('c2', 'Layla Naser')],
  linksDown: true,
};
const PARENTS = {
  id: 'dad', name: 'Mahmoud Awad', birthYear: 1960, avatar: null, linkedUserId: 'u-dad',
  spouse: { id: 'mum', name: 'Mona Awad', avatar: null, linkedUserId: null },
  children: [kid('sis', 'Rana Awad')],
  linksDown: false,
};
const BRANCH_MODEL = {
  tree: { branchData: { branches: [ME, PARENTS] }, standInOwner: null, birthYears: new Map() },
  people: { selectedId: null, starFor: () => null, onChainCardPress: jest.fn(), onMemberPress: jest.fn() },
  menu: { open: jest.fn() },
  everyone: { everyoneReload: 0 },
};
const REQ = { id: 'r1', type: 'request', kind: 'family', from: { userId: 'u1', name: 'Lina Haddad' }, theirWord: 'Parent' };
const LISTS = {
  items: [REQ], cards: [REQ], failed: false, load: jest.fn(),
  sent: [], sentFailed: false, loadSent: jest.fn(), sentNotice: null, setSentNotice: jest.fn(),
  declined: [], declinedFailed: false, loadDeclined: jest.fn(),
  busyId: null, failedId: null, wordRequiredId: null, agreeNotes: [],
  hub: { status: 'ready', pending: [], notNow: [], pendingCount: 0, refresh: jest.fn(), sayNotNow: jest.fn() },
  sentMemory: { status: 'ready', items: [], refresh: jest.fn() },
  suggestions: { status: 'ready', toAnswer: [], sent: [], refresh: jest.fn() },
  suggestionsToAnswer: [], suggestionsSent: [], suggestionBusy: null, suggestionNotes: {},
  counts: { forYou: 1, sent: 0, declined: 0 },
  answer: jest.fn(), answerSuggestion: jest.fn(), doWithdraw: jest.fn(), doSendAgain: jest.fn(),
  doAcceptLater: jest.fn(), doRemove: jest.fn(), blockProps: () => ({}), setItems: jest.fn(), setDeclined: jest.fn(),
};

const flat = (node) => StyleSheet.flatten(node.props.style) || {};
const hosts = (root, id) => root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const hostStyles = (root, id) => hosts(root, id).map(flat);
/** Every colour a tree draws as a fill: `backgroundColor` of any style, and the stops of a gradient. */
const fillsOf = (root) => {
  const out = [];
  root.findAll(() => true).forEach((n) => {
    const bg = n.props.style ? flat(n).backgroundColor : undefined;
    if (typeof bg === 'string') out.push(bg);
    if (typeof n.props.stopColor === 'string') out.push(n.props.stopColor);
  });
  return out;
};

// sRGB relative luminance (0 black .. 1 white).
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
// A "light" card or field is one a person reads as white or pale. White is 1.0 and the White look's card (white
// mixed with 10 to 21% of the accent) is above 0.6, while every Dark card, page, line, selected and pill fill
// stays low and the strong fill, the brightest, reaches about 0.33 for a yellow cover. 0.35 sits just above that
// and well below a light card.
const LIGHT = 0.35;

const COVERS = ['#0066ad', '#c0392b', '#ffff00'];

let trees = [];
const mount = (element) => {
  let t;
  act(() => { t = renderer.create(element); });
  trees.push(t);
  return t.root;
};

describe.each(['white', 'dark'])('New Family colours (%s)', (look) => {
  describe.each(COVERS)('cover %s', (cover) => {
    let colours;
    let palette;
    beforeEach(() => {
      mockLook = look;
      mockCover = cover;
      colours = screenStyleColours(look, cover);
      palette = palettes[look];
      useAuth.mockReturnValue({ accessToken: 'tok', user: { id: 'me', firstName: 'A', lastName: 'B' } });
      useRequestsLists.mockReturnValue(LISTS);
    });
    afterEach(() => { trees.splice(0).forEach((t) => act(() => t.unmount())); });

    const screens = () => ({
      relative: mount(<NewAddRelativeScreen navigation={{ goBack: jest.fn(), navigate: jest.fn() }} route={{ name: 'x', params: { people: [{ id: 'm', name: 'Mira', isMe: true }] } }} />),
      invite: mount(<NewInviteScreen navigation={{ push: jest.fn(), goBack: jest.fn(), popToTop: jest.fn() }} route={{ name: 'NewInvite', params: { kind: 'family' } }} />),
      requests: mount(<NewRequestsScreen navigation={{ navigate: jest.fn(), goBack: jest.fn() }} route={{ params: { returnTab: 'Family' } }} />),
    });

    it('the page background of Add a relative, Invite and Requests is the frame page colour', () => {
      const s = screens();
      expect(hostStyles(s.relative, 'new-relative-screen')[0].backgroundColor).toBe(colours.page);
      expect(hostStyles(s.invite, 'new-invite-screen')[0].backgroundColor).toBe(colours.page);
      expect(hostStyles(s.requests, 'new-requests-screen')[0].backgroundColor).toBe(colours.page);
    });

    it('household cards, rules, connecting lines, edges and pills (Branch) are the frame values', () => {
      const root = mount(<NewBranch model={BRANCH_MODEL} />);
      const cards = hostStyles(root, 'frame-card');
      expect(cards.length).toBeGreaterThan(1);
      // The first household is open (strong edge); the second closed (line).
      expect(cards[0].borderColor).toBe(colours.panel.strongEdge);
      expect(cards[1].borderColor).toBe(colours.panel.line);
      // Each card is a gradient of the frame's card colours (open: the open card colours).
      const stops = root.findAll((n) => n.props.stopColor).map((n) => n.props.stopColor);
      expect(stops.length).toBeGreaterThan(0);
      const allowed = [...colours.panel.card, ...colours.panel.openCard];
      stops.forEach((c) => expect(allowed).toContain(c));
      // Rules between rows.
      const rules = hostStyles(root, 'new-branch-rule');
      expect(rules.length).toBeGreaterThan(0);
      rules.forEach((r) => expect(r.backgroundColor).toBe(colours.panel.line));
      // Connecting lines and dots.
      ['new-branch-rail-below', 'new-branch-dot', 'new-branch-upright', 'new-branch-branch'].forEach((id) => {
        hostStyles(root, id).forEach((s) => expect(s.backgroundColor).toBe(colours.panel.connector));
      });
      // The closed household's "N people" pill.
      const pills = hostStyles(root, 'frame-pill');
      expect(pills.length).toBeGreaterThan(0);
      pills.forEach((p) => expect(p.backgroundColor).toBe(colours.panel.mutedPill));
    });

    it('a selected person row (Branch) is the frame selected fill with the strong edge', () => {
      const model = { ...BRANCH_MODEL, people: { ...BRANCH_MODEL.people, selectedId: 'c1' } };
      const root = mount(<NewBranch model={model} />);
      const rows = hosts(root, 'new-person-row').filter((r) => flat(r).backgroundColor === colours.panel.selected);
      expect(rows).toHaveLength(1);
      expect(flat(rows[0]).borderColor).toBe(colours.panel.strongEdge);
      expect(hosts(rows[0], 'new-person-name')[0].props.children).toBe('Zain Naser');
    });

    it('form fields on Add a relative and Invite are the theme input surface with the frame line', () => {
      const s = screens();
      // Every field box (34 high, 1px border) on every page: same fill and line.
      [s.relative, s.invite].forEach((root) => {
        const boxes = root.findAll((n) => typeof n.type === 'string' && flat(n).height === 34 && flat(n).borderWidth === 1);
        expect(boxes.length).toBeGreaterThan(1);
        boxes.forEach((box) => {
          expect(flat(box).backgroundColor).toBe(palette.surface);
          expect(flat(box).borderColor).toBe(colours.panel.line);
        });
      });
    });

    it('the Requests card and the strong buttons use the frame values', () => {
      const s = screens();
      expect(hostStyles(s.requests, 'frame-card').length).toBeGreaterThan(0);
      hostStyles(s.requests, 'frame-card').forEach((c) => expect([colours.panel.line, colours.panel.strongEdge]).toContain(c.borderColor));
      const wide = hosts(s.invite, 'new-invite-send-invitation');
      expect(wide).toHaveLength(1);
      expect(flat(wide[0]).backgroundColor).toBe(colours.panel.strong);
    });

    if (look === 'dark') {
      it('shows no light card or field anywhere', () => {
        const s = screens();
        const branch = mount(<NewBranch model={BRANCH_MODEL} />);
        const fills = [s.relative, s.invite, s.requests, branch].flatMap(fillsOf)
          .filter((c) => /^#[0-9a-f]{6}$/i.test(c))
          // Connecting lines and dots are the fixed connector colour on Dark: thin lines, not a card or field.
          .filter((c) => c !== colours.panel.connector)
          // 103 T002: Dark's accent is a light fill by design (the strong buttons), not a card or field.
          .filter((c) => c.toLowerCase() !== colours.panel.strong.toLowerCase());
        expect(fills.length).toBeGreaterThan(5);
        fills.forEach((c) => expect({ c, light: luminance(c) > LIGHT }).toEqual({ c, light: false }));
        expect(luminance(palette.surface)).toBeLessThanOrEqual(LIGHT);
      });
    }
  });
});
