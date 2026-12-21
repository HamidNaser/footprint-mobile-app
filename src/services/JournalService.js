/**
 * Journal Service
 * 
 * Business logic layer for journal operations.
 * Orchestrates between JournalRepository, FileService, and other services.
 * Provides a clean API for UI components to interact with journal entries.
 */

import { JournalRepository, EntryVisibility, LocationSharing, SortOrder } from '../repositories/JournalRepository';
import { FileService, MediaType } from './FileService';
import { DatabaseService } from './DatabaseService';
import { SettingsService, StorageMode } from './SettingsService';
// The queue, for the one operation `reshareEntry` has to put there itself (see its comment).
// A static import is safe: SyncQueue reaches only the database, so it closes no cycle the way
// SyncEngine would -- that one is still required lazily in `_syncNow`.
import { SyncQueue, SyncOperationType, OperationStatus } from '../sync/SyncQueue';
// 071: a change to a sent memory goes to the server first and waits for its answer.
import { NetworkMonitor } from '../sync/NetworkMonitor';
import { JournalApi } from '../api/JournalApi';
import { ContentBlockType, UploadStatus, SyncStatus } from '../database/schema';
import { v4 as uuidv4 } from 'uuid';

// The same word as `JournalRepository.CUSTOM_VISIBILITY`, written here rather than imported so a
// test that mocks the repository cannot turn it into `undefined` -- which would match a missing
// word as `custom` and refuse it for want of a list.
const CUSTOM_VISIBILITY = 'custom';

/**
 * 065: the named audiences the phone can hold until the server turns them into people. Only Close
 * family: "All family" is still the word `family`, which the Hub already takes.
 */
const PENDING_AUDIENCE_KINDS = ['immediate_family'];

/**
 * 058: who the person chose on the sheet, as the word and the list stored together.
 *
 * `choice` is what `SaveAudienceSheet.onChoose` gives: one of the four words, or
 * `{ visibility: 'custom', sharedWith: [ids] }`. The spread form -- the word `custom` with
 * `sharedWith` handed beside it -- is taken too. A word never carries a list, so choosing Family
 * after a list leaves no list behind.
 *
 * 065: a choice may instead be `{ audienceKind: 'immediate_family' }` (or the kind handed beside
 * it). The memory then holds the kind to be sent as `audience` and, until the server answers
 * with the people, the narrowest word and no list -- it never reads as shared before it is. A kind
 * the phone does not know is refused (coded `unknown_audience_kind`).
 *
 * `custom` with an empty or missing list is refused (FR-005, *sharing fails closed*): the sheet
 * never asks for that, and storing it would leave a memory "for chosen people" with nobody
 * chosen. The refusal is coded so a screen can tell it from a save that failed.
 *
 * @param {string|{visibility: string, sharedWith?: string[]}} choice
 * @param {string[]} [sharedWith] - the list, when the word was handed on its own
 * @param {string} [audienceKind] - 065: the named audience, when handed on its own
 * @returns {{visibility: string|undefined, sharedWith: string[]|null, pendingAudienceKind: string|null}}
 *   a copy of the list
 */
export function audienceOfChoice(choice, sharedWith, audienceKind) {
  const isObject = choice !== null && typeof choice === 'object';
  const kind = (isObject ? choice.audienceKind : undefined) ?? audienceKind;
  if (kind) {
    if (!PENDING_AUDIENCE_KINDS.includes(kind)) {
      throw Object.assign(
        new Error(`Unknown audience kind "${kind}": nothing was saved`),
        { code: 'unknown_audience_kind' },
      );
    }
    return { visibility: 'private', sharedWith: null, pendingAudienceKind: kind };
  }
  const visibility = isObject ? choice.visibility : choice;
  const list = isObject ? choice.sharedWith : sharedWith;

  if (visibility !== CUSTOM_VISIBILITY) return { visibility, sharedWith: null, pendingAudienceKind: null };

  if (!Array.isArray(list) || list.length === 0) {
    throw Object.assign(
      new Error('A memory for chosen people needs at least one person: nothing was saved'),
      { code: 'no_people_chosen' },
    );
  }
  return { visibility, sharedWith: [...list], pendingAudienceKind: null };
}

/** A copy of a list with someone on it, or null: an empty list names nobody. */
function nonEmptyList(list) {
  return Array.isArray(list) && list.length > 0 ? [...list] : null;
}

/**
 * The retry limit `SyncQueue.getPendingOperations` stops at: a failed operation past it is never
 * sent again, so it does not count as a create still waiting.
 */
const MAX_QUEUE_RETRIES = 3;

/**
 * 071: the ids of the people a server answer's `resolvedAudience` names, or null when it names
 * nobody back or names someone without an id -- a shorter list than the server resolved would be
 * a partial audience (*sharing fails closed*).
 * @param {Array<{userId: string}>|undefined} people
 * @returns {string[]|null}
 */
function resolvedPeopleOf(people) {
  if (!Array.isArray(people)) return null;
  const ids = people.map((p) => p?.userId).filter(Boolean);
  return ids.length === people.length ? ids : null;
}

/**
 * Content block creation helpers
 */
