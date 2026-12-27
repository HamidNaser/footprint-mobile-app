// 094 T013 (FR-010, FR-011, FR-014, FR-025, US2-3): one Same year or Same age row in the New
// Timeline. `CompareRow` wraps T006's `RailRow` (pill = the year or the age number alone, chip =
// `total`, which the list computes) and draws today's three cards (`SameYearYears` /
// `sameAgeRows` card objects) as three cells, 64 high, corners 8, gap 4:
//   content with a picture  -> picture, count bottom left (opens that person)
//   content, no picture     -> plain box, quill and count (opens that person)
//   life event only         -> plain box, quill (opens that person)
//   Not born yet / Not N yet-> dashed outline, no fill, today's words (opens, as today)
//   nothing saved           -> plain empty box (opens, as today)
//   died                    -> plain box, today's words (opens, as today)
//   loading                 -> plain box, "Loading…", no tap of its own (falls to the row)
//   failed                  -> plain box, "Couldn't load · Try again", tap retries that person
//   left out / dropped      -> blank space, no box
// Same age cells carry their real year top right (including "—"); a content cell without a
// picture keeps "Died in Y"; no face marks. Row and card taps, testIDs and labels as today's rows.
import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { screenStyleColours } from '../../../theme/screenStyleColours';
import { SameYearGapKind } from '../../../components/timeline/sameYear/sameYearModel';
import { SameAgeGapKind } from '../../../components/timeline/sameAge/sameAgeModel';

let mockLook = 'white';
const mockCover = '#0066ad';

jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: mockLook, palette: require('../../../theme/palettes').palettes[mockLook] }),
}));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => mockCover }));
jest.mock('../../../components/media/DerivativeImage', () => {
  const actual = jest.requireActual('../../../components/media/DerivativeImage');
  const R = require('react');
  return { __esModule: true, ...actual, default: (props) => R.createElement('DerivativeImage', props) };
});

const { CompareRow } = require('../CompareRow');
const { NEW_TIMELINE_BADGE } = require('../../../theme/newTimelinePalette');

const media = (id) => ({ id, thumbnailUrl: `https://example.test/${id}.jpg` });
const mount = (el) => { let t; act(() => { t = renderer.create(el); }); return t; };
const styleOf = (node) => StyleSheet.flatten(node.props.style) || {};
const hosts = (t, id) => t.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const one = (t, id) => { const found = hosts(t, id); expect(found).toHaveLength(1); return found[0]; };
const textsIn = (node) => node.findAll((n) => n.type === Text).map((n) => [].concat(n.props.children).join(''));
const te = () => screenStyleColours(mockLook, mockCover).te;
// The innermost element with this testID and an onPress (the touchable; wrappers also match).
const tappable = (t, id) => t.root.findAll((n) => n.props.testID === id && typeof n.props.onPress === 'function').pop();

// Today's card objects (SameYearYears' `cardOf` / sameAgeRows' `cardOf`).
const content = (column, extra) => ({
  column, shown: true, kind: 'content', name: `P${column}`, label: `P${column}`,
  media: media(`m${column}`), face: { name: `P${column}`, avatar: null }, count: 4, words: '', yearText: '', ...extra,
});
const gap = (column, kind, words, extra) => ({
  column, shown: true, kind, name: `P${column}`, label: `P${column}`,
  media: null, face: null, count: null, words, yearText: '', ...extra,
});
const blank = (column) => ({ column, shown: false });

const yearRow = (cards, props) => (
  <CompareRow mode="sameYear" period={2019} cards={cards} total={7} {...props} />
);
const ageRow = (cards, props) => (
  <CompareRow mode="sameAge" period={25} cards={cards} total={7} {...props} />
);

afterEach(() => { mockLook = 'white'; });

