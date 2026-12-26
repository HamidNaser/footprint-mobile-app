// 088 final review: the own-word fields stay above the keyboard on iOS. The host scroll views
// (Requests here; Family in NewFamilyFinalReview.test.js) move their content above the keyboard
// with `automaticallyAdjustKeyboardInsets`, so the inline parts nest no KeyboardAvoidingView of
// their own. The full pages keep their KeyboardAvoidingView and their scroll view adjusts too.
// The person row lets a name wrap, as Classic's rows do (078): it is never cut off.
import React from 'react';
import { KeyboardAvoidingView, ScrollView, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: 'white', palette: require('../../../theme/palettes').palettes.white }),
}));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => '#0066ad' }));
jest.mock('../../../services/busyRegistry', () => ({ useBusyWhile: jest.fn() }));
jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }), useFocusEffect: jest.fn() }));
jest.mock('../../../services/CoverColourService', () => ({ CoverColourService: { refresh: jest.fn() } }));
jest.mock('../../../components/Avatar', () => () => null);
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../../hooks/useRequestsLists', () => ({ useRequestsLists: jest.fn() }));
jest.mock('../../../services/RequestsService', () => ({
  sendFamily: jest.fn(), sendFriend: jest.fn(), createLink: jest.fn(), proposeWord: jest.fn(), withdrawProposal: jest.fn(), block: jest.fn(),
}));
jest.mock('../../../services/familyTreeCache', () => ({ readCachedFamilyPeople: jest.fn(async () => []) }));
jest.mock('../../../services/FamilyService', () => ({ addRelative: jest.fn(), updateRelative: jest.fn(), getJoins: jest.fn() }));

const { useAuth } = require('../../../context/AuthContext');
const { useRequestsLists } = require('../../../hooks/useRequestsLists');
const NewRequestsScreen = require('../../../screens/NewRequestsScreen').default;
const NewInviteScreen = require('../../../screens/NewInviteScreen').default;
const NewAddRelativeScreen = require('../../../screenStyles/family/NewAddRelativeScreen').default;
const { NewInlineChangeWord } = require('../NewInlineChangeWord');
const { NewInlineBlock } = require('../NewInlineBlock');
const { NewInlineRemove } = require('../NewInlineRemove');
const { NewPersonActions } = require('../NewPersonActions');
const { InlineArea } = require('../inlineKit');
const { NewPersonRow } = require('../NewPersonRow');

global.IS_REACT_ACT_ENVIRONMENT = true;

const REQ = { id: 'r1', type: 'request', kind: 'family', from: { userId: 'u1', name: 'Lina Haddad' }, theirWord: 'Parent' };
const lists = () => ({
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
});

let trees = [];
const render = (element) => {
  let t;
  act(() => { t = renderer.create(element); });
  trees.push(t);
  return t.root;
};
const nav = () => ({ navigate: jest.fn(), goBack: jest.fn(), push: jest.fn(), popToTop: jest.fn() });

beforeEach(() => {
  useAuth.mockReturnValue({ accessToken: 'tok', user: { id: 'me', firstName: 'A', lastName: 'B' } });
  useRequestsLists.mockReturnValue(lists());
});
afterEach(() => { act(() => trees.forEach((t) => t.unmount())); trees = []; });

describe('the keyboard and the inline own-word fields', () => {
  it('the Requests scroll view adjusts for the keyboard', () => {
    const root = render(<NewRequestsScreen navigation={nav()} route={{ params: { returnTab: 'Family' } }} />);
    const scroll = root.findAllByType(ScrollView)[0];
    expect(scroll.props.automaticallyAdjustKeyboardInsets).toBe(true);
  });

  it.each([
    ['NewInviteScreen', () => <NewInviteScreen navigation={nav()} route={{ name: 'NewInvite', params: { kind: 'family' } }} />],
    ['NewAddRelativeScreen', () => <NewAddRelativeScreen navigation={nav()} route={{ name: 'x', params: { people: [] } }} />],
  ])('%s keeps its KeyboardAvoidingView, and its scroll view adjusts too', (_n, make) => {
    const root = render(make());
    expect(root.findAllByType(KeyboardAvoidingView)).toHaveLength(1);
    expect(root.findAllByType(ScrollView)[0].props.automaticallyAdjustKeyboardInsets).toBe(true);
  });

  const TARGET = { linkId: 'l1', name: 'Sarah Naser', userId: 'u-s' };
  const PERSON = { id: 'p', name: 'Sarah Naser', linkId: 'l1', userId: 'u-s' };
  it.each([
    // InlineArea is the shared piece every inline area (Requests' block area included) is drawn in.
    ['InlineArea', 'a', () => <InlineArea testID="a"><Text>x</Text></InlineArea>],
    ['NewInlineChangeWord', 'inline-change-word', () => <NewInlineChangeWord target={TARGET} onClose={jest.fn()} />],
    ['NewInlineBlock', 'inline-block', () => <NewInlineBlock person={PERSON} onClose={jest.fn()} />],
    ['NewInlineRemove', 'inline-remove', () => <NewInlineRemove kind="family" target={TARGET} onRemove={jest.fn()} onClose={jest.fn()} />],
    ['NewPersonActions', 'person-actions', () => <NewPersonActions person={PERSON} kind="family" rows={[]} view="list" onView={jest.fn()} handlers={{}} onClose={jest.fn()} />],
  ])('%s nests no KeyboardAvoidingView', (_n, id, make) => {
    const root = render(make());
    expect(root.findAll((n) => typeof n.type === 'string' && n.props.testID === id)).toHaveLength(1);
    expect(root.findAllByType(KeyboardAvoidingView)).toHaveLength(0);
  });
});

describe('the person row name', () => {
  it('wraps: no numberOfLines on the name, so it is never cut off', () => {
    const root = render(<NewPersonRow name="Abdulrahman Mohammed Al-Khalili Naser" onPress={jest.fn()} />);
    const name = root.find((n) => typeof n.type === 'string' && n.props.testID === 'new-person-name');
    expect(name.props.numberOfLines).toBeUndefined();
  });
});
