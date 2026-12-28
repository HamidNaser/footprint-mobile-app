/**
 * JournalComposeModal Component
 * 
 * Modal for creating and editing journal entries with:
 * - Text input
 * - Photo/video attachment
 * - Audio recording
 * - Location tagging
 * - Visibility settings
 */

import React, { useState, useRef, useCallback, useEffect } from 'react';
import { useBusyWhile } from '../../services/busyRegistry';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  Platform,
  KeyboardAvoidingView,
  ScrollView,
  Image,
  Alert,
  Modal,
  SafeAreaView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AudioRecorder } from '../media/AudioRecorder';
import { CameraCapture } from '../media/CameraCapture';
import { MediaPicker, pickMedia, MediaPickerType } from '../media/MediaPicker';
import { VideoThumbnail } from '../media/VideoThumbnail';
import { LocationPicker, LocationDisplay } from '../map/LocationPicker';
import LocationGuessRow from './LocationGuessRow';
import { JournalApi } from '../../api/JournalApi';
import LocationService from '../../services/LocationService';
import LocationAskState from '../../services/LocationAskState';
import { buildContentBlocks } from '../../utils/journalBlocks';
import { withLocation, stampLocation } from '../../services/CaptureLocation';
import {
  useSignedInToken,
  useOnline,
  useFamilyPreview,
  describeFamilyChoice,
  familyChoiceChecking,
  peopleCount,
  FAMILY_LINES,
} from '../capture/SaveAudienceSheet';
import { CHOSEN_PEOPLE_LABEL } from '../requests/requestsWording';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';
import { inkFor } from '../../theme/palettes';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

/**
 * Visibility options - Facebook-style audience selector
 */
export const VisibilityOptions = {
  PRIVATE: 'private',
  FAMILY: 'family',
  FRIENDS: 'friends',
  FAMILY_FRIENDS: 'family_friends',
};

export const VISIBILITY_CONFIG = {
  [VisibilityOptions.PRIVATE]: { icon: 'lock-closed', label: 'Only Me', emoji: '🔒' },
  [VisibilityOptions.FAMILY]: { icon: 'people', label: 'All family', emoji: '👨‍👩‍👧‍👦' },
  [VisibilityOptions.FRIENDS]: { icon: 'person-add', label: 'Friends', emoji: '👥' },
  [VisibilityOptions.FAMILY_FRIENDS]: { icon: 'globe-outline', label: 'Family & Friends', emoji: '🌐' },
};

/**
 * A memory shared with a hand-picked list is stored as `custom` after a pull. It is not a choice
 * this selector offers (so it is not in `VISIBILITY_CONFIG`, which the capture bar also lists),
 * but a stored one has to read as something and stay as it is unless another choice is picked
 * (048 FR-020).
 */
export const CUSTOM_VISIBILITY = 'custom';
const CHOSEN_PEOPLE_CONFIG = { icon: 'people-circle-outline', label: CHOSEN_PEOPLE_LABEL };

/**
 * Words the web can store that this selector does not offer. Never shown as a more private choice
 * than they are: `public` reads as public (the web's own wording, AudiencePicker), any other word
 * reads neutrally. Each is listed only while current, and kept unless another choice is picked.
 */
export const PUBLIC_VISIBILITY = 'public';
const PUBLIC_CONFIG = { icon: 'earth-outline', label: 'Anyone on the internet' };
const UNKNOWN_CONFIG = { icon: 'help-circle-outline', label: 'Shared another way' };

/**
 * Location sharing options — controls who sees the EXACT coordinates.
 * Mirrors the backend LocationSharingLevels (private | family | everyone).
 * Non-owners below the chosen level see a coarsened (~1km) location instead.
 */
export const LocationSharingOptions = {
  PRIVATE: 'private',
  FAMILY: 'family',
  EVERYONE: 'everyone',
};

export const LOCATION_SHARING_CONFIG = {
  [LocationSharingOptions.PRIVATE]: { icon: 'lock-closed', label: 'Only Me' },
  [LocationSharingOptions.FAMILY]: { icon: 'people', label: 'Family' },
  [LocationSharingOptions.EVERYONE]: { icon: 'globe-outline', label: 'Everyone' },
};

/**
 * Attached media preview
 */
const AttachedMediaPreview = ({ media, onRemove }) => {
  const styles = useStyles();
  const { palette } = useLook();
  const isVideo = media.type === 'video';

  return (
    <View style={styles.attachedMedia}>
      {isVideo ? (
        <VideoThumbnail
          videoUri={media.uri}
          duration={media.duration}
          width={80}
          height={80}
          showDuration
        />
      ) : (
        <Image
          source={{ uri: media.uri }}
          style={styles.attachedImage}
          resizeMode="cover"
        />
      )}
      <TouchableOpacity
        style={styles.removeMediaButton}
        onPress={() => onRemove(media)}
      >
        <Ionicons name="close-circle" size={22} color={palette.danger} />
      </TouchableOpacity>
    </View>
  );
};

/**
 * Audio recording preview
 */
