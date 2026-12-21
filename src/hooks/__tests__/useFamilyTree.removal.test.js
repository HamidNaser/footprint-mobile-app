/** 072 T011 (US6) -- after a removal the tree is read again and shows what the server now answers: the person leaves only when no other link keeps them. */
import React from 'react';
import renderer, { act } from 'react-test-renderer';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ accessToken: 't' }) }));
jest.mock('../../services/FamilyService', () => ({ getFamilyTree: jest.fn() }));

import { getFamilyTree } from '../../services/FamilyService';
import { deleteFamilyLink, createFamilyLink } from '../../services/ProfileService';
import { useFamilyTree } from '../useFamilyTree';

global.IS_REACT_ACT_ENVIRONMENT = true;
const answer = (people) => ({ branch: { branches: [] }, list: { families: [] }, people: { people }, unplaced: [], truncated: false });
const WITH = answer([{ id: 'user:u2', name: 'Idris' }, { id: 'user:u3', name: 'Sami' }]);
const WITHOUT = answer([{ id: 'user:u3', name: 'Sami' }]);
let latest; let tree;
const Probe = () => { latest = useFamilyTree(); return null; };
const flush = () => act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); });
const names = () => (latest.peopleData.people || []).map((p) => p.name);
const mount = async () => { await act(async () => { tree = renderer.create(<Probe />); }); await flush(); };

beforeEach(() => { jest.clearAllMocks(); global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) }); });
afterEach(async () => { if (tree) await act(async () => { tree.unmount(); }); tree = undefined; });

it('the person leaves when the server no longer has them', async () => {
  getFamilyTree.mockResolvedValueOnce(WITH).mockResolvedValue(WITHOUT);
  await mount();
  expect(names()).toEqual(['Idris', 'Sami']);
  await act(async () => { await deleteFamilyLink('t', 'L1', 'ended'); });
  await flush();
  expect(getFamilyTree).toHaveBeenCalledTimes(2);
  expect(names()).toEqual(['Sami']);
});

it('the person stays when another link still connects them', async () => {
  getFamilyTree.mockResolvedValue(WITH);
  await mount();
  await act(async () => { await deleteFamilyLink('t', 'L1', 'ended'); });
  await flush();
  expect(getFamilyTree).toHaveBeenCalledTimes(2);
  expect(names()).toEqual(['Idris', 'Sami']);
});

it('adding the link back brings the person back', async () => {
  getFamilyTree.mockResolvedValueOnce(WITHOUT).mockResolvedValue(WITH);
  await mount();
  expect(names()).toEqual(['Sami']);
  await act(async () => { await createFamilyLink('t', { relatedUserIdentifier: 'u2', relationship: 'Uncle' }); });
  await flush();
  expect(names()).toEqual(['Idris', 'Sami']);
});
