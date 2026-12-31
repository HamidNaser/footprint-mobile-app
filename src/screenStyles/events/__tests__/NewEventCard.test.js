// 096 T005 (FR-007 to FR-011, FR-016, FR-018, FR-019; US1-4, US1-5, US2-1, US2-2): the New event
// card. Picture; middle: title with mark, subtitle, date and place, faces and "N going"; right:
// pill and chevron. Title at most two lines with the mark outside the truncated text; picture is
// the cover, else the template's cover, else the template icon (always the icon in `preview`);
// no calendar, location or pill icon; press calls onPress(event) and dims to 0.85; colours from
// the frame's `te` set on both looks, never a light card on Dark.
import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { screenStyleColours } from '../../../theme/screenStyleColours';

let mockLook = 'white';
jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: mockLook, palette: require('../../../theme/palettes').palettes[mockLook] }),
}));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => '#0066ad' }));
jest.mock('@expo/vector-icons', () => {
  const Ionicons = () => null;
  return { Ionicons };
});
// A template with no cover of its own, so the icon fallback can be reached (every real one has one).
jest.mock('../../../data/eventsData', () => {
  const actual = jest.requireActual('../../../data/eventsData');
  return {
    ...actual,
    getTemplate: (id) => (id === 'bare' ? { id: 'bare', icon: 'star' } : actual.getTemplate(id)),
  };
});

const { Ionicons } = require('@expo/vector-icons');
const { EVENT_TEMPLATES } = require('../../../data/eventsData');
const { NewEventCard } = require('../NewEventCard');
const { Gradient } = require('../../frame/Gradient');

const COVER = '#0066ad';
const te = () => screenStyleColours(mockLook, COVER).te;

const mount = (el) => { let t; act(() => { t = renderer.create(el); }); return t; };
const styleOf = (node) => StyleSheet.flatten(node.props.style) || {};
const textOf = (n) => [].concat(n.props.children).flat(3).filter((x) => typeof x === 'string' || typeof x === 'number').join('');
const texts = (t) => t.root.findAll((n) => n.type === Text).map(textOf);
const byId = (t, id) => t.root.findAll((n) => n.props && n.props.testID === id && typeof n.type === 'string');
const one = (t, id) => {
  const found = t.root.findAll((n) => n.props && n.props.testID === id);
  if (!found.length) throw new Error(`no ${id}`);
  return found[0];
};
const icons = (t) => t.root.findAll((n) => n.type === Ionicons);

const guests = (statuses) => statuses.map((status, i) => ({ id: `g${i}`, name: `Guest ${i}`, status }));

const full = {
  id: 'e1',
  tab: 'invites',
  title: 'Spring dinner',
  subtitle: 'At the old house',
  date: '2027-01-16',
  location: { name: 'Lenexa' },
  templateId: 'birthday',
  coverImage: 'https://example.test/cover.jpg',
  rsvp: 'going',
  mark: 'new',
  guests: guests(['going', 'going', 'maybe', 'declined', 'invited']),
};

const ORDER = [
  'new-event-picture',
  'new-event-title',
  'new-event-mark',
  'new-event-subtitle',
  'new-event-date',
  'new-event-faces',
  'new-event-going',
  'new-event-pill',
  'new-event-chevron',
];