describe('the row (FR-010, FR-011)', () => {
  it('Same year: pill is the year alone, chip is total, row testID and label as today', () => {
    const onOpen = jest.fn();
    const t = mount(yearRow([content(0), content(1), content(2)], { total: 14, onOpen }));
    expect(one(t, 'timeline-period-label').props.children).toBe('2019');
    expect(one(t, 'timeline-count-chip-label').props.children).toBe('14');
    const row = tappable(t, 'same-year-row-2019');
    expect(row.props.accessibilityLabel).toBe('2019');
    expect(row.props.accessibilityRole).toBe('button');
    act(() => { row.props.onPress(); });
    expect(onOpen).toHaveBeenCalledWith(2019);
  });

  it('Same age, US2-3: pill reads "25" alone, row testID and label "Age 25" as today', () => {
    const onOpen = jest.fn();
    const t = mount(ageRow([content(0)], { onOpen }));
    expect(one(t, 'timeline-period-label').props.children).toBe('25');
    const all = textsIn(t.root);
    expect(all).not.toContain('Age');
    expect(all.some((s) => /yrs/.test(s))).toBe(false);
    const row = tappable(t, 'same-age-row-25');
    expect(row.props.accessibilityLabel).toBe('Age 25');
    act(() => { row.props.onPress(); });
    expect(onOpen).toHaveBeenCalledWith(25);
  });

  it.each([[0], [null], [undefined]])('total %p: no chip', (total) => {
    const t = mount(yearRow([content(0)], { total }));
    expect(hosts(t, 'timeline-count-chip')).toHaveLength(0);
  });

  it('chosen and first/last pass through to the rail row', () => {
    const t = mount(yearRow([content(0)], { chosen: true, isFirst: true, isLast: true }));
    expect(styleOf(one(t, 'timeline-period-pill')).backgroundColor).toBe(te().filledPill);
    expect(hosts(t, 'timeline-rail-segment')).toHaveLength(0);
  });

  it('three columns in a row, gap 4; each cell 64 high, corners 8, flex', () => {
    const t = mount(yearRow([content(0), gap(1, 'nothingSaved', ''), blank(2)]));
    expect(styleOf(one(t, 'same-year-2019-cells'))).toMatchObject({ flexDirection: 'row', gap: 4 });
    [0, 1, 2].forEach((c) => {
      expect(styleOf(one(t, `same-year-2019-slot-${c}`))).toMatchObject({ flex: 1, minWidth: 0, height: 64 });
    });
    expect(styleOf(one(t, 'same-year-2019-card-1'))).toMatchObject({ borderRadius: 8 });
  });
});

