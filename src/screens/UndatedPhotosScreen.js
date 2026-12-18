import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  TextInput, ActivityIndicator, SafeAreaView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DerivativeImage from '../components/media/DerivativeImage';
import { FailedSlot } from '../components/media/FailedTile';
import { ViewportScrollView, ViewportTile } from '../components/media/ViewportLists';

import HoldingAreaApi from '../api/HoldingAreaApi';
import JournalApi from '../api/JournalApi';
import { resolveImportJournal } from '../utils/resolveImportJournal';
import { parsePeriodDate, formatPeriodDate } from '../utils/periodDate';
import { makeStyles } from '../theme/makeStyles';
import { useLook } from '../theme/LookProvider';


/**
 * The holding area — photographs waiting for a date (FR-013, User Story 4, T064).
 *
 * <p>
 * The import screen reports "1,203 waiting for a date". Until this existed, nothing on the phone
 * could act on that line: an import started here had to be finished on the web client, or not at
 * all. This is the phone twin of `foot-print-web/src/pages/Import/UndatedPhotosPage.jsx` and
 * follows the same rules, because the two must not disagree about what "1978" means.
 * </p>
 *
 * <p>
 * <b>A standing workspace, not a step in an import</b> (FR-013a). Somebody may date a few today
 * and the rest in a month, so nothing here is scoped to a batch and it is reachable from Settings
 * with no import in sight.
 * </p>
 *
 * <p>
 * <b>Nothing here asserts an occasion.</b> A shared-place hint offers to *select*; only the person
 * creates (Principle I). Revision 1 made an entry per undated photograph dated "today", which
 * turned a shoebox of scans into a thousand entries about nothing.
 * </p>
 *
 * <p>
 * <b>Deliberately thin.</b> Every rule lives in `parsePeriodDate`, `formatPeriodDate` and
 * `resolveImportJournal`, which are tested; this file imports `ApiClient`, which throws under
 * jest, so nothing in it can be. It needs a device.
 * </p>
 */
