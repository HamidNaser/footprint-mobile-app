/**
 * 037 T025 -- the phone's Suggestions view: the cards, Not now, No, Maybe later, the empty
 * invitation and failing closed (FR-011, FR-012, FR-016 -- FR-018, FR-027 -- FR-029).
 *
 * The service is mocked; the wording is the real `suggestionsWording.js`, so every line asserted
 * here is the one its sweep checks.
 */

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../../../services/SuggestionsService', () => ({
  getSuggestions: jest.fn(),
  later: jest.fn(),
  dismiss: jest.fn(),
  accept: jest.fn(),
}));

jest.mock('../../../services/RequestsService', () => ({
  getSummary: jest.fn(),
  getWaiting: jest.fn(),
  respondFamily: jest.fn(),
  respondFriend: jest.fn(),
  dismissNote: jest.fn(),
}));
// 053 T010: WaitingForYou (rendered inside this view) also reads the Hub's own memory-request
// questions -- not this test's concern, kept empty and settled.
jest.mock('../../../services/MemoryQuestionsService', () => ({
  getReceivedMemoryQuestions: jest.fn().mockResolvedValue([]),
  updateMemoryQuestion: jest.fn(),
}));
jest.mock('../../Avatar', () => () => null);

import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import SuggestionsView from '../SuggestionsView';
import SuggestionCard from '../SuggestionCard';
import { getSuggestions, later, dismiss, accept } from '../../../services/SuggestionsService';
import { getSummary, respondFamily, dismissNote } from '../../../services/RequestsService';
import { getReceivedMemoryQuestions } from '../../../services/MemoryQuestionsService';
import {
  MAYBE_LATER_TEXT,
  MAYBE_LATER_INTRO_TEXT,
  MAYBE_LATER_EMPTY_TEXT,
  SUGGESTIONS_INTRO_TEXT,
  SUGGESTIONS_EMPTY_TEXT,
  SUGGESTIONS_EMPTY_INVITE_TEXT,
  SUGGESTIONS_ERROR_TEXT,
  SUGGESTION_ANSWER_FAILED_TEXT,
  SUGGESTIONS_RETRY_TEXT,
  SUGGESTION_YES_TEXT,
  SUGGESTION_NOT_NOW_TEXT,
  SUGGESTION_NO_TEXT,
  SUGGESTIONS_TAB_TEXT,
} from '../suggestionsWording';

global.IS_REACT_ACT_ENVIRONMENT = true;

/** The card is memo()'d; the renderer's nodes carry the inner component. */
const CARD_TYPE = SuggestionCard.type ?? SuggestionCard;

const YUSUF = {
  userId: 'u-yusuf',
  displayName: 'Yusuf Haddad',
  avatarUrl: null,
  kind: 'family',
  relationship: 'sibling',
  via: 'Karim',
  reasons: [
    { clue: 'familyReasoning', text: null },
    { clue: 'familyName', text: 'Same family name' },
  ],
};
const OMAR = {
  userId: 'u-omar',
  displayName: 'Omar Haddad',
  avatarUrl: null,
  kind: 'family',
  relationship: null,
  via: null,
  reasons: [
    { clue: 'familyName', text: 'Same family name' },
    { clue: 'familyOrigin', text: 'Your families may come from the same place' },
  ],
};
const RAMI = {
  userId: 'u-rami',
  displayName: 'Rami Saleh',
  avatarUrl: null,
  kind: 'friend',
  relationship: null,
  via: null,
  reasons: [
    { clue: 'school', text: 'Sacred Heart School at the same time (2004–2008)' },
    { clue: 'sharedConnections', text: '3 friends in common' },
    { clue: 'work', text: 'Worked at the same place' },
    { clue: 'club', text: 'Same club' },
  ],
};

const lists = { main: [], later: [] };

const settle = async (times = 6) => {
  for (let i = 0; i < times; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await act(async () => {});
  }
};

let trees = [];
async function mount(props = {}) {
  let tree;
  await act(async () => {
    tree = renderer.create(<SuggestionsView accessToken="token-1" {...props} />);
  });
  await settle();
  trees.push(tree);
  return tree;
}

