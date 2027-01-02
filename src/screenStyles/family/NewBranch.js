/**
 * 111 T006: the Branch tab, design A (FR-002, FR-006, FR-010 to FR-013, FR-016, FR-017, FR-025),
 * drawn from `FamilyScreen`'s `model`. One drawing for both designs: the households, rows, tree and
 * taps are written once here; only `HouseholdFrame` differs by `look` ('cards' A, 'open' B).
 *
 * - Header (the whole of it is the open/close control, today's accessible name "X's Family, N people"
 *   and expanded state): min 56, padding 12 / 8, the name 17/22 semibold with "N people" 12/16
 *   secondary under it, open or closed (never a pill), and the chevron 20 at the end in a 44 (iOS) /
 *   48 (Android) target. No accent ring or fill when open; pressed feedback is today's (none).
 * - Frame A: one surface card per household (radius 12, 1pt neutral border, no shadow, 8 between
 *   cards); header and body share it, with no inner panel. Hairlines (the neutral border colour)
 *   inset 12: under the header, between the adults, before "Children · N".
 * - Frame B (111 T008, FR-018): no card, border or fill; households sit on the page with no gap, a
 *   1pt neutral hairline inset 12 between them (never across the tree gutter, none after the last).
 *   Everything else, the tree included, is A's. 111 T016: no clear edge in place of A's border, as the
 *   approved B picture (a closed household is header + hairline, 61), so B's content sits 1pt from A's.
 * - Rows: `NewPersonRow branch` (children `small`), 4 under each adult row and under the children list
 *   (111 T016, the approved pictures: adult rows 60). Second lines, stars, dots and taps are today's.
 * - Tree (FR-010): a 6 dot in the full accent at each header's centre, centred 6 from the start of a 16 gutter at the start
 *   of the household; one 1.25 line in the connector (the accent blended over the page, computed in
 *   `src/theme/branchColours`) from dot to dot, only where the household `linksDown`, never below
 *   the last; one household is a dot only.
 * - Children (FR-012): "Children · N" 12.5/17 secondary, 8 above and 4 below; a 1.25 upright 4 into
 *   the content (16 from the household's edge), ending at the last child's centre, then the 16 nested
 *   gutter to each child's circle (32 from the edge), with a branch to it stopping 3 short.
 * - Every tree position comes from `onLayout` (no fixed heights): a household's top is the sum of the
 *   measured heights and gaps above it (a child's, of the children above it), never its own reported y (111 N3: react-native-web reports
 *   onLayout only on a size change, so a household only pushed down would keep its old y). Until measured a dot or branch is
 *   drawn unseen (opacity 0) and a line is not drawn. Tree pieces take no touches and are hidden
 *   from screen readers. Logical start/end only, so everything mirrors in right-to-left.
 * - "No family recorded yet." when you are alone, as today, 12.5/17 secondary (the approved pictures).
 */
