import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
} from 'react-native';
// expo-image opens iPhone library addresses (see PhotoGrid.js).
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import PhotoGrid from './PhotoGrid';
import {
  bigImportLine, importButtonLabel, isBigImport, videosNotImportedLine,
} from '../../utils/importWording';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';

/**
 * Review (feature 080, T037; contracts/ui-states.md, Phone, "Review"): what will be imported,
 * shown on the Import screen once the person has chosen photographs (FR-010).
 *
 * <p>
 * The total and the journal the entries will go into, the videos line (FR-007), each group with
 * its count and a ✕ that removes it (FR-011), the single photographs as one row, a few
 * thumbnails with "See all" (a full page, `ChosenPhotosPage` below, never a popup), the
 * big-import line from 1,000 as text on the page (FR-012), and the button that states the number
 * it will import. The button is held while a Select all is still gathering its photographs, so a
 * partial choice is never imported.
 * </p>
 *
 * <p>
 * Props in, taps out: the Import screen owns the choice, the journal, the people question and the
 * run. The media library is reached only through `loadAsset(id)` (resolving to `{ uri }` or
 * null), so this file loads under jest and in the browser build. Nothing here writes anything
 * (FR-013).
 * </p>
 */

const fmt = (count) => count.toLocaleString('en-US');
const photographs = (count) => `${fmt(count)} ${count === 1 ? 'photograph' : 'photographs'}`;
const STILL_GATHERING_TEXT = 'Still gathering your photographs…';

function groupTitle(group) {
  return group.kind === 'year' ? `Year ${group.label}` : group.label;
}

function groupDetail(group) {
  return group.kind === 'album' ? `Album · ${photographs(group.count)}` : photographs(group.count);
}

// Resolves ids to { id, uri } through loadAsset; a photograph the library no longer has is
// { id, uri: null }. Results are kept across renders, keyed by id.
function useAssets(loadAsset) {
  const [assets, setAssets] = useState(() => new Map());
  const asked = useRef(new Set());
  const live = useRef(true);
  useEffect(() => () => { live.current = false; }, []);

  const want = useCallback((ids) => {
    const fresh = ids.filter((id) => !asked.current.has(id));
    if (fresh.length === 0) return;
    fresh.forEach((id) => asked.current.add(id));
    Promise.all(fresh.map((id) => Promise.resolve()
      .then(() => loadAsset(id))
      .then((info) => ({ id, uri: info?.uri ?? null }), () => ({ id, uri: null }))))
      .then((got) => {
        if (!live.current) return;
        setAssets((prev) => {
          const next = new Map(prev);
          got.forEach((a) => next.set(a.id, a));
          return next;
        });
      });
  }, [loadAsset]);

  return [assets, want];
}