function textOf(node) {
  const children = Array.isArray(node.props.children) ? node.props.children.flat(3) : [node.props.children];
  return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
}
const texts = (root) => root.findAllByType(Text).map(textOf);
const shows = (tree, text) => texts(tree.root).includes(text);
const names = (tree) => tree.root.findAllByType(CARD_TYPE).map((c) => c.props.suggestion.displayName);
const cardFor = (tree, name) => tree.root.findAllByType(CARD_TYPE)
  .find((c) => c.props.suggestion.displayName === name);

function pressableIn(root, label) {
  const found = root.findAll((n) => n.type === TouchableOpacity
    && typeof n.props.onPress === 'function'
    && n.findAllByType(Text).some((t) => textOf(t) === label));
  if (!found.length) throw new Error(`No pressable "${label}". Showing: ${JSON.stringify(texts(root))}`);
  return found[0];
}
const buttonLabels = (card) => card.findAll((n) => n.type === TouchableOpacity)
  .map((b) => b.findAllByType(Text).map(textOf).join(''));

const press = async (node) => {
  await act(async () => { node.props.onPress(); });
  await settle();
};

beforeEach(() => {
  jest.clearAllMocks();
  lists.main = [YUSUF, OMAR, RAMI];
  lists.later = [];
  getSummary.mockResolvedValue({ waitingCount: 0, newest: [], confirmedNotes: [] });
  getSuggestions.mockImplementation(async (list) => ({ off: false, suggestions: [...lists[list === 'later' ? 'later' : 'main']] }));
  later.mockImplementation(async (id) => {
    const moved = lists.main.find((s) => s.userId === id);
    lists.main = lists.main.filter((s) => s.userId !== id);
    if (moved) lists.later = [moved, ...lists.later];
    return { off: false };
  });
  dismiss.mockImplementation(async (id) => {
    lists.main = lists.main.filter((s) => s.userId !== id);
    lists.later = lists.later.filter((s) => s.userId !== id);
    return { off: false };
  });
});

afterEach(() => {
  trees.forEach((t) => act(() => t.unmount()));
  trees = [];
});

describe('the main list', () => {
  it('asks for the main list once, when opened, with the caller\'s token (FR-028: pull-only)', async () => {
    await mount();
    expect(getSuggestions).toHaveBeenCalledTimes(1);
    expect(getSuggestions).toHaveBeenCalledWith('main', 'token-1');
  });

  it('shows the Suggestions | Maybe later switch and the intro line above the cards', async () => {
    const tree = await mount();
    expect(shows(tree, SUGGESTIONS_TAB_TEXT)).toBe(true);
    expect(shows(tree, MAYBE_LATER_TEXT)).toBe(true);
    expect(shows(tree, SUGGESTIONS_INTRO_TEXT)).toBe(true);
    expect(names(tree)).toEqual(['Yusuf Haddad', 'Omar Haddad', 'Rami Saleh']);
  });

  it('each card says who they may be, always as a possibility (FR-011, FR-012)', async () => {
    const tree = await mount();
    const yusuf = texts(cardFor(tree, 'Yusuf Haddad'));
    expect(yusuf).toContain('Family · may be your sibling');
    expect(texts(cardFor(tree, 'Omar Haddad'))).toContain('May be family');
    expect(texts(cardFor(tree, 'Rami Saleh'))).toContain('May be a friend');
  });

  it('builds the family-reasoning reason from relationship and via, and shows the server\'s text for the rest', async () => {
    const tree = await mount();
    const yusuf = texts(cardFor(tree, 'Yusuf Haddad'));
    expect(yusuf).toContain("Karim's child, and Karim is your parent");
    expect(yusuf).toContain('Same family name');
  });

  it('shows at most three reasons, strongest (first) first (FR-011)', async () => {
    const tree = await mount();
    const rami = texts(cardFor(tree, 'Rami Saleh'));
    expect(rami).toContain('Sacred Heart School at the same time (2004–2008)');
    expect(rami).toContain('3 friends in common');
    expect(rami).toContain('Worked at the same place');
    expect(rami).not.toContain('Same club');
  });

  it('offers Yes, Not now and No on every card (FR-016)', async () => {
    const tree = await mount();
    tree.root.findAllByType(CARD_TYPE).forEach((card) => {
      expect(buttonLabels(card)).toEqual([SUGGESTION_YES_TEXT, SUGGESTION_NOT_NOW_TEXT, SUGGESTION_NO_TEXT]);
    });
  });
});