export const ContentBlock = {
  /**
   * Create a text block
   * @param {string} text - Text content
   * @param {number} order - Block order
   * @returns {object} Text content block
   */
  text(text, order = 0) {
    return {
      id: uuidv4(),
      type: ContentBlockType.TEXT,
      content: text,
      order,
    };
  },

  /**
   * Create an image block
   * @param {object} params - { localPath, serverUrl?, width?, height?, caption? }
   * @param {number} order - Block order
   * @returns {object} Image content block
   */
  image({ localPath, serverUrl, width, height, caption }, order = 0) {
    // Emits a `photos` block with a one-item `media` array: that is the shape
    // JournalEntryCard renders. This previously used ContentBlockType.IMAGE --
    // a constant that does not exist -- so every block it built had
    // `type: undefined` and silently rendered as nothing.
    return {
      id: uuidv4(),
      type: ContentBlockType.PHOTOS,
      media: [{
        localId: uuidv4(),
        localPath,
        serverUrl: serverUrl || null,
        width: width || null,
        height: height || null,
      }],
      caption: caption || null,
      order,
    };
  },

  /**
   * Create a video block
   * @param {object} params - { localPath, serverUrl?, thumbnailPath?, duration?, caption? }
   * @param {number} order - Block order
   * @returns {object} Video content block
   */
  video({ localPath, serverUrl, thumbnailPath, thumbnailServerUrl, duration, caption }, order = 0) {
    // Media goes in a `media` array; JournalEntryCard reads block.media, not
    // block.localPath, so a flat block rendered as an empty player.
    return {
      id: uuidv4(),
      type: ContentBlockType.VIDEO,
      media: [{
        localId: uuidv4(),
        localPath,
        serverUrl: serverUrl || null,
        thumbnailPath: thumbnailPath || null,
        thumbnailServerUrl: thumbnailServerUrl || null,
        duration: duration || null,
      }],
      duration: duration || null,
      caption: caption || null,
      order,
    };
  },

  /**
   * Create an audio block
   * @param {object} params - { localPath, serverUrl?, duration?, caption? }
   * @param {number} order - Block order
   * @returns {object} Audio content block
   */
  audio({ localPath, serverUrl, duration, caption }, order = 0) {
    // Same as video: the card reads block.media.
    return {
      id: uuidv4(),
      type: ContentBlockType.AUDIO,
      media: [{
        localId: uuidv4(),
        localPath,
        serverUrl: serverUrl || null,
        duration: duration || null,
      }],
      duration: duration || null,
      caption: caption || null,
      order,
    };
  },

  /**
   * Create a location block
   * @param {object} params - { lat, lng, name?, address? }
   * @param {number} order - Block order
   * @returns {object} Location content block
   */
  location({ lat, lng, name, address }, order = 0) {
    return {
      id: uuidv4(),
      type: ContentBlockType.LOCATION, // now a real constant; was undefined
      lat,
      lng,
      name: name || null,
      address: address || null,
      order,
    };
  },
};

class JournalServiceClass {
  constructor() {
    this.repository = JournalRepository;
    this.fileService = FileService;
    this.dbService = DatabaseService;
    this.settingsService = SettingsService;
    this._eventListeners = new Map();
  }

  // ============================================================
  // Entry Creation
  // ============================================================

  /**
   * Create a new journal entry
   *
   * `visibility` is the sheet's choice (058): one of the four words, or
   * `{ visibility: 'custom', sharedWith: [ids] }` (or the word `custom` with `sharedWith` beside
   * it). `custom` with an empty or missing list is refused before anything is written -- see
   * `audienceOfChoice`.
   *
   * @param {object} params - Entry parameters
   * @returns {Promise<object>} Created entry
   */
  async createEntry({
    journalId,
    userId,
    date,
    contentBlocks = [],
    location = null,
    visibility = EntryVisibility.PRIVATE,
    // Who may see the exact coordinates, picked per memory. Named explicitly because this
    // signature destructures: a field that is not listed here is silently dropped, which is
    // how the compose screen's answer went missing between the screen and the database.
    locationSharing = LocationSharing.PRIVATE,
    // 058: the chosen people, when the choice was handed spread out (`visibility: 'custom'`).
    sharedWith,
    // 065: the named audience (Close family), when the choice was handed spread out.
    audienceKind,
  }) {
    // Validate inputs -- the audience first, so a refused one writes nothing at all.
    if (!journalId) throw new Error('journalId is required');
    if (!userId) throw new Error('userId is required');
    // A missing word still falls to Private in the repository, as before.
    const audience = audienceOfChoice(visibility, sharedWith, audienceKind);

    console.log('[JournalService] createEntry:', {
      journalId,
      userId,
      visibility: audience.visibility,
      contentBlockCount: contentBlocks.length,
    });

    // Copy captured media out of the OS cache before the entry references it.
    const durableBlocks = await this._persistMediaBlocks(contentBlocks);

    // Create the entry
    const entry = await this.repository.createEntry({
      journalId,
      userId,
      date,
      contentBlocks: durableBlocks,
      location,
      visibility: audience.visibility,
      sharedWith: audience.sharedWith,
      pendingAudienceKind: audience.pendingAudienceKind,
      locationSharing,
    });

    // Queue media for upload if there are media blocks
    await this._queueMediaForUpload(entry);

    // Push it now rather than waiting for the timer.
    //
    // Nothing triggered a sync on create, so a new entry sat in the queue until the
    // five-minute auto-sync came round, the app was backgrounded and reopened, or the
    // network changed. Post a photo and it could be minutes before it existed anywhere but
    // the phone -- which reads as the app being broken rather than as a schedule, because
    // every other app people use posts immediately.
    //
    // Deliberately not awaited: the entry is already saved locally and the screen should
    // not wait on a network round trip to show it. Failures are the sync engine's to
    // handle -- the operation stays queued and is retried -- so a rejection here is
    // logged and dropped rather than surfaced as a save failure.
    this._syncNow('createEntry');

    // NOTE: We don't emit 'entryCreated' here because the caller (useJournal hook)
    // already handles optimistic updates. The event is reserved for entries
    // arriving from external sources (e.g., SignalR sync from another device).

    return entry;
  }

