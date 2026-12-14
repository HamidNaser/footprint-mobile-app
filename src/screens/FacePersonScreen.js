/**
 * FacePersonScreen (052 T013) -- one person found in your photos: their name, their faces and
 * their photos. Opened from the list of people (PeopleScreen) with route params `{ personId }`.
 *
 * Meanings kept from the website's `pages/Settings/People/PersonView.jsx` and `PersonPhotos.jsx`:
 *
 * - **How the faces are collected.** There is no "faces of a person" request. The faces are put
 *   together the website's way: a page of the person's photos (`GET /people/{id}/photos`), then each
 *   photo's faces (`GET /media/{mediaId}/faces`, a few at a time), keeping only the faces whose
 *   `personId` is this person and whose `assignment` is `auto` or `confirmed` (a rejected face still
 *   carries the person it is *not*). The website pages through every photo at once; the phone does
 *   one page at a time, and "Show more faces" looks through the next page of photos. A photo whose
 *   faces could not be read is skipped, and the screen says some faces could not be loaded.
 * - **The photos** are their own page-by-page list with the server's cursor ("Show more photos"),
 *   loaded near the screen only (ViewportScrollView + ViewportTile). Tapping one opens it large.
 *   A cursor equal to the one just sent ends the paging instead of repeating the page.
 * - **Fails closed.** A read that fails or comes back in an unexpected shape says it could not
 *   load, with Try again -- never "no faces" or "no photos". Those are said only after a read came
 *   back empty with nothing more to come. A failed page keeps what was shown and Try again resumes
 *   from the same cursor. Photos and faces are never asked for until the person has loaded.
 * - **The person is gone** (a 404 from any read or the rename): a plain message, once, and back to
 *   the list, which reads itself again on focus.
 * - One action at a time (a ref guards second presses), each page read at most once at a time,
 *   everything read again on coming back, and let go at once when someone else signs in. Nothing
 *   is kept on the device. Never a raw server message.
 *
 * Corrections (T015/T016: confirm, not this person, move, split, join, forget) are not built here;
 * the marked places below are where they go. They extend `faces.items` (each face carries its
 * `mediaId`), use `startAction`/`endAction` for their one-at-a-time guard, `report` for what
 * happened, and `reloadFaces`/`reloadPhotos`/`load` to read again what they change.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput, Alert, Platform, ActivityIndicator, Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { getPerson, updatePerson, getPersonPhotos, getMediaFaces } from '../api/PeopleApi';
import { useAuth } from '../context/AuthContext';
import { useBusyWhile } from '../services/busyRegistry';
import FaceTile from '../components/people/FaceTile';
import {
  ADD_NAME_TEXT, CHANGE_NAME_TEXT, NO_NAME_TEXT, YOU_TEXT, SAVE_TEXT, CANCEL_TEXT, NAME_NOT_SAVED_TEXT,
  renamedText,
} from '../components/people/PeopleList';
import DerivativeImage from '../components/media/DerivativeImage';
import { ViewportScrollView, ViewportTile } from '../components/media/ViewportLists';
import { FullScreenMediaViewer } from '../components/journal/FullScreenMediaViewer';

const PRIMARY_COLOR = '#4361ee';
const TEXT_MUTED = '#64748b';
const DANGER = '#dc2626';
const FACE_SIZE = 72;
const COLUMNS = 3;
const PHOTO_SIZE = Math.floor((Dimensions.get('window').width - 32 - 32 - (COLUMNS - 1) * 6) / COLUMNS);

/** Photos per page, for both the photos list and the faces look-through. */
export const PAGE_LIMIT = 30;
/** How many photos' faces are asked for at once (the website's FACE_FETCH_CONCURRENCY). */
const FACE_FETCH_CONCURRENCY = 6;
const ATTRIBUTED = ['auto', 'confirmed'];

// ---- Words --------------------------------------------------------------------------------------

