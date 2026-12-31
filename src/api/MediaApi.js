/**
 * Media API
 * 
 * Handles media uploads using S3 presigned URLs.
 * Supports photos, videos, and audio recordings.
 */

import * as FileSystem from 'expo-file-system/legacy';
import { ApiClient, ApiError, SESSION_CHANGED_CODE } from './ApiClient';
import { subjectOf } from '../utils/jwtSubject';
import {
  API_CONFIG,
  MEDIA_ENDPOINTS,
  buildUrl,
} from '../config/api.config';
import { NetworkMonitor } from '../sync/NetworkMonitor';
import { wholeSeconds } from '../utils/wholeSeconds';
import { hold as holdBusy } from '../services/busyRegistry';

/**
 * Media types supported by the API
 */
export const MediaType = {
  PHOTO: 'photo',
  VIDEO: 'video',
  AUDIO: 'audio',
  THUMBNAIL: 'thumbnail',
};

/**
 * MIME type mappings
 */
const MIME_TYPES = {
  // Images
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  heic: 'image/heic',
  
  // Videos
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  avi: 'video/x-msvideo',
  webm: 'video/webm',
  
  // Audio
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
};

/**
 * Get MIME type from file extension
 */
const getMimeType = (filename) => {
  const ext = filename.split('.').pop()?.toLowerCase();
  return MIME_TYPES[ext] || 'application/octet-stream';
};

/**
 * Media API class
 */
/**
 * Give the metadata the byte length this request already had to read.
 *
 * <p>
 * Filling a gap, never correcting the record: a size the caller already knew is left alone.
 * `buildPhotoMetadata` deliberately does not read this — `uploadMedia` stats the file before
 * uploading, so reading it there too would be a second stat per photograph for a value this
 * request already holds.
 * </p>
 */
function withFileSize(photoMetadata, fileSizeBytes) {
  const known = photoMetadata.fileSizeBytes !== null && photoMetadata.fileSizeBytes !== undefined;

  return known || typeof fileSizeBytes !== 'number'
    ? photoMetadata
    : { ...photoMetadata, fileSizeBytes };
}

class MediaApiClass {
  constructor() {
    this.baseUrl = API_CONFIG.HUB_BASE_URL;
    this._activeUploads = new Map(); // Track uploads for cancellation
  }

  // ============================================================
  // Upload Operations
  // ============================================================

  /**
   * Upload a media file to S3
   * @param {object} mediaInfo - Media information
   * @param {string} mediaInfo.localUri - Local file URI
   * @param {string} mediaInfo.type - MediaType value
   * @param {string} mediaInfo.entryId - Associated journal entry ID
   * @param {string} mediaInfo.filename - Optional filename
   * @param {function} onProgress - Progress callback (0-100)
   * @returns {Promise<object>} Upload result with server media ID and URL
   */
  async uploadMedia(mediaInfo, onProgress = null) {
    // 049 T015 (FR-007): the whole upload holds the busy registry, so the 20-hour link refresh never
    // remounts a screen mid-upload. Released in `finally`, failures included.
    const release = holdBusy('upload');
    try {
      return await this._uploadMediaHeld(mediaInfo, onProgress);
    } finally {
      release();
    }
  }

  /** `uploadMedia`'s body, run while the busy registry is held. */
  async _uploadMediaHeld(mediaInfo, onProgress) {
    const { localUri, type, entryId, filename } = mediaInfo;

    // One upload is three calls; all three belong to whoever started it (042-Q1 item 4). If the
    // signed-in person changes between them, stop rather than finish the upload under the new one.
    const startedAs = subjectOf(typeof ApiClient.getAccessToken === 'function' ? ApiClient.getAccessToken() : null);
    const sameSession = () => {
      if (!startedAs) return;
      const now = subjectOf(typeof ApiClient.getAccessToken === 'function' ? ApiClient.getAccessToken() : null);
      if (now !== startedAs) throw new ApiError('The signed-in account changed', 401, SESSION_CHANGED_CODE);
    };

    // Check network
    const canUpload = await NetworkMonitor.shouldUploadMedia();
    if (!canUpload) {
      throw ApiError.offlineError('Cannot upload media while offline or in local-only mode');
    }

    // Get file info
    const fileInfo = await this._getFileInfo(localUri);
    if (!fileInfo.exists) {
      throw new ApiError('File not found', 404, 'FILE_NOT_FOUND');
    }

    const actualFilename = filename || this._extractFilename(localUri);
    const mimeType = getMimeType(actualFilename);

    console.log('[MediaApi] Starting upload:', {
      type,
      filename: actualFilename,
      size: fileInfo.size,
      mimeType,
    });

    // Step 1: Request presigned upload URL from backend
    const presignedData = await this._requestUploadUrl({
      type,
      entryId,
      filename: actualFilename,
      contentType: mimeType,
      size: fileInfo.size,
    });

    // Step 2: Upload to S3 using presigned URL. Signed content type, not our own guess.
    sameSession();
    await this._uploadToS3(
      presignedData.uploadUrl,
      localUri,
      presignedData.contentType || mimeType,
      fileInfo.size,
      onProgress
    );

    // Step 3: Notify backend that upload is complete
    sameSession();
    const result = await this._completeUpload({
      s3Key: presignedData.s3Key,
      width: mediaInfo.width,
      height: mediaInfo.height,
      duration: wholeSeconds(mediaInfo.duration),
      // Carried through from MediaPicker, which is the only place that knows whether the
      // camera or the library produced this and what the file itself said (T023).
      photoMetadata: mediaInfo.photoMetadata,
      // Already read above, so the metadata gets it for free. `buildPhotoMetadata` does not
      // stat the file precisely because this request has.
      fileSizeBytes: fileInfo.size,
    });

    console.log('[MediaApi] Upload complete:', result);

    return {
      mediaId: result.mediaId,
      url: result.url,
      thumbnailUrl: result.thumbnailUrl,
      displayUrl: result.displayUrl,
      uploadId: presignedData.uploadId,
    };
  }

