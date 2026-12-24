/**
 * API Client
 * 
 * HTTP client with authentication handling, automatic token refresh,
 * request retries, and error handling.
 */

import { API_CONFIG, AUTH_ENDPOINTS, buildUrl } from '../config/api.config';
import { NetworkMonitor } from '../sync/NetworkMonitor';
import { subjectOf } from '../utils/jwtSubject';
import { SecureTokenStore } from '../storage/SecureTokenStore';

/**
 * HTTP Methods
 */
export const HttpMethod = {
  GET: 'GET',
  POST: 'POST',
  PUT: 'PUT',
  PATCH: 'PATCH',
  DELETE: 'DELETE',
};

/**
 * API Error class with additional context
 */
export class ApiError extends Error {
  constructor(message, status, code, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;      // HTTP status code
    this.code = code;          // Application error code
    this.data = data;          // Additional error data
    this.isNetworkError = false;
    this.isAuthError = status === 401 || status === 403;
    this.isServerError = status >= 500;
    this.isClientError = status >= 400 && status < 500;
  }

  static networkError(message = 'Network request failed') {
    const error = new ApiError(message, 0, 'NETWORK_ERROR');
    error.isNetworkError = true;
    return error;
  }

  static timeoutError(message = 'Request timed out') {
    const error = new ApiError(message, 0, 'TIMEOUT');
    error.isNetworkError = true;
    return error;
  }

  static offlineError(message = 'No internet connection') {
    const error = new ApiError(message, 0, 'OFFLINE');
    error.isNetworkError = true;
    return error;
  }
}


/** A request refused because the signed-in person changed while it waited (042-Q1 item 4). */
export const SESSION_CHANGED_CODE = 'SESSION_CHANGED';

/** The refresh refusal's code when the account is waiting for deletion or being erased (feature 042). */
export const ACCOUNT_DELETED_CODE = 'AccountDeleted';

/** The `code` of an error response, or null when there is no readable JSON body. Never throws. */
async function readErrorCode(response) {
  try {
    if (typeof response?.json !== 'function') return null;
    const body = await response.json();
    return body?.code ?? body?.errorCode ?? null;
  } catch {
    return null;
  }
}

class ApiClientClass {
  constructor() {
    this._accessToken = null;
    this._refreshToken = null;
    this._tokenExpiry = null;
    this._isRefreshing = false;
    this._refreshPromise = null;
    this._requestQueue = [];
    this._initialized = false;
    // Bumped by setTokens/clearTokens (feature 055, T009). A refresh captures this before
    // awaiting the network; if it has moved by the time the response arrives, something else
    // -- a password change revoking this very refresh token and installing a new session, most
    // notably -- has already replaced the session, and this now-stale response must not act on
    // it: not clearing the newer tokens, and not applying a rotated pair over them.
    this._tokenVersion = 0;
    // Notified whenever the tokens change, so the other holder of them can keep its own
    // copy current. See onTokensChanged.
    this._tokenListeners = new Set();
    // Notified when the server refuses a refresh with 401/403 (feature 042): the session is over.
    // The event says why -- `accountDeleted` (wipe the phone) or `expired` (sign out, keep the
    // phone's data). Never for 5xx / no network.
    this._sessionRevokedListeners = new Set();
  }

  /**
   * Subscribe to "the server refused our refresh token" (401/403 only). The listener gets
   * `{ reason }`: `'accountDeleted'` when the server's code is `AccountDeleted` (the account is
   * waiting for deletion or being erased, feature 042 FR-026), otherwise `'expired'`.
   * @param {(event: { reason: 'accountDeleted'|'expired' }) => (void|Promise<void>)} listener
   * @returns {() => void} unsubscribe
   */
  onSessionRevoked(listener) {
    this._sessionRevokedListeners.add(listener);
    return () => this._sessionRevokedListeners.delete(listener);
  }

  _emitSessionRevoked(event) {
    for (const listener of this._sessionRevokedListeners) {
      try {
        Promise.resolve(listener(event)).catch((error) =>
          console.warn('[ApiClient] Session-revoked listener failed:', error?.message));
      } catch (error) {
        console.warn('[ApiClient] Session-revoked listener failed:', error?.message);
      }
    }
  }

