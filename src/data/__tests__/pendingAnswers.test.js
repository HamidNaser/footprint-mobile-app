let mockNet = [];
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    addEventListener: (fn) => {
      mockNet.push(fn);
      return () => { mockNet = mockNet.filter((f) => f !== fn); };
    },
  },
}));
const mockRsvp = jest.fn();
jest.mock('../../api', () => ({ EventsApi: { rsvpEvent: (...a) => mockRsvp(...a) } }));

import {
  submitAnswer, pendingAnswerFor, subscribeToAnswers, resetPendingAnswers, flushAnswer,
  clearPendingAnswers, setAnswerOwner,
} from '../pendingAnswers';

const offline = () => Object.assign(new Error('offline'), { isNetworkError: true });
const tick = () => new Promise((r) => setImmediate(r));

beforeEach(() => { mockRsvp.mockReset(); mockNet = []; resetPendingAnswers(); });

describe('pending answers', () => {
  it('keeps an offline answer, latest wins, and remembers the first previous answer', async () => {
    mockRsvp.mockRejectedValue(offline());
    await submitAnswer('e1', 'maybe', 'going');
    await submitAnswer('e1', 'declined', 'maybe');
    expect(pendingAnswerFor('e1')).toMatchObject({ status: 'declined', previous: 'going' });
  });

  it('sends when the phone reconnects, then forgets it and stops listening', async () => {
    mockRsvp.mockRejectedValueOnce(offline());
    await submitAnswer('e1', 'maybe', null);
    mockRsvp.mockResolvedValueOnce({ id: 'e1', rsvp: 'maybe' });
    mockNet.forEach((f) => f({ isConnected: true, isInternetReachable: true }));
    await tick();
    expect(mockRsvp).toHaveBeenLastCalledWith('e1', 'maybe');
    expect(pendingAnswerFor('e1')).toBeNull();
    expect(mockNet).toHaveLength(0);
  });

  it('does not send while the phone reports no connection', async () => {
    mockRsvp.mockRejectedValueOnce(offline());
    await submitAnswer('e1', 'maybe', null);
    mockNet.forEach((f) => f({ isConnected: false }));
    await tick();
    expect(mockRsvp).toHaveBeenCalledTimes(1);
  });

  it('announces a refusal with the previous answer and drops the entry', async () => {
    const seen = [];
    subscribeToAnswers((c) => seen.push(c));
    mockRsvp.mockRejectedValueOnce(offline());
    await submitAnswer('e1', 'maybe', 'going');
    mockRsvp.mockRejectedValueOnce(Object.assign(new Error('x'), { status: 409 }));
    await flushAnswer('e1');
    expect(seen.map((c) => c.type)).toEqual(['offline', 'refused']);
    expect(seen[1].previous).toBe('going');
    expect(pendingAnswerFor('e1')).toBeNull();
  });

  it('sends nothing for a person who has signed out, and holds nothing after sign-out', async () => {
    setAnswerOwner('userA');
    mockRsvp.mockRejectedValueOnce(offline());
    await submitAnswer('e1', 'maybe', null);
    clearPendingAnswers(); // what sign-out does
    expect(pendingAnswerFor('e1')).toBeNull();
    expect(mockNet).toHaveLength(0);
    setAnswerOwner('userB');
    mockNet.forEach((f) => f({ isConnected: true, isInternetReachable: true }));
    await tick();
    expect(mockRsvp).toHaveBeenCalledTimes(1);
  });

  it('drops an entry whose person is not the current one when it is about to be sent', async () => {
    setAnswerOwner('userA');
    mockRsvp.mockRejectedValueOnce(offline());
    await submitAnswer('e1', 'maybe', null);
    setAnswerOwner('userB'); // sign-out path missed
    await flushAnswer('e1');
    expect(mockRsvp).toHaveBeenCalledTimes(1);
    expect(pendingAnswerFor('e1')).toBeNull();
  });

  it('keeps the entry, unsent, while nobody is signed in', async () => {
    setAnswerOwner('userA');
    mockRsvp.mockRejectedValueOnce(offline());
    await submitAnswer('e1', 'maybe', null);
    setAnswerOwner(null);
    await flushAnswer('e1');
    expect(mockRsvp).toHaveBeenCalledTimes(1);
    expect(pendingAnswerFor('e1')).not.toBeNull();
  });

  it('announces offline when nobody is the owner, so the screen shows Not sent yet', async () => {
    const seen = [];
    setAnswerOwner('userA');
    mockRsvp.mockRejectedValueOnce(offline());
    await submitAnswer('e1', 'maybe', null);
    subscribeToAnswers((c) => seen.push(c));
    setAnswerOwner(null);
    await flushAnswer('e1');
    expect(seen).toEqual([{ type: 'offline', eventId: 'e1' }]);
    expect(pendingAnswerFor('e1')).not.toBeNull();
  });

  it('does not announce an older answer as sent when a newer one is waiting', async () => {
    const seen = [];
    subscribeToAnswers((c) => seen.push(c));
    let release;
    mockRsvp.mockImplementationOnce(() => new Promise((r) => { release = r; }));
    const first = submitAnswer('e1', 'maybe', null);
    mockRsvp.mockResolvedValueOnce({ id: 'e1', rsvp: 'declined' });
    submitAnswer('e1', 'declined', null);
    release({ id: 'e1', rsvp: 'maybe' });
    await first; await tick();
    expect(seen.map((c) => c.event.rsvp)).toEqual(['declined']);
    expect(pendingAnswerFor('e1')).toBeNull();
  });
});
