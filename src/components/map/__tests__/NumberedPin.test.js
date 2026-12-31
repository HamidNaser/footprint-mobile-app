/**
 * NumberedPin (013 T043) -- one marker on the map under a memory.
 *
 * A pin stands for a *group* of pieces: the pieces whose coordinates round to the same
 * 5-decimal key (about a metre) share one marker, and a lone piece is simply a group of one
 * (FR-023, research R10). So the pin is given `numbers` and nothing else decides what it is:
 * one number draws that number, several draw how many pieces are there, and a press hands the
 * whole group back, because tapping a merged marker highlights all of its pieces (FR-025).
 *
 * The coordinate test below is the one with teeth. `lat: 0` and `lng: 0` are real places -- the
 * equator and the prime meridian -- and `EntryMarker` on `release/1.0` drops a marker whose
 * latitude is falsy (`:182`), which silently loses a memory made on either line. This pin
 * tests with `== null` instead, so only a missing coordinate is missing.
 *
 * `react-native-maps` is native and cannot load under jest, so it is mocked to a string
 * element the way `EntryMarker.test.js` mocks it; the props the real `Marker` would receive
 * are then readable on the tree.
 */
import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { StyleSheet } from 'react-native';

jest.mock('react-native-maps', () => ({ Marker: 'Marker' }));

import NumberedPin, { PIN_COLOURS } from '../NumberedPin';

global.IS_REACT_ACT_ENVIRONMENT = true;

const render = (props) => {
  let tree;
  act(() => {
    tree = renderer.create(<NumberedPin numbers={[1]} kind="text" lat={51.5} lng={-0.14} {...props} />);
  });
  return tree;
};

const marker = (tree) => tree.root.findByType('Marker');
const bubbleStyle = (tree) =>
  StyleSheet.flatten(tree.root.findByProps({ testID: 'numbered-pin' }).props.style);
const label = (tree) => tree.root.findByProps({ testID: 'numbered-pin-label' }).props.children;

describe('a single pin', () => {
  it('shows its number', () => {
    expect(label(render({ numbers: [3] }))).toBe('3');
  });

  it('sits exactly on its coordinate', () => {
    expect(marker(render({ lat: 51.5009123, lng: -0.1420456 })).props.coordinate).toEqual({
      latitude: 51.5009123,
      longitude: -0.1420456,
    });
  });

  it('never repaints itself: there is nothing in it that arrives late', () => {
    // A native marker snapshots its view. A number and a colour are both known at render
    // time, so unlike a photo marker this one is settled from the start.
    expect(marker(render({})).props.tracksViewChanges).toBe(false);
  });
});

describe('a pin is coloured by its kind', () => {
  // The four kinds of piece, in the prototype's colours, which its map legend reads
  // "Note | Voice | Photo | Video". The kind names are the stored ones (`audio`, not `voice`).
  it.each([
    ['text', '#4361ee'],
    ['audio', '#8e44ad'],
    ['photo', '#2f9e6e'],
    ['video', '#c27c0e'],
  ])('%s pieces are %s', (kind, colour) => {
    expect(PIN_COLOURS[kind]).toBe(colour);
    expect(bubbleStyle(render({ kind })).backgroundColor).toBe(colour);
  });

  it('a kind it does not know still draws a pin', () => {
    // A piece with an unrecognised kind is still a piece in a place. Hiding its pin would
    // break the no-gaps numbering (FR-023) by leaving a number with nothing to tap.
    const tree = render({ kind: 'hologram', numbers: [2] });

    expect(label(tree)).toBe('2');
    expect(bubbleStyle(tree).backgroundColor).toBeDefined();
  });
});

describe('a merged pin', () => {
  it('shows how many pieces it holds, not their numbers', () => {
    expect(label(render({ numbers: [2, 3, 4] }))).toBe('3');
  });

  it('is one marker, however many pieces it holds', () => {
    expect(render({ numbers: [2, 3, 4] }).root.findAllByType('Marker')).toHaveLength(1);
  });
});

