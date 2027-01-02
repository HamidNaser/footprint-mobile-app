/**
 * 111 T002: the phone-only "family tree style" pick (cards = A, open = B).
 */
import React from 'react';
import renderer, { act } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  FAMILY_TREE_STYLES,
  DEFAULT_FAMILY_TREE_STYLE,
  FAMILY_TREE_STYLE_LABELS,
  FAMILY_TREE_STYLE_KEY,
  FamilyTreeStyleService,
  useFamilyTreeStyle,
} from '../familyTreeStyle';

let mockUser = { id: 'u-1' };
jest.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser }),
}));

const KEY = '@footprint/family_tree_style';

describe('familyTreeStyle (111 T002)', () => {
  beforeEach(async () => {
    mockUser = { id: 'u-1' };
    await AsyncStorage.clear();
    FamilyTreeStyleService.resetForTests();
    jest.restoreAllMocks();
    jest.clearAllMocks(); // the AsyncStorage mock's jest.fn()s are shared, so spies on them keep their calls
  });

  it('exports the stable values, default and labels', () => {
    expect(FAMILY_TREE_STYLES).toEqual(['cards', 'open']);
    expect(DEFAULT_FAMILY_TREE_STYLE).toBe('cards');
    expect(FAMILY_TREE_STYLE_LABELS.cards).toEqual({
      title: 'Elegant family cards', subtitle: 'Framed family groups',
    });
    expect(FAMILY_TREE_STYLE_LABELS.open).toEqual({
      title: 'Open family tree', subtitle: 'Unframed groups with separators',
    });
  });

  it('uses a key that starts with @footprint/ (so the account wipe sweeps it)', () => {
    expect(FAMILY_TREE_STYLE_KEY).toBe(KEY);
    expect(KEY.startsWith('@footprint/')).toBe(true);
  });

  it('reads cards when nothing is stored', async () => {
    expect(FamilyTreeStyleService.isLoaded()).toBe(false);
    await FamilyTreeStyleService.load();
    expect(FamilyTreeStyleService.isLoaded()).toBe(true);
    expect(FamilyTreeStyleService.get('u-1')).toBe('cards');
    expect(FamilyTreeStyleService.get(null)).toBe('cards');
  });

  it.each([
    ['unknown value', JSON.stringify({ 'u-1': 'tree' })],
    ['retired value', JSON.stringify({ 'u-1': 'classic' })],
    ['garbage JSON', '{not json'],
    ['an array', '[1,2]'],
    ['a string', '"open"'],
  ])('reads cards for %s', async (_n, raw) => {
    await AsyncStorage.setItem(KEY, raw);
    await FamilyTreeStyleService.load();
    expect(FamilyTreeStyleService.get('u-1')).toBe('cards');
  });

  it('keeps a save after a reload', async () => {
    await FamilyTreeStyleService.load();
    await FamilyTreeStyleService.save('u-1', 'open');
    expect(FamilyTreeStyleService.get('u-1')).toBe('open');
    FamilyTreeStyleService.resetForTests();
    await FamilyTreeStyleService.load();
    expect(FamilyTreeStyleService.get('u-1')).toBe('open');
    expect(JSON.parse(await AsyncStorage.getItem(KEY))).toEqual({ 'u-1': 'open' });
  });

  it('is per account', async () => {
    await FamilyTreeStyleService.load();
    await FamilyTreeStyleService.save('a', 'open');
    expect(FamilyTreeStyleService.get('a')).toBe('open');
    expect(FamilyTreeStyleService.get('b')).toBe('cards');
    await FamilyTreeStyleService.save('b', 'cards');
    expect(FamilyTreeStyleService.get('a')).toBe('open');
  });

  it('refuses a missing user or a bad value and writes nothing', async () => {
    await FamilyTreeStyleService.load();
    const set = jest.spyOn(AsyncStorage, 'setItem');
    await expect(FamilyTreeStyleService.save(null, 'open')).rejects.toThrow();
    await expect(FamilyTreeStyleService.save('', 'open')).rejects.toThrow();
    await expect(FamilyTreeStyleService.save('u-1', 'tree')).rejects.toThrow();
    await expect(FamilyTreeStyleService.save('u-1', undefined)).rejects.toThrow();
    expect(set).not.toHaveBeenCalled();
    expect(FamilyTreeStyleService.get('u-1')).toBe('cards');
  });

  it('reads cards and never throws when storage fails', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('disk'));
    await expect(FamilyTreeStyleService.load()).resolves.toBeUndefined();
    expect(FamilyTreeStyleService.isLoaded()).toBe(true);
    expect(FamilyTreeStyleService.get('u-1')).toBe('cards');
  });

  it('loads once and tells listeners on save, until unsubscribed', async () => {
    const get = jest.spyOn(AsyncStorage, 'getItem');
    await FamilyTreeStyleService.load();
    await FamilyTreeStyleService.load();
    expect(get).toHaveBeenCalledTimes(1);
    const cb = jest.fn();
    const off = FamilyTreeStyleService.addListener(cb);
    await FamilyTreeStyleService.save('u-1', 'open');
    expect(cb).toHaveBeenCalledTimes(1);
    off();
    await FamilyTreeStyleService.save('u-1', 'cards');
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it('save keeps other accounts already stored', async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify({ other: 'open' }));
    await FamilyTreeStyleService.save('u-1', 'open'); // loads first
    expect(JSON.parse(await AsyncStorage.getItem(KEY))).toEqual({ other: 'open', 'u-1': 'open' });
  });

  // 111 final review: a save merges into what is stored now, never into a stale memory copy.
  it('after a failed first read, a save refuses and writes nothing if the storage still cannot be read', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    await AsyncStorage.setItem(KEY, JSON.stringify({ other: 'open' }));
    jest.spyOn(AsyncStorage, 'getItem')
      .mockRejectedValueOnce(new Error('disk')) // the first read
      .mockRejectedValueOnce(new Error('disk')); // the save's read
    await FamilyTreeStyleService.load();
    const set = jest.spyOn(AsyncStorage, 'setItem');
    set.mockClear(); // the mock is shared: forget the setup's own write above
    const cb = jest.fn();
    FamilyTreeStyleService.addListener(cb);
    await expect(FamilyTreeStyleService.save('u-1', 'open')).rejects.toThrow();
    expect(set).not.toHaveBeenCalled();
    expect(cb).not.toHaveBeenCalled();
    expect(FamilyTreeStyleService.get('u-1')).toBe('cards');
    expect(JSON.parse(await AsyncStorage.getItem(KEY))).toEqual({ other: 'open' });
  });

  it("keeps another account's stored pick when saving after a failed first read", async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    await AsyncStorage.setItem(KEY, JSON.stringify({ other: 'open' }));
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('disk'));
    await FamilyTreeStyleService.load();
    expect(FamilyTreeStyleService.get('other')).toBe('cards');
    await FamilyTreeStyleService.save('u-1', 'open');
    expect(JSON.parse(await AsyncStorage.getItem(KEY))).toEqual({ other: 'open', 'u-1': 'open' });
    expect(FamilyTreeStyleService.get('other')).toBe('open');
  });

  it("after the key is removed (account wipe), another account's save does not bring the wiped entry back", async () => {
    await FamilyTreeStyleService.load();
    await FamilyTreeStyleService.save('a', 'open');
    await AsyncStorage.removeItem(KEY); // AccountWipe sweeps @footprint/ keys; the memory copy is untouched
    await FamilyTreeStyleService.save('b', 'open');
    expect(JSON.parse(await AsyncStorage.getItem(KEY))).toEqual({ b: 'open' });
    expect(FamilyTreeStyleService.get('a')).toBe('cards');
  });

  it('a save merges only well-formed stored entries', async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify({ other: 'open', bad: 'tree' }));
    await FamilyTreeStyleService.load();
    await AsyncStorage.setItem(KEY, JSON.stringify({ other: 'open', bad: 'tree', late: 'open' }));
    await FamilyTreeStyleService.save('u-1', 'cards');
    expect(JSON.parse(await AsyncStorage.getItem(KEY))).toEqual({ other: 'open', late: 'open', 'u-1': 'cards' });
  });

  it('a failed write leaves the memory copy and listeners untouched', async () => {
    await FamilyTreeStyleService.load();
    const cb = jest.fn();
    FamilyTreeStyleService.addListener(cb);
    jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('full'));
    await expect(FamilyTreeStyleService.save('u-1', 'open')).rejects.toThrow('full');
    expect(FamilyTreeStyleService.get('u-1')).toBe('cards');
    expect(cb).not.toHaveBeenCalled();
  });

  describe('useFamilyTreeStyle', () => {
    const Probe = ({ sink }) => { sink.value = useFamilyTreeStyle(); return null; };
    const mount = async (sink) => {
      let tree;
      await act(async () => { tree = renderer.create(<Probe sink={sink} />); });
      return tree;
    };

    it('is null before the load and the value after', async () => {
      await AsyncStorage.setItem(KEY, JSON.stringify({ 'u-1': 'open' }));
      const sink = {};
      let tree;
      act(() => { tree = renderer.create(<Probe sink={sink} />); });
      expect(sink.value).toBeNull();
      await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
      expect(sink.value).toBe('open');
      tree.unmount();
    });

    it('is cards for an account with no pick, and follows a save', async () => {
      const sink = {};
      const tree = await mount(sink);
      expect(sink.value).toBe('cards');
      await act(async () => { await FamilyTreeStyleService.save('u-1', 'open'); });
      expect(sink.value).toBe('open');
      tree.unmount();
    });

    it('is cards when nobody is signed in', async () => {
      mockUser = null;
      const sink = {};
      const tree = await mount(sink);
      expect(sink.value).toBe('cards');
      tree.unmount();
    });
  });
});
