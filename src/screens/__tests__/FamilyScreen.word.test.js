/** 039 T056 -- Change my word and Remove from family in the Family ⋮ sheet. */
jest.setTimeout(30000);
jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children),
    SafeAreaProvider: ({ children }) => children,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text } = require('react-native');
  const Icon = ({ name }) => ReactLib.createElement(Text, { testID: `icon-${name}` }, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});
jest.mock('../../hooks/useFamilyTree', () => ({ useFamilyTree: jest.fn() }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));
jest.mock('../../services/FamilyService', () => ({ getJoins: jest.fn(async () => []), settledJoinIds: () => new Map(), getFamilyAccess: jest.fn(), getFamilyOf: jest.fn() }));
jest.mock('../../services/RequestsService', () => ({
  block: jest.fn(), getSent: jest.fn(), findFamilyLink: jest.fn(), proposeWord: jest.fn(), withdrawProposal: jest.fn(),
}));
jest.mock('../../services/ProfileService', () => ({ deleteFamilyLink: jest.fn() }));

import React from 'react';
import { Alert, Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import FamilyScreen from '../FamilyScreen';
import { useFamilyTree } from '../../hooks/useFamilyTree';
import { useAuth } from '../../context/AuthContext';
import { getFamilyAccess } from '../../services/FamilyService';
import { findFamilyLink, getSent, proposeWord } from '../../services/RequestsService';
import { deleteFamilyLink } from '../../services/ProfileService';

global.IS_REACT_ACT_ENVIRONMENT = true;

const salma = { id: 'n-salma', name: 'Salma Nasser', avatar: null, linkedUserId: 'u-salma', gender: 'female' };
const hamidHead = { id: 'n-hamid', name: 'Hamid Nasser', birthYear: 1990, avatar: null, linkedUserId: 'u-hamid', isMe: true, spouse: salma, children: [], linksDown: false };
const branchData = { branches: [hamidHead] };
const listData = { families: [{ id: 'n-hamid', name: 'Hamid Nasser', avatar: null, linkedUserId: 'u-hamid', isMe: true, spouse: { ...salma, role: 'wife' }, children: [] }] };
const peopleData = { people: [
  { id: 'n-salma', name: 'Salma Nasser', birthYear: 1962, avatar: null, linkedUserId: 'u-salma' },
  { id: 'n-hamid', name: 'Hamid Nasser', birthYear: 1990, avatar: null, linkedUserId: 'u-hamid', isMe: true },
] };

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const byTestId = (root, id) => root.root.findAll((n) => n.props?.testID === id);
let refresh;
let clearTree;

async function openSalma() {
  let root;
  await act(async () => { root = renderer.create(<FamilyScreen navigation={{ navigate: jest.fn(), push: jest.fn() }} />); });
  await flush();
  const btn = root.root.findAll((n) => n.type === TouchableOpacity && n.props.testID === 'person-menu-button' && n.props.accessibilityLabel.includes('Salma'))[0];
  await act(async () => { btn.props.onPress(); });
  await flush();
  return root;
}

beforeEach(() => {
  jest.clearAllMocks();
  refresh = jest.fn();
  clearTree = jest.fn().mockResolvedValue(undefined);
  useAuth.mockReturnValue({ user: { id: 'u-hamid', firstName: 'Hamid', lastName: 'Nasser', avatarUrl: null }, accessToken: 'tok' });
  useFamilyTree.mockReturnValue({ branchData, listData, peopleData, isLoading: false, isLive: true, error: null, refresh, clearTree });
  getFamilyAccess.mockResolvedValue({ status: 'ok', canViewProfile: true, canOpenFamily: true });
  getSent.mockResolvedValue([]);
  findFamilyLink.mockResolvedValue({ id: 'fl1' });
  deleteFamilyLink.mockResolvedValue(undefined);
  proposeWord.mockResolvedValue({});
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

it('a confirmed link brings Change my word and Remove from family', async () => {
  const root = await openSalma();
  expect(findFamilyLink).toHaveBeenCalledWith('u-salma', 'tok');
  expect(byTestId(root, 'person-sheet-row-changeWord')[0].props.accessibilityLabel).toBe('Change my word');
  expect(byTestId(root, 'person-sheet-row-removeFamily')[0].props.accessibilityLabel).toBe('Remove');
});

it('no confirmed link (or one that cannot be read) offers neither', async () => {
  findFamilyLink.mockResolvedValue(null);
  let root = await openSalma();
  expect(byTestId(root, 'person-sheet-row-changeWord')).toHaveLength(0);
  expect(byTestId(root, 'person-sheet-row-removeFamily')).toHaveLength(0);
  act(() => root.unmount());
  findFamilyLink.mockRejectedValue(new Error('503'));
  root = await openSalma();
  expect(byTestId(root, 'person-sheet-row-changeWord')).toHaveLength(0);
});

it('Change my word closes the menu and opens the sheet for that person; Ask sends the proposal on the link', async () => {
  const root = await openSalma();
  await act(async () => { byTestId(root, 'person-sheet-row-changeWord')[0].props.onPress(); });
  await flush();
  expect(byTestId(root, 'person-sheet')).toHaveLength(0);
  expect(byTestId(root, 'change-word-sheet').length).toBeGreaterThan(0);
  await act(async () => { byTestId(root, 'change-word-option-Spouse')[0].props.onPress(); });
  await act(async () => { byTestId(root, 'change-word-ask')[0].props.onPress(); await Promise.resolve(); });
  await flush();
  expect(proposeWord).toHaveBeenCalledWith('fl1', { relationship: 'Spouse' }, 'tok');
});

it('Remove asks why first, then deletes the link with its reason, clears the saved tree and reads the family again', async () => {
  const root = await openSalma();
  await act(async () => { byTestId(root, 'person-sheet-row-removeFamily')[0].props.onPress(); });
  expect(Alert.alert).not.toHaveBeenCalled();
  expect(deleteFamilyLink).not.toHaveBeenCalled();
  expect(byTestId(root, 'remove-sheet').length).toBeGreaterThan(0);
  await act(async () => { await byTestId(root, 'remove-sheet-ended')[0].props.onPress(); });
  await flush();
  expect(deleteFamilyLink).toHaveBeenCalledWith('tok', 'fl1', 'ended');
  expect(clearTree).toHaveBeenCalled();
  expect(refresh).toHaveBeenCalled();
});

it('a link carrying my own waiting proposal opens the sheet on the waiting line with Withdraw (FR-015)', async () => {
  findFamilyLink.mockResolvedValue({ id: 'fl1', proposedRelationship: 'StepParent', proposedCustomLabel: null });
  const root = await openSalma();
  await act(async () => { byTestId(root, 'person-sheet-row-changeWord')[0].props.onPress(); });
  await flush();
  expect(byTestId(root, 'change-word-waiting').length).toBeGreaterThan(0);
  expect(byTestId(root, 'change-word-withdraw').length).toBeGreaterThan(0);
  expect(byTestId(root, 'change-word-ask')).toHaveLength(0);
});

it('an own-label proposal shows its label', async () => {
  findFamilyLink.mockResolvedValue({ id: 'fl1', proposedRelationship: 'Other', proposedCustomLabel: 'godfather' });
  const root = await openSalma();
  await act(async () => { byTestId(root, 'person-sheet-row-changeWord')[0].props.onPress(); });
  await flush();
  expect(root.root.findAllByType(Text).map((n) => [].concat(n.props.children).join('')).join(' | ')).toContain('godfather');
});
