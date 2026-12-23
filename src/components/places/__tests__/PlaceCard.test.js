/**
 * 077 T034 -- the place card on the phone (FR-005, FR-008 to FR-010, FR-019, FR-024, FR-026).
 * The card takes the tree's place node (placesTree.buildPlacesTree), so what it shows is what the
 * tree worked out for the selected chip.
 */
jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text } = require('react-native');
  const Icon = ({ name }) => ReactLib.createElement(Text, { testID: `icon-${name}` }, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});

jest.mock('../../media/DerivativeImage', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: (props) => ReactLib.createElement(View, {
      testID: 'derivative-image', style: props.style, media: props.media, onStateChange: props.onStateChange,
    }),
  };
});

import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Image, Text } from 'react-native';
import PlaceCard from '../PlaceCard';
import { placeDrawing } from '../../../assets/places';

global.IS_REACT_ACT_ENVIRONMENT = true;

const person = (userId, name, avatar, memoryCount = 1, relations = ['family']) => ({ userId, name, avatar, memoryCount, relations });
const face = (n) => `https://example.test/avatars/${n}.jpg`;

const place = {
  id: 'p1',
  name: '11759 Monrovia Street, the long house by the creek at the end of the road',
  subtitle: 'Lenexa, Kansas',
  geography: { country: 'United States', countryCode: 'US', region: 'Kansas', city: 'Lenexa' },
  years: [],
};
const people = [
  person('h', 'Hana', face('h'), 6),
  person('s', 'Sami', face('s'), 4),
  person('l', 'Lina', null, 3),
  person('o', null, null, 2),
  person('y', 'Yusuf', face('y'), 1),
  person('z', 'Zaid', face('z'), 1),
];
const node = (over = {}) => ({
  kind: 'place',
  key: 'p:p1',
  place,
  count: 16,
  years: [
    { year: 2026, faces: [face('o')], count: 1, people: [person('o', 'Omar', face('o'), 1)] },
    { year: 2025, faces: [face('h')], count: 3, people: [person('h', 'Hana', face('h'), 2), person('l', 'Lina', null, 1)] },
  ],
  contributors: { shown: people.slice(0, 4), total: 6, people },
  photos: [
    { type: 'cover', url: 'https://cdn.test/cover.jpg' },
    { type: 'picture', role: 'venue', url: 'https://cdn.test/venue.jpg', picture: {} },
    { type: 'drawing', drawing: 'house' },
  ],
  ...over,
});

const render = (props = {}) => {
  let r;
  act(() => {
    r = TestRenderer.create(
      <PlaceCard node={node()} isSelected={false} onPress={() => {}} onYearPress={() => {}} {...props} />,
    );
  });
  return r;
};
const textOf = (t) => [].concat(t.props.children).join('');
const texts = (r) => r.root.findAllByType(Text).map(textOf);
const byId = (r, id) => r.root.findAll((n) => n.props.testID === id && typeof n.type !== 'string').pop();
const pressable = (r, id) => r.root.findAll((n) => n.props.testID === id && typeof n.props.onPress === 'function').pop();

