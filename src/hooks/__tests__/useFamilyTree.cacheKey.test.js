/**
 * 027 T003 -- `useFamilyTree` cache key (contract C7, research R2, FR-020).
 *
 * The cache holds the built branch, so an old-shaped value under the v1 key must never be drawn.
 * The hook reads and writes `@footprint/family_tree_v3` only (072: bumped from v2, so a cache shaped
 * before the one-family answer is never drawn).
 */
import React from 'react';
import renderer, { act } from 'react-test-renderer';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ accessToken: 'token-1' }),
}));
jest.mock('../../services/FamilyService', () => ({ getFamilyTree: jest.fn() }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { getFamilyTree } from '../../services/FamilyService';
import { useFamilyTree } from '../useFamilyTree';

global.IS_REACT_ACT_ENVIRONMENT = true;

const OLD_KEY = '@footprint/family_tree';
const V2_KEY = '@footprint/family_tree_v2';
const NEW_KEY = '@footprint/family_tree_v3';
const OLD_SHAPED = { branch: { branches: [{ id: 'old' }] }, list: { families: [{ id: 'old' }] }, people: { people: [] } };
const FRESH = {
  branch: { branches: [{ id: 'fresh', children: [] }] },
  list: { families: [{ id: 'fresh' }] },
  people: { people: [] },
};

let latest;
const Probe = () => {
  latest = useFamilyTree();
  return null;
};

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => {
  jest.clearAllMocks();
  latest = undefined;
});

describe('useFamilyTree cache key', () => {
  it('never reads a value stored under the old key', async () => {
    AsyncStorage.getItem.mockImplementation(async (key) => (key === OLD_KEY ? JSON.stringify(OLD_SHAPED) : null));
    let resolveFetch;
    getFamilyTree.mockReturnValue(new Promise((r) => { resolveFetch = r; }));

    await act(async () => { renderer.create(<Probe />); });
    await flush();

    expect(latest.branchData).toBeNull();
    expect(AsyncStorage.getItem).not.toHaveBeenCalledWith(OLD_KEY);

    await act(async () => { resolveFetch(FRESH); });
    expect(latest.branchData).toEqual(FRESH.branch);
  });

  it('072: never reads a v2 entry', async () => {
    AsyncStorage.getItem.mockImplementation(async (key) => (key === V2_KEY ? JSON.stringify(OLD_SHAPED) : null));
    getFamilyTree.mockReturnValue(new Promise(() => {}));

    await act(async () => { renderer.create(<Probe />); });
    await flush();

    expect(latest.branchData).toBeNull();
    expect(AsyncStorage.getItem).not.toHaveBeenCalledWith(V2_KEY);
  });

  it('072 T009: drops the orphaned v2 entry once', async () => {
    AsyncStorage.getItem.mockResolvedValue(null);
    getFamilyTree.mockReturnValue(new Promise(() => {}));
    await act(async () => { renderer.create(<Probe />); });
    await flush();
    expect(AsyncStorage.removeItem.mock.calls.filter(([k]) => k === V2_KEY)).toHaveLength(1);
  });

  it('writes the fetched family under the new key', async () => {
    AsyncStorage.getItem.mockResolvedValue(null);
    getFamilyTree.mockResolvedValue(FRESH);

    await act(async () => { renderer.create(<Probe />); });
    await flush();

    expect(AsyncStorage.setItem).toHaveBeenCalledWith(NEW_KEY, JSON.stringify(FRESH));
    expect(AsyncStorage.setItem).not.toHaveBeenCalledWith(OLD_KEY, expect.anything());
  });
});
