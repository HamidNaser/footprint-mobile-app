import { googleFailureMessage, GOOGLE_DID_NOT_WORK, GOOGLE_OFFLINE } from '../googleSignInMessages';

describe('googleFailureMessage', () => {
  it.each(['Network request failed', 'Network Error', 'Failed to fetch'])('maps "%s" to the offline sentence', (m) => {
    expect(googleFailureMessage(new Error(m))).toBe(GOOGLE_OFFLINE);
  });
  it('maps anything else to the plain did-not-work sentence, never the error text', () => {
    expect(googleFailureMessage(new Error('Invalid Google token'))).toBe(GOOGLE_DID_NOT_WORK);
    expect(googleFailureMessage(undefined)).toBe(GOOGLE_DID_NOT_WORK);
    expect(googleFailureMessage({})).toBe(GOOGLE_DID_NOT_WORK);
  });
});
