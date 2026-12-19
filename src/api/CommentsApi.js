/**
 * Comments API
 * 
 * API client for entry comment operations.
 */

import { ApiClient } from './ApiClient';
import {
  API_CONFIG,
  JOURNAL_ENDPOINTS,
  buildUrl,
} from '../config/api.config';

/**
 * Comments API class
 */
class CommentsApiClass {
  constructor() {
    this.baseUrl = API_CONFIG.HUB_BASE_URL;
  }

  /**
   * Add a comment to a journal entry
   * @param {string} entryId - Entry ID to comment on
   * @param {string} text - Comment text
   * @returns {Promise<{id: string, author: object, text: string, createdAt: string}>}
   */
  async addComment(entryId, text) {
    const url = buildUrl(this.baseUrl, JOURNAL_ENDPOINTS.ADD_COMMENT, { id: entryId });
    const response = await ApiClient.post(url, { text });
    return response;
  }

  /**
   * Get comments for an entry
   * Comments are embedded in the entry response, but this method
   * can be used to refresh comments independently.
   * @param {string} entryId - Entry ID
   * @returns {Promise<Array>} Array of comments
   */
  async getComments(entryId) {
    // Comments are returned with the entry, fetch the entry
    const url = buildUrl(this.baseUrl, JOURNAL_ENDPOINTS.GET_ENTRY, { id: entryId });
    const entry = await ApiClient.get(url);
    return entry.comments || [];
  }

  /**
   * Edit a comment on a journal entry. Writer only -- the Hub enforces this
   * and surfaces a 403 when the caller is not the comment's writer.
   * @param {string} entryId - Entry the comment belongs to
   * @param {string} commentId - Comment to edit
   * @param {string} text - New comment text
   * @returns {Promise<{id: string, author: object, text: string, createdAt: string, updatedAt?: string}>}
   */
  async editComment(entryId, commentId, text) {
    if (!entryId) throw new Error('Editing a comment needs the entry id');
    if (!commentId) throw new Error('Editing a comment needs the comment id');
    if (!text) throw new Error('Editing a comment needs the new text');

    const url = buildUrl(this.baseUrl, JOURNAL_ENDPOINTS.EDIT_COMMENT, {
      id: entryId,
      commentId,
    });
    const response = await ApiClient.patch(url, { text });
    return response;
  }

  /**
   * Delete a comment from a journal entry. Writer or memory owner -- the Hub
   * enforces this and surfaces a 403 when the caller is neither.
   * @param {string} entryId - Entry the comment belongs to
   * @param {string} commentId - Comment to delete
   * @returns {Promise<void>}
   */
  async deleteComment(entryId, commentId) {
    if (!entryId) throw new Error('Deleting a comment needs the entry id');
    if (!commentId) throw new Error('Deleting a comment needs the comment id');

    const url = buildUrl(this.baseUrl, JOURNAL_ENDPOINTS.DELETE_COMMENT, {
      id: entryId,
      commentId,
    });
    await ApiClient.delete(url);
  }
}

export const CommentsApi = new CommentsApiClass();
export default CommentsApi;
