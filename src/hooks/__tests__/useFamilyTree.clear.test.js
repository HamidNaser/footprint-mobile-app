/** 048 T025 (FR-017) -- the saved family tree is cleared after a removal and when relationships are unavailable. */
import React from 'react';
import renderer, { act } from 'react-test-renderer';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ accessToken: 't' }) }));
jest.mock('../../services/FamilyService', () => ({ getFamilyTree: jest.fn() }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { getFamilyTree } from '../../services/FamilyService';
import { useFamilyTree, clearFamilyTreeCache } from '../useFamilyTree';

global.IS_REACT_ACT_ENVIRONMENT = true;
const KEY = '@footprint/family_tree_v3';
const CACHED = { branch: { branches: [{ id: 'c' }] }, list: { families: [{ id: 'c' }] }, people: { people: [] } };
let latest;
const Probe = () => { latest = useFamilyTree(); return null; };
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => { jest.clearAllMocks(); latest = undefined; });

it('clearFamilyTreeCache removes the saved tree', async () => {
  await clearFamilyTreeCache();
  expect(AsyncStorage.removeItem).toHaveBeenCalledWith(KEY);
});

it('clearTree empties the saved tree and the shown one', async () => {
  AsyncStorage.getItem.mockResolvedValue(JSON.stringify(CACHED));
  getFamilyTree.mockReturnValue(new Promise(() => {}));
  await act(async () => { renderer.create(<Probe />); });
  await flush();
  expect(latest.branchData).toEqual(CACHED.branch);
  await act(async () => { await latest.clearTree(); });
  expect(AsyncStorage.removeItem).toHaveBeenCalledWith(KEY);
  expect(latest.branchData).toBeNull();
  expect(latest.listData).toBeNull();
  expect(latest.peopleData).toBeNull();
});

it('503 relationships_unavailable clears the saved and shown tree instead of keeping them', async () => {
  AsyncStorage.getItem.mockResolvedValue(JSON.stringify(CACHED));
  getFamilyTree.mockRejectedValue(Object.assign(new Error('x'), { status: 503, code: 'relationships_unavailable' }));
  await act(async () => { renderer.create(<Probe />); });
  await flush();
  expect(AsyncStorage.removeItem).toHaveBeenCalledWith(KEY);
  expect(latest.branchData).toBeNull();
  expect(latest.error).toBeTruthy();
});

it('any other failure still keeps the saved tree', async () => {
  AsyncStorage.getItem.mockResolvedValue(JSON.stringify(CACHED));
  getFamilyTree.mockRejectedValue(Object.assign(new Error('x'), { status: 500 }));
  await act(async () => { renderer.create(<Probe />); });
  await flush();
  expect(AsyncStorage.removeItem).not.toHaveBeenCalledWith('@footprint/family_tree_v3');
  expect(latest.branchData).toEqual(CACHED.branch);
});
