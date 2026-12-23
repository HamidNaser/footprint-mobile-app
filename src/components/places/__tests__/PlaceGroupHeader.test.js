import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import PlaceGroupHeader from '../PlaceGroupHeader';

const render = (props) => {
  let r;
  act(() => {
    r = TestRenderer.create(
      <PlaceGroupHeader name="Italy" count={37} level={0} expanded={false} onPress={() => {}} testID="hdr" {...props} />
    );
  });
  return r;
};
const iconNames = (r) =>
  r.root.findAll((n) => typeof n.props?.name === 'string').map((n) => n.props.name);
const texts = (r) => r.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));

describe('PlaceGroupHeader', () => {
  // 077 replaced the bare number badge with a labelled count (FR-003).
  it('renders name and a labelled count', () => {
    const t = texts(render());
    expect(t).toContain('Italy');
    expect(t.some((x) => x.startsWith('37 memories'))).toBe(true);
  });

  it('reads aloud as N memories (FR-003)', () => {
    const label = (props) => render(props).root.findAll((n) => n.props.testID === 'hdr' && n.props.accessibilityRole)[0].props.accessibilityLabel;
    expect(label({})).toBe('Italy, 37 memories');
    expect(label({ count: 1 })).toBe('Italy, 1 memory');
  });

  it('marker reflects expanded', () => {
    expect(iconNames(render({ expanded: false }))).toContain('chevron-forward');
    expect(iconNames(render({ expanded: true }))).toContain('chevron-down');
  });

  it('fires onPress', () => {
    const onPress = jest.fn();
    const r = render({ onPress });
    act(() => r.root.findByProps({ testID: 'hdr' }).props.onPress());
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('sets accessibility role and state', () => {
    const r = render({ expanded: true });
    const node = r.root.findAll((n) => n.props.testID === 'hdr' && n.props.accessibilityRole)[0];
    expect(node.props.accessibilityRole).toBe('button');
    expect(node.props.accessibilityState).toEqual({ expanded: true });
  });

  it('with nothing listening it is a plain header with no expanded state', () => {
    const r = render({ onPress: undefined });
    const node = r.root.findAll((n) => n.props.testID === 'hdr' && n.props.accessibilityRole)[0];
    expect(node.props.accessibilityRole).toBe('header');
    expect(node.props.accessibilityState).toBeUndefined();
    expect(node.props.accessibilityLabel).toBe('Italy, 37 memories');
  });

  it('level 0 name is larger than level 2', () => {
    const size = (level) => {
      const name = render({ level }).root.findAllByType(Text).find((t) => t.props.children === 'Italy');
      return [].concat(name.props.style).flat().reduce((a, s) => ({ ...a, ...s }), {}).fontSize;
    };
    expect(size(0)).toBeGreaterThan(size(2));
  });

  describe('country flag (064)', () => {
    const ITALY = String.fromCodePoint(0x1f1ee, 0x1f1f9);
    const flagNode = (r) => r.root.findAllByType(Text).find((t) => t.props.children === ITALY);
    const order = (r) => r.root.findAllByType(Text).map((t) => t.props.children);
    const label = (props) =>
      render(props).root.findAll((n) => n.props.testID === 'hdr' && n.props.accessibilityRole)[0].props.accessibilityLabel;

    it('shows the flag before the name for a known code', () => {
      const r = render({ countryCode: 'IT' });
      expect(flagNode(r)).toBeTruthy();
      const o = order(r);
      expect(o.indexOf(ITALY)).toBeGreaterThanOrEqual(0);
      expect(o.indexOf(ITALY)).toBeLessThan(o.indexOf('Italy'));
    });

    it('shows nothing extra for null, XX or a missing code', () => {
      const base = order(render()).length;
      for (const countryCode of [null, 'XX', undefined]) {
        expect(order(render({ countryCode })).length).toBe(base);
      }
    });

    it('hides the flag from screen readers', () => {
      const f = flagNode(render({ countryCode: 'IT' }));
      expect(f.props.accessible).toBe(false);
      expect(f.props.importantForAccessibility).toBe('no-hide-descendants');
      expect(f.props.accessibilityElementsHidden).toBe(true);
    });

    it('keeps the row label unchanged with and without a flag, in both branches', () => {
      expect(label({ countryCode: 'IT' })).toBe('Italy, 37 memories');
      expect(label({})).toBe('Italy, 37 memories');
      expect(label({ countryCode: 'IT', onPress: undefined })).toBe('Italy, 37 memories');
    });

    it('keeps the name on one line', () => {
      const name = render({ countryCode: 'IT' }).root.findAllByType(Text).find((t) => t.props.children === 'Italy');
      expect(name.props.numberOfLines).toBe(1);
    });

    it('shows the flag in the plain header too', () => {
      expect(flagNode(render({ countryCode: 'IT', onPress: undefined }))).toBeTruthy();
    });
  });
});

describe('077 group rows (FR-003, FR-017, FR-018, FR-018a, FR-024)', () => {
  const { Image } = require('react-native');
  const { placeDrawing } = require('../../../assets/places');
  const US_FLAG = String.fromCodePoint(0x1f1fa, 0x1f1f8);
  const pic = (url, role = 'banner') => ({ type: 'picture', role, url, picture: { role, imageUrl: url } });
  const drawingOf = (name) => ({ type: 'drawing', drawing: name });
  const country = {
    type: 'country', name: 'United States', count: 70, placeCount: 9, cityCount: 0,
    pictures: { left: [{ type: 'flag', countryCode: 'US', flag: US_FLAG }], right: pic('https://cdn.test/us-banner.jpg') },
  };
  const state = {
    type: 'state', name: 'Kansas', count: 54, placeCount: 7, cityCount: 2, level: 1,
    pictures: { left: [pic('https://cdn.test/ks-seal.png', 'seal'), drawingOf('state')], right: null },
  };
  const city = {
    type: 'city', name: 'Lenexa', count: 39, placeCount: 4, cityCount: 0, level: 2,
    pictures: { left: [pic('https://cdn.test/lenexa-crop.jpg', 'crop'), drawingOf('city')], right: pic('https://cdn.test/lenexa-banner.jpg') },
  };
  const renderRow = (props) => render({ countryCode: undefined, ...props });
  const leftOf = (r) => r.root.findAll((n) => n.props.testID === 'hdr-left' && typeof n.type !== 'string').pop();
  const rightOf = (r) => r.root.findAll((n) => n.props.testID === 'hdr-right' && typeof n.type !== 'string');
  const imagesIn = (node) => (node ? node.findAllByType(Image) : []);

  it('a country shows its round flag on the left, "N memories • N places" and a faded landmark on the right', () => {
    const r = renderRow(country);
    const left = leftOf(r);
    expect(left.findAllByType(Text).map((t) => t.props.children)).toContain(US_FLAG);
    expect(texts(r)).toContain('70 memories • 9 places');
    const right = rightOf(r);
    expect(right).toHaveLength(1);
    expect(imagesIn(right[0]).map((i) => i.props.source.uri)).toEqual(['https://cdn.test/us-banner.jpg']);
  });

  it('a state shows its seal and "N memories • N cities"; no right picture when none is approved', () => {
    const r = renderRow(state);
    expect(imagesIn(leftOf(r)).map((i) => i.props.source.uri)).toEqual(['https://cdn.test/ks-seal.png']);
    expect(texts(r)).toContain('54 memories • 2 cities');
    expect(rightOf(r)).toHaveLength(0);
  });

  it('a city shows a small photo on the left and only its memory count', () => {
    const r = renderRow(city);
    expect(imagesIn(leftOf(r)).map((i) => i.props.source.uri)).toEqual(['https://cdn.test/lenexa-crop.jpg']);
    expect(texts(r)).toContain('39 memories');
    expect(texts(r).some((t) => /places|cities/.test(t))).toBe(false);
  });

  it('a failed left picture falls back to the next (the drawing), never a broken image (FR-024)', () => {
    const r = renderRow(state);
    act(() => imagesIn(leftOf(r))[0].props.onError());
    const imgs = imagesIn(leftOf(r));
    expect(imgs).toHaveLength(1);
    expect(imgs[0].props.source).toBe(placeDrawing('state'));
  });

  it('a failed faded banner leaves the plain row, no broken image', () => {
    const r = renderRow(city);
    act(() => imagesIn(rightOf(r)[0])[0].props.onError());
    expect(rightOf(r).flatMap(imagesIn)).toHaveLength(0);
  });

  it('no letter stands in for a geographic picture, at any level (FR-018)', () => {
    const none = { type: 'none', name: 'No location', count: 3, pictures: { left: [drawingOf('generic')], right: null } };
    for (const props of [country, state, city, none]) {
      const left = leftOf(renderRow(props));
      expect(left.findAllByType(Text).some((t) => /[A-Za-z]/.test([].concat(t.props.children).join('')))).toBe(false);
    }
  });

  it('the arrow toggles: it is inside the one row pressable and selects nothing (FR-006)', () => {
    const onPress = jest.fn();
    const r = renderRow({ ...city, onPress });
    act(() => r.root.findAll((n) => n.props.testID === 'hdr' && typeof n.props.onPress === 'function').pop().props.onPress());
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(iconNames(r)).toContain('chevron-forward');
  });

  // 077 final-review fix (look): the arrow used to sit straight on the faded banner and was hard to
  // see on an open city row. It now sits on a plate of the row's own tint, drawn over the banner.
  it("the arrow sits on a plate of the row's own tint over the faded banner, at every level", () => {
    const { StyleSheet } = require('react-native');
    for (const props of [country, { ...city, expanded: true }, { ...state, pictures: { ...state.pictures, right: pic('https://cdn.test/ks-banner.jpg') } }]) {
      const r = renderRow(props);
      const row = r.root.findAll((n) => n.props.testID === 'hdr' && n.props.accessibilityRole)[0];
      const rowBg = StyleSheet.flatten(row.props.style).backgroundColor;
      const marker = r.root.findAll((n) => n.props.testID === 'hdr-marker' && typeof n.type !== 'string').pop();
      expect(marker).toBeTruthy();
      const plate = StyleSheet.flatten(marker.props.style);
      expect(rowBg).toBeTruthy();
      expect(plate.backgroundColor).toBe(rowBg);
      expect(plate.borderRadius).toBeGreaterThan(0);
      // The plate holds the arrow.
      expect(marker.findAll((n) => n.props.name === (props.expanded ? 'chevron-down' : 'chevron-forward')).length).toBeGreaterThan(0);
    }
  });

  it('keeps the spoken label "Name, N memories"', () => {
    const r = renderRow(country);
    const node = r.root.findAll((n) => n.props.testID === 'hdr' && n.props.accessibilityRole)[0];
    expect(node.props.accessibilityLabel).toBe('United States, 70 memories');
  });
});
