import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, FlatList, ActivityIndicator, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import PhotoGrid from '../components/import/PhotoGrid';
import ChooserBar from '../components/import/ChooserBar';
import { createLibraryIndex, selectAll, groupId } from '../utils/libraryIndex';
import * as selectionStore from '../utils/importSelectionStore';
import { useImportSelection } from '../utils/importSelectionStore';
import {
  tick, untick, isChosen, isGroupSelected, removeGroup, chosenCount,
} from '../utils/importSelection';
import { videosNotImportedLine } from '../utils/importWording';
import { makeStyles } from '../theme/makeStyles';
import { useLook } from '../theme/LookProvider';

/**
 * Choose photos (feature 080, T027; contracts/ui-states.md, Phone): the full page on which a
 * person chooses the photographs to import, before anything is imported (FR-001).
 *
 * <p>
 * Two views. <b>Library</b> lists the years that have photographs, newest first, with counts; a
 * year opens to its months, each with its photographs below it (FR-002). <b>Albums</b> lists the
 * person's albums with counts. Every year, month and album has Select all N, which becomes
 * Unselect all N, usable without opening it (FR-003); every photograph shown ticks on its own
 * (FR-004). The ticks live in the shared selection store, so they are kept while the person moves
 * between the views and to and from the Import screen (FR-006). Only photographs are offered; the
 * Library says how many videos will not be imported (FR-007). Counts come from the library index
 * without reading every photograph, and a month's photographs are read as the person scrolls
 * (FR-008).
 * </p>
 *
 * <p>
 * <b>The media library is loaded lazily</b>, only on a phone: the browser build of the app (076)
 * loads this screen too, and there the page only says the chooser needs the phone.
 * </p>
 *
 * <p>
 * What needs a device: the permission dialog, the iPhone "limited" picker and real thumbnails.
 * </p>
 */

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September',
  'October', 'November', 'December'];
const GRID_PAGE = 120; // a month's photographs are read this many at a time, as the grid needs them
const MONTH_HEADER_HEIGHT = 104;

export const DENIED_TEXT = 'FootPrint needs access to your photos to import them. You can grant it in Settings.';
const LIMITED_TEXT = 'FootPrint can see only the photographs you allowed.';
const WEB_TEXT = 'Choosing photographs to import needs the FootPrint app on your phone.';
const COULD_NOT_READ_TEXT = 'Your photographs could not be read. Try again.';

const fmt = (count) => count.toLocaleString('en-US');
const photographsText = (count) => `${fmt(count)} ${count === 1 ? 'photograph' : 'photographs'}`;
const selectLabel = (selected, total) => `${selected ? 'Unselect' : 'Select'} all ${fmt(total)}`;
const monthLabel = (year, month) => `${MONTHS[month]} ${year}`;

let mediaLibrary = null;
// Required on first use, never at load: the browser build must not evaluate the native module.
function loadMediaLibrary() {
  if (!mediaLibrary) mediaLibrary = require('expo-media-library/legacy'); // eslint-disable-line global-require
  return mediaLibrary;
}

