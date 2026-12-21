/**
 * PlaceMemoryScreen (053 T015, research R5) -- the shared foundation for two entry points this
 * feature names: "I was here too" (US4 1, no prior context beyond a place and a year) and,
 * later, **Answer** (US2, T011) with a locked asker nobody may remove. T016 (US3, "Record a
 * story") is the third, by way of `InterviewModeScreen`, which this task does not touch.
 *
 * **Online only, and deliberately not `JournalComposeModal`** (research R5): that modal saves
 * through the offline queue and has no date or place preset. This screen calls the Hub's create
 * route directly (`JournalApi.createEntry`) and the new memory reaches the offline store by the
 * ordinary pull, same as anything written on the web.
 *
 * Route params:
 *   place           {id, name, location?: {lat, lng}} -- required; shown, never editable. The
 *                   screen is always opened FROM a place, and the memory is always at it.
 *   year            number, optional -- pre-fills the date to 1 January of that year.
 *   lockedPerson    {userId, name}, optional (T011 passes it) -- the asker, always in the
 *                   audience and never removable (contracts/screens.md, "Who can see (answering)").
 *   answersRequestId string, optional (T011 passes it) -- sent through to the create call
 *                   unchanged; nothing here resolves or validates it (that is the Hub's job,
 *                   contracts/api.md).
 *
 * Audience, "Who can see it?" (research R5, contracts/screens.md; 071 T013): the four built-in chips,
 * plus one row, **A group or specific people**, that opens the 058 sheet (`SaveAudienceSheet`) with
 * the locked person as `lockedIds`. The sheet's answer only sets this screen's state; nothing is
 * shared until Save. A group or specific people become a people audience
 * (`custom` + `sharedWith`), always including the locked person (sharing fails closed: they are
 * merged in here too, never trusted to the sheet alone). A word from the sheet is the same as
 * tapping its chip, except with a locked person, where a word cannot be resolved to people on the
 * phone and so is refused with a note rather than quietly narrowing the audience.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Image,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { AudioRecorder } from '../components/media/AudioRecorder';
import { CameraCapture } from '../components/media/CameraCapture';
import { pickMedia, MediaPickerType } from '../components/media/MediaPicker';
import { VideoThumbnail } from '../components/media/VideoThumbnail';
import { VisibilityOptions, VISIBILITY_CONFIG, CUSTOM_VISIBILITY } from '../components/journal/JournalComposeModal';
import { buildContentBlocks } from '../utils/journalBlocks';
import { toDateKey } from '../utils/journalDate';
import JournalApi from '../api/JournalApi';
import MediaApi from '../api/MediaApi';
import SettingsService from '../services/SettingsService';
import SaveAudienceSheet, { peopleCount, AUDIENCE_OPTIONS } from '../components/capture/SaveAudienceSheet';
import { updateMemoryQuestion } from '../services/MemoryQuestionsService';
import { notifyWaitingChanged } from '../services/waitingChanged';
import { useLook } from '../theme/LookProvider';
import { makeStyles } from '../theme/makeStyles';


/** contracts/screens.md, "Not saved". Shown on every failed save, whatever the real error was. */
const SAVE_FAILED_MESSAGE = 'Not saved. Your words are still here.';

const BUILT_IN_CHOICES = Object.values(VisibilityOptions);

