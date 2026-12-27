/**
 * 094 T009 (FR-007, FR-009, FR-024; brief "Generations faces", "Exact look: Faces / Switch";
 * common.md section 11): the New Timeline face row -- `variant.FaceRow`, drawn by `PeopleRail`
 * in place of its own tree. It takes exactly `PeopleRail`'s props and keeps its testIDs,
 * accessibility labels and callbacks, so today's behaviour (and its tests) carry over:
 * `people-rail`, `people-rail-column-N`, `people-rail-face-<id>`, `people-rail-ring-N`,
 * `people-rail-tick-N`, `people-rail-empty-N`, `people-rail-line`, `people-rail-switch-D`,
 * `people-rail-father-D` / `-mother-D`, `people-rail-newer` / `-older`, `people-rail-caption`,
 * `people-rail-note`.
 *
 * The rules are today's, shared with PeopleRail through `components/timeline/faceRowModel.js`
 * (094 T010 moved them there from both files): the window is `visible` wide, clamped, held
 * by the caller when `window` is given; a line shorter than that is padded with empty columns;
 * chosen-ness is per column (`chosen`, else `selectedPersonId`); with anybody chosen the rest are
 * dimmed (0.35, spec FR-007 over the brief), and `alwaysDimmed` columns always are; a switch sits
 * only between two drawn faces; the caption names `captionPerson` when given (null = nobody).
 *
 * Layouts: `faceRowModel` (shared) works out the window, the columns and who is chosen; the parts
 * (`Face`, `ParentSwitch`, `WindowArrow`, `Caption`) draw one thing each. `GenerationsFaces` arranges them
 * for Generations: three equal columns, the line through the faces' centres, the switch laid over
 * each link, the arrows laid over the ends (absolute, so they take no column width).
 *
 * 094 T016 (FR-008, FR-009, FR-024; research R6): `ChooseFaces` is the Same year / Same age
 * arrangement, picked when the caller does not ask for `showLifeYears` (Generations is the only
 * caller that does). Same model, same parts, same testIDs and labels; the differences:
 * <ul>
 *   <li>the three columns stand exactly over the card columns of the rows below
 *   ({@link CHOOSE_COLUMNS}: the list's side padding, `RailRow`'s 12 | 46 with gap 4, the card's
 *   1.5 border and 4 padding, then three cells with gap 4), so each face's centre is its column's
 *   centre;</li>
 *   <li>the father/mother switch for the link before a face sits in that face's column, under its
 *   name (columns 2 and 3: "each switch under the name of the farther person"), in the smaller
 *   size (19px circles, 12px glyphs; hit slop 40 high, split outward across the pair);</li>
 *   <li>the line runs from the first face's centre to the last, worked as a percentage of the
 *   cells' span plus the gap's share ({@link chooseLineInset}), so it needs no measuring;</li>
 *   <li>no caption (the approved year / age states carry none).</li>
 * </ul>
 * A tap calls the same `onTapFace` / `onSelectPerson` as everywhere else -- in this mode the
 * caller's own choose-or-leave-out. Left-out and `alwaysDimmed` faces are at 0.35 by the model.
 */
