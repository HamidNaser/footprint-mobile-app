// 126 T003: NewPersonRow's optional `everyone` prop (spec FR-008, FR-009, FR-014, FR-022, FR-024;
// plan Block B3). Without it, the row is today's (088 / 092 / 111). White and Dark.
import React from 'react';
import { Platform, Text, View } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { screenStyleColours } from '../../../theme/screenStyleColours';

let mockLook = 'white';
const mockPalette = { textMuted: '#999999', star: '#ffaa00' }; // StarButton's own palette roles

jest.mock('../../../theme/LookProvider', () => ({ useLook: () => ({ look: mockLook, palette: mockPalette }) }));

const { NewPersonRow } = require('../NewPersonRow');
const StarButton = require('../../StarButton').default;
const { FriendEntry } = require('../../../screenStyles/friends/FriendEntry');

const mount = (el) => { let t; act(() => { t = renderer.create(el); }); return t; };
const flat = (s) => Object.assign({}, ...[].concat(s).flat(Infinity).filter(Boolean));
const byLabel = (t, l) => t.root.findAll((n) => n.props.accessibilityLabel === l && typeof n.type !== 'string')[0];
const find = (t, id) => t.root.findByProps({ testID: id });
// host nodes only, so a composite and its host View count once
const findAll = (t, id) => t.root.findAll((n) => n.props.testID === id && typeof n.type === 'string');