  /**
   * Copy any captured media referenced by content blocks into permanent
   * storage, returning blocks whose `localPath`s are durable.
   *
   * Callers that build blocks themselves (the compose modal does) hand us raw
   * camera / image-picker URIs. Those live in the OS cache, which is purged
   * without warning, so an entry that stores one renders as a grey placeholder
   * once the file is gone. Doing this here rather than in the modal means every
   * caller of createEntry gets it, including future capture surfaces.
   *
   * Already-persisted paths are left alone, so this is safe to run twice.
   *
   * @param {Array<object>} contentBlocks
   * @returns {Promise<Array<object>>} blocks with durable media paths
   */
  async _persistMediaBlocks(contentBlocks) {
    if (!Array.isArray(contentBlocks)) return [];

    const typeForBlock = {
      [ContentBlockType.PHOTOS]: MediaType.IMAGE,
      [ContentBlockType.VIDEO]: MediaType.VIDEO,
      [ContentBlockType.AUDIO]: MediaType.AUDIO,
    };

    return Promise.all(
      contentBlocks.map(async (block) => {
        const mediaType = typeForBlock[block?.type];
        if (!mediaType || !Array.isArray(block.media)) return block;

        const media = await Promise.all(
          block.media.map(async (item) => {
            if (!item?.localPath) return item;
            try {
              const next = {
                ...item,
                localPath: await this.fileService.persist(item.localPath, mediaType),
              };
              if (item.thumbnailPath) {
                next.thumbnailPath = await this.fileService.persist(
                  item.thumbnailPath,
                  MediaType.IMAGE,
                );
              }
              return next;
            } catch (error) {
              // Keep the original URI rather than dropping the block. A cache
              // path that may expire still beats losing the user's capture.
              console.warn(
                '[JournalService] Failed to persist media, keeping source URI:',
                error?.message,
              );
              return item;
            }
          }),
        );

        return { ...block, media };
      }),
    );
  }

  /**
   * Create a simple text entry
   * @param {object} params - { journalId, userId, text, date?, visibility? }
   * @returns {Promise<object>} Created entry
   */
  async createTextEntry({ journalId, userId, text, date, visibility }) {
    const contentBlocks = [ContentBlock.text(text, 0)];

    return this.createEntry({
      journalId,
      userId,
      date,
      contentBlocks,
      visibility,
    });
  }

  /**
   * Create an entry with a photo
   * @param {object} params - { journalId, userId, photoUri, caption?, date?, visibility? }
   * @returns {Promise<object>} Created entry
   */
  async createPhotoEntry({ journalId, userId, photoUri, caption, date, visibility, width, height }) {
    // Save photo to local storage
    const { localPath } = await this.fileService.savePhoto(photoUri);

    const contentBlocks = [
      ContentBlock.image({ localPath, width, height, caption }, 0),
    ];

    return this.createEntry({
      journalId,
      userId,
      date,
      contentBlocks,
      visibility,
    });
  }

  /**
   * Create an entry with a video
   * @param {object} params - { journalId, userId, videoUri, thumbnailUri?, duration?, caption?, date?, visibility? }
   * @returns {Promise<object>} Created entry
   */
  async createVideoEntry({ journalId, userId, videoUri, thumbnailUri, duration, caption, date, visibility }) {
    // Save video to local storage
    const { localPath, filename } = await this.fileService.saveVideo(videoUri);

    // Save thumbnail if provided
    let thumbnailPath = null;
    if (thumbnailUri) {
      const thumbResult = await this.fileService.saveThumbnail(thumbnailUri, filename);
      thumbnailPath = thumbResult.localPath;
    }

    const contentBlocks = [
      ContentBlock.video({ localPath, thumbnailPath, duration, caption }, 0),
    ];

    return this.createEntry({
      journalId,
      userId,
      date,
      contentBlocks,
      visibility,
    });
  }

  /**
   * Create an entry with audio recording
   * @param {object} params - { journalId, userId, audioUri, duration?, caption?, date?, visibility? }
   * @returns {Promise<object>} Created entry
   */
  async createAudioEntry({ journalId, userId, audioUri, duration, caption, date, visibility }) {
    // Save audio to local storage
    const { localPath } = await this.fileService.saveAudioRecording(audioUri);

    const contentBlocks = [
      ContentBlock.audio({ localPath, duration, caption }, 0),
    ];

    return this.createEntry({
      journalId,
      userId,
      date,
      contentBlocks,
      visibility,
    });
  }

  /**
   * Create a mixed-content entry (text + media)
   * @param {object} params - Entry parameters with multiple content types
   * @returns {Promise<object>} Created entry
   */
  async createMixedEntry({ journalId, userId, text, mediaItems = [], location, date, visibility }) {
    const contentBlocks = [];
    let order = 0;

    // Add text block first if provided
    if (text && text.trim().length > 0) {
      contentBlocks.push(ContentBlock.text(text, order++));
    }

    // Process each media item
    for (const media of mediaItems) {
      let savedMedia;
      let block;

      switch (media.type) {
        case MediaType.IMAGE:
          savedMedia = await this.fileService.savePhoto(media.uri);
          block = ContentBlock.image({
            localPath: savedMedia.localPath,
            width: media.width,
            height: media.height,
            caption: media.caption,
          }, order++);
          break;

        case MediaType.VIDEO:
          savedMedia = await this.fileService.saveVideo(media.uri);
          let thumbnailPath = null;
          if (media.thumbnailUri) {
            const thumbResult = await this.fileService.saveThumbnail(media.thumbnailUri, savedMedia.filename);
            thumbnailPath = thumbResult.localPath;
          }
          block = ContentBlock.video({
            localPath: savedMedia.localPath,
            thumbnailPath,
            duration: media.duration,
            caption: media.caption,
          }, order++);
          break;

        case MediaType.AUDIO:
          savedMedia = await this.fileService.saveAudioRecording(media.uri);
          block = ContentBlock.audio({
            localPath: savedMedia.localPath,
            duration: media.duration,
            caption: media.caption,
          }, order++);
          break;

        default:
          console.warn(`Unknown media type: ${media.type}`);
          continue;
      }

      contentBlocks.push(block);
    }

    // Add location block if provided
    if (location) {
      contentBlocks.push(ContentBlock.location(location, order++));
    }

    return this.createEntry({
      journalId,
      userId,
      date,
      contentBlocks,
      location,
      visibility,
    });
  }

