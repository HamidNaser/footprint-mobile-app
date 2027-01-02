/**
 * ScreenStylesScreen -- feature 082 (specs/082-places-screen-styles-phone), T012.
 *
 * Settings -> "Screen styles" (FR-001): under "Places screen", one row per registered style
 * (Classic, Tree, Cards, in the registry's order), each with a LIVE preview, the style in use
 * marked "In use", and one action, "Use this style", that applies the picked one (SC-001: tap
 * "Screen styles", pick, "Use this style").
 *
 * The style is the account's (FR-002): read from `ScreenStylesService` -- its cache for this
 * owner at once, then the server whenever the screen gains focus -- and saved through it. Picking
 * a row saves nothing; "Use this style" does. On success the service caches the answer and tells
 * its listeners, which is how PlacesScreen shows the new style at once. A failed save throws and
 * leaves the cache as it was, so the previous style stays "In use" and the screen says so
 * (US1 acceptance 3).
 *
 * The previews are the real components drawing a small invented tree (one city, three
 * addresses) built with the real helpers in utils/placesTree.js, laid out at a phone's width and
 * scaled down. Tree and Cards draw their registered `List`; Classic has no list component, so its
 * preview composes today's `PlaceGroupHeader`, `PlaceTray` and `PlaceCard` as PlacesScreen does.
 * Previews are not interactive (pointerEvents="none", no-op handlers): the whole row is the tap
 * target that picks the style.
 *
 * 084 (T018, T019): once any New screen is registered (`hasAnyNewScreen()`), the page is a
 * `NewPage` with the frame header ("Screen styles", back, no icons), the description "Choose how
 * each screen is shown. ...", and one `ScreenSection` per registered screen around a Places
 * section, in the order Home, Journal, Family, Friends, Places, Timeline, Events. Places' button
 * then sits in its own section and is off while the pick is in use or while saving; rows,
 * previews and buttons take the restyled look (brief "Screen styles picker"). With nothing
 * registered, everything above is exactly as before (SC-001, research R9).
 *
 * 111 T012: the Family section is `FamilyTreeSection` ("Family tree style": Elegant family cards
 * or Open family tree, kept on the phone) instead of its Classic/New `ScreenSection`; every other
 * screen's section is unchanged.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import { useAuth } from '../context/AuthContext';
import { useLook } from '../theme/LookProvider';
import { makeStyles } from '../theme/makeStyles';
import { ScreenStylesService } from '../services/ScreenStylesService';
import { listPlacesStyles, getPlacesStyle } from '../components/places/styles/registry';
// Style registrations (the same two lines as PlacesScreen's): Tree and Cards register on import.
import '../components/places/styles/tree';
import '../components/places/styles/cards';
import { PlaceGroupHeader, PlaceCard, PlaceTray } from '../components/places';
import { usePlacesColours } from '../components/places/placesTheme';
import OptionRow from '../screenStyles/picker/OptionRow';
import UseButton from '../screenStyles/picker/UseButton';
import ScreenSection, { pickerBox, pickerText } from '../screenStyles/picker/ScreenSection';
import FamilyTreeSection from '../screenStyles/picker/FamilyTreeSection';
import { usePickerLook } from '../screenStyles/picker/usePickerLook';
import { NewHeader } from '../screenStyles/frame/NewHeader';
import { NewPage } from '../screenStyles/frame/NewPage';
import { getNewScreen, hasAnyNewScreen } from '../screenStyles/registry';
import { buildPlacesTree, visibleRows, groupPlaceRuns } from '../utils/placesTree';

// ---- The invented places every preview draws ------------------------------------------------

const person = (userId, name, memoryCount, relations) => ({ userId, name, avatar: null, memoryCount, relations });
const YOU = person('preview-you', 'You', 3, ['self']);
const MAYA = person('preview-maya', 'Maya', 4, ['family']);
const OMAR = person('preview-omar', 'Omar', 2, ['family']);
const SARA = person('preview-sara', 'Sara', 1, ['friends']);
const CITY = { country: 'United States', countryCode: 'US', region: 'Kansas', city: 'Lenexa' };
const PREVIEW_PLACES = [
  {
    id: 'preview-1', name: '10 Maple St', subtitle: '', geography: CITY,
    years: [
      { year: 2024, people: [YOU, MAYA, OMAR] },
      { year: 2019, people: [MAYA, SARA] },
    ],
  },
  { id: 'preview-2', name: '12 Maple St', subtitle: '', geography: CITY, years: [{ year: 2021, people: [OMAR] }] },
  { id: 'preview-3', name: '22 Cedar Ave', subtitle: '', geography: CITY, years: [{ year: 2016, people: [YOU] }] },
];
const FIRST_PLACE_ID = PREVIEW_PLACES[0].id;
const NO_OP = () => {};

/** Built once: the tree, every heading open, the rows each style draws. */
function buildPreviewData() {
  const tree = buildPlacesTree(PREVIEW_PLACES, { button: 'everyone' });
  const openKeys = new Set();
  const collect = (nodes) => nodes.forEach((n) => {
    if (n.kind === 'group') { openKeys.add(n.key); collect(n.children); }
  });
  collect(tree.children);
  const rows = visibleRows(tree, openKeys);
  return { tree, openKeys, rows, drawnRows: groupPlaceRuns(rows) };
}

