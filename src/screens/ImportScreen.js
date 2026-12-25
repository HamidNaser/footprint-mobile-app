import React, {
  useCallback, useEffect, useMemo, useRef, useState,
} from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, SafeAreaView, Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
/*
 * The `legacy` subpath, deliberately, and this is not cosmetic.
 *
 * In expo-media-library 57 the package's main entry is the new `Query`/`Asset` API.
 * `getAssetsAsync` and `getAssetInfoAsync` are still re-exported from it (via
 * `legacyWarnings`), but **`MediaType` and `SortBy` are not exported from the main entry at
 * all** — so `MediaLibrary.MediaType.photo` off the main entry is a property read on
 * `undefined` and throws the moment this screen runs. A bundle cannot catch that; it is a
 * runtime property access. The `legacy` subpath is declared in the package's `exports` map
 * and provides the functions and the constants together, which is the only coherent surface.
 * `getAssetsAsync` validates `mediaType` against `Object.values(MediaType)` and throws
 * `Invalid mediaType` otherwise, so the constants are not optional.
 */
import * as MediaLibrary from 'expo-media-library/legacy';

import JournalApi from '../api/JournalApi';
import { getPeopleSettings, setPeopleEnabled } from '../api/PeopleApi';
import { useAuth } from '../context/AuthContext';
import { useImportRun } from '../context/ImportRunContext';
import { useBusyWhile } from '../services/busyRegistry';
import FindPeopleSheet from '../components/people/FindPeopleSheet';
import ImportReview, { ChosenPhotosPage } from '../components/import/ImportReview';
import { decideFindPeople, ASK, GO } from '../components/people/findPeopleQuestion';
import { COULD_NOT_TURN_ON_TEXT, COULD_NOT_CHECK_TEXT } from '../components/people/findPeopleWording';
import { resolveImportJournal } from '../utils/resolveImportJournal';
import {
  clear as clearSelection, getSelection, update as updateSelection, useImportSelection,
} from '../utils/importSelectionStore';
import { stoppedMessage, continueLabel, FINISH_IMPORT_LABEL } from '../utils/importWording';
import { OPEN_BATCH_UNFINISHED } from '../utils/runPhotoImport';
import {
  chosenIds, chosenCount, reviewRows, removeGroup, tick, untick, isChosen, isCollecting,
} from '../utils/importSelection';
import { createLibraryIndex } from '../utils/libraryIndex';
import { makeStyles } from '../theme/makeStyles';
import { useLook } from '../theme/LookProvider';
import { importUnavailableMessage } from '../web/abilities';


/**
 * Bringing the phone's photograph library in (User Story 3, FR-001, FR-009).
 *
 * <p>
 * The counterpart of the web client's Settings → Import panel, reached the same way and
 * following the same contract. What differs is only the door: a browser is handed a folder,
 * and a phone is handed the photographs the person ticked in the chooser (080, `ChoosePhotos`),
 * which leaves them in the shared selection store.
 * </p>
 *
 * <p>
 * <b>Deliberately thin.</b> Every rule lives in `runPhotoImport`, and the run itself lives in
 * `ImportRunContext` (080, T045), above the screens, which supplies the real side effects. This
 * file starts it, stops it and shows it: leaving Import does not stop a run, and coming back
 * shows where it is (FR-019).
 * </p>
 *
 * <p>
 * Reading the journal list happens on mount; <b>creating one waits for the button</b>. Opening
 * a screen is not consent to write anything.
 * </p>
 *
 * <p>
 * 080 (T038): once the shared selection holds photographs this screen is Review
 * (`ImportReview`): the groups, the total, the journal, the videos line, thumbnails and "See all"
 * (a full page drawn in place of this one), "Change choice" back to the chooser with the ticks
 * kept, and "Import N photographs", which runs the people question (052) and then the import.
 * Review only reads: the video count and the thumbnails (FR-013).
 * </p>
 *
 * <p>
 * 080 (T045): while a run goes this screen is the importing view: "Uploading N of M", a bar, the
 * keep-open line and Stop (FR-015); while grouping, "Grouping — N entries so far" and no Stop
 * (Question 14). "Stopped." is shown only when the runner's result says so (`outcome.stopped`),
 * never because Stop was pressed: a stop during the last photograph finishes normally. The chosen
 * set is cleared when a run ends with a result (finished or stopped), and when the person leaves
 * Import with no run going; not when Import opens the chooser and comes back (FR-006).
 * </p>
 *
 * <p>
 * 080 (T055): the signed-in person's unfinished import (`unfinished`, from the context, theirs
 * only: FR-024) is offered on Import home and on the Stopped view, pull-only: "Continue your
 * import — N left" runs the remembered photographs (FR-022), and "Finish your import" takes its
 * place when nothing is left to upload but grouping is not complete, or when an open batch has to
 * be finished before a new import can start (FR-036); it runs the grouping step alone. A finish
 * uses no choice, so it does not clear one. The Stopped message counts the whole choice: M is the
 * remembered total, N of it is M minus what is left.
 * </p>
 */
