// 084 T002: the per-screen save -- same route as the Places save, partial body as given.
import { ApiClient } from '../ApiClient';
import { API_CONFIG } from '../../config/api.config';
import { SettingsApi } from '../SettingsApi';

jest.mock('../ApiClient', () => ({
  ApiClient: { get: jest.fn(), put: jest.fn() },
}));

const HUB = `${API_CONFIG.HUB_BASE_URL}/api/v1`;

beforeEach(() => jest.clearAllMocks());

describe('updateScreenStyle', () => {
  it('PUTs the partial body to /settings/appearance/screen-styles and returns the answer', async () => {
    ApiClient.put.mockResolvedValue({ homeStyle: 'new' });
    await expect(SettingsApi.updateScreenStyle({ home: 'new' })).resolves.toEqual({ homeStyle: 'new' });
    expect(ApiClient.put).toHaveBeenCalledWith(`${HUB}/settings/appearance/screen-styles`, { home: 'new' });
  });
  it('sends a null to clear a choice, untouched', async () => {
    ApiClient.put.mockResolvedValue({});
    await SettingsApi.updateScreenStyle({ events: null });
    expect(ApiClient.put).toHaveBeenCalledWith(expect.any(String), { events: null });
  });
});

describe('updateScreenStyles (Places)', () => {
  it('still sends { places }', async () => {
    ApiClient.put.mockResolvedValue({});
    await SettingsApi.updateScreenStyles('tree');
    expect(ApiClient.put).toHaveBeenCalledWith(`${HUB}/settings/appearance/screen-styles`, { places: 'tree' });
  });
});