const AudioAttachment = ({ recording, onRemove, onPlay, primaryColor }) => {
  const styles = useStyles();
  const { palette } = useLook();
  const primaryInk = inkFor(palette, primaryColor);
  const formatDuration = (ms) => {
    if (!ms) return '0:00';
    const seconds = Math.floor(ms / 1000);
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <View style={[styles.audioAttachment, { borderColor: primaryColor + '40' }]}>
      <View style={[styles.audioIcon, { backgroundColor: primaryColor + '20' }]}>
        <Ionicons name="mic" size={20} color={primaryInk} />
      </View>
      <View style={styles.audioInfo}>
        <Text style={styles.audioLabel}>Voice recording</Text>
        <Text style={styles.audioDuration}>{formatDuration(recording.duration)}</Text>
      </View>
      <TouchableOpacity onPress={onPlay}>
        <Ionicons name="play-circle" size={28} color={primaryInk} />
      </TouchableOpacity>
      <TouchableOpacity style={styles.audioRemove} onPress={onRemove}>
        <Ionicons name="close-circle" size={22} color={palette.danger} />
      </TouchableOpacity>
    </View>
  );
};

/**
 * Visibility selector
 */
// 065: Close family is a named audience, not a word: only this create path offers it (the
// interview, place and quick-bar pickers cannot send a kind), so it is not in VISIBILITY_CONFIG.
const CLOSE_FAMILY_VALUE = 'immediate_family';
const CLOSE_FAMILY_CONFIG = { icon: 'heart', label: 'Close family', emoji: '' };

const VisibilitySelector = ({ value, onChange, primaryColor, narratorName, offerCloseFamily = false }) => {
  const styles = useStyles();
  const accessToken = useSignedInToken();
  const online = useOnline();
  const { palette } = useLook();
  const primaryInk = inkFor(palette, primaryColor);
  const [isOpen, setIsOpen] = useState(false);
  const familyPreview = useFamilyPreview(isOpen && offerCloseFamily, accessToken, online);
  const offered = VISIBILITY_CONFIG[value] || (offerCloseFamily && value === CLOSE_FAMILY_VALUE && CLOSE_FAMILY_CONFIG);
  const config = offered
    || (value === CUSTOM_VISIBILITY ? CHOSEN_PEOPLE_CONFIG
      : value === PUBLIC_VISIBILITY ? PUBLIC_CONFIG
      : UNKNOWN_CONFIG);
  // A kept-only state is listed only while it is the current value: it cannot be picked, only kept.
  const base = Object.entries(VISIBILITY_CONFIG);
  const withClose = offerCloseFamily
    ? [base[0], [CLOSE_FAMILY_VALUE, CLOSE_FAMILY_CONFIG], ...base.slice(1)]
    : base;
  const options = offered ? withClose : [[value, config], ...withClose];

  return (
    <>
      <TouchableOpacity
        style={styles.visibilityButton}
        accessibilityLabel={config.label}
        onPress={() => setIsOpen(true)}
      >
        <Ionicons name={config.icon} size={22} color={primaryInk} />
      </TouchableOpacity>

      <Modal visible={isOpen} transparent animationType="fade">
        <TouchableOpacity
          style={styles.visibilityOverlay}
          activeOpacity={1}
          onPress={() => setIsOpen(false)}
        >
          <View style={styles.visibilityMenu}>
            <Text style={styles.visibilityMenuTitle}>Who can see this?</Text>
            {/* 053 T024 (contracts/screens.md "Recorded stories"): the narrator the Hub always
                keeps in the audience regardless of what is picked below -- shown as a locked
                line here, not as a removable row inside the list, same as the interview
                finish screen's own locked person note. Only ever true on this screen, since
                it only ever edits the signed-in account's own entries: a self-narrated memory
                never carries a narratorId at all (US3 scenario 3), so this can only appear on
                an entry someone else's story was recorded onto.

                ⚠ **Disclosed gap, not fixed here:** this modal is no longer how a real edit is
                reached. T060 (predating 053) repointed Edit at `CaptureScreen`, which shows no
                audience UI at all on an edit (see its own doc comment, "Save saves at once,
                keeping the memory's audience, with no sheet"), so this line is currently
                unreachable from any user action -- there is no screen on the phone today where
                a recorder can change who sees an existing entry's audience at all. The wiring
                stays (it is harmless, and this modal is still mounted and exercised by
                `entryLocationSharing.journey.test.js` per `JournalScreen.js`'s own comment on
                `handleSaveEntry`), but US3 scenario 10 is not actually satisfiable on the phone
                today. Building a real audience editor for existing entries is a separate, larger
                task -- see `task-24-report.md`. */}
            {!!narratorName && (
              <Text style={styles.visibilityLockedNote} testID="compose-locked-narrator-note">
                {`${narratorName} can always see it.`}
              </Text>
            )}
            {options.map(([key, cfg]) => {
              const family = offerCloseFamily ? describeFamilyChoice(key, familyPreview) : null;
              const checking = offerCloseFamily && familyChoiceChecking(key, familyPreview);
              return (
              <TouchableOpacity
                key={key}
                style={[
                  styles.visibilityOption,
                  value === key && { backgroundColor: primaryColor + '15' },
                ]}
                onPress={() => {
                  // 065 FR-012: a family choice that reaches nobody is not picked.
                  if (family?.blocked) return;
                  // Online and still checking who it reaches: not picked yet (FR-012).
                  if (checking) return;
                  onChange(key);
                  setIsOpen(false);
                }}
              >
                <Ionicons 
                  name={cfg.icon} 
                  size={20} 
                  color={value === key ? primaryInk : palette.textMuted} 
                />
                <Text style={[
                  styles.visibilityOptionText,
                  value === key && { color: primaryInk, fontWeight: '600' },
                ]}>
                  {cfg.label}
                </Text>
                {family && !family.blocked && (
                  <Text style={styles.visibilityLockedNote} testID={`compose-family-${key}-people`}>
                    {peopleCount(family.people.length)}
                    {family.names.length > 0 ? `: ${family.names.join(', ')}` : ''}
                  </Text>
                )}
                {family?.blocked && (
                  <Text style={styles.visibilityLockedNote} testID={`compose-family-${key}-empty`}>
                    {FAMILY_LINES.empty}
                  </Text>
                )}
                {checking && (
                  <Text style={styles.visibilityLockedNote} testID={`compose-family-${key}-checking`}>
                    {FAMILY_LINES.checking}
                  </Text>
                )}
                {family && family.leftOut.length > 0 && (
                  <Text style={styles.visibilityLockedNote} testID={`compose-family-${key}-left-out`}>
                    {FAMILY_LINES.leftOut(family.leftOut.map((x) => x.name).join(', '))}
                  </Text>
                )}
                {value === key && (
                  <Ionicons name="checkmark" size={20} color={primaryInk} />
                )}
              </TouchableOpacity>
              );
            })}
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );
};

