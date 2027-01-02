/**
 * JournalEntryCard Component
 * 
 * Displays a single journal entry in a threaded/sequential format:
 * - Content blocks render in order (text, photos, audio, etc.)
 * - Similar to WhatsApp/Instagram story where content appears in sequence
 * - Supports: text, photo grids, video thumbnails, audio players, location
 */

import React, { createContext, memo, useState, useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import Avatar from '../Avatar';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { VideoThumbnail } from '../media/VideoThumbnail';
// 013 T054: the voice pill's play control, which `media/AudioPlayer` never made work
// (FR-020). That file stays: `media/MediaPreview.js` and `JournalEntryDetail` both render it.
import FreshVoicePlayer from './FreshVoicePlayer';
import { EngagementSection } from './EngagementSection';
import DerivativeImage from '../media/DerivativeImage';
import { FailedSlot } from '../media/FailedTile';
import SaveAudienceSheet from '../capture/SaveAudienceSheet';
import { NetworkMonitor } from '../../sync/NetworkMonitor';
import { ShareState } from '../../database/schema';
// One copy of the words, shared with `JournalEntryDetail` -- the screen a tap on this card
// opens, which must not say "Family" over a memory this card has just called not shared.
import { SHARE_LINES, NOT_SHARED_YET, PUBLIC_AUDIENCE, peopleCountLabel } from './shareLabels';
import MemoryRouteMap, {
  MEMORY_ROUTE_MAP_GAP,
  memoryRouteMapSlotHeight,
} from '../map/MemoryRouteMap';
// The pin's own colour function, so a piece's badge and its pin cannot be different colours
// (FR-023). It reads the `PIN_COLOURS` table the map's markers read, and carries the same
// neutral colour for a kind neither file knows -- repeating that fallback here is how the two
// would drift. Both exports have a web sibling, so this import resolves in a browser too.
import { pinColour } from '../map/NumberedPin';
// One function decides the order, the numbers and the groups of a memory's pieces. The card
// badges the pieces from it and `MemoryRouteMap` draws the pins from it, which is what makes a
// badge and a pin agree (FR-023, research R10).
import { toNumberedPieces, wholeMemoryPlace } from '../../utils/memoryPieces';
import AddedLaterMark from './AddedLaterMark';
import { pieceIsAddedLater } from '../../utils/addedLater';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';
import { inkFor } from '../../theme/palettes';
// 073 T009 (FR-006, US2): the account's journal look -- font, size, colour -- applied to the
// entry's text content only. `useAccountLook()` (T010 fix round 1, C2) seeds from `LookService`'s
// already-resolved cache -- no network or storage touched here, and never `null`/`undefined`
// before the first load (it reads as `DEFAULT_LOOK`, which renders exactly today's appearance) --
// and re-renders this card if that cache later changes (a fetch `JournalScreen` triggers once per
// mount resolving after this card already drew, or a future save). It does not itself trigger a
// fetch: many cards mount this hook at once, one per entry on screen, and must not turn into one
// Hub round trip each. `getJournalTextStyle` (T008) turns that look, the phone's own White/Dark
// theme and its palette into the actual style; `isFontAvailable` (T011) is handed through as
// `fontAvailable` so Handwriting/Elegant never draw literally-named-but-unregistered fonts before
// `loadJournalFonts` (`App.js`) has finished loading them -- the style falls back to Default until
// then, exactly as `getJournalTextStyle`'s own `fontAvailable` contract promises.
import { useAccountLook } from '../../hooks/useAccountLook';
import { getJournalTextStyle } from '../../theme/journalLook';
// `useFontsReady` (final review, I2): Caveat and Playfair Display load at app start, fire and
// forget, and `isFontAvailable` answers "not yet" until they land. Without a subscription this
// card asked once, drew Default, and never asked again -- so a font that finished *after* this
// card first drew stayed invisible for the rest of the session.
import { isFontAvailable, useFontsReady } from '../../theme/fonts';
// 086 T006: the New screens' frame colours, read only by a card drawn with `newLook`.
import { useFrameColours } from '../../screenStyles/frame/useFrameColours';
// 102 T011: the premium card's header date, built from the memory's own civil date.
import { formatMemoryDate } from './formatMemoryDate';
// 103 T009: a note's direction from its first letter, on the New Journal card.
import { isRtlText } from './isRtlText';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CARD_PADDING = 16;
const CONTENT_WIDTH = SCREEN_WIDTH - (CARD_PADDING * 2);

/**
 * Whether there is a connection, live (067 T031). Mirrors `SaveAudienceSheet`'s own `useOnline`,
 * inverted: `EngagementSection` reads this to suppress fetching/changing comments and show its
 * offline note instead (spec Edge Cases: "showing or changing comments say a connection is
 * needed"). Unknown (monitor not started yet) counts as online, same as there.
 *
 * Reads either `isOffline` or `isOnline` and tolerates neither being there at all: this card
 * mounts under dozens of screen-level test suites, each with its own long-standing
 * `jest.mock('.../NetworkMonitor')`, and those stubs are split roughly evenly between the two
 * method names (some mock neither, having never needed a connection reading before). A card
 * that required one specific shape would break any suite that happened to pick the other.
 */
function useIsOffline() {
  const readOffline = () => {
    if (typeof NetworkMonitor?.isOffline === 'function') return NetworkMonitor.isOffline();
    if (typeof NetworkMonitor?.isOnline === 'function') return !NetworkMonitor.isOnline();
    return false;
  };
  const [offline, setOffline] = useState(readOffline);
  useEffect(() => {
    const sync = () => setOffline(readOffline());
    const unsubscribe = typeof NetworkMonitor?.addListener === 'function'
      ? NetworkMonitor.addListener(sync)
      : undefined;
    sync();
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);
  return offline;
}

/** How long a piece stays lit after its pin is pressed (FR-025, `contracts/ui-contract.md`). */
const PIECE_HIGHLIGHT_MS = 1500;

/**
 * Whether this memory is the reader's own — one expression, for the card and for the screen
 * that renders it (013 T059/T060, round-1 Minor 3).
 *
 * It decides what a person is offered over a memory: the audience choice on a share the server
 * refused, below, and **Edit**, which this card both offers from the pencil and `openEdit`
 * refuses again inside `JournalScreen`. Those two had the same comparison written out twice,
 * which is one copy too many for a rule whose two halves must agree: a pencil that offers an
 * Edit the handler then refuses, or worse the reverse, is the shape of this going wrong.
 *
 * `authorId` as well as `userId` because the two routes into a card spell it differently
 * (`DatabaseService._mapEntryRow` and `SocialService.adaptEntry`). Falsy `currentUserId` is
 * **not** own: a card rendered without an account cannot claim a memory belongs to it.
 */
export const isOwnMemory = (entry, currentUserId) =>
  !!currentUserId && (entry?.userId === currentUserId || entry?.authorId === currentUserId);

/**
 * What the card says over a memory with an edit that was never saved (FR-013, US2-7).
 *
 * The one way back into that edit from the Journal, and the reason it is a line on the card
 * rather than a badge: an unsaved edit is invisible otherwise, and somebody who put four
 * photographs into one and had the app closed on them reads that as the edit being lost.
 */
const UNFINISHED_EDIT_LINE = 'Unfinished edit — continue';

/** The map's own route colour, so a lit piece reads as "the map is pointing at this one". */

/** `blockIndex` and `mediaIndex` from `toNumberedPieces`, as one lookup key. */
const pieceKey = (blockIndex, mediaIndex) => `${blockIndex}:${mediaIndex ?? ''}`;

/**
 * 103 T006: the rows the New Journal card draws, in order -- one per note, one per photo or video
 * block (its tiles side by side as today), one per voice clip. A block that draws nothing (no
 * media) is no row. `{ blockIndex, mediaIndex, kind }`; `mediaIndex` is the clip's, else null.
 */
function pieceRows(contentBlocks) {
  const rows = [];
  (contentBlocks || []).forEach((block, blockIndex) => {
    const kind = block?.type;
    if (kind === 'text') {
      rows.push({ blockIndex, mediaIndex: null, kind });
    } else if (kind === 'photos' || kind === 'video') {
      if (Array.isArray(block.media) && block.media.length > 0) rows.push({ blockIndex, mediaIndex: null, kind });
    } else if (kind === 'audio') {
      const clips = Array.isArray(block.media) ? block.media : [block.media];
      clips.forEach((clip, mediaIndex) => {
        if (clip) rows.push({ blockIndex, mediaIndex, kind });
      });
    }
  });
  return rows;
}

/**
 * How many tiles a photo or video grid shows, however many items the block holds.
 *
 * Pre-existing and not this feature's to change: the fourth tile carries a `+N` overlay for
 * the rest. What *is* this feature's problem is that `toNumberedPieces` numbers every item with
 * a place, so a six-photograph block draws six pins over four tiles -- see `slotNumbersFor`.
 */
const VISIBLE_MEDIA_TILES = 4;

/**
 * Every piece number one tile of a media grid answers for, and the badge it draws.
 *
 * Ordinarily a tile is one piece. The **last visible tile of a grid that cannot show
 * everything** is different: its `+N` overlay is the only thing on screen standing for items
 * five and up, so it answers for their numbers too (round-1 item 2). Without that, a pin for a
 * hidden photograph was a dead control -- no badge, no `onLayout`, so no measured offset, so
 * `handlePinPress` found nothing to scroll to and nothing lit. Answering means a hidden piece's
 * pin brings its **block** into view and lights the tile standing in for it, which is as close
 * to FR-025 as four tiles allow.
 *
 * What it cannot do is show a hidden piece's badge: the piece is not on screen to carry one.
 * That is a limit of the grid rather than of the numbering, and the `+N` overlay is what says
 * there is more behind it.
 *
 * @param {Array<{number: number, kind: string}|null>} badges aligned with the block's `media`
 * @param {number} index the tile's index in the grid
 * @param {number} total how many media items the block holds
 */
function slotNumbersFor(badges, index, total) {
  const own = badges?.[index] || null;
  const standsForTheRest = index === VISIBLE_MEDIA_TILES - 1 && total > VISIBLE_MEDIA_TILES;
  const hidden = standsForTheRest ? (badges || []).slice(VISIBLE_MEDIA_TILES).filter(Boolean) : [];
  const mine = own ? [own, ...hidden] : hidden;

  return {
    // Only ever the tile's **own** badge. A tile whose photograph has no place of its own must
    // not wear a hidden piece's number: the badge says "this is piece n", and on that tile it
    // would be false (FR-023). Such a tile still answers for the hidden numbers below, so
    // their pins find it even though it shows nothing.
    badge: own,
    numbers: mine.map((badge) => badge.number),
  };
}

/**
 * 102 T011: `{ kinds, ink }` for the premium number markers, provided only by a `journalLook`
 * card. Null by default, so every other card's badges are today's.
 */
const PremiumMarkersContext = createContext(null);

/**
 * The number a piece wears, in the colour its pin wears (FR-023).
 *
 * Absolutely positioned by default, over the top-left corner of a photograph or a video
 * thumbnail, which is where a badge on an image belongs. A note and a voice clip pass
 * `styles.pieceBadgeInline` instead and render it above themselves: a circle laid over a
 * paragraph covers the first words of it, and one laid over the voice pill covers the play
 * control FR-020 exists for.
 */
const PieceBadge = ({ number, kind, style }) => {
    const styles = useStyles();
    // 102 T011 (FR-015): inside a `journalLook` card the badge wears the content type's own
    // colour, with its number in the card's colour (the surface the kind colours are checked on).
    // Outside one there is no provider and the badge is today's.
    const premium = useContext(PremiumMarkersContext);
    const kindColour = premium?.kinds?.[kind];
    return (
  <View
    testID={`piece-badge-${number}`}
    style={[
      styles.pieceBadge,
      // 103 T007 (FR-008): on the New Journal card one size everywhere -- 22 round, whatever
      // the number -- so a note's inline number is a fixed-size box the words wrap after.
      premium ? INLINE_BADGE.round : null,
      { backgroundColor: kindColour || pinColour(kind) },
      kindColour ? { borderColor: premium.ink } : null,
      style,
    ]}
  >
    <Text
      style={[styles.pieceBadgeText, kindColour ? { color: premium.ink } : null]}
      // The New Journal circle is a fixed 22 (2 edge): cap the number's growth so two digits stay
      // inside it at large text sizes. Classic's badge is unchanged.
      maxFontSizeMultiplier={premium ? 1.15 : undefined}
    >
      {String(number)}
    </Text>
  </View>
);
  };

/**
 * 103 T007 (FR-008, research R4): a note's or a voice clip's number on the New Journal card, in
 * the piece itself rather than in a row above it. `placement` is where: nested first in the
 * note's text (`INLINE_BADGE.inText`) or first in the voice player's row (`INLINE_BADGE.inRow`).
 */
const InlineBadge = ({ badge, placement }) => (
  <View
    testID={`memory-inline-badge-${badge.number}`}
    style={placement}
    // Decorative: the number matches a pin on the map. Hidden from screen readers so a stray digit
    // is not read glued to the note's first word (or ahead of the voice player).
    importantForAccessibility="no-hide-descendants"
    accessibilityElementsHidden
  >
    <PieceBadge number={badge.number} kind={badge.kind} style={INLINE_BADGE.inPlace} />
  </View>
);

/**
 * One piece of a saved memory: the view the card measures, the badge that matches its pin, and
 * the ring while a pressed pin is pointing at it (FR-023, FR-025).
 *
 * A piece the map did not number -- one with no place -- gets no badge, no ring, no test id and
 * no measurement, so a memory with no places renders exactly as it does today (SC-008).
 *
 * The ring is laid over the piece rather than drawn around it, and takes no touches: a piece
 * that grew a border for a second and a half would reflow the card under the reader's thumb.
 *
 * @param {{number: number, kind: string}|null} badge What to draw, if anything.
 * @param {number[]} [numbers] Every piece number this one view answers for. Defaults to the
 *   badge's own; the last tile of a grid that cannot show everything passes more than one
 *   (`slotNumbersFor`), so a pin for a piece behind the `+N` overlay still finds this view.
 * @param {boolean} highlighted Whether any of `numbers` is lit.
 * @param {(number: number, y: number) => void} [onMeasure] Given the piece's offset from the
 *   top of the piece list, which is what a pin press scrolls to.
 */
const PieceSlot = ({
  badge,
  numbers,
  highlighted,
  onMeasure,
  style,
  badgeAbove = false,
  badgeStyle,
  // 103 T007: the piece draws its number itself (`InlineBadge`); the slot still measures it and
  // rings it.
  hideBadge = false,
  // 103 T008: the slot's own layout, always (numbered or not), for the New Journal's line.
  onSlotLayout,
  children,
}) => {
  const styles = useStyles();
  const mine = numbers || (badge ? [badge.number] : []);
  // Which number names this view, for a test id and for the ring. The tile's own when it has
  // one, so `memory-piece-4` stays on the fourth tile whatever else it answers for.
  const anchor = mine.length === 0 ? null : mine[0];
  const marks = badge && !hideBadge ? (
    <PieceBadge number={badge.number} kind={badge.kind} style={badgeStyle} />
  ) : null;

  const measurePiece = anchor === null || !onMeasure
    ? null
    : (event) => mine.forEach((number) => onMeasure(number, event.nativeEvent.layout.y));
  const onLayout = measurePiece && onSlotLayout
    ? (event) => { measurePiece(event); onSlotLayout(event); }
    : measurePiece || onSlotLayout || undefined;

  return (
    <View
      style={style}
      testID={anchor === null ? undefined : `memory-piece-${anchor}`}
      onLayout={onLayout}
    >
      {badgeAbove && marks}
      {children}
      {!badgeAbove && marks}
      {anchor !== null && highlighted && (
        <View
          pointerEvents="none"
          testID={`piece-highlight-${anchor}`}
          style={styles.pieceHighlight}
        />
      )}
    </View>
  );
};

/**
 * Where each numbered tile of a media block sits, measured from the top of the piece list.
 *
 * Two measurements make that up -- the block's own position in the list, and the tile's
 * position inside the block -- and React Native reports them in whichever order it lays the
 * views out. So both halves are remembered and every tile measured so far is reported again
 * whenever either arrives. Reporting the same offset twice costs nothing; reporting a tile's
 * position without its block's would scroll the Journal to the top of the card instead of to
 * the piece.
 *
 * A note and a voice clip need none of this: their own view *is* the block, so they report
 * their offset straight to the card.
 */
function useTileOffsets(onPieceLayout) {
  const blockY = useRef(null);
  const tiles = useRef(new Map());

  const report = useCallback(() => {
    if (blockY.current === null) return;
    tiles.current.forEach((y, number) => onPieceLayout?.(number, blockY.current + y));
  }, [onPieceLayout]);

  const onBlockLayout = useCallback(
    (event) => {
      blockY.current = event.nativeEvent.layout.y;
      report();
    },
    [report],
  );

  const onTileLayout = useCallback(
    (number, y) => {
      tiles.current.set(number, y);
      report();
    },
    [report],
  );

  return { onBlockLayout, onTileLayout };
}

/**
 * Sync status indicator
 */
const SyncStatusBadge = ({ status }) => {
  const styles = useStyles();
  const { palette } = useLook();
  const getStatusConfig = () => {
    switch (status) {
      case 'synced':
        return { icon: 'cloud-done-outline', color: palette.success, label: 'Synced' };
      case 'syncing':
        return { icon: 'cloud-upload-outline', color: palette.accentText, label: 'Syncing' };
      case 'pending':
        return { icon: 'cloud-offline-outline', color: palette.warning, label: 'Pending' };
      case 'conflict':
        return { icon: 'warning-outline', color: palette.danger, label: 'Conflict' };
      case 'local_only':
        return { icon: 'phone-portrait-outline', color: palette.textMuted, label: 'Local' };
      default:
        return { icon: 'cloud-outline', color: palette.textMuted, label: '' };
    }
  };

  const config = getStatusConfig();
  
  return (
    <View style={styles.syncBadge}>
      <Ionicons name={config.icon} size={12} color={config.color} />
    </View>
  );
};

/**
 * Text block component
 */
const TextBlock = memo(({
  content, isFirst, badge, highlighted, onMeasure, addedLater, textStyle,
  // 103 T006: the New Journal card's own spacing (replaces the margins below) and its accent for
  // "Read more". Absent everywhere else, so those cards are today's.
  spacing, linkColour,
  // 103 T007: the New Journal card's number, inline at the start of the first line.
  inlineBadge = false,
  // 103 T008: ({ y, height, markY }) for the line -- markY the middle of the first line, where
  // the number sits.
  onRowLayout,
  // 103 T009 (FR-011): on the New Journal card a note written in Arabic or Hebrew reads right to
  // left, right-aligned, with "Read more" on the right. Off, every note is today's.
  followsDirection = false,
}) => {
  const styles = useStyles();
  const [isExpanded, setIsExpanded] = useState(false);
  const MAX_LENGTH = 300;
  const shouldTruncate = content.length > MAX_LENGTH;
  const displayText = isExpanded ? content : content.slice(0, MAX_LENGTH);
  const rtl = followsDirection && isRtlText(content);

  return (
    <PieceSlot
      style={spacing || [styles.textBlock, !isFirst && styles.textBlockSpacing]}
      badge={badge}
      highlighted={highlighted}
      onMeasure={onMeasure}
      badgeAbove
      badgeStyle={styles.pieceBadgeInline}
      hideBadge={inlineBadge}
      onSlotLayout={onRowLayout ? (event) => {
        const { y, height } = event.nativeEvent.layout;
        onRowLayout({ y, height, markY: firstLineMiddle([styles.textContent, textStyle]) });
      } : undefined}
    >
      {/* The account's look (FR-006), on the entry's words only -- `styles.textContent` stays the
          base (today's size 15/22 and `p.textLabel`), and `textStyle` overrides exactly the three
          fields `getJournalTextStyle` decides. Nothing else about this block -- its spacing, the
          badge, "Read more" -- is touched (FR-012). */}
      {/* 103 T009: direction and alignment only, after the person's own look, which they never
          override (font, size and colour stay). The number stays first in logical order, so a
          right-to-left note shows it at the start, on the right. */}
      <Text style={rtl ? [styles.textContent, textStyle, RTL_NOTE.text] : [styles.textContent, textStyle]}>
        {/* 103 T007: first in the text, so the words wrap after it and later lines start at the
            content edge; the non-breaking spaces keep it on the first word's line. */}
        {inlineBadge && badge ? <InlineBadge badge={badge} placement={INLINE_BADGE.inText} /> : null}
        {inlineBadge && badge ? INLINE_BADGE_SPACE : null}
        {displayText}
        {shouldTruncate && !isExpanded && '...'}
      </Text>
      {shouldTruncate && (
        <TouchableOpacity onPress={() => setIsExpanded(!isExpanded)} style={rtl ? RTL_NOTE.readMore : undefined}>
          <Text style={linkColour ? [styles.readMore, { color: linkColour }] : styles.readMore}>
            {isExpanded ? 'Show less' : 'Read more'}
          </Text>
        </TouchableOpacity>
      )}
      {addedLater && <AddedLaterMark />}
    </PieceSlot>
  );
});

/**
 * A photo that can never upload says so (007 R-c), rather than showing a blank tile.
 * Module-level on purpose: a component defined inside PhotoBlock is a new type on every
 * render, so its hook (the display-copy lifecycle) would restart each time.
 */
const NotUploadedTile = ({ style }) => {
    const styles = useStyles();
    const { palette } = useLook();
    return (
  <View style={[styles.photo, style, { alignItems: 'center', justifyContent: 'center', backgroundColor: palette.lineGrey }]}>
    <Text style={styles.failedTileText}>Photo couldn't be uploaded</Text>
  </View>
);
  };

/**
 * One grid tile. Takes the media item, never a URL: DerivativeImage picks the thumbnail
 * (device copy first) and renders the pending placeholder when there is no source yet.
 */
const PhotoImage = ({ media, style, onPress, failed }) =>
  {
    const styles = useStyles();
    return failed ? (
    <NotUploadedTile style={style} />
  ) : (
    // The owner's Try again / Download original for a failed photo render beside the touchable
    // (FailedSlot), not inside it: no button nested in another.
    <FailedSlot style={styles.photoSlot}>
      {(onFailedOwner) => (
        <TouchableOpacity onPress={onPress} activeOpacity={0.8}>
          <DerivativeImage media={media} style={[styles.photo, style]} resizeMode="cover" onFailedOwner={onFailedOwner} />
        </TouchableOpacity>
      )}
    </FailedSlot>
  );
  };

/**
 * Photo block - displays photos in a grid
 * Uses native img on web (RN Image has issues), RN Image on native
 */
/**
 * A grid tile is a postage stamp. Loading the full-size original into one costs 76 KB
 * where the Hub will serve a 7 KB rendition -- and the person opening the photograph
 * properly gets the display copy, because the viewer picks its own source.
 */
const PhotoBlock = memo(({ photos, onPhotoPress, badges, highlighted, onPieceLayout, testID, newLook, spacing, onRowLayout }) => {
  const styles = useStyles();
  const { onBlockLayout, onTileLayout } = useTileOffsets(onPieceLayout);
  const onLayout = rowLayoutWith(onBlockLayout, onRowLayout);

  if (!Array.isArray(photos) || photos.length === 0) return null;

  // 086 T006 (FR-039): the New look's photo is about 110 high with 8px corners; without it,
  // exactly today's 200 and the tile's own 12px corners.
  const PHOTO_HEIGHT = newLook ? NEW_LOOK_PHOTO_HEIGHT : 200;
  const GRID_GAP = 4;
  const tile = (height) => (newLook ? { height, borderRadius: NEW_LOOK_RADIUS } : { height });

  // Each tile is its own piece on the map, so each carries its own number (FR-023). `slotFor`
  // gives one tile the badge, the ring and the measurement; the four grids below are otherwise
  // exactly as they were, so the card lays out as it does today (FR-021).
  //
  // The tiles themselves are deliberately **not** collapsed into one shared `<PhotoImage>`:
  // `uploadFailedTile.test.js` and `derivativeSurfaces.test.js` both read this file and hold
  // every one of the five tile sites to passing `failed={…uploadFailed…}` and `media={…}`, so
  // that no layout can grow a tile that forgets either. Five copies is the price of that guard.
  const slotFor = (index) => {
    const { badge, numbers } = slotNumbersFor(badges, index, photos.length);
    return {
      badge,
      numbers,
      highlighted: numbers.some((number) => !!highlighted?.has(number)),
      onMeasure: onTileLayout,
    };
  };

  const renderSinglePhoto = () => (
    <PieceSlot {...slotFor(0)}>
      <PhotoImage
        media={photos[0]}
        failed={photos[0]?.uploadFailed || photos[0]?.missingFile}
        style={tile(PHOTO_HEIGHT)}
        onPress={() => onPhotoPress?.(photos, 0)}
      />
    </PieceSlot>
  );

  const renderTwoPhotos = () => (
    <View style={styles.photoRow}>
      {photos.slice(0, 2).map((photo, index) => (
        <PieceSlot
          key={photo.localId || photo.id || index}
          {...slotFor(index)}
          style={{ flex: 1, marginLeft: index > 0 ? GRID_GAP : 0 }}
        >
          <PhotoImage
            media={photo}
            failed={photo?.uploadFailed || photo?.missingFile}
            style={tile(PHOTO_HEIGHT)}
            onPress={() => onPhotoPress?.(photos, index)}
          />
        </PieceSlot>
      ))}
    </View>
  );

  const renderThreePhotos = () => (
    <View style={styles.photoRow}>
      <PieceSlot {...slotFor(0)} style={{ flex: 2 }}>
        <PhotoImage
          media={photos[0]}
          failed={photos[0]?.uploadFailed || photos[0]?.missingFile}
          style={tile(PHOTO_HEIGHT)}
          onPress={() => onPhotoPress?.(photos, 0)}
        />
      </PieceSlot>
      <View style={{ flex: 1, marginLeft: GRID_GAP }}>
        {photos.slice(1, 3).map((photo, index) => (
          <PieceSlot
            key={photo.localId || photo.id || index}
            {...slotFor(index + 1)}
            style={{ marginTop: index > 0 ? GRID_GAP : 0, flex: 1 }}
          >
            <PhotoImage
              media={photo}
              failed={photo?.uploadFailed || photo?.missingFile}
              style={tile((PHOTO_HEIGHT - GRID_GAP) / 2)}
              onPress={() => onPhotoPress?.(photos, index + 1)}
            />
          </PieceSlot>
        ))}
      </View>
    </View>
  );

  const renderFourPlusPhotos = () => (
    <View style={styles.photoGrid}>
      {photos.slice(0, VISIBLE_MEDIA_TILES).map((photo, index) => (
        <PieceSlot
          key={photo.localId || photo.id || index}
          {...slotFor(index)}
          style={newLook
            ? [styles.gridPhotoContainer, { height: (PHOTO_HEIGHT - GRID_GAP) / 2 }]
            : styles.gridPhotoContainer}
        >
          <PhotoImage
            media={photo}
            failed={photo?.uploadFailed || photo?.missingFile}
            style={tile('100%')}
            onPress={() => onPhotoPress?.(photos, index)}
          />
          {index === VISIBLE_MEDIA_TILES - 1 && photos.length > VISIBLE_MEDIA_TILES && (
            <View style={newLook ? [styles.moreOverlay, styles.newLookCorners] : styles.moreOverlay}>
              <Text style={styles.moreText}>+{photos.length - VISIBLE_MEDIA_TILES}</Text>
            </View>
          )}
        </PieceSlot>
      ))}
    </View>
  );

  return (
    <View testID={testID} style={spacing || styles.mediaBlock} onLayout={onLayout}>
      {photos.length === 1 && renderSinglePhoto()}
      {photos.length === 2 && renderTwoPhotos()}
      {photos.length === 3 && renderThreePhotos()}
      {photos.length >= 4 && renderFourPlusPhotos()}
    </View>
  );
});

/**
 * Video block - displays video thumbnails
 */
const VideoBlock = memo(({ videos, onVideoPress, badges, highlighted, onPieceLayout, testID, newLook, spacing, onRowLayout }) => {
  const styles = useStyles();
  const { onBlockLayout, onTileLayout } = useTileOffsets(onPieceLayout);
  const onLayout = rowLayoutWith(onBlockLayout, onRowLayout);

  if (!Array.isArray(videos) || videos.length === 0) return null;

  return (
    <View testID={testID} style={spacing || styles.mediaBlock} onLayout={onLayout}>
      <View style={styles.videoGrid}>
        {videos.slice(0, VISIBLE_MEDIA_TILES).map((video, index) => {
          const { badge, numbers } = slotNumbersFor(badges, index, videos.length);
          return (
            <PieceSlot
              key={video.localId || video.id || index}
              style={newLook ? [styles.videoContainer, styles.newLookCorners] : styles.videoContainer}
              badge={badge}
              numbers={numbers}
              highlighted={numbers.some((number) => !!highlighted?.has(number))}
              onMeasure={onTileLayout}
            >
              <VideoThumbnail
                media={video}
                duration={video.duration}
                width={videos.length === 1 ? CONTENT_WIDTH - 32 : (CONTENT_WIDTH - 36) / 2}
                height={videos.length === 1
                  ? (newLook ? NEW_LOOK_PHOTO_HEIGHT : 200)
                  : (newLook ? NEW_LOOK_PHOTO_HEIGHT / 2 : 100)}
                onPress={() => onVideoPress?.(videos, index)}
              />
              {index === VISIBLE_MEDIA_TILES - 1 && videos.length > VISIBLE_MEDIA_TILES && (
                <View style={newLook ? [styles.moreOverlay, styles.newLookCorners] : styles.moreOverlay}>
                  <Text style={styles.moreText}>+{videos.length - VISIBLE_MEDIA_TILES}</Text>
                </View>
              )}
            </PieceSlot>
          );
        })}
      </View>
    </View>
  );
});

/**
 * Audio block - the voice pill, with a play control that works (013 T054, FR-020).
 *
 * The pill is unchanged: the mic badge, then the waveform strip with its play-progress
 * colouring and tap-to-seek, then the time -- FR-021 allows the card only the additions this
 * feature lists, so nothing it draws today is dropped, and the one thing that changes is that
 * the play control now works. The only thing gone is the *separate* duration text, because
 * `VoicePlayer` prints the clip's position and its length, so the pill was saying the length
 * twice.
 *
 * `waveform` comes from the **block**, not from the media item: that is where
 * `journalBlocks.js` puts a clip's levels. The item is what the old code read
 * (`waveformData={audio.waveform}`), which was always `undefined`.
 */
const AudioBlock = memo(({ audio, waveform, primaryColor, badge, highlighted, onMeasure, testID, addedLater, isOwn, spacing, inlineBadge = false, onRowLayout }) => {
  const styles = useStyles();
  const { palette } = useLook();
  const primaryInk = inkFor(palette, primaryColor);
  // 103 T008: the clip's box and its player row's, for the line: the dot sits level with the
  // number, in the middle of the row. Reported once both are known.
  const slotBox = useRef(null);
  const rowBox = useRef(null);
  if (!audio) return null;
  const reportRow = () => {
    if (!onRowLayout || !slotBox.current || !rowBox.current) return;
    const { y, height } = slotBox.current;
    onRowLayout({ y, height, markY: rowBox.current.y + rowBox.current.height / 2 });
  };
  const keep = (box) => (event) => {
    box.current = event.nativeEvent.layout;
    reportRow();
  };

  return (
    <PieceSlot
      style={spacing || styles.audioBlock}
      badge={badge}
      highlighted={highlighted}
      onMeasure={onMeasure}
      badgeAbove
      badgeStyle={styles.pieceBadgeInline}
      hideBadge={inlineBadge}
      onSlotLayout={onRowLayout ? keep(slotBox) : undefined}
    >
      <View style={styles.audioWrapper} onLayout={onRowLayout ? keep(rowBox) : undefined}>
        {/* 103 T007: the New Journal's number, first in the row; the microphone, play and time
            keep their sizes and the waveform gives up the room. */}
        {inlineBadge && badge ? <InlineBadge badge={badge} placement={INLINE_BADGE.inRow} /> : null}
        <View style={styles.audioIcon}>
          <Ionicons name="mic" size={18} color={palette.onPrimary} />
        </View>
        <FreshVoicePlayer
          testID={testID}
          audio={audio}
          isOwn={isOwn}
          duration={audio.duration}
          waveform={waveform}
          color={primaryInk}
          style={styles.audioPlayer}
        />
      </View>
      {addedLater && <AddedLaterMark />}
    </PieceSlot>
  );
});

/**
 * Format relative time
 */
export const formatRelativeTime = (timestamp) => {
  const now = Date.now();
  const diff = now - timestamp;
  
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  
  const date = new Date(timestamp);
  return date.toLocaleDateString();
};

/**
 * Visibility config for display
 */
// 071 T007 (FR-001): the audience button's own icons -- only lock, people or globe -- kept apart
// from the audience line's icons above, which stay as they are.
const AUDIENCE_BUTTON_ICON = {
  private: 'lock-closed',
  custom: 'people-outline',
  immediate_family: 'people-outline',
  family: 'people-outline',
  friends: 'people-outline',
  family_friends: 'globe-outline',
  public: 'globe',
};
// Shown when the audience cannot be determined: the button stays, claiming nothing.
const AUDIENCE_BUTTON_UNKNOWN_ICON = 'ellipsis-horizontal-circle-outline';
// 102 T020 follow-up (FR-014): the premium chip's neutral icon for an unknown audience -- cards on
// the New Journal draw no three-dot glyph.
const PREMIUM_AUDIENCE_UNKNOWN_ICON = 'help-circle-outline';

/**
 * 102 T020 follow-up: whether the phone shows times in 12-hour form, read from its own setting
 * (`hourCycle`, or `hour12` where only that is reported). 12-hour when it cannot be told.
 */
export function phoneUses12Hour() {
  try {
    const options = Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions();
    if (options.hourCycle === 'h23' || options.hourCycle === 'h24') return false;
    if (options.hourCycle === 'h11' || options.hourCycle === 'h12') return true;
    if (typeof options.hour12 === 'boolean') return options.hour12;
  } catch (e) {
    // No Intl, or an Intl that cannot say: fall through to the default.
  }
  return true;
}

const VISIBILITY_DISPLAY = {
  private: { icon: 'lock-closed', label: 'Only Me' },
  immediate_family: { icon: 'heart', label: 'Close family' },
  family: { icon: 'people', label: 'All family' },
  friends: { icon: 'person-add', label: 'Friends' },
  family_friends: { icon: 'globe-outline', label: 'Family & Friends' },
  // Shown only (071 FR-020): never offered, so `reshareSelected` below ignores it.
  public: PUBLIC_AUDIENCE,
};

/**
 * Main JournalEntryCard component - Threaded/Sequential Layout
 *
 * The body; `JournalEntryCard` (below) renders it, through `NewLookCard` when `newLook` is set so
 * the frame colours are read only by a card that draws with them.
 */
const JournalEntryCardBody = ({
  entry,
  user,
  currentUserId,  // To determine if this is user's own entry
  onGalleryPress,
  onPhotoPress,
  onVideoPress,
  // 067 T035: the pencil's one callback, replacing `onMenuPress` and the "Memory options"
  // Alert it used to drive -- (entry) => void, called directly on a tap with no menu in
  // between (FR-001, FR-018, research R10).
  onEdit,
  // 071 T007: the audience icon's callback, (entry) => void; no icon without it.
  onChangeAudience,
  // 070 T054: an optional extra small icon button beside the author's own actions,
  // { label, onPress, icon? }. Given only by a screen that wants it ("Take off this event" on an
  // event's memories page); without it the card is drawn exactly as before.
  extraAction,
  onReact,          // Callback when user reacts: (entryId, reactionKey) => void
  onAddResponse,     // Callback when user adds response: (entryId, text) => void
  onViewResponses,   // Callback to view all responses
  onReshare,         // The audience chosen again for a refused share: (entry, choice) => void -- a word or { visibility: 'custom', sharedWith }
  // Whether an edit of *this* memory has been made and never saved (FR-013). There is at most
  // one unsaved edit and the `edit` draft slot names the memory it belongs to, so the screen
  // rendering the list reads that slot once and tells each card; a card that asked the store
  // itself would cost one database read per memory in the day. False by default, so a screen
  // that knows nothing about drafts -- `PersonJournalScreen`, `FamilySummaryScreen` -- never
  // puts the line on a card.
  hasUnfinishedEdit = false,
  // The unfinished edit, asked for again: (entry) => void. The card reopens nothing itself, as
  // it re-shares nothing itself; it has neither a navigator nor the draft store.
  onContinueEdit,
  primaryColor: primaryColorProp,
  showSyncStatus = true,
  showEngagement = true,  // Show reactions/comments section
  // Whether the list this card is in reports it as on screen. **True by default**, and
  // deliberately: `PersonJournalScreen` and `FamilySummaryScreen` render this card and know
  // nothing about viewability, so a default of false would take the map off both of them
  // silently (round-2 M10, research R10 *Lazy rendering*).
  isVisible = true,
  // Where to bring a piece into view, when a pin is pressed: the piece's offset from the top
  // of this card. Only a list can scroll, so the card reports and `JournalScreen` scrolls
  // (FR-025, T052). A screen that cannot scroll passes nothing, and a press still highlights.
  onRequestScrollTo,
  // Whose memory this is on Home (028 FR-007): 'Me' | 'Family' | 'Friend', drawn as a small label
  // beside the author's name. Absent -> nothing is drawn, so every other screen is unchanged.
  relationLabel,
  // 086 T006 (research R1): the New Home's heart and comment, (entry, reactionKey) => void and
  // (entry, text) => Promise<comment>. They receive the WHOLE entry, never `entry.id`. Given,
  // they replace `onReact` / `onAddResponse` for this card; absent, those paths are as before.
  onHeart,
  onComment,
  // 086 final review (I1): (entry, commentId) => void, once a comment on this memory is deleted,
  // so the screen can lower the count it owns. Absent, the engagement row is given nothing.
  onCommentDeleted,
  // 086 T006: `{ likes, likedByMe }` for the engagement row ("N reactions"); absent, as before.
  likeSummary,
  // 086 T006 (FR-009): the words shown where the card shows the time since saving; absent, the
  // time since saving as before.
  timeText,
  // 086 T006 (FR-039): the New Home look. Styles only the card's inner parts from the frame's
  // panel colours; the surface, line, corners and shadow come from the frame's `Card` the list
  // wraps this card in, so the card draws none of its own. Absent, today's card exactly.
  newLook = false,
  // The frame colours, given by `NewLookCard` only (never by a screen).
  frame,
  // 102 T011 (FR-013, FR-014, FR-015, FR-019; research R2): the New Journal's premium card,
  // `{ colours, kindColours }` -- `colours` is `screenStyleColours(look)`. It gives the card
  // the memory-date header, the owner/other rules, a solid surface with no gradient and the
  // premium number markers. Given only by the New Journal; absent, today's card exactly.
  journalLook,
  style,
}) => {
  const styles = useStyles();
  const newStyles = useNewLookStyles();
  const { look: theme, palette } = useLook();
  const panel = newLook && frame ? frame.panel : null;
  // 102 T023: the 090 Journal frame `{ colors, border }` is retired (its last caller, the picker
  // preview, draws a `journalLook` card); `frame` is now only `NewLookCard`'s colour set.
  const premium = !newLook && journalLook && journalLook.colours ? journalLook : null;
  // 102 T011: the premium card's surface (design section 5): solid panel card, a thin line, 14
  // corners, 12 between cards (103 T006) and the minimal shadow the frame uses. No gradient.
  const premiumStyle = useMemo(() => (premium ? {
    backgroundColor: premium.colours.panel.card[0],
    borderWidth: 1,
    borderColor: premium.colours.panel.line,
    borderRadius: PREMIUM_RADIUS,
    marginBottom: PREMIUM_GAP,
    ...premium.colours.shadow,
  } : null), [premium]);
  const premiumMarkers = useMemo(
    () => (premium ? { kinds: premium.kindColours || null, ink: premium.colours.panel.card[0] } : null),
    [premium],
  );
  const primaryColor = primaryColorProp === undefined
    ? (panel ? panel.strong : palette.accent)
    : primaryColorProp;
  const primaryInk = inkFor(palette, primaryColor);
  // 073 T009 (FR-006, FR-012); T010 fix round 1 (C2): the account's look, reactive via
  // `useAccountLook()` -- a card render never waits on the network or AsyncStorage, and this
  // card updates itself once a fetch resolves after it has already drawn. `useMemo` so a
  // re-render that changes neither the look, the theme nor the palette reuses the same style
  // object, which keeps `TextBlock`'s own `memo` from re-rendering every text block in the card
  // for an unrelated prop change elsewhere on it.
  const accountLook = useAccountLook();
  // Changes when a journal font finishes loading, and never otherwise. Not read -- it is in the
  // dependency list so the style below is recomputed once `isFontAvailable`'s answer changes
  // (final review, I2).
  const fontsReady = useFontsReady();
  const journalTextStyle = useMemo(
    () => getJournalTextStyle(
      accountLook,
      theme,
      palette,
      panel
        // 086 T006 (FR-039): base text 12 (line height in today's 15/22 proportion), still scaled
        // by the account's text size and font, in the panel's text colour.
        ? {
          fontAvailable: isFontAvailable,
          baseFontSize: NEW_LOOK_TEXT_SIZE,
          baseLineHeight: (NEW_LOOK_TEXT_SIZE * 22) / 15,
          themeColour: panel.text,
          backgroundColour: panel.card[0],
        }
        : premium
          // 102 T011: today's sizes, with the text colour read against the premium card.
          ? {
            fontAvailable: isFontAvailable,
            themeColour: premium.colours.panel.text,
            backgroundColour: premium.colours.panel.card[0],
          }
          : { fontAvailable: isFontAvailable },
    ),
    [accountLook, theme, palette, fontsReady, panel, premium],
  );
  // Determine if this is the current user's entry — the same rule `JournalScreen` applies to
  // decide whether Edit is offered and whether it is allowed (`isOwnMemory`, above).
  const isOwnEntry = isOwnMemory(entry, currentUserId);
  // 067 T031: whether there is a connection, so `EngagementSection` can suppress fetching and
  // changing comments and show its offline note instead.
  const isOffline = useIsOffline();
  // Check if entry has any media (photos, videos) for gallery button
  const hasMedia = entry.contentBlocks?.some(b => 
    b.type === 'photos' || b.type === 'video'
  );

  // Find current user's reaction (if any)
  // Handle new format: { heart: [users], thanks: [users] }
  const userReaction = entry.reactions ? 
    Object.entries(entry.reactions).find(([key, users]) => 
      Array.isArray(users) && users.some(u => u.id === currentUserId)
    )?.[0] : null;

  // Handlers for engagement
  // The New Home's onHeart needs the whole entry; keep it in a ref so the Journal path's callback
  // identity stays [entry.id, onReact] and the memoised EngagementSection is not re-rendered.
  const entryRef = useRef(entry);
  entryRef.current = entry;
  const handleReact = useCallback((reactionKey) => {
    if (typeof onHeart === 'function') {
      onHeart(entryRef.current, reactionKey);
      return;
    }
    onReact?.(entry.id, reactionKey);
  }, [entry.id, onHeart, onReact]);

  // 102 T020 (FR-017, US4): the premium footer -- today's summary and buttons in the look's
  // colours, with the outlined Gallery icon only when the memory has photos or video. It opens
  // the same Gallery route the filled circle opens today.
  const openGallery = useCallback(() => onGalleryPress?.(entryRef.current), [onGalleryPress]);
  const premiumQuiet = premium ? (premium.colours.calendar?.quiet ?? premium.colours.panel.text) : null;
  // 103 T015 (FR-017): the share and edit status lines on a New card -- the New Journal's and
  // Home's -- read in the fixed New colours, 4.5:1 on the card; Classic keeps today's palette.
  const statusColours = premium ? premium.colours : (newLook && frame ? frame : null);
  const journalFooter = useMemo(() => (premium ? {
    text: premium.colours.panel.text,
    quiet: premiumQuiet,
    // 110 final review fix 3: the liked heart and the send button, in the fixed palette's strong.
    accent: premium.colours.panel.strong,
    ...(hasMedia ? { onOpenGallery: openGallery } : null),
  } : null), [premium, premiumQuiet, hasMedia, openGallery]);

  const handleAddResponse = useCallback((text) => {
    onAddResponse?.(entry.id, text);
  }, [entry.id, onAddResponse]);

  // 086 T006: the comment box hands its words to `onComment(entry, text)` and shows the saved
  // comment the promise resolves with. Undefined without `onComment`, so the Journal's box works
  // through `onAddResponse` as before.
  const submitComment = useMemo(
    () => (typeof onComment === 'function' ? (text) => onComment(entry, text) : undefined),
    [entry, onComment],
  );

  const handleCommentDeleted = useMemo(
    () => (typeof onCommentDeleted === 'function'
      ? (commentId) => onCommentDeleted(entryRef.current, commentId)
      : undefined),
    [onCommentDeleted],
  );

  const handleViewResponses = useCallback(() => {
    onViewResponses?.(entry.id);
  }, [entry.id, onViewResponses]);

  // What the server last said about this memory's audience, and nothing else: the card
  // neither asks the sync engine nor keeps its own copy (research R15).
  const shareState = entry.shareState || null;

  // The audience choice, offered again. Closed means the sheet is not in the tree at all,
  // so nothing of it can be reached while it is off screen.
  const [showAudienceSheet, setShowAudienceSheet] = useState(false);

  // 058 FR-010: the choice is a word or `{ visibility: 'custom', sharedWith }`, and either goes
  // up exactly as the sheet gave it -- a list is never narrowed to a word on the way.
  const handleReshareChoice = useCallback((choice) => {
    setShowAudienceSheet(false);
    // The card shares nothing itself: it reports the explicit choice upward and the screen
    // re-shares the memory (FR-011).
    onReshare?.(entry, choice);
  }, [entry, onReshare]);

  // What the sheet opens ticked on a retry: the word the memory was going to. A memory meant
  // for chosen people (or with no word at all) ticks nothing, so nobody is suggested that the
  // person did not just pick again (058 FR-010, FR-005).
  // 065: a memory waiting to be sent to Close family ticks Close family.
  const reshareSelected = entry.pendingAudienceKind === 'immediate_family'
    ? 'immediate_family'
    : entry.visibility !== 'public' && VISIBILITY_DISPLAY[entry.visibility] ? entry.visibility : null;

  // ---------------------------------------------------------------------------------------
  // The numbers on the pieces, and the map under them (FR-022 to FR-025)
  // ---------------------------------------------------------------------------------------

  /**
   * The badge each placed piece wears, by where it came from. `entry.serverUpdatedAt` is the
   * server's own record of the memory's last save, spelled the same way on both routes --
   * `DatabaseService._mapEntryRow` for the viewer's own memories and `SocialService.adaptEntry`
   * for anybody else's -- so the same memory is numbered identically on two phones (SC-007).
   *
   * `MemoryRouteMap` below is handed the same two inputs rather than these badges, because
   * `toNumberedPieces` is pure and cheap and giving the map the entry means a caller cannot
   * hand it groups that disagree with the badges (T048's second decision).
   */
  const { badges, mediaBadges, hasPlaces, withoutPlace, pieceCount } = useMemo(() => {
    const byPiece = new Map();
    // One array per media block, aligned with its `media`, built **here** rather than per
    // render: a fresh array each time made `PhotoBlock`'s and `VideoBlock`'s `memo` useless, so
    // lighting one piece re-rendered every grid in the card (round-1 item 7).
    //
    // `Array.isArray`, not `|| []`, for the same reason `memoryPieces.expand` uses it: a
    // historical row whose `media` is a single object would otherwise have no `.map` here
    // either, and there is no error boundary anywhere in `src` to catch it (round-1 item 4).
    const byBlock = new Map();
    (entry.contentBlocks || []).forEach((block, blockIndex) => {
      if (Array.isArray(block?.media)) {
        byBlock.set(blockIndex, new Array(block.media.length).fill(null));
      }
    });

    const { pieces, withoutPlaceCount } = toNumberedPieces(entry, entry.serverUpdatedAt);
    pieces.forEach((piece) => {
      // A piece with no place carries no number, and a memory with no places carries none at
      // all, so its card looks exactly as it does today (FR-023, SC-008).
      if (piece.number == null) return;
      const badge = { number: piece.number, kind: piece.kind };
      byPiece.set(pieceKey(piece.blockIndex, piece.mediaIndex), badge);
      const row = byBlock.get(piece.blockIndex);
      if (row && piece.mediaIndex != null) row[piece.mediaIndex] = badge;
    });

    return {
      badges: byPiece,
      mediaBadges: byBlock,
      hasPlaces: byPiece.size > 0 || wholeMemoryPlace(entry) !== null,
      // Whether the mounted map will also show its "k pieces without a place" line, which
      // makes the slot taller -- so the placeholder has to know too (FR-026, round-1 item 1).
      withoutPlace: byPiece.size > 0 && withoutPlaceCount > 0,
      // 103 T008: every piece, numbered or not -- the line is drawn for two or more (FR-007).
      pieceCount: pieces.length,
    };
  }, [entry]);

  /** The height the map's slot takes, mounted or not, so the card never changes height. */
  // 102 T019: the premium map has no heading, so its slot is shorter; on web the sibling ignores
  // `premium` (its heading stays) and its slot height ignores it too, so the two still agree.
  const slotHeight = memoryRouteMapSlotHeight({ withoutPlace, premium: !!premium });

  /**
   * 103 T006 (FR-012): on the New Journal card each row's spacing is the card's own -- 10 above
   * every row but the first, nothing below (the map keeps its own 12 above it). Keyed like the
   * badges. Null off this path, so every other card keeps today's margins.
   */
  const premiumRows = useMemo(() => {
    if (!premium) return null;
    const rows = pieceRows(entry.contentBlocks);
    const rowOf = new Map(rows.map((row, i) => [pieceKey(row.blockIndex, row.mediaIndex), i]));
    return { rows, rowOf };
  }, [premium, entry]);
  const spacingFor = (blockIndex, mediaIndex) => {
    if (!premiumRows) return undefined;
    return premiumRows.rowOf.get(pieceKey(blockIndex, mediaIndex)) === 0 ? PIECE_SPACING.first : PIECE_SPACING.next;
  };

  /**
   * Where each numbered piece sits: the piece list's offset in the card, and each piece's
   * offset in that list. Held in a ref rather than in state because nothing on screen depends
   * on it -- it is read once, when a pin is pressed -- and a measurement in state would
   * re-render every card in the Journal as the list laid itself out.
   *
   * `content` starts as null, meaning not measured yet. A pin pressed before the card has been
   * laid out reports no offset at all rather than a partial sum: scrolling the Journal to a
   * guessed position moves the memory away from the person who just pressed a pin on it.
   */
  const offsets = useRef({ content: null, pieces: new Map() });

  /**
   * 103 T008 (FR-007, FR-009, FR-010; research R3): the connecting line, on the New Journal card
   * only and only for two or more pieces. Where it runs is measured -- the pieces' box in the card,
   * each row's box in the pieces, the map slot, and the line's own box -- so it is in state (the
   * line is drawn from it); every other card never sets it.
   */
  // The line follows what is drawn: `pieceCount` also counts blocks of a type the card draws nothing
  // for, so a card needs at least one drawn row as well (two photos in one row are two pieces).
  const showLine = !!premium && pieceCount >= 2 && (premiumRows?.rows.length ?? 0) >= 1;
  const [lineLayout, setLineLayout] = useState(NO_LINE_LAYOUT);
  const measureLine = useCallback((part, y) => {
    setLineLayout((prev) => (prev[part] === y ? prev : { ...prev, [part]: y }));
  }, []);
  const rowLayoutHandlers = useMemo(() => (
    showLine && premiumRows
      ? premiumRows.rows.map((_, i) => (box) => setLineLayout((prev) => {
        const was = prev.rows[i];
        if (was && was.y === box.y && was.height === box.height && was.markY === box.markY) return prev;
        return { ...prev, rows: { ...prev.rows, [i]: box } };
      }))
      : null
  ), [showLine, premiumRows]);
  const rowLayoutFor = (blockIndex, mediaIndex) => (
    rowLayoutHandlers ? rowLayoutHandlers[premiumRows.rowOf.get(pieceKey(blockIndex, mediaIndex))] : undefined
  );
  const onLineLayout = useCallback((event) => measureLine('overlay', event.nativeEvent.layout.y), [measureLine]);
  const onMapSlotLayout = useCallback((event) => measureLine('map', event.nativeEvent.layout.y), [measureLine]);

  const onContentLayout = useCallback((event) => {
    offsets.current.content = event.nativeEvent.layout.y;
    if (showLine) measureLine('pieces', event.nativeEvent.layout.y);
  }, [showLine, measureLine]);

  const onPieceLayout = useCallback((number, y) => {
    offsets.current.pieces.set(number, y);
  }, []);

  /** The pieces a pressed pin is pointing at, for a second and a half (FR-025). */
  const [highlighted, setHighlighted] = useState(null);
  const highlightTimer = useRef(null);

  /**
   * Read through a ref so the press handler below never changes identity.
   *
   * `JournalScreen` builds this callback per row -- it has to, because only the row knows its
   * index -- so it is a new function on every render. A press handler that changed with it
   * would be a new prop on `MemoryRouteMap` every time this card re-rendered, which defeats
   * the `memo` around it and redraws every marker each time a piece lights up. The map is the
   * expensive thing in this card, and it is the reason the card mounts it lazily at all.
   */
  const scrollRequest = useRef(onRequestScrollTo);
  scrollRequest.current = onRequestScrollTo;

  // The timer outlives nothing: a card scrolled out of the Journal while a piece is lit would
  // otherwise set state on an unmounted component a second later.
  useEffect(
    () => () => {
      if (highlightTimer.current) clearTimeout(highlightTimer.current);
    },
    [],
  );

  /**
   * A pin was pressed. A merged marker hands up every number it holds, so all of them light up
   * and the first is the one brought into view (FR-025, round-2 M1).
   */
  const handlePinPress = useCallback((numbers) => {
    if (!numbers || numbers.length === 0) return;

    setHighlighted(new Set(numbers));
    // Restarted rather than extended, so the piece pressed second gets its own second and a
    // half and the piece pressed first goes out at once.
    if (highlightTimer.current) clearTimeout(highlightTimer.current);
    highlightTimer.current = setTimeout(() => {
      highlightTimer.current = null;
      setHighlighted(null);
    }, PIECE_HIGHLIGHT_MS);

    const { content, pieces } = offsets.current;
    const y = pieces.get(numbers[0]);
    if (content !== null && y !== undefined) scrollRequest.current?.(content + y);
  }, []);

  /**
   * Render a single content block based on its type
   */
  const renderContentBlock = (block, index) => {
    const isFirst = index === 0;
    const blockBadge = badges.get(pieceKey(index, null)) || null;
    const isLit = (badge) => !!badge && !!highlighted?.has(badge.number);

    switch (block.type) {
      case 'text':
        return (
          <TextBlock
            key={`text-${index}`}
            content={block.content}
            isFirst={isFirst}
            badge={blockBadge}
            highlighted={isLit(blockBadge)}
            onMeasure={onPieceLayout}
            addedLater={pieceIsAddedLater(block, entry)}
            textStyle={journalTextStyle}
            spacing={spacingFor(index, null)}
            linkColour={premium ? premium.colours.panel.strong : undefined}
            inlineBadge={!!premium}
            onRowLayout={rowLayoutFor(index, null)}
            followsDirection={!!premium}
          />
        );

      case 'photos':
        return (
          <PhotoBlock
            key={`photos-${index}`}
            photos={block.media}
            onPhotoPress={onPhotoPress}
            badges={mediaBadges.get(index)}
            highlighted={highlighted}
            onPieceLayout={onPieceLayout}
            spacing={spacingFor(index, null)}
            onRowLayout={rowLayoutFor(index, null)}
            testID={`memory-piece-block-${index}`}
            {...(newLook ? { newLook: true } : null)}
          />
        );

      case 'video':
        return (
          <VideoBlock
            key={`video-${index}`}
            videos={block.media}
            onVideoPress={onVideoPress}
            badges={mediaBadges.get(index)}
            highlighted={highlighted}
            onPieceLayout={onPieceLayout}
            spacing={spacingFor(index, null)}
            onRowLayout={rowLayoutFor(index, null)}
            testID={`memory-piece-block-${index}`}
            {...(newLook ? { newLook: true } : null)}
          />
        );

      case 'audio':
        // Handle both single audio and array of audio
        const audioItems = Array.isArray(block.media) ? block.media : [block.media];
        return audioItems.map((audio, audioIndex) => {
          const badge = badges.get(pieceKey(index, audioIndex)) || null;
          return (
            <AudioBlock
              key={`audio-${index}-${audioIndex}`}
              audio={audio}
              // The clip's levels sit on the block, beside the media rather than on it.
              waveform={block.waveform}
              primaryColor={primaryColor}
              badge={badge}
              highlighted={isLit(badge)}
              addedLater={pieceIsAddedLater(block, entry)}
              isOwn={isOwnEntry}
              // A voice clip's own view is its block, so it reports straight to the card.
              onMeasure={onPieceLayout}
              spacing={spacingFor(index, audioIndex)}
              inlineBadge={!!premium}
              onRowLayout={rowLayoutFor(index, audioIndex)}
              // Two clips in one memory are two players, so each needs its own testID.
              testID={`memory-voice-player-${index}-${audioIndex}`}
            />
          );
        });

      default:
        return null;
    }
  };

  // The audience line: a word's label, or "N people" for a memory saved for chosen people
  // (058 FR-009); null -- nothing shown -- when the list is unknown.
  const peopleLabel = peopleCountLabel(entry);
  const audience = peopleLabel
    ? { icon: 'people-outline', label: peopleLabel }
    : entry.pendingAudienceKind === 'immediate_family'
      ? VISIBILITY_DISPLAY.immediate_family
      : VISIBILITY_DISPLAY[entry.visibility];

  // Unknown audience (the line shows nothing) gets a neutral icon, never a guess.
  const audienceButtonIcon = !audience
    ? AUDIENCE_BUTTON_UNKNOWN_ICON
    : peopleLabel
      ? AUDIENCE_BUTTON_ICON.custom
      : AUDIENCE_BUTTON_ICON[entry.pendingAudienceKind === 'immediate_family' ? 'immediate_family' : entry.visibility]
        || AUDIENCE_BUTTON_UNKNOWN_ICON;

  // The author's own buttons beside the header (audience, extra action, pencil): one copy for
  // both looks, only the icon colour differs.
  const renderOwnActions = (iconColour) => (
    <>
      {/* The pencil, in place of the old "⋯" → "Memory options" menu (067 T035, FR-001,
          FR-018, research R10: "read-only copies get neither"). The card decides whether to
          draw anything here at all -- own and still writable, or nothing -- rather than
          drawing a control that silently no-ops for anyone else, which is what the menu did
          one layer up in `JournalScreen.handleMenuPress`.

          `typeof onEdit === 'function'` as well, matching `JournalEntryDetail`'s own
          `canEdit` (`isOwn && typeof onEdit === 'function'`): without it the pencil rendered
          whenever the first two held, even on a screen that never wired up `onEdit` at all --
          `HomeScreen`, `PersonJournalScreen`, `FamilySummaryScreen` all render this card over
          the reader's own memories but never passed a handler, so the pencil appeared and
          `onEdit?.(entry)` quietly did nothing on tap. */}
      {/* 071 T007 (FR-001): the audience icon, beside the pencil, on the same gate. It reuses
          the audience line's own icon (`audience.icon`) so the two always agree; the line's
          text is untouched (FR-006). */}
      {isOwnEntry && entry.readOnly !== true && typeof onChangeAudience === 'function' && (
        <TouchableOpacity
          testID={`memory-audience-${entry.localId || entry.id}`}
          style={styles.menuButton}
          accessibilityRole="button"
          accessibilityLabel="Change who can see this memory"
          onPress={() => onChangeAudience(entry)}
        >
          <Ionicons name={audienceButtonIcon} size={20} color={iconColour} />
        </TouchableOpacity>
      )}
      {isOwnEntry && entry.readOnly !== true && extraAction && typeof extraAction.onPress === 'function' && (
        <TouchableOpacity
          testID={`memory-extra-action-${entry.localId || entry.id}`}
          style={styles.menuButton}
          accessibilityRole="button"
          accessibilityLabel={extraAction.label}
          onPress={() => extraAction.onPress(entry)}
        >
          <Ionicons name={extraAction.icon || 'remove-circle-outline'} size={20} color={iconColour} />
        </TouchableOpacity>
      )}
      {isOwnEntry && entry.readOnly !== true && typeof onEdit === 'function' && (
        <TouchableOpacity
          testID={`memory-edit-${entry.localId || entry.id}`}
          style={styles.menuButton}
          onPress={() => onEdit?.(entry)}
          {...(newLook ? NEW_LOOK_EDIT_A11Y : null)}
        >
          <Ionicons name="create-outline" size={20} color={iconColour} />
        </TouchableOpacity>
      )}
    </>
  );

  const timeWords = timeText != null ? timeText : formatRelativeTime(entry.createdAt);

  // 102 T011 (FR-013): the premium header. The memory's own date first; then, for my own
  // memories, the audience chip and the pencil (no picture, no name, and a sync mark only when
  // something is wrong); for other people's, their picture, name and relationship line above it.
  const renderPremiumHeader = () => {
    const c = premium.colours;
    const quiet = c.calendar?.quiet ?? c.panel.text;
    const dateText = formatMemoryDate(entry, { hour12: phoneUses12Hour() });
    const warning = PREMIUM_WARNING_STATUSES.has(entry.syncStatus);
    const canChange = isOwnEntry && entry.readOnly !== true;
    const chipAudience = shareState
      ? { icon: 'eye-off-outline', label: NOT_SHARED_YET }
      : audience ? { icon: audienceButtonIcon, label: audience.label } : null;
    const chipIcon = chipAudience && chipAudience.icon !== AUDIENCE_BUTTON_UNKNOWN_ICON
      ? chipAudience.icon
      : PREMIUM_AUDIENCE_UNKNOWN_ICON;
    const dateRow = (
      <View style={premiumStyles.dateRow}>
        {isOwnEntry && <Ionicons name="calendar-outline" size={14} color={quiet} />}
        <Text
          testID="memory-date"
          style={[premiumStyles.dateText, isOwnEntry && premiumStyles.dateTextAfterIcon, { color: c.panel.text }]}
        >
          {dateText || timeWords}
        </Text>
        {showSyncStatus && warning && <SyncStatusBadge status={entry.syncStatus} />}
      </View>
    );
    if (!isOwnEntry) {
      return (
        <View style={premiumStyles.header}>
          <View style={premiumStyles.person}>
            <Avatar src={user?.avatarUrl} name={user?.name} style={styles.avatar} />
            <View style={styles.headerInfo}>
              <Text style={[premiumStyles.userName, { color: c.panel.text }]}>{user?.name || 'Unknown'}</Text>
              {!!relationLabel && (
                <Text style={[premiumStyles.relation, { color: quiet }]} testID="memory-relation-label">
                  {relationLabel}
                </Text>
              )}
            </View>
          </View>
          {dateRow}
        </View>
      );
    }
    return (
      <View style={[premiumStyles.header, premiumStyles.ownHeader]}>
        <View style={premiumStyles.dateCell}>{dateRow}</View>
        {canChange && typeof onChangeAudience === 'function' && (
          <TouchableOpacity
            testID={`memory-audience-${entry.localId || entry.id}`}
            style={[premiumStyles.chip, { borderColor: c.panel.line }]}
            accessibilityRole="button"
            accessibilityLabel="Change who can see this memory"
            hitSlop={PREMIUM_CHIP_SLOP}
            onPress={() => onChangeAudience(entry)}
          >
            <Ionicons name={chipIcon} size={13} color={quiet} />
            {!!chipAudience?.label && (
              <Text style={[premiumStyles.chipText, { color: c.panel.text }]} numberOfLines={1}>
                {chipAudience.label}
              </Text>
            )}
          </TouchableOpacity>
        )}
        {canChange && extraAction && typeof extraAction.onPress === 'function' && (
          <TouchableOpacity
            testID={`memory-extra-action-${entry.localId || entry.id}`}
            style={premiumStyles.iconButton}
            accessibilityRole="button"
            accessibilityLabel={extraAction.label}
            onPress={() => extraAction.onPress(entry)}
          >
            <Ionicons name={extraAction.icon || 'remove-circle-outline'} size={20} color={quiet} />
          </TouchableOpacity>
        )}
        {canChange && typeof onEdit === 'function' && (
          <TouchableOpacity
            testID={`memory-edit-${entry.localId || entry.id}`}
            style={premiumStyles.iconButton}
            accessibilityRole="button"
            accessibilityLabel="Edit memory"
            onPress={() => onEdit?.(entry)}
          >
            <Ionicons name="create-outline" size={20} color={quiet} />
          </TouchableOpacity>
        )}
      </View>
    );
  };

  // 086 T006: the header, today's or the New look's (FR-039).
  const header = premium ? renderPremiumHeader() : newLook ? (
    <View style={newStyles.header}>
      <Avatar
        src={user?.avatarUrl}
        name={user?.name}
        size={NEW_LOOK_PICTURE}
        style={[newStyles.avatar, { borderColor: panel?.line }]}
      />
      <View style={newStyles.headerInfo}>
        <View style={styles.nameRow}>
          <Text style={[newStyles.userName, { color: panel?.text }]}>{user?.name || 'Unknown'}</Text>
          {showSyncStatus && <SyncStatusBadge status={entry.syncStatus} />}
        </View>
        {/* FR-009: "Relation · time or date · audience", 11 at 75%. The audience follows
            today's rules: "Not shared yet" whoever's it is, otherwise own memories only. */}
        <View testID="memory-second-line" style={newStyles.secondLine}>
          {!!relationLabel && (
            <>
              <Text style={[newStyles.secondText, { color: panel?.text }]} testID="memory-relation-label">
                {relationLabel}
              </Text>
              <Text style={[newStyles.secondDot, { color: panel?.text }]}>·</Text>
            </>
          )}
          <Text style={[newStyles.secondText, { color: panel?.text }]}>{timeWords}</Text>
          {shareState ? (
            <View style={styles.headerVisibility}>
              <Text style={[newStyles.secondDot, { color: panel?.text }]}>·</Text>
              <Ionicons name="eye-off-outline" size={11} color={panel?.text} />
              <Text style={[newStyles.secondAudience, { color: panel?.text }]}>{NOT_SHARED_YET}</Text>
            </View>
          ) : (
            isOwnEntry && audience && (
              <View style={styles.headerVisibility}>
                <Text style={[newStyles.secondDot, { color: panel?.text }]}>·</Text>
                <Ionicons name={audience.icon} size={11} color={panel?.text} />
                <Text style={[newStyles.secondAudience, { color: panel?.text }]}>{audience.label}</Text>
              </View>
            )
          )}
        </View>
      </View>
      {renderOwnActions(panel?.text)}
    </View>
  ) : (
    <View style={styles.header}>
      <Avatar src={user?.avatarUrl} name={user?.name} style={styles.avatar} />
      <View style={styles.headerInfo}>
        <View style={styles.nameRow}>
          <Text style={styles.userName}>{user?.name || 'Unknown'}</Text>
          {!!relationLabel && (
            <Text style={styles.relationLabel} testID="memory-relation-label">
              {relationLabel}
            </Text>
          )}
          {showSyncStatus && <SyncStatusBadge status={entry.syncStatus} />}
        </View>
        <View style={styles.timestampRow}>
          <Text style={styles.timestamp}>{timeWords}</Text>
          {/* The audience, or -- when the server could not apply it -- "Not shared yet" in
              its place, so the card never looks shared (FR-011, SC-010). */}
          {shareState ? (
            <View style={styles.headerVisibility}>
              <Text style={styles.headerVisibilityDot}>·</Text>
              <Ionicons name="eye-off-outline" size={12} color={palette.textMuted} />
              <Text style={styles.headerVisibilityText}>{NOT_SHARED_YET}</Text>
            </View>
          ) : (
            // Visibility indicator - only show on own entries
            isOwnEntry && audience && (
              <View style={styles.headerVisibility}>
                <Text style={styles.headerVisibilityDot}>·</Text>
                <Ionicons name={audience.icon} size={12} color={palette.textMuted} />
                <Text style={styles.headerVisibilityText}>{audience.label}</Text>
              </View>
            )
          )}
        </View>
      </View>
      {renderOwnActions(palette.textMuted)}
    </View>
  );

  // 102 T011: the premium card's sections sit 12 in from its edge (design section 5).
  const inset = premium ? premiumStyles.inset : null;

  const card = (
    <View
      style={
        newLook ? style : premium ? [premiumStyle, style] : [styles.card, style]
      }
    >
      {/* Header */}
      {header}

      {/* The share line, under the header: the refusal is never silent, and it is shown here
          and nowhere else -- not on the sync badge (FR-011, research R15). The
          "Unfinished edit - continue" line (FR-013) sits beside this one, below.

          ⚠ `isOwnEntry`, because this line is an offer to choose who may see a memory, and
          that belongs to the person whose memory it is. No card can reach it today --
          `SocialService.adaptEntry` sets `visibility` and no `shareState`, so another person's
          memory carries none, and the two screens that render those cards pass no `onReshare`
          -- but T042 changes `adaptEntry`, and a share state arriving on somebody else's
          memory would otherwise put an audience sheet over it. The *label* above is the
          deliberate asymmetry and stays unguarded: whosever memory it is, it must not look
          shared (SC-010).

          The cost of the gate, named: a refused memory whose card is rendered without
          `currentUserId` shows no re-share line. It still shows "Not shared yet", so it never
          looks shared -- and a refusal cannot exist without an account that uploaded the
          memory, which is the same account the Journal renders with. */}
      {isOwnEntry && shareState === ShareState.REFUSED && (
        <TouchableOpacity
          style={newLook ? [styles.shareLine, newStyles.inset] : [styles.shareLine, inset]}
          onPress={() => setShowAudienceSheet(true)}
          accessibilityRole="button"
          accessibilityLabel={SHARE_LINES[ShareState.REFUSED]}
          activeOpacity={0.7}
        >
          <Ionicons name="eye-off-outline" size={14} color={statusColours ? statusColours.panel.warnText : palette.textAmber} />
          <Text style={[styles.shareLineText, styles.shareLineRefused, statusColours ? { color: statusColours.panel.warnText } : null]}>
            {SHARE_LINES[ShareState.REFUSED]}
          </Text>
        </TouchableOpacity>
      )}
      {/* Not a control: FR-011 gives the tap to the final refusal only. The phone is still
          going to send this one by itself, and offering the sheet here would invite a second
          audience for a memory whose first one has not been answered. */}
      {shareState === ShareState.WAITING && (
        <View style={newLook ? [styles.shareLine, newStyles.inset] : [styles.shareLine, inset]}>
          <Ionicons name="time-outline" size={14} color={statusColours ? statusColours.calendar.quiet : palette.textMuted} />
          <Text style={statusColours ? [styles.shareLineText, { color: statusColours.calendar.quiet }] : styles.shareLineText}>{SHARE_LINES[ShareState.WAITING]}</Text>
        </View>
      )}

      {/* The unfinished edit, offered back (FR-013, FR-021). Beside the share lines above and
          in the same slot, because both are the card saying something about this memory that
          is not part of the memory -- but a line of its own: a tap here continues an edit, and
          nothing about it is a choice of audience.

          Not gated on `isOwnEntry`, deliberately, and unlike the re-share above. The `edit`
          slot can only ever hold an edit of the reader's own memory -- it is made by the
          capture screen, which this card's own menu is the way into -- so the gate would guard
          nothing reachable. What it *would* do is hide the line whenever a card is rendered
          without `currentUserId`, and a hidden line here is an unsaved edit the person cannot
          find: the loss FR-013 exists to prevent, caused by the guard against it. The line
          carries nothing of the memory's content either way. */}
      {hasUnfinishedEdit && (
        <TouchableOpacity
          style={newLook ? [styles.shareLine, newStyles.inset] : [styles.shareLine, inset]}
          onPress={() => onContinueEdit?.(entry)}
          accessibilityRole="button"
          accessibilityLabel={UNFINISHED_EDIT_LINE}
          activeOpacity={0.7}
        >
          <Ionicons name="create-outline" size={14} color={statusColours ? statusColours.panel.strong : primaryInk} />
          <Text style={[styles.shareLineText, { color: statusColours ? statusColours.panel.strong : primaryInk }]}>
            {UNFINISHED_EDIT_LINE}
          </Text>
        </TouchableOpacity>
      )}

      {/* The same sheet that saved the memory (T027/T028), not a second audience picker. */}
      {showAudienceSheet && (
        <SaveAudienceSheet
          visible
          onChoose={handleReshareChoice}
          preSelected={reshareSelected}
          // Left without choosing: nothing is shared, and the card goes on saying so.
          onDismiss={() => setShowAudienceSheet(false)}
        />
      )}

      {/* Content Blocks - Rendered in sequence (threaded) */}
      <View
        testID="memory-pieces"
        style={newLook
          ? newStyles.inset
          // 103 T006: with no map under them, the New Journal's pieces keep 12 below the last one.
          : [styles.contentContainer, inset, premium && !hasPlaces ? premiumStyles.piecesEnd : null]}
        onLayout={onContentLayout}
      >
        {entry.contentBlocks?.map((block, index) => renderContentBlock(block, index))}
      </View>

      {/* "Where this happened", under the pieces and above the reactions (FR-022).

          Nothing is rendered when no piece has a place -- not the map, and not the placeholder
          either: an old text memory would otherwise reserve the map's height under every one
          of them (SC-008).

          **Mounted only while the card is on screen** (research R10 *Lazy rendering*). A map
          costs a native view per card, and the Journal is a list of them, so an off-screen
          card holds the height open with a plain view instead. That is a performance
          requirement rather than an optimisation: the height is `MemoryRouteMap`'s own export,
          so the two cannot drift and a card does not jump as it scrolls into view. */}
      {hasPlaces && (
        <View
          style={newLook ? newStyles.inset : [styles.mapSlot, inset]}
          {...(premium ? { testID: 'memory-map-slot' } : null)}
          onLayout={showLine ? onMapSlotLayout : undefined}
        >
          {isVisible ? (
            <MemoryRouteMap
              entry={entry}
              serverUpdatedAt={entry.serverUpdatedAt}
              onPinPress={handlePinPress}
              // 102 T019 (FR-016): the New Journal's map -- premium pins in the markers' kind
              // colours, no heading, the dark map style in Dark. Absent off this path.
              {...(premium
                ? { premium: true, kindColours: premium.kindColours, dark: theme === 'dark' }
                : null)}
              // 103 T013 (FR-015): on New screens (Journal and Home) the zoom buttons sit top-left.
              {...(premium || newLook ? { zoomSide: 'left' } : null)}
            />
          ) : (
            <View
              testID="memory-route-map-placeholder"
              style={[styles.mapPlaceholder, { height: slotHeight }]}
            />
          )}
        </View>
      )}

      {/* 103 T008: the connecting line, in the card's left padding, over nothing. */}
      {showLine && (
        <MemoryLine
          rows={premiumRows.rows}
          badges={badges}
          layout={lineLayout}
          hasMap={hasPlaces}
          colours={premium.colours}
          kindColours={premium.kindColours}
          onLayout={onLineLayout}
        />
      )}

      {/* Engagement Section - Reactions & Responses */}
      {showEngagement && (
        <View style={newLook ? newStyles.inset : [styles.engagementContainer, inset]}>
          <EngagementSection
            reactions={entry.reactions}
            responses={entry.responses}
            userReaction={userReaction}
            commentsCount={entry.responsesCount || entry.responses?.length || 0}
            onReact={handleReact}
            onAddResponse={handleAddResponse}
            onViewAllResponses={handleViewResponses}
            currentUserId={currentUserId}
            primaryColor={primaryColor}
            readOnly={entry.readOnly === true}
            // 067 T031 (FR-013/FR-014/FR-007, US4): fetch the authoritative comment list for a
            // synced entry, know whether the viewer owns this memory (for the trash-on-others'-
            // comments rule), and know whether there is a connection at all.
            //
            // `entry.serverId`, not `entry.id`: no production entry shape carries a bare `.id`
            // -- `DatabaseService._mapEntryRow`/`JournalRepository._mapEntryRow` produce
            // `localId`/`serverId`, and `SocialService.adaptEntry` produces both from whatever
            // the caller passed in, also never a plain `.id`. `entry.id` stayed as a fallback
            // only for a test fixture built with one and no `serverId` at all; on every real
            // screen `entry.id` is undefined, so without the fallback this never resolved to
            // the id the server recognizes and the whole comment-fetch path above never ran.
            entryId={entry.serverId || entry.id}
            isOwnMemory={isOwnEntry}
            isOffline={isOffline}
            // 086 T006: given only when the screen gives them, so the Journal's row is unchanged.
            {...(likeSummary !== undefined ? { likeSummary } : null)}
            {...(submitComment ? { onSubmitComment: submitComment } : null)}
            {...(handleCommentDeleted ? { onCommentDeleted: handleCommentDeleted } : null)}
            {...(panel ? { panelColours: panel } : null)}
            {...(journalFooter ? { journalFooter } : null)}
          />
        </View>
      )}

      {/* 102 T020: on the premium card the Gallery is an outlined icon in the engagement row; a
          card drawn without that row still offers it, on its own, at the bottom right. */}
      {premium && !showEngagement && hasMedia && (
        <View style={[styles.footer, inset]}>
          <View style={styles.statsRow} />
          <TouchableOpacity
            testID="memory-open-gallery"
            style={premiumStyles.iconButton}
            onPress={openGallery}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={OPEN_GALLERY_LABEL}
          >
            <Ionicons name="images-outline" size={20} color={premiumQuiet} />
          </TouchableOpacity>
        </View>
      )}

      {/* Footer with Gallery Button (not on the premium card, 102 T020) */}
      {hasMedia && !premium && (
        <View style={newLook ? [styles.footer, newStyles.footer] : [styles.footer, inset]}>
          <View style={styles.statsRow} />
          
          {/* Gallery Button - Bottom Right */}
          <TouchableOpacity 
            style={[styles.galleryButton, { backgroundColor: primaryColor }]}
            onPress={() => onGalleryPress?.(entry)}
            activeOpacity={0.8}
            {...(newLook ? NEW_LOOK_GALLERY_A11Y : null)}
          >
            <Ionicons name="images-outline" size={18} color={palette.onMedia} />
          </TouchableOpacity>
        </View>
      )}
    </View>
  );

  return premiumMarkers ? (
    <PremiumMarkersContext.Provider value={premiumMarkers}>{card}</PremiumMarkersContext.Provider>
  ) : card;
};

/**
 * 103 T008 (FR-007, FR-009; research R3): the New Journal card's connecting line, drawn in the
 * card's 12 left padding so no content moves or narrows. Positions are measured (`layout`), in the
 * card, and made relative to the line's own box; a mark not measured yet is not shown.
 *
 * - A hollow mark per photo/video row, its top level with the row's top, and one at the map.
 * - A dot in the content colour level with each note's / voice clip's number; a note or clip with
 *   no number has nothing to sit level with, so it gets a hollow mark where its number would be.
 * - The line runs from the first row's mark to the map's mark, or to the last row's bottom.
 */
const MemoryLine = ({ rows, badges, layout, hasMap, colours, kindColours, onLayout }) => {
  const { overlay, pieces, map } = layout;
  if (!rows || rows.length === 0) return null; // nothing drawn to connect (never crash on it)
  const ready = overlay != null && pieces != null;
  const inLine = (y) => y - overlay;
  const marks = rows.map((row, i) => {
    const box = layout.rows[i];
    const numbered = row.kind === 'text' || row.kind === 'audio';
    return {
      i,
      badge: numbered ? badges.get(pieceKey(row.blockIndex, row.mediaIndex)) || null : null,
      box,
      centre: ready && box ? inLine(pieces + box.y + box.markY) : null,
    };
  });
  const mapCentre = hasMap && overlay != null && map != null
    ? inLine(map + MEMORY_ROUTE_MAP_GAP + LINE_MAP_MARK_TOP)
    : null;
  const last = marks[marks.length - 1];
  const start = marks[0].centre;
  const end = hasMap ? mapCentre : (ready && last.box ? inLine(pieces + last.box.y + last.box.height) : null);
  const hollow = { borderColor: colours.panel.connector, backgroundColor: colours.panel.card[0] };
  const at = (centre, size) => (centre == null ? LINE.hidden : { top: centre - size / 2 });

  return (
    <View testID="memory-line" pointerEvents="none" style={LINE.overlay} onLayout={onLayout}>
      {start != null && end != null && end > start && (
        <View
          testID="memory-line-stroke"
          style={[LINE.stroke, { top: start, height: end - start, backgroundColor: colours.panel.connector }]}
        />
      )}
      {marks.map(({ i, badge, centre }) => (badge ? (
        <View
          key={`dot-${i}`}
          testID={`memory-line-dot-${badge.number}`}
          style={[LINE.dot, { backgroundColor: kindColours?.[badge.kind] || colours.panel.connector }, at(centre, LINE_DOT)]}
        />
      ) : (
        <View key={`node-${i}`} testID={`memory-line-node-${i}`} style={[LINE.node, hollow, at(centre, LINE_NODE)]} />
      )))}
      {hasMap && (
        <View testID="memory-line-node-map" style={[LINE.node, hollow, at(mapCentre, LINE_NODE)]} />
      )}
    </View>
  );
};

/** 103 T008: the middle of a text's first line, from its style (today's 22 line by default). */
function firstLineMiddle(style) {
  const s = StyleSheet.flatten(style) || {};
  const lineHeight = s.lineHeight ?? ((s.fontSize ?? 15) * 22) / 15;
  return lineHeight / 2;
}

/** 103 T008: a media block's layout handler, also reporting its row (mark at the row's top). */
function rowLayoutWith(onBlockLayout, onRowLayout) {
  if (!onRowLayout) return onBlockLayout;
  return (event) => {
    onBlockLayout(event);
    const { y, height } = event.nativeEvent.layout;
    onRowLayout({ y, height, markY: LINE_NODE / 2 });
  };
}

/** 086 T006: a New-look card, with the frame's colours read here and nowhere else. */
const NewLookCard = (props) => {
  const frame = useFrameColours();
  return <JournalEntryCardBody {...props} frame={frame} />;
};

export const JournalEntryCard = memo((props) => (
  props.newLook ? <NewLookCard {...props} /> : <JournalEntryCardBody {...props} />
));

const PHOTO_HEIGHT = 200;
const GRID_GAP = 4;

// 086 T006 (FR-039, discovery "Exact look": Memory card): the New look's sizes.
const NEW_LOOK_PICTURE = 26;
const NEW_LOOK_TEXT_SIZE = 12;
const NEW_LOOK_PHOTO_HEIGHT = 110;
// 086 final review (FR-044): the New look's 36px pencil and gallery button get a name and reach
// 44 with 4 on each side. Today's card is drawn without them.
const NEW_LOOK_SLOP = { top: 4, bottom: 4, left: 4, right: 4 };
const NEW_LOOK_EDIT_A11Y = { accessibilityRole: 'button', accessibilityLabel: 'Edit memory', hitSlop: NEW_LOOK_SLOP };
const NEW_LOOK_GALLERY_A11Y = { accessibilityRole: 'button', accessibilityLabel: 'Photos and videos', hitSlop: NEW_LOOK_SLOP };
const NEW_LOOK_RADIUS = 8;
// 102 T020: the premium card's Gallery icon, the same words as EngagementSection's (which test
// files mock, so the constant is not imported from it).
const OPEN_GALLERY_LABEL = 'Open gallery';

// 102 T011 (design section 5): the premium Journal card's sizes.
const PREMIUM_RADIUS = 14;
// 103 T006 (FR-012): 12 between New Journal cards (102 had 10).
const PREMIUM_GAP = 12;
const PREMIUM_PADDING = 12;
// 103 T006 (FR-012, data-model "Card measures"): between two rows of a New Journal card (the last
// photo row to the note text, and every other pair). Under the last with no map: PREMIUM_PADDING.
const PIECE_GAP = 10;
// 103 T007 (FR-008, data-model "Card measures"; research R4): the New Journal card's numbers.
const BADGE_SIZE = 22;
const INLINE_BADGE = StyleSheet.create({
  round: { width: BADGE_SIZE, minWidth: BADGE_SIZE, height: BADGE_SIZE, borderRadius: BADGE_SIZE / 2, paddingHorizontal: 0 },
  // Inside its holder, not laid over a picture.
  inPlace: { position: 'relative', top: 0, left: 0 },
  // A view nested in text sits with its bottom on the baseline: nudged to sit centred on the
  // note's first line (about 5 on iOS and Android); the web centres it itself.
  inText: Platform.select({
    web: { verticalAlign: 'middle', marginTop: -3 },
    default: { transform: [{ translateY: 5 }] },
  }),
  // Voice badge -> microphone gap.
  inRow: { marginRight: 8 },
});
const INLINE_BADGE_SPACE = '\u00A0\u00A0';
// 103 T008 (FR-007, FR-009; data-model "Card measures"; research R3): the connecting line, in the
// card's 12 left padding, x measured from the card's inner edge: the line 5.25-6.75, hollow marks
// 2.5-9.5, dots 2-10. Content stays at 12.
const LINE_CENTRE = 6;
const LINE_WIDTH = 1.5;
const LINE_NODE = 7;
const LINE_DOT = 8;
// The map's mark sits 10 below the map's top.
const LINE_MAP_MARK_TOP = 10;
const NO_LINE_LAYOUT = Object.freeze({ overlay: null, pieces: null, map: null, rows: Object.freeze({}) });
const LINE = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, bottom: 0, left: 0, width: PREMIUM_PADDING },
  stroke: { position: 'absolute', left: LINE_CENTRE - LINE_WIDTH / 2, width: LINE_WIDTH },
  node: {
    position: 'absolute',
    left: LINE_CENTRE - LINE_NODE / 2,
    width: LINE_NODE,
    height: LINE_NODE,
    borderRadius: LINE_NODE / 2,
    borderWidth: LINE_WIDTH,
  },
  dot: {
    position: 'absolute',
    left: LINE_CENTRE - LINE_DOT / 2,
    width: LINE_DOT,
    height: LINE_DOT,
    borderRadius: LINE_DOT / 2,
  },
  hidden: { display: 'none' },
});
// 103 T009 (FR-011): a right-to-left note on the New Journal card.
const RTL_NOTE = StyleSheet.create({
  text: { writingDirection: 'rtl', textAlign: 'right' },
  readMore: { alignSelf: 'flex-end' },
});
const PIECE_SPACING = StyleSheet.create({
  first: { marginTop: 0, marginBottom: 0 },
  next: { marginTop: PIECE_GAP, marginBottom: 0 },
});
// The sync marks that say something is wrong (waiting, conflict, phone-only); safely sent -- or on
// its way -- shows none (FR-013).
// 'failed' (not sent) kept a mark before 102 and keeps one (review fix).
const PREMIUM_WARNING_STATUSES = new Set(['pending', 'conflict', 'local_only', 'failed']);
// The chip is 30 tall; 7 above and below make 44 (FR-021).
const PREMIUM_CHIP_HEIGHT = 30;
const PREMIUM_CHIP_SLOP = { top: 7, bottom: 7, left: 4, right: 4 };

