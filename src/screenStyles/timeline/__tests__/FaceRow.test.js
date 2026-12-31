// 094 T009 (FR-007, FR-009, FR-024, US1; brief "Generations faces", "Exact look: Faces / Switch";
// common.md section 11): the New Timeline face row, Generations mode. `FaceRow` takes exactly
// `PeopleRail`'s props and keeps its testIDs, labels and callbacks, so today's behaviour carries
// over; it draws "Whose story" (frame heading type), up to three 52px faces (white border; the
// chosen one bordered in the chosen edge with a ring and a tick; the others at 0.35, as today)
// with names under them, joined by a 1.5px line, a horizontal father/mother switch on each link
// (touch area at least 40), arrows laid over the ends of the row (no column width), empty columns
// for a short line, and the chosen person's name and life years under the row.
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { screenStyleColours } from '../../../theme/screenStyleColours';
import { palettes } from '../../../theme/palettes';

let mockLook = 'white';
const mockCover = '#0066ad';

jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: mockLook, palette: require('../../../theme/palettes').palettes[mockLook] }),
}));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => mockCover }));

const { FaceRow } = require('../FaceRow');
const FaceRowDefault = require('../FaceRow').default;
const { FATHER, MOTHER, lifespan } = require('../../../components/timeline/PeopleRail');
const {
  TIMELINE_FACE_OPENS_YEARS_HINT_TEXT,
  TIMELINE_WHOSE_STORY_HEADING_TEXT,
} = require('../../../components/timeline/timelineWording');

const mount = (el) => { let t; act(() => { t = renderer.create(el); }); return t; };
const styleOf = (node) => StyleSheet.flatten(node.props.style) || {};
const hosts = (t, id) => t.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const one = (t, id) => { const found = hosts(t, id); expect(found).toHaveLength(1); return found[0]; };
const none = (t, id) => expect(hosts(t, id)).toHaveLength(0);
/** The pressable (composite) with this testID -- TouchableOpacity keeps onPress/disabled/labels. */
const pressable = (t, id) => {
  const found = t.root.findAll((n) => typeof n.type !== 'string' && n.props.testID === id && n.props.onPress);
  expect(found.length).toBeGreaterThan(0);
  return found[0];
};
const te = () => screenStyleColours(mockLook, mockCover).te;
const textOf = (node) => node.findAll((n) => n.type === Text)
  .map((n) => [].concat(n.props.children).flat(3).filter((c) => typeof c === 'string' || typeof c === 'number').join(''))
  .join('|');
const avatars = (t) => t.root.findAll((n) => n.type && n.type.displayName === 'Avatar');
// 094-Q1 (FR-024): a face with no picture is white initials on the brief's brown gradient.
const initialsFaces = (t) => t.root.findAll((n) => typeof n.type === 'string' && /^face-row-initials-[0-9]+$/.test(n.props.testID || ''));

const person = (personId, overrides = {}) => ({ personId, name: personId, avatar: null, ...overrides });
function fiveSteps() {
  return [
    { person: person('p1', { isSelf: true, name: 'Maria', birthYear: 1992 }), father: { name: 'Karim' }, mother: { name: 'Lina' } },
    { person: person('p2', { name: 'Karim', birthYear: 1960 }), father: { name: 'Yousef' }, mother: null },
    { person: person('p3', { name: 'Yousef', birthYear: 1931, deathYear: 1999 }), father: null, mother: { name: 'Huda' } },
    { person: person('p4', { name: 'Huda' }), father: { name: 'Sami' }, mother: { name: 'Reem' } },
    { person: person('p5', { name: 'Sami' }), father: null, mother: null },
  ];
}
const generations = (props = {}) => (
  <FaceRow steps={fiveSteps()} path={[]} canSwitch chosen={[true, false, false]} showLifeYears {...props} />
);

afterEach(() => { mockLook = 'white'; });

describe('PeopleRail exports lifespan (reused by FaceRow)', () => {
  it('reads "1992 – present", "1931 – 1999", and nothing for an unknown year', () => {
    expect(lifespan({ birthYear: 1992 })).toBe('1992 – present');
    expect(lifespan({ birthYear: 1931, deathYear: 1999 })).toBe('1931 – 1999');
    expect(lifespan({ birthYear: 0 })).toBe('');
    expect(lifespan(null)).toBe('');
  });
});