export default function ChoosePhotosScreen({ navigation }) {
  const styles = useStyles();
  const { palette } = useLook();
  const selection = useImportSelection();

  const [access, setAccess] = useState(Platform.OS === 'web' ? 'web' : 'asking'); // asking | granted | denied | web
  const [limited, setLimited] = useState(false);
  const [library, setLibrary] = useState(null); // { years, albums, videos }
  const [view, setView] = useState('library');
  const [year, setYear] = useState(null);
  const [sections, setSections] = useState(null); // the open year's months
  const [error, setError] = useState(null);

  const indexRef = useRef(null);
  const live = useRef(true);
  useEffect(() => () => { live.current = false; }, []);

  const loadLibrary = useCallback(async () => {
    const index = indexRef.current;
    setError(null);
    setLibrary(null);
    try {
      const [years, albums, videos] = await Promise.all([
        index.years(),
        index.albums(),
        // The line is information, not a gate: a library that cannot count its videos still lets
        // the person choose photographs.
        index.videoCount().catch(() => 0),
      ]);
      if (live.current) setLibrary({ years, albums, videos });
    } catch {
      if (live.current) setError(COULD_NOT_READ_TEXT);
    }
  }, []);

  // Asked only once the page is open: opening Import home asks for nothing (T019).
  useEffect(() => {
    if (Platform.OS === 'web') return;
    (async () => {
      const lib = loadMediaLibrary();
      let answer;
      try {
        // Photographs only: the app declares photograph access alone on Android (T012).
        answer = await lib.requestPermissionsAsync(false, ['photo']);
      } catch {
        answer = { status: 'denied' };
      }
      if (!live.current) return;
      if (answer?.status !== 'granted') {
        setAccess('denied');
        return;
      }
      indexRef.current = createLibraryIndex(lib);
      setLimited(answer.accessPrivileges === 'limited');
      setAccess('granted');
      loadLibrary();
    })();
  }, [loadLibrary]);

  // iPhone (and Android 14+) limited access: the system's own list of allowed photographs. It
  // does not say what changed, so everything is counted again once it closes.
  const manage = async () => {
    try {
      await loadMediaLibrary().presentPermissionsPickerAsync(['photo']);
    } catch {
      // Nothing changed; the counts below still stand.
    }
    if (!live.current) return;
    setYear(null);
    setSections(null);
    await loadLibrary();
  };

  // ---- the open year ----------------------------------------------------------------------

  const pages = useRef(new Map()); // section key -> { group, assets, cursor, done, loading, wanted }

  const openYear = useCallback(async (y) => {
    setYear(y);
    setSections(null);
    setError(null);
    const forYear = new Map();
    pages.current = forYear;
    try {
      const months = await indexRef.current.months(y);
      if (pages.current !== forYear) return;
      for (const m of months) {
        const group = { kind: 'month', year: m.year, month: m.month };
        forYear.set(groupId(group), { group, assets: [], cursor: undefined, done: false, loading: false, wanted: 0 });
      }
      setSections(months.map((m) => ({
        key: groupId({ kind: 'month', year: m.year, month: m.month }),
        year: m.year,
        month: m.month,
        count: m.count,
        assets: [],
        complete: false,
      })));
    } catch {
      if (pages.current === forYear) setError(COULD_NOT_READ_TEXT);
    }
  }, []);

  const onNeed = useCallback((key, upTo) => {
    const forYear = pages.current;
    const state = forYear.get(key);
    if (!state) return;
    state.wanted = Math.max(state.wanted, upTo);
    const readMore = () => {
      if (state.loading || state.done || state.assets.length >= state.wanted) return;
      state.loading = true;
      indexRef.current.photos(state.group, { first: GRID_PAGE, after: state.cursor })
        .then((page) => {
          state.loading = false;
          if (pages.current !== forYear || !live.current) return;
          const got = (page.assets ?? []).map((a) => ({ id: a.id, uri: a.uri }));
          state.assets = [...state.assets, ...got];
          state.cursor = page.endCursor;
          state.done = !page.hasNextPage || !page.endCursor || got.length === 0;
          setSections((prev) => prev && prev.map((s) => (
            s.key === key ? { ...s, assets: state.assets, complete: state.done } : s
          )));
          readMore();
        })
        .catch(() => {
          state.loading = false;
          if (pages.current === forYear && live.current) setError(COULD_NOT_READ_TEXT);
        });
    };
    readMore();
  }, []);

  const closeYear = useCallback(() => {
    pages.current = new Map();
    setYear(null);
    setSections(null);
  }, []);

  // The system back (gesture, Android button) closes an open year before it leaves the page.
  const yearRef = useRef(year);
  yearRef.current = year;
  useEffect(() => navigation.addListener('beforeRemove', (event) => {
    if (yearRef.current == null) return;
    event.preventDefault();
    closeYear();
  }), [navigation, closeYear]);

  const back = () => {
    if (year != null) closeYear();
    else navigation.goBack();
  };

  // The bar's Review (T036, FR-009): back to the Import screen, which opened this page and whose
  // Review shows the choice. From inside a year it leaves the page too, so the year is closed
  // first and the system back's listener does not hold the page.
  const review = () => {
    if (chosenCount(selectionStore.getSelection()) === 0) return;
    if (yearRef.current != null) {
      yearRef.current = null;
      closeYear();
    }
    navigation.goBack();
  };

  const switchView = (next) => {
    if (year != null) closeYear();
    setView(next);
  };

  // ---- choosing ---------------------------------------------------------------------------

  const toggleGroup = (group, label, total) => {
    const id = groupId(group);
    if (isGroupSelected(selectionStore.getSelection(), id)) {
      selectionStore.update((s) => removeGroup(s, id)); // the store cancels a collection still running
      return;
    }
    setError(null);
    selectAll(indexRef.current, selectionStore, { group, label, total })
      .catch(() => live.current && setError(COULD_NOT_READ_TEXT));
  };

  const toggleOne = useCallback((id) => {
    selectionStore.update((s) => (isChosen(s, id) ? untick(s, id) : tick(s, id)));
  }, []);

  const isChosenNow = useCallback((id) => isChosen(selection, id), [selection]);

  // A render helper, not a component: a component declared in here would remount on every render.
  const selectButton = ({ group, label, total, wide }) => {
    const selected = isGroupSelected(selection, groupId(group));
    return (
      <TouchableOpacity
        style={wide ? [styles.wideButton, selected && styles.wideButtonOn] : [styles.rowButton, selected && styles.rowButtonOn]}
        onPress={() => toggleGroup(group, label, total)}
        accessibilityRole="button"
        accessibilityState={{ selected }}
      >
        <Text
          style={wide
            ? [styles.wideButtonText, selected && styles.wideButtonTextOn]
            : [styles.rowButtonText, selected && styles.rowButtonTextOn]}
        >
          {selectLabel(selected, total)}
        </Text>
      </TouchableOpacity>
    );
  };

  // ---- drawing ----------------------------------------------------------------------------

  const header = (
    <View style={styles.header}>
      <TouchableOpacity testID="choose-photos-back" onPress={back} style={styles.headerSide} accessibilityRole="button">
        <Ionicons name="chevron-back" size={26} color={palette.textLabel} />
        {year != null && <Text style={styles.headerBack}>{String(year)}</Text>}
      </TouchableOpacity>
      <Text style={styles.headerTitle}>Choose photos</Text>
      <View style={styles.headerSide} />
    </View>
  );

  const tabs = (
    <View style={styles.tabsContainer}>
      <View style={styles.track} accessibilityRole="tablist">
        {[['library', 'Library'], ['albums', 'Albums']].map(([id, label]) => {
          const selected = view === id;
          return (
            <TouchableOpacity
              key={id}
              style={[styles.tab, selected && styles.tabSelected]}
              onPress={() => switchView(id)}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
            >
              <Text style={[styles.tabLabel, selected && styles.tabLabelSelected]}>{label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );

  const message = (text) => (
    <SafeAreaView style={styles.container}>
      {header}
      <View style={styles.body}><Text style={styles.message}>{text}</Text></View>
    </SafeAreaView>
  );

  if (access === 'web') return message(WEB_TEXT);
  if (access === 'denied') return message(DENIED_TEXT);

  const limitedHint = limited && (
    <View style={styles.hint}>
      <Text style={styles.hintText}>{LIMITED_TEXT}</Text>
      <TouchableOpacity onPress={manage} accessibilityRole="button">
        <Text style={styles.hintAction}>Manage</Text>
      </TouchableOpacity>
    </View>
  );

  const errorLine = error && (
    <View style={styles.errorBox}>
      <Text style={styles.error}>{error}</Text>
      {!library && (
        <TouchableOpacity onPress={loadLibrary} accessibilityRole="button">
          <Text style={styles.hintAction}>Try again</Text>
        </TouchableOpacity>
      )}
    </View>
  );

  const spinner = <ActivityIndicator style={styles.spinner} color={palette.storyPrimary} />;

  let content;
  if (!library) {
    content = error ? null : spinner;
  } else if (view === 'library' && year != null) {
    content = sections ? (
      <PhotoGrid
        sections={sections}
        isChosen={isChosenNow}
        onToggle={toggleOne}
        onNeed={onNeed}
        extraData={selection}
        headerHeight={MONTH_HEADER_HEIGHT}
        renderHeader={(section) => (
          <View style={styles.monthHeader}>
            <View style={styles.monthTitleRow}>
              <Text style={styles.monthTitle}>{monthLabel(section.year, section.month)}</Text>
              <Text style={styles.monthCount}>{photographsText(section.count)}</Text>
            </View>
            {selectButton({
              wide: true,
              group: { kind: 'month', year: section.year, month: section.month },
              label: monthLabel(section.year, section.month),
              total: section.count,
            })}
          </View>
        )}
      />
    ) : (!error && spinner);
  } else if (view === 'library') {
    const videos = videosNotImportedLine(library.videos);
    content = (
      <FlatList
        data={library.years}
        keyExtractor={(row) => String(row.year)}
        extraData={selection}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.row} onPress={() => openYear(item.year)} accessibilityRole="button">
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>{String(item.year)}</Text>
              <Text style={styles.rowCount}>{photographsText(item.count)}</Text>
            </View>
            {selectButton({ group: { kind: 'year', year: item.year }, label: String(item.year), total: item.count })}
          </TouchableOpacity>
        )}
        ListEmptyComponent={<Text style={styles.message}>There are no photographs on this phone to choose.</Text>}
        ListFooterComponent={(
          <View>
            {videos && <Text style={styles.note}>{videos}</Text>}
            {library.years.length > 0 && (
              <Text style={styles.note}>
                Tap a year to open its months, or select the whole year. Tap any photograph inside a
                month to choose just that one.
              </Text>
            )}
          </View>
        )}
      />
    );
  } else {
    content = (
      <FlatList
        data={library.albums}
        keyExtractor={(album) => album.id}
        extraData={selection}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>{item.title}</Text>
              <Text style={styles.rowCount}>{photographsText(item.count)}</Text>
            </View>
            {selectButton({ group: { kind: 'album', albumId: item.id }, label: item.title, total: item.count })}
          </View>
        )}
        ListEmptyComponent={<Text style={styles.message}>There are no albums with photographs on this phone.</Text>}
        ListFooterComponent={library.albums.length > 0 && (
          <Text style={styles.note}>A photograph that is in an album and in a year is counted once.</Text>
        )}
      />
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {header}
      {tabs}
      {limitedHint}
      {errorLine}
      <View style={styles.content}>{content}</View>
      {library && <ChooserBar count={chosenCount(selection)} onReview={review} />}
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
  headerSide: { flexDirection: 'row', alignItems: 'center', minWidth: 64 },
  headerBack: { fontSize: 16, color: p.textLabel },
  headerTitle: { fontSize: 17, fontWeight: '600', color: p.textLabel },
  tabsContainer: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 },
  track: { flexDirection: 'row', padding: 3, gap: 4, borderRadius: 999, backgroundColor: p.primaryTint },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 7, borderRadius: 999 },
  tabSelected: {
    backgroundColor: p.segmentActive,
    shadowColor: p.shadow, shadowOpacity: 0.12, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1,
  },
  tabLabel: { fontSize: 14, fontWeight: '500', color: p.textSecondary },
  tabLabelSelected: { color: p.text, fontWeight: '600' },
  content: { flex: 1 },
  body: { padding: 16 },
  list: { padding: 16 },
  spinner: { marginTop: 32 },
  message: { fontSize: 15, color: p.textLabelSecondary, lineHeight: 21 },
  note: { fontSize: 13, color: p.textLabelTertiary, lineHeight: 18, marginTop: 8 },
  hint: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12,
    marginHorizontal: 16, marginTop: 8, padding: 12, borderRadius: 10, backgroundColor: p.surface,
  },
  hintText: { flex: 1, fontSize: 14, color: p.textLabelSecondary },
  hintAction: { fontSize: 15, fontWeight: '600', color: p.primaryText },
  errorBox: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16, marginTop: 8 },
  error: { flex: 1, color: p.dangerDeep, fontSize: 14 },
  row: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12,
    backgroundColor: p.surface, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 8,
  },
  rowText: { flex: 1 },
  rowTitle: { fontSize: 16, fontWeight: '700', color: p.textLabel },
  rowCount: { fontSize: 13, color: p.textLabelTertiary, marginTop: 2 },
  rowButton: { borderWidth: 1, borderColor: p.primary, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  rowButtonOn: { backgroundColor: p.primary },
  rowButtonText: { fontSize: 14, fontWeight: '600', color: p.primaryText },
  rowButtonTextOn: { color: p.onPrimary },
  monthHeader: { flex: 1, justifyContent: 'flex-end', paddingBottom: 8 },
  monthTitleRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginBottom: 8 },
  monthTitle: { fontSize: 16, fontWeight: '700', color: p.textLabel },
  monthCount: { fontSize: 13, color: p.textLabelTertiary },
  wideButton: { backgroundColor: p.storyPrimary, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  wideButtonOn: { backgroundColor: p.surface, borderWidth: 1, borderColor: p.storyPrimary },
  wideButtonText: { color: p.onPrimary, fontSize: 16, fontWeight: '600' },
  wideButtonTextOn: { color: p.primaryText },
}));
