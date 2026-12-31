/** 039 T024 -- the phone Requests screen, segment For you (FR-027). */
import React from 'react';
import { Text, Share } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../services/RequestsService', () => ({
  getWaiting: jest.fn(), respondFamily: jest.fn(), respondFriend: jest.fn(),
  getSent: jest.fn(), getDeclined: jest.fn(), withdraw: jest.fn(), withdrawInvitation: jest.fn(),
  acceptLater: jest.fn(), remove: jest.fn(), block: jest.fn(), sendAgain: jest.fn(),
}));
jest.mock('../../components/Avatar', () => () => null);
// 053 T010: the Hub's own memory-request questions -- its own describe block below covers it;
// everything else in this file keeps it empty and settled, same as before 053.
jest.mock('../../services/MemoryQuestionsService', () => ({
  getReceivedMemoryQuestions: jest.fn().mockResolvedValue([]),
  updateMemoryQuestion: jest.fn(),
  getSentMemoryQuestions: jest.fn().mockResolvedValue([]),
}));

jest.mock('../../hooks/useBoxSuggestions', () => ({ useBoxSuggestions: () => ({ status: 'ready', toAnswer: [], sent: [], refresh: () => {} }) }));
jest.mock('../../hooks/useFamilyTree', () => ({ clearFamilyTreeCache: jest.fn(() => Promise.resolve()) }));
import { clearFamilyTreeCache } from '../../hooks/useFamilyTree';
import RequestsScreen from '../RequestsScreen';
import { useAuth } from '../../context/AuthContext';
import {
  getWaiting, respondFamily, respondFriend, getSent, getDeclined, withdraw, withdrawInvitation, acceptLater, remove, block, sendAgain,
} from '../../services/RequestsService';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const byId = (root, id) => root.findByProps({ testID: id });
const flush = async () => { await act(async () => { await Promise.resolve(); }); };

const LINA = { id: 'r1', type: 'request', kind: 'family', from: { userId: 'u1', name: 'Lina Haddad' }, theirWord: 'Parent', preFilledWord: 'Child' };
const RAMI = { id: 'r3', type: 'request', kind: 'friend', from: { userId: 'u2', name: 'Rami Saleh' } };
const OTHER = { id: 'x1', type: 'counter', kind: 'family', from: { userId: 'u3', name: 'Karim' } };

let tree;
const mount = async (props = {}) => {
  act(() => { tree = renderer.create(<RequestsScreen navigation={{ goBack: jest.fn() }} {...props} />); });
  await flush();
  return tree.root;
};

beforeEach(() => {
  jest.clearAllMocks();
  useAuth.mockReturnValue({ accessToken: 'tok', user: { firstName: 'Lina', lastName: 'Haddad' } });
  getWaiting.mockResolvedValue([LINA, RAMI, OTHER]);
  respondFamily.mockResolvedValue({ status: 'connected' });
  respondFriend.mockResolvedValue({ status: 'connected' });
  getSent.mockResolvedValue([]);
  getDeclined.mockResolvedValue([]);
  withdraw.mockResolvedValue(null);
  withdrawInvitation.mockResolvedValue(null);
  acceptLater.mockResolvedValue(null);
  remove.mockResolvedValue(null);
  block.mockResolvedValue(undefined);
});
afterEach(() => { act(() => tree.unmount()); });

it('shows the three segments, For you first with its count', async () => {
  const root = await mount();
  const t = texts(root);
  expect(t).toContain('Requests');
  expect(t).toContain('For you (2)');
  expect(t).toContain('Sent (0)');
  expect(t).toContain('Declined (0)');
});

it('lists every waiting request with a card; other item types are not carded yet', async () => {
  const root = await mount();
  expect(getWaiting).toHaveBeenCalledWith('tok');
  expect(byId(root, 'request-confirm-r1')).toBeTruthy();
  expect(byId(root, 'request-confirm-r3')).toBeTruthy();
  expect(root.findAllByProps({ testID: 'request-confirm-x1' })).toHaveLength(0);
});

it('Confirm answers and the card leaves at once', async () => {
  const root = await mount();
  await act(async () => { byId(root, 'request-confirm-r1').props.onPress(); });
  expect(respondFamily).toHaveBeenCalledWith('r1', { accept: true, relationship: 'Child' }, 'tok');
  expect(root.findAllByProps({ testID: 'request-confirm-r1' })).toHaveLength(0);
  expect(texts(root)).toContain('For you (1)');
});

