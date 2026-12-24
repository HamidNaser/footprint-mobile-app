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

// 079 (FR-002): the rows are slim text rows -- name, count, chevron. The country keeps its small
// round flag; a state and a city draw no picture; no faded landmark on the right at any level, even
// when one is approved (the pictures stay stored, placesTree still hands them over; they are only
// not drawn). Checked under both phone palettes, White and Dark.
describe('079 group rows: the flag or the neutral drawing, never a state, city or landmark picture (FR-002)', () => {
  const { Image, StyleSheet } = require('react-native');
  const { renderLook, unmountAll } = require('../../../theme/testing/lookKit');
  const { palettes } = require('../../../theme/palettes');
  afterEach(unmountAll);

  const US_FLAG = String.fromCodePoint(0x1f1fa, 0x1f1f8);
  const pic = (url, role = 'banner') => ({ type: 'picture', role, url, picture: { role, imageUrl: url } });
  const drawingOf = (name) => ({ type: 'drawing', drawing: name });
  const country = {
    type: 'country', name: 'United States', count: 70, placeCount: 9, cityCount: 0, level: 0,
    pictures: { left: [{ type: 'flag', countryCode: 'US', flag: US_FLAG }], right: pic('https://cdn.test/us-banner.jpg') },
  };
  const state = {
    type: 'state', name: 'Kansas', count: 54, placeCount: 7, cityCount: 2, level: 1,
    pictures: { left: [pic('https://cdn.test/ks-seal.png', 'seal'), drawingOf('state')], right: pic('https://cdn.test/ks-banner.jpg') },
  };
  const city = {
    type: 'city', name: 'Lenexa', count: 39, placeCount: 4, cityCount: 0, level: 2,
    pictures: { left: [pic('https://cdn.test/lenexa-crop.jpg', 'crop'), drawingOf('city')], right: pic('https://cdn.test/lenexa-banner.jpg') },
  };
  const none = { type: 'none', name: 'No location', count: 3, level: 0, pictures: { left: [drawingOf('generic')], right: null } };
  const LOOKS = ['white', 'dark'];
  const renderRow = (props, look) =>
    renderLook(<PlaceGroupHeader testID="hdr" expanded={false} onPress={() => {}} {...props} />, look);
  const byId = (r, id) => r.root.findAll((n) => n.props.testID === id && typeof n.type !== 'string');
  const textsIn = (r) => r.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
  const colourOf = (r, text) =>
    StyleSheet.flatten(r.root.findAllByType(Text).find((t) => [].concat(t.props.children).join('') === text).props.style).color;

  it.each(LOOKS)('%s: a country shows its round flag only, "N memories • N places", and no landmark', async (look) => {
    const r = await renderRow(country, look);
    const left = byId(r, 'hdr-left');
    expect(left.length).toBeGreaterThan(0);
    expect(left.pop().findAllByType(Text).map((t) => t.props.children)).toContain(US_FLAG);
    expect(r.root.findAllByType(Image)).toHaveLength(0);
    expect(byId(r, 'hdr-right')).toHaveLength(0);
    expect(textsIn(r)).toContain('70 memories • 9 places');
  });

  it.each(LOOKS)('%s: a known country code alone still draws the flag (no pictures handed over)', async (look) => {
    const r = await renderRow({ name: 'Italy', count: 37, level: 0, type: 'country', countryCode: 'IT' }, look);
    expect(textsIn(r)).toContain(String.fromCodePoint(0x1f1ee, 0x1f1f9));
    expect(r.root.findAllByType(Image)).toHaveLength(0);
  });

  it.each(LOOKS)('%s: a state row draws no picture -- no seal, no drawing, no landmark -- and keeps "• N cities"', async (look) => {
    const r = await renderRow(state, look);
    expect(r.root.findAllByType(Image)).toHaveLength(0);
    expect(byId(r, 'hdr-left')).toHaveLength(0);
    expect(byId(r, 'hdr-right')).toHaveLength(0);
    expect(textsIn(r)).toContain('54 memories • 2 cities');
  });

  it.each(LOOKS)('%s: a city row draws no picture -- no photo, no drawing, no landmark -- and only its memory count', async (look) => {
    const r = await renderRow(city, look);
    expect(r.root.findAllByType(Image)).toHaveLength(0);
    expect(byId(r, 'hdr-left')).toHaveLength(0);
    expect(byId(r, 'hdr-right')).toHaveLength(0);
    expect(textsIn(r)).toContain('39 memories');
    expect(textsIn(r).some((t) => /places|cities/.test(t))).toBe(false);
  });

  // 079 verify fix (FR-012, "everything else in 077 stays"): the tail groups and a country with no
  // known flag keep 077's plain neutral drawing, as the web's groupLeftSources does -- never a letter.
  const pending = { type: 'pending', name: 'Still being placed', count: 2, level: 0, pictures: { left: [drawingOf('generic')], right: null } };
  const { placeDrawing } = require('../../../assets/places');
  const drawsGenericOnly = (r) => {
    const left = byId(r, 'hdr-left');
    expect(left.length).toBeGreaterThan(0);
    const imgs = r.root.findAllByType(Image);
    expect(imgs).toHaveLength(1);
    expect(imgs[0].props.source).toBe(placeDrawing('generic'));
    expect(byId(r, 'hdr-right')).toHaveLength(0);
  };

  it.each(LOOKS)('%s: each tail group ("Still being placed", "No location") keeps the 077 neutral drawing and no letter', async (look) => {
    for (const props of [pending, none]) {
      const r = await renderRow(props, look);
      drawsGenericOnly(r);
      expect(textsIn(r).filter((t) => /\w/.test(t))).toEqual([props.name, `${props.count} ${props.count === 1 ? 'memory' : 'memories'}`]);
    }
  });

  it.each(LOOKS)('%s: a tail group handed no pictures still draws the neutral drawing', async (look) => {
    drawsGenericOnly(await renderRow({ ...none, pictures: undefined }, look));
  });

  it.each(LOOKS)('%s: a country with no known flag draws the neutral drawing (as placesTree and the web give it)', async (look) => {
    const flagless = { ...country, name: 'Nowhereland', countryCode: null, pictures: { left: [drawingOf('generic')], right: pic('https://cdn.test/x-banner.jpg') } };
    drawsGenericOnly(await renderRow(flagless, look));
    // No pictures handed over and no usable code: the same neutral drawing.
    for (const countryCode of [null, undefined, 'XX']) {
      drawsGenericOnly(await renderRow({ name: 'Nowhereland', count: 4, level: 0, type: 'country', countryCode }, look));
    }
  });

  it.each(LOOKS)('%s: state and city rows still draw nothing, even handed only a drawing', async (look) => {
    for (const props of [state, city, { ...state, pictures: { left: [drawingOf('state')], right: null } }, { ...city, pictures: undefined }]) {
      const r = await renderRow(props, look);
      expect(r.root.findAllByType(Image)).toHaveLength(0);
      expect(byId(r, 'hdr-left')).toHaveLength(0);
      expect(byId(r, 'hdr-right')).toHaveLength(0);
    }
  });

  it.each(LOOKS)('%s: every row is name, count and chevron, written in the palette\'s own text colours', async (look) => {
    const p = palettes[look];
    for (const props of [country, state, city]) {
      const r = await renderRow(props, look);
      expect(iconNames(r)).toContain('chevron-forward');
      expect(colourOf(r, props.name)).toBe(p.text);
      expect(colourOf(r, textsIn(r).find((t) => t.startsWith(`${props.count} memories`)))).toBe(p.textSecondary);
    }
  });

  it('the arrow toggles: it is inside the one row pressable and selects nothing (FR-006)', async () => {
    const onPress = jest.fn();
    const r = await renderRow({ ...city, onPress }, 'white');
    act(() => r.root.findAll((n) => n.props.testID === 'hdr' && typeof n.props.onPress === 'function').pop().props.onPress());
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('keeps the spoken label "Name, N memories"', async () => {
    const r = await renderRow(country, 'white');
    const node = r.root.findAll((n) => n.props.testID === 'hdr' && n.props.accessibilityRole)[0];
    expect(node.props.accessibilityLabel).toBe('United States, 70 memories');
  });
});
