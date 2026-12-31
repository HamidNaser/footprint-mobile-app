/**
 * 082 final-review fix round 1: circle column width, Cards deferral (ViewportTile), no Tree pin,
 * one-letter Tree initials, Cards meta row 44pt, Cards people count in the label.
 */
jest.mock('@expo/vector-icons', () => {
  const { IconStub } = require('../../../../theme/testing/lookKit');
  return { Ionicons: IconStub, MaterialIcons: IconStub, FontAwesome: IconStub };
});
jest.mock('../../../media/DerivativeImage', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { __esModule: true, default: (props) => ReactLib.createElement(View, { testID: 'derivative-image', style: props.style }) };
});
jest.mock('../../../media/ViewportLists', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { ViewportTile: ({ children }) => ReactLib.createElement(View, { testID: 'viewport-tile' }, children) };
});

import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { StyleSheet, Text } from 'react-native';
import TreeStyleList from '../tree/TreeStyleList';
import CardsStyleList from '../cards/CardsStyleList';
import { treeLook, YEAR_CIRCLES_WIDTH, circlesWidth, CIRCLE, RING, CIRCLE_OVERLAP } from '../tree/treeLook';
import { cardsLook } from '../cards/cardsLook';
import { buildPlacesTree, visibleRows, groupPlaceRuns } from '../../../../utils/placesTree';

global.IS_REACT_ACT_ENVIRONMENT = true;

const person = (userId, name, avatar, memoryCount, relations = ['family']) => ({ userId, name, avatar, memoryCount, relations });
const geo = { country: 'United States', countryCode: 'US', region: 'Kansas', city: 'Lenexa' };
const PLACES = [{
  id: 'p1', name: '10 Maple St', subtitle: '', geography: geo,
  years: [{ year: 2020, people: [
    person('v', 'Zed Viewer', null, 2, ['self']), person('a', 'Anna North', null, 6), person('b', 'Bob', null, 5),
    person('c', 'Cy', null, 3), person('d', 'Dee', null, 1),
  ] }],
}];
const props = (over = {}) => {
  const tree = buildPlacesTree(PLACES, { button: 'everyone' });
  const openKeys = new Set(['c:US', 'c:US/r:Kansas', 'c:US/r:Kansas/t:Lenexa']);
  const rows = visibleRows(tree, openKeys);
  return {
    tree, rows, drawnRows: groupPlaceRuns(rows), openKeys, searching: false, openPlaceIds: new Set(),
    onToggleGroup: jest.fn(), onTogglePlaceOpen: jest.fn(), onPlacePress: jest.fn(), onYearPress: jest.fn(),
    selectedPlaceId: null, pictures: [], credits: [], onShowCredits: jest.fn(), viewer: { id: 'v' },
    themeName: 'white', button: 'everyone', ...over,
  };
};
const render = (C, p) => { let r; act(() => { r = TestRenderer.create(<C {...p} />); }); return r; };
const host = (r, id) => r.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id)[0];
const textOf = (n) => n.findAllByType(Text).map((t) => [].concat(t.props.children).join('')).join('|');

describe('082 final fix 1', () => {
  it('Tree year circles column fits three circles and "+N"', () => {
    const need = 4 * (CIRCLE + 2 * RING) - 3 * CIRCLE_OVERLAP;
    expect(circlesWidth(4)).toBe(need);
    expect(StyleSheet.flatten(treeLook('white').s.yearCircles).width).toBeGreaterThanOrEqual(need);
    expect(YEAR_CIRCLES_WIDTH).toBeGreaterThanOrEqual(84);
  });

  it('Cards addresses (closed and open) are deferred by a ViewportTile, as Tree and Classic are', () => {
    const r = render(CardsStyleList, props({ openPlaceIds: new Set() }));
    const tile = r.root.findAll((n) => n.props.testID === 'viewport-tile')[0];
    expect(tile).toBeTruthy();
    expect(tile.findAll((n) => n.props.testID === 'cards-photo-p1').length).toBeGreaterThan(0);
    const r2 = render(CardsStyleList, props({ openPlaceIds: new Set(['p1']) }));
    const tile2 = r2.root.findAll((n) => n.props.testID === 'viewport-tile')[0];
    expect(tile2.findAll((n) => n.props.testID === 'cards-photo-p1').length).toBeGreaterThan(0);
  });

  it('Tree address rows draw no pin, closed or open', () => {
    for (const open of [new Set(), new Set(['p1'])]) {
      const r = render(TreeStyleList, props({ openPlaceIds: open }));
      const pins = r.root.findAll((n) => n.type === 'Icon' && /location|pin/.test(n.props.name));
      expect(pins).toHaveLength(0);
    }
  });

  it('Tree circles show one letter for a person without a photo', () => {
    const r = render(TreeStyleList, props({ openPlaceIds: new Set(['p1']) }));
    const circles = host(r, 'tree-circles-p1').findAll((n) => typeof n.type === 'string' && n.props.testID === 'tree-circle');
    expect(textOf(circles[0])).toBe('Z');
    expect(textOf(circles[1])).toBe('A');
  });

  it('Cards open card: faces | city row is at least 44 tall, and the label names the people', () => {
    const r = render(CardsStyleList, props({ openPlaceIds: new Set(['p1']) }));
    expect(StyleSheet.flatten(host(r, 'cards-meta-p1').props.style).minHeight).toBeGreaterThanOrEqual(44);
    expect(host(r, 'cards-place-p1').props.accessibilityLabel).toMatch(/, 5 people$/);
    const closed = render(CardsStyleList, props());
    expect(host(closed, 'cards-place-p1').props.accessibilityLabel).not.toMatch(/people/);
  });
});