const NO_NETWORK = { shouldDownloadFromNetwork: false };
const PREVIEW_COUNT = 4;
const KEEP_OPEN_TEXT = 'Keep FootPrint open and your phone charged. You can leave this page; the import keeps going.';

const fmt = (count) => (count ?? 0).toLocaleString('en-US');

/*
 * The runs whose result has already cleared the choice. Module-level, not state: a run can end
 * while this screen is not mounted (the person left Import, FR-019), and its result must still
 * clear the choice when they come back, once, and never clear a choice made after it.
 */
const handledOutcomes = new WeakSet();

// A thumbnail must not fetch a photograph from iCloud just to be drawn small.
const loadThumbnail = (assetId) => MediaLibrary.getAssetInfoAsync(assetId, NO_NETWORK);

// The first few chosen ids, in chosenIds' order, without listing every chosen photograph: this
// screen stays mounted under the chooser and re-reads on every tick there.
function firstChosen(sel, count) {
  const out = [];
  const seen = new Set();
  const take = (ids) => {
    for (const id of ids) {
      if (out.length >= count) return;
      if (!seen.has(id) && !sel.unticked.has(id)) { seen.add(id); out.push(id); }
    }
  };
  take(sel.singles);
  for (const g of sel.groups.values()) take(g.ids);
  return out;
}

