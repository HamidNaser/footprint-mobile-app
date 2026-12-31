/**
 * 070 T045 -- "Memories from this day" on the event screen (FR-009, FR-010, FR-014, FR-017,
 * US3-AS1/AS2, SC-003, R7, R19). Picture: a-p-event. The memories call is mocked; the block shows
 * only on a successful answer: a 404 hides it silently, any other failure hides it and says memories
 * could not be loaded (fail closed).
 */

import React from 'react';
import { create, act } from 'react-test-renderer';
import { Text, Image, TouchableOpacity } from 'react-native';
import EventMemoriesBlock from '../EventMemoriesBlock';
import { EventsApi } from '../../../api';

global.IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('../../../api', () => ({ EventsApi: { getEventMemories: jest.fn() } }));

const mem = (id, urls = []) => ({
  serverId: id,
  contentBlocks: urls.length
    ? [{ id: `${id}b`, type: 'photos', media: urls.map((u, i) => ({ id: `${id}${i}`, serverUrl: u, thumbnailUrl: null })) }]
    : [],
});
const page = (items, total = items.length, nextCursor = null) => ({ total, items, nextCursor });

const render = async (props = {}) => {
  const onSeeAll = jest.fn();
  const onAdd = jest.fn();
  let tree;
  await act(async () => {
    tree = create(<EventMemoriesBlock eventId="e1" status="published" onSeeAll={onSeeAll} onAdd={onAdd} {...props} />);
  });
  return { tree, onSeeAll, onAdd };
};

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.join('') : n.props.children);
const texts = (tree) => tree.root.findAllByType(Text).map(textOf).filter((v) => typeof v === 'string');
const pictures = (tree) => tree.root.findAllByType(Image).map((i) => i.props.source.uri);
const press = async (tree, label) => {
  const btn = tree.root.findAllByType(TouchableOpacity).find((b) => b.findAllByType(Text).some((t) => textOf(t) === label));
  await act(async () => { btn.props.onPress(); });
};

beforeEach(() => {
  EventsApi.getEventMemories.mockReset();
});

describe('an event with memories its viewer may see', () => {
  it('shows the title, the count, up to three pictures, See all and + Add a memory (US3-AS1)', async () => {
    EventsApi.getEventMemories.mockResolvedValue(page([mem('a', ['a1']), mem('b', ['b1']), mem('c', ['c1']), mem('d', ['d1'])], 9));
    const { tree } = await render();
    const t = texts(tree);
    expect(t).toEqual(expect.arrayContaining(['Memories from this day', '9 memories', 'See all', '+ Add a memory']));
    expect(pictures(tree)).toEqual(['a1', 'b1', 'c1']);
  });

  it('says "1 memory" for one', async () => {
    EventsApi.getEventMemories.mockResolvedValue(page([mem('a', ['a1'])]));
    expect(texts((await render()).tree)).toContain('1 memory');
  });

  it('shows the first photos of the newest memories, then second photos, never more than there are', async () => {
    EventsApi.getEventMemories.mockResolvedValue(page([mem('a', ['a1', 'a2', 'a3']), mem('b', ['b1'])]));
    expect(pictures((await render()).tree)).toEqual(['a1', 'b1', 'a2']);
  });

  it('a memory with no photo shows no picture but is in the count', async () => {
    EventsApi.getEventMemories.mockResolvedValue(page([mem('a'), mem('b', ['b1'])]));
    const { tree } = await render();
    expect(pictures(tree)).toEqual(['b1']);
    expect(texts(tree)).toContain('2 memories');
  });

  it('asks for more memories while it has fewer than three pictures and there are more', async () => {
    EventsApi.getEventMemories
      .mockResolvedValueOnce(page([mem('a'), mem('b')], 5, 'c1'))
      .mockResolvedValueOnce(page([mem('c', ['c1']), mem('d', ['d1']), mem('e', ['e1'])], 5, null));
    const { tree } = await render();
    expect(EventsApi.getEventMemories).toHaveBeenCalledTimes(2);
    expect(EventsApi.getEventMemories.mock.calls[1][1]).toMatchObject({ cursor: 'c1' });
    expect(pictures(tree)).toEqual(['c1', 'd1', 'e1']);
    expect(texts(tree)).toContain('5 memories');
  });

  it('does not ask for more once it has three pictures', async () => {
    EventsApi.getEventMemories.mockResolvedValue(page([mem('a', ['a1']), mem('b', ['b1']), mem('c', ['c1'])], 30, 'next'));
    await render();
    expect(EventsApi.getEventMemories).toHaveBeenCalledTimes(1);
  });

  it('See all and + Add a memory call the props', async () => {
    EventsApi.getEventMemories.mockResolvedValue(page([mem('a', ['a1'])]));
    const { tree, onSeeAll, onAdd } = await render();
    await press(tree, 'See all');
    await press(tree, '+ Add a memory');
    expect(onSeeAll).toHaveBeenCalledTimes(1);
    expect(onAdd).toHaveBeenCalledTimes(1);
  });
});

describe('an event with none (US3-AS2)', () => {
  it('says there are none yet and still offers + Add a memory', async () => {
    EventsApi.getEventMemories.mockResolvedValue(page([], 0));
    const { tree } = await render();
    expect(texts(tree)).toEqual(expect.arrayContaining(['Memories from this day', 'No memories yet.', '+ Add a memory']));
    expect(pictures(tree)).toEqual([]);
  });
});

describe('a cancelled event (FR-014)', () => {
  it('keeps the memories and See all but offers no + Add a memory', async () => {
    EventsApi.getEventMemories.mockResolvedValue(page([mem('a', ['a1'])]));
    const t = texts((await render({ status: 'cancelled' })).tree);
    expect(t).toEqual(expect.arrayContaining(['1 memory', 'See all']));
    expect(t).not.toContain('+ Add a memory');
  });

  it('with none says so and offers no add', async () => {
    EventsApi.getEventMemories.mockResolvedValue(page([], 0));
    const t = texts((await render({ status: 'cancelled' })).tree);
    expect(t).toContain('No memories yet.');
    expect(t).not.toContain('+ Add a memory');
  });
});

describe('a draft event (FR-017)', () => {
  it('shows no block at all and asks the server nothing', async () => {
    const { tree } = await render({ status: 'draft' });
    expect(tree.toJSON()).toBeNull();
    expect(EventsApi.getEventMemories).not.toHaveBeenCalled();
  });
});

describe('when the memories cannot be shown (FR-009, SC-003, R19)', () => {
  it('a 404 hides everything, silently', async () => {
    EventsApi.getEventMemories.mockRejectedValue(Object.assign(new Error('nf'), { status: 404 }));
    const { tree } = await render();
    expect(tree.toJSON()).toBeNull();
  });

  it.each([
    ['a 503', Object.assign(new Error('x'), { status: 503, code: 'relationships_unavailable' })],
    ['a network failure', new Error('Network request failed')],
  ])('%s hides the block and says memories could not be loaded', async (_n, err) => {
    EventsApi.getEventMemories.mockRejectedValue(err);
    const { tree } = await render();
    expect(texts(tree)).toEqual(['Memories could not be loaded.']);
    expect(pictures(tree)).toEqual([]);
  });

  it('a failure on a later page shows no half-read count either', async () => {
    EventsApi.getEventMemories
      .mockResolvedValueOnce(page([mem('a')], 4, 'c1'))
      .mockRejectedValueOnce(Object.assign(new Error('x'), { status: 503 }));
    const t = texts((await render()).tree);
    expect(t).toEqual(['Memories could not be loaded.']);
  });
});
