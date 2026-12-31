// 094 T006 (FR-010, FR-011, FR-022, FR-025, FR-027, US1-3): one row of the New Timeline lists.
// `RailRow` draws the rail column (a dot on one continuous 1.5px rail that starts at the first
// row's dot and ends at the last row's), the period column (a pill with the year or age number
// alone and the count chip under it) and the card column (`Card tone="te"`: 11 corners, 1.5
// border; chosen = selected card, chosen edge, filled pill and chip). Columns 12 | 46 | rest, gap 4,
// flex widths. `CountChip` shows a small line picture and the number, and nothing for 0 or null.
// Colours only from the frame (`screenStyleColours(look, cover).te`), White and Dark.
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { Circle, Path, Rect } from 'react-native-svg';

import { screenStyleColours } from '../../../theme/screenStyleColours';
import { contrastRatio } from '../../../theme/journalLook';

let mockLook = 'white';
const mockCover = '#0066ad';

jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: mockLook, palette: require('../../../theme/palettes').palettes[mockLook] }),
}));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => mockCover }));

const { RailRow } = require('../RailRow');
const { CountChip } = require('../CountChip');
const { PictureIcon, QuillIcon } = require('../icons');

const mount = (el) => { let t; act(() => { t = renderer.create(el); }); return t; };
const styleOf = (node) => StyleSheet.flatten(node.props.style) || {};
const hosts = (t, id) => t.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const one = (t, id) => { const found = hosts(t, id); expect(found).toHaveLength(1); return found[0]; };
const te = () => screenStyleColours(mockLook).te;
// The drawn shapes of an icon (the svg elements as the icon wrote them).
const shapes = (t) => t.root.findAll((n) => n.type === Path || n.type === Rect || n.type === Circle);
const textOf = (node) => node.findAll((n) => n.type === Text).map((n) => [].concat(n.props.children).join('')).join('|');

afterEach(() => { mockLook = 'white'; });

describe('icons', () => {
  it.each([['picture', PictureIcon], ['quill', QuillIcon]])('%s: line icon, stroke 1.8, colour and size from props', (name, Icon) => {
    const t = mount(<Icon color={te().text} size={11} />);
    const svg = one(t, `icon-${name}`);
    expect(svg.props.width).toBe(11);
    expect(svg.props.height).toBe(11);
    const strokes = shapes(t);
    expect(strokes.length).toBeGreaterThan(0);
    strokes.forEach((s) => {
      expect(s.props.stroke).toBe(te().text);
      expect(s.props.strokeWidth).toBe(1.8);
      expect(s.props.fill).toBe('none');
    });
  });
});

describe('CountChip', () => {
  it('US1-3: a year with 87 memories reads 87, with the small picture icon', () => {
    const t = mount(<CountChip count={87} />);
    expect(one(t, 'timeline-count-chip-label').props.children).toBe('87');
    const icon = one(t, 'icon-picture');
    expect(icon.props.width).toBe(11);
  });

  it.each([[0], [null], [undefined]])('FR-011: a total of %p has no chip', (count) => {
    const t = mount(<CountChip count={count} />);
    expect(t.toJSON()).toBeNull();
  });

  it.each(['white', 'dark'])('%s: pill colour with the text colour; chosen: filled with white', (look) => {
    mockLook = look;
    const plain = mount(<CountChip count={5} />);
    const chip = styleOf(one(plain, 'timeline-count-chip'));
    expect(chip).toMatchObject({ backgroundColor: te().pill, borderRadius: 9, paddingVertical: 1, paddingHorizontal: 7, gap: 4 });
    expect(styleOf(one(plain, 'timeline-count-chip-label'))).toMatchObject({ color: te().text, fontSize: 11 });
    shapes(plain).forEach((s) => expect(s.props.stroke).toBe(te().text));

    const chosen = mount(<CountChip count={5} chosen />);
    expect(styleOf(one(chosen, 'timeline-count-chip')).backgroundColor).toBe(te().filledPill);
    expect(styleOf(one(chosen, 'timeline-count-chip-label')).color).toBe(te().onFilledPill);
    shapes(chosen).forEach((s) => expect(s.props.stroke).toBe(te().onFilledPill));
  });
});

