/**
 * The fields the profile editor is allowed to send.
 *
 * The editor is opened with the whole user object — `openEditModal('general', user)` — and
 * whatever it hands back was being PATCHed wholesale: `_etag`, `id`, `email`, and the
 * nested `education`, `employment` and `addresses` arrays along with it. The server accepts
 * a small set of scalars, so at best the extra fields were ignored and at worst the body
 * failed to bind and the save came back 400.
 *
 * Listing them explicitly means the request says what it means. A field added to the editor
 * has to be added here too, which is the right amount of friction: the alternative is a
 * form that silently posts whatever happens to be in scope.
 */
export const EDITABLE_PROFILE_FIELDS = [
  'firstName',
  'lastName',
  'nameArabic',
  'phoneNumber',
  'bio',
  'birthPlace',
  'familyOriginPlace',
  // 041 T015 (FR-014): the general edit form gained a Birth Date field so "Add your birth year"
  // (Same age's own offer to a reader with none saved) has somewhere real to land -- listed here
  // per this file's own rule, "a field added to the editor has to be added here too".
  'birthDate',
];

/**
 * 037 T041: the two optional origin places. Each is `{ placeKey, text }`; `null` clears it, and
 * an omitted field is left alone (contracts/profile-origin-fields.md), so these are sent only
 * when they differ from what the profile already holds.
 */
const PLACE_FIELDS = ['birthPlace', 'familyOriginPlace'];

const asPlace = (place) => (place && typeof place.text === 'string' && place.text.trim()
  ? { placeKey: place.placeKey ?? null, text: place.text.trim() }
  : null);

const samePlace = (a, b) => (a === null || b === null ? a === b : a.placeKey === b.placeKey && a.text === b.text);

/**
 * Keep only the editable fields, and only those actually present.
 *
 * Absent is not the same as blank. Sending `undefined` for a field the person never touched
 * would ask the server to consider changing it; omitting it says nothing about it at all.
 * An empty string is kept, because clearing a field is a real edit.
 */
export function pickEditableProfileFields(data, original) {
  if (!data || typeof data !== 'object') return {};

  const picked = {};
  for (const field of EDITABLE_PROFILE_FIELDS) {
    if (PLACE_FIELDS.includes(field)) {
      if (data[field] === undefined) continue;
      const next = asPlace(data[field]);
      if (!samePlace(next, asPlace(original?.[field]))) picked[field] = next;
    } else if (data[field] !== undefined && data[field] !== null) {
      picked[field] = data[field];
    }
  }
  return picked;
}
