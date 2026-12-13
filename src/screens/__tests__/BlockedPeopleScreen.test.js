/** 039 T035 -- Settings -> Privacy -> Blocked people (FR-024). */
import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../services/RequestsService', () => ({ getBlocks: jest.fn(), unblock: jest.fn() }));
jest.mock('../../components/Avatar', () => () => null);

import BlockedPeopleScreen from '../BlockedPeopleScreen';
import { useAuth } from '../../context/AuthContext';
import { getBlocks, unblock } from '../../services/RequestsService';
import {
  BLOCKED_INTRO, BLOCKED_NOBODY_TEXT, BLOCKED_LOAD_FAILED_TEXT, UNBLOCK_FAILED_TEXT, UNBLOCK_BUTTON, RETRY_BUTTON,
} from '../../components/requests/requestsWording';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const byId = (root, id) => root.findByProps({ testID: id });
const flush = async () => { await act(async () => { await Promise.resolve(); }); };

const KARIM = { userId: 'u1', name: 'Karim Haddad', avatarUrl: null, blockedAt: '2026-12-05T10:00:00Z' };
const TAREK = { userId: 'u2', name: 'Tarek Bitar', avatarUrl: null, blockedAt: '2026-11-30T10:00:00Z' };

let tree;
const mount = async () => {
  act(() => { tree = renderer.create(<BlockedPeopleScreen navigation={{ goBack: jest.fn() }} />); });
  await flush();
  return tree.root;
};

beforeEach(() => {
  jest.clearAllMocks();
  useAuth.mockReturnValue({ accessToken: 'tok' });
  getBlocks.mockResolvedValue([KARIM, TAREK]);
  unblock.mockResolvedValue(undefined);
});
afterEach(() => { act(() => tree.unmount()); });

describe('BlockedPeopleScreen', () => {
  it('lists the people blocked, each with Unblock', async () => {
    const root = await mount();
    expect(getBlocks).toHaveBeenCalledWith('tok');
    const all = texts(root);
    expect(all).toContain('Karim Haddad');
    expect(all).toContain('Tarek Bitar');
    expect(byId(root, 'unblock-u1')).toBeTruthy();
    expect(all.filter((t) => t === UNBLOCK_BUTTON)).toHaveLength(2);
  });

  it('says unblocking reconnects nothing and what was shared stays visible, never "total"', async () => {
    const root = await mount();
    expect(texts(root)).toContain(BLOCKED_INTRO);
    expect(BLOCKED_INTRO).toMatch(/doesn.t reconnect/i);
    expect(BLOCKED_INTRO).toMatch(/brings old memories back/i); // 048 T024: the contract line replaced 039's "stays visible"
    expect(BLOCKED_INTRO).not.toMatch(/total|completely|everything/i);
    expect(BLOCKED_INTRO).not.toMatch(/\b(he|she|her|his|him)\b/i);
  });

  it('Unblock lifts the block and the row leaves', async () => {
    const root = await mount();
    await act(async () => { byId(root, 'unblock-u1').props.onPress(); });
    await flush();
    expect(unblock).toHaveBeenCalledWith('u1', 'tok');
    expect(texts(root)).not.toContain('Karim Haddad');
    expect(texts(root)).toContain('Tarek Bitar');
  });

  it('keeps the row and says so when Unblock fails', async () => {
    unblock.mockRejectedValue(new Error('x'));
    const root = await mount();
    await act(async () => { byId(root, 'unblock-u1').props.onPress(); });
    await flush();
    expect(texts(root)).toContain('Karim Haddad');
    expect(texts(root)).toContain(UNBLOCK_FAILED_TEXT);
  });

  it('shows the empty line only when the list was read and is empty', async () => {
    getBlocks.mockResolvedValue([]);
    const root = await mount();
    expect(texts(root)).toContain(BLOCKED_NOBODY_TEXT);
  });

  it('fails closed: an unreadable list says try again, never "nobody blocked"', async () => {
    getBlocks.mockRejectedValueOnce(new Error('503'));
    const root = await mount();
    expect(texts(root)).toContain(BLOCKED_LOAD_FAILED_TEXT);
    expect(texts(root)).not.toContain(BLOCKED_NOBODY_TEXT);
    getBlocks.mockResolvedValueOnce([TAREK]);
    await act(async () => { byId(root, 'blocked-retry').props.onPress(); });
    await flush();
    expect(texts(root)).toContain('Tarek Bitar');
    expect(texts(root)).not.toContain(BLOCKED_LOAD_FAILED_TEXT);
    expect(RETRY_BUTTON).toBeTruthy();
  });
});
