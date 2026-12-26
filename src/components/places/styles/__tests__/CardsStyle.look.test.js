/**
 * 082 T010 -- the Cards style beyond T009's behaviour tests: it registers itself as "Cards", and
 * every text and icon it draws reads at 4.5:1 on White and on Dark (FR-008), with its colours
 * from placesStyleColours (FR-007).
 */
jest.mock('@expo/vector-icons', () => {
  const { IconStub } = require('../../../../theme/testing/lookKit');
  return { Ionicons: IconStub, MaterialIcons: IconStub, FontAwesome: IconStub };
});

import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import cardsStyle from '../cards';
import CardsStyleList from '../cards/CardsStyleList';
import { getPlacesStyle, unregisterPlacesStyle, registerPlacesStyle } from '../registry';
import { buildPlacesTree, visibleRows } from '../../../../utils/placesTree';
import { scan, unreadable } from '../../../../theme/testing/lookKit';
import { placesStyleColours } from '../../../../theme/placesStyleColours';

global.IS_REACT_ACT_ENVIRONMENT = true;

const person = (userId, name, avatar, memoryCount, relations = ['family']) => ({ userId, name, avatar, memoryCount, relations });
const PLACES = [
  {
    id: 'p1',
    name: '10 Maple St',
    geography: { country: 'United States', countryCode: 'US', region: 'Kansas', city: 'Lenexa' },
    years: [
      { year: 2026, people: [person('me', 'Maya', null, 2, ['self']), person('a', 'Ann', null, 3), person('b', 'Bob', null, 1), person('c', 'Cy', null, 1)] },
      { year: 2021, people: [person('a', 'Ann', null, 1)] },
    ],
  },
  { id: 'p2', name: '12 Maple St', geography: { country: 'United States', countryCode: 'US', region: 'Kansas', city: 'Lenexa' }, years: [{ year: 2024, people: [person('a', 'Ann', null, 2)] }] },
];

const draw = (themeName) => {
  const tree = buildPlacesTree(PLACES, { button: 'everyone' });
  const openKeys = new Set(['c:US', 'c:US/r:Kansas', 'c:US/r:Kansas/t:Lenexa']);
  let r;
  act(() => {
    r = TestRenderer.create(
      <CardsStyleList
        tree={tree}
        rows={visibleRows(tree, openKeys)}
        openKeys={openKeys}
        onToggleGroup={jest.fn()}
        searching={false}
        openPlaceIds={new Set(['p1'])}
        onTogglePlaceOpen={jest.fn()}
        onPlacePress={jest.fn()}
        onYearPress={jest.fn()}
        themeName={themeName}
      />,
    );
  });
  return r;
};

describe('Cards style: registration and look (082 T010)', () => {
  afterAll(() => registerPlacesStyle(cardsStyle));

  it('registers itself as "Cards" with its list', () => {
    expect(cardsStyle).toEqual({ id: 'cards', label: 'Cards', List: CardsStyleList });
    expect(getPlacesStyle('cards')).toMatchObject({ id: 'cards', label: 'Cards', List: CardsStyleList });
    unregisterPlacesStyle('cards');
    expect(getPlacesStyle('cards').id).toBe('classic');
  });

  it.each(['white', 'dark'])('every text and icon reads at 4.5:1 on %s, on the style\'s own surfaces', (look) => {
    const r = draw(look);
    const found = scan(r, look);
    expect(found.texts.length).toBeGreaterThan(5);
    expect(unreadable(found, 4.5)).toEqual([]);
    const own = new Set(Object.values(placesStyleColours(look, 'cards')).map((c) => c.toLowerCase()));
    expect(own.has(String(found.backgrounds[0]).toLowerCase())).toBe(true); // the panel
  });
});
