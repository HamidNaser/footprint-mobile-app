/**
 * The journal reads the phone's own copy, which the automatic check refreshes only every five
 * minutes. An import that made entries asks for them as soon as it ends.
 */
jest.mock('../../utils/runPhotoImport', () => ({ runPhotoImport: jest.fn() }));
jest.mock('../../sync/SyncEngine', () => ({ SyncEngine: { sync: jest.fn(async () => {}) } }));
jest.mock('../../services/DatabaseService', () => ({
  __esModule: true,
  default: {
    saveImportContinue: jest.fn(async () => {}), readImportContinue: jest.fn(async () => null),
    dropImportContinued: jest.fn(async () => {}), clearImportContinue: jest.fn(async () => {}),
  },
}));
jest.mock('../AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));

import React from 'react';
import { act, create } from 'react-test-renderer';
import { runPhotoImport } from '../../utils/runPhotoImport';
import { SyncEngine } from '../../sync/SyncEngine';
import { ImportRunProvider, useImportRun } from '../ImportRunContext';

let seen;
function Consumer() {
  seen = useImportRun();
  return null;
}

async function runEndingWith(entriesCreated) {
  runPhotoImport.mockResolvedValue({ entriesCreated, incomplete: false });
  await act(async () => { create(<ImportRunProvider><Consumer /></ImportRunProvider>); });
  await act(async () => { seen.start({ assetIds: ['a'], journalId: 'j1' }); });
}

beforeEach(() => jest.clearAllMocks());

it('fetches the new entries when the import made some', async () => {
  await runEndingWith(3);

  expect(SyncEngine.sync).toHaveBeenCalledTimes(1);
});

it('does not fetch when the import made none', async () => {
  await runEndingWith(0);

  expect(SyncEngine.sync).not.toHaveBeenCalled();
});
