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
    // The reader's own avatar keeps their real initials.
    expect(avatars(t)[0].props.name).toBe('Maria');
  });

  it('FR-024: 52px faces with a white border, the chosen one in the chosen edge, with a ring and a tick', () => {
    const t = mount(generations({ chosen: [false, true, false] }));
    const chosenFace = one(t, 'face-row-circle-1');
    const otherFace = one(t, 'face-row-circle-0');
    expect(styleOf(chosenFace)).toMatchObject({ width: 52, height: 52, borderRadius: 26, borderWidth: 2, borderColor: te().chosenEdge });
    expect(styleOf(otherFace)).toMatchObject({ width: 52, height: 52, borderWidth: 2, borderColor: palettes.white.onMedia });
    expect(avatars(t)[0].props.size).toBe(48);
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
    expect(avatars(t)).toHaveLength(2);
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