it('Decline on a friend request answers accept:false', async () => {
  const root = await mount();
  await act(async () => { byId(root, 'request-decline-r3').props.onPress(); });
  expect(respondFriend).toHaveBeenCalledWith('r3', { accept: false }, 'tok');
});

it('an answer the server did not take keeps the card', async () => {
  respondFriend.mockRejectedValue(Object.assign(new Error('x'), { status: 500 }));
  const root = await mount();
  await act(async () => { byId(root, 'request-confirm-r3').props.onPress(); });
  expect(byId(root, 'request-confirm-r3')).toBeTruthy();
  expect(texts(root).some((s) => /try again/.test(s))).toBe(true);
});

it('says so when nothing waits', async () => {
  getWaiting.mockResolvedValue([]);
  const root = await mount();
  expect(texts(root)).toContain('Nothing is waiting for you.');
});

it('fails closed: an unreadable list says so, never shows an empty list', async () => {
  getWaiting.mockRejectedValue(new Error('503'));
  const root = await mount();
  const t = texts(root);
  expect(t).toContain("Couldn't load your requests \u2014 try again");
  expect(t).not.toContain('Nothing is waiting for you.');
});

const SENT = [
  { id: 's1', type: 'id', kind: 'friend', sentTo: 'USR-4F2K9A', createdAt: '2026-12-03T12:00:00Z' },
  { id: 's2', type: 'invitation', kind: 'family', word: 'Cousin', createdAt: '2026-12-03T12:00:00Z', expiresAt: '2026-12-12T12:00:00Z' },
  { id: 's3', type: 'request', kind: 'family', word: 'Aunt', createdAt: '2026-11-20T12:00:00Z', expiresAt: '2026-12-01T12:00:00Z', expired: true },
  { id: 's4', type: 'request', kind: 'friend', createdAt: '2026-12-05T12:00:00Z' },
];
const NADIA = { id: 'd1', kind: 'friend', from: { userId: 'u9', name: 'Nadia Khoury' }, declinedAt: '2026-11-28T12:00:00Z' };
const LINA_D = { id: 'd2', kind: 'family', from: { userId: 'u1', name: 'Lina Haddad' }, theirWord: 'Parent', preFilledWord: 'Child', declinedAt: '2026-11-28T12:00:00Z' };
const openTab = (root, key) => act(() => byId(root, `requests-tab-${key}`).props.onPress());

describe('Sent', () => {
  it('shows ID, Invitation and Request with word and dates, and never a name or address', async () => {
    getSent.mockResolvedValue(SENT);
    const root = await mount();
    expect(texts(root)).toContain('Sent (4)');
    openTab(root, 'sent');
    const t = texts(root);
    expect(getSent).toHaveBeenCalledWith('tok');
    expect(t).toContain('USR-4F2K9A');
    expect(t.filter((s) => s === 'Invitation')).toHaveLength(1);
    expect(t.filter((s) => s === 'Request')).toHaveLength(2);
    expect(t).toContain('Family \u00B7 cousin \u00B7 sent Dec 3 \u00B7 expires Dec 12');
    expect(t).toContain('Family \u00B7 aunt \u00B7 sent Nov 20 \u00B7 expired');
    expect(t).toContain('Friend \u00B7 sent Dec 3 \u00B7 waiting');
    expect(t.join(' ')).not.toMatch(/@/);
  });
  it('Withdraw on an invitation deletes the invitation; on the others it withdraws the request; the row leaves', async () => {
    getSent.mockResolvedValue(SENT);
    const root = await mount();
    openTab(root, 'sent');
    await act(async () => { byId(root, 'sent-withdraw-s2').props.onPress(); });
    expect(withdrawInvitation).toHaveBeenCalledWith('s2', 'tok');
    expect(root.findAllByProps({ testID: 'sent-withdraw-s2' })).toHaveLength(0);
    await act(async () => { byId(root, 'sent-withdraw-s1').props.onPress(); });
    expect(withdraw).toHaveBeenCalledWith('s1', 'tok');
    expect(texts(root)).toContain('Sent (2)');
  });
  it('a withdraw the server did not take keeps the row and says so', async () => {
    getSent.mockResolvedValue(SENT);
    withdraw.mockRejectedValue(Object.assign(new Error('x'), { status: 500 }));
    const root = await mount();
    openTab(root, 'sent');
    await act(async () => { byId(root, 'sent-withdraw-s1').props.onPress(); });
    expect(byId(root, 'sent-withdraw-s1')).toBeTruthy();
    expect(texts(root).some((s) => /try again/.test(s))).toBe(true);
  });
  it('says so when nothing was sent', async () => {
    const root = await mount();
    openTab(root, 'sent');
    expect(texts(root)).toContain('Nothing sent yet.');
  });
  it('fails closed: an unreadable list shows try again, never "Nothing sent yet"', async () => {
    getSent.mockRejectedValue(new Error('503'));
    const root = await mount();
    openTab(root, 'sent');
    const t = texts(root);
    expect(t).toContain("Couldn't load your requests \u2014 try again");
    expect(t).not.toContain('Nothing sent yet.');
    expect(texts(root)).toContain('Sent');
    getSent.mockResolvedValue(SENT);
    await act(async () => { byId(root, 'requests-retry').props.onPress(); });
    expect(texts(root)).toContain('USR-4F2K9A');
  });
});

