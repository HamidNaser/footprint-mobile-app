/**
 * MemoryQuestionsService (053 T011 fix, US2 5) -- the three new asker-side calls, against a
 * mocked `fetch` (the same `RequestsService.test.js` pattern: this service deliberately never
 * touches `ApiClient`/`NetInfo`, see the module's own header comment).
 */
import {
  getSentMemoryQuestions,
  getAnsweredMemoryQuestions,
  markMemoryQuestionSeen,
} from '../MemoryQuestionsService';

const reply = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: () => (body === undefined ? Promise.reject(new Error('no body')) : Promise.resolve(body)),
});

beforeEach(() => { global.fetch = jest.fn(); });

describe('getSentMemoryQuestions', () => {
  it('GETs memory-requests?type=sent with the token and returns the list', async () => {
    global.fetch.mockResolvedValue(reply(200, { requests: [{ id: 'r1', status: 'pending' }] }));
    const list = await getSentMemoryQuestions('tok');
    const [url, opts] = global.fetch.mock.calls[0];
    expect(url).toContain('/memory-requests');
    expect(url).toContain('type=sent');
    expect(opts.headers.Authorization).toBe('Bearer tok');
    expect(list).toEqual([{ id: 'r1', status: 'pending' }]);
  });

  it('a non-list answer is an empty list', async () => {
    global.fetch.mockResolvedValue(reply(200, {}));
    expect(await getSentMemoryQuestions('t')).toEqual([]);
  });

  it('rejects with status and code on failure', async () => {
    global.fetch.mockResolvedValue(reply(503, { code: 'connections_unavailable' }));
    await expect(getSentMemoryQuestions('t')).rejects.toMatchObject({ status: 503, code: 'connections_unavailable' });
  });
});

describe('getAnsweredMemoryQuestions', () => {
  it('GETs memory-requests?type=answered with the token and returns the list', async () => {
    global.fetch.mockResolvedValue(reply(200, { requests: [{ id: 'r2', status: 'fulfilled' }] }));
    const list = await getAnsweredMemoryQuestions('tok');
    const [url] = global.fetch.mock.calls[0];
    expect(url).toContain('type=answered');
    expect(list).toEqual([{ id: 'r2', status: 'fulfilled' }]);
  });

  it('a non-list answer is an empty list', async () => {
    global.fetch.mockResolvedValue(reply(200, {}));
    expect(await getAnsweredMemoryQuestions('t')).toEqual([]);
  });

  it('rejects with status and code on failure', async () => {
    global.fetch.mockResolvedValue(reply(500, {}));
    await expect(getAnsweredMemoryQuestions('t')).rejects.toMatchObject({ status: 500 });
  });
});

describe('markMemoryQuestionSeen', () => {
  it('POSTs memory-requests/{id}/seen with the token', async () => {
    global.fetch.mockResolvedValue(reply(204));
    const result = await markMemoryQuestionSeen('r 1', 'tok');
    const [url, opts] = global.fetch.mock.calls[0];
    expect(url).toContain('/memory-requests/r%201/seen');
    expect(opts.method).toBe('POST');
    expect(opts.headers.Authorization).toBe('Bearer tok');
    expect(result).toBeNull();
  });

  it('rejects with status on failure', async () => {
    global.fetch.mockResolvedValue(reply(404, {}));
    await expect(markMemoryQuestionSeen('r1', 't')).rejects.toMatchObject({ status: 404 });
  });
});