describe('a pin is drawn only where there is a place', () => {
  it('counts lat 0 as placed, because the equator is a real place', () => {
    const tree = render({ lat: 0, lng: 0, numbers: [1] });

    expect(marker(tree).props.coordinate).toEqual({ latitude: 0, longitude: 0 });
    expect(label(tree)).toBe('1');
  });

  it.each([
    ['no latitude', { lat: null }],
    ['no longitude', { lng: null }],
    ['neither', { lat: undefined, lng: undefined }],
  ])('draws nothing with %s', (_why, coords) => {
    expect(render(coords).root.findAllByType('Marker')).toHaveLength(0);
  });

  it('draws nothing for a group holding no pieces, rather than a pin reading "undefined"', () => {
    expect(render({ numbers: [] }).root.findAllByType('Marker')).toHaveLength(0);
  });
});

describe('pressing a pin', () => {
  const press = (tree) => {
    const onMarkerPress = marker(tree).props.onPress;
    act(() => onMarkerPress());
  };

  it('hands back the one number it holds', () => {
    const onPress = jest.fn();
    press(render({ numbers: [3], onPress }));

    expect(onPress).toHaveBeenCalledWith([3]);
  });

  it('hands back every number a merged pin holds, so the card can highlight them all', () => {
    const onPress = jest.fn();
    press(render({ numbers: [2, 3, 4], onPress }));

    expect(onPress).toHaveBeenCalledWith([2, 3, 4]);
  });

  it('is pressable with no handler given', () => {
    const tree = render({ onPress: undefined });

    expect(() => press(tree)).not.toThrow();
  });
});

/**
 * 102 T018 (FR-016, US3 scenarios 1-2; research R9): `variant: 'premium'`, given only by the New
 * Journal's map. A single piece is a pin shape in its kind colour with its number; a group is a
 * double-ringed circle reading "N items" with a "1 · 2 · 5" label of its numbers beneath. The
 * colour is handed in (`colour`), from the same `kindColours` the card's number markers wear.
 */
