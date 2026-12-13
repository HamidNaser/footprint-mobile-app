/**
 * 028 T008 -- `useHomeBook`: who is in each Home chip, capped at 50, failing closed.
 */

let mockToken = 'tok';
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ accessToken: mockToken }),
}));

jest.mock('../../services/HomeService', () => {
  const actual = jest.requireActual('../../services/HomeService');
  return {
    ...actual,
    getConnections: jest.fn(),
    getFavourites: jest.fn(),
    subscribeFavourites: jest.fn(),
  };
});

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import * as HomeService from '../../services/HomeService';
import { useHomeBook } from '../useHomeBook';

global.IS_REACT_ACT_ENVIRONMENT = true;

let listeners;

function mount(chip) {
  const ref = { current: null };
  function Probe({ chip: c }) {
    ref.current = useHomeBook({ chip: c });
    return null;
  }
  let root;
  act(() => {
    root = renderer.create(<Probe chip={chip} />);
  });
  return {
    ref,
    setChip: (c) => act(() => root.update(<Probe chip={c} />)),
    rerender: (c) => act(() => root.update(<Probe chip={c} />)),
    unmount: () => act(() => root.unmount()),
  };
}

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const ids = (ref) => ref.current.people.map((p) => p.id);

beforeEach(() => {
  jest.clearAllMocks();
  mockToken = 'tok';
  listeners = new Set();
  HomeService.subscribeFavourites.mockImplementation((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  });
  HomeService.getConnections.mockResolvedValue({
    self: 'me',
    family: ['f1', 'both'],
    friends: ['both', 'fr1', 'f1x'],
  });
  HomeService.getFavourites.mockResolvedValue(['fr1', 'gone']);
});

describe('chips', () => {
  it('All = self, family, friends; de-duplicated; passes the token', async () => {
    const h = mount('all');
    expect(h.ref.current.status).toBe('loading');
    await flush();
    expect(h.ref.current.status).toBe('ready');
    expect(ids(h.ref)).toEqual(['me', 'f1', 'both', 'fr1', 'f1x']);
    expect(h.ref.current.people[0]).toEqual({ id: 'me' });
    expect(h.ref.current.capped).toBe(false);
    expect(HomeService.getConnections).toHaveBeenCalledWith('tok');
    expect(HomeService.getFavourites).not.toHaveBeenCalled();
  });

  it('Family = family only', async () => {
    const h = mount('family');
    await flush();
    expect(ids(h.ref)).toEqual(['f1', 'both']);
  });

  it('Friends = friends not also family', async () => {
    const h = mount('friends');
    await flush();
    expect(ids(h.ref)).toEqual(['fr1', 'f1x']);
  });

  it('Favorites = favourites still connected', async () => {
    const h = mount('favorites');
    await flush();
    expect(HomeService.getFavourites).toHaveBeenCalledWith('tok');
    expect(h.ref.current.status).toBe('ready');
    expect(ids(h.ref)).toEqual(['fr1']);
  });

  it('relationOf: Me, Family (wins over friend), Friend', async () => {
    const h = mount('all');
    await flush();
    const { relationOf } = h.ref.current;
    expect(relationOf('me')).toBe('Me');
    expect(relationOf('both')).toBe('Family');
    expect(relationOf('f1')).toBe('Family');
    expect(relationOf('fr1')).toBe('Friend');
  });
});

describe('the 50 cap', () => {
  it('51 people -> first 50 in order, capped', async () => {
    const friends = Array.from({ length: 50 }, (_, i) => `x${i}`);
    HomeService.getConnections.mockResolvedValue({ self: 'me', family: ['f1'], friends });
    const h = mount('all');
    await flush();
    expect(h.ref.current.people).toHaveLength(50);
    expect(ids(h.ref)[0]).toBe('me');
    expect(ids(h.ref)[1]).toBe('f1');
    expect(ids(h.ref)[49]).toBe('x47');
    expect(h.ref.current.capped).toBe(true);
  });

  it('exactly 50 is not capped', async () => {
    const friends = Array.from({ length: 48 }, (_, i) => `x${i}`);
    HomeService.getConnections.mockResolvedValue({ self: 'me', family: ['f1'], friends });
    const h = mount('all');
    await flush();
    expect(h.ref.current.people).toHaveLength(50);
    expect(h.ref.current.capped).toBe(false);
  });
});

describe('048 T026: past sharers', () => {
  const fifty = Array.from({ length: 49 }, (_, i) => `x${i}`);
  it('All adds past after family and friends, outside the 50, not counted in capped', async () => {
    HomeService.getConnections.mockResolvedValue({ self: 'me', family: [], friends: fifty, past: ['pa', 'pb', 'pc'] });
    const h = mount('all');
    await flush();
    expect(h.ref.current.people).toHaveLength(53);
    expect(ids(h.ref).slice(-3)).toEqual(['pa', 'pb', 'pc']);
    expect(ids(h.ref)[49]).toBe('x48');
    expect(h.ref.current.capped).toBe(false);
  });
  it('past is never cut off when 60 are connected, and capped still says so', async () => {
    const friends = Array.from({ length: 60 }, (_, i) => `x${i}`);
    HomeService.getConnections.mockResolvedValue({ self: 'me', family: [], friends, past: ['pa', 'pb', 'pc'] });
    const h = mount('all');
    await flush();
    expect(h.ref.current.people).toHaveLength(53);
    expect(ids(h.ref).slice(-3)).toEqual(['pa', 'pb', 'pc']);
    expect(h.ref.current.capped).toBe(true);
  });
  it('a past person already connected is not repeated; absent past is nobody', async () => {
    HomeService.getConnections.mockResolvedValue({ self: 'me', family: ['f1'], friends: [], past: ['f1', 'pa'] });
    const h = mount('all');
    await flush();
    expect(ids(h.ref)).toEqual(['me', 'f1', 'pa']);
    HomeService.getConnections.mockResolvedValue({ self: 'me', family: ['f1'], friends: [] });
    const h2 = mount('all');
    await flush();
    expect(ids(h2.ref)).toEqual(['me', 'f1']);
  });
  it('past is not in Family, Friends or Favorites, and has no relation label of its own', async () => {
    HomeService.getConnections.mockResolvedValue({ self: 'me', family: ['f1'], friends: ['fr1'], past: ['pa'] });
    HomeService.getFavourites.mockResolvedValue(['fr1', 'pa']);
    const all = mount('all');
    await flush();
    expect(all.ref.current.relationOf('pa')).toBeNull();
    for (const [chip, want] of [['family', ['f1']], ['friends', ['fr1']], ['favorites', ['fr1']]]) {
      const h = mount(chip);
      await flush();
      expect(ids(h.ref)).toEqual(want);
    }
  });
});

