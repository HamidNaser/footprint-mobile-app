// 088 T007: the shared New parts (circle, person row, back header, icons). White and Dark.
import React from 'react';
import { Text, View, processColor } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { screenStyleColours } from '../../../theme/screenStyleColours';

const mockNavigate = jest.fn();
let mockLook = 'white';
const mockPalette = { textMuted: '#999999', star: '#ffaa00' }; // StarButton's own palette roles

jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));
jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u', name: 'Me' } }) }));
jest.mock('../../../theme/LookProvider', () => ({ useLook: () => ({ look: mockLook, palette: mockPalette }) }));
jest.mock('../../../theme/scriptFont', () => ({ useScriptFont: () => 'DancingScript' }));
jest.mock('@expo/vector-icons', () => {
  const { Text: T } = require('react-native');
  return { Ionicons: ({ name }) => <T style={{ color: '#000' }}>{name}</T> };
});

const { NewInitialsCircle } = require('../NewInitialsCircle');
const { NewPersonRow } = require('../NewPersonRow');
const { NewBackHeader } = require('../NewBackHeader');
const icons = require('../icons');

const mount = (el) => { let t; act(() => { t = renderer.create(el); }); return t; };
const flat = (s) => Object.assign({}, ...[].concat(s).flat(Infinity).filter(Boolean));
const byLabel = (t, l) => t.root.findAll((n) => n.props.accessibilityLabel === l && typeof n.type !== 'string')[0];
const text = (t, id) => t.root.findByProps({ testID: id }).props.children;
const press = (n) => act(() => n.props.onPress());

