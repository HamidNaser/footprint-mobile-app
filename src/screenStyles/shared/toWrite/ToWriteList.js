/**
 * 086 T018 (FR-024 to FR-028, FR-030, FR-034 to FR-036, FR-042, FR-044; US3 scenarios 1, 2, 4;
 * contracts/to-write-list.md): the phone To write list, shared by the New Home and the New phone
 * Journal. Only `returnTo` (where Back from the writing page comes back to) differs between them.
 *
 *   <ToWriteList backlog={useStoryBacklog(navigation)} navigation={navigation} returnTo="Home" />
 *
 * - "Tap a memory to write its story.", then the tree (`buildToWriteTree`): countries (headings, each
 *   picture a flag, else the seal, else initials), states or regions (state rows, seal, else initials),
 *   memories; then Unknown location (pin) and Skipped. Only an open memory is a card; groups open
 *   and close on their header; several may be open. On first showing the newest country, its newest state and the newest memory are open.
 *   The list owns which cards are open, keyed by node keys, and keeps them while mounted and
 *   across re-reads; a card that appears later starts closed.
 * - A memory's arrow opens or closes a strip of up to three photos; the rest of the row, or a photo
 *   in the strip, opens today's writing page (`openMemoryToWrite`, `writeParams`). No Skip on
 *   rows; a skipped memory has Put back (today's call), after which the list is re-read.
 * - Spinner while loading; "Couldn't load your list." with Try again (never "nothing left"); the
 *   two empty lines, decided from the data as today's screen does; the hook's notice and today's
 *   messages for a memory that could not be opened and a failed Put back.
 * - "Place pictures: credits" while a shown flag or seal is drawn (research R7).
 * - Connecting lines with dots join the tree (104 T008). Colours from `useFrameColours().panel`; White and Dark. It scrolls
 *   itself and draws no header or tabs.
 *
 * 102 T015 (FR-010; US2 scenarios 4, 5): the New Journal passes `period` (with `periodLabel`, the
 * date bar's words for it, and `onShowAll`) and data already narrowed by `filterBacklogByPeriod`.
 * A period with nothing waiting says "No untold stories on *period*." with "Show all N" (N is
 * `totalCount`, every waiting story), or today's "Nothing left to write." when N is 0; the Skipped
 * group still lists below either. "Nothing imported" is read from the data's `nothingImported`
 * flag (unfiltered data); without the flag (Home) it is decided here, as today. Without `period`
 * the list is exactly today's.
 *
 * 104 T006 (FR-001 to FR-003, FR-008, FR-009 to FR-012, FR-014, FR-019): overriding 086 above, no
 * country or state is a card. A country, Unknown location and Skipped are headings (a 40pt built-in
 * flag shown whole, else a tile with the code or the name's first two letters; Unknown keeps its
 * pin in the tile colours; Skipped keeps an empty 40pt space); a state is a filled row in `panel.region` with
 * a 36pt picture: its flag, else its seal, else its initials tile. The Places state drawing is no
 * longer drawn. A picture that fails to load shows the tile instead (failures kept by region key and address).
 *
 * 104 T007 (FR-004 to FR-006): a closed memory is a row with no card (a 48pt first photo, else the
 * tile colour; the date at 14.5 medium; today's place line at 12.5 in the secondary colour; Put back
 * when skipped; the plain chevron), with a 1pt divider only between two closed memories next to
 * each other. An open memory is the one card (card colour, 1pt border, corner 14, 8pt padding)
 * holding its row and the strip of up to three photos, 76pt tall with 5pt gaps. Writing, opening
 * and closing are unchanged.
 *
 * 104 T008 (FR-007, FR-008; research R4): overriding 086's "no connecting lines", a 1.5pt line in
 * `panel.connector` joins a heading to its shown children and a state to its shown memories, with a
 * 6pt dot level with each child's row middle. No layout is measured: each child is a `Branch` that
 * draws its own segment from its top to its dot (on to its bottom when another child follows).
 * Children of a heading sit 14 in with their line at 7; memories under a state 10 more, line at 4.
 * Lines and dots live in that gutter, take no touches and are hidden from screen readers.
 */
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Pill } from '../../frame/Pill';
import { useFrameColours } from '../../frame/useFrameColours';
import { ChevronDownIcon, ChevronUpIcon } from '../../../components/newLook/icons';
import { unskipStory } from '../../../api/StoryBacklogApi';
import { openMemoryToWrite } from '../../../services/openMemoryToWrite';
import { writeParams } from '../../../services/storyBacklogSession';
import { flagImage } from '../../../utils/flagImages';
import { ToWriteCredits } from './ToWriteCredits';
import { buildToWriteTree, todayCivil } from './toWriteTree';

