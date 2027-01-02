/**
 * 086 T021 (US4, FR-023, FR-041, research R9) -- the Suggestions view's optional `colours`.
 *
 * `colours` is the New frame's panel set, `useFrameColours().panel`
 * ({ card: [top, bottom], line, strong, text, selected, ... }). Given, it reaches the cards, the
 * pills (12px, 1px line, card fill, 16px corners), the "Suggestions" / "Maybe later" switch, the
 * waiting request and question cards and the invite buttons; the chosen switch and "Yes" are
 * strong with white (`palette.onPrimary`). Absent, everything is drawn as today. The bottom
 * sheets never take it.
 */
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});
jest.mock('../../../services/SuggestionsService', () => ({
  getSuggestions: jest.fn(), later: jest.fn(), dismiss: jest.fn(), accept: jest.fn(),
}));
jest.mock('../../../services/RequestsService', () => ({
  getSummary: jest.fn(), getWaiting: jest.fn(), respondFamily: jest.fn(), respondFriend: jest.fn(),
  dismissNote: jest.fn(), block: jest.fn(),
}));
jest.mock('../../../services/MemoryQuestionsService', () => ({
  getReceivedMemoryQuestions: jest.fn(),
  updateMemoryQuestion: jest.fn(),
}));
jest.mock('../../Avatar', () => () => null);

import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import SuggestionsView from '../SuggestionsView';
import SendRequestSheet from '../SendRequestSheet';
import AddSomeoneSheet from '../../requests/AddSomeoneSheet';
import { getSuggestions } from '../../../services/SuggestionsService';
import { getSummary } from '../../../services/RequestsService';
import { getReceivedMemoryQuestions } from '../../../services/MemoryQuestionsService';
import { Gradient } from '../../../screenStyles/frame/Gradient';
import { screenStyleColours } from '../../../theme/screenStyleColours';
import { palettes } from '../../../theme/palettes';
import { DEFAULT_LOOK_COLOUR } from '../../../theme/lookColours';
import { MAYBE_LATER_INTRO_TEXT, SUGGESTION_NOT_NOW_TEXT, SUGGESTION_YES_TEXT, SUGGESTION_NO_TEXT } from '../suggestionsWording';

global.IS_REACT_ACT_ENVIRONMENT = true;

const PANEL = screenStyleColours('white', DEFAULT_LOOK_COLOUR).panel;
const DARK_PANEL = screenStyleColours('dark', DEFAULT_LOOK_COLOUR).panel;
const palette = palettes.white;

const YUSUF = {
  userId: 'u-yusuf', displayName: 'Yusuf Haddad', avatarUrl: null, kind: 'family', relationship: null,
  via: null, reasons: [{ clue: 'familyName', text: 'Same family name' }],
};
const LINA = { id: 'r1', type: 'request', kind: 'family', from: { userId: 'u1', name: 'Lina Haddad' }, theirWord: 'Parent', preFilledWord: 'Child' };
const Q1 = { id: 'q1', status: 'pending', placeName: 'Amman', message: 'Tell me more', requestedBy: { id: 'u9', name: 'Karim' } };

const settle = async (times = 6) => {
  for (let i = 0; i < times; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await act(async () => {});
  }
};

let trees = [];
async function mount(props = {}) {
  let tree;
  await act(async () => { tree = renderer.create(<SuggestionsView accessToken="token-1" {...props} />); });
  await settle();
  trees.push(tree);
  return tree.root;
}

const flat = (node) => StyleSheet.flatten(node.props.style) ?? {};
const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string' || typeof c === 'number').join('');
/** The host-most node with this testID that carries the style (TouchableOpacity or View). */
const byId = (root, testID) => root.findAll((n) => n.props.testID === testID && n.props.style !== undefined)[0];
const labelIn = (node) => node.findAllByType(Text)[0];
const gradientsIn = (node) => node.findAllByType(Gradient);
const button = (root, label) => root.findAll((n) => n.type === TouchableOpacity
  && n.findAllByType(Text).some((t) => textOf(t) === label))[0];

beforeEach(() => {
  jest.clearAllMocks();
  getSuggestions.mockImplementation((list) => Promise.resolve({ suggestions: list === 'main' ? [YUSUF] : [YUSUF] }));
  getSummary.mockResolvedValue({ waitingCount: 1, newest: [LINA], confirmedNotes: [] });
  getReceivedMemoryQuestions.mockResolvedValue([Q1]);
});
afterEach(() => {
  trees.forEach((t) => act(() => t.unmount()));
  trees = [];
});

