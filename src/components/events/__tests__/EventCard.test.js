/**
 * 069 T068 -- the marks on an event card (FR-006, FR-007, FR-013, US2-AS1/2/3/8). New and
 * Changed come from `mark`, Cancelled from `status`; Cancelled beats New beats Changed; the host
 * never sees New or Changed; no badge when nothing applies. Pictures: a-p-invites, b-p-invites.
 */

import React from 'react';
import { create, act } from 'react-test-renderer';
import { Text } from 'react-native';
import EventCard from '../EventCard';
import { formatEventShort } from '../../../data/eventsData';

global.IS_REACT_ACT_ENVIRONMENT = true;

const makeEvent = (overrides) => ({
  id: 'ev1',
  tab: 'invites',
  templateId: 'party',
  title: 'Lake picnic',
  subtitle: '',
  date: '2099-01-16',
  location: { name: 'Riverside Hall', address: '', lat: null, lng: null },
  host: { id: 'h1', name: 'Mira', avatar: null },
  coverImage: '',
  status: 'published',
  mark: null,
  cancelledBy: null,
  description: '',
  rsvp: 'invited',
  guests: [{ id: 'g1', name: 'Lena', avatar: null, status: 'going' }],
  ...overrides,
});

const render = async (event) => {
  let tree;
  await act(async () => {
    tree = create(<EventCard event={event} />);
  });
  return tree;
};

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.join('') : n.props.children);
const texts = (tree) => tree.root.findAllByType(Text).map(textOf).filter((v) => typeof v === 'string');
const markTexts = (tree) =>
  tree.root.findAllByType(Text).filter((n) => n.props.testID === 'event-mark').map(textOf);

describe('EventCard marks for a guest', () => {
  it('shows New from mark "new"', async () => {
    expect(markTexts(await render(makeEvent({ mark: 'new' })))).toEqual(['New']);
  });

  it('shows Changed from mark "changed"', async () => {
    expect(markTexts(await render(makeEvent({ mark: 'changed' })))).toEqual(['Changed']);
  });

  it('shows Cancelled from status cancelled, whatever the mark', async () => {
    expect(markTexts(await render(makeEvent({ status: 'cancelled' })))).toEqual(['Cancelled']);
  });

  it('shows Cancelled to a guest taken off the event (status cancelled, no mark)', async () => {
    const tree = await render(makeEvent({ status: 'cancelled', mark: null, rsvp: null }));
    expect(markTexts(tree)).toEqual(['Cancelled']);
  });

  it('Cancelled wins over New and over Changed (US2-AS8)', async () => {
    expect(markTexts(await render(makeEvent({ status: 'cancelled', mark: 'new' })))).toEqual(['Cancelled']);
    expect(markTexts(await render(makeEvent({ status: 'cancelled', mark: 'changed' })))).toEqual(['Cancelled']);
  });

  it('shows no badge when mark is null and the event is not cancelled', async () => {
    expect(markTexts(await render(makeEvent()))).toEqual([]);
  });

  it('ignores an unknown mark value', async () => {
    expect(markTexts(await render(makeEvent({ mark: 'seen' })))).toEqual([]);
  });

  it('keeps the guest\u2019s own answer and the going count beside the mark', async () => {
    const tree = await render(makeEvent({ mark: 'new', rsvp: 'going' }));
    expect(texts(tree)).toEqual(expect.arrayContaining(['Going', '1 going']));
  });
});

describe('EventCard marks for the host', () => {
  it('never shows New or Changed to the host, even if a mark were present', async () => {
    expect(markTexts(await render(makeEvent({ tab: 'my', mark: 'new' })))).toEqual([]);
    expect(markTexts(await render(makeEvent({ tab: 'my', mark: 'changed' })))).toEqual([]);
    expect(markTexts(await render(makeEvent({ tab: 'drafts', status: 'draft', mark: 'new' })))).toEqual([]);
  });

  it('shows Cancelled to the host on their own cancelled event (FR-013)', async () => {
    expect(markTexts(await render(makeEvent({ tab: 'my', status: 'cancelled' })))).toEqual(['Cancelled']);
  });

  it('shows no badge on an ordinary hosted event', async () => {
    expect(markTexts(await render(makeEvent({ tab: 'my' })))).toEqual([]);
  });
});

// ---- 100 T006: the card shows the day only, no time (FR-004, US2-AS2) ----
describe('the card shows the day only, no time (FR-004, US2-AS2)', () => {
  const TIME_PATTERN = /\d{1,2}:\d{2}\s*(AM|PM)/i;

  it('shows the day via formatEventShort and no text matches a clock time', async () => {
    const event = makeEvent({ date: '2099-03-21' });
    const tree = await render(event);
    const shown = texts(tree);
    expect(shown).toContain(formatEventShort(event.date));
    expect(shown.some((t) => TIME_PATTERN.test(t))).toBe(false);
  });
});

describe('EventCard status tag on a cancelled event (069 T071, FR-013)', () => {
  it('does not call a cancelled hosted event Published', async () => {
    const tree = await render(makeEvent({ tab: 'my', status: 'cancelled' }));
    expect(texts(tree)).not.toContain('Published');
    expect(texts(tree)).not.toContain('Draft');
  });
  it('still tags an ordinary hosted event Published', async () => {
    expect(texts(await render(makeEvent({ tab: 'my' })))).toContain('Published');
  });
});
