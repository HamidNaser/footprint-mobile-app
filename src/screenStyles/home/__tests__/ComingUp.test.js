/**
 * 086 T008: the events split of the New Home (FR-010, FR-011, FR-033 item 4, US1 scenario 6,
 * research R3). "Coming up" holds at most three events dated today or later, soonest first, each
 * today's `HomeEventLine` (opens the event card in place, closes on a second tap), with "All
 * events" opening `Events`; nothing is drawn with none. `buildListRows` (pure) puts past events
 * after their own day's memories, only once the loaded range reaches that day, and all the rest
 * at the end once history is exhausted. Dates are strings throughout -- no clock is read.
 */
import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

let mockLook = 'white';
jest.mock('../../../theme/LookProvider', () => {
  const ReactLib = require('react');
  return {
    useLook: () => ({ look: mockLook, palette: require('../../../theme/palettes').palettes[mockLook] }),
    PaletteOverride: ({ children }) => ReactLib.createElement(ReactLib.Fragment, null, children),
  };
});
const mockNav = { navigate: jest.fn() };
jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNav }));

const { ComingUp } = require('../ComingUp');
const ComingUpDefault = require('../ComingUp').default;
const { buildListRows, upcomingEvents, COMING_UP_MAX } = require('../listRows');
const HomeEventLine = require('../../../components/home/HomeEventLine').default;
const EventCard = require('../../../components/events/EventCard').default;
const { Card } = require('../../frame/Card');
const { screenStyleColours } = require('../../../theme/screenStyleColours');

global.IS_REACT_ACT_ENVIRONMENT = true;

const TODAY = '2026-12-28';
const ev = (id, date, extra = {}) => ({ id, title: `Event ${id}`, date, guests: [], tab: 'my', ...extra });
const mem = (localId, date) => ({ localId, date });

let tree;
const draw = async (el) => { await act(async () => { tree = renderer.create(el); }); return tree; };
afterEach(async () => {
  if (tree) await act(async () => tree.unmount());
  tree = null;
  mockNav.navigate.mockClear();
  mockLook = 'white';
});
const textOf = (n) => [].concat(n.props.children).flat(3).filter((x) => typeof x === 'string' || typeof x === 'number').join('');
const texts = () => tree.root.findAllByType(Text).map(textOf);
const isLine = (n) => n.type === HomeEventLine.type && n.props.event !== undefined;
const lines = () => tree.root.findAll(isLine);
const cards = () => tree.root.findAll((n) => n.type === EventCard.type && n.props.event !== undefined);

describe('ComingUp', () => {
  it('is the default export too', () => {
    expect(ComingUpDefault).toBe(ComingUp);
  });

  it('heads the block "Coming up" with "All events" at its right', async () => {
    await draw(<ComingUp events={[ev('a', '2026-12-30')]} today={TODAY} />);
    expect(tree.root.findByProps({ testID: 'heading-row-title' }).props.children).toBe('Coming up');
    expect(texts()).toContain('All events ›');
  });

  it('lists at most three events dated today or later, soonest first, as HomeEventLines', async () => {
    const events = [
      ev('past', '2026-12-27T20:00:00'),
      ev('far', '2027-03-01'),
      ev('today', '2026-12-28T23:30:00'),
      ev('soon', '2026-12-29'),
      ev('later', '2027-01-15T09:00:00'),
    ];
    await draw(<ComingUp events={events} today={TODAY} />);
    expect(lines().map((l) => l.props.event.id)).toEqual(['today', 'soon', 'later']);
    expect(COMING_UP_MAX).toBe(3);
  });

  it('sits in the frame panel card', async () => {
    await draw(<ComingUp events={[ev('a', '2026-12-30')]} today={TODAY} />);
    const card = tree.root.findByType(Card);
    expect(card.props.tone).toBe('panel');
    expect(card.findAll(isLine)).toHaveLength(1);
  });

  it('110 T011 (FR-017): the panel card has 14 corners and 12 below it; the list adds the 12 sides', async () => {
    await draw(<ComingUp events={[ev('a', '2026-12-30')]} today={TODAY} />);
    const card = tree.root.findByType(Card);
    expect(card.props.radius).toBe(14);
    const frame = tree.root.findByProps({ testID: 'frame-card' });
    const style = [].concat(frame.props.style).flat().reduce((a, s) => ({ ...a, ...s }), {});
    expect(style.borderRadius).toBe(14);
    expect(style.marginBottom).toBe(12);
  });

  it('opens an event in place with its card, and closes it on a second tap', async () => {
    await draw(<ComingUp events={[ev('a', '2026-12-30', { tab: 'invites', rsvp: 'invited' })]} today={TODAY} />);
    expect(cards()).toHaveLength(0);
    const line = tree.root.findByProps({ testID: 'home-event-line' });
    await act(async () => line.props.onPress());
    expect(cards()).toHaveLength(1);
    expect(cards()[0].props.onPress).toBeUndefined();
    expect(mockNav.navigate).not.toHaveBeenCalled();
    await act(async () => tree.root.findByProps({ testID: 'home-event-line' }).props.onPress());
    expect(cards()).toHaveLength(0);
  });

  it('"All events" opens the Events screen', async () => {
    await draw(<ComingUp events={[ev('a', '2026-12-30')]} today={TODAY} />);
    const link = tree.root.find((n) => n.props.testID === 'coming-up-all-events' && typeof n.props.onPress === 'function');
    expect(link.props.accessibilityRole).toBe('button');
    await act(async () => link.props.onPress());
    expect(mockNav.navigate).toHaveBeenCalledWith('Events');
  });

  it('draws nothing with no upcoming events', async () => {
    await draw(<ComingUp events={[ev('old', '2026-12-01')]} today={TODAY} />);
    expect(tree.toJSON()).toBeNull();
    await act(async () => tree.update(<ComingUp events={[]} today={TODAY} />));
    expect(tree.toJSON()).toBeNull();
    await act(async () => tree.update(<ComingUp today={TODAY} />));
    expect(tree.toJSON()).toBeNull();
  });

  it.each(['white', 'dark'])('colours its own texts from the panel colours (%s)', async (look) => {
    mockLook = look;
    await draw(<ComingUp events={[ev('a', '2026-12-30')]} today={TODAY} />);
    const { panel } = screenStyleColours(look, '#0066ad');
    const link = tree.root.findByProps({ testID: 'coming-up-all-events-text' });
    expect([].concat(link.props.style).reduce((a, s) => ({ ...a, ...s }), {}).color).toBe(panel.strong);
  });
});

