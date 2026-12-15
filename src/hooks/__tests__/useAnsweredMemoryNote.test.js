/** 053 T011 fix (US2 5) -- loads one answered-and-unseen question; close marks it seen and clears it. */
jest.mock('../../services/MemoryQuestionsService', () => ({
  getAnsweredMemoryQuestions: jest.fn(),
  markMemoryQuestionSeen: jest.fn(),
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { useAnsweredMemoryNote } from '../useAnsweredMemoryNote';
import { getAnsweredMemoryQuestions, markMemoryQuestionSeen } from '../../services/MemoryQuestionsService';

function Probe({ accessToken, onState }) {
  const state = useAnsweredMemoryNote(accessToken);
  onState(state);
  return null;
}

let mounted = [];
async function mountProbe(accessToken, onState) {
  let tree;
  await act(async () => { tree = renderer.create(<Probe accessToken={accessToken} onState={onState} />); });
  mounted.push(tree);
  return tree;
}
afterEach(() => { act(() => mounted.forEach((t) => t.unmount())); mounted = []; jest.clearAllMocks(); });

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

describe('useAnsweredMemoryNote', () => {
  it('reads memory-requests?type=answered and shows the first item', async () => {
    getAnsweredMemoryQuestions.mockResolvedValue([
      { id: 'r1', requestedFrom: { name: 'Karim' } },
    ]);
    let last;
    await mountProbe('tok', (s) => { last = s; });
    await flush();
    expect(getAnsweredMemoryQuestions).toHaveBeenCalledWith('tok');
    expect(last.item).toEqual({ id: 'r1', requestedFrom: { name: 'Karim' } });
  });

  it('nothing answered-and-unseen: no note', async () => {
    getAnsweredMemoryQuestions.mockResolvedValue([]);
    let last;
    await mountProbe('tok', (s) => { last = s; });
    await flush();
    expect(last.item).toBeNull();
  });

  it('fails closed: a rejected read shows no note, never a guess', async () => {
    getAnsweredMemoryQuestions.mockRejectedValue(Object.assign(new Error('503'), { status: 503 }));
    let last;
    await mountProbe('tok', (s) => { last = s; });
    await flush();
    expect(last.item).toBeNull();
  });

  it('close marks it seen and clears it from view at once', async () => {
    getAnsweredMemoryQuestions.mockResolvedValue([{ id: 'r1', requestedFrom: { name: 'Karim' } }]);
    markMemoryQuestionSeen.mockResolvedValue(null);
    let last;
    await mountProbe('tok', (s) => { last = s; });
    await flush();
    await act(async () => { last.close(last.item); });
    expect(markMemoryQuestionSeen).toHaveBeenCalledWith('r1', 'tok');
    expect(last.item).toBeNull();
  });

  it('close still clears the note even when the seen-mark fails', async () => {
    getAnsweredMemoryQuestions.mockResolvedValue([{ id: 'r1', requestedFrom: { name: 'Karim' } }]);
    markMemoryQuestionSeen.mockRejectedValue(Object.assign(new Error('500'), { status: 500 }));
    let last;
    await mountProbe('tok', (s) => { last = s; });
    await flush();
    await act(async () => { last.close(last.item); await Promise.resolve(); });
    expect(last.item).toBeNull();
  });
});
