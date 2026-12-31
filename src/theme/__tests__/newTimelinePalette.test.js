/**
 * 094 T003: `newTimelinePalette(look, c)`, the palette the New Timeline is drawn with (data-model.md
 * "New palette", FR-019, FR-022, FR-026, SC-004, US3-1). Covers a brown cover (#5a3a26) and a blue
 * one (#0066ad), White and Dark.
 *
 * The te colours themselves are checked by `screenStyleColours.test.js` against independent values;
 * here each role is checked to take the te colour the data model gives it.
 *
 * The guard at the end reads every file the Timeline draws with (src/components/timeline,
 * TimelineScreen, and what they render one import away: the calendar sheet, the full-screen viewer,
 * the shared photo and video tiles and the audio player) with the same role-read recogniser as
 * `whiteUnchanged.test.js`, and fails if any role they read is left out of the mapping, still has a
 * Classic dark-blue value on White, or a White surface value on Dark.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { roleReferences } = require('../../../scripts/colourBaseline');
import { newTimelinePalette, NEW_TIMELINE_UNCHANGED } from '../newTimelinePalette';
import { palettes, roles } from '../palettes';
import { screenStyleColours } from '../screenStyleColours';
import { contrastRatio, relativeLuminance } from '../journalLook';
import { classicTimelineDarkBlue } from '../testing/timelineDarkBlue';

const ROOT = path.resolve(__dirname, '../../..');
const COVERS = ['#5a3a26', '#0066ad'];
const LOOKS = ['white', 'dark'];
const CASES = LOOKS.flatMap((look) => COVERS.map((c) => [look, c]));

const solid = (colour) => colour.slice(0, 7); // '#rrggbbaa' -> '#rrggbb'

// role -> how its New value comes from screenStyleColours(look, c): (s, te) => colour
const MAPPING = {
  timelinePage: (s) => s.page,
  // Top-level surfaces take the card; areas set into a card or page take the empty slot.
  timelinePanel: (s, te) => te.card[0],
  timelineSheet: (s, te) => te.card[0],
  timelineGateway: (s, te) => te.card[0],
  timelineMemoryPanel: (s, te) => te.card[0],
  timelineSurface: (s, te) => te.emptySlot,
  timelineMediaPanel: (s, te) => te.emptySlot,
  timelineMapPanel: (s, te) => te.emptySlot,
  timelineLine: (s, te) => te.border,
  timelineCaptionLine: (s, te) => te.border,
  timelineHandle: (s, te) => te.border,
  timelineText: (s, te) => te.text,
  timelineTextBright: (s, te) => te.text,
  timelineCaption: (s, te) => te.text,
  timelineHeading: (s, te) => te.text,
  timelineMuted: (s, te) => te.quiet,
  primary: (s, te) => te.filledPill,
  onPrimary: (s, te) => te.onFilledPill,
  timelinePrimaryWash: (s, te) => te.pill,
  timelinePrimaryWashSoft: (s, te) => te.emptySlot,
  timelineMutedWash: (s, te) => te.emptySlot,
  primaryTint: (s, te) => te.emptySlot,
  calendarPaper: (s, te) => te.card[0],
  calendarPage: (s, te) => te.card[0],
  calendarPaperShade: (s, te) => te.card[1],
  calendarTile: (s, te) => te.emptySlot,
  calendarRule: (s, te) => te.border,
  calendarGrab: (s, te) => te.border,
  calendarCoilLine: (s, te) => te.border,
  calendarCoil: (s, te) => te.quiet,
  calendarInk: (s, te) => te.text,
  calendarInkSoft: (s, te) => te.quiet,
  calendarPickedSoft: (s, te) => te.pill,
  // The shared photo / video tiles and the audio player.
  textFaint: (s, te) => te.quiet,
  textSecondary: (s, te) => te.quiet,
  textMuted: (s, te) => te.quiet,
  textLabel: (s, te) => te.text,
  iconFaint: (s, te) => te.quiet,
};
// Drawn at reduced opacity: the colour, then an alpha byte.
const FADED = {
  timelineDisabled: (s, te) => te.quiet,
  calendarTileEmpty: (s, te) => te.emptySlot,
  calendarFaded: (s, te) => te.quiet,
};
// Links, map areas and today's mark: the chosen edge where it reads on the card, else the text.
const EDGE_ROLES = ['primaryText', 'timelineLink', 'timelineArea', 'calendarToday'];
// 094 T019: the calendar's picked colour is both a tile fill (white numbers on it) and ink on the
// paper (month arrows, "The whole of ..."): the filled pill where it reaches 3:1 on both card
// stops, else the filled pill lightened in its own hue just to 3:1 on both.
const PICKED_ROLES = ['calendarPicked'];
const FILL_ON_PANEL = roles.filter((r) => /^fill[A-Za-z]*OnPanel$/.test(r));

const KEPT = [
  'danger', 'timelineDanger', 'timelineStar', 'timelineMedia', 'timelineScrim', 'mediaBackdrop',
  'onMedia', 'onMediaControl', 'onMediaMuted', 'onMediaFaint', 'overlay', 'overlayFaint',
  'overlaySoft', 'scrim', 'scrimStrong', 'accent', 'transparent', 'pinUnknown', 'videoFallback',
];

describe('newTimelinePalette', () => {
  it.each(CASES)('%s %s has exactly the role names of palettes[look]', (look, c) => {
    expect(Object.keys(newTimelinePalette(look, c)).sort()).toEqual(Object.keys(palettes[look]).sort());
  });

  it.each(CASES)('%s %s takes each data-model mapping', (look, c) => {
    const s = screenStyleColours(look, c);
    const p = newTimelinePalette(look, c);
    for (const [role, from] of Object.entries(MAPPING)) {
      expect([role, p[role]]).toEqual([role, from(s, s.te)]);
    }
    for (const role of FILL_ON_PANEL) expect([role, p[role]]).toEqual([role, s.te.emptySlot]);
    for (const [role, from] of Object.entries(FADED)) {
      expect([role, solid(p[role])]).toEqual([role, from(s, s.te)]);
      expect(p[role]).toMatch(/^#[0-9a-f]{8}$/);
      const alpha = parseInt(p[role].slice(7), 16) / 255;
      expect(alpha).toBeGreaterThan(0.2);
      expect(alpha).toBeLessThan(0.8);
    }
  });

  it.each(CASES)('%s %s leaves danger, media, scrim, accent and loop roles unchanged (FR-019)', (look, c) => {
    const p = newTimelinePalette(look, c);
    const unchanged = roles.filter((r) => /^(onMedia|media|overlay|scrim|camera|pin|danger|loop)/.test(r)
      || /Danger|Scrim/.test(r));
    for (const role of [...KEPT, ...unchanged]) expect([role, p[role]]).toEqual([role, palettes[look][role]]);
    for (const role of KEPT) expect(NEW_TIMELINE_UNCHANGED).toContain(role);
  });

  it.each(CASES)('%s %s draws links and areas in the chosen edge only where it reaches 3:1 on the card', (look, c) => {
    const { te } = screenStyleColours(look, c);
    const p = newTimelinePalette(look, c);
    const readable = te.card.every((card) => contrastRatio(te.chosenEdge, card) >= 3);
    for (const role of EDGE_ROLES) expect([role, p[role]]).toEqual([role, readable ? te.chosenEdge : te.text]);
  });

  it.each(CASES)('%s %s draws the calendar picked colour readable on the card and under white numbers', (look, c) => {
    const { te } = screenStyleColours(look, c);
    const p = newTimelinePalette(look, c);
    const fits = te.card.every((card) => contrastRatio(te.filledPill, card) >= 3);
    if (fits) expect(p.calendarPicked).toBe(te.filledPill);
    for (const card of te.card) expect(contrastRatio(p.calendarPicked, card)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(p.calendarPicked, p.onPrimary)).toBeGreaterThanOrEqual(3);
  });

  // 103 T002: the accent is fixed and already reads on the fixed card in both looks, so the picked
  // colour is the filled pill (the accent) on Light and on Dark, whatever the cover.
  it('the picked colour is the filled pill (the fixed accent) on White and on Dark', () => {
    for (const c of COVERS) {
      expect(newTimelinePalette('white', c).calendarPicked).toBe('#875333');
      expect(newTimelinePalette('dark', c).calendarPicked).toBe('#d3a477');
      expect(newTimelinePalette('white', c).calendarPicked).toBe(screenStyleColours('white', c).te.filledPill);
      expect(newTimelinePalette('dark', c).calendarPicked).toBe(screenStyleColours('dark', c).te.filledPill);
    }
  });

  // 103 T002: the fixed accent reaches 3:1 on the fixed card in both looks, so links and today's mark
  // use the chosen edge (the accent) for every cover.
  it('links and areas use the accent edge in both looks, whatever the cover', () => {
    for (const c of ['#5a3a26', '#0066ad']) {
      expect(newTimelinePalette('white', c).primaryText).toBe('#875333');
      expect(newTimelinePalette('dark', c).primaryText).toBe('#d3a477');
    }
  });

  it('103 T003: takes the look alone; a second argument changes nothing', () => {
    ['white', 'dark'].forEach((look) => {
      expect(newTimelinePalette(look)).toBe(newTimelinePalette(look, '#5a3a26'));
      expect(newTimelinePalette(look, '#0066ad')).toBe(newTimelinePalette(look));
      expect(newTimelinePalette(look).primaryText).toBe(screenStyleColours(look).te.chosenEdge);
      expect(newTimelinePalette(look).timelinePage).toBe(screenStyleColours(look).page);
    });
  });

  it('is one stable object per look and cover colour', () => {
    expect(newTimelinePalette('white', '#5a3a26')).toBe(newTimelinePalette('white', '#5a3a26'));
    expect(newTimelinePalette('white', '#5a3a26')).not.toBe(newTimelinePalette('dark', '#5a3a26'));
    expect(newTimelinePalette('white', '#5a3a26')).not.toBe(palettes.white);
  });

  it('reads any look other than dark as White, as screenStyleColours does', () => {
    expect(newTimelinePalette('sepia', '#5a3a26')).toBe(newTimelinePalette('white', '#5a3a26'));
  });
});

// ---- Guard: every role the Timeline reads is mapped, and none is left in the Classic colours ----

/** Rendered by the Timeline one import away (an import of a plain function does not count). */
const RENDERED_OUTSIDE = [
  'src/components/journal/CalendarSheet.js',
  'src/components/journal/CalendarSheetBody.js',
  'src/components/journal/FullScreenMediaViewer.js',
  'src/components/journal/AddedLaterMark.js',
  'src/components/media/DerivativeImage.js',
  'src/components/media/VideoThumbnail.js',
  'src/components/media/FreshAudioPlayer.js',
  'src/components/Avatar.js',
];
// JournalEntryCard is imported by MemoryPanel and MomentRow for `isOwnMemory` only, never drawn.
// 094 T019: each of these files' `.web.js` twin, where git has one, is read too (the website build
// draws it in its place: CalendarSheet.web.js, VideoThumbnail.web.js).