// The preview is laid out at a phone's width, then scaled down into its frame.
const PREVIEW_WIDTH = 390; // a common phone's width: Tree indents addresses 38, so it needs the room
const PREVIEW_HEIGHT = 536;
const PREVIEW_SCALE = 0.28;
const FRAME_WIDTH = Math.round(PREVIEW_WIDTH * PREVIEW_SCALE);
const FRAME_HEIGHT = Math.round(PREVIEW_HEIGHT * PREVIEW_SCALE);
// 084 T019: once restyled, the same live preview is scaled into the picker's 74 x 104 box.
const BOX_WIDTH = pickerBox.width;
const BOX_HEIGHT = pickerBox.height;
const BOX_SCALE = BOX_WIDTH / PREVIEW_WIDTH;
const BOX_INNER_HEIGHT = Math.round(BOX_HEIGHT / BOX_SCALE);
const boxInner = {
  position: 'absolute',
  width: PREVIEW_WIDTH,
  height: BOX_INNER_HEIGHT,
  left: (BOX_WIDTH - PREVIEW_WIDTH) / 2,
  top: (BOX_HEIGHT - BOX_INNER_HEIGHT) / 2,
  overflow: 'hidden',
  padding: 8,
  transform: [{ scale: BOX_SCALE }],
};

/** Classic, as PlacesScreen draws it (it has no list component of its own). */
function ClassicPreview({ data }) {
  return data.drawnRows.map((row) => {
    const card = (place, inset) => (
      <PlaceCard
        key={place.key}
        node={place.node}
        inset={inset}
        isSelected={place.node.place.id === FIRST_PLACE_ID}
        onPress={NO_OP}
        onYearPress={NO_OP}
      />
    );
    if (row.kind === 'place') return card(row, Math.min(row.depth, 2) * 10);
    if (row.kind === 'tray') {
      return (
        <PlaceTray key={row.key} inset={Math.min(row.depth, 2) * 10}>
          {row.places.map((place) => card(place, 0))}
        </PlaceTray>
      );
    }
    return (
      <PlaceGroupHeader
        key={row.key}
        name={row.node.name}
        countryCode={row.node.countryCode}
        count={row.node.count}
        level={row.node.level}
        type={row.node.type}
        pictures={row.node.pictures}
        placeCount={row.node.placeCount}
        cityCount={row.node.cityCount}
        expanded
        onPress={NO_OP}
      />
    );
  });
}