// The spec's words (FR-024, FR-035, FR-036).
export const INTRO = 'Tap a memory to write its story.';
export const LOAD_ERROR = "Couldn't load your list.";
export const NOTHING_IMPORTED = "You haven't imported any photos yet.";
export const NOTHING_LEFT = 'Nothing left to write.';
// 102 T015 (FR-010): the empty period, and its way back to All time.
export const emptyPeriodText = (label) => `No untold stories on ${label}.`;
const countWords = (n) => Number(n).toLocaleString('en-US');
export const showAllText = (n) => `Show all ${countWords(n)}`;
export const showAllSpoken = (n) => `Show all ${countWords(n)} untold stories`;
// Today's messages (StoryBacklogScreen, word for word; FR-028). That screen does not export them.
export const OPEN_FAILED = 'Couldn’t open that memory. Try again.';
export const PUT_BACK_FAILED = 'Couldn’t put that memory back. It is still under Skipped.';

const ARROW = 27;
const ARROW_SLOP = 9; // 27 + 9 + 9 = 45
const HIT_SLOP = { top: ARROW_SLOP, bottom: ARROW_SLOP, left: ARROW_SLOP, right: ARROW_SLOP };
// 104 T007 (FR-004, FR-005): memory rows and the open card.
const MEMORY_PHOTO = 48;
const STRIP_HEIGHT = 76;
// 104 T006 (FR-002, FR-003, FR-011): headings and state rows.
const CHEVRON_BOX = 44;
const CHEVRON_SIZE = 18;
const COUNTRY_PICTURE = 40;
const REGION_PICTURE = 36;
// 104 T008 (FR-007, FR-008): the connecting lines.
const LINE = 1.5;
const DOT = 6;
const INDENT_TOP = 14; // a heading's children
const LINE_TOP = 7;
const INDENT_REGION = 10; // a state's memories, 10 more
const LINE_REGION = 4;
// Row middles, from the top of each child: a state row (4 above + 52 / 2); a closed memory row (60 / 2);
// an open card's row (4 margin + 1 border + 60 / 2).
const DOT_STATE = 4 + 52 / 2;
const DOT_CLOSED = 60 / 2;
const DOT_OPEN = 4 + 1 + 60 / 2;
const PIN = 'M12 21s-7-6.5-7-11a7 7 0 0114 0c0 4.5-7 11-7 11zM12 8a2 2 0 100 4 2 2 0 000-4z';