  // ============================================================
  // Entry Retrieval
  // ============================================================

  /**
   * Get an entry by local ID
   * @param {string} localId - Local UUID
   * @returns {Promise<object|null>} Entry or null
   */
  async getEntry(localId) {
    return this.repository.getByLocalId(localId);
  }

  /**
   * Get entries for a journal
   * @param {string} journalId - Journal ID
   * @param {object} options - Query options
   * @returns {Promise<Array>} List of entries
   */
  async getEntries(journalId, options = {}) {
    console.log('[JournalService] getEntries:', { journalId, options });
    const entries = await this.repository.getByJournalId(journalId, options);
    console.log('[JournalService] getEntries result:', { count: entries.length });
    return entries;
  }

  /**
   * Get recent entries for feed display
   * @param {string} journalId - Journal ID
   * @param {number} limit - Max entries to return
   * @returns {Promise<Array>} Recent entries
   */
  async getRecentEntries(journalId, limit = 20) {
    return this.repository.getRecent(journalId, limit);
  }

  /**
   * Get entries for a specific date
   * @param {string|Date} date - Date to query
   * @param {string} userId - Optional user filter
   * @returns {Promise<Array>} Entries for that date
   */
  async getEntriesByDate(date, userId = null) {
    return this.repository.getByDate(date, userId);
  }

  /**
   * Get entries within a date range
   * @param {Date} startDate - Start date
   * @param {Date} endDate - End date
   * @param {string} journalId - Journal ID
   * @returns {Promise<Array>} Entries in range
   */
  async getEntriesByDateRange(startDate, endDate, journalId) {
    return this.repository.getByDateRange(startDate, endDate, journalId);
  }

  /**
   * Get entries grouped by date for calendar view
   * @param {string} journalId - Journal ID
   * @returns {Promise<object>} Entries grouped by date
   */
  async getEntriesGroupedByDate(journalId) {
    return this.repository.getGroupedByDate(journalId);
  }

  /**
   * Get entries containing media (for gallery view)
   * @param {string} journalId - Journal ID
   * @returns {Promise<Array>} Entries with media
   */
  async getMediaEntries(journalId) {
    return this.repository.getEntriesWithMedia(journalId);
  }

  /**
   * Get all media items from entries (for media gallery tab)
   * @param {string} journalId - Journal ID
   * @returns {Promise<Array>} Flattened list of media items
   */
  async getMediaGallery(journalId) {
    const entries = await this.repository.getEntriesWithMedia(journalId);
    
    const mediaItems = [];
    
    for (const entry of entries) {
      for (const block of entry.contentBlocks) {
        if ([ContentBlockType.IMAGE, ContentBlockType.VIDEO, ContentBlockType.AUDIO].includes(block.type)) {
          mediaItems.push({
            ...block,
            entryLocalId: entry.localId,
            entryDate: entry.date,
            entryCreatedAt: entry.createdAt,
          });
        }
      }
    }
    
    // Sort by creation date, newest first
    mediaItems.sort((a, b) => b.entryCreatedAt - a.entryCreatedAt);
    
    return mediaItems;
  }

  /**
   * Search entries by text
   * @param {string} journalId - Journal ID
   * @param {string} query - Search query
   * @returns {Promise<Array>} Matching entries
   */
  async searchEntries(journalId, query) {
    return this.repository.searchByText(journalId, query);
  }

  /**
   * Get entry count for a journal
   * @param {string} journalId - Journal ID
   * @returns {Promise<number>} Entry count
   */
  async getEntryCount(journalId) {
    return this.repository.getCount(journalId);
  }

  // ============================================================
  // Entry Updates
  // ============================================================

  /**
   * Update an entry
   * @param {string} localId - Entry local ID
   * @param {object} updates - Fields to update
   * @returns {Promise<object>} Updated entry
   */
  async updateEntry(localId, updates) {
    // Copy anything captured during the edit out of the OS cache -- and out of the draft
    // folder, which is deleted the moment this resolves (`CaptureDraftStore`, FR-016) --
    // before the entry references it. Exactly what `createEntry` does, and for the same
    // reason: an entry pointing at a file that has since been removed renders as a grey
    // placeholder. This path only queued uploads before, so the edit door led straight past
    // it (research R7).
    //
    // Media the server already holds is left alone: a piece loaded back by an edit carries
    // `{id, url}` and no `localPath`, which `_persistMediaBlocks` skips and
    // `_queueMediaBlockForUpload` skips, so it is neither copied nor uploaded a second time.
    // That matters beyond the wasted upload -- a second copy takes a new media id, and the
    // server carries a piece's capture moment across an edit by matching on that id and then
    // on its url, so re-uploading would lose the original moment of a piece nobody touched
    // (FR-019, research R3).
    //
    // Only when the edit actually carries pieces. An update that changes something else, an
    // audience say, must pass `contentBlocks` through untouched: `_persistMediaBlocks`
    // answers `[]` for a missing block list, and storing that would empty the memory.
    const persisted = Array.isArray(updates?.contentBlocks)
      ? { ...updates, contentBlocks: await this._persistMediaBlocks(updates.contentBlocks) }
      : updates;

    const updatedEntry = await this.repository.update(localId, persisted);

    // Queue any new media for upload
    if (updates.contentBlocks) {
      await this._queueMediaForUpload(updatedEntry);
    }

    this._emit('entryUpdated', updatedEntry);

    // Same reasoning as create: an edit should reach the server now, not in five minutes.
    this._syncNow('updateEntry');

    return updatedEntry;
  }

