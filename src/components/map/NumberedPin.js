/**
 * NumberedPin (013 T044) -- one marker on the map under a memory.
 *
 * A pin stands for a **group** of pieces, not for a piece: `toNumberedPieces` (T046) groups
 * the placed pieces whose coordinates round to the same 5-decimal key, about a metre, and
 * `MemoryRouteMap` (T048) draws one of these per group. A lone piece is a group of one, so
 * there is no second kind of marker to keep in step (FR-023, research R10).
 *
 * Three decisions worth stating:
 *
 * 1. **`numbers` decides what the pin says.** One number draws that number -- the same number
 *    the piece carries in the card, which is what makes a pin findable. Several draw *how
 *    many* pieces are there rather than a list, which would not fit in a 1 cm circle;
 *    `onPress` carries the numbers themselves, and the card highlights all of them and scrolls
 *    to the first (FR-025).
 * 2. **A coordinate is missing only when it is `null` or absent.** `lat: 0` is the equator and
 *    `lng: 0` is the prime meridian, and both are real places. `EntryMarker` on `release/1.0`
 *    returns null when its latitude is *falsy* (`:182`), which drops a memory made on either
 *    line and looks exactly like a memory with no place. A pin with no place is simply not
 *    drawn; nothing above it needs to know, and its piece carries no number either.
 * 3. **It never repaints.** A native marker is a snapshot of its view, and `tracksViewChanges`
 *    left on makes every marker redraw on every frame. A number and a colour are both known at
 *    render time -- unlike `EntryMarker`'s photo, which arrives later -- so this one is settled
 *    from the start.
 */

import React, { memo, useState } from 'react';
import { View, Text } from 'react-native';
import { Marker } from 'react-native-maps';
import { makeStyles } from '../../theme/makeStyles';
import { palettes } from '../../theme/palettes';
import { useLook } from '../../theme/LookProvider';
import { contrastRatio } from '../../theme/journalLook';

/**
 * The prototype's colour per kind of piece; its map legend reads "Note | Voice | Photo |
 * Video". The keys are the stored kind names (`audio`, which the legend calls Voice).
 *
 * Exported because the same number badge appears on the piece itself in the card (FR-023), and
 * the pin and the badge have to agree about what colour a voice clip is.
 */
export function pinColours(palette) {
  return {
    text: palette.primary,
    audio: palette.pinAudio,
    photo: palette.pinPhoto,
    video: palette.pinVideo,
  };
}

/**
 * 059: a pin sits on the map tile, which keeps its own colours under both looks (FR-011), so a
 * pin's colour is the same on White and on Dark (`primary` and the `pin*` roles are one value in
 * both palettes). That is why this stays a plain table: it is read without a hook by the card's
 * number badge and by the tests, and it is the White palette's values.
 */
export const PIN_COLOURS = pinColours(palettes.white);

/**
 * An unrecognised kind still gets a pin, in a neutral colour. A piece whose kind this file
 * does not know is still a piece in a place, and it is still numbered; hiding its pin would
 * leave a number in the card with nothing on the map to tap.
 */

const unknownColour = (palette) => palette.pinUnknown;
const UNKNOWN_COLOUR = unknownColour(palettes.white);

export const pinColour = (kind) => PIN_COLOURS[kind] ?? UNKNOWN_COLOUR;

/**
 * 102 T018: "1, 2 and 5" -- the numbers as a person says them.
 */
function spokenList(numbers) {
  if (numbers.length < 2) return String(numbers[0]);
  return `${numbers.slice(0, -1).join(', ')} and ${numbers[numbers.length - 1]}`;
}

/** 102 T018: what a screen reader says for a premium pin (contract: spoken labels). */
export function premiumPinLabel(numbers) {
  return numbers.length > 1
    ? `${numbers.length} items: pieces ${spokenList(numbers)}`
    : `Piece ${numbers[0]}`;
}

/**
 * 102 T018: the words on a premium pin, in whichever of the two map-overlay inks reads better on
 * its colour. The kind colours are lighter on Dark, where white would not read on them.
 */
function inkOn(palette, colour) {
  try {
    return contrastRatio(palette.onMediaGlass, colour) > contrastRatio(palette.onMedia, colour)
      ? palette.onMediaGlass
      : palette.onMedia;
  } catch (e) {
    return palette.onMedia;
  }
}

/**
 * 102 T018: the group pin's fixed heights, so its anchor can sit on the ring's centre although the
 * "1 · 2 · 5" label hangs beneath it.
 */
const RING_SIZE = 52;
const NUMBERS_GAP = 2;
const NUMBERS_HEIGHT = 15;
const GROUP_ANCHOR = { x: 0.5, y: RING_SIZE / 2 / (RING_SIZE + NUMBERS_GAP + NUMBERS_HEIGHT) };
const SINGLE_ANCHOR = { x: 0.5, y: 1 };
const CLASSIC_ANCHOR = { x: 0.5, y: 0.5 };

