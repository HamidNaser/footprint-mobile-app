/**
 * 084 T017 -- one screen's section of the Screen styles picker (FR-002, US1).
 * Heading "<NAME> SCREEN"; a Classic row and a New row (the registry's Preview, not touchable,
 * hidden from screen readers); "In use" on the row in use; picking saves nothing; the button
 * saves only this screen; a failed save says which style is kept.
 */
jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text } = require('react-native');
  const Icon = ({ name }) => ReactLib.createElement(Text, null, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});

let mockUser = { id: 'u-owner' };
jest.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser }),
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { StyleSheet, Text } from 'react-native';

import ScreenSection from '../ScreenSection';
import { ScreenStylesService } from '../../../services/ScreenStylesService';
import { registerNewScreenForTests } from '../../registry';
import { LookProvider } from '../../../theme/LookProvider';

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

const previewProps = [];
const FakePreview = (props) => { previewProps.push(props); return <Text testID="fake-preview" style={{ color: 'red' }}>new</Text>; };

let undo;
let listener;
const mounted = [];
const render = async (screen = 'home') => {
  let tree;
  await act(async () => {
    tree = renderer.create(<LookProvider initialLook="white"><ScreenSection screen={screen} /></LookProvider>);
  });
  await flush();
  mounted.push(tree);
  return tree;
};

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = { id: 'u-owner' };
  undo = registerNewScreenForTests('home', { Screen: () => null, Preview: FakePreview });
  ScreenStylesService.getCachedScreenStyle.mockImplementation(() => 'classic');
  ScreenStylesService.addListener.mockImplementation((fn) => { listener = fn; return () => {}; });
});
afterEach(() => {
  act(() => { mounted.splice(0).forEach((t) => t.unmount()); });
  undo();
});

