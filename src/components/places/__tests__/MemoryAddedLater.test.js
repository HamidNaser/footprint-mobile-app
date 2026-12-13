/** 046 T022: Places memory views show the memory-level Added later flag. */
import React from 'react';
import { act, create } from 'react-test-renderer';
import MemoryCard from '../MemoryCard';
import MemoryDetailModal from '../MemoryDetailModal';

global.IS_REACT_ACT_ENVIRONMENT = true;

const memory = (extra = {}) => ({
  id: 'e1', entryId: 'e1', placeId: 'p', year: 2020, date: '2020-03-10',
  author: { id: 'u1', name: 'Sam', firstName: 'Sam', avatar: null },
  type: 'photo', media: [], caption: 'A day out', isCurrentUser: false, needsStory: false, ...extra,
});
const marks = (tree) => tree.root.findAll((n) => n.props?.testID === 'added-later-mark' && typeof n.type === 'string');
const render = (el) => { let t; act(() => { t = create(el); }); return t; };

describe.each([
  ['card', (m) => <MemoryCard memory={m} />],
  ['compact card', (m) => <MemoryCard memory={m} compact />],
  ['detail modal', (m) => <MemoryDetailModal visible memory={m} onClose={() => {}} />],
])('%s', (_n, make) => {
  it('is marked when the memory has later words', () => {
    expect(marks(render(make(memory({ addedLater: true }))))).toHaveLength(1);
  });
  it('is not marked otherwise', () => {
    expect(marks(render(make(memory({ addedLater: false }))))).toHaveLength(0);
    expect(marks(render(make(memory())))).toHaveLength(0);
  });
});
