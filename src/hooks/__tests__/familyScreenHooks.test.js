/**
 * 088 T002 -- the logic moved out of Classic's FamilyScreen: each hook keeps its exact behaviour.
 */
jest.mock('../../services/FamilyService', () => ({
  getEveryone: jest.fn(),
  getMemoryCounts: jest.fn(),
  answerProbable: jest.fn(),
}));
jest.mock('../../services/FamilyOfferService', () => ({
  getFamilyOffers: jest.fn(),
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { getEveryone, getMemoryCounts, answerProbable } from '../../services/FamilyService';
import { getFamilyOffers } from '../../services/FamilyOfferService';
import { useEveryoneRows } from '../useEveryoneRows';
import { useFamilyOfferList } from '../useFamilyOfferList';
import { useProbableAnswer } from '../useProbableAnswer';
import { useOpenHouseholds } from '../useOpenHouseholds';
import { yearsLine } from '../../components/family/yearsLine';
import { useOfferCards } from '../../components/family/useOfferCards';

global.IS_REACT_ACT_ENVIRONMENT = true;

function mount(useIt, initial) {
  const ref = { current: null };
  function Probe(props) { ref.current = useIt(props); return null; }
  let tree;
  act(() => { tree = renderer.create(<Probe {...initial} />); });
  return { ref, rerender: (p) => act(() => tree.update(<Probe {...p} />)) };
}
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => jest.clearAllMocks());

describe('useEveryoneRows', () => {
  it('loads rows then counts for people with an account', async () => {
    getEveryone.mockResolvedValue([{ key: 'a', userId: 'u1' }, { key: 'b' }]);
    getMemoryCounts.mockResolvedValue({ u1: 3 });
    const { ref } = mount((p) => useEveryoneRows(p.t, 1, 0), { t: 'tok' });
    expect(ref.current.status).toBe('loading');
    await flush(); await flush();
    expect(ref.current.status).toBe('ok');
    expect(ref.current.counts).toEqual({ u1: 3 });
    expect(getMemoryCounts).toHaveBeenCalledWith('tok', ['u1']);
  });
  it('errors, then retry reads again', async () => {
    getEveryone.mockRejectedValueOnce(new Error('x')).mockResolvedValue([]);
    const { ref } = mount((p) => useEveryoneRows(p.t, 1, 0), { t: 'tok' });
    await flush();
    expect(ref.current.status).toBe('error');
    act(() => ref.current.retry());
    await flush();
    expect(ref.current.status).toBe('ok');
    expect(getEveryone).toHaveBeenCalledTimes(2);
    expect(getMemoryCounts).not.toHaveBeenCalled();
  });
});

describe('useFamilyOfferList', () => {
  it('gives the offers, an empty list and failed when the read fails, and reload resolves', async () => {
    getFamilyOffers.mockResolvedValueOnce([{ personId: 'p' }]).mockRejectedValueOnce(new Error('x'));
    const { ref } = mount((p) => useFamilyOfferList(p.t, 0), { t: 'tok' });
    await flush();
    expect(ref.current[0]).toEqual([{ personId: 'p' }]);
    expect(ref.current[2]).toBe(false);
    let done = false;
    act(() => { ref.current[1]().then(() => { done = true; }); });
    await flush(); await flush();
    expect(done).toBe(true);
    expect(ref.current[0]).toEqual([]);
    expect(ref.current[2]).toBe(true);
  });
});

describe('useProbableAnswer', () => {
  it('sends a confirmation with the chosen word', async () => {
    answerProbable.mockResolvedValue({});
    const { ref } = mount(() => useProbableAnswer('tok', 'm1'), {});
    act(() => ref.current.setChoosing(true));
    await act(async () => { await ref.current.send('confirmed', 'Aunt'); });
    expect(answerProbable).toHaveBeenCalledWith('tok', 'm1', 'confirmed', 'Aunt');
    expect(ref.current.choosing).toBe(false);
    expect(ref.current.busy).toBe(false);
  });
  it('says so when offline or refused, and a dismissal sends only dismissed', async () => {
    answerProbable.mockRejectedValueOnce({ offline: true }).mockRejectedValueOnce(new Error('no'));
    const { ref } = mount(() => useProbableAnswer('tok', 'm1'), {});
    await act(async () => { await ref.current.send('dismissed'); });
    expect(answerProbable).toHaveBeenCalledWith('tok', 'm1', 'dismissed');
    expect(ref.current.failure).toBe('A connection is needed to answer this. Nothing was saved.');
    await act(async () => { await ref.current.send('dismissed'); });
    expect(ref.current.failure).toBe("Couldn't save your answer. Nothing was changed, try again.");
  });
});

describe('useOpenHouseholds', () => {
  const hh = [{ key: 'k1', memberIds: ['a'] }, { key: 'k2', memberIds: ['b'] }];
  it('opens the first, toggles, and resets on a new visit', () => {
    const { ref, rerender } = mount((p) => useOpenHouseholds(hh, null, p.visit), { visit: 1 });
    expect(ref.current[0]('k1')).toBe(true);
    expect(ref.current[0]('k2')).toBe(false);
    act(() => ref.current[1]('k2'));
    expect(ref.current[0]('k2')).toBe(true);
    rerender({ visit: 2 });
    expect(ref.current[0]('k2')).toBe(false);
  });
});

describe('yearsLine', () => {
  it.each([
    [{ hasDied: true, birthYear: 1921 }, 'Born 1921, died'],
    [{ hasDied: true }, 'Died'],
    [{ birthYear: 1921, deathYear: 2019 }, 'Born 1921, died 2019'],
    [{ birthYear: 1921 }, 'Born 1921'],
    [{ deathYear: 2019 }, 'Died 2019'],
    [{}, null],
  ])('%j -> %s', (input, expected) => expect(yearsLine(input)).toBe(expected));
});

describe('useOfferCards', () => {
  it('shows a card only once the person is named, and not when hidden', async () => {
    getEveryone.mockResolvedValue([{ userId: 'p1', name: 'Sam' }, { userId: 'p2', name: 'Al' }]);
    const offers = [{ personId: 'p1', count: 2 }, { personId: 'p2', count: 1 }, { personId: 'p3', count: 0 }];
    const { ref } = mount(() => useOfferCards({ accessToken: 't', offers, hidden: { p2: true }, reloadKey: 0 }), {});
    expect(ref.current.cards).toEqual([]);
    await flush();
    expect(ref.current.cards.map((c) => c.personId)).toEqual(['p1']);
  });
});
