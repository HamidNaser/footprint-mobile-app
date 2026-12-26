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
  const people = [{ key: 'k1', people: [{ id: 'a' }] }, { key: 'k2', people: [{ id: 'b' }] }];
  it('opens the selected household at start, and again on a new visit', () => {
    const { ref, rerender } = mount((p) => useOpenHouseholds(people, 'b', p.visit), { visit: 1 });
    expect(ref.current[0]('k2')).toBe(true);
    expect(ref.current[0]('k1')).toBe(true); // the first household is still open too
    act(() => ref.current[1]('k2'));
    expect(ref.current[0]('k2')).toBe(false);
    rerender({ visit: 2 });
    expect(ref.current[0]('k2')).toBe(true);
  });
  it('opens nothing at start when firstOpen is false', () => {
    const { ref } = mount(() => useOpenHouseholds(people, null, 1, false), {});
    expect(ref.current[0]('k1')).toBe(false);
    act(() => ref.current[1]('k1'));
    expect(ref.current[0]('k1')).toBe(true);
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
  it('keeps an engaged card after its offer leaves the list, in first-seen order, until done', async () => {
    getEveryone.mockResolvedValue([{ userId: 'p1', name: 'Sam' }, { userId: 'p2', name: 'Al' }]);
    const both = [{ personId: 'p1', count: 2 }, { personId: 'p2', count: 1 }];
    const { ref, rerender } = mount((p) => useOfferCards({ accessToken: 't', offers: p.offers, hidden: {}, reloadKey: 0 }), { offers: both });
    await flush();
    expect(ref.current.cards.map((c) => c.personId)).toEqual(['p1', 'p2']);
    const snapshot = { personId: 'p1', count: 2 };
    act(() => ref.current.setEngaged({ p1: snapshot }));
    rerender({ offers: [{ personId: 'p2', count: 1 }] }); // p1's offer is gone
    expect(ref.current.cards.map((c) => c.personId)).toEqual(['p1', 'p2']); // p1 stays, order kept
    expect(ref.current.cards[0]).toBe(snapshot);
    act(() => ref.current.setEngaged({ p1: null }));
    expect(ref.current.cards.map((c) => c.personId)).toEqual(['p2']);
  });
  it('shows a hidden card while it is engaged', async () => {
    getEveryone.mockResolvedValue([{ userId: 'p1', name: 'Sam' }]);
    const offers = [{ personId: 'p1', count: 2 }];
    const { ref } = mount(() => useOfferCards({ accessToken: 't', offers, hidden: { p1: true }, reloadKey: 0 }), {});
    await flush();
    expect(ref.current.cards).toEqual([]);
    act(() => ref.current.setEngaged({ p1: offers[0] }));
    expect(ref.current.cards.map((c) => c.personId)).toEqual(['p1']);
  });
});
