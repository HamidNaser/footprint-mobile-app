/**
 * 048 T026: a read-only memory offers no Like and no Comment in the Places views.
 * 053 T005 (US3 scenario 7): the same memory offers no Ask either.
 */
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
const icons = (tree, name) => tree.root.findAll((n) => n.props?.name === name && n.parent?.props?.name !== name);
const render = (el) => { let t; act(() => { t = create(el); }); return t; };

describe.each([
  ['card', (m) => <MemoryCard memory={m} onAskAbout={() => {}} />],
  ['detail modal', (m) => <MemoryDetailModal visible memory={m} onClose={() => {}} onAsk={() => {}} />],
])('%s', (_n, make) => {
  it('hides Like and Comment when readOnly is true', () => {
    const tree = render(make(memory({ readOnly: true })));
    expect(icons(tree, 'heart-outline')).toHaveLength(0);
    expect(icons(tree, 'chatbubble-outline')).toHaveLength(0);
  });
  it.each([['false', { readOnly: false }], ['absent', {}]])('offers Like and Comment when readOnly is %s', (_l, extra) => {
    const tree = render(make(memory(extra)));
    expect(icons(tree, 'heart-outline').length).toBeGreaterThan(0);
    expect(icons(tree, 'chatbubble-outline').length).toBeGreaterThan(0);
  });

  it('does not offer Ask when readOnly is true', () => {
    const tree = render(make(memory({ readOnly: true })));
    expect(icons(tree, 'help-circle-outline')).toHaveLength(0);
  });
  it.each([['false', { readOnly: false }], ['absent', {}]])('offers Ask when readOnly is %s', (_l, extra) => {
    const tree = render(make(memory(extra)));
    expect(icons(tree, 'help-circle-outline').length).toBeGreaterThan(0);
  });
});
