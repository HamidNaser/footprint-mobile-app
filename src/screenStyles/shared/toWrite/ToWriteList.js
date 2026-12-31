/**
 * 086 T018 (FR-024 to FR-028, FR-030, FR-034 to FR-036, FR-042, FR-044; US3 scenarios 1, 2, 4;
 * contracts/to-write-list.md): the phone To write list, shared by the New Home and the New phone
 * Journal. Only `returnTo` (where Back from the writing page comes back to) differs between them.
 *
 *   <ToWriteList backlog={useStoryBacklog(navigation)} navigation={navigation} returnTo="Home" />
 *
 * - "Tap a memory to write its story.", then the tree (`buildToWriteTree`): countries (flag),
 *   states or regions (the seal, else the Places state drawing), memories; then Unknown location
 *   (pin) and Skipped. Every group is a card that opens and closes on its header; several may be
 *   open. On first showing the newest country, its newest state and the newest memory are open.
 *   The list owns which cards are open, keyed by node keys, and keeps them while mounted and
 *   across re-reads; a card that appears later starts closed.
 * - A memory's arrow opens or closes a strip of up to three photos; the rest of the row, or a photo
 *   in the strip, opens today's writing page (`openMemoryToWrite`, `writeParams`). No Skip on
 *   rows; a skipped memory has Put back (today's call), after which the list is re-read.
 * - Spinner while loading; "Couldn't load your list." with Try again (never "nothing left"); the
 *   two empty lines, decided from the data as today's screen does; the hook's notice and today's
 *   messages for a memory that could not be opened and a failed Put back.
 * - "Place pictures: credits" while a seal is drawn (research R7).
 * - No connecting lines. Colours from `useFrameColours().panel`; White and Dark. It scrolls
 *   itself and draws no header or tabs.
 *
 * 102 T015 (FR-010; US2 scenarios 4, 5): the New Journal passes `period` (with `periodLabel`, the
 * date bar's words for it, and `onShowAll`) and data already narrowed by `filterBacklogByPeriod`.
 * A period with nothing waiting says "No untold stories on *period*." with "Show all N" (N is
 * `totalCount`, every waiting story), or today's "Nothing left to write." when N is 0; the Skipped
 * group still lists below either. "Nothing imported" is read from the data's `nothingImported`
 * flag (unfiltered data); without the flag (Home) it is decided here, as today. Without `period`
 * the list is exactly today's.
 */
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Gradient } from '../../frame/Gradient';
import { Pill } from '../../frame/Pill';
import { useFrameColours } from '../../frame/useFrameColours';
import { ChevronDownIcon, ChevronUpIcon } from '../../../components/newLook/icons';
import PlacePicture from '../../../components/places/PlacePicture';
import { unskipStory } from '../../../api/StoryBacklogApi';
import { openMemoryToWrite } from '../../../services/openMemoryToWrite';
import { writeParams } from '../../../services/storyBacklogSession';
import { countryFlag } from '../../../utils/countryFlag';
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
const RADIUS = 11;
const CLOSED_BORDER = 1;
const OPEN_BORDER = 1.5;
const PIN = 'M12 21s-7-6.5-7-11a7 7 0 0114 0c0 4.5-7 11-7 11zM12 8a2 2 0 100 4 2 2 0 000-4z';

const layout = {
  scroll: { flex: 1 },
  content: { paddingHorizontal: 10, paddingTop: 4, paddingBottom: 20, flexGrow: 1 },
  intro: { fontSize: 11, opacity: 0.72, marginHorizontal: 3, marginBottom: 8 },
  card: { borderRadius: RADIUS, marginBottom: 5 },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingVertical: 8, paddingHorizontal: 9, gap: 10 },
  titles: { flex: 1 },
  // A memory's row: its own button (thumbnail and titles) beside Put back and the arrow, never around them.
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'stretch' },
  title: { fontSize: 13, fontWeight: '600' },
  second: { fontSize: 11, opacity: 0.72, marginTop: 1 },
  arrow: { width: ARROW, height: ARROW, borderRadius: ARROW / 2, alignItems: 'center', justifyContent: 'center' },
  flag: { width: 30, height: 30, borderRadius: 15 },
  seal: { width: 30, height: 30, borderRadius: 15 },
  pin: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  thumb: { width: 44, height: 40, borderRadius: 9 },
  children: { paddingHorizontal: 6, paddingBottom: 1 },
  strip: { paddingHorizontal: 9, paddingBottom: 9 },
  stripRow: { flexDirection: 'row', gap: 5, height: 56 },
  slot: { flex: 1, height: 56, borderRadius: 6, overflow: 'hidden' },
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

/** The seals on screen now: a state's seal is drawn while its country is open. */
function sealsShown(tree, open) {
  const seals = [];
  for (const top of tree) {
    if (top.kind !== 'country' || !open.has(top.key)) continue;
    for (const child of top.children) if (child.kind === 'region' && child.seal) seals.push(child.seal);
  }
  return seals;
}

function picturesOf(node) {
  if (node.kind === 'country') return [{ type: 'flag', flag: countryFlag(node.countryCode), countryCode: node.countryCode }];
  const seal = node.seal && (node.seal.thumbnailUrl || node.seal.imageUrl);
  return [...(seal ? [{ type: 'picture', url: seal }] : []), { type: 'drawing', drawing: node.drawing }];
}

/** The card around a group or a memory: closed = 1px line on the card gradient; open = 1.5px strong edge, no fill. */
function CardShell({ testID, open, children }) {
  const colours = useFrameColours();
  const { panel } = colours;
  const style = open
    ? { borderWidth: OPEN_BORDER, borderColor: panel.strongEdge, backgroundColor: colours.transparent }
    : { borderWidth: CLOSED_BORDER, borderColor: panel.line };
  return (
    <View testID={testID} style={[layout.card, style]}>
      {open ? null : <Gradient colors={panel.card} radius={RADIUS - CLOSED_BORDER} />}
      {children}
    </View>
  );
}

