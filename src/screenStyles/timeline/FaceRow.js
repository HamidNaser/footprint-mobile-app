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
 * The rules are today's, restated rather than imported (PeopleRail keeps them private and this
 * task changes nothing there but `lifespan`'s export): the window is `visible` wide, clamped, held
 * by the caller when `window` is given; a line shorter than that is padded with empty columns;
 * chosen-ness is per column (`chosen`, else `selectedPersonId`); with anybody chosen the rest are
 * dimmed (0.35, spec FR-007 over the brief), and `alwaysDimmed` columns always are; a switch sits
 * only between two drawn faces; the caption names `captionPerson` when given (null = nobody).
 *
 * Layouts: `faceRowModel` works out the window, the columns and who is chosen; the parts (`Face`,
 * `ParentSwitch`, `WindowArrow`, `Caption`) draw one thing each. `GenerationsFaces` arranges them
 * for Generations: three equal columns, the line through the faces' centres, the switch laid over
 * each link, the arrows laid over the ends (absolute, so they take no column width). T016 adds the
 * Same year / Same age "choose" arrangement as a second layout picked in `FaceRow` (today the
 * caller tells the two apart by `showLifeYears`), reusing the same model and parts.
 */
import React, { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Avatar from '../../components/Avatar';
import {
  FATHER, MOTHER, VISIBLE, lifespan, realName, shortName,
} from '../../components/timeline/PeopleRail';
import {
  TIMELINE_FACE_OPENS_YEARS_HINT_TEXT,
  TIMELINE_WHOSE_STORY_HEADING_TEXT,
} from '../../components/timeline/timelineWording';
import { useLook } from '../../theme/LookProvider';
import { useFrameColours } from '../frame/useFrameColours';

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
  caption: { alignItems: 'center', marginTop: 6, marginBottom: 14 },
  captionName: { fontSize: 14, fontWeight: '700' },
  captionYears: { fontSize: 12, marginTop: 1 },
  note: { fontSize: 12, marginTop: 6, marginHorizontal: 4, textAlign: 'center' },
};

/**
 * Today's rules for which columns are shown and who is chosen (PeopleRail's own, restated).
 * Pure: the caller supplies the window start it holds.
 */
export function faceRowModel({
  steps, visible, start: asked, chosen, alwaysDimmed, selectedPersonId, captionPerson,
}) {
  const width = Number.isInteger(visible) && visible > 0 ? visible : VISIBLE;
  const maxStart = Math.max(0, steps.length - width);
  const start = Math.min(Math.max(0, asked), maxStart);
  const inWindow = steps.slice(start, start + width);
  const shown = inWindow.length >= width
    ? inWindow
    : inWindow.concat(Array.from({ length: width - inWindow.length }, () => ({ person: null })));

  const isChosen = (column, person) => {
    if (Array.isArray(chosen)) return chosen[column] === true;
    if (selectedPersonId === undefined || selectedPersonId === null) return false;
    return Boolean(person) && person.personId === selectedPersonId;
  };
  const anyChosen = shown.some((step, column) => isChosen(column, step.person));

  const columns = shown.map((step, column) => {
    const person = step.person || null;
    const chosenHere = isChosen(column, person);
    const forcedDim = Array.isArray(alwaysDimmed) && alwaysDimmed[column] === true;
    return {
      column, depth: start + column, person, step, chosen: chosenHere, dimmed: forcedDim || (anyChosen && !chosenHere),
    };
  });

  const captioned = captionPerson !== undefined
    ? captionPerson
    : (columns.find((c) => c.chosen)?.person || columns[0]?.person || null);

  return { start, maxStart, columns, captionPerson: captioned };
}

/** One face: the ring (chosen edge when chosen), the 52px circle with its white border (chosen
 * edge when chosen), the tick, and the name under it. Dimmed faces stay tappable. */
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
          <Avatar src={person.avatar} name={realName(person)} size={FACE - 2 * FACE_BORDER} />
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
function SwitchHalf({ side, depth, available, selected, name, onChoose }) {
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
      hitSlop={SWITCH_SLOP}
      accessibilityRole="button"
      accessibilityState={{ disabled: !available, selected: filled }}
      accessibilityLabel={label}
    >
      <View
        testID={`face-row-switch-${side}-${depth}`}
        style={[layout.switchCircle, { backgroundColor: filled ? te.filledPill : transparent, opacity: available ? 1 : DIMMED }]}
      >
        <Ionicons name={isFather ? 'male' : 'female'} size={SWITCH_GLYPH} color={filled ? te.onFilledPill : te.quiet} />
      </View>
    </TouchableOpacity>
  );
}

/** The horizontal father/mother switch for the link after the person at `depth`. */
function ParentSwitch({ depth, step, followed, canSwitch, onChoose, style }) {
  const { te } = useFrameColours();
  const isMother = followed === MOTHER;
  return (
    <View
      testID={`people-rail-switch-${depth}`}
      style={[layout.switch, { borderColor: te.border, backgroundColor: te.emptySlot }, style]}
    >
      <SwitchHalf
        side={FATHER} depth={depth} available={Boolean(step.father) && canSwitch}
        selected={!isMother} name={step.father?.name} onChoose={onChoose}
      />
      <SwitchHalf
        side={MOTHER} depth={depth} available={Boolean(step.mother) && canSwitch}
        selected={isMother} name={step.mother?.name} onChoose={onChoose}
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
  const { columns } = model;
  const count = columns.length;
  const faces = columns.filter((c) => c.person).map((c) => c.column);
  const first = faces.length ? faces[0] : 0;
  const last = faces.length ? faces[faces.length - 1] : count - 1;

  return (
    <View style={layout.columns}>
      <View
        testID="people-rail-line"
        pointerEvents="none"
        style={[layout.line, {
          left: percent((first + 0.5) / count), right: percent((count - last - 0.5) / count), backgroundColor: te.border,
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

      <View style={layout.row}>
        <GenerationsFaces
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