describe('Not now (FR-018, US1 scenario 3)', () => {
  it('moves the card off the main list and into Maybe later, where it offers Yes and No', async () => {
    const tree = await mount();
    await press(pressableIn(cardFor(tree, 'Omar Haddad'), SUGGESTION_NOT_NOW_TEXT));

    expect(later).toHaveBeenCalledWith('u-omar', 'token-1');
    expect(names(tree)).toEqual(['Yusuf Haddad', 'Rami Saleh']);

    await press(pressableIn(tree.root, MAYBE_LATER_TEXT));
    expect(getSuggestions).toHaveBeenLastCalledWith('later', 'token-1');
    expect(shows(tree, MAYBE_LATER_INTRO_TEXT)).toBe(true);
    expect(names(tree)).toEqual(['Omar Haddad']);
    expect(buttonLabels(cardFor(tree, 'Omar Haddad'))).toEqual([SUGGESTION_YES_TEXT, SUGGESTION_NO_TEXT]);
  });

  it('a card that could not be moved comes back, with an error (never silently lost)', async () => {
    later.mockRejectedValueOnce(Object.assign(new Error('boom'), { status: 500 }));
    const tree = await mount();
    await press(pressableIn(cardFor(tree, 'Omar Haddad'), SUGGESTION_NOT_NOW_TEXT));

    expect(names(tree)).toEqual(['Yusuf Haddad', 'Omar Haddad', 'Rami Saleh']);
    expect(shows(tree, SUGGESTION_ANSWER_FAILED_TEXT)).toBe(true);
  });
});

describe('No (FR-017, US1 scenario 4)', () => {
  it('takes one tap and removes the card from the main list', async () => {
    const tree = await mount();
    await press(pressableIn(cardFor(tree, 'Yusuf Haddad'), SUGGESTION_NO_TEXT));
    expect(dismiss).toHaveBeenCalledWith('u-yusuf', 'token-1');
    expect(names(tree)).toEqual(['Omar Haddad', 'Rami Saleh']);
  });

  it('removes a card from Maybe later too', async () => {
    lists.later = [OMAR];
    lists.main = [YUSUF];
    const tree = await mount();
    await press(pressableIn(tree.root, MAYBE_LATER_TEXT));
    await press(pressableIn(cardFor(tree, 'Omar Haddad'), SUGGESTION_NO_TEXT));
    expect(dismiss).toHaveBeenCalledWith('u-omar', 'token-1');
    expect(names(tree)).toEqual([]);
    expect(shows(tree, MAYBE_LATER_EMPTY_TEXT)).toBe(true);
  });

  it('a card that could not be removed comes back in its place, with an error', async () => {
    dismiss.mockRejectedValueOnce(new Error('boom'));
    const tree = await mount();
    await press(pressableIn(cardFor(tree, 'Omar Haddad'), SUGGESTION_NO_TEXT));
    expect(names(tree)).toEqual(['Yusuf Haddad', 'Omar Haddad', 'Rami Saleh']);
    expect(shows(tree, SUGGESTION_ANSWER_FAILED_TEXT)).toBe(true);
  });

  it.each([
    ['Not now', later, SUGGESTION_NOT_NOW_TEXT],
    ['No', dismiss, SUGGESTION_NO_TEXT],
  ])('404 not_suggestable on %s is final: the card is gone and no error shows', async (_label, fn, text) => {
    fn.mockRejectedValueOnce(Object.assign(new Error('x'), { status: 404, code: 'not_suggestable' }));
    const tree = await mount();
    await press(pressableIn(cardFor(tree, 'Omar Haddad'), text));
    expect(names(tree)).toEqual(['Yusuf Haddad', 'Rami Saleh']);
    expect(shows(tree, SUGGESTION_ANSWER_FAILED_TEXT)).toBe(false);
  });
});

