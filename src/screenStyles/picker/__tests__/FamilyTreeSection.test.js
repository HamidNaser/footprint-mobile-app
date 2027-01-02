/**
 * 111 T012 -- Settings › Screen styles › "Family tree style" (FR-019, FR-020, US3-1, US3-6).
 *
 * The Family section offers exactly two rows, A "Elegant family cards" (note "Framed family
 * groups") and B "Open family tree" (note "Unframed groups with separators"), each with a live
 * preview of the real Branch drawing (`NewBranch` with that `look`, invented people, not touchable,
 * hidden from screen readers). No Classic, no today's New, no third choice. Picking saves nothing;
 * "Use this style" saves through `FamilyTreeStyleService.save(signed-in id, value)`; "✓ In use"
 * marks the one in use, which is announced as selected. Nothing goes to the server.
 */
jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text } = require('react-native');
  const Icon = ({ name }) => ReactLib.createElement(Text, null, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
  useFocusEffect: () => {},
}));

let mockUser = { id: 'u-owner' };
jest.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser }),
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { StyleSheet, Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import FamilyTreeSection from '../FamilyTreeSection';
import NewBranch from '../../family/NewBranch';
import { FamilyTreeStyleService, FAMILY_TREE_STYLE_KEY } from '../../family/familyTreeStyle';
import { ScreenStylesService } from '../../../services/ScreenStylesService';
import { LookProvider } from '../../../theme/LookProvider';
import { screenStyleColours } from '../../../theme/screenStyleColours';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (node) =>
  [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
const allText = (node) => node.findAllByType(Text).map(textOf);
const host = (tree, id) => tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id)[0];
const any = (tree, id) => tree.root.findAll((n) => n.props.testID === id)[0];
const has = (tree, id) => !!host(tree, id);
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const press = async (node) => { await act(async () => { node.props.onPress(); }); await flush(); };
const flat = (node) => StyleSheet.flatten(node.props.style) || {};
const rowIds = (tree) => tree.root
  .findAll((n) => typeof n.type === 'string' && /^screen-styles-family-option-/.test(n.props.testID ?? ''))
  .map((n) => n.props.testID);

const mounted = [];
const render = async (look = 'white') => {
  let tree;
  await act(async () => {
    tree = renderer.create(<LookProvider initialLook={look}><FamilyTreeSection /></LookProvider>);
  });
  await flush();
  mounted.push(tree);
  return tree;
};

beforeEach(async () => {
  jest.clearAllMocks();
  mockUser = { id: 'u-owner' };
  await AsyncStorage.clear();
  FamilyTreeStyleService.resetForTests();
});
afterEach(() => {
  act(() => { mounted.splice(0).forEach((t) => t.unmount()); });
});

describe('FamilyTreeSection: what is on it (FR-019, US3-1)', () => {
  it('is titled "Family tree style" under the page\'s FAMILY SCREEN heading', async () => {
    const tree = await render();
    const texts = allText(tree.root);
    expect(texts).toContain('FAMILY SCREEN');
    expect(texts).toContain('Family tree style');
    expect(texts.indexOf('FAMILY SCREEN')).toBeLessThan(texts.indexOf('Family tree style'));
  });

  it('says "Kept on this phone" right under the title, as a plain line (111-Q1 option A)', async () => {
    // The page's general text says choices follow you to other devices; this pick does not.
    const tree = await render();
    const texts = allText(tree.root);
    expect(texts).toContain('Kept on this phone');
    expect(texts.indexOf('Kept on this phone')).toBe(texts.indexOf('Family tree style') + 1);
    const line = tree.root.findAllByType(Text).find((t) => textOf(t) === 'Kept on this phone');
    expect(line.props.accessibilityRole).toBeUndefined();
  });

  it('lists exactly two rows, with those words, A first', async () => {
    const tree = await render();
    expect(rowIds(tree)).toEqual(['screen-styles-family-option-cards', 'screen-styles-family-option-open']);
    const cards = allText(host(tree, 'screen-styles-family-option-cards'));
    const open = allText(host(tree, 'screen-styles-family-option-open'));
    expect(cards).toEqual(expect.arrayContaining(['Elegant family cards', 'Framed family groups']));
    expect(open).toEqual(expect.arrayContaining(['Open family tree', 'Unframed groups with separators']));
  });

  it('offers no Classic, no today\'s New and no third choice', async () => {
    const tree = await render();
    const texts = allText(tree.root);
    expect(texts).not.toContain('Classic');
    expect(texts).not.toContain('New');
    expect(texts).not.toContain("Today's screen");
    expect(any(tree, 'screen-styles-family-option-classic')).toBeUndefined();
    expect(any(tree, 'screen-styles-family-option-new')).toBeUndefined();
    expect(rowIds(tree)).toHaveLength(2);
  });

  it('draws a live Branch preview in each look, not touchable, hidden from screen readers', async () => {
    const tree = await render();
    ['cards', 'open'].forEach((id) => {
      const box = host(tree, `screen-styles-family-preview-${id}`);
      expect(box).toBeDefined();
      expect(box.props.pointerEvents).toBe('none');
      expect(box.props.accessibilityElementsHidden).toBe(true);
      expect(box.props.importantForAccessibility).toBe('no-hide-descendants');
      expect(flat(box)).toMatchObject({ width: 74, height: 104, borderRadius: 8, borderWidth: 1 });
      // The real Branch drawing, with invented people, inside the preview box.
      const branch = any(tree, `screen-styles-family-preview-${id}`).findAllByType(NewBranch);
      expect(branch).toHaveLength(1);
      expect(branch[0].props.look).toBe(id);
      expect(box.findAll((n) => typeof n.type === 'string' && n.props.testID === 'new-household').length).toBeGreaterThanOrEqual(1);
    });
  });

  it('draws the rows, notes and "Use this style" with the page\'s picker look', async () => {
    const tree = await render();
    const k = screenStyleColours('white');
    expect(flat(host(tree, 'screen-styles-family-option-cards'))).toMatchObject({
      backgroundColor: k.picker.row, borderRadius: 12, borderWidth: 2, borderColor: k.te.chosenEdge,
    });
    expect(flat(host(tree, 'screen-styles-family-option-open'))).toMatchObject({ borderWidth: 1, borderColor: k.picker.rowLine });
    const use = host(tree, 'screen-styles-family-use');
    expect(flat(use)).toMatchObject({ backgroundColor: k.te.chosenEdge, opacity: 0.4 });
    tree.root.findAllByType(Text).forEach((t) => expect(flat(t).color).toBeDefined());
  });
});

describe('FamilyTreeSection: "In use" and picking (FR-020, US3-6)', () => {
  it('marks A in use when nothing is saved, announced as selected, not by colour alone', async () => {
    const tree = await render();
    expect(has(tree, 'screen-styles-family-in-use-cards')).toBe(true);
    expect(has(tree, 'screen-styles-family-in-use-open')).toBe(false);
    expect(allText(host(tree, 'screen-styles-family-in-use-cards'))).toContain('\u2713 In use');
    const cards = host(tree, 'screen-styles-family-option-cards');
    const open = host(tree, 'screen-styles-family-option-open');
    expect(cards.props.accessibilityState).toEqual({ selected: true });
    expect(open.props.accessibilityState).toEqual({ selected: false });
    // 111 final review: the help line is read aloud too.
    expect(cards.props.accessibilityLabel).toBe('Elegant family cards, Framed family groups, in use');
    expect(open.props.accessibilityLabel).toBe('Open family tree, Unframed groups with separators');
  });

  it('marks the saved B in use', async () => {
    await AsyncStorage.setItem(FAMILY_TREE_STYLE_KEY, JSON.stringify({ 'u-owner': 'open' }));
    const tree = await render();
    expect(has(tree, 'screen-styles-family-in-use-open')).toBe(true);
    expect(has(tree, 'screen-styles-family-in-use-cards')).toBe(false);
  });

  it('the whole row is the tap target; picking saves nothing and turns the button on', async () => {
    const save = jest.spyOn(FamilyTreeStyleService, 'save');
    const tree = await render();
    expect(host(tree, 'screen-styles-family-use').props.accessibilityState.disabled).toBe(true);
    await press(any(tree, 'screen-styles-family-option-open'));
    expect(save).not.toHaveBeenCalled();
    expect(host(tree, 'screen-styles-family-option-open').props.accessibilityState).toEqual({ selected: true });
    expect(has(tree, 'screen-styles-family-in-use-cards')).toBe(true);
    expect(host(tree, 'screen-styles-family-use').props.accessibilityState.disabled).toBe(false);
    save.mockRestore();
  });

  it('"Use this style" saves open for the signed-in account, moves "In use", and sends nothing to the server', async () => {
    const save = jest.spyOn(FamilyTreeStyleService, 'save');
    const tree = await render();
    await press(any(tree, 'screen-styles-family-option-open'));
    await press(any(tree, 'screen-styles-family-use'));
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith('u-owner', 'open');
    expect(FamilyTreeStyleService.get('u-owner')).toBe('open');
    expect(JSON.parse(await AsyncStorage.getItem(FAMILY_TREE_STYLE_KEY))).toEqual({ 'u-owner': 'open' });
    expect(has(tree, 'screen-styles-family-in-use-open')).toBe(true);
    expect(has(tree, 'screen-styles-family-in-use-cards')).toBe(false);
    expect(host(tree, 'screen-styles-family-option-open').props.accessibilityState).toEqual({ selected: true });
    expect(host(tree, 'screen-styles-family-option-open').props.accessibilityLabel).toBe('Open family tree, Unframed groups with separators, in use');
    expect(host(tree, 'screen-styles-family-use').props.accessibilityState.disabled).toBe(true);
    // Phone only: the account's Classic/New screen styles are not written.
    expect(ScreenStylesService.saveScreenStyle).not.toHaveBeenCalled();
    save.mockRestore();
  });

  it('a failed save says so and keeps the previous style in use', async () => {
    const save = jest.spyOn(FamilyTreeStyleService, 'save').mockRejectedValue(new Error('disk'));
    const tree = await render();
    await press(any(tree, 'screen-styles-family-option-open'));
    await press(any(tree, 'screen-styles-family-use'));
    expect(allText(host(tree, 'screen-styles-family-message')).pop())
      .toBe('Your choice could not be saved. Family keeps the Elegant family cards style. Please try again.');
    expect(has(tree, 'screen-styles-family-in-use-cards')).toBe(true);
    save.mockRestore();
  });

  it('with nobody signed in the button stays off', async () => {
    mockUser = null;
    const tree = await render();
    await press(any(tree, 'screen-styles-family-option-open'));
    expect(host(tree, 'screen-styles-family-use').props.accessibilityState.disabled).toBe(true);
  });

  it.each(['white', 'dark'])('draws in %s', async (look) => {
    const tree = await render(look);
    const k = screenStyleColours(look);
    expect(flat(host(tree, 'screen-styles-family-option-cards')).backgroundColor).toBe(k.picker.row);
  });
});
