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
 * - **Putting mistakes right (T015)**, as the website's PersonView and FaceActions: tapping a face
 *   offers "This is {name}", "Not this person" and "Move to someone else…" (a `PeoplePicker` of the
 *   other people). "Tick faces" turns taps into ticks; with ticked faces, "Split into a new person"
 *   (then the new person's screen opens, to name them) and "Not this person" for all of them. Each
 *   face is changed on its own, so a partial failure is counted ("N changed, M couldn't be
 *   changed") and the faces that could not be changed stay ticked. After every change the person,
 *   their faces and their photos are read again (a confirm or a move can change the cover
 *   picture). One change at a time; a 404 on the person is "gone", as above.
 *
 * - **Join and forget (T016)**, as the website's PersonView: "Join someone into this person" picks
 *   another person (`PeoplePicker`), asks first -- the two become one, and it cannot be undone --
 *   then joins them in (`POST /people/{id}/merge`, this person is the one left) and reads the
 *   person, faces and photos again. The question is asked only once the picker has finished
 *   closing. A 404 is told apart by reading this person again: gone, back to the list; still here,
 *   so the other one went, said plainly by name; that read failing too, the join didn't finish. "Forget this person" asks first --
 *   what was learned is erased, photos stay, it cannot be undone -- sends the one request, says the
 *   server's own count of forgotten faces (none made up), and goes back to the list, which reads
 *   itself again on focus. A failure (502, 503 or anything else) says try again, never the server's
 *   words.
 * - **While a change runs** (any of the above), Back is disabled, the iOS swipe back is turned off
 *   (`gestureEnabled`), the hardware Back is held (`beforeRemove`; the split's own `replace`, a
 *   sign-out and a gone person's way back are not), and the 049 refresh is held busy.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput, Alert, Platform, ActivityIndicator, Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import {
  getPerson, updatePerson, getPersonPhotos, getMediaFaces, splitPerson, mergePerson, forgetPerson,
} from '../api/PeopleApi';
import { useAuth } from '../context/AuthContext';
import { useBusyWhile } from '../services/busyRegistry';
import FaceTile from '../components/people/FaceTile';
import PeoplePicker from '../components/people/PeoplePicker';
import {
  runFaceChanges, FaceActionsSheet, TickedFacesBar, TICK_FACES_TEXT, STOP_TICKING_TEXT,
  confirmedText, rejectedText, movedText, countedText, FACE_CHANGE_FAILED_TEXT, SPLIT_FAILED_TEXT,
  SPLIT_NOT_OPENED_TEXT, ATTRIBUTED,
  JOIN_BUTTON_TEXT, JOIN_PICKER_TITLE, JOIN_PICKER_EMPTY_TEXT, JOIN_PICKER_CLOSE_LABEL, joinPickLabel, JOIN_CONFIRM_TITLE,
  JOIN_CONFIRM_BUTTON, joinConfirmText, joinedText, JOIN_FAILED_TEXT, otherGoneText,
  FORGET_PERSON_BUTTON_TEXT, forgetConfirmTitle, FORGET_PERSON_CONFIRM_TEXT, FORGET_PERSON_CONFIRM_BUTTON,
  forgottenText, FORGET_PERSON_FAILED_TEXT,
} from '../components/people/PersonCorrections';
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
/** Navigation actions that are someone going back (held while a change runs). */
const BACK_ACTIONS = ['GO_BACK', 'POP', 'POP_TO_TOP'];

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

/** Said once, as a pop-up (the website's window.alert on the web build). */
const tell = (text) => {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') window.alert(text);
  } else {
    Alert.alert(text);
  }
};

/** Ask before something that cannot be undone (PeopleScreen's "Forget everyone" pattern). */
const askFirst = (title, text, actionLabel, onYes) => {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.confirm(`${title} ${text}`)) onYes();
    return;
  }
  Alert.alert(title, text, [
    { text: CANCEL_TEXT, style: 'cancel' },
    { text: actionLabel, style: 'destructive', onPress: onYes },
  ]);
};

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
  // Ticking faces for split / not this person: whether taps tick, and the ticked face ids.
  const [ticking, setTicking] = useState(false);
  const [ticked, setTicked] = useState(() => new Set());
  // The face whose sheet (confirm / not this person / move) is open, and the face being moved.
  const [sheetFace, setSheetFace] = useState(null);
  const [pickerFace, setPickerFace] = useState(null);
  // The "Join someone into this person" picker is open.
  const [joinOpen, setJoinOpen] = useState(false);
  const joinPicked = useRef(null); // who was picked to join in, asked about once the picker has closed
  const moveFace = useRef(null); // the face to move, its picker opened once the face sheet has closed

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
    tell(PERSON_GONE_TEXT);
    navigation?.goBack();
  }, [navigation]);

  /**
   * Read from the first page again (after a correction, on coming back): a tick on a face no
   * longer shown -- it was on a later page, or has left this person -- is let go, never kept
   * unseen yet counted and acted on.
   */
  const keepTicksShown = () => {
    const shown = new Set(facesRef.current.items.map((f) => f.id));
    setTicked((prev) => {
      if ([...prev].every((id) => shown.has(id))) return prev;
      return new Set([...prev].filter((id) => shown.has(id)));
    });
  };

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
      // A face already shown is not shown again (a later page can repeat a photo).
      const seen = new Set(prev.items.map((f) => f.id));
      const fresh = perPhoto.flat().filter((f) => f && !seen.has(f.id) && seen.add(f.id));
      commitFaces({
        items: [...prev.items, ...fresh],
        cursor: next !== null && next === after ? null : next,
        loaded: true,
        loading: false,
        failed: false,
        someMissing: prev.someMissing || missing,
      });
      if (!after) keepTicksShown();
    } catch (e) {
      if (!live(seq)) return;
      if (e?.status === 404) { onGone(); return; }
      if (!after) keepTicksShown();
      // A 400 is a cursor the server no longer takes: Try again starts from the first page (as the
      // website's PersonPhotos); faces already shown are not repeated.
      commitFaces({
        ...facesRef.current, loading: false, failed: true, ...(e?.status === 400 ? { cursor: null } : {}),
      });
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
      // A 400: start again from the first page on Try again (see the faces above).
      commitPhotos({
        ...photosRef.current, loading: false, failed: true, ...(e?.status === 400 ? { cursor: null } : {}),
      });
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

  /** Read the photos again from the first page (T016: a correction changes which photos). */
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
    setTicking(false);
    setTicked(new Set());
    setSheetFace(null);
    setPickerFace(null);
    moveFace.current = null;
    setJoinOpen(false);
    joinPicked.current = null;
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

  // While a change runs, leaving would lose what it says: the 049 refresh waits, and the swipe and
  // the hardware Back are held. Only going back is held -- never the split's own move to the new person,
  // a sign-out, or the way back once this person is gone or forgotten.
  useBusyWhile(busy, 'saving');
  // The iOS swipe back is native (a native stack): `beforeRemove` cannot stop it, so it is turned
  // off while a change runs and on again after (AccountDeletionDone's way). Untouched until then.
  const swipeTouched = useRef(false);
  useEffect(() => {
    if (!busy && !swipeTouched.current) return;
    swipeTouched.current = true;
    navigation?.setOptions?.({ gestureEnabled: !busy });
  }, [busy, navigation]);
  useEffect(() => {
    if (typeof navigation?.addListener !== 'function') return undefined;
    return navigation.addListener('beforeRemove', (e) => {
      if (busyRef.current && !goneRef.current && BACK_ACTIONS.includes(e?.data?.action?.type)) e.preventDefault();
    });
  }, [navigation]);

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

  // ---- Putting mistakes right ----

  /**
   * Change faces one by one (confirm / reject / reassign), say what happened -- counted when some
   * could not be changed -- and read the person, their faces and photos again. Faces that left
   * this person are unticked; the ones that could not be changed stay ticked.
   */
  const changeFaces = async (ids, action, target) => {
    if (ids.length === 0 || !person) return;
    if (!startAction()) return;
    setSheetFace(null);
    setPickerFace(null);
    const seq = loadSeq.current;
    const who = person.name || '';
    try {
      const { changed, failed } = await runFaceChanges(ids, action, personId, target?.id);
      if (!live(seq)) return;
      if (action !== 'confirm' && changed.length > 0) {
        setTicked((prev) => {
          const next = new Set(prev);
          changed.forEach((id) => next.delete(id));
          return next;
        });
      }
      if (failed.length === 0) {
        const text = action === 'confirm' ? confirmedText(who)
          : action === 'reject' ? rejectedText(changed.length, who)
            : movedText(target?.name || '');
        setReport({ text, isError: false });
      } else if (ids.length === 1) {
        setReport({ text: FACE_CHANGE_FAILED_TEXT, isError: true });
      } else {
        setReport({ text: countedText(changed.length, failed.length), isError: true });
      }
      load();
    } finally {
      endAction();
    }
  };

  /** The ticked faces become a new person; then that person's screen opens, to name them. */
  const splitTicked = async () => {
    const ids = [...ticked];
    if (ids.length === 0 || !person) return;
    if (!startAction()) return;
    const seq = loadSeq.current;
    try {
      const created = await splitPerson(personId, ids);
      if (!live(seq)) return;
      setTicked(new Set());
      setTicking(false);
      if (validPerson(created)) {
        // Replaces this screen: Back from the new person goes to the list, which reads itself again.
        if (typeof navigation?.replace === 'function') navigation.replace('FacePerson', { personId: created.id });
        else navigation?.push?.('FacePerson', { personId: created.id });
        return;
      }
      // It happened, but the answer does not say who the new person is.
      setReport({ text: SPLIT_NOT_OPENED_TEXT, isError: false });
      load();
    } catch (e) {
      if (!live(seq)) return;
      if (e?.status === 404) { onGone(); return; }
      setReport({ text: SPLIT_FAILED_TEXT, isError: true });
    } finally {
      endAction();
    }
  };

  /**
   * Another person, picked, joins into this one (this one is left) -- after asking first. The
   * question waits until the picker has finished closing (`onClosed`): iOS can silently drop an
   * alert raised while a sheet is still sliding away.
   */
  const pickJoin = (from) => {
    if (busyRef.current || !person || !from) return;
    joinPicked.current = from;
    setJoinOpen(false);
  };
  const joinPickerClosed = () => {
    const from = joinPicked.current;
    joinPicked.current = null;
    if (!from || busyRef.current || !person) return;
    const intoName = person.name || '';
    askFirst(JOIN_CONFIRM_TITLE, joinConfirmText(from.name, intoName), JOIN_CONFIRM_BUTTON, async () => {
      if (!startAction()) return;
      const seq = loadSeq.current;
      try {
        const updated = await mergePerson(personId, from.id);
        if (!live(seq)) return;
        if (validPerson(updated)) setPerson(updated);
        setReport({ text: joinedText(from.name, (validPerson(updated) && updated.name) || intoName), isError: false });
        load();
      } catch (e) {
        if (!live(seq)) return;
        if (e?.status === 404) {
          // Which one went? Read this person again: gone, back to the list; still here, so the
          // other one went (the picker asks afresh next time it opens).
          // A re-read that fails some other way tells nothing: the join didn't finish, read again.
          let found = 'here';
          try { await getPerson(personId); } catch (again) { found = again?.status === 404 ? 'gone' : 'unknown'; }
          if (!live(seq)) return;
          if (found === 'gone') { onGone(); return; }
          setReport({ text: found === 'here' ? otherGoneText(from.name || '') : JOIN_FAILED_TEXT, isError: true });
          load();
          return;
        }
        setReport({ text: JOIN_FAILED_TEXT, isError: true });
      } finally {
        endAction();
      }
    });
  };

  /** Forget this person -- after asking first; then the server's own count, and back to the list. */
  const pressForget = () => {
    if (busyRef.current || !person) return;
    askFirst(forgetConfirmTitle(person.name || ''), FORGET_PERSON_CONFIRM_TEXT, FORGET_PERSON_CONFIRM_BUTTON, async () => {
      if (!startAction()) return;
      const seq = loadSeq.current;
      try {
        const result = await forgetPerson(personId);
        if (!live(seq)) return;
        // One request and nothing else: no photo is touched. The count is the server's (it can
        // include look-alike faces), never the faces this screen showed.
        goneRef.current = true;
        tell(forgottenText(result && typeof result.forgottenFaces === 'number' ? result.forgottenFaces : null));
        navigation?.goBack();
      } catch (e) {
        if (!live(seq)) return;
        if (e?.status === 404) { onGone(); return; }
        setReport({ text: FORGET_PERSON_FAILED_TEXT, isError: true });
      } finally {
        endAction();
      }
    });
  };

  /**
   * "Move to someone else…": the picker opens only once the face sheet has finished closing
   * (`onClosed`) -- iOS can silently fail to present one sheet while another is still sliding away.
   */
  const pressMove = () => {
    if (busyRef.current || !sheetFace) return;
    moveFace.current = sheetFace;
    setSheetFace(null);
  };
  const faceSheetClosed = () => {
    const face = moveFace.current;
    moveFace.current = null;
    if (!face || busyRef.current) return;
    setPickerFace(face);
  };

  const pressFace = (face) => {
    if (busyRef.current) return;
    if (!ticking) {
      // A move from a sheet still closing is let go: only this opening's choice counts.
      moveFace.current = null;
      setSheetFace(face);
      return;
    }
    setTicked((prev) => {
      const next = new Set(prev);
      if (next.has(face.id)) next.delete(face.id); else next.add(face.id);
      return next;
    });
  };

  const toggleTicking = () => {
    if (busyRef.current) return;
    setTicking((t) => !t);
    setTicked(new Set());
  };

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
      {editing ? null : (
        <View style={styles.personActions}>
          <TouchableOpacity
            testID="person-join"
            accessibilityRole="button"
            accessibilityState={{ disabled: busy }}
            disabled={busy}
            onPress={() => {
              if (busyRef.current) return;
              // A pick from a picker still closing is let go: only a pick from this opening is asked about.
              joinPicked.current = null;
              setJoinOpen(true);
            }}
          >
            <Text style={[styles.link, busy && styles.disabled]}>{JOIN_BUTTON_TEXT}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            testID="person-forget"
            accessibilityRole="button"
            accessibilityState={{ disabled: busy }}
            disabled={busy}
            onPress={pressForget}
          >
            <Text style={[styles.link, styles.danger, busy && styles.disabled]}>{FORGET_PERSON_BUTTON_TEXT}</Text>
          </TouchableOpacity>
        </View>
      )}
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
      <View style={styles.headingLine}>
        <Text style={styles.heading}>{FACES_HEADING}</Text>
        {/* Kept while ticking, so tick mode can always be left even when every face has gone. */}
        {faces.items.length > 0 || ticking ? (
          <TouchableOpacity
            testID="person-tick-toggle"
            accessibilityRole="button"
            accessibilityState={{ disabled: busy }}
            disabled={busy}
            onPress={toggleTicking}
          >
            <Text style={[styles.link, busy && styles.disabled]}>{ticking ? STOP_TICKING_TEXT : TICK_FACES_TEXT}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      <View style={styles.grid}>
        {faces.items.map((face, i) => {
          const isTicked = ticked.has(face.id);
          return (
            <ViewportTile key={face.id} style={styles.faceCell}>
              <TouchableOpacity
                testID={`person-face-press-${face.id}`}
                accessibilityRole={ticking ? 'checkbox' : 'button'}
                accessibilityLabel={ticking
                  ? `Tick face ${i + 1} of ${displayName}`
                  : `${displayName}, face ${i + 1}. Change this face`}
                accessibilityState={ticking ? { checked: isTicked, disabled: busy } : { disabled: busy }}
                disabled={busy}
                onPress={() => pressFace(face)}
              >
                <FaceTile
                  testID={`person-face-${face.id}`}
                  mediaId={face.mediaId}
                  box={face.boundingBox}
                  size={FACE_SIZE}
                  accessibilityLabel={`${displayName}, face ${i + 1}`}
                  style={[styles.face, isTicked && styles.faceTicked]}
                />
                {isTicked ? (
                  <View style={styles.tick} pointerEvents="none">
                    <Ionicons name="checkmark-circle" size={22} color={PRIMARY_COLOR} />
                  </View>
                ) : null}
              </TouchableOpacity>
            </ViewportTile>
          );
        })}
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
      {ticking ? (
        <TickedFacesBar count={ticked.size} busy={busy} onSplit={splitTicked} onReject={() => changeFaces([...ticked], 'reject')} />
      ) : null}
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
          onPress={() => { if (!busyRef.current) navigation?.goBack(); }}
          accessibilityRole="button"
          accessibilityLabel="Back"
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          testID="person-back"
        >
          <Ionicons name="chevron-back" size={26} color={busy ? TEXT_MUTED : PRIMARY_COLOR} />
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
      <FaceActionsSheet
        visible={!!sheetFace}
        displayName={name}
        busy={busy}
        onConfirm={() => sheetFace && changeFaces([sheetFace.id], 'confirm')}
        onReject={() => sheetFace && changeFaces([sheetFace.id], 'reject')}
        onMove={pressMove}
        onClose={() => setSheetFace(null)}
        onClosed={faceSheetClosed}
      />
      <PeoplePicker
        visible={!!pickerFace}
        excludeId={personId}
        onPick={(target) => pickerFace && changeFaces([pickerFace.id], 'reassign', target)}
        onClose={() => setPickerFace(null)}
      />
      <PeoplePicker
        visible={joinOpen}
        excludeId={personId}
        title={JOIN_PICKER_TITLE}
        emptyText={JOIN_PICKER_EMPTY_TEXT}
        pickLabel={joinPickLabel}
        closeLabel={JOIN_PICKER_CLOSE_LABEL}
        onPick={pickJoin}
        onClose={() => setJoinOpen(false)}
        onClosed={joinPickerClosed}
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
  personActions: { marginTop: 4 },
  danger: { color: DANGER },
  heading: { fontSize: 16, fontWeight: '600', color: '#1a1a2e', marginBottom: 8 },
  headingLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  faceCell: { width: FACE_SIZE, height: FACE_SIZE },
  face: { borderRadius: 12 },
  faceTicked: { borderWidth: 3, borderColor: PRIMARY_COLOR },
  tick: { position: 'absolute', top: 2, right: 2, borderRadius: 11, backgroundColor: '#fff' },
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
