/**
 * PhotoGrid (feature 080, T026; research R9): the photographs of one or more months, four to a
 * row, each with a tick, as the Choose photos page shows a year opened (`phone-month.png`).
 *
 * Virtualised: one `FlatList` whose items are a heading per section followed by that section's
 * rows of four. Every item has a fixed height (a heading `headerHeight`, a row one tile plus the
 * gap), so `getItemLayout` places each item without measuring it, and only the rows inside the
 * window are drawn. A section knows its photograph count before its photographs are read, so
 * its rows exist at once; a row whose photographs have not arrived yet shows empty tiles and
 * asks for them with `onNeed(sectionKey, upTo)`. Thumbnails come from each asset's own `uri`, and
 * only a drawn tile has an `Image`, so nothing is read ahead of the window (FR-008).
 *
 * Props:
 *   sections      [{ key, count, assets: [{ id, uri }], complete }] — `complete` once every page
 *                 has been read (then the rows follow `assets`, not the earlier `count`)
 *   isChosen(id)  whether a tile is ticked
 *   onToggle(id)  a tap on a tile (FR-004)
 *   onNeed(key, upTo)  the section's first `upTo` photographs are wanted
 *   renderHeader(section)  the heading above a section's rows, drawn in `headerHeight`
 *   extraData     anything whose change must redraw the ticks (the selection)
 *   ListFooterComponent  drawn after the last row (no header component: it would shift the
 *                 offsets getItemLayout gives)
 */
import React, { memo, useEffect, useMemo } from 'react';
import { View, FlatList, TouchableOpacity, useWindowDimensions } from 'react-native';
// expo-image, not React Native's Image: an iPhone library address (`ph://`) does not load in the
// latter in our builds (expo/expo#50440), which left every thumbnail blank.
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useLook } from '../../theme/LookProvider';
import { makeStyles } from '../../theme/makeStyles';

export const COLUMNS = 4;
export const GAP = 3;
const SIDE_PADDING = 16;

const visibleCount = (section) => (section.complete ? section.assets.length : Math.max(section.count, section.assets.length));

// The flat item list, with each item's offset, so getItemLayout is a lookup.
function layoutItems(sections, headerHeight, rowHeight) {
  const items = [];
  let offset = 0;
  for (const section of sections) {
    items.push({ type: 'header', key: `h:${section.key}`, section, length: headerHeight, offset });
    offset += headerHeight;
    const rows = Math.ceil(visibleCount(section) / COLUMNS);
    for (let row = 0; row < rows; row++) {
      items.push({ type: 'row', key: `r:${section.key}:${row}`, section, row, length: rowHeight, offset });
      offset += rowHeight;
    }
  }
  return items;
}

const Tile = memo(function Tile({ asset, size, chosen, onToggle }) {
  const styles = useStyles();
  const { palette } = useLook();
  return (
    <TouchableOpacity
      testID={`photo-${asset.id}`}
      style={[styles.tile, { width: size, height: size }]}
      onPress={() => onToggle(asset.id)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: chosen }}
      accessibilityLabel="Photograph"
    >
      <Image source={{ uri: asset.uri }} style={styles.image} contentFit="cover" />
      {chosen && <View style={styles.chosenWash} />}
      <View style={styles.tick}>
        <Ionicons
          name={chosen ? 'checkmark-circle' : 'ellipse-outline'}
          size={22}
          color={chosen ? palette.primary : palette.onMedia}
        />
      </View>
    </TouchableOpacity>
  );
});

function Row({ section, row, size, isChosen, onToggle, onNeed }) {
  const styles = useStyles();
  const first = row * COLUMNS;
  const last = Math.min(first + COLUMNS, visibleCount(section));
  const missing = section.assets.length < last;

  // Asked only by a row that is drawn: the window decides what is read.
  useEffect(() => {
    if (missing) onNeed(section.key, last);
  }, [missing, section.key, last, onNeed]);

  const slots = [];
  for (let i = first; i < first + COLUMNS; i++) {
    const asset = section.assets[i];
    if (asset) {
      slots.push(<Tile key={asset.id} asset={asset} size={size} chosen={isChosen(asset.id)} onToggle={onToggle} />);
    } else if (i < last) {
      slots.push(<View key={`empty-${i}`} style={[styles.tile, styles.placeholder, { width: size, height: size }]} />);
    } else {
      slots.push(<View key={`none-${i}`} style={{ width: size, height: size }} />);
    }
  }
  return <View style={styles.row}>{slots}</View>;
}

export default function PhotoGrid({
  sections, isChosen, onToggle, onNeed, renderHeader, headerHeight, extraData, ListFooterComponent,
}) {
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const size = Math.max(1, Math.floor((width - SIDE_PADDING * 2 - GAP * (COLUMNS - 1)) / COLUMNS));
  const rowHeight = size + GAP;
  const items = useMemo(() => layoutItems(sections, headerHeight, rowHeight), [sections, headerHeight, rowHeight]);

  const renderItem = ({ item }) => {
    if (item.type === 'header') return <View style={{ height: headerHeight }}>{renderHeader(item.section)}</View>;
    return (
      <Row section={item.section} row={item.row} size={size} isChosen={isChosen} onToggle={onToggle} onNeed={onNeed} />
    );
  };

  return (
    <FlatList
      data={items}
      keyExtractor={(item) => item.key}
      renderItem={renderItem}
      extraData={extraData}
      getItemLayout={(_, index) => ({ length: items[index].length, offset: items[index].offset, index })}
      initialNumToRender={12}
      maxToRenderPerBatch={12}
      windowSize={7}
      removeClippedSubviews
      contentContainerStyle={styles.content}
      ListFooterComponent={ListFooterComponent}
    />
  );
}

const useStyles = makeStyles((p) => ({
  content: { paddingHorizontal: SIDE_PADDING, paddingBottom: 24 },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: GAP },
  tile: { overflow: 'hidden', backgroundColor: p.photoPlaceholder },
  placeholder: { opacity: 0.6 },
  image: { width: '100%', height: '100%' },
  chosenWash: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: p.primaryWash },
  tick: { position: 'absolute', top: 4, right: 4 },
}));