describe('failing closed', () => {
  it('connections failure -> failed on every chip, no people', async () => {
    HomeService.getConnections.mockRejectedValue(new HomeService.ConnectionsUnavailableError());
    const h = mount('all');
    await flush();
    for (const chip of ['all', 'family', 'friends', 'favorites']) {
      h.setChip(chip);
      await flush();
      expect(h.ref.current.status).toBe('failed');
      expect(h.ref.current.failure).toBe('connections');
      expect(h.ref.current.people).toEqual([]);
    }
  });

  it('favourites failure -> failed on Favorites only; All still ready', async () => {
    HomeService.getFavourites.mockRejectedValue(new Error('boom'));
    const h = mount('favorites');
    await flush();
    expect(h.ref.current.status).toBe('failed');
    expect(h.ref.current.failure).toBe('favourites');
    expect(h.ref.current.people).toEqual([]);
    h.setChip('all');
    await flush();
    expect(h.ref.current.status).toBe('ready');
    expect(h.ref.current.failure).toBeNull();
    expect(ids(h.ref)).toContain('me');
  });

  it('a favourites failure on Favorites recovers on retry', async () => {
    HomeService.getFavourites.mockRejectedValueOnce(new Error('boom'));
    const h = mount('favorites');
    await flush();
    expect(h.ref.current.failure).toBe('favourites');
    act(() => h.ref.current.retry());
    await flush();
    expect(h.ref.current.status).toBe('ready');
    expect(ids(h.ref)).toEqual(['fr1']);
  });

  it('retry re-reads and succeeds', async () => {
    HomeService.getConnections.mockRejectedValueOnce(new HomeService.ConnectionsUnavailableError());
    const h = mount('all');
    await flush();
    expect(h.ref.current.status).toBe('failed');
    act(() => h.ref.current.retry());
    await flush();
    expect(h.ref.current.status).toBe('ready');
    expect(h.ref.current.failure).toBeNull();
    expect(ids(h.ref)[0]).toBe('me');
  });
});

describe('token rotation', () => {
  it('a new token alone keeps the book ready and makes no new read', async () => {
    const h = mount('all');
    await flush();
    const before = ids(h.ref);
    mockToken = 'tok2';
    h.rerender('all');
    expect(h.ref.current.status).toBe('ready');
    await flush();
    expect(h.ref.current.status).toBe('ready');
    expect(ids(h.ref)).toEqual(before);
    expect(HomeService.getConnections).toHaveBeenCalledTimes(1);
  });

  it('a new token keeps Favorites ready and does not re-read favourites', async () => {
    const h = mount('favorites');
    await flush();
    mockToken = 'tok2';
    h.rerender('favorites');
    await flush();
    expect(h.ref.current.status).toBe('ready');
    expect(ids(h.ref)).toEqual(['fr1']);
    expect(HomeService.getFavourites).toHaveBeenCalledTimes(1);
  });

  it('a read after rotation uses the newest token', async () => {
    HomeService.getConnections.mockRejectedValueOnce(new HomeService.ConnectionsUnavailableError());
    const h = mount('all');
    await flush();
    mockToken = 'tok2';
    h.rerender('all');
    act(() => h.ref.current.retry());
    await flush();
    expect(HomeService.getConnections).toHaveBeenLastCalledWith('tok2');
    expect(h.ref.current.status).toBe('ready');
  });

  it('signing in from no token triggers the first read', async () => {
    mockToken = null;
    const h = mount('all');
    await flush();
    expect(HomeService.getConnections).not.toHaveBeenCalled();
    expect(h.ref.current.status).toBe('loading');
    mockToken = 'tok';
    h.rerender('all');
    await flush();
    expect(HomeService.getConnections).toHaveBeenCalledWith('tok');
    expect(h.ref.current.status).toBe('ready');
  });
});

describe('favourites subscription', () => {
  it('a star elsewhere updates Favorites without a reload', async () => {
    const h = mount('favorites');
    await flush();
    expect(ids(h.ref)).toEqual(['fr1']);
    act(() => listeners.forEach((l) => l(['fr1', 'f1'])));
    expect(ids(h.ref)).toEqual(['f1', 'fr1']);
    expect(HomeService.getConnections).toHaveBeenCalledTimes(1);
  });

  it('unsubscribes on unmount', async () => {
    const h = mount('favorites');
    await flush();
    expect(listeners.size).toBe(1);
    h.unmount();
    expect(listeners.size).toBe(0);
  });
});
