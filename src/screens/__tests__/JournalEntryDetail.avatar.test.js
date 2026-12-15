/**
 * 055 T013, User Story 3 item 5 — a signed-in person with no photo sees their initials,
 * never a stranger's face.
 *
 * `JournalEntryDetail` and its web twin both drew the user info row with a plain `Image`,
 * falling back to `https://via.placeholder.com/48` — a stranger-shaped placeholder — whenever
 * `user.avatarUrl` was missing. Both now use `components/Avatar`, which draws initials from the
 * person's name instead. Run against both platform files, as `JournalEntryDetail.share.test.js`
 * does, so a twin left behind cannot keep the old placeholder on one platform only.
 */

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
import { Image } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { JournalEntryDetail } from '../JournalEntryDetail';
// By explicit path, as the share test does: metro picks this one for the web build and jest
// would never resolve it on its own, so both are exercised directly.
import { JournalEntryDetail as JournalEntryDetailWeb } from '../JournalEntryDetail.web';
import Avatar from '../../components/Avatar';

global.IS_REACT_ACT_ENVIRONMENT = true;

// `Avatar` is a plain `memo(...)` component. React gives a simple memo component's fiber the
// inner render function as its type, so `findAllByType` needs the inner function.
const AvatarType = Avatar.type ?? Avatar;

const entryWith = (overrides = {}) => ({
  localId: 'local-1',
  id: 'local-1',
  userId: 'u1',
  visibility: 'family',
  syncStatus: 'pending',
  createdAt: Date.now(),
  date: '2026-11-08',
  contentBlocks: [{ type: 'text', content: 'walked to the station' }],
  ...overrides,
});

const trees = [];

/** Set per variant by the `describe.each` below, so every case runs against both screens. */
let Screen = JournalEntryDetail;

const render = async (user) => {
  let tree;
  await act(async () => {
    tree = renderer.create(
      <Screen entry={entryWith()} user={user} onBack={() => {}} />,
    );
  });
  trees.push(tree);
  return tree;
};

afterEach(() => {
  while (trees.length) {
    const tree = trees.pop();
    try {
      act(() => tree.unmount());
    } catch {
      /* already gone */
    }
  }
});

describe.each([
  ['JournalEntryDetail', JournalEntryDetail],
  ['JournalEntryDetail.web', JournalEntryDetailWeb],
])('the signed-in person\'s own avatar on %s (055 T013)', (_name, Component) => {
  beforeEach(() => {
    Screen = Component;
  });

  it('draws Avatar with no photo rather than the old placeholder image', async () => {
    const tree = await render({ id: 'u1', name: 'Sam' });

    const avatar = tree.root.findByType(AvatarType);
    expect(avatar.props.name).toBe('Sam');
    expect(avatar.props.src).toBeFalsy();

    // The stranger-shaped placeholder this task removes must never appear.
    const uris = tree.root.findAllByType(Image).map((img) => img.props.source?.uri).filter(Boolean);
    expect(uris.some((uri) => uri.includes('via.placeholder.com'))).toBe(false);
  });

  it('hands the real photo to Avatar when the person has one', async () => {
    const tree = await render({ id: 'u1', name: 'Sam', avatarUrl: 'https://cdn/sam.jpg' });

    const avatar = tree.root.findByType(AvatarType);
    expect(avatar.props.src).toBe('https://cdn/sam.jpg');
  });
});