describe.each(['white', 'dark'])('cells (FR-014), %s', (look) => {
  beforeEach(() => { mockLook = look; });

  it('content with a picture: the picture fills the cell, count bottom left with the picture icon, opens that person', () => {
    const onOpenCard = jest.fn();
    const t = mount(yearRow([content(0, { count: 9 })], { onOpenCard }));
    const pic = one(t, 'same-year-2019-picture-0');
    expect(pic.type).toBe('DerivativeImage');
    expect(pic.props.media.id).toBe('m0');
    expect(styleOf(pic)).toMatchObject({ width: '100%', height: '100%' });
    const count = one(t, 'same-year-2019-count-0');
    expect(styleOf(count)).toMatchObject({ position: 'absolute', left: 4, bottom: 4 });
    expect(textsIn(count)).toEqual(['9']);
    expect(count.findAll((n) => n.props.testID === 'icon-picture').length).toBeGreaterThan(0);
    act(() => { tappable(t, 'same-year-2019-tap-0').props.onPress(); });
    expect(onOpenCard).toHaveBeenCalledWith(2019, 0);
  });

  it('content, no picture: plain box with quill and count, opens that person', () => {
    const onOpenCard = jest.fn();
    const t = mount(yearRow([content(0, { media: null, count: 3 })], { onOpenCard }));
    const card = one(t, 'same-year-2019-card-0');
    expect(styleOf(card)).toMatchObject({ backgroundColor: te().emptySlot, borderColor: te().border, borderWidth: 1 });
    expect(styleOf(card).borderStyle).not.toBe('dashed');
    expect(card.findAll((n) => n.props.testID === 'icon-quill').length).toBeGreaterThan(0);
    expect(textsIn(card)).toContain('3');
    expect([].concat(one(t, 'same-year-2019-quill-count-0').props.children).join('')).toBe('3');
    expect(hosts(t, 'same-year-2019-count-0')).toHaveLength(0);
    expect(t.root.findAllByType('DerivativeImage')).toHaveLength(0);
    act(() => { tappable(t, 'same-year-2019-tap-0').props.onPress(); });
    expect(onOpenCard).toHaveBeenCalledWith(2019, 0);
  });

  it('life event only: plain box with quill and no count, opens that person', () => {
    const onOpenCard = jest.fn();
    const t = mount(yearRow([content(0, { media: null, count: 0 })], { onOpenCard }));
    const card = one(t, 'same-year-2019-card-0');
    expect(styleOf(card).backgroundColor).toBe(te().emptySlot);
    expect(card.findAll((n) => n.props.testID === 'icon-quill').length).toBeGreaterThan(0);
    expect(textsIn(card)).toEqual([]);
    expect(hosts(t, 'same-year-2019-count-0')).toHaveLength(0);
    act(() => { tappable(t, 'same-year-2019-tap-0').props.onPress(); });
    expect(onOpenCard).toHaveBeenCalledWith(2019, 0);
  });

  it('a picture-less content cell after the death keeps "Died in Y"; a picture hides it as today', () => {
    const t = mount(yearRow([
      content(0, { media: null, count: 2, words: 'Died in 2010' }),
      content(1, { words: 'Died in 2010' }),
    ]));
    expect(textsIn(one(t, 'same-year-2019-card-0'))).toEqual(expect.arrayContaining(['2', 'Died in 2010']));
    expect(textsIn(one(t, 'same-year-2019-card-1'))).not.toContain('Died in 2010');
  });

  it('"Not born yet": dashed outline without fill, today\'s words, opens as today', () => {
    const onOpenCard = jest.fn();
    const t = mount(yearRow([gap(0, SameYearGapKind.NOT_BORN, 'Not born yet')], { onOpenCard }));
    const card = one(t, 'same-year-2019-card-0');
    const s = styleOf(card);
    expect(s).toMatchObject({ borderStyle: 'dashed', borderWidth: 1, borderColor: te().border, borderRadius: 8 });
    expect(s.backgroundColor).toBeUndefined();
    expect(textsIn(card)).toEqual(['Not born yet']);
    act(() => { tappable(t, 'same-year-2019-tap-0').props.onPress(); });
    expect(onOpenCard).toHaveBeenCalledWith(2019, 0);
  });

  it('US2-3: "Not 25 yet" is dashed, with "—" top right', () => {
    const t = mount(ageRow([gap(0, SameAgeGapKind.NOT_YET, 'Not 25 yet', { yearText: '—' })]));
    const card = one(t, 'same-age-25-card-0');
    expect(styleOf(card).borderStyle).toBe('dashed');
    expect(textsIn(card)).toEqual(['Not 25 yet']);
    expect(textsIn(one(t, 'same-age-25-year-0'))).toEqual(['—']);
  });

  it('nothing saved: plain empty box, no words, opens as today', () => {
    const onOpenCard = jest.fn();
    const t = mount(yearRow([gap(0, SameYearGapKind.NOTHING_SAVED, '')], { onOpenCard }));
    const card = one(t, 'same-year-2019-card-0');
    expect(styleOf(card)).toMatchObject({ backgroundColor: te().emptySlot, borderColor: te().border, borderWidth: 1 });
    expect(textsIn(card)).toEqual([]);
    expect(card.findAll((n) => n.props.testID === 'icon-quill')).toHaveLength(0);
    act(() => { tappable(t, 'same-year-2019-tap-0').props.onPress(); });
    expect(onOpenCard).toHaveBeenCalledWith(2019, 0);
  });

  it('died: plain box with today\'s words (Same age with the age), opens as today', () => {
    const onOpenCard = jest.fn();
    const t = mount(ageRow([gap(0, SameAgeGapKind.DIED, 'Died in 1998, at 20', { yearText: '—' })], { onOpenCard }));
    const card = one(t, 'same-age-25-card-0');
    expect(styleOf(card).backgroundColor).toBe(te().emptySlot);
    expect(styleOf(card).borderStyle).not.toBe('dashed');
    expect(textsIn(card)).toEqual(['Died in 1998, at 20']);
    act(() => { tappable(t, 'same-age-25-tap-0').props.onPress(); });
    expect(onOpenCard).toHaveBeenCalledWith(25, 0);
  });

  it('loading: plain box, "Loading…", no tap of its own (the row takes it)', () => {
    const t = mount(yearRow([gap(0, SameYearGapKind.LOADING, 'Loading…')], { onOpenCard: jest.fn() }));
    const card = one(t, 'same-year-2019-card-0');
    expect(styleOf(card).backgroundColor).toBe(te().emptySlot);
    expect(textsIn(card)).toEqual(['Loading…']);
    expect(t.root.findAll((n) => n.props.testID === 'same-year-2019-tap-0')).toHaveLength(0);
  });

  it('failed: plain box, "Couldn\'t load · Try again", tap retries that person', () => {
    const onRetryPerson = jest.fn();
    const onOpenCard = jest.fn();
    const t = mount(yearRow([blank(0), gap(1, SameYearGapKind.FAILED, "Couldn't load · Try again")], { onRetryPerson, onOpenCard }));
    const card = one(t, 'same-year-2019-card-1');
    expect(textsIn(card)).toEqual(["Couldn't load · Try again"]);
    act(() => { tappable(t, 'same-year-2019-tap-1').props.onPress(); });
    expect(onRetryPerson).toHaveBeenCalledWith(1);
    expect(onOpenCard).not.toHaveBeenCalled();
  });

  it('failed with no retry given: no tap of its own, as today', () => {
    const t = mount(yearRow([gap(0, SameYearGapKind.FAILED, "Couldn't load · Try again")]));
    expect(t.root.findAll((n) => n.props.testID === 'same-year-2019-tap-0')).toHaveLength(0);
  });

  it('left out (or dropped): blank space, no box, no tap', () => {
    const t = mount(ageRow([content(0), blank(1), gap(2, SameAgeGapKind.DROPPED, '')]));
    [1, 2].forEach((c) => {
      const slot = one(t, `same-age-25-slot-${c}`);
      expect(styleOf(slot).backgroundColor).toBeUndefined();
      expect(styleOf(slot).borderWidth).toBeUndefined();
      expect(hosts(t, `same-age-25-card-${c}`)).toHaveLength(0);
      expect(t.root.findAll((n) => n.props.testID === `same-age-25-tap-${c}`)).toHaveLength(0);
    });
  });

  it('words are 11px quiet and centred; every Text sets a colour', () => {
    const t = mount(yearRow([gap(0, SameYearGapKind.NOT_BORN, 'Not born yet'), gap(1, SameYearGapKind.DIED, 'Died in 1990'), content(2)]));
    const words = t.root.findAll((n) => n.type === Text && [].concat(n.props.children).join('') === 'Died in 1990')[0];
    expect(styleOf(words)).toMatchObject({ fontSize: 11, color: te().quiet, textAlign: 'center' });
    t.root.findAll((n) => n.type === Text).forEach((n) => expect(styleOf(n).color).toBeTruthy());
  });
});