describe('PlaceCard (077)', () => {
  it('shows the full name, never cut off (FR-005, edge case: long names wrap)', () => {
    const r = render();
    const name = r.root.findAllByType(Text).find((t) => textOf(t) === place.name);
    expect(name).toBeTruthy();
    expect(name.props.numberOfLines).toBeUndefined();
  });

  it('shows the memory count and never repeats the city or state', () => {
    const t = texts(render());
    expect(t).toContain('16 memories');
    expect(t.some((x) => x.includes('Lenexa') || x.includes('Kansas'))).toBe(false);
  });

  it('shows four faces, "+2" and "6 people", stacked under the name on the phone (FR-009, FR-026)', () => {
    const r = render();
    const textColumn = byId(r, 'place-card-text-p1');
    const faces = byId(r, 'place-card-faces-p1');
    expect(textColumn).toBeTruthy();
    expect(faces).toBeTruthy();
    // The faces live inside the text column, after the name: under it, not beside it.
    const order = textColumn.findAll((n) => typeof n.type !== 'string' && (n === faces || (n.type === Text && textOf(n) === place.name)));
    expect(order[0].type).toBe(Text);
    expect(order[order.length - 1]).toBe(faces);
    expect(faces.findAllByType(Image).map((i) => i.props.source.uri)).toEqual([face('h'), face('s')]);
    const faceTexts = faces.findAllByType(Text).map(textOf);
    expect(faceTexts).toContain('+2');
    expect(texts(r)).toContain('6 people');
  });

  it('a person with no photo is a round initial badge, and no name and no photo is "?" (FR-010, edge case)', () => {
    const faceTexts = byId(render(), 'place-card-faces-p1').findAllByType(Text).map(textOf);
    expect(faceTexts).toContain('L');
    expect(faceTexts).toContain('?');
  });

  it('says "1 person" for one, and shows no "+N" when four or fewer', () => {
    const r = render({ node: node({ contributors: { shown: [people[0]], total: 1, people: [people[0]] } }) });
    expect(texts(r)).toContain('1 person');
    expect(texts(r).some((x) => /^\+\d/.test(x))).toBe(false);
  });

  it('a face whose photo fails falls back to the initial badge', () => {
    const r = render();
    const faces = () => byId(r, 'place-card-faces-p1');
    act(() => faces().findAllByType(Image)[0].props.onError());
    expect(faces().findAllByType(Image).map((i) => i.props.source.uri)).toEqual([face('s')]);
    expect(faces().findAllByType(Text).map(textOf)).toContain('H');
  });

  it('draws the chip photo first, and a failed picture falls back to the next in order (FR-019, FR-024)', () => {
    const r = render();
    const photo = () => byId(r, 'place-card-photo-p1').findAllByType(Image);
    expect(photo().map((i) => i.props.source.uri)).toEqual(['https://cdn.test/cover.jpg']);
    act(() => photo()[0].props.onError());
    expect(photo().map((i) => i.props.source.uri)).toEqual(['https://cdn.test/venue.jpg']);
    act(() => photo()[0].props.onError());
    expect(photo()).toHaveLength(1);
    expect(photo()[0].props.source).toBe(placeDrawing('house'));
  });

  it('a place with no photo shows a drawing, never a letter (FR-018, edge case)', () => {
    const r = render({ node: node({ photos: [{ type: 'drawing', drawing: 'generic' }] }) });
    const photo = byId(r, 'place-card-photo-p1');
    expect(photo.findAllByType(Image)[0].props.source).toBe(placeDrawing('generic'));
    expect(photo.findAllByType(Text).some((t) => /[A-Za-z]/.test(textOf(t)))).toBe(false);
  });

  it('a cover is a media item (the Hub shape) and is drawn with DerivativeImage', () => {
    const r = render({ node: node({ photos: [{ type: 'cover', url: { id: 'm1', thumbnailUrl: 'x' } }, { type: 'drawing', drawing: 'generic' }] }) });
    expect(byId(r, 'place-card-photo-p1').findAll((n) => n.props.testID === 'derivative-image').length).toBeGreaterThan(0);
  });

  it.each(['unavailable', 'loadFailed', 'failed', 'uploadFailed'])(
    'a media cover that reports %s falls to the venue picture, then the drawing (FR-024)',
    (status) => {
      const r = render({
        node: node({
          photos: [
            { type: 'cover', url: { id: 'm1', thumbnailUrl: 'https://cdn.test/m1-t.jpg' } },
            { type: 'picture', role: 'venue', url: 'https://cdn.test/venue.jpg', picture: {} },
            { type: 'drawing', drawing: 'house' },
          ],
        }),
      });
      const photo = () => byId(r, 'place-card-photo-p1');
      const media = () => photo().findAll((n) => typeof n.type !== 'string' && n.props.testID === 'derivative-image' && typeof n.props.onStateChange === 'function');
      expect(media()).toHaveLength(1);
      act(() => media()[0].props.onStateChange('loading'));
      expect(media()).toHaveLength(1);
      act(() => media()[0].props.onStateChange(status));
      expect(media()).toHaveLength(0);
      expect(photo().findAllByType(Image).map((i) => i.props.source.uri)).toEqual(['https://cdn.test/venue.jpg']);
      act(() => photo().findAllByType(Image)[0].props.onError());
      expect(photo().findAllByType(Image)[0].props.source).toBe(placeDrawing('house'));
    },
  );

  it('shows a selection indicator only when selected', () => {
    const sel = (isSelected) => pressable(render({ isSelected }), 'place-card-p1').props.accessibilityState;
    expect(sel(true)).toEqual({ selected: true });
    expect(sel(false)).toEqual({ selected: false });
    expect(byId(render({ isSelected: true }), 'place-card-selected-p1')).toBeTruthy();
    expect(byId(render({ isSelected: false }), 'place-card-selected-p1')).toBeFalsy();
  });

  it('tapping the card passes the adapted place (all years); a year row passes the place and that year (FR-005, FR-007)', () => {
    const onPress = jest.fn();
    const onYearPress = jest.fn();
    const r = render({ onPress, onYearPress });
    act(() => pressable(r, 'place-card-p1').props.onPress());
    expect(onPress).toHaveBeenCalledWith(place);
    act(() => pressable(r, 'place-year-p1-2025').props.onPress());
    expect(onYearPress).toHaveBeenCalledWith(place, 2025);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('one row per year, each with the year, that year\'s faces and count; a faceless person is a badge', () => {
    const r = render();
    expect(['place-year-p1-2026', 'place-year-p1-2025'].every((id) => pressable(r, id))).toBe(true);
    const row = pressable(r, 'place-year-p1-2025');
    const t = row.findAllByType(Text).map(textOf);
    expect(t[0]).toBe('2025');
    expect(t[t.length - 1]).toBe('3 memories');
    expect(row.findAllByType(Image).map((i) => i.props.source.uri)).toEqual([face('h')]);
    expect(t).toContain('L');
    expect(texts(r)).not.toContain('2019–2026');
  });
});
