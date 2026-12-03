/**
 * 030 T027 follow-up -- the server's `location.reported` comes back onto the phone's own
 * city / region / country / countryCode when an entry is pulled.
 * A location without `reported` invents nothing: kept when the position is unchanged, cleared when it moved.
 */
jest.mock('../NetworkMonitor', () => ({ NetworkMonitor: {}, NetworkState: {} }));
jest.mock('../SyncQueue', () => ({ SyncQueue: {}, SyncOperationType: {}, OperationStatus: {} }));
jest.mock('../../api/JournalApi', () => ({ JournalApi: {} }));
jest.mock('../../api/MediaApi', () => ({ MediaApi: {} }));
jest.mock('../../api/ApiClient', () => ({ ApiError: class ApiError extends Error {} }));
jest.mock('../../repositories', () => ({
  JournalRepository: { getByServerId: jest.fn(), applyServerUpdate: jest.fn(), createFromServer: jest.fn() },
}));
jest.mock('../../services/JournalService', () => ({ JournalService: {} }));
jest.mock('../../services/SettingsService', () => ({
  SettingsService: { getDefaultJournalId: jest.fn().mockResolvedValue('j1') },
  StorageMode: {},
}));
jest.mock('../../services/DatabaseService', () => ({ DatabaseService: {} }));
jest.mock('../../config/api.config', () => ({ API_CONFIG: {} }));

const { SyncEngine } = require('../SyncEngine');
const { JournalRepository } = require('../../repositories');

const reported = { city: 'Lisboa', region: 'Lisboa', country: 'Portugal', countryCode: 'PT' };
const entry = (location) => ({
  id: 'S1',
  updatedAt: '2026-10-02T10:00:00.000Z',
  contentBlocks: [],
  visibility: 'private',
  location,
});
const localEntry = (location) => ({
  localId: 'L1',
  serverId: 'S1',
  syncStatus: 'synced',
  updatedAt: '2026-10-01T10:00:00.000Z',
  syncedAt: '2026-10-01T10:00:00.000Z',
  contentBlocks: [],
  location,
});
const localPlace = { lat: 38.7, lng: -9.1, name: 'Home', city: 'Old', region: 'R', country: 'C', countryCode: 'XX' };

beforeEach(() => jest.clearAllMocks());

describe('pull maps location.reported', () => {
  it('a new entry takes reported exactly as received', async () => {
    JournalRepository.getByServerId.mockResolvedValue(null);
    await SyncEngine._processServerEntry(entry({ lat: 38.7, lng: -9.1, name: 'Home', reported }));
    const created = JournalRepository.createFromServer.mock.calls[0][0];
    expect(created.location).toEqual({ lat: 38.7, lng: -9.1, name: 'Home', ...reported });
    expect(created.location.reported).toBeUndefined();
  });

  it('an update takes reported over the local values', async () => {
    JournalRepository.getByServerId.mockResolvedValue(localEntry(localPlace));
    await SyncEngine._processServerEntry(entry({ lat: 38.7, lng: -9.1, name: 'Home', reported }));
    expect(JournalRepository.applyServerUpdate.mock.calls[0][1].location).toEqual({
      lat: 38.7, lng: -9.1, name: 'Home', ...reported,
    });
  });

  it('no reported and the same position: keeps the local four fields', async () => {
    JournalRepository.getByServerId.mockResolvedValue(localEntry(localPlace));
    await SyncEngine._processServerEntry(entry({ lat: 38.7, lng: -9.1, name: 'Home' }));
    expect(JournalRepository.applyServerUpdate.mock.calls[0][1].location).toEqual(localPlace);
  });

  it('no reported and a different position: clears the four fields, invents nothing', async () => {
    JournalRepository.getByServerId.mockResolvedValue(localEntry(localPlace));
    await SyncEngine._processServerEntry(entry({ lat: 40.0, lng: -8.0, name: 'Elsewhere' }));
    expect(JournalRepository.applyServerUpdate.mock.calls[0][1].location).toEqual({
      lat: 40.0, lng: -8.0, name: 'Elsewhere',
    });
  });

  it('an entry with no location is left alone', async () => {
    JournalRepository.getByServerId.mockResolvedValue(null);
    await SyncEngine._processServerEntry(entry(undefined));
    expect(JournalRepository.createFromServer.mock.calls[0][0].location).toBeUndefined();
  });
});