describe('year top right and no face marks', () => {
  it('Same age: each shown cell shows its real year top right, on pictures and boxes alike', () => {
    const t = mount(ageRow([
      content(0, { yearText: '2019' }),
      gap(1, SameAgeGapKind.NOTHING_SAVED, '', { yearText: '1993' }),
      blank(2),
    ]));
    const y0 = one(t, 'same-age-25-year-0');
    expect(textsIn(y0)).toEqual(['2019']);
    expect(styleOf(y0)).toMatchObject({ position: 'absolute', top: 4, right: 4 });
    expect(y0.props.pointerEvents).toBe('none');
    expect(textsIn(one(t, 'same-age-25-year-1'))).toEqual(['1993']);
    expect(hosts(t, 'same-age-25-year-2')).toHaveLength(0);
  });

  it('badge look (brief): white at 87% with #222 text, 10px 700, corners 7, padding 0 6 (year 0 5)', () => {
    expect(NEW_TIMELINE_BADGE).toEqual({ fill: '#ffffffde', text: '#222222' });
    const t = mount(ageRow([content(0, { yearText: '2019', count: 9 })]));
    const count = one(t, 'same-age-25-count-0');
    const year = one(t, 'same-age-25-year-0');
    expect(styleOf(count)).toMatchObject({ backgroundColor: NEW_TIMELINE_BADGE.fill, borderRadius: 7, paddingVertical: 0, paddingHorizontal: 6 });
    expect(styleOf(year)).toMatchObject({ backgroundColor: NEW_TIMELINE_BADGE.fill, borderRadius: 7, paddingVertical: 0, paddingHorizontal: 5 });
    [count, year].forEach((b) => b.findAll((n) => n.type === Text).forEach((n) => {
      expect(styleOf(n)).toMatchObject({ color: NEW_TIMELINE_BADGE.text, fontSize: 10, fontWeight: '700' });
    }));
    const { PictureIcon } = require('../icons');
    expect(count.findByType(PictureIcon).props.color).toBe(NEW_TIMELINE_BADGE.text);
  });

  it('Same year: no year badge unless the card carries one (as today)', () => {
    const t = mount(yearRow([content(0)]));
    expect(hosts(t, 'same-year-2019-year-0')).toHaveLength(0);
  });

  it('no face mark on any cell', () => {
    const t = mount(yearRow([content(0), content(1, { media: null })]));
    expect(t.root.findAll((n) => n.props.avatar !== undefined || n.props.src !== undefined)).toHaveLength(0);
  });
});