describe('Maybe later', () => {
  it('draws a card whose reasons array is empty', async () => {
    lists.later = [{ ...OMAR, reasons: [] }];
    const tree = await mount();
    await press(pressableIn(tree.root, MAYBE_LATER_TEXT));
    expect(names(tree)).toEqual(['Omar Haddad']);
    expect(texts(cardFor(tree, 'Omar Haddad'))).toContain('May be family');
  });

  it('switches back to the main list', async () => {
    const tree = await mount();
    await press(pressableIn(tree.root, MAYBE_LATER_TEXT));
    await press(pressableIn(tree.root, SUGGESTIONS_TAB_TEXT));
    expect(names(tree)).toEqual(['Yusuf Haddad', 'Omar Haddad', 'Rami Saleh']);
  });
});

describe('Yes opens the send-request sheet (T035, FR-019)', () => {
  const byId = (tree, id) => tree.root.findByProps({ testID: id });
  const sheetOpen = (tree) => tree.root.findAllByProps({ testID: 'send-request-sheet' }).length > 0;
  const pressId = (tree, id) => press(byId(tree, id));
  const failure = (status, code) => Object.assign(new Error('x'), { status, code });

  beforeEach(() => {
    accept.mockResolvedValue({ off: false, requestId: 'r1' });
  });

  it('opens the sheet for that person and sends nothing yet', async () => {
    const tree = await mount();
    await press(pressableIn(cardFor(tree, 'Yusuf Haddad'), SUGGESTION_YES_TEXT));
    expect(sheetOpen(tree)).toBe(true);
    expect(JSON.stringify(tree.toJSON())).toContain('Send Yusuf a request?');
    expect(accept).not.toHaveBeenCalled();
    expect(names(tree)).toEqual(['Yusuf Haddad', 'Omar Haddad', 'Rami Saleh']);
  });

  it('backing out without sending leaves the card on the list and sends nothing (scenario 4)', async () => {
    const tree = await mount();
    await press(pressableIn(cardFor(tree, 'Yusuf Haddad'), SUGGESTION_YES_TEXT));
    await pressId(tree, 'send-request-cancel');
    expect(sheetOpen(tree)).toBe(false);
    expect(accept).not.toHaveBeenCalled();
    expect(names(tree)).toEqual(['Yusuf Haddad', 'Omar Haddad', 'Rami Saleh']);
  });

  it('Send posts the chosen word, closes the sheet and takes the card off the list (scenario 3)', async () => {
    const tree = await mount();
    await press(pressableIn(cardFor(tree, 'Yusuf Haddad'), SUGGESTION_YES_TEXT));
    await pressId(tree, 'send-request-send');
    expect(accept).toHaveBeenCalledWith(
      'u-yusuf',
      { kind: 'family', relationship: 'Sibling', customLabel: 'Brother' },
      'token-1',
    );
    expect(sheetOpen(tree)).toBe(false);
    expect(names(tree)).toEqual(['Omar Haddad', 'Rami Saleh']);
  });

  it('a friend card sends kind friend', async () => {
    const tree = await mount();
    await press(pressableIn(cardFor(tree, 'Rami Saleh'), SUGGESTION_YES_TEXT));
    await pressId(tree, 'send-request-send');
    expect(accept).toHaveBeenCalledWith('u-rami', { kind: 'friend' }, 'token-1');
  });

  it('a link_exists answer also takes the card away: the link appeared meanwhile', async () => {
    accept.mockRejectedValue(failure(409, 'link_exists'));
    const tree = await mount();
    await press(pressableIn(cardFor(tree, 'Yusuf Haddad'), SUGGESTION_YES_TEXT));
    await pressId(tree, 'send-request-send');
    expect(sheetOpen(tree)).toBe(false);
    expect(names(tree)).toEqual(['Omar Haddad', 'Rami Saleh']);
  });

  it.each([
    [409, 'already_answered'],
    [404, 'not_suggestable'],
  ])('%s %s is a final answer: the sheet closes and the card leaves both lists (FR-020)', async (status, code) => {
    accept.mockRejectedValue(failure(status, code));
    const tree = await mount();
    await press(pressableIn(cardFor(tree, 'Yusuf Haddad'), SUGGESTION_YES_TEXT));
    await pressId(tree, 'send-request-send');
    expect(sheetOpen(tree)).toBe(false);
    expect(names(tree)).toEqual(['Omar Haddad', 'Rami Saleh']);
  });

  it.each([
    [400, 'invalid_request'],
    [503, 'suggestions_unavailable'],
    [500, null],
  ])('%s %s shows an error, keeps the sheet open and the card on the list', async (status, code) => {
    accept.mockRejectedValue(failure(status, code));
    const tree = await mount();
    await press(pressableIn(cardFor(tree, 'Yusuf Haddad'), SUGGESTION_YES_TEXT));
    await pressId(tree, 'send-request-send');
    expect(sheetOpen(tree)).toBe(true);
    expect(tree.root.findAllByProps({ testID: 'send-request-failed' }).length).toBeGreaterThan(0);
    expect(names(tree)).toEqual(['Yusuf Haddad', 'Omar Haddad', 'Rami Saleh']);
    // trying again is possible
    accept.mockResolvedValue({ off: false, requestId: 'r2' });
    await pressId(tree, 'send-request-send');
    expect(names(tree)).toEqual(['Omar Haddad', 'Rami Saleh']);
  });

  it('works from Maybe later too: the card leaves that list', async () => {
    lists.later = [OMAR];
    const tree = await mount();
    // the server forgets a person once the request is sent, as the real one does
    accept.mockImplementation(async (id) => {
      lists.main = lists.main.filter((s) => s.userId !== id);
      lists.later = lists.later.filter((s) => s.userId !== id);
      return { off: false, requestId: 'r1' };
    });
    await press(pressableIn(tree.root, MAYBE_LATER_TEXT));
    await press(pressableIn(cardFor(tree, 'Omar Haddad'), SUGGESTION_YES_TEXT));
    expect(JSON.stringify(tree.toJSON())).toContain('Send Omar a request?');
    // nothing pre-chosen for a null relationship: pick one
    await pressId(tree, 'send-request-option-0');
    await pressId(tree, 'send-request-send');
    expect(accept).toHaveBeenCalledWith('u-omar', { kind: 'family', relationship: 'Parent' }, 'token-1');
    expect(shows(tree, MAYBE_LATER_EMPTY_TEXT)).toBe(true);
    // and it left the main list as well
    await press(pressableIn(tree.root, SUGGESTIONS_TAB_TEXT));
    expect(names(tree)).not.toContain('Omar Haddad');
  });

  it('a server with the setting off shows the off content', async () => {
    accept.mockResolvedValue({ off: true, requestId: null });
    const Off = () => <Text>coming soon</Text>;
    const tree = await mount({ offContent: <Off /> });
    await press(pressableIn(cardFor(tree, 'Yusuf Haddad'), SUGGESTION_YES_TEXT));
    await pressId(tree, 'send-request-send');
    expect(shows(tree, 'coming soon')).toBe(true);
  });
});

