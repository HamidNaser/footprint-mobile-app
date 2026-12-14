// 052: decides, from the result of reading GET /api/v1/people/settings, what an Import button
// does next: show the "Find the people in your photos?" page, carry on, or stop because the
// choice could not be read.
export const ASK = 'ask';
export const GO = 'go';
export const CANNOT_CHECK = 'cannot check';

/**
 * @param {{enabled?: boolean, available?: boolean, answered?: boolean}|null|undefined} settings
 * @param {boolean} [readFailed] true when the read itself failed
 */
export function decideFindPeople(settings, readFailed = false) {
  if (readFailed || !settings) return CANNOT_CHECK;
  if (!settings.available) return GO;
  // An older server sends no `answered` field: never ask what it cannot record.
  if (settings.answered !== false) return GO;
  return ASK;
}