const gitFiles = (...paths) => execFileSync('git', ['ls-files', ...paths], { cwd: ROOT })
  .toString().split('\n').filter(Boolean);

function timelineFiles() {
  const listed = gitFiles('src/components/timeline', 'src/screens/TimelineScreen.js')
    .filter((f) => f.endsWith('.js') && !/__tests__|__mocks__|\.test\.js$/.test(f));
  const twins = gitFiles(...RENDERED_OUTSIDE.map((f) => f.replace(/\.js$/, '.web.js')));
  return [...listed, ...RENDERED_OUTSIDE, ...twins];
}

const ROLE_NAMES = new Set(roles);
const SURFACE = /Page|Panel|Surface|Sheet|Gateway|Paper|Tile|Wash|Tint|^fill|^surface|^card|^background|PickedSoft|^primary$/;
const DARK_BLUE_ON_WHITE = classicTimelineDarkBlue();
const WHITE_SURFACES = new Set(roles
  .filter((r) => SURFACE.test(r) && palettes.white[r].startsWith('#') && relativeLuminance(solid(palettes.white[r])) > 0.6)
  .map((r) => palettes.white[r]));

describe('Timeline role guard (SC-004, US3-1)', () => {
  const files = timelineFiles();
  const read = new Map(); // role -> files reading it
  for (const file of files) {
    const { roles: found, problems } = roleReferences(fs.readFileSync(path.join(ROOT, file), 'utf8'), ROLE_NAMES);
    it(`${file} reads palette roles by name only`, () => expect(problems).toEqual([]));
    for (const role of found) read.set(role, [...(read.get(role) || []), file]);
  }
  const readRoles = [...read.keys()].sort();

  it('finds the Timeline files and their role reads', () => {
    expect(files).toContain('src/screens/TimelineScreen.js');
    expect(files).toContain('src/components/timeline/sameYear/SameYearCalendar.js');
    expect(files).toContain('src/components/media/VideoThumbnail.web.js');
    expect(files).toContain('src/components/journal/CalendarSheet.web.js');
    expect(readRoles).toContain('videoFallback');
    expect(readRoles).toEqual(expect.arrayContaining(['timelinePage', 'primaryText', 'calendarPaper', 'fillOnPanel']));
  });

  it('every role a Timeline file reads is either given a New value or kept on purpose', () => {
    const changed = (r) => palettes.white[r] !== newTimelinePalette('white', COVERS[1])[r]
      || palettes.dark[r] !== newTimelinePalette('dark', COVERS[1])[r]
      || palettes.white[r] !== newTimelinePalette('white', COVERS[0])[r];
    const mapped = new Set([...Object.keys(MAPPING), ...Object.keys(FADED), ...EDGE_ROLES, ...PICKED_ROLES, ...FILL_ON_PANEL]);
    const unaccounted = readRoles.filter((r) => !changed(r) && !mapped.has(r) && !NEW_TIMELINE_UNCHANGED.includes(r));
    expect(unaccounted).toEqual([]);
  });

  it.each(COVERS)('New White with %s: no role the Timeline reads is a Classic dark blue', (c) => {
    const p = newTimelinePalette('white', c);
    const darkBlue = readRoles
      .filter((r) => !NEW_TIMELINE_UNCHANGED.includes(r) && DARK_BLUE_ON_WHITE.has(String(p[r]).toLowerCase()))
      .map((r) => `${r} = ${p[r]} (${read.get(r).join(', ')})`);
    expect(darkBlue).toEqual([]);
  });

  it.each(COVERS)('New Dark with %s: no role the Timeline reads is a White surface or a light card', (c) => {
    const p = newTimelinePalette('dark', c);
    const light = readRoles
      .filter((r) => !NEW_TIMELINE_UNCHANGED.includes(r))
      // 103 T002: Dark's accent (#d3a477) is a light fill by design (buttons, the chosen mark), not a card.
      .filter((r) => p[r] !== screenStyleColours('dark', c).te.filledPill)
      // `on*` roles are words and icons on a filled pill or a photo: white there is not a card.
      .filter((r) => (!/^on[A-Z]/.test(r) && WHITE_SURFACES.has(p[r]))
        || (SURFACE.test(r) && relativeLuminance(solid(p[r])) > 0.15))
      .map((r) => `${r} = ${p[r]} (${read.get(r).join(', ')})`);
    expect(light).toEqual([]);
  });
});