describe('ScreenSection', () => {
  it('shows the heading, both rows, and "In use" on Classic', async () => {
    const tree = await render('home');
    expect(allText(tree.root)).toContain('HOME SCREEN');
    expect(allText(tree.root)).toContain('Classic');
    expect(allText(tree.root)).toContain('New');
    expect(allText(tree.root)).toContain("Today's screen");
    expect(has(tree, 'screen-styles-home-in-use-classic')).toBe(true);
    expect(has(tree, 'screen-styles-home-in-use-new')).toBe(false);
    expect(ScreenStylesService.getCachedScreenStyle).toHaveBeenCalledWith('u-owner', 'home');
  });

  it('draws the registry Preview in a 74 x 104 box that is not touchable and hidden from readers', async () => {
    const tree = await render('home');
    const box = host(tree, 'screen-styles-home-preview-new');
    expect(box.props.pointerEvents).toBe('none');
    expect(box.props.accessibilityElementsHidden).toBe(true);
    expect(box.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(flat(box)).toMatchObject({ width: 74, height: 104 });
    expect(box.findAll((n) => n.props.testID === 'fake-preview').length).toBeGreaterThan(0);
    expect(flat(host(tree, 'screen-styles-home-preview-classic'))).toMatchObject({ width: 74, height: 104 });
  });

  it('gives the Preview its width and height (contract 2)', async () => {
    previewProps.length = 0;
    await render('home');
    expect(previewProps.length).toBeGreaterThan(0);
    expect(previewProps[0]).toEqual({ width: 74, height: 104 });
  });

  it('turns the button off when nobody is signed in', async () => {
    mockUser = null;
    const tree = await render('home');
    await press(any(tree, 'screen-styles-home-option-new'));
    expect(host(tree, 'screen-styles-home-use').props.accessibilityState.disabled).toBe(true);
  });

  it('picking saves nothing, and the button is off until the pick differs from what is in use', async () => {
    const tree = await render('home');
    expect(host(tree, 'screen-styles-home-use').props.accessibilityState.disabled).toBe(true);
    await press(any(tree, 'screen-styles-home-option-new'));
    expect(host(tree, 'screen-styles-home-option-new').props.accessibilityState.selected).toBe(true);
    expect(ScreenStylesService.saveScreenStyle).not.toHaveBeenCalled();
    expect(host(tree, 'screen-styles-home-use').props.accessibilityState.disabled).toBe(false);
    expect(flat(host(tree, 'screen-styles-home-use')).minHeight).toBeGreaterThanOrEqual(44);
  });

  it('saves only this screen and moves "In use"', async () => {
    const tree = await render('home');
    await press(any(tree, 'screen-styles-home-option-new'));
    await press(any(tree, 'screen-styles-home-use'));
    expect(ScreenStylesService.saveScreenStyle).toHaveBeenCalledTimes(1);
    expect(ScreenStylesService.saveScreenStyle).toHaveBeenCalledWith('u-owner', 'home', 'new');
    expect(has(tree, 'screen-styles-home-in-use-new')).toBe(true);
    expect(has(tree, 'screen-styles-home-in-use-classic')).toBe(false);
    expect(has(tree, 'screen-styles-home-message')).toBe(false);
  });

  it('says which style is kept when saving fails', async () => {
    ScreenStylesService.saveScreenStyle.mockRejectedValueOnce(new Error('offline'));
    const tree = await render('home');
    await press(any(tree, 'screen-styles-home-option-new'));
    await press(any(tree, 'screen-styles-home-use'));
    expect(allText(host(tree, 'screen-styles-home-message')).pop())
      .toBe('Your choice could not be saved. Home keeps the Classic style. Please try again.');
    expect(has(tree, 'screen-styles-home-in-use-classic')).toBe(true);
  });

  it('names New when New is in use and the save fails', async () => {
    ScreenStylesService.getCachedScreenStyle.mockImplementation(() => 'new');
    ScreenStylesService.saveScreenStyle.mockRejectedValueOnce(new Error('offline'));
    const tree = await render('home');
    await press(any(tree, 'screen-styles-home-option-classic'));
    await press(any(tree, 'screen-styles-home-use'));
    expect(allText(host(tree, 'screen-styles-home-message')).pop())
      .toBe('Your choice could not be saved. Home keeps the New style. Please try again.');
  });

  it('follows the service when another device changes the style', async () => {
    const tree = await render('home');
    ScreenStylesService.getCachedScreenStyle.mockImplementation(() => 'new');
    await act(async () => { listener(); });
    expect(has(tree, 'screen-styles-home-in-use-new')).toBe(true);
  });

  it('uses the screen label for other screens', async () => {
    const tree = await render('timeline');
    expect(allText(tree.root)).toContain('TIMELINE SCREEN');
    expect(has(tree, 'screen-styles-timeline-use')).toBe(true);
  });
});

// 111 T004: OptionRow `note`.
describe('OptionRow note (111 T004)', () => {
  const OptionRow = require('../OptionRow').default;
  const { screenStyleColours } = require('../../../theme/screenStyleColours');
  const mountRow = (props) => {
    let tree;
    act(() => {
      tree = renderer.create(
        <LookProvider initialLook="white"><OptionRow rowTestID="r" label="Elegant family cards" onPress={() => {}} {...props} /></LookProvider>,
      );
    });
    mounted.push(tree);
    return tree;
  };

  it('draws a secondary-colour help line under the label, framed or not', () => {
    const framed = { row: '#fff', rowLine: '#ccc', c: '#d3a477', text: '#222' };
    [undefined, framed].forEach((f) => {
      const tree = mountRow({ note: 'Framed family groups', framed: f });
      expect(allText(tree.root)).toEqual(['Elegant family cards', 'Framed family groups']);
      const note = tree.root.findAllByType(Text).find((n) => textOf(n) === 'Framed family groups');
      expect(flat(note).color).toBe(screenStyleColours('white').panel.secondary);
    });
  });

  it('without a note draws only the label', () => {
    expect(allText(mountRow({ framed: undefined }).root)).toEqual(['Elegant family cards']);
    expect(allText(mountRow({ framed: { row: '#fff', rowLine: '#ccc', c: '#d3a477', text: '#222' } }).root)).toEqual(['Elegant family cards']);
  });
});
