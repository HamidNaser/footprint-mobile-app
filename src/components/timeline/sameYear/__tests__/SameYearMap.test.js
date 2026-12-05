/**
 * 036 T029 -- `sy/SameYearMap.js` and its web sibling: FR-012's map, drawn.
 *
 * <p>
 * FR-012 (binding): "Map MUST take the large photo's place and show one map of the chosen
 * people's places for the shown period. It MUST say whose each place is, keep every person
 * visible where places coincide, show a roughly known place as an area, and show no hidden
 * place. Tapping a face MUST make that person's photo from there the shown one. With no places
 * there MUST be no map to choose."
 * </p>
 *
 * <p>
 * Every rule about <i>which</i> places there are is T028's ({@link mapPlaces}), and this suite
 * deliberately asserts the component against that function's own answer rather than against a
 * second list written out here: one marker per entry, at the entry's own coordinate, shifted by
 * the entry's own offset. What is pinned here is only what T028 left to this file -- the face,
 * the place name, the tap, the mark on the shown photo's place, the circle round a rough place,
 * the gestures, and the wait for the faces' pictures.
 * </p>
 *
 * <p>
 * <b>Deliberately no `jest.mock('react-native-maps', ...)`.</b> `jest.setup.js` stubs the module
 * for every suite that does not override it (`sharedMapStub.test.js` is that stub's own test), and
 * `YearMap.test.js` -- this component's Generations counterpart -- uses the shared one for the same
 * reason. One consequence shapes every query below: `MapView` and `Marker` resolve to the *same*
 * stub component, so nothing can be told apart by its type and every query is by `testID`, with
 * `{ deep: false }` so a `testID`'d node is counted once rather than twice.
 * </p>
 */

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import fs from 'fs';
import path from 'path';
import { Text } from 'react-native';

import SameYearMap, { SAME_YEAR_MAP_HEIGHT } from '../SameYearMap';
import SameYearMapWeb, { SAME_YEAR_MAP_HEIGHT as WEB_HEIGHT } from '../SameYearMap.web';
import {
  SAME_YEAR_MAP_OFFSET_STEP,
  mapPlaces,
  mediaByColumn,
  shownColumns,
} from '../sameYearModel';
import { TIMELINE_MAP_APPROXIMATE_AREA_TEXT } from '../../timelineWording';

global.IS_REACT_ACT_ENVIRONMENT = true;

// ---------------------------------------------------------------------------------------------
// Fixtures -- `LifelineLocationResponse`-shaped locations, exactly as T028's own suite builds
// them: nullable coordinates, `isApproximate` for a place the viewer may see only roughly.
// ---------------------------------------------------------------------------------------------

const NADIA = { personId: 'p-nadia', name: 'Nadia', avatar: null, isSelf: true };
const SAMI = { personId: 'p-sami', name: 'Sami', avatar: null };
const HANA = { personId: 'p-hana', name: 'Hana', avatar: null };

const exact = (name, lat, lng) => ({ name, lat, lng, isApproximate: false });
const rough = (name, lat, lng) => ({ name, lat, lng, isApproximate: true });
/** A place the viewer may not see at all: a name and no point (`LifelineService`'s own shape). */
const hidden = (name) => ({ name, lat: null, lng: null, isApproximate: true });

const LISBON = exact('Lisbon', 38.7223, -9.1393);
const PORTO = exact('Porto', 41.1579, -8.6291);
const CAIRO_ROUGH = rough('Cairo', 30.0, 31.2);

const photo = (id, location) => ({ id, url: `https://e/${id}.jpg`, kind: 'photo', location });

const memory = (entryId, date, media) => ({
  entryId, date, datePrecision: 'day', title: entryId, media,
});

const at = (column, person) => ({ column, person });

const ALL_SHOWN = [at(0, NADIA), at(1, SAMI), at(2, HANA)];

/** `mediaByColumn`'s own answer -- the map is given that and never a hand-built gallery, so the
 * component and the photo rows can never disagree about the shown period. */
const mediaFor = (byColumn, shown = ALL_SHOWN) => mediaByColumn({ shown, byColumn });

const render = (props) => {
  let tree;
  act(() => {
    tree = renderer.create(<SameYearMap shown={[]} media={{}} {...props} />);
  });
  return tree;
};

