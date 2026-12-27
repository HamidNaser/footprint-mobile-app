/**
 * 094 T003: the palette the New Timeline is drawn with (data-model.md "New palette", FR-019,
 * FR-022, FR-026, SC-004).
 *
 *   newTimelinePalette(look, c) -> { ...palettes[look], <Timeline roles from te + page> }
 *
 * - `look` is 'white' | 'dark' (anything else reads White, as `screenStyleColours` does); `c` the
 *   cover colour. The colours come from 084's `screenStyleColours(look, c)`: its `te` set and `page`.
 * - Applied only inside the New Timeline, with `PaletteOverride` (LookProvider.js). The result is
 *   frozen and memoised per (look, c), so it is one stable object and `makeStyles` builds styles
 *   for it once.
 * - The roles replaced are every role read by the Timeline's files (src/components/timeline,
 *   TimelineScreen) and what they render one import away (calendar sheet, jump sheet, shared photo
 *   and video tiles, audio player); `__tests__/newTimelinePalette.test.js` fails if a role they read
 *   is neither replaced nor listed in NEW_TIMELINE_UNCHANGED.
 * - Unchanged on purpose (FR-019): danger, star, the media, map-pin, scrim and overlay roles,
 *   `accent`, `transparent`, `videoFallback` (the website's video stand-in).
 * - Links, map areas and today's mark use the chosen edge only where it reaches 3:1 on both stops
 *   of the card's gradient; otherwise the Timeline text colour.
 */
import { palettes, roles } from './palettes';
import { screenStyleColours } from './screenStyleColours';
import { contrastRatio, lightenForContrast, relativeLuminance } from './journalLook';

// Reduced opacity (about 50%), as the alpha byte of an #rrggbbaa colour.
const HALF = '80';
const faded = (hex) => `${hex}${HALF}`;

/** Roles a Timeline file reads that keep today's value in New, on purpose. */
export const NEW_TIMELINE_UNCHANGED = Object.freeze([
  'danger', 'timelineDanger', 'timelineStar', 'timelineMedia', 'timelineScrim', 'mediaBackdrop',
  'onMedia', 'onMediaControl', 'onMediaMuted', 'onMediaFaint', 'overlay', 'overlayFaint',
  'overlaySoft', 'scrim', 'scrimStrong', 'accent', 'transparent', 'pinUnknown',
  // 094 T019: the grey box VideoThumbnail.web.js draws where a video has no picture -- media.
  'videoFallback',
]);

const FILL_ON_PANEL = roles.filter((r) => /^fill[A-Za-z]*OnPanel$/.test(r));

function build(look) {
  return (c) => {
    const { te, page } = screenStyleColours(look, c);
    const card = te.card[0];
    const edge = te.card.every((stop) => contrastRatio(te.chosenEdge, stop) >= 3) ? te.chosenEdge : te.text;
    // 094 T019: the calendar draws `calendarPicked` both as the picked tile (white numbers on it)
    // and as ink on the paper (the month arrows, "The whole of ..."). The filled pill reads on
    // White's light card; on Dark it is as dark as the card (1.3:1), so there it is lightened in
    // its own hue just until it reaches 3:1 on both stops of the card -- as Classic Dark lightens
    // its own picked blue (#4a7fe0) -- which still leaves the white numbers above 3:1 on it.
    const lighterStop = te.card.reduce((a, b) => (relativeLuminance(b) > relativeLuminance(a) ? b : a));
    const picked = te.card.every((stop) => contrastRatio(te.filledPill, stop) >= 3)
      ? te.filledPill
      : lightenForContrast(te.filledPill, lighterStop, 3);

    const overrides = {
      timelinePage: page,
      timelinePanel: card,
      timelineSheet: card,
      timelineGateway: card,
      timelineMemoryPanel: card,
      timelineSurface: te.emptySlot,
      timelineMediaPanel: te.emptySlot,
      timelineMapPanel: te.emptySlot,
      timelineLine: te.border,
      timelineCaptionLine: te.border,
      timelineHandle: te.border,
      timelineText: te.text,
      timelineTextBright: te.text,
      timelineCaption: te.text,
      timelineHeading: te.text,
      timelineMuted: te.quiet,
      timelineDisabled: faded(te.quiet),
      primary: te.filledPill,
      onPrimary: te.onFilledPill,
      primaryText: edge,
      timelineLink: edge,
      timelineArea: edge,
      timelinePrimaryWash: te.pill,
      timelinePrimaryWashSoft: te.emptySlot,
      timelineMutedWash: te.emptySlot,
      primaryTint: te.emptySlot,
      // Calendar sheet: paper card, tiles the empty slot, rule the border, ink text / quiet,
      // picked the filled pill (lightened where it does not read on the card), today the chosen edge
      // (where readable).
      calendarPaper: card,
      calendarPage: card,
      calendarPaperShade: te.card[1],
      calendarTile: te.emptySlot,
      calendarTileEmpty: faded(te.emptySlot),
      calendarRule: te.border,
      calendarGrab: te.border,
      calendarCoilLine: te.border,
      calendarCoil: te.quiet,
      calendarInk: te.text,
      calendarInkSoft: te.quiet,
      calendarFaded: faded(te.quiet),
      calendarPicked: picked,
      calendarPickedSoft: te.pill,
      calendarToday: edge,
      // Shared photo / video tiles and the audio player.
      textFaint: te.quiet,
      textSecondary: te.quiet,
      textMuted: te.quiet,
      textLabel: te.text,
      iconFaint: te.quiet,
    };
    for (const role of FILL_ON_PANEL) overrides[role] = te.emptySlot;

    return Object.freeze({ ...palettes[look], ...overrides });
  };
}

const cache = new Map();

export function newTimelinePalette(look, c) {
  const key = look === 'dark' ? 'dark' : 'white';
  const id = `${key}|${c}`;
  let palette = cache.get(id);
  if (!palette) {
    palette = build(key)(c);
    cache.set(id, palette);
  }
  return palette;
}

/**
 * 094 T013 (brief "Picture badges"): the count and year badges on New Timeline cells -- white at
 * 87% with #222 text, one value for both looks (the brief gives no Dark value). A separate export,
 * not a palette role: `timelineScrim` / `onMedia` stay media roles for photo overlays (FR-019).
 */
export const NEW_TIMELINE_BADGE = Object.freeze({ fill: '#ffffffde', text: '#222222' });

// 094-Q1 (FR-024, owner chose B 2026-12-27): a face with no picture is white initials on the
// brief's brown gradient (top to bottom), the same in White and Dark.
export const NEW_TIMELINE_FACE_INITIALS = Object.freeze({
  gradient: Object.freeze(['#cbb7a6', '#6d5848']),
  // The gradient's middle, where the initials sit: the circle's own fill under the gradient, so
  // a contrast check (and any frame the SVG has not drawn yet) sees what the text is really on.
  middle: '#9c8877',
  text: '#ffffff',
});

export default newTimelinePalette;
