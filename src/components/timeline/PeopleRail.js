/**
 * 033 T023: the years page's own people picker (FR-002) -- "People MUST be offered across the
 * top, three generations at a time, with the web's choice of father's or mother's line between
 * them, disabled where no such parent is recorded."
 *
 * <p>
 * <b>A direct port of the web's own `LineageRail.jsx`/`LineageSwitch.jsx`</b> (`foot-print-web`
 * `origin/main` `src/pages/Timeline/components/`, read with `git show origin/main:...`, never
 * edited), the same way `useTimelineData.js`'s `useLifelineChain` already ports
 * `src/hooks/useLifelineChain.js`. The web's own shape is kept: a row of faces, three
 * generations visible at once (`VISIBLE`), a step to an older or a newer generation at either
 * end of the row once there is one, and -- between every pair of faces -- a small switch
 * offering that pair's own father or mother, both halves always drawn (never appearing or
 * disappearing as the window moves), the absent or unswitchable side dimmed and unpressable
 * rather than hidden. One line below the row names whoever is currently selected -- "three
 * labels at once is clutter; the one you are looking at is the one worth naming" (the web's own
 * comment, carried over verbatim because it is still the reason).
 * </p>
 *
 * <p>
 * <b>Phone adaptation: no `columns` layout.</b> The web's `LineageRail` has a second mode,
 * `columns`, that lines each face up over its own column of memories in a side-by-side grid
 * view the web's Timeline also offers. The phone has no such grid (`FR-028` drops every view but
 * the single years list and a single year page), so there is nothing for a face to sit over --
 * this file only ever needs the plain, row-of-circles layout, and does not port the prop at all.
 * </p>
 *
 * <p>
 * <b>`windowStart` is this component's own state, not `TimelineScreen`'s.</b> The web keeps it
 * (`genWindow`) in `TimelinePage.jsx` itself, one level up from `LineageRail`. `data-model.md`'s
 * own state table for this feature lists `person`/`path` (whose life, and which generation line)
 * but no window position -- it is purely which three faces of an already-fetched list are
 * scrolled into view, never reset by anything in that table, so keeping it local here means
 * `TimelineScreen.js` does not have to carry a field the spec does not ask it to own.
 * </p>
 *
 * <p>
 * <b>Avatar rendering reuses this app's own `Avatar.js`</b> (initials and a stable per-name hue
 * when there is no photo) rather than porting the web's own `Avatar.jsx` -- the same "reuse what
 * the app already has" rule the prototype's own notes give for every surface this feature
 * touches.
 * </p>
 */

import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Avatar from '../Avatar';
import { TIMELINE_WHOSE_STORY_HEADING_TEXT } from './timelineWording';

/** One step per generation -- the same literal strings `LifelineApi.js`'s `path` travels as
 * (`path=father,mother`), and the web's own `useLifelineChain.js` exports under these names. */
export const FATHER = 'father';
export const MOTHER = 'mother';

/** How many generations are on screen at once (the web's own `LineageRail.VISIBLE`). Depth is
 * not capped; the window moves. */
export const VISIBLE = 3;

const PRIMARY = '#4361ee';
const TEXT = '#E8EEF7';
const MUTED = '#8AA0BC';
const DISABLED = '#4A5A72';

/** The person's own real name, stripped of a defensive "Generation · Name" prefix some lineage
 * sources carry -- never the viewer's "You" label, even when `person.isSelf`. This is what an
 * avatar's `name` prop must always receive: `Avatar.js`'s `initialsFor` takes its initial from
 * whatever string it is given, and "You" is not anybody's name -- it produced a "Y" initial on
 * the viewer's own avatar until this was split out from `shortName`. */
export function realName(person) {
  if (!person) return '';
  return String(person.name || '').replace(/^.*·\s*/, '');
}

/** "You" for the signed-in viewer's own step, their real name otherwise -- the web's own
 * `shortName`. For display text (captions, labels) only -- never for an `Avatar`'s `name` prop;
 * use `realName` there instead. */
export function shortName(person) {
  if (!person) return '';
  return person.isSelf ? 'You' : realName(person);
}

function lifespan(person) {
  if (!person?.birthYear) return '';
  return person.deathYear
    ? `${person.birthYear} – ${person.deathYear}`
    : `${person.birthYear} – present`;
}

/** The father/mother switch sitting between one face and the next -- the web's own
 * `LineageSwitch.jsx`, inlined here rather than a second file: nothing else in this app ever
 * mounts a generation switch on its own. */
function GenerationSwitch({ depth, chosen, hasFather, hasMother, fatherName, motherName, onChoose }) {
  const isMother = chosen === MOTHER;

  return (
    <View style={styles.switchWrap} testID={`people-rail-switch-${depth}`}>
      <TouchableOpacity
        testID={`people-rail-father-${depth}`}
        style={styles.switchHalf}
        disabled={!hasFather}
        onPress={() => hasFather && onChoose?.(depth, FATHER)}
        accessibilityRole="button"
        accessibilityState={{ disabled: !hasFather, selected: hasFather && !isMother }}
        accessibilityLabel={
          hasFather
            ? `Follow the father${fatherName ? `, ${fatherName}` : ''}`
            : 'No father recorded'
        }
      >
        <Ionicons name="male" size={14} color={!hasFather ? DISABLED : (isMother ? MUTED : PRIMARY)} />
      </TouchableOpacity>
      <TouchableOpacity
        testID={`people-rail-mother-${depth}`}
        style={styles.switchHalf}
        disabled={!hasMother}
        onPress={() => hasMother && onChoose?.(depth, MOTHER)}
        accessibilityRole="button"
        accessibilityState={{ disabled: !hasMother, selected: hasMother && isMother }}
        accessibilityLabel={
          hasMother
            ? `Follow the mother${motherName ? `, ${motherName}` : ''}`
            : 'No mother recorded'
        }
      >
        <Ionicons name="female" size={14} color={!hasMother ? DISABLED : (isMother ? PRIMARY : MUTED)} />
      </TouchableOpacity>
    </View>
  );
}

