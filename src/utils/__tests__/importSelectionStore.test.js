/**
 * The shared chosen set (feature 080, T015): kept across subscribers, cleared by clear() and on
 * sign-out, and never touching the photo library.
 */
import React from 'react';
import { act, create } from 'react-test-renderer';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
  removeItem: jest.fn(async () => {}),
}));
jest.mock('../../api/ApiClient', () => ({
  ApiClient: {
    setTokens: jest.fn(async () => {}),
    clearTokens: jest.fn(async () => {}),
    onTokensChanged: jest.fn(() => () => {}),
  },
}));
jest.mock('../../sync/SyncBootstrap', () => ({
  startSync: jest.fn(),
  teardownLocalData: jest.fn(async () => {}),
}));
jest.mock('../../services/HomeService', () => ({ clearHomeCaches: jest.fn() }));
jest.mock('../../data/pendingAnswers', () => ({ clearPendingAnswers: jest.fn(), setAnswerOwner: jest.fn() }));
jest.mock('../../services/storyBacklogSession', () => ({
  __esModule: true,
  storyBacklogSession: { reset: jest.fn() },
  default: { reset: jest.fn() },
}));
// The store must never reach the library: loading it would throw.
jest.mock('expo-media-library', () => { throw new Error('the store must not load expo-media-library'); });
jest.mock('expo-media-library/legacy', () => { throw new Error('the store must not load expo-media-library'); });

import { AuthProvider, useAuth } from '../../context/AuthContext';
import {
  getSelection, subscribe, update, clear, setGroupCancel, useImportSelection,
} from '../importSelectionStore';
import { tick, selectGroup, addGroupIds, chosenCount } from '../importSelection';

describe('importSelectionStore', () => {
  beforeEach(() => act(() => clear()));

  test('starts empty and keeps the choice between reads', () => {
    expect(chosenCount(getSelection())).toBe(0);
    update((s) => tick(s, 'a'));
    expect(chosenCount(getSelection())).toBe(1);
    expect(getSelection()).toBe(getSelection()); // stable snapshot for useSyncExternalStore
  });

  test('every subscriber is told of a change, and stops when it unsubscribes', () => {
    const one = jest.fn();
    const two = jest.fn();
    const off1 = subscribe(one);
    subscribe(two);
    update((s) => tick(s, 'a'));
    expect(one).toHaveBeenCalledTimes(1);
    expect(two).toHaveBeenCalledTimes(1);
    off1();
    update((s) => tick(s, 'b'));
    expect(one).toHaveBeenCalledTimes(1);
    expect(two).toHaveBeenCalledTimes(2);
  });

  test('an update that changes nothing does not notify', () => {
    update((s) => tick(s, 'a'));
    const listener = jest.fn();
    subscribe(listener);
    update((s) => tick(s, 'a'));
    expect(listener).not.toHaveBeenCalled();
  });

  test('two screens reading through the hook see the same choice, kept as one unmounts', async () => {
    const seen = {};
    const Probe = ({ name }) => { seen[name] = chosenCount(useImportSelection()); return null; };
    let a; let b;
    await act(async () => { a = create(<Probe name="a" />); b = create(<Probe name="b" />); });
    await act(async () => { update((s) => tick(s, 'x')); });
    expect(seen).toEqual({ a: 1, b: 1 });
    await act(async () => { a.unmount(); });
    let c;
    await act(async () => { c = create(<Probe name="c" />); });
    expect(seen.c).toBe(1);
    await act(async () => { b.unmount(); c.unmount(); });
  });

  test('clear() empties the choice, notifies, and cancels collections still running', () => {
    const cancel = jest.fn();
    update((s) => addGroupIds(selectGroup(tick(s, 'a'), 'y', { kind: 'year', label: '2024', total: 9 }), 'y', ['b']));
    setGroupCancel('y', cancel);
    const listener = jest.fn();
    subscribe(listener);
    clear();
    expect(chosenCount(getSelection())).toBe(0);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  test('a group removed through update() has its collection cancelled', () => {
    const cancel = jest.fn();
    update((s) => selectGroup(s, 'y', { kind: 'year', label: '2024', total: 9 }));
    setGroupCancel('y', cancel);
    update((s) => { const g = new Map(s.groups); g.delete('y'); return { ...s, groups: g }; });
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  test('signing out clears the choice', async () => {
    let auth;
    const Probe = () => { auth = useAuth(); return null; };
    await act(async () => { create(<AuthProvider><Probe /></AuthProvider>); });
    update((s) => tick(s, 'a'));
    expect(chosenCount(getSelection())).toBe(1);

    await act(async () => { await auth.logout(); });

    expect(chosenCount(getSelection())).toBe(0);
  });

  test('the store module does not import the library', () => {
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(path.join(__dirname, '..', 'importSelectionStore.js'), 'utf8');
    expect(src).not.toMatch(/expo-media-library/);
  });
});