describe('FaceRow: Generations', () => {
  it('exports the component as default too, and renders nothing without steps', () => {
    expect(FaceRowDefault).toBe(FaceRow);
    expect(mount(<FaceRow steps={[]} />).toJSON()).toBeNull();
  });

  it.each(['white', 'dark'])('%s: heading "Whose story" in the frame heading type, ink colour', (look) => {
    mockLook = look;
    const t = mount(generations());
    one(t, 'people-rail');
    const heading = one(t, 'face-row-heading');
    expect(heading.props.children).toBe(TIMELINE_WHOSE_STORY_HEADING_TEXT);
    expect(heading.props.accessibilityRole).toBe('header');
    const s = styleOf(heading);
    expect(s).toMatchObject({ fontSize: 10.5, fontWeight: '700', textTransform: 'uppercase', color: te().text });
    expect(s.letterSpacing).toBeCloseTo(10.5 * 0.16);
  });

  it('shows the first three generations, reader first, each name under its face', () => {
    const t = mount(generations());
    one(t, 'people-rail-face-p1');
    one(t, 'people-rail-face-p2');
    one(t, 'people-rail-face-p3');
    none(t, 'people-rail-face-p4');
    expect(one(t, 'face-row-name-0').props.children).toBe('You');
    expect(one(t, 'face-row-name-1').props.children).toBe('Karim');
    expect(styleOf(one(t, 'face-row-name-1'))).toMatchObject({ fontSize: 11, fontWeight: '700', color: te().text });
    // The reader's own face keeps their real initials.
    expect(one(t, 'face-row-initials-text-0').props.children).toBe('M');
  });

  it('FR-024: 52px faces with a white border, the chosen one in the chosen edge, with a ring and a tick', () => {
    const t = mount(generations({ chosen: [false, true, false] }));
    const chosenFace = one(t, 'face-row-circle-1');
    const otherFace = one(t, 'face-row-circle-0');
    expect(styleOf(chosenFace)).toMatchObject({ width: 52, height: 52, borderRadius: 26, borderWidth: 2, borderColor: te().chosenEdge });
    expect(styleOf(otherFace)).toMatchObject({ width: 52, height: 52, borderWidth: 2, borderColor: palettes.white.onMedia });
    expect(styleOf(one(t, 'face-row-initials-0'))).toMatchObject({ width: 48, height: 48, borderRadius: 24 });
    expect(styleOf(one(t, 'people-rail-ring-1')).borderColor).toBe(te().chosenEdge);
    expect(styleOf(one(t, 'people-rail-ring-0')).borderColor).toBe(screenStyleColours(mockLook, mockCover).transparent);
    one(t, 'people-rail-tick-1');
    none(t, 'people-rail-tick-0');
    none(t, 'people-rail-tick-2');
    expect(styleOf(one(t, 'people-rail-tick-1')).backgroundColor).toBe(te().filledPill);
    expect(pressable(t, 'people-rail-face-p2').props.accessibilityState).toMatchObject({ selected: true });
    expect(pressable(t, 'people-rail-face-p2').props.accessibilityLabel).toBe('Karim, chosen');
    expect(pressable(t, 'people-rail-face-p1').props.accessibilityLabel).toBe('You');
    expect(pressable(t, 'people-rail-face-p1').props.accessibilityHint).toBe(TIMELINE_FACE_OPENS_YEARS_HINT_TEXT);
  });

  it.each(['white', 'dark'])('094-Q1 FR-024 %s: no picture = white 13px bold initials on the brown gradient, not the tinted Avatar', (look) => {
    mockLook = look;
    const t = mount(generations({ chosen: [false, true, false] }));
    expect(avatars(t)).toHaveLength(0);
    expect(initialsFaces(t)).toHaveLength(3);
    const { NEW_TIMELINE_FACE_INITIALS } = require('../../../theme/newTimelinePalette');
    expect(NEW_TIMELINE_FACE_INITIALS.gradient).toEqual(['#cbb7a6', '#6d5848']);
    const face = one(t, 'face-row-initials-1');
    const grad = face.findAll((n) => typeof n.type !== 'string' && n.props.colors);
    expect(grad).toHaveLength(1);
    expect(grad[0].props.colors).toEqual(NEW_TIMELINE_FACE_INITIALS.gradient);
    const text = one(t, 'face-row-initials-text-1');
    expect(text.props.children).toBe('K');
    expect(styleOf(text)).toMatchObject({ fontSize: 13, fontWeight: '700', color: '#ffffff' });
  });

  it('FR-024: a face with a picture still shows it through Avatar, 48 inside the border', () => {
    const steps = fiveSteps();
    steps[1] = { ...steps[1], person: { ...steps[1].person, avatar: 'https://x/k.jpg' } };
    const t = mount(generations({ steps }));
    expect(avatars(t)).toHaveLength(1);
    expect(avatars(t)[0].props).toMatchObject({ src: 'https://x/k.jpg', size: 48 });
    none(t, 'face-row-initials-1');
    expect(initialsFaces(t)).toHaveLength(2);
  });

  it('FR-007: unchosen faces stay dimmed at 0.35, as today (spec wins over the brief)', () => {
    const t = mount(generations({ chosen: [false, true, false] }));
    expect(styleOf(one(t, 'people-rail-ring-0')).opacity).toBe(0.35);
    expect(styleOf(one(t, 'people-rail-ring-2')).opacity).toBe(0.35);
    expect(styleOf(one(t, 'people-rail-ring-1')).opacity).toBe(1);
  });

  it('dims nobody while nobody is chosen; alwaysDimmed dims its column regardless', () => {
    const t = mount(generations({ chosen: [false, false, false], alwaysDimmed: [false, false, true] }));
    expect(styleOf(one(t, 'people-rail-ring-0')).opacity).toBe(1);
    expect(styleOf(one(t, 'people-rail-ring-1')).opacity).toBe(1);
    expect(styleOf(one(t, 'people-rail-ring-2')).opacity).toBe(0.35);
  });

  it('falls back to selectedPersonId when no chosen set is given', () => {
    const t = mount(generations({ chosen: undefined, selectedPersonId: 'p3' }));
    one(t, 'people-rail-tick-2');
    none(t, 'people-rail-tick-0');
  });

  it('FR-024: the faces are joined by a 1.5px line in the line colour, from the first face to the last', () => {
    const t = mount(generations());
    const line = one(t, 'people-rail-line');
    expect(styleOf(line)).toMatchObject({ position: 'absolute', height: 1.5, backgroundColor: te().border });
    expect(styleOf(line).left).toBe(`${(0.5 / 3) * 100}%`);
    expect(styleOf(line).right).toBe(`${(0.5 / 3) * 100}%`);
  });

  it('three equal columns', () => {
    const t = mount(generations());
    [0, 1, 2].forEach((c) => expect(styleOf(one(t, `people-rail-column-${c}`)).flex).toBe(1));
    none(t, 'people-rail-column-3');
  });

  it('a tap on a face opens that person\'s years (same callbacks as PeopleRail) and moves nothing', () => {
    const onTapFace = jest.fn();
    const onSelectPerson = jest.fn();
    const steps = fiveSteps();
    const t = mount(generations({ steps, onTapFace, onSelectPerson }));
    act(() => { pressable(t, 'people-rail-face-p2').props.onPress(); });
    expect(onTapFace).toHaveBeenCalledWith(1, steps[1].person, 1);
    expect(onSelectPerson).toHaveBeenCalledWith(steps[1].person);
    one(t, 'people-rail-face-p1');
    one(t, 'people-rail-face-p3');
  });

  describe('switch', () => {
    it('one horizontal switch on each link between two faces, none after the last', () => {
      const t = mount(generations());
      const sw = one(t, 'people-rail-switch-0');
      one(t, 'people-rail-switch-1');
      none(t, 'people-rail-switch-2');
      expect(styleOf(sw)).toMatchObject({
        position: 'absolute', flexDirection: 'row', borderWidth: 1, borderColor: te().border,
        borderRadius: 14, backgroundColor: te().emptySlot, padding: 2,
      });
    });

    it('today\'s labels; the chosen side filled, the other quiet; defaults to the father', () => {
      const t = mount(generations({ path: [MOTHER] }));
      const father = pressable(t, 'people-rail-father-0');
      const mother = pressable(t, 'people-rail-mother-0');
      expect(father.props.accessibilityLabel).toBe('Follow the father, Karim');
      expect(mother.props.accessibilityLabel).toBe('Follow the mother, Lina');
      expect(mother.props.accessibilityState).toMatchObject({ selected: true, disabled: false });
      expect(father.props.accessibilityState).toMatchObject({ selected: false });
      expect(styleOf(one(t, 'face-row-switch-mother-0')).backgroundColor).toBe(te().filledPill);
      expect(styleOf(one(t, 'face-row-switch-father-0')).backgroundColor).toBe(screenStyleColours(mockLook, mockCover).transparent);
      const defaults = mount(generations());
      expect(pressable(defaults, 'people-rail-father-0').props.accessibilityState).toMatchObject({ selected: true });
    });

    it('24px circles with a touch area of at least 40 by hit slop', () => {
      const t = mount(generations());
      const half = pressable(t, 'people-rail-father-0');
      const circle = styleOf(one(t, 'face-row-switch-father-0'));
      expect(circle).toMatchObject({ width: 24, height: 24, borderRadius: 12 });
      const { top, bottom, left, right } = half.props.hitSlop;
      expect(24 + top + bottom).toBeGreaterThanOrEqual(40);
      expect(24 + left + right).toBeGreaterThanOrEqual(40);
    });

    it('a missing parent is dimmed and cannot be chosen; a tap calls onChoose with depth and side', () => {
      const onChoose = jest.fn();
      const t = mount(generations({ onChoose }));
      const missing = pressable(t, 'people-rail-mother-1');
      expect(missing.props.disabled).toBe(true);
      expect(missing.props.accessibilityLabel).toBe('No mother recorded');
      expect(styleOf(one(t, 'face-row-switch-mother-1')).opacity).toBe(0.35);
      act(() => { missing.props.onPress(); });
      expect(onChoose).not.toHaveBeenCalled();
      act(() => { pressable(t, 'people-rail-mother-0').props.onPress(); });
      expect(onChoose).toHaveBeenCalledWith(0, MOTHER);
      act(() => { pressable(t, 'people-rail-father-1').props.onPress(); });
      expect(onChoose).toHaveBeenCalledWith(1, FATHER);
    });

    it('with switching unavailable both halves are dimmed and disabled', () => {
      const t = mount(generations({ canSwitch: false }));
      expect(pressable(t, 'people-rail-father-0').props.disabled).toBe(true);
      expect(pressable(t, 'people-rail-mother-0').props.disabled).toBe(true);
      expect(pressable(t, 'people-rail-father-0').props.accessibilityLabel).toBe('No father recorded');
    });
  });

  describe('arrows', () => {
    it('laid over the ends of the row (absolute, no column width), behaving as today', () => {
      const onWindowChange = jest.fn();
      const t = mount(generations({ onWindowChange }));
      none(t, 'people-rail-newer');
      const older = pressable(t, 'people-rail-older');
      expect(older.props.accessibilityLabel).toBe('Show an earlier generation');
      expect(styleOf(one(t, 'people-rail-older'))).toMatchObject({ position: 'absolute', right: 0 });
      act(() => { older.props.onPress(); });
      expect(onWindowChange).toHaveBeenCalledWith(1);
      one(t, 'people-rail-face-p4');
      none(t, 'people-rail-face-p1');
      const newer = pressable(t, 'people-rail-newer');
      expect(newer.props.accessibilityLabel).toBe('Show a more recent generation');
      expect(styleOf(one(t, 'people-rail-newer'))).toMatchObject({ position: 'absolute', left: 0 });
      act(() => { pressable(t, 'people-rail-older').props.onPress(); });
      none(t, 'people-rail-older');
      one(t, 'people-rail-face-p5');
    });

    it('a controlled window shows what it is given, clamped, and only reports moves', () => {
      const onWindowChange = jest.fn();
      const t = mount(generations({ window: 1, onWindowChange }));
      one(t, 'people-rail-face-p2');
      none(t, 'people-rail-face-p1');
      act(() => { pressable(t, 'people-rail-older').props.onPress(); });
      expect(onWindowChange).toHaveBeenCalledWith(2);
      one(t, 'people-rail-face-p2');
      const clamped = mount(generations({ window: 9 }));
      one(clamped, 'people-rail-face-p5');
      one(clamped, 'people-rail-face-p3');
    });
  });

  it('a short line keeps empty columns; the line stops at the last face; no switch past it', () => {
    const steps = fiveSteps().slice(0, 2);
    const t = mount(generations({ steps }));
    one(t, 'people-rail-column-2');
    one(t, 'people-rail-empty-2');
    one(t, 'people-rail-switch-0');
    none(t, 'people-rail-switch-1');
    expect(initialsFaces(t)).toHaveLength(2);
    expect(styleOf(one(t, 'people-rail-line')).right).toBe(`${(1.5 / 3) * 100}%`);
  });

  describe('caption', () => {
    it.each(['white', 'dark'])('%s: the chosen person\'s name (bold, ink) and life years (quiet), centred', (look) => {
      mockLook = look;
      const t = mount(generations({ chosen: [false, false, true] }));
      const caption = one(t, 'people-rail-caption');
      expect(styleOf(caption).alignItems).toBe('center');
      expect(textOf(caption)).toBe('Yousef|1931 – 1999');
      const [name, years] = caption.findAll((n) => n.type === Text);
      expect(styleOf(name)).toMatchObject({ fontSize: 14, fontWeight: '700', color: te().text });
      expect(styleOf(years).color).toBe(te().quiet);
    });

    it('"You" and "– present" for the reader; captionPerson wins; null means nobody', () => {
      expect(textOf(one(mount(generations()), 'people-rail-caption'))).toBe('You|1992 – present');
      const given = mount(generations({ captionPerson: person('x', { name: 'Amina', birthYear: 1915, deathYear: 1998 }) }));
      expect(textOf(one(given, 'people-rail-caption'))).toBe('Amina|1915 – 1998');
      none(mount(generations({ captionPerson: null })), 'people-rail-caption');
    });

    it('only when showLifeYears is asked for', () => {
      none(mount(generations({ showLifeYears: false })), 'people-rail-caption');
    });
  });

  it('draws the note it is given, and none without one', () => {
    none(mount(generations()), 'people-rail-note');
    const t = mount(generations({ note: 'At least one person stays selected.' }));
    expect(one(t, 'people-rail-note').props.children).toBe('At least one person stays selected.');
    expect(styleOf(one(t, 'people-rail-note')).color).toBe(te().quiet);
  });

  it.each(['white', 'dark'])('%s: every Text sets a colour', (look) => {
    mockLook = look;
    const t = mount(generations({ note: 'At least one person stays selected.' }));
    t.root.findAll((n) => n.type === Text)
      .filter((n) => !(n.parent && n.parent.type && n.parent.type.displayName === 'Avatar'))
      .forEach((n) => expect(styleOf(n).color).toBeTruthy());
  });
});