/** A pill in the New look: 1px line, card fill, 16px corners, 12px words in the panel's text. */
function expectPill(node) {
  const s = flat(node);
  expect(s.borderWidth).toBe(1);
  expect(s.borderColor).toBe(PANEL.line);
  expect(s.borderRadius).toBe(16);
  expect(gradientsIn(node)[0].props.colors).toEqual(PANEL.card);
  const label = flat(labelIn(node));
  expect(label.fontSize).toBe(12);
  expect(label.color).toBe(PANEL.text);
}

/** A strong pill: strong fill and edge, white words, no card gradient. */
function expectStrong(node) {
  const s = flat(node);
  expect(s.backgroundColor).toBe(PANEL.strong);
  expect(s.borderColor).toBe(PANEL.strong);
  expect(s.borderRadius).toBe(16);
  expect(gradientsIn(node)).toHaveLength(0);
  const label = flat(labelIn(node));
  expect(label.fontSize).toBe(12);
  expect(label.color).toBe(palette.onPrimary);
}

/** A card in the New look: 1px line and the card gradient. */
function expectCard(node, panel = PANEL) {
  const s = flat(node);
  expect(s.borderWidth).toBe(1);
  expect(s.borderColor).toBe(panel.line);
  expect(gradientsIn(node)[0].props.colors).toEqual(panel.card);
}

describe('with colours', () => {
  it('the chosen switch is strong with white; the other is a card-filled pill; both 12px with a 1px line', async () => {
    const root = await mount({ colours: PANEL });
    expectStrong(byId(root, 'suggestions-tab-main'));
    expectPill(byId(root, 'suggestions-tab-later'));
  });

  it('moving to Maybe later moves the strong fill with it, and its cards are coloured too', async () => {
    const root = await mount({ colours: PANEL });
    await act(async () => { byId(root, 'suggestions-tab-later').props.onPress(); });
    await settle();
    expectStrong(byId(root, 'suggestions-tab-later'));
    expectPill(byId(root, 'suggestions-tab-main'));
    expectCard(byId(root, 'suggestion-card-u-yusuf'));
  });

  it('a suggestion card has the line and card fill; Yes is strong with white; Not now and No are pills', async () => {
    const root = await mount({ colours: PANEL });
    const card = byId(root, 'suggestion-card-u-yusuf');
    expectCard(card);
    const name = card.findAllByType(Text).find((t) => textOf(t) === 'Yusuf Haddad');
    expect(flat(name).color).toBe(PANEL.text);
    expectStrong(byId(root, 'suggestion-yes-u-yusuf'));
    expectPill(byId(root, 'suggestion-not-now-u-yusuf'));
    expectPill(byId(root, 'suggestion-no-u-yusuf'));
    expect(textOf(labelIn(byId(root, 'suggestion-yes-u-yusuf')))).toBe(SUGGESTION_YES_TEXT);
    expect(textOf(labelIn(byId(root, 'suggestion-not-now-u-yusuf')))).toBe(SUGGESTION_NOT_NOW_TEXT);
    expect(textOf(labelIn(byId(root, 'suggestion-no-u-yusuf')))).toBe(SUGGESTION_NO_TEXT);
  });

  it('the waiting request and question cards take the colours; their first answer is strong', async () => {
    const root = await mount({ colours: PANEL });
    expectCard(byId(root, 'request-card-r1'));
    expectCard(byId(root, 'memory-question-card-q1'));
    expectStrong(byId(root, 'request-confirm-r1'));
    expectPill(byId(root, 'request-decline-r1'));
    expectStrong(byId(root, 'memory-question-answer-q1'));
    expectPill(byId(root, 'memory-question-notnow-q1'));
    const heading = root.findAllByType(Text).find((t) => textOf(t) === 'Waiting for you (2)');
    expect(flat(heading).color).toBe(PANEL.text);
  });

  it('the invite buttons take the line and card fill', async () => {
    const root = await mount({ colours: PANEL });
    ['invite-family-button', 'invite-friend-button'].forEach((id) => {
      const b = byId(root, id);
      const s = flat(b);
      expect(s.borderWidth).toBe(1);
      expect(s.borderColor).toBe(PANEL.line);
      expect(s.borderRadius).toBe(16);
      expect(gradientsIn(b)[0].props.colors).toEqual(PANEL.card);
      expect(flat(labelIn(b)).color).toBe(PANEL.text);
    });
  });

  it('the failure box keeps Try again and takes the card look', async () => {
    getSuggestions.mockRejectedValue(new Error('down'));
    const root = await mount({ colours: PANEL });
    expectCard(byId(root, 'suggestions-failure'));
    expect(button(root, 'Try again')).toBeTruthy();
  });

  it('a Dark panel set is used as given (no light card on Dark)', async () => {
    const root = await mount({ colours: DARK_PANEL });
    expectCard(byId(root, 'suggestion-card-u-yusuf'), DARK_PANEL);
    expect(flat(byId(root, 'suggestions-tab-main')).backgroundColor).toBe(DARK_PANEL.strong);
  });

  it('the bottom sheets keep their own look: they are never given the colours', async () => {
    const root = await mount({ colours: PANEL });
    expect(root.findByType(SendRequestSheet).props.colours).toBeUndefined();
    await act(async () => { byId(root, 'invite-family-button').props.onPress(); });
    expect(root.findByType(AddSomeoneSheet).props.colours).toBeUndefined();
    await act(async () => { byId(root, 'suggestion-yes-u-yusuf').props.onPress(); });
    expect(root.findByType(SendRequestSheet).props.visible).toBe(true);
  });
});