import React, { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Avatar from '../../components/Avatar';
import { YEAR_LIST_SIDE_PADDING } from '../../components/timeline/YearCard';
import {
  FATHER, MOTHER, realName, shortName,
} from '../../components/timeline/PeopleRail';
import { VISIBLE, faceRowModel, lifespan } from '../../components/timeline/faceRowModel';
import {
  TIMELINE_FACE_OPENS_YEARS_HINT_TEXT,
  TIMELINE_WHOSE_STORY_HEADING_TEXT,
} from '../../components/timeline/timelineWording';
import { useLook } from '../../theme/LookProvider';
import { initialsFor } from '../../utils/initials';
import { NEW_TIMELINE_FACE_INITIALS } from '../../theme/newTimelinePalette';
import { Gradient } from '../frame/Gradient';
import { useFrameColours } from '../frame/useFrameColours';
import { CELL_GAP } from './CompareRow';
import { RAIL_ROW } from './RailRow';

/** The face: 52 across including its 2px white border. */
export const FACE = 52;
const FACE_BORDER = 2;
const RING_WIDTH = 2;
const RING_GAP = 1;
/** The ring around the face (drawn on every face, its colour only when chosen), so a face never
 * grows when chosen. The row's centre line is half of this. */
const RING = FACE + 2 * (RING_WIDTH + RING_GAP);
const CENTRE = RING / 2;
export const DIMMED = 0.35;
const LINE = 1.5;
const SWITCH_CIRCLE = 24;
const SWITCH_GLYPH = 15;
const SWITCH_PAD = 2;
const SWITCH_BORDER = 1;
const SWITCH_WIDTH = 2 * SWITCH_CIRCLE + 2 * (SWITCH_PAD + SWITCH_BORDER);
const SWITCH_HEIGHT = SWITCH_CIRCLE + 2 * (SWITCH_PAD + SWITCH_BORDER);
/** Grows each 24px switch circle to a touch area of 40. */
const SWITCH_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };
const ARROW = 26;
const ARROW_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };
const HEADING_SIZE = 10.5;
/** The smaller switch, inside a column (research R6). */
const SMALL_CIRCLE = 19;
const SMALL_GLYPH = 12;
const SMALL_VERTICAL_SLOP = Math.ceil((40 - SMALL_CIRCLE) / 2);
/** Side by side, each half's sideways slop goes outward, so the pair is at least 40 wide. */
const SMALL_SLOP = {
  father: { top: SMALL_VERTICAL_SLOP, bottom: SMALL_VERTICAL_SLOP, left: SMALL_VERTICAL_SLOP, right: 0 },
  mother: { top: SMALL_VERTICAL_SLOP, bottom: SMALL_VERTICAL_SLOP, left: 0, right: SMALL_VERTICAL_SLOP },
};

/** The frame's `Card tone="te"` border width. `frame/Card.js` is frozen and exports no shape,
 * so it is restated here; a test renders the Card and checks the two agree. */
export const TE_CARD_BORDER = 1.5;
/** The card rows' geometry the choose layout lines up with (research R6), read from the rows
 * themselves: `RailRow`'s rail and period columns, gap and card padding, the card's border, and
 * `CompareRow`'s gap between its three cells; inside the year list's padding. */
const CARD_EDGE = TE_CARD_BORDER + RAIL_ROW.cardPadding;
/** Where the choose layout's columns start and end on the screen, and their gap. */
export const CHOOSE_COLUMNS = Object.freeze({
  left: YEAR_LIST_SIDE_PADDING + RAIL_ROW.rail + RAIL_ROW.gap + RAIL_ROW.period + RAIL_ROW.gap + CARD_EDGE,
  right: YEAR_LIST_SIDE_PADDING + CARD_EDGE,
  gap: CELL_GAP,
});

/** Column `index` of `count` with a gap between: its centre is `(index + 0.5) / count` of the
 * span plus `offset` points -- the form a percentage `left` plus a margin can draw unmeasured. */
export function chooseLineInset(index, count, gap = CHOOSE_COLUMNS.gap) {
  return { fraction: (index + 0.5) / count, offset: (gap * (2 * index - count + 1)) / (2 * count) };
}

/** The choose columns on a screen `width` wide, in points: `{left, width, centre}` each. */
export function chooseColumnsAt(width, count = VISIBLE) {
  const { left, right, gap } = CHOOSE_COLUMNS;
  const span = width - left - right;
  const column = (span - (count - 1) * gap) / count;
  return Array.from({ length: count }, (_, i) => {
    const start = left + i * (column + gap);
    return { left: start, width: column, centre: start + column / 2 };
  });
}

const percent = (fraction) => `${fraction * 100}%`;

