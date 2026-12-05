/**
 * 037 T025 -- the phone's Suggestions view: the cards, Not now, No, Maybe later, the empty
 * invitation and failing closed (FR-011, FR-012, FR-016 -- FR-018, FR-027 -- FR-029).
 *
 * The service is mocked; the wording is the real `suggestionsWording.js`, so every line asserted
 * here is the one its sweep checks.
 */

jest.mock('../../../services/SuggestionsService', () => ({
  getSuggestions: jest.fn(),
  later: jest.fn(),
  dismiss: jest.fn(),
}));

import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import SuggestionsView from '../SuggestionsView';
import SuggestionCard from '../SuggestionCard';
import { getSuggestions, later, dismiss } from '../../../services/SuggestionsService';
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
    expect(yusuf).toContain('May be your sibling, through Karim');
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

describe('Yes (inert until T035)', () => {
  it('hands the suggestion to onYes and answers nothing to the server', async () => {
    const onYes = jest.fn();
    const tree = await mount({ onYes });
    await press(pressableIn(cardFor(tree, 'Yusuf Haddad'), SUGGESTION_YES_TEXT));
    expect(onYes).toHaveBeenCalledWith(YUSUF);
    expect(later).not.toHaveBeenCalled();
    expect(dismiss).not.toHaveBeenCalled();
    expect(names(tree)).toEqual(['Yusuf Haddad', 'Omar Haddad', 'Rami Saleh']);
  });

  it('does nothing without a hook', async () => {
    const tree = await mount();
    await press(pressableIn(cardFor(tree, 'Yusuf Haddad'), SUGGESTION_YES_TEXT));
    expect(names(tree)).toEqual(['Yusuf Haddad', 'Omar Haddad', 'Rami Saleh']);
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
