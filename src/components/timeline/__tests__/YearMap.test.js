/**
 * 033 T021: `YearMap` -- the Map side of the year page's Photos|Map choice (FR-009).
 *
 * FR-009 (binding): "The map MUST show one pin per place among the current photos and mark the
 * current photo's own place, or its memory's place when the photo has none, no more precisely
 * than the author lets this viewer see it."
 *
 * This suite drives the component with gallery items shaped exactly as `YearMedia`'s own
 * `galleryItemsFromMoments` (T003) builds them -- each one already carrying its own resolved
 * `location`, the item's own place or its memory's, `null` for neither -- since that resolution
 * is T003's job and this component's own header says it is not repeated here. The dedup of
 * distinct coordinates is `mapPinsFromGallery`'s own (T003, its own suite in
 * `timelineModel.test.js`); this suite exercises `YearMap` calling it, not the merge logic
 * itself.
 *
 * **Deliberately no `jest.mock('react-native-maps', ...)` here.** `jest.setup.js` already
 * stubs the module for every suite that does not declare its own override (per its own comment,
 * and `sharedMapStub.test.js`, which is that stub's own test) -- so this file uses the shared
 * one, as the task brief asks. One consequence of that stub, worth stating because it shapes
 * every query below: `MapView`, `Marker`, `Callout` and `Polyline` all resolve to the *same*
 * stub component, so a node cannot be told apart by its type -- every query here is by
 * `testID` instead, exactly as `MemoryRouteMap.test.js`'s own `allWith` helper already does for
 * the same reason, with `{ deep: false }` so a `testID`'d node is counted once, not twice (as
 * both the composite instance and the host `View` it renders to).
 */

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import fs from 'fs';
import path from 'path';

import YearMap, { YEAR_MAP_HEIGHT, YEAR_MAP_HEIGHT_SMALL } from '../YearMap';
import YearMapWeb, {
  YEAR_MAP_HEIGHT as WEB_HEIGHT,
  YEAR_MAP_HEIGHT_SMALL as WEB_HEIGHT_SMALL,
} from '../YearMap.web';

global.IS_REACT_ACT_ENVIRONMENT = true;

// Two distinct places, far enough apart that a stale, un-recentred region would still contain
// neither -- which is what makes a region that did not move visible to a test.
const LISBON = { lat: 38.7223, lng: -9.1393, name: 'Lisbon' };
const ROME = { lat: 41.9028, lng: 12.4964, name: 'Rome' };
// Exactly Lisbon's own coordinate, so `mapPinsFromGallery` merges it into the very same pin --
// the dedup this suite leans on T003's own suite to have already proven correct.
const LISBON_AGAIN = { lat: 38.7223, lng: -9.1393, name: 'Lisbon' };

const photoAt = (id, location) => ({ id, url: `${id}.jpg`, kind: 'photo', location });

const render = (props) => {
  let tree;
  act(() => {
    tree = renderer.create(<YearMap gallery={[]} currentIndex={0} {...props} />);
  });
  return tree;
};

const mountWeb = async (props) => {
  let tree;
  await act(async () => {
    tree = renderer.create(<YearMapWeb gallery={[]} currentIndex={0} {...props} />);
  });
  return tree;
};

// `{ deep: false }` as `MemoryRouteMap.test.js`'s own `allWith`: a `testID`'d node is both a
// composite instance and the host instance it renders to, and the default deep search would
// otherwise count both.
const allWith = (tree, testID) =>
  tree.root.findAll((node) => node.props.testID === testID, { deep: false });

const mapView = (tree) => allWith(tree, 'year-map-view')[0];
const currentPins = (tree) => allWith(tree, 'year-map-pin-current');
const otherPins = (tree) => allWith(tree, 'year-map-pin');
const allPins = (tree) => [...currentPins(tree), ...otherPins(tree)];
const currentLabelText = (tree) => {
  const found = allWith(tree, 'year-map-current-label');
  return found.length === 0 ? null : found[0].props.children;
};

describe('no places among the current photos', () => {
  it('draws nothing at all, not an empty map', () => {
    const tree = render({ gallery: [photoAt('a', null)] });

    expect(tree.toJSON()).toBeNull();
  });

  it('draws nothing for an empty gallery either', () => {
    expect(render({ gallery: [] }).toJSON()).toBeNull();
  });

  it('draws no pin for a photo with no location and no memory location either', () => {
    // `galleryItemsFromMoments` already tried the item's own place and its memory's; `null`
    // here means neither had one, and FR-009 is explicit that such a photo gets no pin.
    const tree = render({ gallery: [photoAt('a', LISBON), photoAt('b', null)] });

    expect(allPins(tree)).toHaveLength(1);
  });
});

