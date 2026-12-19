/**
 * 067 T028 -- failing tests for CommentsApi edit/delete, and getComments (contracts/api.md §Comments).
 *
 * ApiClient is mocked, as in StoryBacklogApi.test.js: what's tested is the route each call
 * builds and that a failure reaches the caller as a thrown error, never swallowed into an
 * empty result.
 *
 *   GET   journals/entries/{id}                       -> comments[] (id, author, text, createdAt, updatedAt?)
 *   PATCH journals/entries/{id}/comments/{commentId}   body {text}  -- writer only
 *   DELETE journals/entries/{id}/comments/{commentId}               -- writer or memory owner
 */

import { ApiClient } from '../ApiClient';
import { API_CONFIG } from '../../config/api.config';
import { CommentsApi } from '../CommentsApi';

jest.mock('../ApiClient', () => ({
  ApiClient: {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
  },
}));

const HUB = `${API_CONFIG.HUB_BASE_URL}/api/v1`;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('editComment', () => {
  it('PATCHes journals/entries/{id}/comments/{commentId} with {text}', async () => {
    ApiClient.patch.mockResolvedValue({
      id: 'c1',
      author: { id: 'u1', name: 'Hamid' },
      text: 'edited',
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-18T00:00:00Z',
    });

    await CommentsApi.editComment('e1', 'c1', 'edited');

    expect(ApiClient.patch).toHaveBeenCalledWith(
      `${HUB}/journals/entries/e1/comments/c1`,
      { text: 'edited' }
    );
  });

  it('returns the updated comment the Hub sends back', async () => {
    const updated = {
      id: 'c1',
      author: { id: 'u1', name: 'Hamid' },
      text: 'edited',
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-18T00:00:00Z',
    };
    ApiClient.patch.mockResolvedValue(updated);

    expect(await CommentsApi.editComment('e1', 'c1', 'edited')).toEqual(updated);
  });

  it('surfaces a 403 when someone other than the writer edits (writer only)', async () => {
    const forbidden = Object.assign(new Error('Forbidden'), { status: 403 });
    ApiClient.patch.mockRejectedValue(forbidden);

    await expect(CommentsApi.editComment('e1', 'c1', 'edited')).rejects.toBe(forbidden);
  });

  it('surfaces a 404 when the comment does not exist, rather than resolving', async () => {
    const notFound = Object.assign(new Error('Not found'), { status: 404 });
    ApiClient.patch.mockRejectedValue(notFound);

    await expect(CommentsApi.editComment('e1', 'missing', 'edited')).rejects.toBe(notFound);
  });

  it('refuses to call without an entry id, a comment id, or text', async () => {
    await expect(CommentsApi.editComment('', 'c1', 'edited')).rejects.toThrow();
    await expect(CommentsApi.editComment('e1', '', 'edited')).rejects.toThrow();
    await expect(CommentsApi.editComment('e1', 'c1', '')).rejects.toThrow();
    expect(ApiClient.patch).not.toHaveBeenCalled();
  });
});

describe('deleteComment', () => {
  it('DELETEs journals/entries/{id}/comments/{commentId}', async () => {
    ApiClient.delete.mockResolvedValue(null);

    await CommentsApi.deleteComment('e1', 'c1');

    expect(ApiClient.delete).toHaveBeenCalledWith(`${HUB}/journals/entries/e1/comments/c1`);
  });

  it('surfaces a 403 when neither the writer nor the memory owner deletes', async () => {
    const forbidden = Object.assign(new Error('Forbidden'), { status: 403 });
    ApiClient.delete.mockRejectedValue(forbidden);

    await expect(CommentsApi.deleteComment('e1', 'c1')).rejects.toBe(forbidden);
  });

  it('surfaces a 404 when the comment does not exist, rather than resolving', async () => {
    const notFound = Object.assign(new Error('Not found'), { status: 404 });
    ApiClient.delete.mockRejectedValue(notFound);

    await expect(CommentsApi.deleteComment('e1', 'missing')).rejects.toBe(notFound);
  });

  it('refuses to call without an entry id or a comment id', async () => {
    await expect(CommentsApi.deleteComment('', 'c1')).rejects.toThrow();
    await expect(CommentsApi.deleteComment('e1', '')).rejects.toThrow();
    expect(ApiClient.delete).not.toHaveBeenCalled();
  });
});

describe('getComments', () => {
  it('fetches the entry and returns its comments', async () => {
    const comments = [
      { id: 'c1', author: { id: 'u1', name: 'Hamid' }, text: 'Nice!', createdAt: '2026-12-01T00:00:00Z' },
      {
        id: 'c2',
        author: { id: 'u2', name: 'Omar' },
        text: 'Great trip',
        createdAt: '2026-12-02T00:00:00Z',
        updatedAt: '2026-12-03T00:00:00Z',
      },
    ];
    ApiClient.get.mockResolvedValue({ id: 'e1', comments });

    const result = await CommentsApi.getComments('e1');

    expect(ApiClient.get).toHaveBeenCalledWith(`${HUB}/journals/entries/e1`);
    expect(result).toEqual(comments);
  });

  it('returns an empty array when the entry has no comments', async () => {
    ApiClient.get.mockResolvedValue({ id: 'e1' });
    expect(await CommentsApi.getComments('e1')).toEqual([]);
  });

  it('surfaces a failure fetching the entry, never an empty list standing in for it', async () => {
    const failure = Object.assign(new Error('Request failed with status 500'), { status: 500 });
    ApiClient.get.mockRejectedValue(failure);

    await expect(CommentsApi.getComments('e1')).rejects.toBe(failure);
  });
});
