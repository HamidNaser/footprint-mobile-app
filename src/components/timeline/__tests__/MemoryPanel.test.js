/**
 * 033 T013: `MemoryPanel` -- fetches one memory by id with `JournalApi.getEntry` + `adaptEntry`
 * (FR-020, the same sharing check as everywhere else), and shows its date at its stored
 * precision, place, full text and playable voice notes (FR-018), with "Open in Journal" on the
 * viewer's own memories only (FR-021).
 *
 * `JournalApi` is mocked wholesale, the same way `YearList.test.js` mocks `LifelineApi` --
 * importing the real module reaches `ApiClient.js` -> `@react-native-async-storage`, which
 * cannot load under jest. `adaptEntry` itself (`SocialService.js`) is deliberately left real:
 * this suite hands `getEntry` a raw, server-shaped payload and lets the real adapter produce the
 * shape the panel renders, so a drift between the two is a failing test here rather than a
 * silent one.
 *
 * `isOwnMemory` is mocked the same way `JournalScreen.calendar.test.js` already mocks
 * `JournalEntryCard` for exactly this reason: importing the real `JournalEntryCard.js` pulls in
 * `MemoryRouteMap` / `react-native-maps` and several other heavy siblings this suite has no need
 * of. The mock reimplements the same truthy-id-match rule the real export documents, so the
 * "own vs not own" cases below still exercise real logic, not a stub that always answers one way.
 *
 * `AudioPlayer` is mocked to a prop-recording probe, the same shape `DerivativeImage` gets in
 * `YearList.test.js` -- this suite asserts the voice note's `uri` reached the player, not that
 * `expo-audio` (already globally stubbed in `jest.setup.js`) actually plays anything.
 */
jest.mock('../../../api/JournalApi', () => ({
  JournalApi: { getEntry: jest.fn() },
}));

jest.mock('../../journal/JournalEntryCard', () => ({
  __esModule: true,
  isOwnMemory: (entry, currentUserId) =>
    !!currentUserId && (entry?.userId === currentUserId || entry?.authorId === currentUserId),
}));

jest.mock('../../media/AudioPlayer', () => {
  const R = require('react');
  return {
    __esModule: true,
    AudioPlayer: (props) => R.createElement('AudioPlayer', props),
  };
});

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text, TouchableOpacity } from 'react-native';
import MemoryPanel from '../MemoryPanel';
import { JournalApi } from '../../../api/JournalApi';
import {
  TIMELINE_OPEN_IN_JOURNAL_TEXT,
  TIMELINE_MEMORY_UNAVAILABLE_TEXT,
  TIMELINE_MEMORY_LOAD_ERROR_TEXT,
  TIMELINE_RETRY_BUTTON_TEXT,
} from '../timelineWording';

function texts(tree) {
  return tree.root.findAllByType(Text).map((node) => {
    const children = Array.isArray(node.props.children)
      ? node.props.children.flat(3)
      : [node.props.children];
    return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
  });
}

function audioProbes(tree) {
  return tree.root.findAllByType('AudioPlayer');
}

/** Find a pressable (host `TouchableOpacity`) whose onPress fires with the given args. */
function pressableContaining(tree, matcher) {
  const matches = tree.root.findAll((node) => {
    if (node.type !== TouchableOpacity) return false;
    if (typeof node.props?.onPress !== 'function') return false;
    return node.findAllByType(Text).some((t) => {
      const children = Array.isArray(t.props.children) ? t.props.children.flat(3) : [t.props.children];
      return matcher.test(children.filter((c) => typeof c === 'string' || typeof c === 'number').join(''));
    });
  });
  return matches[0];
}

async function mount(props) {
  let tree;
  await act(async () => {
    tree = create(<MemoryPanel {...props} />);
  });
  // Let the mocked `getEntry` promise (and the state updates chained off it) settle.
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  return tree;
}

const rawEntry = (overrides) => ({
  id: 'entry-1',
  journalId: 'journal-1',
  userId: 'user-author',
  date: '2019-01-03',
  datePrecision: 'day',
  createdAt: '2019-01-03T10:00:00.000Z',
  visibility: 'family',
  location: { lat: 31.9, lng: 35.9, name: 'Zarqa' },
  contentBlocks: [
    { id: 'b1', type: 'text', content: 'She was waiting for a bus that never came.' },
    {
      id: 'b2',
      type: 'audio',
      duration: 108000,
      waveform: [1, 2, 3],
      media: [{ id: 'm1', url: 'https://example.test/clip.m4a' }],
    },
  ],
  commentsCount: 0,
  ...overrides,
});

