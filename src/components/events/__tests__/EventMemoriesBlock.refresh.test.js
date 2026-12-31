/**
 * 070 T050 -- the block fetches when it opens; after an add, a delete or a take-off on the pages it
 * opens, the event screen asks it to read again (`refreshKey`), with no blank in between, so the count
 * is right when the viewer comes back.
 */
import React from 'react';
import { create, act } from 'react-test-renderer';
import { Text } from 'react-native';
import EventMemoriesBlock from '../EventMemoriesBlock';
import { EventsApi } from '../../../api';

global.IS_REACT_ACT_ENVIRONMENT = true;
jest.mock('../../../api', () => ({ EventsApi: { getEventMemories: jest.fn() } }));

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.join('') : n.props.children);
const texts = (tree) => tree.root.findAllByType(Text).map(textOf).filter((v) => typeof v === 'string');

it('reads again when refreshKey changes and shows the new count without going blank', async () => {
  EventsApi.getEventMemories.mockResolvedValueOnce({ total: 1, items: [], nextCursor: null });
  let tree;
  await act(async () => { tree = create(<EventMemoriesBlock eventId="e1" status="published" refreshKey={0} />); });
  expect(texts(tree)).toContain('1 memory');
  let resolve;
  EventsApi.getEventMemories.mockReturnValueOnce(new Promise((r) => { resolve = r; }));
  await act(async () => { tree.update(<EventMemoriesBlock eventId="e1" status="published" refreshKey={1} />); });
  expect(texts(tree)).toContain('1 memory');
  await act(async () => { resolve({ total: 2, items: [], nextCursor: null }); });
  expect(texts(tree)).toContain('2 memories');
  expect(EventsApi.getEventMemories).toHaveBeenCalledTimes(2);
});

it('does not read again when refreshKey is unchanged', async () => {
  EventsApi.getEventMemories.mockReset();
  EventsApi.getEventMemories.mockResolvedValue({ total: 0, items: [], nextCursor: null });
  let tree;
  await act(async () => { tree = create(<EventMemoriesBlock eventId="e1" status="published" refreshKey={3} />); });
  await act(async () => { tree.update(<EventMemoriesBlock eventId="e1" status="published" refreshKey={3} />); });
  expect(EventsApi.getEventMemories).toHaveBeenCalledTimes(1);
});
