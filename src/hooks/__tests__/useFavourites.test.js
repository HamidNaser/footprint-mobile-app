/**
 * 028 T020 -- `useFavourites`: which people are starred, with an optimistic toggle that rolls back.
 */

let mockToken = 'tok';
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ accessToken: mockToken }),
}));

jest.mock('../../services/HomeService', () => ({
  getFavourites: jest.fn(),
  setFavourite: jest.fn(),
  subscribeFavourites: jest.fn(),
}));

import React from 'react';
import { Alert } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import * as HomeService from '../../services/HomeService';
import { HOME_STAR_FAILED_TEXT } from '../../components/home/homeScreenWording';
import { useFavourites } from '../useFavourites';

global.IS_REACT_ACT_ENVIRONMENT = true;

let listeners;

function mount() {
  const ref = { current: null };
  function Probe() {
    ref.current = useFavourites();
    return null;
  }
  let root;
  act(() => { root = renderer.create(<Probe />); });
  return { ref, rerender: () => act(() => root.update(<Probe />)), unmount: () => act(() => root.unmount()) };
}

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => {
  mockToken = 'tok';
  listeners = new Set();
  HomeService.getFavourites.mockReset().mockResolvedValue(['omar']);
  HomeService.setFavourite.mockReset().mockResolvedValue(undefined);
  HomeService.subscribeFavourites.mockReset().mockImplementation((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  });
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('useFavourites', () => {
  it('reads the starred people from the cache', async () => {
    const { ref } = mount();
    expect(ref.current.isStarred('omar')).toBe(false);
    await flush();
    expect(HomeService.getFavourites).toHaveBeenCalledWith('tok');
    expect(ref.current.isStarred('omar')).toBe(true);
    expect(ref.current.isStarred('lina')).toBe(false);
  });

  it('toggle flips at once and saves the star', async () => {
    const { ref } = mount();
    await flush();
    let pending;
    HomeService.setFavourite.mockReturnValue(new Promise((r) => { pending = r; }));
    act(() => { ref.current.toggle('lina'); });
    expect(ref.current.isStarred('lina')).toBe(true);
    expect(HomeService.setFavourite).toHaveBeenCalledWith('lina', true, 'tok');
    await act(async () => { pending(); });
    expect(ref.current.isStarred('lina')).toBe(true);
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('a failed save flips back and says so', async () => {
    HomeService.setFavourite.mockRejectedValue(new Error('500'));
    const { ref } = mount();
    await flush();
    await act(async () => { ref.current.toggle('lina'); });
    expect(ref.current.isStarred('lina')).toBe(false);
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(Alert.alert.mock.calls[0]).toContain(HOME_STAR_FAILED_TEXT);
  });

  it('unstarring saves a removal; a failure puts the star back', async () => {
    const { ref } = mount();
    await flush();
    await act(async () => { ref.current.toggle('omar'); });
    expect(HomeService.setFavourite).toHaveBeenCalledWith('omar', false, 'tok');
    expect(ref.current.isStarred('omar')).toBe(false);

    HomeService.setFavourite.mockRejectedValue(new Error('500'));
    await act(async () => { ref.current.toggle('omar'); }); // star again, fails
    expect(ref.current.isStarred('omar')).toBe(false);
    expect(Alert.alert).toHaveBeenCalledTimes(1);
  });

  it('a change made elsewhere reaches a mounted hook', async () => {
    const { ref } = mount();
    await flush();
    act(() => listeners.forEach((l) => l(['omar', 'lina'])));
    expect(ref.current.isStarred('lina')).toBe(true);
    act(() => listeners.forEach((l) => l([])));
    expect(ref.current.isStarred('omar')).toBe(false);
  });

  it('a star saved while the list is unknown still shows as starred', async () => {
    HomeService.getFavourites.mockRejectedValue(new Error('down'));
    const { ref } = mount();
    await flush();
    await act(async () => { ref.current.toggle('lina'); });
    act(() => listeners.forEach((l) => l(null)));
    expect(ref.current.isStarred('lina')).toBe(true);
  });

  it('a token rotation does not re-read and the latest token is used to save', async () => {
    const { ref, rerender } = mount();
    await flush();
    mockToken = 'tok2';
    rerender();
    await flush();
    expect(HomeService.getFavourites).toHaveBeenCalledTimes(1);
    await act(async () => { ref.current.toggle('lina'); });
    expect(HomeService.setFavourite).toHaveBeenCalledWith('lina', true, 'tok2');
  });

  it('unsubscribes on unmount', async () => {
    const { unmount } = mount();
    await flush();
    expect(listeners.size).toBe(1);
    unmount();
    expect(listeners.size).toBe(0);
  });
});