describe.each(['white', 'dark'])('NewEventCard (%s)', (look) => {
  beforeEach(() => { mockLook = look; });

  it('shows every part in order: picture, title with mark, subtitle, date and place, faces, N going, pill, chevron (FR-007, US1-4)', () => {
    const t = mount(<NewEventCard event={full} tab="invites" onPress={() => {}} />);
    const seen = [];
    t.root.findAll((n) => n.props && ORDER.includes(n.props.testID)).forEach((n) => {
      if (!seen.includes(n.props.testID)) seen.push(n.props.testID);
    });
    expect(seen).toEqual(ORDER);
    const all = texts(t);
    expect(all).toEqual(expect.arrayContaining([
      'Spring dinner', 'New', 'At the old house', 'Sat, Jan 16 · Lenexa', '+1', '2 going', 'Going',
    ]));
    expect(t.root.findAll((n) => n.props && n.props.testID === 'guest-face' && typeof n.type === 'string')).toHaveLength(4);
  });

  it('keeps the title to two lines and the mark outside the truncated text (FR-009)', () => {
    const t = mount(<NewEventCard event={{ ...full, title: 'A very long title '.repeat(10) }} tab="invites" />);
    const title = one(t, 'new-event-title');
    expect(title.type).toBe(Text);
    expect(title.props.numberOfLines).toBe(2);
    expect(styleOf(title).flexShrink).toBe(1);
    // the mark is not inside the title's text, and never shrinks
    expect(title.findAll((n) => n.props && n.props.testID === 'new-event-mark')).toHaveLength(0);
    const mark = one(t, 'new-event-mark');
    expect(styleOf(mark).flexShrink).toBe(0);
    // title and mark share one row
    const row = title.parent;
    expect(styleOf(row).flexDirection).toBe('row');
    expect(row.findAll((n) => n === mark)).toHaveLength(1);
  });

  it('shows Untitled event when the title is empty', () => {
    const t = mount(<NewEventCard event={{ ...full, title: '  ' }} tab="invites" />);
    expect(textOf(byId(t, 'new-event-title')[0])).toBe('Untitled event');
  });

  it('keeps the subtitle to one line and lets date and place wrap; omits each when missing (FR-009)', () => {
    const t = mount(<NewEventCard event={full} tab="invites" />);
    expect(byId(t, 'new-event-subtitle')[0].props.numberOfLines).toBe(1);
    expect(byId(t, 'new-event-date')[0].props.numberOfLines).toBeUndefined();

    const bare = mount(<NewEventCard event={{ ...full, subtitle: '', date: null, location: null }} tab="invites" />);
    expect(byId(bare, 'new-event-subtitle')).toHaveLength(0);
    expect(byId(bare, 'new-event-date')).toHaveLength(0);
  });

  it('shows No guests yet and no N going when there are no guests', () => {
    const t = mount(<NewEventCard event={{ ...full, guests: [] }} tab="invites" />);
    expect(texts(t)).toContain('No guests yet');
    expect(byId(t, 'new-event-going')).toHaveLength(0);
  });

  it('shows the cover image first (picture rule 1)', () => {
    const t = mount(<NewEventCard event={full} tab="invites" />);
    const img = t.root.findAllByType(Image);
    expect(img).toHaveLength(1);
    expect(img[0].props.source).toEqual({ uri: full.coverImage });
  });

  it('else the template\'s cover (picture rule 2)', () => {
    const t = mount(<NewEventCard event={{ ...full, coverImage: null }} tab="invites" />);
    const img = t.root.findAllByType(Image);
    expect(img).toHaveLength(1);
    expect(img[0].props.source).toEqual({ uri: EVENT_TEMPLATES.find((x) => x.id === 'birthday').cover });
  });

  it('else the template icon (picture rule 3)', () => {
    const t = mount(<NewEventCard event={{ ...full, coverImage: null, templateId: 'bare' }} tab="invites" />);
    expect(t.root.findAllByType(Image)).toHaveLength(0);
    const icon = one(t, 'new-event-template-icon');
    expect(icon.props.name).toBe('star');
    expect(icon.props.color).toBe(te().text);
  });

  it('with preview always shows the template icon, never a remote picture', () => {
    const t = mount(<NewEventCard event={full} tab="invites" preview />);
    expect(t.root.findAllByType(Image)).toHaveLength(0);
    expect(one(t, 'new-event-template-icon').props.name).toBe('gift');
  });

  it('has a 54px square picture with 8px corners (FR-018)', () => {
    const t = mount(<NewEventCard event={full} tab="invites" />);
    const s = styleOf(byId(t, 'new-event-picture')[0]);
    expect(s.width).toBe(54);
    expect(s.height).toBe(54);
    expect(s.borderRadius).toBe(8);
    expect(s.overflow).toBe('hidden');
  });

  it('draws no calendar, location or pill icon: the only icon with a cover is the chevron', () => {
    const t = mount(<NewEventCard event={full} tab="invites" />);
    const names = icons(t).map((i) => i.props.name);
    expect(names).toEqual(['chevron-forward']);
    expect(one(t, 'new-event-pill').findAll((n) => n.type === Ionicons)).toHaveLength(0);
  });

  it('draws the chevron 18px in the quiet colour (FR-019)', () => {
    const t = mount(<NewEventCard event={full} tab="invites" />);
    const chevron = one(t, 'new-event-chevron');
    expect(chevron.type).toBe(Ionicons);
    expect(chevron.props.size).toBe(18);
    expect(chevron.props.color).toBe(te().quiet);
  });

  it.each([
    [{ mark: 'new' }, 'New'],
    [{ mark: 'changed' }, 'Changed'],
    [{ mark: 'new', status: 'cancelled' }, 'Cancelled'],
  ])('shows a guest the mark for %j as %s (FR-010, US2-1)', (extra, word) => {
    const t = mount(<NewEventCard event={{ ...full, ...extra }} tab="invites" />);
    const tags = byId(t, 'new-event-mark');
    expect(tags).toHaveLength(1);
    expect(texts({ root: tags[0] })).toEqual([word]);
  });

  it('never shows New or Changed on the host\'s own event, but shows Cancelled with no pill (FR-010, FR-011, US2-2)', () => {
    const own = mount(<NewEventCard event={{ ...full, tab: 'my', mark: 'new', status: 'published' }} tab="my" />);
    expect(byId(own, 'new-event-mark')).toHaveLength(0);
    expect(textOf(byId(own, 'new-event-pill-text')[0])).toBe('Published');

    const cancelled = mount(<NewEventCard event={{ ...full, tab: 'my', status: 'cancelled' }} tab="my" />);
    expect(texts({ root: byId(cancelled, 'new-event-mark')[0] })).toEqual(['Cancelled']);
    expect(byId(cancelled, 'new-event-pill')).toHaveLength(0);
  });

  it.each([
    ['invites', { rsvp: 'going' }, 'Going'],
    ['invites', { rsvp: 'maybe' }, 'Maybe'],
    ['invites', { rsvp: 'declined' }, "Can't go"],
    ['invites', { rsvp: undefined }, 'Invited'],
    ['my', { status: 'published', tab: 'my' }, 'Published'],
    ['drafts', { status: 'draft', tab: 'drafts' }, 'Draft'],
  ])('reads the pill on %s for %j as %s, one line (FR-011)', (tab, extra, word) => {
    const t = mount(<NewEventCard event={{ ...full, ...extra }} tab={tab} />);
    const text = byId(t, 'new-event-pill-text')[0];
    expect(textOf(text)).toBe(word);
    expect(text.props.numberOfLines).toBe(1);
  });

  it('calls onPress with the event and dims to 0.85 on press (FR-018)', () => {
    const onPress = jest.fn();
    const t = mount(<NewEventCard event={full} tab="invites" onPress={onPress} />);
    const button = t.root.findByType(TouchableOpacity);
    expect(button.props.activeOpacity).toBe(0.85);
    act(() => { button.props.onPress(); });
    expect(onPress).toHaveBeenCalledWith(full);
  });

  it('has the card\'s sizes: 10 sides, 7x9 padding, 7 below, gap 10, 1.5 border, 11 corners, shadow black at 6% Light / 30% Dark (103 T002)', () => {
    const t = mount(<NewEventCard event={full} tab="invites" />);
    const s = styleOf(t.root.findByType(TouchableOpacity));
    expect(s).toMatchObject({
      flexDirection: 'row',
      alignItems: 'center',
      marginHorizontal: 10,
      marginBottom: 7,
      paddingVertical: 7,
      paddingHorizontal: 9,
      gap: 10,
      borderWidth: 1.5,
      borderRadius: 11,
    });
    expect(s.borderColor).toBe(te().border);
    expect(s.shadowColor).toBe('#000000');
    expect(s.shadowOpacity).toBe(mockLook === 'dark' ? 0.3 : 0.06);
    expect(s.shadowOffset).toEqual({ width: 0, height: 1 });
    expect(s.shadowRadius).toBe(3);
  });

  it('fills the card with the te gradient, and on Dark no card is light (FR-016, US1-5)', () => {
    const t = mount(<NewEventCard event={full} tab="invites" />);
    const g = t.root.findByType(Gradient);
    expect(g.props.colors).toEqual(te().card);
    if (look === 'dark') {
      g.props.colors.forEach((hex) => expect(luminance(hex)).toBeLessThan(0.2));
    }
  });

  it('uses the FR-019 type sizes and te colours', () => {
    const t = mount(<NewEventCard event={full} tab="invites" />);
    const c = te();
    expect(styleOf(byId(t, 'new-event-title')[0])).toMatchObject({ fontSize: 13.5, fontWeight: '600', color: c.text });
    expect(styleOf(byId(t, 'new-event-mark')[0])).toMatchObject({
      backgroundColor: c.pill, borderRadius: 8, paddingVertical: 1, paddingHorizontal: 6, marginLeft: 5,
    });
    expect(styleOf(byId(t, 'new-event-mark-text')[0])).toMatchObject({ fontSize: 10, fontWeight: '700', color: c.text });
    ['new-event-subtitle', 'new-event-date', 'new-event-going'].forEach((id) => {
      expect(styleOf(byId(t, id)[0])).toMatchObject({ fontSize: 11.5, color: c.quiet });
    });
    expect(styleOf(byId(t, 'new-event-faces')[0]).marginTop).toBe(3);
    expect(styleOf(byId(t, 'new-event-pill')[0])).toMatchObject({
      backgroundColor: c.pill, borderRadius: 10, paddingVertical: 2, paddingHorizontal: 9,
    });
    expect(styleOf(byId(t, 'new-event-pill-text')[0])).toMatchObject({ fontSize: 11, fontWeight: '600', color: c.text });
  });

  it('sets a colour on every Text', () => {
    const t = mount(<NewEventCard event={full} tab="invites" />);
    t.root.findAll((n) => n.type === Text).forEach((n) => expect(styleOf(n).color).toBeTruthy());
  });
});

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
