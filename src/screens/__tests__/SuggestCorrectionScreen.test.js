/** 072 T027 (US7.1, US7.2, screen 19): "Suggest a correction" on a box someone else added. */
jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../services/FamilyService', () => ({ suggestCorrection: jest.fn() }));

import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import SuggestCorrectionScreen from '../SuggestCorrectionScreen';
import { useAuth } from '../../context/AuthContext';
import { suggestCorrection } from '../../services/FamilyService';

global.IS_REACT_ACT_ENVIRONMENT = true;

const BOX = { id: 'hamza', name: 'Hamza', birthYear: 1921, deathYear: 2019, hasDied: true, addedByName: 'Yusuf Sample' };
const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (r) => r.root.findAllByType(Text).map(textOf).join(' | ');
const byId = (r, id) => r.root.findByProps({ testID: id });
const type = (r, id, v) => act(() => byId(r, id).props.onChangeText(v));
const flush = async () => { await act(async () => { for (let i = 0; i < 4; i++) await Promise.resolve(); }); };

let tree; let navigation;
const mount = (box = BOX) => {
  navigation = { goBack: jest.fn(), navigate: jest.fn() };
  act(() => { tree = renderer.create(<SuggestCorrectionScreen navigation={navigation} route={{ params: { box } }} />); });
  return tree;
};
const send = async (r) => { await act(async () => { byId(r, 'suggest-send').props.onPress(); }); await flush(); };
beforeEach(() => {
  jest.clearAllMocks();
  useAuth.mockReturnValue({ accessToken: 'tok' });
  suggestCorrection.mockResolvedValue({ id: 's1', status: 'pending' });
});
afterEach(() => { act(() => tree.unmount()); });

it('shows the current values, who decides, and that nothing changes until they accept', () => {
  const r = mount();
  const t = texts(r);
  expect(t).toContain('Born (now 1921)');
  expect(t).toContain('Died (now 2019)');
  expect(t).toContain('Hamza was added by Yusuf Sample, so Yusuf Sample decides what is written on the box.');
  expect(t).toContain('Nothing changes on the box until Yusuf Sample accepts.');
  expect(t).toContain('Send to Yusuf Sample');
});

it('cannot send until something is changed', () => {
  const r = mount();
  expect(byId(r, 'suggest-send').props.disabled).toBe(true);
  type(r, 'suggest-birth-year', '1923');
  expect(byId(r, 'suggest-send').props.disabled).toBe(false);
  type(r, 'suggest-birth-year', '1921');
  expect(byId(r, 'suggest-send').props.disabled).toBe(true);
});

it('sends only the changed fields with the reason, then goes back', async () => {
  const r = mount();
  type(r, 'suggest-birth-year', '1923');
  type(r, 'suggest-reason', 'His headstone says 1923');
  await send(r);
  expect(suggestCorrection).toHaveBeenCalledWith('tok', 'hamza', { changes: { birthYear: 1923 }, reason: 'His headstone says 1923' });
  expect(navigation.goBack).toHaveBeenCalled();
});

it('can suggest a new name and a year of death', async () => {
  const r = mount({ ...BOX, deathYear: null, hasDied: false });
  type(r, 'suggest-name', 'Hamza Sample');
  type(r, 'suggest-death-year', '2019');
  await send(r);
  expect(suggestCorrection.mock.calls[0][2].changes).toEqual({ name: 'Hamza Sample', deathYear: 2019 });
});

it('Cancel goes back and sends nothing', () => {
  const r = mount();
  type(r, 'suggest-birth-year', '1923');
  act(() => byId(r, 'suggest-cancel').props.onPress());
  expect(navigation.goBack).toHaveBeenCalled();
  expect(suggestCorrection).not.toHaveBeenCalled();
});

it('a year that is not four digits is asked for before any request', async () => {
  const r = mount();
  type(r, 'suggest-birth-year', '19x');
  await send(r);
  expect(suggestCorrection).not.toHaveBeenCalled();
  expect(byId(r, 'suggest-error').props.children).toBe('Years are four digits, like 1952.');
});

describe('when it fails, what was typed stays', () => {
  const fail = async (err, expected) => {
    suggestCorrection.mockRejectedValue(Object.assign(new Error('x'), err));
    const r = mount();
    type(r, 'suggest-birth-year', '1923');
    type(r, 'suggest-reason', 'because');
    await send(r);
    expect(byId(r, 'suggest-error').props.children).toContain(expected);
    expect(byId(r, 'suggest-birth-year').props.value).toBe('1923');
    expect(byId(r, 'suggest-reason').props.value).toBe('because');
    expect(navigation.goBack).not.toHaveBeenCalled();
  };
  it('409 pending: already sent, waiting', () => fail({ status: 409, reason: 'pending' },
    'You already sent a suggestion for this box. It is waiting for Yusuf Sample to answer.'));
  it('offline: a connection is needed', () => fail({ offline: true }, 'A connection is needed to send this.'));
  it('400: the server\'s own words', () => fail({ status: 400, detail: 'Nothing would change.' }, 'Nothing would change.'));
  it('anything else: try again', () => fail({ status: 503 }, 'Try again'));
});

it('says so at once when a year is not four digits, and not when it is', () => {
  const r = mount();
  expect(texts(r)).not.toContain('Years are four digits');
  type(r, 'suggest-birth-year', '19x');
  expect(texts(r)).toContain('Years are four digits, like 1952.');
  type(r, 'suggest-birth-year', '1923');
  expect(texts(r)).not.toContain('Years are four digits');
});
