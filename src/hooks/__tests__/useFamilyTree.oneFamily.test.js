/** 072 T008 -- the hook exposes `truncated` and the unplaced list, re-reads when the family changes, and keeps the tree when offline. */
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
import { notifyFamilyChanged } from '../../services/familyChanged';
import { useFamilyTree } from '../useFamilyTree';

global.IS_REACT_ACT_ENVIRONMENT = true;
const KEY = '@footprint/family_tree_v3';
const UNPLACED = [{ id: 'box-x1', name: 'X', connectionKnown: false }];
const ANSWER = {
  branch: { branches: [{ id: 'me', children: [] }] },
  list: { families: [{ id: 'me' }] },
  people: { people: [] },
  unplaced: UNPLACED,
  truncated: true,
};
let latest;
let tree;
const Probe = () => { latest = useFamilyTree(); return null; };
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const mount = async () => { await act(async () => { tree = renderer.create(<Probe />); }); await flush(); };

beforeEach(() => { jest.clearAllMocks(); latest = undefined; AsyncStorage.getItem.mockResolvedValue(null); });
afterEach(async () => { if (tree) await act(async () => { tree.unmount(); }); tree = undefined; });

it('exposes truncated and the unplaced list, and keeps both in the saved copy', async () => {
  getFamilyTree.mockResolvedValue(ANSWER);
  await mount();
  expect(latest.truncated).toBe(true);
  expect(latest.unplacedData).toEqual(UNPLACED);
  expect(JSON.parse(AsyncStorage.setItem.mock.calls[0][1])).toMatchObject({ truncated: true, unplaced: UNPLACED });
  expect(AsyncStorage.setItem.mock.calls[0][0]).toBe(KEY);
});

it('an answer with neither reads as not truncated and nobody unplaced', async () => {
  getFamilyTree.mockResolvedValue({ ...ANSWER, unplaced: undefined, truncated: undefined });
  await mount();
  expect(latest.truncated).toBe(false);
  expect(latest.unplacedData).toEqual([]);
});

it('reads the family again when a relationship is accepted or removed, once for a burst of signals', async () => {
  jest.useFakeTimers();
  try {
    getFamilyTree.mockResolvedValue(ANSWER);
    await mount();
    expect(getFamilyTree).toHaveBeenCalledTimes(1);
    await act(async () => { notifyFamilyChanged(); notifyFamilyChanged(); notifyFamilyChanged(); });
    expect(getFamilyTree).toHaveBeenCalledTimes(1); // nothing yet: the burst is still settling
    await act(async () => { jest.advanceTimersByTime(400); });
    await flush();
    expect(getFamilyTree).toHaveBeenCalledTimes(2);
  } finally { jest.useRealTimers(); }
});

it('followChanges: false (somebody else family on screen) leaves the own tree alone on a signal', async () => {
  jest.useFakeTimers();
  try {
    getFamilyTree.mockResolvedValue(ANSWER);
    const Quiet = () => { latest = useFamilyTree({ followChanges: false }); return null; };
    await act(async () => { tree = renderer.create(<Quiet />); });
    await flush();
    await act(async () => { notifyFamilyChanged(); jest.advanceTimersByTime(1000); });
    await flush();
    expect(getFamilyTree).toHaveBeenCalledTimes(1);
  } finally { jest.useRealTimers(); }
});

it('stops listening when the screen goes away', async () => {
  getFamilyTree.mockResolvedValue(ANSWER);
  await mount();
  await act(async () => { tree.unmount(); });
  tree = undefined;
  await act(async () => { notifyFamilyChanged(); });
  await new Promise((r) => setTimeout(r, 400));
  expect(getFamilyTree).toHaveBeenCalledTimes(1);
});

it('offline: the tree shown last stays when the re-read fails', async () => {
  AsyncStorage.getItem.mockResolvedValue(JSON.stringify(ANSWER));
  getFamilyTree.mockRejectedValue(new TypeError('Network request failed'));
  await mount();
  expect(latest.branchData).toEqual(ANSWER.branch);
  expect(latest.truncated).toBe(true);
  expect(latest.unplacedData).toEqual(UNPLACED);
});
