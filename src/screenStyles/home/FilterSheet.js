/**
 * 086 T013 (FR-015, FR-040, FR-044): the Filter bottom panel of New Home.
 *
 * A `Modal` (transparent, sliding up; Android Back through `onRequestClose`) over a dim in
 * `palette.overlayLight`. The panel: page colour, 18px top corners, a 38×4 grey grab bar
 * (`palette.sheetHandle`), the title "Show memories from" (13px semibold), then the rows Everyone,
 * Family, Friends, Favorites (✓ on the current option) and "Choose people ›" with "N chosen" when
 * any are chosen. Each row: a 17px line icon, a 13.5px label, padding 11 / 6, a 1px line above it,
 * at least 44 high, role `button` with an accessible name.
 *
 * Props: `visible`, `option` (current), `chosenCount`, `onPick(option)` (one of the four: the
 * screen applies it and closes), `onClose` (the dim or Android Back: no change) and
 * `onChoosePeople` (the screen then sets `choosing`).
 *
 * T014 (FR-017, FR-040): with `choosing` the same Modal grows to 78% of the screen and holds
 * `ChoosePeople` instead of the title and rows, with `chosen` as its working copy's start,
 * `onBack` (its back arrow, to the options) and `onApplyChosen(list)` (its bottom button). The dim
 * and Android Back still call `onClose`, so they keep the previous choice.
 *
 * T015: while hidden (sliding out) the panel keeps the content and height it last showed, so
 * closing from Choose people never flickers back to the short options; `choosing` is read only while
 * `visible`. `onApplyChosen(list, namesById)` also hands back the chosen people's grid names.
 *
 * Colours: `useFrameColours()` (page, panel) inline; dim and grab bar from the palette.
 */
import React, { useRef } from 'react';
import { Modal, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLook } from '../../theme/LookProvider';
import { useFrameColours } from '../frame/useFrameColours';
import { ChoosePeople } from './ChoosePeople';
import { HouseIcon, PeopleIcon, PersonPlusIcon, StarIcon } from './icons';
import {
  HOME_CHOOSE_PEOPLE, HOME_CLOSE_PANEL, HOME_FILTER_OPTIONS, HOME_FILTER_TITLE, homeChosenCount,
} from './wording';

const ICON_SIZE = 17;
const TALL = 0.78;
const OPTIONS = Object.freeze([
  Object.freeze({ id: 'everyone', Icon: PeopleIcon }),
  Object.freeze({ id: 'family', Icon: HouseIcon }),
  Object.freeze({ id: 'friends', Icon: PersonPlusIcon }),
  Object.freeze({ id: 'favorites', Icon: StarIcon }),
]);

const layout = {
  overlay: { flex: 1, justifyContent: 'flex-end' },
  dim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  panel: { borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingHorizontal: 14, paddingBottom: 12 },
  grabRow: { alignItems: 'center', paddingTop: 8, paddingBottom: 10 },
  grab: { width: 38, height: 4, borderRadius: 2 },
  title: { fontSize: 13, fontWeight: '600', paddingHorizontal: 6, paddingBottom: 8 },
  row: {
    minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 11, paddingHorizontal: 6, borderTopWidth: 1,
  },
  icon: { width: ICON_SIZE, height: ICON_SIZE },
  label: { flex: 1, fontSize: 13.5 },
  aside: { fontSize: 12, opacity: 0.75 },
  mark: { fontSize: 15 },
};

export function FilterSheet({
  visible, option, chosenCount = 0, onPick, onClose, onChoosePeople,
  choosing = false, chosen, onBack, onApplyChosen,
}) {
  const { palette } = useLook();
  const { page, panel } = useFrameColours();
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();
  const lastChoosing = useRef(choosing);
  if (visible) lastChoosing.current = choosing;
  const tall = visible ? choosing : lastChoosing.current;
  const iconColour = panel.text;
  const rowStyle = [layout.row, { borderTopColor: panel.line }];

  const renderIcon = (id, Icon) => (
    <View testID={`filter-row-icon-${id}`} style={layout.icon}>
      <Icon color={iconColour} size={ICON_SIZE} />
    </View>
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={layout.overlay}>
        <Pressable
          testID="filter-sheet-dim"
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={HOME_CLOSE_PANEL}
          style={[layout.dim, { backgroundColor: palette.overlayLight }]}
        />
        <View
          testID="filter-sheet"
          style={[
            layout.panel,
            { backgroundColor: page, paddingBottom: 12 + insets.bottom },
            tall ? { height: screenHeight * TALL } : null,
          ]}
        >
          <View style={layout.grabRow}>
            <View testID="filter-sheet-grab" style={[layout.grab, { backgroundColor: palette.sheetHandle }]} />
          </View>
          {tall ? (
            <ChoosePeople chosen={chosen} onApply={onApplyChosen} onBack={onBack} />
          ) : (
            <>
              <Text testID="filter-sheet-title" accessibilityRole="header" style={[layout.title, { color: panel.text }]}>
                {HOME_FILTER_TITLE}
              </Text>
              {OPTIONS.map(({ id, Icon }) => {
                const current = id === option;
                return (
                  <Pressable
                    key={id}
                    testID={`filter-row-${id}`}
                    onPress={() => onPick(id)}
                    accessibilityRole="button"
                    accessibilityLabel={HOME_FILTER_OPTIONS[id]}
                    accessibilityState={{ selected: current }}
                    style={rowStyle}
                  >
                    {renderIcon(id, Icon)}
                    <Text testID={`filter-row-label-${id}`} style={[layout.label, { color: panel.text }]}>
                      {HOME_FILTER_OPTIONS[id]}
                    </Text>
                    {current ? (
                      <Text testID={`filter-row-check-${id}`} style={[layout.mark, { color: panel.text }]}>✓</Text>
                    ) : null}
                  </Pressable>
                );
              })}
              <Pressable
                testID="filter-row-people"
                onPress={onChoosePeople}
                accessibilityRole="button"
                accessibilityLabel={chosenCount > 0 ? `${HOME_CHOOSE_PEOPLE}, ${homeChosenCount(chosenCount)}` : HOME_CHOOSE_PEOPLE}
                style={rowStyle}
              >
                {renderIcon('people', PeopleIcon)}
                <Text testID="filter-row-label-people" style={[layout.label, { color: panel.text }]}>
                  {HOME_CHOOSE_PEOPLE}
                </Text>
                {chosenCount > 0 ? (
                  <Text testID="filter-row-chosen" style={[layout.aside, { color: panel.text }]}>
                    {homeChosenCount(chosenCount)}
                  </Text>
                ) : null}
                <Text style={[layout.mark, { color: panel.text }]}>›</Text>
              </Pressable>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

export default FilterSheet;