describe('the premium pin (102 T018)', () => {
  const KIND = '#397d58';
  const premium = (props) => render({ variant: 'premium', colour: KIND, ...props });
  const allWith = (tree, testID) =>
    tree.root.findAll((node) => node.props.testID === testID, { deep: false });
  const styleOf = (tree, testID) => StyleSheet.flatten(allWith(tree, testID)[0].props.style);
  const spoken = (tree) => marker(tree).props.accessibilityLabel;
  const layoutPin = (tree) => {
    const root = allWith(tree, 'numbered-pin-premium')[0];
    act(() => root.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 40, height: 60 } } }));
  };

  describe('a single piece', () => {
    it('is a pin shape -- a head and a point -- in the colour it is given, with its number', () => {
      const tree = premium({ numbers: [3] });

      expect(label(tree)).toBe('3');
      expect(bubbleStyle(tree).backgroundColor).toBe(KIND);
      expect(styleOf(tree, 'numbered-pin-tail').backgroundColor).toBe(KIND);
      expect(allWith(tree, 'numbered-pin-ring')).toHaveLength(0);
      expect(allWith(tree, 'numbered-pin-numbers')).toHaveLength(0);
    });

    it('stands on its point: the bottom of the pin is on the coordinate', () => {
      expect(marker(premium({ numbers: [3] })).props.anchor).toEqual({ x: 0.5, y: 1 });
    });

    it('is spoken as "Piece N"', () => {
      expect(spoken(premium({ numbers: [3] }))).toBe('Piece 3');
    });

    it('falls back to the kind colour every other pin uses when no colour is given', () => {
      const tree = render({ variant: 'premium', kind: 'audio', numbers: [1] });

      expect(bubbleStyle(tree).backgroundColor).toBe(PIN_COLOURS.audio);
    });
  });

  describe('a group', () => {
    it('is a double-ringed circle reading "N items" in the colour it is given', () => {
      const tree = premium({ numbers: [1, 2, 5] });

      expect(label(tree)).toBe('3 items');
      expect(bubbleStyle(tree).backgroundColor).toBe(KIND);
      const ring = styleOf(tree, 'numbered-pin-ring');
      expect(ring.borderColor).toBe(KIND);
      expect(ring.borderWidth).toBeGreaterThan(0);
      expect(allWith(tree, 'numbered-pin-tail')).toHaveLength(0);
    });

    it('carries a "1 · 2 · 5" label of its piece numbers beneath it', () => {
      expect(allWith(premium({ numbers: [1, 2, 5] }), 'numbered-pin-numbers')[0].props.children).toBe(
        '1 · 2 · 5',
      );
    });

    it('is spoken as "N items: pieces 1, 2 and 5"', () => {
      expect(spoken(premium({ numbers: [1, 2, 5] }))).toBe('3 items: pieces 1, 2 and 5');
      expect(spoken(premium({ numbers: [4, 6] }))).toBe('2 items: pieces 4 and 6');
    });

    it('hands back every number it holds when pressed', () => {
      const onPress = jest.fn();
      const tree = premium({ numbers: [1, 2, 5], onPress });
      act(() => marker(tree).props.onPress());

      expect(onPress).toHaveBeenCalledWith([1, 2, 5]);
    });

    it('is still one marker', () => {
      expect(premium({ numbers: [1, 2, 5] }).root.findAllByType('Marker')).toHaveLength(1);
    });
  });

  // 102 T024 (FR-021): a marker is tapped by its drawn box, which a hit slop cannot widen, so the
  // 28-wide pin sits in a clear 44 x 44 box -- still standing on its point (the box's bottom).
  it('a single pin is tapped across 44 x 44, standing on its point (102 T024)', () => {
    const tree = premium({ numbers: [3] });
    const box = styleOf(tree, 'numbered-pin-touch');
    expect(box.minWidth).toBeGreaterThanOrEqual(44);
    expect(box.minHeight).toBeGreaterThanOrEqual(44);
    expect(box.justifyContent).toBe('flex-end');
    expect(box.backgroundColor).toBeUndefined();
    expect(marker(tree).props.anchor).toEqual({ x: 0.5, y: 1 });
  });

  it('a group pin is already 52 wide, which reaches 44 (102 T024)', () => {
    const ring = styleOf(premium({ numbers: [1, 2, 5] }), 'numbered-pin-ring');
    expect(ring.width).toBeGreaterThanOrEqual(44);
    expect(ring.height).toBeGreaterThanOrEqual(44);
  });

  it('sets a colour on every piece of writing it draws', () => {
    const tree = premium({ numbers: [1, 2, 5] });
    const writing = tree.root.findAllByType(require('react-native').Text);

    expect(writing.length).toBeGreaterThan(0);
    writing.forEach((node) => expect(StyleSheet.flatten(node.props.style).color).toBeTruthy());
  });

  describe('is measured before it freezes', () => {
    it('keeps drawing until its labels have been laid out, then stops repainting', () => {
      const tree = premium({ numbers: [1, 2, 5] });
      expect(marker(tree).props.tracksViewChanges).toBe(true);

      layoutPin(tree);

      expect(marker(tree).props.tracksViewChanges).toBe(false);
    });

    it('draws again when what it says changes, until the new label is laid out', () => {
      const tree = premium({ numbers: [1, 2] });
      layoutPin(tree);
      act(() => {
        tree.update(
          <NumberedPin variant="premium" colour={KIND} numbers={[1, 2, 5]} kind="text" lat={51.5} lng={-0.14} />,
        );
      });
      expect(marker(tree).props.tracksViewChanges).toBe(true);

      layoutPin(tree);
      expect(marker(tree).props.tracksViewChanges).toBe(false);
    });
  });

  it('draws nothing without a place, as every pin does', () => {
    expect(premium({ lat: null }).root.findAllByType('Marker')).toHaveLength(0);
  });

  it('leaves a pin with no variant exactly as it was: no point, no ring, no spoken label', () => {
    const single = render({ numbers: [3], colour: KIND });
    const group = render({ numbers: [1, 2, 5] });

    expect(bubbleStyle(single).backgroundColor).toBe(PIN_COLOURS.text);
    expect(marker(single).props.anchor).toEqual({ x: 0.5, y: 0.5 });
    expect(marker(single).props.accessibilityLabel).toBeUndefined();
    expect(allWith(single, 'numbered-pin-tail')).toHaveLength(0);
    expect(allWith(group, 'numbered-pin-ring')).toHaveLength(0);
    expect(allWith(group, 'numbered-pin-numbers')).toHaveLength(0);
    expect(label(group)).toBe('3');
  });
});
