/**
 * Whole-branch review fix (Critical 1) -- `entryId` as the card actually hands it to
 * `EngagementSection`, mounting `JournalEntryCard` itself rather than `EngagementSection`
 * directly.
 *
 * Every existing comment-fetching test (`EngagementSection.test.js`,
 * `EngagementSection.readOnly.test.js`) mounts `EngagementSection` and passes `entryId` straight
 * in as a prop, so none of them could ever catch the card choosing the wrong field to read it
 * from. `JournalEntryCard.js` used to pass `entryId={entry.id}`, but no production entry shape
 * carries a bare `.id`:
 *
 *   - `DatabaseService._mapEntryRow` / `JournalRepository._mapEntryRow` (the viewer's own
 *     memories) produce `localId` + `serverId`, never `.id`.
 *   - `SocialService.adaptEntry` (somebody else's memories) produces `localId: entry.id,
 *     serverId: entry.id` from whatever the caller passed in -- also never a plain `.id` on the
 *     object the card receives.
 *
 * So `entryId` was always `undefined` on every real screen, `EngagementSection`'s
 * comment-fetching path (`!!entryId && !isOffline`) never turned on, and the pencil/trash/Reply/
 * comment-fetch work this feature built (US4, FR-013, FR-014, SC-004) never ran outside a test
 * that happened to hand `entryId` in directly.
 *
 * This file builds entries the same way `JournalEntryCard.map.test.js` does -- through the real
 * `DatabaseService._mapEntryRow` and `SocialService.adaptEntry` -- so the shape is the one the
 * fix actually has to survive, not a hand-written stand-in that could agree with a wrong
 * implementation by coincidence.
 */

jest.setTimeout(30000);

jest.mock('../../../api/MediaApi', () => ({ MediaApi: { retry: jest.fn() } }));
jest.mock('../../../services/mediaStatusPoller', () => {
  const poller = { watch: jest.fn(), unwatch: jest.fn() };
  return { mediaStatusPoller: poller, default: poller };
});
jest.mock('../../media/AudioPlayer', () => ({ AudioPlayer: () => null }));

// `DatabaseService` is reached only for its row mapping, which touches no connection -- as
// `JournalEntryCard.map.test.js` stubs it for the same reason.
jest.mock('../../../database', () => ({
  getDatabase: jest.fn(),
  initializeDatabase: jest.fn(),
  getDatabaseStats: jest.fn(),
  clearDatabase: jest.fn(),
}));

jest.mock('../../../api/CommentsApi', () => ({
  __esModule: true,
  CommentsApi: {
    getComments: jest.fn(),
    editComment: jest.fn(),
    deleteComment: jest.fn(),
  },
}));

import React from 'react';
import { TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { JournalEntryCard } from '../JournalEntryCard';
import DatabaseService from '../../../services/DatabaseService';
import { adaptEntry } from '../../../services/SocialService';
import { CommentsApi } from '../../../api/CommentsApi';

global.IS_REACT_ACT_ENVIRONMENT = true;

const user = { id: 'u1', name: 'Sam' };

const trees = [];

const render = async (entry, props = {}) => {
  let tree;
  await act(async () => {
    tree = renderer.create(
      <JournalEntryCard entry={entry} user={user} currentUserId="u1" {...props} />,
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
  jest.clearAllMocks();
});

/**
 * Comments are collapsed until the counts row is tapped (`EngagementSection.handleToggle`).
 * That row has no `testID` of its own, but it is the only `TouchableOpacity` the card renders
 * with no `testID` at all -- the pencil, the share line and the reshare controls all carry one.
 * One comment already counted (`commentsCount: 1`) is what makes the row worth tapping at all:
 * `EngagementSection` renders the row regardless, but giving it something to show is what a
 * person opening this card for real would see before tapping.
 */
const countsRow = (tree) => tree.root.findAll(
  (node) => node.type === TouchableOpacity
    && typeof node.props?.onPress === 'function'
    && node.props?.testID === undefined,
)[0];

const expand = async (tree) => {
  await act(async () => {
    countsRow(tree).props.onPress();
  });
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
};

describe('the card hands EngagementSection the id the server recognizes, not a field no entry has (Critical 1)', () => {
  it('fetches comments by serverId for the viewer’s own memory, mapped through DatabaseService', async () => {
    CommentsApi.getComments.mockResolvedValue([]);

    const entry = DatabaseService._mapEntryRow({
      local_id: 'local-1',
      server_id: 'server-99',
      journal_id: 'journal-1',
      user_id: 'u1',
      date: '2026-11-01',
      visibility: 'family',
      sync_status: 'synced',
      comments_count: 1,
      reactions_liked_by: '[]',
      content_blocks: JSON.stringify([{ type: 'text', content: 'walked to the station' }]),
    });

    // The shape this fix depends on: `localId` + `serverId`, and -- the whole point -- no bare
    // `.id` at all. A fixture that happened to carry one could pass against the old, broken code.
    expect(entry.id).toBeUndefined();
    expect(entry.serverId).toBe('server-99');

    const tree = await render(entry);
    await expand(tree);

    expect(CommentsApi.getComments).toHaveBeenCalledWith('server-99');
  });

  it('fetches comments by the adapted id for somebody else’s memory, mapped through SocialService.adaptEntry', async () => {
    CommentsApi.getComments.mockResolvedValue([]);

    const entry = adaptEntry({
      id: 'server-77',
      userId: 'u2',
      journalId: 'journal-1',
      date: '2026-11-02',
      visibility: 'family',
      commentsCount: 1,
      contentBlocks: [{ type: 'text', content: 'at the market' }],
    });

    expect(entry.id).toBeUndefined();
    expect(entry.serverId).toBe('server-77');

    const tree = await render(entry, { currentUserId: 'u1' });
    await expand(tree);

    expect(CommentsApi.getComments).toHaveBeenCalledWith('server-77');
  });

  it('still fetches when a test fixture carries only a bare `.id` and no `serverId` -- the fallback', async () => {
    CommentsApi.getComments.mockResolvedValue([]);

    const entry = {
      localId: 'local-2',
      id: 'fixture-id',
      userId: 'u1',
      visibility: 'family',
      syncStatus: 'synced',
      createdAt: Date.now(),
      commentsCount: 1,
      contentBlocks: [{ type: 'text', content: 'a fixture with only .id' }],
    };

    const tree = await render(entry);
    await expand(tree);

    expect(CommentsApi.getComments).toHaveBeenCalledWith('fixture-id');
  });
});
