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

import SameYearMap, {
  MARKER_BOX_REACHES,
  SAME_YEAR_MAP_HEIGHT,
  faceLayout,
  labelLayout,
} from '../SameYearMap';
import SameYearMapWeb, { SAME_YEAR_MAP_HEIGHT as WEB_HEIGHT } from '../SameYearMap.web';
import {
  SAME_YEAR_MAP_OFFSET_STEP,
  SameYearMapShape,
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

/** All three of them at the very same place -- the configuration whose *middle* face was the one
 * that could not be tapped, because it was the one carrying the place name. */
const THREE_AT_LISBON = {
  0: { moments: [memory('n1', '2019-03-01', [photo('a', LISBON)])] },
  1: { moments: [memory('s1', '2019-04-01', [photo('c', LISBON)])] },
  2: { moments: [memory('h1', '2019-05-01', [photo('d', LISBON)])] },
};

/** Two of them at one place the viewer may see only roughly -- the other configuration, and the
 * likelier of the two: a coarsened point is shared more easily than an exact one. */
const TWO_AT_CAIRO = {
  0: { moments: [memory('n1', '2019-03-01', [photo('a', CAIRO_ROUGH)])] },
  1: { moments: [memory('s1', '2019-04-01', [photo('c', CAIRO_ROUGH)])] },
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
    // The *step* is this file's own, which T028 invites it to be ("T029 is the file that knows how
    // wide a face actually is"): never narrower than a face, or one face lands inside another's
    // touch frame. So the markers are asserted against this file's own arithmetic, and the two
    // faces against each other -- symmetric about the real point, a whole step apart.
    expect(markers(tree).map((node) => node.props.centerOffset))
      .toEqual(places.map((place) => faceLayout(place, MARKER_BOX_REACHES).centerOffset));

    const [left, right] = places.map((place) => faceLayout(place, MARKER_BOX_REACHES).face);
    expect((left.left + left.right) / 2).toBe(-(right.left + right.right) / 2);
    expect((right.left + right.right) / 2 - (left.left + left.right) / 2)
      .toBeGreaterThanOrEqual(left.right - left.left);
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

  it('draws the place\'s words in a marker of their own, under every face', () => {
    // The fix for the first build's defect: a label is nearly three times wider than a face, so
    // while it was drawn *inside* one of the faces' markers that marker's touch frame spanned the
    // whole group. Its own marker carries it instead, below them and under them.
    const media = mediaFor(TOGETHER_AT_LISBON);
    const tree = render({ shown: ALL_SHOWN, media });
    const labels = startingWith(tree, 'same-year-map-label-');

    expect(labels).toHaveLength(1);
    expect(texts(labels[0])).toContain('Lisbon');
    // No marker carrying a face carries the words as well -- an `Avatar`'s own initials are all
    // the words a face marker has in it.
    for (const marker of markers(tree)) {
      expect(texts(marker)).not.toContain('Lisbon');
      expect(labels[0].props.zIndex).toBeLessThan(marker.props.zIndex);
    }
  });

  it('leaves the label out of the tap and out of a screen reader', () => {
    // It says nothing a face does not already say in its own accessibility label, and tapping
    // words is not what FR-012 asks for ("Tapping a face MUST ...").
    const onSelectPhoto = jest.fn();
    const tree = render({ shown: ALL_SHOWN, media: mediaFor(TOGETHER_AT_LISBON), onSelectPhoto });
    const label = startingWith(tree, 'same-year-map-label-')[0];

    expect(label.props.onPress).toBeUndefined();
    expect(label.props.accessible).toBe(false);
    expect(label.props.accessibilityLabel).toBeUndefined();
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
// The width/step rule: no face inside another marker's frame.
//
// A marker's touch frame is its whole view, transparent room and all, and the two engines choose
// between overlapping frames differently -- by `zIndex` on Google Maps, and by nothing this file
// can set on Apple Maps, where UIKit hit-tests an annotation view by the order its subviews
// happen to be in. The first build set each marker's width by what it *contained* (a place name
// made it 92 points wide against a 28-point step) and its order by the same thing, and two
// configurations came out with a face wholly inside a higher neighbour's frame: the middle of
// three at one exact place, and either of two at one rough place.
//
// Everything below is arithmetic on the frames `faceLayout` and `labelLayout` compute, which is
// what the component is asserted to render. No device can be asked here whether a tap lands --
// but a frame that swallows a face whole is a layout sum, and it can be ruled out.
// ---------------------------------------------------------------------------------------------

/** One place's group of entries, as `mapPlaces` builds one. Tied to the real thing by its own
 * test below, so a change in the model's arithmetic cannot leave this fixture behind. */
const groupOf = (count, shape) => Array.from({ length: count }, (_, index) => ({
  shape,
  offsetIndex: index,
  offsetCount: count,
  offset: { x: (index - (count - 1) / 2) * SAME_YEAR_MAP_OFFSET_STEP, y: 0 },
}));

/** `spans` with `hole` taken out of them. Touching at a single point is not an overlap: two
 * frames that share an edge each keep the whole of their own side of it. */
const without = (spans, hole) => spans.flatMap(([from, to]) => [
  [from, Math.min(to, hole[0])],
  [Math.max(from, hole[1]), to],
].filter(([a, b]) => b > a));

const widthOf = (spans) => spans.reduce((total, [from, to]) => total + (to - from), 0);

/** How much of one face is left to tap: its own content, less the frame of every marker the
 * engine may hit-test above it. A tie in `zIndex` counts as "may be above", since the order of
 * markers with equal `zIndex` is documented as arbitrary. */
const tappableWidth = (layouts, index) => {
  const mine = layouts[index];
  let open = [[mine.face.left, mine.face.right]];
  layouts.forEach((other, at) => {
    if (at === index || other.zIndex < mine.zIndex) return;
    open = without(open, [other.frame.left, other.frame.right]);
  });
  return widthOf(open);
};

const ENGINES = [
  ['Apple Maps, whose boxes are exactly their content', false],
  ['Google Maps, whose boxes reach back to the coordinate', true],
];

describe('the width/step rule: no face inside another marker\'s frame', () => {
  it('builds its group fixture exactly as `mapPlaces` builds a real one', () => {
    // Three people at one exact place, and two at one rough place, through the real model.
    const exactly = mapPlaces({ shown: ALL_SHOWN, media: mediaFor(THREE_AT_LISBON) });
    const roughly = mapPlaces({ shown: ALL_SHOWN, media: mediaFor(TWO_AT_CAIRO) });
    const shapeOf = (places) => places.map((place) => place.shape);
    const rowOf = (places) => places.map(({ offsetIndex, offsetCount, offset }) => ({
      offsetIndex, offsetCount, offset,
    }));

    expect(shapeOf(exactly)).toEqual(shapeOf(groupOf(3, SameYearMapShape.PIN)));
    expect(rowOf(exactly)).toEqual(rowOf(groupOf(3, SameYearMapShape.PIN)));
    expect(shapeOf(roughly)).toEqual(shapeOf(groupOf(2, SameYearMapShape.AREA)));
    expect(rowOf(roughly)).toEqual(rowOf(groupOf(2, SameYearMapShape.AREA)));
  });

  for (const [engine, reach] of ENGINES) {
    for (const shape of [SameYearMapShape.PIN, SameYearMapShape.AREA]) {
      for (const count of [1, 2, 3, 4, 5]) {
        it(`leaves each of ${count} at one ${shape} place tappable over its whole face, on `
          + `${engine}`, () => {
          const layouts = groupOf(count, shape).map((place) => faceLayout(place, reach));

          // The sideways arithmetic below is sound only because a group's faces share one
          // up-and-down span -- the shape belongs to the place, so every face of it is one size.
          for (const layout of layouts) {
            expect(layout.frame.top).toBe(layouts[0].frame.top);
            expect(layout.frame.bottom).toBe(layouts[0].frame.bottom);
          }

          layouts.forEach((layout, index) => {
            expect(layout.face.right - layout.face.left).toBe(layout.content);
            expect(tappableWidth(layouts, index)).toBe(layout.content);
          });
        });
      }
    }
  }

  it('is what the step rule buys: a step never narrower than a face', () => {
    for (const shape of [SameYearMapShape.PIN, SameYearMapShape.AREA]) {
      const [first, second] = groupOf(2, shape).map((place) => faceLayout(place, false));
      const step = (second.face.left + second.face.right) / 2
        - (first.face.left + first.face.right) / 2;

      expect(step).toBeGreaterThanOrEqual(first.content);
      expect(step).toBeGreaterThanOrEqual(SAME_YEAR_MAP_OFFSET_STEP);
    }
  });

  it('asks Google Maps for no anchor it cannot honour, so nothing is ever clamped', () => {
    // The anchor is "the continuous space [0, 1] x [0, 1]" of the marker's own image, and a
    // fraction outside it is not honoured. The first build let the offset exceed the marker's own
    // width, which clamped three or more people closer together on Android than on iOS.
    for (const shape of [SameYearMapShape.PIN, SameYearMapShape.AREA]) {
      for (const count of [1, 2, 3, 4, 5]) {
        for (const place of groupOf(count, shape)) {
          const layout = faceLayout(place, true);

          expect(layout.anchor.x).toBeGreaterThanOrEqual(0);
          expect(layout.anchor.x).toBeLessThanOrEqual(1);
          expect(layout.anchor.y).toBeGreaterThanOrEqual(0);
          expect(layout.anchor.y).toBeLessThanOrEqual(1);
          // And the anchor really is the real point: the fraction of the box the coordinate sits at.
          expect(layout.frame.left + layout.anchor.x * layout.width).toBeCloseTo(0, 10);
        }
      }
    }
  });

  it('puts every face in the same place on both engines, to the point', () => {
    for (const shape of [SameYearMapShape.PIN, SameYearMapShape.AREA]) {
      for (const count of [1, 2, 3, 4, 5]) {
        for (const place of groupOf(count, shape)) {
          expect(faceLayout(place, true).face).toEqual(faceLayout(place, false).face);
        }
      }
    }
  });

  it('orders the touch stack by where a face is, never by what it carries', () => {
    // The only order that can work on Google Maps: a box reaches *inward* to the coordinate, so
    // the marker whose empty room covers its neighbour is always the outer one.
    const layouts = groupOf(5, SameYearMapShape.PIN).map((place) => faceLayout(place, true));
    const middle = (layout) => Math.abs((layout.face.left + layout.face.right) / 2);

    for (const layout of layouts) {
      for (const other of layouts) {
        if (middle(other) <= middle(layout)) continue;
        expect(other.zIndex).toBeLessThan(layout.zIndex);
      }
    }
  });

  it('keeps a place\'s words out of its faces\' way, on both engines', () => {
    for (const shape of [SameYearMapShape.PIN, SameYearMapShape.AREA]) {
      for (const [, reach] of ENGINES) {
        const group = groupOf(3, shape);
        const faces = group.map((place) => faceLayout(place, reach));
        // A name, and -- at a rough place -- a line each for the three people there.
        const label = labelLayout(group[0], shape === SameYearMapShape.AREA ? 4 : 1, reach);

        for (const face of faces) {
          // Under every one of them, so `zIndex` decides nothing a reader can see.
          expect(label.zIndex).toBeLessThan(face.zIndex);
          // And the words themselves are below every face, whichever box the engine gets.
          expect(label.label.top).toBeGreaterThan(face.frame.bottom);
          expect(label.label.top).toBeGreaterThan(face.face.bottom);
        }

        // On Apple Maps, where this file cannot set the order, the frames do not even meet.
        if (!reach) {
          for (const face of faces) expect(label.frame.top).toBeGreaterThan(face.frame.bottom);
        }
      }
    }
  });

  it('draws the markers this arithmetic describes, and not some second idea of it', () => {
    const media = mediaFor(THREE_AT_LISBON);
    const places = mapPlaces({ shown: ALL_SHOWN, media });
    const tree = render({ shown: ALL_SHOWN, media });

    expect(markers(tree)).toHaveLength(3);
    markers(tree).forEach((node, index) => {
      const layout = faceLayout(places[index], MARKER_BOX_REACHES);

      expect(node.props.centerOffset).toEqual(layout.centerOffset);
      expect(node.props.anchor).toEqual(layout.anchor);
      expect(node.props.zIndex).toBe(layout.zIndex);
    });

    const label = startingWith(tree, 'same-year-map-label-')[0];
    expect(label.props.zIndex)
      .toBe(labelLayout(places[0], 1, MARKER_BOX_REACHES).zIndex);
  });

  it('leaves the middle of three at one exact place tappable -- the first reported case', () => {
    // The middle entry was the one carrying the place name, so it was 92 points wide with the
    // *lowest* `zIndex`, while its two 34-point neighbours were above it. Their own offsets were
    // clamped to the edges of their boxes, which put the two of them over the whole of the middle
    // face: a person at a place, drawn, with no tap anywhere on them.
    const places = mapPlaces({ shown: ALL_SHOWN, media: mediaFor(THREE_AT_LISBON) });

    expect(places).toHaveLength(3);
    for (const [, reach] of ENGINES) {
      const layouts = places.map((place) => faceLayout(place, reach));
      const middle = 1;

      expect(tappableWidth(layouts, middle)).toBe(layouts[middle].content);
      expect(layouts[middle].zIndex).toBeGreaterThan(layouts[0].zIndex);
      expect(layouts[middle].zIndex).toBeGreaterThan(layouts[2].zIndex);
    }
  });

  it('leaves both of two at one rough place tappable -- the second reported case', () => {
    // Every marker of a rough place carried its own "about here", so every one of them was 92
    // points wide against a pair's 28-point separation: the first person's face fell wholly
    // inside the second's frame, on both engines at once.
    const places = mapPlaces({ shown: ALL_SHOWN, media: mediaFor(TWO_AT_CAIRO) });

    expect(places).toHaveLength(2);
    expect(places.map((place) => place.shape)).toEqual([
      SameYearMapShape.AREA,
      SameYearMapShape.AREA,
    ]);
    for (const [, reach] of ENGINES) {
      const layouts = places.map((place) => faceLayout(place, reach));

      expect(tappableWidth(layouts, 0)).toBe(layouts[0].content);
      expect(tappableWidth(layouts, 1)).toBe(layouts[1].content);
      // Neither face is inside the other's frame at all -- the containment the review found.
      for (const [mine, theirs] of [[0, 1], [1, 0]]) {
        const face = layouts[mine].face;
        const frame = layouts[theirs].frame;
        expect(face.left >= frame.left && face.right <= frame.right).toBe(false);
      }
    }
  });

  it('says whose a shared rough place is once for each of them, never twice over', () => {
    // The old per-face note drew one "· about here" per person at the same height, so two notes
    // printed over each other. One label, one line each.
    const tree = render({ shown: ALL_SHOWN, media: mediaFor(TWO_AT_CAIRO) });
    const label = startingWith(tree, 'same-year-map-label-')[0];
    const notes = allWith(tree, 'same-year-map-area-note');

    expect(startingWith(tree, 'same-year-map-label-')).toHaveLength(1);
    expect(notes).toHaveLength(2);
    // Fix round 1 (final review, Minor 3): Nadia is the reader (`isSelf`), so her own line reads
    // "You" -- T030's convention, which this file was built just before and so missed. Sami is
    // somebody else and keeps his recorded name, which is what makes the two halves one rule.
    expect(texts(label).join(' | ')).toContain('You');
    expect(texts(label).join(' | ')).not.toContain('Nadia');
    expect(texts(label).join(' | ')).toContain('Sami');
    expect(texts(label).join(' | ')).toContain('Cairo');
    // Each note is a line of the one label, so the two cannot land on top of one another.
    const layout = labelLayout(
      mapPlaces({ shown: ALL_SHOWN, media: mediaFor(TWO_AT_CAIRO) })[0],
      3,
      MARKER_BOX_REACHES,
    );
    expect(layout.label.bottom - layout.label.top).toBeGreaterThan(0);
    expect(layout.height).toBeGreaterThanOrEqual(layout.label.bottom - layout.label.top);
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

    // Fix round 1 (final review, Minor 3): a screen reader on the reader's own face says "You",
    // not the reader's recorded name -- the same words every other surface of this feature uses.
    expect(markers(tree)[0].props.accessibilityLabel).toContain('You');
    expect(markers(tree)[0].props.accessibilityLabel).not.toContain('Nadia');
    expect(markers(tree)[0].props.accessibilityLabel).toContain('Lisbon');
  });

  it('still says a relative\'s own recorded name, and keeps it on the face itself', () => {
    // The other half of Minor 3, so the fix cannot have become "say You about everybody": Sami is
    // not the reader, and the `Avatar` keeps the *real* name even for the reader, because its
    // initial comes from the string it is handed and "You" is nobody's initial.
    const byColumn = { 1: { moments: [memory('s1', '2019-03-01', [photo('a', LISBON)])] } };
    const tree = render({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(markers(tree)[0].props.accessibilityLabel).toContain('Sami');

    const readerTree = render({
      shown: ALL_SHOWN,
      media: mediaFor({ 0: { moments: [memory('n1', '2019-03-01', [photo('a', LISBON)])] } }),
    });
    const avatars = readerTree.root.findAll(
      (n) => typeof n.type !== 'string' && n.props?.name !== undefined && n.props?.size !== undefined,
      { deep: false },
    );
    expect(avatars.some((a) => a.props.name === 'Nadia')).toBe(true);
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
// 041 T003, FR-005: "each map place" shows the year beside it -- a brand new capability (no
// `year` prop existed on this file before this task), so Same year's own caller passes nothing
// and nothing changes, while a caller giving each person their own year (Same age's own case,
// once it exists) is honoured per place.
// ---------------------------------------------------------------------------------------------

describe("041 T003: a caller's own year beside each map place (yearOf)", () => {
  it('draws no year line at all when nothing is given -- Same year\'s own case, unchanged', () => {
    const tree = render({ shown: ALL_SHOWN, media: mediaFor(threePlaces()) });

    expect(allWith(tree, 'same-year-map-place-year')).toHaveLength(0);
  });

  it("draws each place's own person's own year, which can differ from the next place's", () => {
    const byColumn = threePlaces();
    const media = mediaFor(byColumn);
    const years = { 0: '2022', 1: '1993', 2: '1966' };
    const tree = render({
      shown: ALL_SHOWN,
      media,
      yearOf: (person) => years[ALL_SHOWN.find((entry) => entry.person === person)?.column],
    });

    const lines = allWith(tree, 'same-year-map-place-year').map((node) => node.props.children);
    // `threePlaces()` gives Nadia two places (Lisbon, Porto), and Sami and Hana one each -- so
    // Nadia's own year appears twice over, and Sami's and Hana's each once, never mixed up with
    // one another's.
    expect(lines.filter((line) => line === '2022')).toHaveLength(2);
    expect(lines.filter((line) => line === '1993')).toHaveLength(1);
    expect(lines.filter((line) => line === '1966')).toHaveLength(1);
  });

  it('draws nothing extra for a place whose person the caller answers nothing for', () => {
    const byColumn = { 0: { moments: [memory('n1', '2019-03-01', [photo('a', LISBON)])] } };
    const tree = render({
      shown: ALL_SHOWN,
      media: mediaFor(byColumn),
      yearOf: () => '',
    });

    expect(allWith(tree, 'same-year-map-place-year')).toHaveLength(0);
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
    // Fix round 1 (final review, Minor 3): the web sibling draws no `Avatar` at all, so every
    // name in it is one a person reads -- "You" for the reader, as on the native file.
    expect(texts(tree).join(' · ')).toContain('You');
    expect(texts(tree).join(' · ')).not.toContain('Nadia');
  });

  it('draws no map view at all', async () => {
    const tree = await mountWeb({ shown: ALL_SHOWN, media: mediaFor(threePlaces()) });

    expect(allWith(tree, 'same-year-map-view')).toHaveLength(0);
    expect(markers(tree)).toHaveLength(0);
  });

  it('041 T003: draws no year line at all when nothing is given, unchanged from before', async () => {
    const byColumn = threePlaces();
    const media = mediaFor(byColumn);
    const porto = mapPlaces({ shown: ALL_SHOWN, media }).find((place) => place.name === 'Porto');
    const tree = await mountWeb({
      shown: ALL_SHOWN, media, currentColumn: porto.column, currentKey: porto.mediaKey,
    });

    expect(allWith(tree, 'same-year-map-year')).toHaveLength(0);
  });

  it("041 T003: draws the shown photo's own person's own year when the caller gives one", async () => {
    const byColumn = threePlaces();
    const media = mediaFor(byColumn);
    const porto = mapPlaces({ shown: ALL_SHOWN, media }).find((place) => place.name === 'Porto');
    const tree = await mountWeb({
      shown: ALL_SHOWN,
      media,
      currentColumn: porto.column,
      currentKey: porto.mediaKey,
      yearOf: () => '2022',
    });

    expect(allWith(tree, 'same-year-map-year')[0].props.children).toBe('2022');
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