export default function ImportScreen({ navigation }) {
  const styles = useStyles();
  const { palette } = useLook();
  const [journalName, setJournalName] = useState(null);
  const selection = useImportSelection();
  const chosen = chosenCount(selection);
  const run = useImportRun();
  const { running, outcome: result, unfinished } = run;
  const [error, setError] = useState(null);
  // The journal is being settled before the run starts: Import is held, a second press refused.
  const [preparing, setPreparing] = useState(false);
  const preparingRef = useRef(false);
  const [videos, setVideos] = useState(null);
  const [seeingAll, setSeeingAll] = useState(null); // the ids "See all" shows, fixed when it opened
  // A result not yet seen is about to clear the choice: Review is not drawn again for it meanwhile.
  // A finish (the grouping step alone) used no choice, so it clears none.
  const clearing = Boolean(result) && !result.finishedOnly && !handledOutcomes.has(result);
  const reviewing = chosen > 0 && !running && !clearing;
  const busy = running || preparing;

  // A run that ended with a result (finished or stopped) has used the choice up.
  useEffect(() => {
    if (!result || handledOutcomes.has(result)) return;
    handledOutcomes.add(result);
    if (!result.finishedOnly) clearSelection();
  }, [result]);
  const rows = useMemo(() => reviewRows(selection), [selection]);
  const previewIds = useMemo(() => firstChosen(selection, PREVIEW_COUNT), [selection]);

  // FR-007: Review repeats how many videos will not be imported. Counted once, when Review first
  // shows; a count that fails is no line rather than a wrong one.
  const videosAsked = useRef(false);
  useEffect(() => {
    if (!reviewing || videosAsked.current || Platform.OS === 'web') return undefined;
    videosAsked.current = true;
    let live = true;
    createLibraryIndex(MediaLibrary).videoCount()
      .then((count) => live && setVideos(count))
      .catch(() => live && setVideos(0));
    return () => { live = false; };
  }, [reviewing]);

  // Leaving Import with no run going drops the choice (data-model.md). A run going keeps it until
  // its result clears it; opening the chooser removes no route, so the ticks are kept (FR-006).
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const leaving = () => {
    if (!busyRef.current) clearSelection();
  };

  // The system back (gesture, Android button) on "See all" returns to Review, not out of Import.
  const seeingAllRef = useRef(seeingAll);
  seeingAllRef.current = seeingAll;
  useEffect(() => navigation.addListener?.('beforeRemove', (event) => {
    if (seeingAllRef.current) {
      event.preventDefault();
      setSeeingAll(null);
      return;
    }
    leaving();
  }), [navigation]);

  const goBack = () => {
    leaving();
    navigation.goBack();
  };

  // ✕ on the single photographs: the ones no group holds are no longer chosen.
  const removeSingles = () => updateSelection((sel) => {
    let next = sel;
    for (const id of sel.singles) {
      let held = false;
      for (const g of sel.groups.values()) if (g.ids.has(id)) { held = true; break; }
      if (!held) next = untick(next, id);
    }
    return next;
  });

  const toggleOne = useCallback((id) => {
    updateSelection((s) => (isChosen(s, id) ? untick(s, id) : tick(s, id)));
  }, []);
  const isChosenNow = useCallback((id) => isChosen(selection, id), [selection]);

  // Read-only. `resolveImportJournal` is what can create one, and it is not called here.
  useEffect(() => {
    let live = true;
    JournalApi.listJournals()
      .then((response) => {
        if (!live) return;
        const journals = Array.isArray(response) ? response : response?.items ?? [];
        setJournalName(journals.length > 0 ? journals[journals.length - 1].name : null);
      })
      .catch(() => live && setJournalName(null));
    return () => { live = false; };
  }, []);

  /**
   * 080: the chooser asks for the library, counts it and holds the ticks (FR-001). Import home
   * neither asks nor counts; opening the chooser writes nothing (FR-013).
   */
  const choosePhotos = () => {
    setError(null);
    if (Platform.OS === 'web') {
      // 076: a browser cannot scan a photo library; it can only open its own file chooser.
      setError(importUnavailableMessage());
      return;
    }
    navigation.navigate('ChoosePhotos');
  };

  const {
    start: startRun, stop: stopRun, continueImport, finish: finishRun,
  } = run;
  const runImport = useCallback(async () => {
    if (preparingRef.current) return;
    preparingRef.current = true;
    setPreparing(true);
    setError(null);
    try {
      const journal = await resolveImportJournal();
      setJournalName(journal.name);
      // Exactly what the person chose, read at the press (SC-002). The context refuses a second
      // run while one is going (FR-018).
      startRun({ journalId: journal.id, assetIds: chosenIds(getSelection()) });
    } catch (failure) {
      setError(failure.message);
    } finally {
      preparingRef.current = false;
      setPreparing(false);
    }
  }, [startRun]);

  /*
   * 052 (User Story 1, FR-002 to FR-005): before the journal is resolved or made, and before
   * anything is written or uploaded, a person who has never chosen is asked "Find the people in
   * your photos?". The choice is read on every press -- nothing cached -- so a choice made on the
   * website a minute ago counts here. The same outcomes as the website's Import panel.
   *
   * `pending` holds the press being decided, with who pressed (the signed-in person then). A
   * second press while it is held does nothing. If the signed-in person changes before the import
   * would start, the press is dropped: the next person never answers the previous person's
   * question, nor runs their import.
   */
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [asking, setAsking] = useState(false);
  const [askBusy, setAskBusy] = useState(false);
  const [askError, setAskError] = useState(null);
  useBusyWhile(asking, 'asking'); // 049: the open question stops the links refresh
  const pending = useRef(null);
  const userIdRef = useRef(userId);
  userIdRef.current = userId;

  useEffect(() => () => { pending.current = null; }, []);

  useEffect(() => {
    if (pending.current && pending.current.userId !== userId) {
      pending.current = null;
      setAsking(false);
      setAskBusy(false);
      setAskError(null);
    }
  }, [userId]);

  const stillThisPress = (press) => pending.current === press && press.userId === userIdRef.current;

  const go = () => {
    pending.current = null;
    setAsking(false);
    setAskBusy(false);
    setAskError(null);
    runImport();
  };

  const start = async () => {
    if (pending.current || busyRef.current) return;
    const press = { userId };
    pending.current = press;
    setError(null);
    let settings = null;
    let readFailed = false;
    try {
      settings = await getPeopleSettings();
    } catch {
      readFailed = true;
    }
    if (!stillThisPress(press)) return;
    const decision = decideFindPeople(settings, readFailed);
    if (decision === GO) go();
    else if (decision === ASK) setAsking(true);
    else {
      // FR-005: the choice could not be read, so nothing is imported; pressing again retries.
      pending.current = null;
      setError(COULD_NOT_CHECK_TEXT);
    }
  };

  const answer = async (enabled) => {
    const press = pending.current;
    if (!press || askBusy) return;
    setAskBusy(true);
    setAskError(null);
    let failed = false;
    let unavailable = false;
    try {
      await setPeopleEnabled(enabled);
    } catch (e) {
      failed = true;
      unavailable = e?.status === 409;
    }
    if (!stillThisPress(press)) return;
    // FR-003: a failed "Yes" is never treated as on -- the page stays. A 409 means finding people
    // is not available here, the same as never being asked. FR-004: "Not now" imports whether or
    // not it was saved; a failed save means the question comes back next time.
    if (enabled && failed && !unavailable) {
      setAskBusy(false);
      setAskError(COULD_NOT_TURN_ON_TEXT);
      return;
    }
    go();
  };

  // Closing (the back gesture, the backdrop) saves nothing and imports nothing; the next press asks.
  const closeAsk = () => {
    if (askBusy) return;
    pending.current = null;
    setAsking(false);
    setAskError(null);
  };

  if (seeingAll) {
    return (
      <ChosenPhotosPage
        ids={seeingAll}
        loadAsset={loadThumbnail}
        isChosen={isChosenNow}
        onToggle={toggleOne}
        extraData={selection}
        onBack={() => setSeeingAll(null)}
      />
    );
  }

  // The run, in place of Review or Import home (FR-015, FR-019).
  const uploading = run.phase !== 'grouping' && run.progress?.total != null;
  // `done` counts photographs started, so the one in flight is not yet counted as uploaded: the
  // line and the bar both show the photographs finished (FR-015), starting at "Uploading 0 of M".
  const finished = uploading ? Math.max(0, run.progress.done - 1) : 0;
  let runLine = 'Starting…';
  if (run.phase === 'grouping') runLine = `Grouping — ${fmt(run.progress?.entriesCreated)} entries so far`;
  else if (uploading) runLine = `Uploading ${fmt(finished)} of ${fmt(run.progress.total)}`;
  const share = uploading && run.progress.total > 0 ? finished / run.progress.total : 0;

  const importing = (
    <ScrollView contentContainerStyle={styles.body}>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{runLine}</Text>
        {uploading ? (
          <View style={styles.barTrack} testID="import-progress-bar">
            <View style={[styles.barFill, { width: `${Math.round(share * 100)}%` }]} testID="import-progress-fill" />
          </View>
        ) : (
          <ActivityIndicator style={styles.spinner} color={palette.storyPrimary} />
        )}
        <Text style={styles.cardNote}>{KEEP_OPEN_TEXT}</Text>
      </View>

      {/* Question 14: grouping is not stoppable, so there is no Stop to press. A second press of
          Stop is refused by the run itself (FR-018); the button is also held once pressed. */}
      {run.phase !== 'grouping' && (
        <TouchableOpacity
          style={[styles.stopButton, run.stopRequested && styles.buttonDisabled]}
          onPress={stopRun}
          disabled={run.stopRequested}
          accessibilityRole="button"
          testID="import-stop"
        >
          <Text style={styles.buttonText}>{run.stopRequested ? 'Stopping…' : 'Stop'}</Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );

  const shownError = error ?? run.error;

  /*
   * FR-022, FR-036: what the signed-in person can pick up. "Finish your import" in the place of
   * Continue when nothing is left to upload, or when the open batch has to be finished before
   * anything else can start. Pull-only: nothing reminds the person.
   */
  const mustFinishFirst = run.errorCode === OPEN_BATCH_UNFINISHED;
  const offerFinish = mustFinishFirst || Boolean(unfinished?.groupingPending);
  const offerContinue = !offerFinish && unfinished?.left > 0;
  const offerButton = (offerFinish || offerContinue) ? (
    <TouchableOpacity
      style={[styles.button, busy && styles.buttonDisabled]}
      onPress={offerFinish ? finishRun : continueImport}
      disabled={busy}
      accessibilityRole="button"
    >
      <Text style={styles.buttonText}>
        {offerFinish ? FINISH_IMPORT_LABEL : continueLabel(unfinished.left)}
      </Text>
    </TouchableOpacity>
  ) : null;
  let offerNote = null;
  if (offerContinue) {
    offerNote = `${fmt(unfinished.left)} of ${fmt(unfinished.total)} photographs are left. `
      + 'The ones already uploaded will not be sent again.';
  } else if (unfinished?.groupingPending) {
    const all = unfinished.total === 1 ? 'The 1 photograph is' : `All ${fmt(unfinished.total)} photographs are`;
    offerNote = `${all} uploaded. The last step, making the entries, did not finish. Nothing will be uploaded again.`;
  } else if (offerFinish) {
    offerNote = 'An earlier import\'s last step, making the entries, did not finish. Finishing it uploads nothing.';
  }

  // An incomplete run's warning points at "Finish your import" when that button is offered for it.
  const ungroupedWarning = `Some photographs are still ungrouped. ${
    offerFinish ? `Press ${FINISH_IMPORT_LABEL} to finish them` : 'Import again to finish them'
  } — nothing already created will be duplicated.`;

  // What happened, under Review or under Import home.
  const outcome = (
    <>
      {busy && !running && (
        <View style={styles.progress}>
          <ActivityIndicator color={palette.storyPrimary} />
          <Text style={styles.progressText}>Starting…</Text>
        </View>
      )}

      {shownError && <Text style={styles.error}>{shownError}</Text>}

      {/* FR-036: under Review, the open batch is finished first; the choice is kept for after. */}
      {reviewing && mustFinishFirst && offerButton}

      {/* A previous run's summary belongs to Import home, never under a new choice's Review. */}
      {result && !reviewing && !result.stopped && (
        <View style={styles.summary}>
          <Text style={styles.summaryTitle}>Done</Text>
          <Text style={styles.summaryLine}>{result.entriesCreated} entries created</Text>
          {/* A finish uploads nothing, so it has no library or date counts to give. */}
          {!result.finishedOnly && (
            <Text style={styles.summaryLine}>{result.duplicates} already in your library</Text>
          )}
          {/* Waiting, not lost: a held photograph needs a date only a person can supply. */}
          {!result.finishedOnly && (
            <Text style={styles.summaryLine}>{result.held} waiting for a date</Text>
          )}
          {result.skipped > 0 && (
            <Text style={styles.summaryLine}>{result.skipped} already uploaded earlier</Text>
          )}
          {result.failed > 0 && (
            <Text style={styles.summaryLine}>{result.failed} could not be read or uploaded</Text>
          )}
          {result.incomplete && (
            <Text style={styles.error}>{ungroupedWarning}</Text>
          )}
        </View>
      )}
    </>
  );

  // FR-017: after a stop, what arrived and what did not. From the runner's result only. The
  // counts are of the whole choice when it is remembered (a continue's run holds only what was
  // left): M the remembered total, N of it what is no longer left.
  const wholeChoice = unfinished
    ? { imported: unfinished.done, total: unfinished.total }
    : { imported: result?.uploaded, total: result?.total };
  const stoppedCard = result?.stopped ? (
    <View style={styles.summary}>
      <Text style={styles.summaryLine}>
        {stoppedMessage({ ...wholeChoice, entries: result.entriesCreated })}
      </Text>
      {result.duplicates > 0 && (
        <Text style={styles.cardNote}>{`${fmt(result.duplicates)} already in your library`}</Text>
      )}
      {result.failed > 0 && (
        <Text style={styles.cardNote}>{`${fmt(result.failed)} could not be read or uploaded`}</Text>
      )}
      {result.incomplete && (
        <Text style={styles.error}>{ungroupedWarning}</Text>
      )}
    </View>
  ) : null;
  const stoppedView = Boolean(stoppedCard) && !running && !reviewing;

  let title = 'Import photos';
  if (reviewing) title = 'Review';
  else if (stoppedView) title = 'Import stopped';

  let body;
  if (running) {
    body = importing;
  } else if (reviewing) {
    body = (
      <ImportReview
        rows={rows}
        journalName={journalName}
        videos={videos}
        previewIds={previewIds}
        loadAsset={loadThumbnail}
        collecting={isCollecting(selection)}
        busy={busy}
        onRemoveGroup={(id) => updateSelection((sel) => removeGroup(sel, id))}
        onRemoveSingles={removeSingles}
        onSeeAll={() => setSeeingAll(chosenIds(getSelection()))}
        onImport={start}
      >
        {outcome}
      </ImportReview>
    );
  } else if (stoppedView) {
    body = (
      <ScrollView contentContainerStyle={styles.body}>
        {stoppedCard}
        {shownError && <Text style={styles.error}>{shownError}</Text>}
        {offerButton}
        <TouchableOpacity style={styles.secondaryButton} onPress={choosePhotos} accessibilityRole="button">
          <Text style={styles.secondaryButtonText}>Choose photos again</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  } else {
    body = (
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={styles.lede}>
          Your photographs will be grouped into entries by where and when they were taken.
          Nothing is published — every entry is private until you say otherwise.
        </Text>

        <Text style={styles.destination}>
          {journalName
            ? `Entries will go into ${journalName}.`
            : 'A journal will be created for these entries.'}
        </Text>

        {/* FR-022: the unfinished import first, then choosing photographs again beside it. */}
        {offerButton && (
          <View style={[styles.card, styles.offerCard]}>
            <Text style={styles.cardTitle}>You have an import to finish</Text>
            <Text style={[styles.cardNote, styles.offerNote]}>{offerNote}</Text>
            {offerButton}
          </View>
        )}

        <TouchableOpacity
          style={offerButton ? styles.secondaryButton : [styles.button, busy && styles.buttonDisabled]}
          onPress={choosePhotos}
          disabled={busy}
          accessibilityRole="button"
        >
          <Text style={offerButton ? styles.secondaryButtonText : styles.buttonText}>Choose photos</Text>
        </TouchableOpacity>

        {outcome}
      </ScrollView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        {reviewing ? (
          <TouchableOpacity
            style={styles.headerSide}
            onPress={busy ? undefined : choosePhotos}
            disabled={busy}
            accessibilityRole="button"
          >
            <Ionicons name="chevron-back" size={26} color={palette.textLabel} />
            <Text style={styles.headerLink}>Change choice</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.headerSide} onPress={goBack} testID="import-back">
            <Ionicons name="chevron-back" size={26} color={palette.textLabel} />
          </TouchableOpacity>
        )}
        <Text style={styles.headerTitle}>{title}</Text>
        <View style={styles.headerSide} />
      </View>

      {body}

      <FindPeopleSheet
        visible={asking}
        error={askError}
        busy={askBusy}
        onYes={() => answer(true)}
        onNotNow={() => answer(false)}
        onClose={closeAsk}
      />
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  container: { flex: 1, backgroundColor: p.background },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 12, backgroundColor: p.surface,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.sheetHandle,
  },
  headerTitle: { fontSize: 17, fontWeight: '600', color: p.textLabel },
  headerSide: { flexDirection: 'row', alignItems: 'center', minWidth: 120 },
  headerLink: { fontSize: 16, color: p.textLabel },
  body: { padding: 16 },
  lede: { fontSize: 15, color: p.textLabelSecondary, lineHeight: 21, marginBottom: 16 },
  destination: { fontSize: 14, color: p.textLabelTertiary, marginBottom: 20 },
  button: {
    backgroundColor: p.storyPrimary, borderRadius: 10, paddingVertical: 14,
    alignItems: 'center', marginBottom: 16,
  },
  buttonDisabled: { backgroundColor: p.photoPlaceholder },
  buttonText: { color: p.onPrimary, fontSize: 16, fontWeight: '600' },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 },
  progressText: { fontSize: 14, color: p.textLabelSecondary },
  error: { color: p.dangerDeep, fontSize: 14, marginBottom: 12 },
  summary: { backgroundColor: p.surface, borderRadius: 10, padding: 16, marginBottom: 16 },
  card: { backgroundColor: p.surface, borderRadius: 10, padding: 16, marginBottom: 16 },
  cardTitle: { fontSize: 17, fontWeight: '700', color: p.textLabel, marginBottom: 10 },
  cardNote: { fontSize: 13, color: p.textLabelTertiary, lineHeight: 18 },
  offerCard: { borderWidth: 1, borderColor: p.storyPrimary },
  offerNote: { marginBottom: 12 },
  barTrack: {
    height: 6, borderRadius: 3, backgroundColor: p.sheetHandle, overflow: 'hidden', marginBottom: 10,
  },
  barFill: { height: 6, borderRadius: 3, backgroundColor: p.storyPrimary },
  spinner: { alignSelf: 'flex-start', marginBottom: 10 },
  stopButton: {
    backgroundColor: p.dangerDeep, borderRadius: 10, paddingVertical: 14, alignItems: 'center',
  },
  secondaryButton: {
    borderWidth: 1, borderColor: p.storyPrimary, backgroundColor: p.surface, borderRadius: 10,
    paddingVertical: 14, alignItems: 'center', marginBottom: 16,
  },
  secondaryButtonText: { color: p.storyPrimary, fontSize: 16, fontWeight: '600' },
  summaryTitle: { fontSize: 16, fontWeight: '700', marginBottom: 8, color: p.textLabel },
  summaryLine: { fontSize: 14, color: p.textLabelSecondary, marginBottom: 4 },
}));