const layout = {
  heading: { minHeight: 40, justifyContent: 'center', marginHorizontal: 4, marginBottom: 8 },
  headingText: {
    fontSize: HEADING_SIZE, fontWeight: '700', textTransform: 'uppercase', letterSpacing: HEADING_SIZE * 0.16,
  },
  row: { position: 'relative', paddingHorizontal: 10 },
  columns: { flexDirection: 'row', position: 'relative' },
  column: { flex: 1, alignItems: 'center' },
  line: { position: 'absolute', top: CENTRE - LINE / 2, height: LINE },
  face: { alignItems: 'center' },
  ring: {
    width: RING, height: RING, borderRadius: RING / 2, borderWidth: RING_WIDTH, padding: RING_GAP,
  },
  circle: {
    width: FACE, height: FACE, borderRadius: FACE / 2, borderWidth: FACE_BORDER,
    alignItems: 'center', justifyContent: 'center',
  },
  tick: {
    position: 'absolute', right: -2, bottom: -2, width: 18, height: 18, borderRadius: 9, borderWidth: 2,
    alignItems: 'center', justifyContent: 'center',
  },
  name: { marginTop: 4, fontSize: 11, fontWeight: '700', maxWidth: '100%' },
  empty: { width: RING, height: RING },
  switch: {
    position: 'absolute', top: CENTRE - SWITCH_HEIGHT / 2, marginLeft: -SWITCH_WIDTH / 2,
    flexDirection: 'row', alignItems: 'center',
    borderWidth: SWITCH_BORDER, borderRadius: 14, padding: SWITCH_PAD,
  },
  switchCircle: {
    width: SWITCH_CIRCLE, height: SWITCH_CIRCLE, borderRadius: SWITCH_CIRCLE / 2,
    alignItems: 'center', justifyContent: 'center',
  },
  arrow: {
    position: 'absolute', top: CENTRE - ARROW / 2, width: ARROW, height: ARROW,
    alignItems: 'center', justifyContent: 'center',
  },
  chooseRow: { position: 'relative' },
  chooseColumns: {
    flexDirection: 'row', position: 'relative', gap: CHOOSE_COLUMNS.gap,
    marginLeft: CHOOSE_COLUMNS.left, marginRight: CHOOSE_COLUMNS.right,
  },
  switchInColumn: {
    marginTop: 6, flexDirection: 'row', alignItems: 'center',
    borderWidth: SWITCH_BORDER, borderRadius: 14, padding: SWITCH_PAD,
  },
  smallCircle: {
    width: SMALL_CIRCLE, height: SMALL_CIRCLE, borderRadius: SMALL_CIRCLE / 2,
    alignItems: 'center', justifyContent: 'center',
  },
  caption: { alignItems: 'center', marginTop: 6, marginBottom: 14 },
  captionName: { fontSize: 14, fontWeight: '700' },
  captionYears: { fontSize: 12, marginTop: 1 },
  note: { fontSize: 12, marginTop: 6, marginHorizontal: 4, textAlign: 'center' },
};

/** One face: the ring (chosen edge when chosen), the 52px circle with its white border (chosen
 * edge when chosen), the tick, and the name under it. Dimmed faces stay tappable. */

/** 094-Q1 (FR-024, owner chose B): the picture through Avatar, else white initials on the brief's
 * brown gradient -- not Avatar's tinted initials. 48 across, inside the 2px white border. */
function FacePicture({ person, column }) {
  const size = FACE - 2 * FACE_BORDER;
  if (person.avatar) return <Avatar src={person.avatar} name={realName(person)} size={size} />;
  return (
    <View
      testID={`face-row-initials-${column}`}
      style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: NEW_TIMELINE_FACE_INITIALS.middle }}
    >
      <Gradient colors={NEW_TIMELINE_FACE_INITIALS.gradient} radius={size / 2} />
      <Text
        testID={`face-row-initials-text-${column}`}
        style={{ fontSize: 13, fontWeight: '700', color: NEW_TIMELINE_FACE_INITIALS.text }}
      >
        {initialsFor(realName(person))}
      </Text>
    </View>
  );
}

function Face({ entry, faceHint, onPress }) {
  const { te, transparent } = useFrameColours();
  const { palette } = useLook();
  const { person, column, chosen, dimmed } = entry;
  const opacity = dimmed ? DIMMED : 1;
  return (
    <TouchableOpacity
      testID={`people-rail-face-${person.personId ?? entry.depth}`}
      style={layout.face}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: chosen }}
      accessibilityLabel={`${shortName(person)}${chosen ? ', chosen' : ''}`}
      accessibilityHint={faceHint}
    >
      <View
        testID={`people-rail-ring-${column}`}
        style={[layout.ring, { borderColor: chosen ? te.chosenEdge : transparent, opacity }]}
      >
        <View
          testID={`face-row-circle-${column}`}
          style={[layout.circle, te.shadow, { borderColor: chosen ? te.chosenEdge : palette.onMedia, backgroundColor: te.emptySlot }]}
        >
          <FacePicture person={person} column={column} />
        </View>
        {chosen ? (
          <View
            testID={`people-rail-tick-${column}`}
            style={[layout.tick, { backgroundColor: te.filledPill, borderColor: palette.onMedia }]}
          >
            <Ionicons name="checkmark" size={11} color={te.onFilledPill} />
          </View>
        ) : null}
      </View>
      <Text testID={`face-row-name-${column}`} numberOfLines={1} style={[layout.name, { color: te.text, opacity }]}>{shortName(person)}</Text>
    </TouchableOpacity>
  );
}