  /**
   * Add content to an existing entry
   * @param {string} localId - Entry local ID
   * @param {object} block - Content block to add
   * @returns {Promise<object>} Updated entry
   */
  async addContent(localId, block) {
    const updatedEntry = await this.repository.addContentBlock(localId, block);

    // Queue media if it's a media block
    if ([ContentBlockType.IMAGE, ContentBlockType.VIDEO, ContentBlockType.AUDIO].includes(block.type)) {
      await this._queueMediaBlockForUpload(updatedEntry.localId, block);
    }

    this._emit('entryUpdated', updatedEntry);

    // Adding a block is a change like any other; push it now.
    this._syncNow('addContentToEntry');

    return updatedEntry;
  }

  /**
   * Add a photo to an existing entry
   * @param {string} localId - Entry local ID
   * @param {string} photoUri - Photo URI
   * @param {object} options - { caption?, width?, height? }
   * @returns {Promise<object>} Updated entry
   */
  async addPhoto(localId, photoUri, options = {}) {
    const { localPath } = await this.fileService.savePhoto(photoUri);

    const entry = await this.getEntry(localId);
    const order = entry.contentBlocks.length;

    const block = ContentBlock.image({
      localPath,
      width: options.width,
      height: options.height,
      caption: options.caption,
    }, order);

    return this.addContent(localId, block);
  }

  /**
   * Add audio to an existing entry
   * @param {string} localId - Entry local ID
   * @param {string} audioUri - Audio recording URI
   * @param {object} options - { duration?, caption? }
   * @returns {Promise<object>} Updated entry
   */
  async addAudio(localId, audioUri, options = {}) {
    const { localPath } = await this.fileService.saveAudioRecording(audioUri);

    const entry = await this.getEntry(localId);
    const order = entry.contentBlocks.length;

    const block = ContentBlock.audio({
      localPath,
      duration: options.duration,
      caption: options.caption,
    }, order);

    return this.addContent(localId, block);
  }

  /**
   * Change entry visibility
   * @param {string} localId - Entry local ID
   * @param {string} visibility - New visibility
   * @returns {Promise<object>} Updated entry
   */
  async setVisibility(localId, visibility) {
    return this.updateEntry(localId, { visibility });
  }

  /**
   * Share a memory again, with an audience the person has just chosen, after the server could
   * not apply the last one (FR-011, research R15).
   *
   * Three things happen, in this order: the chosen audience is stored, the memory is queued
   * for the server **once**, and only then is the refusal cleared.
   *
   * ⚠ **Exactly one operation**, queued here on both arms, and the order is not
   * interchangeable:
   *
   *   - **With a server id** this is an ordinary edit of the audience, so one `UPDATE_ENTRY`
   *     carrying that server id, and the memory goes back to pending so the push collects it.
   *   - **Without one** the server has never held this memory. Its create was removed from the
   *     queue when the refusal was final (`SyncQueue.removeOperation`), so something has to
   *     put a create back -- and it must carry the content **as it stands now**, because a
   *     memory refused before it ever uploaded keeps its later edits on the phone until it is
   *     re-shared (R15, round-3 L4).
   *   - **The refusal is cleared last, and only when the operation is known to exist.**
   *     Clearing it over a memory that was not queued leaves a card reading "Friends" over a
   *     memory on nobody else's screen -- SC-010's "appears as shared", and the one failure
   *     mode with no safe side. The other way round is harmless: the card says "Not shared"
   *     for a moment longer over a memory already on its way, and a successful push clears it
   *     anyway (`JournalRepository.markSynced`).
   *
   * ⚠ **`JournalRepository.update` is deliberately not used, on either arm** (round-1
   * Critical 1). It queues through the private `_enqueueSync`, which **returns early when
   * sync is disabled and catches every enqueue error** -- so it resolves identically whether
   * or not an operation was really written, and its caller cannot tell. That is fine for an
   * ordinary edit, whose worst case is a memory the background sweep picks up later; it is not
   * fine here, where the thing being cleared on the strength of it is the *only* record that
   * the memory is unshared. Queued here, a failure is a rejection, the refusal survives
   * untouched, and the person is told. (`update` would also queue an `UPDATE_ENTRY` with no
   * server id on the other arm, which `SyncEngine._processSingleOperation` drops as completed
   * -- so the memory would stay unshared with nothing on its card to say so.)
   *
   * `SyncQueue.hasPendingOperations` was the alternative: clear the refusal only if a row for
   * this memory exists. Not taken, because it cannot tell *this* operation from one that was
   * already queued for the same memory -- so it would pass on the Local Only path whenever
   * some other row happened to be pending, which is the case it most needs to catch.
   *
   * **Local Only storage refuses outright, before anything is written.** Nothing drains the
   * queue in that mode, so the memory cannot reach the server however long it waits; a stored
   * audience the server will never be told about is the same lie one layer down, so not even
   * that is written (*sharing fails closed*).
   *
   * No audience is ever guessed or substituted: without an explicit choice this refuses and
   * changes nothing (FR-011, *sharing fails closed*).
   *
   * **058: the choice may be chosen people** (FR-010). `choice` is one of the four words, or
   * `{ visibility: 'custom', sharedWith: [ids] }`. Because this writes past the repository, it
   * sets `sharedWith` itself on every pick -- the list for `custom`, null for a word -- so a word
   * chosen after a list never leaves the old list behind. `custom` with an empty or missing list
   * is refused before anything is read or written (`audienceOfChoice`, FR-005).
   *
   * @param {string} localId - Entry local ID
   * @param {string|{visibility: string, sharedWith: string[]}} choice - The audience the person
   *   chose, from `SaveAudienceSheet`
   * @returns {Promise<object>} The entry as stored, with no share state left on it
   */
  async reshareEntry(localId, choice) {
    if (!localId) throw new Error('reshareEntry requires a localId');
    const { visibility, sharedWith, pendingAudienceKind } = audienceOfChoice(choice);
    if (!visibility) {
      throw new Error('reshareEntry requires an audience: a memory is never shared without an explicit choice');
    }

    const entry = await this.repository.getByLocalId(localId);
    if (!entry) throw new Error(`Entry not found: ${localId}`);

    if (!(await this.repository.isSyncEnabled())) {
      // Coded, because the screen has something useful to say about this one and nothing
      // useful to say about the others: trying again changes nothing until cloud sync is back
      // on, so "please try again" would be the wrong advice.
      throw Object.assign(
        new Error(
          'Storage is Local Only, so this memory cannot be shared: nothing queued for it would ever be sent',
        ),
        { code: 'local_only_storage' },
      );
    }

    // The audience, and -- for a memory the server already holds -- a return to pending, which
    // is what makes the push collect it. Only from `synced`: a row sitting in `conflict` or
    // `failed` has something else to settle first, and `JournalRepository.update` is careful
    // about the same thing (`:346-349`).
    // The word and the list always land together (058): the list for `custom`, null otherwise.
    // 065: the pending kind always lands with the pick -- the kind for Close family, null for
    // anything else -- so a word chosen after a kind never leaves the kind behind to be resolved.
    const updates = { visibility, sharedWith, pendingAudienceKind };
    // 048 R4: an explicit pick of an audience for a memory the server holds -- a word or a list,
    // and even the same one again, since a retry of a refused share must reach the Hub as a
    // change. A create sends no flag, so one that is not on the server yet carries none.
    if (entry.serverId) updates.audienceChanged = true;
    if (entry.syncStatus === SyncStatus.SYNCED) {
      updates.syncStatus = SyncStatus.PENDING;
    }
    await this.dbService.updateEntry(localId, updates);

    // The operation carries the memory as it stands, audience included: anything the person
    // added while it was refused exists nowhere else yet. (The push also re-reads the row, so
    // a media upload that lands in the meantime is still picked up.)
    await SyncQueue.enqueue({
      type: entry.serverId ? SyncOperationType.UPDATE_ENTRY : SyncOperationType.CREATE_ENTRY,
      entityId: localId,
      serverId: entry.serverId || null,
      data: { ...entry, ...updates, local_id: localId },
    });

    await this.repository.setShareState(localId, null);

    const updated = await this.repository.getByLocalId(localId);

    // The card stops saying "Not shared" without the screen reloading: useJournal listens
    // for this and replaces the entry it holds.
    this._emit('entryUpdated', updated);

    // Same reasoning as create and edit: the person has just asked for this memory to be
    // shared, so it goes now rather than at the next five-minute sweep.
    this._syncNow('reshareEntry');

    return updated;
  }