const layout = {
  scroll: { flex: 1 },
  content: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 96, flexGrow: 1 },
  intro: { fontSize: 12.5, marginBottom: 8 },
  // 104 T006: a country, Unknown location or Skipped is a heading; a state is a filled row.
  top: { marginBottom: 6 },
  heading: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: 8, gap: 12 },
  regionWrap: { paddingTop: 4 },
  region: { flexDirection: 'row', alignItems: 'center', minHeight: 52, borderRadius: 12, paddingVertical: 8, paddingLeft: 8, paddingRight: 10, gap: 10 },
  countryName: { fontSize: 17, fontWeight: '600' },
  regionName: { fontSize: 15.5, fontWeight: '600' },
  count: { fontSize: 12.5, marginTop: 1 },
  chevron: { width: CHEVRON_BOX, height: CHEVRON_BOX, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
  countryBox: { width: COUNTRY_PICTURE, height: COUNTRY_PICTURE, alignItems: 'center', justifyContent: 'center' },
  regionBox: { width: REGION_PICTURE, height: REGION_PICTURE, alignItems: 'center', justifyContent: 'center' },
  countryImage: { width: COUNTRY_PICTURE, height: COUNTRY_PICTURE },
  regionImage: { width: REGION_PICTURE, height: REGION_PICTURE },
  tile: { borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  tileText: { fontSize: 13, fontWeight: '700', letterSpacing: 0.5 },
  regionChildren: { paddingTop: 2 },
  line: { position: 'absolute', width: LINE },
  dot: { position: 'absolute', width: DOT, height: DOT, borderRadius: DOT / 2 },
  titles: { flex: 1 },
  // 104 T007: a memory's row: its own button (photo, date, place) beside Put back and the chevron, never around them.
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 60, paddingVertical: 6, gap: 10 },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'stretch' },
  date: { fontSize: 14.5, fontWeight: '500' },
  place: { fontSize: 12.5, marginTop: 1, writingDirection: 'ltr', textAlign: 'left' },
  // The chevron's box is 27 (45 to touch with its slop); -1.5 sets its middle level with the group chevrons'.
  arrow: { width: ARROW, height: ARROW, alignItems: 'center', justifyContent: 'center', marginRight: -1.5 },
  thumbBox: { width: MEMORY_PHOTO, height: MEMORY_PHOTO, borderRadius: 10, overflow: 'hidden' },
  thumb: { width: MEMORY_PHOTO, height: MEMORY_PHOTO, borderRadius: 10 },
  divider: { borderBottomWidth: 1 },
  // The row keeps its own 6 above; the card adds 8 at the sides and below (research R6: strip >= 322 at 390).
  openCard: { borderRadius: 14, borderWidth: 1, paddingHorizontal: 8, paddingBottom: 8, marginVertical: 4 },
  stripRow: { flexDirection: 'row', gap: 5, height: STRIP_HEIGHT },
  slot: { flex: 1, height: STRIP_HEIGHT, borderRadius: 8, overflow: 'hidden' },
  photo: { width: '100%', height: '100%' },
  state: { alignItems: 'center', paddingVertical: 32, paddingHorizontal: 16, gap: 10 },
  stateText: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
  notice: { fontSize: 12, textAlign: 'center', paddingHorizontal: 14, paddingVertical: 6 },
  button: { minHeight: 44, minWidth: 44, paddingHorizontal: 18, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 12.5, fontWeight: '600' },
};

const memoryKey = (entryId) => `memory:${entryId}`;
const isGroup = (node) => node.kind !== 'memory';

/** FR-026: the newest country (or whatever comes first), its newest state and the newest memory. */
function firstOpenKeys(tree) {
  const top = tree[0];
  if (!top) return [];
  const keys = [top.key];
  const region = top.children.find((child) => child.kind === 'region');
  if (region) keys.push(region.key);
  if (top.newest) keys.push(memoryKey(top.newest.entryId));
  return keys;
}

/** A picture's address, as today's seal drawing reads it: the thumbnail, else the full image. */
const pictureUrl = (picture) => (picture && (picture.thumbnailUrl || picture.imageUrl)) || null;

/** FR-010: a state's picture in order: its flag, its seal, else none (the initials tile). */
export function regionPictureUrl(node) {
  return pictureUrl(node.flag) || pictureUrl(node.seal);
}

/**
 * A picture that failed to load, by state and address: a re-read that brings that state a
 * different picture tries the new one (T009's credits leave out pictures that failed).
 */
export const failureKey = (regionKey, url) => `${regionKey}\n${url}`;

/**
 * 104 T009 (FR-013): the pictures on screen now, for the credits: for each open country's states,
 * the flag if any, else the seal (the one `RegionPicture` draws), leaving out one that failed to
 * load -- that state shows its initials, and never falls back to its seal.
 */
function picturesShown(tree, open, failed) {
  const shown = [];
  for (const top of tree) {
    if (top.kind !== 'country' || !open.has(top.key)) continue;
    for (const child of top.children) {
      if (child.kind !== 'region') continue;
      const url = regionPictureUrl(child);
      if (!url || failed.has(failureKey(child.key, url))) continue;
      shown.push(pictureUrl(child.flag) ? child.flag : child.seal);
    }
  }
  return shown;
}

/** FR-009: a country's tile letters: its code, else the first two letters of its name. */
const countryInitials = (node) => (node.countryCode || String(node.label || '').slice(0, 2)).toUpperCase();

/** FR-002, FR-003: the plain chevron of a heading or state row, in a 44pt box. */
function GroupChevron({ open, testID }) {
  const { panel } = useFrameColours();
  return (
    <View testID={testID} style={layout.chevron}>
      {open
        ? <ChevronUpIcon size={CHEVRON_SIZE} color={panel.secondary} />
        : <ChevronDownIcon size={CHEVRON_SIZE} color={panel.secondary} />}
    </View>
  );
}

