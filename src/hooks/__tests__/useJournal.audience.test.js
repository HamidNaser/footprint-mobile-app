/**
 * 058 T008: the hook between CaptureScreen and JournalService hands the sheet's choice through
 * untouched -- a group's people included -- so a memory saved for chosen people reaches
 * `JournalService.createEntry` as exactly those people, and an update with no audience reaches
 * `updateEntry` with none (FR-002, FR-006, FR-011).
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('../../services/JournalService', () => ({
  JournalService: {
    createEntry: jest.fn(async (data) => ({ localId: 'entry-1', date: '2026-12-16', ...data })),
    updateEntry: jest.fn(async (localId, updates) => ({ localId, ...updates })),
    getEntries: jest.fn(async () => []),
    on: jest.fn(() => () => {}),
    off: jest.fn(),
  },
  EntryVisibility: { PRIVATE: 'private' },
  ContentBlockType: {},
  MediaType: {},
}));

const { JournalService } = require('../../services/JournalService');
const { useJournal } = require('../useJournal');

const renderJournal = async () => {
  const hook = {};
  const Probe = () => {
    Object.assign(hook, useJournal('journal-1', { autoFetch: false }));
    return null;
  };
  await act(async () => {
    TestRenderer.create(<Probe />);
  });
  return hook;
};

describe('useJournal passes the audience through (058 T008)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('hands chosen people to createEntry exactly as given', async () => {
    const hook = await renderJournal();
    await act(async () => {
      await hook.createEntry({
        contentBlocks: [],
        visibility: 'custom',
        sharedWith: ['user-ana', 'user-ben', 'user-cy'],
      });
    });

    const sent = JournalService.createEntry.mock.calls[0][0];
    expect(sent.journalId).toBe('journal-1');
    expect(sent.visibility).toBe('custom');
    expect(sent.sharedWith).toEqual(['user-ana', 'user-ben', 'user-cy']);
  });

  it('adds no audience to an update that sends none', async () => {
    const hook = await renderJournal();
    await act(async () => {
      await hook.updateEntry('entry-7', { contentBlocks: [] });
    });

    const updates = JournalService.updateEntry.mock.calls[0][1];
    expect(updates).not.toHaveProperty('visibility');
    expect(updates).not.toHaveProperty('sharedWith');
  });
});
