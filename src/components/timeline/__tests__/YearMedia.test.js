/**
 * 033 T008 -- `YearMedia`: the current photo/video, the strip, the position line, the empty
 * text, and the default (highlight-order) gallery (FR-007, FR-008's "by default" half).
 *
 * 033 T022 extends this suite with the Photos|Map toggle and the full-screen tap (FR-007,
 * FR-010) -- see the two `describe` blocks at the bottom. T012's row-tap `focus` wiring is
 * not exercised here beyond the seam itself (one test below), per this task's own brief.
 *
 * `DerivativeImage` and `VideoThumbnail` are stood in for, the same way
 * `PieceList.test.js` (013 T072) already does for this app's own media tiles: no media hook,
 * poller or thumbnail generator runs, and the stand-in keeps the exact props it was given so
 * the tests can read which gallery item reached which tile. `FullScreenMediaViewer` is stood in
 * for the same reason -- this suite is about which props `YearMedia` hands it, not about the
 * viewer's own swipe/zoom/playback behaviour, which is not this component's to test.
 * `YearMap` itself is left real: `jest.setup.js` already stubs `react-native-maps` for every
 * suite that does not override it (as `YearMap.test.js`'s own header notes), so it renders
 * deterministically without a stand-in here.
 */

import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('../../media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});
jest.mock('../../media/VideoThumbnail', () => {
  const R = require('react');
  return { __esModule: true, VideoThumbnail: (props) => R.createElement('VideoThumbnail', props) };
});
jest.mock('../../journal/FullScreenMediaViewer', () => {
  const R = require('react');
  const Stub = (props) => R.createElement('FullScreenMediaViewerStub', props);
  return { __esModule: true, FullScreenMediaViewer: Stub, default: Stub };
});

import YearMedia from '../YearMedia';
import { TIMELINE_MEDIA_EMPTY_TEXT } from '../timelineWording';

global.IS_REACT_ACT_ENVIRONMENT = true;

const render = (props) => {
  let tree;
  act(() => {
    tree = renderer.create(<YearMedia {...props} />);
  });
  return tree;
};

/** One memory highlight, carrying one photo moment with however many media items wanted. */
const momentHighlight = (momentId, mediaItems) => ({
  kind: 'moment',
  moment: {
    entryId: momentId,
    title: `Moment ${momentId}`,
    date: '2019-06-01',
    media: mediaItems,
  },
});

const photo = (id, location) => ({ id, url: `https://cdn/${id}.jpg`, kind: 'photo', location });
const video = (id) => ({ id, url: `https://cdn/${id}.mp4`, kind: 'video', durationSeconds: 12 });

const currentTile = (tree) => tree.root.findByProps({ testID: 'year-media-current' });
const stripImages = (tree) => tree.root.findAll((n) => n.type === 'DerivativeImage' || n.type === 'VideoThumbnail');
const position = (tree) => tree.root.findByProps({ testID: 'year-media-position' }).props.children;
// Scoped to the strip itself (033 T022 added other `TouchableOpacity`s -- the large tile and the
// Photos|Map toggle -- so an unscoped `findAllByType` would over-count once those exist).
const stripItems = (tree) =>
  tree.root.findByProps({ testID: 'year-media-strip' }).findAllByType(TouchableOpacity);

// `{ deep: false }` as `YearMap.test.js`'s own `allWith`: a `testID`'d node is both a composite
// instance and the host instance it renders to, and the default deep search would count both.
const allWith = (tree, testID) =>
  tree.root.findAll((n) => n.props.testID === testID, { deep: false });
const hasNode = (tree, testID) => allWith(tree, testID).length > 0;
const viewerStub = (tree) => tree.root.findByType('FullScreenMediaViewerStub');

const tapStripItem = (tree, i) => {
  act(() => {
    tree.root.findByProps({ testID: `year-media-strip-item-${i}` }).props.onPress();
  });
};

describe('YearMedia', () => {
  it('shows the current photo large', () => {
    const tree = render({ highlights: [momentHighlight('m1', [photo('p1')])] });
    const tile = currentTile(tree).findByType('DerivativeImage');
    expect(tile.props.media.id).toBe('p1');
    expect(tile.props.variant).toBe('display');
  });

  it('shows the current video large, through VideoThumbnail', () => {
    const tree = render({ highlights: [momentHighlight('m1', [video('v1')])] });
    const tile = currentTile(tree).findByType('VideoThumbnail');
    expect(tile.props.media.id).toBe('v1');
  });

  it('strip shows every current photo and video', () => {
    const tree = render({
      highlights: [momentHighlight('m1', [photo('p1'), photo('p2'), video('v1')])],
    });
    // One tile renders large (the current item) and also appears once in the strip.
    expect(stripImages(tree)).toHaveLength(4);
    expect(stripItems(tree)).toHaveLength(3);
  });

  it('shows the position line, and updates it when a strip item is tapped', () => {
    const tree = render({
      highlights: [momentHighlight('m1', [photo('p1'), photo('p2'), photo('p3')])],
    });
    expect(position(tree)).toBe('1 of 3');

    act(() => {
      tree.root.findByProps({ testID: 'year-media-strip-item-1' }).props.onPress();
    });
    expect(position(tree)).toBe('2 of 3');
    expect(currentTile(tree).findByType('DerivativeImage').props.media.id).toBe('p2');
  });

  it('shows the empty-year text when there is no media', () => {
    const tree = render({ highlights: [] });
    expect(tree.root.findAllByType('DerivativeImage')).toHaveLength(0);
    expect(tree.root.findAllByType('VideoThumbnail')).toHaveLength(0);
    expect(tree.root.findByType(Text).props.children).toBe(TIMELINE_MEDIA_EMPTY_TEXT);
    expect(TIMELINE_MEDIA_EMPTY_TEXT).toBe('Nothing was photographed this year.');
  });

  it('also shows the empty text when highlights carry no media at all', () => {
    const tree = render({
      highlights: [{ kind: 'moment', moment: { entryId: 'm1', title: 'No photos here' } }],
    });
    expect(tree.root.findByType(Text).props.children).toBe(TIMELINE_MEDIA_EMPTY_TEXT);
  });

  it('by default holds the highlight photos in highlight order, across several highlights', () => {
    const tree = render({
      highlights: [
        momentHighlight('m1', [photo('p1')]),
        momentHighlight('m2', [photo('p2'), photo('p3')]),
      ],
    });
    const ids = stripItems(tree).map((item) => item.findByType('DerivativeImage').props.media.id);
    expect(ids).toEqual(['p1', 'p2', 'p3']);
  });

  it('a trip highlight contributes its tripMembers, in order, after a moment highlight', () => {
    const tree = render({
      highlights: [
        momentHighlight('m1', [photo('p1')]),
        {
          kind: 'event',
          event: { type: 'trip', title: 'Lake District' },
          tripMembers: [
            { entryId: 'm2', date: '2019-07-01', media: [photo('p2')] },
            { entryId: 'm3', date: '2019-07-02', media: [photo('p3')] },
          ],
        },
      ],
    });
    const ids = stripItems(tree).map((item) => item.findByType('DerivativeImage').props.media.id);
    expect(ids).toEqual(['p1', 'p2', 'p3']);
  });

  it('a `focus` override replaces the highlight-derived gallery with its own moments', () => {
    const tree = render({
      highlights: [momentHighlight('m1', [photo('p1')])],
      focus: { moments: [{ entryId: 'm2', date: '2019-08-01', media: [photo('focused-1'), photo('focused-2')] }] },
    });
    const ids = stripItems(tree).map((item) => item.findByType('DerivativeImage').props.media.id);
    expect(ids).toEqual(['focused-1', 'focused-2']);
  });

  it('resets to the first item when the gallery itself changes', () => {
    const tree = render({
      highlights: [momentHighlight('m1', [photo('p1'), photo('p2')])],
    });
    act(() => {
      tree.root.findByProps({ testID: 'year-media-strip-item-1' }).props.onPress();
    });
    expect(position(tree)).toBe('2 of 2');

    act(() => {
      tree.update(
        <YearMedia highlights={[momentHighlight('m9', [photo('q1'), photo('q2'), photo('q3')])]} />,
      );
    });
    expect(position(tree)).toBe('1 of 3');
    expect(currentTile(tree).findByType('DerivativeImage').props.media.id).toBe('q1');
  });
});

/**
 * 033 T022 -- the Photos|Map choice (FR-007). `YearMap` is left real (see this file's own
 * header), so these tests need current photos that carry a resolved `location` -- `YearMap`
 * draws nothing at all for a gallery with no places to plot (its own suite, `YearMap.test.js`).
 */
describe('Photos | Map toggle (FR-007)', () => {
  const LISBON = { lat: 38.7223, lng: -9.1393, name: 'Lisbon' };
  const ROME = { lat: 41.9028, lng: 12.4964, name: 'Rome' };

  it('defaults to Photos: the current tile shows, YearMap does not', () => {
    const tree = render({ highlights: [momentHighlight('m1', [photo('p1', LISBON)])] });

    expect(hasNode(tree, 'year-media-current')).toBe(true);
    expect(hasNode(tree, 'year-map')).toBe(false);
  });

  it('switches the displayed area when Map is tapped, and back when Photos is tapped', () => {
    const tree = render({
      highlights: [momentHighlight('m1', [photo('p1', LISBON), photo('p2', ROME)])],
    });

    act(() => {
      tree.root.findByProps({ testID: 'year-media-mode-map' }).props.onPress();
    });
    expect(hasNode(tree, 'year-media-current')).toBe(false);
    expect(hasNode(tree, 'year-map')).toBe(true);

    act(() => {
      tree.root.findByProps({ testID: 'year-media-mode-photos' }).props.onPress();
    });
    expect(hasNode(tree, 'year-media-current')).toBe(true);
    expect(hasNode(tree, 'year-map')).toBe(false);
  });

  it('hands YearMap the same gallery/currentIndex the strip uses, in sync as the strip steps', () => {
    const tree = render({
      highlights: [momentHighlight('m1', [photo('p1', LISBON), photo('p2', ROME)])],
    });

    act(() => {
      tree.root.findByProps({ testID: 'year-media-mode-map' }).props.onPress();
    });

    // Current pin starts on Lisbon -- the default current item (index 0).
    let currentPin = allWith(tree, 'year-map-pin-current')[0];
    expect(currentPin.props.coordinate).toEqual({ latitude: LISBON.lat, longitude: LISBON.lng });

    // Stepping the strip while in Map mode moves the map's own current pin.
    tapStripItem(tree, 1);
    currentPin = allWith(tree, 'year-map-pin-current')[0];
    expect(currentPin.props.coordinate).toEqual({ latitude: ROME.lat, longitude: ROME.lng });

    // Switching back to Photos shows the same current item Map was left on.
    act(() => {
      tree.root.findByProps({ testID: 'year-media-mode-photos' }).props.onPress();
    });
    expect(position(tree)).toBe('2 of 2');
    expect(currentTile(tree).findByType('DerivativeImage').props.media.id).toBe('p2');
  });

  // Fix for the T022 review finding: FR-019's "the photo area" MUST shrink while a memory is
  // open is FR-007's whole area -- current item, strip, AND the Photos|Map toggle -- not
  // narrowly "the current photo/video". Map mode occupies that same slot when toggled on, so it
  // has to shrink too, exactly as the photo tile already does via `CURRENT_HEIGHT_SMALL`. Both
  // orders below are reachable through ordinary interaction, independently of each other.
  it('shrinks the map, not just the photo tile, when Map mode is toggled while a memory is already open (FR-019)', () => {
    const moment = { entryId: 'm1', date: '2019-06-01', media: [photo('p1', LISBON), photo('p2', ROME)] };

    const normalTree = render({ highlights: [momentHighlight('m1', moment.media)] });
    act(() => {
      normalTree.root.findByProps({ testID: 'year-media-mode-map' }).props.onPress();
    });
    const normalStyle = normalTree.root.findByProps({ testID: 'year-map' }).props.style;
    expect(JSON.stringify(normalStyle)).not.toContain('120');

    const smallTree = render({
      highlights: [momentHighlight('m1', moment.media)],
      focus: { moments: [moment], small: true },
    });
    act(() => {
      smallTree.root.findByProps({ testID: 'year-media-mode-map' }).props.onPress();
    });
    const smallStyle = smallTree.root.findByProps({ testID: 'year-map' }).props.style;
    expect(JSON.stringify(smallStyle)).toContain('120');
    expect(smallStyle).not.toEqual(normalStyle);
  });

  it('also shrinks the map when a memory is expanded while Map mode is already on (the other order)', () => {
    const highlights = [momentHighlight('m1', [photo('p1', LISBON), photo('p2', ROME)])];
    const tree = render({ highlights });

    act(() => {
      tree.root.findByProps({ testID: 'year-media-mode-map' }).props.onPress();
    });
    const beforeStyle = tree.root.findByProps({ testID: 'year-map' }).props.style;
    expect(JSON.stringify(beforeStyle)).not.toContain('120');

    act(() => {
      tree.update(
        <YearMedia
          highlights={highlights}
          focus={{
            moments: [{ entryId: 'm1', date: '2019-06-01', media: [photo('p1', LISBON), photo('p2', ROME)] }],
            small: true,
          }}
        />,
      );
    });
    const afterStyle = tree.root.findByProps({ testID: 'year-map' }).props.style;
    expect(JSON.stringify(afterStyle)).toContain('120');
  });
});

/**
 * 033 T022 -- the full-screen tap (FR-010). `FullScreenMediaViewer` is stood in for (see this
 * file's own header); these tests read the props `YearMedia` hands it, not the viewer's own
 * internals.
 */
describe('tapping the large photo or video opens it full screen (FR-010)', () => {
  it('is closed by default', () => {
    const tree = render({ highlights: [momentHighlight('m1', [photo('p1')])] });

    expect(viewerStub(tree).props.visible).toBe(false);
  });

  it('tapping the large photo opens the viewer with every current photo, at its own position', () => {
    // `galleryItemsFromMoments` sorts photos before videos (`KIND_ORDER`), so this gallery is
    // [p1, p2, v1] -- the viewer must still get only the two photos (never the video) and the
    // tapped photo's own position within that photos-only list.
    const tree = render({
      highlights: [momentHighlight('m1', [photo('p1'), video('v1'), photo('p2')])],
    });

    tapStripItem(tree, 1); // p2
    act(() => {
      currentTile(tree).props.onPress();
    });

    const viewer = viewerStub(tree);
    expect(viewer.props.visible).toBe(true);
    expect(viewer.props.mediaType).toBe('photo');
    expect(viewer.props.media.map((m) => m.id)).toEqual(['p1', 'p2']);
    expect(viewer.props.initialIndex).toBe(1);
  });

  it('tapping the large video opens the viewer with just that one video', () => {
    const tree = render({
      highlights: [momentHighlight('m1', [photo('p1'), video('v1')])],
    });

    tapStripItem(tree, 1); // v1
    act(() => {
      currentTile(tree).props.onPress();
    });

    const viewer = viewerStub(tree);
    expect(viewer.props.visible).toBe(true);
    expect(viewer.props.mediaType).toBe('video');
    expect(viewer.props.media.map((m) => m.id)).toEqual(['v1']);
    expect(viewer.props.initialIndex).toBe(0);
  });

  // 036 T013 (FR-032): the lifeline video item carries `url`, never `serverUrl` --
  // `FullScreenMediaViewer`'s `VideoItem` plays `localPath || serverUrl`, so without this the
  // viewer gets no playable address and the video never plays. Fixed by passing the video's own
  // `url` through as `serverUrl` alongside everything else the item already carries.
  it('passes the video\'s own `url` through as `serverUrl`, so the full-screen viewer can play it (FR-032)', () => {
    const tree = render({
      highlights: [momentHighlight('m1', [photo('p1'), video('v1')])],
    });

    tapStripItem(tree, 1); // v1
    act(() => {
      currentTile(tree).props.onPress();
    });

    const viewer = viewerStub(tree);
    expect(viewer.props.media[0].serverUrl).toBe('https://cdn/v1.mp4');
    expect(viewer.props.media[0].url).toBe('https://cdn/v1.mp4');
  });

  it('closing the viewer returns to the Timeline', () => {
    const tree = render({ highlights: [momentHighlight('m1', [photo('p1')])] });

    act(() => {
      currentTile(tree).props.onPress();
    });
    expect(viewerStub(tree).props.visible).toBe(true);

    act(() => {
      viewerStub(tree).props.onClose();
    });
    expect(viewerStub(tree).props.visible).toBe(false);
  });

  // Review fix (prototype comparison): the approved prototype's full-screen state shows a place
  // line under the photo ("Lisbon, day one · 1 / 7"). `FullScreenMediaViewer` renders that from
  // its own optional `captionOf` prop; these tests only check what `YearMedia` hands it --
  // `FullScreenMediaViewer.test.js` covers the rendering itself.
  describe('the place name handed to the full-screen viewer (prototype caption)', () => {
    const LISBON = { lat: 38.7223, lng: -9.1393, name: 'Lisbon' };

    it('passes a captionOf function that reads the current item\'s own location name', () => {
      const tree = render({ highlights: [momentHighlight('m1', [photo('p1', LISBON)])] });

      const viewer = viewerStub(tree);
      expect(typeof viewer.props.captionOf).toBe('function');
      expect(viewer.props.captionOf(photo('p1', LISBON))).toBe('Lisbon');
    });

    it('yields nothing for an item with no location, rather than inventing a caption', () => {
      const tree = render({ highlights: [momentHighlight('m1', [photo('p1')])] });

      const viewer = viewerStub(tree);
      expect(viewer.props.captionOf(photo('p1'))).toBeFalsy();
      expect(viewer.props.captionOf(null)).toBeFalsy();
    });
  });
});

/**
 * 094 T018 (FR-017, FR-019): with a variant `MediaTabs`, the Photos / Map switch is that part,
 * given the same tabs, the active id and a handler that switches the mode; with none, today's
 * switch is unchanged. The media and full-screen viewer are untouched.
 */
let mockVariant = null;
jest.mock('../TimelineVariant', () => ({ useTimelineVariant: () => mockVariant }));

describe('094 T018: variant MediaTabs', () => {
  const LISBON = { lat: 38.7223, lng: -9.1393, name: 'Lisbon' };
  const ROME = { lat: 41.9028, lng: 12.4964, name: 'Rome' };
  const props = () => ({ highlights: [momentHighlight('m1', [photo('p1', LISBON), photo('p2', ROME)])] });
  const Stub = jest.fn(() => null);
  beforeEach(() => { Stub.mockClear(); mockVariant = { MediaTabs: Stub }; });
  afterEach(() => { mockVariant = null; });
  const last = () => Stub.mock.calls[Stub.mock.calls.length - 1][0];

  it('draws the variant part instead of today\'s switch, Photos active', () => {
    const tree = render(props());
    expect(hasNode(tree, 'year-media-mode-photos')).toBe(false);
    expect(hasNode(tree, 'year-media-mode-map')).toBe(false);
    expect(last().tabs).toEqual([{ id: 'photos', label: 'Photos' }, { id: 'map', label: 'Map' }]);
    expect(last().activeId).toBe('photos');
  });

  it('switches to the map and back through its handler', () => {
    const tree = render(props());
    act(() => { last().onChange('map'); });
    expect(hasNode(tree, 'year-map')).toBe(true);
    expect(hasNode(tree, 'year-media-current')).toBe(false);
    expect(last().activeId).toBe('map');
    act(() => { last().onChange('photos'); });
    expect(hasNode(tree, 'year-media-current')).toBe(true);
  });

  it('keeps today\'s switch when the variant has no MediaTabs, and the strip and viewer with one', () => {
    mockVariant = {};
    const tree = render(props());
    expect(hasNode(tree, 'year-media-mode-map')).toBe(true);
    mockVariant = { MediaTabs: Stub };
    const t2 = render(props());
    expect(hasNode(t2, 'year-media-strip')).toBe(true);
    expect(viewerStub(t2)).toBeTruthy();
  });
});