  /**
   * Upload multiple media files with combined progress
   * @param {array} mediaItems - Array of media info objects
   * @param {function} onProgress - Combined progress callback
   * @returns {Promise<array>} Array of upload results
   */
  async uploadMultiple(mediaItems, onProgress = null) {
    const results = [];
    const totalItems = mediaItems.length;
    const progressPerItem = 100 / totalItems;

    for (let i = 0; i < mediaItems.length; i++) {
      const item = mediaItems[i];
      const baseProgress = i * progressPerItem;

      try {
        const result = await this.uploadMedia(item, (itemProgress) => {
          if (onProgress) {
            const totalProgress = baseProgress + (itemProgress / totalItems);
            onProgress(Math.round(totalProgress));
          }
        });

        results.push({
          ...result,
          localUri: item.localUri,
          success: true,
        });
      } catch (error) {
        console.error('[MediaApi] Upload failed for item:', item.localUri, error);
        results.push({
          localUri: item.localUri,
          success: false,
          error: error.message,
        });
      }
    }

    return results;
  }

  /**
   * Cancel an active upload
   * @param {string} uploadId - Upload ID to cancel
   */
  cancelUpload(uploadId) {
    const controller = this._activeUploads.get(uploadId);
    if (controller) {
      controller.abort();
      this._activeUploads.delete(uploadId);
      console.log('[MediaApi] Upload cancelled:', uploadId);
    }
  }

  // ============================================================
  // Media Operations
  // ============================================================

  /**
   * Delete a media item
   * @param {string} mediaId - Server media ID
   */
  async deleteMedia(mediaId) {
    const url = buildUrl(this.baseUrl, MEDIA_ENDPOINTS.DELETE_MEDIA, { id: mediaId });
    
    try {
      await ApiClient.delete(url);
      return { success: true };
    } catch (error) {
      // 404 means already deleted
      if (error.status === 404) {
        return { success: true };
      }
      throw error;
    }
  }

  /**
   * Get media details
   * @param {string} mediaId - Server media ID
   */
  async getMedia(mediaId) {
    const url = buildUrl(this.baseUrl, MEDIA_ENDPOINTS.GET_MEDIA, { id: mediaId });
    return ApiClient.get(url);
  }

  /**
   * Which display copies are ready (007, contracts/media-status.md). Up to 100 ids per call;
   * the poller does the chunking. Resolves to `{ items, partial }`.
   * @param {string[]} ids - Media ids
   */
  async status(ids) {
    const url = buildUrl(this.baseUrl, MEDIA_ENDPOINTS.STATUS);
    return ApiClient.post(url, { ids });
  }

  /**
   * The owner's Try again for a photo that could not be prepared (007, contracts/derivative-retry.md).
   * 202 `{ id, status: "pending", updatedAt }`; 409 when it is not failed (any more) -- the caller
   * treats that as "look again". 404 for anyone but the owner. No body.
   * @param {string} mediaId - Server media ID
   */
  async retry(mediaId) {
    const url = buildUrl(this.baseUrl, MEDIA_ENDPOINTS.RETRY_DERIVATIVES, { id: mediaId });
    return ApiClient.post(url);
  }

  // ============================================================
  // Private Helper Methods
  // ============================================================

