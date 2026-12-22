/**
 * AddEventMemoryScreen (070 T049) -- the full-screen "Add a memory" for an event (picture a-p-add).
 *
 * Route params: { eventId, event }.
 *
 * Online only, like PlaceMemoryScreen (R6): words or media are created as a PRIVATE memory dated the
 * event's calendar day through `JournalApi.createEntry` (media first through `MediaApi.uploadMedia`),
 * then `EventsApi.addEventMemories` keeps it, and every ticked saved memory, with the event. Nothing
 * is shared except through the event. The created memory's id is kept in a ref: if the add fails the
 * page says so, keeps the text, and a retry adds the link to the same memory, never a second one.
 *
 * "Saved that day" (R18) is the server period call for the author's own memories dated the event's
 * day, minus those the preview reports `alreadyKept`. The period response carries no sealed mark
 * (T012b), so the server's 400 `sealed_memory` on add is the guard.
 *
 * "Choose people" is the event's host and guests as the event object gives them, not the author's
 * connections; removed guests and the author are left out.
 *
 * After a successful add: navigation.replace('EventMemories', { eventId, event, highlightEntryId })
 * when that route is registered, otherwise goBack.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Image, ActivityIndicator,
  KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { pickMedia, MediaPickerType } from '../components/media/MediaPicker';
import { AudioRecorder } from '../components/media/AudioRecorder';
import { VideoThumbnail } from '../components/media/VideoThumbnail';
import { buildContentBlocks } from '../utils/journalBlocks';
import { toDateKey } from '../utils/journalDate';
import { formatEventTime, memoryPhotos } from '../data/eventsData';
import JournalApi from '../api/JournalApi';
import MediaApi from '../api/MediaApi';
import { EventsApi } from '../api';
import SettingsService from '../services/SettingsService';
import { getPeriod } from '../services/JournalCalendarService';
import {
  ADD_PAGE_TITLE, ADD_PLACEHOLDER, ADD_MEDIA_BUTTON, ADD_SAVED_HEADING, ADD_WHO_CAN_SEE,
  AUDIENCE_EVERYONE_INVITED, AUDIENCE_ONLY_ME, AUDIENCE_CHOOSE_PEOPLE, ADD_FAILED_TEXT,
  ADD_SEALED_TEXT, ADD_SAVED_LOAD_FAILED_TEXT, ADD_PREVIEW_FAILED_TEXT, MEMORY_ADD_TO_EVENT, ADD_RECORD_BUTTON, ADD_VOICE_LABEL,
  ADD_FAILED_SHORT_TEXT, ADD_NOT_A_GUEST_TEXT, ADD_GUESTS_UNAVAILABLE_TEXT,
  moreWillSeeText,
} from '../components/events/eventMemoryWording';
import { useLook } from '../theme/LookProvider';
import { makeStyles } from '../theme/makeStyles';

const AUDIENCES = [
  { value: 'everyone_invited', label: AUDIENCE_EVERYONE_INVITED },
  { value: 'only_me', label: AUDIENCE_ONLY_ME },
  { value: 'chosen', label: AUDIENCE_CHOOSE_PEOPLE },
];

const firstWords = (memory) => {
  const block = (memory.contentBlocks || []).find((b) => b.type === 'text' && b.content);
  return (block?.content || '').trim().split('\n')[0].slice(0, 80);
};

export default function AddEventMemoryScreen() {
  const { palette } = useLook();
  const styles = useStyles();
  const navigation = useNavigation();
  const route = useRoute();
  const { user, accessToken } = useAuth();
  const { eventId, event } = route.params || {};
  const meId = user?.id ?? null;

  // The event's calendar day. The Hub sends a civil `yyyy-MM-dd`, which toDateKey keeps verbatim
  // (never `new Date(...)`: that reads it as UTC midnight and shifts the day west of Greenwich).
  const day = useMemo(() => toDateKey(event?.date), [event?.date]);

  // Host and guests, in that order; never the author, never a removed guest.
  const people = useMemo(() => {
    const seen = new Set();
    const list = [];
    const add = (p) => {
      if (!p?.id || p.id === meId || seen.has(p.id)) return;
      seen.add(p.id);
      list.push({ id: p.id, name: p.name || 'Guest' });
    };
    add(event?.host);
    (event?.guests || []).filter((g) => !g.removed && g.status !== 'removed').forEach(add);
    return list;
  }, [event, meId]);

  const [text, setText] = useState('');
  const [attachedMedia, setAttachedMedia] = useState([]);
  const [audioRecordings, setAudioRecordings] = useState([]);
  const [showRecorder, setShowRecorder] = useState(false);
  const [audience, setAudience] = useState('everyone_invited');
  const [chosenIds, setChosenIds] = useState([]);
  const [saved, setSaved] = useState([]);           // offered saved memories
  const [savedFailed, setSavedFailed] = useState(false);
  const [ticked, setTicked] = useState([]);
  const [newly, setNewly] = useState({});           // entryId -> newlySeeing under the current choice
  const [previewFailed, setPreviewFailed] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState(null);

  const createdIdRef = useRef(null);
  const uploadedRef = useRef({});
  const allIdsRef = useRef([]);

  // On opening: the period call, then the preview with "everyone invited" for `alreadyKept`.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const period = await getPeriod(accessToken, { authorIds: [meId], from: day, to: day, precision: 'month' });
        const own = (period || []).filter((m) => m.serverId && m.date === day);
        if (own.length === 0) { if (!cancelled) setSaved([]); return; }
        const ids = own.map((m) => m.serverId);
        const rows = await EventsApi.previewEventMemories(eventId, { entryIds: ids, audience: 'everyone_invited', chosenIds: [] });
        if (cancelled) return;
        const kept = new Set((rows || []).filter((r) => r.alreadyKept).map((r) => r.entryId));
        allIdsRef.current = ids;
        setSaved(own.filter((m) => !kept.has(m.serverId)));
        setNewly(Object.fromEntries((rows || []).map((r) => [r.entryId, r.newlySeeing || 0])));
      } catch (error) {
        console.warn('[AddEventMemoryScreen] saved memories failed', error?.message);
        if (!cancelled) { setSaved([]); setSavedFailed(true); }
      }
    })();
    return () => { cancelled = true; };
  }, [accessToken, meId, day, eventId]);

  // A changed choice asks again, only for a real choice: everyone invited, or chosen with names.
  const chosenKey = chosenIds.join(',');
  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) { firstRun.current = false; return undefined; }
    const ids = allIdsRef.current;
    if (audience === 'only_me') { setNewly({}); setPreviewFailed(false); return undefined; }
    if (ids.length === 0 || (audience === 'chosen' && chosenIds.length === 0)) { setNewly({}); return undefined; }
    let cancelled = false;
    (async () => {
      try {
        const rows = await EventsApi.previewEventMemories(eventId, { entryIds: ids, audience, chosenIds });
        if (cancelled) return;
        setNewly(Object.fromEntries((rows || []).map((r) => [r.entryId, r.newlySeeing || 0])));
        setPreviewFailed(false);
      } catch (error) {
        console.warn('[AddEventMemoryScreen] preview failed', error?.message);
        if (!cancelled) { setNewly({}); setPreviewFailed(true); }
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audience, chosenKey, eventId]);

  const toggleTick = useCallback((id) => {
    setTicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);
  const toggleChosen = useCallback((id) => {
    setChosenIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  const handlePickMedia = useCallback(async () => {
    try {
      const result = await pickMedia({ mediaType: MediaPickerType.ALL, allowMultiple: true, maxSelection: 10 - attachedMedia.length });
      if (result) {
        const picked = Array.isArray(result) ? result : [result];
        setAttachedMedia((prev) => [...prev, ...picked]);
      }
    } catch (error) {
      console.warn('[AddEventMemoryScreen] pick media failed', error?.message);
    }
  }, [attachedMedia.length]);

  const handleRemoveMedia = useCallback((media) => {
    setAttachedMedia((prev) => prev.filter((m) => m.uri !== media.uri));
  }, []);

  const hasTyped = text.trim().length > 0 || attachedMedia.length > 0 || audioRecordings.length > 0;
  const tickedNow = ticked.filter((id) => saved.some((m) => m.serverId === id));
  const moreCount = audience === 'only_me' ? 0 : tickedNow.reduce((sum, id) => sum + (newly[id] || 0), 0);
  const choiceReady = audience !== 'chosen' || chosenIds.length > 0;
  const previewBlocks = previewFailed && tickedNow.length > 0;
  const canAdd = (hasTyped || tickedNow.length > 0 || Boolean(createdIdRef.current)) && choiceReady && !previewBlocks && !isSaving;

  const handleAdd = useCallback(async () => {
    if (!canAdd) return;
    setIsSaving(true);
    setMessage(null);
    try {
      if (hasTyped && !createdIdRef.current) {
        const upload = async (m, type) => {
          if (!uploadedRef.current[m.uri]) {
            const r = await MediaApi.uploadMedia({
              localUri: m.uri, type, width: m.width, height: m.height, duration: m.duration, photoMetadata: m.photoMetadata,
            });
            uploadedRef.current[m.uri] = { ...m, id: r.mediaId, url: r.url };
          }
          return uploadedRef.current[m.uri];
        };
        const uploaded = [];
        for (const m of attachedMedia) uploaded.push(await upload(m, m.type === 'video' ? 'video' : 'image'));
        const uploadedAudio = [];
        for (const a of audioRecordings) uploadedAudio.push(await upload(a, 'audio'));
        const contentBlocks = buildContentBlocks({
          text, attachedMedia: uploaded, audioRecordings: uploadedAudio, textNotes: [],
        });
        const journalId = await SettingsService.getOrCreateDefaultJournal(user?.id ?? null);
        // Private, dated the event's day: nothing is shared except through the event.
        const result = await JournalApi.createEntry({ journalId, date: day, contentBlocks, visibility: 'private' });
        createdIdRef.current = result?.serverId ?? result?.data?.id ?? null;
      }
      const entryIds = [...(createdIdRef.current ? [createdIdRef.current] : []), ...tickedNow];
      await EventsApi.addEventMemories(eventId, {
        entryIds, audience, chosenIds: audience === 'chosen' ? chosenIds : [],
      });
      const params = { eventId, event, highlightEntryId: entryIds[0] };
      const names = navigation.getState?.()?.routeNames;
      if (names?.includes('EventMemories')) navigation.replace('EventMemories', params);
      else navigation.goBack();
    } catch (error) {
      console.warn('[AddEventMemoryScreen] add failed', error?.message);
      let line;
      if (error?.status === 400 && error?.code === 'sealed_memory') line = ADD_SEALED_TEXT;
      else if (error?.status === 400 && error?.code === 'not_a_guest') line = ADD_NOT_A_GUEST_TEXT;
      else if (error?.status === 503 && error?.code === 'relationships_unavailable') line = ADD_GUESTS_UNAVAILABLE_TEXT;
      else line = hasTyped || createdIdRef.current ? ADD_FAILED_TEXT : ADD_FAILED_SHORT_TEXT;
      setMessage(line);
    } finally {
      setIsSaving(false);
    }
  }, [canAdd, hasTyped, attachedMedia, audioRecordings, text, user?.id, day, tickedNow, eventId, event, audience, chosenIds, navigation]);

  if (showRecorder) {
    return (
      <SafeAreaView style={styles.container}>
        <AudioRecorder
          onRecordingComplete={(rec) => { setAudioRecordings((prev) => [...prev, rec]); setShowRecorder(false); }}
          onCancel={() => setShowRecorder(false)}
          primaryColor={palette.primary}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerButton} testID="add-event-memory-back">
            <Ionicons name="arrow-back" size={24} color={palette.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{ADD_PAGE_TITLE}</Text>
          <View style={styles.headerButton} />
        </View>

        <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer} keyboardShouldPersistTaps="handled">
          <Text style={styles.eventName}>{event?.title}</Text>

          {message && <Text style={styles.errorText} testID="add-event-memory-error">{message}</Text>}

          <TextInput
            testID="add-event-memory-text"
            style={styles.textInput}
            placeholder={ADD_PLACEHOLDER}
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
                  {media.type === 'video'
                    ? <VideoThumbnail videoUri={media.uri} duration={media.duration} width={72} height={72} />
                    : <Image source={{ uri: media.uri }} style={styles.attachedImage} resizeMode="cover" />}
                  <TouchableOpacity style={styles.removeMediaButton} onPress={() => handleRemoveMedia(media)} testID={`add-event-memory-remove-media-${index}`}>
                    <Ionicons name="close-circle" size={20} color={palette.danger} />
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
          )}

          {audioRecordings.map((rec, index) => (
            <View key={rec.uri || index} style={styles.savedRow}>
              <Ionicons name="mic" size={18} color={palette.primaryText} />
              <Text style={styles.savedTitle}>{ADD_VOICE_LABEL}</Text>
              <TouchableOpacity onPress={() => setAudioRecordings((prev) => prev.filter((_, i) => i !== index))} testID={`add-event-memory-remove-audio-${index}`}>
                <Ionicons name="close-circle" size={20} color={palette.danger} />
              </TouchableOpacity>
            </View>
          ))}

          <TouchableOpacity style={styles.mediaButton} onPress={handlePickMedia} testID="add-event-memory-media">
            <Text style={styles.mediaButtonText}>{ADD_MEDIA_BUTTON}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.mediaButton} onPress={() => setShowRecorder(true)} testID="add-event-memory-record">
            <Text style={styles.mediaButtonText}>{ADD_RECORD_BUTTON}</Text>
          </TouchableOpacity>

          {savedFailed && <Text style={styles.noteText}>{ADD_SAVED_LOAD_FAILED_TEXT}</Text>}

          {saved.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>{ADD_SAVED_HEADING}</Text>
              {saved.map((m) => {
                const on = ticked.includes(m.serverId);
                const photo = memoryPhotos(m)[0];
                return (
                  <TouchableOpacity
                    key={m.serverId}
                    style={styles.savedRow}
                    onPress={() => toggleTick(m.serverId)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    testID={`event-memory-saved-${m.serverId}`}
                  >
                    <Ionicons name={on ? 'checkbox' : 'square-outline'} size={24} color={on ? palette.primary : palette.textSecondary} />
                    {photo ? <Image source={{ uri: photo }} style={styles.savedPicture} /> : <View style={styles.savedPicture} />}
                    <Text style={styles.savedTitle} numberOfLines={1}>{firstWords(m)}</Text>
                    <Text style={styles.savedTime}>{formatEventTime(m.createdAt)}</Text>
                  </TouchableOpacity>
                );
              })}
            </>
          )}

          <Text style={styles.sectionTitle}>{ADD_WHO_CAN_SEE}</Text>
          <View style={styles.chipRow}>
            {AUDIENCES.map((a) => {
              const active = audience === a.value;
              return (
                <TouchableOpacity
                  key={a.value}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => setAudience(a.value)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  testID={`add-event-memory-audience-${a.value}`}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{a.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {audience === 'chosen' && people.map((p) => {
            const on = chosenIds.includes(p.id);
            return (
              <TouchableOpacity
                key={p.id}
                style={styles.savedRow}
                onPress={() => toggleChosen(p.id)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                testID={`add-event-memory-person-${p.id}`}
              >
                <Ionicons name={on ? 'checkbox' : 'square-outline'} size={24} color={on ? palette.primary : palette.textSecondary} />
                <Text style={styles.savedTitle}>{p.name}</Text>
              </TouchableOpacity>
            );
          })}

          {moreCount > 0 && <Text style={styles.noteText} testID="add-event-memory-more">{moreWillSeeText(moreCount)}</Text>}
          {previewBlocks && <Text style={styles.noteText}>{ADD_PREVIEW_FAILED_TEXT}</Text>}
        </ScrollView>

        <TouchableOpacity
          style={[styles.addButton, !canAdd && styles.addButtonDisabled]}
          onPress={handleAdd}
          disabled={!canAdd}
          testID="add-event-memory-add"
        >
          {isSaving
            ? <ActivityIndicator color={palette.onPrimary} size="small" />
            : <Text style={styles.addButtonText}>{MEMORY_ADD_TO_EVENT}</Text>}
        </TouchableOpacity>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  container: { flex: 1, backgroundColor: p.surface },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16,
    paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.lineGrey,
  },
  headerButton: { width: 32, padding: 4 },
  headerTitle: { fontSize: 17, fontWeight: '600', color: p.text, flex: 1, textAlign: 'center' },
  content: { flex: 1 },
  contentContainer: { padding: 16 },
  eventName: { fontSize: 16, fontWeight: '700', color: p.text, marginBottom: 12 },
  errorText: { fontSize: 14, fontWeight: '600', color: p.dangerStrong, marginBottom: 12 },
  noteText: { fontSize: 13, color: p.textSecondary, marginBottom: 12 },
  textInput: {
    fontSize: 16, lineHeight: 22, color: p.text, minHeight: 96, marginBottom: 12, padding: 12,
    borderWidth: 1, borderColor: p.lineGrey, borderRadius: 12,
  },
  mediaRow: { marginBottom: 12 },
  attachedMedia: { width: 72, height: 72, borderRadius: 8, marginRight: 8, overflow: 'hidden' },
  attachedImage: { width: '100%', height: '100%' },
  removeMediaButton: { position: 'absolute', top: -4, right: -4, backgroundColor: p.surface, borderRadius: 10 },
  mediaButton: { alignItems: 'center', padding: 14, borderRadius: 12, backgroundColor: p.chipFill, marginBottom: 20 },
  mediaButtonText: { fontSize: 15, fontWeight: '600', color: p.text },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: p.text, marginBottom: 8 },
  savedRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  savedPicture: { width: 52, height: 40, borderRadius: 6, backgroundColor: p.chipFill },
  savedTitle: { flex: 1, fontSize: 15, color: p.text },
  savedTime: { fontSize: 12, color: p.textSecondary },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12, marginTop: 4 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, backgroundColor: p.chipFill, borderWidth: 1, borderColor: p.lineGrey },
  chipActive: { backgroundColor: `${p.primary}20`, borderColor: p.primary },
  chipText: { fontSize: 13, color: p.textSecondary, fontWeight: '500' },
  chipTextActive: { color: p.primaryText, fontWeight: '700' },
  addButton: { margin: 16, padding: 14, borderRadius: 14, alignItems: 'center', backgroundColor: p.primary },
  addButtonDisabled: { backgroundColor: p.line },
  addButtonText: { fontSize: 16, fontWeight: '700', color: p.onPrimary },
}));