// 094 T016 (FR-008, FR-009, FR-024, US2; research R6; prototype timeyear / timeage): the choose
// layout, drawn when the caller does not ask for `showLifeYears` -- Same year and Same age, which
// pass `chosen`, `alwaysDimmed` (Same age), `onTapFace` (choose or leave out), `onChoose`, the
// "· Tap to choose" heading, the "chooses" hint and the "At least one person stays selected." note.
describe('FaceRow: choose (Same year / Same age)', () => {
  const {
    TIMELINE_AT_LEAST_ONE_CHOSEN_TEXT,
    TIMELINE_FACE_CHOOSES_PERSON_HINT_TEXT,
    TIMELINE_WHOSE_STORY_CHOOSE_HEADING_TEXT,
  } = require('../../../components/timeline/timelineWording');
  const { YEAR_LIST_SIDE_PADDING } = require('../../../components/timeline/YearCard');
  const { CHOOSE_COLUMNS, TE_CARD_BORDER, chooseColumnsAt } = require('../FaceRow');
  const { RAIL_ROW } = require('../RailRow');
  const { CELL_GAP } = require('../CompareRow');
  const { Card } = require('../../frame/Card');

  const choose = (props = {}) => (
    <FaceRow
      steps={fiveSteps()}
      path={[]}
      canSwitch
      chosen={[true, true, true]}
      heading={TIMELINE_WHOSE_STORY_CHOOSE_HEADING_TEXT}
      faceHint={TIMELINE_FACE_CHOOSES_PERSON_HINT_TEXT}
      window={0}
      {...props}
    />
  );
  /** A ringed face's width (52 + 2 * (2 ring + 1 gap)). */
  const RING = 58;

  it.each(['white', 'dark'])('%s: heading "Whose story · Tap to choose" in the frame heading type; no caption', (look) => {
    mockLook = look;
    const t = mount(choose());
    const heading = one(t, 'face-row-heading');
    expect(heading.props.children).toBe(TIMELINE_WHOSE_STORY_CHOOSE_HEADING_TEXT);
    expect(styleOf(heading)).toMatchObject({ fontSize: 10.5, fontWeight: '700', textTransform: 'uppercase', color: te().text });
    none(t, 'people-rail-caption');
  });

  it('R6: the faces stand over the card columns -- list padding + 12 | 46 | gap 4 + card border and padding 5.5, three columns, gap 4', () => {
    // Read from the rows themselves, so a change to RailRow or CompareRow moves the faces too.
    expect(CHOOSE_COLUMNS).toEqual({
      left: YEAR_LIST_SIDE_PADDING + RAIL_ROW.rail + RAIL_ROW.gap + RAIL_ROW.period + RAIL_ROW.gap
        + TE_CARD_BORDER + RAIL_ROW.cardPadding,
      right: YEAR_LIST_SIDE_PADDING + TE_CARD_BORDER + RAIL_ROW.cardPadding,
      gap: CELL_GAP,
    });
    // Today's values (research R6): cards start at 66; card border and padding 5.5.
    expect(RAIL_ROW.rail + RAIL_ROW.gap + RAIL_ROW.period + RAIL_ROW.gap).toBe(66);
    expect(TE_CARD_BORDER + RAIL_ROW.cardPadding).toBe(5.5);
    const t = mount(choose());
    const columns = one(t, 'face-row-choose-columns');
    expect(styleOf(columns)).toMatchObject({
      flexDirection: 'row', gap: 4, marginLeft: CHOOSE_COLUMNS.left, marginRight: CHOOSE_COLUMNS.right,
    });
    [0, 1, 2].forEach((c) => expect(styleOf(one(t, `people-rail-column-${c}`))).toMatchObject({ flex: 1, alignItems: 'center' }));
    none(t, 'people-rail-column-3');
  });

  it('the restated te card border is the frame Card own border', () => {
    const t = mount(<Card tone="te" />);
    const bordered = t.root.findAll((n) => typeof n.type === 'string' && styleOf(n).borderWidth !== undefined);
    expect(bordered.length).toBeGreaterThan(0);
    expect(styleOf(bordered[0]).borderWidth).toBe(TE_CARD_BORDER);
  });

  it('at 320 wide: three columns of equal width, centred over the cells, no overlap, arrows clear of the faces', () => {
    const cols = chooseColumnsAt(320);
    expect(cols).toHaveLength(3);
    // The cells' own span on a 320 phone: list padding 16, row 12 | 46 | rest with gap 4, card 5.5.
    const cellsLeft = 16 + 66 + 5.5;
    const cellsRight = 320 - 16 - 5.5;
    const cell = (cellsRight - cellsLeft - 8) / 3;
    cols.forEach((col, i) => {
      expect(col.left).toBeCloseTo(cellsLeft + i * (cell + 4));
      expect(col.width).toBeCloseTo(cell);
      expect(col.centre).toBeCloseTo(cellsLeft + i * (cell + 4) + cell / 2);
      // A ringed face fits inside its own column.
      expect(col.width).toBeGreaterThanOrEqual(RING);
    });
    for (let i = 1; i < cols.length; i += 1) {
      expect(cols[i].left).toBeGreaterThanOrEqual(cols[i - 1].left + cols[i - 1].width);
    }
    // The arrows are laid over the row's ends (26 wide) and do not reach a face.
    expect(cols[0].centre - RING / 2).toBeGreaterThanOrEqual(26);
    expect(cols[2].centre + RING / 2).toBeLessThanOrEqual(320 - 26);
  });

  it('FR-024: the line runs from the first face\'s centre to the last, through the column centres', () => {
    const t = mount(choose());
    const line = styleOf(one(t, 'people-rail-line'));
    expect(line).toMatchObject({ position: 'absolute', height: 1.5, backgroundColor: te().border });
    // Centre of column i in a span S with gap g: (i + 0.5) / 3 of S, plus g * (2i - 2) / 6.
    expect(line.left).toBe(`${(0.5 / 3) * 100}%`);
    expect(line.marginLeft).toBeCloseTo(-4 / 3);
    expect(line.right).toBe(`${(0.5 / 3) * 100}%`);
    expect(line.marginRight).toBeCloseTo(-4 / 3);
    // Same rule, worked at 320: the line's ends are the first and last column centres.
    const span = 320 - CHOOSE_COLUMNS.left - CHOOSE_COLUMNS.right;
    const cols = chooseColumnsAt(320);
    expect(CHOOSE_COLUMNS.left + span * (0.5 / 3) + line.marginLeft).toBeCloseTo(cols[0].centre);
    expect(320 - CHOOSE_COLUMNS.right - span * (0.5 / 3) - line.marginRight).toBeCloseTo(cols[2].centre);
  });

  it('a short line keeps empty columns and the line stops at the last face', () => {
    const t = mount(choose({ steps: fiveSteps().slice(0, 2) }));
    one(t, 'people-rail-empty-2');
    const line = styleOf(one(t, 'people-rail-line'));
    expect(line.right).toBe(`${(1.5 / 3) * 100}%`);
    expect(line.marginRight).toBeCloseTo((4 * 1 - 4) / 3);
    one(t, 'people-rail-switch-0');
    none(t, 'people-rail-switch-1');
  });

  it('names under the faces; every chosen face has the ring and the tick', () => {
    const t = mount(choose());
    expect(one(t, 'face-row-name-0').props.children).toBe('You');
    expect(one(t, 'face-row-name-1').props.children).toBe('Karim');
    expect(one(t, 'face-row-name-2').props.children).toBe('Yousef');
    [0, 1, 2].forEach((c) => {
      one(t, `people-rail-tick-${c}`);
      expect(styleOf(one(t, `people-rail-ring-${c}`))).toMatchObject({ borderColor: te().chosenEdge, opacity: 1 });
      expect(styleOf(one(t, `face-row-circle-${c}`))).toMatchObject({ width: 52, height: 52, borderColor: te().chosenEdge });
    });
  });

  it('FR-008: a left-out face and an alwaysDimmed face are faded to 0.35, without a tick', () => {
    const t = mount(choose({ chosen: [true, false, true], alwaysDimmed: [false, false, true] }));
    expect(styleOf(one(t, 'people-rail-ring-0')).opacity).toBe(1);
    expect(styleOf(one(t, 'people-rail-ring-1')).opacity).toBe(0.35);
    expect(styleOf(one(t, 'face-row-name-1')).opacity).toBe(0.35);
    none(t, 'people-rail-tick-1');
    // alwaysDimmed wins even while its column reads chosen (Same age passes a dropped column so).
    expect(styleOf(one(t, 'people-rail-ring-2')).opacity).toBe(0.35);
  });

  it('a tap chooses or leaves out: PeopleRail\'s callbacks, labels and hint, and the face stays put', () => {
    const onTapFace = jest.fn();
    const steps = fiveSteps();
    const t = mount(choose({ steps, onTapFace, chosen: [true, false, false] }));
    const face = pressable(t, 'people-rail-face-p2');
    expect(face.props.accessibilityLabel).toBe('Karim');
    expect(face.props.accessibilityHint).toBe(TIMELINE_FACE_CHOOSES_PERSON_HINT_TEXT);
    expect(face.props.accessibilityState).toMatchObject({ selected: false });
    expect(pressable(t, 'people-rail-face-p1').props.accessibilityLabel).toBe('You, chosen');
    act(() => { face.props.onPress(); });
    expect(onTapFace).toHaveBeenCalledWith(1, steps[1].person, 1);
    one(t, 'people-rail-face-p2');
  });

  describe('switch', () => {
    it('FR-008: below the name of columns 2 and 3 -- the link to the farther person -- and never under the first', () => {
      const t = mount(choose());
      const sw0 = one(t, 'people-rail-switch-0');
      const sw1 = one(t, 'people-rail-switch-1');
      none(t, 'people-rail-switch-2');
      // Inside its own column, after the face (so under the name), not laid over the row.
      const column1 = one(t, 'people-rail-column-1');
      const column2 = one(t, 'people-rail-column-2');
      expect(column1.findAll((n) => n === sw0)).toHaveLength(1);
      expect(column2.findAll((n) => n === sw1)).toHaveLength(1);
      expect(one(t, 'people-rail-column-0').findAll((n) => typeof n.type === 'string' && /^people-rail-switch-/.test(n.props.testID || ''))).toHaveLength(0);
      const s = styleOf(sw0);
      expect(s.position).not.toBe('absolute');
      expect(s).toMatchObject({ flexDirection: 'row', borderWidth: 1, borderColor: te().border, backgroundColor: te().emptySlot });
    });

    it('the smaller switch: 19px circles, 12px glyphs; 40 high by hit slop and the pair at least 40 wide', () => {
      const t = mount(choose());
      const circle = styleOf(one(t, 'face-row-switch-father-0'));
      expect(circle).toMatchObject({ width: 19, height: 19, borderRadius: 9.5 });
      const father = pressable(t, 'people-rail-father-0');
      const mother = pressable(t, 'people-rail-mother-0');
      expect(19 + father.props.hitSlop.top + father.props.hitSlop.bottom).toBeGreaterThanOrEqual(40);
      expect(19 + mother.props.hitSlop.top + mother.props.hitSlop.bottom).toBeGreaterThanOrEqual(40);
      const pairWidth = 2 * 19 + father.props.hitSlop.left + mother.props.hitSlop.right;
      expect(pairWidth).toBeGreaterThanOrEqual(40);
      const glyphs = one(t, 'face-row-switch-father-0').findAll((n) => n.props.name === 'male' && n.props.size !== undefined);
      expect(glyphs[0].props.size).toBe(12);
      // It fits inside its column at 320 wide.
      expect(2 * 19 + 2 * (2 + 1)).toBeLessThanOrEqual(chooseColumnsAt(320)[1].width);
    });

    it('today\'s labels and behaviour: a tap follows the other parent; a missing parent is dimmed and disabled', () => {
      const onChoose = jest.fn();
      const t = mount(choose({ onChoose, path: [MOTHER] }));
      expect(pressable(t, 'people-rail-father-0').props.accessibilityLabel).toBe('Follow the father, Karim');
      expect(pressable(t, 'people-rail-mother-0').props.accessibilityState).toMatchObject({ selected: true });
      expect(styleOf(one(t, 'face-row-switch-mother-0')).backgroundColor).toBe(te().filledPill);
      act(() => { pressable(t, 'people-rail-father-0').props.onPress(); });
      expect(onChoose).toHaveBeenCalledWith(0, FATHER);
      const missing = pressable(t, 'people-rail-mother-1');
      expect(missing.props.disabled).toBe(true);
      expect(missing.props.accessibilityLabel).toBe('No mother recorded');
      expect(styleOf(one(t, 'face-row-switch-mother-1')).opacity).toBe(0.35);
    });
  });

  it('FR-009: arrows laid over the row\'s ends (absolute, no column width), behaving as today', () => {
    const onWindowChange = jest.fn();
    const t = mount(choose({ window: 1, onWindowChange }));
    expect(styleOf(one(t, 'people-rail-newer'))).toMatchObject({ position: 'absolute', left: 0 });
    expect(styleOf(one(t, 'people-rail-older'))).toMatchObject({ position: 'absolute', right: 0 });
    expect(styleOf(one(t, 'face-row-choose-columns')).marginLeft).toBe(CHOOSE_COLUMNS.left);
    act(() => { pressable(t, 'people-rail-older').props.onPress(); });
    expect(onWindowChange).toHaveBeenCalledWith(2);
  });

  it.each(['white', 'dark'])('%s: "At least one person stays selected." as today; every Text sets a colour', (look) => {
    mockLook = look;
    const t = mount(choose({ chosen: [true, false, false], note: TIMELINE_AT_LEAST_ONE_CHOSEN_TEXT }));
    expect(one(t, 'people-rail-note').props.children).toBe('At least one person stays selected.');
    expect(styleOf(one(t, 'people-rail-note')).color).toBe(te().quiet);
    t.root.findAll((n) => n.type === Text)
      .filter((n) => !(n.parent && n.parent.type && n.parent.type.displayName === 'Avatar'))
      .forEach((n) => expect(styleOf(n).color).toBeTruthy());
  });

  it('Generations (showLifeYears) keeps its own layout: no choose columns', () => {
    none(mount(generations()), 'face-row-choose-columns');
  });
});
