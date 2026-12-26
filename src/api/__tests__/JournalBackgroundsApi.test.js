/**
 * JournalBackgroundsApi (073 T010, FR-008, US2, research R5) -- the two list routes the web
 * itself reads for a person's own uploaded and made-journal backgrounds, reached from the phone
 * with its own bearer token through `ApiClient` (same convention as `PhotoShareApi.js`:
 * `ApiClient` is mocked, what is tested is the URL each call reaches and the shape handed back).
 *
 * Both routes are `Footprint.Hub.Api.Controllers.V1.JournalBackgroundsController` /
 * `JournalDesignsController`, `[Authorize(AuthenticationSchemes = HubUserAuth.Scheme)]` -- the
 * same scheme `SettingsApi.getAppearance()` (T007) already calls successfully from this app, so
 * the phone's token reaching these too is not a new assumption.
 *
 * RED: `JournalBackgroundsApi.js` does not exist yet.
 */

import { ApiClient } from '../ApiClient';
import { API_CONFIG } from '../../config/api.config';
import { listUploadedBackgrounds, listKeptJournalDesigns } from '../JournalBackgroundsApi';

jest.mock('../ApiClient', () => ({
  ApiClient: {
    get: jest.fn(),
  },
}));

const HUB = `${API_CONFIG.HUB_BASE_URL}/api/v1`;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('listUploadedBackgrounds', () => {
  it('GETs /journal-backgrounds and hands back the backgrounds array', async () => {
    ApiClient.get.mockResolvedValue({
      backgrounds: [{ id: 'bg-1', name: 'My photo', category: 'classic', url: 'https://cdn/bg-1.jpg' }],
    });

    const result = await listUploadedBackgrounds();

    expect(ApiClient.get).toHaveBeenCalledWith(`${HUB}/journal-backgrounds`);
    expect(result).toEqual([{ id: 'bg-1', name: 'My photo', category: 'classic', url: 'https://cdn/bg-1.jpg' }]);
  });

  it('hands back an empty list rather than throwing when the body carries none', async () => {
    ApiClient.get.mockResolvedValue({});
    expect(await listUploadedBackgrounds()).toEqual([]);
  });

  it('propagates a rejection (offline, 401, 500) rather than swallowing it', async () => {
    ApiClient.get.mockRejectedValue(new Error('Network request failed'));
    await expect(listUploadedBackgrounds()).rejects.toThrow('Network request failed');
  });
});

describe('listKeptJournalDesigns', () => {
  it('GETs /journal-designs and hands back the items array', async () => {
    ApiClient.get.mockResolvedValue({
      items: [{ id: 'made-1', name: 'My made journal', isMade: true, backgroundStatus: 'ready', backgroundUrl: 'https://cdn/made-1.jpg' }],
    });

    const result = await listKeptJournalDesigns();

    expect(ApiClient.get).toHaveBeenCalledWith(`${HUB}/journal-designs`);
    expect(result).toEqual([
      { id: 'made-1', name: 'My made journal', isMade: true, backgroundStatus: 'ready', backgroundUrl: 'https://cdn/made-1.jpg' },
    ]);
  });

  it('hands back an empty list rather than throwing when the body carries none', async () => {
    ApiClient.get.mockResolvedValue(null);
    expect(await listKeptJournalDesigns()).toEqual([]);
  });

  it('propagates a rejection rather than swallowing it', async () => {
    ApiClient.get.mockRejectedValue(new Error('No internet connection'));
    await expect(listKeptJournalDesigns()).rejects.toThrow('No internet connection');
  });
});
