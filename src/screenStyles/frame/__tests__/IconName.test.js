// 110 T007 (FR-015): the name label shown while an icon is held; White and Dark.
import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { screenStyleColours } from '../../../theme/screenStyleColours';
import { contrast, parseColour } from '../../../theme/testing/lookKit';

let mockLook = 'white';

jest.mock('../../../theme/LookProvider', () => ({ useLook: () => ({ look: mockLook }) }));

const { IconName, useIconName } = require('../IconName');

const mount = (el) => {
  let tree;
  act(() => { tree = renderer.create(el); });
  return tree;
};
const flat = (style) => Object.assign({}, ...[].concat(style).flat(Infinity).filter(Boolean));
const host = (tree) => tree.root.findAll((n) => n.props.testID === 'frame-icon-name' && typeof n.type === 'string')[0];

describe.each(['white', 'dark'])('IconName (%s)', (look) => {
  beforeEach(() => { mockLook = look; });

  it('draws nothing when not visible', () => {
    const tree = mount(<IconName visible={false} label="Events" />);
    expect(host(tree)).toBeUndefined();
  });

  it('shows the label text while visible, hidden from accessibility', () => {
    const tree = mount(<IconName visible label="Events" />);
    const node = host(tree);
    expect(node.props.accessibilityElementsHidden).toBe(true);
    expect(node.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(tree.root.findByType(Text).props.children).toBe('Events');
  });

  it('sets a text colour that meets 4.5:1 on its fill', () => {
    const { panel } = screenStyleColours(look);
    const tree = mount(<IconName visible label="Filter" />);
    // 110 final review fix 1: the fill is on the visible box inside the wide band.
    const box = tree.root.findAll((n) => n.props.testID === 'frame-icon-name-box' && typeof n.type === 'string')[0];
    const fill = flat(box.props.style).backgroundColor;
    const text = flat(tree.root.findByType(Text).props.style).color;
    expect(fill).toBe(panel.solid);
    expect(text).toBe(panel.text);
    expect(contrast(parseColour(text), parseColour(fill))).toBeGreaterThanOrEqual(4.5);
  });

  // 110 T008: a right-hand header item holds its label to its own right edge (stays on screen).
  it('centres under the icon by default; align="end" holds it to the right edge', () => {
    expect(flat(host(mount(<IconName visible label="Events" />)).props.style)).toMatchObject({ alignSelf: 'center', top: '100%' });
    const end = flat(host(mount(<IconName visible label="My Profile" align="end" />)).props.style);
    expect(end).toMatchObject({ right: 0, top: '100%' });
    expect(end.alignSelf).toBeUndefined();
  });

  // 110 final review fix 1: on iOS/Android an absolute child with no width is held to its
  // parent's width (a 32pt icon column), so "Notifications" was cut to "N…". The label sits in a
  // wide band instead; the visible box inside is only as wide as its text.
  it('draws the label inside a band wide enough for a long name, aligned per `align`', () => {
    const centre = flat(host(mount(<IconName visible label="Notifications" />)).props.style);
    expect(centre.position).toBe('absolute');
    expect(centre.width).toBeGreaterThanOrEqual(140);
    expect(centre).toMatchObject({ alignItems: 'center', alignSelf: 'center' });
    const end = flat(host(mount(<IconName visible label="Notifications" align="end" />)).props.style);
    expect(end.width).toBeGreaterThanOrEqual(140);
    expect(end).toMatchObject({ right: 0, alignItems: 'flex-end' });
    const tree = mount(<IconName visible label="Notifications" />);
    const box = tree.root.findAll((n) => n.props.testID === 'frame-icon-name-box' && typeof n.type === 'string')[0];
    expect(flat(box.props.style).position).toBeUndefined();
    expect(flat(box.props.style).width).toBeUndefined();
  });

  it('useIconName: shown while held, hidden on release', () => {
    let api;
    const Probe = () => { api = useIconName(); return null; };
    mount(<Probe />);
    expect(api.visible).toBe(false);
    act(() => api.handlers.onLongPress());
    expect(api.visible).toBe(true);
    act(() => api.handlers.onPressOut());
    expect(api.visible).toBe(false);
  });
});