export const PERSON_GONE_TEXT = 'This person is no longer here.';
export const PERSON_LOAD_FAILED_TEXT = "We couldn't load this person just now. Check your connection and try again.";
export const FACES_HEADING = 'Faces';
export const PHOTOS_HEADING = 'Photos';
export const FACES_LOAD_FAILED_TEXT = "We couldn't load the faces just now. Try again.";
export const PHOTOS_LOAD_FAILED_TEXT = "We couldn't load the photos just now. Try again.";
export const SOME_FACES_MISSING_TEXT = "Some faces couldn't be loaded.";
export const NO_FACES_TEXT = 'No faces are listed for this person.';
export const NO_PHOTOS_TEXT = 'No photos are listed for this person.';
export const SHOW_MORE_FACES = 'Show more faces';
export const SHOW_MORE_PHOTOS = 'Show more photos';
export const RETRY_BUTTON = 'Try again';

const photoLabel = (name, takenAtLocal) => {
  const who = name || 'this person';
  return typeof takenAtLocal === 'string' && takenAtLocal.length >= 10
    ? `Photo of ${who}, ${takenAtLocal.slice(0, 10)}`
    : `Photo of ${who}, date unknown`;
};

// ---- Shapes (anything else is a failed read) ----------------------------------------------------

const validPerson = (p) => p && typeof p === 'object' && typeof p.id === 'string' && p.id !== '';
const validPage = (v) => v && typeof v === 'object' && Array.isArray(v.photos)
  && v.photos.every((ph) => ph && typeof ph.mediaId === 'string' && ph.mediaId !== '')
  && (v.nextCursor == null || typeof v.nextCursor === 'string');
const validFaces = (v) => v && typeof v === 'object' && Array.isArray(v.faces);

/**
 * One paged section (faces or photos).
 *  items      what has been shown so far, in the server's order
 *  cursor     the server's nextCursor: the only thing that says there is more; sent back untouched
 *  loaded     at least one page came back (tells "none" from "not yet")
 *  loading    a page is being read
 *  failed     the last page read failed (the cursor is left as it was, so Try again resumes)
 *  someMissing  faces only: at least one photo's faces could not be read
 */
const EMPTY_SECTION = { items: [], cursor: null, loaded: false, loading: false, failed: false, someMissing: false };

async function runWithConcurrency(items, limit, worker) {
  let next = 0;
  const lane = async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      // eslint-disable-next-line no-await-in-loop
      await worker(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane));
}

// ---- Screen -------------------------------------------------------------------------------------

/**
 * @param {object} props
 * @param {object} props.navigation
 * @param {{ params: { personId: string } }} props.route
 * @param {(isWriting: boolean) => void} [props.onWritingChange] true while a typed name is not yet
 *   saved. For 049's "writing" refresh guard; wired by T014.
 */