/** `await`ed, as `YearMap.test.js` mounts its own web sibling: the `Ionicons` glyph loads its
 * font asynchronously and sets state when it lands, which outside an async `act` is an
 * "update ... not wrapped in act(...)" on `console.error` -- noise that would be a finding. */
const mountWeb = async (props) => {
  let tree;
  await act(async () => {
    tree = renderer.create(<SameYearMapWeb shown={[]} media={{}} {...props} />);
  });
  return tree;
};

const allWith = (tree, testID) =>
  tree.root.findAll((node) => node.props?.testID === testID, { deep: false });

const startingWith = (tree, prefix) =>
  tree.root.findAll(
    (node) => typeof node.props?.testID === 'string' && node.props.testID.startsWith(prefix),
    { deep: false },
  );

const mapView = (tree) => allWith(tree, 'same-year-map-view')[0];
const markers = (tree) => startingWith(tree, 'same-year-map-marker-');
const markerIds = (tree) =>
  markers(tree).map((node) => node.props.testID.replace('same-year-map-marker-', ''));

/** Every non-blank word drawn under a node -- the same reader `SameYearPhotos.test.js` uses. */
const texts = (treeOrNode) => {
  const root = treeOrNode?.root || treeOrNode;
  if (!root) return [];
  return root
    .findAll((node) => node.type === Text || node.type === 'Text')
    .map((node) => {
      const children = Array.isArray(node.props.children)
        ? node.props.children.flat(3)
        : [node.props.children];
      return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
    })
    .filter((word) => word !== '');
};

/** Nadia and Sami photographed at the very same place -- FR-012's "where places coincide", and
 * User Story 5's Scenario 1. */
const TOGETHER_AT_LISBON = {
  0: { moments: [memory('n1', '2019-03-01', [photo('a', LISBON)])] },
  1: { moments: [memory('s1', '2019-04-01', [photo('c', LISBON)])] },
};

/** Two places of Nadia's, one of Sami's, and one rough place of Hana's. */
function threePlaces() {
  return {
    0: {
      moments: [
        memory('n1', '2019-03-01', [photo('a', LISBON)]),
        memory('n2', '2019-05-01', [photo('b', PORTO)]),
      ],
    },
    1: { moments: [memory('s1', '2019-04-01', [photo('c', LISBON)])] },
    2: { moments: [memory('h1', '2019-06-01', [photo('d', CAIRO_ROUGH)])] },
  };
}

// ---------------------------------------------------------------------------------------------
// One marker per entry of T028's own answer (FR-012).
// ---------------------------------------------------------------------------------------------

