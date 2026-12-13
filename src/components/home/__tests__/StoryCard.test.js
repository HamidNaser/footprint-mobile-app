/**
 * 046 T014 -- the Home card for imported memories that still need words (FR-002, FR-005;
 * SC-001; US2 scenarios 1, 2 and 6).
 */

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (k) => (store.has(k) ? store.get(k) : null)),
      setItem: jest.fn(async (k, v) => { store.set(k, v); }),
      removeItem: jest.fn(async (k) => { store.delete(k); }),
      __store: store,
    },
  };
});

jest.mock('../../../api/StoryBacklogApi', () => ({ getStoryBacklog: jest.fn() }));
jest.mock('../../../services/openMemoryToWrite', () => ({ openMemoryToWrite: jest.fn() }));
jest.mock('../../../services/storyBacklogSession', () => ({
  storyBacklogSession: { start: jest.fn() },
  writeParams: jest.fn((entry, memory) => ({ mode: 'edit', entryLocalId: entry.localId, memory })),
}));

jest.mock('@react-navigation/native', () => {
  const ReactForMock = require('react');
  return {
    useFocusEffect: (effect) => {
      ReactForMock.useEffect(() => effect(), [effect]);
    },
  };
});

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';

import StoryCard, { STORY_CARD_LATER_KEY, STORY_CARD_NEVER_KEY } from '../StoryCard';
import { getStoryBacklog } from '../../../api/StoryBacklogApi';
import { openMemoryToWrite } from '../../../services/openMemoryToWrite';
import { storyBacklogSession } from '../../../services/storyBacklogSession';

global.IS_REACT_ACT_ENVIRONMENT = true;

const NEXT = {
  entryId: 'e1', journalId: 'j1', placeName: 'Toronto', date: '2019-06-14',
  datePrecision: 'day', photoCount: 3, thumbnailUrl: null,
};
const backlog = (o = {}) => ({
  count: 6, skippedCount: 0, latestImportId: 'imp-1', next: NEXT, places: [], skipped: [], ...o,
});

const textOf = (tree) => JSON.stringify(tree.toJSON());
const byLabel = (tree, label) =>
  tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];

async function mount(navigation = { navigate: jest.fn() }) {
  let tree;
  await act(async () => { tree = renderer.create(<StoryCard navigation={navigation} />); });
  await act(async () => {});
  return { tree, navigation };
}

beforeEach(() => {
  jest.clearAllMocks();
  AsyncStorage.__store.clear();
  getStoryBacklog.mockResolvedValue(backlog());
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('StoryCard', () => {
  test('shows the count, the next memory\'s place and date, and the four actions', async () => {
    const { tree } = await mount();
    const text = textOf(tree);
    expect(text).toContain('6 memories have no story yet');
    expect(text).toContain('Toronto');
    expect(text).toContain('14 June 2019');
    for (const label of ['Write it', 'See all', 'Later', 'Don\'t show again']) {
      expect(byLabel(tree, label)).toBeTruthy();
    }
    expect(storyBacklogSession.start).toHaveBeenCalled();
  });

  test('says "1 memory has no story yet" for one, and "Unknown place" for a null place', async () => {
    getStoryBacklog.mockResolvedValue(backlog({ count: 1, next: { ...NEXT, placeName: null } }));
    const { tree } = await mount();
    expect(textOf(tree)).toContain('1 memory has no story yet');
    expect(textOf(tree)).toContain('Unknown place');
  });

  test('a month-precision date reads as a month', async () => {
    getStoryBacklog.mockResolvedValue(backlog({ next: { ...NEXT, date: '2019-06-01', datePrecision: 'month' } }));
    const { tree } = await mount();
    expect(textOf(tree)).toContain('June 2019');
    expect(textOf(tree)).not.toContain('14 June 2019');
  });

  test('no card when nothing is left, while loading, or when the load fails', async () => {
    getStoryBacklog.mockResolvedValue(backlog({ count: 0, next: null }));
    expect(textOf((await mount()).tree)).toBe('null');

    let resolve;
    getStoryBacklog.mockReturnValue(new Promise((r) => { resolve = r; }));
    let tree;
    await act(async () => { tree = renderer.create(<StoryCard navigation={{ navigate: jest.fn() }} />); });
    expect(textOf(tree)).toBe('null');
    await act(async () => { resolve(backlog()); });
    expect(textOf(tree)).toContain('have no story yet');

    getStoryBacklog.mockRejectedValue(new Error('offline'));
    const failed = await mount();
    expect(textOf(failed.tree)).toBe('null');
  });

  test('Write it opens the next memory in write mode (one tap from Home)', async () => {
    openMemoryToWrite.mockResolvedValue({ localId: 'L1' });
    const { tree, navigation } = await mount();
    await act(async () => { await byLabel(tree, 'Write it').props.onPress(); });
    expect(openMemoryToWrite).toHaveBeenCalledWith('e1');
    expect(navigation.navigate).toHaveBeenCalledWith('Capture', { mode: 'edit', entryLocalId: 'L1', memory: NEXT });
  });

  test('Write it that cannot open says so and keeps the card', async () => {
    openMemoryToWrite.mockRejectedValue(new Error('gone'));
    const { tree, navigation } = await mount();
    await act(async () => { await byLabel(tree, 'Write it').props.onPress(); });
    expect(navigation.navigate).not.toHaveBeenCalled();
    expect(textOf(tree)).toContain('Couldn’t open that memory');
    expect(textOf(tree)).toContain('have no story yet');
  });

  test('See all opens the list', async () => {
    const { tree, navigation } = await mount();
    act(() => { byLabel(tree, 'See all').props.onPress(); });
    expect(navigation.navigate).toHaveBeenCalledWith('StoryBacklog');
  });

  test('Later hides the card, remembers the import, and holds until the import changes', async () => {
    const { tree } = await mount();
    await act(async () => { await byLabel(tree, 'Later').props.onPress(); });
    expect(textOf(tree)).toBe('null');
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(STORY_CARD_LATER_KEY, 'imp-1');
    expect(STORY_CARD_LATER_KEY.startsWith('@footprint/')).toBe(true);

    // The same import: still away.
    expect(textOf((await mount()).tree)).toBe('null');

    // A new import: back.
    getStoryBacklog.mockResolvedValue(backlog({ latestImportId: 'imp-2' }));
    expect(textOf((await mount()).tree)).toContain('have no story yet');
  });

  test('Don\'t show again hides the card for good, whatever the import', async () => {
    const { tree } = await mount();
    await act(async () => { await byLabel(tree, 'Don\'t show again').props.onPress(); });
    expect(textOf(tree)).toBe('null');
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(STORY_CARD_NEVER_KEY, 'true');
    expect(STORY_CARD_NEVER_KEY.startsWith('@footprint/')).toBe(true);

    getStoryBacklog.mockResolvedValue(backlog({ latestImportId: 'imp-9' }));
    expect(textOf((await mount()).tree)).toBe('null');
  });
});