describe.each(['white', 'dark'])('NewPersonRow everyone (%s)', (look) => {
  beforeEach(() => { mockLook = look; });
  afterEach(() => { Platform.OS = 'ios'; });
  const panel = () => screenStyleColours(look).panel;

  // The shape T005's useEveryoneSizes() builds (plan Block B2).
  const sizes = () => ({
    circle: 38,
    inset: 12,
    name: { fontSize: 16, lineHeight: 21, fontWeight: '600', color: panel().text },
    second: { fontSize: 13, lineHeight: 17, color: panel().secondary },
    rowStyle: { minHeight: 64, paddingVertical: 8, paddingStart: 12, paddingEnd: 0, gap: 8 },
    iconColour: panel().secondary,
    iconSize: 20,
    target: Platform.OS === 'android' ? 48 : 44,
    marker: panel().accent,
  });
  const row = (props = {}) => mount(
    <NewPersonRow
      everyone={sizes()}
      name="Maya Lee Okafor"
      lines={['Wife', '6 shared with you']}
      onPress={() => {}}
      onDots={() => {}}
      chevron
      star={<StarButton starred={false} name="Maya" onPress={() => {}} />}
      {...props}
    />,
  );

  it('the marker is drawn only when selected', () => {
    expect(findAll(row(), 'new-person-marker')).toHaveLength(0);
    expect(findAll(row({ selected: true }), 'new-person-marker')).toHaveLength(1);
  });

  it('the marker: logical start 4, inset 8, 3 wide, rounded, accent, decorative', () => {
    const m = find(row({ selected: true }), 'new-person-marker');
    const s = flat(m.props.style);
    expect(s).toMatchObject({ position: 'absolute', start: 4, top: 8, bottom: 8, width: 3, borderRadius: 1.5, backgroundColor: panel().accent });
    expect(s.left).toBeUndefined();
    expect(s.right).toBeUndefined();
    expect(m.props.pointerEvents).toBe('none');
    expect(m.props.accessibilityElementsHidden).toBe(true);
    expect(m.props.importantForAccessibility).toBe('no-hide-descendants');
  });

  it('the selected fill is panel.selected with no outline; announced as selected as today', () => {
    const on = row({ selected: true });
    const s = flat(find(on, 'new-person-row').props.style);
    expect(s.backgroundColor).toBe(panel().selected);
    expect(s.borderWidth).toBeUndefined();
    expect(s.borderColor).toBeUndefined();
    expect(find(on, 'new-person-press').props.accessibilityState).toEqual({ selected: true });
    const off = row();
    expect(flat(find(off, 'new-person-row').props.style).backgroundColor).toBeUndefined();
    expect(find(off, 'new-person-press').props.accessibilityState).toEqual({ selected: false });
  });

  it('the photo and text sit in the same place selected and not', () => {
    const on = row({ selected: true }); const off = row();
    const layoutOf = (t) => ({
      outer: (({ backgroundColor, ...rest }) => rest)(flat(find(t, 'new-person-row').props.style)),
      main: flat(find(t, 'new-person-press').props.style),
      circle: flat(find(t, 'initials-circle').props.style),
      name: flat(find(t, 'new-person-name').props.style),
      lines: flat(find(t, 'new-person-lines').props.style),
    });
    expect(layoutOf(on)).toEqual(layoutOf(off));
    const outer = layoutOf(on).outer;
    ['borderWidth', 'padding', 'paddingHorizontal', 'paddingStart', 'margin'].forEach((k) => expect(outer[k]).toBeUndefined());
  });

  it('sizes come from everyone: circle, row, name, details, text block gap 0, no line limit', () => {
    const t = row();
    expect(flat(find(t, 'initials-circle').props.style)).toMatchObject({ width: 38, height: 38 });
    const main = flat(find(t, 'new-person-press').props.style);
    expect(main).toMatchObject({ minHeight: 64, paddingVertical: 8, paddingStart: 12, paddingEnd: 0, gap: 8, minWidth: 0 });
    expect(main.paddingHorizontal).toBeUndefined();
    const name = find(t, 'new-person-name');
    expect(flat(name.props.style)).toMatchObject({ fontSize: 16, lineHeight: 21, fontWeight: '600', color: panel().text });
    expect(name.props.numberOfLines).toBeUndefined();
    const lines = find(t, 'new-person-lines');
    expect(flat(lines.props.style)).toMatchObject({ fontSize: 13, lineHeight: 17, color: panel().secondary });
    expect(flat(lines.props.style).opacity).toBeUndefined();
    expect(lines.props.numberOfLines).toBeUndefined();
    expect(lines.props.children).toBe('Wife · 6 shared with you');
    const block = name.parent;
    expect(flat(block.props.style)).toMatchObject({ gap: 0, minWidth: 0 });
  });

  it('star, dots and chevron keep today\'s order, each in its own 44 (iOS) / 48 (Android) column, icons 20 secondary', () => {
    ['ios', 'android'].forEach((os) => {
      Platform.OS = os;
      const n = os === 'android' ? 48 : 44;
      const t = row();
      expect(flat(find(t, 'new-person-star-column').props.style)).toMatchObject({ width: n, minHeight: n });
      expect(flat(find(t, 'new-person-dots').props.style)).toMatchObject({ width: n, height: n });
      expect(flat(find(t, 'new-person-chevron').props.style)).toMatchObject({ width: n, height: n });
      expect(find(t, 'icon-dots').props.width).toBe(20);
      const chevron = t.root.findAll((x) => x.props.testID === 'icon-chevron-right' && x.props.width !== undefined)[0];
      expect(chevron.props.width).toBe(20);
      expect(find(t, 'icon-dots').findAllByProps({ fill: panel().secondary }).length).toBeGreaterThan(0);
      expect(find(t, 'icon-chevron-right').findAllByProps({ stroke: panel().secondary }).length).toBeGreaterThan(0);
      const ids = t.root.findAll((x) => ['new-person-star-column', 'new-person-dots', 'new-person-chevron'].includes(x.props.testID) && typeof x.type === 'string')
        .map((x) => x.props.testID);
      expect(ids).toEqual(['new-person-star-column', 'new-person-dots', 'new-person-chevron']);
    });
  });

  it('the star: outline in secondary when off, filled accent when on, 20', () => {
    const glyph = (t) => flat(find(t, 'new-person-star-column').findByType(Text).props.style);
    const off = row();
    expect(glyph(off)).toMatchObject({ fontSize: 20, color: panel().secondary });
    expect(JSON.stringify(off.toJSON())).toContain('☆');
    const on = row({ star: <StarButton starred name="Maya" onPress={() => {}} glyphStyle={{ fontSize: 17, color: panel().text }} /> });
    expect(glyph(on)).toMatchObject({ fontSize: 20, color: panel().accent });
    expect(JSON.stringify(on.toJSON())).toContain('★');
  });

  it('star and dots presses do not call onPress', () => {
    const onPress = jest.fn(); const onDots = jest.fn(); const onStar = jest.fn();
    const t = row({ onPress, onDots, star: <StarButton starred={false} name="Maya" onPress={onStar} /> });
    act(() => byLabel(t, 'Add Maya to Favorites').props.onPress({ stopPropagation: jest.fn() }));
    expect(onStar).toHaveBeenCalledTimes(1); expect(onPress).not.toHaveBeenCalled();
    act(() => byLabel(t, 'More options for Maya Lee Okafor').props.onPress());
    expect(onDots).toHaveBeenCalledTimes(1); expect(onPress).not.toHaveBeenCalled();
    expect(find(t, 'new-person-press').findAll((n) => n.props.testID === 'star-button' || n.props.testID === 'new-person-dots')).toHaveLength(0);
  });

  it('children (the Choose line) are wrapped in the inset; the trailing band may wrap below', () => {
    const t = row({ children: <Text style={{ color: panel().accent }}>Choose</Text> });
    expect(flat(find(t, 'new-person-actions').props.style)).toEqual({ paddingHorizontal: 12 });
    const band = find(t, 'new-person-press').parent;
    expect(flat(band.props.style)).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap', minWidth: 0 });
    expect(findAll(row(), 'new-person-actions')).toHaveLength(0);
  });

  it('with no tap the row still takes everyone\'s sizes', () => {
    const t = row({ onPress: undefined, chevron: false });
    expect(findAll(t, 'new-person-press')).toHaveLength(0);
    const main = t.root.findAllByType(View).filter((v) => flat(v.props.style).minHeight === 64);
    expect(main).toHaveLength(1);
    expect(flat(main[0].props.style)).toMatchObject({ paddingStart: 12, gap: 8, minWidth: 0 });
    expect(flat(find(t, 'new-person-name').props.style)).toMatchObject({ fontSize: 16 });
  });

  describe('without everyone, the render is today\'s', () => {
    const star = () => <StarButton starred={false} name="S" onPress={() => {}} />;
    const cases = {
      default: (p) => <NewPersonRow name="Sarah" lines={['x', 'y']} onPress={() => {}} onDots={() => {}} star={star()} chevron extra={<Text>n</Text>} {...p}><Text>i</Text></NewPersonRow>,
      'default selected': (p) => <NewPersonRow name="Sarah" you small selected lines={['x']} onDots={() => {}} chevron {...p}><Text>i</Text></NewPersonRow>,
      branch: (p) => <NewPersonRow branch name="Maya" lines={['a']} selected onPress={() => {}} onDots={() => {}} star={star()} chevron {...p}><Text>i</Text></NewPersonRow>,
    };
    it.each(Object.keys(cases))('%s: everyone absent, undefined or false give the same tree', (k) => {
      const base = JSON.stringify(mount(cases[k]({})).toJSON());
      expect(JSON.stringify(mount(cases[k]({ everyone: undefined })).toJSON())).toBe(base);
      expect(JSON.stringify(mount(cases[k]({ everyone: false })).toJSON())).toBe(base);
      expect(base).not.toContain('new-person-marker');
    });

    it('default: today\'s 32 circle, 13px name, 2-line second, outline when selected, no marker', () => {
      const t = mount(cases['default selected']({ small: false }));
      expect(flat(find(t, 'initials-circle').props.style).width).toBe(32);
      expect(flat(find(t, 'new-person-name').props.style)).toMatchObject({ fontSize: 13, fontWeight: '600' });
      expect(find(t, 'new-person-lines').props.numberOfLines).toBe(2);
      expect(flat(find(t, 'new-person-row').props.style)).toMatchObject({ borderWidth: 1, borderRadius: 8, backgroundColor: panel().selected, borderColor: panel().strongEdge });
      expect(flat(find(t, 'new-person-row').findByProps({ testID: 'new-person-dots' }).props.style)).toEqual({ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' });
      expect(findAll(t, 'new-person-marker')).toHaveLength(0);
    });

    it('branch: today\'s 56 high row, 15/20 name, outline when selected, no marker', () => {
      const t = mount(cases.branch({}));
      expect(flat(find(t, 'new-person-press').props.style)).toMatchObject({ minHeight: 56, gap: 8, paddingVertical: 8, paddingHorizontal: 8 });
      expect(flat(find(t, 'new-person-name').props.style)).toMatchObject({ fontSize: 15, lineHeight: 20 });
      expect(flat(find(t, 'new-person-row').props.style)).toMatchObject({ borderWidth: 1, borderColor: panel().strongEdge });
      expect(flat(find(t, 'new-person-actions').props.style)).toEqual({ paddingStart: 8, paddingEnd: 8 });
      expect(findAll(t, 'new-person-marker')).toHaveLength(0);
    });

    it('Friends (FriendEntry): today\'s 17px star, no surface when the host owns it, no marker', () => {
      const t = mount(
        <FriendEntry
          friend={{ id: 'f', name: 'Ali', location: 'Cairo' }}
          small
          selected
          selectedSurface={false}
          onPress={() => {}}
          onDots={() => {}}
          starFor={(id, n, s, g) => <StarButton starred name={n} style={s} glyphStyle={g} onPress={() => {}} />}
        >
          <Text>i</Text>
        </FriendEntry>,
      );
      expect(find(t, 'new-person-row').props.style).toBeNull();
      expect(flat(find(t, 'initials-circle').props.style).width).toBe(26);
      expect(flat(t.root.findAllByType(Text).find((n) => n.props.children === '★').props.style)).toMatchObject({ fontSize: 17, color: panel().text });
      expect(flat(find(t, 'new-person-press').props.style)).toMatchObject({ paddingVertical: 6, paddingHorizontal: 8, minHeight: 44 });
      expect(findAll(t, 'new-person-marker')).toHaveLength(0);
      expect(findAll(t, 'new-person-actions')).toHaveLength(0);
    });
  });
});