import React, { useCallback, useMemo, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { useFrameColours } from '../frame/useFrameColours';
import { useLook } from '../../theme/LookProvider';
import { branchConnector } from '../../theme/branchColours';
import { NewPersonRow } from '../../components/newLook/NewPersonRow';
import { ChevronDownIcon, ChevronUpIcon } from '../../components/newLook/icons';
import { yearsLine } from '../../components/family/yearsLine';
import { displayName, peopleCount } from '../../components/family/households';
import { useOpenHouseholds } from '../../hooks/useOpenHouseholds';
import { isOwnLoneCard } from '../../screens/familyTapRouting';
import { familyNameOf } from '../../utils/familyName';
import { rowKeyOf, useInlineActions } from './inlineActions';

/** The household frame's fixed measures (FR-005, FR-017): tree gutter, gap between cards, content inset. */
export const BRANCH_FRAME = Object.freeze({ gutter: 16, cardGap: 8, inset: 12, radius: 12, border: 1 });

/** The Branch tree's colours for the current look: the dot is the full accent, the lines the computed connector. */
export function useBranchColours() {
  const { look } = useLook();
  const { panel } = useFrameColours();
  return useMemo(() => ({
    dot: panel.accent,
    connector: branchConnector(look),
    hairline: panel.line,
    surface: panel.solid,
    border: panel.line,
    text: panel.text,
    secondary: panel.secondary,
  }), [look, panel]);
}

/** The handoff's Branch sizes (FR-006, FR-010, FR-012); the target is 44 on iOS, 48 on Android. */
export function useBranchSizes() {
  const target = Platform.OS === 'android' ? 48 : 44;
  return useMemo(() => ({
    header: { minHeight: 56, paddingHorizontal: 12, paddingVertical: 8 },
    name: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
    count: { fontSize: 12, lineHeight: 16 },
    chevron: 20,
    target,
    dot: 6,
    // 111 T016: the dot and line centre, from the gutter's start (the approved pictures).
    dotCentre: 6,
    line: 1.25,
    childrenLabel: { fontSize: 12.5, lineHeight: 17, marginTop: 8, marginBottom: 4 },
    childGutter: 16,
    uprightInset: 4,
    branchGap: 3,
  }), [target]);
}

// `NewPersonRow` pads its press area by 8; the body adds the rest of the 12 inset.
const ROW_PAD = 8;
const BODY_PAD = BRANCH_FRAME.inset - ROW_PAD;

// Tree pieces: no touches, never read by a screen reader.
const HIDDEN = { pointerEvents: 'none', accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' };
const UNSEEN = { opacity: 0 };

const layout = {
  household: { flexDirection: 'row' },
  gutter: { width: BRANCH_FRAME.gutter },
  tree: { position: 'absolute', top: 0, bottom: 0, start: 0, width: BRANCH_FRAME.gutter },
  frameA: { flex: 1, borderRadius: BRANCH_FRAME.radius, borderWidth: BRANCH_FRAME.border },
  // 111 T016: B has no clear edge in place of A's border (the approved B picture: header + hairline).
  frameB: { flex: 1, borderWidth: 0 },
  separator: { height: 1, marginStart: BRANCH_FRAME.inset, marginEnd: BRANCH_FRAME.inset },
  // 111 T009: a group below the tree starts after the tree gutter, so it lines up with the households.
  groupA: { marginStart: BRANCH_FRAME.gutter, marginTop: BRANCH_FRAME.cardGap, borderRadius: BRANCH_FRAME.radius, borderWidth: BRANCH_FRAME.border },
  groupB: { marginStart: BRANCH_FRAME.gutter, borderWidth: 0 },
  groupHeader: { justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center' },
  titles: { flex: 1 },
  chevron: { alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: BODY_PAD },
  // 111 T016: 4 under each adult row and under the children list (the approved pictures).
  adult: { paddingBottom: 4 },
  rule: { height: 1, marginStart: ROW_PAD, marginEnd: ROW_PAD },
  childrenLabel: { paddingStart: ROW_PAD },
  childActions: { paddingStart: ROW_PAD, paddingEnd: ROW_PAD },
  childLines: { position: 'absolute', top: 0, bottom: 0, start: 0, end: 0 },
  hint: { fontSize: 12.5, lineHeight: 17, textAlign: 'center', paddingVertical: 12 },
};

// The star's own touch area, at least 44 (a stable object, so the star is not redrawn needlessly);
// `NewPersonRow branch` gives it the 44/48 column and its glyph sizes.
const STAR_TARGET = { minWidth: 44, minHeight: 44 };

/** Keeps a measured value per key, redrawing only when it changes. */
function useMeasures() {
  const [values, setValues] = useState({});
  const set = useCallback((key, value) => {
    setValues((v) => {
      const old = v[key];
      if (old && Object.keys(value).every((k) => old[k] === value[k])) return v;
      return { ...v, [key]: value };
    });
  }, []);
  return [values, set];
}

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
  const { hairline } = useBranchColours();
  return <View testID="new-branch-rule" style={[layout.rule, { backgroundColor: hairline }]} />;
}

/**
 * The household frame (research R3), the only part that differs between the designs.
 * - A (`cards`): one surface card, radius 12, a 1pt neutral border, no shadow.
 * - B (`open`): no card, border or fill: the household sits on the page. A 1pt neutral hairline
 *   at its end, inset 12 to the content, separates it from the next (`separator`); none after the
 *   last. It lies inside the frame, so it never crosses the tree gutter beside it.
 * Neither adds pressed feedback: the header and rows keep today's.
 */
export function HouseholdFrame({ look = 'cards', separator = false, children }) {
  const { surface, border, hairline } = useBranchColours();
  if (look === 'open') {
    return (
      <View testID="new-household-frame" style={layout.frameB}>
        {children}
        {separator ? (
          <View testID="new-household-separator" {...HIDDEN} style={[layout.separator, { backgroundColor: hairline }]} />
        ) : null}
      </View>
    );
  }
  return <View testID="new-household-frame" style={[layout.frameA, { backgroundColor: surface, borderColor: border }]}>{children}</View>;
}

/**
 * 111 T009 (FR-014): a group below the tree ("placed by a word", "not placed"), with no dot or line.
 * It starts after the 16 tree gutter, so it lines up with the households, in the household frame of
 * the chosen design: A a surface card (radius 12, 1pt neutral border, no shadow) 8 below the tree;
 * B no card, border or fill, with a 1pt neutral hairline above it, inset 12 as the separators between
 * households. An optional header (the household header's sizes: the title 17/22 semibold, its help
 * line 12/16 secondary, padding 12 / 8), then the rows with a hairline between them, at the content
 * inset (drawn only when something is above it: `above`, default true). `rows` are `NewPersonRow branch` rows (or boxes holding one); `titleRole` is passed to the title.
 */
export function BranchGroup({ look = 'cards', testID, title, hint, titleRole, rows, above = true }) {
  const { surface, border, hairline, text, secondary } = useBranchColours();
  const sizes = useBranchSizes();
  const list = (rows || []).filter(Boolean);
  const frame = look === 'open'
    ? layout.groupB
    : [layout.groupA, { backgroundColor: surface, borderColor: border }];
  return (
    <View testID="new-branch-group" style={frame}>
      {look === 'open' && above ? (
        <View testID="new-branch-group-hairline" {...HIDDEN} style={[layout.separator, { backgroundColor: hairline }]} />
      ) : null}
      <View testID={testID}>
        {title ? (
          <View testID="new-branch-group-header" style={[layout.groupHeader, sizes.header]}>
            <Text accessibilityRole={titleRole} style={[sizes.name, { color: text }]}>{title}</Text>
            {hint ? <Text style={[sizes.count, { color: secondary }]}>{hint}</Text> : null}
          </View>
        ) : null}
        <View style={layout.body}>
          {list.map((row, i) => (
            <React.Fragment key={row.key ?? i}>
              {i > 0 || title ? <Rule /> : null}
              {row}
            </React.Fragment>
          ))}
        </View>
      </View>
    </View>
  );
}

/**
 * The children: "Children · N", then the rows in the nested gutter with the upright and a branch to
 * each circle, laid over them from the measured rows. A child's open actions (T021) sit below its
 * row, so the branch stays level with the row and the upright runs on past them.
 */
function Children({ list }) {
  const { connector, secondary } = useBranchColours();
  const sizes = useBranchSizes();
  const [items, setItem] = useMeasures();
  const [rows, setRow] = useMeasures();
  // In the body's coordinates (the household's edge plus 4): the upright 4 into the content (12), the
  // circle the 16 nested gutter after it (28, so 32 from the edge); the rows pad 8, so the list pads 20.
  const uprightAt = ROW_PAD + sizes.uprightInset;
  const circleAt = uprightAt + sizes.childGutter;
  const listPad = circleAt - ROW_PAD;
  const branchLength = circleAt - sizes.branchGap - uprightAt;
  // Kept per child (its key), not per position, so a child that moves keeps its own measure.
  // 111 N3: a child item's top is the sum of the measured heights of the items above it (they sit
  // with no space between them), never its own reported y: react-native-web fires onLayout only on a
  // size change, so a child pushed down by an earlier child's open actions never reports its new y.
  const tops = {};
  list.reduce((top, { key }) => {
    tops[key] = top;
    return top != null && items[key] ? top + items[key].height : null;
  }, 0);
  const centreOf = (key) => (tops[key] != null && items[key] && rows[key] ? tops[key] + rows[key].height / 2 : null);
  const lastCentre = list.length > 0 ? centreOf(list[list.length - 1].key) : null;
  const line = { position: 'absolute', start: uprightAt, backgroundColor: connector };
  return (
    <>
      <Text testID="new-branch-children-label" style={[sizes.childrenLabel, layout.childrenLabel, { color: secondary }]}>
        {`Children · ${list.length}`}
      </Text>
      <View testID="new-branch-children" style={{ paddingStart: listPad, paddingBottom: layout.adult.paddingBottom }}>
        {list.map(({ key, row, actions }) => (
          <View key={key} testID="new-branch-child-item" onLayout={(e) => setItem(key, { height: e.nativeEvent.layout.height })}>
            <View testID="new-branch-child" onLayout={(e) => setRow(key, { height: e.nativeEvent.layout.height })}>
              {row}
            </View>
            {actions ? <View testID="new-branch-child-actions" style={layout.childActions}>{actions}</View> : null}
          </View>
        ))}
        {/* After the rows, so the lines are drawn above them (a selected row's fill never hides a branch). */}
        <View testID="new-branch-child-lines" style={layout.childLines} {...HIDDEN}>
          {lastCentre != null ? (
            <View testID="new-branch-upright" {...HIDDEN} style={{ ...line, width: sizes.line, top: 0, height: lastCentre }} />
          ) : null}
          {list.map(({ key }) => {
            const centre = centreOf(key);
            return (
              <View
                key={key}
                testID="new-branch-branch"
                {...HIDDEN}
                style={[
                  { ...line, width: branchLength, height: sizes.line, top: (centre ?? 0) - sizes.line / 2 },
                  centre == null ? UNSEEN : null,
                ]}
              />
            );
          })}
        </View>
      </View>
    </>
  );
}

function HouseholdBody({ household, model, rowProps }) {
  const { head, spouse, children } = household;
  const { birthYears } = model.tree;
  const yearsOf = (person) => yearsLine({ ...person, birthYear: person.birthYear ?? birthYears?.get(person.id) ?? null });
  const list = children.map((child, i) => {
    const { children: actions, ...props } = rowProps(child, model.people.onMemberPress, household.key);
    return {
      key: child.id ?? i,
      actions,
      row: <NewPersonRow {...props} branch small lines={linesOf(child, { years: yearsOf(child) })} />,
    };
  });
  return (
    <View testID="new-household-body" style={layout.body}>
      <Rule />
      <View testID="new-branch-adult" style={layout.adult}>
        <NewPersonRow
          {...rowProps(head, model.people.onChainCardPress, household.key)}
          branch
          lines={linesOf(head, { years: yearsLine(head) })}
        />
      </View>
      {spouse ? <Rule /> : null}
      {spouse ? (
        <View testID="new-branch-adult" style={layout.adult}>
          <NewPersonRow
            {...rowProps(spouse, model.people.onMemberPress, household.key)}
            branch
            lines={linesOf(spouse, { role: spouseRole(spouse), years: yearsOf(spouse) })}
          />
        </View>
      ) : null}
      {children.length > 0 ? <Rule /> : null}
      {children.length > 0 ? <Children list={list} /> : null}
    </View>
  );
}

/** The header: the whole of it opens and closes the household. */
function HouseholdHeader({ household, open, onToggle, onLayout }) {
  const { text, secondary } = useBranchColours();
  const sizes = useBranchSizes();
  const count = peopleCount(household.people.length);
  const Chevron = open ? ChevronUpIcon : ChevronDownIcon;
  return (
    <Pressable
      testID="new-household-toggle"
      accessibilityRole="button"
      accessibilityLabel={`${household.name}, ${count}`}
      accessibilityState={{ expanded: !!open }}
      onPress={() => onToggle(household.key)}
      onLayout={onLayout}
      style={[layout.header, sizes.header]}
    >
      <View style={layout.titles}>
        <Text testID="new-household-name" style={[sizes.name, { color: text }]}>{household.name}</Text>
        <Text testID="new-household-count" style={[sizes.count, { color: secondary }]}>{count}</Text>
      </View>
      {/* The target reaches into the header's end padding, so the chevron itself sits at the 12 inset
          on both platforms (the whole header is the touch area, so the target is only placement). */}
      <View
        testID="new-household-chevron"
        style={[layout.chevron, { width: sizes.target, height: sizes.target, marginEnd: -(sizes.target - sizes.chevron) / 2 }]}
      >
        <Chevron size={sizes.chevron} color={secondary} />
      </View>
    </Pressable>
  );
}

/** The households the tree draws: the branches, or the stand-in owner when the tree has nobody. */
export function branchesOf(model) {
  const { branchData, standInOwner } = model.tree;
  const fromTree = branchData?.branches || [];
  return fromTree.length > 0 ? fromTree : standInOwner ? [standInOwner] : [];
}

/** Today's "No family recorded yet." (you alone, nobody placed by a word); the same wherever the tree style is. */
function ownerIsAlone(model, branches) {
  return branches.length === 1 && isOwnLoneCard(branches[0]) && !(model.tree.branchData?.byWord || []).length;
}

/** Drawn while the tree style is still loading: only the empty state, never a household (no flash of A). */
export function NewBranchEmpty({ model }) {
  const { secondary } = useBranchColours();
  return ownerIsAlone(model, branchesOf(model)) ? (
    <View testID="new-branch">
      <Text style={[layout.hint, { color: secondary }]}>No family recorded yet.</Text>
    </View>
  ) : null;
}

export default function NewBranch({ model, look = 'cards' }) {
  const { dot, connector, secondary } = useBranchColours();
  const sizes = useBranchSizes();
  const { branchData, standInOwner } = model.tree;
  const { selectedId, starFor } = model.people;
  const fromTree = branchData?.branches || [];
  const branches = useMemo(
    () => (fromTree.length > 0 ? fromTree : standInOwner ? [standInOwner] : []),
    [fromTree, standInOwner],
  );
  const households = useMemo(() => householdsFrom(branches), [branches]);
  const [isOpen, toggle] = useOpenHouseholds(households, selectedId, model.everyone.everyoneReload);
  // Stable, so the stars are not redrawn; `NewPersonRow branch` sizes and colours the glyph by state.
  const glyphStyle = useMemo(() => ({ fontSize: 20, color: secondary }), [secondary]);
  const [rowSizes, setRowSize] = useMeasures();
  const [headers, setHeader] = useMeasures();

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

  const ownerAlone = ownerIsAlone(model, branches);

  // A header's centre within its household row (the frame starts at the row's top), once measured.
  // Measures are kept per household (its key), not per position: after the list shifts, a header
  // that did not change size reports nothing new, and must not inherit another household's measure.
  const keyOf = (i) => households[i].key ?? i;
  const centreIn = (i) => {
    const h = headers[keyOf(i)];
    return h ? h.y + h.height / 2 : null;
  };
  // 111 N3: the gap below a household row (A's 8 between cards; B none, none after the last).
  const gapAfter = (i) => (look !== 'open' && i < households.length - 1 ? BRANCH_FRAME.cardGap : 0);
  // A household row's top in the list, from the measured HEIGHTS of the rows above it plus the gaps
  // between them (nothing else sits between rows), never from a row's own reported y: react-native-web
  // fires onLayout only when a view's size changes, so a row that is only pushed down (one above it
  // opened, or its actions opened) never reports its new y. Unknown until every row above is measured.
  const tops = [];
  for (let i = 0, top = 0; i < households.length; i += 1) {
    tops.push(top);
    const size = rowSizes[keyOf(i)];
    top = top != null && size ? top + size.height + gapAfter(i) : null;
  }
  // The same, in the list: the household row's derived top plus that.
  const centreAt = (i) => {
    const top = tops[i];
    return top != null && rowSizes[keyOf(i)] && centreIn(i) != null ? top + centreIn(i) : null;
  };
  const lines = [];
  for (let i = 0; i < households.length - 1; i += 1) {
    const from = centreAt(i);
    const to = centreAt(i + 1);
    if (households[i].head.linksDown === true && from != null && to != null) {
      lines.push(
        <View
          key={`line-${i}`}
          testID="new-branch-line"
          {...HIDDEN}
          style={{
            position: 'absolute', start: sizes.dotCentre - sizes.line / 2, width: sizes.line, top: from, height: to - from, backgroundColor: connector,
          }}
        />,
      );
    }
  }

  return (
    <View testID="new-branch">
      {households.map((household, i) => {
        const centre = centreIn(i);
        return (
          <View
            key={household.key ?? i}
            testID="new-household"
            onLayout={(e) => setRowSize(keyOf(i), { height: e.nativeEvent.layout.height })}
            style={[layout.household, gapAfter(i) ? { marginBottom: gapAfter(i) } : null]}
          >
            <View testID="new-branch-gutter" style={layout.gutter} {...HIDDEN}>
              <View
                testID="new-branch-dot"
                {...HIDDEN}
                style={[
                  {
                    position: 'absolute', start: sizes.dotCentre - sizes.dot / 2, width: sizes.dot, height: sizes.dot,
                    borderRadius: sizes.dot / 2, top: (centre ?? 0) - sizes.dot / 2, backgroundColor: dot,
                  },
                  centre == null ? UNSEEN : null,
                ]}
              />
            </View>
            <HouseholdFrame look={look} separator={i < households.length - 1}>
              <HouseholdHeader
                household={household}
                open={isOpen(household.key)}
                onToggle={toggle}
                onLayout={(e) => setHeader(keyOf(i), { y: e.nativeEvent.layout.y, height: e.nativeEvent.layout.height })}
              />
              {isOpen(household.key) ? <HouseholdBody household={household} model={model} rowProps={rowProps} /> : null}
            </HouseholdFrame>
          </View>
        );
      })}
      {/* After the households, so the line is drawn above the gap between cards. */}
      {lines.length > 0 ? <View testID="new-branch-tree" style={layout.tree} {...HIDDEN}>{lines}</View> : null}
      {ownerAlone ? (
        <Text style={[layout.hint, { color: secondary }]}>No family recorded yet.</Text>
      ) : null}
    </View>
  );
}

export { NewBranch };
