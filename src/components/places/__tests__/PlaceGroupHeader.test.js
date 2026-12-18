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
  it('renders name and count', () => {
    const t = texts(render());
    expect(t).toContain('Italy');
    expect(t).toContain('37');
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
