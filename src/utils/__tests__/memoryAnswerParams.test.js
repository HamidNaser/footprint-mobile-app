/**
 * 053 T011 -- memoryAnswerParams: a received Hub memory-request question (contracts/api.md)
 * becomes the `PlaceMemory` route params Answer opens with.
 */
import { memoryAnswerParams } from '../memoryAnswerParams';

describe('memoryAnswerParams', () => {
  it('locks the asker in and carries the request id through unchanged', () => {
    const item = {
      id: 'q1',
      placeId: 'place-9',
      placeName: 'Amman',
      message: 'Tell me more',
      status: 'pending',
      requestedBy: { id: 'u9', name: 'Karim', avatar: null },
    };
    expect(memoryAnswerParams(item)).toEqual({
      place: { id: 'place-9', name: 'Amman' },
      lockedPerson: { userId: 'u9', name: 'Karim' },
      answersRequestId: 'q1',
    });
  });

  it('never throws on a missing requestedBy', () => {
    expect(memoryAnswerParams({ id: 'q2', placeName: 'Beirut' })).toEqual({
      place: { id: undefined, name: 'Beirut' },
      lockedPerson: { userId: undefined, name: undefined },
      answersRequestId: 'q2',
    });
  });
});