describe('nobody to suggest (FR-029)', () => {
  it('says so and invites, never requires, a missing detail', async () => {
    lists.main = [];
    const onAddDetail = jest.fn();
    const tree = await mount({ onAddDetail });
    expect(shows(tree, SUGGESTIONS_EMPTY_TEXT)).toBe(true);
    expect(shows(tree, SUGGESTIONS_EMPTY_INVITE_TEXT)).toBe(true);
    await press(pressableIn(tree.root, SUGGESTIONS_EMPTY_INVITE_TEXT));
    expect(onAddDetail).toHaveBeenCalledTimes(1);
  });
});

describe('fails closed', () => {
  it('a list that cannot be read is an error with Try again, never an empty list', async () => {
    getSuggestions.mockRejectedValueOnce(Object.assign(new Error('down'), { status: 503 }));
    const tree = await mount();
    expect(shows(tree, SUGGESTIONS_ERROR_TEXT)).toBe(true);
    expect(shows(tree, SUGGESTIONS_EMPTY_TEXT)).toBe(false);
    expect(names(tree)).toEqual([]);

    await press(pressableIn(tree.root, SUGGESTIONS_RETRY_TEXT));
    expect(names(tree)).toEqual(['Yusuf Haddad', 'Omar Haddad', 'Rami Saleh']);
    expect(shows(tree, SUGGESTIONS_ERROR_TEXT)).toBe(false);
  });

  it('a Maybe later list that cannot be read is an error too', async () => {
    const tree = await mount();
    getSuggestions.mockRejectedValueOnce(new Error('down'));
    await press(pressableIn(tree.root, MAYBE_LATER_TEXT));
    expect(shows(tree, SUGGESTIONS_ERROR_TEXT)).toBe(true);
    expect(shows(tree, MAYBE_LATER_EMPTY_TEXT)).toBe(false);
  });
});

