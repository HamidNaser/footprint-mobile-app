// 065: a family link exactly as the Users API sends it in `GET users/me/family?status=Accepted`
// (FamilyLinkResponse). `relationship` and `status` are NUMBERS -- the response has no string-enum
// converter -- and only `proposedRelationship` is the enum's name (ruling E-1). Every person is invented.
// FamilyRelationship: Parent 0, Child 1, Sibling 2, Spouse 3, ... HalfSibling 15, Other 16 (append only).

export const REL = { Parent: 0, Child: 1, Sibling: 2, Spouse: 3, Cousin: 10, HalfSibling: 15, Other: 16 };

/** One accepted link on the wire. `relationship` is a number; `extra` overrides any field. */
export function wireFamilyLink(id, userId, relationship, extra = {}) {
  return {
    id,
    visibleId: `FL-${id}`,
    relatedUser: { id: userId, visibleId: `FP-${userId}`, firstName: 'First', lastName: userId, avatarUrl: `${userId}.png` },
    relationship,
    customLabel: null,
    status: 1,
    notes: null,
    createdAt: '2026-12-01T10:00:00Z',
    confirmedAt: '2026-12-02T10:00:00Z',
    proposedRelationship: null,
    proposedCustomLabel: null,
    ...extra,
  };
}