export default function PlaceMemoryScreen() {
  const { palette } = useLook();
  const styles = useStyles();
  const navigation = useNavigation();
  const route = useRoute();
  const { user, accessToken } = useAuth();

  const {
    place,
    year,
    lockedPerson = null,
    answersRequestId = null,
  } = route.params || {};

  // The entry-level location every block and media item is stamped with: this screen never
  // offers to change where the memory happened, because it is always the place it was opened
  // from (route params, not state -- there is nothing here to edit).
  const blockLocation = useMemo(() => {
    const lat = place?.location?.lat;
    const lng = place?.location?.lng;
    return lat != null && lng != null ? { lat, lng, name: place?.name } : undefined;
  }, [place]);

  const [text, setText] = useState('');
  const [attachedMedia, setAttachedMedia] = useState([]);
  const [audioRecordings, setAudioRecordings] = useState([]);
  const captureSeqRef = useRef(0);
  const nextSeq = useCallback(() => { captureSeqRef.current += 1; return captureSeqRef.current; }, []);

  const [showCamera, setShowCamera] = useState(false);
  const [showAudioRecorder, setShowAudioRecorder] = useState(false);

  // Pre-filled from the year preset (research R5); never locked the way the place is -- a
  // "year" is a preset, not a fixed fact the way the place itself is.
  const [dateInput, setDateInput] = useState(() =>
    (year ? `${year}-01-01` : toDateKey(new Date())));

  // "Only me" would mean nobody the memory is being shown to actually sees it -- including a
  // locked asker, who contracts/api.md requires stay in the audience. Default away from it
  // whenever there is one.
  const [visibility, setVisibility] = useState(() =>
    (lockedPerson ? VisibilityOptions.FAMILY_FRIENDS : VisibilityOptions.PRIVATE));

  // The hand-picked list: seeded with the locked person, who can never come off it. It is set
  // only by the 058 sheet's "group" / "specific people" answer (071 T013), merged with the locked
  // person again here so a sheet that forgot them can never drop them.
  const lockedIds = useMemo(() => (lockedPerson?.userId ? [lockedPerson.userId] : []), [lockedPerson]);
  const [pickedPeopleIds, setPickedPeopleIds] = useState(lockedIds);
  // Close family (065) is no chip here: the sheet hands it up as a named kind, sent as such.
  const [audienceKind, setAudienceKind] = useState(null);
  const [showAudienceSheet, setShowAudienceSheet] = useState(false);
  const [audienceNote, setAudienceNote] = useState(null);

  // The sheet's answer only sets this screen's state: nothing is saved or shared until Save.
  const handleAudienceChosen = useCallback((choice) => {
    setShowAudienceSheet(false);
    setAudienceNote(null);
    if (typeof choice === 'string' || choice?.audienceKind) {
      if (lockedIds.length > 0) {
        // A word cannot be turned into people on the phone (above), so it cannot be merged with
        // the locked person; say so rather than quietly narrowing or widening the audience.
        setAudienceNote(`${lockedPerson?.name || 'This person'} stays in. To add others, choose a group or specific people.`);
        return;
      }
      if (typeof choice === 'string') {
        setVisibility(choice);
        setAudienceKind(null);
      } else {
        setAudienceKind(choice.audienceKind);
      }
      setPickedPeopleIds([]);
      return;
    }
    if (Array.isArray(choice?.sharedWith) && choice.sharedWith.length > 0) {
      setAudienceKind(null);
      setPickedPeopleIds([...new Set([...choice.sharedWith, ...lockedIds])]);
    }
  }, [lockedIds, lockedPerson]);

  const [isSaving, setIsSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  const hasContent = text.trim().length > 0 || attachedMedia.length > 0 || audioRecordings.length > 0;

  const handlePickMedia = useCallback(async () => {
    try {
      const result = await pickMedia({
        mediaType: MediaPickerType.ALL,
        allowMultiple: true,
        maxSelection: 10 - attachedMedia.length,
      });
      if (result) {
        const picked = Array.isArray(result) ? result : [result];
        setAttachedMedia((prev) => [
          ...prev,
          ...picked.map((m) => ({ ...m, capturedAt: nextSeq() })),
        ]);
      }
    } catch (error) {
      console.warn('[PlaceMemoryScreen] pick media failed', error?.message);
    }
  }, [attachedMedia.length, nextSeq]);

  const handleCameraCapture = useCallback((media) => {
    setAttachedMedia((prev) => [...prev, { ...media, capturedAt: nextSeq() }]);
  }, [nextSeq]);

  const handleRemoveMedia = useCallback((media) => {
    setAttachedMedia((prev) => prev.filter((m) => m.uri !== media.uri));
  }, []);

  const handleAudioComplete = useCallback((recording) => {
    setAudioRecordings((prev) => [...prev, { ...recording, capturedAt: nextSeq() }]);
    setShowAudioRecorder(false);
  }, [nextSeq]);

  const handleRemoveAudio = useCallback((index) => {
    setAudioRecordings((prev) => prev.filter((_, i) => i !== index));
  }, []);

  // Whole-branch review, Critical: every other entry-creation path on this phone uploads its
  // media BEFORE building the wire copy (`JournalService._queueMediaBlockForUpload`,
  // `SyncEngine._planEntryMedia`) -- this screen never did, because it is the one path with no
  // offline queue to catch an unsent attachment (online only, research R5). A saved photo,
  // video or voice recording posted nothing but a bare device `file://` path, which the Hub's
  // `MediaInfoRequest` cannot bind at all (`Id` and `Url` are both required, non-nullable
  // strings) -- the create 400s on every save with an attachment. Uploaded here, one call per
  // item through `MediaApi.uploadMedia`, the same pattern `InterviewModeScreen`'s own
  // `handleStopRecording`/`handleAddPhoto` already use: the result's `id`/`url` ride on the
  // same item, and `journalBlocks.blocksFromComposer` emits a media item by that server address
  // instead of its device path the moment it sees one (053 review-fix).
  const uploadAttachment = useCallback(async (item, type) => {
    const uploaded = await MediaApi.uploadMedia({
      localUri: item.uri,
      type,
      width: item.width,
      height: item.height,
      duration: item.duration,
      photoMetadata: item.photoMetadata,
    });
    return { ...item, id: uploaded.mediaId, url: uploaded.url };
  }, []);

  const handleSave = useCallback(async () => {
    if (!hasContent || isSaving) return;
    setIsSaving(true);
    setSaveFailed(false);

    try {
      // Left as local variables, never written back to `attachedMedia`/`audioRecordings`
      // state: a failed upload must leave every word, photo and recording exactly as the
      // screen already had them (same rule the `catch` below keeps for a failed create).
      const uploadedMedia = await Promise.all(
        attachedMedia.map((m) => uploadAttachment(m, m.type === 'video' ? 'video' : 'image')),
      );
      const uploadedAudio = await Promise.all(
        audioRecordings.map((a) => uploadAttachment(a, 'audio')),
      );

      const contentBlocks = buildContentBlocks({
        text,
        attachedMedia: uploadedMedia,
        audioRecordings: uploadedAudio,
        textNotes: [],
        blockLocation,
        mediaLocation: () => blockLocation,
      });

      const journalId = await SettingsService.getOrCreateDefaultJournal(user?.id ?? null);
      const usingCustomAudience = pickedPeopleIds.length > 0;
      const namedKind = !usingCustomAudience && audienceKind;

      const entry = {
        journalId,
        date: dateInput,
        contentBlocks,
        visibility: usingCustomAudience ? CUSTOM_VISIBILITY : (namedKind ? VisibilityOptions.PRIVATE : visibility),
        ...(namedKind ? { pendingAudienceKind: namedKind } : {}),
        ...(usingCustomAudience ? { sharedWith: pickedPeopleIds } : {}),
        location: blockLocation,
        ...(answersRequestId ? { answersRequestId } : {}),
      };

      // Online, direct to the Hub (research R5) -- never the offline queue
      // (`JournalRepository.createEntry`/`JournalService`), which is what every other entry
      // creation on this phone goes through. The new memory reaches the device's own offline
      // store by the ordinary pull, same as anything written on the web.
      const result = await JournalApi.createEntry(entry);

      if (answersRequestId) {
        // contracts/api.md: the create's own `201` normally also marks the question fulfilled;
        // `answeredRequest: false` means it did not, and the app's own job is the PUT, with the
        // entry just created as `memoryId`.
        if (result?.data?.answeredRequest === false) {
          try {
            await updateMemoryQuestion(answersRequestId, { status: 'fulfilled', memoryId: result?.serverId }, accessToken);
          } catch (markError) {
            // The memory itself is already saved -- the question staying "pending" a little
            // longer is the narrower failure, and the next read of it tries the PUT again
            // rather than losing the memory just written.
            console.warn('[PlaceMemoryScreen] marking the question fulfilled failed', markError?.message);
          }
        }
        // 039 SC-006, carried here by T011: something that waits for the person changed, so
        // every mounted "Waiting for you"/"For you" list (Home, Requests) reads again and this
        // question leaves "pending" there too.
        notifyWaitingChanged();
      }

      navigation.goBack();
    } catch (error) {
      console.warn('[PlaceMemoryScreen] save failed', error?.message);
      // Keeps every word, photo and recording on screen (research/acceptance): a failed save
      // never navigates away and never clears state. Only `isSaving`/`saveFailed` change.
      setSaveFailed(true);
    } finally {
      setIsSaving(false);
    }
  }, [
    hasContent, isSaving, text, attachedMedia, audioRecordings, blockLocation, user?.id,
    pickedPeopleIds, audienceKind, dateInput, visibility, answersRequestId, navigation, accessToken,
    uploadAttachment,
  ]);

  const handleClose = useCallback(() => navigation.goBack(), [navigation]);

  if (showCamera) {
    return (
      <CameraCapture
        onCapture={handleCameraCapture}
        onClose={() => setShowCamera(false)}
        onDone={() => setShowCamera(false)}
        captureCount={attachedMedia.length}
        primaryColor={palette.primary}
      />
    );
  }

  if (showAudioRecorder) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.audioRecorderHeader}>
          <TouchableOpacity onPress={() => setShowAudioRecorder(false)} testID="place-memory-audio-close">
            <Ionicons name="close" size={28} color={palette.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Voice Recording</Text>
          <View style={{ width: 28 }} />
        </View>
        <AudioRecorder
          onRecordingComplete={handleAudioComplete}
          onCancel={() => setShowAudioRecorder(false)}
          primaryColor={palette.primary}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <TouchableOpacity onPress={handleClose} style={styles.headerButton} testID="place-memory-cancel">
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>{place?.name || 'New memory'}</Text>
          <TouchableOpacity
            testID="place-memory-save"
            style={[styles.saveButton, { backgroundColor: hasContent ? palette.primary : palette.line }]}
            onPress={handleSave}
            disabled={!hasContent || isSaving}
          >
            {isSaving
              ? <ActivityIndicator color={palette.onPrimary} size="small" />
              : <Text style={[styles.saveText, !hasContent && styles.saveTextDisabled]}>Save</Text>}
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer} keyboardShouldPersistTaps="handled">
          {saveFailed && (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText} testID="place-memory-error">{SAVE_FAILED_MESSAGE}</Text>
              <TouchableOpacity onPress={handleSave} testID="place-memory-retry">
                <Text style={styles.retryText}>Try again</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Place -- always the place this screen was opened from, never editable. */}
          <View style={styles.row}>
            <Ionicons name="location" size={18} color={palette.primaryText} />
            <Text style={styles.placeName} testID="place-memory-place-name">{place?.name}</Text>
          </View>

          {/* Date -- pre-filled from the year preset, free to adjust. */}
          <View style={styles.row}>
            <Ionicons name="calendar-outline" size={18} color={palette.primaryText} />
            <TextInput
              testID="place-memory-date-input"
              style={styles.dateInput}
              value={dateInput}
              onChangeText={setDateInput}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={palette.textSecondary}
            />
          </View>

          <TextInput
            testID="place-memory-text-input"
            style={styles.textInput}
            placeholder="What do you remember?"
            placeholderTextColor={palette.textSecondary}
            value={text}
            onChangeText={setText}
            multiline
            textAlignVertical="top"
          />

          {attachedMedia.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.mediaRow}>
              {attachedMedia.map((media, index) => (
                <View key={media.uri || index} style={styles.attachedMedia}>
                  {media.type === 'video' ? (
                    <VideoThumbnail videoUri={media.uri} duration={media.duration} width={72} height={72} />
                  ) : (
                    <Image source={{ uri: media.uri }} style={styles.attachedImage} resizeMode="cover" />
                  )}
                  <TouchableOpacity
                    testID={`place-memory-remove-media-${index}`}
                    style={styles.removeMediaButton}
                    onPress={() => handleRemoveMedia(media)}
                  >
                    <Ionicons name="close-circle" size={20} color={palette.danger} />
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
          )}

          {audioRecordings.map((rec, index) => (
            <View key={rec.localId || rec.uri || index} style={styles.audioAttachment}>
              <Ionicons name="mic" size={18} color={palette.primaryText} />
              <Text style={styles.audioLabel}>Voice recording</Text>
              <TouchableOpacity testID={`place-memory-remove-audio-${index}`} onPress={() => handleRemoveAudio(index)}>
                <Ionicons name="close-circle" size={20} color={palette.danger} />
              </TouchableOpacity>
            </View>
          ))}

          <View style={styles.toolbar}>
            <TouchableOpacity testID="place-memory-camera-button" style={styles.toolbarButton} onPress={() => setShowCamera(true)}>
              <Ionicons name="camera-outline" size={24} color={palette.primaryText} />
            </TouchableOpacity>
            <TouchableOpacity testID="place-memory-gallery-button" style={styles.toolbarButton} onPress={handlePickMedia}>
              <Ionicons name="images-outline" size={24} color={palette.primaryText} />
            </TouchableOpacity>
            <TouchableOpacity testID="place-memory-audio-button" style={styles.toolbarButton} onPress={() => setShowAudioRecorder(true)}>
              <Ionicons name="mic-outline" size={24} color={palette.primaryText} />
            </TouchableOpacity>
          </View>

          {/* "Who can see it?" (research R5, contracts/screens.md): the four built-in chips, then
              the row below for a group or specific people.
              With a locked person, every built-in chip is inert: a word cannot be resolved to
              people on the phone, and the backend REJECTS an audience that leaves the asker
              out (`asker_not_in_audience`), so the only audience saved in that mode is a people
              list with the asker in it, chosen through the row. Disabling the chips stops them
              looking tappable while doing nothing. */}
          <Text style={styles.sectionTitle}>Who can see it?</Text>
          <View style={styles.visibilityRow}>
            {BUILT_IN_CHOICES.map((choice) => {
              const disabled = !!lockedPerson;
              const active = visibility === choice && pickedPeopleIds.length === 0 && !audienceKind;
              return (
                <TouchableOpacity
                  key={choice}
                  testID={`place-memory-visibility-${choice}`}
                  style={[
                    styles.visibilityChip,
                    active && styles.visibilityChipActive,
                    disabled && styles.visibilityChipDisabled,
                  ]}
                  disabled={disabled}
                  onPress={() => {
                    setVisibility(choice);
                    setAudienceKind(null);
                    setAudienceNote(null);
                    // Picking a built-in gives up the hand-picked list, except for the person
                    // who is never allowed to leave it.
                    setPickedPeopleIds(lockedPerson?.userId ? [lockedPerson.userId] : []);
                  }}
                >
                  <Text style={[styles.visibilityChipText, active && styles.visibilityChipTextActive]}>
                    {VISIBILITY_CONFIG[choice].label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {lockedPerson?.userId && (
            <View style={styles.personRow} testID="place-memory-locked-person">
              <Text style={styles.personName}>{lockedPerson.name || 'This person'}</Text>
              <Text style={styles.lockedNote}>Can&apos;t be removed</Text>
            </View>
          )}

          {/* 071: one row replaces "Add people". The 058 sheet reads the person's groups and
              connections itself; its answer only sets this screen's choice. */}
          <TouchableOpacity
            testID="place-memory-audience-row"
            style={styles.audienceRow}
            onPress={() => setShowAudienceSheet(true)}
          >
            <Ionicons name="people-circle-outline" size={18} color={palette.primaryText} />
            <Text style={styles.addPeopleText}>A group or specific people</Text>
            {(audienceKind || pickedPeopleIds.length > lockedIds.length) && (
              <Text style={styles.audienceChosen} testID="place-memory-audience-chosen">
                {audienceKind
                  ? AUDIENCE_OPTIONS.find((o) => o.value === audienceKind)?.label ?? audienceKind
                  : peopleCount(pickedPeopleIds.length)}
              </Text>
            )}
            <Ionicons name="chevron-forward" size={16} color={palette.textSecondary} style={!(audienceKind || pickedPeopleIds.length > lockedIds.length) && styles.chevronPushed} />
          </TouchableOpacity>

          {audienceNote && (
            <Text style={styles.lockedNote} testID="place-memory-audience-note">{audienceNote}</Text>
          )}

          <View style={{ height: 40 }} />
        </ScrollView>
      </KeyboardAvoidingView>

      <SaveAudienceSheet
        visible={showAudienceSheet}
        // Opens ticked with what the chips show: the named kind or the word. Nothing is ticked
        // for chosen people (or a locked asker's list), never the sheet's own Close family default.
        preSelected={pickedPeopleIds.length > 0 ? null : audienceKind ?? visibility}
        onChoose={handleAudienceChosen}
        onDismiss={() => setShowAudienceSheet(false)}
        lockedIds={lockedIds}
      />
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  container: { flex: 1, backgroundColor: p.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: p.lineGrey,
    backgroundColor: p.surface,
  },
  headerButton: { padding: 4 },
  headerTitle: { fontSize: 17, fontWeight: '600', color: p.text, flex: 1, textAlign: 'center' },
  cancelText: { fontSize: 16, color: p.primaryText },
  saveButton: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 16 },
  saveText: { fontSize: 15, fontWeight: '600', color: p.onPrimary },
  saveTextDisabled: { color: p.textSecondary },
  content: { flex: 1 },
  contentContainer: { padding: 16 },
  errorBanner: { marginBottom: 12 },
  errorText: { fontSize: 14, fontWeight: '600', color: p.dangerStrong },
  retryText: { fontSize: 14, fontWeight: '600', color: p.primaryText, marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  placeName: { fontSize: 16, fontWeight: '600', color: p.text },
  dateInput: { fontSize: 15, color: p.text, flex: 1 },
  textInput: { fontSize: 16, lineHeight: 22, color: p.text, minHeight: 120, marginBottom: 16 },
  mediaRow: { marginBottom: 12 },
  attachedMedia: { width: 72, height: 72, borderRadius: 8, marginRight: 8, overflow: 'hidden' },
  attachedImage: { width: '100%', height: '100%' },
  removeMediaButton: { position: 'absolute', top: -4, right: -4, backgroundColor: p.surface, borderRadius: 10 },
  audioAttachment: {
    flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, backgroundColor: p.chipFill,
    borderRadius: 10, marginBottom: 8,
  },
  audioLabel: { flex: 1, fontSize: 14, color: p.text },
  toolbar: { flexDirection: 'row', gap: 16, marginBottom: 20 },
  toolbarButton: { padding: 8 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: p.text, marginBottom: 8 },
  visibilityRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  visibilityChip: {
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, backgroundColor: p.chipFill,
    borderWidth: 1, borderColor: p.lineGrey,
  },
  visibilityChipActive: { backgroundColor: `${p.primary}20`, borderColor: p.primary },
  visibilityChipDisabled: { opacity: 0.4 },
  visibilityChipText: { fontSize: 13, color: p.textSecondary, fontWeight: '500' },
  visibilityChipTextActive: { color: p.primaryText, fontWeight: '700' },
  personRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10,
    paddingHorizontal: 12, backgroundColor: p.backgroundBlue, borderRadius: 10, marginBottom: 6,
  },
  personName: { fontSize: 14, color: p.text },
  lockedNote: { fontSize: 12, color: p.textSecondary, fontStyle: 'italic' },
  audienceRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10, paddingVertical: 6 },
  chevronPushed: { marginLeft: 'auto' },
  audienceChosen: { fontSize: 13, color: p.textSecondary, marginLeft: 'auto' },
  addPeopleText: { fontSize: 14, color: p.primaryText, fontWeight: '600' },
  audioRecorderHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16,
    paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.lineGrey,
  },
}));