  /**
   * 071: change who can see one of the person's memories (FR-002, FR-005, research R3).
   *
   * `choice` is exactly what `SaveAudienceSheet.onChoose` hands up -- a word,
   * `{ visibility: 'custom', sharedWith: [ids] }` (chosen people or a group's people), or
   * `{ audienceKind: 'immediate_family' }` -- and is checked by `audienceOfChoice` before anything
   * is read or sent (`custom` with nobody is refused, coded `no_people_chosen`).
   *
   * **A memory the server holds** is changed on the server first, and only its answer is written:
   *   - No connection: refused before any call, coded `offline`.
   *   - Only the audience is sent (`JournalApi.updateEntry(..., {audienceOnly: true})`). The
   *     entry handed to it is built from the NEW choice alone: its `pendingAudienceKind` is the
   *     choice's (null unless Close family), never the memory's stale one, which would otherwise
   *     win over the word or the people chosen.
   *   - Any failure -- refusal, conflict, network -- writes nothing and is coded `change_failed`
   *     (the original error as `cause`), so the old audience stays.
   *   - On success the server's answer is stored directly, with nothing queued and the sync state
   *     untouched: this is the server's own copy being recorded, not a change waiting to be sent
   *     (queueing it would show a narrower audience than the server holds until it synced).
   *     Chosen people are the people the server resolved (`resolvedAudience`), falling back to its
   *     `sharedWith` and then to the pick; a word keeps no list. An edit still queued for the
   *     memory cannot put the old audience back: the batch push reads the audience from the row
   *     (`SyncEngine._withoutHeldEntries`).
   *   - Close family answered with no usable people: the server did change it, so it is recorded,
   *     never reported as a failure. The stored list is read once (`JournalApi.readAudience`) and
   *     kept when it is complete. Otherwise the memory is stored as Only me, with no list and NO
   *     pending kind -- a kind kept on a synced row would go out again with the next ordinary edit
   *     and be re-resolved as Close family is then, reaching people who joined since -- the
   *     server's time is not recorded, and a sync is asked for at once so the pull overwrites the
   *     row with the server's word and list. Either way `countUnknown` is true.
   *
   * **A memory the server does not have yet** is nobody else's to see:
   *   - with its create still waiting in the queue, only the row changes -- the push reads the
   *     audience fresh from the row, so a second create (which the Hub would drop as a duplicate,
   *     keeping the first one's old audience) is never queued;
   *   - with its create being sent at this moment, it is refused, coded `sending`, nothing written
   *     (the create in flight carries the old audience and would mark the new one as sent);
   *   - with no create queued (one refused for good), the existing `reshareEntry`.
   *
   * @param {string} localId - Entry local ID
   * @param {string|object} choice - The sheet's choice
   * @returns {Promise<{entry: object, peopleCount: number|null, countUnknown: boolean}>} the
   *   memory as stored, how many people the server named for the new audience (null when it named
   *   nobody back, or the memory was not sent yet), and whether the server confirmed the change
   *   without saying who it reached
   */
  async changeAudience(localId, choice) {
    if (!localId) throw new Error('changeAudience requires a localId');
    const chosen = audienceOfChoice(choice);
    if (!chosen.visibility) {
      throw new Error('changeAudience requires an audience: a memory is never shared without an explicit choice');
    }

    const entry = await this.repository.getByLocalId(localId);
    if (!entry) throw new Error(`Entry not found: ${localId}`);

    if (!entry.serverId) return this._changeUnsentAudience(localId, choice, chosen);

    if (NetworkMonitor.isOffline()) {
      throw Object.assign(
        new Error('No connection: who can see this memory was not changed'),
        { code: 'offline' },
      );
    }

    let answer;
    try {
      const sent = await JournalApi.updateEntry(entry.serverId, chosen, null, { audienceOnly: true });
      answer = sent?.data ?? {};
    } catch (error) {
      throw Object.assign(
        new Error('The change could not be saved: who can see this memory was not changed'),
        { code: 'change_failed', cause: error },
      );
    }

    const resolvedIds = resolvedPeopleOf(answer.resolvedAudience);
    const visibility = answer.visibility
      || (chosen.pendingAudienceKind ? CUSTOM_VISIBILITY : chosen.visibility);
    let updates = { visibility, sharedWith: null, pendingAudienceKind: null, audienceChanged: false };
    let countUnknown = false;
    let pullNow = false;
    if (visibility === CUSTOM_VISIBILITY) {
      const sharedWith = nonEmptyList(resolvedIds)
        ?? nonEmptyList(answer.sharedWith)
        ?? (chosen.pendingAudienceKind ? null : chosen.sharedWith);
      if (sharedWith) {
        updates.sharedWith = sharedWith;
      } else {
        // Only Close family gets here: the server took it but named nobody back.
        const stored = await this._confirmedCloseFamilyList(entry.serverId);
        if (stored) {
          updates.sharedWith = stored;
        } else {
          updates.visibility = 'private';
          pullNow = true;
        }
        countUnknown = true;
      }
    }
    // The server copy's time -- except over a placeholder, which the next pull must overwrite.
    if (answer.updatedAt && !pullNow) updates.serverUpdatedAt = answer.updatedAt;
    await this.dbService.updateEntry(localId, updates, { touchUpdatedAt: false });

    const updated = await this.repository.getByLocalId(localId);
    this._emit('entryUpdated', updated);
    // A sync pulls after it pushes, and the change just made is newer than the last pull.
    if (pullNow) this._syncNow('changeAudience');
    return {
      entry: updated,
      peopleCount: !countUnknown && resolvedIds ? resolvedIds.length : null,
      countUnknown,
    };
  }

