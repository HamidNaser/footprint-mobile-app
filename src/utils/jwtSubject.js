/**
 * The `sub` claim (the user id) of a FootPrint access token (feature 042, question 042-Q1).
 * Only reads the payload -- it never verifies a signature, and nothing may trust it for that.
 */
function decodeBase64Url(part) {
  const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  if (typeof global.atob === 'function') return global.atob(padded);
  return Buffer.from(padded, 'base64').toString('binary');
}

/** The `sub` claim (the user id) of an access token, or null when it cannot be read. */
export function subjectOf(accessToken) {
  try {
    if (typeof accessToken !== 'string') return null;
    const payload = accessToken.split('.')[1];
    if (!payload) return null;
    const sub = JSON.parse(decodeBase64Url(payload))?.sub;
    return typeof sub === 'string' && sub ? sub : null;
  } catch {
    return null;
  }
}