/**
 * @param {Array<{person: object, father: object|null, mother: object|null}>} steps one entry
 *   per generation, oldest-last -- `useLifelineChain`'s own `steps` (real chain, or the
 *   overview's own lineage with no alternatives while switching is unavailable).
 * @param {string[]} path the path as `useLifelineChain` currently has it chosen, one `FATHER`/
 *   `MOTHER` per generation already switched.
 * @param {boolean} canSwitch whether there is genuinely a choice to offer at all -- false while
 *   loading, false with no usable chain (not deployed, no such person, a thrown error) and false
 *   for the chain-fallback case (`useLifelineChain`'s own degrade -- see that file's header).
 *   Both switch halves are still drawn, dimmed and unpressable, exactly as the web's own
 *   `LineageSwitch` draws a parent nobody can follow rather than removing the control outright.
 * @param {string|null} selectedPersonId whose timeline is open right now.
 * @param {(person: object) => void} [onSelectPerson] a face was tapped.
 * @param {(depth: number, parent: 'father'|'mother') => void} [onChoose] a switch half was
 *   tapped, at the generation it sits below.
 */
export default function PeopleRail({
  steps = [],
  path = [],
  canSwitch = false,
  selectedPersonId,
  onSelectPerson,
  onChoose,
}) {
  const [windowStart, setWindowStart] = useState(0);

  if (!steps.length) return null;

  const maxStart = Math.max(0, steps.length - VISIBLE);
  const start = Math.min(windowStart, maxStart);
  const visible = steps.slice(start, start + VISIBLE);

  const selected =
    visible.find((s) => s.person?.personId === selectedPersonId)?.person
    || visible[0]?.person;

  return (
    <View testID="people-rail">
      <Text style={styles.heading}>{TIMELINE_WHOSE_STORY_HEADING_TEXT}</Text>

      <View style={styles.row}>
        {start > 0 && (
          <TouchableOpacity
            testID="people-rail-newer"
            style={styles.step}
            onPress={() => setWindowStart(start - 1)}
            accessibilityRole="button"
            accessibilityLabel="Show a more recent generation"
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons name="chevron-back" size={18} color={MUTED} />
          </TouchableOpacity>
        )}

        {visible.map((step, i) => {
          const depth = start + i;
          const person = step.person;
          const isSelected = Boolean(person) && person.personId === selectedPersonId;
          const hasNext = Boolean(steps[depth + 1]);
          const chosen = path[depth] === MOTHER ? MOTHER : FATHER;

          return (
            <React.Fragment key={person?.personId ?? depth}>
              <TouchableOpacity
                testID={`people-rail-face-${person?.personId ?? depth}`}
                style={styles.face}
                onPress={() => onSelectPerson?.(person)}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={`Show ${shortName(person)}'s timeline`}
              >
                <Avatar
                  src={person?.avatar}
                  name={realName(person)}
                  size={48}
                  style={isSelected ? styles.faceSelected : null}
                />
              </TouchableOpacity>

              {hasNext && (
                <GenerationSwitch
                  depth={depth}
                  chosen={chosen}
                  hasFather={Boolean(step.father) && canSwitch}
                  hasMother={Boolean(step.mother) && canSwitch}
                  fatherName={step.father?.name}
                  motherName={step.mother?.name}
                  onChoose={onChoose}
                />
              )}
            </React.Fragment>
          );
        })}

        {start < maxStart && (
          <TouchableOpacity
            testID="people-rail-older"
            style={styles.step}
            onPress={() => setWindowStart(start + 1)}
            accessibilityRole="button"
            accessibilityLabel="Show an earlier generation"
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons name="chevron-forward" size={18} color={MUTED} />
          </TouchableOpacity>
        )}
      </View>

      {/* One name, not three -- the web's own reasoning, see this file's own header. */}
      {selected && (
        <View style={styles.caption} testID="people-rail-caption">
          <Text style={styles.captionName}>{shortName(selected)}</Text>
          {!!lifespan(selected) && <Text style={styles.captionYears}>{lifespan(selected)}</Text>}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  heading: {
    color: MUTED,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    paddingHorizontal: 18,
    marginTop: 14,
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    gap: 4,
  },
  step: { padding: 4 },
  face: { borderRadius: 26, padding: 2 },
  faceSelected: { borderWidth: 2, borderColor: PRIMARY },
  switchWrap: {
    flexDirection: 'column',
    borderRadius: 999,
    backgroundColor: '#16263f',
    paddingVertical: 2,
    marginHorizontal: 2,
  },
  switchHalf: { paddingVertical: 3, paddingHorizontal: 5, alignItems: 'center' },
  caption: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    paddingHorizontal: 18,
    marginTop: 6,
  },
  captionName: { color: TEXT, fontSize: 14, fontWeight: '700' },
  captionYears: { color: MUTED, fontSize: 12 },
});