  /**
   * Subscribe to token changes.
   *
   * AuthContext persists its own copy of the tokens under a different key, and only login
   * used to write it. A refresh updated this client and left that copy behind, so the next
   * time AuthContext bridged its tokens over it handed back a refresh token the server had
   * already rotated -- which is rejected, and a rejected refresh clears the session. The
   * user is silently logged out mid-use, with no way back but signing in again.
   *
   * @param {(tokens: {accessToken: string|null, refreshToken: string|null}) => void} listener
   * @returns {() => void} unsubscribe
   */
  onTokensChanged(listener) {
    this._tokenListeners.add(listener);
    return () => this._tokenListeners.delete(listener);
  }

  _emitTokensChanged() {
    for (const listener of this._tokenListeners) {
      try {
        listener({ accessToken: this._accessToken, refreshToken: this._refreshToken });
      } catch (error) {
        console.warn('[ApiClient] Token listener failed:', error?.message);
      }
    }
  }

  /**
   * Initialize the API client
   * Loads the session from SecureTokenStore (FR-012, feature 074 US5) -- never from
   * AsyncStorage. `migrate()` runs first and is idempotent: on a phone already signed in under
   * the old AsyncStorage scheme, it moves the pair into secure storage once, transparently, so
   * nobody already signed in is asked to sign in again (SC-006).
   */
  async initialize() {
    if (this._initialized) return;

    console.log('[ApiClient] Initializing...');

    try {
      await SecureTokenStore.migrate();
      const [accessToken, refreshToken] = await Promise.all([
        SecureTokenStore.getAccessToken(),
        SecureTokenStore.getRefreshToken(),
      ]);

      this._accessToken = accessToken;
      this._refreshToken = refreshToken;
      // SecureTokenStore does not read back the persisted expiry -- isTokenExpired() already
      // treats an unknown expiry as "not expired" and leaves the server as the authority (a
      // dead token comes back 401 and is retried below), so there is nothing to recover here.
      this._tokenExpiry = null;

      // request() rejects outright when NetworkMonitor reports offline, so make
      // sure it has real state before the first request rather than relying on
      // startSync having got there first. Idempotent, and non-fatal if it fails
      // -- isOnline() treats unknown state as online.
      await NetworkMonitor.initialize().catch((error) =>
        console.warn('[ApiClient] NetworkMonitor init failed:', error?.message)
      );

      this._initialized = true;
      console.log('[ApiClient] Initialized, hasToken:', !!this._accessToken);
    } catch (error) {
      console.error('[ApiClient] Initialization error:', error);
      this._initialized = true; // Continue without tokens
    }
  }

  // ============================================================
  // Token Management
  // ============================================================

  /**
   * Set authentication tokens (after login)
   *
   * Persists only through SecureTokenStore (FR-012) -- never to AsyncStorage. If secure
   * storage cannot be used, SecureTokenStore keeps the pair in memory for this process rather
   * than falling back to ordinary storage; there is no fallback path here either.
   * @param {object} tokens - { accessToken, refreshToken, expiresIn }
   */
  async setTokens({ accessToken, refreshToken, expiresIn }) {
    this._accessToken = accessToken;
    // A caller that does not supply one must not erase the one we have. Losing the refresh
    // token is not recoverable in-session: every later call reports "no refresh token" and
    // the session simply ends.
    this._refreshToken = refreshToken ?? this._refreshToken;

    // Calculate expiry time (with 60 second buffer)
    const expiryTime = Date.now() + (expiresIn * 1000) - 60000;
    this._tokenExpiry = expiryTime;

    await SecureTokenStore.setTokens({
      accessToken: this._accessToken,
      refreshToken: this._refreshToken,
      expiresIn,
    });

    this._tokenVersion++;
    console.log('[ApiClient] Tokens set, expires:', new Date(expiryTime).toISOString());
    this._emitTokensChanged();
  }

  /**
   * Clear all tokens (on logout)
   */
  async clearTokens() {
    this._accessToken = null;
    this._refreshToken = null;
    this._tokenExpiry = null;
    this._tokenVersion++;

    await SecureTokenStore.clearTokens();

    console.log('[ApiClient] Tokens cleared');
    this._emitTokensChanged();
  }

  /**
   * Check if user is authenticated
   * @returns {boolean} True if has valid token
   */
  isAuthenticated() {
    return !!this._accessToken;
  }

  /**
   * The live access token (or null). For the few raw-fetch callers that must present the
   * current token -- account deletion (042) -- rather than a copy that may have been rotated.
   * @returns {string|null}
   */
  getAccessToken() {
    return this._accessToken;
  }