describe('Declined', () => {
  it('lists each with Accept and Remove and carries the 37-day line', async () => {
    getDeclined.mockResolvedValue([NADIA, LINA_D]);
    const root = await mount();
    openTab(root, 'declined');
    const t = texts(root);
    expect(getDeclined).toHaveBeenCalledWith('tok');
    expect(t).toContain('Nadia Khoury');
    expect(t).toContain('Friend \u00B7 declined Nov 28');
    expect(t).toContain('A request sent to your email address leaves this list 37 days after it was sent.');
    expect(t).toContain('Accept');
    expect(t).toContain('Remove');
    expect(byId(root, 'request-word-d2')).toBeTruthy();
  });
  it('the 37-day line shows even when the list is empty, and not instead of the empty text', async () => {
    const root = await mount();
    openTab(root, 'declined');
    expect(texts(root)).toContain('Nothing declined.');
    expect(texts(root)).toContain('A request sent to your email address leaves this list 37 days after it was sent.');
  });
  it('Accept on a friend calls accept-later with no body and the card leaves', async () => {
    getDeclined.mockResolvedValue([NADIA]);
    const root = await mount();
    openTab(root, 'declined');
    await act(async () => { byId(root, 'request-confirm-d1').props.onPress(); });
    expect(acceptLater).toHaveBeenCalledWith('d1', {}, 'tok');
    expect(root.findAllByProps({ testID: 'request-confirm-d1' })).toHaveLength(0);
  });
  it('Accept on a family request sends the picked word, pre-filled from preFilledWord', async () => {
    getDeclined.mockResolvedValue([LINA_D]);
    const root = await mount();
    openTab(root, 'declined');
    await act(async () => { byId(root, 'request-confirm-d2').props.onPress(); });
    expect(acceptLater).toHaveBeenCalledWith('d2', { relationship: 'Child' }, 'tok');
  });
  it('Remove calls remove and the card leaves', async () => {
    getDeclined.mockResolvedValue([NADIA]);
    const root = await mount();
    openTab(root, 'declined');
    await act(async () => { byId(root, 'request-decline-d1').props.onPress(); });
    expect(remove).toHaveBeenCalledWith('d1', 'tok');
    expect(root.findAllByProps({ testID: 'request-decline-d1' })).toHaveLength(0);
    expect(texts(root)).toContain('Nothing declined.');
  });
  it('a 404 on Accept (it expired) drops the card', async () => {
    getDeclined.mockResolvedValue([NADIA]);
    acceptLater.mockRejectedValue(Object.assign(new Error('x'), { status: 404 }));
    const root = await mount();
    openTab(root, 'declined');
    getDeclined.mockResolvedValue([]); // the refresh after the 404 no longer lists it
    await act(async () => { byId(root, 'request-confirm-d1').props.onPress(); });
    expect(root.findAllByProps({ testID: 'request-confirm-d1' })).toHaveLength(0);
    expect(getDeclined).toHaveBeenCalledTimes(2);
  });
  it('another failure keeps the card and says so', async () => {
    getDeclined.mockResolvedValue([NADIA]);
    remove.mockRejectedValue(Object.assign(new Error('x'), { status: 500 }));
    const root = await mount();
    openTab(root, 'declined');
    await act(async () => { byId(root, 'request-decline-d1').props.onPress(); });
    expect(byId(root, 'request-decline-d1')).toBeTruthy();
    expect(texts(root).some((s) => /try again/.test(s))).toBe(true);
  });
  it('fails closed: an unreadable list shows try again, never "Nothing declined."', async () => {
    getDeclined.mockRejectedValue(new Error('503'));
    const root = await mount();
    openTab(root, 'declined');
    const t = texts(root);
    expect(t).toContain("Couldn't load your requests \u2014 try again");
    expect(t).not.toContain('Nothing declined.');
  });
});