function StylePreview({ styleId, data, viewer, look, framed }) {
  const styles = useStyles();
  const { BACKGROUND_COLOR } = usePlacesColours();
  const List = getPlacesStyle(styleId).List;
  const openPlaceIds = useMemo(() => new Set([FIRST_PLACE_ID]), []);
  const frameStyle = framed
    ? [pickerBox, { borderColor: framed.previewLine, backgroundColor: framed.previewFill }]
    : styles.previewFrame;
  return (
    <View testID={`screen-styles-preview-${styleId}`} pointerEvents="none" style={frameStyle}>
      <View style={[framed ? boxInner : styles.previewInner, { backgroundColor: BACKGROUND_COLOR }]}>
        {List ? (
          <List
            tree={data.tree}
            rows={data.rows}
            drawnRows={data.drawnRows}
            openKeys={data.openKeys}
            onToggleGroup={NO_OP}
            searching={false}
            openPlaceIds={openPlaceIds}
            onTogglePlaceOpen={NO_OP}
            onPlacePress={NO_OP}
            onYearPress={NO_OP}
            selectedPlaceId={null}
            pictures={[]}
            credits={[]}
            onShowCredits={NO_OP}
            viewer={viewer}
            themeName={look}
            button="everyone"
          />
        ) : (
          <ClassicPreview data={data} />
        )}
      </View>
    </View>
  );
}

// 084 T018: once any New screen is registered, the page explains every screen and lists the
// registered ones around Places in this order (FR-002). With nothing registered it is today's.
const NEW_DESCRIPTION = 'Choose how each screen is shown. It changes the look only, and follows you to your other devices.';
const BEFORE_PLACES = ['home', 'journal', 'family', 'friends'];
const AFTER_PLACES = ['timeline', 'events'];

// ---- The screen ------------------------------------------------------------------------------