export default function ImportReview({
  rows, journalName, videos, previewIds, loadAsset, collecting = false, busy = false,
  onRemoveGroup, onRemoveSingles, onSeeAll, onImport, children,
}) {
  const styles = useStyles();
  const { palette } = useLook();
  const [assets, want] = useAssets(loadAsset);
  const previewKey = previewIds.join('\n');

  useEffect(() => { want(previewIds); }, [previewKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const held = collecting || busy;
  const videosLine = videosNotImportedLine(videos ?? 0);

  const removeButton = (testID, onPress) => (
    <TouchableOpacity
      testID={testID}
      onPress={busy ? undefined : onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel="Remove"
      hitSlop={10}
    >
      <Ionicons name="close" size={22} color={busy ? palette.textLabelTertiary : palette.danger} />
    </TouchableOpacity>
  );

  return (
    <View style={styles.page}>
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.card}>
          <Text style={styles.total}>{photographs(rows.total)}</Text>
          <Text style={styles.detail}>
            {journalName
              ? `will be imported into ${journalName}. Nothing else is imported.`
              : 'A journal will be created for these entries.'}
          </Text>
          {videosLine && <Text style={styles.detail}>{videosLine}</Text>}
        </View>

        {rows.groups.map((group) => (
          <View key={group.id} style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>{groupTitle(group)}</Text>
              <Text style={styles.detail}>{groupDetail(group)}</Text>
            </View>
            {removeButton(`review-remove-${group.id}`, () => onRemoveGroup(group.id))}
          </View>
        ))}

        {rows.singles > 0 && (
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>
                {`${fmt(rows.singles)} single ${rows.singles === 1 ? 'photograph' : 'photographs'}`}
              </Text>
            </View>
            {removeButton('review-remove-singles', onRemoveSingles)}
          </View>
        )}

        {previewIds.length > 0 && (
          <View style={styles.thumbs}>
            {previewIds.map((id) => {
              const uri = assets.get(id)?.uri;
              return (
                <View key={id} style={styles.thumb}>
                  {uri ? <Image testID={`review-thumb-${id}`} source={{ uri }} style={styles.thumbImage} contentFit="cover" /> : null}
                </View>
              );
            })}
          </View>
        )}

        <TouchableOpacity testID="review-see-all" onPress={onSeeAll} accessibilityRole="button" style={styles.seeAll}>
          <Text style={styles.link}>{`See all ${fmt(rows.total)}`}</Text>
        </TouchableOpacity>

        {isBigImport(rows.total) && (
          <View style={styles.notice}>
            <Text style={styles.noticeText}>{bigImportLine(rows.total)}</Text>
          </View>
        )}

        {children}
      </ScrollView>

      <View style={styles.footer}>
        {collecting && <Text style={styles.gathering}>{STILL_GATHERING_TEXT}</Text>}
        <TouchableOpacity
          testID="review-import"
          style={[styles.button, held && styles.buttonDisabled]}
          onPress={held ? undefined : onImport}
          disabled={held}
          accessibilityRole="button"
          accessibilityState={{ disabled: held }}
        >
          <Text style={styles.buttonText}>{busy ? 'Importing…' : importButtonLabel(rows.total)}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const CHOSEN_HEADER_HEIGHT = 36;
const CHOSEN_PAGE = 60; // photographs read at a time, as the grid draws them

/**
 * "See all" (FR-010): every chosen photograph, four to a row, as a full page in place of the
 * Import screen, never a popup. Only the rows drawn are read from the library; a tap ticks or
 * unticks a photograph, as in the chooser. `ids` is the choice when the page was opened, so an
 * untick does not pull the photograph out from under the person's finger.
 */
export function ChosenPhotosPage({ ids, loadAsset, isChosen, onToggle, onBack, extraData }) {
  const styles = useStyles();
  const { palette } = useLook();
  const [assets, want] = useAssets(loadAsset);

  const onNeed = useCallback((_key, upTo) => {
    want(ids.slice(0, Math.min(ids.length, Math.ceil(upTo / CHOSEN_PAGE) * CHOSEN_PAGE)));
  }, [ids, want]);

  // The grid shows a section's photographs in order up to the first one not yet read.
  const loaded = [];
  for (const id of ids) {
    const asset = assets.get(id);
    if (!asset) break;
    loaded.push({ id, uri: asset.uri ?? undefined });
  }
  const sections = [{ key: 'chosen', count: ids.length, assets: loaded, complete: loaded.length === ids.length }];

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity testID="chosen-back" onPress={onBack} style={styles.headerSide} accessibilityRole="button">
          <Ionicons name="chevron-back" size={26} color={palette.textLabel} />
          <Text style={styles.headerBack}>Review</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Chosen photos</Text>
        <View style={styles.headerSide} />
      </View>
      <PhotoGrid
        sections={sections}
        isChosen={isChosen}
        onToggle={onToggle}
        onNeed={onNeed}
        extraData={extraData}
        headerHeight={CHOSEN_HEADER_HEIGHT}
        renderHeader={() => (
          <View style={styles.chosenHeading}>
            <Text style={styles.detail}>{photographs(ids.length)}</Text>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  page: { flex: 1 },
  body: { padding: 16, gap: 8 },
  card: { backgroundColor: p.surface, borderRadius: 10, padding: 14, gap: 4 },
  total: { fontSize: 18, fontWeight: '700', color: p.textLabel },
  detail: { fontSize: 13, color: p.textLabelTertiary, lineHeight: 18 },
  row: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12,
    backgroundColor: p.surface, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12,
  },
  rowText: { flex: 1 },
  rowTitle: { fontSize: 16, fontWeight: '700', color: p.textLabel, marginBottom: 2 },
  thumbs: { flexDirection: 'row', gap: 4 },
  thumb: { flex: 1, aspectRatio: 1, overflow: 'hidden', backgroundColor: p.photoPlaceholder },
  thumbImage: { width: '100%', height: '100%' },
  seeAll: { paddingVertical: 6 },
  link: { fontSize: 15, fontWeight: '600', color: p.primaryText },
  notice: { backgroundColor: p.noticeTint, borderRadius: 10, padding: 12 },
  noticeText: { fontSize: 14, lineHeight: 19, color: p.noticeText },
  footer: {
    paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10, gap: 8, backgroundColor: p.surface,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.sheetHandle,
  },
  gathering: { fontSize: 13, color: p.textLabelTertiary, textAlign: 'center' },
  button: { backgroundColor: p.storyPrimary, borderRadius: 10, paddingVertical: 14, alignItems: 'center' },
  buttonDisabled: { backgroundColor: p.primaryDisabled },
  buttonText: { color: p.onPrimary, fontSize: 16, fontWeight: '600' },
  container: { flex: 1, backgroundColor: p.background },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 12, backgroundColor: p.surface,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.sheetHandle,
  },
  headerSide: { flexDirection: 'row', alignItems: 'center', minWidth: 80 },
  headerBack: { fontSize: 16, color: p.textLabel },
  headerTitle: { fontSize: 17, fontWeight: '600', color: p.textLabel },
  chosenHeading: { flex: 1, justifyContent: 'center' },
}));