  /**
   * 071: the people the server stored for a Close family change it confirmed without naming them,
   * read once: the list when it is `custom` and complete, otherwise null. Never throws.
   */
  async _confirmedCloseFamilyList(serverId) {
    try {
      const stored = await JournalApi.readAudience(serverId);
      return stored?.visibility === CUSTOM_VISIBILITY ? nonEmptyList(stored.sharedWith) : null;
    } catch (error) {
      console.log('[JournalService] Reading the confirmed audience failed:', error?.message);
      return null;
    }
  }

  /** 071: `changeAudience` for a memory the server does not have yet (see there). */
  async _changeUnsentAudience(localId, choice, chosen) {
    const live = (await SyncQueue.getOperationsForEntity(localId))
      .filter((op) => op.type === SyncOperationType.CREATE_ENTRY);
    if (live.some((op) => op.status === OperationStatus.IN_PROGRESS)) {
      throw Object.assign(
        new Error('This memory is being sent right now: try again in a moment'),
        { code: 'sending' },
      );
    }
    const queued = live.some((op) => op.status === OperationStatus.PENDING
      || (op.status === OperationStatus.FAILED && op.retryCount < MAX_QUEUE_RETRIES));
    if (!queued) {
      return { entry: await this.reshareEntry(localId, choice), peopleCount: null, countUnknown: false };
    }

    const { visibility, sharedWith, pendingAudienceKind } = chosen;
    await this.dbService.updateEntry(localId, { visibility, sharedWith, pendingAudienceKind });
    const updated = await this.repository.getByLocalId(localId);
    this._emit('entryUpdated', updated);
    this._syncNow('changeAudience');
    return { entry: updated, peopleCount: null, countUnknown: false };
  }

  // ============================================================
  // Entry Deletion
  // ============================================================

  /**
   * Delete an entry (soft delete)
   * @param {string} localId - Entry local ID
   */
  async deleteEntry(localId) {
    // Get entry to clean up media files later (after sync confirms)
    const entry = await this.getEntry(localId);
    
    if (!entry) {
      throw new Error(`Entry not found: ${localId}`);
    }

    await this.repository.delete(localId);

    this._emit('entryDeleted', { localId });
  }

  // ============================================================
  // Media Queue Management
  // ============================================================

  /**
   * Ask the sync engine to run now, without blocking the caller.
   *
   * Imported lazily to avoid a cycle: SyncEngine imports JournalService for the media
   * backfill, so a top-level import here would close the loop.
   */
  _syncNow(reason) {
    try {
      const { SyncEngine } = require('../sync/SyncEngine');
      Promise.resolve(SyncEngine.sync())
        .catch((error) => console.log(`[JournalService] Immediate sync after ${reason} failed:`, error?.message));
    } catch (error) {
      console.log('[JournalService] Sync engine unavailable:', error?.message);
    }
  }

