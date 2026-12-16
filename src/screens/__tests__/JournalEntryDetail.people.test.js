/** 058 T009 (FR-009): the detail screens say how many people instead of "Custom". */
jest.mock('expo-video', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    VideoView: (props) => React.createElement(View, props, props.children),
    useVideoPlayer: jest.fn(() => ({ play: jest.fn(), pause: jest.fn(), release: jest.fn() })),
  };
});
jest.mock('../../services/mediaStatusPoller', () => {
  const poller = { watch: jest.fn(), unwatch: jest.fn() };
  return { mediaStatusPoller: poller, default: poller };
});
jest.mock('../../components/media/AudioPlayer', () => ({ AudioPlayer: () => null }));

import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { JournalEntryDetail } from '../JournalEntryDetail';
import { JournalEntryDetail as JournalEntryDetailWeb } from '../JournalEntryDetail.web';
import { ShareState } from '../../database/schema';

global.IS_REACT_ACT_ENVIRONMENT = true;

const entryWith = (o = {}) => ({
  localId: 'l1', id: 'l1', userId: 'u1', visibility: 'custom', syncStatus: 'synced',
  createdAt: Date.now(), date: '2026-11-08', contentBlocks: [{ type: 'text', content: 'hi' }], ...o,
});

const textsOf = async (Screen, entry) => {
  let tree;
  await act(async () => {
    tree = renderer.create(<Screen entry={entry} user={{ id: 'u1', name: 'Sam' }} onBack={() => {}} />);
  });
  const out = tree.root.findAllByType(Text).map((t) =>
    Array.isArray(t.props.children) ? t.props.children.join('') : t.props.children);
  act(() => tree.unmount());
  return out;
};

describe.each([['native', JournalEntryDetail], ['web', JournalEntryDetailWeb]])('%s', (_n, Screen) => {
  it('shows "1 person"', async () => {
    const t = await textsOf(Screen, entryWith({ sharedWith: ['a'] }));
    expect(t).toContain('1 person');
    expect(t).not.toContain('Custom');
  });
  it('shows "N people"', async () => {
    expect(await textsOf(Screen, entryWith({ sharedWith: ['a', 'b', 'c'] }))).toContain('3 people');
  });
  it('shows nothing, not "Custom", when the list is unknown', async () => {
    const t = await textsOf(Screen, entryWith({ sharedWith: null }));
    expect(t).not.toContain('Custom');
  });
  it('"Not shared yet" still wins', async () => {
    const t = await textsOf(Screen, entryWith({ sharedWith: ['a'], shareState: ShareState.WAITING }));
    expect(t).toContain('Not shared yet');
    expect(t).not.toContain('1 person');
  });
});
