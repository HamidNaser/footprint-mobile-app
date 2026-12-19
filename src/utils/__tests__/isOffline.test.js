import { isOffline } from '../isOffline';

describe('isOffline', () => {
  it('recognises the ApiClient network flags', () => {
    expect(isOffline(Object.assign(new Error('x'), { isNetworkError: true }))).toBe(true);
    expect(isOffline({ code: 'OFFLINE' })).toBe(true);
    expect(isOffline({ code: 'NETWORK_ERROR' })).toBe(true);
  });
  it('recognises the raw-fetch network TypeError by its message', () => {
    expect(isOffline(new TypeError('Network request failed'))).toBe(true);
  });
  it('does not call a code bug offline', () => {
    expect(isOffline(new TypeError("Cannot read properties of undefined (reading 'x')"))).toBe(false);
    expect(isOffline(Object.assign(new Error('x'), { status: 409 }))).toBe(false);
    expect(isOffline(null)).toBe(false);
  });
});
