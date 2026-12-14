/**
 * memoryAnswerParams (053 T011) -- turns one Hub memory-request question (contracts/api.md's
 * `GET memory-requests?type=received` item shape, as read by `MemoryQuestionsService.js`) into
 * the `PlaceMemory` route params Answer opens with: the place it was asked about, the asker
 * locked into the audience, and the request id carried through unchanged so the Hub can mark it
 * answered (contracts/api.md, `POST .../entries`'s `answersRequestId`).
 *
 * No `location` is ever sent with a question -- only `placeId`/`placeName` reach the phone
 * (contracts/api.md) -- so the opened screen has no coordinates for this place either. That is
 * fine: when the saved entry's body has no `location.placeId`, the Hub resolves the place from
 * the request itself (same contract), so nothing here needs to invent one.
 */
export function memoryAnswerParams(item) {
  return {
    place: { id: item?.placeId, name: item?.placeName },
    lockedPerson: { userId: item?.requestedBy?.id, name: item?.requestedBy?.name },
    answersRequestId: item?.id,
  };
}

export default memoryAnswerParams;