/** Pictures are decoration: screen readers hear the header's name and count instead. */
const HIDDEN = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' };

/** FR-011: the initials tile, in the tile colour with the letters in the accent. */
function InitialsTile({ testID, size, letters }) {
  const { panel } = useFrameColours();
  return (
    <View testID={testID} style={[layout.tile, { width: size, height: size, backgroundColor: panel.tile }]}>
      <Text maxFontSizeMultiplier={1.3} style={[layout.tileText, { color: panel.tileInk }]}>{letters}</Text>
    </View>
  );
}

/** FR-009: a country's built-in flag, whole; else a tile. Unknown location keeps its pin; Skipped has none. */
function TopPicture({ node }) {
  const { panel } = useFrameColours();
  if (node.kind === 'unknown') {
    return (
      <View {...HIDDEN}>
        <View testID="to-write-pin" style={[layout.tile, { width: COUNTRY_PICTURE, height: COUNTRY_PICTURE, backgroundColor: panel.tile }]}>
          <Svg width={18} height={18} viewBox="0 0 24 24">
            <Path d={PIN} fill="none" stroke={panel.tileInk} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </View>
      </View>
    );
  }
  // Skipped: the heading keeps its 40pt picture space, left empty.
  if (node.kind === 'skipped') return <View testID={`to-write-picture-${node.key}`} style={layout.countryBox} {...HIDDEN} />;
  if (node.kind !== 'country') return null;
  const flag = flagImage(node.countryCode);
  return (
    <View testID={`to-write-picture-${node.key}`} style={layout.countryBox} {...HIDDEN}>
      {flag
        ? <Image source={flag} style={layout.countryImage} resizeMode="contain" />
        : <InitialsTile testID={`to-write-initials-${node.key}`} size={COUNTRY_PICTURE} letters={countryInitials(node)} />}
    </View>
  );
}

/** FR-010: flag, else seal, else the initials tile; a picture that fails to load becomes the tile, same box. */
function RegionPicture({ node, failed, onFail }) {
  const picture = regionPictureUrl(node);
  const url = picture && !failed.has(failureKey(node.key, picture)) ? picture : null;
  return (
    <View testID={`to-write-picture-${node.key}`} style={layout.regionBox} {...HIDDEN}>
      {url
        ? <Image source={{ uri: url }} style={layout.regionImage} resizeMode="contain" onError={() => onFail(failureKey(node.key, url))} />
        : <InitialsTile testID={`to-write-initials-${node.key}`} size={REGION_PICTURE} letters={node.initials} />}
    </View>
  );
}

/**
 * 104 T010 (FR-016; research R5): the place part of "City · N photos" (everything before the LAST
 * " · ") is wrapped in first-strong isolate ... pop isolate, so an Arabic or Hebrew name reads in its
 * own direction and the rest stays in the app's. With no " · " the text is returned unchanged.
 */
export function isolatePlaceLine(text) {
  const s = String(text ?? '');
  const i = s.lastIndexOf(' · ');
  if (i <= 0) return s;
  return `\u2068${s.slice(0, i)}\u2069${s.slice(i)}`;
}

/**
 * 104 T007 (FR-004, FR-005): a memory. Closed: its row, no card, with a divider below when the next
 * memory is closed too. Open: the one card, holding its row and the strip.
 */