describe('switched off on the server', () => {
  it('shows what it is given for off, and nothing else', async () => {
    getSuggestions.mockResolvedValue({ off: true, suggestions: [] });
    const off = <View testID="off-note"><Text>Suggestions is coming soon.</Text></View>;
    const tree = await mount({ offContent: off });
    expect(tree.root.findAll((n) => n.props?.testID === 'off-note')).not.toHaveLength(0);
    expect(shows(tree, SUGGESTIONS_TAB_TEXT)).toBe(false);
    expect(shows(tree, SUGGESTIONS_EMPTY_TEXT)).toBe(false);
  });
});

describe('Waiting for you (039 FR-026a, FR-026b)', () => {
  const LINA = { id: 'r1', type: 'request', kind: 'family', from: { userId: 'u-lina', name: 'Lina Haddad', avatarUrl: null }, theirWord: 'Parent', preFilledWord: 'Child' };
  const RAMI_REQ = { id: 'r2', type: 'request', kind: 'friend', from: { userId: 'u-rami', name: 'Rami Saleh', avatarUrl: null } };

  it('is absent when nothing waits', async () => {
    const tree = await mount();
    expect(tree.root.findAllByProps({ testID: 'waiting-for-you' })).toHaveLength(0);
  });

  it('sits above the suggestions with the request answerable in place', async () => {
    getSummary.mockResolvedValueOnce({ waitingCount: 1, newest: [LINA], confirmedNotes: [] });
    respondFamily.mockResolvedValue({ status: 'connected' });
    const tree = await mount();
    expect(shows(tree, 'Waiting for you (1)')).toBe(true);
    expect(shows(tree, 'Lina says: \u201CYou\'re my parent.\u201D')).toBe(true);
    const all = texts(tree.root);
    expect(all.indexOf('Waiting for you (1)')).toBeLessThan(all.indexOf(SUGGESTIONS_INTRO_TEXT));
    await press(tree.root.findByProps({ testID: 'request-confirm-r1' }));
    expect(respondFamily).toHaveBeenCalledWith('r1', { accept: true, relationship: 'Child' }, 'token-1');
    expect(tree.root.findAllByProps({ testID: 'request-card-r1' })).toHaveLength(0);
  });

  it('shows the newest two and "See all n", which opens Requests (US1.6)', async () => {
    getSummary.mockResolvedValue({ waitingCount: 3, newest: [LINA, RAMI_REQ], confirmedNotes: [] });
    const onSeeAll = jest.fn();
    const tree = await mount({ onSeeAll });
    expect(tree.root.findAllByProps({ testID: 'request-card-r1' }).length).toBeGreaterThan(0);
    expect(tree.root.findAllByProps({ testID: 'request-card-r2' }).length).toBeGreaterThan(0);
    await press(pressableIn(tree.root, 'See all 3'));
    expect(onSeeAll).toHaveBeenCalledTimes(1);
  });

  it('shows a confirmed note and dismisses it', async () => {
    getSummary.mockResolvedValue({ waitingCount: 0, newest: [], confirmedNotes: [{ linkId: 'l1', kind: 'family', name: 'Karim', relationship: 'Parent' }] });
    dismissNote.mockResolvedValue();
    const tree = await mount();
    expect(shows(tree, 'Karim confirmed. Karim is now your parent.')).toBe(true);
    await press(tree.root.findByProps({ testID: 'confirmed-note-dismiss-l1' }));
    expect(dismissNote).toHaveBeenCalledWith('l1', 'token-1');
    expect(shows(tree, 'Karim confirmed. Karim is now your parent.')).toBe(false);
  });

  it('fails closed: an unreadable summary draws no list but says it could not be loaded, and the suggestions stay', async () => {
    getSummary.mockRejectedValue(Object.assign(new Error('down'), { status: 503 }));
    const tree = await mount();
    expect(tree.root.findAllByProps({ testID: 'waiting-for-you' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'waiting-for-you-failed' }).length).toBeGreaterThan(0);
    expect(names(tree)).toEqual(['Yusuf Haddad', 'Omar Haddad', 'Rami Saleh']);
  });

  // Final review item 7 (prototype home-suggestions): Waiting for you is at the very top, above the switch.
  it('sits above the Suggestions | Maybe later switch', async () => {
    getSummary.mockResolvedValue({ waitingCount: 1, newest: [LINA], confirmedNotes: [] });
    const tree = await mount();
    const order = [];
    tree.root.findAll((n) => {
      const id = n.props?.testID;
      if ((id === 'waiting-for-you' || id === 'suggestions-tab-main') && order[order.length - 1] !== id) order.push(id);
      return false;
    });
    expect(order).toEqual(['waiting-for-you', 'suggestions-tab-main']);
  });

  it('stays on Maybe later too', async () => {
    getSummary.mockResolvedValue({ waitingCount: 1, newest: [LINA], confirmedNotes: [] });
    const tree = await mount();
    await press(tree.root.findAll((n) => n.props?.testID === 'suggestions-tab-later' && typeof n.props.onPress === 'function')[0]);
    expect(shows(tree, MAYBE_LATER_INTRO_TEXT) || shows(tree, MAYBE_LATER_EMPTY_TEXT)).toBe(true);
    expect(shows(tree, 'Waiting for you (1)')).toBe(true);
    expect(tree.root.findAllByProps({ testID: 'request-card-r1' }).length).toBeGreaterThan(0);
  });

  it('is shown while the suggestions are still loading', async () => {
    getSummary.mockResolvedValue({ waitingCount: 1, newest: [LINA], confirmedNotes: [] });
    getSuggestions.mockImplementation(() => new Promise(() => {}));
    const tree = await mount();
    expect(shows(tree, 'Waiting for you (1)')).toBe(true);
    expect(tree.root.findAllByProps({ testID: 'request-card-r1' }).length).toBeGreaterThan(0);
  });

  it('is drawn with the off content when suggestions are off', async () => {
    getSummary.mockResolvedValue({ waitingCount: 1, newest: [LINA], confirmedNotes: [{ linkId: 'l1', kind: 'friend', name: 'Rami' }] });
    getSuggestions.mockResolvedValue({ off: true, suggestions: [] });
    const Off = () => <Text>coming soon</Text>;
    const tree = await mount({ offContent: <Off /> });
    expect(shows(tree, 'coming soon')).toBe(true);
    expect(shows(tree, 'Waiting for you (1)')).toBe(true);
    expect(shows(tree, 'Rami confirmed. You are now friends.')).toBe(true);
    expect(tree.root.findAllByProps({ testID: 'request-card-r1' }).length).toBeGreaterThan(0);
  });
});

describe('Answer on a Hub question (053 T011)', () => {
  const KARIM_Q = { id: 'q1', status: 'pending', placeName: 'Amman', requestedBy: { id: 'u9', name: 'Karim' } };

  it('forwards the pressed question to the caller\'s onAnswerQuestion -- this view has no navigation of its own', async () => {
    getReceivedMemoryQuestions.mockResolvedValue([KARIM_Q]);
    const onAnswerQuestion = jest.fn();
    const tree = await mount({ onAnswerQuestion });
    await act(async () => {
      tree.root.findByProps({ testID: 'memory-question-answer-q1' }).props.onPress();
    });
    expect(onAnswerQuestion).toHaveBeenCalledWith(KARIM_Q);
  });
});