describe('one pin per place among the current photos', () => {
  it('draws one pin for one place', () => {
    const tree = render({ gallery: [photoAt('a', LISBON)], currentIndex: 0 });

    expect(allPins(tree)).toHaveLength(1);
  });

  it('draws one pin per distinct coordinate, not one per photo', () => {
    // Three photos, two places: the burst at Lisbon collapses to one pin, exactly as T003's own
    // `mapPinsFromGallery` suite already proves for the merge logic itself.
    const tree = render({
      gallery: [photoAt('a', LISBON), photoAt('b', LISBON_AGAIN), photoAt('c', ROME)],
      currentIndex: 0,
    });

    expect(allPins(tree)).toHaveLength(2);
  });

  it('draws each pin exactly at the coordinate it was given, never a rounded or derived one', () => {
    const exact = { lat: 38.722319, lng: -9.139277, name: 'Lisbon' };
    const tree = render({ gallery: [photoAt('a', exact)], currentIndex: 0 });

    expect(allPins(tree)[0].props.coordinate).toEqual({
      latitude: exact.lat,
      longitude: exact.lng,
    });
  });
});

describe("the current photo's own place", () => {
  it('is marked distinctly from the others', () => {
    const tree = render({
      gallery: [photoAt('a', LISBON), photoAt('b', ROME)],
      currentIndex: 1,
    });

    expect(currentPins(tree)).toHaveLength(1);
    expect(otherPins(tree)).toHaveLength(1);
    expect(currentPins(tree)[0].props.coordinate).toEqual({
      latitude: ROME.lat,
      longitude: ROME.lng,
    });
  });

  it('is labelled with the place name', () => {
    const tree = render({
      gallery: [photoAt('a', LISBON), photoAt('b', ROME)],
      currentIndex: 1,
    });

    expect(currentLabelText(tree)).toBe('Rome');
  });

  it('moves the label, and which pin is marked, when the current photo changes', () => {
    const gallery = [photoAt('a', LISBON), photoAt('b', ROME)];
    const tree = render({ gallery, currentIndex: 0 });

    expect(currentLabelText(tree)).toBe('Lisbon');
    expect(currentPins(tree)[0].props.coordinate).toEqual({
      latitude: LISBON.lat,
      longitude: LISBON.lng,
    });

    act(() => {
      tree.update(<YearMap gallery={gallery} currentIndex={1} />);
    });

    expect(currentLabelText(tree)).toBe('Rome');
    expect(currentPins(tree)[0].props.coordinate).toEqual({
      latitude: ROME.lat,
      longitude: ROME.lng,
    });
  });

  it('falls back to the first pin when the current photo itself has no place to centre on', () => {
    // Round-trip of the "no pin for it" rule above: the current photo contributes no pin of its
    // own, but the map still has to open somewhere sensible rather than nowhere.
    const tree = render({
      gallery: [photoAt('a', LISBON), photoAt('b', null)],
      currentIndex: 1,
    });

    expect(mapView(tree).props.region.latitude).toBe(LISBON.lat);
    expect(mapView(tree).props.region.longitude).toBe(LISBON.lng);
  });
});

