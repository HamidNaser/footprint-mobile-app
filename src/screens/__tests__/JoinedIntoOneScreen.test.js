/** 072 T024 (screen 17): "Joined into one person" with Undo the join and Keep it. */
jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});
jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text } = require('react-native');
  const Icon = ({ name }) => ReactLib.createElement(Text, { testID: `icon-${name}` }, name ?? '');
  return { Ionicons: Icon };
});
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../services/FamilyService', () => ({ undoJoin: jest.fn(), keepJoin: jest.fn() }));

import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import JoinedIntoOneScreen from '../JoinedIntoOneScreen';
import { useAuth } from '../../context/AuthContext';
import { undoJoin, keepJoin } from '../../services/FamilyService';

global.IS_REACT_ACT_ENVIRONMENT = true;

const JOIN = {
  id: 'j1', kept: false,
  keep: { id: 'b1', ownerId: 'u-mira', name: 'Yusuf Sample', birthYear: 1952, hasDied: false, hasAccount: false, addedByName: 'Mira' },
  absorbed: { id: 'user:u-yusuf', ownerId: 'u-yusuf', name: 'Yusuf Sample', birthYear: 1952, hasDied: false, hasAccount: true, addedByName: null },
  result: { id: 'user:u-yusuf', name: 'Yusuf Sample', birthYear: 1952, hasAccount: true },
};
let navigation;
const mounted = [];
afterEach(() => { mounted.splice(0).forEach((r) => act(() => r.unmount())); });
beforeEach(() => {
  jest.clearAllMocks();
  navigation = { goBack: jest.fn(), navigate: jest.fn() };
  useAuth.mockReturnValue({ user: { id: 'u-mira' }, accessToken: 'tok' });
});
const mount = () => {
  let r;
  act(() => { r = renderer.create(<JoinedIntoOneScreen navigation={navigation} route={{ params: { join: JOIN } }} />); });
  mounted.push(r);
  return r;
};
const byId = (r, id) => r.root.findByProps({ testID: id });
const press = async (r, id) => { await act(async () => { byId(r, id).props.onPress(); }); };
const allText = (r) => r.root.findAllByType(Text).map((t) => [].concat(t.props.children).join('')).join(' | ');

describe('Joined into one person', () => {
  it('shows both boxes as they were and the result', () => {
    const r = mount();
    const text = allText(r);
    expect(text).toContain('Joined into one person');
    expect(text).toContain('Added by you, no account');
    expect(text).toContain('Has an account');
    expect(text).toContain('Born 1952');
    expect(text).toContain('One person');
    expect(byId(r, 'joined-keep')).toBeTruthy();
    expect(byId(r, 'joined-absorbed')).toBeTruthy();
    expect(byId(r, 'joined-result')).toBeTruthy();
  });

  it('Undo the join posts the undo and goes back', async () => {
    undoJoin.mockResolvedValue({});
    const r = mount();
    await press(r, 'joined-undo');
    expect(undoJoin).toHaveBeenCalledWith('tok', 'j1');
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('Keep it posts the keep and goes back', async () => {
    keepJoin.mockResolvedValue({});
    const r = mount();
    await press(r, 'joined-keep-it');
    expect(keepJoin).toHaveBeenCalledWith('tok', 'j1');
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('a failed undo keeps the screen and says so', async () => {
    undoJoin.mockRejectedValue(Object.assign(new Error('x'), { status: 500 }));
    const r = mount();
    await press(r, 'joined-undo');
    expect(navigation.goBack).not.toHaveBeenCalled();
    expect(allText(r)).toContain('The join was not undone');
  });

  it('offline says a connection is needed', async () => {
    keepJoin.mockRejectedValue(Object.assign(new Error('No connection'), { offline: true }));
    const r = mount();
    await press(r, 'joined-keep-it');
    expect(navigation.goBack).not.toHaveBeenCalled();
    expect(allText(r)).toContain('A connection is needed');
  });

  it('a 409 on keep says it was already undone', async () => {
    keepJoin.mockRejectedValue(Object.assign(new Error('x'), { status: 409 }));
    const r = mount();
    await press(r, 'joined-keep-it');
    expect(allText(r)).toContain('already undone');
    expect(navigation.goBack).not.toHaveBeenCalled();
  });
});
