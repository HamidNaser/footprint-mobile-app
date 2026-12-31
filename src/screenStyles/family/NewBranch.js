/**
 * 088 T014: the New Branch tab (FR-018, FR-019, FR-022, FR-025, FR-026, FR-027), drawn from
 * `FamilyScreen`'s `model` on the 084 frame.
 *
 * - One `Card` per household, headed "X's Family". Open: "N people" below the name and an up
 *   chevron, with the strong-edge border; closed: an "N people" pill and a down chevron. No faces,
 *   no colour per household. Which households are open is today's rule (`useOpenHouseholds`: the
 *   first and the selected person's, reset each time Family shows), and the header's accessible
 *   name is today's "X's Family, N people".
 * - An open card: head, spouse, "Children · N" and the children, each part below a 1px line rule.
 *   Second lines are today's: the year line, "(wife)" / "(husband)", "with X", "Added by hand, no
 *   account". Every row but your own has today's star (17px, text colour) and three dots. Taps
 *   use the screen's own handlers, so the books open with Classic's params (FR-022).
 * - Children lines (FR-025, research R5): views, not borders. Each child row holds an absolute 2px
 *   upright at left 14 (top -1 to the row's bottom; the last child's to its middle plus 2) and a
 *   2px branch at 50% from left 14, 18 long, ending on the circle. Offsets are percentages of the
 *   row, so the pieces stay joined for any name length or text size.
 * - Household line (FR-026): a 10px dot in a left gutter; a 2px rail above the dot where the
 *   previous household `linksDown`, below it where this one does. The gutter includes the gap
 *   between cards, so a rail is unbroken across it. One household: a dot only.
 * - "No family recorded yet." when you are alone, as today.
 */
import React, { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Card } from '../frame/Card';
import { Pill } from '../frame/Pill';
import { useFrameColours } from '../frame/useFrameColours';
import { NewPersonRow } from '../../components/newLook/NewPersonRow';
import { ChevronDownIcon, ChevronUpIcon } from '../../components/newLook/icons';
import { yearsLine } from '../../components/family/yearsLine';
import { displayName, peopleCount } from '../../components/family/households';
import { useOpenHouseholds } from '../../hooks/useOpenHouseholds';
import { isOwnLoneCard } from '../../screens/familyTapRouting';
import { familyNameOf } from '../../utils/familyName';
import { rowKeyOf, useInlineActions } from './inlineActions';

const LINE = 2;
const DOT = 10;
const GUTTER = 16;
const DOT_TOP = 17; // the dot sits level with the household's name
const DOT_LEFT = 1;
const RAIL_LEFT = DOT_LEFT + DOT / 2 - LINE / 2; // the rail runs through the dot's centre
const CARD_GAP = 5;
// The children's circles start 32 from the card's inner edge (brief "Exact look"); `NewPersonRow`
// already pads its press area by 8, so the row adds the other 24.
const ROW_PAD = 8;
const CHILD_INSET = 32;
const UPRIGHT_LEFT = 14;
const BRANCH_LENGTH = CHILD_INSET - UPRIGHT_LEFT; // 18: ends on the circle