it('the back button goes back', async () => {
  const goBack = jest.fn();
  const root = await mount({ navigation: { goBack } });
  act(() => byId(root, 'requests-back').props.onPress());
  expect(goBack).toHaveBeenCalled();
});

describe('Block (T034, FR-022/023b/023c)', () => {
  const openConfirm = async (root, id) => {
    act(() => byId(root, `request-more-${id}`).props.onPress());
    act(() => byId(root, 'block-sheet-block').props.onPress());
    await flush();
  };

  it("Block is in the card's ⋯, not a button on the card", async () => {
    const root = await mount();
    expect(root.findAllByProps({ testID: 'request-more-r1' }).length).toBeGreaterThan(0);
    expect(texts(root)).not.toContain('Block');
  });

  it('blocking a waiting card blocks that person and the card leaves', async () => {
    const root = await mount();
    await openConfirm(root, 'r1');
    expect(texts(root).join(' ')).toMatch(/Block Lina Haddad\?/);
    expect(texts(root)).not.toContain('Did you send them an invitation? Withdraw it in Sent by you.');
    expect(block).not.toHaveBeenCalled();
    await act(async () => { byId(root, 'block-sheet-confirm').props.onPress(); await Promise.resolve(); });
    await flush();
    expect(block).toHaveBeenCalledWith('u1', 'tok');
    expect(root.findAllByProps({ testID: 'request-card-r1' })).toHaveLength(0);
    expect(root.findAllByProps({ testID: 'request-card-r3' }).length).toBeGreaterThan(0);
    expect(respondFamily).not.toHaveBeenCalled();
  });

  it('an unopened, unexpired invitation adds the reminder to the confirmation', async () => {
    getSent.mockResolvedValue([{ id: 'i1', type: 'invitation', expired: false, notForThem: false }]);
    const root = await mount();
    await openConfirm(root, 'r1');
    expect(texts(root)).toContain('Did you send them an invitation? Withdraw it in Sent by you.');
  });

  it('an expired or opened-by-someone-else invitation adds none', async () => {
    getSent.mockResolvedValue([
      { id: 'i1', type: 'invitation', expired: true }, { id: 'i2', type: 'invitation', notForThem: true },
    ]);
    const root = await mount();
    await openConfirm(root, 'r1');
    expect(texts(root)).not.toContain('Did you send them an invitation? Withdraw it in Sent by you.');
  });

  it('048 T027: a successful block clears the saved family tree; a failed one does not', async () => {
    const root = await mount();
    await openConfirm(root, 'r1');
    clearFamilyTreeCache.mockClear();
    block.mockRejectedValueOnce(Object.assign(new Error('x'), { status: 503 }));
    await act(async () => { byId(root, 'block-sheet-confirm').props.onPress(); await Promise.resolve(); });
    await flush();
    expect(clearFamilyTreeCache).not.toHaveBeenCalled();
    await act(async () => { byId(root, 'block-sheet-confirm').props.onPress(); await Promise.resolve(); });
    await flush();
    expect(clearFamilyTreeCache).toHaveBeenCalledTimes(1);
  });

  it('a block that fails keeps the card and says so', async () => {
    block.mockRejectedValue(Object.assign(new Error('x'), { status: 503 }));
    const root = await mount();
    await openConfirm(root, 'r1');
    await act(async () => { byId(root, 'block-sheet-confirm').props.onPress(); await Promise.resolve(); });
    await flush();
    expect(root.findAllByProps({ testID: 'request-card-r1' }).length).toBeGreaterThan(0);
    expect(texts(root).join(' ')).toMatch(/Couldn't block/);
  });

  it('a declined card can be blocked too, and leaves the Declined list', async () => {
    getDeclined.mockResolvedValue([NADIA]);
    const root = await mount();
    openTab(root, 'declined');
    await flush();
    await openConfirm(root, 'd1');
    await act(async () => { byId(root, 'block-sheet-confirm').props.onPress(); await Promise.resolve(); });
    await flush();
    expect(block).toHaveBeenCalledWith('u9', 'tok');
    expect(texts(root)).toContain('Nothing declined.');
  });
});

describe('Send again (T053, FR-006b)', () => {
  let shareSpy;
  beforeEach(() => { shareSpy = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' }); });
  afterEach(() => shareSpy.mockRestore());

  it('only an invitation offers Send again', async () => {
    getSent.mockResolvedValue(SENT);
    const root = await mount();
    openTab(root, 'sent');
    expect(root.findAllByProps({ testID: 'sent-send-again-s2' }).length).toBeGreaterThan(0);
    for (const id of ['s1', 's3', 's4']) expect(root.findAllByProps({ testID: `sent-send-again-${id}` })).toHaveLength(0);
    expect(texts(root)).toContain('Send again');
  });
  it('Send again opens the share list with the new link, and the entry stays (one entry)', async () => {
    getSent.mockResolvedValue(SENT);
    sendAgain.mockResolvedValue({ code: 'AAA-BBB-CCC', url: 'https://x/invite/AAA-BBB-CCC', expiresAt: 'e' });
    const root = await mount();
    openTab(root, 'sent');
    await act(async () => { byId(root, 'sent-send-again-s2').props.onPress(); });
    await flush();
    expect(sendAgain).toHaveBeenCalledWith('s2', 'tok');
    expect(shareSpy).toHaveBeenCalledWith({ message: 'Lina Haddad invited you to FootPrint. Join here: https://x/invite/AAA-BBB-CCC' });
    expect(texts(root)).toContain('Sent (4)');
  });
  it('a Send again the server did not take shares nothing and says so', async () => {
    getSent.mockResolvedValue(SENT);
    sendAgain.mockRejectedValue(Object.assign(new Error('x'), { status: 500 }));
    const root = await mount();
    openTab(root, 'sent');
    await act(async () => { byId(root, 'sent-send-again-s2').props.onPress(); });
    await flush();
    expect(shareSpy).not.toHaveBeenCalled();
    expect(texts(root).some((s) => /try again/.test(s))).toBe(true);
  });
  it('a Send again that answers 404 (already opened or answered) drops the row', async () => {
    getSent.mockResolvedValue(SENT);
    sendAgain.mockRejectedValue(Object.assign(new Error('x'), { status: 404 }));
    const root = await mount();
    openTab(root, 'sent');
    getSent.mockResolvedValue(SENT.filter((n) => n.id !== 's2')); // the reload after the 404 no longer has it
    await act(async () => { byId(root, 'sent-send-again-s2').props.onPress(); });
    await flush();
    expect(shareSpy).not.toHaveBeenCalled();
    expect(root.findAllByProps({ testID: 'sent-send-again-s2' })).toHaveLength(0);
    expect(texts(root)).toContain("That invitation was already opened, so it can't be sent again.");
    openTab(root, 'declined');
    openTab(root, 'sent');
    expect(texts(root)).not.toContain("That invitation was already opened, so it can't be sent again.");
  });
  it("\"This didn't reach the right person\" shows only when notForThem is true, and Send again and Withdraw remain", async () => {
    getSent.mockResolvedValue([
      { id: 'n1', type: 'invitation', kind: 'family', createdAt: '2026-12-03T12:00:00Z', expiresAt: '2026-12-10T12:00:00Z', notForThem: true },
      { id: 'n2', type: 'invitation', kind: 'family', createdAt: '2026-12-03T12:00:00Z', expiresAt: '2026-12-10T12:00:00Z', notForThem: false },
    ]);
    const root = await mount();
    openTab(root, 'sent');
    expect(texts(root).filter((s) => s === "This didn't reach the right person")).toHaveLength(1);
    expect(root.findAllByProps({ testID: 'sent-send-again-n1' }).length).toBeGreaterThan(0);
    expect(root.findAllByProps({ testID: 'sent-withdraw-n1' }).length).toBeGreaterThan(0);
  });
});