describe.each(['white', 'dark'])('shared New parts (%s)', (look) => {
  beforeEach(() => { mockLook = look; mockNavigate.mockClear(); });
  const panel = () => screenStyleColours(look).panel;

  it('circle: 32px by default, 26 when small, picture else initials', () => {
    const big = mount(<NewInitialsCircle name="Sarah K. Naser" />);
    expect(flat(big.root.findByProps({ testID: 'initials-circle' }).props.style)).toMatchObject({ width: 32, height: 32, borderWidth: 1.5, borderColor: panel().line });
    expect(JSON.stringify(big.toJSON())).toContain('SN');
    const small = mount(<NewInitialsCircle name="Ali Khan" uri="https://img.example/a.png" size={26} />);
    expect(flat(small.root.findByProps({ testID: 'initials-circle' }).props.style)).toMatchObject({ width: 26, height: 26 });
    expect(JSON.stringify(small.toJSON())).toContain('img.example/a.png');
  });

  it('row: name 13px semibold, lines joined with a dot and no stray dot, "(you)"', () => {
    const t = mount(<NewPersonRow name="Sarah" you lines={['Wife', '', null, '6 shared with you']} />);
    expect(text(t, 'new-person-name')).toBe('Sarah (you)');
    expect(text(t, 'new-person-lines')).toBe('Wife · 6 shared with you');
    expect(flat(t.root.findByProps({ testID: 'new-person-name' }).props.style)).toMatchObject({ fontSize: 13, fontWeight: '600', color: panel().text });
    expect(flat(t.root.findByProps({ testID: 'new-person-lines' }).props.style)).toMatchObject({ fontSize: 11, opacity: 0.75 });
    const only = mount(<NewPersonRow name="A" lines={['', '']} />);
    expect(only.root.findAllByProps({ testID: 'new-person-lines' })).toHaveLength(0);
  });

  it('row: small uses the 26px circle', () => {
    const t = mount(<NewPersonRow name="Kid One" small lines={[]} />);
    expect(flat(t.root.findByProps({ testID: 'initials-circle' }).props.style).width).toBe(26);
  });

  it('row: draws no card surface and has no host-owned border unless selected', () => {
    const t = mount(<NewPersonRow name="A" lines={[]} />);
    expect(t.root.findByProps({ testID: 'new-person-row' }).props.style).toBeNull();
    const s = mount(<NewPersonRow name="A" lines={[]} selected onPress={() => {}} />);
    expect(flat(s.root.findByProps({ testID: 'new-person-row' }).props.style)).toMatchObject({ backgroundColor: panel().selected, borderColor: panel().strongEdge });
    expect(byLabel(s, 'A').props.accessibilityState.selected).toBe(true);
  });

  it('row, star and dots each do only their own action', () => {
    const onPress = jest.fn(); const onDots = jest.fn(); const onStar = jest.fn();
    const Star = <Text testID="star" onPress={onStar} accessibilityLabel="Add A to Favorites">*</Text>;
    const t = mount(<NewPersonRow name="A" lines={['x']} star={Star} onDots={onDots} onPress={onPress} chevron extra={<Text style={{ color: '#000' }}>note</Text>} />);
    press(byLabel(t, 'More options for A'));
    expect(onDots).toHaveBeenCalledTimes(1); expect(onPress).not.toHaveBeenCalled();
    act(() => t.root.findByProps({ testID: 'star' }).props.onPress());
    expect(onStar).toHaveBeenCalledTimes(1); expect(onPress).not.toHaveBeenCalled(); expect(onDots).toHaveBeenCalledTimes(1);
    press(t.root.findByProps({ testID: 'new-person-press' }));
    expect(onPress).toHaveBeenCalledTimes(1); expect(onDots).toHaveBeenCalledTimes(1); expect(onStar).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(t.toJSON())).toContain('note');
    expect(t.root.findAllByProps({ testID: 'icon-chevron-right' }).length).toBeGreaterThan(0);
  });

  it('row: label carries the second line, lines are trimmed, the chevron presses the row', () => {
    const onPress = jest.fn();
    const t = mount(<NewPersonRow name="Sarah" you lines={['  Wife ', ' ']} chevron onPress={onPress} />);
    expect(text(t, 'new-person-lines')).toBe('Wife');
    expect(byLabel(t, 'Sarah (you), Wife')).toBeTruthy();
    press(t.root.findByProps({ testID: 'new-person-chevron' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('row: dots touch area is 44; no dots, chevron or press unless asked; children sit under the row', () => {
    const t = mount(<NewPersonRow name="A" lines={[]} onDots={() => {}} />);
    const s = flat(byLabel(t, 'More options for A').props.style);
    expect(s.width).toBeGreaterThanOrEqual(44); expect(s.height).toBeGreaterThanOrEqual(44);
    const bare = mount(<NewPersonRow name="A" lines={[]}><Text style={{ color: '#000' }}>inline</Text></NewPersonRow>);
    expect(bare.root.findAllByProps({ testID: 'new-person-dots' })).toHaveLength(0);
    expect(bare.root.findAllByProps({ testID: 'new-person-press' })).toHaveLength(0);
    expect(bare.root.findAllByProps({ testID: 'icon-chevron-right' })).toHaveLength(0);
    const kids = bare.root.findByProps({ testID: 'new-person-row' }).props.children;
    expect(kids[kids.length - 1]).toBeTruthy();
    expect(JSON.stringify(bare.toJSON())).toContain('inline');
  });

  describe('row: branch (111 T005)', () => {
    const { Platform } = require('react-native');
    const StarButton = require('../../StarButton').default;
    const find = (t, id) => t.root.findByProps({ testID: id });
    const branchRow = (props = {}) => mount(
      <NewPersonRow branch name="Maya Lee Okafor" lines={['(wife)', '1980']} onPress={() => {}} onDots={() => {}} star={<StarButton starred={false} name="Maya" onPress={() => {}} />} {...props} />,
    );
    afterEach(() => { Platform.OS = 'ios'; });

    it('draws min 56 high, circle 38 (adult) or 34 (child), 8 after it', () => {
      const t = branchRow();
      expect(flat(find(t, 'new-person-press').props.style)).toMatchObject({ minHeight: 56, gap: 8 });
      expect(flat(find(t, 'initials-circle').props.style)).toMatchObject({ width: 38, height: 38, backgroundColor: screenStyleColours(look).te.filledPill });
      const kid = branchRow({ small: true });
      expect(flat(find(kid, 'initials-circle').props.style)).toMatchObject({ width: 34, height: 34 });
      // 111 final review: the approved pictures' letters, 14 at 38 and 13 at 34, not scaled.
      const letters = (tree) => find(tree, 'initials-circle').findByType(require('react-native').Text);
      expect(flat(letters(t).props.style).fontSize).toBe(14);
      expect(flat(letters(kid).props.style).fontSize).toBe(13);
      expect(letters(t).props.allowFontScaling).toBe(false);
    });

    // 111 T016 (approved pictures: a 3-line child is 70, adult rows 56 + 4): Branch rows pad 8 top and bottom;
    // without `branch` the row keeps today's 6.
    it('branch rows pad 8 top and bottom (with or without a tap); without branch today\'s 6', () => {
      expect(flat(find(branchRow(), 'new-person-press').props.style)).toMatchObject({ paddingVertical: 8, paddingHorizontal: 8 });
      const still = mount(<NewPersonRow branch name="Maya" lines={['1980']} />);
      expect(flat(still.root.findByProps({ testID: 'new-person-row' }).findAllByType(View).find((v) => flat(v.props.style)?.minHeight === 56).props.style)).toMatchObject({ paddingVertical: 8 });
      const plain = mount(<NewPersonRow name="Sarah" lines={['x']} onPress={() => {}} />);
      expect(flat(find(plain, 'new-person-press').props.style)).toMatchObject({ paddingVertical: 6, paddingHorizontal: 8, minHeight: 44 });
    });

    it('name 15/20 semibold primary, wraps; second line 12.5/17 secondary with today\'s text', () => {
      const t = branchRow();
      const name = find(t, 'new-person-name');
      expect(flat(name.props.style)).toMatchObject({ fontSize: 15, lineHeight: 20, fontWeight: '600', color: panel().text });
      expect(name.props.numberOfLines).toBeUndefined();
      const second = find(t, 'new-person-lines');
      expect(flat(second.props.style)).toMatchObject({ fontSize: 12.5, lineHeight: 17, color: panel().secondary });
      expect(flat(second.props.style).opacity).toBeUndefined();
      expect(second.props.children).toBe('(wife) \u00b7 1980');
      expect(second.props.numberOfLines).toBeUndefined();
    });

    it('star and dots are 20 visible, each in its own 44 (iOS) / 48 (Android) column', () => {
      Platform.OS = 'ios';
      let t = branchRow();
      expect(flat(find(t, 'new-person-star-column').props.style)).toMatchObject({ width: 44, minHeight: 44 });
      expect(flat(find(t, 'new-person-dots').props.style)).toMatchObject({ width: 44, height: 44 });
      expect(find(t, 'icon-dots').props.width).toBe(20);
      Platform.OS = 'android';
      t = branchRow();
      expect(flat(find(t, 'new-person-star-column').props.style)).toMatchObject({ width: 48, minHeight: 48 });
      expect(flat(find(t, 'new-person-dots').props.style)).toMatchObject({ width: 48, height: 48 });
    });

    it('star: outline secondary when off, filled accent when on, size 20; dots in secondary', () => {
      const off = branchRow();
      const glyph = (t) => flat(t.root.findByProps({ testID: 'new-person-star-column' }).findByType(Text).props.style);
      expect(glyph(off)).toMatchObject({ fontSize: 20, color: panel().secondary });
      expect(JSON.stringify(off.toJSON())).toContain('\u2606');
      const on = branchRow({ star: <StarButton starred name="Maya" onPress={() => {}} /> });
      expect(glyph(on)).toMatchObject({ fontSize: 20, color: panel().accent });
      expect(JSON.stringify(on.toJSON())).toContain('\u2605');
      expect(find(off, 'icon-dots').findAllByProps({ fill: panel().secondary }).length).toBeGreaterThan(0);
      expect(byLabel(off, 'Add Maya to Favorites')).toBeTruthy();
      expect(byLabel(on, 'Remove Maya from Favorites')).toBeTruthy();
    });

    it('a star built like NewBranch\'s starFor (host glyphStyle) still shows 20 secondary / accent, in a full-size target', () => {
      Platform.OS = 'android';
      const host = { fontSize: 17, color: panel().text };
      const glyph = (t) => flat(t.root.findByProps({ testID: 'new-person-star-column' }).findByType(Text).props.style);
      const off = branchRow({ star: <StarButton starred={false} name="Maya" onPress={() => {}} glyphStyle={host} /> });
      expect(glyph(off)).toMatchObject({ fontSize: 20, color: panel().secondary });
      const on = branchRow({ star: <StarButton starred name="Maya" onPress={() => {}} glyphStyle={host} /> });
      expect(glyph(on)).toMatchObject({ fontSize: 20, color: panel().accent });
      expect(flat(byLabel(off, 'Add Maya to Favorites').props.style)).toMatchObject({ minWidth: 48, minHeight: 48 });
    });

    it('star and dots presses never reach the row', () => {
      const onPress = jest.fn(); const onDots = jest.fn(); const onStar = jest.fn();
      const t = branchRow({ onPress, onDots, star: <StarButton starred={false} name="Maya" onPress={onStar} /> });
      const stop = jest.fn();
      act(() => byLabel(t, 'Add Maya to Favorites').props.onPress({ stopPropagation: stop }));
      expect(onStar).toHaveBeenCalledTimes(1); expect(onPress).not.toHaveBeenCalled();
      press(byLabel(t, 'More options for Maya Lee Okafor'));
      expect(onDots).toHaveBeenCalledTimes(1); expect(onPress).not.toHaveBeenCalled();
      expect(t.root.findByProps({ testID: 'new-person-press' }).findAll((n) => n.props.testID === 'star-button').length).toBe(0);
    });

    it('the self row has no star and no dots; inline actions are padded 8', () => {
      const t = branchRow({ star: null, onDots: undefined });
      expect(t.root.findAllByProps({ testID: 'star-button' })).toHaveLength(0);
      expect(t.root.findAllByProps({ testID: 'new-person-dots' })).toHaveLength(0);
      expect(t.root.findAllByProps({ testID: 'new-person-star-column' })).toHaveLength(0);
      const a = branchRow({ children: <Text style={{ color: '#000' }}>inline</Text> });
      expect(flat(find(a, 'new-person-actions').props.style)).toMatchObject({ paddingStart: 8, paddingEnd: 8 });
    });

    it('without branch nothing changes: 32/26 circle, 13px name, 44 dots, no columns', () => {
      const t = mount(<NewPersonRow name="Sarah" lines={['x']} onPress={() => {}} onDots={() => {}} star={<StarButton starred={false} name="S" onPress={() => {}} />}><Text style={{ color: '#000' }}>i</Text></NewPersonRow>);
      expect(flat(find(t, 'initials-circle').props.style).width).toBe(32);
      expect(flat(find(t, 'new-person-name').props.style)).toMatchObject({ fontSize: 13 });
      expect(flat(find(t, 'new-person-press').props.style).minHeight).toBe(44);
      expect(t.root.findAllByProps({ testID: 'new-person-star-column' })).toHaveLength(0);
      expect(t.root.findAllByProps({ testID: 'new-person-actions' })).toHaveLength(0);
      expect(flat(t.root.findAllByType(Text).find((n) => n.props.children === '\u2606').props.style).fontSize).toBe(22);
      expect(find(t, 'icon-dots').props.width).toBe(17);
    });
  });

  it('back header: arrow named Back, script title, no calendar, bell or picture', () => {
    const onBack = jest.fn();
    const t = mount(<NewBackHeader title="Invite" onBack={onBack} />);
    press(byLabel(t, 'Back')); expect(onBack).toHaveBeenCalledTimes(1);
    expect(text(t, 'new-header-title')).toBe('Invite');
    ['Events', 'Notifications', 'My Profile'].forEach((n) => expect(byLabel(t, n)).toBeUndefined());
  });

  it('icons draw with the colour they are given', () => {
    const c = panel().text;
    const t = mount(<>
      <icons.BackArrowIcon color={c} /><icons.ChevronRightIcon color={c} /><icons.ChevronUpIcon color={c} />
      <icons.ChevronDownIcon color={c} /><icons.VerticalDotsIcon color={c} />
    </>);
    ['icon-back', 'icon-chevron-right', 'icon-chevron-up', 'icon-chevron-down', 'icon-dots'].forEach((id) => {
      expect(t.root.findAllByProps({ testID: id }).length).toBeGreaterThan(0);
    });
    expect(JSON.stringify(t.toJSON())).toContain(String(processColor(c) >>> 0));
  });
});