describe('without colours (today)', () => {
  it('draws no frame gradient anywhere and keeps today\'s fills', async () => {
    const root = await mount();
    expect(gradientsIn(root)).toHaveLength(0);
    expect(flat(byId(root, 'suggestions-tab-main')).backgroundColor).toBe(palette.accent);
    expect(flat(byId(root, 'suggestions-tab-later')).backgroundColor).toBe(palette.background);
    expect(flat(byId(root, 'suggestion-card-u-yusuf')).backgroundColor).toBe(palette.surface);
    expect(flat(byId(root, 'suggestion-yes-u-yusuf')).backgroundColor).toBe(palette.primary);
    expect(flat(byId(root, 'suggestion-not-now-u-yusuf')).borderWidth).toBeUndefined();
    expect(flat(byId(root, 'request-card-r1')).backgroundColor).toBe(palette.card);
    expect(flat(byId(root, 'memory-question-card-q1')).backgroundColor).toBe(palette.card);
    expect(flat(byId(root, 'invite-family-button')).backgroundColor).toBe(palette.primary);
  });
});

/* ------------------------------------------------ fix round 1: counts and the intro (FR-023) */

describe('with colours: "Suggestions N" / "Maybe later N" and the intro above the switch', () => {
  const { later } = require('../../../services/SuggestionsService');
  const { SUGGESTIONS_INTRO_TEXT, SUGGESTIONS_TAB_TEXT, MAYBE_LATER_TEXT } = require('../suggestionsWording');
  const OMAR = { ...YUSUF, userId: 'u-omar', displayName: 'Omar Nasser' };
  const SARA = { ...YUSUF, userId: 'u-sara', displayName: 'Sara Nasser' };
  const tabText = (root, key) => textOf(labelIn(byId(root, `suggestions-tab-${key}`)));

  it('each pill carries its list\'s count, and Maybe later is read once on mount', async () => {
    getSuggestions.mockImplementation((list) => Promise.resolve({ suggestions: list === 'main' ? [YUSUF, OMAR] : [SARA] }));
    const root = await mount({ colours: PANEL });
    expect(tabText(root, 'main')).toBe(`${SUGGESTIONS_TAB_TEXT} 2`);
    expect(tabText(root, 'later')).toBe(`${MAYBE_LATER_TEXT} 1`);
    expect(getSuggestions.mock.calls.filter(([l]) => l === 'later')).toHaveLength(1);
  });

  it('an unknown Maybe later count (still loading) shows the word alone, never 0', async () => {
    getSuggestions.mockImplementation((list) => (list === 'main'
      ? Promise.resolve({ suggestions: [YUSUF] }) : new Promise(() => {})));
    const root = await mount({ colours: PANEL });
    expect(tabText(root, 'main')).toBe(`${SUGGESTIONS_TAB_TEXT} 1`);
    expect(tabText(root, 'later')).toBe(MAYBE_LATER_TEXT);
  });

  it('a Maybe later read that fails shows the word alone; the main list is untouched', async () => {
    getSuggestions.mockImplementation((list) => (list === 'main'
      ? Promise.resolve({ suggestions: [YUSUF] }) : Promise.reject(new Error('down'))));
    const root = await mount({ colours: PANEL });
    expect(tabText(root, 'later')).toBe(MAYBE_LATER_TEXT);
    expect(byId(root, 'suggestion-card-u-yusuf')).toBeTruthy();
    expect(byId(root, 'suggestions-failure')).toBeUndefined();
  });

  it('a count of 0 shows the word alone on both pills', async () => {
    getSuggestions.mockResolvedValue({ suggestions: [] });
    const root = await mount({ colours: PANEL });
    expect(tabText(root, 'main')).toBe(SUGGESTIONS_TAB_TEXT);
    expect(tabText(root, 'later')).toBe(MAYBE_LATER_TEXT);
  });

  it('Not now moves the count with the card', async () => {
    getSuggestions.mockImplementation((list) => Promise.resolve({ suggestions: list === 'main' ? [YUSUF, OMAR] : [SARA] }));
    later.mockResolvedValue({});
    const root = await mount({ colours: PANEL });
    await act(async () => { byId(root, 'suggestion-not-now-u-yusuf').props.onPress(); });
    await settle();
    expect(tabText(root, 'main')).toBe(`${SUGGESTIONS_TAB_TEXT} 1`);
    expect(tabText(root, 'later')).toBe(`${MAYBE_LATER_TEXT} 2`);
  });

  it('the intro line sits above the switch, once', async () => {
    const root = await mount({ colours: PANEL });
    const order = root.findAll((n) => n.props.testID === 'suggestions-tab-main'
      || (n.type === Text && textOf(n) === SUGGESTIONS_INTRO_TEXT));
    expect(order[0].type).toBe(Text);
    expect(root.findAll((n) => n.type === Text && textOf(n) === SUGGESTIONS_INTRO_TEXT)).toHaveLength(1);
    expect(flat(order[0]).color).toBe(PANEL.text);
  });

  it('without colours: no counts, Maybe later is not read on mount, and the intro stays below the switch', async () => {
    getSuggestions.mockImplementation((list) => Promise.resolve({ suggestions: list === 'main' ? [YUSUF, OMAR] : [SARA] }));
    const root = await mount();
    expect(tabText(root, 'main')).toBe(SUGGESTIONS_TAB_TEXT);
    expect(tabText(root, 'later')).toBe(MAYBE_LATER_TEXT);
    expect(getSuggestions.mock.calls.filter(([l]) => l === 'later')).toHaveLength(0);
    const order = root.findAll((n) => n.props.testID === 'suggestions-tab-main'
      || (n.type === Text && textOf(n) === SUGGESTIONS_INTRO_TEXT));
    expect(order[0].type).not.toBe(Text);
  });

  it('Maybe later tab shows only its own intro, not the Suggestions one', async () => {
    const root = await mount({ colours: PANEL });
    await act(async () => { byId(root, 'suggestions-tab-later').props.onPress(); });
    await settle();
    const count = (t) => root.findAll((n) => n.type === Text && textOf(n) === t).length;
    expect(count(SUGGESTIONS_INTRO_TEXT)).toBe(0);
    expect(count(MAYBE_LATER_INTRO_TEXT)).toBe(1);
  });

  it('keeps the pill count while a tab re-reads', async () => {
    const root = await mount({ colours: PANEL });
    expect(tabText(root, 'later')).toBe(`${MAYBE_LATER_TEXT} 1`);
    getSuggestions.mockImplementation(() => new Promise(() => {}));
    await act(async () => { byId(root, 'suggestions-tab-later').props.onPress(); });
    await settle();
    expect(tabText(root, 'later')).toBe(`${MAYBE_LATER_TEXT} 1`);
    expect(tabText(root, 'main')).toBe(`${SUGGESTIONS_TAB_TEXT} 1`);
  });
});

