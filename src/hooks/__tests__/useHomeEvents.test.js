/**
 * 028 T009 -- `useHomeEvents`: the reader's events for Home (my + invites, never drafts),
 * filtered by the chip's people, civil-day `days`, failing with a retry.
 */

jest.mock('../../api', () => ({
  EventsApi: { getEvents: jest.fn() },
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { EventsApi } from '../../api';
import { useHomeEvents } from '../useHomeEvents';

global.IS_REACT_ACT_ENVIRONMENT = true;

function mount(props) {
  const ref = { current: null };
  function Probe(p) {
    ref.current = useHomeEvents(p);
    return null;
  }
  let root;
  act(() => {
    root = renderer.create(<Probe {...props} />);
  });
  return {
    ref,
    update: (p) => act(() => root.update(<Probe {...p} />)),
    unmount: () => act(() => root.unmount()),
  };
}

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const ev = (id, host, guests = [], extra = {}) => ({
  id,
  status: 'published',
  date: '2026-11-10T10:00:00Z',
  host: { id: host },
  guests: guests.map((g) => ({ id: g })),
  ...extra,
});
const ids = (ref) => ref.current.events.map((e) => e.id).sort();
const people = (...xs) => xs.map((id) => ({ id }));

let tabs;
beforeEach(() => {
  jest.clearAllMocks();
  tabs = { my: [], invites: [] };
  EventsApi.getEvents.mockImplementation(async (tab) => {
    if (tabs[tab] instanceof Error) throw tabs[tab];
    return tabs[tab];
  });
});

describe('useHomeEvents', () => {
  it('never requests drafts', async () => {
    const m = mount({ people: [], chip: 'all' });
    await flush();
    expect(EventsApi.getEvents.mock.calls.map((c) => c[0]).sort()).toEqual(['invites', 'my']);
    m.unmount();
  });

  it('shows an event in both tabs once and drops non-published', async () => {
    tabs.my = [ev('a', 'me'), ev('d', 'me', [], { status: 'draft' })];
    tabs.invites = [ev('a', 'me'), ev('b', 'x')];
    const m = mount({ people: [], chip: 'all' });
    expect(m.ref.current.status).toBe('loading');
    await flush();
    expect(m.ref.current.status).toBe('ready');
    expect(ids(m.ref)).toEqual(['a', 'b']);
    m.unmount();
  });

  it('days are civil days read as strings, late evening UTC', async () => {
    tabs.my = [ev('a', 'me', [], { date: '2026-11-10T23:30:00Z' })];
    const m = mount({ people: [], chip: 'all' });
    await flush();
    expect(m.ref.current.days).toEqual(['2026-11-10']);
    m.unmount();
  });

  describe('chip filter', () => {
    beforeEach(() => {
      tabs.my = [ev('mine', 'me'), ev('fam', 'f1'), ev('fri', 'g1'), ev('guest', 'z', ['s1'])];
    });
    it('All keeps everything', async () => {
      const m = mount({ people: people('s1'), chip: 'all' });
      await flush();
      expect(ids(m.ref)).toEqual(['fam', 'fri', 'guest', 'mine']);
      m.unmount();
    });
    it('Favorites keeps host-starred and guest-starred, drops neither', async () => {
      const m = mount({ people: people('f1', 's1'), chip: 'favorites' });
      await flush();
      expect(ids(m.ref)).toEqual(['fam', 'guest']);
      m.unmount();
    });
    it('Family drops reader-only and friend-hosted events', async () => {
      const m = mount({ people: people('f1'), chip: 'family' });
      await flush();
      expect(ids(m.ref)).toEqual(['fam']);
      m.unmount();
    });
    it('Friends likewise', async () => {
      const m = mount({ people: people('g1'), chip: 'friends' });
      await flush();
      expect(ids(m.ref)).toEqual(['fri']);
      m.unmount();
    });
    it('a chip change refilters synchronously without refetching, days follow', async () => {
      tabs.my[1].date = '2026-11-12T08:00:00Z';
      const m = mount({ people: people('f1'), chip: 'family' });
      await flush();
      expect(m.ref.current.days).toEqual(['2026-11-12']);
      const calls = EventsApi.getEvents.mock.calls.length;
      m.update({ people: people('g1'), chip: 'friends' });
      expect(ids(m.ref)).toEqual(['fri']);
      expect(m.ref.current.days).toEqual(['2026-11-10']);
      expect(EventsApi.getEvents.mock.calls.length).toBe(calls);
      m.unmount();
    });
  });

  it('invites failing -> failed; retry calls both again', async () => {
    tabs.invites = new Error('boom');
    const m = mount({ people: [], chip: 'all' });
    await flush();
    expect(m.ref.current.status).toBe('failed');
    expect(m.ref.current.events).toEqual([]);
    tabs.invites = [ev('b', 'x')];
    EventsApi.getEvents.mockClear();
    act(() => m.ref.current.retry());
    await flush();
    expect(EventsApi.getEvents.mock.calls.map((c) => c[0]).sort()).toEqual(['invites', 'my']);
    expect(m.ref.current.status).toBe('ready');
    expect(ids(m.ref)).toEqual(['b']);
    m.unmount();
  });

  describe('invited and cancelled events (069 FR-006, FR-013, US2-AS1, US2-AS3)', () => {
    it('keeps a cancelled event, host or guest, with its status', async () => {
      tabs.my = [ev('mine-gone', 'me', [], { status: 'cancelled' })];
      tabs.invites = [ev('theirs-gone', 'x', [], { status: 'cancelled', mark: null })];
      const m = mount({ people: [], chip: 'all' });
      await flush();
      expect(ids(m.ref)).toEqual(['mine-gone', 'theirs-gone']);
      expect(m.ref.current.events.every((e) => e.status === 'cancelled')).toBe(true);
      m.unmount();
    });

    it('still drops a draft', async () => {
      tabs.my = [ev('draft', 'me', [], { status: 'draft' }), ev('pub', 'me')];
      const m = mount({ people: [], chip: 'all' });
      await flush();
      expect(ids(m.ref)).toEqual(['pub']);
      m.unmount();
    });

    it('hands the New and Changed marks through so Home can show them', async () => {
      tabs.invites = [ev('n', 'x', [], { mark: 'new' }), ev('c', 'x', [], { mark: 'changed' })];
      const m = mount({ people: [], chip: 'all' });
      await flush();
      const byId = Object.fromEntries(m.ref.current.events.map((e) => [e.id, e.mark]));
      expect(byId).toEqual({ n: 'new', c: 'changed' });
      m.unmount();
    });

    it('lists an event once when it comes back on both tabs', async () => {
      tabs.my = [ev('same', 'me', [], { status: 'cancelled' })];
      tabs.invites = [ev('same', 'me', [], { status: 'cancelled' })];
      const m = mount({ people: [], chip: 'all' });
      await flush();
      expect(ids(m.ref)).toEqual(['same']);
      m.unmount();
    });
  });
});