/**
 * Main JournalComposeModal component
 */
export const JournalComposeModal = ({
  visible,
  onClose,
  onSave,
  entry = null, // For editing existing entry
  primaryColor: primaryColorProp,
}) => {
  const styles = useStyles();
  const { palette } = useLook();
  const primaryColor = primaryColorProp === undefined ? palette.accent : primaryColorProp;
  const primaryInk = inkFor(palette, primaryColor);
  // State
  const [text, setText] = useState('');
  const [attachedMedia, setAttachedMedia] = useState([]);
  // Voice notes and typed notes captured during the session. Each carries a
  // `capturedAt` sequence number so blocks are emitted in the order they were
  // actually taken -- photo, then note, then voice, then video -- rather than
  // grouped by kind. A session can hold several of each.
  const [audioRecordings, setAudioRecordings] = useState([]);
  const [textNotes, setTextNotes] = useState([]);
  const captureSeqRef = useRef(0);
  const nextSeq = useCallback(() => { captureSeqRef.current += 1; return captureSeqRef.current; }, []);
  const [visibility, setVisibility] = useState(VisibilityOptions.PRIVATE);
  const [isSaving, setIsSaving] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const [showAudioRecorder, setShowAudioRecorder] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState(null);
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  // 098 T025/T026 (FR-008, FR-009): the guess row's own session state, never persisted and
  // never read from `entry` -- confirm/remove act on the Hub directly (bypassing the offline
  // write queue, the same idiom `MemoryDetailModal`'s own delete-this-story action uses) and
  // must stop showing the guess immediately, without waiting on a second round trip. Reset
  // alongside the rest of this modal's state below.
  const [guessDismissed, setGuessDismissed] = useState(false);
  // Whether the guess's own full-screen "change" picker (FR-008: "a full page, not a pop-up")
  // is open. Deliberately a separate flag from `showLocationPicker` above, which is the
  // ordinary "add/edit the real place" picker wired to local state only -- the guess's picker
  // commits straight to the server on Done (see `handleGuessLocationSelected`).
  const [showGuessLocationPicker, setShowGuessLocationPicker] = useState(false);
  const accessToken = useSignedInToken();
  const [showTextNoteInput, setShowTextNoteInput] = useState(false);
  const [pendingNote, setPendingNote] = useState('');
  const [locationSharing, setLocationSharing] = useState(LocationSharingOptions.PRIVATE);
  // 049 T015 (FR-007): held while the compose sheet is open (typed words, photos, a recording), so the 20-hour link refresh never remounts the screens over it.
  useBusyWhile(!!visible, 'compose');

  const textInputRef = useRef(null);

  // Reset state when modal opens/closes
  useEffect(() => {
    if (visible) {
      // 098 T025/T026: a fresh open (any entry, or none) starts with no guess dismissed this
      // session and the guess's own full-screen picker closed -- never carried over from
      // whatever the modal was last showing.
      setGuessDismissed(false);
      setShowGuessLocationPicker(false);
      if (entry) {
        // Editing mode - populate from existing entry
        const textContent = entry.contentBlocks
          ?.filter(b => b.type === 'text')
          .map(b => b.content)
          .join('\n') || '';
        setText(textContent);
        setVisibility(entry.visibility || VisibilityOptions.PRIVATE);
        setSelectedLocation(entry.location || null);
        setLocationSharing(entry.locationSharing || LocationSharingOptions.PRIVATE);
        // TODO: Load existing media
      } else {
        // New entry
        setText('');
        setAttachedMedia([]);
        setAudioRecordings([]);
        setTextNotes([]);
        captureSeqRef.current = 0;
        setVisibility(VisibilityOptions.PRIVATE);
        setSelectedLocation(null);
        setLocationSharing(LocationSharingOptions.PRIVATE);
      }
    }
  }, [visible, entry]);

  // Silently seed a NEW entry with the device's current (or last-known) position as the
  // default, but only when location permission is ALREADY granted (never prompts on open).
  // This gives text/audio blocks and non-geotagged media a real coordinate; each photo/video
  // still overrides with its own EXIF coordinate at save time.
  //
  // 098 T021 (FR-002, FR-004, FR-005, FR-016): `CaptureLocation.stampLocation()` replaces the
  // old `getCurrentLocation` + `reverseGeocode` pair for the actual fetch. It never throws,
  // never blocks longer than its own short fix timeout, and never looks up a place name -- the
  // server works that out (FR-016) -- so `selectedLocation` is seeded from
  // `{lat, lng, accuracy, capturedAt}` alone, with no `name`/city/region. A name-less location
  // is already handled everywhere else this state is read (`blockLocation` in `handleSave`
  // below simply carries `name: undefined` through, exactly as it does today when a manual pick
  // has no name either).
  //
  // The `checkPermissions()` gate below is deliberately kept from the pre-T021 effect, not
  // folded into `stampLocation()` itself: `stampLocation`'s own `LocationService
  // .getCurrentLocation()` call falls back to the LIVE system permission box
  // (`requestPermissions()`) whenever the native module's cached permission status is not
  // `granted` -- which, unlike `LocationAskState.askOnce()`, is not a once-ever gate. Calling
  // `stampLocation()` unconditionally here would mean this silent, no-button-pressed moment
  // could itself trigger that box a second time (independently of `askOnce`'s own "ask once,
  // ever" promise) on a fresh session, and on Android could even re-show it after an earlier
  // non-permanent denial. Gating on a fresh `checkPermissions()` read first -- exactly as this
  // effect always has -- keeps this effect "never prompts on open" true, and also leaves the
  // native module's own cached `permissionStatus` at `granted` by the time `stampLocation()`
  // reaches `getCurrentLocation()`, so that call never reaches its own fallback either.
  useEffect(() => {
    if (!visible || entry) return;

    // 098 T015 (FR-001, Acceptance Scenario 1/5): ask the phone's own permission box once, as
    // this new entry opens -- never for an entry being edited, since this effect already
    // returned above for that case. `askOnce` is itself the once-ever gate (already asked, the
    // Settings switch off, or the system permission already settled all resolve to a no-op
    // inside it), so nothing here needs to re-check any of that, and nothing here renders a
    // card, banner or modal of the app's own for it.
    void LocationAskState.askOnce(true);

    let cancelled = false;

    (async () => {
      try {
        const { foreground } = await LocationService.checkPermissions();
        if (cancelled || foreground !== 'granted') return;

        const fix = await stampLocation();
        if (cancelled || !fix) return;

        // Never override a location the user has already picked manually (Acceptance
        // Scenario 4), and never override a location a prior resolution of this same effect
        // already set (Strict Mode / re-run safety).
        setSelectedLocation(prev => prev || {
          lat: fix.lat,
          lng: fix.lng,
          accuracy: fix.accuracy,
          capturedAt: fix.capturedAt,
        });
      } catch (error) {
        // `stampLocation` itself never throws (it fails closed to null), but a caller must
        // not depend on that forever -- a coordinate is always best-effort here.
        console.log('[JournalCompose] Auto location capture skipped:', error?.message);
      }
    })();

    return () => { cancelled = true; };
  }, [visible, entry]);

  /**
   * Check if entry has content
   */
  const hasContent = text.trim().length > 0 ||
    attachedMedia.length > 0 ||
    audioRecordings.length > 0 ||
    textNotes.length > 0;

  /**
   * Handle save
   */
  const handleSave = async () => {
    if (!hasContent) {
      Alert.alert('Empty Entry', 'Please add some content to your journal entry.');
      return;
    }

    setIsSaving(true);

    try {
      // Build content blocks
      const contentBlocks = [];

      // The captured/tagged coordinate is stamped onto the entry AND every block
      // and media item, so each text/photo/video/audio block can render its own
      // map pin. Normalized to the backend's { lat, lng, name } shape.
      const blockLocation = selectedLocation
        ? {
            lat: selectedLocation.lat,
            lng: selectedLocation.lng,
            name: selectedLocation.name,
            // 098 (plan.md Design 3, contracts/phone-contract.md): the stamp's own accuracy
            // and capture instant, carried through to each block's place exactly as the
            // entry's own `location` already carries them (`handleSave`'s payload below) --
            // undefined and dropped on the wire for a manually-picked or edited place that
            // never had either.
            accuracy: selectedLocation.accuracy,
            capturedAt: selectedLocation.capturedAt,
            // The device's own place names, exactly as it gave them (030): the Hub keeps
            // them as `reported` on each block location too.
            city: selectedLocation.city,
            region: selectedLocation.region,
            country: selectedLocation.country,
            countryCode: selectedLocation.countryCode,
          }
        : undefined;

      // Prefer a media item's own coordinate: an already-extracted `location`,
      // else its EXIF (camera captures carry `exif` but no pre-parsed location),
      // else the entry-level fix.
      const mediaLocation = (m) =>
        m.location || LocationService.extractLocationFromExif(m.exif) || blockLocation;

      // Ordering lives in src/utils/journalBlocks.js so it can be tested
      // without mounting this modal.
      contentBlocks.push(...buildContentBlocks({
        text,
        attachedMedia,
        audioRecordings,
        textNotes,
        blockLocation,
        mediaLocation,
      }));

      await onSave?.({
        contentBlocks,
        // 065: Close family goes up as the named kind with the narrowest word and no list.
        visibility: visibility === CLOSE_FAMILY_VALUE ? VisibilityOptions.PRIVATE : visibility,
        ...(visibility === CLOSE_FAMILY_VALUE ? { audienceKind: CLOSE_FAMILY_VALUE } : {}),
        location: selectedLocation,
        locationSharing,
        localId: entry?.localId,
      });

      onClose();
    } catch (error) {
      console.error('[JournalCompose] Save error:', error);
      Alert.alert('Error', 'Failed to save entry. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  /**
   * 098 T025/T026 (FR-008, US3 Acceptance Scenario 2): confirm the server's own guess as the
   * entry's real place. Calls the Hub directly, bypassing the offline write queue entirely --
   * there is no local draft of this change to queue, the same reasoning
   * `MemoryDetailModal.handleDeleteStory` already uses for its own direct call.
   *
   * On success the row goes straight to showing the real place without a second round trip:
   * the guess object already carries exactly the place the server just saved
   * (contracts/phone-contract.md: "the entry now carries the guessed place as its real
   * location"), so it is used here rather than waiting on a re-fetch.
   */
  const handleGuessConfirm = useCallback(async () => {
    const guess = entry?.locationGuess;
    const entryId = entry?.serverId || entry?.id;
    if (!guess || !entryId) return;
    try {
      await JournalApi.confirmLocationGuess(entryId);
      setSelectedLocation({ lat: guess.lat, lng: guess.lng, name: guess.name });
      setGuessDismissed(true);
    } catch (error) {
      console.error('[JournalCompose] Confirm guess error:', error);
      Alert.alert('Error', "Couldn't confirm this place. Please try again.");
    }
  }, [entry]);

  /**
   * 098 T025/T026 (FR-009, US3 Acceptance Scenario 4): remove the guess for good. Same direct
   * Hub call as confirm above -- the contract's own "permanent no-guess mark" means a later
   * read never carries `locationGuess` again, so this only has to stop showing it now.
   */
  const handleGuessRemove = useCallback(async () => {
    const entryId = entry?.serverId || entry?.id;
    if (!entryId) return;
    try {
      await JournalApi.removeLocationGuess(entryId);
      setGuessDismissed(true);
    } catch (error) {
      console.error('[JournalCompose] Remove guess error:', error);
      Alert.alert('Error', "Couldn't remove this guess. Please try again.");
    }
  }, [entry]);

  /** 098 T025 (FR-008, Acceptance Scenario 3): "change" opens the full-screen picker. */
  const handleGuessChange = useCallback(() => {
    setShowGuessLocationPicker(true);
  }, []);

  /**
   * 098 T025 (FR-008, Acceptance Scenario 3): the guess's own full-screen picker's `onSelect`.
   * Done reports a place and saves it as the entry's real location through the existing
   * `JournalApi.updateEntry`. Cancel reports nothing (`onClose` alone), and the picker's own
   * "Remove place" reports `onSelect(null)` -- neither is in the contract for this action, so
   * both are treated the same way: no API call, the guess stays exactly as it was.
   *
   * 098 fix round after whole-branch review, Important 1: the payload is built from this
   * modal's own **current** local state -- `text`/`attachedMedia`/`audioRecordings`/
   * `textNotes`/`visibility`/`locationSharing` -- the exact same `buildContentBlocks` call
   * `handleSave` above already makes, **never** a bare `{...entry, location}`. The `entry` prop
   * is the snapshot this modal opened with; `_formatEntryForApi` always writes every field it
   * is given (title, contentBlocks, mood, ...), so sending that stale snapshot back with only
   * `location` swapped in would silently discard any text, photo, note or audience changed
   * since the modal opened -- exactly what a person editing this entry while a guess sits on it
   * would have done. Only the fields this modal has no UI for at all (date, title, mood,
   * weather, tags, journalId, createdAt/updatedAt, answersRequestId) still come from `entry`,
   * because there is no "live" value for them to prefer -- the stale copy and the true one are
   * the same thing for those.
   */
  const handleGuessLocationSelected = useCallback(async (location) => {
    setShowGuessLocationPicker(false);
    if (!location) return;
    const entryId = entry?.serverId || entry?.id;
    if (!entryId) return;
    try {
      const blockLocation = {
        lat: location.lat,
        lng: location.lng,
        name: location.name,
        accuracy: location.accuracy,
        capturedAt: location.capturedAt,
        city: location.city,
        region: location.region,
        country: location.country,
        countryCode: location.countryCode,
      };
      const mediaLocation = (m) =>
        m.location || LocationService.extractLocationFromExif(m.exif) || blockLocation;
      const contentBlocks = buildContentBlocks({
        text,
        attachedMedia,
        audioRecordings,
        textNotes,
        blockLocation,
        mediaLocation,
      });
      await JournalApi.updateEntry(entryId, {
        ...entry,
        contentBlocks,
        visibility: visibility === CLOSE_FAMILY_VALUE ? VisibilityOptions.PRIVATE : visibility,
        ...(visibility === CLOSE_FAMILY_VALUE ? { pendingAudienceKind: CLOSE_FAMILY_VALUE } : {}),
        locationSharing,
        location,
      });
      setSelectedLocation(location);
      setGuessDismissed(true);
    } catch (error) {
      console.error('[JournalCompose] Change guess error:', error);
      Alert.alert('Error', "Couldn't save this place. Please try again.");
    }
  }, [entry, text, attachedMedia, audioRecordings, textNotes, visibility, locationSharing]);

  /**
   * Handle close with confirmation
   */
  const handleClose = () => {
    if (hasContent) {
      Alert.alert(
        'Discard Entry?',
        'You have unsaved changes. Are you sure you want to discard them?',
        [
          { text: 'Keep Editing', style: 'cancel' },
          { text: 'Discard', style: 'destructive', onPress: onClose },
        ]
      );
    } else {
      onClose();
    }
  };

  /**
   * Pick media from gallery
   */
  const handlePickMedia = async () => {
    try {
      const result = await pickMedia({
        mediaType: MediaPickerType.ALL,
        allowMultiple: true,
        maxSelection: 10 - attachedMedia.length,
      });

      if (result) {
        const newMedia = Array.isArray(result) ? result : [result];
        // Stamped like camera captures so gallery picks sort into the same
        // capture timeline rather than always landing first.
        // A gallery photograph's own EXIF beats the device's position: an imported or
        // older picture may have been taken years and continents from where the phone
        // is standing now. withLocation only falls back when EXIF has nothing.
        const stamped = await Promise.all(newMedia.map(m => withLocation(
          { ...m, capturedAt: nextSeq() },
          LocationService.extractLocationFromExif(m?.exif),
        )));
        setAttachedMedia(prev => [...prev, ...stamped]);
      }
    } catch (error) {
      console.error('[JournalCompose] Pick media error:', error);
    }
  };

  /**
   * Remove attached media
   */
  const handleRemoveMedia = (media) => {
    setAttachedMedia(prev => prev.filter(m => m.uri !== media.uri));
  };

  /**
   * Handle camera capture
   */
  const handleCameraCapture = async (media) => {
    // Stay in the camera. Closing after every shot was the friction: capturing
    // three things meant three round trips out to the compose form. The Done
    // button in the camera header is how you leave.
    //
    // Stamped with where the phone is, per Decision 10. A photograph taken now is
    // the one case where the device position is exactly right.
    const stamped = await withLocation(
      { ...media, capturedAt: nextSeq() },
      LocationService.extractLocationFromExif(media?.exif),
    );
    setAttachedMedia(prev => [...prev, stamped]);
  };

  /**
   * Add a typed note as its own block, in sequence with the other captures.
   */
  const handleAddTextNote = useCallback(async (note) => {
    const content = (note || '').trim();
    if (!content) return;
    // Notes carried no position of their own before this, so a thought written in Paris
    // was recorded as having happened nowhere.
    const stamped = await withLocation({ content, capturedAt: nextSeq() });
    setTextNotes(prev => [...prev, stamped]);
  }, [nextSeq]);

  /**
   * Handle audio recording complete
   */
  const handleAudioComplete = async (recording) => {
    // Append rather than replace: recording a second voice note used to
    // silently discard the first.
    //
    // Stamped where it was recorded. Somebody who recorded their grandmother in Paris
    // had, as far as the timeline was concerned, been nowhere.
    const stamped = await withLocation({ ...recording, capturedAt: nextSeq() });
    setAudioRecordings(prev => [...prev, stamped]);
    setShowAudioRecorder(false);
  };

  // Show camera full screen
  if (showCamera) {
    return (
      <Modal visible={visible} animationType="slide">
        <CameraCapture
          onCapture={handleCameraCapture}
          onClose={() => setShowCamera(false)}
          onDone={() => setShowCamera(false)}
          captureCount={attachedMedia.length}
          primaryColor={primaryColor}
        />
      </Modal>
    );
  }

  // Show audio recorder full screen
  if (showAudioRecorder) {
    return (
      <Modal visible={visible} animationType="slide">
        <SafeAreaView style={styles.audioRecorderContainer}>
          <View style={styles.audioRecorderHeader}>
            <TouchableOpacity onPress={() => setShowAudioRecorder(false)}>
              <Ionicons name="close" size={28} color={palette.textStrong} />
            </TouchableOpacity>
            <Text style={styles.audioRecorderTitle}>Voice Recording</Text>
            <View style={{ width: 28 }} />
          </View>
          <AudioRecorder
            onRecordingComplete={handleAudioComplete}
            onCancel={() => setShowAudioRecorder(false)}
            primaryColor={primaryColor}
          />
        </SafeAreaView>
      </Modal>
    );
  }

  return (
    <Modal visible={visible} animationType="slide">
      <SafeAreaView style={styles.container}>
        <KeyboardAvoidingView
          style={styles.container}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity style={styles.headerButton} onPress={handleClose}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <Text style={styles.headerTitle}>
              {entry ? 'Edit Entry' : 'New Entry'}
            </Text>
            <TouchableOpacity
              style={[
                styles.saveButton,
                { backgroundColor: hasContent ? primaryColor : palette.line },
              ]}
              onPress={handleSave}
              disabled={!hasContent || isSaving}
            >
              <Text style={[
                styles.saveText,
                !hasContent && styles.saveTextDisabled,
              ]}>
                {isSaving ? 'Saving...' : 'Save'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Content */}
          <ScrollView
            style={styles.content}
            contentContainerStyle={styles.contentContainer}
            keyboardShouldPersistTaps="handled"
          >
            {/* Text input */}
            <TextInput
              ref={textInputRef}
              style={styles.textInput}
              placeholder="What's on your mind?"
              placeholderTextColor={palette.textMuted}
              value={text}
              onChangeText={setText}
              multiline
              textAlignVertical="top"
              autoFocus
            />

            {/* Attached media */}
            {attachedMedia.length > 0 && (
              <View style={styles.attachedMediaContainer}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  {attachedMedia.map((media, index) => (
                    <AttachedMediaPreview
                      key={media.uri || index}
                      media={media}
                      onRemove={handleRemoveMedia}
                    />
                  ))}
                </ScrollView>
              </View>
            )}

            {/* Audio attachments -- a session can hold several voice notes */}
            {audioRecordings.map((rec, index) => (
              <AudioAttachment
                key={rec.localId || rec.uri || index}
                recording={rec}
                onRemove={() =>
                  setAudioRecordings(prev => prev.filter((_, i) => i !== index))
                }
                onPlay={() => {/* TODO: Play audio */}}
                primaryColor={primaryColor}
              />
            ))}

            {/* Typed notes captured in sequence with the other captures */}
            {textNotes.map((note, index) => (
              <View key={`note-${index}`} style={styles.textNote}>
                <Ionicons name="document-text-outline" size={18} color={primaryInk} />
                <Text style={styles.textNoteContent} numberOfLines={3}>
                  {note.content}
                </Text>
                <TouchableOpacity
                  onPress={() => setTextNotes(prev => prev.filter((_, i) => i !== index))}
                >
                  <Ionicons name="close-circle" size={22} color={palette.danger} />
                </TouchableOpacity>
              </View>
            ))}

            {/* Location display */}
            {selectedLocation && (
              <View style={styles.locationContainer}>
                <LocationDisplay
                  location={selectedLocation}
                  onPress={() => setShowLocationPicker(true)}
                  onRemove={() => setSelectedLocation(null)}
                  primaryColor={primaryColor}
                />
                {/* Who can see the exact coordinates */}
                <View style={styles.sharingRow}>
                  <Text style={styles.sharingLabel}>Share exact location with</Text>
                  <View style={styles.sharingOptions}>
                    {Object.values(LocationSharingOptions).map((level) => {
                      const cfg = LOCATION_SHARING_CONFIG[level];
                      const active = locationSharing === level;
                      return (
                        <TouchableOpacity
                          key={level}
                          style={[
                            styles.sharingChip,
                            active && { backgroundColor: primaryColor + '20', borderColor: primaryColor },
                          ]}
                          onPress={() => setLocationSharing(level)}
                        >
                          <Ionicons
                            name={cfg.icon}
                            size={14}
                            color={active ? primaryInk : palette.textMuted}
                          />
                          <Text style={[styles.sharingChipText, active && { color: primaryInk }]}>
                            {cfg.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              </View>
            )}

            {/*
              098 T027 (FR-007, FR-010, US3 Acceptance Scenarios 1/5/6): the author's own guess
              row, in the same slot a real place would otherwise show -- never alongside one.
              `entry?.locationGuess` is read straight off the live `entry` prop, never through
              `selectedLocation`/local state, so there is nothing here to go stale offline
              (data-model.md: "Shown, never stored on the phone") and nothing for a non-author
              viewer to see (097's own contract already keeps the field off their response
              entirely -- see `LocationGuessRow.js`'s own header).

              098 T025/T026: confirm/change/remove are now wired to real handlers, each a
              direct Hub call (see each handler's own comment above). `guessDismissed` is this
              session's own "acted on it already" flag -- confirm and change also set
              `selectedLocation`, which alone would hide this row via the `!selectedLocation`
              check below, but `guessDismissed` is still read explicitly so "remove" (which sets
              no real place) hides the row too.
            */}
            {!selectedLocation && entry?.locationGuess && !guessDismissed && (
              <View style={styles.locationContainer}>
                <LocationGuessRow
                  guess={entry.locationGuess}
                  onConfirm={handleGuessConfirm}
                  onChange={handleGuessChange}
                  onRemove={handleGuessRemove}
                />
              </View>
            )}
          </ScrollView>

          {/* Bottom toolbar */}
          <View style={styles.toolbar}>
            <View style={styles.toolbarActions}>
              <TouchableOpacity
                style={styles.toolbarButton}
                onPress={() => setShowCamera(true)}
              >
                <Ionicons name="camera-outline" size={24} color={primaryInk} />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.toolbarButton}
                onPress={handlePickMedia}
              >
                <Ionicons name="images-outline" size={24} color={primaryInk} />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.toolbarButton}
                onPress={() => setShowAudioRecorder(true)}
              >
                <Ionicons name="mic-outline" size={24} color={primaryInk} />
              </TouchableOpacity>

              {/* Text note. The toolbar had photo, gallery, audio and location
                  but no way to add a note mid-sequence -- the only text was the
                  field at the top, which always sorts first. */}
              <TouchableOpacity
                style={styles.toolbarButton}
                onPress={() => setShowTextNoteInput(true)}
              >
                <Ionicons name="text-outline" size={24} color={primaryInk} />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.toolbarButton}
                onPress={() => setShowLocationPicker(true)}
              >
                <Ionicons 
                  name={selectedLocation ? "location" : "location-outline"} 
                  size={24} 
                  color={selectedLocation ? primaryInk : primaryColor} 
                />
              </TouchableOpacity>
            </View>

            <VisibilitySelector
              value={visibility}
              onChange={setVisibility}
              primaryColor={primaryColor}
              narratorName={entry?.narratorName || null}
              offerCloseFamily={!entry}
            />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>

      {/* Location Picker Modal */}
      <LocationPicker
        visible={showLocationPicker}
        onClose={() => setShowLocationPicker(false)}
        onSelect={setSelectedLocation}
        initialLocation={selectedLocation}
        primaryColor={primaryColor}
      />

      {/*
        098 T025 (FR-008, Acceptance Scenario 3): the guess's own "change" picker -- a full
        page, not a pop-up (`fullScreen`, matching `CaptureScreen.js`'s own usage at its own
        Place row). A separate instance from the ordinary picker above: that one only ever
        updates local state for the normal Save flow, while this one's own `onSelect`
        (`handleGuessLocationSelected`) commits straight to the server on Done.
      */}
      <LocationPicker
        visible={showGuessLocationPicker}
        fullScreen
        initialLocation={
          entry?.locationGuess
            ? { lat: entry.locationGuess.lat, lng: entry.locationGuess.lng, name: entry.locationGuess.name }
            : null
        }
        onSelect={handleGuessLocationSelected}
        onClose={() => setShowGuessLocationPicker(false)}
        accessToken={accessToken}
        primaryColor={primaryColor}
      />

      {/* Text note input. Deliberately a light sheet rather than a full screen:
          adding a note between two photos should not feel like leaving the
          capture session. */}
      <Modal visible={showTextNoteInput} transparent animationType="fade">
        <View style={styles.noteOverlay}>
          <View style={styles.noteSheet}>
            <Text style={styles.noteTitle}>Add a note</Text>
            <TextInput
              style={styles.noteInput}
              value={pendingNote}
              onChangeText={setPendingNote}
              placeholder="What's happening?"
              placeholderTextColor={palette.placeholderCompose}
              multiline
              autoFocus
            />
            <View style={styles.noteActions}>
              <TouchableOpacity
                style={styles.noteCancel}
                onPress={() => { setPendingNote(''); setShowTextNoteInput(false); }}
              >
                <Text style={styles.noteCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.noteAdd,
                  { backgroundColor: primaryColor },
                  !pendingNote.trim() && styles.noteAddDisabled,
                ]}
                disabled={!pendingNote.trim()}
                onPress={() => {
                  handleAddTextNote(pendingNote);
                  setPendingNote('');
                  setShowTextNoteInput(false);
                }}
              >
                <Text style={styles.noteAddText}>Add</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </Modal>
  );
};

const useStyles = makeStyles((p) => ({
  container: {
    flex: 1,
    backgroundColor: p.surface,
  },

  // Typed note preview in the attachment list
  textNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
    marginTop: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: p.fillWeb,
  },

  textNoteContent: {
    flex: 1,
    fontSize: 14,
    color: p.textLabel,
  },

  // Text note input sheet
  noteOverlay: {
    flex: 1,
    backgroundColor: p.overlayLight,
    justifyContent: 'center',
    padding: 24,
  },

  noteSheet: {
    backgroundColor: p.surface,
    borderRadius: 16,
    padding: 20,
    gap: 14,
  },

  noteTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: p.textLabel,
  },

  noteInput: {
    minHeight: 96,
    maxHeight: 200,
    fontSize: 16,
    color: p.textLabel,
    textAlignVertical: 'top',
  },

  noteActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },

  noteCancel: {
    paddingVertical: 10,
    paddingHorizontal: 18,
  },

  noteCancelText: {
    fontSize: 15,
    fontWeight: '600',
    color: p.textMuted,
  },

  noteAdd: {
    paddingVertical: 10,
    paddingHorizontal: 22,
    borderRadius: 20,
  },

  noteAddDisabled: {
    opacity: 0.4,
  },

  noteAddText: {
    fontSize: 15,
    fontWeight: '700',
    color: p.onPrimary,
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: p.line,
  },
  headerButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: p.textStrong,
  },
  cancelText: {
    fontSize: 16,
    color: p.accentText,
  },
  saveButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 16,
  },
  saveText: {
    fontSize: 15,
    fontWeight: '600',
    color: p.onPrimary,
  },
  saveTextDisabled: {
    color: p.textMuted,
  },

  // Content
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: 16,
  },
  textInput: {
    fontSize: 17,
    lineHeight: 24,
    color: p.textStrong,
    minHeight: 150,
    marginBottom: 16,
  },

  // Attached media
  attachedMediaContainer: {
    marginBottom: 16,
  },
  attachedMedia: {
    width: 80,
    height: 80,
    borderRadius: 8,
    marginRight: 8,
    overflow: 'hidden',
  },
  attachedImage: {
    width: '100%',
    height: '100%',
  },
  removeMediaButton: {
    position: 'absolute',
    top: -6,
    right: -6,
    backgroundColor: p.surface,
    borderRadius: 11,
  },

  // Audio attachment
  audioAttachment: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: p.background,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 16,
  },
  audioIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  audioInfo: {
    flex: 1,
    marginLeft: 12,
  },
  audioLabel: {
    fontSize: 15,
    fontWeight: '500',
    color: p.textStrong,
  },
  audioDuration: {
    fontSize: 13,
    color: p.textMuted,
    marginTop: 2,
  },
  audioRemove: {
    marginLeft: 8,
  },

  // Location display
  locationContainer: {
    marginBottom: 16,
  },

  // Location sharing
  sharingRow: {
    marginTop: 8,
  },
  sharingLabel: {
    fontSize: 12,
    color: p.textMuted,
    marginBottom: 6,
  },
  sharingOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  sharingChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.line,
    marginRight: 8,
    marginBottom: 6,
  },
  sharingChipText: {
    fontSize: 12,
    color: p.textMuted,
    marginLeft: 4,
  },

  // Toolbar
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: p.line,
  },
  toolbarActions: {
    flexDirection: 'row',
  },
  toolbarButton: {
    padding: 8,
    marginRight: 8,
  },

  // Visibility selector
  visibilityButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: p.background,
    borderRadius: 16,
  },
  visibilityText: {
    fontSize: 14,
    fontWeight: '500',
    marginHorizontal: 6,
  },
  visibilityOverlay: {
    flex: 1,
    backgroundColor: p.overlayLight,
    justifyContent: 'flex-end',
  },
  visibilityMenu: {
    backgroundColor: p.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 20,
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
  },
  visibilityMenuTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: p.textStrong,
    textAlign: 'center',
    marginBottom: 16,
  },
  visibilityLockedNote: {
    fontSize: 13,
    color: p.textMuted,
    textAlign: 'center',
    marginTop: -10,
    marginBottom: 12,
  },
  visibilityOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  visibilityOptionText: {
    flex: 1,
    fontSize: 16,
    color: p.textStrong,
    marginLeft: 12,
  },

  // Audio recorder container
  audioRecorderContainer: {
    flex: 1,
    backgroundColor: p.surface,
  },
  audioRecorderHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: p.line,
  },
  audioRecorderTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: p.textStrong,
  },
}));

export default JournalComposeModal;