/** One half of the switch: a 24px circle, filled when it is the followed side, dimmed and not
 * pressable for a missing parent; touch area 40 by hit slop. Labels are today's. */
function SwitchHalf({ side, depth, available, selected, name, onChoose, small = false }) {
  const { te, transparent } = useFrameColours();
  const isFather = side === FATHER;
  const filled = available && selected;
  let label;
  if (available) label = `Follow the ${isFather ? 'father' : 'mother'}${name ? `, ${name}` : ''}`;
  else label = `No ${isFather ? 'father' : 'mother'} recorded`;
  return (
    <TouchableOpacity
      testID={`people-rail-${side}-${depth}`}
      disabled={!available}
      onPress={() => available && onChoose?.(depth, side)}
      hitSlop={small ? SMALL_SLOP[side] : SWITCH_SLOP}
      accessibilityRole="button"
      accessibilityState={{ disabled: !available, selected: filled }}
      accessibilityLabel={label}
    >
      <View
        testID={`face-row-switch-${side}-${depth}`}
        style={[small ? layout.smallCircle : layout.switchCircle, { backgroundColor: filled ? te.filledPill : transparent, opacity: available ? 1 : DIMMED }]}
      >
        <Ionicons name={isFather ? 'male' : 'female'} size={small ? SMALL_GLYPH : SWITCH_GLYPH} color={filled ? te.onFilledPill : te.quiet} />
      </View>
    </TouchableOpacity>
  );
}

/** The horizontal father/mother switch for the link after the person at `depth`. `size="small"`
 * is the choose layout's: in the flow of a column (not laid over the row), 19px circles. */
function ParentSwitch({ depth, step, followed, canSwitch, onChoose, style, size = 'regular' }) {
  const { te } = useFrameColours();
  const isMother = followed === MOTHER;
  const small = size === 'small';
  return (
    <View
      testID={`people-rail-switch-${depth}`}
      style={[small ? layout.switchInColumn : layout.switch, { borderColor: te.border, backgroundColor: te.emptySlot }, style]}
    >
      <SwitchHalf
        side={FATHER} depth={depth} available={Boolean(step.father) && canSwitch}
        selected={!isMother} name={step.father?.name} onChoose={onChoose} small={small}
      />
      <SwitchHalf
        side={MOTHER} depth={depth} available={Boolean(step.mother) && canSwitch}
        selected={isMother} name={step.mother?.name} onChoose={onChoose} small={small}
      />
    </View>
  );
}