describe('RailRow', () => {
  const row = (props = {}) => mount(
    <RailRow period={2015} count={87} isFirst={false} isLast={false} {...props}>
      <Text testID="cell" style={{ color: te().text }}>cells</Text>
    </RailRow>,
  );

  it('FR-010: the pill shows the number alone, the chip the count, the card the children', () => {
    const t = row({ period: 42 });
    expect(one(t, 'timeline-period-label').props.children).toBe('42');
    expect(textOf(one(t, 'timeline-period-pill'))).toBe('42');
    expect(one(t, 'timeline-count-chip-label').props.children).toBe('87');
    const card = one(t, 'frame-card');
    expect(card.findAll((n) => n.props.testID === 'cell' && typeof n.type === 'string')).toHaveLength(1);
  });

  it('FR-011: no chip when the total is 0 or null', () => {
    expect(hosts(row({ count: 0 }), 'timeline-count-chip')).toHaveLength(0);
    expect(hosts(row({ count: null }), 'timeline-count-chip')).toHaveLength(0);
  });

  it('every Text sets a colour', () => {
    const t = row({ chosen: true });
    t.root.findAll((n) => n.type === Text).forEach((n) => expect(styleOf(n).color).toBeTruthy());
  });

  it.each(['white', 'dark'])('%s: unchosen pill, card, dot and rail colours from the te set', (look) => {
    mockLook = look;
    const t = row();
    expect(styleOf(one(t, 'timeline-period-pill'))).toMatchObject({
      backgroundColor: te().pill, borderRadius: 8, paddingVertical: 3, paddingHorizontal: 6,
    });
    expect(styleOf(one(t, 'timeline-period-label'))).toMatchObject({ color: te().text, fontSize: 13, fontWeight: '700' });
    const card = styleOf(one(t, 'frame-card'));
    expect(card).toMatchObject({ borderWidth: 1.5, borderRadius: 11, borderColor: te().border, padding: 4 });
    expect(card.backgroundColor).toBeUndefined();
    expect(card.shadowColor).toBe(te().shadow.shadowColor);
    expect(hosts(t, 'frame-gradient')).toHaveLength(1);
    expect(styleOf(one(t, 'timeline-rail-dot'))).toMatchObject({
      width: 8, height: 8, borderRadius: 4, left: 2, top: 14, backgroundColor: te().chosenEdge,
    });
    expect(styleOf(one(t, 'timeline-rail-segment'))).toMatchObject({
      width: 1.5, left: 5, backgroundColor: te().chosenEdge, opacity: 0.45,
    });
  });

  it.each(['white', 'dark'])('%s: FR-019 the year dot is the accent and reads 3:1 on the page', (look) => {
    mockLook = look;
    const dot = styleOf(one(row(), 'timeline-rail-dot')).backgroundColor;
    expect(dot).toBe(te().chosenEdge);
    expect(contrastRatio(dot, screenStyleColours(look).page)).toBeGreaterThanOrEqual(3);
  });

  it.each(['white', 'dark'])('%s: chosen = selected card, chosen edge, stronger shadow, filled pill and chip', (look) => {
    mockLook = look;
    const t = row({ chosen: true });
    expect(styleOf(one(t, 'timeline-period-pill')).backgroundColor).toBe(te().filledPill);
    expect(styleOf(one(t, 'timeline-period-label')).color).toBe(te().onFilledPill);
    expect(styleOf(one(t, 'timeline-count-chip')).backgroundColor).toBe(te().filledPill);
    const card = styleOf(one(t, 'frame-card'));
    expect(card).toMatchObject({
      backgroundColor: te().selected,
      borderColor: te().chosenEdge,
      shadowColor: te().shadow.shadowColor,
      shadowOpacity: 0.24,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 3 },
    });
    expect(hosts(t, 'frame-gradient')).toHaveLength(0);
  });

  it('FR-025: the rail runs from the first dot (18) to the last dot (18), never past either end', () => {
    const seg = (props) => hosts(row(props), 'timeline-rail-segment').map(styleOf);
    // middle: the whole height of the row, including the 8 below it
    expect(seg({ isFirst: false, isLast: false })).toEqual([expect.objectContaining({ top: 0, bottom: 0 })]);
    // first: from its dot's centre down
    expect(seg({ isFirst: true, isLast: false })).toEqual([expect.objectContaining({ top: 18, bottom: 0 })]);
    // last: from the top down to its dot's centre
    const last = seg({ isFirst: false, isLast: true });
    expect(last).toEqual([expect.objectContaining({ top: 0, height: 18 })]);
    expect(last[0].bottom).toBeUndefined();
    // only row: a dot and no rail
    expect(seg({ isFirst: true, isLast: true })).toEqual([]);
    expect(hosts(row({ isFirst: true, isLast: true }), 'timeline-rail-dot')).toHaveLength(1);
  });

  it('FR-027: columns 12 | 46 | rest, gap 4, 8 below; flex widths', () => {
    const t = row();
    const rowStyle = styleOf(one(t, 'timeline-rail-row'));
    expect(rowStyle).toMatchObject({ flexDirection: 'row', gap: 4 });
    expect(rowStyle.width).toBeUndefined();
    expect(styleOf(one(t, 'timeline-rail-column'))).toMatchObject({ width: 12, alignSelf: 'stretch' });
    expect(styleOf(one(t, 'timeline-period-column'))).toMatchObject({ width: 46 });
    const cardColumn = styleOf(one(t, 'timeline-card-column'));
    expect(cardColumn).toMatchObject({ flex: 1, minWidth: 0, paddingBottom: 8 });
    expect(cardColumn.width).toBeUndefined();
  });

  it('without onPress the row is not a button; with it the whole row is, with the given label', () => {
    const plain = row();
    expect(one(plain, 'timeline-rail-row').props.accessibilityRole).toBeUndefined();

    const onPress = jest.fn();
    const t = row({ onPress, accessibilityLabel: '2015, 87 memories', testID: 'year-2015' });
    const node = one(t, 'year-2015');
    expect(node.props.accessibilityRole).toBe('button');
    expect(node.props.accessibilityLabel).toBe('2015, 87 memories');
    const pressable = t.root.findAll((n) => typeof n.type !== 'string' && n.props.testID === 'year-2015' && typeof n.props.onPress === 'function')[0];
    act(() => { pressable.props.onPress(); });
    expect(onPress).toHaveBeenCalledTimes(1);
    // the frame card itself is not a second button
    expect(one(t, 'frame-card').props.accessibilityRole).toBeUndefined();
  });

  it('the row passes accessibilityState and accessibilityHint through', () => {
    const t = row({ onPress: () => {}, accessibilityHint: 'Opens the year', accessibilityState: { disabled: true } });
    const node = one(t, 'timeline-rail-row');
    expect(node.props.accessibilityHint).toBe('Opens the year');
    expect(node.props.accessibilityState).toMatchObject({ disabled: true });
  });
});
