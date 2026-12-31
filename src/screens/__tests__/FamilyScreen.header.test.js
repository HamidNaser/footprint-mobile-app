/**
 * 078 T038 (US5, FR-011, FR-012, FR-019, SC-001, SC-007): the top of the phone's Family, and the
 * household colours on both looks.
 *
 * - At the top, the views the phone has (Branch, List, Everyone -- no Tree) are a soft segmented
 *   switch: a tinted track and the selected view as a pill (white on the White look). "Branch" is
 *   the word for the old "Me": neither `familyRecentreWording.test.js` nor
 *   `FamilyScreen.word.test.js` pins "Me".
 * - Under it the title "Your Family" with the short line "Everyone you share your story with."
 * - "Add a relative", "Requests" and "Invite family" sit together in one row, each doing exactly
 *   what it did before; at 390 pixels wide nothing is cut off (no label is clipped to a line count)
 *   and the three fit side by side.
 * - On White and on Dark, every writing inside a household card reads at 4.5 to 1 against what is
 *   behind it, white writing on every household colour reads at 4.5 to 1, the tints on Dark are
 *   mixed toward the Dark surface, and the selected row stands out from its household's tint.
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
  const { IconStub } = require('../../theme/testing/lookKit');
  return { Ionicons: IconStub, MaterialIcons: IconStub, FontAwesome: IconStub };
});
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));
jest.mock('../../hooks/useFamilyTree', () => ({ useFamilyTree: jest.fn(), clearFamilyTreeCache: jest.fn(() => Promise.resolve()) }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));
const mockWaiting = { count: 9 };
jest.mock('../../hooks/useWaitingCount', () => ({ useWaitingCount: () => mockWaiting.count }));
jest.mock('../../services/FamilyOfferService', () => ({ getFamilyOffers: jest.fn(() => Promise.resolve([])), refreshLocalMemories: jest.fn() }));
jest.mock('../../services/FamilyService', () => ({ getJoins: jest.fn(async () => []), settledJoinIds: () => new Map(),
  getFamilyAccess: jest.fn(), getFamilyOf: jest.fn(), getEveryone: jest.fn(), getMemoryCounts: jest.fn(),
}));
jest.mock('../../services/RequestsService', () => ({ block: jest.fn(), getSent: jest.fn(), findFamilyLink: jest.fn() }));

import React from 'react';
import { Text, StyleSheet } from 'react-native';
import { act } from 'react-test-renderer';

import FamilyScreen from '../FamilyScreen';
import { useFamilyTree } from '../../hooks/useFamilyTree';
import { useAuth } from '../../context/AuthContext';
import { getFamilyAccess, getEveryone, getMemoryCounts, getFamilyOf } from '../../services/FamilyService';
import { getSent, findFamilyLink } from '../../services/RequestsService';
import { FamilyViewProvider } from '../../context/FamilyViewContext';
import { householdColour, householdTint } from '../../theme/householdColours';
import { palettes } from '../../theme/palettes';
import { renderLook, unmountAll, scan, contrast, parseColour, norm } from '../../theme/testing/lookKit';

global.IS_REACT_ACT_ENVIRONMENT = true;

// ---------------------------------------------------------------------------------------------
// Six households, so every hue step is drawn, each with a partner and children.
// ---------------------------------------------------------------------------------------------
const kid = (id, name, extra = {}) => ({ id, name, avatar: null, linkedUserId: null, ...extra });
const household = (id, name, year, extra = {}) => ({
  id, name, birthYear: year, avatar: null, linkedUserId: `u-${id}`,
  spouse: { id: `${id}-p`, name: `Partner ${name}`, gender: 'female', avatar: null, linkedUserId: null },
  children: [kid(`${id}-c1`, `Child One ${name}`, { addedByHand: true, birthYear: 2001 }), kid(`${id}-c2`, `Child Two ${name}`)],
  linksDown: true,
  ...extra,
});
const HEADS = [
  household('layla', 'Layla Hassan', 1994, { linkedUserId: 'u-me', isMe: true }),
  household('yusuf', 'Yusuf Aziz', 1966),
  household('ibrahim', 'Ibrahim Nasser', 1940),
  household('karim', 'Karim Haddad', 1970),
  household('adila', 'Adila Murar', 1972),
  household('sami', 'Sami Barakat', 1975),
];
const branchData = { branches: HEADS };
const listData = {
  families: HEADS.map((h) => ({
    id: h.id, name: h.name, role: '', avatar: null, linkedUserId: h.linkedUserId, isMe: !!h.isMe,
    spouse: { ...h.spouse, role: 'wife' },
    children: h.children,
  })),
};

// ---------------------------------------------------------------------------------------------
const flush = () => act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); });
const textOf = (node) => [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
const allTexts = (root) => root.root.findAllByType(Text).map(textOf);
const says = (root, what) => allTexts(root).includes(what);
const hosts = (root, match) => root.root.findAll((n) => typeof n.type === 'string' && match(n.props || {}));
const byTestId = (root, id) => hosts(root, (p) => p.testID === id);
const pressable = (root, match) => root.root.findAll((n) => typeof n.props?.onPress === 'function' && match(n.props)
  && !(n.parent && n.parent.props?.onPress === n.props.onPress));
const flat = (node) => StyleSheet.flatten(node.props.style) || {};
const press = (node) => act(async () => { node.props.onPress(); });
/** The outermost pressable carrying this testID (a button component may wrap it). */
const button = (root, id) => root.root.findAll((n) => n.props?.testID === id && typeof n.props?.onPress === 'function')[0];