function MemoryRow({ node, skipped, open, divider, busy, onToggle, onWrite, onPutBack }) {
  const { panel } = useFrameColours();
  const { entryId, dateText, metaText, thumbnailUrls } = node;
  const write = () => onWrite(node);
  const label = dateText || metaText;
  const wrapStyle = open
    ? [layout.openCard, { backgroundColor: panel.solid, borderColor: panel.line }]
    : (divider ? [layout.divider, { borderBottomColor: panel.divider }] : undefined);
  return (
    <View testID={`to-write-card-${memoryKey(entryId)}`} style={wrapStyle}>
      {/* FR-044: siblings, not nested. On iOS an accessible element hides the buttons inside it. */}
      <View testID={`to-write-row-${entryId}`} style={layout.row}>
        <Pressable
          testID={`to-write-memory-${entryId}`}
          style={layout.rowMain}
          onPress={write}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={`Write ${label}, ${metaText}`}
        >
          <View style={[layout.thumbBox, { backgroundColor: panel.tile }]}>
            {thumbnailUrls[0] ? (
              <Image testID={`to-write-thumb-${entryId}`} source={{ uri: thumbnailUrls[0] }} style={layout.thumb} resizeMode="cover" />
            ) : null}
          </View>
          <View style={layout.titles}>
            <Text style={[layout.date, { color: panel.text }]}>{dateText}</Text>
            <Text style={[layout.place, { color: panel.secondary }]}>{isolatePlaceLine(metaText)}</Text>
          </View>
        </Pressable>
        {skipped ? (
          <View testID={`to-write-put-back-${entryId}`}>
            <Pill label="Put back" onPress={() => onPutBack(node)} />
          </View>
        ) : null}
        <Pressable
          testID={`to-write-arrow-${entryId}`}
          style={layout.arrow}
          hitSlop={HIT_SLOP}
          onPress={() => onToggle(memoryKey(entryId))}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={`${open ? 'Hide photos' : 'Show photos'}, ${label}`}
        >
          {open
            ? <ChevronUpIcon size={CHEVRON_SIZE} color={panel.secondary} />
            : <ChevronDownIcon size={CHEVRON_SIZE} color={panel.secondary} />}
        </Pressable>
      </View>
      {open ? (
        <View testID={`to-write-strip-${entryId}`}>
          <View testID={`to-write-strip-row-${entryId}`} style={layout.stripRow}>
            {[0, 1, 2].map((i) => (thumbnailUrls[i] ? (
              <Pressable
                key={i}
                testID={`to-write-photo-${entryId}-${i}`}
                style={[layout.slot, { backgroundColor: panel.selected }]}
                onPress={write}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={`Write ${label}, photo ${i + 1}`}
              >
                <Image source={{ uri: thumbnailUrls[i] }} style={layout.photo} resizeMode="cover" />
              </Pressable>
            ) : <View key={i} style={layout.slot} />))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

/**
 * 104 T008 (FR-007, research R4): one child on its group's line. The segment runs from the child's top
 * to its dot, or the child's full height when another child follows; decorative, so hidden.
 */
function Branch({ childKey, indent, lineX, dotY, last, children }) {
  const { panel } = useFrameColours();
  return (
    <View testID={`to-write-branch-${childKey}`} style={{ paddingLeft: indent }}>
      <View
        testID={`to-write-line-${childKey}`}
        pointerEvents="none"
        {...HIDDEN}
        style={[layout.line, { left: lineX, top: 0, backgroundColor: panel.connector }, last ? { height: dotY } : { bottom: 0 }]}
      />
      <View
        testID={`to-write-dot-${childKey}`}
        pointerEvents="none"
        {...HIDDEN}
        style={[layout.dot, { left: lineX + LINE / 2 - DOT / 2, top: dotY - DOT / 2, backgroundColor: panel.connector }]}
      />
      {children}
    </View>
  );
}

/** A memory shown closed: it is not a group and its strip is not open. */
const closedMemory = (node, open) => !!node && !isGroup(node) && !open.has(memoryKey(node.entryId));

/** A group's shown children, each on the group's line: a heading's at 14 (line 7), a state's 10 more (line 4). */
function GroupChildren({ node, ctx, style }) {
  const skipped = node.kind === 'skipped';
  const underState = node.kind === 'region';
  const indent = underState ? INDENT_REGION : INDENT_TOP;
  const lineX = underState ? LINE_REGION : LINE_TOP;
  const count = node.children.length;
  return (
    <View testID={`to-write-children-${node.key}`} style={style}>
      {node.children.map((child, i) => {
        const group = isGroup(child);
        const memoryOpen = !group && ctx.open.has(memoryKey(child.entryId));
        const dotY = group ? DOT_STATE : (memoryOpen ? DOT_OPEN : DOT_CLOSED);
        return (
          <Branch key={child.key} childKey={child.key} indent={indent} lineX={lineX} dotY={dotY} last={i === count - 1}>
            {group ? <RegionGroup node={child} ctx={ctx} /> : (
              <MemoryRow
                node={child}
                skipped={skipped}
                open={memoryOpen}
                divider={closedMemory(child, ctx.open) && closedMemory(node.children[i + 1], ctx.open)}
                busy={ctx.busy}
                onToggle={ctx.toggle}
                onWrite={ctx.write}
                onPutBack={ctx.putBack}
              />
            )}
          </Branch>
        );
      })}
    </View>
  );
}

/** FR-003: a state or region: a filled row in the state-row colour; the whole row opens and closes it. */
function RegionGroup({ node, ctx }) {
  const { panel } = useFrameColours();
  const open = ctx.open.has(node.key);
  return (
    <View testID={`to-write-card-${node.key}`} style={layout.regionWrap}>
      <Pressable
        testID={`to-write-group-${node.key}`}
        style={[layout.region, { backgroundColor: panel.region }]}
        onPress={() => ctx.toggle(node.key)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${node.label}, ${node.countText}`}
      >
        <RegionPicture node={node} failed={ctx.failed} onFail={ctx.fail} />
        <View style={layout.titles}>
          <Text style={[layout.regionName, { color: panel.text }]}>{node.label}</Text>
          <Text style={[layout.count, { color: panel.secondary }]}>{node.countText}</Text>
        </View>
        <GroupChevron open={open} testID={`to-write-chevron-${node.key}`} />
      </Pressable>
      {open ? <GroupChildren node={node} ctx={ctx} style={layout.regionChildren} /> : null}
    </View>
  );
}

/** FR-001, FR-002: a country, Unknown location or Skipped: a heading, no card; the whole heading opens and closes it. */
function TopGroup({ node, ctx }) {
  const { panel } = useFrameColours();
  const open = ctx.open.has(node.key);
  return (
    <View testID={`to-write-card-${node.key}`} style={layout.top}>
      <Pressable
        testID={`to-write-group-${node.key}`}
        style={layout.heading}
        onPress={() => ctx.toggle(node.key)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${node.label}, ${node.countText}`}
      >
        <TopPicture node={node} />
        <View style={layout.titles}>
          <Text style={[layout.countryName, { color: panel.text }]}>{node.label}</Text>
          <Text style={[layout.count, { color: panel.secondary }]}>{node.countText}</Text>
        </View>
        <GroupChevron open={open} testID={`to-write-chevron-${node.key}`} />
      </Pressable>
      {open ? <GroupChildren node={node} ctx={ctx} /> : null}
    </View>
  );
}

function Message({ text, onRetry, onImport, showAll, testID }) {
  const { panel } = useFrameColours();
  return (
    <View style={layout.state} testID={testID}>
      <Text style={[layout.stateText, { color: panel.text }]}>{text}</Text>
      {onRetry ? (
        <Pressable
          testID="to-write-retry"
          onPress={onRetry}
          accessibilityRole="button"
          accessibilityLabel="Try again"
          style={[layout.button, { borderColor: panel.line, backgroundColor: panel.card[0] }]}
        >
          <Text style={[layout.buttonText, { color: panel.text }]}>Try again</Text>
        </Pressable>
      ) : null}
      {onImport ? (
        <View testID="to-write-import">
          <Pill label="Import photos" variant="filled" onPress={onImport} />
        </View>
      ) : null}
      {showAll ? (
        <View testID="to-write-show-all">
          <Pill label={showAllText(showAll.count)} accessibilityLabel={showAllSpoken(showAll.count)} variant="filled" onPress={showAll.onPress} wrap />
        </View>
      ) : null}
    </View>
  );
}

export function ToWriteList({ backlog, navigation, returnTo, onImport, period, periodLabel, onShowAll }) {
  const { panel } = useFrameColours();
  const status = backlog ? backlog.status : 'loading';
  const data = status === 'ready' ? backlog.data : null;
  const tree = useMemo(() => (data ? buildToWriteTree(data, { today: todayCivil() }) : null), [data]);

  // Open cards: seeded once, from the first ready data that has something in it (an empty first
  // read does not use up first showing); kept while mounted and across re-reads.
  const [openKeys, setOpenKeys] = useState(null);
  const seedable = tree && tree.length > 0;
  if (openKeys === null && seedable) setOpenKeys(new Set(firstOpenKeys(tree)));
  const open = openKeys || (seedable ? new Set(firstOpenKeys(tree)) : new Set());

  // 104 T006 (FR-010): state pictures that failed to load, by `failureKey(region key, url)`; they show the initials tile.
  const [failed, setFailed] = useState(() => new Set());
  const fail = useCallback((key) => {
    setFailed((current) => (current.has(key) ? current : new Set(current).add(key)));
  }, []);

  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  // 090 T008 (FR-013): pull to refresh re-reads the list; a failed read is the hook's notice.
  const [refreshing, setRefreshing] = useState(false);
  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await backlog.reload();
    } catch (error) {
      console.warn('[ToWriteList] could not refresh', error);
    } finally {
      setRefreshing(false);
    }
  }, [backlog]);

  const toggle = useCallback((key) => {
    setOpenKeys((current) => {
      const next = new Set(current || []);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  /** One action at a time (as today's screen): opening a memory or putting one back. */
  const once = useCallback(async (action) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setNotice(null);
    try {
      await action();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, []);

  const write = useCallback((node) => once(async () => {
    try {
      const entry = await openMemoryToWrite(node.entryId);
      navigation.navigate('Capture', { ...writeParams(entry, node.memory), writeReturnTo: returnTo });
    } catch (error) {
      console.warn('[ToWriteList] could not open the memory', error);
      setNotice(OPEN_FAILED);
    }
  }), [once, navigation, returnTo]);

  const putBack = useCallback((node) => once(async () => {
    try {
      await unskipStory(node.entryId);
    } catch (error) {
      console.warn('[ToWriteList] the memory was not put back', error);
      setNotice(PUT_BACK_FAILED);
      return;
    }
    try {
      // The hook reports a failed re-read itself (its notice); never leave the rejection unhandled.
      await backlog.reload();
    } catch (error) {
      console.warn('[ToWriteList] could not re-read after Put back', error);
    }
  }), [once, backlog]);

  const text = { color: panel.text };
  const shownNotice = notice || (backlog && backlog.notice) || null;

  let body;
  if (status === 'error') {
    body = <Message testID="to-write-error" text={LOAD_ERROR} onRetry={backlog.retry} />;
  } else if (!tree) {
    body = (
      <View style={layout.state} testID="to-write-loading">
        <ActivityIndicator size="large" color={panel.strong} />
      </View>
    );
  } else {
    // As today's screen decides it: nothing imported ever, or nothing left (Skipped may still show).
    const skipped = Array.isArray(data.skipped) ? data.skipped : [];
    // 102 T015: the filter's flag (judged on unfiltered data) when given; else today's check.
    const nothingImported = typeof data.nothingImported === 'boolean'
      ? data.nothingImported
      : !data.latestImportId && data.count === 0 && skipped.length === 0;
    const toWrite = tree.filter((node) => node.kind !== 'skipped');
    const ctx = { open, toggle, write, putBack, busy, failed, fail };
    // 102 T015: an empty period with stories waiting elsewhere (never under All time).
    const totalCount = Number.isFinite(data.totalCount) ? data.totalCount : 0;
    const emptyPeriod = !!period && period.kind !== 'all' && toWrite.length === 0 && totalCount > 0;
    body = nothingImported ? (
      <Message testID="to-write-empty" text={NOTHING_IMPORTED} onImport={onImport} />
    ) : (
      <>
        {toWrite.length > 0 ? <Text testID="to-write-intro" style={[layout.intro, { color: panel.secondary }]}>{INTRO}</Text> : null}
        {emptyPeriod ? (
          <Message
            testID="to-write-empty-period"
            text={emptyPeriodText(periodLabel)}
            showAll={onShowAll ? { count: totalCount, onPress: onShowAll } : null}
          />
        ) : null}
        {toWrite.length === 0 && !emptyPeriod ? <Message testID="to-write-empty" text={NOTHING_LEFT} /> : null}
        {tree.map((node) => <TopGroup key={node.key} node={node} ctx={ctx} />)}
        <ToWriteCredits seals={picturesShown(tree, open, failed)} />
      </>
    );
  }

  return (
    <ScrollView
      testID="to-write-list"
      style={layout.scroll}
      contentContainerStyle={layout.content}
      refreshControl={backlog ? <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={panel.strong} /> : undefined}
    >
      {shownNotice ? <Text testID="to-write-notice" style={[layout.notice, text]}>{shownNotice}</Text> : null}
      {body}
    </ScrollView>
  );
}

export default ToWriteList;