export default function FacePersonScreen({ navigation, route, onWritingChange }) {
  const personId = route?.params?.personId;

  const [person, setPerson] = useState(null);
  const [personFailed, setPersonFailed] = useState(false);
  const [faces, setFaces] = useState(EMPTY_SECTION);
  const [photos, setPhotos] = useState(EMPTY_SECTION);
  const [viewer, setViewer] = useState({ open: false, index: 0 });
  // The name being typed: { original, draft, error } or null. Never stored anywhere else.
  const [editing, setEditing] = useState(null);
  // What the last action did, said once. { text, isError }
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  // T015/T016: the faces ticked for split / not this person go here (a Set of face ids).

  const busyRef = useRef(false);
  const facesInFlight = useRef(false);
  const photosInFlight = useRef(false);
  const mounted = useRef(true);
  const goneRef = useRef(false);
  // Bumped by every full load (focus, user change): an answer from an earlier one is dropped.
  const loadSeq = useRef(0);
  // Read synchronously by the page loaders (state may not have committed between two presses).
  const facesRef = useRef(EMPTY_SECTION);
  const photosRef = useRef(EMPTY_SECTION);
  useEffect(() => () => { mounted.current = false; }, []);

  const commitFaces = (next) => { facesRef.current = next; setFaces(next); };
  const commitPhotos = (next) => { photosRef.current = next; setPhotos(next); };
  const live = (seq) => mounted.current && seq === loadSeq.current;

  // ---- The person is gone ----

  const onGone = useCallback(() => {
    if (goneRef.current || !mounted.current) return;
    goneRef.current = true;
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined') window.alert(PERSON_GONE_TEXT);
    } else {
      Alert.alert(PERSON_GONE_TEXT);
    }
    navigation?.goBack();
  }, [navigation]);

  // ---- Faces: a page of their photos, then each photo's faces, kept to this person's ----

  const loadFacesPage = useCallback(async (seq, after) => {
    if (facesInFlight.current) return;
    facesInFlight.current = true;
    commitFaces({ ...facesRef.current, loading: true, failed: false });
    try {
      const page = await getPersonPhotos(personId, after ? { cursor: after, limit: PAGE_LIMIT } : { limit: PAGE_LIMIT });
      if (!live(seq)) return;
      if (!validPage(page)) throw new Error('unexpected body');
      const perPhoto = [];
      let missing = false;
      await runWithConcurrency(page.photos, FACE_FETCH_CONCURRENCY, async ({ mediaId }, index) => {
        try {
          const result = await getMediaFaces(mediaId);
          if (!validFaces(result)) throw new Error('unexpected body');
          perPhoto[index] = result.faces
            .filter((f) => f && typeof f.id === 'string' && f.personId === personId && ATTRIBUTED.includes(f.assignment))
            .map((f) => ({ ...f, mediaId }));
        } catch {
          // One photo's faces could not be read: skipped, and said once below (as the website does).
          missing = true;
        }
      });
      if (!live(seq)) return;
      const next = page.nextCursor ?? null;
      const prev = facesRef.current;
      commitFaces({
        items: [...prev.items, ...perPhoto.flat().filter(Boolean)],
        cursor: next !== null && next === after ? null : next,
        loaded: true,
        loading: false,
        failed: false,
        someMissing: prev.someMissing || missing,
      });
    } catch (e) {
      if (!live(seq)) return;
      if (e?.status === 404) { onGone(); return; }
      commitFaces({ ...facesRef.current, loading: false, failed: true });
    } finally {
      if (seq === loadSeq.current) facesInFlight.current = false;
    }
  }, [personId, onGone]);

  // ---- Photos: the server's pages, added on ----

  const loadPhotosPage = useCallback(async (seq, after) => {
    if (photosInFlight.current) return;
    photosInFlight.current = true;
    commitPhotos({ ...photosRef.current, loading: true, failed: false });
    try {
      const page = await getPersonPhotos(personId, after ? { cursor: after, limit: PAGE_LIMIT } : { limit: PAGE_LIMIT });
      if (!live(seq)) return;
      if (!validPage(page)) throw new Error('unexpected body');
      const next = page.nextCursor ?? null;
      const prev = photosRef.current;
      const seen = new Set(prev.items.map((p) => p.mediaId));
      commitPhotos({
        ...prev,
        items: [...prev.items, ...page.photos.filter((p) => !seen.has(p.mediaId))],
        cursor: next !== null && next === after ? null : next,
        loaded: true,
        loading: false,
        failed: false,
      });
    } catch (e) {
      if (!live(seq)) return;
      if (e?.status === 404) { onGone(); return; }
      commitPhotos({ ...photosRef.current, loading: false, failed: true });
    } finally {
      if (seq === loadSeq.current) photosInFlight.current = false;
    }
  }, [personId, onGone]);

  // ---- Everything, from the start ----

  const resetSections = () => {
    facesInFlight.current = false;
    photosInFlight.current = false;
    commitFaces(EMPTY_SECTION);
    commitPhotos(EMPTY_SECTION);
  };

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    resetSections();
    setPersonFailed(false);
    try {
      const data = await getPerson(personId);
      if (!live(seq)) return;
      if (!validPerson(data)) throw new Error('unexpected body');
      setPerson(data);
      // Only now: never ask for the photos or faces of someone who did not load.
      loadFacesPage(seq);
      loadPhotosPage(seq);
    } catch (e) {
      if (!live(seq)) return;
      if (e?.status === 404) { onGone(); return; }
      setPerson(null);
      setPersonFailed(true);
    }
  }, [personId, loadFacesPage, loadPhotosPage, onGone]);

  /** Read the faces again from the first page (also what T015/T016 call after a correction). */
  const reloadFaces = useCallback(() => {
    if (facesInFlight.current) return;
    commitFaces(EMPTY_SECTION);
    loadFacesPage(loadSeq.current);
  }, [loadFacesPage]);

  /** Read the photos again from the first page (T015/T016: a correction changes which photos). */
  // eslint-disable-next-line no-unused-vars
  const reloadPhotos = useCallback(() => {
    if (photosInFlight.current) return;
    commitPhotos(EMPTY_SECTION);
    loadPhotosPage(loadSeq.current);
  }, [loadPhotosPage]);

  useFocusEffect(
    useCallback(() => {
      setReport(null);
      load();
    }, [load]),
  );

  // Someone else signs in while this screen stays mounted: let go of everything at once, read again.
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const lastUserId = useRef(userId);
  useEffect(() => {
    if (lastUserId.current === userId) return;
    lastUserId.current = userId;
    loadSeq.current += 1; // drop anything still on its way
    setPerson(null);
    setPersonFailed(false);
    resetSections();
    setEditing(null);
    setReport(null);
    setViewer({ open: false, index: 0 });
    load();
  }, [userId, load]);

  // ---- One action at a time ----

  const startAction = () => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    setReport(null);
    return true;
  };
  const endAction = () => {
    busyRef.current = false;
    if (mounted.current) setBusy(false);
  };

  // ---- Rename ----

  const writing = !!editing && editing.draft !== editing.original;
  const writingCb = useRef(onWritingChange);
  writingCb.current = onWritingChange;
  useEffect(() => { writingCb.current?.(writing); }, [writing]);
  useEffect(() => () => { writingCb.current?.(false); }, []);
  // 049: a half-typed name stops the links refresh from remounting this screen.
  useBusyWhile(writing, 'typing');

  const startEditing = () => {
    if (busyRef.current || !person) return;
    const original = person.name || '';
    setEditing({ original, draft: original, error: null });
  };

  const saveName = useCallback(async () => {
    if (!editing || !person) return;
    const trimmed = editing.draft.trim();
    // A name cannot be cleared from the phone; an unchanged one has nothing to save.
    if (!trimmed || trimmed === (person.name || '')) {
      setEditing(null);
      return;
    }
    if (!startAction()) return;
    const seq = loadSeq.current;
    try {
      const result = await updatePerson(person.id, { name: trimmed });
      if (!live(seq)) return;
      // The server's own answer wins; it was saved either way.
      setPerson((prev) => (validPerson(result) ? result : { ...prev, name: trimmed }));
      setEditing(null);
      setReport({ text: renamedText(trimmed), isError: false });
    } catch (e) {
      if (!live(seq)) return;
      if (e?.status === 404) { onGone(); return; }
      setEditing((ed) => (ed ? { ...ed, error: NAME_NOT_SAVED_TEXT } : ed));
    } finally {
      endAction();
    }
  }, [editing, person, onGone]);

  // ---- Photos opened large ----

  const viewerMedia = photos.items.map((p) => ({ id: p.mediaId, mediaId: p.mediaId }));
  const openPhoto = (index) => setViewer({ open: true, index });
  const closeViewer = useCallback(() => setViewer((v) => ({ ...v, open: false })), []);

  // ---- Rendering ----

  const name = person?.name || '';
  const displayName = name || NO_NAME_TEXT;

  const renderReport = () => (report ? (
    <Text
      testID="person-report"
      accessibilityRole={report.isError ? 'alert' : 'text'}
      accessibilityLiveRegion="polite"
      style={report.isError ? styles.error : styles.saved}
    >
      {report.text}
    </Text>
  ) : null);

  const renderName = () => (
    <View style={styles.card}>
      <View style={styles.nameLine}>
        <Text style={name ? styles.name : styles.noName} accessibilityRole="header">{displayName}</Text>
        {person.isMe ? <Text style={styles.you}>{YOU_TEXT}</Text> : null}
      </View>
      {editing ? (
        <View style={styles.editor}>
          <TextInput
            testID="person-name-input"
            accessibilityLabel={`Name for ${displayName}`}
            style={styles.input}
            value={editing.draft}
            placeholder={ADD_NAME_TEXT}
            autoFocus
            maxLength={100}
            returnKeyType="done"
            editable={!busy}
            onChangeText={(draft) => setEditing((e) => (e ? { ...e, draft } : e))}
            onSubmitEditing={saveName}
          />
          <View style={styles.controls}>
            <TouchableOpacity
              testID="person-name-save"
              accessibilityRole="button"
              accessibilityState={{ disabled: busy }}
              disabled={busy}
              onPress={saveName}
            >
              <Text style={[styles.link, busy && styles.disabled]}>{SAVE_TEXT}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="person-name-cancel"
              accessibilityRole="button"
              accessibilityState={{ disabled: busy }}
              disabled={busy}
              onPress={() => { if (!busyRef.current) setEditing(null); }}
            >
              <Text style={[styles.link, busy && styles.disabled]}>{CANCEL_TEXT}</Text>
            </TouchableOpacity>
          </View>
          {editing.error ? (
            <Text testID="person-name-error" accessibilityRole="alert" style={styles.error}>{editing.error}</Text>
          ) : null}
        </View>
      ) : (
        <TouchableOpacity
          testID="person-edit-name"
          accessibilityRole="button"
          accessibilityLabel={name ? `${CHANGE_NAME_TEXT} for ${name}` : ADD_NAME_TEXT}
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={startEditing}
        >
          <Text style={[styles.link, busy && styles.disabled]}>{name ? CHANGE_NAME_TEXT : ADD_NAME_TEXT}</Text>
        </TouchableOpacity>
      )}
      {/* T015/T016: "Join someone into this person" and "Forget this person" go here. */}
    </View>
  );

  /** Show more, Try again, the spinner, or the plain "none" -- for one section. */
  const renderPaging = (section, { key, failedText, noneText, moreText, onMore, onRetry }) => {
    if (section.failed) {
      return (
        <View style={styles.center}>
          <Text style={styles.error} accessibilityRole="alert">{failedText}</Text>
          <TouchableOpacity testID={`person-${key}-retry`} accessibilityRole="button" onPress={onRetry}>
            <Text style={styles.link}>{RETRY_BUTTON}</Text>
          </TouchableOpacity>
        </View>
      );
    }
    if (section.loading) return <ActivityIndicator style={styles.spinner} color={PRIMARY_COLOR} />;
    if (section.cursor) {
      return (
        <TouchableOpacity testID={`person-${key}-more`} accessibilityRole="button" onPress={onMore}>
          <Text style={styles.link}>{moreText}</Text>
        </TouchableOpacity>
      );
    }
    // "None" only after a read came back empty with nothing more to come.
    if (section.loaded && section.items.length === 0 && !section.someMissing) {
      return <Text style={styles.muted}>{noneText}</Text>;
    }
    return null;
  };

  const renderFaces = () => (
    <View style={styles.card} testID="person-faces">
      <Text style={styles.heading}>{FACES_HEADING}</Text>
      <View style={styles.grid}>
        {faces.items.map((face, i) => (
          <ViewportTile key={face.id} style={styles.faceCell}>
            <FaceTile
              testID={`person-face-${face.id}`}
              mediaId={face.mediaId}
              box={face.boundingBox}
              size={FACE_SIZE}
              accessibilityLabel={`${displayName}, face ${i + 1}`}
              style={styles.face}
            />
            {/* T015/T016: the face's tick box and its confirm / not this one / move go here. */}
          </ViewportTile>
        ))}
      </View>
      {faces.someMissing ? (
        <View style={styles.center}>
          <Text style={styles.error} accessibilityRole="alert">{SOME_FACES_MISSING_TEXT}</Text>
          <TouchableOpacity testID="person-faces-missing-retry" accessibilityRole="button" onPress={reloadFaces}>
            <Text style={styles.link}>{RETRY_BUTTON}</Text>
          </TouchableOpacity>
        </View>
      ) : null}
      {renderPaging(faces, {
        key: 'faces',
        failedText: FACES_LOAD_FAILED_TEXT,
        noneText: NO_FACES_TEXT,
        moreText: SHOW_MORE_FACES,
        onMore: () => loadFacesPage(loadSeq.current, facesRef.current.cursor),
        onRetry: () => loadFacesPage(loadSeq.current, facesRef.current.cursor),
      })}
      {/* T015/T016: "Split off" and "Not this person" for the ticked faces go here. */}
    </View>
  );

  const renderPhotos = () => (
    <View style={styles.card} testID="person-photos">
      <Text style={styles.heading}>{PHOTOS_HEADING}</Text>
      <View style={styles.grid}>
        {photos.items.map((p, index) => (
          <ViewportTile key={p.mediaId} testID={`person-photo-${p.mediaId}`} style={styles.photoCell}>
            <TouchableOpacity
              testID={`person-photo-open-${p.mediaId}`}
              accessibilityRole="imagebutton"
              accessibilityLabel={photoLabel(name, p.takenAtLocal)}
              onPress={() => openPhoto(index)}
            >
              <DerivativeImage media={{ id: p.mediaId, mediaId: p.mediaId }} variant="grid" style={styles.photo} />
            </TouchableOpacity>
          </ViewportTile>
        ))}
      </View>
      {renderPaging(photos, {
        key: 'photos',
        failedText: PHOTOS_LOAD_FAILED_TEXT,
        noneText: NO_PHOTOS_TEXT,
        moreText: SHOW_MORE_PHOTOS,
        onMore: () => loadPhotosPage(loadSeq.current, photosRef.current.cursor),
        onRetry: () => loadPhotosPage(loadSeq.current, photosRef.current.cursor),
      })}
    </View>
  );

  const renderBody = () => {
    if (personFailed) {
      return (
        <View style={styles.center}>
          <Text style={styles.muted}>{PERSON_LOAD_FAILED_TEXT}</Text>
          <TouchableOpacity onPress={load} accessibilityRole="button" testID="person-retry">
            <Text style={styles.link}>{RETRY_BUTTON}</Text>
          </TouchableOpacity>
        </View>
      );
    }
    if (!person) return <ActivityIndicator style={styles.center} color={PRIMARY_COLOR} />;
    return (
      <>
        {renderName()}
        {renderReport()}
        {renderFaces()}
        {renderPhotos()}
      </>
    );
  };

  return (
    <SafeAreaView style={styles.container} testID="face-person-screen">
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation?.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Back"
          testID="person-back"
        >
          <Ionicons name="chevron-back" size={26} color={PRIMARY_COLOR} />
        </TouchableOpacity>
      </View>
      <ViewportScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {renderBody()}
      </ViewportScrollView>
      <FullScreenMediaViewer
        visible={viewer.open}
        media={viewerMedia}
        initialIndex={viewer.index}
        mediaType="photo"
        isOwn
        onClose={closeViewer}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f7' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8 },
  body: { padding: 16 },
  card: { marginBottom: 12, padding: 16, borderRadius: 16, backgroundColor: '#fff' },
  nameLine: { flexDirection: 'row', alignItems: 'center' },
  name: { fontSize: 24, fontWeight: '700', color: '#1a1a2e', flexShrink: 1 },
  noName: { fontSize: 24, fontStyle: 'italic', color: TEXT_MUTED, flexShrink: 1 },
  you: { fontSize: 12, color: TEXT_MUTED, marginLeft: 8, paddingHorizontal: 6, borderRadius: 8, backgroundColor: '#eef2ff' },
  editor: { marginTop: 8 },
  input: {
    fontSize: 16, borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8,
    color: '#1a1a2e',
  },
  controls: { flexDirection: 'row', gap: 20, marginTop: 4 },
  heading: { fontSize: 16, fontWeight: '600', color: '#1a1a2e', marginBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  faceCell: { width: FACE_SIZE, height: FACE_SIZE },
  face: { borderRadius: 12 },
  photoCell: { width: PHOTO_SIZE, height: PHOTO_SIZE },
  photo: { width: PHOTO_SIZE, height: PHOTO_SIZE, borderRadius: 8 },
  saved: { fontSize: 14, color: '#15803d', marginBottom: 12 },
  error: { fontSize: 14, color: DANGER, marginVertical: 4, textAlign: 'center' },
  muted: { fontSize: 13, color: TEXT_MUTED, marginVertical: 8, textAlign: 'center' },
  center: { alignItems: 'center', marginVertical: 12 },
  spinner: { marginVertical: 12 },
  link: { fontSize: 15, fontWeight: '600', color: PRIMARY_COLOR, paddingVertical: 8 },
  disabled: { opacity: 0.5 },
});