describe('MemoryPanel', () => {
  beforeEach(() => {
    JournalApi.getEntry.mockReset();
  });

  it('loads and shows the date at its stored precision, the place, the full text and a playable voice note (FR-018)', async () => {
    JournalApi.getEntry.mockResolvedValue(rawEntry());

    const tree = await mount({ entryId: 'entry-1' });

    expect(JournalApi.getEntry).toHaveBeenCalledWith('entry-1');
    const allTexts = texts(tree);
    expect(allTexts.some((t) => t.includes('Zarqa'))).toBe(true);
    expect(allTexts.some((t) => t.includes('3 Jan 2019'))).toBe(true);
    expect(allTexts.some((t) => t.includes('She was waiting for a bus that never came.'))).toBe(true);

    const players = audioProbes(tree);
    expect(players).toHaveLength(1);
    expect(players[0].props.uri).toBe('https://example.test/clip.m4a');
    expect(players[0].props.waveformData).toEqual([1, 2, 3]);
  });

  it('shows a month-precision date in its own form, not the day form', async () => {
    JournalApi.getEntry.mockResolvedValue(rawEntry({ date: '2019-06-01', datePrecision: 'month' }));

    const tree = await mount({ entryId: 'entry-1' });

    expect(texts(tree).some((t) => t.includes('June 2019'))).toBe(true);
  });

  it('shows "Open in Journal" only when the memory is the viewer\'s own (FR-021)', async () => {
    JournalApi.getEntry.mockResolvedValue(rawEntry({ userId: 'user-author' }));

    const ownTree = await mount({ entryId: 'entry-1', currentUserId: 'user-author' });
    expect(texts(ownTree)).toContain(TIMELINE_OPEN_IN_JOURNAL_TEXT);

    const notOwnTree = await mount({ entryId: 'entry-1', currentUserId: 'someone-else' });
    expect(texts(notOwnTree)).not.toContain(TIMELINE_OPEN_IN_JOURNAL_TEXT);

    const noViewerTree = await mount({ entryId: 'entry-1' });
    expect(texts(noViewerTree)).not.toContain(TIMELINE_OPEN_IN_JOURNAL_TEXT);
  });

  it('calls onOpenInJournal with the entry id when "Open in Journal" is pressed', async () => {
    JournalApi.getEntry.mockResolvedValue(rawEntry({ userId: 'user-author' }));
    const onOpenInJournal = jest.fn();

    const tree = await mount({
      entryId: 'entry-1',
      currentUserId: 'user-author',
      onOpenInJournal,
    });

    const button = pressableContaining(tree, /Open in Journal/);
    expect(button).toBeTruthy();
    await act(async () => {
      button.props.onPress();
    });
    expect(onOpenInJournal).toHaveBeenCalledWith('entry-1');
  });

  it('a 404 shows "This memory isn\'t available any more", with no way back (FR-020)', async () => {
    JournalApi.getEntry.mockRejectedValue(Object.assign(new Error('not found'), { status: 404 }));

    const tree = await mount({ entryId: 'entry-1' });

    expect(texts(tree)).toContain(TIMELINE_MEMORY_UNAVAILABLE_TEXT);
    expect(texts(tree)).not.toContain(TIMELINE_RETRY_BUTTON_TEXT);
  });

  it('any other failure shows "Couldn\'t load this memory" with Try again, and retrying refetches', async () => {
    JournalApi.getEntry.mockRejectedValueOnce(Object.assign(new Error('network down'), { status: 0 }));

    const tree = await mount({ entryId: 'entry-1' });

    expect(texts(tree)).toContain(TIMELINE_MEMORY_LOAD_ERROR_TEXT);
    expect(texts(tree)).not.toContain(TIMELINE_MEMORY_UNAVAILABLE_TEXT);

    JournalApi.getEntry.mockResolvedValueOnce(rawEntry());
    const retryBtn = pressableContaining(tree, /Try again/);
    expect(retryBtn).toBeTruthy();

    await act(async () => {
      retryBtn.props.onPress();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(JournalApi.getEntry).toHaveBeenCalledTimes(2);
    expect(texts(tree).some((t) => t.includes('Zarqa'))).toBe(true);
  });
});
