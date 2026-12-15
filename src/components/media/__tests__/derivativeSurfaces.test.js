/**
 * 007 T060 -- every photo surface renders through DerivativeImage (thumbnailSource for tiles,
 * fullSizeSource for single-photo and full views), never `localPath || serverUrl`.
 * Source assertions, as for the other component tests here: these screens pull in native
 * modules that do not load under jest.
 */
import fs from 'fs';
import path from 'path';

const SRC = path.join(__dirname, '..', '..', '..');
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');

const SURFACES = [
  'components/journal/JournalEntryCard.js',
  'components/journal/MediaGalleryTab.js',
  'components/journal/EntryGalleryModal.js',
  'components/journal/EntryGalleryModal.web.js',
  'components/journal/MediaExplorerSheet.js',
  'components/journal/MediaExplorerSheet.web.js',
  'components/journal/FullScreenMediaViewer.js',
  'components/places/MemoryCard.js',
  'screens/PlacesScreen.js',
  // 033 T011: TimelineScreen.js was rewritten as a pure container (data-model.md) that renders
  // no photo tile of its own -- every one goes through these four instead, each already covered
  // by its own component test (mocking DerivativeImage the same way this sweep checks for).
  // T027: added to this sweep (they were left out when T011 landed, since this loop only
  // existed for the surfaces 007 T060 already touched) -- these are the ones that actually
  // render `<DerivativeImage`; `HighlightList.js` and `ShowAllList.js` only delegate to
  // `MomentRow.js`/`TripRow.js` and never render a tile directly, so they stay out of this loop
  // the same way `TimelineScreen.js` does, for the same reason.
  // 036 T009: `YearList.js` no longer renders a tile itself -- every place on a year's row is a
  // `YearCard.js`, the one card both the Generations list and Same year's own list of years draw
  // (FR-034). So the tile this sweep checks moved one file down, exactly as `HighlightList.js`
  // and `ShowAllList.js` delegate theirs to `MomentRow.js`/`TripRow.js`; `YearList.js` leaves
  // this loop for that same reason, and `YearCard.js` takes its place in it.
  'components/timeline/YearCard.js',
  'components/timeline/YearMedia.js',
  'components/timeline/MomentRow.js',
  'components/timeline/TripRow.js',
  'screens/JournalEntryDetail.js',
  'screens/JournalEntryDetail.web.js',
  'components/places/MemoryDetailModal.js',
  'components/places/ThenNowComparison.js',
  'components/places/ShareMemorySheet.js',
  'components/places/MemoryRequestCard.js',
  'components/map/EntryMarker.js',
  'screens/UndatedPhotosScreen.js',
];

/** Everything between <Image and its closing, for photo tiles. Avatars are not photographs. */
const imageTags = (src) => src.match(/<Image\b[\s\S]*?\/>/g) || [];