/** 102 T011: the premium card's inner layout (colours are the look's, inline). */
const premiumStyles = StyleSheet.create({
  header: {
    paddingHorizontal: PREMIUM_PADDING,
    paddingTop: PREMIUM_PADDING,
    // 103 T006 (FR-012): 6 under the header (102 had 8).
    paddingBottom: 6,
  },
  ownHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  userName: {
    fontSize: 15,
    fontWeight: '600',
  },
  relation: {
    fontSize: 12,
    marginTop: 1,
  },
  dateCell: {
    flex: 1,
    marginRight: 6,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  dateText: {
    fontSize: 13,
    fontWeight: '600',
  },
  dateTextAfterIcon: {
    marginLeft: 6,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: PREMIUM_CHIP_HEIGHT,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderRadius: PREMIUM_CHIP_HEIGHT / 2,
    flexShrink: 1,
  },
  chipText: {
    fontSize: 12,
    flexShrink: 1,
  },
  iconButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inset: {
    paddingHorizontal: PREMIUM_PADDING,
  },
  piecesEnd: {
    paddingBottom: PREMIUM_PADDING,
  },
});
const NEW_LOOK_PADDING = 10;

/**
 * The New look's inner parts only (no colours: those are the frame's, inline). No surface,
 * border, corners or shadow: the frame's `Card` around this card draws them.
 */
const useNewLookStyles = makeStyles(() => ({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: NEW_LOOK_PADDING,
    paddingTop: NEW_LOOK_PADDING,
    paddingBottom: 8,
  },
  avatar: {
    borderWidth: 1.5,
  },
  headerInfo: {
    flex: 1,
    marginLeft: 9,
  },
  userName: {
    fontSize: 13,
    fontWeight: '600',
  },
  secondLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginTop: 1,
    opacity: 0.75,
  },
  secondText: {
    fontSize: 11,
  },
  secondDot: {
    fontSize: 11,
    marginHorizontal: 4,
  },
  secondAudience: {
    fontSize: 11,
    marginLeft: 3,
  },
  inset: {
    paddingHorizontal: NEW_LOOK_PADDING,
  },
  footer: {
    paddingHorizontal: NEW_LOOK_PADDING,
    paddingBottom: NEW_LOOK_PADDING,
  },
}));