export default function ScreenStylesScreen({ navigation }) {
  const { look, palette } = useLook();
  const styles = useStyles();
  const { user } = useAuth();
  const ownerUserId = user?.id;

  const anyNew = hasAnyNewScreen();
  // Restyled only once a New screen is registered (research R9); until then today's look.
  const pickerLook = usePickerLook();
  const framed = anyNew ? pickerLook : undefined;
  const options = useMemo(() => listPlacesStyles(), []);
  const data = useMemo(buildPreviewData, []);
  const viewer = useMemo(() => ({ id: YOU.userId }), []);

  const [inUse, setInUse] = useState(() => ScreenStylesService.getCachedPlacesStyle(ownerUserId));
  // null = nothing picked yet: the row in use is the picked one.
  const [picked, setPicked] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    let alive = true;
    const sync = () => { if (alive) setInUse(ScreenStylesService.getCachedPlacesStyle(ownerUserId)); };
    sync();
    const unsubscribe = ScreenStylesService.addListener(sync);
    ScreenStylesService.loadCached().then(sync, () => {});
    return () => { alive = false; unsubscribe(); };
  }, [ownerUserId]);

  // Ask the account each time the screen gains focus: a style chosen on another device shows here.
  useFocusEffect(
    useCallback(() => {
      if (!ownerUserId) return;
      ScreenStylesService.fetchPlacesStyle(ownerUserId).catch(() => {});
      // Once a New exists the page is a NewPage, whose colours are fixed per look.
    }, [ownerUserId]),
  );

  const selected = picked ?? inUse;
  const labelOf = (id) => getPlacesStyle(id).label;

  const onPick = useCallback((id) => {
    setPicked(id);
    setMessage(null);
  }, []);

  const onUse = useCallback(async () => {
    if (saving || !ownerUserId) return;
    const previous = inUse;
    setSaving(true);
    setMessage(null);
    try {
      const saved = await ScreenStylesService.savePlacesStyle(ownerUserId, selected);
      setInUse(saved);
      setPicked(null);
    } catch {
      setMessage(`Your choice could not be saved. Places keeps the ${labelOf(previous)} style. Please try again.`);
    } finally {
      setSaving(false);
    }
  }, [saving, ownerUserId, inUse, selected]);

  const placesRows = options.map((option) => {
    const isSelected = option.id === selected;
    const isInUse = option.id === inUse;
    return (
      <OptionRow
        key={option.id}
        rowTestID={`screen-styles-option-${option.id}`}
        inUseTestID={`screen-styles-in-use-${option.id}`}
        label={option.label}
        selected={isSelected}
        inUse={isInUse}
        onPress={() => onPick(option.id)}
        preview={<StylePreview styleId={option.id} data={data} viewer={viewer} look={look} framed={framed} />}
        framed={framed}
      />
    );
  });

  const placesMessage = message ? (
    <View testID="screen-styles-message" style={anyNew ? styles.sectionMessage : styles.message}>
      <Ionicons name="alert-circle-outline" size={18} color={palette.danger} />
      <Text style={styles.messageText}>{message}</Text>
    </View>
  ) : null;

  const sections = (ids) => ids
    .filter((id) => getNewScreen(id) != null)
    // 111 T012: Family is always New (FR-021), so it offers its two tree styles, not Classic/New.
    .map((id) => (id === 'family' ? <FamilyTreeSection key={id} /> : <ScreenSection key={id} screen={id} />));

  if (anyNew) {
    return (
      <NewPage>
        <NewHeader title="Screen styles" onBack={() => navigation.goBack()} showIcons={false} showCalendar={false} />
        <ScrollView style={styles.scroll} contentContainerStyle={styles.framedContent}>
          <Text style={[pickerText.description, { color: framed.text }]}>{NEW_DESCRIPTION}</Text>
          {sections(BEFORE_PLACES)}
          <View style={styles.section}>
            <Text style={[pickerText.heading, { color: framed.text }]}>PLACES SCREEN</Text>
            {placesRows}
            {placesMessage}
            <UseButton
              buttonTestID="screen-styles-use"
              onPress={onUse}
              saving={saving}
              disabled={selected === inUse || !ownerUserId}
              framed={framed}
            />
          </View>
          {sections(AFTER_PLACES)}
        </ScrollView>
      </NewPage>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity
          testID="screen-styles-back"
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Ionicons name="arrow-back" size={24} color={palette.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Screen styles</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        <Text style={styles.sectionTitle}>Places screen</Text>
        <Text style={styles.intro}>
          Choose how your places are shown. It changes the look only, and follows you to your other devices.
        </Text>

        {placesRows}
      </ScrollView>

      {placesMessage}

      <View style={styles.footer}>
        <UseButton buttonTestID="screen-styles-use" onPress={onUse} saving={saving} />
      </View>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  container: {
    flex: 1,
    backgroundColor: p.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    paddingVertical: 2,
    backgroundColor: p.surface,
  },
  backButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: p.textStrong,
  },
  headerSpacer: {
    width: 44,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 24,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: p.textStrong,
  },
  intro: {
    fontSize: 14,
    lineHeight: 20,
    color: p.textMuted,
    marginTop: 4,
    marginBottom: 12,
  },
  previewFrame: {
    width: FRAME_WIDTH,
    height: FRAME_HEIGHT,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.line,
  },
  // Laid out full size, then scaled about its centre: the offsets put the scaled box in the frame.
  previewInner: {
    position: 'absolute',
    width: PREVIEW_WIDTH,
    height: PREVIEW_HEIGHT,
    left: (FRAME_WIDTH - PREVIEW_WIDTH) / 2,
    top: (FRAME_HEIGHT - PREVIEW_HEIGHT) / 2,
    overflow: 'hidden',
    padding: 8,
    transform: [{ scale: PREVIEW_SCALE }],
  },
  // 084: the restyled page once a New screen is registered (as ScreenSection's).
  framedContent: {
    paddingHorizontal: 10,
    paddingBottom: 24,
  },
  section: {
    marginBottom: 20,
  },
  sectionMessage: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginBottom: 8,
    borderRadius: 12,
    backgroundColor: p.dangerTint,
  },
  message: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: p.dangerTint,
  },
  messageText: {
    flex: 1,
    marginLeft: 8,
    fontSize: 14,
    color: p.danger,
  },
  footer: {
    padding: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: p.line,
    backgroundColor: p.surface,
  },
}));
