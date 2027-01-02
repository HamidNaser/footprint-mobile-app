// 084 T013: card, row, initials circle and pill. Sizes, lines and colours from the brief's
// "Exact look" (panel set and Timeline/Events set) and contract section 4; White and Dark.
import React from 'react';
import { Image, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { screenStyleColours } from '../../../theme/screenStyleColours';

let mockLook = 'white';

jest.mock('../../../theme/LookProvider', () => ({ useLook: () => ({ look: mockLook }) }));

const { Card } = require('../Card');
const { Row } = require('../Row');
const { InitialsCircle } = require('../InitialsCircle');
const { Pill } = require('../Pill');
const { Gradient } = require('../Gradient');

const mount = (el) => {
  let tree;
  act(() => { tree = renderer.create(el); });
  return tree;
};
const flat = (style) => Object.assign({}, ...[].concat(style).flat(Infinity).filter(Boolean));
const host = (tree, id) => tree.root.findAll((n) => n.props.testID === id && typeof n.type === 'string')[0];
const comp = (tree, id) => tree.root.findAll((n) => n.props.testID === id && typeof n.type !== 'string')[0];
const styleOf = (tree, id) => flat(host(tree, id).props.style);
const touch = (node) => {
  const s = flat(node.props.style);
  const slop = node.props.hitSlop || {};
  return {
    w: Math.max(s.width ?? 0, s.minWidth ?? 0) + (slop.left || 0) + (slop.right || 0),
    h: Math.max(s.height ?? 0, s.minHeight ?? 0) + (slop.top || 0) + (slop.bottom || 0),
  };
};
const lum = (hex) => {
  const n = parseInt(hex.slice(1, 7), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
};

describe.each(['white', 'dark'])('Card (%s)', (look) => {
  beforeEach(() => { mockLook = look; });
  const all = () => screenStyleColours(look);

  it('panel: 1px line border, 8px corners, the panel shadow, gradient from the card colours', () => {
    const { panel, shadow } = all();
    const tree = mount(<Card><Text style={{ color: '#000' }}>x</Text></Card>);
    expect(styleOf(tree, 'frame-card')).toMatchObject({ borderWidth: 1, borderRadius: 8, borderColor: panel.line, ...shadow });
    expect(tree.root.findByType(Gradient).props.colors).toEqual(panel.card);
  });

  it('panel open: the open gradient and the strong edge', () => {
    const { panel } = all();
    const tree = mount(<Card open><Text style={{ color: '#000' }}>x</Text></Card>);
    expect(tree.root.findByType(Gradient).props.colors).toEqual(panel.openCard);
    expect(styleOf(tree, 'frame-card').borderColor).toBe(panel.strongEdge);
  });

  it('panel selected: the selected fill and the strong edge', () => {
    const { panel } = all();
    const tree = mount(<Card selected><Text style={{ color: '#000' }}>x</Text></Card>);
    expect(styleOf(tree, 'frame-card')).toMatchObject({ backgroundColor: panel.selected, borderColor: panel.strongEdge });
    expect(tree.root.findAllByType(Gradient)).toHaveLength(0);
  });

  it('te: 1.5px border, 11px corners, the te shadow plus elevation, te gradient', () => {
    const { te } = all();
    const tree = mount(<Card tone="te"><Text style={{ color: '#000' }}>x</Text></Card>);
    const s = styleOf(tree, 'frame-card');
    expect(s).toMatchObject({ borderWidth: 1.5, borderRadius: 11, borderColor: te.border, ...te.shadow });
    expect(s.elevation).toBeGreaterThan(0);
    expect(tree.root.findByType(Gradient).props.colors).toEqual(te.card);
  });

  it('te selected and open use the selected fill and the chosen edge', () => {
    const { te } = all();
    const sel = mount(<Card tone="te" selected><Text style={{ color: '#000' }}>x</Text></Card>);
    expect(styleOf(sel, 'frame-card')).toMatchObject({ backgroundColor: te.selected, borderColor: te.chosenEdge });
    const open = mount(<Card tone="te" open><Text style={{ color: '#000' }}>x</Text></Card>);
    expect(styleOf(open, 'frame-card').borderColor).toBe(te.chosenEdge);
  });

  it('is a button only with onPress, and then has a touch area of at least 44', () => {
    const onPress = jest.fn();
    const plain = mount(<Card><Text style={{ color: '#000' }}>x</Text></Card>);
    expect(host(plain, 'frame-card').props.accessibilityRole).toBeUndefined();
    const tree = mount(<Card onPress={onPress}><Text style={{ color: '#000' }}>x</Text></Card>);
    expect(host(tree, 'frame-card').props.accessibilityRole).toBe('button');
    expect(touch(comp(tree, 'frame-card')).h).toBeGreaterThanOrEqual(44);
    act(() => { comp(tree, 'frame-card').props.onPress(); });
    expect(onPress).toHaveBeenCalled();
  });

  it('merges the caller style last', () => {
    const tree = mount(<Card style={{ marginBottom: 5 }}><Text style={{ color: '#000' }}>x</Text></Card>);
    expect(styleOf(tree, 'frame-card').marginBottom).toBe(5);
  });

  if (look === 'dark') {
    it('never draws a light card on Dark', () => {
      const { panel, te } = all();
      [panel.card, panel.openCard, te.card].flat().concat([panel.selected, te.selected]).forEach((c) => {
        expect(lum(c)).toBeLessThan(0.5);
      });
    });
  }
});

describe.each(['white', 'dark'])('Row (%s)', (look) => {
  beforeEach(() => { mockLook = look; });
  const all = () => screenStyleColours(look);

  it('draws padding 6x8, gap 9, a 13px semibold title and an 11px subtitle at 75%', () => {
    const { panel } = all();
    const tree = mount(<Row title="Reem Naser" subtitle="Sister" />);
    expect(styleOf(tree, 'frame-row')).toMatchObject({ flexDirection: 'row', paddingVertical: 6, paddingHorizontal: 8, gap: 9 });
    expect(styleOf(tree, 'frame-row-title')).toMatchObject({ fontSize: 13, fontWeight: '600', color: panel.text });
    expect(styleOf(tree, 'frame-row-subtitle')).toMatchObject({ fontSize: 11, opacity: 0.75, color: panel.text });
  });

  it('draws leading and trailing nodes, and no subtitle when absent', () => {
    const tree = mount(
      <Row title="A" leading={<Text style={{ color: '#000' }}>L</Text>} trailing={<Text style={{ color: '#000' }}>T</Text>} />,
    );
    const texts = tree.root.findAllByType(Text).map((t) => t.props.children);
    expect(texts).toEqual(expect.arrayContaining(['L', 'T', 'A']));
    expect(host(tree, 'frame-row-subtitle')).toBeUndefined();
  });

  it('te tone uses the te text and quiet colours', () => {
    const { te } = all();
    const tree = mount(<Row tone="te" title="A" subtitle="B" />);
    expect(styleOf(tree, 'frame-row-title').color).toBe(te.text);
    expect(styleOf(tree, 'frame-row-subtitle').color).toBe(te.quiet);
  });

  it('is at least 44 high and a button when pressable, plain otherwise', () => {
    const onPress = jest.fn();
    const plain = mount(<Row title="A" />);
    expect(host(plain, 'frame-row').props.accessibilityRole).toBeUndefined();
    const tree = mount(<Row title="A" onPress={onPress} />);
    expect(host(tree, 'frame-row').props.accessibilityRole).toBe('button');
    expect(touch(comp(tree, 'frame-row')).h).toBeGreaterThanOrEqual(44);
    act(() => { comp(tree, 'frame-row').props.onPress(); });
    expect(onPress).toHaveBeenCalled();
  });
});

describe.each(['white', 'dark'])('InitialsCircle (%s)', (look) => {
  beforeEach(() => { mockLook = look; });
  const all = () => screenStyleColours(look);

  it('is 32px with a 1.5px line border by default, 26px when small', () => {
    const { panel } = all();
    const tree = mount(<InitialsCircle name="Reem Naser" />);
    expect(styleOf(tree, 'initials-circle')).toMatchObject({
      width: 32, height: 32, borderRadius: 16, borderWidth: 1.5, borderColor: panel.line,
    });
    const small = mount(<InitialsCircle name="Reem Naser" size={26} />);
    expect(styleOf(small, 'initials-circle')).toMatchObject({ width: 26, height: 26, borderRadius: 13 });
  });

  it('shows the initials, or the picture when there is a uri', () => {
    const initials = mount(<InitialsCircle name="Reem Naser" />);
    expect(initials.root.findAllByType(Text).map((t) => t.props.children).join('')).toContain('RN');
    const pic = mount(<InitialsCircle name="Reem Naser" uri="https://img.example/r.png" />);
    expect(pic.root.findByType(Image).props.source).toEqual({ uri: 'https://img.example/r.png' });
  });

  it('te tone uses the te border', () => {
    expect(styleOf(mount(<InitialsCircle name="A" tone="te" />), 'initials-circle').borderColor).toBe(all().te.border);
  });
});

describe.each(['white', 'dark'])('Pill (%s)', (look) => {
  beforeEach(() => { mockLook = look; });
  const all = () => screenStyleColours(look);

  it('panel variants: muted, filled (white on strong) and empty', () => {
    const { panel, te, transparent } = all();
    const muted = mount(<Pill label="Mum" />);
    expect(styleOf(muted, 'frame-pill').backgroundColor).toBe(panel.mutedPill);
    expect(styleOf(muted, 'frame-pill-label').color).toBe(panel.text);
    const filled = mount(<Pill label="Mum" variant="filled" />);
    expect(styleOf(filled, 'frame-pill').backgroundColor).toBe(panel.strong);
    expect(styleOf(filled, 'frame-pill-label').color).toBe(te.onFilledPill);
    const empty = mount(<Pill label="Mum" variant="empty" />);
    expect(styleOf(empty, 'frame-pill')).toMatchObject({ backgroundColor: transparent, borderColor: panel.line, borderWidth: 1 });
  });

  it('te variants: pill, filled pill (white text) and empty slot', () => {
    const { te } = all();
    const muted = mount(<Pill tone="te" label="x" />);
    expect(styleOf(muted, 'frame-pill').backgroundColor).toBe(te.pill);
    expect(styleOf(muted, 'frame-pill-label').color).toBe(te.text);
    const filled = mount(<Pill tone="te" label="x" variant="filled" />);
    expect(styleOf(filled, 'frame-pill').backgroundColor).toBe(te.filledPill);
    expect(styleOf(filled, 'frame-pill-label').color).toBe(te.onFilledPill);
    const empty = mount(<Pill tone="te" label="x" variant="empty" />);
    expect(styleOf(empty, 'frame-pill').backgroundColor).toBe(te.emptySlot);
    expect(styleOf(empty, 'frame-pill-label').color).toBe(te.quiet);
  });

  it('is plain without onPress, and a button with a 44 touch area when pressable', () => {
    const onPress = jest.fn();
    expect(host(mount(<Pill label="x" />), 'frame-pill').props.accessibilityRole).toBeUndefined();
    const tree = mount(<Pill label="x" onPress={onPress} />);
    const node = comp(tree, 'frame-pill');
    expect(host(tree, 'frame-pill').props.accessibilityRole).toBe('button');
    const t = touch(node);
    expect(t.w).toBeGreaterThanOrEqual(44);
    expect(t.h).toBeGreaterThanOrEqual(44);
    act(() => { node.props.onPress(); });
    expect(onPress).toHaveBeenCalled();
  });
});

// 110 T009 (FR-015): a long press on a heading-row icon shows its name while held.
describe('RoundIconButton long-press name (110 T009)', () => {
  const { RoundIconButton } = require('../RoundIconButton');
  const button = (tree) => tree.root.findByProps({ testID: 'round-icon-button' });
  const names = (tree) => tree.root.findAll((n) => n.props.testID === 'frame-icon-name' && typeof n.type === 'string');
  beforeEach(() => { mockLook = 'white'; });

  it('long press shows the name, release hides it', () => {
    const tree = mount(<RoundIconButton label="Add event" renderIcon={() => null} onPress={() => {}} />);
    expect(names(tree)).toHaveLength(0);
    act(() => { button(tree).props.onLongPress(); });
    expect(names(tree)).toHaveLength(1);
    expect(names(tree)[0].findByType(Text).props.children).toBe('Add event');
    act(() => { button(tree).props.onPressOut(); });
    expect(names(tree)).toHaveLength(0);
  });

  it('a tap calls onPress once and shows no name', () => {
    const onPress = jest.fn();
    const tree = mount(<RoundIconButton label="Add event" renderIcon={() => null} onPress={onPress} />);
    act(() => { button(tree).props.onPress(); });
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(names(tree)).toHaveLength(0);
  });

  it('keeps the accessibility label', () => {
    const tree = mount(<RoundIconButton label="Requests, 2 waiting" renderIcon={() => null} onPress={() => {}} />);
    expect(button(tree).props.accessibilityLabel).toBe('Requests, 2 waiting');
  });

  it('the name is not inside the touchable (it would fade with it)', () => {
    const tree = mount(<RoundIconButton label="Add event" renderIcon={() => null} onPress={() => {}} />);
    act(() => { button(tree).props.onLongPress(); });
    expect(button(tree).findAll((n) => n.props.testID === 'frame-icon-name')).toHaveLength(0);
    expect(names(tree)).toHaveLength(1);
  });

  it("also runs the caller's own onLongPress", () => {
    const onLongPress = jest.fn();
    const tree = mount(<RoundIconButton label="Add" renderIcon={() => null} onPress={() => {}} onLongPress={onLongPress} />);
    act(() => { button(tree).props.onLongPress(); });
    expect(onLongPress).toHaveBeenCalledTimes(1);
    expect(names(tree)).toHaveLength(1);
  });

  it('align="end" holds the name to the right edge', () => {
    const tree = mount(<RoundIconButton label="Filter" renderIcon={() => null} onPress={() => {}} nameAlign="end" />);
    act(() => { button(tree).props.onLongPress(); });
    expect(flat(names(tree)[0].props.style).right).toBe(0);
  });
});

// 111 T004: InitialsCircle `solid`.
describe.each(['white', 'dark'])('111 T004 InitialsCircle solid (%s)', (look) => {
  beforeEach(() => { mockLook = look; });
  const all = () => screenStyleColours(look);
  const texts = (tree) => tree.root.findAllByType(Text);

  it('draws the first and last initials, bold, in the on-accent colour on a solid accent circle', () => {
    const tree = mount(<InitialsCircle solid name="Anna Maria Lopez" size={38} />);
    expect(styleOf(tree, 'initials-circle')).toMatchObject({
      width: 38, height: 38, borderRadius: 19, backgroundColor: all().te.filledPill,
    });
    const t = texts(tree);
    expect(t).toHaveLength(1);
    expect(t[0].props.children).toBe('AL');
    expect(flat(t[0].props.style)).toMatchObject({ fontWeight: '700', color: all().te.onFilledPill });
    expect(all().te.onFilledPill).toBe(look === 'dark' ? '#111820' : '#ffffff');
  });

  it('one word gives one initial; a photo still wins', () => {
    expect(texts(mount(<InitialsCircle solid name="Reem" />))[0].props.children).toBe('R');
    const pic = mount(<InitialsCircle solid name="Reem Naser" uri="https://img.example/r.png" />);
    expect(pic.root.findAllByType(Image).length).toBeGreaterThan(0);
    expect(texts(pic)).toHaveLength(0);
  });

  it('without the prop draws as before (no solid fill)', () => {
    expect(styleOf(mount(<InitialsCircle name="Reem Naser" />), 'initials-circle').backgroundColor).toBeUndefined();
  });

  // 111 final review: the approved pictures draw the letters at Math.round(size * 0.38).
  it('draws the letters 14 at 38 and 13 at 34 (the approved pictures)', () => {
    expect(flat(texts(mount(<InitialsCircle solid name="Anna Lopez" size={38} />))[0].props.style).fontSize).toBe(14);
    expect(flat(texts(mount(<InitialsCircle solid name="Anna Lopez" size={34} />))[0].props.style).fontSize).toBe(13);
  });

  // 111 final review: the letters must stay inside the circle at the largest system text size.
  it('does not grow the letters with the system text size', () => {
    expect(texts(mount(<InitialsCircle solid name="Anna Lopez" size={38} />))[0].props.allowFontScaling).toBe(false);
  });
});
