/**
 * 086 T015: the connections (and favourites, for Favorites) New Home reads while people are chosen,
 * for `memoryAuthors`. Idle with nobody chosen; a re-read keeps what is known; a failure is
 * `failed` with nothing, never a part; the favourites, once read, are kept while anyone is chosen.
 */
import React from 'react';
import renderer, { act } from 'react-test-renderer';

jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ accessToken: 'tok' }) }));
const mockGetConnections = jest.fn();
const mockGetFavourites = jest.fn();
jest.mock('../../../services/HomeService', () => ({
  getConnections: (...a) => mockGetConnections(...a),
  getFavourites: (...a) => mockGetFavourites(...a),
}));

const { useChosenSet } = require('../useChosenSet');

global.IS_REACT_ACT_ENVIRONMENT = true;

const LISTS = { self: 'me', family: ['p-1'], friends: ['p-3'], past: [] };
let latest;
let tree;
function Probe({ active, option }) {
  latest = useChosenSet(active, option);
  return null;
}
const flush = () => act(async () => { for (let i = 0; i < 5; i += 1) await Promise.resolve(); });
const render = async (active, option) => {
  await act(async () => {
    if (tree) tree.update(<Probe active={active} option={option} />);
    else tree = renderer.create(<Probe active={active} option={option} />);
  });
  await flush();
};

beforeEach(() => {
  mockGetConnections.mockReset().mockResolvedValue(LISTS);
  mockGetFavourites.mockReset().mockResolvedValue(['p-3']);
});
afterEach(() => { act(() => tree?.unmount()); tree = null; });

describe('useChosenSet', () => {
  it('nobody chosen: idle, nothing read', async () => {
    await render(false, 'everyone');
    expect(latest.status).toBe('idle');
    expect(latest.lists).toBeNull();
    expect(mockGetConnections).not.toHaveBeenCalled();
  });

  it('loading, then ready with the connections; no favourites outside Favorites', async () => {
    mockGetConnections.mockReturnValue(new Promise(() => {}));
    await render(true, 'family');
    expect(latest.status).toBe('loading');
    expect(latest.lists).toBeNull();
    act(() => tree.unmount());
    tree = null;
    mockGetConnections.mockResolvedValue(LISTS);
    await render(true, 'family');
    expect(mockGetConnections).toHaveBeenLastCalledWith('tok');
    expect(mockGetFavourites).not.toHaveBeenCalled();
    expect(latest).toMatchObject({ status: 'ready', lists: LISTS, favourites: null });
  });

  it('Favorites reads the favourites too', async () => {
    await render(true, 'favorites');
    expect(mockGetFavourites).toHaveBeenCalledWith('tok');
    expect(latest).toMatchObject({ status: 'ready', lists: LISTS, favourites: ['p-3'] });
  });

  it('a failure is failed with nothing (never a part); reload reads again', async () => {
    mockGetConnections.mockRejectedValue(new Error('down'));
    await render(true, 'everyone');
    expect(latest).toMatchObject({ status: 'failed', lists: null, favourites: null });
    mockGetConnections.mockResolvedValue(LISTS);
    await act(async () => { latest.reload(); });
    await flush();
    expect(mockGetConnections).toHaveBeenCalledTimes(2);
    expect(latest.status).toBe('ready');
  });

  it('reload keeps what is known while it reads (no loading)', async () => {
    await render(true, 'everyone');
    mockGetConnections.mockReturnValue(new Promise(() => {}));
    await act(async () => { latest.reload(); });
    expect(mockGetConnections).toHaveBeenCalledTimes(2);
    expect(latest).toMatchObject({ status: 'ready', lists: LISTS });
  });

  it('leaving Favorites reads nothing again; coming to Favorites reads the favourites', async () => {
    await render(true, 'favorites');
    await render(true, 'family');
    expect(mockGetConnections).toHaveBeenCalledTimes(1);
    expect(mockGetFavourites).toHaveBeenCalledTimes(1);
    expect(latest.status).toBe('ready');

    await render(false, 'family');
    expect(latest.status).toBe('idle');
    await render(true, 'family');
    await render(true, 'favorites');
    expect(mockGetConnections).toHaveBeenCalledTimes(3);
    expect(mockGetFavourites).toHaveBeenCalledTimes(2);
    expect(latest).toMatchObject({ status: 'ready', favourites: ['p-3'] });
  });
});