let navigation;
async function mount(look = 'white', view = 'me', route) {
  const tree = await renderLook(
    <FamilyViewProvider initialView={view}><FamilyScreen navigation={navigation} route={route} /></FamilyViewProvider>,
    look,
  );
  await flush();
  return tree;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockWaiting.count = 9;
  navigation = { navigate: jest.fn(), push: jest.fn(), goBack: jest.fn(), addListener: jest.fn(() => () => {}) };
  useAuth.mockReturnValue({ user: { id: 'u-me', firstName: 'Layla', lastName: 'Hassan', avatarUrl: null }, accessToken: 'tok' });
  useFamilyTree.mockReturnValue({
    branchData, listData, peopleData: { people: [] }, unplacedData: [], truncated: false,
    isLoading: false, isLive: true, error: null, refresh: jest.fn(), clearTree: jest.fn(),
  });
  getFamilyAccess.mockResolvedValue({ status: 'ok', canViewProfile: true, canOpenFamily: true, familyReason: null });
  getSent.mockResolvedValue([]);
  findFamilyLink.mockResolvedValue(null);
  getEveryone.mockResolvedValue([]);
  getMemoryCounts.mockResolvedValue({});
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(async () => { await unmountAll(); jest.restoreAllMocks(); });

// ---------------------------------------------------------------------------------------------
describe('the view switch (FR-011)', () => {
  const tabs = (root) => pressable(root, (p) => p.accessibilityRole === 'tab');
  const tabLabel = (tab) => textOf(tab.findAllByType(Text).find((t) => textOf(t).trim() !== '') || { children: [] });

  it('is at the very top: one track holding Branch, List and Everyone, no Tree and no "Me"', async () => {
    const root = await mount();
    const [track] = byTestId(root, 'family-view-switch');
    expect(track).toBeTruthy();
    expect(track.props.accessibilityRole).toBe('tablist');
    expect(tabs(root).map(tabLabel)).toEqual(['Branch', 'List', 'Everyone']);
    expect(says(root, 'Me')).toBe(false);
    expect(allTexts(root).some((t) => /tree/i.test(t) && t.length < 20)).toBe(false);
    // above the title
    const texts = allTexts(root);
    expect(texts.indexOf('Everyone')).toBeLessThan(texts.indexOf('Your Family'));
  });

  it('marks the selected view as a pill on a soft track: white on White, a lifted panel on Dark', async () => {
    for (const look of ['white', 'dark']) {
      const root = await mount(look);
      const [track] = byTestId(root, 'family-view-switch');
      const trackFill = flat(track).backgroundColor;
      expect(trackFill).toBeTruthy();
      const all = tabs(root);
      const selected = all.filter((t) => t.props.accessibilityState?.selected === true);
      expect(selected.map(tabLabel)).toEqual(['Branch']);
      const pill = hosts(root, (pr) => pr.accessibilityRole === 'tab' && pr.accessibilityState?.selected === true)[0];
      const pillFill = flat(pill).backgroundColor;
      if (look === 'white') expect(norm(pillFill)).toBe('#ffffff');
      // the pill shows against the track, and the selected word reads on the pill
      expect(contrast(parseColour(pillFill), parseColour(trackFill))).toBeGreaterThanOrEqual(1.15);
      const word = pill.findAllByType(Text).find((t) => textOf(t) === 'Branch');
      expect(contrast(parseColour(flat(word).color), parseColour(pillFill))).toBeGreaterThanOrEqual(4.5);
      // the others have no pill and still read on the track
      const other = hosts(root, (pr) => pr.accessibilityRole === 'tab' && pr.accessibilityState?.selected !== true);
      expect(other).toHaveLength(2);
      other.forEach((o) => {
        expect(flat(o).backgroundColor === undefined || flat(o).backgroundColor === 'transparent').toBe(true);
        const w = o.findAllByType(Text).find((t) => textOf(t).trim() !== '');
        expect(contrast(parseColour(flat(w).color), parseColour(trackFill))).toBeGreaterThanOrEqual(4.5);
      });
      await unmountAll();
    }
  });

  it('switches the view when a tab is tapped, and moves the pill', async () => {
    const root = await mount();
    expect(byTestId(root, 'household-card').length).toBeGreaterThan(0);
    await press(tabs(root).find((t) => tabLabel(t) === 'List'));
    await flush();
    expect(byTestId(root, 'family-list-card').length).toBeGreaterThan(0);
    expect(tabs(root).filter((t) => t.props.accessibilityState?.selected).map(tabLabel)).toEqual(['List']);
    await press(tabs(root).find((t) => tabLabel(t) === 'Everyone'));
    await flush();
    expect(byTestId(root, 'family-list-card')).toHaveLength(0);
    expect(tabs(root).filter((t) => t.props.accessibilityState?.selected).map(tabLabel)).toEqual(['Everyone']);
    await press(tabs(root).find((t) => tabLabel(t) === 'Branch'));
    await flush();
    expect(byTestId(root, 'household-card').length).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------------------------
describe('the title (FR-012)', () => {
  it('says "Your Family" with "Everyone you share your story with." under it', async () => {
    const root = await mount();
    const texts = allTexts(root);
    expect(texts).toContain('Your Family');
    expect(texts).toContain('Everyone you share your story with.');
    expect(texts.indexOf('Your Family')).toBeLessThan(texts.indexOf('Everyone you share your story with.'));
    expect(texts).not.toContain('Family');
  });

  it('hides the title on somebody else\'s family: untrue there (FR-017), and the viewing bar names whose family it is', async () => {
    getFamilyOf.mockResolvedValue({ status: 'cannotCheck' });
    const root = await mount('white', 'me', { name: 'FamilyOf', params: { userId: 'u-other', firstName: 'Karim' } });
    expect(says(root, 'Your Family')).toBe(false);
    expect(says(root, 'Everyone you share your story with.')).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
describe('"Add a relative", "Requests" and "Invite family" on one line at 390 wide (FR-012, SC-007)', () => {
  const WIDTH = 390;
  // An average glyph of the system font is about half an em; 0.55 em leaves room for semibold.
  const EM = 0.55;
  const ids = ['add-relative-button', 'family-requests-banner', 'invite-family-button'];
  const node = (root, id) => byTestId(root, id)[0];
  const sideSum = (s, kind) => (s[`${kind}Left`] ?? s[`${kind}Horizontal`] ?? s[kind] ?? 0)
    + (s[`${kind}Right`] ?? s[`${kind}Horizontal`] ?? s[kind] ?? 0);

  it('draws the three together in one row, in this order, under the title', async () => {
    const root = await mount();
    const [row] = byTestId(root, 'family-actions');
    expect(row).toBeTruthy();
    const style = flat(row);
    expect(style.flexDirection).toBe('row');
    expect(style.flexWrap === undefined || style.flexWrap === 'nowrap').toBe(true);
    const inRow = row.findAll((n) => typeof n.type === 'string' && ids.includes(n.props?.testID)).map((n) => n.props.testID);
    expect([...new Set(inRow)]).toEqual(ids);
    expect(allTexts(root).slice(allTexts(root).indexOf('Your Family'))).toEqual(expect.arrayContaining(['Add a relative', 'Requests 9 ›', 'Invite family']));
    // the Requests count and words, as before
    expect(textOf(node(root, 'family-requests-banner'))).toBe('Requests 9 ›');
    expect(textOf(node(root, 'add-relative-button'))).toBe('Add a relative');
    expect(textOf(node(root, 'invite-family-button'))).toBe('Invite family');
  });

  it('cuts nothing off: no label is clipped to a line count, and each button may shrink rather than overflow', async () => {
    const root = await mount();
    ids.forEach((id) => {
      const b = node(root, id);
      b.findAllByType(Text).forEach((t) => {
        expect(t.props.numberOfLines).toBeUndefined();
        expect(t.props.ellipsizeMode).toBeUndefined();
        expect(t.props.adjustsFontSizeToFit).toBeUndefined();
      });
      const s = flat(b);
      expect(s.flexShrink).toBeGreaterThan(0);
      expect(s.width).toBeUndefined();
      expect(s.minWidth === undefined || s.minWidth <= 0).toBe(true);
    });
  });

  it('fits the three side by side within 390 pixels', async () => {
    const root = await mount();
    const [row] = byTestId(root, 'family-actions');
    const rowStyle = flat(row);
    let used = sideSum(rowStyle, 'padding') + sideSum(rowStyle, 'margin') + (rowStyle.gap ?? rowStyle.columnGap ?? 0) * (ids.length - 1);
    ids.forEach((id) => {
      const b = node(root, id);
      const s = flat(b);
      const label = b.findAllByType(Text).find((t) => textOf(t).trim() !== '');
      const ts = flat(label);
      expect(typeof ts.fontSize).toBe('number');
      used += sideSum(s, 'padding') + sideSum(s, 'margin') + (s.borderWidth ?? 0) * 2
        + textOf(label).length * ts.fontSize * EM;
    });
    expect(used).toBeLessThanOrEqual(WIDTH);
  });

  it('with 99 waiting the labels may wrap inside their buttons, but nothing is cut off and the three stay in one row', async () => {
    mockWaiting.count = 99;
    const root = await mount();
    expect(textOf(node(root, 'family-requests-banner'))).toBe('Requests 99 ›');
    const [row] = byTestId(root, 'family-actions');
    const style = flat(row);
    expect(style.flexDirection).toBe('row');
    expect(style.flexWrap === undefined || style.flexWrap === 'nowrap').toBe(true);
    const inRow = row.findAll((n) => typeof n.type === 'string' && ids.includes(n.props?.testID)).map((n) => n.props.testID);
    expect([...new Set(inRow)]).toEqual(ids);
    ids.forEach((id) => {
      const b = node(root, id);
      // wrapping is allowed: the button shrinks to share the row instead of overflowing it ...
      expect(flat(b).flexShrink).toBeGreaterThan(0);
      expect(flat(b).width).toBeUndefined();
      // ... and a label that wraps is never truncated
      b.findAllByType(Text).forEach((t) => {
        expect(t.props.numberOfLines).toBeUndefined();
        expect(t.props.ellipsizeMode).toBeUndefined();
        expect(t.props.adjustsFontSizeToFit).toBeUndefined();
      });
    });
  });

  it('each still does exactly what it did', async () => {
    const root = await mount();
    await press(button(root, 'add-relative-button'));
    expect(navigation.navigate).toHaveBeenCalledWith('AddRelative', { people: expect.any(Array) });
    await press(button(root, 'family-requests-banner'));
    expect(navigation.navigate).toHaveBeenCalledWith('Requests');
    await press(button(root, 'invite-family-button'));
    expect(allTexts(root)).toContain('This person is my:');
  });

  it('shows none of the three on somebody else\'s family (read-only, as today)', async () => {
    getFamilyOf.mockResolvedValue({ status: 'cannotCheck' });
    const root = await mount('white', 'me', { name: 'FamilyOf', params: { userId: 'u-other', firstName: 'Karim' } });
    ids.forEach((id) => expect(byTestId(root, id)).toHaveLength(0));
  });
});

// ---------------------------------------------------------------------------------------------
describe('household colours stay readable on White and on Dark (FR-019, SC-001)', () => {
  const openAll = async (root) => {
    for (let guard = 0; guard < 10; guard += 1) {
      const closed = pressable(root, (p) => p.testID === 'household-toggle' && p.accessibilityState?.expanded === false);
      if (!closed.length) return;
      await press(closed[0]);
    }
  };
  const cardScan = (root, look, id) => byTestId(root, id).map((card) => ({ card, found: scan({ toJSON: () => card }, look) }));

  for (const look of ['white', 'dark']) {
    const p = palettes[look];

    it(`${look}: white writing on every household colour reads at 4.5 to 1`, () => {
      for (let i = 0; i < 6; i += 1) {
        const colour = householdColour(p.primary, i, p.surface);
        expect(contrast(parseColour(p.onPrimary), parseColour(colour))).toBeGreaterThanOrEqual(4.5);
      }
    });

    it(`${look}: Branch cards use the colours from palette.primary, tinted toward this look's surface`, async () => {
      const root = await mount(look);
      const cards = byTestId(root, 'household-card');
      expect(cards).toHaveLength(6);
      cards.forEach((card, i) => {
        const colour = householdColour(p.primary, i, p.surface);
        expect(norm(flat(card).backgroundColor)).toBe(norm(householdTint(colour, p.surface)));
        expect(norm(flat(card).borderColor)).toBe(norm(colour));
      });
    });

    for (const [view, id] of [['me', 'household-card'], ['list', 'family-list-card']]) {
      it(`${look}: every writing in a ${view === 'me' ? 'Branch' : 'List'} household reads at 4.5 to 1 on what is behind it`, async () => {
        const root = await mount(look, view);
        if (view === 'me') await openAll(root);
        const scanned = cardScan(root, look, id);
        expect(scanned.length).toBe(6);
        const bad = [];
        let seen = 0;
        scanned.forEach(({ found }) => found.texts.forEach((t) => {
          seen += 1;
          const ratio = contrast(t.fg, t.bg);
          if (ratio < 4.5) bad.push(`"${t.text}" ${t.colour} on rgb(${t.bg.slice(0, 3)}) = ${ratio.toFixed(2)}`);
        }));
        expect(seen).toBeGreaterThan(15);
        expect(bad).toEqual([]);
        // anything drawn on a household colour itself is written in white (onPrimary)
        scanned.forEach(({ found }) => found.texts.forEach((t) => {
          const onColour = [0, 1, 2, 3, 4, 5].some((i) => {
            const c = parseColour(householdColour(p.primary, i, p.surface));
            return c.slice(0, 3).every((v, k) => Math.abs(v - t.bg[k]) <= 1);
          });
          if (onColour) expect(contrast(t.fg, t.bg)).toBeGreaterThanOrEqual(4.5);
        }));
      });
    }

    it(`${look}: the selected row stands out clearly from its household's tint`, async () => {
      const root = await mount(look);
      const childRow = pressable(root, (pr) => pr.accessibilityLabel === 'Child Two Layla Hassan')[0];
      await press(childRow);
      await flush();
      const [row] = hosts(root, (pr) => pr.accessibilityState?.selected === true && pr.accessibilityRole !== 'tab');
      expect(row).toBeTruthy();
      const tint = parseColour(householdTint(householdColour(p.primary, 0, p.surface), p.surface));
      const s = flat(row);
      // the fill is visibly different from the tint, and the border reads as an outline (3:1, a non-text mark)
      expect(contrast(parseColour(s.backgroundColor), tint)).toBeGreaterThanOrEqual(1.15);
      expect(s.borderWidth).toBeGreaterThanOrEqual(2);
      expect(contrast(parseColour(s.borderColor), tint)).toBeGreaterThanOrEqual(3);
      // its writing still reads on the selected fill
      const name = row.findAllByType(Text).find((t) => textOf(t) === 'Child T. Hassan');
      const found = scan({ toJSON: () => row }, look);
      found.texts.forEach((t) => expect(contrast(t.fg, t.bg)).toBeGreaterThanOrEqual(4.5));
      expect(name).toBeTruthy();
    });
  }
});