  /**
   * Check if token is expired or about to expire
   * @returns {boolean} True if token needs refresh
   */
  isTokenExpired() {
    // No recorded expiry is *unknown*, not expired. Returning true here forced
    // a refresh on every request whenever the expiry key was missing, and a
    // failed refresh then wiped the session -- leaving the UI logged in while
    // every API call went out unauthenticated. Let the server be the authority
    // instead: a genuinely dead token comes back 401 and is retried below.
    if (!this._tokenExpiry) return false;
    if (Number.isNaN(this._tokenExpiry)) return false;
    return Date.now() >= this._tokenExpiry;
  }

  /**
   * Refresh the access token
   * @returns {Promise<boolean>} True if refresh succeeded
   */
  async refreshAccessToken() {
    // If already refreshing, wait for that to complete
    if (this._isRefreshing) {
      return this._refreshPromise;
    }

    if (!this._refreshToken) {
      console.log('[ApiClient] No refresh token available');
      return false;
    }

    this._isRefreshing = true;
    this._refreshPromise = this._doRefreshToken();

    try {
      const result = await this._refreshPromise;
      return result;
    } finally {
      this._isRefreshing = false;
      this._refreshPromise = null;
    }
  }

  async _doRefreshToken() {
    console.log('[ApiClient] Refreshing access token...');

    // Captured before the network call: if either has moved by the time the response comes
    // back, something else already replaced the session this refresh was attempting against
    // (feature 055, T009 -- most notably a password change, which revokes this very refresh
    // token server-side and installs a brand-new pair while this request is still in flight).
    const refreshTokenAtStart = this._refreshToken;
    const versionAtStart = this._tokenVersion;
    const isStale = () => this._tokenVersion !== versionAtStart || this._refreshToken !== refreshTokenAtStart;

    try {
      const response = await fetch(
        buildUrl(API_CONFIG.AUTH_BASE_URL, AUTH_ENDPOINTS.REFRESH),
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            refreshToken: refreshTokenAtStart,
          }),
        }
      );

      if (!response.ok) {
        console.log('[ApiClient] Token refresh failed:', response.status);

        // The session already moved on while this refresh was in flight -- something else
        // (most notably a password change that revoked the very refresh token this request
        // carried) already replaced it, so this refusal is for a credential that is no longer
        // the live one and must not be read on its own terms. But "moved on" is not always
        // "moved on to a newer session": clearTokens() (sign-out, or a session genuinely
        // revoked) also bumps the version, and in that case there is now no session at all.
        // Report whether one actually exists rather than assuming success -- true after a
        // password change (a new access token is in place), false after a sign-out (there is
        // none) -- so a caller never carries on as authenticated when it is not.
        if (isStale()) {
          console.log('[ApiClient] Discarding a stale refresh refusal: the session already moved on');
          return !!this._accessToken;
        }

        // Only a rejection of the credential itself means the session is dead.
        // A 5xx or gateway error says the auth service is having a bad minute,
        // and wiping tokens for that logs the user out of a working account --
        // silently, since AuthContext keeps its own state.
        if (response.status === 401 || response.status === 403) {
          // Only the server's explicit code means the account is being deleted (question 042-Q1,
          // item 4). Anything else -- a sign-in that ran out after 7 days unopened, an unreadable
          // body -- is a plain expiry, and must never cost the person their unsynced memories.
          const code = await readErrorCode(response);
          const reason = code === ACCOUNT_DELETED_CODE ? 'accountDeleted' : 'expired';
          await this.clearTokens();
          this._emitSessionRevoked({ reason });
        }
        return false;
      }

      // The session already moved on while this was in flight -- a stale rotated pair must
      // never overwrite the newer one that replaced it. As in the refusal branch above, report
      // whether a session actually exists now rather than assuming this in-flight attempt's
      // own success means the device is still signed in: a sign-out mid-flight also lands here,
      // and must read as "no session", not as a false success.
      if (isStale()) {
        console.log('[ApiClient] Discarding a stale refresh response: the session already moved on');
        return !!this._accessToken;
      }

      const data = await response.json();
      await this.setTokens({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken || this._refreshToken,
        expiresIn: data.expiresIn || 3600,
      });

      console.log('[ApiClient] Token refreshed successfully');
      return true;
    } catch (error) {
      console.error('[ApiClient] Token refresh error:', error);
      return false;
    }
  }

  // ============================================================
  // Request Methods
  // ============================================================

  /**
   * Make an authenticated request
   * @param {string} url - Full URL to request
   * @param {object} options - Request options
   * @returns {Promise<object>} Response data
   */
  async request(url, options = {}) {
    // Whose request this is, read before the first await (042-Q1 item 4): if the signed-in
    // person changes while this call waits, it must not go out -- or be retried -- as the new one.
    const subjectAtCall = subjectOf(this._accessToken);
    await this.initialize();

    const {
      method = HttpMethod.GET,
      body = null,
      headers = {},
      requiresAuth = true,
      timeout = API_CONFIG.TIMEOUT.DEFAULT,
      retryConfig = null,
    } = options;

    // Check network connectivity
    if (NetworkMonitor.isOffline()) {
      throw ApiError.offlineError();
    }

    // Ensure token is valid for authenticated requests
    if (requiresAuth && this.isTokenExpired()) {
      const refreshed = await this.refreshAccessToken();
      if (!refreshed) {
        throw new ApiError('Authentication required', 401, 'AUTH_REQUIRED');
      }
    }

    // Build request headers
    const requestHeaders = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      ...headers,
    };

    if (requiresAuth && subjectAtCall && subjectOf(this._accessToken) !== subjectAtCall) {
      throw new ApiError('The signed-in account changed', 401, SESSION_CHANGED_CODE);
    }

    // The identity this request is actually sent as; a retry may never change it.
    const sentSubject = requiresAuth && this._accessToken ? subjectOf(this._accessToken) : null;
    if (requiresAuth && this._accessToken) {
      requestHeaders['Authorization'] = `Bearer ${this._accessToken}`;
    }

    // Build request options
    const requestOptions = {
      method,
      headers: requestHeaders,
    };

    if (body && method !== HttpMethod.GET) {
      requestOptions.body = typeof body === 'string' ? body : JSON.stringify(body);
    }

    // Execute request with timeout
    try {
      const response = await this._fetchWithTimeout(url, requestOptions, timeout);

      // Token rejected mid-flight: refresh once, then retry transparently.
      // This is the counterpart to isTokenExpired() no longer pre-empting --
      // the server is the authority on whether a token is dead, and without
      // this retry an expired token would simply fail the request.
      if (response.status === 401 && requiresAuth && !options.isRetry && sentSubject) {
        const refreshed = await this.refreshAccessToken();
        // Only as the same person: a refresh that now holds someone else's session (they signed
        // in while this was in flight) must not re-send this body under their name (042-Q1).
        if (refreshed && subjectOf(this._accessToken) === sentSubject) {
          return this.request(url, { ...options, isRetry: true });
        }
      }

      return this._handleResponse(response);
    } catch (error) {
      // Handle network errors
      if (error.name === 'AbortError') {
        throw ApiError.timeoutError();
      }
      if (error instanceof ApiError) {
        throw error;
      }
      throw ApiError.networkError(error.message);
    }
  }

  /**
   * Make a GET request
   */
  async get(url, options = {}) {
    return this.request(url, { ...options, method: HttpMethod.GET });
  }

  /**
   * Make a POST request
   */
  async post(url, body = null, options = {}) {
    return this.request(url, { ...options, method: HttpMethod.POST, body });
  }

  /**
   * Make a PUT request
   */
  async put(url, body = null, options = {}) {
    return this.request(url, { ...options, method: HttpMethod.PUT, body });
  }

  /**
   * Make a PATCH request
   */
  async patch(url, body = null, options = {}) {
    return this.request(url, { ...options, method: HttpMethod.PATCH, body });
  }

  /**
   * Make a DELETE request
   */
  async delete(url, options = {}) {
    return this.request(url, { ...options, method: HttpMethod.DELETE });
  }

  /**
   * Upload a file using multipart/form-data
   * @param {string} url - Upload URL
   * @param {object} file - File object { uri, name, type }
   * @param {object} additionalData - Additional form data
   * @param {function} onProgress - Progress callback (0-100)
   */
  async uploadFile(url, file, additionalData = {}, onProgress = null) {
    await this.initialize();

    if (NetworkMonitor.isOffline()) {
      throw ApiError.offlineError();
    }

    const formData = new FormData();
    formData.append('file', {
      uri: file.uri,
      name: file.name || 'file',
      type: file.type || 'application/octet-stream',
    });

    // Add additional data
    Object.entries(additionalData).forEach(([key, value]) => {
      formData.append(key, value);
    });

    const headers = {};
    if (this._accessToken) {
      headers['Authorization'] = `Bearer ${this._accessToken}`;
    }

    // Note: Don't set Content-Type header - let fetch set it with boundary
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: formData,
    });

    return this._handleResponse(response);
  }

  /**
   * Upload directly to S3 using presigned URL
   * @param {string} presignedUrl - S3 presigned URL
   * @param {string} fileUri - Local file URI
   * @param {string} contentType - File MIME type
   * @param {function} onProgress - Progress callback
   */
  async uploadToS3(presignedUrl, fileUri, contentType, onProgress = null) {
    // For React Native, we need to read the file and upload
    // This uses XMLHttpRequest for progress tracking
    
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      
      xhr.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable && onProgress) {
          const progress = Math.round((event.loaded / event.total) * 100);
          onProgress(progress);
        }
      });

      xhr.addEventListener('load', () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve({ success: true });
        } else {
          reject(new ApiError('Upload failed', xhr.status, 'UPLOAD_FAILED'));
        }
      });

      xhr.addEventListener('error', () => {
        reject(ApiError.networkError('Upload failed'));
      });

      xhr.addEventListener('abort', () => {
        reject(new ApiError('Upload cancelled', 0, 'UPLOAD_CANCELLED'));
      });

      xhr.open('PUT', presignedUrl);
      xhr.setRequestHeader('Content-Type', contentType);
      
      // In React Native, we can pass the file URI directly
      xhr.send({ uri: fileUri, type: contentType, name: 'upload' });
    });
  }

  // ============================================================
  // Helper Methods
  // ============================================================

  /**
   * Fetch with timeout
   */
  async _fetchWithTimeout(url, options, timeout) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
      });
      return response;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * Handle API response
   */
  async _handleResponse(response) {
    let data = null;

    // Try to parse JSON response
    const contentType = response.headers.get('content-type');
    if (contentType && /application\/([\w.+-]*\+)?json/i.test(contentType)) {
      try {
        data = await response.json();
      } catch (e) {
        // Response might be empty
        data = null;
      }
    }

    // Handle errors
    if (!response.ok) {
      // `errors` first, because it names the field. ASP.NET answers a validation failure
      // with a `title` of "One or more validation errors occurred" and the useful part in
      // `errors` beside it -- so falling back to `title`, or to the status alone, reports
      // that something was wrong with the request while omitting what. A sync push
      // rejected this way retries forever against the same objection, unnamed.
      const validation = data?.errors ? JSON.stringify(data.errors) : null;
      const message =
        data?.message
        || data?.error
        || (validation && `${data?.title || 'Validation failed'}: ${validation}`)
        || data?.title
        || `Request failed with status ${response.status}`;
      const code = data?.code || 'API_ERROR';
      throw new ApiError(message, response.status, code, data);
    }

    return data;
  }

  /**
   * Retry a request with exponential backoff
   * @param {function} requestFn - Function that returns a promise
   * @param {object} config - Retry configuration
   */
  async retryWithBackoff(requestFn, config = {}) {
    const {
      maxAttempts = API_CONFIG.RETRY.MAX_ATTEMPTS,
      initialDelay = API_CONFIG.RETRY.INITIAL_DELAY,
      maxDelay = API_CONFIG.RETRY.MAX_DELAY,
      backoffFactor = API_CONFIG.RETRY.BACKOFF_FACTOR,
      shouldRetry = (error) => error.isNetworkError || error.isServerError,
    } = config;

    let lastError;
    let delay = initialDelay;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await requestFn();
      } catch (error) {
        lastError = error;

        // Don't retry if not retryable
        if (!shouldRetry(error)) {
          throw error;
        }

        // Don't wait after last attempt
        if (attempt === maxAttempts) {
          throw error;
        }

        console.log(`[ApiClient] Request failed, retry ${attempt}/${maxAttempts} in ${delay}ms`);
        
        // Wait before retry
        await new Promise(resolve => setTimeout(resolve, delay));
        
        // Increase delay for next attempt (with jitter)
        const jitter = Math.random() * 0.3 + 0.85; // 0.85 - 1.15
        delay = Math.min(delay * backoffFactor * jitter, maxDelay);
      }
    }

    throw lastError;
  }
}

// Export singleton instance
export const ApiClient = new ApiClientClass();
export default ApiClient;
