/**
 * 039 T041 -- the waiting count: summary.waitingCount, none at 0, none when it can't be read,
 * re-read each time the screen takes focus (US9.1-US9.3).
 */
jest.mock('../../services/RequestsService', () => ({ getSummary: jest.fn() }));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import { getSummary } from '../../services/RequestsService';
import { useWaitingCount } from '../useWaitingCount';
import { notifyWaitingChanged } from '../../services/waitingChanged';

global.IS_REACT_ACT_ENVIRONMENT = true;

function makeNav() {
  const listeners = {};
  return {
    addListener: jest.fn((evt, fn) => { listeners[evt] = fn; return () => { delete listeners[evt]; }; }),
    focus: () => listeners.focus && listeners.focus(),
    listeners,
  };
}

const Probe = ({ token, navigation }) => {
  const count = useWaitingCount(token, navigation);
  return <Text testID="c">{count === null ? 'none' : String(count)}</Text>;
};
const shown = (tree) => tree.root.findByProps({ testID: 'c' }).props.children;
let mounted = [];
const mount = async (props) => {
  let tree;
  await act(async () => { tree = renderer.create(<Probe {...props} />); });
  mounted.push(tree);
  return tree;
};
// Every probe is unmounted after its test, so no earlier probe still listens for a change.
afterEach(() => { mounted.forEach((t) => { try { act(() => t.unmount()); } catch { /* already unmounted */ } }); mounted = []; });

describe('useWaitingCount', () => {
  beforeEach(() => getSummary.mockReset());

  it('returns summary.waitingCount', async () => {
    getSummary.mockResolvedValue({ waitingCount: 3 });
    expect(shown(await mount({ token: 't', navigation: makeNav() }))).toBe('3');
  });

  it('returns null at 0 (no number shown)', async () => {
    getSummary.mockResolvedValue({ waitingCount: 0 });
    expect(shown(await mount({ token: 't', navigation: makeNav() }))).toBe('none');
  });

  it('returns null when the summary cannot be read, never a wrong number', async () => {
    getSummary.mockRejectedValue(new Error('503'));
    expect(shown(await mount({ token: 't', navigation: makeNav() }))).toBe('none');
  });

  it('drops a shown number if a later read fails', async () => {
    const nav = makeNav();
    getSummary.mockResolvedValueOnce({ waitingCount: 2 });
    const tree = await mount({ token: 't', navigation: nav });
    expect(shown(tree)).toBe('2');
    getSummary.mockRejectedValueOnce(new Error('x'));
    await act(async () => nav.focus());
    expect(shown(tree)).toBe('none');
  });

  it('re-reads on focus: one lower after answering (US9.3)', async () => {
    const nav = makeNav();
    getSummary.mockResolvedValueOnce({ waitingCount: 2 }).mockResolvedValueOnce({ waitingCount: 1 });
    const tree = await mount({ token: 't', navigation: nav });
    expect(shown(tree)).toBe('2');
    await act(async () => nav.focus());
    expect(shown(tree)).toBe('1');
  });

  it('does nothing without a token', async () => {
    const tree = await mount({ token: null, navigation: makeNav() });
    expect(getSummary).not.toHaveBeenCalled();
    expect(shown(tree)).toBe('none');
  });

  it('works with a navigation stand-in that has no addListener', async () => {
    getSummary.mockResolvedValue({ waitingCount: 4 });
    expect(shown(await mount({ token: 't', navigation: {} }))).toBe('4');
  });

  it('reads again when something changes what waits (an answer, a block on this screen: SC-006)', async () => {
    getSummary.mockResolvedValueOnce({ waitingCount: 2 }).mockResolvedValueOnce({ waitingCount: 1 });
    const tree = await mount({ token: 't', navigation: makeNav() });
    expect(shown(tree)).toBe('2');
    await act(async () => notifyWaitingChanged());
    expect(shown(tree)).toBe('1');
  });

  it('stops listening once unmounted', async () => {
    getSummary.mockResolvedValue({ waitingCount: 2 });
    const tree = await mount({ token: 't', navigation: makeNav() });
    await act(async () => tree.unmount());
    getSummary.mockClear();
    await act(async () => notifyWaitingChanged());
    expect(getSummary).not.toHaveBeenCalled();
  });
});