/**
 * @param {object} props
 * @param {number[]} props.numbers The group's piece numbers, in order. One number is a single
 *   pin; more than one is a merged marker.
 * @param {string} [props.kind] The kind of the group's first piece: `text`, `audio`, `photo`
 *   or `video`.
 * @param {number} [props.lat] Latitude. Absent or null means no place, and no pin.
 * @param {number} [props.lng] Longitude, likewise.
 * @param {(numbers: number[]) => void} [props.onPress] Given every number the pin holds.
 * @param {'premium'} [props.variant] 102 T018 (FR-016): the New Journal's pins. A single piece is
 *   a pin shape with its number; a group is a double ring reading "N items" with its numbers
 *   beneath. Absent, today's pin exactly.
 * @param {string} [props.colour] 102 T018: the premium pin's fill -- the kind colour the piece's
 *   number marker wears (`kindColours`). Absent, the kind colour every other pin uses.
 */
function NumberedPin({ numbers = [], kind, lat, lng, onPress, variant, colour }) {
  const styles = useStyles();
  const { palette } = useLook();
  const premium = variant === 'premium';
  const fill = premium ? colour || pinColour(kind) : null;
  const ink = premium ? inkOn(palette, fill) : null;
  // 102 T018 (research R9): a premium pin's labels vary in width ("12 items", "1 · 2 · 5"), so it
  // keeps drawing until they have been laid out and only then freezes, as today's fixed-size pin
  // is frozen from the start. What it says is the key: a changed label is measured again.
  const signature = premium ? `${fill}|${ink}|${numbers.join(',')}` : null;
  const [measuredFor, setMeasuredFor] = useState(null);
  if (lat == null || lng == null || numbers.length === 0) return null;

  const merged = numbers.length > 1;

  if (!premium) {
    return (
      <Marker
        coordinate={{ latitude: lat, longitude: lng }}
        onPress={() => onPress?.(numbers)}
        tracksViewChanges={false}
        anchor={CLASSIC_ANCHOR}
      >
        <View testID="numbered-pin" style={[styles.pin, { backgroundColor: pinColour(kind) }]}>
          <Text testID="numbered-pin-label" style={styles.label}>
            {String(merged ? numbers.length : numbers[0])}
          </Text>
        </View>
      </Marker>
    );
  }

  const spoken = premiumPinLabel(numbers);

  return (
    <Marker
      coordinate={{ latitude: lat, longitude: lng }}
      onPress={() => onPress?.(numbers)}
      tracksViewChanges={measuredFor !== signature}
      anchor={merged ? GROUP_ANCHOR : SINGLE_ANCHOR}
      accessibilityLabel={spoken}
    >
      <View
        testID="numbered-pin-premium"
        accessible
        accessibilityRole="button"
        accessibilityLabel={spoken}
        style={styles.premium}
        onLayout={() => setMeasuredFor(signature)}
      >
        {merged ? (
          <>
            <View testID="numbered-pin-ring" style={[styles.ring, { borderColor: fill }]}>
              <View testID="numbered-pin" style={[styles.ringFill, { backgroundColor: fill }]}>
                <Text testID="numbered-pin-label" style={[styles.groupLabel, { color: ink }]}>
                  {`${numbers.length} items`}
                </Text>
              </View>
            </View>
            <View style={[styles.numbers, { backgroundColor: fill }]}>
              <Text
                testID="numbered-pin-numbers"
                numberOfLines={1}
                style={[styles.numbersLabel, { color: ink }]}
              >
                {numbers.join(' · ')}
              </Text>
            </View>
          </>
        ) : (
          <View testID="numbered-pin-touch" style={styles.singleTouch}>
            <View style={styles.single}>
              <View testID="numbered-pin-tail" style={[styles.tail, { backgroundColor: fill }]} />
              <View testID="numbered-pin" style={[styles.head, { backgroundColor: fill }]}>
                <Text testID="numbered-pin-label" style={[styles.label, { color: ink }]}>
                  {String(numbers[0])}
                </Text>
              </View>
            </View>
          </View>
        )}
      </View>
    </Marker>
  );
}

export default memo(NumberedPin);

const useStyles = makeStyles((p) => ({
  pin: {
    width: 26,
    height: 26,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: p.onMedia,
    elevation: 4,
    shadowColor: p.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  label: {
    color: p.onMedia,
    fontSize: 12,
    fontWeight: '700',
  },
  // 102 T018: the premium pins. Their colours are the piece's kind colour, set inline.
  premium: {
    alignItems: 'center',
  },
  // 102 T024 (FR-021): a marker is tapped by its drawn box (a hit slop cannot widen it), so the
  // 28 x 36 pin stands at the bottom of a clear 44 x 44 box; the anchor stays on its point.
  singleTouch: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  single: {
    width: 28,
    height: 36,
    alignItems: 'center',
  },
  head: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: p.onMedia,
  },
  tail: {
    position: 'absolute',
    bottom: 3,
    width: 12,
    height: 12,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderColor: p.onMedia,
    transform: [{ rotate: '45deg' }],
  },
  ring: {
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: RING_SIZE / 2,
    borderWidth: 2,
    padding: 2,
    backgroundColor: p.onMedia,
  },
  ringFill: {
    flex: 1,
    borderRadius: RING_SIZE / 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  groupLabel: {
    color: p.onMedia,
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '700',
  },
  numbers: {
    height: NUMBERS_HEIGHT,
    marginTop: NUMBERS_GAP,
    paddingHorizontal: 6,
    borderRadius: NUMBERS_HEIGHT / 2,
    borderWidth: 1,
    borderColor: p.onMedia,
    justifyContent: 'center',
  },
  numbersLabel: {
    color: p.onMedia,
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '700',
  },
}));