const layout = {
  household: { flexDirection: 'row' },
  gap: { paddingBottom: CARD_GAP },
  gutter: { width: GUTTER },
  dot: { position: 'absolute', top: DOT_TOP, left: DOT_LEFT, width: DOT, height: DOT, borderRadius: DOT / 2 },
  railAbove: { position: 'absolute', top: 0, height: DOT_TOP + DOT / 2, left: RAIL_LEFT, width: LINE },
  railBelow: { position: 'absolute', top: DOT_TOP + DOT / 2, bottom: 0, left: RAIL_LEFT, width: LINE },
  // The gutter stretches to the card only, not into the row's gap below it: the rail goes on
  // through the gap to the row's outer edge, where the next household's rail above starts.
  railThroughGap: { bottom: -CARD_GAP },
  card: { flex: 1, paddingVertical: 6, paddingHorizontal: 8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  titles: { flex: 1 },
  name: { fontSize: 13, fontWeight: '600' },
  count: { fontSize: 11, opacity: 0.75 },
  rule: { height: 1, marginVertical: 6 },
  childrenLabel: { fontSize: 11, opacity: 0.75, paddingTop: 2, paddingBottom: 2 },
  childRow: { paddingVertical: 4, paddingLeft: CHILD_INSET - ROW_PAD },
  upright: { position: 'absolute', left: UPRIGHT_LEFT, top: -1, bottom: 0, width: LINE },
  // The last child's upright ends at the row's middle plus 2: its bottom edge at 50%, pushed 2 down.
  uprightLast: { position: 'absolute', left: UPRIGHT_LEFT, top: -1, bottom: '50%', marginBottom: -2, width: LINE },
  // T021: a child's open actions, aligned with the row; the upright runs on through them.
  childActions: { paddingLeft: CHILD_INSET - ROW_PAD, paddingBottom: 4 },
  uprightThrough: { position: 'absolute', left: UPRIGHT_LEFT, top: 0, bottom: 0, width: LINE },
  branch: { position: 'absolute', left: UPRIGHT_LEFT, top: '50%', marginTop: -LINE / 2, width: BRANCH_LENGTH, height: LINE },
  hint: { fontSize: 11, opacity: 0.75, textAlign: 'center', paddingVertical: 12 },
};

// The star's own touch area, at least 44 (a stable object, so the star is not redrawn needlessly).
const STAR_TARGET = { minWidth: 44, minHeight: 44 };

const spouseRole = (spouse) => (spouse.gender === 'female' ? 'wife' : spouse.gender === 'male' ? 'husband' : null);

/** Today's second-line parts for a row, in order; `NewPersonRow` joins the present ones with " · ". */
function linesOf(person, { role, years }) {
  return [
    role ? `(${role})` : null,
    years,
    person.with ? `with ${person.with}` : null,
    person.addedByHand ? 'Added by hand, no account' : null,
  ];
}

// Not `householdsOf`: that one also works out a colour and tint per household, which New has none of.
/** Households from the branches, in order: what `useOpenHouseholds` reads (a key and the people). */
function householdsFrom(branches) {
  return branches.map((unit) => {
    const children = Array.isArray(unit.children) ? unit.children : [];
    return {
      key: unit.id,
      name: familyNameOf(unit.name),
      head: unit,
      spouse: unit.spouse || null,
      children,
      people: [unit, ...(unit.spouse ? [unit.spouse] : []), ...children],
    };
  });
}

function Rule() {
  const { panel } = useFrameColours();
  return <View testID="new-branch-rule" style={[layout.rule, { backgroundColor: panel.line }]} />;
}

/** The dot and the rail pieces at a household's left. */
function Gutter({ above, below, gapBelow }) {
  const { panel } = useFrameColours();
  const colour = { backgroundColor: panel.connector };
  return (
    <View style={layout.gutter}>
      {above ? <View testID="new-branch-rail-above" pointerEvents="none" style={[layout.railAbove, colour]} /> : null}
      {below ? <View testID="new-branch-rail-below" pointerEvents="none" style={[layout.railBelow, gapBelow ? layout.railThroughGap : null, colour]} /> : null}
      <View testID="new-branch-dot" pointerEvents="none" style={[layout.dot, colour]} />
    </View>
  );
}

/**
 * One child row with its upright and its branch. Its open actions (T021) sit below the row, outside
 * the lined part, so the branch stays level with the row; the upright goes on past them to the
 * next child, and stops at the last child's middle as before.
 */
function ChildLines({ last, actions, children }) {
  const { panel } = useFrameColours();
  const colour = { backgroundColor: panel.connector };
  return (
    <View testID="new-branch-child-item">
      <View testID="new-branch-child" style={layout.childRow}>
        {children}
        {/* After the row, so they are drawn above it (a selected row's fill never hides the branch);
            they take no touches, so the row under them stays pressable. */}
        <View testID={last ? 'new-branch-upright-last' : 'new-branch-upright'} pointerEvents="none" style={[last ? layout.uprightLast : layout.upright, colour]} />
        <View testID="new-branch-branch" pointerEvents="none" style={[layout.branch, colour]} />
      </View>
      {actions ? (
        <View testID="new-branch-child-actions" style={layout.childActions}>
          {actions}
          {last ? null : <View testID="new-branch-upright-through" pointerEvents="none" style={[layout.uprightThrough, colour]} />}
        </View>
      ) : null}
    </View>
  );
}

function HouseholdBody({ household, model, rowProps }) {
  const { panel } = useFrameColours();
  const { head, spouse, children } = household;
  const { birthYears } = model.tree;
  const yearsOf = (person) => yearsLine({ ...person, birthYear: person.birthYear ?? birthYears?.get(person.id) ?? null });
  return (
    <>
      <Rule />
      <NewPersonRow
        {...rowProps(head, model.people.onChainCardPress, household.key)}
        lines={linesOf(head, { years: yearsLine(head) })}
      />
      {spouse ? (
        <>
          <Rule />
          <NewPersonRow
            {...rowProps(spouse, model.people.onMemberPress, household.key)}
            lines={linesOf(spouse, { role: spouseRole(spouse), years: yearsOf(spouse) })}
          />
        </>
      ) : null}
      {children.length > 0 ? (
        <>
          <Rule />
          <Text testID="new-branch-children-label" style={[layout.childrenLabel, { color: panel.text }]}>
            {`Children · ${children.length}`}
          </Text>
          {children.map((child, i) => {
            const { children: actions, ...props } = rowProps(child, model.people.onMemberPress, household.key);
            return (
              <ChildLines key={child.id ?? i} last={i === children.length - 1} actions={actions}>
                <NewPersonRow {...props} small lines={linesOf(child, { years: yearsOf(child) })} />
              </ChildLines>
            );
          })}
        </>
      ) : null}
    </>
  );
}

function HouseholdCard({ household, open, onToggle, children }) {
  const { panel } = useFrameColours();
  const count = peopleCount(household.people.length);
  return (
    <Card open={open} style={layout.card}>
      <Pressable
        testID="new-household-toggle"
        accessibilityRole="button"
        accessibilityLabel={`${household.name}, ${count}`}
        accessibilityState={{ expanded: !!open }}
        onPress={() => onToggle(household.key)}
        style={layout.header}
      >
        <View style={layout.titles}>
          <Text testID="new-household-name" style={[layout.name, { color: panel.text }]}>{household.name}</Text>
          {open ? <Text testID="new-household-count" style={[layout.count, { color: panel.text }]}>{count}</Text> : null}
        </View>
        {open ? null : <Pill label={count} />}
        {open ? <ChevronUpIcon color={panel.text} /> : <ChevronDownIcon color={panel.text} />}
      </Pressable>
      {open ? children : null}
    </Card>
  );
}

export default function NewBranch({ model }) {
  const { panel } = useFrameColours();
  const { branchData, standInOwner } = model.tree;
  const { selectedId, starFor } = model.people;
  const fromTree = branchData?.branches || [];
  const branches = useMemo(
    () => (fromTree.length > 0 ? fromTree : standInOwner ? [standInOwner] : []),
    [fromTree, standInOwner],
  );
  const households = useMemo(() => householdsFrom(branches), [branches]);
  const [isOpen, toggle] = useOpenHouseholds(households, selectedId, model.everyone.everyoneReload);
  const glyphStyle = useMemo(() => ({ fontSize: 17, color: panel.text }), [panel.text]);

  // T021: the dots open the person's actions under the row; the key is household plus person.
  const actions = useInlineActions(model);

  // What every row shares: today's star and dots (never on your own row), the tap, the selection,
  // and the open actions as the row's inline area.
  const rowProps = (person, onTap, householdKey) => ({
    name: person.name || '',
    displayName: displayName(person.name || ''),
    uri: person.avatar ?? null,
    star: !person.isMe && starFor ? starFor(person.linkedUserId, person.name, STAR_TARGET, glyphStyle) : null,
    onDots: person.isMe ? undefined : actions.dotsFor(rowKeyOf(householdKey, person.id), person),
    children: person.isMe ? null : actions.panelFor(rowKeyOf(householdKey, person.id)),
    selected: selectedId != null && selectedId === person.id,
    onPress: () => onTap(person),
  });

  const ownerAlone = branches.length === 1 && isOwnLoneCard(branches[0]) && !(branchData?.byWord || []).length;

  return (
    <View testID="new-branch">
      {households.map((household, i) => (
        <View
          key={household.key ?? i}
          testID="new-household"
          style={[layout.household, i < households.length - 1 ? layout.gap : null]}
        >
          <Gutter
            above={i > 0 && households[i - 1].head.linksDown === true}
            below={household.head.linksDown === true}
            gapBelow={i < households.length - 1}
          />
          <HouseholdCard household={household} open={isOpen(household.key)} onToggle={toggle}>
            <HouseholdBody household={household} model={model} rowProps={rowProps} />
          </HouseholdCard>
        </View>
      ))}
      {ownerAlone ? (
        <Text style={[layout.hint, { color: panel.text }]}>No family recorded yet.</Text>
      ) : null}
    </View>
  );
}

export { NewBranch };
