/**
 * True when an error means "no connection", so a screen can say it will try again instead of
 * reporting a refusal. ApiClient flags its own network failures; a raw fetch throws a TypeError
 * with a fixed message. The TypeError is matched by that message, never by type alone, so a code
 * bug is not reported as being offline.
 */
const NETWORK_TYPE_ERROR = /network request failed|failed to fetch|network error|load failed/i;

export function isOffline(err) {
  if (!err) return false;
  if (err.isNetworkError || err.code === 'OFFLINE' || err.code === 'NETWORK_ERROR') return true;
  return err instanceof TypeError && NETWORK_TYPE_ERROR.test(String(err.message || ''));
}

export default isOffline;