function Chevron({ open, colour }) {
  return open ? <ChevronUpIcon size={16} color={colour} /> : <ChevronDownIcon size={16} color={colour} />;
}

function Titles({ title, second }) {
  const { panel } = useFrameColours();
  return (
    <View style={layout.titles}>
      <Text style={[layout.title, { color: panel.text }]}>{title}</Text>
      <Text style={[layout.second, { color: panel.text }]}>{second}</Text>
    </View>
  );
}

function GroupPicture({ node }) {
  const { panel } = useFrameColours();
  if (node.kind === 'unknown') {
    return (
      <View testID="to-write-pin" style={[layout.pin, { backgroundColor: panel.selected }]}>
        <Svg width={16} height={16} viewBox="0 0 24 24">
          <Path d={PIN} fill="none" stroke={panel.text} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </View>
    );
  }
  if (node.kind !== 'country' && node.kind !== 'region') return null;
  return (
    <PlacePicture
      testID={`to-write-picture-${node.key}`}
      items={picturesOf(node)}
      style={node.kind === 'country' ? layout.flag : layout.seal}
      flagSize={22}
    />
  );
}

function MemoryCard({ node, skipped, open, busy, onToggle, onWrite, onPutBack }) {
  const { panel } = useFrameColours();
  const { entryId, dateText, metaText, thumbnailUrls } = node;
  const write = () => onWrite(node);
  const label = dateText || metaText;
  return (
    <CardShell testID={`to-write-card-${memoryKey(entryId)}`} open={open}>
      {/* FR-044: siblings, not nested. On iOS an accessible element hides the buttons inside it. */}
      <View testID={`to-write-row-${entryId}`} style={layout.header}>
        <Pressable
          testID={`to-write-memory-${entryId}`}
          style={layout.rowMain}
          onPress={write}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={`Write ${label}, ${metaText}`}
        >
          <View style={[layout.thumb, { backgroundColor: panel.selected }]}>
            {thumbnailUrls[0] ? (
              <Image testID={`to-write-thumb-${entryId}`} source={{ uri: thumbnailUrls[0] }} style={layout.thumb} resizeMode="cover" />
            ) : null}
          </View>
          <Titles title={dateText} second={metaText} />
        </Pressable>
        {skipped ? (
          <View testID={`to-write-put-back-${entryId}`}>
            <Pill label="Put back" onPress={() => onPutBack(node)} />
          </View>
        ) : null}
        <Pressable
          testID={`to-write-arrow-${entryId}`}
          style={[layout.arrow, { backgroundColor: panel.selected }]}
          hitSlop={HIT_SLOP}
          onPress={() => onToggle(memoryKey(entryId))}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={`${open ? 'Hide photos' : 'Show photos'}, ${label}`}
        >
          <Chevron open={open} colour={panel.text} />
        </Pressable>
      </View>
      {open ? (
        <View testID={`to-write-strip-${entryId}`} style={layout.strip}>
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
    </CardShell>
  );
}

function GroupCard({ node, ctx }) {
  const { panel } = useFrameColours();
  const open = ctx.open.has(node.key);
  const skipped = node.kind === 'skipped';
  return (
    <CardShell testID={`to-write-card-${node.key}`} open={open}>
      <Pressable
        testID={`to-write-group-${node.key}`}
        style={layout.header}
        onPress={() => ctx.toggle(node.key)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${node.label}, ${node.countText}`}
      >
        <GroupPicture node={node} />
        <Titles title={node.label} second={node.countText} />
        <View testID={`to-write-chevron-${node.key}`} style={[layout.arrow, { backgroundColor: panel.selected }]}>
          <Chevron open={open} colour={panel.text} />
        </View>
      </Pressable>
      {open ? (
        <View testID={`to-write-children-${node.key}`} style={layout.children}>
          {node.children.map((child) => (isGroup(child)
            ? <GroupCard key={child.key} node={child} ctx={ctx} />
            : (
              <MemoryCard
                key={child.key}
                node={child}
                skipped={skipped}
                open={ctx.open.has(memoryKey(child.entryId))}
                busy={ctx.busy}
                onToggle={ctx.toggle}
                onWrite={ctx.write}
                onPutBack={ctx.putBack}
              />
            )))}
        </View>
      ) : null}
    </CardShell>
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
    const ctx = { open, toggle, write, putBack, busy };
    // 102 T015: an empty period with stories waiting elsewhere (never under All time).
    const totalCount = Number.isFinite(data.totalCount) ? data.totalCount : 0;
    const emptyPeriod = !!period && period.kind !== 'all' && toWrite.length === 0 && totalCount > 0;
    body = nothingImported ? (
      <Message testID="to-write-empty" text={NOTHING_IMPORTED} onImport={onImport} />
    ) : (
      <>
        {toWrite.length > 0 ? <Text testID="to-write-intro" style={[layout.intro, text]}>{INTRO}</Text> : null}
        {emptyPeriod ? (
          <Message
            testID="to-write-empty-period"
            text={emptyPeriodText(periodLabel)}
            showAll={onShowAll ? { count: totalCount, onPress: onShowAll } : null}
          />
        ) : null}
        {toWrite.length === 0 && !emptyPeriod ? <Message testID="to-write-empty" text={NOTHING_LEFT} /> : null}
        {tree.map((node) => <GroupCard key={node.key} node={node} ctx={ctx} />)}
        <ToWriteCredits seals={sealsShown(tree, open)} />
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
