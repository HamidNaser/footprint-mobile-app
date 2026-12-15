/**
 * HomeService (028 T003) -- connections, the favourites cache and starring.
 * Connections are read whole or not at all (sharing fails closed); a failure is never an empty list.
 */
import {
  getConnections,
  getFavourites,
  setFavourite,
  subscribeFavourites,
  clearHomeCaches,
  ConnectionsUnavailableError,
} from '../HomeService';

const reply = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: () => (body === undefined ? Promise.reject(new Error('no body')) : Promise.resolve(body)),
});

beforeEach(() => {
  global.fetch = jest.fn();
  clearHomeCaches();
});

describe('getConnections', () => {
  it('returns self, family and friends on a 200', async () => {
    fetch.mockResolvedValue(reply(200, { self: 'me', family: ['a'], friends: ['b'] }));
    await expect(getConnections('tok')).resolves.toEqual({ self: 'me', family: ['a'], friends: ['b'], past: [] });
    expect(fetch.mock.calls[0][0]).toMatch(/\/home\/connections$/);
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer tok');
  });

  it('048 T026: carries past, and reads an absent or malformed past as nobody', async () => {
    fetch.mockResolvedValue(reply(200, { self: 'me', family: [], friends: [], past: ['p1', 'p2'] }));
    await expect(getConnections('tok')).resolves.toEqual({ self: 'me', family: [], friends: [], past: ['p1', 'p2'] });
    fetch.mockResolvedValue(reply(200, { self: 'me', family: [], friends: [], past: 'x' }));
    expect((await getConnections('tok')).past).toEqual([]);
  });

  it.each([503, 500])('throws ConnectionsUnavailableError on %i', async (status) => {
    fetch.mockResolvedValue(reply(status, {}));
    await expect(getConnections('tok')).rejects.toBeInstanceOf(ConnectionsUnavailableError);
  });

  it('throws ConnectionsUnavailableError when family is null', async () => {
    fetch.mockResolvedValue(reply(200, { self: 'me', family: null, friends: [] }));
    await expect(getConnections('tok')).rejects.toBeInstanceOf(ConnectionsUnavailableError);
  });

  it('throws ConnectionsUnavailableError when self is numeric', async () => {
    fetch.mockResolvedValue(reply(200, { self: 5, family: [], friends: [] }));
    await expect(getConnections('tok')).rejects.toBeInstanceOf(ConnectionsUnavailableError);
  });

  it('throws ConnectionsUnavailableError when the request itself fails', async () => {
    fetch.mockRejectedValue(new Error('offline'));
    await expect(getConnections('tok')).rejects.toBeInstanceOf(ConnectionsUnavailableError);
  });
});

describe('getFavourites', () => {
  it('returns the list and serves the second call from the cache', async () => {
    fetch.mockResolvedValue(reply(200, { favouriteUserIds: ['a', 'b'] }));
    await expect(getFavourites('tok')).resolves.toEqual(['a', 'b']);
    await expect(getFavourites('tok')).resolves.toEqual(['a', 'b']);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('caches an empty list from the server as "nobody starred"', async () => {
    fetch.mockResolvedValue(reply(200, { favouriteUserIds: [] }));
    await expect(getFavourites('tok')).resolves.toEqual([]);
    await getFavourites('tok');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('throws on a 500 and reads the server again next time', async () => {
    fetch.mockResolvedValueOnce(reply(500, {}));
    await expect(getFavourites('tok')).rejects.toThrow();
    fetch.mockResolvedValueOnce(reply(200, { favouriteUserIds: ['a'] }));
    await expect(getFavourites('tok')).resolves.toEqual(['a']);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('throws on a non-array body and caches nothing', async () => {
    fetch.mockResolvedValueOnce(reply(200, { favouriteUserIds: 'x' }));
    await expect(getFavourites('tok')).rejects.toThrow();
    fetch.mockResolvedValueOnce(reply(200, { favouriteUserIds: [] }));
    await expect(getFavourites('tok')).resolves.toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('clearHomeCaches makes the next read go to the server', async () => {
    fetch.mockResolvedValue(reply(200, { favouriteUserIds: ['a'] }));
    await getFavourites('tok');
    clearHomeCaches();
    await getFavourites('tok');
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe('setFavourite', () => {
  const seed = async (ids) => {
    fetch.mockResolvedValueOnce(reply(200, { favouriteUserIds: ids }));
    await getFavourites('tok');
  };

  it('PUT on 204 updates the cache and tells subscribers', async () => {
    await seed(['a']);
    const listener = jest.fn();
    subscribeFavourites(listener);
    fetch.mockResolvedValueOnce(reply(204));
    await setFavourite('b', true, 'tok');
    expect(fetch.mock.calls[1][0]).toMatch(/\/favourites\/b$/);
    expect(fetch.mock.calls[1][1].method).toBe('PUT');
    expect(listener).toHaveBeenCalledWith(['a', 'b']);
    await expect(getFavourites('tok')).resolves.toEqual(['a', 'b']);
  });

  it('DELETE on unstar removes it from the cache', async () => {
    await seed(['a', 'b']);
    const listener = jest.fn();
    subscribeFavourites(listener);
    fetch.mockResolvedValueOnce(reply(204));
    await setFavourite('a', false, 'tok');
    expect(fetch.mock.calls[1][1].method).toBe('DELETE');
    expect(listener).toHaveBeenCalledWith(['b']);
  });

  it('on a 500 throws, leaves the cache alone and tells nobody', async () => {
    await seed(['a']);
    const listener = jest.fn();
    subscribeFavourites(listener);
    fetch.mockResolvedValueOnce(reply(500, {}));
    await expect(setFavourite('b', true, 'tok')).rejects.toThrow();
    expect(listener).not.toHaveBeenCalled();
    await expect(getFavourites('tok')).resolves.toEqual(['a']);
  });

  it('an unsubscribed listener is not called', async () => {
    await seed([]);
    const listener = jest.fn();
    const off = subscribeFavourites(listener);
    off();
    fetch.mockResolvedValueOnce(reply(204));
    await setFavourite('b', true, 'tok');
    expect(listener).not.toHaveBeenCalled();
  });
});
