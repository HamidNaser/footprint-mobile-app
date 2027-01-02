/**
 * 084 T012: underline tabs (contract section 4; brief "Tabs and heading row").
 *
 * Equal-width tabs with 13px text and padding 7, no box or fill, a 1px line rule under the row;
 * the chosen tab has a 2.5px underline in strong and bold text. A count badge (10px bold white on
 * strong, radius 9, padding 0 5) shows only when the count is above 0. Roles are `tab` with a
 * `selected` state. `trailing` is an optional round button `{label, renderIcon, onPress, active}`. 086 T026: with
 * `active` true the circle is filled with `panel.strong`, the icon gets the white `te.onFilledPill`
 * (palette.onPrimary) and the button's accessibility state is `selected`; absent or false draws the
 * plain RoundIconButton as before.
 *
 * The line rule is `panel.line`; `paleLine` draws it in the paler `panel.tabLine` instead. Only New
 * Events and New Timeline pass it (096-Q1, the owner's answer B); Family, Friends and Requests keep
 * `panel.line`.
 */
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { useFrameColours } from './useFrameColours';
import { RoundIconButton } from './RoundIconButton';
import { IconName, useIconName } from './IconName';

const TAB_SLOP = 6; // about 32 high (13px text, padding 7, 2.5 line) + 6 + 6 = 44
const HIT_SLOP = { top: TAB_SLOP, bottom: TAB_SLOP };

const layout = {
  row: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1 },
  tabs: { flex: 1, flexDirection: 'row' },
  tab: { flex: 1, minHeight: 32, paddingVertical: 7, paddingHorizontal: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  label: { fontSize: 13 },
  badge: { borderRadius: 9, paddingHorizontal: 5, minWidth: 18, alignItems: 'center', justifyContent: 'center' },
  // 103 T014: the soft Untold pill, 20 high, never narrower than 20, grows with a big count.
  quietBadge: { flexShrink: 0, height: 20, minWidth: 20, paddingHorizontal: 7, borderRadius: 10 },
  // 102 T024 (FR-021): with `quietBadge` a long label wraps (large text, a 320 phone) rather than
  // push the count badge out of its tab.
  quietLabel: { flexShrink: 1, textAlign: 'center' },
  badgeText: { fontSize: 10, fontWeight: '700' },
  quietBadgeText: { fontSize: 11, fontWeight: '700' },
  trailing: { paddingHorizontal: 8 },
  // 110 final review fix 4: the on Filter's name hangs below it, above later siblings.
  activeWrap: { position: 'relative', zIndex: 20 },
  activeButton: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
};
const ACTIVE_SLOP = { top: 6, bottom: 6, left: 6, right: 6 }; // 32 + 6 + 6 = 44

// 111 T004: `large` (the phone's New Family tabs): 15/20 text, the chosen tab semibold with a 2pt
// accent line, at least 48 high, and no hit slop (the tab is already tall enough).
const largeLayout = {
  tab: { minHeight: 48 },
  label: { fontSize: 15, lineHeight: 20 },
};

/**
 * 102 T010: `quietBadge` (New Journal only) draws the underline tabs in the look's accent: the chosen
 * label and line in `tabBar.activeLabel`, the others in the grey `tabBar.label`, and the count badge
 * as a soft pill (103 T014: `tabBar.badgeFill` behind the number in `tabBar.badgeInk`, 20 high, no fixed
 * width, so a big count never clips).
 * 102 T015: with `quietBadge` the count has a thousands separator ("1,248") on one line.
 * Absent, nothing changes.
 */
export function UnderlineTabs({ tabs, activeId, onChange, trailing, paleLine = false, quietBadge = false, large = false }) {
  const { panel, te, transparent, tabBar } = useFrameColours();
  const activeName = useIconName();
  return (
    <View testID="underline-tabs" style={[layout.row, { borderBottomColor: paleLine ? panel.tabLine : panel.line }]}>
      <View style={layout.tabs} accessibilityRole="tablist">
        {tabs.map((tab) => {
          const chosen = tab.id === activeId;
          return (
            <Pressable
              key={tab.id}
              testID={`underline-tab-${tab.id}`}
              hitSlop={large ? undefined : HIT_SLOP}
              accessibilityRole="tab"
              accessibilityState={{ selected: chosen }}
              onPress={() => onChange(tab.id)}
              style={[
                layout.tab,
                large ? largeLayout.tab : null,
                chosen
                  ? { borderBottomWidth: large ? 2 : 2.5, borderBottomColor: quietBadge ? tabBar.activeLabel : panel.strong }
                  : { borderBottomWidth: large ? 2 : 2.5, borderBottomColor: transparent },
              ]}
            >
              <Text
                testID={`underline-tab-label-${tab.id}`}
                style={[layout.label, large ? largeLayout.label : null, quietBadge ? layout.quietLabel : null, { color: quietBadge ? (chosen ? tabBar.activeLabel : tabBar.label) : panel.text, fontWeight: chosen ? (large ? '600' : '700') : '400' }]}
              >
                {tab.label}
              </Text>
              {tab.count > 0 ? (
                <View testID={`underline-tab-badge-${tab.id}`} style={[layout.badge, quietBadge ? layout.quietBadge : null, { backgroundColor: quietBadge ? tabBar.badgeFill : panel.strong }]}>
                  <Text
                    testID={`underline-tab-badge-text-${tab.id}`}
                    style={[quietBadge ? layout.quietBadgeText : layout.badgeText, { color: quietBadge ? tabBar.badgeInk : te.onFilledPill }]}
                    {...(quietBadge ? { numberOfLines: 1 } : null)}
                  >
                    {quietBadge ? tab.count.toLocaleString('en-US') : String(tab.count)}
                  </Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      {trailing ? (
        <View testID="underline-tabs-trailing" style={layout.trailing}>
          {trailing.active ? (
            <View style={layout.activeWrap}>
            <Pressable
              testID="round-icon-button"
              onPress={trailing.onPress}
              onLongPress={activeName.handlers.onLongPress}
              onPressOut={activeName.handlers.onPressOut}
              hitSlop={ACTIVE_SLOP}
              accessibilityRole="button"
              accessibilityLabel={trailing.label}
              accessibilityState={{ selected: true }}
              style={[layout.activeButton, { borderColor: panel.strong, backgroundColor: panel.strong }]}
            >
              {trailing.renderIcon({ color: te.onFilledPill, size: 18, strokeWidth: 1.8 })}
            </Pressable>
            {/* 110 final review fix 4 (FR-015): the on Filter shows its name while held too. */}
            <IconName visible={activeName.visible} label={trailing.label} align="end" />
            </View>
          ) : (
            <RoundIconButton label={trailing.label} renderIcon={trailing.renderIcon} onPress={trailing.onPress} nameAlign="end" />
          )}
        </View>
      ) : null}
    </View>
  );
}

export default UnderlineTabs;