describe('upcomingEvents', () => {
  it('keeps today and later, soonest first, at most three, reading the day as a string', () => {
    const list = [ev('x', '2026-12-28T00:00:00'), ev('y', '2026-12-27T23:59:59'), ev('z', '2026-12-28')];
    expect(upcomingEvents(list, TODAY).map((e) => e.id)).toEqual(['x', 'z']);
  });
  it('ignores events with no readable date, and tolerates no list', () => {
    expect(upcomingEvents([ev('a', null), ev('b', 'soon'), ev('c', '2027-01-01')], TODAY).map((e) => e.id)).toEqual(['c']);
    expect(upcomingEvents(undefined, TODAY)).toEqual([]);
  });
});

describe('buildListRows', () => {
  const ids = (rows) => rows.map((r) => r.key);

  it('puts a comingUp row first when there are upcoming events, carrying them', () => {
    const rows = buildListRows({
      memories: [mem('m1', '2026-12-20')],
      events: [ev('u1', '2027-01-02'), ev('u2', '2026-12-28')],
      today: TODAY,
      exhausted: false,
    });
    expect(rows[0]).toEqual({ type: 'comingUp', key: 'coming-up', events: [expect.objectContaining({ id: 'u2' }), expect.objectContaining({ id: 'u1' })] });
    expect(rows[1]).toEqual({ type: 'memory', key: 'memory-m1', memory: expect.objectContaining({ localId: 'm1' }) });
  });

  it('has no comingUp row when nothing is upcoming', () => {
    const rows = buildListRows({ memories: [mem('m1', '2026-12-20')], events: [], today: TODAY, exhausted: false });
    expect(ids(rows)).toEqual(['memory-m1']);
  });

  it('puts a past event after its own day\'s memories, once the loaded range reaches the day', () => {
    const rows = buildListRows({
      memories: [mem('m1', '2026-12-20'), mem('m2', '2026-12-15'), mem('m3', '2026-12-15'), mem('m4', '2026-12-10')],
      events: [ev('e15', '2026-12-15T19:00:00'), ev('e12', '2026-12-12')],
      today: TODAY,
      exhausted: false,
    });
    expect(ids(rows)).toEqual(['memory-m1', 'memory-m2', 'memory-m3', 'event-e15', 'event-e12', 'memory-m4']);
    expect(rows[3]).toEqual({ type: 'event', key: 'event-e15', event: expect.objectContaining({ id: 'e15' }) });
  });

  it('shows a past event on the oldest loaded day itself, after that day\'s memories', () => {
    const rows = buildListRows({
      memories: [mem('m1', '2026-12-20'), mem('m2', '2026-12-15')],
      events: [ev('e15', '2026-12-15')],
      today: TODAY,
      exhausted: false,
    });
    expect(ids(rows)).toEqual(['memory-m1', 'memory-m2', 'event-e15']);
  });

  it('holds back a past event older than the loaded range until history is exhausted', () => {
    const input = {
      memories: [mem('m1', '2026-12-20'), mem('m2', '2026-12-15')],
      events: [ev('e01', '2026-12-01'), ev('e2025', '2025-06-03'), ev('e18', '2026-12-18')],
      today: TODAY,
    };
    expect(ids(buildListRows({ ...input, exhausted: false }))).toEqual(['memory-m1', 'event-e18', 'memory-m2']);
    expect(ids(buildListRows({ ...input, exhausted: true }))).toEqual(
      ['memory-m1', 'event-e18', 'memory-m2', 'event-e01', 'event-e2025'],
    );
  });

  it('puts past events newer than every memory before the first memory', () => {
    const rows = buildListRows({
      memories: [mem('m1', '2026-12-20')],
      events: [ev('e27', '2026-12-27'), ev('u', '2026-12-29')],
      today: TODAY,
      exhausted: false,
    });
    expect(ids(rows)).toEqual(['coming-up', 'event-e27', 'memory-m1']);
  });

  it('with no memories loaded: no past events until exhausted, then all of them, newest first', () => {
    const input = { memories: [], events: [ev('a', '2026-01-01'), ev('b', '2026-11-01')], today: TODAY };
    expect(buildListRows({ ...input, exhausted: false })).toEqual([]);
    expect(ids(buildListRows({ ...input, exhausted: true }))).toEqual(['event-b', 'event-a']);
  });

  it('orders a month- or year-only memory by its string, never a parsed date', () => {
    // A day inside a month or year sorts before that month- or year-only memory.
    const rows = buildListRows({
      memories: [mem('m1', '2026-08-20'), mem('m2', '2026-08'), mem('m3', '2025')],
      events: [ev('e10', '2026-08-10'), ev('e2025', '2025-03-01')],
      today: TODAY,
      exhausted: false,
    });
    expect(ids(rows)).toEqual(['memory-m1', 'event-e10', 'memory-m2', 'event-e2025', 'memory-m3']);
  });

  it("a month- or year-only memory sorts on the 1st / 1 January: that day's event follows it", () => {
    const month = buildListRows({
      memories: [mem('m2', '2026-08')],
      events: [ev('e1', '2026-08-01'), ev('e2', '2026-08-02')],
      today: TODAY,
      exhausted: true,
    });
    expect(ids(month)).toEqual(['event-e2', 'memory-m2', 'event-e1']);
    const year = buildListRows({
      memories: [{ localId: 'm3', date: '2025-06-15', datePrecision: 'year' }],
      events: [ev('e3', '2025-01-01'), ev('e4', '2025-01-02')],
      today: TODAY,
      exhausted: true,
    });
    expect(ids(year)).toEqual(['event-e4', 'memory-m3', 'event-e3']);
  });

  it('a memory with no readable date does not release older events before history is exhausted', () => {
    const input = {
      memories: [mem('m1', '2026-12-20'), mem('m2', null)],
      events: [ev('old', '2026-12-10')],
      today: TODAY,
    };
    expect(ids(buildListRows({ ...input, exhausted: false }))).toEqual(['memory-m1', 'memory-m2']);
    expect(ids(buildListRows({ ...input, exhausted: true }))).toEqual(['memory-m1', 'memory-m2', 'event-old']);
  });

  it('an event with no id is skipped, never keyed event-undefined', () => {
    const rows = buildListRows({
      events: [ev(undefined, '2026-12-25'), ev(undefined, '2026-12-24'), ev('ok', '2026-12-23')],
      today: TODAY,
      exhausted: true,
    });
    expect(ids(rows)).toEqual(['event-ok']);
    expect(upcomingEvents([ev(undefined, '2026-12-30')], TODAY)).toEqual([]);
  });

  it('keys stay unique: a repeated event id is listed once; a memory falls back to id, then position', () => {
    const rows = buildListRows({
      memories: [{ id: 'srv1', date: '2026-12-20' }, { date: '2026-12-19' }],
      events: [ev('d', '2026-12-25'), ev('d', '2026-12-25')],
      today: TODAY,
      exhausted: true,
    });
    expect(ids(rows)).toEqual(['event-d', 'memory-srv1', 'memory-at-1']);
    expect(new Set(ids(rows)).size).toBe(rows.length);
  });

  it('tolerates missing inputs and skips events with no readable date', () => {
    expect(buildListRows({ today: TODAY })).toEqual([]);
    expect(buildListRows({ events: [ev('n', null)], today: TODAY, exhausted: true })).toEqual([]);
  });
});
