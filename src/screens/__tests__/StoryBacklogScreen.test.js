/**
 * StoryBacklogScreen (046 T013) -- "Memories still to write": by place, Skip and Put back,
 * nothing-imported / nothing-left / error states. FR-002, FR-003, FR-004, FR-016.
 */
jest.setTimeout(30000);

jest.mock('../../api/StoryBacklogApi', () => ({
  __esModule: true,
  getStoryBacklog: jest.fn(),
  skipStory: jest.fn(),
  unskipStory: jest.fn(),
}));
jest.mock('../../services/openMemoryToWrite', () => ({
  __esModule: true,
  openMemoryToWrite: jest.fn(),
  default: jest.fn(),
}));
jest.mock('../../components/media/DerivativeImage', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { __esModule: true, default: (props) => ReactLib.createElement(View, { testID: 'thumb', ...props }) };
});
jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});
jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text } = require('react-native');
  return { Ionicons: ({ name }) => ReactLib.createElement(Text, null, name ?? '') };
});
jest.mock('@react-navigation/native', () => {
  const ReactLib = require('react');
  return { useFocusEffect: (effect) => ReactLib.useEffect(effect, [effect]) };
});

import React from 'react';
import { act, create } from 'react-test-renderer';
import { getStoryBacklog, skipStory, unskipStory } from '../../api/StoryBacklogApi';
import { openMemoryToWrite } from '../../services/openMemoryToWrite';
import { storyBacklogSession } from '../../services/storyBacklogSession';
import StoryBacklogScreen from '../StoryBacklogScreen';

const mem = (entryId, placeName, date, photoCount, datePrecision = 'day') => ({
  entryId, journalId: 'j1', placeName, date, datePrecision, photoCount, thumbnailUrl: `https://cdn/${entryId}`,
});

const backlog = (overrides = {}) => ({
  count: 3,
  skippedCount: 1,
  latestImportId: 'imp1',
  next: null,
  places: [
    { placeId: 'p1', placeName: 'Toronto', memories: [mem('a', 'Toronto', '2019-06-14', 22), mem('b', 'Toronto', '2019-06-15', 1)] },
    { placeId: null, placeName: null, memories: [mem('c', null, '2018-05-12', 4, 'month')] },
  ],
  skipped: [mem('s', 'Montreal', '2021-07-03', 17)],
  ...overrides,
});

const texts = (tree) =>
  tree.root.findAllByType('Text').map((n) =>
    [].concat(n.props.children).flat(3).filter((c) => typeof c === 'string' || typeof c === 'number').join(''));
const shows = (tree, re) => texts(tree).some((t) => re.test(t));
const pressable = (tree, re) => {
  const hit = tree.root.findAll((n) => typeof n.props?.onPress === 'function' && (
    re.test(String(n.props.accessibilityLabel ?? '')) || n.findAllByType('Text').some((t) => re.test(
      [].concat(t.props.children).flat(3).filter((c) => typeof c === 'string').join('')))));
  if (!hit.length) throw new Error(`No pressable ${re}: ${JSON.stringify(texts(tree))}`);
  return hit[0];
};
const press = async (tree, re) => { await act(async () => { await pressable(tree, re).props.onPress(); }); };

const navigation = { goBack: jest.fn(), navigate: jest.fn() };
async function mount() {
  let tree;
  await act(async () => { tree = create(<StoryBacklogScreen navigation={navigation} />); });
  await act(async () => {});
  return tree;
}

beforeEach(() => {
  jest.clearAllMocks();
  storyBacklogSession.reset();
  getStoryBacklog.mockResolvedValue(backlog());
  skipStory.mockResolvedValue(undefined);
  unskipStory.mockResolvedValue(undefined);
});