describe('centring without changing zoom', () => {
  it('centres the region on the current photo', () => {
    const tree = render({
      gallery: [photoAt('a', LISBON), photoAt('b', ROME)],
      currentIndex: 0,
    });

    expect(mapView(tree).props.region.latitude).toBe(LISBON.lat);
    expect(mapView(tree).props.region.longitude).toBe(LISBON.lng);
  });

  it('re-centres on the new current photo without changing the zoom', () => {
    const gallery = [photoAt('a', LISBON), photoAt('b', ROME)];
    const tree = render({ gallery, currentIndex: 0 });
    const opening = mapView(tree).props.region;

    act(() => {
      tree.update(<YearMap gallery={gallery} currentIndex={1} />);
    });
    const after = mapView(tree).props.region;

    expect(after.latitude).toBe(ROME.lat);
    expect(after.longitude).toBe(ROME.lng);
    expect(after.latitudeDelta).toBe(opening.latitudeDelta);
    expect(after.longitudeDelta).toBe(opening.longitudeDelta);
  });

  it('opens on a wider span for places that are far apart than for one tight cluster', () => {
    // The zoom is fitted to the *whole* set of current pins, not to wherever the centre lands --
    // "centred on it" (the current photo) is about where the view points, not how far it sees.
    // Two continents apart needs a far wider span than a single place does.
    const wide = render({
      gallery: [photoAt('a', LISBON), photoAt('b', ROME)],
      currentIndex: 0,
    }).root.findAll((node) => node.props.testID === 'year-map-view', { deep: false })[0].props
      .region;
    const tight = render({ gallery: [photoAt('a', LISBON)], currentIndex: 0 }).root.findAll(
      (node) => node.props.testID === 'year-map-view',
      { deep: false },
    )[0].props.region;

    expect(wide.latitudeDelta).toBeGreaterThan(tight.latitudeDelta);
    expect(wide.longitudeDelta).toBeGreaterThan(tight.longitudeDelta);
  });

  it('opens close in on a single place', () => {
    const tree = render({ gallery: [photoAt('a', LISBON)], currentIndex: 0 });
    const { latitudeDelta, longitudeDelta } = mapView(tree).props.region;

    expect(latitudeDelta).toBeGreaterThan(0);
    expect(longitudeDelta).toBeGreaterThan(0);
    expect(latitudeDelta).toBeLessThan(0.05);
  });
});

// Fix for the T022 review finding (FR-019): the map has to shrink while a memory is open,
// exactly as `YearMedia`'s own current photo/video tile already does via `CURRENT_HEIGHT_SMALL`.
describe('`small` shrinks the map (FR-019 fix)', () => {
  it('renders at YEAR_MAP_HEIGHT_SMALL when small is true', () => {
    const tree = render({ gallery: [photoAt('a', LISBON)], currentIndex: 0, small: true });

    expect(JSON.stringify(tree.root.findByProps({ testID: 'year-map' }).props.style)).toContain(
      String(YEAR_MAP_HEIGHT_SMALL),
    );
  });

  it('renders at the full YEAR_MAP_HEIGHT when small is omitted', () => {
    const tree = render({ gallery: [photoAt('a', LISBON)], currentIndex: 0 });

    expect(
      JSON.stringify(tree.root.findByProps({ testID: 'year-map' }).props.style),
    ).not.toContain(String(YEAR_MAP_HEIGHT_SMALL));
  });

  it('the web sibling shrinks the same way, and the two constants match', async () => {
    expect(WEB_HEIGHT_SMALL).toBe(YEAR_MAP_HEIGHT_SMALL);

    const tree = await mountWeb({ gallery: [photoAt('a', LISBON)], currentIndex: 0, small: true });

    expect(
      JSON.stringify(tree.root.findByProps({ testID: 'year-map-frame' }).props.style),
    ).toContain(String(YEAR_MAP_HEIGHT_SMALL));
  });
});

describe('its web sibling', () => {
  it('draws nothing at all when no current photo has a place either', async () => {
    const tree = await mountWeb({ gallery: [photoAt('a', null)] });

    expect(tree.toJSON()).toBeNull();
  });

  it('says why there is no map, rather than an empty frame', async () => {
    const tree = await mountWeb({ gallery: [photoAt('a', LISBON)], currentIndex: 0 });

    expect(allWith(tree, 'year-map-unsupported')[0].props.children).toBe(
      'The map is only available on iOS and Android.',
    );
  });

  it('still names the current photo\'s own place, in text', async () => {
    const tree = await mountWeb({
      gallery: [photoAt('a', LISBON), photoAt('b', ROME)],
      currentIndex: 1,
    });

    expect(currentLabelText(tree)).toBe('Rome');
  });

  it('draws no map view at all', async () => {
    const tree = await mountWeb({ gallery: [photoAt('a', LISBON)], currentIndex: 0 });

    expect(allWith(tree, 'year-map-view')).toHaveLength(0);
  });

  it('reserves the same height as the native file, so a caller lays out the same either way', () => {
    expect(WEB_HEIGHT).toBe(YEAR_MAP_HEIGHT);
  });

  it('does not import the native-only module', () => {
    // As `MemoryRouteMap.test.js` asserts on its own web sibling: a mocked `react-native-maps`
    // loads fine under jest and would hide exactly the import that breaks the web bundle, so
    // this is checked against the file's own source, not against a mock.
    const source = fs.readFileSync(path.join(__dirname, '..', 'YearMap.web.js'), 'utf8');

    expect(source).not.toMatch(/['"]react-native-maps(\/|['"])/);
  });
});