describe.each(SURFACES)('%s', (file) => {
  const src = read(file);

  it('renders photographs through DerivativeImage', () => {
    expect(src).toMatch(/import\s+DerivativeImage\s+from\s+['"][^'"]*media\/DerivativeImage['"]/);
    expect(src).toContain('<DerivativeImage');
  });

  it('has no ?? or || fallback to the original (url, serverUrl, remoteUrl) for a photograph', () => {
    expect(src).not.toMatch(/thumbnailUrl\s*(\?\?|\|\|)\s*[\w.]*url/i);
    expect(src).not.toMatch(/uri:\s*[\w.]*(photo|item|image|img|media)[\w.\[\]]*\.(url|remoteUrl|serverUrl)/);
    expect(src).not.toMatch(/source=\{\{\s*uri:[^}]*(localPath|serverUrl|remoteUrl|\.url)/); // video playback sources are not images
  });

  it('never picks an image with localPath || serverUrl, or hands Image a null uri', () => {
    for (const tag of imageTags(src)) {
      expect(tag).not.toMatch(/localPath\s*\|\|/);
      expect(tag).not.toMatch(/serverUrl/);
      expect(tag).not.toMatch(/uri:\s*null/);
    }
    // Videos keep localPath || serverUrl for playback; a photograph never does.
    expect(src).not.toMatch(/uri:\s*(photo|photos\[\d\]|item|image|img)\.(localPath|serverUrl)\s*\|\|/);
  });
});

describe('single-photo and full views use the display copy', () => {
  it.each([
    'components/journal/FullScreenMediaViewer.js',
    'screens/JournalEntryDetail.js',
    'screens/JournalEntryDetail.web.js',
  ])('%s', (file) => {
    expect(read(file)).toMatch(/variant=["']display["']/);
  });
});

describe('JournalEntryCard', () => {
  const card = read('components/journal/JournalEntryCard.js');

  it('hands each tile its media item, so the placeholder shows when the source is null', () => {
    const tiles = card.match(/<PhotoImage[\s\S]*?\/>/g) || [];
    expect(tiles.length).toBeGreaterThanOrEqual(5);
    for (const tile of tiles) expect(tile).toMatch(/media=\{/);
    expect(card).not.toMatch(/source=\{\{\s*uri\s*\}\}/);
  });

  it('defines no component inside PhotoBlock (a hook there would restart on every render)', () => {
    const block = card.slice(card.indexOf('const PhotoBlock'));
    expect(block.slice(0, block.indexOf('const renderSinglePhoto'))).not.toMatch(/const (NativeImage|WebImage|FailedTile)\s*=/);
  });
});

describe('more surfaces', () => {
  it('MemoryDetailModal does not drop pending photos from the carousel', () => {
    const s = read('components/places/MemoryDetailModal.js');
    expect(s).not.toMatch(/filter\(\(m\)\s*=>\s*m\?\.uri\)/);
  });
  it('EntryMarker takes its photo as a media item', () => {
    const s = read('components/map/EntryMarker.js');
    expect(s).not.toMatch(/remoteUrl/);
  });
  it('UndatedPhotosScreen has no original fallback', () => {
    expect(read('screens/UndatedPhotosScreen.js')).not.toMatch(/photo\.url/);
  });
  it('no touched surface keeps an unused Image import', () => {
    for (const file of SURFACES) {
      const src = read(file);
      const imp = src.match(/import\s*\{([^}]*)\}\s*from\s*'react-native';/);
      const importsImage = !!imp && /(^|[\s,])Image\s*(,|$)/.test(imp[1]);
      if (importsImage) expect(`${file}: ${src.includes('<Image')}`).toBe(`${file}: true`);
    }
  });
});

describe('PlacesScreen carousel, TimelineScreen and MemoryCard', () => {
  it('PlacesScreen draws place.image and the carousel from media items', () => {
    const s = read('screens/PlacesScreen.js');
    expect(s).not.toMatch(/source=\{\{\s*uri:\s*place\.image/);
    expect(s).not.toMatch(/source=\{\{\s*uri:\s*photo\s*\}\}/);
  });
  // T027: replaces a stale assertion from 033 T011 -- `not.toMatch(/uri:\s*m\.photos\[0\]/)`,
  // left over from when TimelineScreen.js drew `m.photos[0]` itself (pre-033). T011's own
  // reviewer flagged it as vacuous once the screen was rewritten as a pure container: the
  // pattern it searched for had already stopped existing in this file for a reason unrelated to
  // the assertion (the whole feature it was written to catch a regression of was deleted, not
  // fixed to use DerivativeImage), so the check proved nothing about this file specifically ever
  // again. This asserts the actual, current claim instead -- the comment above SURFACES already
  // makes it in words -- that the container really renders no photo tile of its own.
  it('TimelineScreen renders no photo tile directly (every one goes through a child component)', () => {
    const s = read('screens/TimelineScreen.js');
    expect(s).not.toMatch(/<DerivativeImage/);
    expect(s).not.toMatch(/<Image\b/);
  });
  it('MemoryCard draws media[0] as a media item', () => {
    const s = read('components/places/MemoryCard.js');
    expect(s).not.toMatch(/uri:\s*primaryImage/);
  });
});