describe('labels (as today)', () => {
  it('uses labelFor(card, period) when given', () => {
    const labelFor = jest.fn(() => 'custom label');
    const t = mount(yearRow([content(0)], { labelFor }));
    expect(tappable(t, 'same-year-2019-tap-0').props.accessibilityLabel).toBe('custom label');
    expect(labelFor).toHaveBeenCalledWith(expect.objectContaining({ column: 0 }), 2019);
  });

  it('Same year default: today\'s "P0, 2019, 4 memories" / words', () => {
    const t = mount(yearRow([content(0), content(1, { count: 1 }), gap(2, SameYearGapKind.NOT_BORN, 'Not born yet')]));
    expect(tappable(t, 'same-year-2019-tap-0').props.accessibilityLabel).toBe('P0, 2019, 4 memories');
    expect(tappable(t, 'same-year-2019-tap-1').props.accessibilityLabel).toBe('P1, 2019, 1 memory');
    expect(tappable(t, 'same-year-2019-tap-2').props.accessibilityLabel).toBe('P2, 2019, Not born yet');
  });

  it('Same age default: today\'s "P0, age 25, 2019, 4 memories"', () => {
    const t = mount(ageRow([content(0, { yearText: '2019' }), gap(1, SameAgeGapKind.NOT_YET, 'Not 25 yet', { yearText: '—' })]));
    expect(tappable(t, 'same-age-25-tap-0').props.accessibilityLabel).toBe('P0, age 25, 2019, 4 memories');
    expect(tappable(t, 'same-age-25-tap-1').props.accessibilityLabel).toBe('P1, age 25, —, Not 25 yet');
  });

  it('card taps are buttons with today\'s testIDs, inside the row', () => {
    const t = mount(yearRow([content(0)]));
    const tap = t.root.findAll((n) => n.type === TouchableOpacity && n.props.testID === 'same-year-2019-tap-0');
    expect(tap).toHaveLength(1);
    expect(tap[0].props.accessibilityRole).toBe('button');
  });
});
