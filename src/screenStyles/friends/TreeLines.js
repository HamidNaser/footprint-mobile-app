/**
 * 092 T006: the New Friends tree's dashed connecting lines and category icons (FR-009, FR-020,
 * FR-021, FR-022, SC-004), as on the website and the agreed drawing.
 *
 * - `Trunk`: 14px under your card's centre (left edge 35; the card is 72 wide).
 * - `TreeRow`: wraps one place's box (padding-left 62, 10 below). It draws, after the box:
 *   an upright at left 35 running the row's full height including the 10px gap (the last row's
 *   only from the top to 20), a 26px branch from left 36, 19 from the row top, ending on the box at
 *   62, and on the first place of a kind the category icon: a 34px strong circle at left 19 / top 3,
 *   2px white (`palette.onPrimary`) border, 15px white line icon, labelled "Education" / "Work",
 *   drawn last so it sits above the lines.
 *
 * Every line is 2px dashed, drawn with `react-native-svg` (a one-sided `borderStyle: 'dashed'` is
 * unreliable, above all on Android) in the frame's `connector` colour: `c` 55% mixed with white in
 * White and Dark alike (FR-020, screen-look common.md section 13, as New Family). The upright's svg
 * is `100%` tall inside a view pinned to the row's top and bottom, so it stretches with the row for
 * any box height (30 friends, long names, large text) and the pieces stay joined. The lines take
 * no touches.
 */
import React from 'react';
import { View } from 'react-native';
import Svg, { Line } from 'react-native-svg';

import { useLook } from '../../theme/LookProvider';
import { useFrameColours } from '../frame/useFrameColours';
import { BriefcaseIcon, GraduationCapIcon } from './icons';

const LINE = 2;
// The website's 2px CSS dashed border, as drawn: 6 on, 4 off.
const DASH = '6 4';
const LINE_LEFT = 35; // under the centre of your 72px card
const TRUNK = 14;
const ROW_PAD = 62; // the box's left edge
const ROW_GAP = 10;
const LAST_UPRIGHT = 20;
const BRANCH_LEFT = 36;
const BRANCH_TOP = 19;
const BRANCH = ROW_PAD - BRANCH_LEFT; // 26: touches the box
const ICON = 34;
const ICON_BORDER = 2;
const GLYPH = 15;

const layout = {
  trunk: { marginLeft: LINE_LEFT, width: LINE, height: TRUNK },
  row: { position: 'relative', paddingLeft: ROW_PAD, paddingBottom: ROW_GAP },
  upright: { position: 'absolute', left: LINE_LEFT, width: LINE, top: 0, bottom: 0 },
  uprightLast: { position: 'absolute', left: LINE_LEFT, width: LINE, top: 0, height: LAST_UPRIGHT },
  branch: { position: 'absolute', left: BRANCH_LEFT, top: BRANCH_TOP, width: BRANCH, height: LINE },
  icon: {
    position: 'absolute', left: 19, top: 3, width: ICON, height: ICON, borderRadius: ICON / 2,
    borderWidth: ICON_BORDER, alignItems: 'center', justifyContent: 'center',
  },
};

const CATEGORY_GLYPHS = { education: GraduationCapIcon, work: BriefcaseIcon };

/** One 2px dashed line in the connector colour; `length` may be `'100%'` to follow its box. */
function Dashed({ vertical, length }) {
  const { panel } = useFrameColours();
  const stroke = { stroke: panel.connector, strokeWidth: LINE, strokeDasharray: DASH };
  return vertical ? (
    <Svg width={LINE} height={length}>
      <Line x1={LINE / 2} x2={LINE / 2} y1={0} y2={length} {...stroke} />
    </Svg>
  ) : (
    <Svg width={length} height={LINE}>
      <Line x1={0} x2={length} y1={LINE / 2} y2={LINE / 2} {...stroke} />
    </Svg>
  );
}

/** The 14px dashed line under your card. */
export function Trunk() {
  return (
    <View testID="friends-tree-trunk" pointerEvents="none" style={layout.trunk}>
      <Dashed vertical length={TRUNK} />
    </View>
  );
}

/** The round icon of a category ("Education" / "Work"), on the upright and the branch. */
function CategoryIcon({ category }) {
  const { panel } = useFrameColours();
  const { palette } = useLook();
  const Glyph = CATEGORY_GLYPHS[category.id];
  return (
    <View
      testID="friends-tree-category"
      accessible
      accessibilityRole="image"
      accessibilityLabel={category.name}
      pointerEvents="none"
      style={[layout.icon, { backgroundColor: panel.strong, borderColor: palette.onPrimary }]}
    >
      {Glyph ? <Glyph color={palette.onPrimary} size={GLYPH} /> : null}
    </View>
  );
}

/**
 * One place row: the box (`children`) with its upright, branch and, when `category` is set, the
 * category icon. `isLast` stops the upright at the branch.
 */
export function TreeRow({ category, isLast, children }) {
  return (
    <View testID="friends-tree-row" style={layout.row}>
      {children}
      {isLast ? (
        <View testID="friends-tree-upright-last" pointerEvents="none" style={layout.uprightLast}>
          <Dashed vertical length={LAST_UPRIGHT} />
        </View>
      ) : (
        <View testID="friends-tree-upright" pointerEvents="none" style={layout.upright}>
          <Dashed vertical length="100%" />
        </View>
      )}
      <View testID="friends-tree-branch" pointerEvents="none" style={layout.branch}>
        <Dashed length={BRANCH} />
      </View>
      {category ? <CategoryIcon category={category} /> : null}
    </View>
  );
}

export default TreeRow;
