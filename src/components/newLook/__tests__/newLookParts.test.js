// 088 T007: the shared New parts (circle, person row, back header, icons). White and Dark.
import React from 'react';
import { Text, processColor } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { screenStyleColours } from '../../../theme/screenStyleColours';

const mockNavigate = jest.fn();
let mockLook = 'white';
const mockCover = '#0066ad';

jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));
jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u', name: 'Me' } }) }));
jest.mock('../../../theme/LookProvider', () => ({ useLook: () => ({ look: mockLook }) }));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => mockCover }));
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
  const panel = () => screenStyleColours(look, mockCover).panel;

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