export default function UndatedPhotosScreen({ navigation }) {
  const styles = useStyles();
  const { palette } = useLook();
  const [held, setHeld] = useState(null);
  const [selected, setSelected] = useState([]);
  const [dateText, setDateText] = useState('');
  const [journalName, setJournalName] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [done, setDone] = useState(null);
  const [error, setError] = useState(null);

  /**
   * One page. With no cursor this replaces everything, which is what a reload after creating an
   * entry wants — the holding area has just changed. With a cursor it appends, so a selection
   * made on the first page survives loading the second.
   *
   * `locationHints` accumulate too: the server computes them per page, so a hint from page one
   * still describes page one's photographs and is not made wrong by page two arriving.
   */
  const load = useCallback(async (after = null) => {
    try {
      const page = await HoldingAreaApi.listUndated(200, after);
      const safe = {
        photos: page?.photos ?? [],
        total: page?.total ?? 0,
        locationHints: page?.locationHints ?? [],
        // Both, not either. Without a cursor there is nothing to ask for, so "more" would give
        // a Load more that re-fetches the first page for ever — and tapping something that
        // silently does nothing is a worse failure than a missing button. The server sets the
        // two together today; this is not depending on it.
        hasMore: Boolean(page?.hasMore && page?.nextCursor),
        nextCursor: page?.nextCursor ?? null,
      };

      setHeld((current) => (after && current
        ? {
          ...safe,
          photos: [...current.photos, ...safe.photos],
          locationHints: [...current.locationHints, ...safe.locationHints],
        }
        : safe));
    } catch (failure) {
      setError(failure.message);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Read-only. `resolveImportJournal` is what can create one, and it waits for the button:
  // opening a screen is not consent to write anything.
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

  const period = parsePeriodDate(dateText);
  const partial = held ? held.photos.length < held.total : false;

  const toggle = (mediaId) => setSelected((current) =>
    (current.includes(mediaId) ? current.filter((id) => id !== mediaId) : [...current, mediaId]));

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      await load(held?.nextCursor ?? null);
    } finally {
      setLoadingMore(false);
    }
  };

  const create = async () => {
    if (!period || selected.length === 0) return;

    setBusy(true);
    setError(null);
    setDone(null);

    try {
      const journal = await resolveImportJournal();
      setJournalName(journal.name);

      const result = await HoldingAreaApi.groupUndated({
        mediaIds: selected,
        journalId: journal.id,
        date: period.date,
        datePrecision: period.datePrecision,
      });

      setDone(result);
      setSelected([]);
      setDateText('');
      await load();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={26} color={palette.textLabel} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Waiting for a date</Text>
        <View style={{ width: 26 }} />
      </View>

      <ViewportScrollView contentContainerStyle={styles.body}>
        <Text style={styles.lede}>
          These photographs carry no date the import could read. Choose some, say when they were
          taken, and they become one entry. If you only know the year, say the year.
        </Text>

        <Text style={styles.destination}>
          {journalName
            ? `Entries will go into ${journalName}.`
            : 'A journal will be created for these entries.'}
        </Text>

        {/* "1,203" above a grid of 200 was the web defect: the count right, the grid short,
            and nothing admitting the difference. */}
        {held && held.total > 0 && (
          <Text style={styles.count}>
            {partial
              ? `Showing ${held.photos.length.toLocaleString()} of ${held.total.toLocaleString()}`
              : `${held.total.toLocaleString()} ${held.total === 1 ? 'photograph' : 'photographs'}`}
          </Text>
        )}

        {error && <Text style={styles.error}>{error}</Text>}

        {done && (
          <Text style={styles.done}>
            {`Entry created from ${done.photoCount} ${done.photoCount === 1 ? 'photograph' : 'photographs'}. `}
            {done.remainingUndated > 0
              ? `${done.remainingUndated.toLocaleString()} still waiting.`
              : 'Nothing left waiting.'}
          </Text>
        )}

        {held && held.photos.length === 0 && (
          <Text style={styles.empty}>Nothing is waiting for a date.</Text>
        )}

        {/* Offered, never applied. The wording stays conditional: this says where photographs
            were taken and claims no occasion (Principle I). */}
        {held?.locationHints?.map((hint, index) => (
          <View style={styles.hint} key={`${hint.lat},${hint.lng},${index}`}>
            <Text style={styles.hintText}>
              {`${hint.photoCount} photographs were taken near each other, within ${hint.radiusMetres} metres`}
              {/* Scoped honestly — a hint is computed over one page and cannot see photographs
                  not yet fetched. */}
              {partial ? ` — among the ${held.photos.length.toLocaleString()} loaded so far.` : '.'}
            </Text>
            <TouchableOpacity
              style={styles.hintButton}
              onPress={() => setSelected(hint.mediaIds ?? [])}
            >
              <Text style={styles.hintButtonText}>{`Select these ${hint.photoCount}`}</Text>
            </TouchableOpacity>
          </View>
        ))}

        <View style={styles.grid}>
          {held?.photos.map((photo) => {
            const isSelected = selected.includes(photo.mediaId);
            return (
              <ViewportTile key={photo.mediaId} style={styles.tileCell}>
              <FailedSlot style={[styles.tile, isSelected && styles.tileSelected]}>
              {(onFailedOwner) => (
              <TouchableOpacity
                style={{ flex: 1 }}
                onPress={() => toggle(photo.mediaId)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isSelected }}
                accessibilityLabel={`Select ${photo.originalFileName ?? photo.mediaId}`}
              >
                <DerivativeImage media={photo} style={styles.thumb} onFailedOwner={onFailedOwner} />
                {isSelected && (
                  <View style={styles.tick}>
                    <Ionicons name="checkmark-circle" size={22} color={palette.storyPrimary} />
                  </View>
                )}
                {/* Often the only clue there is — "Christmas1978.jpg" is the whole reason
                    somebody can date it at all. */}
                <Text style={styles.tileName} numberOfLines={1}>
                  {photo.originalFileName ?? photo.mediaId}
                </Text>
              </TouchableOpacity>
              )}
              </FailedSlot>
              </ViewportTile>
            );
          })}
        </View>

        {held?.hasMore && (
          <TouchableOpacity style={styles.more} onPress={loadMore} disabled={loadingMore || busy}>
            <Text style={styles.moreText}>{loadingMore ? 'Loading…' : 'Load more'}</Text>
          </TouchableOpacity>
        )}

        {held && held.photos.length > 0 && (
          <View style={styles.actions}>
            <Text style={styles.label}>When were these taken?</Text>
            <TextInput
              style={styles.input}
              value={dateText}
              onChangeText={setDateText}
              placeholder="1978, 1978-07, or 1978-07-04"
              placeholderTextColor={palette.placeholderUndated}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!busy}
              accessibilityLabel="When were these taken?"
            />

            {/* Shown back before anything is created. Otherwise "1978" quietly becoming
                1 January 1978 is something somebody discovers in their journal later. */}
            {dateText.trim() !== '' && (
              <Text style={styles.reading}>
                {period
                  ? `Reads as ${formatPeriodDate(period.date, period.datePrecision)}`
                  : 'Not a date — try a year, a month, or a full date.'}
              </Text>
            )}

            <TouchableOpacity
              style={[styles.create, (busy || !period || selected.length === 0) && styles.createDisabled]}
              onPress={create}
              disabled={busy || !period || selected.length === 0}
            >
              {busy
                ? <ActivityIndicator color={palette.onPrimary} />
                : (
                  <Text style={styles.createText}>
                    {`Create an entry from ${selected.length} ${selected.length === 1 ? 'photograph' : 'photographs'}`}
                  </Text>
                )}
            </TouchableOpacity>
          </View>
        )}
      </ViewportScrollView>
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
  body: { padding: 16, paddingBottom: 40 },
  lede: { fontSize: 15, color: p.textLabelSecondary, lineHeight: 21, marginBottom: 12 },
  destination: { fontSize: 14, color: p.textLabelTertiary, marginBottom: 12 },
  count: { fontSize: 15, fontWeight: '600', color: p.textLabel, marginBottom: 12 },
  error: { color: p.dangerDeep, fontSize: 14, marginBottom: 12 },
  done: { color: p.successForest, fontSize: 14, marginBottom: 12 },
  empty: { color: p.textLabelTertiary, fontSize: 15, marginVertical: 12 },
  hint: {
    backgroundColor: p.surface, borderRadius: 10, padding: 12, marginBottom: 10,
    borderWidth: StyleSheet.hairlineWidth, borderColor: p.lineUndated,
  },
  hintText: { fontSize: 14, color: p.textLabelSecondary, marginBottom: 8 },
  hintButton: {
    alignSelf: 'flex-start', borderWidth: 1, borderColor: p.storyPrimary,
    borderRadius: 6, paddingVertical: 6, paddingHorizontal: 12,
  },
  hintButtonText: { color: p.storyPrimary, fontSize: 13 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 8 },
  // The three-up width lives on the ViewportTile wrapper (the grid's direct child); the tile fills it.
  tileCell: { width: '31%' },
  tile: {
    width: '100%', borderRadius: 8, overflow: 'hidden', backgroundColor: p.surface,
    borderWidth: 2, borderColor: p.transparent,
  },
  tileSelected: { borderColor: p.storyPrimary },
  thumb: { width: '100%', aspectRatio: 1, backgroundColor: p.fillStory },
  tick: { position: 'absolute', top: 4, left: 4 },
  tileName: { fontSize: 11, color: p.textLabelTertiary, padding: 4 },
  more: {
    alignSelf: 'flex-start', borderWidth: 1, borderColor: p.storyPrimary,
    borderRadius: 8, paddingVertical: 8, paddingHorizontal: 18, marginBottom: 12,
  },
  moreText: { color: p.storyPrimary, fontSize: 14 },
  actions: { marginTop: 8 },
  label: { fontSize: 13, color: p.textLabelTertiary, marginBottom: 6 },
  input: {
    backgroundColor: p.surface, borderWidth: 1, borderColor: p.lineUndatedStrong, borderRadius: 8,
    paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, color: p.textLabel,
  },
  reading: { fontSize: 13, color: p.textLabelTertiary, marginTop: 6 },
  create: {
    marginTop: 12, backgroundColor: p.storyPrimary, borderRadius: 10,
    paddingVertical: 14, alignItems: 'center',
  },
  createDisabled: { backgroundColor: p.photoPlaceholder },
  createText: { color: p.onPrimary, fontSize: 16, fontWeight: '600' },
}));
