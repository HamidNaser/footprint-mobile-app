/**
 * SettingsApi's journal-look calls (073) -- the read `GET /settings/appearance` (T007) and the
 * save `PUT /settings/appearance/look` (T013). Same convention as
 * `JournalBackgroundsApi.test.js`: `ApiClient` is mocked, and what is checked is the URL each
 * call reaches and the body it sends.
 *
 * The save route is the NEW five-field one, deliberately not the old `PUT /settings/appearance`,
 * which writes journalType and backgroundId alone and leaves font, size and colour untouched.
 * Sending the look to the old route would silently never save the font (research R2, and the
 * web's own `saveThemeQuietly`/`saveLookQuietly` split for the same reason).
 */

import { ApiClient } from '../ApiClient';
import { API_CONFIG } from '../../config/api.config';
import { SettingsApi } from '../SettingsApi';

jest.mock('../ApiClient', () => ({
  ApiClient: { get: jest.fn(), put: jest.fn() },
}));

const HUB = `${API_CONFIG.HUB_BASE_URL}/api/v1`;

const LOOK = Object.freeze({
  journalType: 'classic',
  backgroundId: 'classic-2',
  font: 'handwriting',
  textSize: 'large',
  textColour: '#1a365d',
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('getAppearance', () => {
  it('GETs /settings/appearance and hands the five fields back as they came', async () => {
    ApiClient.get.mockResolvedValue({ ...LOOK });

    await expect(SettingsApi.getAppearance()).resolves.toEqual(LOOK);
    expect(ApiClient.get).toHaveBeenCalledWith(`${HUB}/settings/appearance`);
  });
});

describe('updateLook', () => {
  it('PUTs the five fields to /settings/appearance/look, not the old two-field route', async () => {
    ApiClient.put.mockResolvedValue({ ...LOOK });

    await expect(SettingsApi.updateLook({ ...LOOK })).resolves.toEqual(LOOK);

    expect(ApiClient.put).toHaveBeenCalledTimes(1);
    expect(ApiClient.put).toHaveBeenCalledWith(`${HUB}/settings/appearance/look`, LOOK);
  });

  it('sends an absent colour as an explicit null -- "automatic", which the route accepts', async () => {
    ApiClient.put.mockResolvedValue({ ...LOOK, textColour: null });

    await SettingsApi.updateLook({ ...LOOK, textColour: undefined });

    expect(ApiClient.put).toHaveBeenCalledWith(
      `${HUB}/settings/appearance/look`,
      { ...LOOK, textColour: null },
    );
  });

  it('sends every field even when the caller left one out, since the route replaces all five', async () => {
    ApiClient.put.mockResolvedValue({});

    await SettingsApi.updateLook({ journalType: 'events', backgroundId: 'events-1' });

    expect(ApiClient.put).toHaveBeenCalledWith(`${HUB}/settings/appearance/look`, {
      journalType: 'events',
      backgroundId: 'events-1',
      font: null,
      textSize: null,
      textColour: null,
    });
  });

  it('passes a refusal straight back to the caller -- a save is never silently swallowed', async () => {
    const refused = Object.assign(new Error('font is required and must be one of: default, serif, monospace, handwriting, elegant.'), {
      status: 400,
      data: { reason: 'invalid_value' },
    });
    ApiClient.put.mockRejectedValue(refused);

    await expect(SettingsApi.updateLook({ ...LOOK, font: 'comic' })).rejects.toBe(refused);
  });
});
