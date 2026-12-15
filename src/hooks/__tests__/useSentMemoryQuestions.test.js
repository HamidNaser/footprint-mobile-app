/** 053 T011 fix (US2 5, R9) -- loading/ready/failed over a mocked MemoryQuestionsService. */
jest.mock('../../services/MemoryQuestionsService', () => ({
  getSentMemoryQuestions: jest.fn(),
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { useSentMemoryQuestions } from '../useSentMemoryQuestions';
import { getSentMemoryQuestions } from '../../services/MemoryQuestionsService';

function Probe({ accessToken, onState }) {
  const state = useSentMemoryQuestions(accessToken);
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

describe('useSentMemoryQuestions', () => {
  it('reads memory-requests?type=sent and lands ready with the raw list', async () => {
    getSentMemoryQuestions.mockResolvedValue([
      { id: 'r1', status: 'pending', requestedFrom: { name: 'Karim' } },
      { id: 'r2', status: 'fulfilled', requestedFrom: { name: 'Lina' } },
    ]);
    let last;
    await mountProbe('tok', (s) => { last = s; });
    await flush();
    expect(last.status).toBe('ready');
    expect(last.items).toHaveLength(2);
    expect(getSentMemoryQuestions).toHaveBeenCalledWith('tok');
  });

  it('fails closed: a rejected read lands failed with an empty list', async () => {
    getSentMemoryQuestions.mockRejectedValue(Object.assign(new Error('503'), { status: 503 }));
    let last;
    await mountProbe('tok', (s) => { last = s; });
    await flush();
    expect(last.status).toBe('failed');
    expect(last.items).toEqual([]);
  });

  it('refresh reads again', async () => {
    getSentMemoryQuestions.mockResolvedValue([]);
    let last;
    await mountProbe('tok', (s) => { last = s; });
    await flush();
    getSentMemoryQuestions.mockResolvedValue([{ id: 'r3', status: 'pending' }]);
    await act(async () => { await last.refresh(); });
    await flush();
    expect(last.items).toEqual([{ id: 'r3', status: 'pending' }]);
  });
});
