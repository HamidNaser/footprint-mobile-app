/**
 * 066: what to say when a share failed before anything was shared. The cause decides the words:
 * no status means the request never got an answer (offline); 404 means the person is no longer
 * in the family; anything else (503...) means the family could not be checked. Never "needs a
 * connection" for a server answer.
 */
export function shareFailureWords(error, name) {
  const status = error?.status;
  if (status === 404) return `${name} is not in your family any more. Nothing was shared.`;
  if (status) return 'Could not check your family right now. Nothing was changed. Try again.';
  return 'Sharing needs a connection. Nothing was changed. Try again when you are online.';
}