  /**
   * Queue all media in an entry for upload
   * @param {object} entry - Journal entry
   */
  async _queueMediaForUpload(entry) {
    // PHOTOS, not IMAGE. ContentBlockType has no IMAGE member, so this list contained
    // `undefined` and matched nothing -- no media was ever queued, nothing was ever
    // uploaded, and every entry carrying a photo was then pushed with local file paths
    // where the server requires a url. It answered 400 and the entry retried forever.
    const MEDIA_TYPES = [
      ContentBlockType.PHOTOS,
      ContentBlockType.VIDEO,
      ContentBlockType.AUDIO,
    ];

    for (const block of entry.contentBlocks || []) {
      if (MEDIA_TYPES.includes(block?.type)) {
        await this._queueMediaBlockForUpload(entry.localId, block);
      }
    }
  }

  /**
   * Queue a single media block for upload
   * @param {string} entryLocalId - Entry local ID
   * @param {object} block - Media content block
   */
  async _queueMediaBlockForUpload(entryLocalId, block) {
    // A block holds an array of media, not one file. This read block.localPath and
    // block.id -- fields that live on each media item, not on the block -- so even once
    // the type check above matched, it returned immediately on the missing path.
    const items = Array.isArray(block.media) ? block.media : [];
    if (items.length === 0) return;

    const mediaType = {
      [ContentBlockType.PHOTOS]: MediaType.IMAGE,
      [ContentBlockType.VIDEO]: MediaType.VIDEO,
      [ContentBlockType.AUDIO]: MediaType.AUDIO,
    }[block.type];

    if (!mediaType) return;

    for (const item of items) {
      // Already uploaded: nothing to do.
      //
      // `url` as well as `serverUrl`, so this gate agrees with the other one on the upload
      // path: `SyncEngine._isUnuploadedItem` (`:658`) reads either as proof the server holds
      // the file. A piece loaded back by an edit carries `{id, url}` and no local file, so it
      // was already excluded here by having no path -- but it is one stray field away from
      // being uploaded a second time, and a second copy takes a new media id, which loses the
      // moment and place the server carries across an edit by matching on that id and then on
      // its url (research R7, R3; FR-019).
      if (item?.serverUrl || item?.url) continue;

      const localPath = item?.localPath || item?.uri;
      if (!localPath) continue;

      const fileInfo = await this.fileService.getFileInfo(localPath);
      if (!fileInfo) {
        console.warn(`[JournalService] Media file not found: ${localPath}`);
        continue;
      }

      await this.dbService.queueMedia({
        // Falls back to a value derived from the file itself. Media saved before this
        // path worked may carry no id, and a null primary key would let the same file be
        // queued again on every sync instead of being recognised as already there.
        localId: item.id || `${entryLocalId}:${localPath}`,
        entryLocalId,
        filePath: localPath,
        mediaType,
        fileSize: fileInfo.size || 0,
        width: item.width,
        height: item.height,
        duration: item.duration ?? block.duration,
        thumbnailPath: item.thumbnailPath || item.thumbnailUri,
      });
    }
  }

  /**
   * Get pending media uploads
   * @returns {Promise<Array>} Media items waiting to be uploaded
   */
  async getPendingUploads() {
    return this.dbService.getPendingMediaUploads();
  }

  // ============================================================
  // Sync Status
  // ============================================================

  /**
   * Get entries pending sync
   * @returns {Promise<Array>} Entries that need syncing
   */
  async getPendingSyncEntries() {
    return this.repository.getPendingSync();
  }

  /**
   * Get sync statistics
   * @param {string} journalId - Journal ID
   * @returns {Promise<object>} Sync stats
   */
  async getSyncStats(journalId) {
    const entries = await this.getEntries(journalId, { limit: 1000 });
    
    let synced = 0;
    let pending = 0;
    let failed = 0;
    let localOnly = 0;

    for (const entry of entries) {
      switch (entry.syncStatus) {
        case 'synced':
          synced++;
          break;
        case 'pending':
          pending++;
          break;
        case 'failed':
          failed++;
          break;
        case 'local_only':
          localOnly++;
          break;
      }
    }

    return {
      total: entries.length,
      synced,
      pending,
      failed,
      localOnly,
    };
  }

  // ============================================================
  // Event System
  // ============================================================

  /**
   * Subscribe to journal events
   * @param {string} event - Event name (entryCreated, entryUpdated, entryDeleted)
   * @param {function} callback - Event handler
   * @returns {function} Unsubscribe function
   */
  on(event, callback) {
    if (!this._eventListeners.has(event)) {
      this._eventListeners.set(event, new Set());
    }
    this._eventListeners.get(event).add(callback);

    return () => {
      const listeners = this._eventListeners.get(event);
      if (listeners) {
        listeners.delete(callback);
      }
    };
  }

  /**
   * Emit an event
   * @param {string} event - Event name
   * @param {object} data - Event data
   */
  _emit(event, data) {
    const listeners = this._eventListeners.get(event);
    if (listeners) {
      listeners.forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error(`[JournalService] Event listener error for ${event}:`, error);
        }
      });
    }
  }

  // ============================================================
  // Storage Info
  // ============================================================

  /**
   * Get storage usage for journal media
   * @returns {Promise<object>} Storage usage stats
   */
  async getStorageUsage() {
    return this.fileService.getStorageUsage();
  }
}

// Export singleton instance
export const JournalService = new JournalServiceClass();

// Re-export related types
export { EntryVisibility, LocationSharing, SortOrder } from '../repositories/JournalRepository';
export { ContentBlockType } from '../database/schema';
export { MediaType } from './FileService';

export default JournalService;
