// Feature 045: the plain sentences the Continue with Google button shows when sign-in does not work.
// Never the error's own text: a server or library message can be a developer message.
export const GOOGLE_NOT_AVAILABLE = 'Google sign-in is not available yet.';
export const GOOGLE_CANCELLED = 'Google sign-in was cancelled.';
export const GOOGLE_DID_NOT_WORK = 'Google sign-in did not work. Please try again.';
export const GOOGLE_OFFLINE = 'Cannot connect to the server. Please check your connection and try again.';

const NETWORK_FAILURE = /network request failed|network error|failed to fetch/i;

export function googleFailureMessage(err) {
  const text = typeof err === 'string' ? err : err?.message;
  return typeof text === 'string' && NETWORK_FAILURE.test(text) ? GOOGLE_OFFLINE : GOOGLE_DID_NOT_WORK;
}