const useStyles = makeStyles((p) => ({
  card: {
    backgroundColor: p.surface,
    marginHorizontal: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: p.lineGrey,
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: CARD_PADDING,
    paddingBottom: 12,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: p.fillOnPanel,
  },
  headerInfo: {
    flex: 1,
    marginLeft: 12,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  relationLabel: {
    marginLeft: 8,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 8,
    overflow: 'hidden',
    fontSize: 11,
    fontWeight: '600',
    color: p.textMuted,
    backgroundColor: p.background,
  },
  userName: {
    fontSize: 15,
    fontWeight: '600',
    color: p.textStrong,
  },
  timestamp: {
    fontSize: 12,
    color: p.textMuted,
  },
  timestampRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  headerVisibility: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerVisibilityDot: {
    color: p.textMuted,
    marginHorizontal: 4,
    fontSize: 12,
  },
  headerVisibilityText: {
    fontSize: 12,
    color: p.textMuted,
    marginLeft: 3,
  },
  menuButton: {
    padding: 8,
  },

  // Sync badge
  syncBadge: {
    marginLeft: 6,
  },

  // The lines under the header: the share lines (FR-011) and the unfinished edit (FR-013),
  // one row apiece. The unfinished-edit line takes its colour from `primaryColor`, so it
  // reads as the control it is rather than as another piece of bad news about sharing.
  shareLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: CARD_PADDING,
    paddingBottom: 10,
  },
  shareLineText: {
    fontSize: 13,
    color: p.textMuted,
  },
  shareLineRefused: {
    color: p.textAmber,
    fontWeight: '500',
  },

  // Content container
  contentContainer: {
    paddingHorizontal: CARD_PADDING,
  },

  // Engagement section
  engagementContainer: {
    paddingHorizontal: CARD_PADDING,
  },

  // The map slot, and the number badges on the pieces (FR-022 to FR-025)
  mapSlot: {
    paddingHorizontal: CARD_PADDING,
  },
  // The height `MemoryRouteMap` reserves for the map itself, held open while the card is off
  // screen. Its `marginTop` is the map container's, so the pieces above sit where they will.
  mapPlaceholder: {
    marginTop: MEMORY_ROUTE_MAP_GAP,
    borderRadius: 12,
    backgroundColor: p.primaryTint,
  },
  pieceBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 5,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: p.surfaceEdge,
  },
  // A note's and a voice clip's badge, above the piece rather than over it.
  pieceBadgeInline: {
    position: 'relative',
    top: 0,
    left: 0,
    alignSelf: 'flex-start',
    marginBottom: 6,
  },
  pieceBadgeText: {
    color: p.onPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  // Laid over the piece, so lighting one reflows nothing under the reader's thumb.
  pieceHighlight: {
    ...StyleSheet.absoluteFill,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: p.primary,
    backgroundColor: p.primaryWashFaint,
  },

  // Text blocks
  textBlock: {
    marginBottom: 12,
  },
  textBlockSpacing: {
    marginTop: 8,
  },
  textContent: {
    fontSize: 15,
    lineHeight: 22,
    color: p.textLabel,
  },
  readMore: {
    fontSize: 14,
    fontWeight: '500',
    marginTop: 4,
    color: p.accentText,
  },

  // Media blocks
  mediaBlock: {
    marginBottom: 12,
  },

  // Photo styles
  // Holds the touchable and, for the owner of a failed photo, Try again beside it.
  photoSlot: { flex: 1 },
  photo: {
    width: '100%',
    borderRadius: 12,
    backgroundColor: p.fillOnPanel,
  },
  photoRow: {
    flexDirection: 'row',
  },
  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GRID_GAP,
  },
  gridPhotoContainer: {
    width: (CONTENT_WIDTH - 32 - GRID_GAP) / 2,
    height: (PHOTO_HEIGHT - GRID_GAP) / 2,
  },
  gridPhoto: {
    width: '100%',
    height: '100%',
    borderRadius: 12,
    backgroundColor: p.fillOnPanel,
  },
  moreOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: p.overlay,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  failedTileText: {
    color: p.textMidDark,
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: 8,
  },
  // 086 T006: the New look's 8px corners on a video tile and on the "+N" cover.
  newLookCorners: {
    borderRadius: NEW_LOOK_RADIUS,
  },
  moreText: {
    color: p.onPrimary,
    fontSize: 20,
    fontWeight: '600',
  },

  // Video styles
  videoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GRID_GAP,
  },
  videoContainer: {
    borderRadius: 12,
    overflow: 'hidden',
  },

  // Audio styles
  audioBlock: {
    marginBottom: 12,
  },
  audioWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: p.backgroundBlue,
    borderRadius: 24,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  audioIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: p.accent,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  audioPlayer: {
    flex: 1,
  },

  // Footer
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: CARD_PADDING,
    paddingBottom: CARD_PADDING,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  visibilityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  visibilityText: {
    fontSize: 12,
    color: p.textMuted,
    marginLeft: 4,
  },
  
  // Gallery button - bottom right
  galleryButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    ...Platform.select({
      ios: {
        shadowColor: p.shadow,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.2,
        shadowRadius: 3,
      },
      android: {
        elevation: 4,
      },
      web: {
        boxShadow: '0 2px 6px rgba(0,0,0,0.2)',
      },
    }),
  },
}));

export default JournalEntryCard;