describe('StoryBacklogScreen', () => {
  it('groups by place with Unknown place, showing date and photo count, and the counts', async () => {
    const tree = await mount();
    expect(shows(tree, /^Toronto \(2\)$/)).toBe(true);
    expect(shows(tree, /^Unknown place \(1\)$/)).toBe(true);
    expect(shows(tree, /14 June 2019/)).toBe(true);
    expect(shows(tree, /22 photos/)).toBe(true);
    expect(shows(tree, /^1 photo$/)).toBe(true);
    expect(tree.root.findAllByProps({ testID: 'thumb' }).length).toBeGreaterThanOrEqual(3);
  });

  it('respects date precision', async () => {
    const tree = await mount();
    expect(shows(tree, /^May 2018$/)).toBe(true);
  });

  it('lists skipped memories under Skipped', async () => {
    const tree = await mount();
    expect(shows(tree, /^Skipped \(1\)$/)).toBe(true);
    expect(shows(tree, /3 July 2021/)).toBe(true);
  });

  it('starts the writing session with the list it loaded', async () => {
    const spy = jest.spyOn(storyBacklogSession, 'start');
    await mount();
    expect(spy).toHaveBeenCalledWith(expect.objectContaining({ count: 3 }));
    spy.mockRestore();
  });

  it('Skip calls the server, then re-reads the list', async () => {
    const tree = await mount();
    getStoryBacklog.mockResolvedValue(backlog({
      count: 2, skippedCount: 2,
      places: [{ placeId: 'p1', placeName: 'Toronto', memories: [mem('b', 'Toronto', '2019-06-15', 1)] }],
      skipped: [mem('s', 'Montreal', '2021-07-03', 17), mem('a', 'Toronto', '2019-06-14', 22)],
    }));
    await press(tree, /Skip 14 June 2019/);
    expect(skipStory).toHaveBeenCalledWith('a');
    expect(getStoryBacklog).toHaveBeenCalledTimes(2);
    expect(shows(tree, /^Toronto \(1\)$/)).toBe(true);
    expect(shows(tree, /^Skipped \(2\)$/)).toBe(true);
  });

  it('Put back calls the server and re-reads', async () => {
    const tree = await mount();
    await press(tree, /Put back 3 July 2021/);
    expect(unskipStory).toHaveBeenCalledWith('s');
    expect(getStoryBacklog).toHaveBeenCalledTimes(2);
  });

  it('shows a failed Skip as a failure and keeps the list', async () => {
    const tree = await mount();
    skipStory.mockRejectedValue(new Error('offline'));
    await press(tree, /Skip 14 June 2019/);
    expect(shows(tree, /couldn.t skip/i)).toBe(true);
    expect(shows(tree, /^Toronto \(2\)$/)).toBe(true);
    expect(getStoryBacklog).toHaveBeenCalledTimes(1);
  });

  it('opens a tapped memory for writing', async () => {
    const entry = { localId: 'L1' };
    openMemoryToWrite.mockResolvedValue(entry);
    const tree = await mount();
    await press(tree, /Write 14 June 2019/);
    expect(openMemoryToWrite).toHaveBeenCalledWith('a');
    expect(navigation.navigate).toHaveBeenCalledWith('Capture', expect.objectContaining({
      writeMode: true, entryLocalId: 'L1', serverEntryId: 'a',
    }));
  });

  it('says so when a memory cannot be opened', async () => {
    openMemoryToWrite.mockRejectedValue(new Error('x'));
    const tree = await mount();
    await press(tree, /Write 14 June 2019/);
    expect(shows(tree, /couldn.t open/i)).toBe(true);
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('says nothing was imported when there is no import', async () => {
    getStoryBacklog.mockResolvedValue(backlog({ count: 0, skippedCount: 0, latestImportId: null, places: [], skipped: [] }));
    const tree = await mount();
    expect(shows(tree, /haven.t imported/i)).toBe(true);
    expect(shows(tree, /nothing left/i)).toBe(false);
  });

  it('says nothing is left when something was imported and all is written', async () => {
    getStoryBacklog.mockResolvedValue(backlog({ count: 0, skippedCount: 0, places: [], skipped: [] }));
    const tree = await mount();
    expect(shows(tree, /nothing left to write/i)).toBe(true);
  });

  it('on a load failure says so with Try again and never "nothing left"', async () => {
    getStoryBacklog.mockRejectedValueOnce(new Error('down'));
    const tree = await mount();
    expect(shows(tree, /couldn.t load your list/i)).toBe(true);
    expect(shows(tree, /nothing left/i)).toBe(false);
    await press(tree, /Try again/);
    expect(getStoryBacklog).toHaveBeenCalledTimes(2);
    expect(shows(tree, /^Toronto \(2\)$/)).toBe(true);
  });

  it('keeps showing the list when a re-read after Skip fails', async () => {
    const tree = await mount();
    getStoryBacklog.mockRejectedValueOnce(new Error('down'));
    await press(tree, /Skip 14 June 2019/);
    expect(skipStory).toHaveBeenCalled();
    expect(shows(tree, /couldn.t refresh/i)).toBe(true);
    expect(shows(tree, /^Toronto \(1\)$/)).toBe(true);
    expect(shows(tree, /^Skipped \(2\)$/)).toBe(true);
  });
});
