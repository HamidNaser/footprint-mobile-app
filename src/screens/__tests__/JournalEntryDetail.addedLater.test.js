/**
 * 046 T022 (FR-013): the detail view marks text and voice written more than 2 days after the
 * memory's day -- on both platforms -- and leaves earlier pieces of the SAME memory unmarked.
 */
jest.mock('expo-video', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    VideoView: (props) => ReactLib.createElement(View, props, props.children),
    useVideoPlayer: jest.fn(() => ({ play: jest.fn(), pause: jest.fn(), release: jest.fn() })),
  };
});
jest.mock('../../services/mediaStatusPoller', () => {
  const poller = { watch: jest.fn(), unwatch: jest.fn() };
  return { mediaStatusPoller: poller, default: poller };
});
jest.mock('../../components/media/AudioPlayer', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  const Player = ({ uri }) => ReactLib.createElement(View, { testID: 'audio-player-probe', 'data-uri': uri });
  return { __esModule: true, AudioPlayer: Player, default: Player };
});

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { JournalEntryDetail } from '../JournalEntryDetail';
import { JournalEntryDetail as JournalEntryDetailWeb } from '../JournalEntryDetail.web';

global.IS_REACT_ACT_ENVIRONMENT = true;

const entryWith = (contentBlocks) => ({
  localId: 'l1', id: 'l1', userId: 'u1', visibility: 'private', syncStatus: 'synced',
  createdAt: Date.now(), date: '2026-11-10', datePrecision: 'day', contentBlocks,
});

/** Every string the tree renders, in reading order -- pins where the mark sits (below the words). */
const reading = (tree) => {
  const out = [];
  const walk = (n) => {
    if (n == null) return;
    if (typeof n === 'string') { out.push(n); return; }
    (n.children || []).forEach(walk);
  };
  walk(tree.toJSON());
  return out.join('|');
};
const trees = [];
afterEach(() => { while (trees.length) { const t = trees.pop(); act(() => t.unmount()); } });

describe.each([['native', JournalEntryDetail], ['web', JournalEntryDetailWeb]])('%s', (_n, Screen) => {
  const render = async (entry) => {
    let tree;
    await act(async () => {
      tree = renderer.create(<Screen entry={entry} user={{ id: 'u1', name: 'Sam' }} onBack={() => {}} />);
    });
    trees.push(tree);
    return tree;
  };
  const marks = (tree) => tree.root.findAll((n) => n.props?.testID === 'added-later-mark' && typeof n.type === 'string');

  it('marks only the later piece when one memory holds an unmarked and a marked text', async () => {
    const tree = await render(entryWith([
      { type: 'text', content: 'On the day', writtenOn: '2026-11-10', addedLater: false },
      { type: 'text', content: 'Much later', writtenOn: '2026-12-20', addedLater: true },
    ]));
    expect(marks(tree)).toHaveLength(1);
    const r = reading(tree);
    expect(r.indexOf('Added later')).toBeGreaterThan(r.indexOf('Much later'));
  });

  it('marks a voice clip written later, judged by its day when it is not yet synced', async () => {
    const tree = await render(entryWith([
      { type: 'text', content: 'On the day', writtenOn: '2026-11-12' },
      { type: 'audio', media: [{ localId: 'a', localPath: 'file:///a.m4a' }], writtenOn: '2026-11-13' },
    ]));
    expect(marks(tree)).toHaveLength(1);
  });

  it('shows no mark on a memory with nothing later', async () => {
    const tree = await render(entryWith([{ type: 'text', content: 'Hello' }]));
    expect(marks(tree)).toHaveLength(0);
  });
});
