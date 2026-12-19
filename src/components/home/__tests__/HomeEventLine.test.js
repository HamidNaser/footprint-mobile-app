/**
 * 028 T011 -- `HomeEventLine`: an event on Home as one line (icon, title, civil date, no time)
 * that opens `EventCard` in place and closes again (FR-008, research R6). The expanded card is
 * given no `onPress`, so opening never navigates to the screen that has Delete, Edit and Share.
 */

import React from 'react';
import { Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import renderer, { act } from 'react-test-renderer';

import HomeEventLine from '../HomeEventLine';
import EventCard from '../../events/EventCard';

global.IS_REACT_ACT_ENVIRONMENT = true;

const event = (overrides = {}) => ({
  id: 'ev1',
  title: 'Family dinner',
  date: '2026-11-30T19:00:00',
  templateId: undefined,
  guests: [],
  tab: 'invites',
  ...overrides,
});

const trees = [];
const render = async (props = {}) => {
  let tree;
  await act(async () => {
    tree = renderer.create(<HomeEventLine event={event()} {...props} />);
  });
  trees.push(tree);
  return tree;
};

afterEach(() => {
  while (trees.length) {
    const tree = trees.pop();
    try {
      act(() => tree.unmount());
    } catch {
      /* already gone */
    }
  }
});

const texts = (tree) =>
  tree.root
    .findAllByType(Text)
    .map((t) => (Array.isArray(t.props.children) ? t.props.children.join('') : t.props.children))
    .filter((v) => typeof v === 'string');

/** The `EventCard` elements inside the line's open slot (EventCard is memo-wrapped). */
const cardNodes = (tree) =>
  tree.root.findAll((node) => node.type === EventCard.type && node.props.event !== undefined);

const line = (tree) => tree.root.findByProps({ testID: 'home-event-line' });
const tap = async (tree) => {
  await act(async () => {
    line(tree).props.onPress();
  });
};

describe('HomeEventLine (028 FR-008)', () => {
  it('shows an icon, the title and the civil date, and no time', async () => {
    const tree = await render();
    const shown = texts(tree);

    expect(shown).toContain('Family dinner');
    expect(shown).toContain('30 November 2026');
    expect(shown.join(' ')).not.toMatch(/\d{1,2}:\d{2}|AM|PM/);
    expect(tree.root.findAllByType(Ionicons).length).toBeGreaterThan(0);
    expect(cardNodes(tree)).toHaveLength(0);
  });

  it('names the civil day, not the shifted one, for a late-evening date', async () => {
    const tree = await render({ event: event({ date: '2026-11-30T23:59:00' }) });
    expect(texts(tree)).toContain('30 November 2026');

    const utc = await render({ event: event({ date: '2026-11-30T23:59:00Z' }) });
    expect(texts(utc)).toContain('30 November 2026');
  });

  it('opens the event card in place on tap, with no Delete, Edit or Share', async () => {
    const tree = await render();
    await tap(tree);

    const cards = cardNodes(tree);
    expect(cards).toHaveLength(1);
    expect(cards[0].props.event.id).toBe('ev1');
    // No onPress is passed, so opening cannot navigate to the screen that has the actions.
    expect(cards[0].props.onPress).toBeUndefined();
    for (const word of ['Delete', 'Edit', 'Share']) {
      expect(texts(tree).some((t) => t.includes(word))).toBe(false);
    }
    expect(line(tree).props.accessibilityState).toEqual(expect.objectContaining({ expanded: true }));
  });

  it('closes again on a second tap', async () => {
    const tree = await render();
    await tap(tree);
    await tap(tree);

    expect(cardNodes(tree)).toHaveLength(0);
    expect(line(tree).props.accessibilityState).toEqual(expect.objectContaining({ expanded: false }));
  });
});

describe('HomeEventLine marks (069 T068, FR-006, FR-007, FR-013)', () => {
  const lineMarks = (tree) =>
    line(tree)
      .findAllByType(Text)
      .filter((t) => t.props.testID === 'event-mark')
      .map((t) => (Array.isArray(t.props.children) ? t.props.children.join('') : t.props.children));

  it('marks the line New or Changed from mark, for a guest', async () => {
    expect(lineMarks(await render({ event: event({ mark: 'new' }) }))).toEqual(['New']);
    expect(lineMarks(await render({ event: event({ mark: 'changed' }) }))).toEqual(['Changed']);
  });

  it('marks the line Cancelled from status, and Cancelled wins over New and Changed', async () => {
    expect(lineMarks(await render({ event: event({ status: 'cancelled' }) }))).toEqual(['Cancelled']);
    expect(lineMarks(await render({ event: event({ status: 'cancelled', mark: 'new' }) }))).toEqual(['Cancelled']);
    expect(lineMarks(await render({ event: event({ status: 'cancelled', mark: 'changed' }) }))).toEqual(['Cancelled']);
  });

  it('shows no mark when mark is null and the event is not cancelled', async () => {
    expect(lineMarks(await render())).toEqual([]);
  });

  it('shows the host no New or Changed, but Cancelled on a cancelled event', async () => {
    expect(lineMarks(await render({ event: event({ tab: 'my', mark: 'new' }) }))).toEqual([]);
    expect(lineMarks(await render({ event: event({ tab: 'my', status: 'cancelled' }) }))).toEqual(['Cancelled']);
  });
});