/** A generation arrow, laid over one end of the face row. */
function WindowArrow({ direction, onPress }) {
  const { te } = useFrameColours();
  const newer = direction === 'newer';
  return (
    <TouchableOpacity
      testID={`people-rail-${direction}`}
      style={[layout.arrow, newer ? { left: 0 } : { right: 0 }]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={newer ? 'Show a more recent generation' : 'Show an earlier generation'}
      hitSlop={ARROW_SLOP}
    >
      <Ionicons name={newer ? 'chevron-back' : 'chevron-forward'} size={18} color={te.quiet} />
    </TouchableOpacity>
  );
}

function Caption({ person }) {
  const { te } = useFrameColours();
  const years = lifespan(person);
  return (
    <View testID="people-rail-caption" style={layout.caption}>
      <Text style={[layout.captionName, { color: te.text }]}>{shortName(person)}</Text>
      {years ? <Text style={[layout.captionYears, { color: te.quiet }]}>{years}</Text> : null}
    </View>
  );
}

/** Generations: three equal columns, the line through the faces, a switch on each link. */
function GenerationsFaces({ model, path, canSwitch, onChoose, faceHint, onFace }) {
  const { te } = useFrameColours();
  const { columns, line } = model;
  const count = columns.length;

  return (
    <View style={layout.columns}>
      <View
        testID="people-rail-line"
        pointerEvents="none"
        style={[layout.line, {
          left: percent(line.left), right: percent(line.right), backgroundColor: te.border,
        }]}
      />
      {columns.map((entry) => (
        <View
          key={entry.person?.personId ?? `column-${entry.depth}`}
          testID={`people-rail-column-${entry.column}`}
          style={layout.column}
        >
          {entry.person ? (
            <Face entry={entry} faceHint={faceHint} onPress={() => onFace(entry)} />
          ) : (
            <View testID={`people-rail-empty-${entry.column}`} style={layout.empty} />
          )}
        </View>
      ))}
      {columns.slice(0, Math.max(0, count - 1)).map((entry) => {
        if (!entry.person || !columns[entry.column + 1]?.person) return null;
        return (
          <ParentSwitch
            key={`switch-${entry.depth}`}
            depth={entry.depth}
            step={entry.step}
            followed={path[entry.depth] === MOTHER ? MOTHER : FATHER}
            canSwitch={canSwitch}
            onChoose={onChoose}
            style={{ left: percent((entry.column + 1) / count) }}
          />
        );
      })}
    </View>
  );
}

/** Same year / Same age: the columns over the card columns, the switch under the farther face. */
function ChooseFaces({ model, path, canSwitch, onChoose, faceHint, onFace }) {
  const { te } = useFrameColours();
  const { columns } = model;
  const count = columns.length;
  const faces = columns.filter((c) => c.person).map((c) => c.column);
  const first = chooseLineInset(faces.length ? faces[0] : 0, count);
  const last = chooseLineInset(count - 1 - (faces.length ? faces[faces.length - 1] : count - 1), count);

  return (
    <View testID="face-row-choose-columns" style={layout.chooseColumns}>
      <View
        testID="people-rail-line"
        pointerEvents="none"
        style={[layout.line, {
          left: percent(first.fraction),
          marginLeft: first.offset,
          right: percent(last.fraction),
          marginRight: last.offset,
          backgroundColor: te.border,
        }]}
      />
      {columns.map((entry) => {
        const before = columns[entry.column - 1];
        const linked = Boolean(entry.person && before?.person);
        return (
          <View
            key={entry.person?.personId ?? `column-${entry.depth}`}
            testID={`people-rail-column-${entry.column}`}
            style={layout.column}
          >
            {entry.person ? (
              <Face entry={entry} faceHint={faceHint} onPress={() => onFace(entry)} />
            ) : (
              <View testID={`people-rail-empty-${entry.column}`} style={layout.empty} />
            )}
            {linked ? (
              <ParentSwitch
                size="small"
                depth={before.depth}
                step={before.step}
                followed={path[before.depth] === MOTHER ? MOTHER : FATHER}
                canSwitch={canSwitch}
                onChoose={onChoose}
              />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/** See the file header. Props are exactly `PeopleRail`'s. */
export function FaceRow({
  steps = [],
  path = [],
  canSwitch = false,
  chosen,
  alwaysDimmed,
  selectedPersonId,
  onTapFace,
  onSelectPerson,
  onChoose,
  window: windowProp,
  onWindowChange,
  showLifeYears = false,
  captionPerson,
  note = '',
  heading = TIMELINE_WHOSE_STORY_HEADING_TEXT,
  faceHint = TIMELINE_FACE_OPENS_YEARS_HINT_TEXT,
  visible = VISIBLE,
}) {
  const { te } = useFrameColours();
  const [ownStart, setOwnStart] = useState(0);
  if (!steps.length) return null;

  const isControlled = Number.isInteger(windowProp);
  const model = faceRowModel({
    steps, visible, start: isControlled ? windowProp : ownStart, chosen, alwaysDimmed, selectedPersonId, captionPerson,
  });
  const moveWindow = (next) => {
    if (!isControlled) setOwnStart(next);
    onWindowChange?.(next);
  };
  // Generations asks for its caption; Same year and Same age do not, and choose instead.
  const Faces = showLifeYears ? GenerationsFaces : ChooseFaces;
  const onFace = (entry) => {
    onTapFace?.(entry.column, entry.person, entry.depth);
    onSelectPerson?.(entry.person);
  };

  return (
    <View testID="people-rail">
      <View style={layout.heading}>
        <Text testID="face-row-heading" accessibilityRole="header" style={[layout.headingText, { color: te.text }]}>
          {heading}
        </Text>
      </View>

      <View style={showLifeYears ? layout.row : layout.chooseRow}>
        <Faces
          model={model}
          path={path}
          canSwitch={canSwitch}
          onChoose={onChoose}
          faceHint={faceHint}
          onFace={onFace}
        />
        {model.start > 0 ? <WindowArrow direction="newer" onPress={() => moveWindow(model.start - 1)} /> : null}
        {model.start < model.maxStart
          ? <WindowArrow direction="older" onPress={() => moveWindow(model.start + 1)} />
          : null}
      </View>

      {showLifeYears && model.captionPerson ? <Caption person={model.captionPerson} /> : null}

      {note ? (
        <Text testID="people-rail-note" style={[layout.note, { color: te.quiet }]}>{note}</Text>
      ) : null}
    </View>
  );
}

export default FaceRow;
