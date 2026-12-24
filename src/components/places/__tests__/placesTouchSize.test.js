/**
 * 079 T029 -- every row Layla can tap on the phone is at least 44 points tall (FR-020, US3
 * acceptance 3, research R6).
 *
 * Three kinds of tappable row: a location row (country, state or city -- PlaceGroupHeader), a
 * place row (the PlaceCard row) and a year row (the selected place's years). Jest has no layout
 * engine, so the test reads the `minHeight` each tappable row asks for. A row whose contents
 * happen to be tall today (a picture) is not enough: the row itself must ask for 44, so a later
 * change to its contents cannot shrink the touch target.
 */
jest.mock('@expo/vector-icons', () => {
  const { IconStub } = require('../../../theme/testing/lookKit');
  return { Ionicons: IconStub, MaterialIcons: IconStub, FontAwesome: IconStub };
});

jest.mock('../../media/DerivativeImage', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { __esModule: true, default: (props) => ReactLib.createElement(View, { testID: 'derivative-image', style: props.style }) };
});

import React from 'react';
import { StyleSheet } from 'react-native';
import { renderLook, unmountAll } from '../../../theme/testing/lookKit';
import PlaceCard from '../PlaceCard';
import PlaceGroupHeader from '../PlaceGroupHeader';

global.IS_REACT_ACT_ENVIRONMENT = true;

afterEach(unmountAll);

const TOUCH = 44;
const LOOKS = ['white', 'dark'];

const flat = (n) => StyleSheet.flatten(n.props.style) || {};
/** The host node with this testID that can be tapped (the pressable's own host view). */
const tappable = (tree, id) => {
  const hosts = tree.root.findAll((n) => n.props.testID === id && typeof n.type === 'string');
  expect(hosts.length).toBeGreaterThan(0);
  return hosts[0];
};

const person = (userId) => ({ userId, name: userId.toUpperCase(), avatar: `https://example.test/${userId}.jpg`, memoryCount: 1, relations: ['family'] });
const node = {
  kind: 'place',
  key: 'p:p1',
  place: { id: 'p1', name: 'Maple House', years: [] },
  count: 16,
  years: [
    { year: 2026, count: 8, people: [person('a'), person('b')] },
    { year: 2025, count: 5, people: [person('a')] },
    { year: 2024, count: 3, people: [] },
  ],
  contributors: { shown: [person('a'), person('b')], total: 2 },
  photos: [{ type: 'drawing', drawing: 'house' }],
};

describe.each(LOOKS)('079 T029 every tappable row is at least 44 points tall (%s, FR-020)', (look) => {
  it.each([
    ['country', 0, 'US'],
    ['state', 1, undefined],
    ['city', 2, undefined],
  ])('a %s row (location row) asks for minHeight >= 44', async (type, level, countryCode) => {
    const tree = await renderLook(
      <PlaceGroupHeader testID="g" name="Somewhere" count={3} level={level} type={type} countryCode={countryCode} onPress={() => {}} />,
      look,
    );
    const row = tappable(tree, 'g');
    expect(typeof row.props.onClick === 'function' || typeof row.props.onPress === 'function' || row.props.accessibilityRole === 'button').toBe(true);
    expect(flat(row).minHeight).toBeGreaterThanOrEqual(TOUCH);
  });

  it.each([false, true])('a place row asks for minHeight >= 44 (selected: %s)', async (isSelected) => {
    const tree = await renderLook(
      <PlaceCard node={node} isSelected={isSelected} onPress={() => {}} onYearPress={() => {}} />, look,
    );
    expect(flat(tappable(tree, 'place-card-p1')).minHeight).toBeGreaterThanOrEqual(TOUCH);
  });

  it('every year row of the selected place asks for minHeight >= 44', async () => {
    const tree = await renderLook(
      <PlaceCard node={node} isSelected onPress={() => {}} onYearPress={() => {}} />, look,
    );
    [2026, 2025, 2024].forEach((year) => {
      const s = flat(tappable(tree, `place-year-p1-${year}`));
      expect([year, s.minHeight >= TOUCH]).toEqual([year, true]);
    });
  });
});