// 110 T012 (FR-017, research R7): the New look's spacing lines up with Home's cards.
describe('110 spacing: outer margin 12, corners 14, gap 12 (New look only)', () => {
  const sideOf = (root) => flat(root.findByType(require('react-native').ScrollView).props.contentContainerStyle
    ? { props: { style: root.findByType(require('react-native').ScrollView).props.contentContainerStyle } } : root);

  it('New look: the list sits 12 from each side; the cards have 14 corners and 12 below', async () => {
    const root = await mount({ colours: PANEL });
    expect(sideOf(root).paddingHorizontal).toBe(12);
    const card = byId(root, 'suggestion-card-u-yusuf');
    expect(flat(card).borderRadius).toBe(14);
    expect(flat(card).marginBottom).toBe(12);
    expect(gradientsIn(card)[0].props.radius).toBe(13);
    expect(flat(byId(root, 'request-card-r1')).borderRadius).toBe(14);
    expect(flat(byId(root, 'memory-question-card-q1')).borderRadius).toBe(14);
  });

  it('Classic (no colours): side 16, corners 16, unchanged', async () => {
    const root = await mount();
    expect(sideOf(root).paddingHorizontal).toBe(16);
    const card = byId(root, 'suggestion-card-u-yusuf');
    expect(flat(card).borderRadius).toBe(16);
    expect(flat(card).marginBottom).toBe(12);
  });
});