  /**
   * Request a presigned upload URL from the backend
   */
  async _requestUploadUrl(params) {
    const url = buildUrl(this.baseUrl, MEDIA_ENDPOINTS.REQUEST_UPLOAD_URL);
    
    // The server's UploadMediaRequest is (Type, FileName, FileSize). This sent mediaType
    // and size, which match nothing -- .NET binds case-insensitively but not by synonym --
    // so Type and FileSize arrived empty on a non-nullable record and every upload was
    // rejected with 400 before a byte was sent. entryId and contentType are not on the
    // contract at all and are dropped rather than sent to be ignored.
    const response = await ApiClient.post(url, {
      type: params.type,
      fileName: params.filename,
      fileSize: params.size,
    });

    return {
      uploadUrl: response.uploadUrl,
      // s3Key, not uploadId -- the latter does not exist in the response, so completing an
      // upload was sending undefined.
      s3Key: response.s3Key,
      expiresAt: response.expiresAt,
      // The exact Content-Type the URL was signed with. S3 rejects the PUT on a signature
      // mismatch, so this must be sent verbatim rather than derived a second time.
      contentType: response.contentType,
    };
  }

  /**
   * Upload file to S3 using presigned URL
   */
  async _uploadToS3(presignedUrl, localUri, contentType, fileSize, onProgress) {
    // The upload runs in an iOS background session, which cannot read a file that is still in the
    // photo library (import hands us exactly that). Such a file is sent from a copy of our own.
    const copy = this._cacheCopyPath(localUri);
    try {
      if (copy) await FileSystem.copyAsync({ from: localUri, to: copy });
      return await this._putFile(presignedUrl, copy || localUri, contentType, onProgress);
    } finally {
      if (copy) await FileSystem.deleteAsync(copy, { idempotent: true }).catch(() => {});
    }
  }

  /** Where to copy a file that lies outside the app's own storage; null when no copy is needed. */
  _cacheCopyPath(localUri) {
    const { cacheDirectory, documentDirectory } = FileSystem;
    if (!cacheDirectory || !localUri.startsWith('file://')) return null;
    if (localUri.startsWith(cacheDirectory) || (documentDirectory && localUri.startsWith(documentDirectory))) return null;
    const extension = (localUri.split('#')[0].match(/\.[A-Za-z0-9]+$/) || [''])[0];
    return `${cacheDirectory}upload-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${extension}`;
  }

  async _putFile(presignedUrl, fileUri, contentType, onProgress) {
    return new Promise(async (resolve, reject) => {
      try {
        // Use Expo FileSystem for upload with progress
        const uploadTask = FileSystem.createUploadTask(
          presignedUrl,
          fileUri,
          {
            httpMethod: 'PUT',
            headers: {
              'Content-Type': contentType,
            },
            uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
          },
          (progress) => {
            if (onProgress) {
              const percent = Math.round(
                (progress.totalBytesSent / progress.totalBytesExpectedToSend) * 100
              );
              onProgress(percent);
            }
          }
        );

        const response = await uploadTask.uploadAsync();

        if (response.status >= 200 && response.status < 300) {
          resolve(response);
        } else {
          reject(new ApiError(
            `Upload failed with status ${response.status}`,
            response.status,
            'UPLOAD_FAILED'
          ));
        }
      } catch (error) {
        console.error('[MediaApi] S3 upload error:', error);
        reject(ApiError.networkError('Failed to upload file to storage'));
      }
    });
  }

  /**
   * Notify backend that upload is complete
   */
  async _completeUpload(params) {
    const url = buildUrl(this.baseUrl, MEDIA_ENDPOINTS.COMPLETE_UPLOAD);

    // CompleteUploadRequest is (S3Key, Width, Height, Duration). Everything previously
    // sent here was invented.
    const response = await ApiClient.post(url, {
      s3Key: params.s3Key,
      width: params.width ?? null,
      height: params.height ?? null,
      duration: wholeSeconds(params.duration) ?? null,
      // What the phone read off the photograph (FR-014, T023). The key is omitted rather
      // than sent as null when there is none -- audio and video carry no capture metadata,
      // and this request has a standing rule against inventing fields. A byte length alone
      // is not a reason to start sending the object.
      ...(params.photoMetadata
        ? { photoMetadata: withFileSize(params.photoMetadata, params.fileSizeBytes) }
        : {}),
    });

    return {
      mediaId: response.id,
      url: response.url,
      thumbnailUrl: response.thumbnailUrl,
      displayUrl: response.displayUrl,
    };
  }

  /**
   * Get file info from local URI
   */
  async _getFileInfo(uri) {
    try {
      const info = await FileSystem.getInfoAsync(uri);
      return info;
    } catch (error) {
      console.error('[MediaApi] Error getting file info:', error);
      return { exists: false };
    }
  }

  /**
   * Extract filename from URI
   */
  _extractFilename(uri) {
    const parts = uri.split('/');
    return parts[parts.length - 1] || 'unknown';
  }
}

// Export singleton instance
export const MediaApi = new MediaApiClass();
export default MediaApi;