describe('one face marker per place entry, straight from `mapPlaces`', () => {
  it('draws exactly the entries `mapPlaces` gives, by key', () => {
    const byColumn = threePlaces();
    const media = mediaFor(byColumn);
    const tree = render({ shown: ALL_SHOWN, media });

    expect(markerIds(tree)).toEqual(
      mapPlaces({ shown: ALL_SHOWN, media }).map((place) => place.key),
    );
  });

  it('draws each marker at the coordinate the entry carries, never a derived one', () => {
    const byColumn = { 0: { moments: [memory('n1', '2019-03-01', [photo('a', LISBON)])] } };
    const tree = render({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(markers(tree)[0].props.coordinate).toEqual({
      latitude: LISBON.lat,
      longitude: LISBON.lng,
    });
  });

  it('draws nothing at all when there is no place to plot', () => {
    const byColumn = { 0: { moments: [memory('n1', '2019-03-01', [photo('a', null)])] } };

    expect(render({ shown: ALL_SHOWN, media: mediaFor(byColumn) }).toJSON()).toBeNull();
  });

  it('draws nothing for a place the viewer may not see -- FR-012\'s "no hidden place"', () => {
    const byColumn = { 0: { moments: [memory('n1', '2019-03-01', [photo('a', hidden('Home'))])] } };
    const tree = render({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(tree.toJSON()).toBeNull();
  });
});

describe('two people at one place (US5-1)', () => {
  it('keeps both faces visible, each shifted by its own entry\'s own offset', () => {
    const media = mediaFor(TOGETHER_AT_LISBON);
    const places = mapPlaces({ shown: ALL_SHOWN, media });
    const tree = render({ shown: ALL_SHOWN, media });

    expect(markers(tree)).toHaveLength(2);
    // Half a step either side of the real point, which is what `SAME_YEAR_MAP_OFFSET_STEP`'s own
    // symmetric arithmetic gives a pair -- asserted against the model, not against a figure
    // written again here.
    expect(places.map((place) => place.offset.x)).toEqual([
      -SAME_YEAR_MAP_OFFSET_STEP / 2,
      SAME_YEAR_MAP_OFFSET_STEP / 2,
    ]);
    expect(markers(tree).map((node) => node.props.centerOffset))
      .toEqual(places.map((place) => place.offset));
  });

  it('moves the marker itself, not just what is drawn in it', () => {
    // The whole point of `centerOffset`/`anchor` over a transform: two markers at one place must
    // not end up with the same frame, or one face cannot be tapped at all.
    const media = mediaFor(TOGETHER_AT_LISBON);
    const tree = render({ shown: ALL_SHOWN, media });
    const [left, right] = markers(tree);

    expect(left.props.anchor.x).toBeGreaterThan(0.5);
    expect(right.props.anchor.x).toBeLessThan(0.5);
    expect(left.props.anchor.x).toBeLessThanOrEqual(1);
    expect(right.props.anchor.x).toBeGreaterThanOrEqual(0);
  });

  it('names the place once for the place, not once for each face', () => {
    // The approved prototype draws one `span.pl` under each pin however many faces are in it,
    // and a name is far wider than a face: a marker carrying one spans its whole group.
    const tree = render({ shown: ALL_SHOWN, media: mediaFor(TOGETHER_AT_LISBON) });

    expect(allWith(tree, 'same-year-map-place')).toHaveLength(1);
    expect(allWith(tree, 'same-year-map-place')[0].props.children).toBe('Lisbon');
  });

  it('keeps the named marker under the others, so every face keeps a region of its own', () => {
    const media = mediaFor(TOGETHER_AT_LISBON);
    const tree = render({ shown: ALL_SHOWN, media });
    const named = markers(tree).filter(
      (node) => node.findAll((inner) => inner.props?.testID === 'same-year-map-place').length > 0,
    );
    const faceOnly = markers(tree).filter((node) => !named.includes(node));

    expect(named).toHaveLength(1);
    expect(named[0].props.zIndex).toBeLessThan(faceOnly[0].props.zIndex);
  });

  it('still says its own place to a screen reader on every face of the group', () => {
    // What the single visible label costs a sighted reader is nothing; what it would cost a
    // reader who cannot see the map is everything, so each marker says its place itself.
    const tree = render({ shown: ALL_SHOWN, media: mediaFor(TOGETHER_AT_LISBON) });

    for (const marker of markers(tree)) {
      expect(marker.props.accessibilityLabel).toContain('Lisbon');
    }
  });

  it('still draws both at the real coordinate -- the shift is on the screen, not on the map', () => {
    const tree = render({ shown: ALL_SHOWN, media: mediaFor(TOGETHER_AT_LISBON) });

    for (const marker of markers(tree)) {
      expect(marker.props.coordinate).toEqual({ latitude: LISBON.lat, longitude: LISBON.lng });
    }
  });
});

// ---------------------------------------------------------------------------------------------
// "It MUST say whose each place is" (FR-012, SC-001).
// ---------------------------------------------------------------------------------------------

describe('saying whose each place is, and where it is', () => {
  it('draws the place name under the face', () => {
    const byColumn = { 0: { moments: [memory('n1', '2019-03-01', [photo('a', LISBON)])] } };
    const tree = render({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(texts(tree)).toContain('Lisbon');
  });

  it('says whose the place is without a tap, for a screen reader too', () => {
    const byColumn = { 0: { moments: [memory('n1', '2019-03-01', [photo('a', LISBON)])] } };
    const tree = render({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(markers(tree)[0].props.accessibilityLabel).toContain('Nadia');
    expect(markers(tree)[0].props.accessibilityLabel).toContain('Lisbon');
  });
});

// ---------------------------------------------------------------------------------------------
// "Tapping a face MUST make that person's photo from there the shown one" (FR-012, US5-2).
// ---------------------------------------------------------------------------------------------

describe('tapping a face', () => {
  it("reports that person's own photo from that place, by T014's selection", () => {
    const byColumn = {
      0: { moments: [memory('n1', '2019-03-01', [photo('a', LISBON)])] },
      1: { moments: [memory('s1', '2019-04-01', [photo('c', PORTO)])] },
    };
    const media = mediaFor(byColumn);
    const places = mapPlaces({ shown: ALL_SHOWN, media });
    const onSelectPhoto = jest.fn();
    const tree = render({ shown: ALL_SHOWN, media, onSelectPhoto });

    const sami = places.findIndex((place) => place.column === 1);
    act(() => {
      markers(tree)[sami].props.onPress();
    });

    expect(onSelectPhoto).toHaveBeenCalledWith(1, places[sami].mediaKey);
  });

  it('is a no-op rather than a crash with nothing listening', () => {
    const byColumn = { 0: { moments: [memory('n1', '2019-03-01', [photo('a', LISBON)])] } };
    const tree = render({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(() => act(() => markers(tree)[0].props.onPress())).not.toThrow();
  });
});

// ---------------------------------------------------------------------------------------------
// "that place is marked" (US5-2).
// ---------------------------------------------------------------------------------------------

describe("the shown photo's own place", () => {
  it('is marked, and only that one of the entries', () => {
    const byColumn = threePlaces();
    const media = mediaFor(byColumn);
    const places = mapPlaces({ shown: ALL_SHOWN, media });
    const porto = places.find((place) => place.name === 'Porto');
    const tree = render({
      shown: ALL_SHOWN,
      media,
      currentColumn: porto.column,
      currentKey: porto.mediaKey,
    });

    expect(allWith(tree, 'same-year-map-face-current')).toHaveLength(1);
    expect(allWith(tree, 'same-year-map-face')).toHaveLength(places.length - 1);
  });

  it('marks the place of whichever photo is shown, not merely the first of the person', () => {
    const byColumn = threePlaces();
    const media = mediaFor(byColumn);
    const places = mapPlaces({ shown: ALL_SHOWN, media });
    const lisbonOfNadia = places.find((place) => place.column === 0 && place.name === 'Lisbon');
    const tree = render({
      shown: ALL_SHOWN,
      media,
      currentColumn: 0,
      currentKey: lisbonOfNadia.mediaKey,
    });

    const marked = startingWith(tree, 'same-year-map-marker-').filter(
      (node) => node.findAll((inner) => inner.props?.testID === 'same-year-map-face-current')
        .length > 0,
    );
    expect(marked.map((node) => node.props.testID)).toEqual([
      `same-year-map-marker-${lisbonOfNadia.key}`,
    ]);
  });

  it('marks nobody\'s place when the shown photo has none', () => {
    const byColumn = threePlaces();
    const tree = render({
      shown: ALL_SHOWN,
      media: mediaFor(byColumn),
      currentColumn: 0,
      currentKey: 'a key no item has',
    });

    expect(allWith(tree, 'same-year-map-face-current')).toHaveLength(0);
  });

  it('does not mark another person\'s marker at the very same place', () => {
    // Two people at Lisbon: the mark belongs to whoever's photo is shown, never to the place.
    const media = mediaFor(TOGETHER_AT_LISBON);
    const places = mapPlaces({ shown: ALL_SHOWN, media });
    const sami = places.find((place) => place.column === 1);
    const tree = render({ shown: ALL_SHOWN, media, currentColumn: 1, currentKey: sami.mediaKey });

    expect(allWith(tree, 'same-year-map-face-current')).toHaveLength(1);
    expect(allWith(tree, 'same-year-map-face')).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------------------------
// "show a roughly known place as an area" (FR-012, US5-3).
// ---------------------------------------------------------------------------------------------

describe('a place the viewer may only see roughly', () => {
  it('is drawn as a circle round the face, not as a point', () => {
    const byColumn = { 2: { moments: [memory('h1', '2019-06-01', [photo('d', CAIRO_ROUGH)])] } };
    const tree = render({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(allWith(tree, 'same-year-map-area')).toHaveLength(1);
  });

  it('is labelled as an area, saying whose it is', () => {
    const byColumn = { 2: { moments: [memory('h1', '2019-06-01', [photo('d', CAIRO_ROUGH)])] } };
    const tree = render({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    const note = allWith(tree, 'same-year-map-area-note')[0];
    expect(note).toBeDefined();
    expect(texts(note).join(' ')).toContain('Hana');
  });

  it('says so to a screen reader as well as on the map', () => {
    const byColumn = { 2: { moments: [memory('h1', '2019-06-01', [photo('d', CAIRO_ROUGH)])] } };
    const tree = render({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(markers(tree)[0].props.accessibilityLabel)
      .toContain(TIMELINE_MAP_APPROXIMATE_AREA_TEXT);
  });

  it('draws no circle round a place the viewer may see exactly', () => {
    const byColumn = { 0: { moments: [memory('n1', '2019-03-01', [photo('a', LISBON)])] } };
    const tree = render({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(allWith(tree, 'same-year-map-area')).toHaveLength(0);
    expect(allWith(tree, 'same-year-map-area-note')).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------------------------
// "The map can be moved and zoomed" (research R10), and where it opens.
// ---------------------------------------------------------------------------------------------

describe('moving and zooming', () => {
  it('takes the reader\'s own pan and pinch, so faces close together can be pulled apart', () => {
    const byColumn = threePlaces();
    const tree = render({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(mapView(tree).props.scrollEnabled).toBe(true);
    expect(mapView(tree).props.zoomEnabled).toBe(true);
  });

  it('opens on a region fitted to every place, and never pulls the reader back to it', () => {
    const byColumn = threePlaces();
    const tree = render({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    // `initialRegion`, not `region`: a controlled region would snap the map back to the middle
    // the moment the reader dragged it.
    expect(mapView(tree).props.region).toBeUndefined();
    expect(mapView(tree).props.initialRegion.latitudeDelta).toBeGreaterThan(0);
    expect(mapView(tree).props.initialRegion.longitudeDelta).toBeGreaterThan(0);
  });

  it('opens wider on places far apart than on one place', () => {
    const far = render({
      shown: ALL_SHOWN,
      media: mediaFor({
        0: { moments: [memory('n1', '2019-03-01', [photo('a', LISBON)])] },
        2: { moments: [memory('h1', '2019-06-01', [photo('d', CAIRO_ROUGH)])] },
      }),
    });
    const tight = render({
      shown: ALL_SHOWN,
      media: mediaFor({ 0: { moments: [memory('n1', '2019-03-01', [photo('a', LISBON)])] } }),
    });

    expect(mapView(far).props.initialRegion.longitudeDelta)
      .toBeGreaterThan(mapView(tight).props.initialRegion.longitudeDelta);
  });

  it('refits when the set of places itself changes', () => {
    // A different month, or a different person, is a different map -- and `initialRegion` is read
    // once per mounted map, so the view has to be remounted for it to be read again.
    const one = { 0: { moments: [memory('n1', '2019-03-01', [photo('a', LISBON)])] } };
    const two = {
      0: {
        moments: [
          memory('n1', '2019-03-01', [photo('a', LISBON)]),
          memory('n2', '2019-05-01', [photo('b', PORTO)]),
        ],
      },
    };
    const tree = render({ shown: ALL_SHOWN, media: mediaFor(one) });
    const before = mapView(tree).props.initialRegion;

    act(() => {
      tree.update(<SameYearMap shown={ALL_SHOWN} media={mediaFor(two)} />);
    });

    expect(mapView(tree).props.initialRegion.longitudeDelta)
      .not.toBe(before.longitudeDelta);
  });
});

// ---------------------------------------------------------------------------------------------
// "faces drawn once their pictures have loaded".
// ---------------------------------------------------------------------------------------------

describe('waiting for the faces themselves', () => {
  const withFaces = () => ({
    shown: [at(0, { ...NADIA, avatar: 'https://cdn/nadia.jpg' }), at(1, SAMI)],
    media: mediaFor(
      {
        0: { moments: [memory('n1', '2019-03-01', [photo('a', LISBON)])] },
        1: { moments: [memory('s1', '2019-04-01', [photo('c', PORTO)])] },
      },
      [at(0, NADIA), at(1, SAMI)],
    ),
  });

  it('draws no marker until every face picture has loaded', () => {
    const tree = render(withFaces());

    expect(markers(tree)).toHaveLength(0);
    expect(mapView(tree)).toBeDefined();
  });

  it('draws them all once the pictures are in', () => {
    const tree = render(withFaces());
    const loading = startingWith(tree, 'same-year-map-preload-');

    expect(loading).toHaveLength(1);
    act(() => {
      loading[0].props.onLoad();
    });

    expect(markers(tree)).toHaveLength(2);
  });

  it('draws them anyway when a picture cannot be loaded at all', () => {
    // Fail open to the initials `Avatar` already falls back to: a face that will never load must
    // not leave the whole map empty.
    const tree = render(withFaces());

    act(() => {
      startingWith(tree, 'same-year-map-preload-')[0].props.onError();
    });

    expect(markers(tree)).toHaveLength(2);
  });

  it('waits for nothing when nobody has a picture', () => {
    const byColumn = threePlaces();
    const tree = render({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(startingWith(tree, 'same-year-map-preload-')).toHaveLength(0);
    expect(markers(tree).length).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------------------------
// FR-017: "the map limited to that person". A property of what it is given, not a rule of its own.
// ---------------------------------------------------------------------------------------------

describe('limited to one person when one is shown alone (FR-017)', () => {
  it('draws only that person\'s places, given `shownColumns`\' own collapsed answer', () => {
    const columns = [NADIA, SAMI, HANA];
    const byColumn = threePlaces();
    // The media is the page's own, built over *every* chosen person -- the row-wide map
    // `SameYearPhotos.js` holds -- so this is exactly the leak FR-017 forbids, if the shown set
    // were the wrong one.
    const media = mediaFor(byColumn);
    const alone = shownColumns(columns, [true, true, true], 1);
    const tree = render({ shown: alone, media });

    expect(alone.map((entry) => entry.column)).toEqual([1]);
    expect(markerIds(tree).every((id) => id.startsWith('1::'))).toBe(true);
    expect(markers(tree)).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------------------------
// The web sibling.
// ---------------------------------------------------------------------------------------------

describe('its web sibling', () => {
  it('draws nothing at all when there is no place either', async () => {
    expect((await mountWeb({ shown: ALL_SHOWN, media: {} })).toJSON()).toBeNull();
  });

  it('says why there is no map, rather than an empty frame', async () => {
    const byColumn = threePlaces();
    const tree = await mountWeb({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(allWith(tree, 'same-year-map-unsupported')[0].props.children).toBe(
      'The map is only available on iOS and Android.',
    );
  });

  it('still names the shown photo\'s own place, and whose it is', async () => {
    const byColumn = threePlaces();
    const media = mediaFor(byColumn);
    const porto = mapPlaces({ shown: ALL_SHOWN, media }).find((place) => place.name === 'Porto');
    const tree = await mountWeb({
      shown: ALL_SHOWN,
      media,
      currentColumn: porto.column,
      currentKey: porto.mediaKey,
    });

    expect(texts(tree).join(' · ')).toContain('Porto');
    expect(texts(tree).join(' · ')).toContain('Nadia');
  });

  it('draws no map view at all', async () => {
    const tree = await mountWeb({ shown: ALL_SHOWN, media: mediaFor(threePlaces()) });

    expect(allWith(tree, 'same-year-map-view')).toHaveLength(0);
    expect(markers(tree)).toHaveLength(0);
  });

  it('reserves the same height as the native file', () => {
    expect(WEB_HEIGHT).toBe(SAME_YEAR_MAP_HEIGHT);
  });

  it('does not import the native-only module', () => {
    // As `YearMap.test.js` asserts on its own web sibling: a mocked `react-native-maps` loads
    // fine under jest and would hide exactly the import that breaks the web bundle, so this is
    // checked against the file's own source rather than against a mock.
    const source = fs.readFileSync(path.join(__dirname, '..', 'SameYearMap.web.js'), 'utf8');

    expect(source).not.toMatch(/['"]react-native-maps(\/|['"])/);
  });
});
